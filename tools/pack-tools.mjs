// Publish only the data needed by the public tools, without the raw hourly archive.
import {packWeek} from "./market-week.mjs";
import fs from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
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

if (source === "ggg-history" || !source) {
  const cursor = "market/hourly-cursor.json";
  if (fs.existsSync("data/" + cursor)) {
    const { first, next } = read(cursor);
    const prior = read("market/tool-exchange.json");
    assert(Number.isSafeInteger(next) && next % 3600 === 0 && first < next);
    assert(next >= prior.next, "Refusing to roll back exchange history");
    const start = Math.max(
      next - 48 * 3600,
      Math.min(first, prior.first ?? first),
    );
    const folder = "data/market/exchange/";
    fs.mkdirSync(folder, { recursive: true });
    let recent = 0;
    for (let hour = start; hour < next; hour += 3600) {
      const path = folder + hour + ".json.gz";
      const rows =
        hour < first
          ? JSON.parse(gunzipSync(fs.readFileSync(path)))
          : read("market/hours/" + hour + ".json");
      for (const [id, row] of Object.entries(rows)) {
        assert(
          row.hour === hour &&
            row.league &&
            row.pair.length === 2 &&
            row.pair.every(Boolean) &&
            row.volumes.length === 2 &&
            row.volumes.every((x) => Number.isSafeInteger(x) && x >= 0) &&
            Number.isFinite(Date.parse(row.fetchedAt)) &&
            id === JSON.stringify([row.league, row.pair.join("|"), hour]),
          "Invalid exchange row",
        );
        if (hour >= next - 24 * 3600) recent++;
      }
      if (!fs.existsSync(path)) {
        fs.writeFileSync(path + ".tmp", gzipSync(JSON.stringify(rows)));
        fs.renameSync(path + ".tmp", path);
      }
    }
    assert(recent > 0, "No recent trades");
    packWeek(next);
    pack("market/tool-exchange", { first: start, next });
    for (const file of fs.readdirSync(folder)) {
      if (/^\d+\.json\.gz$/.test(file) && parseInt(file, 10) < start)
        fs.unlinkSync(folder + file);
    }
  }
}
