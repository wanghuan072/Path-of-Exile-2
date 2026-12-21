import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";

const { id } = JSON.parse(await fs.readFile("data/active.json", "utf8"));
assert.match(id, /^[a-zA-Z0-9_-]+$/);
const directory = "data/raw/" + id + "/";
const manifest = JSON.parse(
  await fs.readFile(directory + "manifest.json", "utf8"),
);
const { url, sha256 } = manifest.files.world_areas;
assert.equal(url, "https://repoe-fork.github.io/poe2/world_areas.min.json");
const raw = await fs.readFile(directory + "world_areas.min.json");
assert.equal(createHash("sha256").update(raw).digest("hex"), sha256);

const groups = new Map();
const destinations = new Map();
for (const area of Object.values(JSON.parse(raw))) {
  const chapter = area.id.match(/^G([1-6])_(?:\d|town$)/);
  if (
    !chapter ||
    Number(chapter[1]) !== area.act ||
    !area.name?.trim() ||
    /^\[|\b(?:unused|playtest)\b/i.test(area.name) ||
    (!area.is_town && !area.connections.length && !area.bosses.length)
  )
    continue;
  assert.ok(Number.isInteger(area.area_level) && area.area_level > 0);
  const key = area.act + ":" + area.name.toLowerCase();
  destinations.set(area.id, key);
  const group = groups.get(key) ?? {
    act: area.act,
    name: area.name,
    town: false,
    levels: new Set(),
    waypoints: new Set(),
    links: new Set(),
  };
  group.town ||= area.is_town;
  group.levels.add(area.area_level);
  group.waypoints.add(area.has_waypoint);
  for (const target of area.connections) group.links.add(target);
  groups.set(key, group);
}

const areas = [...groups.entries()]
  .map(([key, group]) => ({
    act: group.act,
    name: group.name,
    town: group.town,
    levels: [...group.levels].sort((a, b) => a - b),
    waypoint:
      group.waypoints.size > 1
        ? "variant"
        : group.waypoints.has(true)
          ? "available"
          : "none",
    connections: [
      ...new Set([...group.links].map((id) => destinations.get(id))),
    ].flatMap((target) => {
      const entry = target && target !== key && groups.get(target);
      return entry ? [{ act: entry.act, name: entry.name }] : [];
    }),
  }))
  .sort(
    (a, b) =>
      a.act - b.act ||
      Number(b.town) - Number(a.town) ||
      a.levels[0] - b.levels[0] ||
      a.name.localeCompare(b.name),
  );
assert.equal(new Set(areas.map((entry) => entry.act)).size, 6);
assert.ok(areas.length >= 90, "Unexpectedly sparse campaign data");
const file = "data/campaign-areas.json";
await fs.writeFile(
  file + ".tmp",
  JSON.stringify({ snapshot: id, source: url, areas }, null, 2) + "\n",
);
await fs.rename(file + ".tmp", file);
console.log(`${areas.length} campaign areas exported from ${id}`);
