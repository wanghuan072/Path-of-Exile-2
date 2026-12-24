import { guideSlug } from "../seo/build-paths.js";
import fs from "node:fs";
import type { Entry } from "./db";

type Weight = { tag: string; weight: number };
type CraftingData = {
  snapshot: string;
  mods: Record<
    string,
    {
      text?: string;
      requiredLevel?: number;
      kind: string;
      groups: string[];
      tagWeights: Weight[];
      generationWeights: Weight[];
      addsTags: string[];
    }
  >;
  support: Record<
    string,
    {
      allowed: string[];
      excluded: string[];
      adds: string[];
      family?: string;
      familySource?: string;
    }
  >;
  active: Record<string, { name: string; types: string[] }[]>;
};
type LocalAlias = { kind: string; name: string; alias: string; source: string };
export type Guide = {
  title: string;
  source: string;
  version: string;
  stages: {
    stage: string;
    requirement?: string;
    gear: string[];
    skills: string[];
    priorities: { slot: string; stats: string[] }[];
  }[];
};
function craftingPath(snapshot: string) {
  const scoped = `data/releases/${snapshot}/crafting-rules.local.json`;
  if (fs.existsSync(scoped)) return scoped;
  return fs.existsSync("data/tool-rules.json")
    ? "data/tool-rules.json"
    : "data/crafting-rules.local.json";
}
const aliasesPath = fs.existsSync("data/entity-aliases.local.json")
  ? "data/entity-aliases.local.json"
  : "data/game-aliases.json";
const guidesPath = "data/build-guides.local.json";
const pob =
  "https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/v0.26.0/src/Modules/CalcTools.lua";

export function buildDataStamp(snapshot: string) {
  const scoped = fs.statSync(
    `data/releases/${snapshot}/crafting-rules.local.json`,
    { throwIfNoEntry: false },
  );
  const selected =
    scoped ??
    fs.statSync("data/tool-rules.json", { throwIfNoEntry: false }) ??
    fs.statSync("data/crafting-rules.local.json", { throwIfNoEntry: false });
  return [
    selected,
    fs.statSync(aliasesPath, { throwIfNoEntry: false }),
    fs.statSync(guidesPath, { throwIfNoEntry: false }),
  ]
    .map((file) => file?.mtimeMs ?? 0)
    .join(":");
}

function read<T>(file: string): T | undefined {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return undefined;
  }
}

export function publicBuildGuides() {
  return (read<Guide[]>(guidesPath) ?? [])
    .filter((guide) =>
      /^https:\/\/poe2source\.com\/build-guides\/[a-z0-9-]+$/.test(
        guide.source,
      ),
    )
    .map((guide) => ({
      ...guide,
      stages: guide.stages.map((stage) => ({
        ...stage,
        stage: stage.stage.replace(/^\d+(?=[A-Z])/, ""),
      })),
    }));
}

export function loadBuildRules(snapshot: string, entries: Entry[]) {
  const source = read<CraftingData>(craftingPath(snapshot));
  const rules = source?.snapshot === snapshot ? source : undefined;
  const aliases = new Map<string, LocalAlias>();
  for (const row of read<LocalAlias[]>(aliasesPath) ?? []) {
    if (
      row.source.startsWith("https://poe2db.tw/cn/") &&
      /\p{Script=Han}/u.test(row.alias)
    )
      aliases.set(row.kind + "|" + row.name.toLowerCase(), row);
  }
  for (const entry of entries) {
    const names = aliases.get(entry.kind + "|" + entry.name.toLowerCase());
    if (names) entry.aliases = [...new Set([...entry.aliases, names.alias])];
    const mod = rules?.mods[entry.id];
    if (mod) {
      const weights = (list: Weight[]) =>
        list.map(({ tag, weight }) => tag + "=" + weight).join(", ");
      const text = mod.text
        ?.replace(/\[([^\]|]+)\|([^\]]+)\]/g, "$2")
        .replace(/[\[\]]/g, "");
      if (text) entry.body = text + "\n" + entry.body;
      entry.props["Modifier groups"] = mod.groups.join(", ");
      entry.props["Spawn weights by tag (raw)"] = weights(mod.tagWeights);
      if (mod.generationWeights.length)
        entry.props["Generation weights by tag (raw)"] = weights(
          mod.generationWeights,
        );
      if (mod.addsTags.length)
        entry.props["Tags added"] = mod.addsTags.join(", ");
    }
    const support = rules?.support[entry.id];
    if (support) {
      if (support.family) entry.props.Family = support.family;
      if (support.familySource)
        entry.props["Family source"] = support.familySource;
      if (support.adds.length)
        entry.props["Added skill types"] = support.adds.join(", ");
    }
  }
  const guideEntries: Entry[] = publicBuildGuides().flatMap((guide) => {
    const slug = guide.source.split("/").at(-1);
    return guide.stages.map((stage, i) => ({
      id: "bulk:build:" + slug + ":" + i,
      kind: "builds",
      name: guide.title + " — " + stage.stage,
      type: "Published stage equipment example",
      body: [
        `Guide version label: ${guide.version}. Stage: ${stage.stage}. These are guide examples; item requirements and availability can vary.`,
        stage.requirement??"",
        "Equipment by slot: " + stage.gear.join("; "),
        stage.skills.length ? "Shown skills: " + stage.skills.join(", ") : "",
        ...stage.priorities.map(
          (row) =>
            "Listed shopping priorities for " +
            row.slot +
            ": " +
            row.stats.map((stat) => stat.replaceAll("-", " ")).join(", "),
        ),
      ]
        .filter(Boolean)
        .join("\n"),
      source: [guide.source],
      href: "/builds/guides/" + guideSlug(guide.source) + "#stage-" + (i + 1),
      props: { Stage: stage.stage, "Guide version": guide.version },
      patch: "Guide scope unverified for exact patch",
      aliases: [guide.title],
      links: [],
    }));
  });
  return { rules, guideEntries };
}

// PoB2 treats residual terms as alternatives, with AND/OR/NOT evaluated postfix.
function matchesTypes(
  tokens: string[],
  types: Set<string>,
): boolean | undefined {
  const stack: boolean[] = [];
  for (const token of tokens) {
    if (token === "NOT") {
      if (!stack.length) return;
      stack.push(!stack.pop());
    } else if (token === "AND" || token === "OR") {
      const right = stack.pop(),
        left = stack.pop();
      if (left === undefined || right === undefined) return;
      stack.push(token === "AND" ? left && right : left || right);
    } else {
      if (!/^[a-z][a-z0-9_]*$/i.test(token)) return;
      stack.push(types.has(token));
    }
  }
  return stack.some(Boolean);
}

export function supportTypeCheck(
  rules: CraftingData | undefined,
  skill: Entry,
  support: Entry,
) {
  const constraints = rules?.support[support.id],
    variants = rules?.active[skill.id];
  if (!constraints || !variants?.length) return;
  const results = variants.map(({ name, types }) => {
    const active = new Set(types);
    // Minion, triggered and proxy skills may use other effective skill types.
    if (
      !types.length ||
      types.some((type) => /minion|triggered|proxy/i.test(type))
    )
      return { name, status: "unknown" as const };
    const allowed = constraints.allowed.length
      ? matchesTypes(constraints.allowed, active)
      : true;
    const excluded = matchesTypes(constraints.excluded, active);
    return {
      name,
      status:
        allowed === undefined || excluded === undefined
          ? ("unknown" as const)
          : allowed && !excluded
            ? ("match" as const)
            : ("mismatch" as const),
    };
  });
  return {
    source: pob,
    results,
    family: constraints.family,
    familySource: constraints.familySource,
    allowed: constraints.allowed,
    excluded: constraints.excluded,
    scope:
      "Exported base skill types only. Other supports, variant conditions, sockets, attributes and family restrictions can affect actual socketing.",
  };
}

// Rank within a base's own pool. Never infer a roll chance from the subset.
export function modifierEvidence(base: Entry, question: string, byId: Map<string, Entry>) {
  const raw = question.match(/(?:\bi(?:tem[\s-]*)?lvl|\bitem[\s-]*level|物等|物品等级)\s*[:：]?\s*(\d+)|(\d+)\s*(?:物等|物品等级|ilvl\b)/i);
  const level = Number(raw?.[1] ?? raw?.[2]);
  const hasLevel = level >= 1 && level <= 100;
  const prefix = /\bprefix(?:es)?\b|前缀/i.test(question);
  const suffix = /\bsuffix(?:es)?\b|后缀/i.test(question);
  const kind = prefix === suffix ? "" : prefix ? "prefix" : "suffix";
  const pool = matchingModifiers(base.id + "||" + kind, byId);
  const stats = [
    [/\bes\b|energy shield|能量护盾/i, /energy shield/i],
    [/\blife\b|生命/i, /\blife\b/i], [/\bmana\b|魔力/i, /\bmana\b/i],
    [/armou?r|护甲/i, /armour/i], [/evasion|闪避/i, /evasion/i],
    [/resist|抗性/i, /resist/i], [/movement speed|移速/i, /movement speed/i],
    [/attack speed|攻击速度/i, /attack speed/i], [/physical damage|物理伤害/i, /physical damage/i],
    [/critical|暴击/i, /critical/i], [/accuracy|命中/i, /accuracy/i],
    [/fire|火焰/i, /fire/i], [/cold|冰霜/i, /cold/i], [/lightning|闪电/i, /lightning/i],
    [/chaos|混沌/i, /chaos/i],
  ].filter(([pattern]) => pattern.test(question));
  const required = (e: Entry) => Number(e.props["Required level (export)"]);
  const candidates = pool.flatMap(entry => {
    if (!entry.props["Required level (export)"] || !Number.isInteger(required(entry))) return [];
    const line = entry.body.split("\n")[0];
    const hits = stats.filter(([,pattern]) => pattern.test(line)).length;
    if (stats.length && !hits) return [];
    const specific = /\bflat\b|固定|点数/i.test(question) ? !line.includes("%") :
      /%|increased|百分比/i.test(question) ? line.includes("%") : false;
    return [{entry, score: hits * 4 + Number(specific)}];
  }).sort((a,b) => b.score - a.score || required(b.entry) - required(a.entry));
  const ranked = candidates.filter(c => c.score === candidates[0].score).map(c => c.entry);
  const eligible = ranked.filter(e => !hasLevel || required(e) <= level);
  if (!stats.length) return eligible.slice(0,6);
  const above = ranked.filter(e => hasLevel && required(e) > level);
  return [...new Set([ranked[0], eligible[0], above.at(-1), ...eligible, ...above])]
    .filter((e): e is Entry => !!e).slice(0,6);
}

export function matchingModifiers(query: string, byId: Map<string, Entry>) {
  const [baseId, level, kind, stat, extra] = query
    .split("|")
    .map((part) => part.trim());
  if (
    extra !== undefined ||
    (level && !/^(?:[1-9]\d?|100)$/.test(level)) ||
    (kind && !["prefix", "suffix"].includes(kind))
  )
    return [];
  const base = byId.get(baseId);
  if (base?.kind !== "items" || base.props.Rarity !== "Base") return [];
  return base.links.flatMap((id) => {
    const entry = byId.get(id);
    if (entry?.kind !== "modifiers") return [];
    const required = Number(entry.props["Required level (export)"]);
    if (
      (level && (!Number.isFinite(required) || required > Number(level))) ||
      (kind && entry.type !== kind) ||
      (stat &&
        !(entry.name + " " + entry.body)
          .toLowerCase()
          .includes(stat.toLowerCase()))
    )
      return [];
    return [entry];
  });
}
