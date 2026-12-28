// Requires an already-running local website.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { routesFor } from "../app/player-routes.ts";
import fs from "node:fs";
const host = "http://localhost:3000";
const browser = await chromium
  .launch()
  .catch(() => chromium.launch({ channel: "chrome" }));
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [],
      docs = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (r.resourceType() === "document") docs.push(r.url());
    });
    await page.route("**/*", (route) =>
      route
        .request()
        .url()
        .startsWith(host + "/") && route.request().method() === "GET"
        ? route.continue()
        : route.abort(),
    );
    const visit = async (
      path,
      index = true,
      canonical = path.split("?")[0],
    ) => {
      const r = await page.goto(host + path, { waitUntil: "load" });
      assert.equal(r.status(), 200, path);
      await page.waitForSelector("h1");
      assert.equal(
        await page.locator("link[rel=canonical]").getAttribute("href"),
        "https://pathofexile2.tools" + canonical,
        path,
      );
      assert.equal(
        (
          await page.locator("meta[name=robots]").getAttribute("content")
        ).includes("noindex"),
        !index,
        path,
      );
    };
    for (const path of Object.keys(
      JSON.parse(fs.readFileSync("seo/lastmod.json", "utf8")),
    )) {
      const guide = routesFor(path);
      if (!guide && !path.startsWith("/campaign/act-")) continue;
      await visit(path);
      if (guide) {
        const section = page
          .locator("section")
          .filter({
            has: page.getByRole("heading", { name: guide.title, exact: true }),
          })
          .last();
        assert.equal(
          await section.locator("article a").count(),
          guide.rows.length,
          path,
        );
        assert.ok(
          await section.evaluate(
            (el) =>
              el.getBoundingClientRect().right <= innerWidth + 1 &&
              el.scrollWidth <= el.clientWidth + 1,
          ),
          path,
        );
      } else
        assert.ok(
          await page.locator('a[href^="/campaign/rewards#act-"]').count(),
          path,
        );
    }
    await visit("/database/bosses?utm_source=check");
    const before = docs.length;
    await page
      .getByRole("link", { name: /Check permanent bonuses by act/ })
      .click();
    await page.waitForURL(host + "/campaign/rewards");
    await page.reload();
    await page.waitForSelector("h1");
    await page.goBack();
    await page.waitForURL(host + "/database/bosses?utm_source=check", {timeout:5000});
    assert.equal(page.url(), host + "/database/bosses?utm_source=check");
    assert.ok(docs.length >= before + 2);
    await visit(
      "/database/modifiers?page=2&utm_campaign=check",
      true,
      "/database/modifiers?page=2",
    );
    await visit("/database/modifiers?slot=Bow&utm_source=check", false);
    await visit("/builds/guides/lightning-arrow-deadeye?gclid=check");
    assert.deepEqual(errors, []);
    console.log(width, docs.length, "document requests, passed");
    await page.close();
  }
} finally {
  await browser.close();
}
