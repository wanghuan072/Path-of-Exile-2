import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import sharp from "sharp";
import { matchesArtwork, LOCAL_ARTWORK_FILE } from "../app/local-artwork.ts";

const root = ".local/game-artwork/";
const folder = root + "preview/";
const read = async (file) => JSON.parse(await fs.readFile(file, "utf8"));
const { id: snapshot } = await read("data/active.json");
const competitor = await read(root + "competitor-audit.json");
assert.equal(
  competitor.snapshot,
  snapshot,
  "Refresh the competitor audit first",
);
const indexed = await read(root + "audit.json");
assert.equal(
  indexed.snapshot,
  snapshot,
  "Refresh the RePoE artwork audit first",
);
const wiki = await read(root + "wiki-audit.json").catch((error) => {
  if (error.code !== "ENOENT") throw error;
});
const kinds = new Set([
  "items",
  "currency",
  "skill-gems",
  "support-gems",
  "campaign-bosses",
  "pinnacle-bosses",
  "campaign-areas",
  "atlas-maps",
]);
const entries = new Map(
  competitor.mappings
    .filter((row) => kinds.has(row.kind))
    .map((row) => [row.id, row]),
);
if (wiki?.snapshot === snapshot) {
  for (const row of wiki.mappings) {
    if (kinds.has(row.kind) && !entries.has(row.id)) {
      entries.set(row.id, { ...row, image: row.url, source: row.sourcePage });
    }
  }
}

for (const row of indexed.entries) {
  if (
    !kinds.has(row.kind) ||
    row.formatInIndex !== "webp" ||
    !row.gameFile?.endsWith(".dds") ||
    entries.has(row.id)
  )
    continue;
  const imagePath = row.gameFile.replace(/\.dds$/, ".webp");
  entries.set(row.id, {
    ...row,
    image:
      "https://repoe-fork.github.io/poe2/" +
      imagePath.split("/").map(encodeURIComponent).join("/"),
  });
}

const bosses = await read(root + "boss-audit.json").catch((error) => {
  if (error.code !== "ENOENT") throw error;
});
if (bosses?.snapshot === snapshot) {
  for (const row of bosses.mappings) entries.set(row.id, row);
}
const screenshots = await read(root + "encounter-screenshot-audit.json").catch(
  (error) => {
    if (error.code !== "ENOENT") throw error;
  },
);
if (screenshots?.snapshot === snapshot) {
  for (const row of screenshots.mappings) {
    if (!entries.has(row.id)) entries.set(row.id, row);
  }
}
const byUrl = Object.groupBy([...entries.values()], (row) => row.image);
const skipWiki = process.argv.includes("--skip-wiki");
const tasks = Object.entries(byUrl).filter(
  ([address]) => !skipWiki || new URL(address).hostname !== "www.poe2wiki.net",
);
const images = {};
const failures = [];
let completed = 0;
let rateLimited = false;
let retryAfter;
await fs.mkdir(folder, { recursive: true });

function imageUrl(value) {
  const url = new URL(value);
  const allowed =
    (url.origin === "https://cdn.poe2db.tw" &&
      /^\/image\/art\//i.test(url.pathname)) ||
    (url.origin === "https://www.pathofexile2wiki.wiki" &&
      url.pathname.startsWith("/_media/")) ||
    (url.origin === "https://www.pathofexile2guide.com" &&
      url.pathname.startsWith("/img/")) ||
    (url.origin === "https://repoe-fork.github.io" &&
      url.pathname.startsWith("/poe2/Art/")) ||
    (url.origin === "https://web.poecdn.com" &&
      /^\/public\/news\/2025-09-18\/wallpapers\/[\w]+\.png$/.test(
        url.pathname,
      )) ||
    (url.origin === "https://nextlevelguides.app" &&
      /^\/_astro\/[\w.-]+\.webp$/.test(url.pathname)) ||
    (url.origin === "https://cdn.mobalytics.gg" &&
      /^\/(?:uploads\/images\/poe-2\/(?:Kosis|Omniphobia_Simulacrum|Trial_of_Suffering)\.png|assets\/poe-2\/images\/guides\/trialmaster\/Avoid\.png)$/.test(
        url.pathname,
      )) ||
    (url.origin === "https://ninthskygames.com" &&
      /^\/img\/poe2\/guides\/(?:poe2-trial-of-the-sekhemas\/zarokh|poe2-pinnacle-bosslar\/(?:bodach-emerges|aberration|king-in-the-mists))\.avif$/.test(
        url.pathname,
      )) ||
    (url.origin === "https://www.poe2forge.com" &&
      /^\/img\/official\/(?:pt-a1-(?:count-geonor-human|king-in-the-mists)|act[56]-[a-z0-9-]+)\.webp$/.test(
        url.pathname,
      )) ||
    (url.origin === "https://www.poe2wiki.net" &&
      /^\/images\/[0-9a-f]\/[0-9a-f]{2}\/(?:[\w.,'()!-]|%(?!2f|5c)[a-f0-9]{2})+\.(?:jpe?g|png)$/i.test(
        url.pathname,
      ));
  assert.ok(
    allowed &&
      /\.(?:webp|png|jpe?g|avif)$/i.test(url.pathname) &&
      !url.search &&
      !url.hash,
  );
  return url;
}

async function readImage(url, file, checksum) {
  const cached = await fs.readFile(file).catch((error) => {
    if (error.code !== "ENOENT") throw error;
  });
  if (cached) return { bytes: cached, cached: true };
  if (rateLimited) throw Error("Source requested a pause.");
  const response = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  if (response.status === 429) {
    rateLimited = true;
    retryAfter = response.headers.get("retry-after");
  }
  if (!response.ok) throw Error("HTTP " + response.status);
  const extension = url.pathname.split(".").at(-1).toLowerCase();
  const mime = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
    avif: "image/avif",
  }[extension];
  const convert = extension !== "webp";
  const limit = convert ? 16_000_000 : 5_000_000;
  if (response.headers.get("content-type")?.split(";")[0] !== mime)
    throw Error("Unexpected image format.");
  if (Number(response.headers.get("content-length")) > limit)
    throw Error("Image exceeds the download limit.");
  const original = Buffer.from(await response.arrayBuffer());
  if (original.length > limit) throw Error("Image exceeds the download limit.");
  if (
    checksum &&
    createHash(checksum.length === 40 ? "sha1" : "sha256")
      .update(original)
      .digest("hex") !== checksum
  )
    throw Error("Source differs from the reviewed screenshot.");
  const bytes = convert
    ? await sharp(original, { limitInputPixels: 16_777_216 })
        .resize({ width: 1440, withoutEnlargement: true })
        .webp({ quality: 86 })
        .toBuffer()
    : original;
  return { bytes, cached: false };
}

for (let start = 0; start < tasks.length; start += 6) {
  await Promise.all(
    tasks.slice(start, start + 6).map(async ([address, rows]) => {
      try {
        const url = imageUrl(address);
        if (
          rows.length > 1 &&
          !rows.every(
            (row) => row.gameFile && row.gameFile === rows[0].gameFile,
          )
        )
          throw Error("Unrelated entries point to the same image.");
        const checksum = rows[0].sha256 ?? rows[0].sha1;
        const cacheKey = checksum ? `${url.href}#${checksum}` : url.href;
        const name =
          createHash("sha256").update(cacheKey).digest("hex") + ".webp";
        const file = folder + name;
        const { bytes, cached } = await readImage(url, file, checksum);
        if (bytes.length > 5_000_000) throw Error("Image exceeds 5 MB.");
        const { format, width, height, pages } = await sharp(bytes, {
          limitInputPixels: 16_777_216,
        }).metadata();
        if (format !== "webp" || !width || !height || (pages ?? 1) !== 1)
          throw Error("Invalid still image.");
        if (!cached) {
          await fs.writeFile(file + ".tmp", bytes);
          await fs.rename(file + ".tmp", file);
        }
        for (const row of rows) {
          images[row.id] = {
            file: name,
            name: row.name,
            kind: row.kind,
            width,
            height,
            source: row.source,
            credit:
              row.credit ??
              (row.kind === "pinnacle-bosses"
                ? "Gameplay capture by Arkk, via PoE2 Guide · Game © Grinding Gear Games"
                : "Game artwork © Grinding Gear Games"),
            origin: url.href,
          };
        }
      } catch (error) {
        failures.push({
          address,
          ids: rows.map((row) => row.id),
          error: error.message,
        });
      }
    }),
  );
  completed += Math.min(6, tasks.length - start);
  if (completed % 150 === 0)
    console.log(`${completed}/${tasks.length} source images checked.`);
  if (rateLimited) break;
}

const manifest = folder + "manifest.json";
const old = await read(manifest).catch((error) => {
  if (error.code !== "ENOENT") throw error;
});
// A partial download must not discard still-valid images from a prior release.
const catalog = await read("data/releases/" + snapshot + "/catalog.json");
const current = new Map(catalog.entries.map((entry) => [entry.id, entry]));
const retained = Object.entries(old?.images ?? {}).filter(
  ([id, asset]) =>
    LOCAL_ARTWORK_FILE.test(asset?.file) &&
    matchesArtwork(id, asset, current.get(id)),
);
const published = { ...Object.fromEntries(retained), ...images };
await fs.writeFile(
  manifest + ".tmp",
  JSON.stringify({ snapshot, images: published, failures }, null, 2) + "\n",
);
await fs.rename(manifest + ".tmp", manifest);
console.log(
  JSON.stringify({
    matched: entries.size,
    shown: Object.keys(published).length,
    counts: Object.fromEntries(
      Object.entries(
        Object.groupBy(Object.values(published), (image) => image.kind),
      ).map(([kind, rows]) => [kind, rows.length]),
    ),
    failures: failures.length,
    ...(rateLimited && { rateLimited, retryAfter }),
  }),
);
