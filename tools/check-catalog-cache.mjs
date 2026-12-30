// Run after next build, without starting a server.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { publicLists, publicView, modifierLocation, readModifierLocation, modifierParams } from "../app/catalog-routing.ts";
import { catalogPageSize } from "../app/catalog-links.ts";
const read = (file) => readFileSync(".next/server/app/" + file, "utf8");
const path = "/database/modifiers";
const view = (q) => publicView(path, new URLSearchParams(q));
for (const raw of ["slot=Bow&q=Fire+%26+Ice", "base=b&plan=a,b&page=3", "ilvl=80&type=suffix", "base=a%23b&plan=x%2By"]) {
  const input = new URLSearchParams(raw);
  for (const anchor of ["", "#affixes"]) {
    const share = new URL(path + modifierLocation(input, anchor), "https://pathofexile2.tools");
    assert.equal(share.search, "");
    assert.equal(readModifierLocation(share.search, share.hash).toString(), modifierParams(input).toString());
    assert.equal(readModifierLocation("?" + raw, anchor).toString(), modifierParams(input).toString());
  }
}
assert.equal(modifierLocation(new URLSearchParams("page=2"), "#affixes"), "?page=2#affixes");
assert.equal(view("entry=foo"), undefined);
assert.equal(view("page=01").redirect, "");
assert.equal(view("page=002").redirect, "page=2");
assert.equal(view("q=abc&slot=Bow&slot=Bow").redirect, "slot=Bow&q=abc");
assert.equal(view("base=b&plan=a,a,b").redirect, "base=b&plan=a%2Cb");
assert.equal(view("plan=a").redirect, "");
assert.equal(view("slot=Bow&page=2").part, "filters");
assert.equal(view("page=2").part, "2");
assert.equal(
  publicView("/database/items", new URLSearchParams("q=bow")),
  undefined,
);
const site = "https://pathofexile2.tools/database/";
for (const kind of publicLists) {
  const h = read("catalog-render/" + kind + "/1.html");
  assert.ok(h.includes('rel="canonical" href="' + site + kind + '"'), kind);
  assert.ok(h.includes("<h1") && !h.includes('content="noindex'), kind);
}
const { rows, bases, pools, total } = JSON.parse(
  read("api/modifier-index.body"),
);
assert.equal(total, rows.length);
assert.ok(total > 0 && bases.length > 0);
for (const b of bases) {
  assert.ok(pools[b.pool].length > 0);
  for (const id of pools[b.pool]) assert.ok(rows[id].slots.includes(b.type));
}
const pages = Math.ceil(total / catalogPageSize);
for (let i = 1; i <= pages; i++) {
  const h = read("catalog-render/modifiers/" + i + ".html");
  assert.ok(
    h.includes(
      'rel="canonical" href="' +
        site +
        "modifiers" +
        (i > 1 ? "?page=" + i : "") +
        '"',
    ),
    String(i),
  );
  assert.equal(
    h.match(/<tr\b/g).length - 1,
    Math.min(catalogPageSize, total - (i - 1) * catalogPageSize),
  );
  assert.doesNotMatch(h, /href="\/database\/modifiers\?(slot|plan)=/);
  if (i < pages)
    assert.ok(
      h.includes('href="/database/modifiers?page=' + (i + 1) + '#affixes"'),
    );
}
assert.match(read("catalog-render/modifiers/filters.html"), /content="noindex/);
const robots = read("robots.txt.body").split("User-Agent: ClaudeBot");
assert.ok(!robots[0].includes("Disallow: /database/modifiers?"));
assert.ok(robots[1].includes("Disallow: /database/modifiers?"));
console.log({ pages, total, bases: bases.length, lists: publicLists.length });
