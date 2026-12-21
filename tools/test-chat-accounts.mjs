import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "msedge" });
try {
  for (const width of [1440, 390]) {
    const p = await b.newPage({ viewport: { width, height: 900 } });
    p.setDefaultTimeout(6500);
    let id = "alpha",
      auth = 0;
    const errors = [],
      navigations = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("request", (r) => {
      if (r.isNavigationRequest()) navigations.push(r.url());
    });
    await p.route("**/api/auth/get-session**", (route) => {
      auth++;
      return route.fulfill({
        json: id
          ? {
              user: { id, name: id, email: id + "@example.invalid" },
              session: { userId: id, id },
            }
          : null,
      });
    });
    await p.route("**/api/chat", (route) =>
      route.fulfill({ status: 401, json: { code: "LOGIN_REQUIRED" } }),
    );
    const goto = async (path) =>
      p.goto("http://localhost:3000" + path, {
        waitUntil: "networkidle",
        timeout: 20000,
      });
    await goto("/classes/witch");
    const button = p
        .locator("main button:visible")
        .filter({ hasText: /Ask AI/ })
        .first(),
      dialog = p.locator('dialog[open][aria-label="AI Assistant"]'),
      compose = dialog.locator("textarea[data-composer]").first();
    const state = () =>
      p.evaluate(() =>
        Object.keys(localStorage)
          .filter((k) => k.startsWith("exile.chats"))
          .sort(),
      );
    const open = async () => {
      await button.click();
      await compose.waitFor();
      await p.waitForLoadState("networkidle");
      await p.waitForTimeout(300);
    };
    for (let i = 0; i < 3; i++) {
      await open();
      await p.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
    }
    assert.deepEqual(await state(), []);
    assert(auth > 0);
    await open();
    const prompt = await compose.inputValue();
    await dialog.getByRole("link", { name: "Open workspace" }).click();
    await p.waitForURL("**/#assistant");
    await p.waitForLoadState("networkidle");
    assert.equal(
      await p
        .locator("#assistant textarea[data-composer]")
        .first()
        .inputValue(),
      prompt,
    );
    assert.deepEqual(await state(), []);
    await goto("/classes/witch");
    await open();
    await compose.fill("Alpha private draft");
    await p.waitForFunction(() =>
      localStorage
        .getItem("exile.chats.v2:alpha")
        ?.includes("Alpha private draft"),
    );
    await p.keyboard.press("Escape");
    await p.locator('main a[href="/classes"]:visible').first().click();
    await p.waitForURL("**/classes");
    await p.waitForLoadState("networkidle");
    await p.goBack({ waitUntil: "networkidle" });
    await p.waitForURL("**/classes/witch");
    assert(navigations.length >= 2);
    const draft = p.locator("#assistant textarea[data-composer]").first();
    id = "bravo";
    await goto("/");
    await draft.waitFor();
    assert.equal(await draft.inputValue(), "");
    await draft.fill("Bravo private draft");
    await p.waitForFunction(() =>
      localStorage
        .getItem("exile.chats.v2:bravo")
        ?.includes("Bravo private draft"),
    );
    id = "alpha";
    await p.reload({ waitUntil: "networkidle" });
    assert.equal(await draft.inputValue(), "Alpha private draft");
    id = null;
    await p.reload({ waitUntil: "networkidle" });
    assert.equal(await draft.inputValue(), "");
    await draft.fill("Guest");
    await draft.press("Enter");
    await p
      .getByText("Sign in to use the AI assistant", { exact: true })
      .first()
      .waitFor();
    assert.deepEqual(errors, []);
    console.log(
      "PASS: account drafts, empty dialogs, navigation and guest sign-in",
      width,
    );
    await p.close();
  }
} finally {
  await b.close();
}
