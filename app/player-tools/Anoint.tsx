"use client";
import { useMemo, useState } from "react";
import type { Recipe } from "./context.mjs";
import type { IconFrame } from "../tree-reference";
import { goals, recipeCost, shortage } from "./browse";
import { recipesFor } from "./engine.mjs";
import { exchange, units, type Book } from "./prices";
import { Thumb } from "./Thumb";
import s from "./tools.module.css";

export function Anoint({
  recipes,
  images,
  atlas,
  book,
}: {
  recipes: (Recipe & { frame?: IconFrame })[];
  images: Record<string, string | undefined>;
  atlas?: string;
  book: Book;
}) {
  const [query, search] = useState(""),
    [slots, set] = useState(["", "", ""]),
    [league, choose] = useState(book.leagues[0]?.name ?? ""),
    [unit, priceIn] = useState(units[0]),
    [limit, show] = useState(6);
  const names = useMemo(
    () => [...new Set(recipes.flatMap((r) => r.liquids))].sort(),
    [recipes],
  );
  const { quote } = useMemo(() => exchange(book, league), [book, league]);
  const [goal, filter] = useState("All"),
    [cheap, sort] = useState(false);
  const [inventory, switchMode] = useState(false),
    [stock, save] = useState<Record<string, number>>({}),
    [buy, allowBuy] = useState(false);
  const count = Object.values(stock).reduce((s, n) => s + n, 0);
  function adjust(n: string, delta: number) {
    save((old) => ({
      ...old,
      [n]: Math.min(3, Math.max(0, (old[n] || 0) + delta)),
    }));
    show(6);
  }
  function changeMode(on: boolean) {
    switchMode(on);
    find("");
    sort(false);
  }
  const missing = (r: Recipe) => shortage(r.liquids, stock);
  const cost = (r: Recipe) =>
    recipeCost(inventory ? missing(r) : r.liquids, unit, quote);
  const rows = recipesFor(recipes, query, inventory ? [] : slots)
    .filter((r) => !inventory || missing(r).length <= (buy ? 1 : 0))
    .filter((r) => !goals[goal] || goals[goal].test(r.effect))
    .sort((a, b) => {
      const x = cheap ? cost(a) : 0,
        y = cheap ? cost(b) : 0;
      return (
        (inventory ? missing(a).length - missing(b).length : 0) ||
        (Number.isFinite(x) ? x : Infinity) -
          (Number.isFinite(y) ? y : Infinity) ||
        a.name.localeCompare(b.name, "en")
      );
    });
  // Keep a single text child. Translation tools may replace the original text node.
  const heading = inventory
    ? count < 2
      ? "Add at least two bottles"
      : count === 2 && !buy
        ? "One bottle short. Select Include one missing to see your options."
        : rows.length
          ? rows.length + " matching recipes"
          : "No matches. Add a bottle or change the filters."
    : (query.trim() ? "“" + query.trim() + "” · " : "") +
      (rows.length === 1
        ? "Matching passive"
        : rows.length
          ? rows.length + " recipes"
          : slots.some(Boolean)
            ? "No recipe for these slots. Change a bottle or reset."
            : "No matching passive. Try a different name or effect.");
  const nextSlot = slots.indexOf("");
  const chosen = slots.filter(Boolean).length;
  const possible = new Set(rows.map((r) => r.liquids[nextSlot]));
  const replacements =
    chosen && !rows.length
      ? recipes
          .filter(
            (r) =>
              r.liquids.filter((n, i) => slots[i] && slots[i] !== n).length ===
              1,
          )
          .sort(
            (a, b) =>
              b.liquids.findIndex((n, i) => slots[i] && slots[i] !== n) -
              a.liquids.findIndex((n, i) => slots[i] && slots[i] !== n),
          )
          .slice(0, 3)
      : [];

  function pick(values: string[]) {
    filter("All");
    search("");
    set(values);
    show(6);
  }
  function find(v: string) {
    filter("All");
    search(v);
    set(["", "", ""]);
    show(6);
  }
  return (
    <>
      <div className={s.mode} id="emotions">
        <button
          aria-pressed={!inventory}
          onClick={() => {
            if (inventory) changeMode(false);
          }}
        >
          Find a passive
        </button>
        <button
          aria-pressed={inventory}
          onClick={() => {
            if (!inventory) changeMode(true);
          }}
        >
          My materials
        </button>
      </div>
      <div className={s.panel}>
        {inventory ? (
          <>
            <div className={s.row}>
              <h3>Which bottles do you own?</h3>
              <button
                onClick={() => {
                  save({});
                  find("");
                  allowBuy(false);
                  sort(false);
                }}
              >
                Clear inventory
              </button>
            </div>
            <p>
              Tap a bottle to add one. Order is automatic. Each recipe uses
              three bottles, so three of each is enough to check every recipe.
            </p>
            <div className={s.stock}>
              {names.map((n) => (
                <div key={n}>
                  <button
                    aria-label={"Add " + n}
                    disabled={stock[n] === 3}
                    aria-pressed={!!stock[n]}
                    onClick={() => adjust(n, 1)}
                  >
                    <Thumb src={images[n]} />
                    <span>{n}</span>
                    <b style={{ whiteSpace: "nowrap" }}>
                      {"×" + (stock[n] || 0)}
                    </b>
                  </button>
                  <button
                    aria-label={"Remove " + n}
                    disabled={!stock[n]}
                    onClick={() => adjust(n, -1)}
                  >
                    −
                  </button>
                </div>
              ))}
            </div>
            <div className={s.chips}>
              <button
                aria-pressed={!buy}
                onClick={() => {
                  allowBuy(false);
                  show(6);
                }}
              >
                Ready now
              </button>
              <button
                aria-pressed={buy}
                onClick={() => {
                  allowBuy(true);
                  show(6);
                }}
              >
                Include one missing
              </button>
              <button
                onClick={() => {
                  save({
                    "Liquid Envy": 1,
                    "Concentrated Liquid Suffering": 1,
                    "Concentrated Liquid Isolation": 1,
                  });
                  find("");
                  allowBuy(false);
                }}
              >
                Try three bottles
              </button>
            </div>
            <small>
              {count +
                " selected · Each option uses your original inventory. Viewing a recipe does not consume bottles."}
            </small>
          </>
        ) : (
          <>
            <div className={s.row}>
              <h3>Choose three emotions in order</h3>
              <button onClick={() => find("")}>Reset</button>
            </div>
            {nextSlot >= 0 && (
              <div>
                <small>
                  {"Tap a bottle to fill slot " +
                    (nextSlot + 1) +
                    ". Repeated bottles are allowed."}
                </small>
                <div className={s.bottles}>
                  {names.map((n) => (
                    <button
                      key={n}
                      disabled={chosen > 0 && !possible.has(n)}
                      title={
                        chosen > 0 && !possible.has(n)
                          ? n + " · No recipe with these slots"
                          : n
                      }
                      aria-label={"Add " + n}
                      onClick={() =>
                        pick(slots.map((v, i) => (i === nextSlot ? n : v)))
                      }
                    >
                      <Thumb src={images[n]} />
                    </button>
                  ))}
                </div>
              </div>
            )}
            <details open={chosen > 0}>
              <summary>
                {"Adjust individual slots · " + chosen + "/3 selected"}
              </summary>
              <div className={s.slots}>
                {slots.map((n, i) => (
                  <label key={i}>
                    <span className={s.row}>
                      {i + 1} · {["First", "Second", "Third"][i]}
                      {n && <Thumb src={images[n]} />}
                    </span>
                    <select
                      autoComplete="off"
                      translate="no"
                      aria-label={"Emotion " + (i + 1)}
                      value={n}
                      onChange={(e) =>
                        pick(
                          slots.map((x, j) => (j === i ? e.target.value : x)),
                        )
                      }
                    >
                      <option value="">Any emotion</option>
                      {names.map((x) => (
                        <option key={x} value={x}>
                          {x}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </details>
            {chosen > 0 && (
              <div className={s.mod} aria-live="polite">
                <strong>
                  {rows.length === 1
                    ? (chosen === 3 ? "Grants " : "Only possible passive · ") +
                      rows[0].name
                    : rows.length
                      ? rows.length + " possible passives"
                      : "These slots have no recipe"}
                </strong>
                {rows.length === 1 ? (
                  <p>{rows[0].effect}</p>
                ) : rows.length ? (
                  <small>
                    {
                      "Choose another highlighted bottle to narrow the results. Dimmed bottles have no matching recipe."
                    }
                  </small>
                ) : (
                  <>
                    {replacements.length ? (
                      <small>Tap a suggestion to replace one bottle.</small>
                    ) : (
                      <button
                        onClick={() =>
                          pick(
                            slots.map((n, i) =>
                              i === slots.findIndex(Boolean) ? n : "",
                            ),
                          )
                        }
                      >
                        Keep first selected bottle and rebuild
                      </button>
                    )}
                    <div className={s.chips}>
                      {replacements.map((r) => {
                        const i = r.liquids.findIndex(
                          (n, j) => slots[j] && slots[j] !== n,
                        );
                        return (
                          <button
                            key={r.id}
                            onClick={() =>
                              pick(
                                slots.map((n, j) =>
                                  i === j ? r.liquids[j] : n,
                                ),
                              )
                            }
                          >
                            {"Slot " +
                              (i + 1) +
                              " · " +
                              r.liquids[i] +
                              (chosen === 3 ? " → " + r.name : "")}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}
          </>
        )}
        <details>
          <summary>
            {"Search & prices · " + (league || "No market data") + " · " + unit}
          </summary>
          <input
            type="search"
            maxLength={120}
            aria-label="Passive name or effect"
            placeholder="Search passive name or effect"
            value={query}
            onChange={(e) => find(e.target.value)}
          />
          {book.leagues.length > 0 && (
            <div className={s.grid}>
              <label>
                League
                <select
                  autoComplete="off"
                  value={league}
                  onChange={(e) => choose(e.target.value)}
                >
                  {book.leagues.map((l) => (
                    <option key={l.name} value={l.name}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Price in
                <select
                  autoComplete="off"
                  value={unit}
                  onChange={(e) => priceIn(e.target.value)}
                >
                  {units.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <small>
            <a href="/market">Market estimates ↗</a> ·{" "}
            {book.end
              ? "24h ending " +
                new Date(book.end * 1000)
                  .toISOString()
                  .slice(0, 16)
                  .replace("T", " ") +
                " UTC · May use an intermediate currency."
              : "Exchange history unavailable."}
          </small>
        </details>
      </div>
      <div className={s.row}>
        <h2>Browse by effect</h2>
        <div className={s.chips}>
          {!inventory && (
            <button onClick={() => find("Cataclysm")}>Try Cataclysm</button>
          )}
          <button aria-pressed={cheap} onClick={() => sort(!cheap)}>
            {inventory ? "Lowest extra cost" : "Cheapest first"}
          </button>
        </div>
      </div>
      <div className={s.chips}>
        {["All", ...Object.keys(goals)].map((g) => (
          <button
            key={g}
            aria-pressed={goal === g}
            onClick={() => {
              find("");
              filter(g);
            }}
          >
            {g}
          </button>
        ))}
      </div>
      <h2 role="status">{heading}</h2>
      <div className={s.results}>
        {rows.slice(0, limit).map((r) => {
          const f = r.frame,
            total = cost(r);
          return (
            <article key={r.id} className={s.panel}>
              <div className={s.identity}>
                {f && atlas && (
                  <span
                    aria-hidden
                    style={{
                      flex: "none",
                      width: f.w,
                      height: f.h,
                      backgroundImage: "url(" + atlas + ")",
                      backgroundPosition: -f.x + "px " + -f.y + "px",
                    }}
                  />
                )}
                <div>
                  <small>
                    {r.only ? "Anoint only" : "Passive"} · #{r.id}
                  </small>
                  <h3>{r.name}</h3>
                </div>
              </div>
              <p>{r.effect}</p>
              {inventory && missing(r).length > 0 && (
                <strong>{"Missing · " + missing(r).join(", ")}</strong>
              )}
              <ol className={s.recipe}>
                {r.liquids.map((n, i) => (
                  <li key={i}>
                    <Thumb src={images[n]} />
                    <span>
                      {i + 1}. {n}
                    </span>
                  </li>
                ))}
              </ol>
              <strong>
                {inventory && !missing(r).length
                  ? "Ready now · No purchase needed"
                  : Number.isFinite(total)
                    ? (inventory ? "To buy · " : "Estimated cost · ") +
                      Number(total.toPrecision(4)) +
                      " " +
                      unit
                    : "Price unavailable for this combination"}
              </strong>
              <div className={s.row}>
                <button
                  onClick={() => {
                    switchMode(false);
                    pick(r.liquids);
                    document
                      .getElementById("emotions")
                      ?.scrollIntoView({ block: "start" });
                  }}
                >
                  Use this recipe
                </button>
                {!r.only && (
                  <a rel="nofollow" href={"/skill-tree?node=" + r.id}>View on tree ↗</a>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {rows.length > limit && (
        <button onClick={() => show(limit + 12)}>Show more recipes</button>
      )}
    </>
  );
}
