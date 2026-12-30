import assert from "node:assert/strict";
import fs from "node:fs";
import { pageMetadataParams, publicView } from "../app/catalog-routing.ts";
import { routesFor } from "../app/player-routes.ts";
import { metadataFor } from "../seo/tdk.js";
const urls = Object.keys(
  JSON.parse(fs.readFileSync("seo/lastmod.json", "utf8")),
);
const origin = "https://pathofexile2.tools";
const checkpoints = JSON.parse(
  fs.readFileSync("data/build-checkpoints.json", "utf8"),
);
for (const url of urls.filter((p) => p.startsWith("/builds/guides/"))) {
  assert.ok(routesFor(url)?.rows.some(([, , , href]) => urls.includes(href)), "Missing contextual route for " + url);
  const tip = checkpoints[url.split("/").at(-1)];
  assert(tip?.length === 4 && tip.every(Boolean), url);
  const related = "/builds/guides/" + tip[2];
  assert(related !== url && urls.includes(related), related);
}
let count = 0;
for (const path of urls) {
  const meta = metadataFor(path);
  assert.equal(meta.robots.index, true, path);
  assert.equal(meta.alternates.canonical, origin + path, path);
  for (const [, body, label, href] of routesFor(path)?.rows ?? []) {
    assert.ok(
      body &&
        label &&
        href.startsWith("/") &&
        urls.includes(href.split(/[?#]/)[0]),
      href,
    );
    count++;
  }
}
for (const path of [
  "/database/bosses",
  "/updates",
  "/builds/guides/lightning-arrow-deadeye",
  "/builds/guides/cyclone-duelist-endgame",
  "/campaign/rewards",
])
  assert.ok(routesFor(path)?.rows.length, path);
for (const key of [
  "utm_source",
  "UTM_Campaign",
  "gclid",
  "fbclid",
  "msclkid",
]) {
  const tag = { [key]: "sample" };
  assert.deepEqual(pageMetadataParams(tag), { page: 1, index: true });
  assert.deepEqual(pageMetadataParams({ ...tag, page: "2" }), {
    page: 2,
    index: true,
  });
  for (const param of [
    "q",
    "type",
    "slot",
    "plan",
    "node",
    "entry",
    "tag",
    "base",
    "unknown",
  ])
    assert.deepEqual(
      pageMetadataParams({ ...tag, page: "2", [param]: "value" }),
      { page: 1, index: false },
    );
}
assert.equal(
  publicView("/database/modifiers", new URLSearchParams("slot=Bow&page=2"))
    .part,
  "filters",
);
console.log(
  "Index metadata checked:",
  urls.length,
  "pages,",
  count,
  "context links",
);
