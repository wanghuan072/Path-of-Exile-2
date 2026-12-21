import fs from "node:fs/promises";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const output = "data/entity-aliases.local.json";
const categories = [
  ["Skill_Gems", "skill-gems"],
  ["Support_Gems", "support-gems"],
  ["Unique_Collection_Tab", "items"],
  ["Currency", "currency"],
];
const aliases = [];
let prior = [];
try {
  prior = JSON.parse(await fs.readFile(output, "utf8"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
const browser = await chromium
  .launch()
  .catch(() => chromium.launch({ channel: "chrome" }));
try {
  const page = await browser.newPage();
  async function names(locale, category) {
    await page.goto(`https://poe2db.tw/${locale}/${category}`, {
      waitUntil: "domcontentloaded",
      timeout: 25_000,
    });
    assert.equal(new URL(page.url()).hostname, "poe2db.tw");
    const entries = await page.locator("a[href]").evaluateAll(
      (links, locale) =>
        links.flatMap((link) => {
          const path = new URL(link.href).pathname;
          const text = link.textContent.replace(/\s+/g, " ").trim();
          return path.startsWith("/" + locale + "/") &&
            /^\/[^/]+\/[^/]+$/.test(path) &&
            text
            ? [[path.split("/").at(-1), text]]
            : [];
        }),
      locale,
    );
    const grouped = new Map();
    for (const [key, text] of entries) {
      if (
        locale === "us"
          ? !/^[A-Za-z0-9]/.test(text)
          : !/\p{Script=Han}/u.test(text)
      )
        continue;
      if (!grouped.has(key)) grouped.set(key, new Set());
      grouped.get(key).add(text);
    }
    return grouped;
  }
  const active = JSON.parse(await fs.readFile("data/active.json", "utf8")).id;
  const { entries } = JSON.parse(
    await fs.readFile(`data/releases/${active}/catalog.json`, "utf8"),
  );
  for (const [category, kind] of categories) {
    try {
      const us = await names("us", category);
      const cn = await names("cn", category);
      const known = new Set(
        entries
          .filter((entry) => entry.kind === kind)
          .map((entry) => entry.name.toLowerCase()),
      );
      const seen = new Map();
      for (const [slug, candidates] of us) {
        const english = [...candidates].filter((name) =>
          known.has(name.toLowerCase()),
        );
        const chinese = cn.get(slug);
        if (english.length !== 1 || chinese?.size !== 1) continue;
        const name = english[0];
        const result = {
          kind,
          category,
          name,
          alias: [...chinese][0],
          source: "https://poe2db.tw/cn/" + slug,
        };
        if (!seen.has(name)) seen.set(name, []);
        seen.get(name).push(result);
      }
      const group = [...seen.values()]
        .filter((matches) => matches.length === 1)
        .flat();
      assert(group.length > 0, "No unambiguous localized names.");
      aliases.push(...group);
      console.log(kind, group.length);
    } catch (error) {
      aliases.push(...prior.filter((row) => row.kind === kind));
      console.error(category, error.message.split("\n")[0]);
    }
  }
} finally {
  await browser.close();
}
assert(aliases.length > 0, "No matched Chinese names.");
const temporary = output + "." + process.pid + ".tmp";
try {
  await fs.writeFile(temporary, JSON.stringify(aliases));
  await fs.rename(temporary, output);
} finally {
  await fs.rm(temporary, { force: true });
}
