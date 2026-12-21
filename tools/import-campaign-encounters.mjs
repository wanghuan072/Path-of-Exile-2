import assert from "node:assert/strict";
import fs from "node:fs/promises";

const source = "https://www.pathofexile2guide.com/bosses/";
const response = await fetch(source, { signal: AbortSignal.timeout(15000) });
assert.equal(response.status, 200);
const html = await response.text();
assert.ok(/<title>[^<]+\(1\.0\)/.test(html), "Expected campaign data for 1.0");
const decode = (value) =>
  value
    .trim()
    .replaceAll(
      /&(amp|apos|quot|#39|#x27|#8217);/g,
      (entity) =>
        ({ "&amp;": "&", "&quot;": '"', "&#8217;": "’" })[entity] ?? "'",
    );
const items = [];
for (const [, actNumber, section] of html.matchAll(
  /<section class="boss-act" id="act-([1-6])"[^>]*>([\s\S]*?)<\/section>/g,
)) {
  const act = Number(actNumber);
  for (const [, attrs, name, location, level] of section.matchAll(
    /<li class="boss(?: has-bonus)?"([^>]*)><p class="boss-top">.*?<strong>([^<>]+)<\/strong>.*?<p class="boss-where"><a [^>]+>([^<>]+)<\/a><span class="num"> · level (\d+)<\/span>/gs,
  )) {
    items.push({
      act,
      name: decode(name),
      location: decode(location),
      level: Number(level),
      optional: attrs.includes('data-optional="y"'),
      bonus: attrs.includes('data-bonus="y"'),
    });
  }
}
assert.ok(
  items.length >= 78 && new Set(items.map((item) => item.act)).size === 6,
);
assert.equal(
  new Set(items.map((item) => [item.act, item.name, item.location].join("|")))
    .size,
  items.length,
);
assert.ok(items.every((item) => item.level >= 1 && item.level <= 100));
const output = "data/campaign-encounters.json";
await fs.writeFile(
  output + ".candidate",
  JSON.stringify({ version: "1.0", source, items }, null, 2) + "\n",
);
await fs.rename(output + ".candidate", output);
console.log(`${items.length} campaign encounters across six acts`);
