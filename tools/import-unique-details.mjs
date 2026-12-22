import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";

const revision = process.argv[2] ?? "fe64d19f40608af7595d4a737441c7651aa33e2f";
assert.match(revision, /^[a-f0-9]{40}$/);
const repo = "https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2";
const raw =
  "https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/" +
  revision +
  "/";
const output = process.argv.includes("--review")
  ? "data/unique-review.tmp"
  : "data/unique-details.json";
const normalize = (name) =>
  name.normalize("NFKC").replace(/[’‘]/g, "'").trim().toLowerCase();

async function get(path) {
  const response = await fetch(raw + path, {
    signal: AbortSignal.timeout(20000),
  });
  assert.equal(response.status, 200, path);
  return response.text();
}

function readItem(body, source) {
  const [name, base, ...lines] = body
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim());
  if (!name || !base || base.includes(":") || base.startsWith("{")) return;
  const versions = lines
    .filter((l) => l.startsWith("Version: "))
    .map((l) => l.slice(9));
  const currentVersion =
    versions.findIndex((v) => /^current$/i.test(v)) + 1 ||
    Number(lines.find((l) => l.startsWith("Selected Version: "))?.slice(18));
  const variants = lines
    .filter((line) => line.startsWith("Variant: "))
    .map((line, index) => ({ name: line.slice(9), id: index + 1 }));
  const current = variants.find((variant) => /^current$/i.test(variant.name));
  const indexes = new Set(
    variants
      .filter((variant) => !/^pre |legacy|^old\b/i.test(variant.name))
      .map((v) => v.id),
  );
  if (current) indexes.add(current.id);
  const byLine = (key) =>
    lines.find((line) => line.startsWith(key))?.slice(key.length);
  const obtained = byLine("Source: ")?.replace(
    /\b(?:normal|magic|rare|unique|gem|currency)\{([^}]+)\}/g,
    "$1",
  );
  const implicitCount = Number(byLine("Implicits: ") ?? 0);
  let parsedModifier = 0;
  const modifiers = [];
  for (const line of lines) {
    if (!line || /^[\w ]+: |^--/.test(line)) continue;
    const tags = [...line.matchAll(/\{([^{}]+)\}/g)];
    const text = line.replace(/^(?:\{[^{}]+\})+/, "").trim();
    const implicit = parsedModifier++ < implicitCount;
    const version = tags.find((t) => t[1].startsWith("version:"));
    if (
      version &&
      !version[1].slice(8).split(",").map(Number).includes(currentVersion)
    )
      continue;
    if (!text || /\{[^{}]+\}/.test(text)) continue;
    if (
      tags.some(
        (tag) =>
          !/^(?:version|tags|variant|group|range|crafted|fractured)(?::|$)/.test(
            tag[1],
          ),
      )
    )
      continue;
    if (tags.some((tag) => /^(?:crafted|fractured)/.test(tag[1]))) continue;
    const limited = tags.find((tag) => tag[1].startsWith("variant:"));
    const applicable = limited
      ? variants.filter(
          (v) =>
            limited[1].slice(8).split(",").map(Number).includes(v.id) &&
            indexes.has(v.id),
        )
      : [];
    if (limited && !applicable.length) continue;
    const qualifier =
      limited && applicable.length !== indexes.size
        ? applicable.map((v) => v.name).join(" / ")
        : undefined;
    modifiers.push({
      text,
      ...(implicit ? { implicit } : {}),
      ...(qualifier ? { qualifier } : {}),
    });
  }
  if (!modifiers.length) return;
  return {
    name,
    base,
    league: byLine("League: "),
    ...(obtained ? { obtained } : {}),
    modifiers,
    source,
  };
}

const manifest = await get("manifest.xml");
const files = [
  ...manifest.matchAll(
    /name="(Data\/Uniques\/[a-z]+\.lua)"[^>]+sha1="([a-f0-9]{40})"/g,
  ),
];
assert.ok(files.length >= 20, "Expected a complete unique data manifest");
const active = JSON.parse(await fs.readFile("data/active.json", "utf8"));
const catalog = JSON.parse(
  await fs.readFile("data/releases/" + active.id + "/catalog.json", "utf8"),
);
const identities = new Set(
  catalog.entries
    .filter((e) => e.props.Rarity === "Unique")
    .map((e) => normalize(e.name)),
);
const results = new Map();
const ambiguous = new Set();
for (let batch = 0; batch < files.length; batch += 6) {
  const rows = await Promise.all(
    files.slice(batch, batch + 6).map(async ([, path, hash]) => {
      const body = await get("src/" + path);
      const releaseText = body.replace(/\r?\n/g, "\r\n");
      assert.equal(
        createHash("sha1").update(releaseText).digest("hex"),
        hash,
        path,
      );
      return [...body.matchAll(/\[\[\s*\r?\n([\s\S]*?)\]\]/g)].map(([, item]) =>
        readItem(item, repo + "/blob/" + revision + "/src/" + path),
      );
    }),
  );
  for (const row of rows.flat()) {
    if (!row) continue;
    const key = normalize(row.name);
    if (!identities.has(key) || ambiguous.has(key)) continue;
    if (results.has(key)) {
      results.delete(key);
      ambiguous.add(key);
    } else results.set(key, row);
  }
}
assert.ok(results.size >= 450, "Too few exact-name matches");
const prior = JSON.parse(await fs.readFile("data/unique-details.json", "utf8"));
for (const [key, row] of Object.entries(prior.items)) {
  if (!identities.has(key) || ambiguous.has(key)) continue;
  if (!results.has(key)) results.set(key, row);
  else if (
    row.obtained &&
    !results.get(key).obtained &&
    row.base === results.get(key).base
  ) {
    Object.assign(results.get(key), {
      obtained: row.obtained,
      acquisitionSource: row.source,
    });
  }
}
const harp = results.get("death's harp");
assert.ok(harp?.modifiers.some((m) => m.implicit && m.text.includes("+50%")));
assert.ok(harp?.modifiers.some((m) => m.text.includes("250-330")));
const items = Object.fromEntries(
  [...results].sort(([a], [b]) => a.localeCompare(b)),
);
await fs.writeFile(
  output + ".candidate",
  JSON.stringify({ revision, items }) + "\n",
);
await fs.rename(output + ".candidate", output);
console.log(
  `${results.size} matched unique entries; ${ambiguous.size} ambiguous names skipped`,
);
