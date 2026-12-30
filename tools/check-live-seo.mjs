import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { origin, metadataFor } from "../seo/tdk.js";
const { parse } = createRequire(import.meta.url)(
  "next/dist/compiled/node-html-parser",
);
// Managed builders can package the Next output before npm postbuild runs.
// Use the prebuild checks there and run seo:production against the promoted domain.
const postbuild = process.argv[2] === "--postbuild";
if (
  postbuild &&
  process.env.VERCEL &&
  !existsSync(".next/server/app/sitemap.xml.body")
) {
  console.log(
    "Managed build artifacts unavailable. Run npm run seo:production after promotion.",
  );
  process.exit(0);
}
const built = postbuild || process.argv[2] === "--built";
const base = built ? origin : process.argv[2] || "http://localhost:3000";
assert(
  [origin, "http://localhost:3000", "http://127.0.0.1:3000"].includes(base),
);
const dates = JSON.parse(readFileSync("seo/lastmod.json"));
const failures = [],
  pages = new Map(),
  followed = new Set(),
  params = new Set();
async function get(path) {
  if (built)
    return readFileSync(
      ".next/server/app" +
        (path.startsWith("/database/")
          ? path.replace("/database/", "/catalog-render/") + "/1.html"
          : path + ".body"),
      "utf8",
    );
  const r = await fetch(base + path, {
    redirect: "manual",
    signal: AbortSignal.timeout(45000),
  });
  assert.equal(r.status, 200, path + " HTTP " + r.status);
  assert(!/noindex|\bnone\b/i.test(r.headers.get("x-robots-tag") || ""), path);
  return await r.text();
}
const xml = await get("/sitemap.xml");
const urls = [
  ...xml.matchAll(/<loc>(.*?)<\/loc>\s*<lastmod>(.*?)<\/lastmod>/g),
].map(([, url, date]) => {
  const path = new URL(url).pathname;
  assert.equal(url, origin + path);
  assert.equal(date, dates[path]?.date, path);
  return path;
});
assert.deepEqual([...urls].sort(), Object.keys(dates).sort());
assert((await get("/robots.txt")).includes(origin + "/sitemap.xml"));
const queue = built
  ? (await import("../app/catalog-routing.ts")).publicLists.map(
      (kind) => "/database/" + kind,
    )
  : urls.slice();
const inbound = new Map(urls.map((path) => [path, new Set()]));
async function check(path) {
  const html = await get(path),
    doc = parse(html),
    head = doc.querySelector("head"),
    meta = metadataFor(path);
  assert.equal(
    doc.querySelectorAll("link[rel=canonical]").length,
    1,
    "canonical count",
  );
  assert.equal(
    new URL(head.querySelector("link[rel=canonical]").getAttribute("href"))
      .href,
    origin + path,
    "canonical",
  );
  assert.equal(head.querySelector("title")?.text, meta.title, "title");
  assert.equal(
    head.querySelector("meta[name=description]")?.getAttribute("content"),
    meta.description,
    "description",
  );
  assert(
    !doc
      .querySelectorAll("meta[name=robots]")
      .some((x) => /noindex|\bnone\b/i.test(x.getAttribute("content"))),
    "noindex",
  );
  assert.equal(doc.querySelectorAll("h1").length, 1, "heading count");
  assert(!doc.querySelector("[hidden] h1,template h1"), "hidden heading");
  for (const el of doc.querySelectorAll('script[type="application/ld+json"]'))
    JSON.parse(el.rawText);
  for (const el of doc.querySelectorAll("a[href]")) {
    const u = new URL(el.getAttribute("href"), origin + path);
    if (u.origin !== origin) continue;
    if (!u.search && path !== u.pathname) inbound.get(u.pathname)?.add(path);
    if (u.search) {
      params.add(u.pathname + u.search);
      if (!el.getAttribute("rel")?.includes("nofollow"))
        followed.add(u.pathname + u.search);
    }
  }
  doc
    .querySelectorAll("script,style,nav,footer,template,[hidden]")
    .forEach((e) => e.remove());
  const main = doc.querySelector("main") || doc;
  if (/^\/database\/(omens|essences|augments)$/.test(path))
    assert(
      /\b[1-9]\d* results/.test(main.structuredText),
      "empty material list",
    );
  const words = main.text.toLowerCase().match(/[a-z0-9]+/g) || [];
  assert(words.length > 30, "missing main text");
  pages.set(
    path,
    new Set(words.slice(4).map((_, i) => words.slice(i, i + 5).join(" "))),
  );
}
async function work() {
  while (queue.length) {
    const path = queue.shift();
    try {
      await check(path);
    } catch (e) {
      failures.push(path + " " + e.message.slice(0, 160));
    }
  }
}
await Promise.all(Array.from({ length: 3 }, work));
if (!built)
  for (const [path, links] of inbound) {
    if (!links.size) failures.push("Orphan " + path);
    if (path.startsWith("/builds/guides/") && links.size < 2)
      failures.push("Insufficient inbound links " + path);
  }
// Keep pagination discoverable. Interactive filter combinations should never
// become crawl paths, including relative hrefs on the current document.
for (const url of followed) {
  const u = new URL(url, origin);
  if (!/^\?page=[1-9]\d*$/.test(u.search) ||
      !/^\/(?:database\/[^/]+|builds)$/.test(u.pathname))
    failures.push("Unexpected followable filter " + url);
}
for (const url of params) {
  const u = new URL(url, origin);
  if (u.pathname === "/database/modifiers" && u.searchParams.has("plan"))
    failures.push("Modifier combination exposed as link " + url);
}
const pairs = [];
for (const [x, a] of pages)
  for (const [y, b] of pages)
    if (x < y) {
      const n = [...a].filter((k) => b.has(k)).length;
      const score = n / (a.size + b.size - n);
      pairs.push([Math.round(score * 100), x, y]);
      if (score > 0.65) failures.push("High overlap " + x + " " + y);
    }
console.log(
  base,
  pages.size,
  "checked, query URLs",
  params.size,
  "without nofollow",
  followed.size,
  [...followed].slice(0, 6),
);
if (!built)
  console.log(
    "Bosses vs campaign overlap (%)",
    pairs.find(
      ([, a, b]) =>
        a === "/database/bosses" && b === "/database/bosses/campaign",
    )?.[0],
  );
console.log(
  "Highest five-word overlaps (%)",
  pairs.sort((a, b) => b[0] - a[0]).slice(0, 3),
);
if (failures.length) {
  console.error(failures.slice(0, 10));
  process.exitCode = 1;
}
