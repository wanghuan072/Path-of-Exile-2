// Publish only the data needed by the public tools, without the raw hourly archive.
import fs from "node:fs";
import assert from "node:assert/strict";
const read = (path) => JSON.parse(fs.readFileSync("data/" + path, "utf8"));
function pack(name, data) {
  const output = "data/" + name + ".json",
    tmp = output + "." + process.pid + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, output);
}
const source = process.argv[2];
if (!source || source === "repoe") {
  const { id } = read("active.json"),
    rules = read("releases/" + id + "/crafting-rules.local.json");
  assert(
    rules.snapshot === id &&
      Object.keys(rules.mods).length &&
      Object.keys(rules.support).length &&
      Object.keys(rules.active).length,
  );
  pack("tool-rules", rules);
}
if (!source || source === "poe-ninja") {
  const prices = read("market/equipment-estimates.local.json").filter(
    (x) => x.rows.length,
  );
  assert(
    prices.length &&
      prices.every(
        (x) => x.currency && x.league && x.fetchedAt && x.rows.length,
      ),
  );
  pack("market/tool-prices", prices);
}

if (!source || source === "repoe") {
  const { id } = read("active.json");
  const batch = read("releases/" + id + "/knowledge-import.local.json");
  assert(batch.snapshot === id && batch.schema === 1);
  const records = batch.records.filter(
    (row) => row.id.startsWith("bulk:repoe:") && !row.license,
  );
  assert(
    records.length &&
      records.every((row) =>
        row.source.startsWith("https://repoe-fork.github.io/poe2/"),
      ),
  );
  pack("game-entries", { schema: 1, snapshot: id, records });
}
if (!source || source === "aliases") {
  const aliases = read("entity-aliases.local.json");
  assert(
    aliases.length &&
      aliases.every(
        (row) =>
          row.name &&
          row.alias &&
          row.source.startsWith("https://poe2db.tw/cn/"),
      ),
  );
  pack("game-aliases", aliases);
}
if (!source || source === "official-patches") {
  const patches = read("patch-notes.local.json");
  assert(
    patches.length &&
      patches.every(
        (row) => row.id.startsWith("bulk:ggg:") && row.patch && row.body,
      ),
  );
  pack("game-patches", patches);
}
