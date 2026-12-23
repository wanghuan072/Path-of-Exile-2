import fs from "node:fs";
import assert from "node:assert/strict";
import { gunzipSync, gzipSync } from "node:zlib";
const file = "data/market/week.json.gz";
export function packWeek(end, extra = "") {
  const prior = fs.existsSync(file)
    ? JSON.parse(gunzipSync(fs.readFileSync(file)))
    : { labels: [], hours: {} };
  const labels = [...prior.labels],
    ids = new Map(labels.map((s, i) => [s, i]));
  const index = (s) => {
    assert(typeof s === "string" && s);
    if (!ids.has(s)) {
      ids.set(s, labels.length);
      labels.push(s);
    }
    return ids.get(s);
  };
  const hours = {};
  for (let h = end - 168 * 3600; h < end; h += 3600) {
    const archive = "data/market/exchange/" + h + ".json.gz";
    const raw = ["data/market/hours/", extra]
      .filter(Boolean)
      .map((dir) => dir + h + ".json")
      .find((p) => fs.existsSync(p));
    if (prior.hours[h] && !fs.existsSync(archive)) {
      hours[h] = prior.hours[h];
      continue;
    }
    const rows = fs.existsSync(archive)
      ? gunzipSync(fs.readFileSync(archive))
      : raw
        ? fs.readFileSync(raw)
        : null;
    if (!rows) continue;
    hours[h] = Object.values(JSON.parse(rows)).flatMap((r) => {
      assert(
        r.hour === h &&
          r.pair.length === 2 &&
          r.volumes.length === 2 &&
          r.volumes.every((n) => Number.isSafeInteger(n) && n >= 0),
      );
      return [
        index(r.league),
        index(r.pair[0]),
        index(r.pair[1]),
        ...r.volumes,
      ];
    });
  }
  assert(
    Object.keys(hours).length >= 48 && hours[end - 3600],
    "Missing recent history",
  );
  const result = gzipSync(JSON.stringify({ end, labels, hours }));
  fs.writeFileSync(file + ".tmp", result);
  fs.renameSync(file + ".tmp", file);
}
