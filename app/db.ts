import { publicCurrency } from "./currency-availability.mjs";
import { guideEntries as fieldEntries } from "./field-guides";
import { prepareTools, toolEvidence } from "./player-tools/context.mjs";
import { mentionedPatches } from "./chat-context";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { cache } from "react";
import { getAIConfig } from "./ai-config";
import { buildDataStamp, loadBuildRules } from "./build-rules";
import {
  importedKnowledgeStamp,
  knowledgeEntries,
  loadImportedKnowledge,
  scoreKnowledge,
  encounterEntries,
} from "./knowledge";
export type Props = Record<string, string | number>;
export type Entry = {
  id: string;
  kind: string;
  name: string;
  type: string;
  body: string;
  source: string[];
  href: string;
  props: Props;
  links: string[];
  patch: string;
  image?: string;
  node?: number;
  asc?: { id: string; name: string }[];
  stages?: Record<string, string>;
  levels?: Props[];
  aliases: string[];
};
export type Point = {
  id: number;
  name: string;
  type: string;
  x: number;
  y: number;
  body: string;
  edges: number[];
  branch?: string;
  href?: string;
};
type Snapshot = {
  entries: Entry[];
  nodes: Point[];
  commit: string;
  id: string;
  version: string;
  checked: string;
  reverse: Record<string, string[]>;
  words: Record<string, string[]>;
  treeHash: string;
};
export const categories = [
  "items",
  "skill-gems",
  "support-gems",
  "currency",
  "bosses",
  "modifiers",
];
export { origin as site } from "../seo/tdk.js";
export const names: Record<string, string> = {
  items: "Items",
  "skill-gems": "Skill Gems",
  "support-gems": "Support Gems",
  currency: "Currency",
  bosses: "Bosses",
  modifiers: "Item Modifiers",
  classes: "Classes",
  builds: "Builds",
  database: "Database",
  "skill-tree": "Passive Skill Tree",
  guides: "Guides",
  updates: "Patch Notes",
  campaign: "Campaign",
  pricing: "Pricing",
  refunds: "Cancellation & Refunds",
};
export const route = (k: string) =>
  categories.includes(k) ? "/database/" + k : "/" + k;
export function big(e: Entry) {
  return { ...e, links: [], levels: undefined };
}
function load(id: string) {
  const a: Snapshot = JSON.parse(
    fs.readFileSync(
      process.cwd() + "/data/releases/" + id + "/catalog.json",
      "utf8",
    ),
  );
  // A damaged optional tool pack must not take down chat or the main catalogue.
  let playerTools: ReturnType<typeof prepareTools> | undefined;
  try {
    const pack = JSON.parse(
      fs.readFileSync(
        process.cwd() + "/data/releases/" + id + "/player-index.json",
        "utf8",
      ),
    );
    const digest = (value: unknown) =>
      createHash("sha256").update(JSON.stringify(value)).digest("hex");
    if (
      pack.contentHash !== digest([pack.recipes, pack.labels]) ||
      pack.catalogHash !==
        digest([
          a.entries.filter(
            (e) => e.kind === "items" && e.props.Rarity === "Base",
          ),
          a.entries.filter((e) => e.kind === "modifiers"),
        ])
    )
      throw Error("Player tool data failed integrity checks");
    playerTools = prepareTools(a, pack);
  } catch {
    console.error("Player tools unavailable for snapshot", id);
  }
  // Apply after pack verification. Never change the sealed snapshot on disk.
  a.entries = [
    ...a.entries.filter((entry) => entry.kind !== "guides" && publicCurrency(entry)),
    ...fieldEntries,
  ];
  const { rules, guideEntries } = loadBuildRules(id, a.entries);
  const references = loadImportedKnowledge(id).filter(publicCurrency);
  const existingIds = new Set(a.entries.map((entry) => entry.id));
  const materialPrefix = "bulk:repoe:item:";
  const extra = JSON.parse(
    fs.readFileSync("data/catalog-extra.json", "utf8"),
  ) as {
    id: string;
    extra: Record<
      string,
      { name: string; stack?: number; effects?: Record<string, string[]> }
    >;
  };
  const known = new Set(references.map((e) => e.id));
  const supplemental: Entry[] =
    extra.id !== id
      ? []
      : Object.entries(extra.extra).flatMap(([key, v]) => {
          if (
            !key.startsWith("Metadata/Items/SoulCores/") ||
            known.has(materialPrefix + key) ||
            !v.effects
          )
            return [];
          return [
            {
              id: materialPrefix + key,
              name: v.name,
              type: "SoulCore",
              kind: "currency",
              href: "",
              body: "",
              props: { "Stack size": v.stack ?? 1 },
              links: [],
              aliases: [],
              patch: a.version,
              source: ["https://repoe-fork.github.io/poe2/base_items.min.json"],
            },
          ];
        });
  const materials = [...references, ...supplemental]
    .filter(
      (entry) =>
        entry.id.startsWith(materialPrefix) &&
        !existingIds.has("base:" + entry.id.slice(materialPrefix.length)),
    )
    .map((entry) => {
      const name =
        entry.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || "material";
      const suffix = createHash("sha256")
        .update(entry.id)
        .digest("hex")
        .slice(0, 10);
      return {
        ...entry,
        href: `/database/currency/materials/${name}-${suffix}`,
      };
    });
  const publicEntries = [...a.entries, ...materials.filter(publicCurrency)];
  const searchable = [
    ...a.entries,
    ...knowledgeEntries,
    ...encounterEntries(references),
    ...references.filter((entry) => !entry.id.startsWith(materialPrefix)),
    ...materials,
    ...guideEntries,
  ];
  const byId = new Map(searchable.map((e) => [e.id, e])),
    byPath = new Map(publicEntries.map((e) => [e.href, e]));
  for (const e of publicEntries)
    if (e.kind === "passives" && e.node != null)
      e.href = "/skill-tree?node=" + e.node;
  const list = (kind: string) => publicEntries.filter((e) => e.kind === kind);
  const classEntries = list("classes");
  const branches = new Map<string, Entry[]>();
  for (const passive of list("passives")) {
    const branch = String(passive.props.Branch);
    if (branch === "Main tree") continue;
    const entries = branches.get(branch) ?? [];
    entries.push(passive);
    branches.set(branch, entries);
  }
  function ascendancies(characterClass: Entry) {
    return (characterClass.asc ?? []).map((branch) => ({
      ...branch,
      passives: branches.get(branch.id) ?? [],
    }));
  }
  const classAliases: Record<string, string[]> = {
    Ranger: ["游侠", "锐眼", "追猎者", "药侠"],
    Witch: ["女巫"],
    Warrior: ["战士"],
    Sorceress: ["女术士"],
    Mercenary: ["佣兵", "雇佣兵"],
    Monk: ["武僧", "僧侣"],
    Huntress: ["女猎手"],
    Druid: ["德鲁伊"],
    Duelist: ["决斗者"],
    Shadow: ["暗影刺客"],
  };
  function findClasses(query: string) {
    const normalized = query.normalize("NFKC").toLowerCase();
    return classEntries.filter((entry) =>
      [
        entry.name,
        ...(entry.asc ?? []).map((asc) => asc.name),
        ...(classAliases[entry.name] ?? []),
      ].some((alias) => {
        if (/\p{Script=Han}/u.test(alias)) return normalized.includes(alias);
        return normalized
          .split(/[^a-z' ]+/)
          .some((part) =>
            ` ${part.trim()} `.includes(` ${alias.toLowerCase()} `),
          );
      }),
    );
  }
  const linked = (ids: string[] = []) =>
    Array.from(new Set(ids), (id) => byId.get(id)!).filter(Boolean);
  function query(
    kind: string,
    p: Record<string, string>,
    matchesDetails?: (entry: Entry, query: string) => boolean,
    pageSize = 12,
    include?: (entry: Entry) => boolean,
  ) {
    const q = p.q?.toLowerCase().trim() || "";
    const all = kind
      ? list(kind)
      : publicEntries.filter(
          (e) =>
            (!p.category || e.kind === p.category) &&
            (!p.database || categories.includes(e.kind)),
        );
    const facets: Record<string, string[]> = {};
    for (const field of [
      "type",
      "Class",
      "Ascendancy",
      "Focus",
      "Budget",
      "Rarity",
      "Slot",
      "patch",
      "stage",
    ]) {
      const values = [
        ...new Set(
          all.flatMap((e) =>
            field === "stage"
              ? Object.keys(e.stages || {})
              : String(
                  field === "type"
                    ? e.type
                    : field === "patch"
                      ? e.patch
                      : (e.props[field] ?? ""),
                ),
          ),
        ),
      ].filter(Boolean);
      if (values.length && values.length < 60)
        facets[field.toLowerCase()] = values;
    }
    if (p.database && !q)
      all.sort(
        (x, y) =>
          Number(
            ![
              "Goldrim",
              "Ice Shot",
              "Exalted Orb",
              "The Bloated Miller",
              "Chain I",
            ].includes(x.name),
          ) -
          Number(
            ![
              "Goldrim",
              "Ice Shot",
              "Exalted Orb",
              "The Bloated Miller",
              "Chain I",
            ].includes(y.name),
          ),
      );
    const score = (e: Entry) =>
      e.name.toLowerCase() === q
        ? 4
        : e.name.toLowerCase().includes(q)
          ? 3
          : e.id.toLowerCase().includes(q)
            ? 2
            : 1;
    const items = all.filter(
      (e) =>
        (!include || include(e)) &&
        (!p.defence || Object.hasOwn(e.props, p.defence)) &&
        (!p.attribute || Number(e.props[p.attribute]) > 0) &&
        Object.entries(facets).every(
          ([k]) =>
            !p[k] ||
            p[k].split(",").some(
              (v) =>
                String(
                  k === "stage"
                    ? Object.keys(e.stages || {})
                    : k === "patch"
                      ? e.patch
                      : k === "type"
                        ? e.type
                        : e.props[
                            Object.keys(e.props).find(
                              (x) => x.toLowerCase() === k,
                            ) || ""
                          ],
                )
                  .toLowerCase()
                  .split(k === "type" ? " · " : ",")
                  .includes(v.toLowerCase()) ||
                (k === "type" && e.type === v),
            ),
        ) &&
        (!p.level || Number(e.props.level) <= +p.level) &&
        (!q ||
          score(e) > 1 ||
          matchesDetails?.(e, q) ||
          [e.type, e.body, ...Object.values(e.props), ...e.aliases]
            .join(" ")
            .toLowerCase()
            .includes(q)),
    );
    if (q) items.sort((a, b) => score(b) - score(a));
    else if (p.sort === "name")
      items.sort((a, b) => a.name.localeCompare(b.name));
    else if (p.sort === "level")
      items.sort(
        (a, b) => Number(a.props.level ?? 999) - Number(b.props.level ?? 999),
      );
    const requested = Math.max(1, parseInt(p.page) || 1);
    // Older catalog bookmarks used fewer results per page.
    const page =
      pageSize > 12
        ? Math.min(requested, Math.max(1, Math.ceil(items.length / pageSize)))
        : requested;
    return {
      items: items.slice((page - 1) * pageSize, page * pageSize),
      total: items.length,
      facets,
      page,
    };
  }
  return {
    ...a,
    publicEntries,
    playerTools,
    buildRules: rules,
    references,
    byId,
    byPath,
    list,
    linked,
    query,
    ascendancies,
    findClasses,
    search: (query: string, filters?: Parameters<typeof scoreKnowledge>[2]) => {
      const hits = scoreKnowledge(searchable, query, filters);
      if (!playerTools || filters?.patch || (filters?.patch !== null && mentionedPatches(query).length))
        return hits;
      return [...toolEvidence(playerTools, query, filters?.kind), ...hits];
    },
    related: (e: Entry) => linked(a.reverse[e.id]),
  };
}
let last: ReturnType<typeof load>;
let lastKnowledgeStamp: string;
export const db = cache(() => {
  const { id } = JSON.parse(
    fs.readFileSync(process.cwd() + "/data/active.json", "utf8"),
  );
  const stamp = importedKnowledgeStamp(id) + ":" + buildDataStamp(id);
  if (!last || last.id !== id || lastKnowledgeStamp !== stamp) {
    last = load(id);
    lastKnowledgeStamp = stamp;
  }
  return last;
});
export const config = () => {
  const snapshot = db();
  const ai = getAIConfig();
  return {
    version: snapshot.version,
    snapshot: snapshot.id,
    vision: ai.visionEnabled,
    ai: ai.chatEnabled,
  };
};
