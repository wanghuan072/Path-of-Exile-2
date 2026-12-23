"use client";
import { useState } from "react";
import { Thumb } from "./Thumb";
import s from "./tools.module.css";
export function Forge({
  catalog,
  icons,
  catalysts,
  query = "",
  view,
}: {
  catalog: {
    source: string;
    checked: string;
    recipes: { input: string; output: string; needs: (string | number)[][] }[];
  };
  icons: Record<string, string>;
  catalysts: { name: string; body: string }[];
  query?: string;
  view: string;
}) {
  const [q, search] = useState(query ?? ""),
    [mode, filter] = useState("All"),
    [limit, more] = useState(12);
  const forge = view === "forge";
  const options = forge
    ? ["All", "Runeforged", "Runemastered"]
    : ["All", "Ring or amulet", "Jewel"];
  const match = (s: string) =>
    q
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .every((w) => s.toLowerCase().includes(w));
  const recipes = catalog.recipes.filter(
    (r) =>
      (mode === "All" || r.output.startsWith(mode + " ")) &&
      match([r.input, r.output, ...r.needs.flat()].join(" ")),
  );
  const list = catalysts.filter(
    (c) =>
      (mode === "All" || c.body.toLowerCase().includes(mode.toLowerCase())) &&
      match(c.name + " " + c.body),
  );
  const count = forge ? recipes.length : list.length;
  return (
    <section className={s.tools}>
      <div className={s.panel}>
        <h2>{forge ? "Runeforging recipes" : "Catalyst effects"}</h2>
        <p>
          {forge
            ? "Search by starting item, result or material. Match the full input name, including any required unique. Results with the same name may have different inputs."
            : "Choose your item type and search for the modifiers you want to enhance. Applying a different quality replaces the existing type."}
        </p>
        <input
          type="search"
          aria-label="Search materials"
          value={q}
          maxLength={100}
          placeholder={forge ? "Try Vile Robe or Verisium" : "Try Life or Fire"}
          onChange={(e) => {
            search(e.target.value);
            more(12);
          }}
        />
        <div className={s.chips}>
          {options.map((o) => (
            <button
              key={o}
              aria-pressed={mode === o}
              onClick={() => {
                filter(o);
                more(12);
              }}
            >
              {o}
            </button>
          ))}
          <button
            onClick={() => {
              search("");
              filter("All");
              more(12);
            }}
          >
            Clear filters
          </button>
        </div>
        <small role="status">
          {count ? count + " results" : "No matches. Try clearing filters."}
        </small>
        {forge && (
          <small>
            <a href={catalog.source}>PoE2DB · Runeforging ↗</a>
            {" · Checked " +
              catalog.checked +
              " · Check costs in game before spending."}
          </small>
        )}
      </div>
      <div className={s.supplyGrid}>
        {forge
          ? recipes.slice(0, limit).map((r) => (
              <article className={s.panel} key={JSON.stringify(r)}>
                <div className={s.identity}>
                  <Thumb src={icons[r.output] ?? icons[r.input]} />
                  <div>
                    <small>Result</small>
                    <h3>{r.output}</h3>
                  </div>
                </div>
                <div className={s.material}>
                  <Thumb src={icons[r.input]} />
                  <div>
                    <small>Required item</small>
                    {r.input}
                  </div>
                </div>
                {r.needs.map(([name, n]) => (
                  <div key={name} className={s.row}>
                    {icons[name] && <Thumb src={icons[name]} />}
                    <span>{name}</span>
                    <strong>{"× " + n}</strong>
                  </div>
                ))}
              </article>
            ))
          : list.slice(0, limit).map((c) => (
              <article key={c.name} className={s.panel}>
                <div className={s.identity}>
                  <Thumb src={icons[c.name]} />
                  <h3>{c.name}</h3>
                </div>
                <p>{c.body}</p>
              </article>
            ))}
      </div>
      {limit < count && (
        <button onClick={() => more(limit + 24)}>Show more results</button>
      )}
    </section>
  );
}
