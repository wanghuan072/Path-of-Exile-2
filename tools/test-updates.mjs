import assert from "node:assert/strict";
import {auditRelease,compareRows} from "./release-audit.mjs";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { validShortHotfix } from "./patch-validation.mjs";
import {
  equipmentEstimates,
  currencyRowsAt,
  latestCurrencyCursor,
} from "../app/market-data.ts";
const read = (path) => JSON.parse(readFileSync("data/" + path, "utf8"));
const stable=auditRelease(".",read("active.json").id);
assert.equal(Object.keys(stable.changes).length,7);
for(const changes of Object.values(stable.changes)) assert.deepEqual(changes,{added:[],removed:[],changed:[]});
const diff=compareRows([{id:"old"},{id:"a",level:70,tags:["body"]}],[{id:"a",level:79,tags:["shield"]},{id:"new"}]);
assert.deepEqual(diff,{added:["new"],removed:["old"],changed:[{id:"a",fields:{level:[70,79],tags:[["body"],["shield"]]}}]});
assert.throws(()=>compareRows([],[{id:"x"},{id:"x"}]),/duplicate/);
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
const week = JSON.parse(gunzipSync(readFileSync("data/market/week.json.gz")));
assert.equal(week.end, next);
assert(
  Object.keys(week.hours).length >= 48 && Object.keys(week.hours).length <= 168,
);
for (let h = first; h < next; h += 3600) assert(week.hours[h]);
for (const [h, rows] of Object.entries(week.hours)) {
  assert(+h >= next - 168 * 3600 && +h < next && +h % 3600 === 0);
  assert.equal(rows.length % 5, 0);
  assert(
    rows.every(
      (n, i) =>
        Number.isSafeInteger(n) &&
        n >= 0 &&
        (i % 5 >= 3 || n < week.labels.length),
    ),
  );
}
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
