// Runs against an already running site. This test never starts a server.
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

export async function checkInventory(page) {
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("My materials").click();
  for (let i = 0; i < 3; i++) await button("Add Liquid Envy").click();
  assert(await button("Add Liquid Envy").isDisabled());
  await button("Clear inventory").click();
  await button("Try three bottles").click();
  await page.getByText("5 matching recipes").waitFor();
  await button("Remove Liquid Envy").click();
  await button("Include one missing").click();
  await page
    .getByText(/Missing ·/)
    .first()
    .waitFor();
  await button("Add Liquid Envy").click();
  await button("Ready now").click();
  await page.getByText("5 matching recipes").waitFor();
  await button("Use this recipe").first().click();
  await button("Reset").click();
}
export async function checkGear(page) {
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page
    .getByText(/Omen of Sinistral Exaltation/)
    .first()
    .waitFor();
  await button("Add target").click();
  await button("Resistances").click();
  await button("Add target").click();
  await page.getByText(/0 of 2 reached/).waitFor();
  await button("Apply preview").click();
  await page.getByText(/1 of 2 reached/).waitFor();
  await button("Compare gear").click();
  await button("Try examples").click();
  await page.getByText(/1 of 2 reached/).waitFor();
  await button("Undo last step").click();
  await page.getByText(/0 of 2 reached/).waitFor();
  await button("Reset plan").click();
  await button("Life").click();
  await button("Add target").click();
  const preview = page.getByLabel("Preview the next outcome");
  const miss = await preview
    .locator("option")
    .filter({ hasText: "(10-19) to maximum Life" })
    .first()
    .getAttribute("value");
  await preview.selectOption(miss);
  await button("Apply preview").click();
  await page.getByText(/No route for the blocked/).waitFor();
  await button("Energy Shield").click();
  await button("Add target").click();
  await button("Undo last step").click();
  await page.getByText(/0 of 2 reached/).waitFor();
  await button("Reset plan").click();
  await button("Compare gear").click();
  await button("Try two robes").click();
  await page.getByText(/B improves Energy Shield by 10/).waitFor();
  await button("Swap").click();
  await page.getByText(/Keep A for Energy Shield/).waitFor();
  await page
    .getByLabel("New equipment")
    .fill(
      "Rarity: Rare\nRuby Ring\n--------\nItem Level: 79\n--------\n+10 to Strength",
    );
  await page.getByText(/These are different/).waitFor();
  await button("Try examples").click();
  await page.getByRole("button", { name: /Gemini Bow/ }).click();
  await page
    .getByText(/Essence of Haste/)
    .first()
    .waitFor();
}

export async function checkAnoint(page) {
  const heading = page.locator('h2[role="status"]');
  const button = (name) => page.getByRole("button", { name, exact: true });
  const replaced = async () =>
    heading.evaluate((el) => {
      // Simulate a translation extension replacing React's text node.
      const wrapper = document.createElement("font");
      wrapper.textContent = el.textContent;
      el.replaceChildren(wrapper);
    });
  await button("Try Cataclysm").click();
  await button("Reset").click();
  await heading.waitFor();
  const initial = await heading.textContent();
  const fear = "Concentrated Liquid Fear";
  await page
    .locator("summary")
    .filter({ hasText: "Adjust individual slots" })
    .click();
  for (let i = 1; i <= 3; i++) {
    const slot = page.getByLabel("Emotion " + i, { exact: true });
    // A translated label must not become a recipe key.
    await slot.locator("option").evaluateAll((opts, name) => {
      const opt = opts.find((o) => o.value === name);
      opt.textContent = "Translated Fear";
    }, fear);
    await slot.selectOption({ label: "Translated Fear" });
    assert.equal(await slot.inputValue(), fear);
    await page.getByText(new RegExp(i + "/3 selected")).waitFor();
    if (i === 2)
      assert.ok(await button("Add Potent Liquid Contempt").isDisabled());
  }
  await page.getByText("Grants Necrolyte", { exact: true }).waitFor();
  await page
    .getByLabel("Emotion 3", { exact: true })
    .selectOption("Potent Liquid Contempt");
  await page
    .getByRole("button", { name: /^Slot 3/ })
    .first()
    .click();
  assert.match(await heading.textContent(), /Matching passive/);
  await button("Reset").click();

  assert.match(initial, /recipes$/);
  await replaced();
  await button("Try Cataclysm").click();
  assert.match(await heading.textContent(), /Cataclysm.*Matching passive/);
  await replaced();
  await button("Use this recipe").click();
  assert.equal(
    await page.getByLabel("Emotion 1", { exact: true }).inputValue(),
    "Liquid Envy",
  );
  await button("Reset").click();
  await page.locator("summary").filter({ hasText: "Search & prices" }).click();
  const search = page.getByLabel("Passive name or effect");
  for (const query of [
    "C",
    "Cataclysm",
    "",
    "missing-recipe-123456",
    "",
    "Life",
    "",
  ]) {
    await replaced();
    await search.fill(query);
    const title = await heading.textContent();
    if (query) assert.ok(title.includes(query));
    else assert.equal(title, initial);
  }
  await button("Cheapest first").click();
  await button("Life").click();
  await button("All").click();
  assert.equal(await heading.textContent(), initial);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL,
  });
  try {
    for (const width of [360, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(
        new URL(
          "/tools/anoint-calculator",
          process.env.SITE_URL || "http://localhost:3000",
        ).href,
      );
      await checkInventory(page);
      await checkAnoint(page);
      await page.goto(new URL("/tools/item-analyzer", page.url()).href);
      await checkGear(page);
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
