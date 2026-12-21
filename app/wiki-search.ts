import type { Entry } from "./db";

const wiki = "https://www.poe2wiki.net";
const cache = new Map<string, { expires: number; entries: Entry[] }>();
const inflight = new Map<string, Promise<Entry[]>>();
let retryAt = 0;
const requestHeaders = { "User-Agent": "ExileAI-LocalResearch/1.0" };

async function wikiApi(params: Record<string, string>, signal: AbortSignal) {
  if (Date.now() < retryAt) return;
  const url = new URL("/w/api.php", wiki);
  url.search = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    maxlag: "5",
    ...params,
  }).toString();
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(4500)]),
    headers: requestHeaders,
    redirect: "error",
    cache: "no-store",
  });
  if (response.status === 429 || response.status === 503) {
    const header = response.headers.get("Retry-After");
    const delay =
      header && /^\d+$/.test(header)
        ? Number(header) * 1000
        : header
          ? Date.parse(header) - Date.now()
          : 0;
    retryAt = Date.now() + Math.max(60_000, Number.isFinite(delay) ? delay : 0);
    return;
  }
  if (!response.ok) return;
  const data = await response.json();
  if (data.error?.code === "maxlag") {
    retryAt = Date.now() + 60_000;
    return;
  }
  return data;
}

const generalWords = new Set(
  "what which does where when would should there their about how from have that this you your want game guide poe".split(
    " ",
  ),
);
const topicalWords: [RegExp, string][] = [
  [
    /掉落|奖励|怎么获得|获取|刷哪里|\bdrops?\b|\b(?:obtain|acquire|get|rewards?)\b/i,
    "acquisition drop drops reward location",
  ],
  [
    /任务|怎么走|步骤|\b(?:quest|walkthrough|reach|route)\b/i,
    "walkthrough objective quest reward",
  ],
  [
    /首领|招式|怎么打|\b(?:boss|attack|dodge|phase)\b/i,
    "encounter abilities attacks phase",
  ],
  [
    /装备|制作|怎么用|\b(?:craft|crafting|socket|upgrade|forge)\b/i,
    "crafting mechanics effects usage socket",
  ],
  [
    /怎么触发|机制|\b(?:trigger|works|mechanic|interaction)\b/i,
    "mechanics interaction effects overview",
  ],
];

export function selectWikiPassages(body: string, focus: string) {
  const topic = topicalWords
    .flatMap(([pattern, words]) => (pattern.test(focus) ? [words] : []))
    .join(" ");
  const searchWords = new Set(
    ((focus + " " + topic).toLowerCase().match(/[a-z]{3,}/g) ?? []).filter(
      (word) => !generalWords.has(word),
    ),
  );
  const lines = body.replace(/\r/g, "").split("\n");
  const sections: { title: string; text: string }[] = [];
  let section = { title: "Overview", text: "" };
  for (const line of lines) {
    const heading = line.match(/^={2,}\s*(.*?)\s*={2,}$/);
    if (heading) {
      if (section.text.trim()) sections.push(section);
      section = { title: heading[1], text: "" };
    } else section.text += line + "\n";
  }
  if (section.text.trim()) sections.push(section);
  const hits = (value: string) =>
    [...searchWords].filter((word) => value.toLowerCase().includes(word))
      .length;
  const passages = sections
    .filter(
      ({ title }) =>
        !/^(references|external links|gallery|see also)$/i.test(title),
    )
    .map((entry, index) => ({
      entry,
      index,
      score: hits(entry.title) * 4 + hits(entry.text),
    }))
    .sort((a, b) => b.score - a.score || a.index - b.index);
  return passages
    .slice(0, 3)
    .map(({ entry }) => {
      const paragraphs = entry.text
        .trim()
        .split(/\n{2,}/)
        .sort((left, right) => hits(right) - hits(left));
      return (
        entry.title + "\n" + paragraphs.slice(0, 3).join("\n").slice(0, 850)
      );
    })
    .join("\n\n")
    .slice(0, 2700);
}

export function wikiSearchTerms(query: string) {
  // Accept short game keywords, never URLs, handles, or pasted character data.
  const value = query.normalize("NFKC").trim().replace(/\s+/g, " ");
  if (!/^[A-Za-z][A-Za-z0-9 '–-]{1,71}$/.test(value)) return "";
  if (value.split(" ").length > 8 || /\d{4,}/.test(value)) return "";
  return value;
}

export async function lookupWiki(
  query: string,
  signal: AbortSignal,
  focus = query,
): Promise<Entry[]> {
  const terms = wikiSearchTerms(query);
  if (!terms || signal.aborted) return [];
  const key = terms.toLowerCase();
  const rankPassages = (entries: Entry[]) =>
    entries.map((entry) => ({
      ...entry,
      body:
        selectWikiPassages(entry.body, terms + " " + focus) ||
        entry.body.slice(0, 1200),
    }));
  const cached = cache.get(key);
  if (cached && cached.expires > Date.now())
    return rankPassages(cached.entries);
  const pending = inflight.get(key);
  if (pending) return rankPassages(await pending);
  if (Date.now() < retryAt || inflight.size >= 2) return [];
  const work = (async () => {
    try {
      const data = await wikiApi(
        {
          generator: "search",
          gsrnamespace: "0",
          gsrlimit: "4",
          gsrsearch: terms,
          prop: "info|extracts",
          exintro: "1",
          explaintext: "1",
          exlimit: "4",
        },
        signal,
      );
      const pages: unknown[] = Array.isArray(data?.query?.pages)
        ? data.query.pages
        : [];
      const words = key.match(/[a-z]{3,}/g) ?? [];
      const entries: Entry[] = pages.slice(0, 4).flatMap((value) => {
        if (!value || typeof value !== "object") return [];
        const page = value as {
          ns?: number;
          pageid?: number;
          lastrevid?: number;
          title?: string;
          extract?: string;
        };
        if (
          page.ns !== 0 ||
          !Number.isSafeInteger(page.pageid) ||
          !Number.isSafeInteger(page.lastrevid) ||
          typeof page.title !== "string" ||
          typeof page.extract !== "string" ||
          page.extract.trim().length < 35
        )
          return [];
        const name = page.title.toLowerCase();
        const excerpt = page.extract.trim().slice(0, 1200);
        const hits = words.filter((word) =>
          (name + " " + excerpt.toLowerCase()).includes(word),
        ).length;
        if (
          !words.length ||
          (hits < Math.min(2, words.length) && !key.includes(name))
        )
          return [];
        const source =
          wiki +
          "/w/index.php?" +
          new URLSearchParams({
            title: page.title.replaceAll(" ", "_"),
            oldid: String(page.lastrevid),
          });
        return [
          {
            id: "live:wiki:" + page.pageid,
            kind: "mechanics",
            name: page.title,
            type: "Community Wiki · live lookup",
            body: excerpt,
            source: [source],
            href: source,
            props: {
              Attribution: "PoE 2 Wiki contributors",
              Revision: page.lastrevid!,
              PageId: page.pageid!,
            },
            links: [],
            patch: "Patch unverified",
            aliases: [],
          },
        ];
      });
      const titleScore = (entry: Entry) => {
        const name = entry.name.toLowerCase();
        if (name === key) return 100;
        return words.filter((word) => name.includes(word)).length;
      };
      entries.sort((left, right) => titleScore(right) - titleScore(left));
      const best = entries[0];
      if (best && !signal.aborted) {
        try {
          const result = await wikiApi(
            {
              pageids: String(best.props.PageId),
              prop: "info|extracts",
              explaintext: "1",
              exsectionformat: "wiki",
              exlimit: "1",
            },
            signal,
          );
          const page = result?.query?.pages?.[0];
          if (
            page?.lastrevid === best.props.Revision &&
            typeof page.extract === "string" &&
            page.extract.length > best.body.length
          )
            best.body = page.extract.slice(0, 64_000);
        } catch {
          // Search summaries are still available if the article is unavailable.
        }
      }
      if (cache.size >= 200 && !cache.has(key))
        cache.delete(cache.keys().next().value!);
      cache.set(key, {
        entries,
        expires: Date.now() + (entries.length ? 900_000 : 60_000),
      });
      return entries;
    } catch {
      return [];
    }
  })();
  inflight.set(key, work);
  try {
    return rankPassages(await work);
  } finally {
    inflight.delete(key);
  }
}
