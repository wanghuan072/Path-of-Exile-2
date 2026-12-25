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
    /\b(?:worth|gambl\w*|risk|choose|sell|keep|upgrade|instead|reroll|craft\w*)\b|值得|收益|风险|选择|打造/i,
    "acquisition alternative instead reward requirements cost consume destroy chance outcomes restrictions trade",
  ],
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
  const choosing = /\b(?:worth|choose|instead|should|gambl\w*|risk|reward\w*|craft\w*|upgrade\w*|sell|trade|keep|reroll)\b|值得|奖励|选择|替换|消耗|风险|收益/i.test(focus);
  const decisionScore = (line: string) => choosing
    ? (/\b(?:instead|rather than|alternatively|in place of|choose between|either|forfeit)\b/i.test(line) ? 14 : 0) +
      (/\b(?:consum\w+|destroy\w*|permanent\w*|once per|requires?|cannot|only if|trad[e]?able|exclusive)\b/i.test(line) ? 6 : 0)
    : 0;
  const passages = sections
    .filter(
      ({ title }) =>
        !/^(references|external links|gallery|see also)$/i.test(title),
    )
    .map((entry, index) => ({
      entry,
      index,
      score: hits(entry.title) * 4 + hits(entry.text) + decisionScore(entry.text),
    }))
    .sort((a, b) => b.score - a.score || a.index - b.index);
  // Put a passage from each useful section inside the model's excerpt budget.
  const ranked = passages.slice(0, 3).map(({entry}) => ({
    title: entry.title.slice(0, 80),
    text: entry.text.trim(),
  }));
  if (!ranked.length) return "";
  const budget = Math.floor(1050 / ranked.length);
  return ranked.map(({title, text}) => {
    const sentences = text.split(/(?<=[.!?])\s+|\n+/);
    const chosen: number[] = [];
    let space = budget - title.length - 1;
    for (const {i, score} of sentences.map((line,i) => ({i, score:hits(line) + decisionScore(line)})).sort((a,b) => b.score - a.score)) {
      if (!score && chosen.length) continue;
      if (sentences[i].length > space) continue;
      chosen.push(i);
      space -= sentences[i].length + 1;
    }
    return title + "\n" + (chosen.length ? chosen.sort((a,b)=>a-b).map(i=>sentences[i]).join(" ") : text.slice(0,space));
  }).join("\n\n");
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

// Exact public catalogue names only. No player wording or account context.
export async function wikiBatch(
  names: string[],
  signal: AbortSignal,
  focus = "",
  currentOnly=false,
) {
  const titles = [...new Set(names.map(wikiSearchTerms).filter(Boolean))].slice(
    0,
    8,
  );
  if (!titles.length || signal.aborted) return [];
  const data = await wikiApi(
    {
      titles: titles.join("|"),
      redirects: "1",
      prop: "info|extracts",
      exsectionformat: "wiki",
      exchars: "6000",
      explaintext: "1",
      exlimit: String(titles.length),
    },
    signal,
  );
  const pages: unknown[] = Array.isArray(data?.query?.pages)
    ? data.query.pages
    : [];
  // Resolve only explicit same-wiki aliases that started in the public catalogue.
  const requested = new Map(titles.map(title => [title, title]));
  for (const key of ["normalized", "redirects"]) {
    const aliases = data?.query?.[key];
    if (!Array.isArray(aliases)) continue;
    for (const alias of aliases.slice(0, 16)) {
      const original = requested.get(alias?.from);
      if (original && typeof alias?.to === "string" && wikiSearchTerms(alias.to) === alias.to &&
          !alias.tofragment && !requested.has(alias.to)) requested.set(alias.to, original);
    }
  }
  return pages.slice(0, 8).flatMap((value) => {
    const page = value as {
      ns?: number;
      title?: string;
      lastrevid?: number;
      extract?: string;
    };
    if (
      page?.ns !== 0 ||
      !page.title ||
      !requested.has(page.title) ||
      !Number.isSafeInteger(page.lastrevid) ||
      typeof page.extract !== "string" ||
      page.extract.trim().length < 35
    )
      return [];
    // Remove historical sections before ranking; otherwise a word match
    // in the changelog can displace the current description.
    const content=currentOnly?page.extract.split(/^\s*==+\s*(?:(?:version|patch) history|history|changelog|references|external links)\s*==+/im)[0]:page.extract;
    if(content.trim().length<30)return [];
    const revision = new URLSearchParams({
      title: page.title.replaceAll(" ", "_"),
      oldid: String(page.lastrevid),
    });
    return [
      {
        name: requested.get(page.title)!,
        body: (focus
          ? selectWikiPassages(content.slice(0, 6000), focus)
          : content.trim()
        ).slice(0, 1200),
        source: [wiki + "/w/index.php?" + revision],
      },
    ];
  });
}

// Only fetch a canonical skill from the catalogue, never a model-provided URL.
const skillsCache = new Map<string, { expires: number; body: string }>();
let skillPause = 0;
export async function liveSkill(name: string, signal: AbortSignal, glossary = false) {
  if (!wikiSearchTerms(name) || signal.aborted) return;
  const slug = name.replaceAll(" ", "_");
  const url = "https://poe2db.tw/us/" + encodeURIComponent(slug);
  const cacheKey = glossary ? "rule:"+url : url;
  const hit = skillsCache.get(cacheKey);
  if (hit && hit.expires > Date.now())
    return { name, source: [url], body: hit.body };
  if (skillPause > Date.now()) return;
  const res = await fetch(url, {
    signal,
    headers: requestHeaders,
    redirect: "error",
    cache: "no-store",
  });
  if (res.status === 429 || res.status === 503)
    skillPause = Date.now() + 300000;
  if (!res.ok || !res.headers.get("content-type")?.includes("text/html")) {
    await res.body?.cancel();
    return;
  }
  const reader = res.body?.pipeThrough(new TextDecoderStream()).getReader();
  if (!reader) return;
  let html = "";
  try {
    while (html.length < 128000) {
      const chunk = await reader.read();
      if (chunk.done) break;
      html += chunk.value;
      if (glossary && html.includes("</head>")) break;
    }
  } finally {
    await reader.cancel();
  }
  if (![slug,name].some(label=>html.includes("<title>" + label + " - PoE2DB,"))) return;
  if (glossary) {
    // Fixed catalogue only. Never use gem support text or a passive's bonus
    // as the definition of the homonymous mechanic.
    const body = html.match(/<meta property="og:description" content="([^"]{30,4000})"/i)?.[1]
      .replace(/&amp;/g,"&").replace(/\s+/g," ").trim();
    if (!body || !name.toLowerCase().split(" ").every(term=>body.toLowerCase().includes(term)) ||
        /^(?:supports? |[+\d-])|[<>]/i.test(body)) return;
    if (skillsCache.size >= 120) skillsCache.delete(skillsCache.keys().next().value!);
    skillsCache.set(cacheKey,{body,expires:Date.now()+600000});
    return {name,source:[url],body};
  }
  const fields = [
    ...html
      .slice(0, 128000)
      .matchAll(
        /<div class="(secDescrText|explicitMod|TextGem TitleBar|requirements)">([^]*?)<\/div>/g,
      ),
  ]
    .slice(0, 35)
    .map((m) => ({
      key: m[1],
      text: m[2]
        .replace(/<[^>]{1,1000}>/g, "")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .trim(),
    }));
  const desc = fields.find((f) => f.key === "secDescrText")?.text;
  if (!desc || desc.length < 30) return;
  let phase = "";
  const stats: string[] = [];
  for (const f of fields) {
    if (f.key === "TextGem TitleBar") {
      phase = /^[A-Za-z][A-Za-z '-]{0,36}$/.test(f.text) ? f.text : "";
    } else if (
      f.key === "explicitMod" &&
      f.text.length < 170 &&
      !/[\[\]<>_]/.test(f.text) &&
      /\d/.test(f.text)
    ) {
      const prefix =
        phase && !f.text.toLowerCase().startsWith(phase.toLowerCase() + " ")
          ? phase + ": "
          : "";
      stats.push(prefix + f.text);
    }
  }
  // Keep explicit weapon restrictions separate from level-dependent ranges.
  const requirements = fields
    .filter((f) => f.key === "requirements")
    .map((f) =>
      f.text.replace(/\s+/g, " ").replace(/^Requires:\s*/i, "Requires: "),
    )
    .filter((t) => /^Requires: [A-Za-z][A-Za-z ,'-]{1,74}$/.test(t));
  const body = [desc, ...new Set([...requirements, ...stats])]
    .join("\n")
    .slice(0, 1200);
  if (skillsCache.size >= 120)
    skillsCache.delete(skillsCache.keys().next().value!);
  skillsCache.set(url, { body, expires: Date.now() + 600000 });
  return { name, source: [url], body };
}
