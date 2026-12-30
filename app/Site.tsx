import { pageMetadataParams } from "./catalog-routing";
import { PlayerRoutes } from "./PlayerRoutes";
import {GlobalSearch} from "./GlobalSearch"
import { ClassHelp, TreeHelp, DatabaseHelp } from "./PlayerNotes";
import { BuildAdvice } from "./BuildAdvice";
import { mergedBuild } from "../seo/build-paths.js";
import { archive, formatPatchDate } from "./Timeline";
import { notes } from "./Library";
import { TextPage } from "./legal/TextPage";
import { legal, metadataFor, tdk } from "../seo/tdk";
import { Workbench, Hub } from "./Workbench";
import { additions } from "./directory";
import { PlayerTools } from "./player-tools/PlayerTools";
import { playerTools } from "./player-tools/menu";
import tiles from "./catalog.module.css";
import { catalogPageSize } from "./catalog-links";
import { GuideArticle } from "./GuideArticle";
import { fieldGuides } from "./field-guides";
import { ClassGuide } from "./ClassGuide";
import { publicHref } from "./catalog-links";
import { Preview } from "./Preview";
import { classPortraitKey } from "./class-portraits";
import { Suspense } from "react";
import { connection } from "next/server";
import { AccountLink } from "./auth/AccountLink";
import { BillingPage } from "./BillingPages";
import {
  Library,
  LibraryFront,
  UniqueModifiers,
  itemLibraryDetails,
} from "./Library";
import { classQuestions, buildQuestions } from "./chat-starters";
import { buildGuideIdentity, library, libraryTitle } from "./library-data";
import { dailyLimit, monthlyPlan } from "./billing/plan";
import { Support, History } from "./Rules";
import { EstimateAge } from "./EstimateAge";
import { recentCurrencyRows, equipmentEstimates } from "./market-data";
import { EntityArtwork, Scene } from "./EntityArtwork";
import {
  db,
  config,
  categories,
  names,
  route,
  big,
  type Entry,
  site,
} from "./db";
import { Chat, Ask, AssistantLink } from "./Chat";
import { SearchBox, Compare, Star, Levels, Recent } from "./Controls";
import { Tree } from "./Tree";
import {
  Swords,
  ShieldHalf,
  Network,
  Anvil,
  BookOpen,
  Compass,
  Crown,
  Menu,
  ChevronDown,
  Sparkles,
  ChevronRight,
  ArrowUpRight,
} from "lucide-react";
import s from "./site.module.css";
import navStyles from "./navigation.module.css";
import { NavigationMenus } from "./NavigationMenus";

function bg(key: string) {
  return { backgroundImage: "url(/images/" + key + ".webp)" };
}
function Brand() {
  return (
    <a className={s.brand} href="/">
      <i />
      Path of Exile 2
    </a>
  );
}
const databaseLinks = [
  ["Essences","/database/essences"],["Omens","/database/omens"],["Runes & Augments","/database/augments"],
  ...categories.flatMap((k) =>
    k === "items"
      ? [
          [names[k], route(k)],
          ["Unique Items", "/database/unique-items"],
        ]
      : [[names[k], route(k)]],
  ),
];
const guideLinks = [
  ...fieldGuides.map((g) => [
    g.label === "Campaign" ? "Campaign rewards" : g.label === "Crafting" ? "Craft or buy?" : "Atlas & Waystones",
    "/guides/" + g.slug,
  ]),
];
const toolLinks = playerTools.map(({title, href}) => [title, href]);
const mainLinks = [
  ["Home", "/"],
  ["Builds", "/builds"],
  ["Classes", "/classes"],
  ["Skill Tree", "/skill-tree"],
  ["Market", "/market"],
];
export function AppHeader({ path,publicOnly=false }: { path: string;publicOnly?:boolean }) {
  function menuLink([label, href]: string[]) {
    return (
      <a
        key={href}
        href={href}
        aria-current={path === href ? "page" : undefined}
      >
        {label}
      </a>
    );
  }
  function group(label: string, items: string[][], compact = false) {
    const href = "/" + label.toLowerCase();
    return (
      <div
        className={compact ? navStyles.group + " " + navStyles.quickTools : navStyles.group}
        data-current={root === href || undefined}
      >
        <a href={href} aria-current={path === href ? "page" : undefined}>
          {label}
          <ChevronDown size={14} aria-hidden="true" />
        </a>
        <div className={navStyles.dropdown}>{items.map(menuLink)}</div>
      </div>
    );
  }
  const root = toolLinks.some(([, href]) => href === path)
    ? "/tools"
    : "/" + path.split("/")[1];
  return (
    <header className={s.header + " " + navStyles.header}>
      <NavigationMenus>
        <Brand />
        <nav className={navStyles.desktop} aria-label="Main navigation">
          {mainLinks.map(([label, href]) => (
            <a
              key={href}
              href={href}
              aria-current={path === href ? "page" : undefined}
              data-current={root === href || undefined}
            >
              {label}
            </a>
          ))}
          {group("Tools", toolLinks)}
          <a
            href="/campaign"
            aria-current={path === "/campaign" ? "page" : undefined}
            data-current={root === "/campaign" || undefined}
          >
            Campaign
          </a>
          {group("Database", databaseLinks)}
          {group("Guides", guideLinks)}
          <a
            href="/updates"
            aria-current={path === "/updates" ? "page" : undefined}
            data-current={root === "/updates" || undefined}
          >
            Updates
          </a>
        </nav>
        <div className={navStyles.actions}>
          {group("Tools", toolLinks, true)}
          <GlobalSearch className={navStyles.search}/>
          <a
            className={navStyles.assistant}
            data-open-assistant=""
            href={path==="/agent" ? "#assistant" : "/#assistant"}
            aria-label="Ask AI"
          >
            <Sparkles size={16} aria-hidden="true" />
            <span>Ask AI</span>
          </a>
          <Suspense
            fallback={
              <a className={s.accountLink} href="/account">
                Sign in
              </a>
            }
          >
            {publicOnly?<a className={s.accountLink} href="/account">Sign in</a>:<AccountLink className={s.accountLink} />}
          </Suspense>
          <details className={navStyles.mobile}>
            <summary aria-label="Main menu">
              <Menu size={22} aria-hidden="true" />
            </summary>
            <div className={navStyles.mobilePanel}>
              <nav aria-label="Mobile navigation">
                <div className={navStyles.mobileLinks}>
                  {[...mainLinks, ["Campaign", "/campaign"], ["Updates", "/updates"]].map(menuLink)}
                </div>
                <div className={navStyles.mobileSection}>
                  <strong>
                    <a href="/tools">Tools</a>
                  </strong>
                  <div className={navStyles.mobileLinks}>{toolLinks.map(menuLink)}</div>
                </div>
                <div className={navStyles.mobileSection}>
                  <strong>
                    <a href="/database">Database</a>
                  </strong>
                  <div className={navStyles.mobileLinks}>
                    {databaseLinks.map(menuLink)}
                  </div>
                </div>

                <div className={navStyles.mobileSection}>
                  <strong>
                    <a href="/guides">Guides</a>
                  </strong>
                  <div className={navStyles.mobileLinks}>
                    {guideLinks.map(menuLink)}
                  </div>
                </div>
              </nav>
            </div>
          </details>
        </div>
      </NavigationMenus>
    </header>
  );
}
function CopyrightYear() {
  return new Date().getUTCFullYear();
}

function AppFooter() {
  return (
    <footer className={s.footer}>
      <div className="container">
        <Brand />
        <a href="/pricing">Pricing</a>
        <a href="mailto:support@pathofexile2.tools">support@pathofexile2.tools</a>
        <nav aria-label="Legal" className={s.flex}>
          <strong>Legal</strong>
          <a href="/refunds">Cancellation &amp; Refunds</a>
          {Object.entries(legal).map(([href, name]) => (
            <a href={href} key={href}>
              {name}
            </a>
          ))}
        </nav>
        <small>
          Copyright ©{" "}
          <Suspense fallback={null}>
            <CopyrightYear />
          </Suspense>{" "}
          pathofexile2.tools. All rights reserved.
          <br />
          Independent Path of Exile 2 fan site. Not affiliated with or endorsed
          by Grinding Gear Games.
        </small>
      </div>
    </footer>
  );
}
function Heading({ title, k }: { title: string; k?: string }) {
  return (
    <div className={s.heading}>
      <h2>{title}</h2>
      {k && (
        <a href={route(k)}>
          View all <ArrowUpRight size={16} />
        </a>
      )}
    </div>
  );
}
function Rows({ rows, compact = false }: { rows: Entry[]; compact?: boolean }) {
  return (
    <div className={compact ? tiles.mods : undefined}>
      {rows.map((e) => (
        <div
          className={compact ? tiles.mod : s.row}
          key={e.id}
          data-affix={e.type}
        >
          {e.kind === "modifiers" ? (
            <Preview intro={`A crafting ${e.type.toLowerCase()} that can appear on compatible equipment.`}
              name={e.name.split(" · ")[0]}
              className={s.modPreview}
              info={
                <>
                  <small>
                    {[e.type, e.props.Domain, e.props.Group]
                      .filter(Boolean)
                      .join(" · ")
                      .replace(/([a-z])([A-Z])/g, "$1 $2")}
                  </small>
                  {e.props["Required level (export)"] != null && (
                    <span>
                      Required level {e.props["Required level (export)"]}
                    </span>
                  )}
                  {compact && e.name.includes(" · ") && (
                    <small>
                      {e.name
                        .split(" · ")
                        .slice(1)
                        .join(" · ")
                        .replace(/([a-z])([A-Z])/g, "$1 $2")}
                    </small>
                  )}
                  {e.body
                    .split("\n")
                    .filter((line) => !line.includes("(raw)"))
                    .join("\n")}
                  <a
                    href={
                      "/database/modifiers?q=" +
                      encodeURIComponent(e.name.split(" · ")[0])
                    }
                  >
                    Check equipment ↗
                  </a>
                </>
              }
            >
              {compact ? (
                <>
                  <small>
                    {e.type} · Lv {e.props["Required level (export)"] ?? "—"}
                  </small>
                  <strong>{e.name.split(" · ")[0]}</strong>
                  <span>
                    {String(e.props.Group ?? "").replace(
                      /([a-z])([A-Z])/g,
                      "$1 $2",
                    )}
                  </span>
                </>
              ) : (
                <>
                  <strong>{e.name.split(" · ")[0]}</strong>
                  <small>
                    {e.type} · {e.props.Group}
                  </small>
                </>
              )}
            </Preview>
          ) : (
            <a rel={publicHref(e.href, e.name).includes("?") ? "nofollow" : undefined} href={publicHref(e.href, e.name)}>
              <EntityArtwork id={e.id} />
              <span>
                <strong>{e.name}</strong>
                <small>
                  {e.props.Ascendancy ||
                    e.props.Published ||
                    String(e.props.Tags ?? "")
                      .split(",")
                      .map((tag) => tag.trim())
                      .filter((tag) => tag && !/^grants_|^internal_/i.test(tag))
                      .map((tag) => tag.replaceAll("_", " "))
                      .join(" · ") ||
                    e.type}
                </small>
              </span>
              {e.kind === "builds" && <small>{e.type} · Flexible</small>}
              <ChevronRight size={17} />
            </a>
          )}
          {e.kind === "builds" && <Star id={e.id} />}
        </div>
      ))}
    </div>
  );
}
function Home() {
  const settings = config();
  const faq = [
    [
      "Can I use the AI assistant as a guest?",
      "You can browse the database and plan your passive tree as a guest. Sign in to ask the AI assistant." +
        (settings.ai ? "" : " AI generation is currently offline."),
    ],
    [
      "Can I ask about a game screenshot?",
      settings.vision
        ? "Use + to attach one PNG, JPEG or WebP up to 4 MB. Ask about it alongside your recent conversation. The assistant can check game data and search the web. Open the preview and choose Extract stats only to read gear values without analysis. Crop out personal details first."
        : "Image uploads are disabled. Paste your item stats into the chat instead.",
    ],
    [
      "Which class should I start with?",
      "Pick a skill you like first. Compare the classes that use it, then open a leveling build to see what you can equip in Act 1.",
    ],
    [
      "How do I know if a support works with my skill?",
      "Check the support’s restrictions against the skill tags. A shared damage type alone does not guarantee a match.",
    ],
    [
      "Can I plan two weapon sets?",
      "Yes. On the passive tree, allocate shared points first, then choose each weapon set to plan its own route. Export the plan to keep a copy.",
    ],
    [
      "How should I check an upgrade?",
      "Compare both items with your current resistances and attribute requirements in mind. Double-check the in-game values before trading, especially after a patch.",
    ],
    [
      "When do free questions reset?",
      `Free accounts get ${dailyLimit} questions each day, resetting at 00:00 UTC.`,
    ],
    [
      "How can I manage a subscription?",
      "Open Billing in your account to review your subscription and payment history.",
    ],
    [
      "Can I save my chats?",
      "Chats stay in this browser until you delete them or clear site data.",
    ],
  ];
  return (
    <>
      <section className={s.hero}>
        <div className="container">
          <h1>
            Path of Exile 2 <span>AI Assistant</span>
          </h1>
          <p>Choose a build, compare your gear or plan your next encounter.</p>
          <div className={s.heroLinks}>
            <AssistantLink />
            <a href="/builds">Explore builds ↗</a>
          </div>
        </div>
      </section>
      <div className="container">
        <Chat settings={settings} />
        <nav className={s.quick} aria-label="Game shortcuts">
          {(
            [
              ["Builds", "/builds", Swords],
              ["Classes", "/classes", ShieldHalf],
              ["Skill Tree", "/skill-tree", Network],
              ["Equipment", "/database/items", Anvil],
              ["Campaign", "/campaign", BookOpen],
              ["Bosses", "/database/bosses", Compass],
              ["Guides", "/guides", Crown],
            ] as const
          ).map(([name, href, Icon]) => (
            <a key={href} href={href}>
              <Icon size={26} />
              {name}
            </a>
          ))}
        </nav>
        <div className={s.homeBody}>
          <LibraryFront />
          <section className={s.intro}>
            <small>About pathofexile2.tools</small>
            <h2>Path of Exile 2 guides and AI help</h2>
            <p>
              Pick a class, follow a build through the campaign and plot your
              route on the passive tree. Look up boss drops, check item
              modifiers and see which support gems work with your skills.
            </p>
            <p>
              Stuck on a decision? Open the AI Assistant on a class or build
              page. Ask which skill to level first, then share your gear stats
              and ask what to replace before the next boss.
            </p>
            <a href="/legal/about-us">About us ↗</a>
          </section>
          <section className={s.membership}>
            <h2>AI Assistant membership</h2>
            <p>Browse guides, search the database and plan your passive tree for free. Sign in to ask about your build or compare gear.</p>
            <div className={s.two}>
              <section className={s.offer}>
                <h3><ShieldHalf aria-hidden="true" /> Free</h3>
                <div><strong>$0</strong> / month</div>
                <p>{dailyLimit} AI questions per day</p>
                <a className={s.btn} href="/account">Sign in for free</a>
              </section>
              <section className={s.offer}>
                <h3><Sparkles aria-hidden="true" /> Monthly</h3>
                <div><strong>${monthlyPlan.amount.toFixed(2)}</strong> {monthlyPlan.currency} / month</div>
                <p>Unlimited AI questions</p>
                <a className={s.primary} href="/pricing">View pricing</a>
              </section>
            </div>
            <p>Monthly billing renews automatically until canceled. Applicable taxes may apply. <a href="/refunds">Cancellation and refunds</a></p>
          </section>
          <div className={s.two}>
            <section>
              <h2>Frequently Asked Questions</h2>
              <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{
                  __html: JSON.stringify({
                    "@context": "https://schema.org",
                    "@type": "FAQPage",
                    mainEntity: faq.map(([name, text]) => ({
                      "@type": "Question",
                      name,
                      acceptedAnswer: { "@type": "Answer", text },
                    })),
                  }).replaceAll("<", "\\u003c"),
                }}
              />
              {faq.map(([q, t]) => (
                <details key={q} className={s.faq}>
                  <summary>{q}</summary>
                  <p>{t}</p>
                </details>
              ))}
            </section>
            <section className={s.homePatches}>
              <Heading title="Patch Notes" k="updates" />
              {[...library().patches.keys()]
                .sort((a, b) => b.localeCompare(a, "en", { numeric: true }))
                .slice(0, 3)
                .map((version) => (
                  <a key={version} href={"/updates#v-" + version}>
                    <small>
                      Patch {version}
                      {archive[version] && (
                        <time dateTime={archive[version].published}>
                          {formatPatchDate(archive[version].published)}
                        </time>
                      )}
                    </small>
                    <strong>
                      {archive[version]?.title ||
                        library().patches.get(version)?.[0]?.title}
                    </strong>
                    {notes[version]?.[0] && <span>{notes[version][0]}</span>}
                    <ArrowUpRight size={16} aria-hidden="true" />
                  </a>
                ))}
            </section>
          </div>
        </div>
      </div>
    </>
  );
}
const descriptions: Record<string, string> = {
  builds: "Find a build for your class and playstyle.",
  classes: "Explore starting attributes, ascendancies and playstyles.",
  database: "Explore the equipment, skills and encounters of Wraeclast.",
  items: "Browse unique identities and equipment bases.",
  guides: "Practical field notes for your next build.",
};
function Index({ kind, p }: { kind: string; p: Record<string, string> }) {
  const a = db(),
    settings = config(),
    build = kind === "builds",
    cls = kind === "classes",
    database = kind === "database",
    items = kind === "items";
  if (kind === "skill-tree")
    return (
      <>
        {p.snapshot && p.snapshot !== a.id ? (
          <p>
            This node belongs to another tree version. Your points haven’t
            changed.
          </p>
        ) : p.buildId && a.byId.get(p.buildId)?.kind === "builds" ? (
          <div className={s.flex}>
            <a
              href={
                a.byId.get(p.buildId)!.href +
                "?stage=" +
                encodeURIComponent(p.stage || "campaign")
              }
            >
              ← {a.byId.get(p.buildId)?.name} · {p.stage}
            </a>
            <Ask
              settings={settings}
              context={[{ id: p.buildId, name: a.byId.get(p.buildId)!.name }]}
              stage={p.stage}
              starters={buildQuestions(
                a.byId.get(p.buildId)!.name,
                p.stage || "campaign",
                [],
              )}
            />
          </div>
        ) : null}
        <Tree
          settings={settings}
          commit={a.commit}
          version={a.version}
          overview={!p.node || Boolean(p.snapshot && p.snapshot !== a.id)}
          classes={a.list("classes").flatMap((e) =>
            e.node == null
              ? []
              : [
                  {
                    id: e.node,
                    name: e.name,
                    portrait: classPortraitKey(e),
                    attributes: [
                      Number(e.props.Strength),
                      Number(e.props.Dexterity),
                      Number(e.props.Intelligence),
                    ],
                  },
                ],
          )}
          start={
            (p.snapshot && p.snapshot !== a.id
              ? undefined
              : a.nodes.find((n) => n.id === Number(p.node))?.id) ??
            a.list("classes").find((x) => x.name === "Ranger")?.node
          }
        />
        <TreeHelp />
        <Rows
          rows={a
            .list("passives")
            .filter((e) => e.type === "Keystone")
            .slice(0, 6)}
        />
      </>
    );
  if (["pricing", "refunds"].includes(kind)) return <BillingPage kind={kind} />;
  if (database && !p.q?.trim())
    return (
      <>
        <section className={s.banner} style={bg("database")}>
          <h1>Path of Exile 2 Database</h1>
          <p>Look up a skill, compare equipment or find a boss by name.</p>
        </section>
        <div id="database-search">
          <SearchBox />
        </div>
        <Hub />
        <DatabaseHelp />
      </>
    );
  const pageSize = database || kind === "modifiers" ? catalogPageSize : 12;
  const {
    items: rows,
    total,
    page,
    facets,
  } = a.query(
    database ? "" : kind,
    database ? { ...p, database: "1" } : p,
    undefined,
    pageSize,
  );
  const pageCount = Math.ceil(total / pageSize);
  const url = (change: Record<string, string>) => {
    const params = new URLSearchParams({ ...p, page: "", ...change });
    for (const [key, value] of [...params]) {
      if (!value || (key === "page" && value === "1")) params.delete(key);
    }
    return route(kind) + (params.size ? "?" + params : "") + "#results";
  };
  const nearby = Array.from({ length: pageCount }, (_, i) => i + 1).filter(
    (n) => n === 1 || n === pageCount || Math.abs(n - page) <= 2,
  );
  return (
    <>
      <section
        className={s.banner}
        data-record={(database && Boolean(p.q)) || undefined}
        style={
          database && p.q
            ? undefined
            : bg(
                cls
                  ? "classes"
                  : build
                    ? "builds"
                    : items || kind === "modifiers"
                      ? "items"
                      : "database",
              )
        }
      >
        <h1>
          {build || cls || database ? "Path of Exile 2 " : "PoE 2 "}
          {names[kind]}
        </h1>
        <p>
          {descriptions[kind] ||
            "Browse the local " + names[kind].toLowerCase() + " index."}
        </p>
        {!database && (
          <>
            <Ask
              settings={settings}
              starters={{
                title: "Choosing a class",
                questions: [
                  "Which class is easiest to level with gear I find myself?",
                  "How do Witch minions and Sorceress spells differ in boss fights?",
                  "Should I pick Ranger or Mercenary for ranged attacks?",
                  "Which melee classes let me move between attacks?",
                ],
              }}
            />
            <a className={s.explore} href="#results">
              {cls
                ? "Browse classes"
                : build
                  ? "Build Index"
                  : "Browse entries"}{" "}
              ↗
            </a>
          </>
        )}
      </section>
      {database && (
        <>
          <div id="database-search">
            <SearchBox initialQuery={p.q} />
          </div>
          <a href="/database">← Browse all categories</a>
        </>
      )}
      {build && (
        <div className={s.rail}>
          <a href="/builds">All Classes</a>
          {a.list("classes").map((e) => (
            <a
              key={e.id}
              href={url({ class: e.name.toLowerCase(), ascendancy: "" })}
              style={classPortraitKey(e) ? bg(classPortraitKey(e)!) : undefined}
            >
              {e.name}
            </a>
          ))}
        </div>
      )}

      <div className={items ? s.catalog : ""} id="results">
        {p.class && <p>Class · {p.class}</p>}
        {!database && (
          <form className={s.filters}>
            <input
              name="q"
              defaultValue={p.q}
              placeholder={"Search " + names[kind].toLowerCase() + "…"}
            />
            {cls ? (
              <select name="type" defaultValue={p.type}>
                {["", "Melee", "Ranged", "Spellcaster", "Minions"].map((k) => (
                  <option key={k} value={k}>
                    {k || "All styles"}
                  </option>
                ))}
              </select>
            ) : (
              Object.entries(facets)
                .filter(
                  ([k, v]) =>
                    (!["type", "class"].includes(k) || !build) &&
                    !(items && k === "type") &&
                    (v.length > 1 || k === "budget"),
                )
                .map(([k, v]) => (
                  <select
                    aria-label={k}
                    key={k}
                    name={k}
                    defaultValue={
                      v.find((x) => x.toLowerCase() === p[k]?.toLowerCase()) ||
                      ""
                    }
                  >
                    <option value="">{k.charAt(0).toUpperCase() + k.slice(1)}</option>
                    {v.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                ))
            )}
            {items && (
              <>
                <select name="defence" defaultValue={p.defence}>
                  <option value="">Defence type</option>
                  {["armour", "evasion", "energy_shield"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                <select name="attribute" defaultValue={p.attribute}>
                  <option value="">Attribute</option>
                  {["dexterity", "strength", "intelligence"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                <select name="view" defaultValue={p.view}>
                  <option value="list">List</option>
                  <option value="grid">Grid</option>
                </select>
              </>
            )}
            {items && (
              <input
                name="level"
                type="number"
                min="1"
                placeholder="Max required level"
                defaultValue={p.level}
              />
            )}{" "}
            {build && (
              <input name="class" type="hidden" value={p.class || ""} />
            )}
            <select name="sort" defaultValue={p.sort}>
              <option value="">Default order</option>
              <option value="name">Name</option>
              {items && <option value="level">Level ↑</option>}
            </select>
            <button>Apply</button>
            <a href={route(kind)}>Clear all</a>
          </form>
        )}
        <section>
          {build && !!rows.length && (
            <>
              <h2>Featured Builds</h2>
              <div className={s.feature}>
                {rows.slice(0, 3).map((e) => (
                  <a href={publicHref(e.href, e.name)} key={e.id}>
                    {e.name}
                  </a>
                ))}
              </div>
            </>
          )}
          <h2>
            {database ? "Search results" : build ? "All Builds" : names[kind]} ·{" "}
            {total}
          </h2>
          {!rows.length ? (
            <a href={route(kind)}>No matches. Clear filters ↗</a>
          ) : cls ? (
            <div className={s.classes}>
              {rows.map((e) => {
                const portrait = classPortraitKey(e);
                return (
                  <div key={e.id}>
                    <a href={e.href} style={portrait ? bg(portrait) : undefined}>
                      <strong>{e.name}</strong>
                      <small>{e.type}</small>
                      <small>{e.asc?.map((a) => a.name).join(" · ")}</small>
                      <small>Str {e.props.Strength} · Dex {e.props.Dexterity} · Int {e.props.Intelligence}</small>
                    </a>
                  </div>
                );
              })}
            </div>
          ) : items ? (
            <Compare
              rows={rows.map(big)}
              settings={settings}
              grid={p.view === "grid"}
            />
          ) : database ? (
            <div className={s.split}>
              <Rows rows={rows} />
              <Recent />
            </div>
          ) : (
            <Rows rows={rows} compact={kind === "modifiers"} />
          )}
          {pageCount > 1 && (
            <nav className={s.flex} aria-label="Result pages">
              {page > 1 && (
                <a rel={Object.keys(p).some(k=>k!=="page" && p[k])?"nofollow":undefined} href={url({ page: String(page - 1) })}>← Previous</a>
              )}
              {nearby.map((n, i) => (
                <span key={n}>
                  {i > 0 && n > nearby[i - 1] + 1 && "…　"}
                  {n === page ? (
                    <strong aria-current="page">{n}</strong>
                  ) : (
                    <a rel={Object.keys(p).some(k=>k!=="page" && p[k])?"nofollow":undefined} href={url({ page: String(n) })} aria-label={"Page " + n}>
                      {n}
                    </a>
                  )}
                </span>
              ))}
              {page < pageCount && (
                <a rel={Object.keys(p).some(k=>k!=="page" && p[k])?"nofollow":undefined} href={url({ page: String(page + 1) })}>Next →</a>
              )}
            </nav>
          )}
        </section>
      </div>
      {cls && <ClassHelp />}
    </>
  );
}
async function EquipmentMarket({ entry }: { entry: Entry }) {
  await connection();
  const estimates = equipmentEstimates(entry.name);
  if (!estimates.length && entry.props.Rarity !== "Unique") return null;
  return (
    <>
      <h2>poe.ninja Equipment Estimates</h2>
      <p>
        Listing-based estimates for the shown league and item variant. Actual
        sale prices may differ.
      </p>
      {estimates.length ? (
        <table>
          <thead>
            <tr>
              <th>League</th>
              <th>Variant</th>
              <th>Estimate</th>
              <th>Updated (UTC)</th>
            </tr>
          </thead>
          <tbody>
            {estimates.map((row) => (
              <tr
                key={JSON.stringify([
                  row.league,
                  row.category,
                  row.id,
                  row.detailsId,
                ])}
              >
                <td>{row.league}</td>
                <td>
                  {[
                    row.baseType,
                    row.variant,
                    row.corrupted === undefined
                      ? undefined
                      : row.corrupted
                        ? "Corrupted"
                        : "Uncorrupted",
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Unspecified"}
                </td>
                <td>
                  {row.value} {row.currency}
                  {row.listingCount !== undefined && (
                    <small> · {row.listingCount} listings</small>
                  )}
                </td>
                <td>
                  {row.fetchedAt}
                  <EstimateAge staleAfter={row.staleAfter} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <small>No equipment estimates available for this item.</small>
      )}
    </>
  );
}

function Details({ e, p }: { e: Entry; p: Record<string, string> }) {
  const a = db(),
    k = e.kind,
    b = k === "builds",
    c = k === "classes",
    n = k === "passives",
    item = k === "items",
    stage = p.stage || "campaign",
    refs = a.linked(e.links),
    back = a.related(e),
    builds = back.filter((x) => x.kind === "builds" && x.href !== mergedBuild);
  const currencyId = e.id.replace(/^(?:base:|bulk:repoe:item:)/, "");
  const market = k === "currency" ? recentCurrencyRows(currencyId) : [];
  const currencyNames =
    k === "currency"
      ? Object.fromEntries(
          a
            .list("currency")
            .map((entry) => [
              entry.id.replace(/^(?:base:|bulk:repoe:item:)/, ""),
              entry.name,
            ]),
        )
      : {};
  const itemDetails = item ? itemLibraryDetails(e) : undefined;
  const tree =
    "/skill-tree?node=" +
    e.node +
    (b
      ? "&buildId=" +
        encodeURIComponent(e.id) +
        "&stage=" +
        encodeURIComponent(stage) +
        "&snapshot=" +
        a.id
      : "");
  const related = n
    ? a
        .list("passives")
        .filter((x) =>
          a.nodes.find((y) => y.id === e.node)?.edges.includes(x.node!),
        )
    : item
      ? a.list("items").filter((x) => x.type === e.type && x.id !== e.id)
      : refs;
  const props = (
    <table className={s.facts}>
      <tbody>
        {Object.entries(e.props)
          .filter(([, v]) => v !== "" && v != null)
          .map(([key, val]) => (
            <tr key={key}>
              <th>{key}</th>
              <td>
                {key === "Author" && val === "Exile AI editorial"
                  ? "pathofexile2.tools"
                  : val}
              </td>
            </tr>
          ))}
      </tbody>
    </table>
  );
  const relatedBuilds =
    !b && !["guides", "updates", "bosses"].includes(k) && builds.length > 0;
  const readNext = ["updates", "guides", "bosses"].includes(k)
    ? a
        .list(k === "updates" ? "updates" : "guides")
        .filter((entry) => entry.id !== e.id)
        .slice(0, 3)
    : [];
  const hasSidebar = item || b || n || relatedBuilds || readNext.length > 0;
  const portrait = c ? classPortraitKey(e) : undefined;
  const map = e.node && (
    <>
      <Heading
        title={n ? "Tree Location" : c ? "Starting Passives" : "Passive Tree"}
      />
      <Tree start={e.node} commit={a.commit} small />
      <a rel="nofollow" href={tree}>Open full tree ↗</a>
    </>
  );
  return (
    <>
      <Recent item={big(e)} />
      <section
        className={s.banner}
        data-record={!portrait || undefined}
        style={
          portrait
            ? bg(portrait === "ranger" ? "ranger-wide" : portrait)
            : undefined
        }
      >
        <h1>
          PoE 2 {e.name}
          {b ? " Build" : ""}
        </h1>
        <p>{tdk(e.href).description}</p>
        {c && (
          <a className={s.btn} rel="nofollow" href={"/builds?class=" + e.name.toLowerCase()}>
            View builds
          </a>
        )}
        {n && (
          <a className={s.btn} rel="nofollow" href={tree}>
            Locate on tree ↗
          </a>
        )}
        <Ask
          settings={config()}
          context={[{ id: e.id, name: e.name }]}
          stage={b ? stage : undefined}
          starters={
            c
              ? classQuestions(
                  e,
                  library().guides.filter(
                    (g) => buildGuideIdentity(g).cls?.id === e.id,
                  ),
                )
              : b
                ? buildQuestions(e.name, stage.replaceAll("-", " "), [
                    refs[1].name,
                  ])
                : undefined
          }
          question={
            item
              ? "Is " + e.name + " worth replacing my current gear?"
              : undefined
          }
        />{" "}
        <Star id={e.id} />
      </section>
      {b && (
        <>
          <div className={s.flex}>
            {["Overview", "Skills", "Passives", "Gear"].map((x) => (
              <a key={x} className={s.btn} href={"#" + x}>
                {x}
              </a>
            ))}
          </div>
          <div className={s.flex}>
            {["campaign", "early-maps", "endgame"].map((x) => (
              <a
                key={x}
                className={x === stage ? s.primary : s.btn}
                rel="nofollow" href={"?stage=" + x}
              >
                {x.replace("-", " ")}
              </a>
            ))}
          </div>
        </>
      )}
      {c ? (
        <ClassGuide entry={e} builds={builds} map={map} />
      ) : (
        <div
          className={
            item ? s.itemDetail : hasSidebar ? s.detailSplit : s.detailMain
          }
        >
          <article>
            <EntityArtwork id={e.id} detail />
            {item ? (
              <div className={s.tooltip}>
                <h2>{e.name}</h2>
                <h3>{e.type}</h3>
                {props}
                {itemDetails?.unique ? (
                  <UniqueModifiers entry={e} />
                ) : (
                  <p>{itemDetails?.note?.effect ?? e.body}</p>
                )}
                {itemDetails?.note && !itemDetails.unique && (
                  <p>Base type: {itemDetails.note.base}</p>
                )}
              </div>
            ) : (
              <>
                <h2 id="Overview">
                  {(
                    {
                      passives: "Effects",
                      guides: "Field Guide",
                      updates: "What Changed",
                      "skill-gems": "Skill Effects",
                      "support-gems": "Supported Skills",
                      modifiers: "Effect",
                      bosses: "Location",
                      currency: "What It Does",
                    } as Record<string, string>
                  )[k] || "Overview"}
                </h2>
                <div className={s.panel}>
                  <p>{e.body}</p>
                  {!b && props}
                  {e.levels?.length ? (
                    <>
                      <h2>Level Scaling</h2>
                      <Levels rows={e.levels} />
                    </>
                  ) : null}
                </div>
                {b &&
                  (["campaign", "early-maps", "endgame"].includes(stage) ? (
                    <>
                      <p>
                        {stage === "endgame"
                          ? "Check your boss setup against a single target before changing your tree."
                          : e.stages?.[stage]}
                      </p>
                      <h2 id="Skills">Skill Setup</h2>
                      <Rows rows={[refs[1]]} />
                      <p>{refs[1].body}</p>
                      <small>
                        Check each support against your current setup
                      </small>
                      <Rows rows={a.linked(refs[1].links).slice(0, 3)} />
                      <div id="Passives">
                        {map}
                        <Rows rows={[refs[2]]} />
                      </div>
                      <BuildAdvice skill={refs[1].name} stage={stage} />
                    </>
                  ) : (
                    <p>Stage not documented.</p>
                  ))}
                {n && (
                  <>
                    <h2>Connected Passives</h2>
                    {a.nodes
                      .find((x) => x.id === e.node)
                      ?.edges.map((id) => (
                        <a
                          className={s.btn}
                          key={id}
                          rel="nofollow" href={"/skill-tree?node=" + id}
                        >
                          {a.nodes.find((x) => x.id === id)?.name} ↗
                        </a>
                      ))}
                  </>
                )}
                {!b && !n && refs.length > 0 && (
                  <>
                    <h2>
                      {k === "skill-gems"
                        ? "Suggested Supports"
                        : "Related entries"}
                    </h2>
                    {k === "skill-gems" && (
                      <p>
                        Check the skill tags and restrictions before adding a
                        support.
                      </p>
                    )}
                    <Rows rows={refs.slice(0, 12)} />
                  </>
                )}
                {k === "currency" && (
                  <>
                    <h2>GGG Currency Exchange History</h2>
                    <a href="/market">Convert currencies and compare rates ↗</a>
                    <p>
                      Completed hourly trades from the latest 48 hours. The
                      implied historical rate is calculated from the two traded
                      currency volumes.
                    </p>
                    {market.length ? (
                      <History
                        rows={market}
                        names={currencyNames}
                        currencyId={currencyId}
                      />
                    ) : (
                      <small>
                        No trades are available for this period. Missing prices
                        are not zero.
                      </small>
                    )}
                  </>
                )}
                {k === "support-gems" && (
                  <>
                    <h2>Restrictions</h2>
                    <Support
                      skills={a.list("skill-gems").map((x) => ({
                        name: x.name,
                        href: x.href,
                        types: String(x.props.Types || ""),
                      }))}
                      allow={String(e.props.Allowed || "")}
                      exclude={String(e.props.Excluded || "")}
                    />
                    <h2>Suggested for</h2>
                    <Rows rows={back.slice(0, 6)} />
                  </>
                )}
                {k === "modifiers" && (
                  <>
                    <h2>Eligible Bases</h2>Candidate only. No probability
                    implied.
                    <Rows rows={back.slice(0, 8)} />
                  </>
                )}
              </>
            )}
            {item && (
              <Suspense fallback={null}>
                <EquipmentMarket entry={e} />
              </Suspense>
            )}
          </article>
          {hasSidebar && (
            <aside className={s.detailSidebar}>
              {item ? (
                <>
                  <h2>How to Obtain</h2>
                  {itemDetails?.baseDropLevel !== undefined && (
                    <p>
                      Minimum drop level:{" "}
                      <strong>{itemDetails.baseDropLevel}</strong>.
                    </p>
                  )}
                  {!!itemDetails?.acquisitions.length && (
                    <div className={s.acquisition}>
                      {itemDetails.acquisitions.map((acquisition) => (
                        <section key={acquisition.method}>
                          <h3>
                            <a
                              href={"/database/bosses/loot/" + acquisition.slug}
                            >
                              {acquisition.boss}
                            </a>
                          </h3>
                          <p>{acquisition.method}</p>
                          {acquisition.difficulty && (
                            <p>
                              <strong>Requirement</strong> ·{" "}
                              {acquisition.difficulty}
                            </p>
                          )}
                          {acquisition.league && (
                            <p>
                              <strong>League availability</strong> ·{" "}
                              {acquisition.league}
                            </p>
                          )}
                        </section>
                      ))}
                    </div>
                  )}
                  {itemDetails?.encounters.length ||
                  itemDetails?.dropTable.length ? (
                    <ul>
                      {itemDetails?.encounters.map((boss) => (
                        <li key={boss.id}>
                          <a href={"/database/bosses/loot/" + boss.slug}>
                            {boss.name}
                          </a>
                        </li>
                      ))}
                      {itemDetails?.dropTable
                        .filter(
                          (drop) =>
                            !itemDetails.encounters.some(
                              (boss) => boss.slug === drop.encounter,
                            ),
                        )
                        .map((drop) => (
                          <li key={drop.source}>
                            {drop.encounter ? (
                              <a
                                href={"/database/bosses/loot/" + drop.encounter}
                              >
                                {drop.boss}
                              </a>
                            ) : (
                              drop.boss
                            )}
                          </li>
                        ))}
                    </ul>
                  ) : itemDetails?.acquisitions.length ? null : itemDetails
                      ?.unique?.obtained ? (
                    <p>{itemDetails.unique.obtained}</p>
                  ) : !itemDetails?.baseDropLevel ? (
                    <p>No drop location is known yet.</p>
                  ) : (
                    <p>No specific drop location is provided for this base.</p>
                  )}
                  {refs.length > 0 && (
                    <>
                      <h2>Crafting pool</h2>
                      <small>Candidate pool only · not rolled attributes</small>
                      <Rows rows={refs.slice(0, 6)} />
                    </>
                  )}
                </>
              ) : b ? (
                <>
                  <h2>Build Overview</h2>
                  {props}
                  <p>
                    Use the skill and passive links to check your next upgrade
                    against the points you have available.
                  </p>
                </>
              ) : n ? (
                map
              ) : null}
              {relatedBuilds && (
                <>
                  <h2>Related Builds</h2>
                  <Rows rows={builds} />
                </>
              )}
              {readNext.length > 0 && (
                <>
                  <h2>Read next</h2>
                  <Rows rows={readNext} />
                </>
              )}
            </aside>
          )}
        </div>
      )}
      {item && (
        <>
          <Heading title={"Compare " + e.type + "s"} k="items" />
          <Compare
            rows={[e, ...related.slice(0, 3)].map(big)}
            settings={config()}
          />
        </>
      )}
    </>
  );
}
export function Site({
  publicOnly=false,
  path = [],
  p = {},
}: {
  publicOnly?:boolean;
  path?: string[];
  p?: Record<string, string>;
}) {
  const url = "/" + path.join("/"),
    entry = db().byPath.get(url),
    collection = !entry && libraryTitle(url),
    kind = path.at(-1) || "";
  const meta = metadataFor(
    url,
    pageMetadataParams(p).page,
  );
  const detailPrefixes = [
    "/builds/guides",
    "/database/bosses/loot",
    "/database/currency/materials",
    "/legal",
    "/endgame/maps",
  ];
  const crumbs = path.flatMap((v, i) => {
    const prefix = "/" + path.slice(0, i + 1).join("/");
    if (detailPrefixes.includes(prefix)) return [];
    return [
      {
        name:
          i === path.length - 1 && entry
            ? entry.name
            : additions[prefix] ||
              libraryTitle(prefix) ||
              names[v] ||
              v.replaceAll("-", " "),
        item: site + (v === "passives" ? "/skill-tree" : prefix),
      },
    ];
  });
  return (
    <>
      <Scene path={url} kind={entry?.kind} />
      <AppHeader path={url} publicOnly={publicOnly} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type":
              url === "/legal/about-us"
                ? "AboutPage"
                : url === "/legal/contact-us"
                  ? "ContactPage"
                  : url.startsWith("/database") ||
                      [
                        "/classes",
                        "/builds",
                        "/guides",
                        "/updates",
                        "/campaign",
                      ].includes(url)
                    ? "CollectionPage"
                    : "WebPage",
            name: meta.title,
            description: meta.description,
            url: meta.alternates.canonical,
            isPartOf: { "@id": site + "/#website" },
            inLanguage: "en",
          }).replaceAll("<", "\\u003c"),
        }}
      />
      <main className={path.length ? s.inner : s.home} data-section={path[0]}>
        {path.length ? (
          <div className="container">
            <div className={s.crumb}>
              <a href="/">Home</a>
              {crumbs.map((x, i) => (
                <span key={i}>
                  　›　<a href={x.item.slice(site.length)}>{x.name}</a>
                </span>
              ))}
            </div>
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{
                __html: JSON.stringify({
                  "@context": "https://schema.org",
                  "@type": "BreadcrumbList",
                  itemListElement: [
                    { name: "Home", item: site + "/" },
                    ...crumbs,
                  ].map((v, i) => ({
                    ...v,
                    "@type": "ListItem",
                    position: i + 1,
                  })),
                }).replaceAll("<", "\\u003c"),
              }}
            />
            {entry?.kind === "guides" && (
              <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{
                  __html: JSON.stringify({
                    "@context": "https://schema.org",
                    "@type": "Article",
                    headline: entry.name,
                    author: {
                      "@type": "Organization",
                      name: entry.props.Author,
                    },
                    url: site + entry.href,
                  }).replaceAll("<", "\\u003c"),
                }}
              />
            )}
            {url === "/market" || url === "/tools" || url.startsWith("/tools/") ? (
              <PlayerTools path={url} baseId={p.base} initialLevel={p.ilvl} />
            ) : url.startsWith("/legal/") ? (
              <TextPage path={url} />
            ) : url === "/database/modifiers" ? (
              <Workbench path={url} p={p} />
            ) : ["/database/essences","/database/omens","/database/augments"].includes(url)||url === "/database/unique-items" ||
              url.startsWith("/database/bosses/") ? (
              <Library path={url} p={p} />
            ) : entry?.kind === "guides" ? (
              <GuideArticle entry={entry} />
            ) : entry ? (
              <Details e={entry} p={p} />
            ) : collection ? (
              <Library path={url} p={p} />
            ) : (
              <Index kind={kind} p={p} />
            )}
            {!Object.keys(p).length && <PlayerRoutes path={url} />}
          </div>
        ) : (
          <Home />
        )}
      </main>
      <AppFooter />
    </>
  );
}
