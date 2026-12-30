"use client";
import { useEffect, useState, type ReactNode } from "react";
import type { ModifierIndex } from "./modifier-index";
import type { config } from "./db";
import { Ask } from "./Chat";
import { Preview } from "./Preview";
import { modifierSearchText } from "./modifier-search";
import { modifierLocation, readModifierLocation } from "./catalog-routing";
import { catalogPageSize } from "./catalog-links";
import s from "./workbench.module.css";
type Entry = ModifierIndex["rows"][number];
type Params = Record<string, string>;
const label = (v: string) =>
  v.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ");
const link = (path: string, p: Params) =>
  path +
  (Object.values(p).some(Boolean)
    ? "?" + new URLSearchParams(Object.entries(p).filter(([, v]) => v))
    : "");
const alpha = (a: Entry, b: Entry) => a.name.localeCompare(b.name);
export function BaseChoice({
  rows,
  value,
}: {
  rows: [string, string][];
  value?: string;
}) {
  return (
    <label>
      Base
      <select name="base" defaultValue={value || ""}>
        <option value="">Choose base</option>
        {rows.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
export function SlotLinks({
  slots,
  name,
  navigate,
}: {
  navigate: (href: string) => void;
  slots: string[];
  name: string;
}) {
  const [all, setAll] = useState(false);
  return (
    <>
      {(all ? slots : slots.slice(0, 3)).map((t) => (
        <button
          type="button"
          className={s.action}
          key={t}
          onClick={() =>
            navigate(
              "/database/modifiers?" +
                new URLSearchParams({ slot: t, q: name }),
            )
          }
        >
          {t.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ")}{" "}
        </button>
      ))}
      {slots.length > 3 && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show fewer" : "+" + (slots.length - 3) + " slots"}
        </button>
      )}
    </>
  );
}

function PageLink({
  href,
  navigate,
  children,
}: {
  href: string;
  navigate: (url: string) => void;
  children: string;
}) {
  return /^\/database\/modifiers(?:\?page=\d+)?#/.test(href) ? (
    <a href={href}>{children}</a>
  ) : (
    <button type="button" className={s.action} onClick={() => navigate(href)}>
      {children}
    </button>
  );
}
const effect = (x: Entry) => x.body;
export function ModifierControls({
  initial,
  settings,
  icons,
  params,
}: {
  initial: ModifierIndex;
  settings: ReturnType<typeof config>;
  icons: { slot: string; art: ReactNode }[];
  params: Params;
}) {
  const path = "/database/modifiers";
  const [index, setIndex] = useState(initial);
  const [p, setParams] = useState(params);
  const [error, setError] = useState(false);
  const ready = index !== initial;
  useEffect(() => {
    const controller = new AbortController();
    const sync = () => {
      if (new URLSearchParams(location.search).has("entry")) {
        setParams(params);
        return;
      }
      setParams(Object.fromEntries(readModifierLocation(location.search, location.hash)));
      if (location.hash.startsWith("#affixes?"))
        requestAnimationFrame(() => document.getElementById("affixes")?.scrollIntoView());
    };
    fetch("/api/modifier-index?v=" + encodeURIComponent(settings.snapshot), {
      signal: controller.signal,
    })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        if (!controller.signal.aborted) {
          setIndex(data);
          sync();
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    window.addEventListener("popstate", sync);
    window.addEventListener("hashchange", sync);
    return () => {
      controller.abort();
      window.removeEventListener("popstate", sync);
      window.removeEventListener("hashchange", sync);
    };
  }, [settings.snapshot, params]);
  function navigate(url: string) {
    const next = new URL(url, location.href);
    url = path + modifierLocation(next.searchParams, next.hash);
    if (!ready) {
      location.assign(url);
      return;
    }
    history.pushState(null, "", url);
    setParams(Object.fromEntries(readModifierLocation(location.search, location.hash)));
    if (next.hash === "#affixes")
      requestAnimationFrame(() =>
        document.getElementById("affixes")?.scrollIntoView(),
      );
  }
  const { bases, options } = index;
  if (
    !ready &&
    (params.filtered || Object.keys(params).some((k) => k !== "page"))
  )
    return (
      <p role="status">
        {error ? (
          <button type="button" onClick={() => location.reload()}>
            Reload modifiers
          </button>
        ) : (
          "Loading modifiers…"
        )}
      </p>
    );
  const craftTarget = p.slot ? "my " + p.slot.toLowerCase() : "my equipment";
  const choices = bases.filter((b) => !p.slot || b.type === p.slot),
    base = choices.find((b) => b.id === p.base);
  const level = (x: Entry) => Number(x.props["Required level (export)"]);
  const allowed = base ? new Set(index.pools[base.pool]) : null;
  const rows = index.rows.filter(
    (x, i) =>
      (!p.slot || x.slots.includes(p.slot)) &&
      (!allowed || allowed.has(i)) &&
      (!p.type || p.type === x.type) &&
      (!p.ilvl || level(x) <= Number(p.ilvl)) &&
      (!p.stat ||
        label(String(x.props.Group) + " " + effect(x))
          .toLowerCase()
          .includes(p.stat.toLowerCase())) &&
      (!p.q || modifierSearchText(x).includes(p.q.trim().toLowerCase())),
  );
  if (p.sort === "name") rows.sort(alpha);
  if (p.sort === "level") rows.sort((a, b) => level(a) - level(b));
  const last = Math.max(
      1,
      Math.ceil((ready ? rows.length : index.total) / catalogPageSize),
    ),
    page = Math.max(1, Math.min(last, parseInt(p.page) || 1));
  const rules = index.planning;
  const pool = allowed
    ? index.rows.filter(
        (x, i) => allowed.has(i) && (!p.ilvl || level(x) <= Number(p.ilvl)),
      )
    : [];
  const chosen = [...new Set((p.plan || "").split(",", 6))]
    .flatMap((id) => pool.filter((x) => x.id === id))
    .slice(0, 6);
  const conflicts = (x: Entry) =>
    chosen.some((y) => y.groups.some((g) => x.groups.includes(g)));
  const planLink = (list: Entry[]) =>
    link(path, { ...p, plan: list.map((x) => x.id).join(",") }) + "#affixes";
  const pageLink = (n: number) =>
    link(path, { ...p, page: n === 1 ? "" : String(n) }) + "#affixes";
  return (
    <>
      {error && (
        <button type="button" onClick={() => location.reload()}>
          Reload equipment filters
        </button>
      )}
      <div className={s.iconRow}>
        {icons.map(({ slot, art }) => (
          <button
            type="button"
            key={slot}
            aria-current={slot === p.slot ? "page" : undefined}
            onClick={() =>
              navigate(link(path, { ...p, slot, base: "", plan: "", page: "" }))
            }
          >
            {art}
            {slot}
          </button>
        ))}
      </div>
      <form
        key={JSON.stringify(p)}
        onSubmit={(event) => {
          event.preventDefault();
          const fields = Object.fromEntries(
            new FormData(event.currentTarget),
          ) as Params;
          if (fields.base !== p.base || fields.slot !== (p.slot || ""))
            delete fields.plan;
          if (
            fields.slot &&
            fields.slot !== p.slot &&
            !bases.some((b) => b.id === fields.base && b.type === fields.slot)
          )
            delete fields.base;
          navigate(link(path, fields));
        }}
      >
        {base && p.plan && <input type="hidden" name="plan" value={p.plan} />}
        <input
          name="q"
          aria-label="Search modifiers"
          placeholder="Name or effect"
          defaultValue={p.q}
        />
        <select name="slot" aria-label="Equipment slot" defaultValue={p.slot}>
          <option value="">All equipment</option>
          {options.map((t) => (
            <option key={t} value={t}>
              {label(t)}
            </option>
          ))}
        </select>
        <BaseChoice
          rows={choices.map((x) => [x.id, x.name + " · " + label(x.type)])}
          value={base?.id}
        />
        <label>
          Item level
          <input
            name="ilvl"
            type="number"
            min="1"
            max="100"
            defaultValue={p.ilvl}
          />
        </label>
        <select aria-label="Affix" name="type" defaultValue={p.type}>
          <option value="">All affixes</option>
          <option value="prefix">Prefix</option>
          <option value="suffix">Suffix</option>
        </select>
        <select aria-label="Property" name="stat" defaultValue={p.stat}>
          <option value="">All properties</option>
          {[
            "Damage",
            "Life",
            "Mana",
            "Resistance",
            "Armour",
            "Evasion",
            "Energy Shield",
            "Attack",
            "Spell",
            "Critical",
            "Speed",
          ].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select aria-label="Order" name="sort" defaultValue={p.sort}>
          <option value="">By family</option>
          <option value="level">Item level</option>
          <option value="name">Name</option>
        </select>
        <button>Apply</button>
        <a href={path}>Reset</a>
      </form>
      {p.base && !base && (
        <p>
          The selected base does not match this slot. Showing all bases in this
          slot.
        </p>
      )}
      <h2 id="affixes">
        {base?.name || p.slot || "All equipment"} ·{" "}
        {ready ? rows.length : index.total} modifiers
      </h2>
      <p>
        Minimum item level determines eligibility. Slot results combine multiple
        bases. Select a base to narrow them down. Roll weights are not odds.
      </p>
      {base && rules && (
        <article className={s.plan}>
          <h3>Crafting worksheet</h3>
          <p>
            Pin up to six target affixes. Shared modifier groups are flagged.
            This checks base, item level and group overlap only. Special
            crafting conditions and slot limits may differ.
          </p>
          {chosen.map((x) => (
            <p key={x.id}>
              {x.type} · {effect(x)}{" "}
              <button
                className={s.action}
                type="button"
                onClick={() =>
                  navigate(planLink(chosen.filter((y) => y !== x)))
                }
              >
                Remove ×
              </button>
            </p>
          ))}
          {chosen.length > 0 && (
            <button
              className={s.action}
              type="button"
              onClick={() => navigate(planLink([]))}
            >
              Clear targets
            </button>
          )}
        </article>
      )}
      <Ask
        settings={settings}
        context={base ? [{ id: base.id, name: base.name }] : []}
        starters={{
          title: base?.name || p.slot || "Crafting modifiers",
          questions: [
            "How do I craft " +
              ([p.q, p.stat, p.type].filter(Boolean).join(" ") ||
                "a useful modifier") +
              " on " +
              (base?.name || craftTarget) +
              (p.ilvl ? " at item level " + p.ilvl : "") +
              (chosen.length
                ? " targeting " + chosen.map(effect).join(", ")
                : "") +
              "?",
            "What item level do I need for " +
              (p.stat || p.q || "the modifiers I want") +
              "?",
            "Which prefixes and suffixes can appear together on " +
              (base?.name || craftTarget) +
              "?",
            "Is it worth crafting on " +
              (base?.name || craftTarget) +
              " or should I find a better base?",
          ],
        }}
      />
      <div className={s.table}>
        <table>
          <thead>
            <tr>
              {["Modifier", "Affix", "Min. iLvl", "Effect", "Equipment"].map(
                (x) => (
                  <th key={x}>{x}</th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {rows
              .slice(
                (page - 1) * catalogPageSize - index.offset,
                page * catalogPageSize - index.offset,
              )
              .map((x) => (
                <tr key={x.id}>
                  <td>
                    <Preview
                      intro={`A crafting ${x.type.toLowerCase()} in the ${label(String(x.props.Group))} group.`}
                      name={x.name.split(" · ")[0]}
                      item={{
                        id: x.id,
                        name: x.name,
                        kind: x.kind,
                        type: x.type,
                      }}
                      info={
                        <>
                          <small>
                            {x.type} · Item level {level(x)}
                          </small>
                          <span>{effect(x)}</span>
                          <small>{label(String(x.props.Group))}</small>
                        </>
                      }
                      more={<div>{x.slots.join(" · ")}</div>}
                    >
                      <b>{x.name.split(" · ")[0]}</b>
                    </Preview>
                    {base && rules && (
                      <div>
                        {chosen.includes(x) ? (
                          "Pinned"
                        ) : conflicts(x) ? (
                          "Shared group"
                        ) : chosen.length < 6 ? (
                          <button
                            className={s.action}
                            type="button"
                            onClick={() => navigate(planLink([...chosen, x]))}
                          >
                            + Pin target
                          </button>
                        ) : (
                          ""
                        )}
                      </div>
                    )}
                  </td>
                  <td data-type={x.type}>{x.type}</td>
                  <td>{level(x)}</td>
                  <td>{effect(x) || label(String(x.props.Group))}</td>
                  <td>
                    <SlotLinks
                      navigate={navigate}
                      slots={x.slots}
                      name={x.name.split(" · ")[0]}
                    />
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {!rows.length && (
        <p>No matching affixes. Try a different level or base.</p>
      )}
      <div className={s.links}>
        {page > 1 && (
          <PageLink href={pageLink(page - 1)} navigate={navigate}>
            ← Previous
          </PageLink>
        )}
        Page {page} / {last}
        {page < last && (
          <PageLink href={pageLink(page + 1)} navigate={navigate}>
            Next →
          </PageLink>
        )}
      </div>
    </>
  );
}
