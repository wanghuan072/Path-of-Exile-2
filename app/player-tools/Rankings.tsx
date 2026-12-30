"use client";
import { useState } from "react";
import type { Base, Mod } from "./context.mjs";
import { goals, ranked, stats, targets, type Stat } from "./browse";
import { Thumb } from "./Thumb";
import s from "./tools.module.css";

const featured = [
  "Body Armour",
  "Helmet",
  "Gloves",
  "Boots",
  "Bow",
  "Wand",
  "Ring",
  "Amulet",
  "Belt",
  "Quiver",
  "Crossbow",
  "Targe",
];
type Gear = Base & { image?: string };
export function Rankings({
  bases,
  pools,
  mods,
}: {
  bases: Gear[];
  pools: number[][];
  mods: Mod[];
}) {
  const [type, pick] = useState("Body Armour"),
    [stat, sort] = useState<Stat>("energy_shield"),
    [cap, level] = useState(100),
    [mixed, hybrid] = useState(false),
    [pure, onlyES] = useState(false),
    [variant, variantSet] = useState("All bases"),
    [id, select] = useState(""),
    [goal, filter] = useState("All"),
    [expanded, expand] = useState(false),
    [limit, more] = useState(5);
  const gear = bases.filter((b) => pools[b.pool]?.length);
  const types = Array.from(
    new Set([...featured, ...gear.map((b) => b.type)]),
  ).filter((t) => gear.some((b) => b.type === t));
  const available = gear.filter((b) => b.type === type);
  const metrics = (Object.keys(stats) as Stat[]).filter(
    (k) => k === "level" || available.some((b) => b[k] > 0),
  );
  const list = ranked(
    available.filter((b) => {
      const special = /^(Runeforged|Runemastered) /.test(b.name);
      return (
        (!pure ||
          (b.energy_shield > 0 &&
            !b.armour &&
            !b.evasion &&
            !b.ward &&
            b.int > 0 &&
            !b.str &&
            !b.dex)) &&
        (variant === "All bases" || (variant === "Special only") === special)
      );
    }),
    type,
    stat,
    cap,
    mixed,
  );
  const base = list.find((b) => b.id === id) ?? list[0];
  const pool = base ? pools[base.pool].map((i) => mods[i]) : [];
  const tiers = targets(pool, goal);
  function reset() {
    select("");
    filter("All");
    more(5);
  }
  return (
    <section className={s.tools}>
      <div className={s.row}>
        <h2>1 · Choose equipment</h2>
        <button onClick={() => expand(!expanded)}>
          {expanded ? "Show fewer" : "All types (" + types.length + ")"}
        </button>
      </div>
      <div className={s.gallery}>
        {types.slice(0, expanded ? types.length : 12).map((t) => {
          const example = gear.find((b) => b.type === t && b.image);
          return (
            <button
              key={t}
              aria-pressed={type === t}
              onClick={() => {
                pick(t);
                sort(
                  t === "Body Armour"
                    ? "energy_shield"
                    : gear.some((b) => b.type === t && b.pdps)
                      ? "pdps"
                      : "level",
                );
                level(100);
                hybrid(false);
                onlyES(false);
                variantSet("All bases");
                reset();
              }}
            >
              <Thumb src={example?.image} />
              {t.replace(/([a-z])([A-Z])/g, "$1 $2")}
            </button>
          );
        })}
      </div>
      <div className={s.builder}>
        <section className={s.panel}>
          <h3>2 · Pick a base</h3>
          <div className={s.chips}>
            {metrics.map((k) => (
              <button
                key={k}
                aria-pressed={stat === k}
                onClick={() => {
                  sort(k);
                  if (k !== "energy_shield") onlyES(false);
                  reset();
                }}
              >
                {stats[k]}
              </button>
            ))}
            {metrics.includes("energy_shield") && (
              <button
                aria-pressed={pure}
                onClick={() => {
                  onlyES(!pure);
                  sort("energy_shield");
                  hybrid(false);
                  reset();
                }}
              >
                Pure ES
              </button>
            )}
            {ranked(available, type, "level", 100, true).length > 0 && (
              <button
                aria-pressed={mixed}
                onClick={() => {
                  onlyES(false);
                  hybrid(!mixed);
                  reset();
                }}
              >
                Hybrid only
              </button>
            )}
          </div>
          <div className={s.chips}>
            {["All bases", "Standard only", "Special only"].map((v) => (
              <button
                key={v}
                aria-pressed={variant === v}
                onClick={() => {
                  variantSet(v);
                  reset();
                }}
              >
                {v}
              </button>
            ))}
          </div>
          <small>
            Pure ES requires Intelligence only and no other base defence.
            Special includes Runeforged and Runemastered variants.
          </small>
          <div className={s.chips}>
            <small>Character level</small>
            {[30, 50, 65, 100].map((n) => (
              <button
                key={n}
                aria-pressed={cap === n}
                onClick={() => {
                  level(n);
                  reset();
                }}
              >
                {n === 100 ? "Any" : "≤ " + n}
              </button>
            ))}
          </div>
          <small>
            {list.length +
              " bases · highest " +
              stats[stat].toLowerCase() +
              " first"}
          </small>
          {list.length === 0 && (
            <button
              onClick={() => {
                sort("level");
                hybrid(false);
                onlyES(false);
                variantSet("All bases");
                level(100);
                reset();
              }}
            >
              No matches · clear filters
            </button>
          )}
          <div
            key={[type, stat, cap, mixed, variant, pure].join("-")}
            className={s.baseList}
          >
            {list.slice(0, limit).map((b, i) => (
              <button
                key={b.id}
                aria-pressed={base.id === b.id}
                onClick={() => {
                  select(b.id);
                  filter("All");
                }}
              >
                <small>#{i + 1}</small>
                <Thumb src={b.image} />
                <span>
                  {b.name}
                  <small>
                    {b.level ? "Requires level " + b.level : "No level listed"}
                  </small>
                </span>
                <b>{+b[stat].toFixed(1)}</b>
              </button>
            ))}
          </div>
          {list.length > limit && (
            <button onClick={() => more(limit + 10)}>Show more bases</button>
          )}
        </section>
        {base && (
          <section className={s.panel}>
            <div className={s.identity}>
              <Thumb src={base.image} />
              <div>
                <small>
                  {type +
                    (base.level
                      ? " · Requires level " + base.level
                      : " · No level listed")}
                </small>
                <h2>{base.name}</h2>
                <small>
                  {metrics
                    .filter((k) => k !== "level" && base[k])
                    .map((k) => stats[k] + " " + +base[k].toFixed(1))
                    .join(" · ") || "No base DPS or defence listed"}
                </small>
              </div>
            </div>
            <a
              className={s.primary}
              href={"/tools/item-analyzer?base=" + encodeURIComponent(base.id)}
            >
              Plan a craft on this base →
            </a>
            <a
              href={
                "/database/augments?view=forge&q=" +
                encodeURIComponent(base.name)
              }
            >
              Find Runeforging recipes ↗
            </a>
            <h3>3 · Explore possible modifiers</h3>
            <div className={s.chips}>
              {[
                "All",
                ...Object.keys(goals).filter((g) =>
                  pool.some((m) => goals[g].test(m.text)),
                ),
              ].map((g) => (
                <button
                  key={g}
                  aria-pressed={goal === g}
                  onClick={() => filter(g)}
                >
                  {g}
                </button>
              ))}
            </div>
            <small role="status">
              {tiers.length +
                " modifier groups · highest item level first within each group. Modifiers that share a group cannot roll together."}
            </small>
            <div key={base.id + goal} className={s.scroll}>
              {tiers.map((group) => {
                const top = group[0];
                return (
                  <details key={base.id + goal + top.id} className={s.mod}>
                    <summary>
                      {top.text}
                      <small>
                        {top.side} · {group.length} options · item level{" "}
                        {group.at(-1)!.level}–{top.level}
                      </small>
                    </summary>
                    {group.map((m) => (
                      <p key={m.id}>
                        <strong>
                          ilvl {m.level} · {m.name}
                        </strong>
                        <br />
                        {m.text}
                      </p>
                    ))}
                  </details>
                );
              })}
            </div>
            <a rel="nofollow" href={"/database/modifiers?base=" + encodeURIComponent(base.id)}>
              View full modifier pool ↗
            </a>
          </section>
        )}
      </div>
      <div className={s.guide}>
        <h2>How to compare bases</h2>
        <p>
          Choose a slot and rank its base stats before modifiers. The character
          level filter checks the equip requirement. Hybrid only shows bases
          with more than one defence. Item level determines which modifier tiers
          can roll.
        </p>
        <p>
          Pick a base to see its modifiers, then open the crafting assistant to
          check a target. Some variants share a name but have different
          requirements.
        </p>
      </div>
    </section>
  );
}
