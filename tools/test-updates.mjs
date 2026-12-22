import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { validShortHotfix } from "./patch-validation.mjs";
import {
  equipmentEstimates,
  currencyRowsAt,
  latestCurrencyCursor,
} from "../app/market-data.ts";
const read = (path) => JSON.parse(readFileSync("data/" + path, "utf8"));
// Listing pages read the snapshot during prerender, before a request exists.
const priceFile = existsSync("data/market/equipment-estimates.local.json")
  ? "market/equipment-estimates.local.json"
  : "market/tool-prices.json";
const sample = read(priceFile).find((s) => s.rows.length);
assert(sample);
const clock = Date.now;
try {
  Date.now = () => {
    throw new Error("Market lookup must not read the render clock");
  };
  const estimates = equipmentEstimates(sample.rows[0].name, sample.league);
  assert(estimates.length);
  for (const row of estimates) {
    assert.equal(row.staleAfter - Date.parse(row.fetchedAt), 7_200_000);
  }
} finally {
  Date.now = clock;
}
const notes = read("game-patches.json");
const short = notes.find((x) => x.source.includes("/post/13080"));
assert(short && short.body.length < 60);
const title = short.title.split(" — ").at(-1);
const sections = [{ title, blocks: [short.body] }];
const feed = title + "\n" + short.body;
assert(validShortHotfix(sections, feed));
assert(!validShortHotfix(sections, feed + " More."));
assert(!validShortHotfix([{ title, blocks: [] }], feed));
assert(
  !validShortHotfix([{ title: "Patch Notes", blocks: [short.body] }], feed),
);
assert.equal(new Set(notes.map((x) => x.id)).size, notes.length);
assert(
  notes.every(
    (x) =>
      x.body.trim() &&
      /^https:\/\/pathofexile2\.com\/en\/community\/post\/\d+(#.*)?$/.test(
        x.source,
      ),
  ),
);
const { id } = read("active.json");
for (const file of ["game-entries.json", "tool-rules.json"])
  assert.equal(read(file).snapshot, id);
const { first, next } = read("market/tool-exchange.json");
assert(Number.isSafeInteger(next) && next > first && next - first <= 48 * 3600);
let count = 0;
for (let hour = first; hour < next; hour += 3600) {
  const rows = JSON.parse(
    gunzipSync(readFileSync("data/market/exchange/" + hour + ".json.gz")),
  );
  const ids = Object.keys(rows);
  count += ids.length;
  if (ids.length && latestCurrencyCursor() === next)
    assert.deepEqual(currencyRowsAt(hour)?.[ids[0]], rows[ids[0]]);
}
assert(count > 0);
assert(
  read("market/tool-prices.json").some(
    (x) => x.rows.length && x.currency && x.league,
  ),
);
console.log(
  "Verified",
  notes.length,
  "patch excerpts and",
  count,
  "exchange observations",
);
