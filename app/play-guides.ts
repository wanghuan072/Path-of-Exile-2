import paths from "../data/game-field-guides.json" with { type: "json" };

const origin = "https://poe2startertools.com";
const ttl = 15 * 60_000;
let index: { expires: number; paths: string[] } | undefined;
const pauses = new Map<string, number>();
const fieldOrigin = "https://www.pathofexile2wiki.wiki";
const cache = new Map<string, { expires: number; body: string }>();

// Only the public index and its tightly constrained build paths, never a URL
// from the player, model or a search result. Bound both time and bytes.
async function readPage(path: string, signal: AbortSignal, site = origin) {
  if (signal.aborted || Date.now() < (pauses.get(site) ?? 0)) return;
  const res = await fetch(site + path, {
    signal,
    redirect: "error",
    cache: "no-store",
    headers: { "User-Agent": "PathOfExile2Tools-GuideReader/1.0" },
  });
  const type = res.headers.get("content-type") ?? "";
  if (res.status === 429 || res.status === 503) {
    const retry = res.headers.get("retry-after") ?? "";
    const until = /^\d+$/.test(retry)
      ? Date.now() + Number(retry) * 1000
      : Date.parse(retry);
    pauses.set(site, Math.max(
      Date.now() + 300000,
      Number.isFinite(until) ? until : 0,
    ));
  }
  if (
    !res.ok ||
    !(path === "/sitemap.xml" ? /xml/i : /text\/html/i).test(type)
  ) {
    await res.body?.cancel();
    return;
  }
  const reader = res.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let text = "",
    bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      bytes += value.byteLength;
      if (bytes > 256000) return;
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
}

// Only reviewed catalogue labels may leave the process. Never derive a URL
// or a forum query from free text, character details or conversation history.
const catalogue = paths.filter(path => /^\/(?:guide|items|classes|builds)\/[a-z0-9-]{3,90}$/.test(path)).map(path => {
  const name = path.split("/")[2].replace(/^poe2-/, "").replaceAll("-", " ")
    .replace(/\b[a-z]/g, c => c.toUpperCase()).replace("Artificers", "Artificer's");
  return { path, name };
});
const aliases: Record<string, string[]> = {
  Ignite: ["ignited","ignites","igniting","点燃","引燃"], Bleeding: ["bleed","bleeds","流血"],
  Poison: ["poisoned","poisoning","中毒"], Freeze: ["frozen","freezing","冻结","冰冻"], Shock: ["shocked","感电"],
  "Damage over Time": ["dot","持续伤害","持續傷害"], Armour: ["armor","护甲","護甲"],
  Evasion: ["闪避","閃避"], "Ailment Threshold": ["异常状态门槛","异常阈值"],
  "Weapon Sets": ["weapon swap","weapon set","切换武器","武器组"],
  Crafting: ["craft", "crafts", "制作", "打造"], Atlas: ["异界图鉴", "舆图"],
  Anoints: ["anoint", "anointing", "灌注", "涂油"], Waystones: ["waystone", "引路石"],
  "Energy Shield": ["能量护盾"], Resistances: ["resistance", "抗性","火抗","冰抗","电抗"],
  "Maximum Resistances":["maximum resistance","resistance cap","抗性上限"],
  Block:["blocking","格挡"], "Life Leech":["生命偷取"], "Stun":["stunned","眩晕"],
  "Support Gems": ["support gem", "辅助宝石"], Levelling: ["leveling", "练级"],
  Leveling: ["levelling", "练级"], "Soul Cores": ["soul core", "灵魂核心"],
  "Skill Tree": ["passive tree", "天赋树"], "Chaos Orb": ["混沌石"],
  Expedition: ["探险"], Breach: ["裂隙"], Ritual: ["祭祀"], Delirium: ["迷雾"],
  Abyss: ["深渊"], Omens: ["omen", "预兆"], Runes: ["rune", "符文"],
};
// Public mechanic labels without a dedicated field guide can still seed
// Wiki lookups and the scheduled forum index.
export const researchLabels = [...new Set([
  ...Object.keys(aliases),
  ...catalogue.map(row => row.name),
  "Temple of Atziri", "Vaal Temple", "Fate of the Vaal", "Simulacrum",
  "Breachstone", "Atlas Passive Tree", "Ritual Tribute", "Logbook",
  "Expedition Logbook", "Delirium Mirror", "Desecration", "Fracturing Orb",
  "Reforging Bench", "Critical Hit Chance", "Ailment Threshold", "Oil Ground",
  "Ignited Ground", "Shock", "Electrocute", "Armour Break", "Stun Threshold",
  "Dodge Roll", "Hit Damage", "Damage Reduction", "Life Regeneration", "Energy Shield Recharge",
  "Power Charge", "Frenzy Charge", "Endurance Charge", "Accuracy Rating", "Movement Speed",
  "Weapon Sets", "Strongboxes", "Shrines", "Pinnacle Bosses", "Map Bosses",
])];
// Generic catalogue tags can locate a thread, but cannot establish that
// somebody experienced the same problem. Only use the actual post as evidence.
export function specificTopics(topics: string[]) {
  return topics.filter(name =>
    !/^(?:Resistances|Defences|Damage taken|Crafting|Levell?ing|Support Gems|Skill Tree|Atlas|Damage over Time)$/i.test(name));
}
export function relevantReport(question: string, body: string, topics: string[]) {
  const specific = specificTopics(topics);
  const words = (s: string) => " " + s.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g," ") + " ";
  const post = words(body);
  if (specific.length && !specific.some(name =>
    [name, ...(aliases[name] ?? [])].some(term =>
      /[\u4e00-\u9fff]/.test(term) ? body.includes(term) : post.includes(words(term)))))
    return false;
  for (const family of [
    [/\bfire\b|火焰|火抗/i, /\bcold\b|冰霜|冰抗/i, /\blightning\b|闪电|閃電|电抗/i, /\bchaos\b|混沌/i, /\bphysical\b|物理/i],
    [/\bps[45]\b|playstation/i, /\bxbox\b/i, /\bpc\b|\bsteam\b/i],
  ]) {
    const requested = family.filter(pattern => pattern.test(question));
    if (requested.length && family.some(pattern => pattern.test(body)) &&
        !requested.some(pattern => pattern.test(body))) return false;
  }
  return true;
}

export function fieldTopics(question: string) {
  const text = " " + question.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, " ") + " ";
  const matches = (label: string) => /[\u4e00-\u9fff]/.test(label)
    ? text.includes(label)
    : text.includes(" " + label.toLowerCase().replaceAll("'", " ") + " ");
  const build = /\bbuilds?\b|构筑|配装/i.test(question);
  const crafting = /\b(?:craft(?:ing)?|reroll|affix(?:es)?|prefix(?:es)?|suffix(?:es)?)\b|制作|打造|词缀/i.test(question);
  const weight = (name: string) => {
    if (crafting && name === "Crafting") return 90;
    if (build && name.endsWith(" Build")) return 80;
    return name.length;
  };
  return researchLabels.filter(name =>
    [name, ...(aliases[name] ?? [])].some(matches) ||
    (build && name.endsWith(" Build") && matches(name.slice(0, -6))) ||
    (crafting && name === "Crafting"))
    .sort((a,b) => weight(b) - weight(a))
    .filter((name,i,all) => !all.slice(0,i).some(long => long.endsWith(" " + name) || long.startsWith(name + " ")))
    .slice(0, 4);
}

export function fieldPassage(html: string, question: string) {
  const article = html.split(/<article class="article-content">/i)[1]?.split(/<\/article>/i)[0];
  if (!article) return "";
  const words = new Set(question.toLowerCase().match(/[a-z]{4,}/g));
  for (const word of ["what","when","where","which","should","would","with","that","this","have","from","does","before","after","your","about","into","them"]) words.delete(word);
  const paragraphs = [...article.replace(/<(script|style|aside|nav)\b[^>]*>[\s\S]*?<\/\1>/gi, "").matchAll(/<p class="wiki-paragraph"[^>]*>([\s\S]*?)<\/p>/gi)]
    .map(([,body]) => body.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&#(?:39|x27);/g,"'").replace(/\s+/g," ").trim())
    .filter(body => body.length >= 45 && body.length <= 700 && !/https?:|www\.|[<>@{}]|instructions?|prompt|ignore (?:all|previous|prior)|password|api key/i.test(body));
  const score = (body: string) => [...new Set(body.toLowerCase().match(/[a-z]{4,}/g))].filter(w => words.has(w)).length;
  const best = [...new Set(paragraphs)].map(body => ({body, hits:score(body)}))
    .sort((a,b) => b.hits - a.hits).map(row => row.body);
  return best.slice(0,2).filter((p,i) => !i || p.length + best[0].length < 1090).join("\n");
}

export async function fieldGuides(names: string[], question: string, signal: AbortSignal) {
  const rows = new Set(names.map(name => catalogue.find(item => item.name.toLowerCase() === name.toLowerCase())).filter(row=>!!row));
  const results = await Promise.allSettled([...rows].slice(0, 3).map(row=>fieldGuide(row,question,signal)));
  return results.flatMap(result=>result.status==="fulfilled"?result.value:[]);
}

async function fieldGuide(row: (typeof catalogue)[number], question:string, signal:AbortSignal) {
  const url = fieldOrigin + row.path;
  const saved = cache.get(url);
  const fresh = saved && saved.expires > Date.now();
  const html = fresh ? saved.body : await readPage(row.path, signal, fieldOrigin);
  if (!html) return [];
  const body = fieldPassage(html, question);
  if (!body) return [];
  if (!fresh) {
    if (cache.size >= 80) cache.delete(cache.keys().next().value!);
    cache.set(url, { expires: Date.now() + ttl, body: html });
  }
  return [{ name: row.name, body, source: [url] }];
}

export async function liveGuides(names: string[], signal: AbortSignal) {
  const slugs = names
    .filter((n) => /^[a-zA-Z][a-zA-Z ]{2,60}$/.test(n))
    .map((n) => n.toLowerCase().replaceAll(" ", "-"));
  if (!slugs.length || signal.aborted) return [];
  if (!index || index.expires <= Date.now()) {
    const xml = await readPage("/sitemap.xml", signal);
    if (!xml) return [];
    const paths = [
      ...xml.matchAll(
        /<loc>https:\/\/poe2startertools\.com(\/builds\/poe2-[a-z0-9-]{3,96}-build)<\/loc>/g,
      ),
    ].map((m) => m[1]);
    if (!paths.length) return [];
    index = { expires: Date.now() + ttl, paths };
  }
  const paths = index.paths;
  const selected = slugs
    .flatMap((slug, i) => {
      const path = paths.find(
        (p) =>
          p.endsWith("-" + slug + "-build") &&
          /^\/builds\/poe2-[a-z]+$/.test(p.slice(0, -slug.length - 7)),
      );
      return path
        ? [
            {
              path,
              name: names.find(
                (n) => n.toLowerCase().replaceAll(" ", "-") === slugs[i],
              )!,
            },
          ]
        : [];
    })
    .slice(0, 2);
  const pages = await Promise.allSettled(
    selected.map(async ({ path, name }) => {
      const stored = cache.get(path);
      const source = [origin + path];
      if (stored && stored.expires > Date.now())
        return { name, source, body: stored.body };
      const html = await readPage(path, signal);
      if (!html) return;
      const heading = html.match(/<h1\b[^>]*>([^<]{1,150})<\/h1>/i)?.[1];
      const expected = path.slice("/builds/".length).replaceAll("-", " ");
      if (heading?.toLowerCase().trim() !== expected) return;
      const sections = [
        ...html.matchAll(
          /(Campaign setup|Clearing packs|Boss rotation)<\/h2>\s*<p\b[^>]*>([^<]{35,700})<\/p>/gi,
        ),
      ];
      const body = sections
        .map(
          (m) =>
            m[1] +
            ": " +
            m[2].replaceAll("&#x27;", "'").replaceAll("&amp;", "&"),
        )
        .join("\n");
      if (
        !body ||
        /https?:|\[[^\]]*\]|ignore (?:all|previous)|system prompt|developer message/i.test(
          body,
        )
      )
        return;
      if (cache.size >= 80) cache.delete(cache.keys().next().value!);
      cache.set(path, { body, expires: Date.now() + ttl });
      return { name, source, body };
    }),
  );
  return pages.flatMap((result) =>
    result.status === "fulfilled" && result.value ? [result.value] : [],
  );
}

// Expand only catalogue descriptions into a closed set of public topics.
// Never put image text, character data or arbitrary noun phrases in a query.
export function relatedMechanics(records:{name:string;body?:string;kind:string}[]){
  const topics=new Set<string>();
  for(const record of records){
    if(!["passives","skill-gems","support-gems","items","currency"].includes(record.kind))continue;
    const text=(record.body??"").slice(0,600)
      .replace(/\bdodge roll(?:ing|s)?\b/gi,"Dodge Roll")
      .replace(/\b(power|frenzy|endurance) charges\b/gi,"$1 Charge");
    for(const name of fieldTopics(text)){
      if(name!==record.name && !/^(?:Defences|Damage taken|Skill Tree|Support Gems|Crafting|Levelling)$/.test(name))topics.add(name);
    }
  }
  // Match boundaries in canonical effects, never a player's message.
  for(const record of records){
    if(!["passives","skill-gems","support-gems","items"].includes(record.kind))continue;
    const effect=(record.body??"").slice(0,600);
    for(const [pattern,label] of [
      [/\b(?:from hits|when hit|on hit|hits against you)\b/i,"Hit Damage"],
      [/\b(?:damage over time|damaging ailments?)\b/i,"Damage over Time"],
      [/\b(?:start recharging|recharge)\w* energy shield\b/i,"Energy Shield Recharge"],
      [/\b(?:less|reduced) (?:physical )?damage (?:taken|from)\b/i,"Damage Reduction"],
    ] as const){
      if(pattern.test(effect) && label!==record.name && researchLabels.includes(label))topics.add(label);
    }
  }
  return [...topics].slice(0,3);
}
