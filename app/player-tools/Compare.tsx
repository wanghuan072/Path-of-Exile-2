"use client";
import { useState } from "react";
import type { Base, ToolData } from "./context.mjs";
import { analyse } from "./engine.mjs";
import { weapon } from "./checks.mjs";
import { readStats } from "./gear";
import { clipboardIssue, modifierLines, incompleteRolls } from "./plan";
import { Thumb } from "./Thumb";
import s from "./tools.module.css";
const samples = [
  'Rarity: Rare\nDusk Shell\nVile Robe\n--------\nEnergy Shield: 256 (augmented)\n--------\nItem Level: 80\n--------\n{ Prefix Modifier "Incandescent" }\n+85 to maximum Energy Shield\n{ Suffix Modifier "of the Ice" }\n+38% to Cold Resistance\n{ Suffix Modifier "of Magma" }\n+38% to Fire Resistance',
  'Rarity: Rare\nDawn Shell\nVile Robe\n--------\nEnergy Shield: 266 (augmented)\n--------\nItem Level: 80\n--------\n{ Prefix Modifier "Resplendent" }\n+95 to maximum Energy Shield\n{ Suffix Modifier "of Magma" }\n+40% to Fire Resistance\n{ Suffix Modifier "of the Virtuoso" }\n+32 to Intelligence',
];
export function Compare({
  bases,
  pools,
  mods,
  plan,
  texts,
  set,
}: {
  bases: (Base & { image?: string })[];
  plan: (v: string) => void;
  texts: string[];
  set: (v: string[]) => void;
} & Pick<ToolData, "pools" | "mods">) {
  const [priority, focus] = useState("");
  const items = texts.map((t) => {
    const error = clipboardIssue(t);
    const item = error ? null : analyse(t, bases, pools, mods);
    const stats = readStats(error ? "" : t);
    const dps = error ? null : weapon(t);
    if (dps) stats.set("Weapon DPS", +dps.total.toFixed(2));
    const issue =
      error ||
      (!t.trim()
        ? "Paste one item to compare."
        : !item?.base
          ? "Copy a complete English equipment item, including the base name."
          : item.flags.some((f) => /^unidentified/i.test(f))
            ? "Identify this item first."
            : !Number.isInteger(item.level) ||
                item.level < 1 ||
                item.level > 100
              ? "Missing or invalid item level."
              : "");
    const slots =
      item?.base &&
      item.free &&
      !item.flags.length &&
      item.affixes.every((a) => a.group) &&
      !incompleteRolls(
        item,
        pools[item.base.pool].map((i) => mods[i]),
        modifierLines(t),
      )
        ? item.free
        : null;
    return { item, stats, issue, slots };
  });
  const [a, b] = items;
  const matches =
    !a.issue && !b.issue && a.item?.base?.type === b.item?.base?.type;
  const comparable = a.stats.size > 0 && b.stats.size > 0;
  if (comparable && a.slots && b.slots && a.item?.rarity === b.item?.rarity) {
    for (const entry of [a, b]) {
      entry.stats.set("Open prefixes", entry.slots!.prefix);
      entry.stats.set("Open suffixes", entry.slots!.suffix);
    }
  }
  const keys = [...new Set([...a.stats.keys(), ...b.stats.keys()])];
  const delta = (k: string) =>
    +((b.stats.get(k) ?? 0) - (a.stats.get(k) ?? 0)).toFixed(2);
  const primary = keys.includes(priority) ? priority : keys[0];
  const losses = keys.filter((k) => delta(k) < 0);
  function update(next: string[]) {
    set(next);
    focus("");
  }
  return (
    <section className={s.panel}>
      <div className={s.row}>
        <h2>Is the new item an upgrade?</h2>
        <div className={s.chips}>
          <button onClick={() => update(samples)}>Try two robes</button>
          <button onClick={() => set([texts[1], texts[0]])}>Swap</button>
          <button onClick={() => update(["", ""])}>Clear both</button>
        </div>
      </div>
      <p>
        Copy two items of the same equipment type with Ctrl + Alt + C. Pick the
        stat you care about to see what you gain and give up.
      </p>
      <div className={s.duo}>
        {items.map(({ item, issue }, i) => (
          <div key={i}>
            <div className={s.identity}>
              <Thumb src={item?.base?.image} />
              <div>
                <strong>{i ? "B · New item" : "A · Equipped"}</strong>
                <small>
                  {issue || item?.base?.name + " · ilvl " + item?.level}
                </small>
              </div>
            </div>
            <textarea
              rows={5}
              autoComplete="off"
              aria-label={i ? "New equipment" : "Equipped item"}
              placeholder="Paste English item text"
              value={texts[i]}
              onChange={(e) =>
                update(texts.map((t, j) => (i === j ? e.target.value : t)))
              }
            />
            <div className={s.chips}>
              <button disabled={!!issue} onClick={() => plan(texts[i])}>
                Check crafting options
              </button>
              <button
                disabled={!texts[i]}
                onClick={() => update(texts.map((t, j) => (j === i ? "" : t)))}
              >
                Clear
              </button>
            </div>
          </div>
        ))}
      </div>
      {!a.issue && !b.issue && !matches && (
        <p role="alert">
          These are different equipment types. Compare like with like.
        </p>
      )}
      {matches &&
        (!comparable ? (
          <p>
            At least one item has no recognised stats. Check the original item
            text.
          </p>
        ) : (
          <>
            <div className={s.chips}>
              <small>My priority</small>
              {keys.map((k) => (
                <button
                  key={k}
                  aria-pressed={primary === k}
                  onClick={() => focus(k)}
                >
                  {k}
                </button>
              ))}
            </div>
            <div className={s.verdict} role="status">
              <strong>
                {delta(primary) > 0
                  ? "B improves " + primary + " by " + delta(primary)
                  : delta(primary) < 0
                    ? "Keep A for " +
                      primary +
                      " · B loses " +
                      Math.abs(delta(primary))
                    : "No change in " + primary}
              </strong>
              <p>
                {losses.length
                  ? "Check before swapping · " +
                    losses.map((k) => k + " " + delta(k)).join(" · ")
                  : "No losses among the displayed stats."}
              </p>
            </div>
            <div className={s.compare}>
              <div>
                <strong>Stat</strong>
                <b>A</b>
                <b>B</b>
                <b>B − A</b>
              </div>
              {keys.map((k) => (
                <div key={k}>
                  <span>{k}</span>
                  <span>{a.stats.get(k) ?? "—"}</span>
                  <span>{b.stats.get(k) ?? "—"}</span>
                  <strong data-gain={Math.sign(delta(k))}>
                    {(delta(k) > 0 ? "+" : "") + delta(k)}
                  </strong>
                </div>
              ))}
            </div>
            <small>
              Only recognised English lines are compared. A dash counts as zero
              for this comparison. Defences use the item panel. Attribute
              bonuses, conditions, character caps and skill damage are not
              calculated. Check other modifiers before swapping.
            </small>
          </>
        ))}
    </section>
  );
}
