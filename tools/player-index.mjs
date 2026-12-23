import assert from "node:assert/strict";
import { createHash } from "node:crypto";
const digest = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
export function compilePlayerIndex(catalog, tree, rawBases, rawMods) {
  const currencies = new Map(
    catalog.entries
      .filter((e) => e.kind === "currency")
      .map((e) => [e.name.replace(/ /g, ""), e.name]),
  );
  const nodes = new Set(catalog.nodes.map((n) => n.id));
  const recipes = [],
    ids = new Set(),
    orders = new Set();
  for (const node of Object.values(tree.nodes)) {
    if (!node.recipe) continue;
    const { skill: id, name } = node;
    assert(
      nodes.has(id) && !ids.has(id) && name && node.stats?.length,
      "Missing or duplicate passive " + id,
    );
    ids.add(id);
    assert(
      Array.isArray(node.recipe) && node.recipe.length === 3,
      "Invalid recipe " + id,
    );
    const liquids = node.recipe.map((key) => {
      assert(currencies.has(key), "Unresolved liquid " + key);
      return currencies.get(key);
    });
    const order = liquids.join("|");
    assert(!orders.has(order), "Duplicate recipe " + order);
    orders.add(order);
    recipes.push({
      id,
      name,
      liquids,
      effect: node.stats
        .join("\n")
        .replace(/\[([^\]]+)\]/g, (_, s) => s.split("|").at(-1)),
      only: !!node.isBlighted,
    });
  }
  recipes.sort((a, b) => a.id - b.id);
  const bases = catalog.entries.filter(
    (e) => e.kind === "items" && e.props.Rarity === "Base",
  );
  const mods = catalog.entries.filter((e) => e.kind === "modifiers");
  const modIds = new Set(mods.map((e) => e.id));
  const labels = {};
  for (const e of mods) {
    const raw = rawMods[e.id.slice(4)];
    assert(
      raw &&
        raw.name === e.name.split(" · ")[0] &&
        raw.required_level === e.props["Required level (export)"] &&
        raw.generation_type === e.type &&
        raw.groups.join(", ") === e.props.Group,
      "Invalid modifier " + e.id,
    );
    labels[e.id] = (raw.text || e.body).replace(/\[([^\]]+)\]/g, (_, s) =>
      s.split("|").at(-1),
    );
  }
  const poolByTags = new Map();
  for (const b of bases) {
    const raw = rawBases[b.id.slice(5)];
    assert(
      raw && raw.name === b.name && raw.item_class === b.type,
      "Missing base " + b.id,
    );
    for (const key of ["level", "strength", "dexterity", "intelligence"])
      assert.equal(
        b.props[key],
        raw.requirements?.[key],
        "Bad requirement " + key + " on " + b.id,
      );
    for (const key of [
      "energy_shield",
      "armour",
      "evasion",
      "ward",
      "physical_damage_min",
      "physical_damage_max",
      "attack_time",
    ]) {
      const val = b.props[key];
      const expected = raw.properties?.[key];
      if (val != null || expected != null)
        assert(
          Number.isFinite(+val) &&
            +val >= 0 &&
            +val === +(expected?.min ?? expected),
          "Invalid " + key + " on " + b.id,
        );
    }
    const links = b.links.filter((k) => k.startsWith("mod:"));
    assert(
      new Set(links).size === links.length && links.every((k) => modIds.has(k)),
      "Bad mod link " + b.id,
    );
    // Recompute independently of mods_by_base. The first matching spawn tag wins.
    if (raw.domain === "item") {
      const key = JSON.stringify(raw.tags);
      if (!poolByTags.has(key)) {
        const tags = new Set(raw.tags);
        poolByTags.set(
          key,
          mods
            .filter(
              (m) =>
                rawMods[m.id.slice(4)].spawn_weights.find((w) =>
                  tags.has(w.tag),
                )?.weight > 0,
            )
            .map((m) => m.id)
            .sort(),
        );
      }
      assert.deepEqual(
        links.sort(),
        poolByTags.get(key),
        "Unexpected ordinary pool for " + b.id,
      );
    }
  }
  assert(recipes.length && bases.length && mods.length, "Empty player data");
  return {
    schema: 1,
    id: catalog.id,
    commit: catalog.commit,
    version: catalog.version,
    counts: { bases: bases.length, mods: mods.length, recipes: recipes.length },
    catalogHash: digest([bases, mods]),
    contentHash: digest([recipes, labels]),
    recipes,
    labels,
  };
}
export function playerDiff(prev, next) {
  const before = new Map((prev?.recipes || []).map((n) => [n.id, n]));
  const after = new Map(next.recipes.map((n) => [n.id, n]));
  return {
    from: prev?.id ?? null,
    to: next.id,
    counts: next.counts,
    previousCounts: prev?.counts ?? null,
    catalogChanged: prev?.catalogHash !== next.catalogHash,
    changedLabels: Object.keys(next.labels).filter(
      (k) => prev?.labels[k] !== undefined && prev.labels[k] !== next.labels[k],
    ),
    added: [...after.keys()].filter((k) => !before.has(k)),
    removed: [...before.keys()].filter((k) => !after.has(k)),
    changed: [...after.keys()].filter(
      (k) => before.has(k) && digest(before.get(k)) !== digest(after.get(k)),
    ),
  };
}
export function checkCoverage(prev, next) {
  if (!prev) return;
  for (const key of Object.keys(next.counts))
    assert(
      next.counts[key] >= prev.counts[key] * 0.9,
      "Review unexpected drop in " + key,
    );
}
