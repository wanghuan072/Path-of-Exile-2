import assert from "node:assert/strict";
import fs from "node:fs/promises";

const root = ".local/game-artwork/";
const read = async (file) => JSON.parse(await fs.readFile(root + file, "utf8"));
const [{ snapshot, entries }, prior] = await Promise.all([
  read("audit.json"),
  read("preview/manifest.json").catch((error) => {
    if (error.code !== "ENOENT") throw error;
  }),
]);
const alreadyShown = prior?.snapshot === snapshot ? prior.images : {};
const endpoint = "https://www.poe2wiki.net/w/api.php";
const monsterCategory = "Unique monster screenshots";
const areaCategory = "Area screenshots";
const mapCategory = "Map screenshots";
const atlasCategory = "Atlas screenshots";

async function wiki(params) {
  const url = new URL(endpoint);
  url.search = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    ...params,
  });
  const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
  assert.ok(response.ok, "PoE2 Wiki returned " + response.status);
  const body = await response.json();
  assert.ok(body.query && !body.error, "Missing PoE2 Wiki query result");
  return body;
}

const categories = new Map(
  await Promise.all(
    [monsterCategory, areaCategory, mapCategory, atlasCategory].map(
      async (category) => {
        const result = await wiki({
          list: "categorymembers",
          cmtitle: "Category:" + category,
          cmtype: "file",
          cmlimit: "500",
        });
        assert.ok(!result.continue, "Screenshot category exceeded batch size");
        return [
          category,
          result.query.categorymembers.map((file) => file.title),
        ];
      },
    ),
  ),
);

const normalize = (name) =>
  name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
const areaName = (name) => normalize(name.replace(/^the /i, ""));
const fileStem = (file) =>
  file.replace(/^File:/, "").replace(/\.(?:png|jpe?g)$/i, "");
const bosses = entries.filter((row) =>
  ["campaign-bosses", "pinnacle-bosses"].includes(row.kind),
);
// Short filenames confirmed by the named encounter page and the depicted phase.
const reviewedBossFiles = {
  "campaign:1:Count Geonor:Ogham Manor": "File:Count Geonor Agnar circle.jpg",
  "campaign:2:Jamanra, the Abomination:Dreadnought":
    "File:JamanraAbomination.png",
  "campaign:2:Azmadi, the Faridun Prince:Arid Reservoir":
    "File:AzmadiFaridunPrince.png",
  "campaign:2:Elzarah, the Cobra Lord:Serpent Clan Stronghold":
    "File:ElzarahCobraLord.png",
  "campaign:2:Vornas, the Fell Flame:Fortified Gate":
    "File:VornasFellFlame.png",
  "campaign:3:Rakkar, the Frozen Talon:Menacing Ritual Site":
    "File:RakkarFrozenTalon.png",
  "campaign:3:Lythara, the Wayward Spear:Foreboding Village":
    "File:LytharaWaywardSpear.png",
};
const selected = new Map();
const pendingBosses = bosses.filter(
  (row) =>
    !alreadyShown[row.id] &&
    bosses.filter((boss) => normalize(boss.name) === normalize(row.name))
      .length === 1,
);
for (let offset = 0; offset < pendingBosses.length; offset += 20) {
  const rows = pendingBosses.slice(offset, offset + 20);
  const result = await wiki({
    prop: "images",
    imlimit: "500",
    redirects: "1",
    titles: rows.map((row) => row.name).join("|"),
  });
  assert.ok(!result.continue, "Encounter image metadata exceeded batch size");
  for (const row of rows) {
    const target =
      result.query.redirects?.find((alias) => alias.from === row.name)?.to ??
      row.name;
    if (normalize(target) !== normalize(row.name)) continue;
    const page = result.query.pages.find((value) => value.title === target);
    const files = (page?.images ?? [])
      .map((file) => file.title)
      .filter(
        (file) =>
          categories.get(monsterCategory).includes(file) &&
          (file === reviewedBossFiles[row.id] ||
            normalize(fileStem(file)) === normalize(row.name)),
      );
    if (files.length)
      selected.set(row.id, { row, files, label: "Boss screenshot" });
  }
}

for (const row of entries.filter((entry) => entry.kind === "campaign-areas")) {
  const sameArea = entries.filter(
    (entry) =>
      entry.kind === row.kind && areaName(entry.name) === areaName(row.name),
  );
  if (sameArea.length !== 1) continue;
  const files = categories
    .get(areaCategory)
    .filter(
      (file) =>
        / area screenshot(?: \d+)?\.(?:png|jpe?g)$/i.test(file) &&
        areaName(fileStem(file).replace(/ area screenshot(?: \d+)?$/i, "")) ===
          areaName(row.name),
    );
  if (files.length)
    selected.set(row.id, { row, files, label: "Campaign area screenshot" });
}

for (const row of entries.filter((entry) => entry.kind === "atlas-maps")) {
  const files = categories
    .get(mapCategory)
    .filter(
      (file) =>
        areaName(fileStem(file).replace(/ map$/i, "")) === areaName(row.name),
    );
  if (files.length) {
    selected.set(row.id, { row, files, label: "Example in-game map layout" });
    continue;
  }
  const nodes = categories
    .get(atlasCategory)
    .filter(
      (file) =>
        / (?:atlas|anomaly|overworld)\.(?:png|jpe?g)$/i.test(file) &&
        areaName(
          fileStem(file).replace(/ (?:atlas|anomaly|overworld)$/i, ""),
        ) === areaName(row.name),
    );
  if (nodes.length)
    selected.set(row.id, { row, files: nodes, label: "Atlas node screenshot" });
}

const files = [...new Set([...selected.values()].flatMap((row) => row.files))];
const metadata = new Map();
for (let offset = 0; offset < files.length; offset += 25) {
  const result = await wiki({
    prop: "imageinfo|categories",
    iiprop: "url|size|mime|sha1",
    cllimit: "100",
    clcategories: "Category:Files copyright of Grinding Gear Games",
    titles: files.slice(offset, offset + 25).join("|"),
  });
  assert.ok(!result.continue, "Image info exceeded batch size");
  for (const page of result.query.pages) {
    const [info] = page.imageinfo ?? [];
    if (
      page.categories?.length &&
      info &&
      info.size <= 16_000_000 &&
      ["image/png", "image/jpeg"].includes(info.mime) &&
      /^[a-f0-9]{40}$/.test(info.sha1)
    ) {
      metadata.set(page.title, info);
    }
  }
}

const mappings = [];
const seen = new Set();
for (const { row, files, label } of selected.values()) {
  const image = files
    .map((file) => metadata.get(file))
    .filter(Boolean)
    .sort((a, b) => b.width * b.height - a.width * a.height)[0];
  if (!image || seen.has(image.sha1)) continue;
  seen.add(image.sha1);
  mappings.push({
    id: row.id,
    name: row.name,
    kind: row.kind,
    page: row.page,
    image: image.url,
    source: image.descriptionurl,
    sha1: image.sha1,
    credit: label + " via PoE2 Wiki · Game © Grinding Gear Games",
  });
}
const output = root + "encounter-screenshot-audit.json";
const previous = await read("encounter-screenshot-audit.json").catch(
  (error) => {
    if (error.code !== "ENOENT") throw error;
  },
);
const combined = new Map(
  (previous?.snapshot === snapshot ? previous.mappings : []).map((row) => [
    row.id,
    row,
  ]),
);
for (const row of mappings) combined.set(row.id, row);
await fs.writeFile(
  output + ".tmp",
  JSON.stringify({ snapshot, mappings: [...combined.values()] }, null, 2) +
    "\n",
);
await fs.rename(output + ".tmp", output);
console.log(
  Object.fromEntries(
    Object.entries(
      Object.groupBy([...combined.values()], (row) => row.kind),
    ).map(([kind, rows]) => [kind, rows.length]),
  ),
);
