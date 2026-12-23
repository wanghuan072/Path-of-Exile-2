"use client";
import { useState, useEffect } from "react";
import { ShieldAlert } from "lucide-react";
import { builds, scan, commonMods, assess, combinations } from "./hazards";
import s from "./tools.module.css";
const sample = `Item Class: Waystones
Rarity: Rare
Doom Path
Waystone (Tier 12)
--------
Waystone Tier: 12
--------
Item Level: 76
--------
-10% maximum Player Resistances
Monsters fire 2 additional Projectiles
25% more Monster Life
20% more Waystones found in Area`;
type Profile = {
  name: string;
  build: string;
  custom: string;
  watch: string;
  wanted: string;
};
const storageKey = "poe2.waystones.profiles.v1";
function terms(text: string, line: string) {
  return text
    .toLowerCase()
    .split(/[,，]/)
    .some((t) => t.trim() && line.toLowerCase().includes(t.trim()));
}
export function Waystone() {
  const [profiles, list] = useState<Profile[]>([]),
    [name, rename] = useState(""),
    [watch, setWatch] = useState(""),
    [wanted, setWanted] = useState(""),
    [message, notify] = useState("");
  useEffect(() => {
    function restore() {
      try {
        const values = JSON.parse(localStorage.getItem(storageKey) || "[]");
        if (Array.isArray(values))
          list(
            values.filter(
              (v) =>
                v &&
                builds.includes(v.build) &&
                [v.name, v.watch, v.wanted, v.custom].every(
                  (x) => typeof x === "string",
                ),
            ),
          );
      } catch {
        notify("Browser storage unavailable. You can still check this map.");
      }
    }
    const timer = window.setTimeout(restore, 0);
    window.addEventListener("storage", restore);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("storage", restore);
    };
  }, []);
  function store(next: Profile[], message: string) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      list(next);
      notify(message);
      return true;
    } catch {
      notify("Could not save to this browser.");
      return false;
    }
  }
  const saved = profiles.find((p) => p.name === name.trim());
  const [text, set] = useState(""),
    [build, choose] = useState(builds[0]),
    [custom, edit] = useState("");
  const [paste, toggle] = useState(false),
    [picked, select] = useState<string[]>([]);
  const general = new Set(
    assess(commonMods, "General")
      .filter((r) => r.level === "Avoid")
      .map((r) => r.line),
  );
  function mark(r: { line: string; level: string; reason: string }) {
    const level = terms(custom, r.line)
      ? "Avoid"
      : terms(watch, r.line)
        ? "Watch"
        : terms(wanted, r.line)
          ? "Wanted"
          : "";
    return level
      ? {
          ...r,
          level,
          reason: "Personal rule · Default: " + r.level + " — " + r.reason,
        }
      : r;
  }
  const guide = assess(commonMods, build)
    .map(mark)
    .sort(
      (a, b) =>
        Number(general.has(a.line) || a.level !== "Avoid") -
        Number(general.has(b.line) || b.level !== "Avoid"),
    );
  const rows = paste
    ? scan(text, build, "")?.map(mark)
    : guide.filter((r) => picked.includes(r.line));
  const notes = combinations(rows?.map((r) => r.line) ?? []);
  const art = ["world", "warrior", "ranger", "sorceress", "witch", "huntress"];
  const high = rows?.filter((x) => x.level === "Avoid").length,
    other = rows?.filter((x) => x.level === "Watch").length;
  return (
    <>
      <div className={s.row}>
        <h2>Choose a build</h2>
        <div className={s.chips}>
          <button aria-pressed={!paste} onClick={() => toggle(false)}>
            Browse modifiers
          </button>
          <button aria-pressed={paste} onClick={() => toggle(true)}>
            Paste from game
          </button>
        </div>
      </div>
      <div className={s.gallery}>
        {builds.map((n, i) => (
          <button key={n} aria-pressed={build === n} onClick={() => choose(n)}>
            <span
              className={s.portrait}
              style={{ backgroundImage: "url(/images/" + art[i] + ".webp)" }}
            />
            {n}
          </button>
        ))}
      </div>
      <details className={s.panel}>
        <summary>
          {"Personal rules · " +
            (name.trim() || "Save a build") +
            " · " +
            profiles.length +
            " saved"}
        </summary>
        <p>
          Saved on this browser only. Choose your build above. Match phrases in
          English, separated by commas. Avoid takes priority over Watch and
          Wanted. Personal rules override default warnings.
        </p>
        <div className={s.chips}>
          {profiles.map((p) => (
            <button
              key={p.name}
              aria-pressed={p.name === name}
              onClick={() => {
                rename(p.name);
                choose(p.build);
                edit(p.custom);
                setWatch(p.watch);
                setWanted(p.wanted);
                notify("Loaded " + p.name);
              }}
            >
              {p.name}
            </button>
          ))}
        </div>
        <div className={s.duo}>
          <label>
            Profile name
            <input
              placeholder="My lightning ranger"
              maxLength={44}
              value={name}
              onChange={(e) => {
                rename(e.target.value);
                notify("");
              }}
            />
          </label>
          <label>
            Always avoid
            <input
              maxLength={240}
              value={custom}
              onChange={(e) => edit(e.target.value)}
              placeholder="Temporal Chains, chilled ground"
            />
          </label>
          <label>
            Watch
            <input
              maxLength={240}
              value={watch}
              onChange={(e) => setWatch(e.target.value)}
              placeholder="Additional Projectiles"
            />
          </label>
          <label>
            Wanted
            <input
              maxLength={240}
              value={wanted}
              onChange={(e) => setWanted(e.target.value)}
              placeholder="more Waystones"
            />
          </label>
        </div>
        <div className={s.chips}>
          <button
            disabled={!name.trim()}
            onClick={() =>
              store(
                [
                  ...profiles.filter((p) => p !== saved),
                  { name: name.trim(), build, custom, watch, wanted },
                ],
                "Saved " + name.trim(),
              )
            }
          >
            {saved ? "Update profile" : "Save profile"}
          </button>
          <button
            onClick={() => {
              rename("");
              edit("");
              setWanted("");
              setWatch("");
              notify("");
            }}
          >
            Clear rules
          </button>
          {saved && (
            <button
              onClick={() => {
                if (
                  window.confirm(
                    "Delete " + saved.name + " from this browser?",
                  ) &&
                  store(
                    profiles.filter((p) => p !== saved),
                    "Deleted " + saved.name,
                  )
                ) {
                  rename("");
                  edit("");
                  setWanted("");
                  setWatch("");
                }
              }}
            >
              Delete profile
            </button>
          )}
        </div>
        <small role="status">{message}</small>
      </details>
      {!paste && (
        <div className={s.row}>
          <h2>Which effects are on your map?</h2>
          <button onClick={() => select([])}>Clear selection</button>
        </div>
      )}
      <div className={s.analyzer}>
        {paste ? (
          <section className={s.panel}>
            <label>
              Paste a Waystone (Ctrl + C in game)
              <textarea
                rows={10}
                maxLength={12000}
                value={text}
                placeholder={sample}
                onChange={(e) => set(e.target.value)}
              />
            </label>
            <div className={s.row}>
              <button onClick={() => set(sample)}>Try example</button>
              <button onClick={() => set("")}>Clear item</button>
            </div>
          </section>
        ) : (
          <section className={s.risks}>
            {guide.map((r) => (
              <button
                key={r.line}
                aria-pressed={picked.includes(r.line)}
                onClick={() =>
                  select(
                    picked.includes(r.line)
                      ? picked.filter((x) => x !== r.line)
                      : [...picked, r.line],
                  )
                }
              >
                <strong data-risk={r.level}>
                  {(picked.includes(r.line) ? "✓ " : "") + r.level}
                </strong>
                <span>{r.line}</span>
              </button>
            ))}
          </section>
        )}
        {!paste && !picked.length ? (
          <div className={s.panel}>
            <h3>{build + " · Check first"}</h3>
            <p>
              Tap any modifiers on the list to check them together. These are
              common effects, not a complete list.
            </p>
            {guide
              .filter(
                (r, i, all) =>
                  r.level === "Avoid" &&
                  all.findIndex((x) => x.reason === r.reason) === i,
              )
              .slice(0, 4)
              .map((r) => (
                <div key={r.line} className={s.mod}>
                  <strong>{r.line}</strong>
                  <small>{r.reason}</small>
                </div>
              ))}
          </div>
        ) : !rows?.length ? (
          <div
            className={s.empty}
            style={{
              backgroundImage:
                "linear-gradient(#08101570,#071116f2),url(/images/world.webp)",
            }}
          >
            <ShieldAlert size={44} color="var(--gold)" />
            <h2 role="status">
              {text.trim()
                ? "Cannot assess this Waystone"
                : "What could hurt your build?"}
            </h2>
            <p>
              {text.trim()
                ? "Copy one identified English Waystone with its item class and modifier lines."
                : "Hover a Waystone in your inventory, press Ctrl + C and paste it here. Try the example to see how priorities change with your build."}
            </p>
          </div>
        ) : (
          <section className={s.panel}>
            <div role="status">
              <small>
                {build +
                  " · " +
                  high +
                  " avoid · " +
                  other +
                  " watch · " +
                  rows.filter((r) => r.level === "Wanted").length +
                  " wanted · " +
                  rows.filter((x) => x.level === "Unrated").length +
                  " unrated"}
              </small>
              <h2>
                {high
                  ? "Avoid for this build"
                  : other || rows.some((r) => r.level === "Unrated")
                    ? "Review before running"
                    : "No risks flagged by your current rules"}
              </h2>
              <p>
                These are general priorities. Check your actual defences and any
                unrated lines before opening the map.
              </p>
            </div>
            {notes.map((note) => (
              <div key={note} className={s.mod} data-risk="Watch">
                {note}
              </div>
            ))}
            {rows.map(({ line, level, reason }) => (
              <div key={line} className={s.mod}>
                <strong data-risk={level}>{level}</strong>
                <div>{line}</div>
                <small>{reason}</small>
              </div>
            ))}
          </section>
        )}
      </div>
    </>
  );
}
