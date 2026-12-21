import fs from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import sharp from "sharp";
import {
  LOCAL_ARTWORK_DIRECTORY,
  LOCAL_ARTWORK_FILE,
  matchesArtwork,
} from "../app/local-artwork.ts";
import { compileTree } from "./compile-tree.ts";

const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const { id } = read("data/active.json");
const catalog = read("data/releases/" + id + "/catalog.json");
const entries = new Map(catalog.entries.map((e) => [e.id, e]));
const folder = "data/artwork/";
const prefix = "/images/game/";
const pack = process.argv.includes("--pack");
const seen = new Map();

async function inspect(file) {
  if (seen.has(file)) return seen.get(file);
  const bytes = fs.readFileSync(file);
  const image = sharp(bytes, { failOn: "warning" });
  const { format, width, height, pages } = await image.metadata();
  assert(format === "webp" && width && height && (pages ?? 1) === 1, file);
  if (!process.argv.includes("--check")) await image.raw().toBuffer();
  const name = digest(bytes) + ".webp";
  const target = "public" + prefix + name;
  if (pack && file.startsWith(LOCAL_ARTWORK_DIRECTORY)) {
    if (!fs.existsSync(target)) fs.writeFileSync(target, bytes, { flag: "wx" });
    else
      assert(fs.readFileSync(target).equals(bytes), "Damaged image " + target);
  } else assert.equal(file, target, "Unexpected image digest");
  const result = { width, height, name };
  seen.set(file, result);
  return result;
}
function save(file, data) {
  fs.writeFileSync(folder + file + ".tmp", JSON.stringify(data) + "\n");
  fs.renameSync(folder + file + ".tmp", folder + file);
}
if (pack) {
  fs.mkdirSync(folder, { recursive: true });
  fs.mkdirSync("public" + prefix, { recursive: true });
  const manifest = read(LOCAL_ARTWORK_DIRECTORY + "manifest.json");
  const images = {};
  for (const [key, asset] of Object.entries(manifest.images)) {
    if (!matchesArtwork(key, asset, entries.get(key))) continue;
    assert(LOCAL_ARTWORK_FILE.test(asset.file));
    const image = await inspect(LOCAL_ARTWORK_DIRECTORY + asset.file);
    assert(image.width === asset.width && image.height === asset.height, key);
    const { name, kind, credit, source, width, height } = asset;
    images[key] = {
      name,
      kind,
      credit,
      source,
      width,
      height,
      src: prefix + image.name,
    };
  }
  const sheet = read(".local/tree-reference/" + catalog.commit + ".json");
  assert(LOCAL_ARTWORK_FILE.test(sheet.file));
  const sprite = await inspect(LOCAL_ARTWORK_DIRECTORY + sheet.file);
  const reference = compileTree(id, catalog.commit, {
    ...sheet,
    file: sprite.name,
  });
  assert(
    reference && Object.keys(reference.icons).length > 0,
    "Tree compilation failed",
  );
  assert(Object.keys(images).length);
  save("tree.json", { commit: catalog.commit, reference });
  save("entities.json", images);
  console.log("Pack complete");
}
const images = read(folder + "entities.json");
const tree = read(folder + "tree.json");
assert.equal(
  tree.commit,
  catalog.commit,
  "Refresh artwork after a tree change",
);
const counts = {};
const files = new Set();
async function verify(src) {
  assert(
    src.startsWith(prefix) && LOCAL_ARTWORK_FILE.test(src.slice(prefix.length)),
    src,
  );
  files.add(src);
  return inspect("public" + src);
}
for (const [key, asset] of Object.entries(images)) {
  const img = await verify(asset.src);
  assert(img.width === asset.width && img.height === asset.height, key);
  if (matchesArtwork(key, asset, entries.get(key)))
    counts[asset.kind] = (counts[asset.kind] ?? 0) + 1;
}
const sprite = await verify(tree.reference.artwork);
for (const frame of Object.values(tree.reference.icons)) {
  const { x, y, w, h } = frame;
  assert(
    x >= 0 &&
      y >= 0 &&
      w > 0 &&
      h > 0 &&
      x + w <= sprite.width &&
      y + h <= sprite.height,
    "Invalid sprite bounds",
  );
}
for (const kind of [
  "items",
  "currency",
  "skill-gems",
  "support-gems",
  "campaign-bosses",
  "pinnacle-bosses",
  "atlas-maps",
  "campaign-areas",
])
  assert(counts[kind] > 0, kind);
console.log({
  counts,
  files: files.size,
  treeIcons: Object.keys(tree.reference.icons).length,
});
