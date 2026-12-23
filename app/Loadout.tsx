"use client";
import { useState, useEffect, useRef } from "react";
import { requestAssistant } from "./Chat";
import type { Starters } from "./chat-starters";
import type { Entry, Point } from "./db";
import type { PassiveDraft } from "./passive-planner";
import s from "./Preview.module.css";
export type Picked = Pick<Entry, "id" | "name" | "type" | "kind">;
export function ask(draft: string, entry?: Picked, starters?: Starters) {
  requestAssistant({
    context: entry ? [{ name: entry.name, id: entry.id }] : [],
    draft,
    starters,
  });
}
export function readKit(): Picked[] {
  try {
    const a = JSON.parse(localStorage.getItem("poe.loadout") || "[]");
    return Array.isArray(a)
      ? a
          .filter(
            (x) =>
              x &&
              ["items", "skill-gems", "support-gems"].includes(x.kind) &&
              ["id", "type", "name"].every((k) => typeof x[k] === "string"),
          )
          .slice(0, 60)
      : [];
  } catch {
    return [];
  }
}
export function saveKit(a: Picked[]) {
  localStorage.setItem("poe.loadout", JSON.stringify(a));
  window.dispatchEvent(new Event("kit-change"));
}
export function useKit() {
  const [kit, set] = useState<Picked[]>([]);
  useEffect(() => {
    const load = () => set(readKit());
    queueMicrotask(load);
    window.addEventListener("kit-change", load);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener("kit-change", load);
      window.removeEventListener("storage", load);
    };
  }, []);
  return kit;
}
function slot(type: string) {
  if (/Shield|Buckler|Targe|Focus|Focii|Quiver/.test(type)) return "Off hand";
  if (
    /Sword|Axe|Staff|Warstaff|Mace|Crossbow|Bow|Wand|Dagger|Claw|Flail|Talisman|Sceptre|Spear/.test(
      type,
    )
  )
    return "Weapon";
  return type;
}
export function toggleKit(item: Picked) {
  const a = readKit();
  if (a.some((x) => x.id === item.id))
    return saveKit(a.filter((x) => x.id !== item.id));
  if (a.length >= 60) throw Error("Plan full");
  const next = a.filter(
    (x) =>
      item.kind !== "items" ||
      x.kind !== "items" ||
      slot(x.type) !== slot(item.type) ||
      item.type === "Ring",
  );
  if (item.type === "Ring" && next.filter((x) => x.type === "Ring").length >= 2)
    next.splice(
      next.findIndex((x) => x.type === "Ring"),
      1,
    );
  saveKit([...next, item]);
}
function Picker({ equipment, kit }: { equipment: boolean; kit: Picked[] }) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<{
    query: string;
    items: Picked[];
    error?: string;
  }>();
  const [error, fail] = useState("");
  const q = query.trim();
  useEffect(() => {
    if (!q) return;
    const c = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch(
          "/api/lookup?scope=" +
            (equipment ? "gear" : "gems") +
            "&q=" +
            encodeURIComponent(q),
          { signal: c.signal },
        );
        if (!r.ok) throw Error();
        const { items } = await r.json();
        if (!c.signal.aborted) setResult({ query: q, items });
      } catch {
        if (!c.signal.aborted)
          setResult({
            query: q,
            items: [],
            error: "Search unavailable. Try again.",
          });
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [q, equipment]);
  const label = equipment ? "Search equipment" : "Search skills and supports";
  return (
    <div className={s.picker}>
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        maxLength={100}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          fail("");
        }}
      />
      {q &&
        (result?.query !== q ? (
          <small>Searching…</small>
        ) : result.items.length ? (
          result.items.map((item) => {
            const selected = kit.some((x) => x.id === item.id);
            const replaced =
              equipment && !selected
                ? kit.filter(
                    (x) =>
                      x.kind === "items" && slot(x.type) === slot(item.type),
                  )
                : [];
            const old =
              replaced.length >= (item.type === "Ring" ? 2 : 1)
                ? replaced[0]
                : null;
            return (
              <button
                key={item.id}
                aria-pressed={selected}
                onClick={() => {
                  try {
                    toggleKit(item);
                    fail("");
                  } catch {
                    fail(
                      "Could not update the plan. Check browser storage and the 60 item limit.",
                    );
                  }
                }}
              >
                <span>
                  {item.name} ·{" "}
                  {equipment
                    ? item.type
                    : item.kind === "skill-gems"
                      ? "Skill"
                      : "Support"}
                </span>
                <span>
                  {selected ? "Remove" : old ? "Replace " + old.name : "+ Add"}
                </span>
              </button>
            );
          })
        ) : (
          <small>{result.error || "No matches. Try a shorter name."}</small>
        ))}
      {error && <span role="alert">{error}</span>}
    </div>
  );
}
type Build = {
  name: string;
  className: string;
  draft: PassiveDraft;
  kit: Picked[];
};
export function Loadout({
  draft,
  points,
  hero,
  onLoad,
  commit,
}: {
  draft: PassiveDraft;
  points: Map<number, Point>;
  hero: string;
  onLoad: (x: Build) => void;
  commit: string;
}) {
  const kit = useKit(),
    [tab, change] = useState(""),
    [saved, set] = useState<Build[]>([]),
    [msg, note] = useState(""),
    input = useRef<HTMLInputElement>(null);
  const [check, report] = useState<{
    checks: string[];
    totals: Record<string, number>;
    needs: string[];
  }>();
  const [paste, edit] = useState("");
  useEffect(() => {
    const c = new AbortController();
    const params = new URLSearchParams(kit.map((x) => ["id", x.id]));
    if (tab && kit.length)
      fetch("/api/plan-check?" + params, { signal: c.signal })
        .then((r) => {
          if (!r.ok) throw Error();
          return r.json();
        })
        .then((v) => {
          if (!c.signal.aborted) report(v);
        })
        .catch(() => {
          if (!c.signal.aborted) report(undefined);
        });
    return () => c.abort();
  }, [kit, tab]);
  const key = "poe.plans." + commit;
  useEffect(() => {
    try {
      const list = JSON.parse(localStorage.getItem(key) || "[]");
      if (Array.isArray(list)) queueMicrotask(() => set(list));
    } catch {}
  }, [key]);
  function write(list: Build[]) {
    try {
      localStorage.setItem(key, JSON.stringify(list));
      set(list);
      note("Saved on this device.");
    } catch {
      note("Storage unavailable.");
    }
  }
  const nodes = Object.entries(draft.nodes).map(([id, lane]) => ({
    node: points.get(Number(id)),
    lane,
  }));
  const effects = new Map<string, number>();
  for (const { node, lane } of nodes)
    for (const t of (node?.body || "").split("\n").filter(Boolean)) {
      const k = lane + " · " + t;
      effects.set(k, (effects.get(k) || 0) + 1);
    }
  return (
    <div className={s.tools}>
      {["Overview", "Skills", "Equipment", "My builds"].map((t) => (
        <button
          key={t}
          type="button"
          aria-pressed={t === tab}
          onClick={() => {
            change(t === tab ? "" : t);
            note("");
          }}
        >
          {t}
        </button>
      ))}
      {tab && (
        <section>
          <button
            style={{ float: "right" }}
            onClick={() => change("")}
            aria-label="Close panel"
          >
            ×
          </button>
          <strong>
            {hero || "Choose a class"} · {tab}
          </strong>
          {tab === "My builds" ? (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = input.current!.value.trim();
                  if (!name || !hero)
                    return note("Choose a class and enter a name.");
                  if (saved.some((b) => b.name === name))
                    return note("Choose a different name.");
                  write([...saved, { name, className: hero, draft, kit }]);
                }}
              >
                <input maxLength={52} ref={input} placeholder="Build name" />
                <button>Save a copy</button>
              </form>
              {saved.map((b) => (
                <div key={b.name}>
                  {b.name} · {b.className}{" "}
                  <button
                    onClick={() => {
                      if (
                        confirm(
                          "Replace the current selection with this build?",
                        )
                      )
                        onLoad(b);
                    }}
                  >
                    Load
                  </button>
                  <button
                    onClick={() => {
                      const name = prompt("Build name", b.name)
                        ?.trim()
                        .slice(0, 52);
                      if (name && !saved.some((x) => x.name === name))
                        write(saved.map((x) => (x === b ? { ...x, name } : x)));
                    }}
                  >
                    Rename
                  </button>
                  <button
                    onClick={() => {
                      if (confirm("Delete saved copy?"))
                        write(saved.filter((x) => x !== b));
                    }}
                  >
                    Delete
                  </button>
                </div>
              ))}
            </>
          ) : (
            <>
              {(tab === "Skills" || tab === "Equipment") && (
                <Picker key={tab} equipment={tab === "Equipment"} kit={kit} />
              )}
              {tab === "Skills" && (
                <p>
                  <a href="/database/skill-gems">Choose skills</a> ·{" "}
                  <a href="/database/support-gems">Choose supports</a>
                </p>
              )}
              {tab === "Equipment" && (
                <p>
                  <a href="/database/items">Choose equipment</a> ·{" "}
                  <a href="/database/unique-items">Unique items</a> · Items are
                  planned by type. Requirements and slot conflicts are not
                  enforced.
                </p>
              )}
              {tab === "Equipment" && (
                <details>
                  <summary>Look up a copied item</summary>
                  <textarea
                    placeholder="Paste item text copied in game"
                    value={paste}
                    maxLength={6000}
                    onChange={(e) => edit(e.target.value)}
                  />
                  {paste
                    .split(/-{4,}/)[0]
                    .split(/\r?\n/)
                    .map((t) => t.trim())
                    .filter((t) => t && !t.includes(":"))
                    .slice(0, 3)
                    .map((v, i) => (
                      <a
                        key={i}
                        style={{ display: "block" }}
                        href={"/database/items?q=" + encodeURIComponent(v)}
                      >
                        Find {v}
                      </a>
                    ))}
                </details>
              )}
              {kit.length > 0 &&
                check &&
                tab !== "Skills" &&
                check.needs.length > 0 && (
                  <>
                    <p>
                      Base item values only · excludes unique items, rolls and
                      passive bonuses
                    </p>
                    {Object.entries(check.totals).map(([k, v]) => (
                      <strong key={k}>
                        {k.replace("_", " ")} {v}　
                      </strong>
                    ))}
                    {check.needs.map((x) => (
                      <div key={x}>{x}</div>
                    ))}
                  </>
                )}
              {kit.length > 0 &&
                check &&
                tab !== "Equipment" &&
                check.checks.length > 0 && (
                  <>
                    <p>
                      Base skill types · socket and variant requirements still
                      apply
                    </p>
                    {check.checks.map((x, i) => (
                      <div key={i}>{x}</div>
                    ))}
                  </>
                )}
              {kit
                .filter(
                  (x) =>
                    tab === "Overview" ||
                    (tab === "Equipment") === (x.kind === "items"),
                )
                .map((x) => (
                  <div key={x.id}>
                    {slot(x.type)} · {x.name}{" "}
                    <button onClick={() => toggleKit(x)}>Remove</button>
                  </div>
                ))}
              {tab === "Overview" && (
                <>
                  <p>
                    {nodes.length} allocated · {kit.length} selections · Passive
                    effects by weapon set
                  </p>
                  {[...effects].map(([k, n]) => (
                    <div key={k}>
                      {n > 1 ? n + " × " : ""}
                      {k}
                    </div>
                  ))}
                </>
              )}
              <button
                onClick={() =>
                  ask(
                    (
                      "Review my " +
                      hero +
                      " plan. Gear and gems: " +
                      kit.map((x) => x.name).join(", ") +
                      ". Passives: " +
                      nodes.map((x) => x.node?.name).join(", ")
                    ).slice(0, 1400),
                  )
                }
              >
                Ask AI about this plan
              </button>
            </>
          )}
          <output>{msg}</output>
        </section>
      )}
    </div>
  );
}
