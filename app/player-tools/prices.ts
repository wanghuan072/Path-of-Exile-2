import type { Market } from "../market-data";
export type Coin = { name: string; image?: string };
export type Book = {
  end: number;
  week?: { coverage: number[]; leagues: { name: string; pairs: number[][] }[] };
  coins: Coin[];
  leagues: { name: string; pairs: number[][] }[];
};
export const units = ["Exalted Orb", "Divine Orb", "Chaos Orb"];
// Eight six-hour buckets. Each carries actual traded quantities for both sides.
export function summarize(
  end: number,
  coins: Map<string, Coin>,
  read: (hour: number) => Record<string, Market> | undefined,
): Book {
  const groups = new Map<string, Map<string, number[]>>(),
    indices = new Map<string, number>(),
    list: Coin[] = [];
  function index(id: string) {
    if (!indices.has(id)) {
      indices.set(id, list.length);
      list.push(coins.get(id)!);
    }
    return indices.get(id)!;
  }
  for (let i = 0; i < 48; i++) {
    const h = end - (48 - i) * 3600;
    for (const row of Object.values(read(h) ?? {})) {
      const {
        league,
        pair: [a, b],
        volumes: [x, y],
      } = row;
      if (
        !league ||
        row.hour !== h ||
        a === b ||
        !coins.has(a) ||
        !coins.has(b) ||
        ![x, y].every((n) => Number.isFinite(n) && n > 0)
      )
        continue;
      if (!groups.has(league)) groups.set(league, new Map());
      const pairs = groups.get(league)!;
      const [l, r] = [index(a), index(b)],
        key = Math.min(l, r) + "-" + Math.max(l, r);
      const v = pairs.get(key) ?? [l, r, ...Array(16).fill(0)];
      const offset = 2 + 2 * Math.floor(i / 6);
      v[offset] += v[0] === l ? x : y;
      v[offset + 1] += v[0] === l ? y : x;
      pairs.set(key, v);
    }
  }
  return {
    end,
    coins: list,
    leagues: Array.from(groups, ([name, pairs]) => ({
      name,
      pairs: [...pairs.values()],
    })).sort((a, b) => b.pairs.length - a.pairs.length),
  };
}
export function exchange(book: Book, league: string, start = 4, stop = 8) {
  const pairs = book.leagues.find((l) => l.name === league)?.pairs ?? [];
  const graph = new Map<string, Map<string, number>>();
  function insert(a: string, b: string, n: number) {
    if (!graph.has(a)) graph.set(a, new Map());
    graph.get(a)!.set(b, n);
  }
  for (const [l, r, ...v] of pairs) {
    let x = 0,
      y = 0;
    for (let i = start; i < stop; i++) {
      x += v[2 * i];
      y += v[2 * i + 1];
    }
    if (!x || !y) continue;
    const a = book.coins[l].name,
      b = book.coins[r].name;
    insert(a, b, x);
    insert(b, a, y);
  }
  function direct(a: string, b: string) {
    const x = graph.get(a)?.get(b),
      y = graph.get(b)?.get(a);
    return x && y ? { rate: y / x, volume: x, via: "" } : null;
  }
  function quote(a: string, b: string) {
    if (a === b) return { rate: 1, volume: 0, via: "" };
    const q = direct(a, b);
    if (q) return q;
    for (const via of units) {
      const x = direct(a, via),
        y = direct(via, b);
      if (x && y) return { rate: x.rate * y.rate, volume: 0, via };
    }
    return null;
  }
  return { quote, graph };
}

// Resolve defaults against the current 24-hour window, not the previous one.
export function marketPair(
  market: ReturnType<typeof exchange>,
  preferredUnit: string,
  preferredSource: string,
) {
  const { graph, quote } = market;
  const unit =
    [preferredUnit, ...units].find((n) => graph.has(n)) ??
    graph.keys().next().value ??
    "";
  const source =
    [preferredSource, "Divine Orb", ...units].find(
      (n) => n !== unit && quote(n, unit),
    ) ??
    graph.get(unit)?.keys().next().value ??
    "";
  return { unit, source };
}
