import { tdk } from "../seo/tdk";
import { config, db, type Entry } from "./db";
import { additions, groups } from "./directory";
import { EntityArtwork } from "./EntityArtwork";
import { findLibraryEntry, library } from "./library-data";
import { initialModifiers, modifierIndex } from "./modifier-index";
import { ModifierControls } from "./ModifierControls";

import s from "./workbench.module.css";
type Params = Record<string, string>;
const label = (v: string) =>
  v.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ");
const link = (path: string, p: Params) =>
  path + "?" + new URLSearchParams(Object.entries(p).filter(([, v]) => v));
const alpha = (a: Entry, b: Entry) => a.name.localeCompare(b.name);
function CardArt({ url }: { url: string }) {
  const key: Params = {
    "/database/items": "Iron Ring",
    "/database/unique-items": "Goldrim",
    "/database/skill-gems": "Lightning Arrow",
    "/database/support-gems": "Chain I",
    "/database/currency": "Divine Orb",
    "/database/modifiers": "Orb of Augmentation",
  };
  const art: Params = {
    "/database/bosses": "pinnacle:the-arbiter-of-ash",
    "/database/bosses/campaign":
      "campaign:2:Azarian, the Forsaken Son:Buried Shrines",
    "/database/bosses/endgame": "pinnacle:xesht-we-that-are-one",
  };
  const id =
    art[url] || db().publicEntries.find((x) => x.name === key[url])?.id;
  return id ? <EntityArtwork id={id} /> : null;
}
function FrequentEntries({ kind }: { kind: "items" | "skill-gems" }) {
  const counts = new Map<Entry, number>();
  for (const guide of library().guides) {
    const used = new Set<Entry>();
    for (const stage of guide.stages) {
      const names =
        kind === "items"
          ? stage.gear.map((item) => item.split(", ")[0])
          : stage.skills;
      for (const name of names) {
        const entry = findLibraryEntry(name, kind);
        if (entry) used.add(entry);
      }
    }
    for (const entry of used) counts.set(entry, (counts.get(entry) ?? 0) + 1);
  }
  const top = [...counts]
    .sort(([a, x], [b, y]) => y - x || alpha(a, b))
    .slice(0, 10);
  if (!top.length) return null;
  return (
    <section>
      <h2>{kind === "items" ? "Gear" : "Skills"} in our build guides</h2>
      <div className={s.iconRow}>
        {top.map(([entry, count]) => (
          <a key={entry.id} rel="nofollow" href={link("/database/" + kind, { q: entry.name })}>
            <EntityArtwork id={entry.id} />
            <span>{entry.name}</span>
            <small>
              {count} {count === 1 ? "guide" : "guides"}
            </small>
          </a>
        ))}
      </div>
    </section>
  );
}

export function Hub() {
  const a = db();
  const cards = [
    "items",
    "unique-items",
    "skill-gems",
    "support-gems",
    "currency",
    "modifiers",
    "bosses",
  ].map((k) => {
    const path = "/database/" + k;
    return [
      path,
      additions[path] ||
        (
          {
            items: "Items",
            "skill-gems": "Skill Gems",
            "support-gems": "Support Gems",
            currency: "Currency",
            modifiers: "Item Modifiers",
            bosses: "Bosses",
          } as Params
        )[k],
      tdk(path).description,
    ];
  });
  return (
    <section className={s.work}>
      <div className={s.cards}>
        {cards.map(([url, name, body], i) => (
          <a key={url} href={url}>
            <CardArt url={url} />
            <small>0{i + 1}　 ◆</small>
            <h2>{name} ↗</h2>
            {body}
          </a>
        ))}
      </div>
      <div className={s.links}>
        <b>Bosses</b>
        <a href="/database/bosses/campaign">Campaign bosses</a>
        <a href="/database/bosses/endgame">Endgame bosses</a>
      </div>
      <div className={s.links}>
        <b>Crafting</b>
        <a href="/database/essences">Essences</a>
        <a href="/database/omens">Omens</a>
        <a href="/database/augments">Runes & Augments</a>
      </div>
      <FrequentEntries kind="items" />
      <FrequentEntries kind="skill-gems" />
      <h2>Equipment by slot</h2>
      {Object.entries(groups).map(([name, list]) => (
        <div key={name} className={s.links}>
          <b>{name}</b>
          {list
            .filter((t) =>
              a
                .list("items")
                .some((x) => x.type === t && x.props.Rarity === "Base"),
            )
            .map((t) => (
              <a key={t} rel="nofollow" href={link("/database/items", { slot: t })}>
                {label(t)}
              </a>
            ))}
        </div>
      ))}
    </section>
  );
}
function Mods({ p }: { p: Params }) {
  const { bases } = modifierIndex();
  const icons = [
    "Bow",
    "Wand",
    "Helmet",
    "Body Armour",
    "Gloves",
    "Boots",
    "Ring",
    "Amulet",
    "Belt",
    "Jewel",
  ]
    .map((slot) => {
      const base = bases.find((x) => x.type === slot);
      return base ? { slot, art: <EntityArtwork id={base.id} /> } : null;
    })
    .filter((x) => x !== null);
  return (
    <ModifierControls
      initial={initialModifiers(
        Object.keys(p).length === 1 && p.page ? Number(p.page) : 1,
      )}
      settings={config()}
      icons={icons}
      params={p}
    />
  );
}
export function Workbench({ path, p }: { path: string; p: Params }) {
  return (
    <section className={s.work}>
      <header>
        <small>Path of Exile 2　 /　 Database</small>
        <h1>PoE 2 Item Modifiers</h1>
        <p>{tdk(path).description}</p>
      </header>
      <Mods p={p} />
    </section>
  );
}
