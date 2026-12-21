import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import {
  atlasArtId,
  campaignAreaArtId,
  campaignArtId,
  pinnacleArtId,
} from "../app/entity-art-keys.ts";

const read = async (file) => JSON.parse(await fs.readFile(file, "utf8"));
const { id } = await read("data/active.json");
assert.match(id, /^[a-zA-Z0-9_-]+$/);
const release = "data/releases/" + id + "/";
const [catalog, assets, campaign, gameplay, areas, atlas] = await Promise.all([
  read(release + "catalog.json"),
  read(release + "assets.json"),
  read("data/campaign-encounters.json"),
  read("data/gameplay-import.local.json").catch((error) => {
    if (error.code === "ENOENT") return [];
    throw error;
  }),
  read("data/campaign-areas.json"),
  read("data/endgame-reference.json"),
]);
const byId = new Map(assets.map((asset) => [asset.id, asset]));
const categories = new Set([
  "items",
  "currency",
  "skill-gems",
  "support-gems",
  "bosses",
]);
const candidates = catalog.entries
  .filter((e) => categories.has(e.kind))
  .map((entry) => {
    const meta = byId.get(entry.id);
    return {
      id: entry.id,
      name: entry.name,
      kind: entry.kind,
      page: entry.href,
      ...(meta && { gameFile: meta.file }),
      ...(meta?.match && {
        source: "https://repoe-fork.github.io/poe2/index.json",
        formatInIndex: meta.match,
      }),
    };
  });
for (const row of campaign.items) {
  candidates.push({
    id: campaignArtId(row.act, row.name, row.location),
    name: row.name,
    kind: "campaign-bosses",
    location: row.location,
    page: "/campaign/act-" + row.act + "#encounters",
    source: campaign.source,
  });
}
const pinnacleSource = "https://www.pathofexile2guide.com/pinnacle-bosses/";
const slugOf = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
for (const area of areas.areas) {
  candidates.push({
    id: campaignAreaArtId(area.act, area.name),
    name: area.name,
    kind: "campaign-areas",
    page: "/campaign/act-" + area.act + "#area-" + slugOf(area.name),
    source: areas.source,
  });
}
for (const map of atlas.maps) {
  candidates.push({
    id: atlasArtId(map.name),
    name: map.name,
    kind: "atlas-maps",
    page: "/endgame/maps/" + slugOf(map.name),
    source: map.detailSource ?? atlas.atlasSource,
  });
}
const pinnacleNames = [
  ...gameplay
    .filter((e) => e.id.startsWith("bulk:gameplay:drops:"))
    .map((e) => e.title.replace(/ — pinnacle encounter drops$/, "")),
  "Atziri",
  "The Vessel of Kulemak",
  "Kosis, The Revelation",
  "Omniphobia, Fear Manifest",
];
for (const name of pinnacleNames) {
  const slug = slugOf(name);
  candidates.push({
    id: pinnacleArtId(slug),
    name,
    kind: "pinnacle-bosses",
    page: "/database/bosses/loot/" + slug,
    source: pinnacleSource,
  });
}

const [command = "audit", approvalPath, imageDir] = process.argv.slice(2);
assert.ok(
  command === "audit" || (command === "publish" && approvalPath && imageDir),
  "Use audit, or publish <approved-list.json> <approved-image-directory>",
);
const registryPath = release + "approved-artwork.json";

if (command === "publish") {
  const approval = await read(approvalPath);
  assert.equal(
    approval.snapshot,
    id,
    "Approval list must match the active catalogue",
  );
  assert.ok(Array.isArray(approval.images));
  const identities = new Map(candidates.map((entry) => [entry.id, entry]));
  const published = new Map();
  const seen = new Map();
  const imageBytes = new Map();
  const folder = await fs.realpath(imageDir);
  for (const asset of approval.images) {
    const entity = identities.get(asset.id);
    assert.ok(
      entity &&
        entity.name === asset.name &&
        asset.gameFile === entity.gameFile,
      "Artwork identity mismatch: " + asset.id,
    );
    assert.ok(!published.has(asset.id), "Repeated entity: " + asset.id);
    assert.ok(
      typeof asset.file === "string" &&
        /^[a-zA-Z0-9_-]+\.(png|webp|jpe?g)$/i.test(asset.file),
    );
    assert.ok(
      /^https:\/\/[^\s]+$/i.test(asset.source) &&
        asset.credit?.trim() &&
        asset.permission?.trim(),
      "Missing source, credit or commercial-use permission reference: " +
        asset.id,
    );
    const image = await fs.realpath(path.join(folder, asset.file));
    assert.equal(path.dirname(image), folder);
    const bytes = await fs.readFile(image);
    assert.ok(
      bytes.length <= 5_000_000,
      "Artwork file exceeds 5 MB: " + asset.file,
    );
    const hash = createHash("sha256").update(bytes).digest("hex");
    assert.equal(
      hash,
      asset.sha256,
      "Approved image bytes changed: " + asset.file,
    );
    const previous = seen.get(hash);
    assert.ok(
      !previous || (entity.gameFile && previous.gameFile === entity.gameFile),
      "The same image was assigned to unrelated entities: " + asset.id,
    );
    seen.set(hash, entity);
    const { format, width, height, pages } = await sharp(bytes).metadata();
    assert.ok(
      ["png", "webp", "jpeg"].includes(format) &&
        width > 0 &&
        height > 0 &&
        width <= 4096 &&
        height <= 4096 &&
        (pages ?? 1) === 1,
      "Invalid still image: " + asset.file,
    );
    const src =
      "/images/game/" + hash + "." + (format === "jpeg" ? "jpg" : format);
    imageBytes.set(src, bytes);
    published.set(asset.id, {
      name: entity.name,
      src,
      width,
      height,
      source: asset.source,
      credit: asset.credit,
    });
  }
  if (imageBytes.size) {
    await fs.mkdir("public/images/game", { recursive: true });
    for (const [src, bytes] of imageBytes)
      await fs.writeFile("public" + src, bytes);
  }
  await fs.writeFile(
    registryPath + ".tmp",
    JSON.stringify(Object.fromEntries(published), null, 2) + "\n",
  );
  await fs.rename(registryPath + ".tmp", registryPath);
  console.log(
    published.size + " approved mappings published to the local site",
  );
}

const existing = await read(registryPath).catch((error) => {
  if (error.code === "ENOENT") return {};
  throw error;
});
const report = candidates.map((entry) => ({
  ...entry,
  status: Object.hasOwn(existing, entry.id)
    ? "approved"
    : entry.formatInIndex
      ? "indexed-rights-unconfirmed"
      : "no-approved-image",
}));
await fs.mkdir(".local/game-artwork", { recursive: true });
await fs.writeFile(
  ".local/game-artwork/audit.json",
  JSON.stringify({ snapshot: id, entries: report }, null, 2) + "\n",
);
console.log(
  Object.fromEntries(
    Object.entries(Object.groupBy(report, (entry) => entry.kind)).map(
      ([kind, rows]) => [
        kind,
        {
          entities: rows.length,
          indexed: rows.filter((row) => row.formatInIndex).length,
          approved: rows.filter((row) => row.status === "approved").length,
        },
      ],
    ),
  ),
);
