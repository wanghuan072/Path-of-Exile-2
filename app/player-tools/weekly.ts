import type { Book, Coin } from "./prices";
export type Week = {
  end: number;
  labels: string[];
  hours: Record<string, number[]>;
};
export function weekly(data: Week, book: Book, coins: Map<string, Coin>) {
  if (data.end !== book.end) return;
  const index = new Map(book.coins.map((c, i) => [c.name, i]));
  const keys = data.labels.map((k) => index.get(coins.get(k)?.name ?? ""));
  const leagues = new Map<string, Map<number, number[]>>();
  const coverage = Array(7).fill(0) as number[];
  for (let i = 0; i < 168; i++) {
    const rows = data.hours[data.end - (168 - i) * 3600],
      day = Math.floor(i / 24);
    if (!rows || rows.length % 5) continue;
    coverage[day]++;
    for (let j = 0; j < rows.length; j += 5) {
      const league = data.labels[rows[j]],
        a = keys[rows[j + 1]],
        b = keys[rows[j + 2]],
        x = rows[j + 3],
        y = rows[j + 4];
      if (!league || a == null || b == null || a === b || !(x > 0 && y > 0))
        continue;
      if (!leagues.has(league)) leagues.set(league, new Map());
      const pairs = leagues.get(league)!,
        id = Math.min(a, b) * book.coins.length + Math.max(a, b);
      let pair = pairs.get(id);
      if (!pair) {
        pair = [a, b, ...Array(14).fill(0)];
        pairs.set(id, pair);
      }
      pair[2 + day * 2] += a === pair[0] ? x : y;
      pair[3 + day * 2] += a === pair[0] ? y : x;
    }
  }
  return {
    coverage,
    leagues: Array.from(leagues, ([name, pairs]) => ({
      name,
      pairs: [...pairs.values()],
    })),
  };
}
