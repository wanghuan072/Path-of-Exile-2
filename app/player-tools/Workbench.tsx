"use client";
import {
  nextCraft,
  craftingBases,
  clipboardIssue,
  modifierLines,
  incompleteRolls,
} from "./plan";
import { requestAssistant } from "../Chat";
import { goals, targets } from "./browse";
import { exchange, type Book } from "./prices";
import { obstruction, planState, type Draft } from "./simulation";
import { Planner } from "./Planner";
import { Compare } from "./Compare";
import { Supplies } from "./Supplies";
import { potential, type Supply } from "./gear";
import { Dps } from "./Advanced";
import { weapon } from "./checks.mjs";
import { Thumb } from "./Thumb";
import { useMemo, useState } from "react";
import { Sparkles, ClipboardPaste } from "lucide-react";
import { analyse } from "./engine.mjs";
import type { Base, ToolData } from "./context.mjs";
import s from "./tools.module.css";

type IllustratedBase = Base & { image?: string };
function Ask({ draft }: { draft: string }) {
  return (
    <button
      type="button"
      className={s.ask}
      aria-haspopup="dialog"
      onClick={() => requestAssistant({draft,context:[]})}
    >
      <Sparkles size={15} /> Ask AI
    </button>
  );
}
const examples = [
  {
    name: "Vile Robe",
    label: "Add life",
    rarity: "Rare",
    lines: [
      '{ Suffix Modifier "of the Virtuoso" }',
      "+32 to Intelligence",
      '{ Suffix Modifier "of Magma" }',
      "+38% to Fire Resistance",
      '{ Prefix Modifier "Incandescent" }',
      "+85 to maximum Energy Shield",
    ],
    goal: "Life",
  },
  {
    name: "Gemini Bow",
    label: "Add attack speed",
    rarity: "Magic",
    lines: ['{ Prefix Modifier "Flaring" }', "Adds 32 to 54 Physical Damage"],
    goal: "Attack Speed",
  },
  {
    name: "Ruby Ring",
    label: "Check a full suffix",
    rarity: "Rare",
    lines: [
      '{ Prefix Modifier "Virile" }',
      "+130 to maximum Life",
      '{ Suffix Modifier "of Magma" }',
      "+38% to Fire Resistance",
      '{ Suffix Modifier "of the Ice" }',
      "+38% to Cold Resistance",
      '{ Suffix Modifier "of the Lightning" }',
      "+38% to Lightning Resistance",
    ],
    goal: "Attributes",
  },
];
export function Analyzer({
  bases,
  pools,
  mods,
  materials,
  supplies,
  baseId,
  initialLevel,
  book,
}: Pick<ToolData, "pools" | "mods"> & {
  bases: IllustratedBase[];
  supplies: Supply[];
  materials: { name: string; image?: string; href: string }[];
  baseId?: string;
  initialLevel?: string;
  book: Book;
}) {
  const lookup = useMemo(() => craftingBases(bases), [bases]);
  const selected = bases.find((b) => b.id === baseId);
  const [view, mode] = useState(
      selected ? "base" : bases.length ? "sample" : "paste",
    ),
    [comparison, compare] = useState(["", ""]),
    [sample, choose] = useState(0),
    [text, edit] = useState(""),
    [ilvl, level] = useState(
      initialLevel === undefined
        ? "80"
        : /^\d{1,3}$/.test(initialLevel)
          ? initialLevel
          : "",
    ),
    [choices, setChoices] = useState<
      Record<string, { goal: string; targetId: string }>
    >({}),
    [texts, change] = useState(["", ""]),
    [manual, toggle] = useState([false, false]),
    [league, changeLeague] = useState(book.leagues[0]?.name ?? "");
  const [drafts, setDrafts] = useState<
    Record<string, { identity: string; draft: Draft }>
  >({});
  const ex = examples[sample];
  const key = view === "sample" ? "sample" + sample : view;
  const { goal, targetId } = choices[key] ?? {
    goal: view === "sample" ? ex.goal : "All",
    targetId: "",
  };
  function select(id: string) {
    setChoices((prev) => ({ ...prev, [key]: { goal, targetId: id } }));
  }
  const blank = view === "base";
  const raw =
    view === "sample"
      ? [
          "Rarity: " + ex.rarity,
          ex.name,
          "--------",
          "Item Level: 80",
          "--------",
          ...ex.lines,
        ].join("\n")
      : text;
  const issue = view === "paste" ? clipboardIssue(raw) : "";
  const item =
    blank && selected
      ? {
          base: selected,
          level: Number(ilvl),
          rarity: "Normal",
          title: selected.name,
          quality: NaN,
          flags: [],
          stats: [],
          affixes: [],
          prefix: 0,
          suffix: 0,
          free: null,
          candidates: [],
          status: "",
          dps: null,
        }
      : issue || view === "dps"
        ? null
        : analyse(raw, lookup, pools, mods);
  const rolls = item?.affixes.length ? modifierLines(raw) : [];
  const pool =
    item?.base &&
    ["Magic", "Rare", "Normal"].includes(item.rarity) &&
    !item.flags.length
      ? pools[item.base.pool].map((i) => mods[i])
      : [];
  const incomplete = !!item && incompleteRolls(item, pool, rolls);
  const full =
    item?.rarity === "Rare" &&
    item.free?.prefix === 0 &&
    item.free.suffix === 0;
  const ready =
    blank || (item?.free && !incomplete && item.affixes.every((a) => a.group));
  const identity = JSON.stringify([
    item?.base?.id,
    item?.level,
    blank ? "" : raw,
  ]);
  const draft: Draft =
    drafts[key]?.identity === identity
      ? drafts[key].draft
      : { goals: [], history: [] };
  const simulation =
    ready &&
    item &&
    !full &&
    pool.length &&
    Number.isInteger(item.level) &&
    item.level > 0 &&
    item.level <= 100
      ? planState(item, draft, item.level)
      : null;
  function resetDraft(slot: string) {
    setDrafts((prev) => {
      if (!prev[slot]) return prev;
      const next = { ...prev };
      delete next[slot];
      return next;
    });
  }
  const groups = ready && !full ? targets(pool, goal) : [];
  const displayed = groups.map(
    (group) =>
      group.find((m) => m.level <= (item?.level ?? 0)) ?? group.at(-1)!,
  );
  const group =
    groups.find((g) => g.some((m) => m.id === targetId)) ??
    (simulation && groups.find((_, i) => !simulation.reason(displayed[i]))) ??
    groups[0] ??
    [];
  const needsGoal =
    view === "paste" && !targetId && goal === "All" && groups.length > 0;
  const target = needsGoal
    ? undefined
    : (group.find((m) => m.id === targetId) ??
      group.find((m) => m.level <= (item?.level ?? 0)) ??
      group.at(-1));
  const active =
    simulation && (draft.goals.length || draft.history.length)
      ? simulation
      : null;
  const firstStep = active?.plan.steps[0];
  const availableOmen = firstStep
    ? supplies.find(
        (m) =>
          m.kind === "omen" &&
          m.orb === firstStep.orb &&
          m.side === firstStep.roll.side,
      )
    : undefined;
  const plan = item
    ? nextCraft(item, target, { blank, needsGoal, incomplete })
    : null;
  const { quote } = useMemo(() => exchange(book, league), [book, league]);
  const damage = !issue && view === "paste" ? weapon(text) : null;
  function reset(next: string) {
    setChoices((prev) => ({ ...prev, [key]: { goal: next, targetId: "" } }));
  }
  function orb(n: string, action: string) {
    const m = materials.find((x) => x.name === n),
      price = quote(n, "Exalted Orb");
    const content = (
      <>
        <Thumb src={m?.image} />
        <span>
          <span>{action + " · " + n}</span>
          <small>
            {n === "Exalted Orb"
              ? "1 Exalted Orb"
              : price
                ? "≈ " + Number(price.rate.toPrecision(4)) + " Exalted Orb"
                : "No price for this league"}
          </small>
        </span>
      </>
    );
    return m?.href ? (
      <a className={s.material} rel={m.href.includes("?") ? "nofollow" : undefined} href={m.href}>
        {content}
      </a>
    ) : (
      <div className={s.material}>{content}</div>
    );
  }
  return (
    <>
      <div className={s.mode}>
        {selected && (
          <button
            aria-pressed={blank}
            onClick={() => {
              mode("base");
            }}
          >
            Selected base
          </button>
        )}
        <button
          aria-pressed={view === "sample"}
          onClick={() => {
            mode("sample");
          }}
        >
          Try examples
        </button>
        <button
          aria-pressed={view === "paste"}
          onClick={() => {
            mode("paste");
          }}
        >
          Paste from game
        </button>
        <button
          aria-pressed={view === "compare"}
          onClick={() => mode("compare")}
        >
          Compare gear
        </button>
        <button aria-pressed={view === "dps"} onClick={() => mode("dps")}>
          Compare weapon DPS
        </button>
        <a rel="nofollow" href="/database/items?view=rankings">Browse base rankings ↗</a>
      </div>
      {baseId && !selected && (
        <p role="alert">
          This base is unavailable. Choose a current base in the database.
        </p>
      )}
      {!bases.length && (
        <p role="alert">
          Equipment data unavailable. Weapon comparison is still available.
        </p>
      )}
      <div hidden={view !== "dps"}>
        <Dps
          texts={texts}
          change={change}
          manual={manual}
          toggle={toggle}
          weapons={bases.filter((b) => b.pdps > 0)}
        />
      </div>
      {view === "compare" && (
        <Compare
          texts={comparison}
          set={compare}
          bases={lookup}
          mods={mods}
          pools={pools}
          plan={(v) => {
            if (v !== text) resetDraft("paste");
            edit(v);
            mode("paste");
            setChoices((old) => ({
              ...old,
              paste: { goal: "All", targetId: "" },
            }));
          }}
        />
      )}
      {view !== "dps" && view !== "compare" && (
        <>
          {view === "sample" && (
            <div className={s.samples}>
              {examples.map((e, i) => (
                <button
                  key={e.name}
                  aria-pressed={sample === i}
                  onClick={() => {
                    choose(i);
                  }}
                >
                  <Thumb src={bases.find((b) => b.name === e.name)?.image} />
                  <span>
                    {e.name}
                    <small>{e.label}</small>
                  </span>
                </button>
              ))}
            </div>
          )}
          {view === "paste" && (
            <div className={s.panel}>
              <label>
                <span className={s.inputTitle}>
                  <ClipboardPaste size={18} />
                  Hover one English item · Ctrl + Alt + C
                </span>
                <textarea
                  rows={6}
                  autoComplete="off"
                  placeholder="Paste the advanced item text here"
                  value={text}
                  onChange={(e) => {
                    resetDraft("paste");
                    edit(e.target.value);
                    reset("All");
                  }}
                />
              </label>
              <div className={s.row}>
                <small>Parsed locally. Ask AI opens a draft for review.</small>
                <button
                  onClick={() => {
                    resetDraft("paste");
                    edit("");
                    reset("All");
                  }}
                >
                  Clear
                </button>
              </div>
              {(issue || text.trim()) && !item && !damage && (
                <p role="status">
                  {issue ||
                    "Copy one item with its rarity, base name and section dividers. Use the English client and Ctrl + Alt + C."}
                </p>
              )}
              {item?.base && (
                <div className={s.chips}>
                  {["A", "B"].map((letter, i) => (
                    <button
                      key={letter}
                      onClick={() => {
                        compare(comparison.map((t, j) => (j === i ? text : t)));
                        mode("compare");
                      }}
                    >
                      {(comparison[i] ? "Replace " : "Compare as ") +
                        letter +
                        (i ? " · New item" : " · Equipped")}
                    </button>
                  ))}
                </div>
              )}
              {damage && (
                <div className={s.row}>
                  <strong>{damage.total.toFixed(2) + " DPS"}</strong>
                  {["A", "B"].map((slot, i) => (
                    <button
                      key={slot}
                      onClick={() => {
                        change(texts.map((t, j) => (j === i ? text : t)));
                        toggle(manual.map((m, j) => (i === j ? false : m)));
                        mode("dps");
                      }}
                    >
                      {(texts[i] || manual[i]
                        ? "Replace Weapon "
                        : "Use as Weapon ") + slot}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {item && plan && (
            <div className={s.builder}>
              <section className={s.panel}>
                <div className={s.identity}>
                  <Thumb src={item.base?.image} />
                  <div>
                    <small>
                      {view === "sample"
                        ? "Example item"
                        : blank
                          ? "Blank base"
                          : "Your item"}
                    </small>
                    <h2>{item.base?.name || item.title || "Unknown base"}</h2>
                    <small>
                      {[
                        item.rarity,
                        item.level ? "ilvl " + item.level : "",
                        ...item.flags,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </div>
                </div>
                {blank && (
                  <>
                    <label>
                      Item level · set this to match your base
                      <input
                        type="number"
                        min="1"
                        max="100"
                        value={ilvl}
                        onChange={(e) => {
                          resetDraft("base");
                          level(e.target.value);
                        }}
                      />
                    </label>
                    <div className={s.chips}>
                      {[40, 60, 75, 80, 82].map((n) => (
                        <button
                          key={n}
                          aria-pressed={Number(ilvl) === n}
                          onClick={() => {
                            if (Number(ilvl) !== n) resetDraft("base");
                            level(String(n));
                          }}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                    <small>
                      Planning a normal item with no explicit modifiers. Paste
                      existing equipment for its actual slots.
                    </small>
                  </>
                )}
                {item.free && ready && !item.flags.length && (
                  <div className={s.free}>
                    <div>
                      Open prefixes <strong>{item.free.prefix}</strong>
                    </div>
                    <div>
                      Open suffixes <strong>{item.free.suffix}</strong>
                    </div>
                  </div>
                )}
                {item.affixes.length > 0 && <h3>Existing modifiers</h3>}
                {item.affixes.map((m, i) => {
                  const tier = ready
                    ? potential(m, pool, item.level)
                    : undefined;
                  return (
                    <div key={i} className={s.affix}>
                      <small>{m.side}</small>
                      <span>
                        <span>{m.name || "Unresolved"}</span>
                        {rolls[i]?.map((line, j) => (
                          <span key={j} className={s.roll}>
                            {line}
                          </span>
                        ))}
                      </span>
                      {tier ? (
                        <span className={s.tier}>
                          <b>
                            {tier.rank === 1
                              ? "Top range"
                              : tier.canImprove
                                ? "Higher tier possible"
                                : "Best at this ilvl"}
                          </b>
                          <span>
                            {"Rank " +
                              tier.rank +
                              " / " +
                              tier.total +
                              " · " +
                              tier.current.text}
                          </span>
                          {tier.rank > 1 && (
                            <span>
                              {"Top · ilvl " +
                                tier.best.level +
                                " · " +
                                tier.best.text}
                            </span>
                          )}
                        </span>
                      ) : m.tier ? (
                        <b>{"T" + m.tier}</b>
                      ) : null}
                    </div>
                  );
                })}
                {ready && item.affixes.length > 0 && (
                  <small>
                    Rank compares ordinary tiers of the same effect by required
                    level. A better tier replaces the current one. It cannot
                    stack with it.
                  </small>
                )}
                {item.stats.map((line, i) => (
                  <small key={i}>{line}</small>
                ))}
                {view === "paste" &&
                  item.base &&
                  item.rarity === "Normal" &&
                  item.level > 0 &&
                  item.level <= 100 &&
                  pool.length > 0 &&
                  !item.flags.length && (
                    <a
                      className={s.primary}
                      rel="nofollow" href={
                        "/tools/item-analyzer?base=" +
                        encodeURIComponent(item.base.id) +
                        "&ilvl=" +
                        item.level
                      }
                    >
                      Plan on this blank base →
                    </a>
                  )}
                {view === "paste" && item.base && text.length <= 5900 && (
                  <Ask
                    draft={
                      "How can I improve this item without losing useful modifiers?\n" +
                      text
                    }
                  />
                )}
                {item.base && item.level > 0 && item.level <= 100 && (
                  <a
                    rel="nofollow" href={
                      "/database/modifiers?base=" +
                      encodeURIComponent(item.base.id) +
                      "&ilvl=" +
                      item.level
                    }
                  >
                    Inspect modifier pool ↗
                  </a>
                )}
              </section>
              <section className={s.panel}>
                {!!groups.length && (
                  <>
                    <h3>What do you want to add?</h3>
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
                          onClick={() => reset(g)}
                        >
                          {g}
                        </button>
                      ))}
                    </div>
                    {(displayed.length > 1 || needsGoal) && (
                      <label>
                        Target modifier
                        <select
                          autoComplete="off"
                          value={
                            needsGoal
                              ? ""
                              : (displayed[groups.indexOf(group)]?.id ?? "")
                          }
                          onChange={(e) => select(e.target.value)}
                        >
                          {needsGoal && (
                            <option value="" disabled>
                              Choose a modifier
                            </option>
                          )}
                          {displayed.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.side +
                                " · " +
                                m.text
                                  .replace(
                                    /\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)/g,
                                    "#",
                                  )
                                  .replace(/^\+?#%? (?:to )?/i, "")}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {target && (
                      <label>
                        {target.side + " · target tier"}
                        <select
                          autoComplete="off"
                          value={target.id}
                          onChange={(e) => select(e.target.value)}
                        >
                          {group.map((m) => (
                            <option key={m.id} value={m.id}>
                              {"ilvl " + m.level + " · " + m.text}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </>
                )}
                <div className={s.verdict} role="status">
                  {active ? (
                    <>
                      <strong>
                        {"Current plan · " +
                          active.plan.done.length +
                          " / " +
                          draft.goals.length +
                          " targets"}
                      </strong>
                      {target && (
                        <small>
                          {target.text +
                            " · " +
                            (active.reason(target) || "Available to add below")}
                        </small>
                      )}
                      {firstStep ? (
                        <p>
                          {"Next · " +
                            (draft.useOmen && availableOmen
                              ? availableOmen.name + " + "
                              : "") +
                            firstStep.orb +
                            " for " +
                            firstStep.roll.text +
                            ". Review the route below before applying a preview."}
                        </p>
                      ) : (
                        <p>
                          {active.plan.blocked.length
                            ? "No open route. Undo or change your targets."
                            : "No pending steps. Choose another target or reset the plan."}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <strong data-risk={plan.orb ? "Possible" : "Watch"}>
                        {plan.title}
                      </strong>
                      {target && (
                        <small>
                          {target.text + " · requires ilvl " + target.level}
                        </small>
                      )}
                      <p>{plan.reason}</p>
                      {plan.orb && orb(plan.orb, "Next step")}
                      {plan.alternative && orb(plan.alternative, "Alternative")}
                    </>
                  )}
                </div>
                {!active && plan.orb && (
                  <small>
                    Possible outcome only. One orb does not guarantee the
                    selected tier. Check the new item after each step.
                  </small>
                )}
              </section>
            </div>
          )}
          {item && simulation && (
            <Planner
              draft={draft}
              simulation={simulation}
              omen={availableOmen}
              save={(next) => {
                if (
                  target &&
                  !targetId &&
                  next.goals.length > draft.goals.length
                )
                  select(target.id);
                setDrafts((prev) => ({
                  ...prev,
                  [key]: { identity, draft: next },
                }));
              }}
              leagues={book.leagues.map((l) => l.name)}
              changeLeague={changeLeague}
              initial={item}
              level={item.level}
              target={target}
              pool={pool}
              materials={[
                ...supplies,
                ...materials.map((m) => ({ ...m, kind: "orb", id: m.name })),
              ]}
              league={league}
              price={(n) =>
                n === "Exalted Orb" ? 1 : quote(n, "Exalted Orb")?.rate
              }
            />
          )}
          {item?.base &&
            ready &&
            (target || full) &&
            pool.length > 0 &&
            plan &&
            item.level > 0 &&
            item.level <= 100 &&
            Number.isInteger(item.level) && (
              <Supplies
                key={key + item.base.id + (target?.id ?? "full") + item.rarity}
                rows={supplies}
                type={item.base.type}
                rarity={active?.current.rarity ?? item.rarity}
                target={target}
                goal={goal}
                pool={pool}
                occupied={(active?.current.affixes ?? item.affixes).flatMap(
                  (a) => a.group?.split(", ") ?? [],
                )}
                price={(n) => quote(n, "Exalted Orb")?.rate}
                canAdd={
                  active && target
                    ? !obstruction(active.current, target, item.level)
                    : !!plan.orb
                }
              />
            )}
          {item && plan && pool.length > 0 && ready && (
            <section className={s.panel}>
              <div className={s.row}>
                <h3>What could I lose?</h3>
                {!simulation && book.leagues.length > 0 && (
                  <label>
                    Price league
                    <select
                      value={league}
                      onChange={(e) => changeLeague(e.target.value)}
                    >
                      {book.leagues.map((l) => (
                        <option key={l.name} value={l.name}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              {blank ? (
                <p>
                  A normal base has no explicit modifiers to lose. Check the
                  base and item level before committing materials.
                </p>
              ) : (
                <>
                  <p>
                    To preserve current modifiers, avoid random removal.
                    Annulment removes one modifier. A Chaos Orb replaces a
                    random modifier on rare gear. Neither lets you pick the one
                    to remove.
                  </p>
                  <div className={s.modGrid}>
                    {orb("Orb of Annulment", "Removal risk")}
                    {orb("Chaos Orb", "Replacement risk")}
                  </div>
                </>
              )}
              <small>
                General risks, not a list of usable orbs.{" "}
                <a href="/market">Market estimates ↗</a> show a single use based
                on historical trades, not the total cost of hitting a target.
              </small>
            </section>
          )}
        </>
      )}
    </>
  );
}
