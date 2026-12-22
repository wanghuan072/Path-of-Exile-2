"use client";
import { useState, useRef, useEffect } from "react";
import { Search } from "lucide-react";
import { publicHref } from "./catalog-links";
import type { Entry } from "./db";
import s from "./Preview.module.css";
import { ask } from "./Loadout";
export function GlobalSearch({ className }: { className: string }) {
  const modal = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null);
  const [q, set] = useState(""),
    [rows, results] = useState<Entry[]>([]),
    [i, choose] = useState(0),
    [recent, history] = useState<string[]>([]),
    [status, message] = useState("");
  function show() {
    modal.current?.showModal();
    input.current?.focus();
    try {
      history(JSON.parse(localStorage.getItem("poe.search") || "[]"));
    } catch {}
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        show();
      }
    }
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  function type(v: string) {
    set(v);
    choose(0);
    results([]);
    message(v.trim() ? "Searching…" : "");
  }
  useEffect(() => {
    if (!q.trim()) return;
    const c = new AbortController(),
      t = setTimeout(async () => {
        try {
          const res = await fetch(
            "/api/lookup?q=" + encodeURIComponent(q.trim()),
            { signal: c.signal },
          );
          if (!res.ok) throw Error();
          const data = await res.json();
          if (!c.signal.aborted) {
            const found: Entry[] = data.items.slice(0, 28);
            results(found);
            message(data.items.length ? "" : "No matches. Try another name.");
          }
        } catch {
          if (!c.signal.aborted) message("Search unavailable. Please retry.");
        }
      }, 170);
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [q]);
  const url = (e: Entry) =>
    e.kind.endsWith(" boss")?e.href+"#inspect-"+encodeURIComponent(e.id):
    e.kind === "items" && e.props.Rarity === "Unique"
      ? "/database/unique-items?q=" +
        encodeURIComponent(e.name) +
        "#inspect-" +
        encodeURIComponent(e.id)
      : e.kind === "passives"
        ? "/skill-tree?node=" + e.node
        : e.kind === "updates"
          ? "/updates"
          : publicHref(e.href, e.name) +
            ([
              "currency",
              "items",
              "skill-gems",
              "support-gems",
              "bosses","modifiers",
            ].includes(e.kind)
              ? "#inspect-" + encodeURIComponent(e.id)
              : "");
  function remember() {
    try {
      localStorage.setItem(
        "poe.search",
        JSON.stringify([q, ...recent.filter((x) => x !== q)].slice(0, 6)),
      );
    } catch {}
  }
  return (
    <>
      <button
        className={className}
        type="button"
        aria-label="Search the database"
        title="Search (Ctrl + K)"
        onClick={show}
      >
        <Search size={19} />
      </button>
      <dialog
        ref={modal}
        className={s.modal}
        aria-label="Search Path of Exile 2"
        onClick={(e) => {
          if (e.target === modal.current) modal.current.close();
        }}
      >
        <div className={s.find}>
          <header>
            Search Wraeclast
            <button
              onClick={() => modal.current?.close()}
              aria-label="Close search"
            >
              ×
            </button>
          </header>
          <input
            ref={input}
            type="search"
            maxLength={120}
            placeholder="Equipment, gems, classes, passives…"
            aria-label="Search all collections"
            value={q}
            onChange={(e) => type(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || !rows.length) return;
              if (e.key === "Enter") {
                remember();
                location.assign(url(rows[i]));
              }
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const n =
                  (i + (e.key === "ArrowDown" ? 1 : -1) + rows.length) %
                  rows.length;
                choose(n);
                modal.current
                  ?.querySelectorAll("a")
                  [n]?.scrollIntoView({ block: "nearest" });
              }
            }}
          />
          {!q &&
            recent.map((v) => (
              <button key={v} onClick={() => type(v)}>
                {v}
              </button>
            ))}
          <output>{status}</output>
          <div>
            {rows.map((e, n) => (
              <a
                key={e.id}
                href={url(e)}
                aria-current={n === i}
                onClick={remember}
              >
                <span>{e.name}</span>
                <small>{e.kind.replaceAll("-", " ")}</small>
              </a>
            ))}
          </div>
          {q.trim() && (
            <button
              onClick={() => {
                modal.current?.close();
                ask("What should I know about " + q + "?");
              }}
            >
              Ask AI about {q}
            </button>
          )}
        </div>
      </dialog>
    </>
  );
}
