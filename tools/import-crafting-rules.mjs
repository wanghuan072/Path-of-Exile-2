import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";

const read = (path) => JSON.parse(fs.readFileSync(path, "utf8"));
const staged = process.argv.includes("--snapshot");
const id = staged
  ? process.argv[process.argv.indexOf("--snapshot") + 1]
  : read("data/active.json").id;
assert(typeof id === "string" && /^[\w-]+$/.test(id));
const root = `data/raw/${id}/`;
const manifest = read(root + "manifest.json");
assert(manifest.id === id && manifest.game === "poe2");
const load = (name) => {
  const bytes = fs.readFileSync(root + name + ".min.json");
  assert.equal(
    createHash("sha256").update(bytes).digest("hex"),
    manifest.files[name].sha256,
  );
  return JSON.parse(bytes);
};
const [mods, gems, skills] = ["mods", "skill_gems", "skills"].map(load);
const familyData = new Map();
const tag = "v0.26.0";
const files = ["sup_str", "sup_dex", "sup_int"];
for (const file of files) {
  const url = `https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/${tag}/src/Data/Skills/${file}.lua`;
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok)
    throw Error(
      "PoB2 HTTP " +
        response.status +
        "; retry after: " +
        (response.headers.get("Retry-After") ?? "unspecified"),
    );
  const chunks = (await response.text()).split(
    /^skills\["([^"]+)"\]\s*=\s*\{/m,
  );
  for (let i = 1; i < chunks.length; i += 2) {
    const name = chunks[i + 1].match(/^\s*name\s*=\s*"([^"\\]+)"/m)?.[1];
    const familyText = chunks[i + 1].match(
      /^\s*gemFamily\s*=\s*\{([^}]+)\}/m,
    )?.[1];
    if (!name || !familyText) continue;
    const family = [...familyText.matchAll(/"([A-Za-z0-9_]+)"/g)].map(
      (match) => match[1],
    );
    if (family.length) familyData.set(chunks[i], { name, family, source: url });
  }
}
const { entries } = read(`data/releases/${id}/catalog.json`);
const data = { snapshot: id, mods: {}, support: {}, active: {} };
for (const entry of entries) {
  if (entry.kind === "modifiers") {
    const mod = mods[entry.id.slice(4)];
    if (
      !mod ||
      mod.domain !== "item" ||
      !["prefix", "suffix"].includes(mod.generation_type)
    )
      continue;
    data.mods[entry.id] = {
      text: mod.text,
      requiredLevel: mod.required_level,
      kind: mod.generation_type,
      groups: mod.groups,
      tagWeights: mod.spawn_weights,
      generationWeights: mod.generation_weights,
      addsTags: mod.adds_tags,
    };
    continue;
  }
  const gem = gems[entry.id.slice(4)];
  if (!gem?.grants_skills?.length) continue;
  if (entry.kind === "support-gems") {
    if (gem.grants_skills.length !== 1) continue;
    const rules = skills[gem.grants_skills[0]]?.support_gem;
    if (!rules) continue;
    const matched = familyData.get(gem.grants_skills[0]);
    const family = matched?.name === entry.name ? matched : undefined;
    data.support[entry.id] = {
      family: gem.support_gem_family ?? family?.family.join(", "),
      familySource: family?.source,
      allowed: rules.allowed_types ?? [],
      excluded: rules.excluded_types ?? [],
      adds: rules.added_types ?? [],
      gemsOnly: rules.supports_gems_only ?? false,
    };
  } else if (entry.kind === "skill-gems") {
    data.active[entry.id] = gem.grants_skills.map((key) => {
      const skill = skills[key]?.active_skill;
      return { name: skill?.display_name || key, types: skill?.types ?? [] };
    });
  }
}
assert(Object.values(data).every((group) => Object.keys(group).length));
const legacyOutput = "data/crafting-rules.local.json";
const scopedOutput = `data/releases/${id}/crafting-rules.local.json`;
const output =
  staged || fs.existsSync(scopedOutput) ? scopedOutput : legacyOutput;
const temporary = output + ".tmp";
fs.writeFileSync(temporary, JSON.stringify(data));
fs.renameSync(temporary, output);
for (const group of ["mods", "support", "active"])
  console.log(group, Object.keys(data[group]).length);
console.log(
  "Support families matched by effect key and name",
  Object.values(data.support).filter((row) => row.family).length,
);
