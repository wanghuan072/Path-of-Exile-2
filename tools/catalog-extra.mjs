import fs from "node:fs";
import sharp from "sharp";
import { execFileSync } from "node:child_process";
const get = (url) =>
  execFileSync("curl", ["-fsSL", "--max-time", "45", "--retry", "2", url], {
    maxBuffer: 32000000,
  });
const read = (p) => JSON.parse(fs.readFileSync(p));
const { id } = read("data/active.json"),
  dir = "data/releases/" + id + "/",
  a = read(dir + "catalog.json"),
  rules = read(dir + "crafting-rules.local.json");
const raw = "data/raw/" + id + "/",
  tree = read(raw + "tree.json"),
  bases = read(raw + "base_items.min.json");
const revision = "4ca8cb203a5220c38c9be970bf7124c62391b790",
  url =
    "https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/" +
    revision +
    "/src/Data/";
const extra = {},
  art = {};
for (let [k, e] of Object.entries(bases))
  if (
    e.release_state === "released" &&
    ["SoulCore", "Omen", "StackableCurrency"].includes(e.item_class)
  )
    extra[k] = {
      name: e.name,
      level: e.drop_level,
      stack: e.properties.stack_size,
    };
let name = "",
  slot = "",
  effects = {};
for (let line of get(url + "ModRunes.lua")
  .toString()
  .split(/\r?\n/)) {
  let m = line.match(/^(\t{1,2})\["([^"]+)"\] = \{/);
  if (m) {
    if (m[1].length === 1) {
      name = m[2];
      slot = "";
    } else slot = m[2];
    continue;
  }
  let v = line.match(/^\t{4}"([^"]+)",/);
  if (name && slot && v) ((effects[name] ??= {})[slot] ??= []).push(v[1]);
}
for (const [k, e] of Object.entries(extra))
  if (bases[k].item_class === "SoulCore" && Object.hasOwn(effects, e.name))
    e.effects = effects[e.name];
for (const line of get(url + "Essence.lua")
  .toString()
  .split(/\r?\n/)) {
  const row = line.match(/\["([^"]+)"\] = \{ name = "([^"]+)"/);
  if (!row || extra[row[1]]?.name !== row[2]) continue;
  let table = {};
  for (let [, s, key] of line.matchAll(/\["([^"]+)"\] = "([^"]+)"/g)) {
    let text = rules.mods["mod:" + key]?.text;
    if (text)
      table[s] = [text.replace(/\[([^\]]+)\]/g, (_, x) => x.split("|").at(-1))];
  }
  if (Object.keys(table).length) extra[row[1]].effects = table;
}
const counts = () => Object.values(extra).filter((e) => e.effects).length;
console.log("Slot tables", counts());
if (counts() < 100) throw Error("Partial tables");
fs.mkdirSync("public/images/branches", { recursive: true });
for (let c of tree.classes.filter((c) => c.ascendancies.length)) {
  let src =
    "https://raw.githubusercontent.com/grindinggear/poe2-skilltree-export/" +
    a.commit +
    "/assets/background-" +
    c.name.toLowerCase();
  try {
    let frames = JSON.parse(get(src + ".json")).frames,
      buf = get(src + ".webp");
    for (let b of c.ascendancies) {
      let n = b.id.match(/\d+$/)?.[0],
        f = frames["class" + c.name + ":Class" + n]?.frame;
      if (!f || !b.image || !a.nodes.some((p) => p.branch === b.id)) continue;
      let file = "/images/branches/" + b.id + ".webp";
      await sharp(buf)
        .extract({ left: f.x, top: f.y, width: f.w, height: f.h })
        .resize(640)
        .webp({ quality: 85 })
        .toFile("public" + file);
      art[b.id] = file;
    }
    console.log(c.name, Object.keys(art).length);
  } catch (e) {
    throw new Error("Incomplete portraits for "+c.name,{cause:e});
  }
}
if (!Object.keys(art).length) throw Error("No portraits");
const file = "data/catalog-extra.json";
fs.writeFileSync(
  file + ".tmp",
  JSON.stringify({ revision, commit: a.commit, id, extra, art }),
);
fs.renameSync(file + ".tmp", file);
