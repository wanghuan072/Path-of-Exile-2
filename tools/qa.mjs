import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const base = process.env.SITE_URL || "http://localhost:3000",
  snapshot = JSON.parse(fs.readFileSync("data/active.json")).id;
async function check(path, expected, data) {
  const r = await fetch(
    base + path,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  assert.equal(r.status, expected, path + " " + r.status);
  console.log("PASS", path, expected);
  return r;
}
await check("/classes/missing", 404);
await check("/database/items/goldrim", 200);
await check("/api/database/invalid", 404);
await check("/api/database/items?bad=x", 400);
await check("/api/poe/characters", 403);
assert.equal(
  (await (await check("/api/builds?class=ranger&focus=mapping", 200)).json())
    .total,
  1,
);
assert.equal(
  (await (await check("/api/search?q=Ice%20Shot", 200)).json()).items[0].name,
  "Ice Shot",
);
assert.equal(
  (await (await check("/api/search?q=zzzxxxxyyy", 200)).json()).total,
  0,
);
await check("/api/compare", 422, { ids: ["unique:50"] });
await check("/api/compare", 422, {
  snapshot: "wrong",
  items: [{ a: 1 }, { a: 4 }],
});
const r = await check("/api/compare", 200, {
  items: [
    { life: 42, lightningResistance: 8 },
    { life: 38, lightningResistance: 26 },
  ],
});
assert.deepEqual(
  (await r.json()).rows.map((x) => x.delta),
  [-4, 18],
);
const chat = await check("/api/chat", 401, {
  snapshot,
  messages: [{ role: "user", content: "Ice Shot" }],
});
assert.equal((await chat.json()).code, "LOGIN_REQUIRED");
await check("/api/vision", 401, {});
await check("/api/related", 401, {});
await check("/api/tree", 400, { code: "AA" });
await check("/api/tree", 200, {
  code: "AAAABwoAAAXO9AAArTcAAjpP1-wAAjpPNGMAAjpPvEYAAA==",
});
assert(
  (await (await check("/sitemap.xml", 200)).text()).includes("/classes/ranger"),
);
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 880 } });
    page.setDefaultTimeout(6500);
    const docs = [];
    let chatRequests = 0;
    page.on("request", (r) => {
      if (r.resourceType() === "document") docs.push(r.url());
      if (new URL(r.url()).pathname === "/api/chat") chatRequests++;
    });
    await page.goto(base + "/");
    const loginPrompt = page.getByRole("dialog", {
      name: "Sign in to use Exile AI",
    });
    assert.equal(await loginPrompt.isVisible(), false);
    await page.getByText("Ask Exile AI", { exact: false }).first().click();
    await page.waitForFunction(() => document.activeElement.id === "question");
    const composer = page.locator("#question");
    await composer.press("Enter");
    await composer.fill("Ice Shot");
    await composer.press("Shift+Enter");
    assert.equal(await composer.inputValue(), "Ice Shot\n");
    await composer.fill("冰霜射击");
    await composer.dispatchEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
      isComposing: true,
    });
    await composer.dispatchEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
      keyCode: 229,
    });
    await composer.dispatchEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
      repeat: true,
    });
    assert.equal(await loginPrompt.isVisible(), false);
    await composer.fill("Ice Shot");
    await composer.press("Enter");
    await loginPrompt.waitFor();
    assert.equal(chatRequests, 1);
    assert.equal(await composer.inputValue(), "Ice Shot");
    await loginPrompt.getByRole("link", { name: "Sign in" }).click();
    await page.waitForURL(base + "/account");
    await page.getByRole("heading", { name: "Sign in", exact: true }).waitFor();
    assert(docs.includes(base + "/account"));
    await page.goBack();
    await page.waitForURL(base + "/#assistant");
    await page.waitForFunction(
      () => document.querySelector("#question")?.value === "Ice Shot",
    );
    await page.getByRole("button", { name: /How does Ice Shot work/ }).click();
    assert.equal(await composer.inputValue(), "How does Ice Shot work?");
    assert.equal(await loginPrompt.isVisible(), false);
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await loginPrompt.waitFor();
    assert.equal(chatRequests, 2);
    await page.keyboard.press("Escape");
    await loginPrompt.waitFor({ state: "hidden" });
    assert.equal(await composer.inputValue(), "How does Ice Shot work?");
    await page.getByLabel("Expand", { exact: true }).click();
    await page.keyboard.press("Escape");
    if (width === 390) await page.getByLabel("Chats", { exact: true }).click();
    await page.getByText("New chat", { exact: true }).click();
    assert.equal(await page.locator("#question").inputValue(), "");
    await page.getByText("Compare gear", { exact: true }).click();
    const fields = page.locator("textarea");
    await fields.nth(0).fill("Life = 42\nLightning resistance = 8%");
    await page
      .getByRole("button", { name: "Compare these items", exact: true })
      .click();
    await page.getByText(/Confirm each value/).waitFor();
    await fields.nth(1).fill("Life = 38\nLightning resistance = 26%");
    await page
      .getByRole("button", { name: "Compare these items", exact: true })
      .click();
    await loginPrompt.waitFor();
    await loginPrompt.getByRole("button", { name: "Maybe later" }).click();
    await page.getByText("Explore builds", { exact: false }).first().click();
    await page.waitForURL(base + "/builds");
    await page.locator('a[href="/builds/ice-shot-deadeye"]').first().click();
    await page.waitForURL("**/ice-shot-deadeye");
    await page.getByText("early maps", { exact: true }).click();
    await page.waitForURL("**/?stage=early-maps".replace("/?", "?"));
    await page.getByText("Ask Exile AI", { exact: false }).first().click();
    assert((await page.locator("#question").inputValue()).includes("upgrade"));
    await page.keyboard.press("Escape");
    await page.getByText("Open full tree", { exact: false }).first().click();
    await page.waitForURL("**/skill-tree?**");
    await page.getByText("Gathering Winds", { exact: true }).first().waitFor();
    await page.goBack();
    assert(page.url().includes("stage=early-maps"));
    assert(docs.length >= 6);
    console.log(
      "PASS",
      width,
      "history, focus, storage, gear, drawer, tree; document requests",
      docs.length,
    );
    await page.close();
  }
} finally {
  await browser.close();
}
