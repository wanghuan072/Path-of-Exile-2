import assert from "node:assert/strict";
import fs from "node:fs";
const source = "https://poe2db.tw/us/Runeforging";
const res = await fetch(source, { signal: AbortSignal.timeout(30000) });
assert(res.ok, "Runeforging source unavailable");
const html = await res.text();
const clean = (s) =>
  s
    .replace(/<[^>]*>/g, " ")
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
const unique = new Map();
for (const card of html.split('<div class="col">')) {
  const [head, cost] = card.split("<div>Cost: ");
  if (!cost) continue;
  const output = clean(head),
    parts = clean(cost.split("</div>")[0]).split(/\s*,\s*/);
  if (
    !/^(Runeforged|Runemastered) /.test(output) ||
    parts.some((x) => x.includes("[DNT]"))
  )
    continue;
  const input = parts.shift();
  const needs = parts.map((part) => {
    const m = part.match(/^(.+) (\d+)$/);
    assert(m && +m[2] > 0, "Unknown cost " + part);
    return [m[1], Number(m[2])];
  });
  assert(
    input && needs.length && needs.some(([k]) => k.includes("Verisium")),
    output,
  );
  const row = { input, output, needs };
  unique.set(JSON.stringify(row), row);
}
const recipes = [...unique.values()];
assert(recipes.length >= 500);
assert(
  recipes.some(
    (r) =>
      r.input === "Vile Robe" &&
      r.output === "Runeforged Vile Robe" &&
      r.needs[0][1] === 390,
  ),
);
fs.writeFileSync(
  "data/runeforging.json",
  JSON.stringify({
    source,
    checked: new Date().toISOString().slice(0, 10),
    recipes,
  }) + "\n",
);
console.log(recipes.length, "distinct recipes");
