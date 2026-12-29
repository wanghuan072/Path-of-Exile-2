import records from "../data/knowledge.json" with { type: "json" };
import fs from "node:fs";
import type { Entry } from "./db";
import {
  additionalEncounters,
  encounterAccess,
  encounterAccessSource,
} from "./encounter-access";
import { latestUpdate, mentionedPatches } from "./chat-context";

// A null patch means the source does not establish a game version.
const unmapped = "Unmapped export";
export const knowledgeEntries: Entry[] = records.map((record) => ({
  id: record.id,
  kind: record.topic,
  name: record.title,
  type: record.patch ? "Official patch evidence" : "Community reference",
  body: record.body,
  source: record.sources,
  href: record.sources[0],
  props: {},
  links: [],
  patch: record.patch ?? unmapped,
  aliases: record.aliases,
}));

function knowledgeFile(snapshot: string) {
  const scoped = `data/releases/${snapshot}/knowledge-import.local.json`;
  if (fs.existsSync(scoped)) return scoped;
  return (
    process.env.AI_KNOWLEDGE_FILE ||
    (fs.existsSync("data/knowledge-import.local.json")
      ? "data/knowledge-import.local.json"
      : "data/game-entries.json")
  );
}
const officialFiles = ["data/game-patches.json", "data/patch-notes.local.json"];
const gameplayFile = "data/gameplay-import.local.json";
export function importedKnowledgeStamp(snapshot: string) {
  try {
    return [...new Set([knowledgeFile(snapshot), "data/game-entries.json", ...officialFiles, gameplayFile])].reduce(
      (stamp, file) =>
        stamp + (fs.statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? 0),
      0,
    );
  } catch {
    return 0;
  }
}
type ImportedRecord = {
  id: string;
  topic: string;
  title: string;
  body: string;
  source: string;
  patch: string | null;
  revision?: number;
  license?: string;
  contentSha256?: string;
  itemClass?: string;
  observed?: string;
};
let lastImported: { snapshot: string; entries: Entry[] } | undefined;
export function loadImportedKnowledge(snapshot: string): Entry[] {
  if (!importedKnowledgeStamp(snapshot)) return [];
  const scoped = `data/releases/${snapshot}/knowledge-import.local.json`;
  try {
    // An explicit override is supplied at runtime and may be outside the project.
    const override = process.env.AI_KNOWLEDGE_FILE;
    const raw = fs.existsSync(scoped)
      ? fs.readFileSync(scoped, "utf8")
      : override
        ? fs.existsSync(/* turbopackIgnore: true */ override)
          ? fs.readFileSync(/* turbopackIgnore: true */ override, "utf8")
          : null
        : fs.existsSync("data/knowledge-import.local.json")
          ? fs.readFileSync("data/knowledge-import.local.json", "utf8")
          : fs.existsSync("data/game-entries.json")
            ? fs.readFileSync("data/game-entries.json", "utf8")
            : null;
    let batch = (
      raw === null ? { snapshot, schema: 1, records: [] } : JSON.parse(raw)
    ) as {
      snapshot: string;
      schema: number;
      records: ImportedRecord[];
    };
    // A stale developer import must not shadow the published catalogue.
    if (batch.snapshot !== snapshot && !override && !fs.existsSync(scoped) && fs.existsSync("data/game-entries.json")) {
      batch = JSON.parse(fs.readFileSync("data/game-entries.json", "utf8"));
    }
    if (batch.schema !== 1 || !Array.isArray(batch.records))
      throw Error("Invalid knowledge batch");
    // Preserve published posts absent from an older local refresh. Replace a
    // whole post together, since section IDs can change when GGG edits it.
    const posts = new Map<string, ImportedRecord[]>();
    const published = fs.existsSync("data/game-patches.json")
      ? fs.readFileSync("data/game-patches.json", "utf8") : "[]";
    const refreshed = fs.existsSync("data/patch-notes.local.json")
      ? fs.readFileSync("data/patch-notes.local.json", "utf8") : "[]";
    for (const batchText of [published, refreshed]) {
      const rows: ImportedRecord[] = JSON.parse(batchText);
      const incoming = new Map<string, ImportedRecord[]>();
      for (const row of rows) {
        const post = row.source.split("#")[0];
        if (!incoming.has(post)) incoming.set(post, []);
        incoming.get(post)!.push(row);
      }
      for (const [post, sections] of incoming) posts.set(post, sections);
    }
    const official = [...posts.values()].flat();
    const gameplay: ImportedRecord[] = fs.existsSync(gameplayFile)
      ? JSON.parse(fs.readFileSync(gameplayFile, "utf8"))
      : [];
    const seen = new Set<string>();
    const entries = [
      ...(batch.snapshot === snapshot ? batch.records : []),
      ...official,
      ...gameplay,
    ].map<Entry>((record) => {
      if (
        ![
          record.id,
          record.title,
          record.body,
          record.source,
          record.topic,
        ].every((value) => typeof value === "string" && value.trim()) ||
        seen.has(record.id)
      )
        throw Error("Invalid knowledge record");
      const url = new URL(record.source);
      const wiki = /^bulk:wiki:(\d+)(?::section:\d+)?$/.exec(record.id);
      const validOfficial =
        record.topic === "patches" &&
        typeof record.patch === "string" &&
        /^\d+\.\d+\.\d+[a-z]?$/.test(record.patch) &&
        record.id.startsWith("bulk:ggg:" + record.patch + ":") &&
        url.hostname === "pathofexile2.com" &&
        /^\/en\/community\/post\/\d+$/.test(url.pathname);
      const validGameplay =
        /^bulk:gameplay:[a-z-]+:[a-f0-9]{20}$/.test(record.id) &&
        record.patch === null &&
        typeof record.observed === "string" &&
        Number.isFinite(Date.parse(record.observed)) &&
        ((url.hostname === "poe2db.tw" &&
          ((url.pathname === "/us/Quest" && record.topic === "quests") ||
            (url.pathname === "/us/Conquerors_of_Wraeclast_league" &&
              ["quests", "mechanics"].includes(record.topic)))) ||
          (url.hostname === "www.pathofexile2guide.com" &&
            url.pathname === "/pinnacle-bosses/" &&
            record.topic === "bosses"));
      const validWiki =
        wiki &&
        url.hostname === "www.poe2wiki.net" &&
        record.license ===
          "https://creativecommons.org/licenses/by-nc-sa/3.0/" &&
        (record.revision
          ? Number.isSafeInteger(record.revision) &&
            record.revision > 0 &&
            url.searchParams.get("oldid") === String(record.revision)
          : url.searchParams.get("curid") === wiki[1] &&
            /^[a-f0-9]{64}$/.test(record.contentSha256 ?? ""));
      const validExport =
        url.hostname === "repoe-fork.github.io" &&
        !record.license &&
        ((record.id.startsWith("bulk:repoe:area:") &&
          record.topic === "areas" &&
          url.pathname === "/poe2/world_areas.min.json") ||
          (record.id.startsWith("bulk:repoe:item:") &&
            record.topic === "currency" &&
            url.pathname === "/poe2/base_items.min.json"));
      if (
        url.protocol !== "https:" ||
        url.username ||
        url.password ||
        url.port ||
        (!validOfficial &&
          !validGameplay &&
          (record.patch !== null || (!validWiki && !validExport)))
      )
        throw Error("Invalid knowledge source");
      seen.add(record.id);
      return {
        id: record.id,
        kind: record.topic,
        name: record.title,
        type: validGameplay
          ? "Community gameplay reference"
          : validOfficial
            ? "Official patch notes"
            : record.license
              ? "Community Wiki reference"
              : (record.itemClass ?? "RePoE area export"),
        body: record.body,
        source: [record.source],
        href: record.source,
        props:
          validGameplay && record.observed
            ? { ObservedAt: record.observed }
            : record.license
              ? {
                  ...(record.revision ? { Revision: record.revision } : {}),
                  Attribution:
                    "Path of Exile 2 Wiki contributors, CC BY-NC-SA 3.0",
                  License: record.license,
                }
              : ({} as Entry["props"]),
        links: [],
        patch: record.patch ?? "Patch unverified",
        aliases:
          validGameplay &&
          / — (pinnacle encounter drops|League quest|Troop|Building|Mission)$/.test(
            record.title,
          )
            ? [record.title.split(" — ")[0]]
            : [],
      };
    });
    lastImported = { snapshot, entries };
    return entries;
  } catch {
    console.warn(
      "Optional knowledge batch could not be read. Using available local evidence.",
    );
    return lastImported?.snapshot === snapshot ? lastImported.entries : [];
  }
}

type Topic =
  | "mechanics"
  | "quests"
  | "bosses"
  | "patches"
  | "classes"
  | "areas"
  | "builds";
const topicPatterns: [Topic, RegExp][] = [
  [
    "patches",
    /\b(patch(?:es)?|hotfix(?:es)?|full release|update|changed|nerfed|buffed)\b|补丁|热修|改版|更新|正式版/i,
  ],
  [
    "builds",
    /\b(league starter|leveling gear|levelling gear|gear progression|early maps|early endgame|endgame gear)\b|开荒|配装|换装|前期装备|后期装备/i,
  ],
  [
    "quests",
    /\b(quests?|rewards?|walkthrough|act [1-6] spirit|uncut|talk to)\b|任务|奖励|进城|永久精魂|第.章精魂/i,
  ],
  [
    "bosses",
    /\b(boss(?:es)?|attack cue|shockwave|wind.up|dodge|beat|slam)\b|首领|怎么打|重砸|冲击波/i,
  ],
  [
    "classes",
    /\b(ascendanc\w*|class choice|starting class|what class|which class)\b|升华|选职业/i,
  ],
  [
    "areas",
    /\b(waypoint|area level|area connection|route to)\b|传送点|区域等级|怎么去/i,
  ],
  [
    "mechanics",
    /\b(resistance|resistances|damage over time|hit.only|reshape|reshaping|compatib\w*|support)\b|抗性|闪抗|冰抗|火抗|持续伤害|重塑|辅助|兼容/i,
  ],
];
const allowedKinds: Record<Topic, string[]> = {
  builds: ["builds", "items", "classes", "skill-gems", "support-gems"],
  patches: ["patches", "updates", "mechanics"],
  quests: ["quests", "bosses", "patches"],
  bosses: ["bosses", "quests", "patches"],
  classes: ["classes", "passives", "builds", "patches", "mechanics"],
  areas: ["areas", "quests", "bosses"],
  mechanics: [
    "mechanics",
    "passives",
    "skill-gems",
    "support-gems",
    "modifiers",
  ],
};
const stop = new Set(
  "a an and any are best can could does for from get got have how i in is it me most my new of on or other play player poe really should some that the them this time to use want was what when where which who why will with would you your game works work tell help need know".split(
    " ",
  ),
);
const uniqueWords = (value: string) =>
  new Set(
    (value.toLowerCase().match(/[a-z0-9]{2,}/g) || []).filter(
      (word) => !stop.has(word),
    ),
  );
const searchIndexes = new WeakMap<
  Entry[],
  {
    keywords: Map<Entry, { title: Set<string>; body: Set<string> }>;
    counts: Map<string, number>;
  }
>();

function searchIndex(entries: Entry[]) {
  const cached = searchIndexes.get(entries);
  if (cached) return cached;
  const keywords = new Map<Entry, { title: Set<string>; body: Set<string> }>();
  const counts = new Map<string, number>();
  for (const entry of entries) {
    const title = uniqueWords([entry.name, ...entry.aliases].join(" "));
    const body = uniqueWords(entry.body);
    keywords.set(entry, { title, body });
    for (const word of new Set([...title, ...body]))
      counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  const index = { keywords, counts };
  searchIndexes.set(entries, index);
  return index;
}
const escapePattern = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const patchPattern = /(?<![\d.])v?(\d+\.\d+(?:\.\d+[a-z]?)?)\b(?!\.\d)/i;
const normalizePatch = (value: string) =>
  value.split(".").length === 2 ? value + ".0" : value;
export const requestedPatch = (query: string) => {
  const match = query.match(patchPattern);
  return match ? normalizePatch(match[1].toLowerCase()) : undefined;
};

const localizedAliases: Record<string, string[]> = {
  "Ice Shot": ["冰霜射击"],
};
const genericEntity =
  /^(?:map boss|act boss|boss(?:es)?|ring|helmet|bow|support|damage|resistance|projectile|currency|attack|spell)$/i;
function matchesTerm(text: string, alias: string) {
  const term = alias.toLowerCase().trim();
  if (term.length < 2) return false;
  if (/\p{Script=Han}/u.test(term)) return text.includes(term);
  return new RegExp(
    "(^|[^a-z0-9])" + escapePattern(term) + "($|[^a-z0-9])",
  ).test(text);
}

function matchesSkillPlural(text: string, entry: Entry) {
  return entry.kind === "skill-gems" && /[a-z]$/i.test(entry.name) && !/s$/i.test(entry.name) &&
    matchesTerm(text, entry.name + "s");
}

export function namesEntry(query: string, entry: Entry) {
  const text = query.normalize("NFKC").toLowerCase();
  return matchesSkillPlural(text, entry) || [
    entry.name,
    ...entry.aliases,
    ...(localizedAliases[entry.name] ?? []),
  ].some((term) => matchesTerm(text, term));
}

export function hasFocusedKnowledge(query: string, entries: Entry[]) {
  if (
    entries[0]?.type === "Encounter access" ||
    (entries[0]?.id.startsWith("bulk:ggg:") &&
      (latestUpdate.test(query) || /hotfix|热修/i.test(query)))
  )
    return true;
  const text = query.normalize("NFKC").toLowerCase();
  const topic = topicPatterns.find(([, pattern]) => pattern.test(text))?.[0];
  const terms = [...uniqueWords(text)].filter(
    (word) =>
      /^[a-z]{3,}$/.test(word) &&
      !/^(patch|quests?|rewards?|boss(?:es)?|item|items)$/.test(word),
  );
  return entries.slice(0, 3).some((entry) => {
    if (topic && !allowedKinds[topic].includes(entry.kind)) return false;
    const body = (entry.name + " " + entry.body).toLowerCase();
    const act = text.match(/\bact\s+([1-6])\b|第([一二三四五六1-6])章/);
    if (act) {
      const actNumber =
        act[1] ??
        ("123456".includes(act[2])
          ? act[2]
          : String("一二三四五六".indexOf(act[2]) + 1));
      if (!new RegExp("\\bact\\s+" + actNumber + "\\b").test(body))
        return false;
    }
    const matched = terms.filter((word) => matchesTerm(body, word)).length;
    const named =
      !genericEntity.test(entry.name) &&
      (namesEntry(text, entry) ||
        entry.aliases.some((alias) => matchesTerm(text, alias)));
    return (
      (named && matched >= Math.ceil(terms.length / 2)) ||
      (terms.length >= 2 && matched === terms.length)
    );
  });
}

export function encounterEntries(references: Entry[]): Entry[] {
  const names = [
    ...additionalEncounters,
    ...references
      .filter((e) => e.id.startsWith("bulk:gameplay:drops:"))
      .map((e) => e.name.split(" — ")[0]),
  ];
  return [...new Set(names)].flatMap((name) => {
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const access = encounterAccess[slug];
    if (!access) return [];
    return [
      {
        id: "encounter-access:" + slug,
        kind: "bosses",
        name,
        type: "Encounter access",
        body: [access.location, access.key, ...access.steps].join("\n"),
        props: { Requirement: access.key, Mechanic: access.group },
        links: [],
        aliases: [access.key, access.location],
        patch: "1.0.0",
        source: [encounterAccessSource],
        href: "/database/bosses",
      },
    ];
  });
}

const accessIntent =
  /\b(?:keys?|fragments?|entry|access|unlock|enter|reach|invitation|summon)\b|入场|门票|碎片|钥匙|进入/i;
function accessMatches(entries: Entry[], text: string, patch?: string) {
  if (!accessIntent.test(text)) return [];
  const pool = entries.filter(
    (e) => e.type === "Encounter access" && (!patch || patch === e.patch),
  );
  const named = pool.filter((e) => namesEntry(text, e));
  if (named.length) return named;
  if (
    !/\b(?:bosses|which boss|what boss|pinnacle encounters)\b|哪些首领|哪些boss/i.test(
      text,
    )
  )
    return [];
  const mechanic = pool.filter((e) =>
    matchesTerm(text, String(e.props.Mechanic)),
  );
  if (mechanic.length) return mechanic;
  if (!pool.length) return [];
  return [
    {
      ...pool[0],
      id: "encounter-access:overview",
      name: "Boss entry requirements",
      props: {},
      aliases: [],
      body: pool.map((e) => e.name + " — " + e.props.Requirement).join("\n"),
    },
  ];
}

const versionOrder = new Intl.Collator("en", { numeric: true });
export function latestOfficialPatch(entries: Entry[], hotfix = false) {
  let latest = "";
  for (const e of entries) {
    if (
      e.id.startsWith("bulk:ggg:") &&
      (!hotfix || /\bhotfix\b/i.test(e.name)) &&
      versionOrder.compare(e.patch, latest) > 0
    )
      latest = e.patch;
  }
  return latest || undefined;
}

function patchMatches(entries: Entry[], text: string, patch?: string) {
  const hotfix = /(?:\bhotfix(?:es)?\b|热修)/i.test(text);
  const latest = latestUpdate.test(text);
  const number = text.match(
    /(?:hotfix|热修(?:复)?)\s*#?\s*(\d+)(?![\d.])/i,
  )?.[1];
  if (!latest && !hotfix) return;
  const version = patch ?? latestOfficialPatch(entries, hotfix);
  if (!version) return [];
  const rows = entries.filter(
    (e) => e.id.startsWith("bulk:ggg:") && e.patch === version,
  );
  const fixes = rows.filter((e) => /\bhotfix\b/i.test(e.name));
  const fixNumber = (e: Entry) =>
    Number(e.name.match(/\bhotfix\s+(\d+)/i)?.[1] ?? 1);
  const selected = number
    ? Number(number)
    : latest && hotfix
      ? Math.max(...fixes.map(fixNumber))
      : undefined;
  const candidates = hotfix
    ? fixes.filter((e) => selected === undefined || fixNumber(e) === selected)
    : rows;
  const terms = [...uniqueWords(text)].filter(
    (w) =>
      !/^(?:latest|newest|most|recent|current|patch|update|version|changed?|hotfix|did|changes)$/.test(
        w,
      ),
  );
  const rank = (e: Entry) =>
    terms.reduce(
      (n, t) =>
        n +
        (e.name.toLowerCase().includes(t) ? 5 : 0) +
        (e.body.toLowerCase().includes(t) ? 1 : 0),
      0,
    );
  const sorted = candidates
    .map((e) => ({ e, score: rank(e) }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(b.e.id.split(":")[3]) - Number(a.e.id.split(":")[3]),
    );
  if (hotfix) return sorted.slice(0, 5).map((x) => x.e);
  const main = sorted.filter((x) => !fixes.includes(x.e));
  const topFix = sorted.find((x) => fixes.includes(x.e));
  const distinct = new Map<string, Entry>();
  for (const { e } of main) if (!distinct.has(e.name)) distinct.set(e.name, e);
  return [...distinct.values(), ...(topFix ? [topFix.e] : [])]
    .sort((a, b) => rank(b) - rank(a))
    .slice(0, 5);
}

export function scoreKnowledge(
  entries: Entry[],
  query: string,
  filters: {
    patch?: string | null;
    kind?: string;
    gameplay?: boolean;
    accept?: (entry: Entry) => boolean;
    preferPatch?: string;
  } = {},
) {
  const text = query.normalize("NFKC").toLowerCase().trim();
  if (!text) return [];
  const topic = topicPatterns.find(([, pattern]) => pattern.test(text))?.[0];
  // null means the Agent already resolved a current release family.
  const patch = filters.patch === null ? undefined : filters.patch ?? mentionedPatches(text)[0];
  if (!filters.gameplay && (!filters.kind || filters.kind === "patches")) {
    const notices = patchMatches(entries, text, patch);
    if (notices) return notices;
  }
  if (!filters.kind || filters.kind === "bosses") {
    const access = accessMatches(entries, text, patch);
    if (access.length) return access;
  }
  const words = uniqueWords(text);
  const index = searchIndex(entries);
  const rareWords = [...words].filter((word) => {
    const count = index.counts.get(word) ?? 0;
    return (
      word.length >= 4 &&
      count > 0 &&
      count <= Math.max(20, entries.length * 0.05)
    );
  });
  const formNames = [...text.matchAll(/\b([a-z]{4,})\s+form\b/g)].map(
    (match) => match[1],
  );
  const matches = (alias: string) => matchesTerm(text, alias);
  const scored = [];
  for (const entry of entries) {
    if (filters.kind && filters.kind !== entry.kind) continue;
    if (patch && requestedPatch(entry.patch) !== patch) continue;
    if (filters.accept && !filters.accept(entry)) continue;
    const named = matches(entry.name) || matchesSkillPlural(text, entry);
    const namedEntity =
      [
        "items",
        "skill-gems",
        "support-gems",
        "currency",
        "classes",
        "passives",
      ].includes(entry.kind) &&
      ((entry.name.length >= 5 &&
        !genericEntity.test(entry.name) &&
        named) ||
        (localizedAliases[entry.name] ?? []).some(matches));
    // Setup questions may name a game skill tag rather than any specific gem.
    const exactSkillTag =
      entry.kind === "skill-gems" &&
      String(entry.props.Types ?? "")
        .split(/,\s*/)
        .some(
          (tag) =>
            tag.length >= 5 &&
            !/^(attack|spell|damage|melee|ranged|projectile|movement|duration|area|triggerable)$/i.test(
              tag,
            ) &&
            matches(tag),
        );
    const formReference =
      entry.id.startsWith("bulk:wiki:") &&
      entry.kind === "mechanics" &&
      formNames.some((name) =>
        new RegExp("\\b" + escapePattern(name) + "\\s+form\\b", "i").test(
          entry.body,
        ),
      );
    if (
      !filters.kind &&
      topic &&
      !allowedKinds[topic].includes(entry.kind) &&
      !exactSkillTag &&
      !namedEntity &&
      (!named ||
        (entry.kind === "modifiers" && topic === "classes"))
    )
      continue;
    // Keys such as unique:50 and exact display names outrank prose matches.
    const exact =
      text === entry.id.toLowerCase() || text === entry.name.toLowerCase();
    let phrase = named ? 24 : 0;
    if (namedEntity) phrase += 60;
    for (const alias of entry.aliases) {
      if (matches(alias))
        phrase = Math.max(phrase, 14 + Math.min(8, alias.length / 3));
    }
    const { title: titles, body } = index.keywords.get(entry)!;
    const overlap = [...words].filter((word) => titles.has(word)).length;
    const rareTitle = rareWords.some((word) => titles.has(word));
    const fullTextWords =
      (entry.id.startsWith("knowledge:") || entry.id.startsWith("bulk:")) &&
      topic !== "classes" &&
      (topic === entry.kind || filters.kind === entry.kind)
        ? body
        : null;
    const bodyOverlap = fullTextWords
      ? [...words].filter((word) => fullTextWords.has(word)).length
      : 0;
    const distinctiveBody = rareWords.filter((word) => body.has(word));
    const bodyScore =
      topic !== "classes" && distinctiveBody.length >= 2
        ? Math.min(
            12,
            distinctiveBody.reduce(
              (weight, word) =>
                weight +
                Math.log(1 + entries.length / (index.counts.get(word) ?? 1)),
              0,
            ),
          )
        : 0;
    const officialPatchSummary =
      patch &&
      entry.patch === patch &&
      entry.kind === "patches" &&
      topic === "patches" &&
      !entry.id.startsWith("bulk:ggg:");
    if (
      !exact &&
      !phrase &&
      !exactSkillTag &&
      !formReference &&
      overlap < 2 &&
      !rareTitle &&
      bodyOverlap < 3 &&
      !bodyScore &&
      !officialPatchSummary
    )
      continue;
    const score =
      (entry.id.startsWith("bulk:ggg:") && entry.patch === filters.preferPatch ? 8 : 0) +
      (exact ? 60 : 0) +
      phrase +
      (exactSkillTag ? 28 : 0) +
      (formReference ? 42 : 0) +
      (formNames.includes(entry.name.toLowerCase()) ? 14 : 0) +
      overlap * 3 +
      (rareTitle ? 16 : 0) +
      Math.min(bodyOverlap, 5) +
      bodyScore +
      (entry.kind === topic ? 18 : 0) +
      (entry.kind === topic && entry.id.startsWith("knowledge:") ? 12 : 0);
    scored.push({ entry, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.entry.id.localeCompare(b.entry.id))
    .slice(0, 5)
    .map(({ entry }) => entry);
}
