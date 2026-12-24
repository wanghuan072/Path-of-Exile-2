import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { chromium } from "playwright";

import {reviewGuides,validateContent} from "./content-review.mjs";
const output = "data/build-guides.local.json";
const root = "https://poe2source.com";
const selectedGuide = process.argv[2];
assert(!selectedGuide || /^[a-z0-9-]+$/.test(selectedGuide));
const browser = await chromium
  .launch()
  .catch(() => chromium.launch({ channel: "chrome" }));
let guides = [];
const failed = [];
try {
  const page = await browser.newPage();
  await page.goto(root + "/builds", {
    waitUntil: "domcontentloaded",
    timeout: 25_000,
  });
  await page.locator('a[href^="/build-guides/"]').first().waitFor();
  const cards = await page
    .locator('a[href^="/build-guides/"]')
    .evaluateAll((anchors) =>
      anchors
        .filter((anchor) =>
          /1\.0\s*·\s*Conquerors of Wraeclast/.test(anchor.innerText),
        )
        .map((anchor) => [
          anchor.getAttribute("href"),
          anchor.querySelector("h2,h3")?.innerText.trim(),
        ]),
    );
  for (const [path, title] of new Map(cards)) {
    if (!title || !/^\/build-guides\/[a-z0-9-]+$/.test(path)) continue;
    if (selectedGuide && path !== "/build-guides/" + selectedGuide) continue;
    try {
      await page.goto(root + path, {
        waitUntil: "domcontentloaded",
        timeout: 25_000,
      });
      assert.equal(new URL(page.url()).origin, root);
      await page
        .locator("#build-gear")
        .waitFor({ timeout: 12_000, state: "attached" });
      const stages = page
        .locator('main ol:has(button[aria-pressed="true"])')
        .first()
        .locator("button[aria-pressed]");
      const names = await stages.allTextContents();
      assert(
        names.length > 0 && names.length <= 16,
        "No recognized written build stages.",
      );
      const rows = [];
      for (let i = 0; i < names.length; i++) {
        const button = stages.nth(i);
        const selected = button.and(page.locator('[aria-pressed="true"]'));
        if ((await button.getAttribute("aria-pressed")) !== "true") {
          await button.click();
          try {
            await selected.waitFor({ timeout: 2500 });
          } catch {
            if ((await button.getAttribute("aria-pressed")) !== "true")
              await button.click();
          }
        }
        try {
          await selected.waitFor({ timeout: 6000 });
        } catch {
          console.error(title, "stage selection could not be confirmed:", names[i].trim());
          continue;
        }
        const data = await page.evaluate(() => ({
          gear: [...document.querySelectorAll("#build-gear button[aria-label]")]
            .map((node) => node.getAttribute("aria-label"))
            .filter((label) => label && label.includes(", ") && !label.startsWith("Empty ")),
          skills: [
            ...document.querySelectorAll("#build-skills h3,#build-skills h4"),
          ]
            .map((node) => node.textContent.trim())
            .filter((name) => name && name !== "Skill Gems"),
          priorities: [
            ...document.querySelectorAll('main a[href^="/tools/regex?"]'),
          ]
            .map((node) => {
              const fields = new URL(node.href).searchParams;
              return {
                slot: fields.get("f") ?? "any listed slot",
                stats: (fields.get("w") ?? "")
                  .split(",")
                  .filter((word) => /^[a-z0-9-]+$/.test(word)),
              };
            })
            .filter((row) => row.stats.length),
        }));
        if (data.gear.length) rows.push({ stage: names[i].trim(), ...data });
      }
      assert.equal(rows.length, names.length, "Incomplete stages. Retain the previous guide.");
      guides.push({
        title,
        source: root + path,
        version: "1.0 release",
        stages: rows,
      });
      console.log(title, rows.length, "stages");
    } catch (error) {
      failed.push(title);
      console.error(title, error.message.split("\n")[0]);
    }
  }
} finally {
  await browser.close();
}
if (failed.length || selectedGuide) {
  try {
    const prior = JSON.parse(await fs.readFile(output, "utf8"));
    guides = [
      ...guides,
      ...prior.filter((guide) =>
        failed.includes(guide.title) ||
        (selectedGuide && !guide.source.endsWith("/" + selectedGuide)),
      ),
    ];
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
assert(guides.length, "No guide batch to write.");
guides = reviewGuides(guides);
validateContent({guides});
const temporary = output + "." + process.pid + ".tmp";
try {
  await fs.writeFile(temporary, JSON.stringify(guides));
  await fs.rename(temporary, output);
} finally {
  await fs.rm(temporary, { force: true });
}
if (failed.length) process.exitCode = 1;
