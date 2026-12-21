import type { Entry } from "./db";

const endpoint = "https://poe.ninja/poe2/api/economy/exchange/current/overview";
type ExchangeData = {
  core?: { primary: string; items: { id: string; name: string }[] };
  items?: { id: string; name: string }[];
  lines?: { id: string; primaryValue: number }[];
};
const dataCache = new Map<string, { observed: string; data: ExchangeData }>();
let retryAt = 0;

export function mentionsLeague(text: string, league: string) {
  const name = league.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(?:^|[^a-z0-9])(${name})(?![a-z0-9])`, "gi");
  return [...text.matchAll(pattern)].some((match) => {
    const at = match.index + match[0].length - match[1].length;
    return !/\b(?:hardcore|hc|ssf|solo self.found|ruthless)[ -]+$/i.test(
      text.slice(0, at),
    );
  });
}

export function matchesLeague(text: string, league: string, selected?: string) {
  return selected
    ? selected.toLowerCase() === league.toLowerCase()
    : mentionsLeague(text, league);
}

export async function findCurrencyRate(
  query: string,
  playerQuestion: string,
  signal: AbortSignal,
  selectedLeague?: string,
): Promise<Entry | undefined> {
  const parts = query.split("|").map((part) => part.trim());
  const [item, league] = parts;
  if (parts.length !== 2 || !item || !league) return;
  if (
    ![item, league].every((value) =>
      /^[a-z0-9][a-z0-9 '’-]{1,62}$/i.test(value),
    )
  )
    return;
  // An explicit league avoids treating a different economy's quote as the player's rate.
  if (
    !matchesLeague(playerQuestion, league, selectedLeague) ||
    Date.now() < retryAt
  )
    return;
  const url =
    endpoint + "?" + new URLSearchParams({ league, type: "Currency" });
  let snapshot = dataCache.get(league.toLowerCase());
  try {
    if (!snapshot || Date.now() - Date.parse(snapshot.observed) > 300_000) {
      const response = await fetch(url, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
        cache: "no-store",
        redirect: "error",
      });
      if (response.status === 429 || response.status === 503) {
        const after = response.headers.get("Retry-After");
        const wait =
          after && /^\d+$/.test(after)
            ? Number(after) * 1000
            : after
              ? Date.parse(after) - Date.now()
              : 0;
        retryAt =
          Date.now() + Math.max(60_000, Number.isFinite(wait) ? wait : 0);
        return;
      }
      if (!response.ok) return;
      snapshot = {
        observed: new Date().toISOString(),
        data: await response.json(),
      };
      if (dataCache.size >= 16 && !dataCache.has(league.toLowerCase()))
        dataCache.delete(dataCache.keys().next().value!);
      dataCache.set(league.toLowerCase(), snapshot);
    }
    const { core, items, lines } = snapshot.data;
    if (
      !core ||
      !Array.isArray(core.items) ||
      !Array.isArray(items) ||
      !Array.isArray(lines)
    )
      return;
    const name = items.find(
      (data) =>
        typeof data.name === "string" &&
        data.name.toLowerCase() === item.toLowerCase(),
    );
    const primary = core.items.find((data) => data.id === core.primary);
    const line = lines.find((data) => data.id === name?.id);
    if (
      !name ||
      !primary?.name ||
      !line ||
      !Number.isFinite(line.primaryValue) ||
      line.primaryValue <= 0
    )
      return;
    return {
      id: "live:ninja:" + league.toLowerCase() + ":" + name.id,
      kind: "currency",
      name: name.name + " exchange snapshot",
      type: "Public third-party trade estimate",
      body: `League: ${league}. 1 ${name.name} is estimated at ${line.primaryValue} ${primary.name} by the Currency Exchange overview. This is an aggregate estimate, not an executable quote. Last fetched: ${snapshot.observed}.`,
      source: [url],
      href: url,
      props: { League: league, FetchedAt: snapshot.observed },
      links: [],
      patch: "League market snapshot",
      aliases: [],
    };
  } catch {
    return;
  }
}
