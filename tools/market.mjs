import fs from "node:fs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const dir = "data/market/",
  file = dir + "history.json";
const args = process.argv.slice(2);
const option = (key) =>
  args.includes(key) ? args[args.indexOf(key) + 1] : undefined;
const hours = Number(option("--hours") ?? 1);
const from = option("--from");
const incremental = args.includes("--incremental");
const hourly = dir + "hours/";
const cursorFile = dir + "hourly-cursor.json";
const fixture = args[0] && !args[0].startsWith("--") ? args[0] : undefined;
assert(Number.isInteger(hours) && hours >= 1 && hours <= 168);
assert(!args.includes("--from") || from, "Provide an ISO UTC hour for --from.");
assert(!fixture || hours === 1, "Fixture accepts one hourly response.");
assert(
  !incremental || (!fixture && !from),
  "The incremental job resumes its own cursor.",
);
const completed = Math.floor(Date.now() / 3_600_000) * 3600;
const pause = new Int32Array(new SharedArrayBuffer(4));
fs.mkdirSync(dir, { recursive: true });
const lock = fs.openSync(dir + "lock", "wx");
try {
  const checkpoint =
    incremental && fs.existsSync(cursorFile)
      ? JSON.parse(fs.readFileSync(cursorFile, "utf8"))
      : undefined;
  const a =
    !checkpoint && fs.existsSync(file)
      ? JSON.parse(fs.readFileSync(file))
      : { cursor: null, rows: {}, empty: [] };
  const published =
    incremental &&
    !checkpoint &&
    !a.cursor &&
    fs.existsSync(dir + "tool-exchange.json")
      ? JSON.parse(fs.readFileSync(dir + "tool-exchange.json")).next
      : undefined;
  let cursor =
    from === "recent"
      ? completed - hours * 3600
      : from
        ? Date.parse(from) / 1000
        : (checkpoint?.next ??
          a.cursor ??
          published ??
          (incremental ? completed - 3600 : null));
  const firstHour = checkpoint?.first ?? cursor;
  if (incremental) fs.mkdirSync(hourly, { recursive: true });
  assert(
    cursor === null ||
      (Number.isInteger(cursor) &&
        cursor > 0 &&
        cursor % 3600 === 0 &&
        cursor <= completed),
    "Invalid starting UTC hour.",
  );
  let saved = 0;
  for (let i = 0; i < hours && (cursor === null || cursor < completed); i++) {
    const url =
      "https://web.poecdn.com/api/currency-exchange/poe2" +
      (cursor ? "/" + cursor : "");
    const raw = fixture
      ? fs.readFileSync(fixture)
      : incremental
        ? await requestHour(url)
        : execFileSync(
            process.platform === "win32" ? "curl.exe" : "curl",
            ["-fsS", "--compressed", "--max-time", "30", url],
            { maxBuffer: 33554432 },
          );
    const { markets, next_change_id: next } = JSON.parse(raw);
    assert(
      Array.isArray(markets) &&
        Number.isSafeInteger(next) &&
        next % 3600 === 0 &&
        next >= cursor,
    );
    if (next === cursor) break;
    const hour = next - 3600;
    assert(
      hour < completed && (!cursor || hour === cursor),
      "Unexpected gap in GGG history.",
    );
    const fetchedAt = new Date().toISOString();
    const rows = {};
    for (const { league, market_id, market_pair, volume_traded } of markets) {
      assert(
        typeof league === "string" &&
          league &&
          market_pair.length === 2 &&
          market_pair.join("|") === market_id,
      );
      assert(
        market_pair.every(
          (k) =>
            Number.isSafeInteger(volume_traded[k]) && volume_traded[k] >= 0,
        ),
      );
      const key = JSON.stringify([league, market_id, hour]);
      assert(!Object.hasOwn(rows, key), "Duplicate GGG exchange observation.");
      rows[key] = {
        hour,
        league,
        pair: market_pair,
        volumes: market_pair.map((k) => volume_traded[k]),
        url,
        fetchedAt,
      };
    }
    if (incremental) {
      save(hourly + hour + ".json", rows);
      cursor = next;
      saved++;
      if (i + 1 < hours) Atomics.wait(pause, 0, 0, 850);
      continue;
    }
    Object.assign(a.rows, rows);
    if (!markets.length && !a.empty.includes(hour)) a.empty.push(hour);
    if (markets.length && a.empty.includes(hour))
      a.empty = a.empty.filter((h) => h !== hour);
    a.cursor = Math.max(a.cursor ?? 0, next);
    cursor = next;
    fs.writeFileSync(file + ".tmp", JSON.stringify(a));
    fs.renameSync(file + ".tmp", file);
    saved++;
    if (!fixture && i + 1 < hours) Atomics.wait(pause, 0, 0, 850);
  }
  if (incremental && saved)
    save(cursorFile, { first: firstHour, next: cursor });
  const counts = {};
  for (const row of Object.values(a.rows))
    counts[row.league] = (counts[row.league] ?? 0) + 1;
  console.log(
    "Completed hours imported:",
    saved,
    "Next UTC cursor:",
    incremental ? cursor : a.cursor,
    counts,
  );
} finally {
  fs.closeSync(lock);
  fs.unlinkSync(dir + "lock");
}

function save(path, value) {
  const temporary = path + "." + process.pid + ".tmp";
  try {
    fs.writeFileSync(temporary, JSON.stringify(value));
    fs.renameSync(temporary, path);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

async function requestHour(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok)
    throw Error(
      "GGG HTTP " +
        response.status +
        "; retry after: " +
        (response.headers.get("Retry-After") ?? "unspecified"),
    );
  const body = await response.text();
  assert(body.length <= 33_554_432, "GGG hourly response too large.");
  return body;
}
