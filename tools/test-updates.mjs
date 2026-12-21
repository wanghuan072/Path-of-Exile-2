import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { validShortHotfix } from "./patch-validation.mjs";
import { currencyRowsAt, latestCurrencyCursor } from "../app/market-data.ts";
const read = (path) => JSON.parse(readFileSync("data/" + path, "utf8"));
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
