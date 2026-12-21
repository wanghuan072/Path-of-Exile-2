import fs from "node:fs";
import { gunzipSync } from "node:zlib";

export type Market = {
  hour: number;
  league: string;
  pair: string[];
  volumes: number[];
  url: string;
  fetchedAt?: string;
};

export type EquipmentEstimate = {
  id: string;
  detailsId: string;
  name: string;
  baseType?: string;
  variant?: string;
  corrupted?: boolean;
  listingCount?: number;
  value: number;
};

type EquipmentSnapshot = {
  league: string;
  category: string;
  currency: string;
  url: string;
  fetchedAt: string;
  rows: EquipmentEstimate[];
};

function marketFile<T>(name: string, empty: T) {
  const file = "data/market/" + name;
  let stamp: number | undefined;
  let data = empty;
  return () => {
    try {
      const modified = fs.statSync(file).mtimeMs;
      if (modified !== stamp) {
        const bytes = fs.readFileSync(file);
        data = JSON.parse(
          (name.endsWith(".gz") ? gunzipSync(bytes) : bytes).toString("utf8"),
        ) as T;
        stamp = modified;
      }
      return data;
    } catch {
      return data;
    }
  };
}

export const currencyMarket = marketFile<{
  rows: Record<string, Market>;
  cursor?: number;
}>("history.json", { rows: {} });
const localHours = marketFile<{ first?: number; next?: number }>(
  "hourly-cursor.json",
  {},
);
const publishedHours = marketFile<{ first?: number; next?: number }>(
  "tool-exchange.json",
  {},
);
function hourlyCursor() {
  return localHours().next ? localHours() : publishedHours();
}
const hourlyReaders = new Map<number, () => Record<string, Market>>();

export function latestCurrencyCursor() {
  return hourlyCursor().next ?? currencyMarket().cursor;
}

export function currencyRowsAt(hour: number) {
  const { first, next } = hourlyCursor();
  if (
    !Number.isSafeInteger(hour) ||
    hour % 3600 ||
    first === undefined ||
    next === undefined ||
    hour < first ||
    hour >= next
  )
    return undefined;
  let reader = hourlyReaders.get(hour);
  if (!reader) {
    if (hourlyReaders.size >= 48)
      hourlyReaders.delete(hourlyReaders.keys().next().value!);
    reader = marketFile<Record<string, Market>>(
      localHours().next ? `hours/${hour}.json` : `exchange/${hour}.json.gz`,
      {},
    );
    hourlyReaders.set(hour, reader);
  }
  return reader();
}

export function recentCurrencyRows(currencyId: string) {
  const next = latestCurrencyCursor();
  if (!next) return [];
  const start = next - 48 * 3600;
  const { first } = hourlyCursor();
  const recent =
    first === undefined || start < first
      ? Object.values(currencyMarket().rows).filter(
          (row) =>
            row.hour >= start &&
            (first === undefined || row.hour < first) &&
            row.pair.includes(currencyId),
        )
      : [];
  for (let hour = Math.max(start, first ?? next); hour < next; hour += 3600) {
    for (const row of Object.values(currencyRowsAt(hour) ?? {})) {
      if (row.pair.includes(currencyId)) recent.push(row);
    }
  }
  return recent;
}
const equipmentMarket = marketFile<EquipmentSnapshot[]>(
  fs.existsSync("data/market/equipment-estimates.local.json")
    ? "equipment-estimates.local.json"
    : "tool-prices.json",
  [],
);
const normalizeName = (value: string) =>
  value.normalize("NFKC").replaceAll("’", "'").trim().toLowerCase();

export function equipmentEstimates(name: string, league?: string) {
  const exact = normalizeName(name);
  return equipmentMarket().flatMap((snapshot) => {
    if (league && snapshot.league.toLowerCase() !== league.toLowerCase())
      return [];
    return snapshot.rows
      .filter((row) => normalizeName(row.name) === exact)
      .map((row) => ({
        ...row,
        league: snapshot.league,
        category: snapshot.category,
        currency: snapshot.currency,
        source: snapshot.url,
        fetchedAt: snapshot.fetchedAt,
        stale: Date.now() - Date.parse(snapshot.fetchedAt) > 7_200_000,
      }));
  });
}
