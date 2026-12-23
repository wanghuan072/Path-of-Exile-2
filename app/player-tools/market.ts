import { currencyRowsAt, latestCurrencyCursor } from "../market-data";
import { summarize, type Coin, type Book } from "./prices";
import { entityImage } from "../EntityArtwork";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { weekly } from "./weekly";
import { db } from "../db";
let snapshot:
  | { id: string; book: Book; coins: Map<string, Coin>; extended?: Book }
  | undefined;
export function market(withWeek = false) {
  const end = latestCurrencyCursor() ?? 0;
  const { id } = db();
  if (snapshot?.id !== id || snapshot.book.end !== end) {
    const coins = new Map<string, Coin>(),
      used = new Set<string>();
    for (const e of db().list("currency")) {
      const key = e.id.match(/Metadata\/Items\/.+$/)?.[0];
      if (!key || used.has(e.name) || coins.has(key)) continue;
      used.add(e.name);
      coins.set(key, { name: e.name, image: entityImage(e.id)?.src });
    }
    if (!used.has("Verisium"))
      coins.set("Metadata/Items/Currency/CurrencyVerisiumMetal1", {
        name: "Verisium",
      });
    snapshot = { id, coins, book: summarize(end, coins, currencyRowsAt) };
  }
  if (!withWeek) return snapshot.book;
  if (!snapshot.extended) {
    snapshot.extended = { ...snapshot.book };
    try {
      snapshot.extended.week = weekly(
        JSON.parse(
          gunzipSync(readFileSync("data/market/week.json.gz")).toString("utf8"),
        ),
        snapshot.book,
        snapshot.coins,
      );
    } catch {
      console.error("Weekly exchange history unavailable");
    }
  }
  return snapshot.extended;
}
