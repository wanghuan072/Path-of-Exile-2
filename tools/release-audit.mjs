import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual as same } from "node:util";

const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
function keyed(rows) {
  const map = new Map();
  for (const row of rows) {
    assert(
      row.id && !map.has(row.id),
      "Missing or duplicate source ID " + row.id,
    );
    map.set(row.id, row);
  }
  return map;
}

export function compareRows(before, after) {
  const left = keyed(before),
    right = keyed(after);
  const added = [],
    removed = [],
    changed = [];
  for (const id of new Set([...left.keys(), ...right.keys()])) {
    const a = left.get(id),
      b = right.get(id);
    if (!a) added.push(id);
    else if (!b) removed.push(id);
    else if (!same(a, b)) {
      const fields = {};
      for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
        if (!same(a[key], b[key]))
          fields[key] = [a[key] ?? null, b[key] ?? null];
      }
      changed.push({ id, fields });
    }
  }
  return { added, removed, changed };
}

function snapshot(root, id) {
  assert(/^[\w-]+$/.test(id));
  const pack = (name) => read(path.join(root, "data", name + ".json"));
  const catalog = pack("releases/" + id + "/catalog");
  const rules = pack("tool-rules");
  const materials = pack("player-materials");
  const index = read("data/releases/" + id + "/player-index.json");
  assert(
    [catalog.id, rules.snapshot, materials.id, index.id].every((v) => v === id),
  );
  assert(index.commit === catalog.commit && index.version === catalog.version);
  const rows = (key) =>
    Object.entries(rules[key]).map(([id, data]) => ({ id, data }));
  const result = {
    bases: [],
    modifiers: [],
    gems: [],
    recipes: index.recipes,
    materials: materials.rows,
    support: rows("support"),
    skills: rows("active"),
  };
  for (const e of catalog.entries) {
    const { id, name, type, props, body, levels, links } = e;
    if (e.kind === "items" && props.Rarity === "Base")
      result.bases.push({
        id,
        name,
        type,
        ...props,
        pool: links.filter((k) => k.startsWith("mod:")).sort(),
      });
    if (e.kind === "modifiers") {
      const mod = rules.mods[id];
      assert(
        mod &&
          mod.kind === type &&
          mod.requiredLevel === props["Required level (export)"] &&
          mod.groups.join(", ") === props.Group &&
          mod.tagWeights.length &&
          [...mod.tagWeights, ...mod.generationWeights].every(
            (w) => w.tag && Number.isFinite(w.weight) && w.weight >= 0,
          ),
        "Modifier snapshot mismatch " + id,
      );
      result.modifiers.push({ id, name, body, ...mod });
    }
    if (["skill-gems", "support-gems"].includes(e.kind))
      result.gems.push({ id, name, type, body, props, levels });
  }
  return { version: catalog.version, commit: catalog.commit, id, result };
}

// Compare the packed files before the active pointer or any public pack changes.
export function auditRelease(candidate, id) {
  const previous = read("data/active.json").id;
  const { result: before, ...from } = snapshot(".", previous);
  const { result: after, ...to } = snapshot(candidate, id);
  const changes = {};
  for (const key of Object.keys(before)) {
    const diff = compareRows(before[key], after[key]);
    assert(
      after[key].length && diff.removed.length <= before[key].length * 0.1,
      "Review unexpected removals in " + key,
    );
    changes[key] = diff;
  }
  return { from, to, changes };
}
