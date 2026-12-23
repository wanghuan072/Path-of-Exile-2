import { cache } from "react";
import fs from "node:fs";
import { db, type Entry } from "./db";
import { publicBuildGuides, type Guide } from "./build-rules";
import {
  additionalEncounters,
  encounterAccess,
  encounterAccessSource,
} from "./encounter-access";
import { encounterLoot } from "./encounter-loot";

type UniqueDetails = {
  league?:string;
  base: string;
  obtained?: string;
  modifiers: { text: string; implicit?: boolean; qualifier?: string }[];
  source: string;
};

function readLibraryData<T>(name: string): T | undefined {
  const path = "data/" + name;
  return fs.existsSync(path)
    ? JSON.parse(fs.readFileSync(path, "utf8"))
    : undefined;
}

export const uniqueDetails = cache(
  () =>
    readLibraryData<{ items: Record<string, UniqueDetails> }>(
      "unique-details.json",
    )?.items ?? {},
);

export const campaignEncounters = cache(() =>
  readLibraryData<{
    version: string;
    source: string;
    items: {
      act: number;
      name: string;
      location: string;
      level: number;
      optional: boolean;
      bonus: boolean;
    }[];
  }>("campaign-encounters.json"),
);

type AreaLocation = { act: number; name: string };
export const campaignAreas = cache(() =>
  readLibraryData<{
    snapshot: string;
    source: string;
    areas: (AreaLocation & {
      levels: number[];
      waypoint: "available" | "none" | "variant";
      town: boolean;
      connections: AreaLocation[];
    })[];
  }>("campaign-areas.json"),
);

export const libraryLinks = [
  {
    title: "Builds",
    href: "/builds",
    art: "builds",
    detail: "Campaign setups and gear upgrades by stage",
  },
  {
    title: "Campaign",
    href: "/campaign",
    art: "g-campaign",
    detail: "Six acts, quests and permanent rewards",
  },
  {
    title: "Bosses",
    href: "/database/bosses",
    art: "bosses",
    detail: "Pinnacle encounters and named drops",
  },
  {
    title: "Items",
    href: "/database/items",
    art: "g-equipment",
    detail: "Equipment bases and uniques",
  },
  {
    title: "Currency",
    href: "/database/currency",
    art: "g-currency",
    detail: "Crafting effects and exchange history",
  },
  {
    title: "Skill Gems",
    href: "/database/skill-gems",
    art: "skill-gems",
    detail: "Skill effects, damage types and suggested supports",
  },
  {
    title: "Patch Notes",
    href: "/updates",
    art: "passives",
    detail: "Official changes by version",
  },
];

export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
export const cleanName = (s: string) =>
  s.normalize("NFKC").replaceAll("’", "'").trim().toLowerCase();
import { guideSlug } from "../seo/build-paths.js";
export { guideSlug };
export const stageId = (index: number) => "stage-" + (index + 1);
export function buildGuideIdentity(guide: Guide) {
  const database = db();
  const title =
    " " +
    cleanName(guide.title)
      .replace(/[^a-z0-9]+/g, " ")
      .trim() +
    " ";
  for (const cls of database.list("classes")) {
    const ascendancy = database.ascendancies(cls).find(({ name }) =>
      title.includes(
        " " +
          cleanName(name)
            .replace(/[^a-z0-9]+/g, " ")
            .trim() +
          " ",
      ),
    );
    if (ascendancy) return { cls, ascendancy: ascendancy.name };
  }
  return {
    cls: database
      .list("classes")
      .find(({ name }) => title.includes(" " + cleanName(name) + " ")),
    ascendancy: undefined,
  };
}
export const actNumbers = [1, 2, 3, 4, 5, 6] as const;
export const seasonGroups = {
  quests: { key: "league-questquest", label: "Quests" },
  troops: { key: "league-troops", label: "Troops" },
  buildings: { key: "league-buildings", label: "Buildings" },
  missions: { key: "league-missionss", label: "Missions" },
} as const;

export const library = cache(() => {
  const { references, entries } = db();
  const records = (group: string) =>
    references.filter((e) => e.id.startsWith("bulk:gameplay:" + group + ":"));
  const guides = publicBuildGuides();
  const quests = records("quest").flatMap((record) => {
    const [header, objective] = record.body.split("\nRecorded objective: ");
    const bits = header.split(" · ");
    const act = Number(bits.find((part) => /^Act [1-6]$/.test(part))?.slice(4));
    const reward = bits
      .filter((part) => part.startsWith("Reward:"))
      .map((part) => part.slice(7).trim())
      .join(" · ");
    const qualifier = bits.find((part) =>
      ["Optional", "Important", "Normal"].includes(part),
    );
    return Number.isInteger(act)
      ? [{ ...record, act, reward, qualifier, objective }]
      : [];
  });
  const rewards = records("reward").map((record) => ({
    ...record,
    act: Number(record.name.match(/^Act ([1-6]) permanent reward/)?.[1] ?? 0),
    label: record.name.split(" — ").at(-1)!,
    body: record.body
      .replace(/^Listed permanent bonus or choice: /, "")
      .replace(
        / Treat alternatives as choices when they share an unlock\.$/,
        "",
      ),
  }));
  const bosses = records("drops").map((record) => {
    const name = record.name.replace(/ — pinnacle encounter drops$/, "");
    const loot =
      record.body
        .split("release encounter: ")[1]
        ?.split(". Community compilation")[0] ?? "";
    return {
      ...record,
      name,
      slug: slug(name),
      loot: loot
        .split(", ")
        .map((item) => item.trim())
        .filter(Boolean),
    };
  });
  for (const name of additionalEncounters) {
    bosses.push({
      id: "access:" + slug(name),
      name,
      slug: slug(name),
      loot: [],
      source: [encounterAccessSource],
      kind: "bosses",
      type: "Pinnacle",
      href: "",
      body: "",
      props: {},
      links: [],
      patch: "1.0",
      aliases: [],
    });
  }
  for (const boss of bosses) {
    const review = encounterLoot[boss.slug];
    if (review) {
      boss.loot = [...new Set(review.pools.flatMap((pool) => pool.items))];
      boss.source = review.sources;
    }
  }
  const patches = new Map<
    string,
    { title: string; sources: Set<string>; excerpts: string[] }[]
  >();
  for (const record of references.filter((item) =>
    item.id.startsWith("bulk:ggg:"),
  )) {
    const sections = patches.get(record.patch) ?? [];
    const title = record.name.replace(/^Patch \S+ — /, "");
    let section = sections.find((entry) => entry.title === title);
    if (!section) {
      section = { title, sources: new Set(), excerpts: [] };
      sections.push(section);
    }
    if (record.body && !section.excerpts.includes(record.body))
      section.excerpts.push(record.body);
    for (const source of record.source) section.sources.add(source);
    patches.set(record.patch, sections);
  }
  const exactEntries = new Map<string, (typeof entries)[number]>();
  for (const entry of entries) {
    const key = cleanName(entry.name);
    exactEntries.set(entry.kind + "|" + key, entry);
    const previous = exactEntries.get(key);
    if (
      !previous ||
      entry.kind === "currency" ||
      (entry.kind === "items" && entry.props.Rarity === "Unique")
    ) {
      exactEntries.set(key, entry);
    }
  }
  return { guides, quests, rewards, bosses, patches, exactEntries, records };
});

const roots = new Map(libraryLinks.map((entry) => [entry.href, entry.title]));
export function libraryTitle(url: string): string | undefined {
  if (url === "/guides") return "Guides";
  if (url === "/campaign/rewards") return "Permanent Rewards";
  if (roots.has(url)) return roots.get(url);
  if (url === "/database/support-gems") return "Support Gems";
  const act = url.match(/^\/campaign\/act-([1-6])$/);
  if (act) return "Campaign Act " + act[1];
  if (url.startsWith("/builds/guides/"))
    return library().guides.find(
      (guide) => url === "/builds/guides/" + guideSlug(guide.source),
    )?.title;
  if (url.startsWith("/database/bosses/loot/"))
    return library().bosses.find(
      (boss) => url === "/database/bosses/loot/" + boss.slug,
    )?.name;
}

export function findLibraryEntry(name: string, kind?: string) {
  return library().exactEntries.get((kind ? kind + "|" : "") + cleanName(name));
}

export function publicLibraryPaths() {
  const data = library();
  return [
    ...roots.keys(),
    "/database/support-gems",
    "/campaign/rewards",
    ...actNumbers.map((act) => "/campaign/act-" + act),
    ...data.guides.map((guide) => "/builds/guides/" + guideSlug(guide.source)),
    ...data.bosses.map((boss) => "/database/bosses/loot/" + boss.slug),
  ];
}

export function libraryContext(id: string): Entry | undefined {
  if (id.startsWith("campaign:")) {
    const campaign = campaignEncounters();
    const row = campaign?.items.find(
      (r) => id === "campaign:" + r.act + ":" + r.name,
    );
    if (!row || !campaign) return;
    const reward = library().rewards.find(
      (r) =>
        r.act === row.act &&
        r.body
          .toLowerCase()
          .includes("objective: kill " + row.name.toLowerCase() + "."),
    );
    return {
      id,
      name: row.name,
      type: "Campaign boss",
      kind: "bosses",
      href: "/database/bosses/campaign?q=" + encodeURIComponent(row.name),
      patch: campaign.version,
      props: { Act: row.act, Area: row.location, Level: row.level },
      links: [],
      aliases: [],
      source: [...new Set([campaign.source, ...(reward?.source ?? [])])],
      body: [
        "Act " + row.act,
        row.location,
        row.optional ? "Optional encounter" : "Main route",
        reward?.body,
      ]
        .filter(Boolean)
        .join("\n"),
    };
  }
  // Older saved conversations use the access-only key.
  if (id.startsWith("access:")) {
    const boss = library().bosses.find((b) => b.id === id);
    const entry = boss && libraryContext("page:boss:" + boss.slug);
    return entry && { ...entry, id };
  }
  if (!id.startsWith("page:")) return undefined;
  const data = library();
  const key = id.split(":")[2];
  const common = { id, props: {}, links: [], aliases: [] };
  if (id === "page:boss:" + key) {
    const boss = data.bosses.find((entry) => entry.slug === key);
    if (!boss) return;
    const access = accessFor(key);
    const review = encounterLoot[key];
    return {
      ...common,
      kind: "bosses",
      type: "Encounter guide",
      name: boss.name,
      href: "/database/bosses/endgame?q=" + encodeURIComponent(boss.name),
      patch: "1.0.0",
      source: [
        ...new Set([
          ...boss.source,
          ...(access ? [encounterAccessSource] : []),
        ]),
      ],
      body: [
        access?.location,
        access?.key,
        ...(access?.steps ?? []),
        access?.fixed,
        ...(review?.pools.map(
          ({ items, method, difficulty }) =>
            items.join(", ") +
            " — " +
            method +
            (difficulty ? " " + difficulty : ""),
        ) ?? []),
        !review && boss.loot.length
          ? "Named encounter rewards and keys: " + boss.loot.join(", ")
          : "",
      ]
        .filter(Boolean)
        .join("\n"),
    };
  }
  if (id === "page:patch:" + key) {
    const sections = data.patches.get(key);
    if (!sections) return;
    return {
      ...common,
      kind: "updates",
      type: "Official patch notes",
      name: "Patch " + key,
      patch: key,
      href: "/updates#v-" + key,
      body:
        "Official sections: " +
        sections.map((section) => section.title).join("; "),
      source: [...new Set(sections.flatMap((section) => [...section.sources]))],
    };
  }
  if (
    id === "page:campaign:" + key &&
    (key === "rewards" || /^[1-6]$/.test(key))
  ) {
    const act = Number(key);
    const rewards = data.rewards.filter((reward) => !act || reward.act === act);
    return {
      ...common,
      kind: "guides",
      type: "Campaign guide",
      patch: "1.0.0",
      name: act ? "Campaign Act " + act : "Permanent Campaign Rewards",
      href: act ? "/campaign/act-" + act : "/campaign/rewards",
      source: [...new Set(rewards.flatMap((reward) => reward.source))],
      body: rewards
        .slice(0, 16)
        .map((reward) => reward.label + " — " + reward.body)
        .join("\n"),
    };
  }
}

export function accessFor(slug: string) {
  return encounterAccess[slug];
}
