import fs from "node:fs";
import assert from "node:assert/strict";
const read = (path) => JSON.parse(fs.readFileSync(path, "utf8"));
const { id } = read("data/active.json"),
  raw = "data/raw/" + id + "/";
const bases = read(raw + "base_items.min.json"),
  mods = read(raw + "mods.min.json");
const facts = {};
for (const e of read("data/releases/" + id + "/catalog.json").entries) {
  if (e.kind !== "items" || e.props.Rarity !== "Base") continue;
  const b = bases[e.id.slice(5)];
  assert.equal(b.name, e.name);
  const lines = b.implicits.flatMap((k) =>
    mods[k]?.text
      ? [mods[k].text.replace(/\[([^\]|]+\|)?([^\]]+)\]/g, "$2")]
      : [],
  );
  facts[e.id] = {
    drop: b.drop_level,
    size: b.inventory_width + " × " + b.inventory_height,
    lines,
  };
}
assert.ok(Object.keys(facts).length > 1000);
const supplemental = {};
for (const { base } of Object.values(read("data/unique-details.json").items)) {
  const matches = Object.entries(bases).filter(
    ([, b]) => b.release_state === "released" && b.name === base,
  );
  if (matches.length !== 1) continue;
  const [key, b] = matches[0];
  if (facts["base:" + key]) continue;
  supplemental[base] = {
    type: b.item_class,
    props: Object.fromEntries(
      Object.entries({ ...b.requirements, ...b.properties }).map(([k, v]) => {
        if (typeof v === "number" || typeof v === "string") return [k, v];
        assert.ok(
          Number.isFinite(v.min) && v.min === v.max,
          "Check variable range for " + base,
        );
        return [k, v.min];
      }),
    ),
    size: b.inventory_width + " × " + b.inventory_height,
  };
}
console.log(Object.keys(supplemental).length, "additional distinct bases");
fs.writeFileSync(
  "data/base-facts.json",
  JSON.stringify({ id, facts, supplemental }) + "\n",
);
console.log(
  Object.keys(facts).length,
  Object.values(facts).filter((f) => f.lines.length).length,
);
