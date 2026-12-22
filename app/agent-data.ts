import type { Entry, Point } from "./db";
import { matchesLeague } from "./exchange-data";
import {
  currencyMarket,
  currencyRowsAt,
  equipmentEstimates,
  latestCurrencyCursor,
  type Market,
} from "./market-data";

export function findTreePath(
  query: string,
  nodes: Point[],
  snapshot: string,
): Entry[] {
  const match = query.match(/^(\d{1,5})\s*>\s*(\d{1,5})$/);
  if (!match) return [];
  const [, startText, endText] = match;
  const start = Number(startText),
    end = Number(endText);
  const graph = new Map(
    nodes.filter((node) => !node.branch).map((node) => [node.id, node]),
  );
  if (!graph.has(start) || !graph.has(end)) return [];
  const queue = [start];
  const previous = new Map<number, number | null>([[start, null]]);
  for (let i = 0; i < queue.length && !previous.has(end); i++) {
    for (const id of graph.get(queue[i])!.edges) {
      if (!graph.has(id) || previous.has(id)) continue;
      previous.set(id, queue[i]);
      queue.push(id);
    }
  }
  if (!previous.has(end)) return [];
  const path: number[] = [];
  for (let id: number | null = end; id !== null; id = previous.get(id) ?? null)
    path.push(id);
  path.reverse();
  const source = `https://github.com/grindinggear/poe2-skilltree-export/blob/${snapshot}/data.json`;
  return [
    {
      id: `tree-path:${start}:${end}`,
      kind: "passives",
      name: `Passive graph path ${start} to ${end}`,
      type: "Graph path only",
      body: `The main-tree export has this shortest graph route: ${path.join(" → ")}. It traverses ${path.length - 1} edges. Allocation rules, class start, weapon sets and available points are not verified. Do not call this a legal allocation.`,
      source: [source],
      href: "/skill-tree",
      props: { Edges: path.length - 1 },
      links: [],
      patch: `GGG ${snapshot.slice(0, 8)}`,
      aliases: [],
    },
  ];
}

export function readEquipmentEstimates(
  query: string,
  playerText: string,
  selectedLeague?: string,
): Entry[] {
  const [name, league, extra] = query.split("|").map((part) => part.trim());
  if (
    !name ||
    !league ||
    extra !== undefined ||
    !matchesLeague(playerText, league, selectedLeague)
  )
    return [];
  const matches = equipmentEstimates(name, league);
  return matches.slice(0, 6).map((row) => ({
    id: "equipment-estimate:" + row.league + ":" + row.category + ":" + row.id,
    kind: "items",
    name: row.name + " equipment estimate",
    type: "poe.ninja listing-based estimate",
    body: [
      `League: ${row.league}. Estimate: ${row.value} ${row.currency}.`,
      row.baseType ? "Base type: " + row.baseType : "",
      row.variant ? "Variant: " + row.variant : "",
      row.corrupted === undefined
        ? ""
        : row.corrupted
          ? "Corrupted"
          : "Uncorrupted",
      row.listingCount === undefined ? "" : "Listings: " + row.listingCount,
      `Source fetched at ${row.fetchedAt} UTC${Date.now() > row.staleAfter ? " (older than 2 hours)" : ""}.`,
      matches.length > 1
        ? `There are ${matches.length} matching listings-based variants; each estimate applies to its own listing group.`
        : "",
      "Estimate based on listings. It does not establish completed sales, a guaranteed quote, or the value of a particular roll.",
    ]
      .filter(Boolean)
      .join(" "),
    source: [row.source],
    href: row.source,
    props: {
      League: row.league,
      Currency: row.currency,
      FetchedAt: row.fetchedAt,
    },
    links: [],
    patch: "League market snapshot",
    aliases: [],
  }));
}

export function readCurrencyHistory(
  query: string,
  playerText: string,
  selectedLeague?: string,
  currencies: Entry[] = [],
): Entry[] {
  const [league, first, second, startText, endText, extra] = query
    .split("|")
    .map((x) => x.trim());
  if (
    extra !== undefined ||
    !league ||
    !first ||
    !second ||
    !matchesLeague(playerText, league, selectedLeague)
  )
    return [];
  const names = new Map(
    currencies.map((currency) => [
      currency.id.replace(/^(?:base:|bulk:repoe:item:)/, ""),
      currency.name,
    ]),
  );
  const resolve = (text: string) => {
    if (/^Metadata\/Items\/[\w/]+$/.test(text)) return text;
    const ids = [...names].filter(
      ([, name]) => name.toLowerCase() === text.toLowerCase(),
    );
    return ids.length === 1 ? ids[0][0] : undefined;
  };
  const firstId = resolve(first),
    secondId = resolve(second);
  if (!firstId || !secondId || firstId === secondId) return [];
  const relative =
    endText === undefined && (startText === "latest" || startText === "last24");
  if (
    !relative &&
    ![startText, endText].every((value) => /^\d{10}$/.test(value ?? ""))
  )
    return [];
  const end = relative ? (latestCurrencyCursor() ?? 0) - 3600 : Number(endText);
  const start = relative
    ? end - (startText === "last24" ? 23 * 3600 : 0)
    : Number(startText);
  if (
    start <= 0 ||
    start % 3600 ||
    end % 3600 ||
    end < start ||
    end - start > 23 * 3600 ||
    end + 3600 > Date.now() / 1000
  )
    return [];
  try {
    const found: Market[] = [];
    for (let hour = start; hour <= end; hour += 3600) {
      const hourly = currencyRowsAt(hour) ?? currencyMarket().rows;
      const row =
        hourly[JSON.stringify([league, `${firstId}|${secondId}`, hour])] ??
        hourly[JSON.stringify([league, `${secondId}|${firstId}`, hour])];
      if (
        row &&
        row.hour === hour &&
        row.pair.length === 2 &&
        row.volumes.length === 2 &&
        row.volumes.every((value) => Number.isSafeInteger(value) && value >= 0)
      )
        found.push(row);
    }
    if (!found.length) return [];
    const source = "https://web.poecdn.com/api/currency-exchange/poe2";
    return [
      {
        id: `market-history:${league}:${first}:${second}:${start}:${end}`,
        kind: "currency",
        name: `GGG exchange history: ${first} / ${second}`,
        type: "Historical traded volumes",
        patch: "League market snapshot",
        body: `League: ${league}. ${found.length} of ${(end - start) / 3600 + 1} completed UTC hours have observations; missing hours are unknown. GGG completed exchange aggregates by currency. An implied past rate is the second currency's volume divided by the first's volume for the same pair and hour. It is not a live quote.\n${found
          .map((row) => {
            const position = row.pair.indexOf(firstId);
            const [firstVolume, secondVolume] = [
              row.volumes[position],
              row.volumes[1 - position],
            ];
            const firstName = names.get(firstId) ?? firstId;
            const secondName = names.get(secondId) ?? secondId;
            return `${new Date(row.hour * 1000).toISOString()}: ${firstVolume} ${firstName}, ${secondVolume} ${secondName}${firstVolume && secondVolume ? `; implied 1 ${firstName} = ${Number((secondVolume / firstVolume).toPrecision(6))} ${secondName}` : ""}${row.fetchedAt ? `; fetched ${row.fetchedAt}` : ""}.`;
          })
          .join("\n")}`,
        source: [
          found[0].url,
          ...(found.length > 1 ? [found.at(-1)!.url] : []),
        ],
        href: found[0].url || source,
        props: { League: league },
        links: [],
        aliases: [],
      },
    ];
  } catch {
    return [];
  }
}
