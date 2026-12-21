import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";

const read = async (path) => JSON.parse(await fs.readFile(path, "utf8"));
const { id: snapshot } = await read("data/active.json");
assert.match(snapshot, /^[a-z0-9_-]+$/i);
const directory = "data/raw/" + snapshot + "/";
const manifest = await read(directory + "manifest.json");
const patchRows = await read("data/patch-notes.local.json");
const patchMaps = patchRows.find(
  (row) => row.title === "Patch 1.0.0c — New Endgame Maps",
);
assert.ok(patchMaps);
const [unlocks, hideouts] = [
  ...patchMaps.body.matchAll(
    /following maps[^\n]*:\s*([\s\S]+?)The following new Hideouts[^\n]*:\s*([\s\S]+?)Other Map areas/g,
  ),
][0].slice(1);
const names = (text) =>
  text
    .trim()
    .split(/\n+/)
    .map((name) => name.trim());
assert.equal(names(unlocks).length, 10);
assert.equal(names(hideouts).length, 3);

const atlasSource = "https://pathofexile2guide.com/atlas/";
const text = (html) =>
  html
    .replace(/<[^>]*>/g, "")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();
const normalize = (name) =>
  name.normalize("NFKC").toLowerCase().replace(/[’‘]/g, "'").trim();
const slug = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const get = async (url) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
  assert.ok(response.ok, `HTTP ${response.status}: ${url}`);
  return response.text();
};
const atlas = await get(atlasSource);
assert.ok(atlas.includes("116 regular maps") && atlas.includes("1.0"));
const maps = [];
for (const [, attrs, body] of atlas.matchAll(
  /<tr\s+id="[^"]+"([^>]*)>([\s\S]*?)<\/tr>/g,
)) {
  if (!attrs.includes("data-biomes")) continue;
  const cells = [...body.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(
    (row) => row[1],
  );
  const name = cells[0]?.match(
    /<strong class="atlas-name">([^<]+)<\/strong>/,
  )?.[1];
  assert.ok(name && cells.length === 4, "Changed Atlas table");
  const biomes = [...cells[1].matchAll(/<span>([^<]+)<\/span>/g)].map((row) =>
    text(row[1]),
  );
  const types = [...cells[3].matchAll(/<span[^>]*>([^<]+)<\/span>/g)].map(
    (row) => text(row[1]),
  );
  const boss = text(cells[2]);
  maps.push({
    name: text(name),
    type: "Regular",
    biomes,
    tags: types,
    boss: /none in the data/i.test(boss) ? undefined : boss,
    available: !cells[0].includes("unverified"),
  });
}
assert.equal(maps.length, 116);
const special = atlas.split("<h2>Special areas</h2>")[1];
assert.ok(special);
for (const [, section, rows] of special.matchAll(
  /<h3>([^<]+)<\/h3>\s*<div[^>]+>\s*<table[^>]*>[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/g,
)) {
  for (const [, body] of rows.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const cells = [...body.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((row) =>
      text(row[1]),
    );
    if (cells.length !== 4) continue;
    const [name, biomes, boss, level] = cells;
    maps.push({
      name,
      type: section,
      biomes: /not listed/i.test(biomes) ? [] : biomes.split(", "),
      boss: /none in the data/i.test(boss) ? undefined : boss,
      levels: level.split(", ").map(Number).filter(Boolean),
      tags: [],
      available: true,
    });
  }
}
for (const [type, list] of [
  ["Regular", names(unlocks)],
  ["Hideouts", names(hideouts)],
]) {
  for (const name of list) {
    const existing = maps.find(
      (row) => normalize(row.name) === normalize(name),
    );
    if (existing)
      Object.assign(existing, { available: true, enabledIn: "1.0.0c" });
    else
      maps.push({
        name,
        type,
        biomes: [],
        tags: [],
        available: true,
        enabledIn: "1.0.0c",
      });
  }
}
const enabledMaps = maps.filter((row) => row.enabledIn);
for (let offset = 0; offset < enabledMaps.length; offset += 4) {
  await Promise.all(
    enabledMaps.slice(offset, offset + 4).map(async (row) => {
      const source = "https://poe2db.tw/us/" + row.name.replaceAll(" ", "_");
      const page = await get(source);
      assert.equal(text(page.match(/<h4>([^<]+)<\/h4>/)?.[1] ?? ""), row.name);
      const stats = page
        .split('<div class="Stats">')[1]
        ?.split('<div class="separator">')[0];
      assert.ok(stats, row.name);
      const property = (label) =>
        text(stats.match(new RegExp(label + ": (.*?)</div>"))?.[1] ?? "");
      const biomes = property("Biomes");
      const boss = property("Boss Fights");
      if (row.type === "Regular") assert.ok(boss && biomes, row.name);
      if (biomes) row.biomes = biomes.split(", ");
      if (boss) row.boss = boss;
      row.detailSource = source;
    }),
  );
}
assert.ok(
  maps.length > 130 &&
    new Set(maps.map((row) => slug(row.name))).size === maps.length,
);

const baseSource = manifest.files.base_items;
const raw = await fs.readFile(directory + "base_items.min.json");
assert.equal(createHash("sha256").update(raw).digest("hex"), baseSource.sha256);
const byId = JSON.parse(raw);
const catalogue = await read("data/releases/" + snapshot + "/catalog.json");
const bases = Object.fromEntries(
  catalogue.entries
    .filter((entry) => entry.kind === "items" && entry.id.startsWith("base:"))
    .flatMap((entry) => {
      const item = byId[entry.id.slice(5)];
      return item?.name === entry.name &&
        item.release_state === "released" &&
        Number.isSafeInteger(item.drop_level) &&
        item.drop_level > 0
        ? [[entry.id, { dropLevel: item.drop_level }]]
        : [];
    }),
);
assert.ok(
  Object.keys(bases).length >= 1400,
  "Missing published item drop levels",
);

const gameplay = await read("data/gameplay-import.local.json");
const uniques = new Map(
  catalogue.entries
    .filter((entry) => entry.props.Rarity === "Unique")
    .map((item) => [normalize(item.name), item]),
);
const encounters = gameplay
  .filter((row) => row.id.startsWith("bulk:gameplay:drops:"))
  .map((row) => row.title.replace(/ — pinnacle encounter drops$/, ""));
const addedSources = [
  "The Vessel of Kulemak",
  "Atziri",
  "Kosis, The Revelation",
  "Omniphobia, Fear Manifest",
];
const lookup = [...encounters, ...addedSources];
const drops = [];
const unverified = [];
for (let offset = 0; offset < lookup.length; offset += 4) {
  await Promise.all(
    lookup.slice(offset, offset + 4).map(async (boss) => {
      const source =
        "https://poe2db.tw/us/" + encodeURIComponent(boss.replaceAll(" ", "_"));
      try {
        const page = await get(source);
        const tab = page.match(
          /href="#([a-z0-9]+Unique)"[^>]*>[^<>]*Unique\s*\/\s*(\d+)/i,
        );
        if (!tab) throw Error("No unique drop list");
        const start = page.indexOf('id="' + tab[1] + '"');
        assert.ok(start >= 0);
        const section = page
          .slice(start + tab[1].length + 'id=""'.length)
          .split(/<div id="[^"]+" class="tab-pane/)[0];
        const names = [
          ...new Set(
            [
              ...section.matchAll(/<span class="uniqueName">([^<]+)<\/span>/g),
            ].map(([, name]) => text(name)),
          ),
        ];
        assert.equal(names.length, Number(tab[2]));
        for (const name of names) {
          const entry = uniques.get(normalize(name));
          if (entry)
            drops.push({
              id: entry.id,
              boss,
              source,
              encounter: encounters.includes(boss) ? slug(boss) : undefined,
            });
        }
      } catch {
        unverified.push(boss);
      }
    }),
  );
}
assert.ok(drops.length >= 20, "Boss drop tables could not be verified");

const file = "data/endgame-reference.json";
await fs.writeFile(
  file + ".tmp",
  JSON.stringify({
    snapshot,
    version: "1.0.0c",
    atlasSource,
    patch: patchMaps.source,
    maps,
    baseSource: baseSource.url,
    bases,
    drops: drops.sort(
      (a, b) => a.boss.localeCompare(b.boss) || a.id.localeCompare(b.id),
    ),
    unverified: unverified.sort(),
  }) + "\n",
);
await fs.rename(file + ".tmp", file);
console.log(
  JSON.stringify({
    maps: maps.length,
    bases: Object.keys(bases).length,
    uniqueDropLinks: drops.length,
    unverified,
  }),
);
