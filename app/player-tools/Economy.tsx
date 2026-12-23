"use client";
import { useMemo, useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { Thumb } from "./Thumb";
import { marketPair, exchange, units, type Book } from "./prices";
import s from "./tools.module.css";
const fmt = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 6 });
function amount(n: number | null | undefined, unit: string) {
  return n == null || !Number.isFinite(n)
    ? "No price"
    : fmt.format(n) + " " + unit;
}
function usePricing(book: Book) {
  const [league, choose] = useState(book.leagues[0]?.name ?? ""),
    [preferred, setUnit] = useState(units[0]);
  const market = useMemo(() => exchange(book, league), [book, league]);
  const { unit } = marketPair(market, preferred, "Divine Orb");
  return { league, choose, unit, setUnit, ...market };
}
function Pricing({
  book,
  league,
  choose,
  unit,
}: Pick<ReturnType<typeof usePricing>, "league" | "unit"> & {
  book: Book;
  choose: (name: string) => void;
}) {
  if (!book.leagues.length)
    return <p>Exchange data unavailable. Prices are withheld.</p>;
  return (
    <>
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
        <div className={s.identity}>
          <Thumb src={book.coins.find((c) => c.name === unit)?.image} />
          <div>
            <small>GGG · 24h ending UTC</small>
            <strong>
              {new Date(book.end * 1000)
                .toISOString()
                .slice(0, 16)
                .replace("T", " ")}
            </strong>
          </div>
        </div>
      </div>
      <small>
        Historical volume ratios. Where a direct pair is missing, estimates may
        use one intermediate currency. Low volume can distort rates.
      </small>
    </>
  );
}
export function Currency({ book }: { book: Book }) {
  const market = usePricing(book),
    { league, graph, quote, unit, setUnit } = market;
  const [selected, setSource] = useState("Divine Orb"),
    [qty, set] = useState("1"),
    [query, search] = useState(""),
    [order, sort] = useState("Volume"),
    [limit, more] = useState(12);
  const source =
    selected !== unit && graph.has(selected)
      ? selected
      : marketPair(market, unit, selected).source;
  const [baskets, save] = useState<Record<string, Record<string, number>>>({});
  const basket = baskets[league] ?? {};
  function update(next: Record<string, number>) {
    save({ ...baskets, [league]: next });
  }
  const valid =
    Number.isSafeInteger(+qty) &&
    +qty > 0 &&
    Number.isSafeInteger((basket[source] ?? 0) + Number(qty));
  const prev = useMemo(() => exchange(book, league, 0, 4), [book, league]);
  const coins = book.coins
    .filter((c) => graph.has(c.name))
    .sort((a, b) => a.name.localeCompare(b.name));
  const result = source && unit ? quote(source, unit) : null,
    old = prev.quote(source, unit);
  const periods = useMemo(
    () => Array.from({ length: 8 }, (_, i) => exchange(book, league, i, i + 1)),
    [book, league],
  );
  const [daily, weekMode] = useState(true),
    [volume, showVolume] = useState(false);
  const days = useMemo(
    () =>
      book.week
        ? Array.from({ length: 7 }, (_, i) =>
            exchange(
              { ...book, leagues: book.week!.leagues },
              league,
              i,
              i + 1,
            ),
          )
        : [],
    [book, league],
  );
  const weekly = daily && days.length > 0;
  const history = (weekly ? days : periods).map((p) => p.quote(source, unit));
  const trend = history.map((q, i) =>
    weekly && book.week?.coverage[i] !== 24
      ? 0
      : volume
        ? (q?.volume ?? 0)
        : (q?.rate ?? 0),
  );
  const stamp = (i: number) =>
    new Date(
      (book.end - (trend.length - i) * (weekly ? 86400 : 21600)) * 1000,
    ).toISOString();
  const [open, expand] = useState(false);
  function convert(n: string) {
    setSource(n);
    expand(true);
    requestAnimationFrame(() =>
      document.getElementById("convert")?.scrollIntoView({ block: "start" }),
    );
  }
  const max = Math.max(...trend, 0.00000001);
  const rows = coins
    .flatMap((c) => {
      const q = quote(c.name, unit),
        p = prev.quote(c.name, unit);
      if (
        !q ||
        c.name === unit ||
        !c.name.toLowerCase().includes(query.toLowerCase().trim())
      )
        return [];
      return [{ ...c, ...q, change: p ? 100 * (q.rate / p.rate - 1) : null }];
    })
    .sort((a, b) =>
      order === "Volume"
        ? b.volume * b.rate - a.volume * a.rate
        : order === "Gainers"
          ? (b.change ?? -Infinity) - (a.change ?? -Infinity)
          : (a.change ?? Infinity) - (b.change ?? Infinity),
    );
  const keys = Object.keys(basket);
  const total = keys.reduce(
    (sum, n) => sum + basket[n] * (quote(n, unit)?.rate ?? NaN),
    0,
  );
  function picker(label: string, name: string, choose: (n: string) => void) {
    return (
      <div className={s.identity}>
        <Thumb src={coins.find((c) => c.name === name)?.image} />
        <label>
          {label}
          <select
            autoComplete="off"
            value={name}
            onChange={(e) => choose(e.target.value)}
          >
            {!graph.has(name) && <option value={name}>{name}</option>}
            {coins.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>
    );
  }

  const popular = [
    "Divine Orb",
    "Chaos Orb",
    "Exalted Orb",
    "Vaal Orb",
    "Orb of Annulment",
    "Orb of Alchemy",
  ];
  const featured = popular
    .flatMap((name) => {
      const coin = coins.find((c) => c.name === name);
      const q = quote(name, unit),
        before = prev.quote(name, unit);
      return coin && q && name !== unit
        ? [
            {
              ...coin,
              ...q,
              change: before ? 100 * (q.rate / before.rate - 1) : null,
            },
          ]
        : [];
    })
    .slice(0, 4);
  return (
    <>
      <section className={s.panel}>
        <div className={s.row}>
          <h2>Market snapshot</h2>
          <button
            disabled={!graph.size}
            aria-expanded={open && !!graph.size}
            onClick={() => (open ? expand(false) : convert(source))}
          >
            {(open ? "Hide converter" : "Open converter") +
              (keys.length ? " · Basket (" + keys.length + ")" : "")}
          </button>
        </div>
        <Pricing
          {...market}
          book={book}
          choose={(name) => {
            const next = marketPair(exchange(book, name), unit, source);
            market.choose(name);
            setUnit(next.unit);
            setSource(next.source);
            search("");
            more(12);
          }}
        />
        <div className={s.chips}>
          <small>Show prices in</small>
          {Array.from(new Set([...units, unit]))
            .filter((n) => graph.has(n))
            .map((n) => (
              <button
                key={n}
                aria-pressed={n === unit}
                onClick={() => {
                  if (n === source) setSource(unit);
                  setUnit(n);
                }}
              >
                {n}
              </button>
            ))}
        </div>
        <div className={s.quotes}>
          {featured.map((r) => (
            <button key={r.name} onClick={() => convert(r.name)}>
              <Thumb src={r.image} />
              <span>
                {r.name}
                <small>{amount(r.rate, unit)}</small>
                {r.change !== null && (
                  <small data-risk={r.change < 0 ? "Avoid" : "Possible"}>
                    {(r.change > 0 ? "+" : "") +
                      r.change.toFixed(2) +
                      "% · 24h"}
                  </small>
                )}
              </span>
              <Spark values={periods.map((p) => p.quote(r.name, unit)?.rate)} />
            </button>
          ))}
        </div>
      </section>
      {open && graph.size > 0 && (
        <section className={s.panel} id="convert">
          <div className={s.row}>
            <h2>Convert currency</h2>
            <button onClick={() => expand(false)}>Close converter</button>
          </div>
          <div className={s.swap}>
            {picker("From", source, (n) => {
              if (n === unit) setUnit(source);
              setSource(n);
            })}
            <button
              aria-label="Swap currencies"
              onClick={() => {
                setSource(unit);
                setUnit(source);
              }}
            >
              <ArrowLeftRight size={18} />
            </button>
            {picker("To", unit, (n) => {
              if (n === source) setSource(unit);
              setUnit(n);
            })}
          </div>
          <div className={s.chips}>
            <small>Quick quantity</small>
            {[1, 5, 10, 20, 50, 100].map((n) => (
              <button
                key={n}
                aria-pressed={qty === String(n)}
                onClick={() => set(String(n))}
              >
                {n}
              </button>
            ))}
          </div>
          <div className={s.grid}>
            <label>
              Quantity
              <input
                type="number"
                min="1"
                step="1"
                value={qty}
                onChange={(e) => set(e.target.value)}
              />
            </label>
            <div aria-live="polite">
              <small>Estimated value</small>
              <h2>
                {!valid
                  ? "Enter a positive whole quantity within range"
                  : amount(result && +qty * result.rate, unit)}
              </h2>
            </div>
            <div>
              <small>Previous 24h comparison</small>
              <h2>
                {old && result
                  ? (100 * (result.rate / old.rate - 1)).toFixed(2) + "%"
                  : "—"}
              </h2>
            </div>
          </div>
          {result && (
            <small>
              {(result.via
                ? "Via " + result.via
                : "Direct · " + amount(result.volume, source) + " traded") +
                " · 1 " +
                source +
                " ≈ " +
                amount(result.rate, unit)}
            </small>
          )}
          <div className={s.chips}>
            <button
              aria-pressed={weekly}
              disabled={!days.length}
              onClick={() => weekMode(true)}
            >
              7 days
            </button>
            <button aria-pressed={!weekly} onClick={() => weekMode(false)}>
              48 hours
            </button>
            <button aria-pressed={!volume} onClick={() => showVolume(false)}>
              Rate
            </button>
            <button aria-pressed={volume} onClick={() => showVolume(true)}>
              Traded volume
            </button>
          </div>
          <strong>
            {volume
              ? "Direct volume · " + source
              : "Price per " + source + " · " + unit}
          </strong>
          <div
            className={s.chart}
            style={{
              gridTemplateColumns: "repeat(" + trend.length + ",minmax(0,1fr))",
            }}
          >
            {trend.map((n, i) => (
              <div
                key={i}
                title={
                  stamp(i) +
                  " · " +
                  (n ? amount(n, volume ? source : unit) : "Unavailable")
                }
              >
                <small>{n ? fmt.format(n) : "—"}</small>
                <div style={{ height: (68 * n) / max }} />
                <small>
                  {weekly ? stamp(i).slice(5, 10) : stamp(i).slice(11, 16)}
                </small>
              </div>
            ))}
          </div>
          <small>
            {(weekly ? "7 × 24h" : "8 × 6h") +
              " · UTC start times · " +
              (volume
                ? "Direct trades only. Indirect rates have no pair volume."
                : "* Rates can use an intermediate currency.") +
              " Gaps indicate missing trades or incomplete periods."}
          </small>
          {!days.length && (
            <small>Weekly history unavailable for this snapshot.</small>
          )}
          <div className={s.row}>
            <button
              disabled={!valid || !result}
              onClick={() =>
                update({
                  ...basket,
                  [source]: (basket[source] ?? 0) + Number(qty),
                })
              }
            >
              Add to basket
            </button>
            {keys.length > 0 && (
              <strong>{"Basket · " + amount(total, unit)}</strong>
            )}
          </div>
          {keys.map((n) => (
            <div className={s.row} key={n}>
              <span>{amount(basket[n], n)}</span>
              <span>
                {amount((quote(n, unit)?.rate ?? NaN) * basket[n], unit)}
              </span>
              <button
                onClick={() => {
                  const next = { ...basket };
                  delete next[n];
                  update(next);
                }}
              >
                Remove
              </button>
            </div>
          ))}
        </section>
      )}
      <section className={s.panel}>
        <h2>Exchange board</h2>
        <small>
          Tap a row to convert · 24h price and change vs prior 24h · 48h preview
          · open a pair for 7 days
        </small>
        <div className={s.grid}>
          <label>
            Find currency
            <input
              type="search"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <label>
            Sort by
            <select
              autoComplete="off"
              value={order}
              onChange={(e) => sort(e.target.value)}
            >
              <option value="Volume">Volume</option>
              <option value="Gainers">Gainers</option>
              <option value="Losers">Losers</option>
            </select>
          </label>
        </div>
        {!rows.length && (
          <p role="status">
            {graph.size
              ? "No priced pairs for this selection."
              : "No completed trades in the latest 24 hours. Choose another league."}
          </p>
        )}
        {rows.slice(0, limit).map((r) => (
          <button
            key={r.name}
            className={s.quoteRow}
            onClick={() => convert(r.name)}
          >
            <span className={s.identity}>
              <Thumb src={r.image} />
              {r.name}
            </span>
            <span>
              <span>{amount(r.rate, unit)}</span>
              <small>
                {r.via
                  ? "Via " + r.via
                  : "Volume · " + amount(r.volume * r.rate, unit)}
              </small>
            </span>
            <Spark values={periods.map((p) => p.quote(r.name, unit)?.rate)} />
            <strong data-risk={(r.change ?? 0) < 0 ? "Avoid" : "Possible"}>
              {r.change === null ? "—" : r.change.toFixed(2) + "%"}
            </strong>
          </button>
        ))}
        {rows.length > limit && (
          <button onClick={() => more(limit + 20)}>Show more</button>
        )}
      </section>
    </>
  );
}

function Spark({ values }: { values: (number | undefined)[] }) {
  const nums = values.filter((v): v is number => v !== undefined);
  if (!nums.length) return <small>—</small>;
  const min = Math.min(...nums),
    max = Math.max(...nums);
  const y = (v: number) =>
    max === min ? 16 : 29 - ((v - min) * 26) / (max - min);
  return (
    <svg
      className={s.spark}
      viewBox="0 0 104 32"
      role="img"
      aria-label={
        "Six-hour rates: " +
        values.map((n) => (n ? fmt.format(n) : "missing")).join(", ")
      }
    >
      {values.map((v, i) => {
        const prev = values[i - 1],
          x = 3 + 14 * i;
        return v ? (
          <g key={i}>
            {prev && (
              <line
                x1={x - 14}
                y1={y(prev)}
                x2={x}
                y2={y(v)}
                stroke="currentColor"
                strokeWidth={2}
              />
            )}
            <circle cx={x} cy={y(v)} r={1.7} fill="currentColor" />
          </g>
        ) : null;
      })}
    </svg>
  );
}
