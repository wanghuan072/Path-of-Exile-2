import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
export function compileMaterials(root, id) {
  const read = (f) =>
    JSON.parse(fs.readFileSync(path.join(root, "data", f + ".json"), "utf8"));
  const { extra, id: version } = read("catalog-extra"),
    { records, snapshot } = read("game-entries"),
    catalog = read("releases/" + id + "/catalog");
  assert(
    version === id && snapshot === id && catalog.id === id,
    "Material snapshot mismatch",
  );
  const bases = new Set(
    catalog.entries.filter((e) => e.props.Rarity === "Base").map((e) => e.type),
  );
  const entries = new Map(catalog.entries.map((e) => [e.id, e]));
  const rows = [];
  for (const [key, { name, effects }] of Object.entries(extra)) {
    if (!effects) continue;
    const essence = key.includes("Essence") && /\bEssence\b/.test(name);
    const rune =
      key.startsWith("Metadata/Items/SoulCores/") && /\bRune\b/.test(name);
    if (!essence && !rune) continue;
    const ref = (essence ? "base:" : "bulk:repoe:item:") + key;
    let kind = "rune";
    if (essence) {
      const e = entries.get(ref);
      assert.equal(e?.name, name);
      if (
        /^Upgrades a Magic item to a Rare item, adding a guaranteed modifier$/i.test(
          e.body,
        )
      )
        kind = "upgrade";
      else if (
        /^Removes a random modifier and augments a Rare item with a new guaranteed modifier$/i.test(
          e.body,
        )
      )
        kind = "replace";
      else throw Error("Unreviewed essence action: " + name);
    }
    const table = {};
    for (const [slot, lines] of Object.entries(effects)) {
      assert(
        slot.trim() &&
          Array.isArray(lines) &&
          lines.length &&
          lines.every((l) => typeof l === "string" && l.trim()),
        "Missing effects: " + name,
      );
      if (!essence || bases.has(slot)) table[slot] = lines.join(" · ");
    }
    if (Object.keys(table).length)
      rows.push({ id: ref, name, kind, effects: table });
  }
  for (const e of records.filter((e) => e.itemClass === "Omen")) {
    const rule = e.body.match(
      /\b(Exalted Orb|Regal Orb) will add only (prefix|suffix) modifiers\b/i,
    );
    if (!rule) continue;
    assert.equal(extra[e.id.replace("bulk:repoe:item:", "")]?.name, e.title);
    rows.push({
      id: e.id,
      name: e.title,
      kind: "omen",
      orb: rule[1],
      side: rule[2],
    });
  }
  assert.equal(new Set(rows.map((e) => e.id)).size, rows.length);
  for (const [kind, min] of Object.entries({
    rune: 100,
    upgrade: 40,
    replace: 1,
    omen: 4,
  }))
    assert(
      rows.filter((r) => r.kind === kind).length >= min,
      "Incomplete materials: " + kind,
    );
  for (const orb of ["Exalted Orb", "Regal Orb"])
    for (const side of ["prefix", "suffix"])
      assert.equal(
        rows.filter((r) => r.orb === orb && r.side === side).length,
        1,
      );
  return { id, rows };
}
export function writeMaterials(root, id) {
  const pack = compileMaterials(root, id);
  fs.writeFileSync(
    path.join(root, "data/player-materials.json"),
    JSON.stringify(pack) + "\n",
  );
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { id } = JSON.parse(fs.readFileSync("data/active.json"));
  writeMaterials(".", id);
}
