import { routesFor } from "../app/player-routes.ts";
import { guideSlug, mergedBuild } from "../seo/build-paths.js";
import { format } from "prettier";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { records } from "../seo/tdk.js";
import { dailyLimit, monthlyPlan } from "../app/billing/plan.ts";
const text = (f) =>
  fs
    .readFileSync(f, "utf8")
    .replace(/^\uFEFF/, "")
    .replaceAll("\r", "");
const json = (f) => JSON.parse(text(f));
const file = "seo/lastmod.json",
  old = fs.existsSync(file) ? json(file) : {},
  next = {};
const dir = "data/releases/" + json("data/active.json").id + "/";
const { entries, nodes } = json(dir + "catalog.json");
const group = (k) => entries.filter((e) => e.kind === k);
const guides = json("data/build-guides.local.json").filter((g) =>
  /^https:\/\/poe2source\.com\/build-guides\/[a-z0-9-]+$/.test(g.source),
);
const jsonInteractions = json("data/build-interactions.json");
const builds = Object.fromEntries(
  guides.map((g) => ["/builds/guides/" + guideSlug(g.source), g]),
);
const campaign = json("data/campaign-areas.json").areas.concat(
  json("data/campaign-encounters.json").items,
);
const quests = json("data/gameplay-import.local.json").filter(
  (x) => x.topic === "quests",
);
const details = json("data/page-tdk.json");
// Normalize formatting before comparing a page with its previous build.
const templates = new Map();
for (const f of [
  "Site",
  "Library",
  "BillingPages",
  "legal/TextPage",
  "Timeline",
  "Tree",
  "GuideArticle",
  "ClassGuide",
  "Workbench",
  "PlayerNotes",
  "BuildSpirit",
  "BuildAdvice",
  "ModifierControls",
  "PatchTopics",
  "GearStats",
])
  templates.set(
    f,
    await format(text("app/" + f + ".tsx"), { parser: "typescript" }),
  );
const content = (f) => templates.get(f);
const site = content("Site"),
  lib = content("Library"),
  billing = content("BillingPages"),
  legal = content("legal/TextPage"),
  articles = await format(text("app/field-guides.ts"), {
    parser: "typescript",
  });
function part(s, a, b) {
  const start = s.indexOf(a),
    end = b ? s.indexOf(b, start + 1) : s.length;
  if (start < 0 || end < 0) throw Error("Check SEO section: " + a);
  return s.slice(start, end);
}
const routes = { ...records };
delete routes["/account"];
for (const p of [
  ...group("classes")
    .concat(group("builds"))
    .map((e) => e.href),
  ...Object.keys(builds),
  ...Array.from({ length: 6 }, (_, i) => "/campaign/act-" + (i + 1)),
  ...Array.from(articles.matchAll(/slug: "(.*?)"/g), (m) => "/guides/" + m[1]),
]) {
  if (p === mergedBuild) continue;
  if (!details[p]) throw Error("Add detail TDK for " + p);
  routes[p] = details[p];
}
const optional = (f) => (fs.existsSync(f) ? json(f) : null);
const updates = json("data/game-patches.json");
function inputs(p) {
  if (p === "/market" || p === "/tools" || p.startsWith("/tools/"))
    return [
      text("app/player-tools/PlayerTools.tsx").replace(/^.*ToolExamples.*\n/gm, ""),
      ...(p === "/tools" ? [text("app/player-tools/ToolExamples.tsx")] : []),
      text("app/player-tools/Workbench.tsx"),
      text("app/player-tools/engine.mjs"),
      text("app/player-tools/Advanced.tsx"),
      text("app/player-tools/Economy.tsx"),
      text("app/player-tools/prices.ts"),
      text("app/player-tools/market.ts"),
      text("app/player-tools/rating.ts"),
      text("app/player-tools/menu.ts"),
      text("app/player-tools/Hub.tsx"),
      text("app/player-tools/Anoint.tsx"),
      text("app/player-tools/Guide.tsx"),
      ...["Planner.tsx", "simulation.ts", "weekly.ts"].map((f) =>
        text("app/player-tools/" + f),
      ),
      text("app/player-tools/plan.ts"),
      text("app/player-tools/Compare.tsx"),
      text("app/player-tools/gear.ts"),
      text("app/player-tools/Supplies.tsx"),
      json("data/player-materials.json"),
      text("app/player-tools/browse.ts"),
      text("app/player-tools/tools.module.css"),
      text("app/player-tools/Thumb.tsx"),
      text("app/player-tools/checks.mjs"),
      json(dir + "player-index.json"),
    ];
  const k = p.split("/").at(-1);
  if (["essences", "omens", "augments"].includes(k))
    return [
      ...(k === "augments"
        ? [json("data/runeforging.json"), text("app/player-tools/Forge.tsx")]
        : []),
      part(lib, "function MaterialList(", "function ItemCatalog("),
      json("data/game-entries.json").records.filter((r) =>
        k === "omens"
          ? r.itemClass === "Omen"
          : k === "essences"
            ? /Essence/.test(r.id)
            : /SoulCore|Rune|Talisman/.test(r.id),
      ),
      Object.entries(json("data/catalog-extra.json").extra).filter(([id]) =>
        ({ essences: /Essence/, omens: /Omen/, augments: /SoulCores/ })[k].test(
          id,
        ),
      ),
    ];
  if (p === "/")
    return [
      part(site, "function Home(", "function Index("),
      part(content("Timeline"), "const archive:", "export function Timeline("),
      part(lib, "const notes:", "function UniqueModifiers"),
      part(lib, "function LibraryFront("),
      guides.map((g) => g.title),
      [...new Set(updates?.map((e) => e.patch))]
        .sort((a, b) => b.localeCompare(a, "en", { numeric: true }))
        .slice(0, 3),
    ];
  if (p === "/updates")
    return [
      content("Timeline"),
      content("PatchTopics"),
      part(lib, "const notes:", "function UniqueModifiers"),
      group("updates"),
      updates?.records || updates,
    ];
  if (p === "/skill-tree")
    return [
      content("Tree"),
      part(content("PlayerNotes"), "function TreeHelp", "function ClassHelp"),
      nodes,
    ];
  if (p === "/guides")
    return [
      content("GuideArticle"),
      Object.keys(routes)
        .filter((x) => x.startsWith("/guides/"))
        .map((x) => routes[x]),
    ];
  if (p.startsWith("/guides/"))
    return [
      part(content("GuideArticle"), "function GuideArticle("),
      ...(k === "poe-2-endgame-atlas-waystones"
        ? [
            "MapCheck.tsx",
            "Waystone.tsx",
            "hazards.ts",
            "Guide.tsx",
            "tools.module.css",
          ].map((f) => text("app/player-tools/" + f))
        : []),
      articles.split('slug: "').find((s) => s.startsWith(k + '"')),
    ];
  if (p === "/classes")
    return [
      part(site, "function Index(", "function EquipmentMarket"),
      part(
        content("PlayerNotes"),
        "function ClassHelp",
        "function DatabaseHelp",
      ),
      group("classes"),
    ];
  if (p.startsWith("/classes/"))
    return [
      content("ClassGuide"),
      entries.find((x) => x.href === p),
      nodes.filter((x) => x.branch?.replace(/\d+$/, "").toLowerCase() === k),
      guides.filter((x) => x.title.toLowerCase().includes(k)),
    ];
  if (p === "/builds")
    return [
      part(lib, "function BuildFinder(", "function EntityLink("),
      guides.map(({ title, version, stages }) => [
        title,
        version,
        stages.map((s) => s.stage),
      ]),
      group("builds"),
    ];
  if (builds[p])
    return [
      part(lib, "function guideGem(", "function ActTabs("),
      builds[p],
      json("data/build-checkpoints.json")[k],
      json("data/build-playbooks.json")[builds[p].source.split("/").at(-1)],
      jsonInteractions.builds[builds[p].source.split("/").at(-1)],
      builds[p].stages.flatMap((s) =>
        s.gear
          .map((x) => jsonInteractions.uniques[x.split(", ")[0]])
          .filter(Boolean),
      ),
      content("BuildSpirit"),
      text("app/build-reservation.ts"),
      json("data/build-spirit.json"),
      ...(p.endsWith("-endgame") ||
      [
        "/builds/guides/cyclone-duelist",
        "/builds/guides/earthshatter-warbringer",
        "/builds/guides/plant-oracle-druid",
      ].includes(p)
        ? [part(content("BuildAdvice"), "function EndgameTransition")]
        : []),
      ...(p.endsWith("/skeletal-sniper-infernalist")
        ? [
            part(
              content("BuildAdvice"),
              "function SniperNotes",
              "function EndgameTransition",
            ),
          ]
        : []),
    ];
  if (p.startsWith("/builds/"))
    return [
      part(site, "function Details(", "function Site("),
      part(content("BuildAdvice"), "const advice", "function SniperNotes"),
      entries.find((e) => e.href === p),
    ];
  if (p.startsWith("/campaign")) {
    const n = Number(k.split("-")[1]);
    return [
      part(
        lib,
        p === "/campaign"
          ? "function CampaignCheckpoints("
          : "function Campaign(",
        "function Bosses(",
      ),
      campaign.filter((x) => !n || x.act === n),
      quests.filter((x) => !n || x.body.includes("Act " + n)),
    ];
  }
  if (p === "/database")
    return [
      part(content("Workbench"), "function FrequentEntries(", "function Mods("),
      part(content("PlayerNotes"), "function DatabaseHelp"),
      Object.entries(records)
        .filter(([path]) => /^\/database\/[^/]+$/.test(path))
        .map(([, v]) => v.description),
      part(lib, "function Directory(", "function LibraryFront("),
      guides.map((g) => g.stages.map(({ gear, skills }) => [gear, skills])),
    ];
  if (p.startsWith("/database/bosses"))
    return [
      part(lib, "function Bosses(", "const notes:"),
      ...(k === "endgame"
        ? []
        : [
            part(lib, "function CampaignEncounterList(", "function Bosses("),
            quests,
          ]),
      ...(k === "campaign"
        ? []
        : [text("app/encounter-access.ts"), text("app/encounter-loot.ts")]),
      k === "endgame" ? null : campaign,
      k === "campaign" ? null : json("data/endgame-reference.json"),
      group("bosses"),
    ];
  if (k === "modifiers")
    return [
      part(content("Workbench"), "function Mods("),
      content("ModifierControls"),
      group(k),
    ];
  if (k.endsWith("-gems"))
    return [
      part(lib, "function GemCatalog(", "function ItemCatalog("),
      group(k),
    ];
  if (k === "items" || k === "unique-items" || k === "currency")
    return [
      part(lib, "function ItemCatalog(", "function itemLibraryDetails("),
      ...(k === "currency"
        ? [
            text("app/currency-availability.mjs"),
            part(lib, "function CurrencyStatus(", "function ItemCatalog("),
          ]
        : []),
      ...(k === "items"
        ? ["Rankings.tsx", "browse.ts", "tools.module.css"].map((f) =>
            text("app/player-tools/" + f),
          )
        : []),
      k === "unique-items"
        ? group("items").filter((x) => x.props.Rarity === "Unique")
        : group(k),
      k === "currency"
        ? (
            optional(dir + "knowledge-import.local.json") ??
            json("data/game-entries.json")
          ).records?.filter((x) => x.id.startsWith("bulk:repoe:item:"))
        : [
            json("data/unique-details.json"),
            json("data/base-facts.json"),
            content("GearStats"),
          ],
    ];
  if (k === "pricing")
    return part(billing, 'kind === "pricing"', 'kind === "terms"');
  if (k === "terms-of-service")
    return part(billing, 'kind === "terms"', 'kind === "privacy"');
  if (k === "privacy-policy")
    return part(billing, 'kind === "privacy"', 'kind === "refunds"');
  if (k === "refunds") return part(billing, 'kind === "refunds"');
  if (k === "acceptable-use-policy")
    return part(
      legal,
      'path === "/legal/acceptable-use-policy"',
      'path === "/legal/ai-disclaimer"',
    );
  if (k === "ai-disclaimer")
    return part(legal, 'path === "/legal/ai-disclaimer"', "<h1>About");
  if (k === "about-us") return part(legal, "<h1>About", "<h1>Contact");
  if (k === "contact-us") return part(legal, "<h1>Contact", "<h1>Copyright");
  if (k === "copyright") return part(legal, "<h1>Copyright");
  throw Error("Missing sitemap inputs for " + p);
}
const today = new Date().toISOString().slice(0, 10);
const titles = new Set(),
  descriptions = new Set();
for (const [p, meta] of Object.entries(routes)) {
  const { title, description, keyword } = meta;
  if (
    title.length < 40 ||
    title.length > 60 ||
    description.length < 140 ||
    description.length > 160 ||
    titles.has(title) ||
    descriptions.has(description) ||
    ![title, description].every((t) =>
      t.toLowerCase().includes(keyword.toLowerCase()),
    )
  )
    throw Error("Invalid SEO metadata " + p);
  titles.add(title);
  descriptions.add(description);
  const dependencies = [meta, inputs(p)];
  if (p === "/" || p === "/database/unique-items") dependencies.push(text("app/entry-intro.ts"));
  const extra = routesFor(p);
  if (extra) dependencies.push(extra);
  if (
    ["/", "/pricing", "/legal/terms-of-service", "/legal/about-us"].includes(p)
  )
    dependencies.push(dailyLimit);
  if (["/", "/pricing", "/legal/terms-of-service", "/refunds"].includes(p))
    dependencies.push(monthlyPlan);
  const hash = createHash("sha256")
    .update(
      JSON.stringify(dependencies, (k, v) =>
        [
          "generated",
          "fetchedAt",
          "checked",
          "retrievedAt",
          "updatedAt",
          "snapshot",
        ].includes(k)
          ? undefined
          : v,
      ),
    )
    .digest("hex");
  next[p] = old[p]?.hash === hash ? old[p] : { hash, date: today };
}
if (JSON.stringify(old) !== JSON.stringify(next)) {
  fs.writeFileSync(file + ".tmp", JSON.stringify(next, null, 2) + "\n");
  fs.renameSync(file + ".tmp", file);
}
console.log(
  Object.keys(next).length +
    " public URLs, " +
    Object.keys(next).filter((p) => next[p].hash !== old[p]?.hash).length +
    " new or changed",
);
