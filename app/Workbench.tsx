import { Preview } from "./Preview";
import { BaseChoice, SlotLinks } from "./ModifierControls";
import { tdk } from "../seo/tdk";
import { cache } from "react";
import { config, db, type Entry } from "./db";
import { additions, groups } from "./directory";
import { Ask } from "./Chat";
import { EntityArtwork } from "./EntityArtwork";
import { findLibraryEntry, library } from "./library-data";
import { catalogPageSize } from "./catalog-links";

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
          <a key={entry.id} href={link("/database/" + kind, { q: entry.name })}>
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
              <a key={t} href={link("/database/items", { slot: t })}>
                {label(t)}
              </a>
            ))}
        </div>
      ))}
    </section>
  );
}
const baseIndex = cache(() => {
  const slots = new Map<string, Set<string>>();
  const bases = db()
    .list("items")
    .filter(
      (x) =>
        x.props.Rarity === "Base" &&
        x.links.some((id) => id.startsWith("mod:")),
    )
    .sort(alpha);
  for (const b of bases)
    for (const id of b.links) {
      if (!slots.has(id)) slots.set(id, new Set());
      slots.get(id)!.add(b.type);
    }
  return { bases, slots };
});
const effect = (x: Entry) =>
  x.body
    .split("\n")
    .filter((t) => !t.includes("(raw)"))
    .join(" ");
function Mods({ p }: { p: Params }) {
  const { bases, slots } = baseIndex(),
    path = "/database/modifiers";
  const options = [...new Set(bases.map((b) => b.type))].sort();
  const craftTarget = p.slot ? "my " + p.slot.toLowerCase() : "my equipment";
  const choices = bases.filter((b) => !p.slot || b.type === p.slot),
    base = choices.find((b) => b.id === p.base);
  const level = (x: Entry) => Number(x.props["Required level (export)"]);
  const rows = db()
    .list("modifiers")
    .filter(
      (x) =>
        (!p.slot || slots.get(x.id)?.has(p.slot)) &&
        (!base || base.links.includes(x.id)) &&
        (!p.type || p.type === x.type) &&
        (!p.ilvl || level(x) <= Number(p.ilvl)) &&
        (!p.stat ||
          label(String(x.props.Group) + " " + effect(x))
            .toLowerCase()
            .includes(p.stat.toLowerCase())) &&
        (!p.q ||
          [x.name, ...x.aliases, effect(x), label(String(x.props.Group))]
            .join(" ")
            .toLowerCase()
            .includes(p.q.trim().toLowerCase())),
    );
  if (p.sort === "name") rows.sort(alpha);
  if (p.sort === "level") rows.sort((a, b) => level(a) - level(b));
  const last = Math.max(1, Math.ceil(rows.length / catalogPageSize)),
    page = Math.max(1, Math.min(last, parseInt(p.page) || 1));
  const rules = db().buildRules;
  const pool = base
    ? db()
        .linked(base.links)
        .filter(
          (x) =>
            x.kind === "modifiers" && (!p.ilvl || level(x) <= Number(p.ilvl)),
        )
    : [];
  const chosen = [...new Set((p.plan || "").split(",", 6))]
    .flatMap((id) => pool.filter((x) => x.id === id))
    .slice(0, 6);
  const conflicts = (x: Entry) =>
    chosen.some((y) =>
      rules?.mods[y.id]?.groups.some((g) =>
        rules.mods[x.id]?.groups.includes(g),
      ),
    );
  const planLink = (list: Entry[]) =>
    link(path, { ...p, plan: list.map((x) => x.id).join(",") }) + "#affixes";
  const pageLink = (n: number) =>
    link(path, { ...p, page: n === 1 ? "" : String(n) }) + "#affixes";
  return (
    <>
      <div className={s.iconRow}>
        {[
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
        ].map((slot) => {
          const item =
            options.includes(slot) && bases.find((x) => x.type === slot);
          return item ? (
            <a
              key={slot}
              aria-current={slot === p.slot ? "page" : undefined}
              href={link(path, { ...p, slot, base: "", page: "" })}
            >
              <EntityArtwork id={item.id} />
              {slot}
            </a>
          ) : null;
        })}
      </div>
      <form>
        {base && p.plan && <input type="hidden" name="plan" value={p.plan} />}
        <input
          name="q"
          aria-label="Search modifiers"
          placeholder="Name or effect"
          defaultValue={p.q}
        />
        <select name="slot" aria-label="Equipment slot" defaultValue={p.slot}>
          <option value="">All equipment</option>
          {options.map((t) => (
            <option key={t} value={t}>
              {label(t)}
            </option>
          ))}
        </select>
        <BaseChoice
          rows={choices.map((x) => [x.id, x.name + " · " + label(x.type)])}
          value={base?.id}
        />
        <label>
          Item level
          <input
            name="ilvl"
            type="number"
            min="1"
            max="100"
            defaultValue={p.ilvl}
          />
        </label>
        <select aria-label="Affix" name="type" defaultValue={p.type}>
          <option value="">All affixes</option>
          <option value="prefix">Prefix</option>
          <option value="suffix">Suffix</option>
        </select>
        <select aria-label="Property" name="stat" defaultValue={p.stat}>
          <option value="">All properties</option>
          {[
            "Damage",
            "Life",
            "Mana",
            "Resistance",
            "Armour",
            "Evasion",
            "Energy Shield",
            "Attack",
            "Spell",
            "Critical",
            "Speed",
          ].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select aria-label="Order" name="sort" defaultValue={p.sort}>
          <option value="">By family</option>
          <option value="level">Item level</option>
          <option value="name">Name</option>
        </select>
        <button>Apply</button>
        <a href={path}>Reset</a>
      </form>
      {p.base && !base && (
        <p>
          The selected base does not match this slot. Showing all bases in this
          slot.
        </p>
      )}
      <h2 id="affixes">
        {base?.name || p.slot || "All equipment"} · {rows.length} modifiers
      </h2>
      <p>
        Minimum item level determines eligibility. Slot results combine multiple
        bases. Select a base to narrow them down. Roll weights are not odds.
      </p>
      {base && rules && (
        <article className={s.plan}>
          <h3>Crafting worksheet</h3>
          <p>
            Pin up to six target affixes. Shared modifier groups are flagged.
            This checks base, item level and group overlap only. Special
            crafting conditions and slot limits may differ.
          </p>
          {chosen.map((x) => (
            <p key={x.id}>
              {x.type} · {effect(x)}{" "}
              <a href={planLink(chosen.filter((y) => y !== x))}>Remove ×</a>
            </p>
          ))}
          {chosen.length > 0 && <a href={planLink([])}>Clear targets</a>}
        </article>
      )}
      <Ask
        settings={config()}
        context={base ? [{ id: base.id, name: base.name }] : []}
        starters={{
          title: base?.name || p.slot || "Crafting modifiers",
          questions: [
            "How do I craft " +
              ([p.q, p.stat, p.type].filter(Boolean).join(" ") ||
                "a useful modifier") +
              " on " +
              (base?.name || craftTarget) +
              (p.ilvl ? " at item level " + p.ilvl : "") +
              (chosen.length
                ? " targeting " + chosen.map(effect).join(", ")
                : "") +
              "?",
            "What item level do I need for " +
              (p.stat || p.q || "the modifiers I want") +
              "?",
            "Which prefixes and suffixes can appear together on " +
              (base?.name || craftTarget) +
              "?",
            "Is it worth crafting on " +
              (base?.name || craftTarget) +
              " or should I find a better base?",
          ],
        }}
      />
      <div className={s.table}>
        <table>
          <thead>
            <tr>
              {["Modifier", "Affix", "Min. iLvl", "Effect", "Equipment"].map(
                (x) => (
                  <th key={x}>{x}</th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {rows
              .slice((page - 1) * catalogPageSize, page * catalogPageSize)
              .map((x) => (
                <tr key={x.id}>
                  <td>
                    <Preview intro={`A crafting ${x.type.toLowerCase()} in the ${label(String(x.props.Group))} group.`}
                      name={x.name.split(" · ")[0]}
                      item={{
                        id: x.id,
                        name: x.name,
                        kind: x.kind,
                        type: x.type,
                      }}
                      info={
                        <>
                          <small>
                            {x.type} · Item level {level(x)}
                          </small>
                          <span>{effect(x)}</span>
                          <small>{label(String(x.props.Group))}</small>
                        </>
                      }
                      more={
                        <div>{[...(slots.get(x.id) ?? [])].join(" · ")}</div>
                      }
                    >
                      <b>{x.name.split(" · ")[0]}</b>
                    </Preview>
                    {base && rules && (
                      <div>
                        {chosen.includes(x) ? (
                          "Pinned"
                        ) : conflicts(x) ? (
                          "Shared group"
                        ) : chosen.length < 6 ? (
                          <a href={planLink([...chosen, x])}>+ Pin target</a>
                        ) : (
                          ""
                        )}
                      </div>
                    )}
                  </td>
                  <td data-type={x.type}>{x.type}</td>
                  <td>{level(x)}</td>
                  <td>{effect(x) || label(String(x.props.Group))}</td>
                  <td>
                    <SlotLinks
                      slots={[...(slots.get(x.id) ?? [])]}
                      name={x.name.split(" · ")[0]}
                    />
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {!rows.length && (
        <p>No matching affixes. Try a different level or base.</p>
      )}
      <div className={s.links}>
        {page > 1 && <a href={pageLink(page - 1)}>← Previous</a>}Page {page} /{" "}
        {last}
        {page < last && <a href={pageLink(page + 1)}>Next →</a>}
      </div>
    </>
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
