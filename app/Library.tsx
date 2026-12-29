import { unavailableCurrency } from "./currency-availability.mjs";
import { gearIntro, prose } from "./entry-intro";
import { ExtraInfo, extraFor, readable, Drop } from "./Extra";
import { buildQuestions, campaignQuestions } from "./chat-starters";
import { tiers, unlocks, requirements } from "../data/build-spirit.json";
import { BuildSpirit } from "./BuildSpirit";
import interactions from "../data/build-interactions.json";
import playbooks from "../data/build-playbooks.json";
import { SniperNotes, EndgameTransition } from "./BuildAdvice";
import { mergedBuild } from "../seo/build-paths.js";
import { Timeline } from "./Timeline";
import { groups, materials } from "./directory";
import { Levels } from "./Controls";
import tiles from "./catalog.module.css";
import { catalogPageSize } from "./catalog-links";
import { GuideIndex, GuideCards } from "./GuideArticle";
import checkpoints from "../data/build-checkpoints.json";
import { publicHref } from "./catalog-links";
import { Preview } from "./Preview";
import { classPortraitKey } from "./class-portraits";
import { ArrowRight, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { config, db, type Entry } from "./db";
import { Ask } from "./Chat";
import { Star } from "./Controls";
import { endgameData } from "./endgame-data";
import { Forge } from "./player-tools/Forge";
import forging from "../data/runeforging.json";
import { Rankings } from "./player-tools/Rankings";
import { ArtworkLabel, EntityArtwork, entityImage } from "./EntityArtwork";
import {
  campaignAreaArtId,
  campaignArtId,
  pinnacleArtId,
} from "./entity-art-keys";
import {
  actNumbers,
  campaignAreas,
  accessFor,
  buildGuideIdentity,
  campaignEncounters,
  cleanName,
  findLibraryEntry,
  guideSlug,
  library,
  slug,
  stageId,
  uniqueDetails,
} from "./library-data";
import { encounterLoot } from "./encounter-loot";
import { supportTypeCheck } from "./build-rules";
import type { Guide } from "./build-rules";
import s from "./library.module.css";

type Filters = Record<string, string>;

const itemNotes: Record<
  string,
  { base: string; effect: string; source: string }
> = {
  "hand of wisdom and action": {
    base: "Spiral Wraps",
    effect:
      "Dexterity improves attack speed, while Intelligence adds lightning damage to attacks. Both bonuses scale in steps of 20 attributes.",
    source: "https://poe2db.tw/us/Hand_of_Wisdom_and_Action",
  },
  "prism of belief": {
    base: "Diamond",
    effect:
      "Raises the level of the skill named on the jewel by one to three levels. Verify the named skill on the individual roll.",
    source: "https://poe2db.tw/us/Prism_of_Belief",
  },
  goldrim: {
    base: "Felt Cap",
    effect:
      "Grants 25–35% to each elemental resistance. This roll applies to fire, cold and lightning resistance.",
    source: "https://poe2db.tw/us/Goldrim",
  },
  headhunter: {
    base: "Heavy Belt",
    effect:
      "Steal a slain rare monster's modifiers for 60 seconds. Most useful in maps with frequent rare packs.",
    source: "https://poe2db.tw/us/Headhunter",
  },
  "kaom's heart": {
    base: "Conqueror Plate",
    effect:
      "Gain 1,500 maximum Life and lose all Spirit. Check your reservations before swapping.",
    source: "https://poe2db.tw/us/Kaom%27s_Heart",
  },
  "the adorned": {
    base: "Diamond",
    effect:
      "Improves jewel sockets containing corrupted jewels. Match the variant to rare or magic jewels on your tree.",
    source: "https://poe2db.tw/us/The_Adorned",
  },
  astramentis: {
    base: "Stellar Amulet",
    effect:
      "Grants a large bonus to all attributes and reduces physical damage taken from attack hits. Legacy rolls can differ.",
    source: "https://poe2db.tw/us/Astramentis",
  },
};

function Picture({ art, className = "" }: { art: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={s.picture + " " + className}
      data-art={art}
      style={
        art.startsWith("g-")
          ? undefined
          : { backgroundImage: `url(/images/${art}.webp)` }
      }
    />
  );
}

function ClassPicture({ entry }: { entry?: Entry }) {
  const portrait = classPortraitKey(entry);
  return portrait ? <Picture art={portrait} /> : null;
}

function Banner({
  title,
  art,
  detail,
  children,
  compact = false,
}: {
  title: string;
  art?: string;
  detail: string;
  children?: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <header
      className={s.banner}
      data-compact={compact || undefined}
      data-art={art}
    >
      <div>
        <h1>
          {["Builds", "Campaign Walkthrough"].includes(title)
            ? "Path of Exile 2 "
            : "PoE 2 "}
          {title}
        </h1>
        <p>{detail}</p>
        {children}
      </div>
      {art && <Picture art={art} />}
    </header>
  );
}

function SearchBar({
  action,
  q,
  children,
  clear = action,
}: {
  action: string;
  q?: string;
  clear?: string;
  children?: React.ReactNode;
}) {
  return (
    <form
      className={s.filters}
      method="get"
      action={action}
      role="search"
      noValidate
    >
      <label className={s.searchField}>
        <Search size={18} aria-hidden="true" />
        <input
          type="search"
          name="q"
          aria-label="Search entries"
          placeholder="Search this collection"
          maxLength={120}
          defaultValue={q}
        />
      </label>
      {children}
      <button type="submit">Apply</button>
      <a href={clear}>Clear</a>
    </form>
  );
}

function match(q: string | undefined, ...parts: (string | undefined)[]) {
  return (
    !q?.trim() ||
    cleanName(parts.filter(Boolean).join(" ")).includes(cleanName(q))
  );
}

function BuildFinder({ p }: { p: Filters }) {
  const classes = db().list("classes");
  const chosen = classes.find((entry) => slug(entry.name) === p.class);
  const guides = library().guides.map((guide) => ({
    guide,
    ...buildGuideIdentity(guide),
  }));
  const scoped = guides.filter(
    ({ cls }) => !p.class || slug(cls?.name ?? "") === p.class,
  );
  const ascendancies = [
    ...new Set(
      scoped.flatMap(({ ascendancy }) => (ascendancy ? [ascendancy] : [])),
    ),
  ].sort();
  const categories = [
    ["campaign", "Campaign", /\b(?:act[s]? \d|campaign)\b/i],
    ["early-maps", "Early Maps", /\b(?:maps|early endgame)\b/i],
    ["endgame", "Endgame", /\bendgame\b/i],
  ] as const;
  const selectedStage = categories.find(([key]) => key === p.stage);
  const rows = scoped.filter(
    ({ guide, cls, ascendancy }) =>
      match(
        p.q,
        guide.title,
        cls?.name,
        ascendancy,
        ...guide.stages.flatMap((stage) => stage.skills),
      ) &&
      (!p.ascendancy || ascendancy === p.ascendancy) &&
      (!selectedStage ||
        selectedStage[2].test(
          [guide.title, ...guide.stages.map(({ stage }) => stage)].join(" "),
        )),
  );
  if (p.sort === "name")
    rows.sort((a, b) => a.guide.title.localeCompare(b.guide.title));
  const buildNames = [
    ...new Set(
      rows.map(({ guide }) => guide.title.replace(/\s*\(Endgame\)$/i, "")),
    ),
  ];
  const featured = rows.filter(({ guide }) =>
    [
      "Lightning Arrow Deadeye",
      "Earthshatter Warbringer",
      "Skeletal Sniper Infernalist",
    ].includes(guide.title),
  );
  const pageCount = Math.max(1, Math.ceil(rows.length / 12));
  const page = Math.min(
    pageCount,
    Math.max(1, Math.floor(Number(p.page)) || 1),
  );
  const listLink = (change: Record<string, string>) => {
    const query = new URLSearchParams(
      Object.entries({ ...p, ...change }).filter(([, value]) => value),
    );
    return (
      "/builds" + (query.size ? "?" + query.toString() : "") + "#build-index"
    );
  };
  return (
    <>
      <Banner
        title="Builds"
        art="builds"
        detail="Find a build for your class and your next stage of progression."
      >
        <div className={s.bannerActions}>
          <Ask
            settings={config()}
            context={chosen ? [{ id: chosen.id, name: chosen.name }] : []}
            starters={{
              title: (chosen?.name || "Starter") + " builds",
              questions: [
                "Which " +
                  (chosen ? chosen.name + " " : "") +
                  "build can I level without trading?",
                buildNames.length > 1
                  ? "How do " +
                    buildNames[0] +
                    " and " +
                    buildNames[1] +
                    " compare against bosses?"
                  : buildNames[0]
                    ? "Which gear upgrades matter most for " +
                      buildNames[0] +
                      " against bosses?"
                    : "Which builds suit my current gear?",
                "What should I upgrade before my first maps?",
                "Which builds can I play without a specific unique item?",
              ],
            }}
          />
          <a href="#build-index">Build Index ↗</a>
        </div>
      </Banner>
      <nav className={s.classRail} aria-label="Build classes">
        <a
          rel="nofollow"
          href={listLink({ class: "", ascendancy: "", page: "" })}
          aria-current={!p.class ? "page" : undefined}
        >
          All Classes
        </a>
        {classes.map((entry) => (
          <a
            key={entry.id}
            rel="nofollow"
            href={listLink({
              class: slug(entry.name),
              ascendancy: "",
              page: "",
            })}
            aria-current={chosen?.id === entry.id ? "page" : undefined}
          >
            <ClassPicture entry={entry} />
            <span>{entry.name}</span>
          </a>
        ))}
      </nav>
      <SearchBar action="/builds" q={p.q}>
        {p.class && <input type="hidden" name="class" value={p.class} />}
        <select
          name="ascendancy"
          aria-label="Ascendancy"
          defaultValue={p.ascendancy ?? ""}
        >
          <option value="">All ascendancies</option>
          {ascendancies.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <select
          name="stage"
          aria-label="Progression stage"
          defaultValue={p.stage ?? ""}
        >
          <option value="">All stages</option>
          {categories.map(([key, name]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </select>
        <select
          name="sort"
          aria-label="Sort builds"
          defaultValue={p.sort ?? ""}
        >
          <option value="">Guide order</option>
          <option value="name">Name A–Z</option>
        </select>
      </SearchBar>
      {featured.length > 0 && (
        <section>
          <h2>Featured Builds</h2>
          <div className={s.featuredBuilds}>
            {featured.map(({ guide, cls, ascendancy }) => (
              <a
                key={guide.source}
                href={"/builds/guides/" + guideSlug(guide.source)}
              >
                <ClassPicture entry={cls} />
                <div>
                  <strong>{guide.title}</strong>
                  <small>
                    {[cls?.name, ascendancy, guide.stages.at(-1)?.stage]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                  <OpeningSkills guide={guide} />
                </div>
              </a>
            ))}
          </div>
        </section>
      )}
      <section className={s.dataPanel} id="build-index">
        <h2>
          All Builds{" "}
          <small>
            {rows.length} {rows.length === 1 ? "guide" : "guides"}
          </small>
        </h2>
        {!!rows.length && (
          <div className={s.buildRows}>
            <div className={s.buildRowHeading} aria-hidden="true">
              <span>Build</span>
              <span>Progression</span>
              <span>Version</span>
              <span />
            </div>
            {rows
              .slice((page - 1) * 12, page * 12)
              .map(({ guide, cls, ascendancy }) => {
                const key = guideSlug(guide.source);
                return (
                  <div className={s.buildRow} key={key}>
                    <a className={s.buildName} href={"/builds/guides/" + key}>
                      <ClassPicture entry={cls} />
                      <span>
                        <strong>{guide.title}</strong>
                        <small>
                          {[cls?.name, ascendancy].filter(Boolean).join(" · ")}
                        </small>
                      </span>
                    </a>
                    <span>
                      {guide.stages[0]?.stage}
                      {guide.stages.length > 1 &&
                        " → " + guide.stages.at(-1)?.stage}
                    </span>
                    <span>{guide.version}</span>
                    <Star id={"guide:" + guide.source.split("/").at(-1)} />
                  </div>
                );
              })}
          </div>
        )}
        {!rows.length && (
          <p className={s.empty}>
            No build guides match these filters.{" "}
            <a href="/builds#build-index">Clear filters</a>
          </p>
        )}
        {pageCount > 1 && (
          <nav className={s.pagination} aria-label="Build pages">
            {page > 1 && (
              <a
                rel={
                  Object.keys(p).some((k) => k !== "page" && p[k])
                    ? "nofollow"
                    : undefined
                }
                href={listLink({ page: page === 2 ? "" : String(page - 1) })}
              >
                Previous
              </a>
            )}
            <span>
              Page {page} of {pageCount}
            </span>
            {page < pageCount && (
              <a
                rel={
                  Object.keys(p).some((k) => k !== "page" && p[k])
                    ? "nofollow"
                    : undefined
                }
                href={listLink({ page: String(page + 1) })}
              >
                Next
              </a>
            )}
          </nav>
        )}
      </section>
      <details className={s.panel}>
        <summary>More builds by skill</summary>
        <p>
          Open a skill to compare campaign gear, early maps and boss encounters.
        </p>
        <ul>
          {db()
            .list("builds")
            .filter((e) => e.href !== mergedBuild)
            .map((entry) => (
              <li key={entry.id}>
                <a href={publicHref(entry.href, entry.name)}>{entry.name}</a>
              </li>
            ))}
        </ul>
      </details>
      {!p.page && !p.q && (
        <section className={s.panel}>
          <h2>Choosing a Path of Exile 2 build</h2>
          <h3>Starting with an empty stash</h3>
          <p>
            Choose a guide that begins in Act 1. Read the opening skill list and
            check which weapon the character uses. If a later stage switches
            weapons, keep the current setup equipped until you can use the
            replacement and its gems together. Open the next stage early so you
            know which drops to keep.
          </p>
          <h3>What should I spend currency on first?</h3>
          <p>
            Pick one problem from your last fight. If you ran out of mana,
            compare the cost of your main skill with and without the newest
            support. If a boss killed you in a single hit, look at your life and
            resistances before spending currency on a weapon. Use{" "}
            <a href="/database/items">equipment bases</a> to check level and
            attribute requirements before buying an upgrade.
          </p>
          <h3>Moving into maps</h3>
          <p>
            Compare the last campaign stage with the first map stage side by
            side. Look for changes to weapon type, Spirit reservation and the
            skills used against single targets. A guide that starts at endgame
            may assume you already have those pieces. Try one change in a
            familiar area before replacing the rest of your gear.
          </p>
        </section>
      )}
    </>
  );
}

function EntityLink({ name, kind }: { name: string; kind?: string }) {
  const entry = findLibraryEntry(name, kind);
  return entry ? (
    <a
      rel={entry.href.startsWith("/database/") ? "nofollow" : undefined}
      href={publicHref(entry.href, entry.name)}
    >
      {name}
    </a>
  ) : (
    <>{name}</>
  );
}

function guideGem(skill: string, guideKey: string) {
  // Several default attacks share one display name but have different support rules.
  const grant =
    guideKey === "cyclone-duelist" && skill === "Sword Slash"
      ? "Melee2HSwordPlayer"
      : guideKey === "twister-huntress" && skill === "Parry"
        ? "ParryPlayer"
        : guideKey === "poison-shadow-infiltrator" && skill === "Dagger Stab"
          ? "MeleeDaggerDaggerPlayer"
          : undefined;
  if (grant)
    return db()
      .list("skill-gems")
      .find((g) => g.props.Grants === grant);
  if (skill === "Skeletal Sniper")
    return db()
      .list("skill-gems")
      .find((g) => g.id.endsWith("/SkillGemSkeletalSniper"));
  return findLibraryEntry(skill, "skill-gems");
}

function skillSource(skill: string) {
  const key = skill.toLowerCase();
  const tier = tiers[key as keyof typeof tiers];
  const passive = unlocks[key as keyof typeof unlocks];
  if (tier) return "Gem tier " + tier;
  if (passive) return "Passive · " + passive;
  const source: Record<string, string> = {
    "Sigil of Power": "Optional swap · Chiming Staff",
    "Chaos Bolt": "Granted by Withered Wand",
    "Release Toxins": "Granted by Amphora Trap",
    "Shrapnel Trap": "Granted by trap weapon",
    Rend: "Weapon set II · Wyvern talisman",
    Parry: "Requires buckler in this setup",
  };
  return source[skill] ?? "Weapon attack";
}
function weaponNeeds(name: string, dual: boolean) {
  const req = requirements[name as keyof typeof requirements];
  if (!req) return "";
  const factor = dual ? 3 : 1;
  return [
    req.level && "Lv " + req.level,
    req.strength && req.strength * factor + " Str",
    req.dexterity && req.dexterity * factor + " Dex",
    req.intelligence && req.intelligence * factor + " Int",
  ]
    .filter(Boolean)
    .join(" · ");
}
const upgradeSlots = [
  "Weapon 1",
  "Weapon 2",
  "Boots",
  "Body Armour",
  "Amulet",
  "Ring 1",
  "Ring 2",
  "Helmet",
  "Belt",
  "Gloves",
  "Flask 1",
  "Flask 2",
  "Charm 1",
  "Charm 2",
  "Charm 3",
];
function BuildGuide({ guide }: { guide: Guide }) {
  const guideKey = guide.source.split("/").at(-1)!;
  const slug = guideSlug(guide.source);
  const checkpoint = checkpoints[slug as keyof typeof checkpoints];
  const related = library().guides.find(
    (g) => guideSlug(g.source) === checkpoint?.[2],
  );
  const { cls } = buildGuideIdentity(guide);
  const plan = playbooks[guideKey as keyof typeof playbooks];
  const combo =
    interactions.builds[guideKey as keyof typeof interactions.builds];
  const passive = db().nodes.find((n) => n.name === combo.node && n.branch);
  const ascendancy = db()
    .list("classes")
    .flatMap((e) => e.asc ?? [])
    .find((x) => x.id === passive?.branch);
  const steps: Record<string, string> = plan.steps;
  const settings = config();
  return (
    <>
      <Banner
        title={guide.title}
        compact
        detail={
          guide.version +
          " · " +
          (guide.stages.length === 1
            ? "Single setup"
            : guide.stages.length + " progression stages")
        }
      >
        {guide.stages[0] && (
          <div className={s.bannerActions}>
            <Ask
              settings={settings}
              context={[
                {
                  id: "bulk:build:" + guideKey + ":0",
                  name: guide.title + " · " + guide.stages[0].stage,
                },
              ]}
              stage={guide.stages[0].stage}
              starters={buildQuestions(
                guide.title,
                guide.stages[0].stage,
                guide.stages[0].skills,
              )}
            />
            <Star id={"guide:" + guideKey} />
          </div>
        )}
      </Banner>
      <div className={s.buildLayout}>
        <nav className={s.stageNav} aria-label="Build stages">
          <h2>Stages</h2>
          {guide.stages.map((stage, i) => (
            <a key={i} href={"#" + stageId(i)}>
              <span>{i + 1}</span>
              {stage.stage}
            </a>
          ))}
          <a href="/builds">← All builds</a>
        </nav>
        <div>
          {guideKey === "skeletal-sniper-infernalist" && <SniperNotes />}
          <section className={s.playbook}>
            <h2>How to play</h2>
            <div className={s.tactics}>
              <div>
                <h3>Clear packs</h3>
                <p>{plan.packs}</p>
              </div>
              <div>
                <h3>Fight a boss</h3>
                <p>{plan.boss}</p>
              </div>
            </div>
            <h3>Support and ascendancy choices</h3>
            <div className={s.comboLine}>
              {[
                [combo.skill, "skill-gems"],
                [combo.support, "support-gems"],
              ].map(([name, kind]) => (
                <ArtworkLabel key={kind} id={findLibraryEntry(name, kind)?.id}>
                  <EntityLink name={name} kind={kind} />
                </ArtworkLabel>
              ))}
              <a href="/skill-tree">
                {ascendancy?.name} · {combo.node}
              </a>
            </div>
            <p>{combo.note}</p>
            <p className={s.comboHelp}>
              Optional pairing. Check the stage skill list and your allocated
              passives first. A mana cost multiplier alone does not indicate a
              Spirit cost.
            </p>
            {guideKey === "earthshatter-warbringer" && (
              <p>
                Once Earthshatter is available, compare{" "}
                <EntityLink name="Branching Fissures I" kind="support-gems" />{" "}
                on that skill instead. Place pillars first, then cry near them.
                Branches change coverage, not the timing of the warcry.
              </p>
            )}
            {guideKey === "spark-stormweaver" && (
              <p>
                For the Ember Fusillade stages, move{" "}
                <EntityLink name="Rapid Casting II" kind="support-gems" /> to
                the ember skill. Release the cast key before a movement window
                so the volley can fire.
              </p>
            )}
            {guideKey === "skeletal-sniper-infernalist" && (
              <p>
                Check the command cost after linking Bidding. If using{" "}
                <EntityLink name="Hulking Minions" kind="support-gems" />, check
                the 130% multiplier under Skill modifiers, or use Final cost. Do
                not count free warriors granted by a sceptre as paid Snipers.
              </p>
            )}
            <h3>Upgrade order</h3>
            <p>{plan.upgrade}</p>
            {checkpoint && (
              <>
                <h3>{checkpoint[0]}</h3>
                <p>{checkpoint[1]}</p>
                {related && (
                  <p>
                    {checkpoint[3]}{" "}
                    <a href={"/builds/guides/" + guideSlug(related.source)}>
                      {related.title}
                    </a>
                    .
                  </p>
                )}
              </>
            )}
            <nav aria-label="Plan this build">
              {cls && <a href={cls.href}>{cls.name} ascendancies</a>}
              {[
                [
                  "/skill-tree",
                  "Plan passives",
                  "Perfect Jeweller's Orb",
                  "currency",
                ],
                [
                  "/tools/item-analyzer",
                  "Compare gear",
                  guide.stages[0].gear
                    .find((x) => x.endsWith(", Weapon 1"))
                    ?.split(", ")[0] ?? "",
                  "items",
                ],
                [
                  "/tools/anoint-calculator",
                  "Check anoints",
                  "Concentrated Liquid Fear",
                  "currency",
                ],
                ["/market", "Check currency rates", "Divine Orb", "currency"],
                ["/database/items", "Browse bases", "Exalted Orb", "currency"],
              ].map(([href, label, name, kind]) => (
                <a key={href} href={href}>
                  <ArtworkLabel id={findLibraryEntry(name, kind)?.id}>
                    {label}
                  </ArtworkLabel>
                </a>
              ))}
            </nav>
          </section>
          <EndgameTransition id={guideKey} />
          {guideKey === "trap-shadow-infiltrator-endgame" &&
            guide.stages.length === 1 &&
            [2, 3, 4].map((n) => (
              <span key={n} id={stageId(n - 1)} aria-hidden="true" />
            ))}
          {guide.stages.map((stage, i) => {
            const previous = guide.stages[i - 1];
            const gear = stage.gear.map((item) => {
              const split = item.lastIndexOf(", ");
              return {
                raw: item,
                slot: split >= 0 ? item.slice(split + 2) : "Equipment",
                name: split >= 0 ? item.slice(0, split) : item,
              };
            });
            const newSkills = previous
              ? stage.skills.filter(
                  (skill) =>
                    !previous.skills.some(
                      (name) => cleanName(name) === cleanName(skill),
                    ),
                )
              : [];
            const swaps = previous
              ? gear.filter((item) => !previous.gear.includes(item.raw))
              : [];
            const removed =
              previous?.skills.filter(
                (name) =>
                  !stage.skills.some((x) => cleanName(name) === cleanName(x)),
              ) ?? [];
            const special = gear.filter((x) =>
              Object.hasOwn(interactions.uniques, x.name),
            );
            const bloodMagic = stage.gear.includes("Blood Price, Helmet");
            const battery = stage.gear.includes("Visage of Ayah, Helmet");
            const dual = stage.gear.includes("Hungering Longsword, Weapon 2");
            const upgrades = [...new Set([...plan.order, ...upgradeSlots])]
              .flatMap(
                (slot) =>
                  (previous ? swaps : gear).find((x) => x.slot === slot) ?? [],
              )
              .slice(0, 3);
            const groupedPriorities = new Map<string, Set<string>>();
            for (const priority of stage.priorities) {
              const slot = priority.slot.replaceAll("-", " ");
              const values = groupedPriorities.get(slot) ?? new Set();
              for (const stat of priority.stats)
                values.add(stat.replaceAll("-", " "));
              groupedPriorities.set(slot, values);
            }
            return (
              <section className={s.progressionStage} key={i} id={stageId(i)}>
                <header className={s.stageHeader}>
                  <span>
                    Stage {i + 1} of {guide.stages.length}
                  </span>
                  <h2>{stage.stage}</h2>
                  {i > 0 && (
                    <Ask
                      settings={settings}
                      context={[
                        {
                          id: "bulk:build:" + guideKey + ":" + i,
                          name: guide.title + " · " + stage.stage,
                        },
                      ]}
                      stage={stage.stage}
                      starters={buildQuestions(
                        guide.title,
                        stage.stage,
                        stage.skills,
                        previous,
                      )}
                    />
                  )}
                </header>
                <div className={s.stageChanges}>
                  <h3>What to do now</h3>
                  <p>{steps[stage.stage]}</p>
                  {dual && (
                    <p>
                      With Giant’s Blood, meet the tripled Strength and
                      Dexterity requirements below before buying a second sword.
                    </p>
                  )}
                  {bloodMagic && (
                    <p>
                      On the Blood Magic version of Blood Price, mana costs
                      become life costs. A mana flask cannot sustain Cyclone.
                      Check life recovery with Cyclone and Berserk separately
                      before combining them.
                    </p>
                  )}
                  {battery && (
                    <p>
                      Optional helmet only. Visage of Ayah with Eldritch Battery
                      converts maximum energy shield to mana and doubles mana
                      costs. It does not put you on Low Life. Keep your shield
                      setup unless you have a separate survival plan.
                    </p>
                  )}
                  <p>
                    <b>Weapon setup · </b>
                    {gear
                      .filter((x) => x.slot.startsWith("Weapon"))
                      .map(({ name, slot }, j) => (
                        <span key={slot}>
                          {j ? " + " : ""}
                          <ArtworkLabel
                            id={findLibraryEntry(name, "items")?.id}
                          >
                            <EntityLink name={name} kind="items" />
                          </ArtworkLabel>
                          {weaponNeeds(name, dual) && (
                            <small> ({weaponNeeds(name, dual)})</small>
                          )}
                        </span>
                      ))}
                  </p>
                  {upgrades.length > 0 && !battery && (
                    <div className={s.upgradeOrder}>
                      <b>Compare first</b>
                      {upgrades.map(({ slot, name }, rank) => (
                        <span key={slot}>
                          {rank + 1}.{" "}
                          <ArtworkLabel
                            id={findLibraryEntry(name, "items")?.id}
                          >
                            <EntityLink name={name} kind="items" />
                          </ArtworkLabel>
                        </span>
                      ))}
                    </div>
                  )}
                  {stage.skills.includes("Cast on Elemental Ailment") && (
                    <p>
                      For the <EntityLink name="Comet" kind="skill-gems" />{" "}
                      setup, socket Comet in the trigger and check for Freeze,
                      Shock or Ignite during a boss fight.
                    </p>
                  )}
                  {stage.skills.includes("Rend") && (
                    <p>
                      Set II · Equip a talisman for Rend. Return to the
                      quarterstaff for Falling Thunder.
                    </p>
                  )}
                  {stage.skills.includes("Blasphemy") &&
                    !stage.skills.some((x) =>
                      ["Despair", "Elemental Weakness"].includes(x),
                    ) && (
                      <p>
                        No curse listed. Socket a compatible curse or disable
                        Blasphemy in the planner.
                      </p>
                    )}
                  {stage.skills.includes("Cast on Critical") && (
                    <p>
                      Choose a compatible socketed spell and confirm the trigger
                      gains energy in combat.
                    </p>
                  )}
                </div>
                {special.length > 0 && (
                  <details className={s.budget}>
                    <summary>
                      Unique equipment · {special.length} effects to check
                    </summary>
                    {special.map(({ name, slot }) => (
                      <div key={slot} className={s.budgetRow}>
                        <ArtworkLabel id={findLibraryEntry(name, "items")?.id}>
                          <EntityLink name={name} kind="items" />
                        </ArtworkLabel>
                        <span>
                          {
                            interactions.uniques[
                              name as keyof typeof interactions.uniques
                            ]
                          }
                        </span>
                      </div>
                    ))}
                  </details>
                )}
                <BuildSpirit
                  guideKey={guideKey}
                  gear={special.map((x) => x.name)}
                  ventor={special.some((x) => x.name === "Ventor's Gamble")}
                  skills={stage.skills}
                  skip={battery ? ["Convalescence"] : []}
                />
                {stage.requirement && (
                  <div className={s.stageChanges}>
                    <h3>Before equipping both weapons</h3>
                    <p>{stage.requirement}</p>
                  </div>
                )}
                {(swaps.length > 0 ||
                  newSkills.length > 0 ||
                  removed.length > 0) && (
                  <div className={s.stageChanges}>
                    <h3>Changes from {previous.stage}</h3>
                    {swaps.length > 0 && (
                      <p>
                        <b>Gear:</b> {swaps.map((item) => item.name).join(", ")}
                      </p>
                    )}
                    {removed.length > 0 && (
                      <p>
                        <b>No longer listed:</b> {removed.join(", ")}. Check
                        reservations and sockets before replacing these.
                      </p>
                    )}
                    {newSkills.length > 0 && (
                      <p>
                        <b>Skills added:</b> {newSkills.join(", ")}
                      </p>
                    )}
                  </div>
                )}
                {stage.skills.length > 0 && (
                  <div className={s.stageSkills}>
                    <h3>Skills</h3>
                    <p>
                      Use these as options as you unlock them. Gem tier is the
                      minimum cutting tier, not your character level.
                    </p>
                    <ul>
                      {stage.skills.map((skill, j) => {
                        const entry = guideGem(skill, guideKey);
                        const typeData =
                          entry && db().buildRules?.active[entry.id];
                        const canCheck = typeData?.some(
                          (row) =>
                            row.types.length &&
                            !row.types.some((t) =>
                              /minion|triggered|proxy/i.test(t),
                            ),
                        );
                        const supports =
                          entry?.kind === "skill-gems"
                            ? db()
                                .linked(entry.links)
                                .filter((gem) => gem.kind === "support-gems")
                            : [];
                        return (
                          <li key={skill + j}>
                            <strong>
                              <ArtworkLabel id={entry?.id}>
                                <EntityLink name={skill} kind="skill-gems" />
                              </ArtworkLabel>
                            </strong>
                            <span>{skillSource(skill)}</span>
                            {supports.length > 0 && (
                              <span>{supports.length} suggestions</span>
                            )}
                            {entry &&
                              (canCheck ? (
                                <a
                                  className={s.typeCheck}
                                  rel="nofollow"
                                  href={
                                    "/database/support-gems?skill=" +
                                    encodeURIComponent(entry.id)
                                  }
                                >
                                  Check support types
                                </a>
                              ) : (
                                <span>Verify supports in game</span>
                              ))}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
                <div className={s.stageGear}>
                  {gear.length > 0 && (
                    <div>
                      <h3>Gear by slot</h3>
                      <dl className={s.pairs}>
                        {gear.map((item, pos) => {
                          const itemEntry = findLibraryEntry(
                            item.name,
                            "items",
                          );
                          if (bloodMagic && item.name === "Ultimate Mana Flask")
                            return null;
                          const required = Number(itemEntry?.props.level ?? 0);
                          return (
                            <div key={item.raw + pos}>
                              <dt>
                                {item.slot === "Weapon 1"
                                  ? "Main hand"
                                  : item.slot === "Weapon 2"
                                    ? "Off hand"
                                    : item.slot}
                              </dt>
                              <dd>
                                <ArtworkLabel id={itemEntry?.id}>
                                  <EntityLink name={item.name} kind="items" />
                                </ArtworkLabel>
                                {item.slot.startsWith("Weapon") ? (
                                  <small> {weaponNeeds(item.name, dual)}</small>
                                ) : (
                                  required > 0 && <small> Lv {required}</small>
                                )}
                              </dd>
                            </div>
                          );
                        })}
                      </dl>
                    </div>
                  )}
                  {groupedPriorities.size > 0 && (
                    <div>
                      <h3>Affixes to look for</h3>
                      <dl className={s.priorityList}>
                        {[...groupedPriorities].map(([slot, stats]) => (
                          <div key={slot}>
                            <dt>{slot}</dt>
                            <dd>
                              <ul>
                                {[...stats].map((stat) => (
                                  <li key={stat}>{stat}</li>
                                ))}
                              </ul>
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </>
  );
}

function ActTabs({ act }: { act?: number }) {
  return (
    <nav className={s.tabs} aria-label="Campaign chapters">
      <a href="/campaign">Overview</a>
      {actNumbers.map((n) => (
        <a
          key={n}
          aria-current={n === act ? "page" : undefined}
          href={`/campaign/act-${n}`}
        >
          Act {n}
        </a>
      ))}
      <a href="/campaign/rewards">Permanent rewards</a>
    </nav>
  );
}

function CampaignCheckpoints() {
  return (
    <section className={s.panel}>
      <h2>Path of Exile 2 campaign checkpoints</h2>

      <p>
        Open your current act and search for the quest name in your journal. Use
        the area list to find a nearby waypoint, then check the boss list for
        optional fights on the same route.
      </p>
      <h3>Acts 1–3 · Pick up permanent bonuses</h3>
      <p>
        In Clearfell, use the Head of the Winter Wolf after defeating Beira to
        claim the cold resistance bonus. In Act 2, keep both halves of Ancient
        Vows for the altar in the Valley of the Titans. In Act 3, check The Azak
        Bog if your next persistent skill needs more Spirit.
      </p>
      <h3>Acts 4–6 · Plan your first maps</h3>
      <p>
        Compare the Act 4 reward choices with your equipped gear before
        deciding. Look for the Spirit reward in the Blighted Crypt in Act 5.
        Before you leave Act 6, check your resistances with your mapping gear
        equipped and revisit any missed objectives on the{" "}
        <a href="/guides/poe-2-campaign-permanent-rewards">
          permanent rewards checklist
        </a>{" "}
        or use the <a href="/campaign/rewards">act-by-act reward list</a>.
      </p>
      <h3>Coming back after a break</h3>
      <p>
        Match your last waypoint to the areas in each act. If you remember a
        boss name instead, open{" "}
        <a href="/database/bosses/campaign">campaign bosses</a> and filter by
        act. Check the objective against your quest journal before running the
        area again. Some stops need a conversation or a quest item after the
        fight.
      </p>
      <h3>When a reward seems to be missing</h3>
      <p>
        Check your inventory for an unused quest item. Then look at your
        character sheet with the same gear equipped as before the fight. If you
        switched weapons or replaced jewellery, an attribute or resistance
        change can mask the bonus you just claimed. For a choice reward, check
        which option you took before backtracking.
      </p>
      <a href="/guides/poe-2-endgame-atlas-waystones">
        Choose your first Waystone →
      </a>
    </section>
  );
}
function Campaign({ path, p }: { path: string; p: Filters }) {
  const data = library();
  const act = Number(path.match(/\/act-([1-6])$/)?.[1] ?? 0);
  const allRewards = path === "/campaign/rewards";
  const title = allRewards
    ? "Permanent Rewards"
    : act
      ? "Campaign Act " + act
      : "Campaign Walkthrough";
  const description = allRewards
    ? "Find lasting bonuses, passive points and mutually exclusive reward choices."
    : act
      ? "Find quests, areas, waypoints and permanent rewards for this chapter."
      : "Find your next quest, check permanent rewards and look up bosses across all six acts.";
  const areas = campaignAreas();
  const selected = data.rewards.filter(
    (reward) => allRewards || reward.act === act,
  );
  const quests = data.quests.filter(
    (quest) =>
      quest.act === act &&
      match(p.q, quest.name, quest.reward, quest.objective),
  );
  return (
    <>
      <Banner title={title} art="g-campaign" detail={description}>
        <div className={s.bannerActions}>
          {!allRewards && (
            <a
              href={
                act && selected.length ? "#act-" + act : "/campaign/rewards"
              }
            >
              Check permanent rewards ↗
            </a>
          )}
          {(act > 0 || allRewards) && (
            <Ask
              settings={config()}
              context={[
                {
                  id: "page:campaign:" + (allRewards ? "rewards" : act),
                  name: title,
                },
              ]}
              starters={campaignQuestions(act || undefined)}
            />
          )}
        </div>
      </Banner>
      <ActTabs act={act || undefined} />
      {!act && !allRewards ? (
        <>
          <div className={s.chapterGrid}>
            {actNumbers.map((n) => (
              <a key={n} href={"/campaign/act-" + n}>
                <span>{String(n).padStart(2, "0")}</span>
                <EntityArtwork
                  id={campaignAreaArtId(
                    n,
                    [
                      "The Riverbank",
                      "The Ardura Caravan",
                      "Jungle Ruins",
                      "Whakapanu Island",
                      "Gardens of Cecilia",
                      "Oriana's Dream",
                    ][n - 1],
                  )}
                />
                <strong>Act {n}</strong>
                <small>
                  {data.quests.filter((q) => q.act === n).length} quests ·{" "}
                  {areas?.areas.filter((area) => area.act === n).length ?? 0}{" "}
                  areas
                </small>
                <ArrowRight size={18} aria-hidden="true" />
              </a>
            ))}
          </div>

          <CampaignCheckpoints />
        </>
      ) : (
        <>
          {act > 0 && (
            <nav className={s.tabs} aria-label="Chapter sections">
              <a href="#quests">Quests</a>
              {selected.length > 0 && (
                <a href={"#act-" + act}>Permanent rewards</a>
              )}
              <a href="#encounters">Bosses</a>
              {areas && <a href="#areas">Areas and waypoints</a>}
            </nav>
          )}
          <SearchBar action={path} q={p.q} />
          {act > 0 && (
            <section className={s.panel} id="quests">
              <h2>Quests ({quests.length})</h2>
              {quests.length ? (
                <div className={s.recordList}>
                  {quests.map((quest) => (
                    <article key={quest.id}>
                      <div>
                        <h3>{quest.name}</h3>
                        {quest.qualifier && <small>{quest.qualifier}</small>}
                      </div>
                      {quest.objective && <p>{quest.objective}</p>}
                      {quest.reward && (
                        <p className={s.keyFact}>
                          <strong>Listed reward</strong> {quest.reward}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              ) : (
                <p className={s.empty}>No quests match this search.</p>
              )}
            </section>
          )}
          {(allRewards ? [...actNumbers, 0] : [act]).map((chapter) => {
            const rows = selected.filter(
              (reward) =>
                reward.act === chapter && match(p.q, reward.label, reward.body),
            );
            if (!rows.length) return null;
            return (
              <section
                className={s.panel}
                key={chapter}
                id={chapter ? "act-" + chapter : "additional-bonuses"}
              >
                <h2>
                  {allRewards
                    ? chapter
                      ? "Act " + chapter
                      : "Additional bonuses and choices"
                    : "Permanent rewards"}
                </h2>
                {!allRewards && (
                  <p>
                    Checking an earlier chapter?{" "}
                    <a href={"/campaign/rewards#act-" + chapter}>
                      Compare permanent rewards across all six acts
                    </a>
                    .
                  </p>
                )}
                <div className={s.recordList}>
                  {rows.map((reward) => (
                    <article key={reward.id}>
                      <h3>{reward.label}</h3>
                      <p>{reward.body}</p>
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
          {!selected.some((reward) =>
            match(p.q, reward.label, reward.body),
          ) && (
            <p className={s.empty}>No permanent rewards match this search.</p>
          )}
          {act > 0 && <CampaignEncounterList act={act} q={p.q} />}
          {act > 0 && areas && <CampaignAreas act={act} q={p.q} />}
        </>
      )}
    </>
  );
}

function CampaignAreas({ act, q }: { act: number; q?: string }) {
  const data = campaignAreas();
  if (!data) return null;
  const encounters =
    campaignEncounters()?.items.filter((boss) => boss.act === act) ?? [];
  const rows = data.areas.filter(
    (area) =>
      area.act === act &&
      match(
        q,
        area.name,
        ...area.connections.map((connection) => connection.name),
        ...encounters
          .filter(
            (encounter) =>
              cleanName(encounter.location) === cleanName(area.name),
          )
          .map((boss) => boss.name),
      ),
  );
  return (
    <section className={s.dataPanel} id="areas">
      <h2>
        Areas and Waypoints <small>{rows.length} areas</small>
      </h2>
      {!rows.length && <p className={s.empty}>No areas match this search.</p>}
      <ul className={s.dataRows}>
        {rows.map((area) => {
          const bosses = encounters.filter(
            (boss) => cleanName(boss.location) === cleanName(area.name),
          );
          return (
            <li
              key={area.name}
              id={"area-" + slug(area.name)}
              className={s.encounterRow}
            >
              <ArtworkLabel id={campaignAreaArtId(act, area.name)} viewable>
                <strong>{area.name}</strong>
                <small>
                  {area.town
                    ? "Town hub"
                    : "Area level " + area.levels.join(" / ")}
                </small>
              </ArtworkLabel>
              <span>
                {area.waypoint === "available"
                  ? "Waypoint"
                  : area.waypoint === "variant"
                    ? "Waypoint varies by area variant"
                    : "No waypoint in export"}
                {bosses.length > 0 && (
                  <small>
                    <a
                      rel="nofollow"
                      href={
                        "/database/bosses/campaign?act=" +
                        act +
                        "&q=" +
                        encodeURIComponent(area.name)
                      }
                    >
                      {bosses.map((boss) => boss.name).join(", ")}
                    </a>
                  </small>
                )}
              </span>
              <span>
                {area.connections.length > 0 && (
                  <>
                    <small>Connected areas</small>
                    {area.connections.map((to, i) => (
                      <span key={to.act + to.name}>
                        {i > 0 && " · "}
                        <a
                          href={
                            "/campaign/act-" + to.act + "#area-" + slug(to.name)
                          }
                        >
                          {to.name}
                        </a>
                      </span>
                    ))}
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <div className={s.areaSource}></div>
    </section>
  );
}

function CampaignEncounterList({
  act,
  q,
  bonusOnly,
  overview = false,
}: {
  overview?: boolean;
  act?: number;
  q?: string;
  bonusOnly?: boolean;
}) {
  const source = campaignEncounters();
  if (!source) return null;
  const rewards = library().rewards;
  const rows = source.items
    .map((row) => {
      const bonusText = rewards
        .find(
          (r) =>
            r.act === row.act &&
            r.body
              .toLowerCase()
              .includes("objective: kill " + row.name.toLowerCase() + "."),
        )
        ?.body.split("Reward listed: ")[1]
        ?.replace(/\.+$/, "");
      return { ...row, bonusText, bonus: row.bonus || !!bonusText };
    })
    .filter(
      (row) =>
        (!act || row.act === act) &&
        (!bonusOnly || row.bonus) &&
        match(q, row.name, row.location, row.bonusText),
    );
  return (
    <section className={s.sectionGap} id="encounters">
      <h2>
        Campaign bosses <small>{rows.length} encounters</small>
      </h2>
      {!rows.length && (
        <p className={s.empty}>No campaign bosses match these filters.</p>
      )}
      {actNumbers
        .filter((n) => rows.some((row) => row.act === n))
        .map((n) => (
          <section key={n} className={s.dataPanel}>
            {!act && (
              <h3>
                <a href={"/campaign/act-" + n + "#encounters"}>Act {n}</a>
              </h3>
            )}
            {!overview && !act && !q && (
              <p>
                {rows.filter((row) => row.act === n && row.optional).length}{" "}
                optional fights ·{" "}
                <a href={"/campaign/rewards#act-" + n}>Check Act {n} rewards</a>
              </p>
            )}
            <ul className={tiles.bosses}>
              {rows
                .filter((row) => row.act === n)
                .map((row) => (
                  <li key={row.name + row.location} className={tiles.boss}>
                    <Preview
                      item={{
                        id: "campaign:" + row.act + ":" + row.name,
                        name: row.name,
                        kind: "bosses",
                        type: "campaign",
                      }}
                      name={row.name}
                      intro={`Encounter ${row.name} in ${row.location}${row.optional ? " on an optional detour" : " along the main campaign route"}.`}
                      info={
                        <>
                          <small>
                            Act {row.act} · {row.location}
                          </small>
                          Area level {row.level} ·{" "}
                          {row.optional ? "Optional" : "Main route"}
                          {row.bonus && (
                            <a href={"/campaign/rewards#act-" + row.act}>
                              {row.bonusText || "Permanent reward"} ↗
                            </a>
                          )}
                          <ArtworkLabel
                            id={campaignArtId(row.act, row.name, row.location)}
                            viewable
                          >
                            {null}
                          </ArtworkLabel>
                        </>
                      }
                    >
                      <EntityArtwork
                        id={campaignArtId(row.act, row.name, row.location)}
                      />
                      {!overview && <small>{row.location}</small>}
                      <strong>{row.name}</strong>
                      {overview ? (
                        <em>
                          {row.bonus
                            ? "Permanent bonus"
                            : row.optional
                              ? "Optional"
                              : "Main route"}
                        </em>
                      ) : (
                        <em>
                          Lv {row.level} ·{" "}
                          {row.bonus
                            ? row.bonusText || "Permanent reward"
                            : row.optional
                              ? "Optional"
                              : "Main route"}
                        </em>
                      )}
                    </Preview>
                  </li>
                ))}
            </ul>
          </section>
        ))}
    </section>
  );
}

function Bosses({ path, p }: { path: string; p: Filters }) {
  const data = library();
  const boss = data.bosses.find((entry) =>
    path.endsWith("/loot/" + entry.slug),
  );
  const route = "/database/bosses";
  if (boss) {
    const access = accessFor(boss.slug);
    const review = encounterLoot[boss.slug];
    const related = data.bosses.filter(
      (entry) =>
        entry !== boss &&
        access &&
        accessFor(entry.slug)?.group === access.group,
    );
    return (
      <>
        <Banner
          title={boss.name}
          compact
          detail={[access?.group, access?.location, "Version 1.0"]
            .filter(Boolean)
            .join(" · ")}
        >
          <div className={s.bannerActions}>
            <Ask
              settings={config()}
              context={[{ id: "page:boss:" + boss.slug, name: boss.name }]}
              starters={{
                title: boss.name,
                questions: [
                  "How do I reach " + boss.name + "?",
                  "Which attacks should I watch for against " + boss.name + "?",
                  "What can " + boss.name + " drop?",
                  "Which defences should I check before fighting " +
                    boss.name +
                    "?",
                ],
              }}
            />
          </div>
        </Banner>
        <div className={s.referenceLayout}>
          <section className={s.panel}>
            <EntityArtwork id={pinnacleArtId(boss.slug)} detail viewable />
            <h2>How to enter</h2>
            {access && (
              <>
                <p className={s.key}>
                  <b>Entry:</b> <EntityLink name={access.key} />
                </p>
                <ol className={s.steps}>
                  {access.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
                {access.fixed && <p className={s.callout}>{access.fixed}</p>}
              </>
            )}
            {related.length > 0 && (
              <div className={s.related}>
                <h3>Related encounters</h3>
                {related.map((entry) => (
                  <a key={entry.id} href={route + "/loot/" + entry.slug}>
                    {entry.name} →
                  </a>
                ))}
              </div>
            )}
          </section>
          <section className={s.panel}>
            <h2>Rewards and acquisition</h2>
            {review?.completion ? (
              <p>
                This boss can spawn during the waves. Boss waves can award
                higher-tier Liquid Emotions. See the separate{" "}
                <a href={route + "/loot/" + review.completion}>
                  Simulacrum completion rewards
                </a>
                .
              </p>
            ) : review ? (
              <>
                {review.league && <p>{review.league}</p>}
                <ul className={s.dataRows}>
                  {review.pools.map((pool) => (
                    <li key={pool.method} className={s.rewardPool}>
                      <p>{pool.method}</p>
                      {pool.difficulty && (
                        <p>
                          <strong>Requirement</strong> · {pool.difficulty}
                        </p>
                      )}
                      <ul className={s.rewardItems}>
                        {pool.items.map((name) => (
                          <li key={name}>
                            <ArtworkLabel
                              id={data.exactEntries.get(cleanName(name))?.id}
                            >
                              <EntityLink name={name} />
                            </ArtworkLabel>
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              </>
            ) : boss.loot.length ? (
              <ul className={s.dataRows}>
                {boss.loot.map((name) => {
                  const entry = data.exactEntries.get(cleanName(name));
                  const details = entry
                    ? uniqueDetails()[cleanName(entry.name)]
                    : undefined;
                  return (
                    <li key={name} className={s.dropRow}>
                      <ArtworkLabel id={entry?.id}>
                        <strong>
                          <EntityLink name={name} />
                        </strong>
                        {(entry || details) && (
                          <small>
                            {[
                              details?.base,
                              entry?.type && entry.type !== details?.base
                                ? entry.type
                                : "",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </small>
                        )}
                      </ArtworkLabel>
                      {details?.modifiers[0] && (
                        <span>
                          {details.modifiers[0].qualifier
                            ? details.modifiers[0].qualifier + " · "
                            : ""}
                          {details.modifiers[0].text}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p>Drops for this encounter are not known for version 1.0.</p>
            )}
          </section>
        </div>
        <a href={route}>← All encounters</a>
      </>
    );
  }
  const all = path === route;
  const campaign = path.endsWith("/campaign") || p.view === "campaign";
  const rows = data.bosses.filter((entry) => {
    const access = accessFor(entry.slug);
    return (
      (!p.group || p.group === access?.group) &&
      match(
        p.q,
        entry.name,
        access?.location,
        access?.key,
        ...(encounterLoot[entry.slug]?.pools.flatMap((pool) => pool.items) ??
          []),
        ...entry.loot,
      )
    );
  });
  const groups = [
    ...new Set(
      data.bosses.map((entry) => accessFor(entry.slug)?.group).filter(Boolean),
    ),
  ];
  return (
    <>
      <Banner
        title={all ? "Bosses" : campaign ? "Campaign Bosses" : "Endgame Bosses"}
        compact
        art="g-campaign"
        detail={
          all
            ? "Look up a boss by name, area or drop. Open a portrait for the encounter details."
            : campaign
              ? "Follow the route through six acts, find optional fights and check which rewards stay with your character."
              : "Match each encounter to its entrance, required items and possible drops."
        }
      >
        <nav className={s.tabs} aria-label="Encounter type">
          <a href={route} aria-current={all ? "page" : undefined}>
            All encounters
          </a>{" "}
          <a
            href={route + "/endgame"}
            aria-current={!campaign && !all ? "page" : undefined}
          >
            Endgame · {data.bosses.length}
          </a>
          <a
            href={route + "/campaign"}
            aria-current={campaign ? "page" : undefined}
          >
            Campaign · {campaignEncounters()?.items.length}
          </a>
        </nav>
      </Banner>
      {all && !p.q && !p.act && !p.group && !p.reward && (
        <section className={s.playbook}>
          <h2>Which fight comes next?</h2>
          <div className={s.tactics}>
            <div>
              <h3>During the campaign</h3>
              <p>
                Before leaving a zone, check the{" "}
                <a href="/database/bosses/campaign">optional encounters</a>.
                Missed a bonus? Match it to the{" "}
                <a href="/campaign/rewards">quest that grants it</a>.
              </p>
            </div>
            <div>
              <h3>When farming a drop</h3>
              <p>
                Search for the item and check the reward pool. For a repeat run,
                check the{" "}
                <a href="/database/bosses/endgame">entry requirements</a> before
                spending fragments.
              </p>
            </div>
          </div>
        </section>
      )}
      <SearchBar action={path} q={p.q} clear={path}>
        {campaign || all ? (
          <>
            <select name="act" aria-label="Act" defaultValue={p.act ?? ""}>
              <option value="">All six acts</option>
              {actNumbers.map((n) => (
                <option key={n} value={n}>
                  Act {n}
                </option>
              ))}
            </select>
            <select
              name="reward"
              aria-label="Reward"
              defaultValue={p.reward ?? ""}
            >
              <option value="">All encounters</option>
              <option value="permanent">Permanent rewards</option>
            </select>
          </>
        ) : (
          <select
            name="group"
            aria-label="Mechanic"
            defaultValue={p.group ?? ""}
          >
            <option value="">All mechanics</option>
            {groups.map((group) => (
              <option key={group}>{group}</option>
            ))}
          </select>
        )}
      </SearchBar>
      <nav className={s.tabs}>
        <a href="/campaign/rewards">Permanent rewards</a>
        <Ask
          settings={config()}
          starters={
            campaign || p.act || p.reward
              ? {
                  title: p.act ? "Act " + p.act + " bosses" : "Campaign bosses",
                  questions: [
                    p.q
                      ? "Where can I find " + p.q + " in the campaign?"
                      : "Which optional bosses give permanent bonuses" +
                        (p.act ? " in Act " + p.act : " during the campaign") +
                        "?",
                    "Which campaign bosses should I revisit for missed rewards?",
                    "How do I prepare for " +
                      (p.act ? "Act " + p.act : "campaign") +
                      " boss fights with gear I find myself?",
                    "How can I tell which campaign bosses I have already defeated?",
                  ],
                }
              : {
                  title: "Endgame bosses",
                  questions: [
                    p.q
                      ? "Where can I find " + p.q + "?"
                      : "Which endgame boss should I try first?",
                    "Which bosses need keys or fragments?",
                    "How can I tell which boss drops a specific unique?",
                    "Which defences should I check before my first pinnacle fight?",
                  ],
                }
          }
        />
      </nav>

      {campaign || p.act || p.reward ? (
        <CampaignEncounterList
          act={Number(p.act) || undefined}
          q={p.q}
          bonusOnly={p.reward === "permanent"}
        />
      ) : (
        <section id="pinnacle" className={s.dataPanel}>
          <h2>
            Endgame encounters <small>{rows.length} results</small>
          </h2>
          {!all && rows.length > 0 && (
            <div className={s.tactics}>
              {groups
                .filter((group) =>
                  rows.some((entry) => accessFor(entry.slug)?.group === group),
                )
                .map((group) => (
                  <div key={group}>
                    <h3>{group}</h3>
                    {rows
                      .filter((entry) => accessFor(entry.slug)?.group === group)
                      .map((entry) => (
                        <p key={entry.slug}>
                          <a href={"#fight-" + entry.slug}>{entry.name}</a> ·{" "}
                          {accessFor(entry.slug)?.key}
                        </p>
                      ))}
                  </div>
                ))}
            </div>
          )}
          <ul className={tiles.bosses}>
            {rows.map((entry) => {
              const access = accessFor(entry.slug);
              return (
                <li
                  id={"fight-" + entry.slug}
                  className={tiles.boss}
                  key={entry.id}
                >
                  <Preview
                    item={{
                      id: entry.id,
                      name: entry.name,
                      kind: "bosses",
                      type: "endgame",
                    }}
                    name={entry.name}
                    intro={
                      access?.location
                        ? `Face ${entry.name} in ${access.location}.`
                        : `An endgame encounter with its own reward pool.`
                    }
                    more={
                      <div>
                        {encounterLoot[entry.slug]?.pools.length
                          ? encounterLoot[entry.slug].pools.map((pool) => (
                              <div key={pool.method}>
                                <small>{pool.method}</small>
                                <br />
                                {pool.items.map((name) => (
                                  <Drop key={name} name={name} />
                                ))}
                              </div>
                            ))
                          : entry.loot.map((name) => (
                              <Drop key={name} name={name} />
                            ))}
                      </div>
                    }
                    info={
                      <>
                        <small>{access?.location}</small>
                        <span>{entry.loot.slice(0, 4).join(" · ")}</span>
                        {access && (
                          <span>
                            Entry · <EntityLink name={access.key} />
                          </span>
                        )}
                        {access?.steps.map((step) => (
                          <span key={step}>{step}</span>
                        ))}
                        {access?.fixed}
                        {encounterLoot[entry.slug]?.league}
                        {encounterLoot[entry.slug]?.pools.length
                          ? encounterLoot[entry.slug].pools.map((pool) => (
                              <span key={pool.method}>
                                {[pool.method, pool.difficulty]
                                  .filter(Boolean)
                                  .join("\n")}
                              </span>
                            ))
                          : null}
                      </>
                    }
                  >
                    <EntityArtwork id={pinnacleArtId(entry.slug)} />
                    <small>{access?.group}</small>
                    <strong>{entry.name}</strong>
                    <span className={tiles.place}>{access?.location}</span>
                    {!all && access && <em>Entry · {access.key}</em>}
                    <span className={tiles.drops}>
                      {entry.loot.slice(0, 3).join(" · ")}
                    </span>
                    <em>
                      {entry.loot.length
                        ? entry.loot.length + " rewards"
                        : "Encounter"}
                    </em>
                  </Preview>
                </li>
              );
            })}
          </ul>
          {!rows.length && (
            <p className={s.empty}>
              No endgame encounters match these filters.
            </p>
          )}
        </section>
      )}
      {all && !p.act && !p.reward && !p.group && (
        <CampaignEncounterList q={p.q} overview />
      )}
    </>
  );
}

export const notes: Record<string, string[]> = {
  "1.0.0": [
    "The campaign gains Acts 5 and 6, alongside new playable classes.",
    "Conquerors introduces faction recruitment, strongholds and a reforging system.",
    "Skill and support gems can be reshaped through the Hooded One when their gem type is eligible.",
  ],
  "1.0.0b": [
    "Conquerors fixes address recruitment and mission progression.",
    "The hotfix also changes several skill interactions and fixes client and instance crashes.",
  ],
  "1.0.0c": [
    "Atlas recruitment outposts can offer veteran and elite troops.",
    "Conquerors receives adjustments to recruiting costs and mission rewards. Three reforging currencies receive new names.",
    "The update adds endgame maps and fixes campaign and endgame issues.",
  ],
};

export function UniqueModifiers({ entry }: { entry: Entry }) {
  const detail = uniqueDetails()[cleanName(entry.name)];
  if (!detail) return null;
  const base = library().exactEntries.get(cleanName(detail.base));
  return (
    <section className={s.uniqueModifiers}>
      <p>
        Base type ·{" "}
        {base?.props.Rarity === "Base" ? (
          <a href={base.href}>{detail.base}</a>
        ) : (
          detail.base
        )}
      </p>
      <h3>Unique modifiers</h3>
      <ul>
        {detail.modifiers.map(({ text, implicit, qualifier }, index) => (
          <li key={text + index}>
            {text}
            {(implicit || qualifier) && (
              <small>
                {[implicit && "Implicit", qualifier]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function catalogGroups(entries: Entry[]) {
  const groups = new Map<string, Entry[]>();
  for (const entry of entries) {
    const key =
      entry.kind === "currency"
        ? entry.id
        : [entry.name.toLowerCase(), entry.props.Rarity].join("|");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(entry);
  }
  return [...groups.values()];
}
function variantTitle(entry: Entry, index: number) {
  const skill = String(entry.props.Grants ?? "");
  const parry: Record<string, string> = {
    ParryPlayer: "Buckler or targe",
    ParryDaggerPlayer: "Dagger",
    ParrySwordPlayer: "One-handed sword",
    ParrySwordTwoHandPlayer: "Two-handed sword",
    ParryQuarterstaffPlayer: "Quarterstaff",
  };
  if (Object.hasOwn(parry, skill)) return parry[skill];
  if (/^Melee1H/.test(skill)) return "One-handed";
  if (/^Melee2H/.test(skill)) return "Two-handed";
  if (/ShieldPlayer/.test(skill)) return "With shield";
  if (/OffHandPlayer/.test(skill)) return "Off hand";
  if (/^Melee([A-Za-z]+)\1Player/.test(skill)) return "Dual wield";
  if (/Ascendancy/.test(entry.id)) return "Ascendancy";
  return (
    "Variant " +
    (index + 1) +
    (entry.props.level ? " · Lv " + entry.props.level : "")
  );
}
function renderGroup(
  group: Entry[],
  card: (entry: Entry, label?: string) => React.ReactNode,
) {
  const first = group[0];
  if (group.length === 1) return card(first);
  return (
    <li key={first.id} className={s.variants}>
      <details>
        <summary>
          <EntityArtwork id={first.id} />
          <strong>{first.name}</strong>
          <span>{group.length} variants ▾</span>
        </summary>
        <ul>{group.map((entry, i) => card(entry, variantTitle(entry, i)))}</ul>
      </details>
    </li>
  );
}
function CatalogRow({
  entry,
  index,
  label,
}: {
  entry: Entry;
  index?: number;
  label?: string;
}) {
  const details = uniqueDetails()[cleanName(entry.name)];
  const note = itemNotes[cleanName(entry.name)];
  const money = entry.kind === "currency";
  const base = details?.base ?? note?.base;
  const verifiedBase = entry.props.Rarity === "Base";
  const defence = [
    ["armour", "Armour"],
    ["evasion", "Evasion"],
    ["energy_shield", "Energy Shield"],
  ].flatMap(([key, label]) =>
    Number(entry.props[key]) > 0 ? [label + " " + entry.props[key]] : [],
  );
  if (
    verifiedBase &&
    entry.props.physical_damage_min !== undefined &&
    entry.props.physical_damage_max !== undefined
  )
    defence.push(
      entry.props.physical_damage_min +
        "–" +
        entry.props.physical_damage_max +
        " Physical",
    );
  const firstEffect = Object.entries(extraFor(entry)?.effects ?? {})[0];
  const summary = money
    ? entry.body.split("\n")[0] ||
      (firstEffect
        ? readable(firstEffect[0]) + " · " + firstEffect[1].join(", ")
        : "")
    : (note?.effect ??
      details?.modifiers.find((line) => !line.qualifier)?.text ??
      defence.join(" · "));
  return (
    <li
      className={tiles.cell}
      data-kind={money ? "coin" : "gear"}
      data-rarity={entry.props.Rarity}
    >
      <Preview
        name={entry.name}
        item={{
          id: entry.id,
          name: entry.name,
          type: entry.type,
          kind: entry.kind,
        }}
        unique={entry.props.Rarity === "Unique" || !!details}
        gear={!money ? { base: base || entry.type } : undefined}
        intro={
          money
            ? prose(entry)
            : gearIntro(entry, base, details?.modifiers ?? [])
        }
        more={<ExtraInfo entry={entry} />}
        info={
          <>
            <small>
              {money
                ? entry.type === "SoulCore"
                  ? "Augment"
                  : readable(entry.type)
                : entry.type + " · " + entry.props.Rarity}
              {verifiedBase && Number(entry.props.level) > 0
                ? " · Lv " + entry.props.level
                : ""}
            </small>
            {details?.modifiers.length
              ? details.modifiers.map((m, i) => (
                  <span key={i}>
                    {[m.qualifier, m.text].filter(Boolean).join(" · ")}
                  </span>
                ))
              : (money && entry.body.trim()) ||
                summary ||
                base ||
                entry.props.Slot}
            {details?.league && <small>League · {details.league}</small>}
            {details?.obtained && <small>{details.obtained}</small>}
            {money && entry.props.Availability && (
              <small>
                {entry.props.Availability === "Available"
                  ? "Available in game"
                  : "Availability not independently verified"}
              </small>
            )}
            {money && entry.props.Instructions && (
              <span>{entry.props.Instructions}</span>
            )}
          </>
        }
      >
        {index != null && (
          <span aria-hidden className={tiles.number}>
            {String(index + 1).padStart(3, "0")}
          </span>
        )}
        <span className={tiles.icon}>
          <EntityArtwork id={entry.id} />
        </span>
        <strong>{entry.name}</strong>
        {label && <small>{label}</small>}
        {index == null && note && (
          <span className={s.itemHint}>{note.effect}</span>
        )}
        <small>
          {money
            ? "Stack " +
              (entry.props["Stack size"] ?? extraFor(entry)?.stack ?? "—")
            : defence.join(" · ") || base || entry.props.Slot || entry.type}
        </small>
      </Preview>
    </li>
  );
}

function GemCatalog({
  kind,
  p,
}: {
  kind: "skill-gems" | "support-gems";
  p: Filters;
}) {
  const route = "/database/" + kind;
  const skill = kind === "skill-gems";
  const all = db().list(kind);
  const concepts = [
    "Attack",
    "Spell",
    "Buff",
    "Projectile",
    "Melee",
    "Minion",
    "Fire",
    "Cold",
    "Lightning",
    "Physical",
    "Chaos",
    "Area",
    "Duration",
    "Aura",
    "Warcry",
    "Bow",
    "Crossbow",
    "Persistent",
    "Meta",
    "Curse",
    "Totem",
    "Trigger",
  ];
  const types = (entry: Entry) =>
    new Set(
      String(entry.props.Tags ?? "")
        .toLowerCase()
        .split(",")
        .map((tag) => tag.trim()),
    );
  const partner = db().byId.get(skill ? p.support : p.skill);
  const paired =
    partner?.kind === (skill ? "support-gems" : "skill-gems") ? partner : null;
  const status = (entry: Entry) => {
    if (!paired) return "";
    const checks = supportTypeCheck(
      db().buildRules,
      skill ? entry : paired,
      skill ? paired : entry,
    )?.results;
    return !checks?.length
      ? "Unknown"
      : checks.some((x) => x.status === "match")
        ? "Type match"
        : checks.every((x) => x.status === "mismatch")
          ? "Excluded"
          : "Unknown";
  };
  const rows = catalogGroups(
    all
      .filter(
        (entry) => entry.name !== "Coming Soon" && !/^DNT\b/i.test(entry.body),
      )
      .filter(
        (entry) =>
          (!paired || status(entry) === (p.check || "Type match")) &&
          (!p.category || entry.type === p.category) &&
          (!p.tag || types(entry).has(p.tag.toLowerCase())) &&
          match(p.q, entry.name, ...entry.aliases, entry.body),
      )
      .sort((a, b) => a.name.localeCompare(b.name)),
  );
  const size = catalogPageSize;
  const pageCount = Math.max(1, Math.ceil(rows.length / size));
  const page = Math.min(pageCount, Math.max(1, Number.parseInt(p.page) || 1));
  const link = (number: number) => {
    const params = new URLSearchParams({
      ...(p.q ? { q: p.q } : {}),
      ...(paired
        ? {
            [skill ? "support" : "skill"]: paired.id,
            check: p.check || "Type match",
          }
        : {}),
      ...(p.tag ? { tag: p.tag } : {}),
      ...(p.category ? { category: p.category } : {}),
    });
    if (number > 1) params.set("page", String(number));
    return route + (params.size ? "?" + params : "");
  };
  return (
    <>
      <Banner
        title={skill ? "Skill Gems" : "Support Gems"}
        compact
        art={kind}
        detail={
          skill
            ? "Find a skill by its effect, damage type or name."
            : "Browse support effects and restrictions by tag."
        }
      >
        <nav className={s.tabs} aria-label="Gem collections">
          <a
            aria-current={skill ? "page" : undefined}
            href="/database/skill-gems"
          >
            Skill gems
          </a>
          <a
            aria-current={!skill ? "page" : undefined}
            href="/database/support-gems"
          >
            Support gems
          </a>
        </nav>
      </Banner>
      {paired && (
        <p>
          Checking {paired.name} · Base skill types only. Other supports,
          variants and socket requirements can change compatibility.
        </p>
      )}
      <SearchBar action={route} q={p.q}>
        {paired && (
          <>
            <input
              type="hidden"
              name={skill ? "support" : "skill"}
              value={paired.id}
            />
            <select
              aria-label="Compatibility"
              name="check"
              defaultValue={p.check}
            >
              <option>Type match</option>
              <option>Excluded</option>
              <option>Unknown</option>
            </select>
          </>
        )}
        {skill && (
          <select
            name="category"
            aria-label="Skill category"
            defaultValue={p.category}
          >
            <option value="">All skills</option>
            <option value="active">Active skills</option>
            <option value="spirit">Spirit gems</option>
          </select>
        )}
        <select name="tag" aria-label="Game tag" defaultValue={p.tag ?? ""}>
          <option value="">All game tags</option>
          {concepts
            .filter((tag) =>
              all.some((entry) => types(entry).has(tag.toLowerCase())),
            )
            .map((tag) => (
              <option key={tag} value={tag.toLowerCase()}>
                {tag}
              </option>
            ))}
        </select>
      </SearchBar>
      <section className={s.dataPanel}>
        <h2>
          {skill ? "Skills" : "Supports"} <small>{rows.length} results</small>
        </h2>
        <ul className={tiles.grid}>
          {rows.slice((page - 1) * size, page * size).map((group, i) =>
            renderGroup(group, (entry, label) => {
              const tags = concepts.filter((tag) =>
                types(entry).has(tag.toLowerCase()),
              );
              const levels = entry.levels?.map((row) =>
                Object.fromEntries(
                  Object.entries(row).filter(([key]) => !key.includes("(raw)")),
                ),
              );
              const builds = skill
                ? library().guides.filter((g) =>
                    g.stages.some((stage) =>
                      stage.skills.some(
                        (name) => cleanName(name) === cleanName(entry.name),
                      ),
                    ),
                  )
                : [];
              const supports = skill
                ? db()
                    .linked(entry.links)
                    .filter((target) => target.kind === "support-gems")
                : [];
              return (
                <li
                  key={entry.id}
                  className={tiles.cell}
                  data-kind={skill ? "skill" : "support"}
                >
                  <Preview
                    name={entry.name}
                    intro={prose(entry)}
                    item={{
                      id: entry.id,
                      name: entry.name,
                      type: entry.type,
                      kind: entry.kind,
                    }}
                    more={
                      <>
                        {["Allowed", "Excluded"]
                          .filter((k) => entry.props[k])
                          .map((k) => (
                            <div key={k}>
                              {k} · {readable(String(entry.props[k]))}
                            </div>
                          ))}
                        <a
                          href={
                            skill
                              ? "/database/support-gems?skill=" +
                                encodeURIComponent(entry.id)
                              : "/database/skill-gems?support=" +
                                encodeURIComponent(entry.id)
                          }
                        >
                          Check {skill ? "supports" : "skills"} by skill type
                        </a>
                      </>
                    }
                    info={
                      <>
                        <small>
                          {tags.length
                            ? tags.map((tag) => (
                                <a
                                  className={tiles.tag}
                                  key={tag}
                                  rel="nofollow"
                                  href={route + "?tag=" + tag.toLowerCase()}
                                >
                                  {tag}
                                </a>
                              ))
                            : entry.type}
                        </small>
                        {entry.body
                          .trim()
                          .replace(
                            /^([A-Z][a-z]+)([A-Z]\w*) · /gm,
                            (_, start: string, end: string) =>
                              start +
                              " " +
                              end.replace(/([a-z])([A-Z])/g, "$1 $2") +
                              " · ",
                          )
                          .replace(/%\r?\n(?=(less|more)\b)/g, "% ")
                          .replace(
                            /^DS([A-Z]\w*) · /gm,
                            (_, label: string) =>
                              label.replace(/([a-z])([A-Z])/g, "$1 $2") + " · ",
                          )}
                        {levels?.some((row) => Object.keys(row).length > 1) && (
                          <Levels rows={levels} />
                        )}
                        {builds.map((g) => (
                          <a
                            key={g.source}
                            href={"/builds/guides/" + guideSlug(g.source)}
                          >
                            Build · {g.title} ↗
                          </a>
                        ))}
                        {supports.length > 0 && (
                          <span>
                            Suggested supports{"\n"}
                            {supports.map((gem) => gem.name).join(" · ")}
                          </span>
                        )}
                      </>
                    }
                  >
                    <span className={tiles.number} aria-hidden>
                      {String((page - 1) * size + i + 1).padStart(3, "0")}
                    </span>
                    <span className={tiles.icon}>
                      <EntityArtwork id={entry.id} />
                    </span>
                    <strong>{entry.name}</strong>
                    {label && <small>{label}</small>}
                  </Preview>
                </li>
              );
            }),
          )}
        </ul>
        {!rows.length && (
          <p className={s.empty}>No gems match the current filters.</p>
        )}
      </section>
      {pageCount > 1 && (
        <nav className={s.pagination} aria-label="Gem pages">
          {page > 1 && (
            <a
              rel={
                Object.keys(p).some((k) => k !== "page" && p[k])
                  ? "nofollow"
                  : undefined
              }
              href={link(page - 1)}
            >
              ← Previous
            </a>
          )}
          <span>
            Page {page} of {pageCount}
          </span>
          {page < pageCount && (
            <a
              rel={
                Object.keys(p).some((k) => k !== "page" && p[k])
                  ? "nofollow"
                  : undefined
              }
              href={link(page + 1)}
            >
              Next →
            </a>
          )}
        </nav>
      )}
    </>
  );
}
const special: Record<string, [string, string, (e: Entry) => boolean]> = {
  "/database/essences": [
    "Essences",
    "Compare essence tiers and check guaranteed modifiers by equipment slot.",
    (e) => /Essence/.test(e.id) && /\bEssence\b/.test(e.name),
  ],
  "/database/omens": [
    "Omens",
    "Check what triggers each omen and how it changes your next action.",
    (e) => e.type === "Omen",
  ],
  "/database/augments": [
    "Runes & Augments",
    "Check socket restrictions and compare effects on different equipment slots.",
    (e) => e.type === "SoulCore",
  ],
};
function MaterialList({ path, p }: { path: string; p: Filters }) {
  const view =
    path === "/database/augments" && ["forge", "catalysts"].includes(p.view)
      ? p.view
      : "";
  const [label, detail, test] = special[path],
    all = db().list("currency").filter(test);
  const slots = [
    ...new Set(all.flatMap((e) => Object.keys(extraFor(e)?.effects ?? {}))),
  ].sort();
  const rows = all.filter(
    (e) =>
      (!p.slot || Object.hasOwn(extraFor(e)?.effects ?? {}, p.slot)) &&
      (!p.q ||
        match(
          p.q,
          e.name,
          e.body,
          ...e.aliases,
          ...Object.values(extraFor(e)?.effects ?? {}).flat(),
        )),
  );
  const groups = Map.groupBy(rows, (e) =>
    path.endsWith("essences")
      ? e.name.replace(/^(Lesser|Greater|Perfect) /, "")
      : path.endsWith("omens")
        ? "Omens"
        : e.name.includes("Rune")
          ? "Runes"
          : e.name.includes("Soul Core")
            ? "Soul Cores"
            : "Other augments",
  );
  return (
    <>
      <Banner title={label} compact detail={detail}>
        <nav className={s.tabs}>
          <a href="/database/currency">Currency</a>
          {Object.entries(special).map(([url, [t]]) => (
            <a
              key={url}
              href={url}
              aria-current={!view && url === path ? "page" : undefined}
            >
              {t}
            </a>
          ))}
          <a
            aria-current={view === "forge" ? "page" : undefined}
            href="/database/augments?view=forge"
          >
            Runeforging
          </a>
          <a
            aria-current={view === "catalysts" ? "page" : undefined}
            href="/database/augments?view=catalysts"
          >
            Catalysts
          </a>
        </nav>
      </Banner>
      {view ? (
        <Forge
          catalog={forging}
          query={p.q}
          view={view}
          catalysts={db()
            .list("currency")
            .filter((e) => / Catalyst$/.test(e.name))
            .map(({ name, body }) => ({ name, body }))}
          icons={forgeIcons()}
        />
      ) : (
        <>
          <SearchBar action={path} q={p.q}>
            {slots.length > 0 && (
              <select
                defaultValue={p.slot}
                name="slot"
                aria-label="Equipment slot"
              >
                <option value="">All slots</option>
                {slots.map((k) => (
                  <option value={k} key={k}>
                    {readable(k)}
                  </option>
                ))}
              </select>
            )}
          </SearchBar>
          <p>
            {rows.length} results · Game data {db().version} · Checked{" "}
            {db().checked.slice(0, 10)}
          </p>
          {[...groups].map(([group, list]) => (
            <section key={group}>
              <h2>{group}</h2>
              <ul className={tiles.grid}>
                {list.map((e) => (
                  <CatalogRow key={e.id} entry={e} />
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </>
  );
}
function forgeIcons() {
  const icons: Record<string, string> = {};
  const aliases = new Map<string, string[]>();
  for (const r of forging.recipes) {
    const base = r.output.replace(/^(Runeforged|Runemastered) /, "");
    const source = r.output.startsWith("Runemastered ")
      ? "Runeforged " + base
      : base;
    const unique = r.input.endsWith(" " + source)
      ? r.input.slice(0, -source.length).trim()
      : "";
    aliases.set(r.input, [unique, source, base].filter(Boolean));
    aliases.set(r.output, [base]);
  }
  const names = new Set(
    forging.recipes.flatMap((r) => [
      r.input,
      r.output,
      ...(aliases.get(r.input) ?? []),
      ...r.needs.map((n) => String(n[0])),
    ]),
  );
  for (const e of [...db().list("items"), ...db().list("currency")]) {
    if (!names.has(e.name) && !e.name.endsWith(" Catalyst")) continue;
    const src = entityImage(e.id)?.src;
    if (src) icons[e.name] = src;
  }
  for (const [name, candidates] of aliases) {
    const fallback = candidates.find((key) => icons[key]);
    if (!icons[name] && fallback) icons[name] = icons[fallback];
  }
  return icons;
}
function CurrencyStatus({ query }: { query: string }) {
  const q = query.trim().toLowerCase();
  const hidden = unavailableCurrency.filter((row) =>
    row.name.toLowerCase().includes(q),
  );
  if (!hidden.length) return null;
  return (
    <details className={s.panel} open={q ? true : undefined}>
      <summary>Unavailable in PoE 2 · {hidden.length}</summary>
      <p>
        These entries appear in the game files. They are excluded from crafting
        and market listings. Select a name to check its acquisition status.
      </p>
      <ul>
        {hidden.map((row) => (
          <li key={row.id}>
            <a href={row.source}>{row.name}</a> · Unavailable
          </li>
        ))}
      </ul>
    </details>
  );
}
function ItemCatalog({
  kind,
  p,
  uniqueOnly = false,
}: {
  uniqueOnly?: boolean;
  kind: "items" | "currency";
  p: Filters;
}) {
  const a = db();
  const money = kind === "currency";
  if (!money && !uniqueOnly && p.view === "rankings") {
    const tools = a.playerTools;
    return (
      <>
        <Banner
          title="Base Rankings"
          compact
          art="g-equipment"
          detail="Compare item bases by defence, physical DPS and required level."
        >
          <nav className={s.tabs} aria-label="Item collections">
            <a href="/database/items">Items</a>
            <a href="/database/items?view=rankings" aria-current="page">
              Base Rankings
            </a>
            <a href="/database/unique-items">Unique Items</a>
            <a href="/database/currency">Currency</a>
          </nav>
        </Banner>
        {tools ? (
          <Rankings
            bases={tools.bases.map((b) => ({
              ...b,
              image: entityImage(b.id)?.src,
            }))}
            pools={tools.pools}
            mods={tools.mods}
          />
        ) : (
          <p role="status">
            Base rankings unavailable.{" "}
            <a href="/database/items">Browse items</a>
          </p>
        )}
      </>
    );
  }
  const href = uniqueOnly ? "/database/unique-items" : "/database/" + kind;
  const rarity = uniqueOnly
    ? "Unique"
    : p.rarity === "Unique"
      ? "Unique"
      : p.q?.trim() && !p.rarity
        ? null
        : "Base";
  const slots = new Set(
    money
      ? []
      : a
          .list(kind)
          .filter((x) => !rarity || x.props.Rarity === rarity)
          .map((x) => x.type),
  );
  const unique = uniqueDetails();
  const results = a.query(
    kind,
    { ...p, page: "1" },
    (entry, query) => {
      const detail = unique[cleanName(entry.name)];
      return Boolean(
        !money &&
        detail &&
        match(
          query,
          detail.base,
          detail.obtained,
          ...detail.modifiers.map((mod) => mod.text),
        ),
      );
    },
    Number.MAX_SAFE_INTEGER,
    (entry) =>
      (money || !rarity || entry.props.Rarity === rarity) &&
      (!p.group ||
        (money
          ? Object.hasOwn(materials, p.group) &&
            materials[p.group].test(entry.name + " " + entry.type)
          : Object.hasOwn(groups, p.group) &&
            groups[p.group].includes(entry.type))),
  );
  const grouped = catalogGroups(results.items);
  const pageCount = Math.ceil(grouped.length / catalogPageSize);
  const page = Math.min(pageCount || 1, Math.max(1, parseInt(p.page) || 1));
  const data = {
    facets: results.facets,
    total: grouped.length,
    page,
    items: grouped.slice((page - 1) * catalogPageSize, page * catalogPageSize),
  };
  const link = (page: number) => {
    const query = new URLSearchParams(
      Object.entries(p).filter(([key, value]) => key !== "page" && value),
    );
    if (page > 1) query.set("page", String(page));
    return href + (query.size ? "?" + query.toString() : "");
  };
  const featured =
    (uniqueOnly || money) &&
    !p.group &&
    !p.q &&
    !p.slot &&
    !p.rarity &&
    !p.type &&
    !p.level &&
    !p.sort &&
    data.page === 1
      ? (money
          ? [
              "Divine Orb",
              "Exalted Orb",
              "Regal Orb",
              "Vaal Orb",
              "Chaos Orb",
              "Orb of Chance",
              "Orb of Alchemy",
              "Mirror of Kalandra",
            ]
          : [
              "Hand of Wisdom and Action",
              "Prism of Belief",
              "Goldrim",
              "Astramentis",
              "Bramblejack",
              "Kaom's Heart",
              "Headhunter",
              "The Adorned",
            ]
        ).flatMap((name) => {
          const entry = library().exactEntries.get(cleanName(name));
          return entry?.kind === kind ? [entry] : [];
        })
      : [];
  return (
    <>
      <Banner
        title={money ? "Currency" : uniqueOnly ? "Unique Items" : "Items"}
        compact
        art={money ? "g-currency" : "g-equipment"}
        detail={
          money
            ? "Hover or tap a currency to see its effect and instructions."
            : uniqueOnly
              ? "Compare unique modifiers and see where to find each item."
              : "Compare equipment bases by slot and level. Search by name to include unique items."
        }
      >
        <nav className={s.tabs} aria-label="Item collections">
          <a
            aria-current={!money && !uniqueOnly ? "page" : undefined}
            href="/database/items"
          >
            Items
          </a>
          <a href="/database/items?view=rankings">Base Rankings</a>
          <a
            href="/database/unique-items"
            aria-current={uniqueOnly ? "page" : undefined}
          >
            Unique Items
          </a>
          {money &&
            Object.entries(special).map(([url, [t]]) => (
              <a key={url} href={url}>
                {t}
              </a>
            ))}
          <a
            aria-current={money ? "page" : undefined}
            href="/database/currency"
          >
            Currency
          </a>
        </nav>
      </Banner>
      <SearchBar action={href} q={p.q}>
        <select name="group" aria-label="Collection" defaultValue={p.group}>
          <option value="">All collections</option>
          {Object.keys(money ? materials : groups)
            .filter((k) =>
              !money
                ? groups[k].some((slot) => slots.has(slot))
                : a
                    .list(kind)
                    .some((x) => materials[k].test(x.name + " " + x.type)),
            )
            .map((k) => (
              <option key={k}>{k}</option>
            ))}
        </select>
        {money && data.facets.type && (
          <select
            name="type"
            aria-label="Currency type"
            defaultValue={p.type ?? ""}
          >
            <option value="">All currency types</option>
            {data.facets.type.toSorted().map((type) => (
              <option key={type} value={type}>
                {readable(type)}
              </option>
            ))}
          </select>
        )}
        {!money &&
          (!uniqueOnly && p.q?.trim() ? ["slot", "rarity"] : ["slot"]).map(
            (facet) => (
              <select
                name={facet}
                key={facet}
                defaultValue={p[facet] ?? ""}
                aria-label={facet}
              >
                <option value="">
                  All {facet === "slot" ? "slots" : "rarities"}
                </option>
                {(facet === "slot" ? [...slots] : (data.facets[facet] ?? []))
                  .toSorted()
                  .map((value) => (
                    <option key={value}>{value}</option>
                  ))}
              </select>
            ),
          )}
        {!money && (
          <input
            type="number"
            min="1"
            max="100"
            name="level"
            aria-label="Maximum required level"
            placeholder="Max level"
            defaultValue={p.level}
          />
        )}
        <select name="sort" aria-label="Sort order" defaultValue={p.sort ?? ""}>
          <option value="">Default order</option>
          <option value="name">Name A–Z</option>
          {!money && <option value="level">Required level</option>}
        </select>
      </SearchBar>

      {money && <CurrencyStatus query={p.q ?? ""} />}
      {featured.length > 0 && (
        <section>
          <h2>{money ? "Common crafting currency" : "Featured uniques"}</h2>
          <ul className={tiles.grid}>
            {featured.map((entry) => (
              <CatalogRow key={entry.id} entry={entry} />
            ))}
          </ul>
        </section>
      )}
      <h2>
        Browse {data.total.toLocaleString("en")}{" "}
        {money
          ? "currencies"
          : uniqueOnly
            ? "unique items"
            : "equipment entries"}
      </h2>
      <ul className={tiles.grid}>
        {data.items.map((group, i) =>
          renderGroup(group, (entry, label) => (
            <CatalogRow
              label={label}
              index={(data.page - 1) * catalogPageSize + i}
              key={entry.id}
              entry={entry}
            />
          )),
        )}
      </ul>
      {!data.items.length && (
        <p className={s.empty}>
          {money &&
          unavailableCurrency.some(
            (c) => c.name.toLowerCase() === p.q?.trim().toLowerCase(),
          )
            ? "This currency is unavailable in PoE 2. See the acquisition notes above."
            : "No entries on this page. Adjust the filters or go back to the first page."}
        </p>
      )}
      {pageCount > 1 && (
        <nav className={s.pagination} aria-label="Catalog pages">
          {data.page > 1 && (
            <a
              rel={
                Object.keys(p).some((k) => k !== "page" && p[k])
                  ? "nofollow"
                  : undefined
              }
              href={link(data.page - 1)}
            >
              <ChevronLeft aria-hidden="true" size={16} /> Previous
            </a>
          )}
          <span>
            Page {data.page} of {pageCount}
          </span>
          {data.page < pageCount && (
            <a
              rel={
                Object.keys(p).some((k) => k !== "page" && p[k])
                  ? "nofollow"
                  : undefined
              }
              href={link(data.page + 1)}
            >
              Next <ChevronRight aria-hidden="true" size={16} />
            </a>
          )}
        </nav>
      )}
    </>
  );
}

export function itemLibraryDetails(entry: Entry) {
  const key = cleanName(entry.name);
  const endgame = endgameData();
  const bosses = library().bosses;
  const acquisitions =
    entry.props.Rarity === "Unique"
      ? bosses.flatMap((boss) => {
          const review = encounterLoot[boss.slug];
          return (
            review?.pools
              .filter((pool) =>
                pool.items.some((name) => cleanName(name) === key),
              )
              .map((pool) => ({
                ...pool,
                boss: boss.name,
                slug: boss.slug,
                league: pool.league ?? review.league,
                sources: pool.source ? [pool.source] : review.sources,
              })) ?? []
          );
        })
      : [];
  return {
    note: itemNotes[key],
    unique: uniqueDetails()[key],
    acquisitions,
    encounters: bosses.filter(
      (boss) =>
        !encounterLoot[boss.slug] &&
        boss.loot.some((name) => cleanName(name) === key),
    ),
    dropTable:
      endgame?.drops.filter(
        (drop) =>
          drop.id === entry.id &&
          (!drop.encounter || !encounterLoot[drop.encounter]),
      ) ?? [],
    baseDropLevel: endgame?.bases[entry.id]?.dropLevel,
    baseSource: endgame?.baseSource,
  };
}

export function Library({ path, p }: { path: string; p: Filters }) {
  const guide = path.startsWith("/builds/guides/")
    ? library().guides.find((entry) =>
        path.endsWith("/" + guideSlug(entry.source)),
      )
    : undefined;
  return (
    <div className={s.library}>
      {Object.hasOwn(special, path) ? (
        <MaterialList path={path} p={p} />
      ) : guide ? (
        <BuildGuide guide={guide} />
      ) : path === "/builds" ? (
        <BuildFinder p={p} />
      ) : path.startsWith("/campaign") ? (
        <Campaign path={path} p={p} />
      ) : path.startsWith("/database/bosses") ? (
        <Bosses path={path} p={p} />
      ) : path === "/guides" ? (
        <GuideIndex />
      ) : path === "/database/skill-gems" ||
        path === "/database/support-gems" ? (
        <GemCatalog
          kind={path.endsWith("skill-gems") ? "skill-gems" : "support-gems"}
          p={p}
        />
      ) : path.startsWith("/updates") ? (
        <Timeline notes={notes} selected={p.patch} />
      ) : (
        <ItemCatalog
          uniqueOnly={path === "/database/unique-items"}
          kind={path.endsWith("currency") ? "currency" : "items"}
          p={p}
        />
      )}
    </div>
  );
}

const guideTopics = [
  {
    name: "Campaign Walkthrough",
    href: "/campaign",
    art: "g-campaign",
    detail: "Quests, bosses and waypoints by act",
  },
  {
    name: "Permanent Campaign Rewards",
    href: "/campaign/rewards",
    art: "g-equipment",
    detail: "Passive points and lasting character bonuses",
  },
];

function Destinations() {
  return (
    <div className={s.destinations}>
      {guideTopics.map(({ name, href, detail }, i) => (
        <a
          key={href}
          href={href}
          style={{
            backgroundImage:
              "linear-gradient(transparent,#060709 90%),url(/images/" +
              ["forest", "forge", "classes", "eclipse"][i] +
              ".webp)",
          }}
        >
          <strong>{name}</strong>
          <small>{detail}</small>
        </a>
      ))}
    </div>
  );
}
function OpeningSkills({ guide }: { guide: Guide }) {
  return (
    <span className={s.opening}>
      {guide.stages[0]?.skills.slice(0, 4).map((name, i) => {
        const gem = findLibraryEntry(name, "skill-gems");
        return gem ? <EntityArtwork key={i} id={gem.id} /> : null;
      })}
    </span>
  );
}
export function Directory({ expanded = false }: { expanded?: boolean }) {
  const baseSlots = new Set(
    db()
      .list("items")
      .filter((x) => x.props.Rarity === "Base")
      .map((x) => x.type),
  );
  return (
    <div className={s.directory}>
      {Object.entries({
        ...(expanded
          ? {
              "One-handed": [
                "Claw",
                "Dagger",
                "Wand",
                "One Hand Sword",
                "One Hand Axe",
                "One Hand Mace",
                "Flail",
                "Sceptre",
              ],
              "Two-handed": [
                "Bow",
                "Crossbow",
                "Two Hand Sword",
                "Two Hand Axe",
                "Two Hand Mace",
                "Spear",
                "Staff",
                "Warstaff",
              ],
              "Off-hand": [
                "Focus",
                "Focii",
                "TowerShield",
                "Targe",
                "CrestShield",
                "Buckler",
              ],
              "Other weapons": ["Mace", "Sword", "Talisman"],
              Flasks: ["LifeFlask", "ManaFlask"],
            }
          : {
              Weapons: [
                "Bow",
                "Crossbow",
                "Mace",
                "Spear",
                "Sword",
                "Wand",
                "Staff",
              ],
            }),
        Armour: [
          "Helmet",
          "Body Armour",
          "Gloves",
          "Boots",
          "Shield",
          "Quiver",
        ],
        Accessories: ["Ring", "Amulet", "Belt", "Jewel", "Charm", "Flask"],
      }).map(([label, list]) => (
        <div key={label}>
          <strong>{label}</strong>
          {list.map((t) => (
            <a
              key={t}
              rel="nofollow"
              href={
                (baseSlots.has(t)
                  ? "/database/items"
                  : "/database/unique-items") +
                "?slot=" +
                encodeURIComponent(t)
              }
            >
              {t.replace(/([a-z])([A-Z])/g, "$1 $2")}
            </a>
          ))}
        </div>
      ))}
    </div>
  );
}
export function LibraryFront() {
  const data = library();
  const featured = [
    "Earthshatter Warbringer",
    "Lightning Arrow Deadeye",
    "Skeletal Sniper Infernalist",
    "Ember Fusillade Stormweaver",
  ].flatMap((title) => data.guides.find((g) => g.title === title) ?? []);
  const items = [
    "Divine Orb",
    "Headhunter",
    "Chaos Orb",
    "Kaom's Heart",
    "Exalted Orb",
    "Astramentis",
    "Mirror of Kalandra",
    "The Adorned",
  ].flatMap((name) => findLibraryEntry(name) ?? []);
  return (
    <div className={s.library}>
      <div className={s.sectionTitle}>
        <h2>Game Database</h2>
        <a href="/database">Browse database ↗</a>
      </div>
      <nav className={s.tabs} aria-label="Database collections">
        {[
          "items",
          "currency",
          "skill-gems",
          "support-gems",
          "bosses",
          "modifiers",
        ].map((k, i) => (
          <a key={k} href={"/database/" + k}>
            {
              [
                "Equipment",
                "Currency",
                "Skill Gems",
                "Support Gems",
                "Bosses",
                "Modifiers",
              ][i]
            }
          </a>
        ))}
        <a href="/skill-tree">Passives</a>
      </nav>
      <ul className={tiles.grid}>
        {items.map((entry) => (
          <CatalogRow key={entry.id} entry={entry} />
        ))}
      </ul>
      <Directory />
      <div className={s.sectionTitle}>
        <h2>Choose Your Class</h2>
        <a href="/classes">Class guides ↗</a>
      </div>
      <nav className={s.classRail}>
        {db()
          .list("classes")
          .map((entry) => (
            <a key={entry.id} href={publicHref(entry.href, entry.name)}>
              <ClassPicture entry={entry} />
              <span>{entry.name}</span>
            </a>
          ))}
      </nav>
      <div className={s.sectionTitle}>
        <h2>Featured Builds</h2>
        <a href="/builds">All {data.guides.length} builds ↗</a>
      </div>
      <div className={s.featuredBuilds}>
        {featured.slice(0, 3).map((guide) => {
          const { cls } = buildGuideIdentity(guide);
          return (
            <a
              key={guide.source}
              href={"/builds/guides/" + guideSlug(guide.source)}
            >
              <ClassPicture entry={cls} />
              <div>
                <small>{cls?.name}</small>
                <strong>{guide.title}</strong>
                <small>
                  {guide.stages[0].stage} → {guide.stages.at(-1)?.stage}
                </small>
                <OpeningSkills guide={guide} />
              </div>
            </a>
          );
        })}
      </div>
      {featured.slice(3).map((g) => (
        <a key={g.source} href={"/builds/guides/" + guideSlug(g.source)}>
          {g.title} ↗
        </a>
      ))}
      <div className={s.sectionTitle}>
        <h2>Field Guides</h2>
        <a href="/guides">All guides ↗</a>
      </div>
      <GuideCards />
      <h2>Explore Wraeclast</h2>
      <Destinations />
    </div>
  );
}
