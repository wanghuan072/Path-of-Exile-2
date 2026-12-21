"use client";
import { publicHref } from "./catalog-links";

import { classPortraitKey } from "./class-portraits";
import { useState, useEffect, useRef } from "react";
import { Bookmark, Search } from "lucide-react";
import type { Entry, config } from "./db";
import { Ask, Table } from "./Chat";
import { compareItems, type Values } from "./compare";
import { ConfirmDialog } from "./ConfirmDialog";
import s from "./site.module.css";
export function Star({ id }: { id: string }) {
  const [on, set] = useState(false);
  useEffect(() => {
    queueMicrotask(() => set(!!localStorage.getItem("star" + id)));
  }, [id]);
  return (
    <button
      aria-label="Bookmark"
      aria-pressed={on}
      onClick={() => {
        if (on) localStorage.removeItem("star" + id);
        else localStorage.setItem("star" + id, "1");
        set(!on);
      }}
    >
      <Bookmark size={18} />
    </button>
  );
}
export function SearchBox({ initialQuery = "" }: { initialQuery?: string }) {
  const ref = useRef<HTMLInputElement>(null),
    [list, set] = useState<Entry[]>([]),
    [index, select] = useState(0),
    [q, type] = useState("");
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.key === "/" &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(
          document.activeElement?.tagName || "",
        )
      ) {
        e.preventDefault();
        ref.current?.focus();
      }
    }
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (!q) return;
    const c = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch("/api/search?q=" + encodeURIComponent(q), {
          signal: c.signal,
        });
        set((await r.json()).items || []);
        select(0);
      } catch {}
    }, 160);
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [q]);
  return (
    <form action="/database" className={s.lookup}>
      <button aria-label="Search">
        <Search />
      </button>
      <input
        ref={ref}
        name="q"
        defaultValue={initialQuery}
        maxLength={120}
        placeholder="Search items, gems, bosses and more…    /"
        autoComplete="off"
        onChange={(e) => type(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") type("");
          if (e.key.startsWith("Arrow")) {
            e.preventDefault();
            select(
              Math.min(
                list.length - 1,
                Math.max(0, index + (e.key === "ArrowDown" ? 1 : -1)),
              ),
            );
          }
          if (e.key === "Enter" && q && list[index]) {
            e.preventDefault();
            location.assign(publicHref(list[index].href, list[index].name));
          }
        }}
      />
      {q && (
        <div>
          {list.length
            ? list.map((x, i) => (
                <a
                  key={x.id}
                  data-selected={i === index}
                  href={publicHref(x.href, x.name)}
                >
                  {x.name} · {x.kind} · {x.type}
                </a>
              ))
            : "No matching entries yet. Check the spelling."}
        </div>
      )}
    </form>
  );
}
export function Recent({ item }: { item?: Entry }) {
  const [list, set] = useState<Entry[]>([]);
  useEffect(() => {
    const a: Entry[] = JSON.parse(localStorage.getItem("recent") || "[]");
    if (item)
      localStorage.setItem(
        "recent",
        JSON.stringify(
          [item, ...a.filter((x) => x.id !== item.id)].slice(0, 5),
        ),
      );
    else queueMicrotask(() => set(a));
  }, [item]);
  return item ? null : (
    <div className={s.panel}>
      <h3>{list.length ? "Recently viewed" : "Quick links"}</h3>
      {list.length ? (
        <>
          {list.map((x) => (
            <p key={x.id}>
              <a href={publicHref(x.href, x.name)}>{x.name}</a>
            </p>
          ))}
          <button
            onClick={() => {
              localStorage.removeItem("recent");
              set([]);
            }}
          >
            Clear
          </button>
        </>
      ) : (
        <>
          <a href="/classes">Classes ↗</a>
          <p>
            <a href="/skill-tree">Skill tree ↗</a>
          </p>
          <a href="/builds">Builds ↗</a>
        </>
      )}
    </div>
  );
}
export function Levels({ rows }: { rows: NonNullable<Entry["levels"]> }) {
  const [i, set] = useState(0);
  return (
    <>
      <select aria-label="Gem level" onChange={(e) => set(+e.target.value)}>
        {rows.map((r, j) => (
          <option key={j} value={j}>
            Level {r.level}
          </option>
        ))}
      </select>
      <p>
        {Object.entries(rows[i])
          .slice(1)
          .map(([k, v]) => k + " " + v)
          .join(" · ")}
      </p>
    </>
  );
}
export function Compare({
  rows,
  settings,
  classes = false,
  grid = false,
}: {
  rows: Entry[];
  settings: ReturnType<typeof config>;
  classes?: boolean;
  grid?: boolean;
}) {
  const key = settings.snapshot + (classes ? "classes" : "items");
  const [pair, set] = useState<Entry[]>([]),
    [error, warn] = useState("");
  const [replacement, setReplacement] = useState<Entry>();
  useEffect(() => {
    queueMicrotask(() => set(JSON.parse(localStorage.getItem(key) || "[]")));
  }, [key]);
  function change(a: Entry[]) {
    warn("");
    set(a);
    localStorage.setItem(key, JSON.stringify(a));
  }
  function choose(e: Entry) {
    if (pair.some((x) => x.id === e.id))
      return change(pair.filter((x) => x.id !== e.id));
    if (pair.length && !classes && pair[0].type !== e.type)
      return warn("Choose the same equipment slot.");
    if (pair.length === 2) {
      setReplacement(e);
      return;
    }
    change([pair[0], e].filter(Boolean));
  }
  const numeric = (e: Entry) =>
    Object.fromEntries(
      Object.entries(e.props).filter(([, v]) => typeof v === "number"),
    ) as Values;
  return (
    <>
      <ConfirmDialog
        open={Boolean(replacement)}
        title="Replace the second entry?"
        action="Replace entry"
        onClose={() => setReplacement(undefined)}
        onConfirm={() => {
          if (replacement && pair[0]) change([pair[0], replacement]);
        }}
      />
      <div className={classes ? s.classes : grid ? s.grid : s.records}>
        {rows.map((e) => (
          <div key={e.id}>
            <a
              href={publicHref(e.href, e.name)}
              style={
                classes && classPortraitKey(e)
                  ? {
                      backgroundImage:
                        "url(/images/" + classPortraitKey(e) + ".webp)",
                    }
                  : {}
              }
            >
              <strong>{e.name}</strong>{" "}
              {classes && (
                <small>{e.asc?.map((a) => a.name).join(" · ")}</small>
              )}
              <small>
                {classes ? e.type : e.props.Rarity + " · " + e.type}
              </small>
              <small>
                {classes
                  ? "Str " +
                    e.props.Strength +
                    " · Dex " +
                    e.props.Dexterity +
                    " · Int " +
                    e.props.Intelligence
                  : "Req. " + (e.props.level ?? "—")}
              </small>
            </a>
            <button
              aria-pressed={pair.some((x) => x.id === e.id)}
              onClick={() => choose(e)}
            >
              {pair.some((x) => x.id === e.id) ? "✓" : "+"} Compare
            </button>
          </div>
        ))}
      </div>
      <div id="compare">
        <h2>
          Compare {classes ? "Classes" : "Equipment"} ({pair.length}/2)
        </h2>
        {error || (!pair.length ? "Select two entries above." : "")}
        {pair.length > 0 && (
          <>
            <div className={s.two}>
              {pair.map((e, i) => (
                <div className={s.panel} key={e.id}>
                  <h3>
                    {i ? "B" : "A"} · {e.name}
                  </h3>
                  {Object.entries(e.props)
                    .filter(
                      ([key]) =>
                        key !== "Simplified Chinese name" &&
                        key !== "Localized name source",
                    )
                    .map(([k, v]) => (
                      <div key={k}>
                        {k} · {v}
                      </div>
                    ))}
                </div>
              ))}
            </div>
            <button onClick={() => change([])}>Clear</button>
            {pair.length === 2 && (
              <>
                <button onClick={() => change([...pair].reverse())}>
                  Swap
                </button>
                <Ask
                  settings={settings}
                  context={pair.map(({ name, id }) => ({ name, id }))}
                  starters={{
                    title: pair.map((x) => x.name).join(" vs "),
                    questions: classes
                      ? [
                          "How do " +
                            pair[0].name +
                            " and " +
                            pair[1].name +
                            " play differently?",
                          "Which is easier to level with basic gear?",
                          "How do their ascendancies change their playstyles?",
                          "Which would suit a player who struggles with bosses?",
                        ]
                      : [
                          "Which of these items fits my build?",
                          "How do the equip requirements differ?",
                          "Which stats matter most for damage?",
                          "What should I check before swapping?",
                        ],
                  }}
                />
                <Table
                  rows={compareItems(numeric(pair[0]), numeric(pair[1]))}
                  template
                />
              </>
            )}
          </>
        )}
      </div>
    </>
  );
}
export function Focus() {
  return (
    <a
      className={s.primary}
      href="/#assistant"
      onClick={() =>
        setTimeout(
          () =>
            document.getElementById("question")?.focus({ preventScroll: true }),
          80,
        )
      }
    >
      ✦　Ask Exile AI
    </a>
  );
}
