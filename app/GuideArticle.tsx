import { campaignQuestions } from "./chat-starters";
import { fieldGuides } from "./field-guides";
import { config, type Entry } from "./db";
import { Ask } from "./Chat";
import { Star, Recent } from "./Controls";
import { EntityArtwork } from "./EntityArtwork";
import { Checklist } from "./Checklist";
import {
  ArrowRight,
  Flag,
  Map,
  Compass,
  Flame,
  Skull,
  Crown,
} from "lucide-react";
import s from "./guides.module.css";
import { MapCheck } from "./player-tools/MapCheck";

export function GuideCards() {
  return (
    <div className={s.cards}>
      {fieldGuides.map((g, i) => (
        <a
          key={g.slug}
          href={"/guides/" + g.slug}
          style={{
            backgroundImage:
              "linear-gradient(0deg,#080c10 8%,#090d10ed 38%,transparent 95%),url(/images/" +
              g.cover +
              ".webp)",
          }}
        >
          <small>
            0{i + 1}　/　{g.label}　·　PoE 2 1.0
          </small>
          <h2>{g.name}</h2>
          <p>{g.intro}</p>
          <strong>
            Read guide <ArrowRight size={17} />
          </strong>
        </a>
      ))}
    </div>
  );
}

export function GuideIndex() {
  return (
    <div className={s.index}>
      <h1>Path of Exile 2 Guides – Campaign and Atlas</h1>
      <p>Track your campaign rewards or take your first steps on the Atlas.</p>
      <GuideCards />
      <section>
        <h2>Which Path of Exile 2 guide should I use?</h2>
        <h3>My character is short on Spirit or resistances</h3>
        <p>
          Open the campaign checklist and jump to the act where you missed a
          reward. For Spirit, check Freythorn, The Azak Bog and the Blighted
          Crypt. Mark each stop once you have claimed the bonus. If you remember
          the boss but forgot the area, look up the name in{" "}
          <a href="/database/bosses/campaign">campaign bosses</a>.
        </p>
        <h3>I finished Act 6 and have my first Waystone</h3>
        <p>
          Start with the Map Device section of the Atlas guide. Read the
          modifiers on the Waystone before opening the map. If a modifier makes
          the fight risky for your build, save that stone for later. Once you
          can finish maps consistently, follow the sections on building a
          Waystone reserve and finding your next tower.
        </p>
        <h3>I need to change my setup before mapping</h3>
        <p>
          Find your main skill in <a href="/builds">Builds</a> and compare the
          last campaign stage with the first mapping setup. Check which gems
          change and which item slots supply the attributes you need before
          replacing several pieces at once.
        </p>
        <h3>I am starting a second character</h3>
        <p>
          Open the campaign guide at your current act and use the checklist as
          you go. If you already have a weapon in your stash, check its required
          level and attributes before planning around it. Keep a lower-level
          replacement handy for the stretch before you can equip it.
        </p>
        <h3>My first few maps are too risky</h3>
        <p>
          Read the Atlas guide with a Waystone in your inventory. Look at each
          modifier and decide which one would cause trouble for your character.
          A character that needs time to finish a slam has different priorities
          from a caster who runs out of mana in a long fight. Set the difficult
          stone aside, finish a safer map, then adjust one piece of gear before
          trying again.
        </p>
      </section>
    </div>
  );
}

export function GuideArticle({ entry }: { entry: Entry }) {
  const g = fieldGuides.find((x) => entry.href === "/guides/" + x.slug)!;
  const crafting = g.label === "Crafting";
  const campaign = g.label === "Campaign";
  const next = fieldGuides.find((x) => x !== g)!;
  const steps = crafting
    ? ([
        [Flag, "Start", "Keep or replace", "Set a minimum", "compare"],
        [Compass, "Inspect", "Item details", "Check slots", "inspect"],
        [Map, "Budget", "Two routes", "Set a ceiling", "budget"],
        [Crown, "Decide", "Try it on", "Verify the swap", "verify"],
      ] as const)
    : campaign
      ? ([
          [Flame, "Act 1", "Freythorn", "+30 Spirit", "act-1"],
          [Flame, "Act 3", "The Azak Bog", "+30 Spirit", "act-3"],
          [Flame, "Act 5", "Blighted Crypt", "+40 Spirit", "act-5"],
        ] as const)
      : ([
          [Map, "Enter", "Map Device", "Use a Waystone", "first-map"],
          [Compass, "Explore", "Precursor Tower", "Light the Beacon", "tower"],
          [Skull, "Unlock", "Burning Monolith", "Arbiter of Ash", "monolith"],
          [Crown, "Ascend", "Origin Tower", "Arbiter of Divinity", "origin"],
        ] as const);
  return (
    <article className={s.article}>
      <Recent item={entry} />
      <header
        style={{
          backgroundImage:
            "linear-gradient(90deg,#060a0ef7,#090d10bd 65%,#0002),url(/images/" +
            g.cover +
            ".webp)",
        }}
      >
        <small>Field guide　/　{g.label}　·　Version 1.0</small>
        <h1>{g.name}</h1>
        <p>{g.intro}</p>
        <Ask
          settings={config()}
          context={[{ id: entry.id, name: entry.name }]}
          starters={
            campaign
              ? campaignQuestions()
              : crafting
                ? {
                    title: "Craft or buy?",
                    questions: [
                      g.question,
                      "How can I check which modifiers will fit?",
                      "What should I check before replacing a ring?",
                      "How can I budget for an upgrade?",
                    ],
                  }
                : {
                    title: "Atlas and Waystones",
                    questions: [
                      g.question,
                      "Which Waystone modifiers are dangerous for my build?",
                      "How do I keep a supply of Waystones?",
                      "When should I head for a Precursor Tower?",
                    ],
                  }
          }
        />{" "}
        <Star id={entry.id} />
        {crafting && (
          <p>
            <a href="/tools/item-analyzer">Open the Crafting Assistant →</a>
          </p>
        )}
      </header>
      <section className={s.diagram}>
        <h2>
          {campaign
            ? "Where to get 100 Spirit"
            : crafting
              ? "Check your upgrade in four steps"
              : "Your route through the Atlas"}
        </h2>
        <div>
          {steps.map(([Icon, label, title, reward, key], i) => (
            <a key={key} href={"#" + key}>
              <Icon size={24} />
              <small>{label}</small>
              <b>{title}</b>
              <span>{reward}</span>
              {i < steps.length - 1 && <ArrowRight size={16} />}
            </a>
          ))}
        </div>
      </section>
      {!campaign && !crafting && <MapCheck />}
      <Checklist slug={g.slug}>
        <div className={s.layout}>
          <nav aria-label="Guide chapters">
            <b>
              <Flag size={15} /> On this page
            </b>
            {g.chapters.map((c, i) => (
              <a key={c.key} href={"#" + c.key}>
                0{i + 1}　{c.heading.split(" · ").at(-1)}
              </a>
            ))}
            {!campaign && !crafting && (
              <a href="#map-checker">Check Waystone modifiers</a>
            )}
            <a href="#questions">FAQ</a>
          </nav>
          <div>
            {g.chapters.map((c, i) => (
              <section className={s.chapter} key={c.key} id={c.key}>
                <small>
                  {campaign ? "Campaign" : crafting ? "Crafting" : "Atlas"}
                  　/　0{i + 1}
                </small>
                <h2>{c.heading}</h2>
                <p>{c.text}</p>
                {c.image && (
                  <div className={s.photo}>
                    <EntityArtwork id={c.image[0]} detail />
                    <p>{c.image[1]}</p>
                  </div>
                )}
                {c.checks.map(([title, body]) => (
                  <label key={title}>
                    <input
                      type="checkbox"
                      data-check=""
                      value={c.key + "-" + title}
                    />
                    <span>
                      <strong>{title}</strong>
                      {body}
                    </span>
                  </label>
                ))}
                <aside>{c.tip}</aside>
                {campaign ? (
                  <a href={"/campaign/" + c.key}>
                    Act {i + 1} quests and areas ↗
                  </a>
                ) : (
                  c.link && <a rel={c.link[1].includes("?") ? "nofollow" : undefined} href={c.link[1]}>{c.link[0]} ↗</a>
                )}
              </section>
            ))}
            <section className={s.chapter} id="questions">
              <h2>Frequently asked questions</h2>
              {g.faq.map(([q, a]) => (
                <details key={q}>
                  <summary>{q}</summary>
                  <p>{a}</p>
                </details>
              ))}
            </section>
            <a className={s.next} href={"/guides/" + next.slug}>
              Read next　·　{next.name} →
            </a>
          </div>
        </div>
      </Checklist>
    </article>
  );
}
