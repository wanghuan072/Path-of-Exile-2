import assert from "node:assert/strict";
import fs from "node:fs/promises";

const directory = ".local/game-artwork/";
const { snapshot, entries } = JSON.parse(
  await fs.readFile(directory + "audit.json", "utf8"),
);
const db = "https://poe2db.tw/us/";
const disclaimer = db + "General_disclaimer";
const catalogues = {
  "skill-gems": db + "Skill_Gems",
  "support-gems": db + "Support_Gems",
  items: db + "Unique_item",
  currency: db + "Currency",
};
const bossPage = "https://www.pathofexile2guide.com/pinnacle-bosses/";
const rights = [
  {
    source: disclaimer,
    status: "unconfirmed",
    note: "PoE2DB attributes the game rights to Grinding Gear Games.",
  },
  {
    source: "https://www.poe2wiki.net/wiki/MediaWiki:Licenses",
    status: "unconfirmed",
    note: "Game assets have their own copyright designation.",
  },
  {
    source: "https://nextlevelguides.app/path-of-exile-2/screenshots/",
    status: "unconfirmed",
    note: "The gallery credits the original official press kit and does not grant reuse.",
  },
  {
    source:
      "https://store.steampowered.com/news/app/2694490/view/526480495508193436",
    status: "desktop-wallpaper",
    note: "Official collection released for desktop wallpaper use.",
  },
];

async function get(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  assert.ok(
    response.ok,
    `HTTP ${response.status} at ${url}. Previous report kept.`,
  );
  return response.text();
}

const matchPath = (file) =>
  file
    .replace(/\.(?:dds|webp|png)$/i, "")
    .replace(/\/4k\//gi, "/")
    .toLowerCase();

const mappings = [];
for (const [kind, source] of Object.entries(catalogues)) {
  const html = await get(source);
  const index = new Map();
  for (const [url, file] of html.matchAll(
    /https:\/\/cdn\.poe2db\.tw\/image\/((?:art)\/[^"'<>\s]+\.(?:webp|png))/gi,
  )) {
    const key = matchPath(file);
    const urls = index.get(key) ?? new Set();
    urls.add(url);
    index.set(key, urls);
  }
  assert.ok(index.size >= 20, "Incomplete catalogue: " + source);
  for (const entry of entries) {
    if (entry.kind !== kind || !entry.gameFile) continue;
    const urls = [...(index.get(matchPath(entry.gameFile)) ?? [])];
    const exact = urls.filter(
      (url) =>
        new URL(url).pathname.toLowerCase().replace(/\.(webp|png)$/, "") ===
        ("/image/" + entry.gameFile).toLowerCase().replace(/\.dds$/, ""),
    );
    const image =
      exact.length === 1 ? exact[0] : urls.length === 1 ? urls[0] : undefined;
    if (!image) continue;
    mappings.push({
      id: entry.id,
      name: entry.name,
      kind,
      page: entry.page,
      gameFile: entry.gameFile,
      source,
      image,
      evidence:
        exact.length === 1
          ? "Full texture path matches after normalizing case and file format."
          : "Same texture path after normalizing case, file format and the 4K directory.",
      rights: disclaimer,
      status: "permission-unconfirmed",
    });
  }
}

const html = await get(bossPage);
for (const [, tag] of html.matchAll(/<img\b([^>]+)>/gi)) {
  const src = tag.match(/\bsrc="([^"]+)"/)?.[1];
  const alt = tag.match(/\balt="([^"]+)"/)?.[1];
  if (!src || !alt || !/boss health bar|fighting the player/i.test(alt))
    continue;
  const known = entries.filter(
    (entry) =>
      entry.kind === "pinnacle-bosses" && alt.startsWith(entry.name + " "),
  );
  if (known.length !== 1) continue;
  const [entry] = known;
  mappings.push({
    id: entry.id,
    name: entry.name,
    kind: entry.kind,
    page: entry.page,
    source: bossPage,
    image: new URL(src, bossPage).href,
    evidence: "Named encounter in the capture caption.",
    rights: bossPage,
    status: "permission-unconfirmed",
  });
}
assert.equal(mappings.length, new Set(mappings.map((entry) => entry.id)).size);
const output = directory + "competitor-audit.json";
await fs.writeFile(
  output + ".tmp",
  JSON.stringify({ snapshot, rights, mappings }, null, 2) + "\n",
);
await fs.rename(output + ".tmp", output);
console.log(
  Object.fromEntries(
    Object.entries(Object.groupBy(mappings, (entry) => entry.kind)).map(
      ([kind, rows]) => [kind, rows.length],
    ),
  ),
);
