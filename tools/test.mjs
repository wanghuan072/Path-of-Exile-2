import { matchesArtwork } from "../app/local-artwork.ts";
import { compareItems } from "../app/compare.ts";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
// An index can survive a refresh, or it can be reassigned to another item.
const icon = { kind: "items", name: "Bramblejack" };
assert(matchesArtwork("unique:0", icon, { ...icon }));
assert(!matchesArtwork("unique:0", icon, { ...icon, name: "Blackbraid" }));
assert(!matchesArtwork("unique:0", icon, { ...icon, kind: "currency" }));
assert(!matchesArtwork("unique:0", icon, undefined));
const mapIcon = { kind: "atlas-maps", name: "Augury" };
assert(matchesArtwork("atlas:Augury", mapIcon));
assert(!matchesArtwork("atlas:Backwash", mapIcon));
const load = (f) => JSON.parse(fs.readFileSync(f));
const release = load("data/active.json"),
  dir = "data/releases/" + release.id + "/",
  file = dir + "catalog.json";
const a = load(file);
assert.equal(
  release.seal,
  createHash("sha256").update(fs.readFileSync(file)).digest("hex"),
);
assert.deepEqual(
  compareItems(
    { lightningResistance: 8, life: 42 },
    { lightningResistance: 26, life: 38 },
  ).map((r) => [r.delta, r.unit]),
  [
    [18, "pp"],
    [-4, ""],
  ],
);
assert.equal(compareItems({ life: 0 }, { mana: 1 })[0].delta, null);
assert.deepEqual(compareItems({ life: 5 }, { life: 5 }), []);
const entries = new Map(a.entries.map((e) => [e.id, e]));
assert.equal(entries.size, a.entries.length);
assert.equal(new Set(a.entries.map((e) => e.href)).size, a.entries.length);
for (const e of a.entries) {
  assert(
    e.source.length && e.source.every((u) => new URL(u).protocol === "https:"),
  );
  assert(!/Playtest|DNT/.test(e.name));
  for (const k of e.links)
    assert(entries.has(k) && a.reverse[k].includes(e.id));
  if (e.kind === "builds") {
    assert.equal(entries.get(e.links[0]).name, e.props.Class);
    assert.equal(entries.get(e.links[2]).node, e.node);
  }
}
assert(a.nodes.some((n) => n.name === "Gathering Winds" && n.edges.length));
assert(!entries.get("unique:50").props.Resistance);
assert(!a.entries.find((e) => e.kind === "updates" && e.patch === a.version));
console.log(
  "PASS: release, known stat differences, identity, source, tree and relation invariants",
  a.entries.length,
);
