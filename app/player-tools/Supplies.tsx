"use client";
import { useState } from "react";
import { materialOptions, shape, type Supply } from "./gear";
import type { Mod } from "./context.mjs";
import { goals } from "./browse";
import { Thumb } from "./Thumb";
import s from "./tools.module.css";

export function Supplies({
  rows,
  type,
  rarity,
  target,
  pool,
  occupied,
  goal,
  price,
  canAdd,
}: {
  rows: Supply[];
  type: string;
  rarity: string;
  target?: Mod;
  pool: Mod[];
  occupied: string[];
  goal: string;
  price: (n: string) => number | undefined;
  canAdd: boolean;
}) {
  const [family, setFamily] = useState(target ? "Suggested" : "Runes"),
    [limit, show] = useState(4);
  const options = materialOptions(
    rows,
    type,
    rarity,
    target,
    pool,
    occupied,
  ).filter((r) => r.kind === "rune" || canAdd);
  const relevant = (r: (typeof options)[number]) =>
    r.kind === "omen" ||
    (target && shape(r.effect) === shape(target.text)) ||
    (goals[goal]?.test(r.effect) ?? false);
  const tabs = !target
    ? ["Runes"]
    : ["Suggested", "Essences", "Omens", "Runes"];
  const selected = options
    .filter((r) =>
      family === "Suggested"
        ? relevant(r)
        : family === "Essences"
          ? ["upgrade", "replace"].includes(r.kind)
          : family === "Omens"
            ? r.kind === "omen"
            : r.kind === "rune",
    )
    .sort(
      (a, b) =>
        Number(b.kind === "omen") - Number(a.kind === "omen") ||
        Number(relevant(b)) - Number(relevant(a)) ||
        Number(a.kind === "rune") - Number(b.kind === "rune") ||
        (price(a.name) ?? Infinity) - (price(b.name) ?? Infinity) ||
        a.name.localeCompare(b.name),
    );
  return (
    <section className={s.panel}>
      <div className={s.row}>
        <h3>Materials for this item</h3>
        <small>{type + " · " + rarity}</small>
      </div>
      <p>
        {target
          ? "Suggestions match your effect or affix side. Check the exact result below. Other tabs show alternatives for this slot."
          : "All affix slots are filled. A compatible empty socket may still accept a rune."}
      </p>
      <div className={s.chips}>
        {tabs.map((t) => (
          <button
            aria-pressed={family === t}
            key={t}
            onClick={() => {
              setFamily(t);
              show(4);
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {!rows.length ? (
        <p>Material data unavailable for this version.</p>
      ) : !selected.length ? (
        <p role="status">
          {family === "Essences" && rarity === "Rare"
            ? "Standard essences require magic equipment. No verified rare replacement matches this slot."
            : family === "Omens"
              ? "No verified prefix or suffix omen for this step."
              : "No verified match. Check other categories or choose another target."}
        </p>
      ) : (
        <div className={s.supplyGrid}>
          {selected.slice(0, limit).map((r) => {
            const value = price(r.name),
              path =
                r.kind === "rune"
                  ? "augments"
                  : r.kind === "omen"
                    ? "omens"
                    : "essences";
            return (
              <article className={s.material} key={r.id}>
                <Thumb src={r.image} />
                <div>
                  <a
                    rel="nofollow" href={
                      "/database/" + path + "?q=" + encodeURIComponent(r.name)
                    }
                  >
                    {r.name + " ↗"}
                  </a>
                  <strong>{r.effect}</strong>
                  <small>{r.note}</small>
                  <small>
                    {value
                      ? "≈ " + Number(value.toPrecision(4)) + " Exalted Orb"
                      : "Price unavailable"}
                  </small>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {selected.length > limit && (
        <button onClick={() => show(limit + 8)}>Show more materials</button>
      )}
      <small>
        Only verified slot effects are listed. Check item restrictions and
        sockets in game. Prices use the selected league below.
      </small>
    </section>
  );
}
