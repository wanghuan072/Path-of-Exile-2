import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { setTimeout as pause } from "node:timers/promises";

const root = "https://poe.ninja/poe2/api/economy/";
const file = "data/market/equipment-estimates.local.json";
const categories = [
  "UniqueWeapons",
  "UniqueArmours",
  "UniqueAccessories",
  "UniqueFlasks",
  "UniqueCharms",
  "UniqueJewels",
  "UniqueSanctumRelics",
  "UniqueTablets",
  "PrecursorTablets",
];
const snapshots = new Map();

async function get(url, etag) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(20_000),
    headers: {
      "User-Agent": "ExileAI/1.0 (contact: support@pathofexile2.tools)",
      ...(etag ? { "If-None-Match": etag } : {}),
    },
  });
  if (response.status === 429 || response.status === 503)
    throw Error(
      "poe.ninja HTTP " +
        response.status +
        "; retry after: " +
        (response.headers.get("Retry-After") ?? "unspecified"),
    );
  return response;
}

await fs.mkdir("data/market", { recursive: true });
const lock = await fs.open(file + ".lock", "wx");
const temporary = file + "." + process.pid + ".tmp";
try {
  try {
    const previous = await fs.readFile(file, "utf8").catch((error) => {
      if (error.code !== "ENOENT") throw error;
      return fs.readFile("data/market/tool-prices.json", "utf8");
    });
    for (const snapshot of JSON.parse(previous))
      snapshots.set(
        JSON.stringify([snapshot.league, snapshot.category]),
        snapshot,
      );
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const response = await get(root + "leagues");
  assert(response.ok, "Could not load published PoE2 economy leagues.");
  const available = await response.json();
  assert(Array.isArray(available));
  const active = available
    .map((entry) => entry.id)
    .filter((id) => typeof id === "string" && id.trim());
  const requested = process.argv.slice(2);
  const leagues = requested.length ? [...new Set(requested)] : active;
  assert(
    leagues.length && leagues.every((league) => active.includes(league)),
    "Use a published poe.ninja league ID.",
  );
  for (const league of leagues) {
    let count = 0;
    for (const category of categories) {
      const key = JSON.stringify([league, category]);
      const previous = snapshots.get(key);
      if (
        previous &&
        Date.now() - Date.parse(previous.checkedAt ?? previous.fetchedAt) <
          3_600_000
      )
        continue;
      const url =
        root +
        "stash/current/item/overview?" +
        new URLSearchParams({ league, type: category });
      await pause(1000);
      const response = await get(url, previous?.etag);
      if (response.status === 304 && previous) {
        snapshots.set(key, {
          ...previous,
          checkedAt: new Date().toISOString(),
        });
        continue;
      }
      if (response.status === 404) {
        console.log("Unavailable category:", league, category);
        continue;
      }
      assert(
        response.ok,
        "Could not fetch " +
          league +
          " " +
          category +
          ": HTTP " +
          response.status,
      );
      const { core, lines } = await response.json();
      const currency = core?.items?.find(
        (item) => item.id === core.primary,
      )?.name;
      assert(
        Array.isArray(lines) &&
          (!lines.length || (typeof currency === "string" && currency.trim())),
        "Missing primary currency or estimates for " + league + " " + category,
      );
      const rows = lines
        .filter(
          (item) =>
            typeof item.name === "string" &&
            item.name.trim() &&
            typeof item.detailsId === "string" &&
            item.detailsId &&
            Number.isFinite(item.primaryValue) &&
            item.primaryValue > 0,
        )
        .map((item) => ({
          id: String(item.id),
          detailsId: item.detailsId,
          name: item.name,
          baseType:
            typeof item.baseType === "string" ? item.baseType : undefined,
          variant: typeof item.variant === "string" ? item.variant : undefined,
          corrupted:
            typeof item.corrupted === "boolean" ? item.corrupted : undefined,
          listingCount:
            Number.isSafeInteger(item.listingCount) && item.listingCount >= 0
              ? item.listingCount
              : undefined,
          value: item.primaryValue,
        }));
      assert(
        !lines.length || rows.length,
        "No usable prices in " + league + " " + category,
      );
      if (!rows.length && previous?.rows.length) {
        console.log(
          "Empty category; retaining the previous estimates:",
          league,
          category,
        );
        continue;
      }
      const fetchedAt = new Date().toISOString();
      snapshots.set(key, {
        league,
        category,
        currency: currency ?? "",
        url,
        fetchedAt,
        etag: response.headers.get("ETag"),
        rows,
      });
      count += rows.length;
    }
    console.log(league + ": " + count + " estimates downloaded");
  }
  if (snapshots.size) {
    await fs.writeFile(temporary, JSON.stringify([...snapshots.values()]));
    await fs.rename(temporary, file);
  }
} finally {
  try {
    await fs.rm(temporary, { force: true });
  } finally {
    await lock.close();
    await fs.rm(file + ".lock", { force: true });
  }
}
