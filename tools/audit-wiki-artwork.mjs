import assert from "node:assert/strict";
import fs from "node:fs/promises";

const wiki = new URL("https://www.pathofexile2wiki.wiki/");
const directory = ".local/game-artwork/";
const audit = JSON.parse(await fs.readFile(directory + "audit.json", "utf8"));
const catalogue = JSON.parse(
  await fs.readFile(
    "data/releases/" + audit.snapshot + "/catalog.json",
    "utf8",
  ),
);
const classes = catalogue.entries.filter((entry) => entry.kind === "classes");
const entities = [
  ...audit.entries,
  ...classes.map(({ id, kind, name, href }) => ({
    id,
    name,
    kind,
    page: href,
  })),
];
const normalize = (value) =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const decode = (value) =>
  value.replace(/&(?:#x27|#39|apos|amp|quot);/gi, (entity) =>
    entity === "&amp;" ? "&" : entity === "&quot;" ? '"' : "'",
  );
const normalized = entities.map((entry) => ({
  entry,
  name: normalize(entry.name),
}));
const terms = new URL("terms", wiki).href;

async function readPage(url) {
  assert.equal(new URL(url).origin, wiki.origin);
  const response = await fetch(url, {
    signal: AbortSignal.timeout(16000),
    redirect: "error",
  });
  if (response.status === 429)
    throw Error("Wiki rate limit. The previous audit was kept.");
  assert.ok(response.ok, `Wiki HTTP ${response.status} at ${url}`);
  return response.text();
}

const sitemap = await readPage(new URL("sitemap.xml", wiki));
const pages = [
  ...new Set(
    [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url),
  ),
];
assert.ok(
  pages.length >= 20 && pages.length <= 250,
  "Unexpected Wiki sitemap size",
);

function images(html, sourcePage) {
  return [...html.matchAll(/<img\b[^>]*>/gi)].flatMap(([tag]) => {
    const src = tag.match(/\bsrc="([^"]+)"/i)?.[1];
    const alt = tag.match(/\balt="([^"]+)"/i)?.[1];
    if (!src || !alt) return [];
    const image = new URL(decode(src), sourcePage);
    if (
      image.origin !== wiki.origin ||
      !/^\/_media\/[a-f0-9]+-\d+\.webp$/i.test(image.pathname)
    )
      return [];
    return [{ url: image.href, alt: decode(alt), sourcePage }];
  });
}

const candidates = new Map();
const pageErrors = [];
function remember(entity, image, evidence) {
  const key = entity.id + "|" + image.url;
  if (candidates.has(key)) return;
  candidates.set(key, {
    id: entity.id,
    name: entity.name,
    kind: entity.kind,
    page: entity.page,
    ...(entity.gameFile && { gameFile: entity.gameFile }),
    ...image,
    evidence,
    status: "permission-unconfirmed",
  });
}

for (let start = 0; start < pages.length; start += 4) {
  await Promise.all(
    pages.slice(start, start + 4).map(async (page) => {
      let html;
      try {
        html = await readPage(page);
      } catch (error) {
        if (/Wiki rate limit/.test(error.message)) throw error;
        pageErrors.push({ page, error: error.message });
        return;
      }
      const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? "";
      const collection = new URL(page).pathname;
      if (collection === "/items" || collection === "/classes") {
        for (const [, , card] of main.matchAll(
          /<(article|a) class="list-card"[^>]*>([\s\S]*?)<\/\1>/g,
        )) {
          const title = card.match(
            /<h2[^>]*class="record-title"[^>]*>\s*<span>([^<]+)<\/span>/,
          )?.[1];
          if (!title) continue;
          const name = normalize(decode(title));
          const matches = normalized.filter(
            (row) =>
              row.name === name &&
              (collection === "/classes"
                ? row.entry.kind === "classes"
                : ["items", "currency"].includes(row.entry.kind)),
          );
          if (matches.length !== 1) continue;
          for (const image of images(card, page)) {
            if (!(" " + normalize(image.alt) + " ").includes(" " + name + " "))
              continue;
            remember(
              matches[0].entry,
              image,
              "Exact entity name in both catalogue card and image alt text",
            );
          }
        }
      }
      for (const image of images(main, page)) {
        const label = normalize(image.alt);
        const eligible = /\b(?:skill|support) (?:gem |)icon\b/.test(label)
          ? ["skill-gems", "support-gems"]
          : /\b(?:boss fight|boss portrait|in game boss)\b/.test(label)
            ? ["campaign-bosses", "pinnacle-bosses", "bosses"]
            : [];
        const matches = normalized.filter(
          (row) =>
            eligible.includes(row.entry.kind) &&
            (" " + label + " ").includes(" " + row.name + " "),
        );
        if (matches.length === 1)
          remember(
            matches[0].entry,
            image,
            "Exact entity name and image type in Wiki alt text",
          );
      }
    }),
  );
}
assert.ok(
  pageErrors.length <= 10,
  "Too many pages were unavailable. The previous audit was kept.",
);

const byImage = new Map();
for (const row of candidates.values()) {
  const ids = byImage.get(row.url) ?? new Set();
  ids.add(row.id);
  byImage.set(row.url, ids);
}
const mappings = [...candidates.values()].filter(
  (row) => byImage.get(row.url).size === 1,
);
const unmatched = entities
  .filter((entry) => !mappings.some((row) => row.id === entry.id))
  .map(({ id, name, kind, page }) => ({ id, name, kind, page }));
const report = {
  wiki: wiki.href,
  terms,
  snapshot: audit.snapshot,
  pagesInspected: pages.length - pageErrors.length,
  pageErrors,
  mappings,
  unmatched,
};
const output = directory + "wiki-audit.json";
await fs.writeFile(output + ".tmp", JSON.stringify(report, null, 2) + "\n");
await fs.rename(output + ".tmp", output);
console.log(
  JSON.stringify({
    pagesInspected: report.pagesInspected,
    unavailable: pageErrors.length,
    candidates: Object.fromEntries(
      Object.entries(Object.groupBy(mappings, (row) => row.kind)).map(
        ([kind, rows]) => [kind, new Set(rows.map((row) => row.id)).size],
      ),
    ),
    unmatched: unmatched.length,
  }),
);
