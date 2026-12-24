"use client";
import { useEffect, useMemo, useState } from "react";
import type { Point } from "./db";
import { useKit, toggleKit } from "./Loadout";
import { sets, type WeaponSet } from "./passive-planner";
import {
  attributes,
  uniqueRules,
  rolledLine,
  encounterFields,
  canTrigger,
  wholeField,
  eventNames,
  type CycleKey,
  opposites,
  character,
  defaults,
  type Settings,
  type CharacterData,
  type Sources,
} from "./tree-stats";
import s from "./tree.module.css";
const versions = ["0.5.5h", "0.5.5", "0.5.4", "0.5.2", "0.5.1", "0.4.0"];
export const tones = { New: "#7de7ac", Changed: "#f3c56c", Removed: "#ff8276" };
type Kind = keyof typeof tones;
export type Change = {
  id: number;
  kind: Kind;
  before?: Omit<Point, "id" | "edges">;
  fields?: string[];
  added?: number[];
  lost?: number[];
};
type Patch = {
  version: string;
  hash: string;
  commit: string;
  changes: Change[];
};
function useFile<T extends { commit: string; version: string }>(
  name: string,
  commit: string,
  version?: string,
) {
  const [attempt, retry] = useState(0);
  const key = JSON.stringify([name, commit, version, attempt]);
  const [result, put] = useState<{ key: string; data?: T; error?: string }>();
  useEffect(() => {
    if (!name) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      controller.abort();
      put({ key, error: "Request timed out." });
    }, 15000);
    async function load() {
      try {
        const r = await fetch("/tree-data/" + name + ".json", {
          signal: controller.signal,
          cache: attempt ? "reload" : "default",
        });
        if (!r.ok) throw Error();
        const data = await r.json();
        if (controller.signal.aborted) return;
        if (data.commit !== commit || (version && data.version !== version)) {
          put({ key, error: "Data does not match the current tree version." });
          return;
        }
        if (name === "character") {
          if (!Array.isArray(data.uniques)) throw Error();
          for (const field of [
            "equipment",
            "cycles",
            "multipliers",
            "bases",
            "dots",
            "unarmed",
            "gear",
            "gems",
            "supports",
          ])
            if (
              !data[field] ||
              typeof data[field] !== "object" ||
              Array.isArray(data[field])
            )
              throw Error();
        } else if (
          !Array.isArray(data.changes) ||
          !data.changes.every(
            (row: Change) =>
              Number.isInteger(row.id) &&
              Object.hasOwn(tones, row.kind) &&
              (row.kind === "New" ||
                (row.before &&
                  Number.isFinite(row.before.x) &&
                  Number.isFinite(row.before.y))),
          ) ||
          new Set(data.changes.map((row: Change) => row.id)).size !==
            data.changes.length
        )
          throw Error();
        put({ key, data });
      } catch {
        if (!controller.signal.aborted)
          put({ key, error: "Data unavailable." });
      } finally {
        clearTimeout(timer);
      }
    }
    void load();
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [name, commit, version, key, attempt]);
  return result?.key === key
    ? { ...result, retry: () => retry((n) => n + 1) }
    : undefined;
}
export function useComparison(
  enabled: boolean,
  commit: string,
  points: Map<number, Point>,
  allocated: Set<number>,
) {
  const [version, select] = useState(versions[0]),
    [kind, filter] = useState<Kind | "All">("All"),
    [search, query] = useState(""),
    [hide, exclude] = useState(false),
    [only, restrict] = useState(false);
  const file = useFile<Patch>(enabled ? version : "", commit, version);
  const source = file?.data?.changes;
  const rows = useMemo(
    () =>
      source?.filter((c) => {
        const n = points.get(c.id);
        return (
          (!only || allocated.has(c.id)) &&
          (!hide || c.fields?.join() !== "position") &&
          (/^#?\d+$/.test(search.trim())
            ? c.id === Number(search.trim().replace("#", ""))
            : [
                c.before?.name,
                c.before?.body,
                n?.name,
                n?.body,
                c.before?.branch,
                n?.branch,
              ]
                .join(" ")
                .toLowerCase()
                .includes(search.toLowerCase().trim()))
        );
      }) ?? [],
    [source, only, hide, allocated, points, search],
  );
  const marks = useMemo(
    () =>
      new Map(
        rows
          .filter((c) => kind === "All" || c.kind === kind)
          .map((c) => [c.id, c]),
      ),
    [rows, kind],
  );
  return {
    file,
    version,
    select,
    kind,
    filter,
    search,
    query,
    hide,
    exclude,
    only,
    restrict,
    rows,
    marks,
  };
}
export function Changes({
  comparison: c,
  pin,
  fromCanvas,
  points,
  current,
  locate,
}: {
  comparison: ReturnType<typeof useComparison>;
  pin?: number;
  fromCanvas: boolean;
  points: Map<number, Point>;
  current: string;
  locate: (row: Change) => void;
}) {
  const [limit, more] = useState(30);
  const selected = pin != null ? c.marks.get(pin) : undefined;
  return (
    <>
      <label>
        Compare against
        <select
          aria-label="Compare against"
          value={c.version}
          onChange={(e) => {
            c.select(e.target.value);
            more(30);
          }}
        >
          {versions.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <small>{c.version + " → " + current + " · by node ID"}</small>
      <input
        type="search"
        aria-label="Filter changes"
        placeholder="Node, effect or ID"
        value={c.search}
        onChange={(e) => {
          c.query(e.target.value);
          more(30);
        }}
      />
      <div className={s.insightFilters}>
        {(["All", "New", "Changed", "Removed"] as const).map((k) => (
          <button
            key={k}
            style={{ color: k === "All" ? "" : tones[k] }}
            disabled={!c.file?.data}
            aria-pressed={k === c.kind}
            onClick={() => {
              c.filter(k);
              more(30);
            }}
          >
            {k +
              " " +
              (!c.file?.data
                ? "—"
                : k === "All"
                  ? c.rows.length
                  : c.rows.filter((r) => r.kind === k).length)}
          </button>
        ))}
      </div>
      <label>
        <input
          type="checkbox"
          checked={c.hide}
          onChange={(e) => c.exclude(e.target.checked)}
        />
        Hide position-only changes
      </label>
      <label>
        <input
          type="checkbox"
          checked={c.only}
          onChange={(e) => c.restrict(e.target.checked)}
        />
        Allocated nodes only
      </label>
      {(c.search || c.only || c.hide || c.kind !== "All") && (
        <button
          onClick={() => {
            c.query("");
            c.restrict(false);
            c.exclude(false);
            c.filter("All");
            more(30);
          }}
        >
          Clear filters
        </button>
      )}
      {!c.file?.data ? (
        <p role="status">
          {c.file?.error || "Loading changes…"}
          {c.file?.error && <button onClick={c.file.retry}>Retry</button>}
        </p>
      ) : (
        <>
          <small>
            Click a result to locate it. Removed nodes use their old position.
            Tree clicks inspect without spending points.
          </small>
          <a
            href={
              "https://github.com/grindinggear/poe2-skilltree-export/blob/" +
              c.file.data.hash +
              "/data.json"
            }
            target="_blank"
            rel="noreferrer"
          >
            GGG export ↗
          </a>
          {!c.marks.size && <p>No changes match these filters.</p>}
          {(selected && fromCanvas
            ? [
                selected,
                ...Array.from(c.marks.values()).filter((r) => r !== selected),
              ]
            : Array.from(c.marks.values())
          )
            .slice(0, limit)
            .map((r) => {
              const n = points.get(r.id),
                b = r.before;
              return (
                <article key={r.id} data-selected={selected === r}>
                  <button
                    onClick={() => locate(r)}
                    style={{ color: tones[r.kind] }}
                  >
                    {r.kind + " · " + (n?.name ?? b?.name) + " #" + r.id}
                  </button>
                  {b && (
                    <p>
                      {"Before · " +
                        b.name +
                        " · " +
                        (b.branch || b.type) +
                        "\n" +
                        (b.body || "—")}
                    </p>
                  )}
                  {n && (
                    <p>
                      {"Now · " +
                        n.name +
                        " · " +
                        (n.branch || n.type) +
                        "\n" +
                        (n.body || "—")}
                    </p>
                  )}
                  {r.fields?.includes("position") && (
                    <small>
                      {b && n
                        ? "Position · " +
                          Math.round(b.x) +
                          ", " +
                          Math.round(b.y) +
                          " → " +
                          Math.round(n.x) +
                          ", " +
                          Math.round(n.y)
                        : "Position changed"}
                    </small>
                  )}
                  {r.added?.length ? (
                    <small>{"Linked to " + r.added.join(", ")}</small>
                  ) : null}
                  {r.lost?.length ? (
                    <small>{"Unlinked from " + r.lost.join(", ")}</small>
                  ) : null}
                </article>
              );
            })}
          {c.marks.size > limit && (
            <button onClick={() => more(limit + 30)}>Show more changes</button>
          )}
        </>
      )}
    </>
  );
}
const fmt = (v: number) =>
  v.toLocaleString("en-US", { maximumFractionDigits: 2 });
function Row({ name, value }: { name: string; value: string | number }) {
  return (
    <div className={s.insightRow}>
      <span>{name}</span>
      <b>{typeof value === "number" ? fmt(value) : value}</b>
    </div>
  );
}
type PassivePreview = {
  nodes: Sources["draft"]["nodes"];
  count: number;
  lane: string;
  name: string;
};
type Props = Pick<Sources, "draft" | "points" | "reference" | "initial"> & {
  hero: string;
  commit: string;
  version?: string;
  third: boolean;
  lane: string;
  locate: (id: number) => void;
  openBuild: () => void;
  preview?: PassivePreview;
};
export function Stats(props: Props) {
  const file = useFile<CharacterData>("character", props.commit, props.version);
  return !props.hero ? (
    <p>Choose a class to calculate your character.</p>
  ) : props.initial.length !== 3 || !props.initial.every(Number.isFinite) ? (
    <p role="status">Starting attributes unavailable for this class.</p>
  ) : !file?.data ? (
    <p role="status">
      {file?.error || "Loading build data…"}
      {file?.error && <button onClick={file.retry}>Retry</button>}
    </p>
  ) : (
    <Sheet {...props} data={file.data} />
  );
}
function Sheet({
  draft,
  points,
  reference,
  initial,
  hero,
  data,
  commit,
  third,
  lane,
  locate,
  openBuild,
  preview,
}: Props & { data: CharacterData }) {
  const kit = useKit(),
    key = "tree.stats." + commit + "." + hero;
  const [weapons, setWeapons] = useState<Partial<Record<WeaponSet, string>>>(
    {},
  );
  const [stored, save] = useState<Settings>(() => {
    try {
      const v = {
        ...defaults,
        ...JSON.parse(localStorage.getItem(key) || "null"),
        weaponText: "",
      };
      if (
        v &&
        v.triggerSpells &&
        typeof v.triggerSpells === "object" &&
        Object.values(v.triggerSpells).every((id) => typeof id === "string") &&
        v.encounters &&
        Object.values(v.encounters).every(
          (cfg) =>
            cfg &&
            typeof cfg === "object" &&
            Object.entries(cfg).every(([key, n]) => {
              if (!Object.hasOwn(encounterFields, key)) return false;
              const [, min, max] = encounterFields[key as CycleKey];
              return (
                typeof n === "number" &&
                Number.isFinite(n) &&
                n >= min &&
                n <= max &&
                (!wholeField(key) || Number.isInteger(n))
              );
            }),
        ) &&
        v.itemExtras &&
        Object.values(v.itemExtras).every((val) => typeof val === "string") &&
        v.gearRolls &&
        v.variants &&
        Object.values(v.variants).every((val) => typeof val === "string") &&
        Object.values(v.gearRolls).every(Number.isFinite) &&
        v.conditions &&
        v.rolls &&
        Object.values(v.conditions).every((a) => typeof a === "boolean") &&
        Object.values(v.rolls).every(Number.isInteger) &&
        [
          ["shock", 0, 100],
          ["stages", 1, 3],
          ["chaosRes", -100, 90],
          ["spreads", 0, 3],
          ["poisons", 0, 100],
          ["wither", 0, 10],
        ].every(
          ([k, min, max]) =>
            Number.isInteger(v[k]) && v[k] >= min && v[k] <= max,
        ) &&
        Number.isInteger(v.level) &&
        v.level >= 1 &&
        v.level <= 100 &&
        v.hit >= 1 &&
        v.hit <= 1e7 &&
        v.penalty >= 0 &&
        v.penalty <= 100 &&
        v.gemLevel >= 1 &&
        v.gemLevel <= 40 &&
        v.chance >= 0 &&
        v.chance <= 100 &&
        v.enemy >= -100 &&
        v.enemy <= 90 &&
        typeof v.extra === "string" &&
        typeof v.choices === "object" &&
        v.choices &&
        v.links &&
        Object.values(v.links).every(Array.isArray) &&
        attributes.includes(v.attribute) &&
        Object.values(v.choices).every((a) => attributes.includes(String(a))) &&
        Object.keys(defaults).every(
          (k) => typeof v[k] === typeof defaults[k as keyof Settings],
        )
      )
        return v;
    } catch {}
    return defaults;
  });
  const [warning, warn] = useState("");
  const [mode, switchSet] = useState<WeaponSet | "auto">("auto");
  const set: WeaponSet =
    mode === "auto"
      ? lane === "set2"
        ? "set2"
        : lane === "set3" && third
          ? "set3"
          : "set1"
      : mode === "set3" && !third
        ? "set1"
        : mode;
  const settings = useMemo(
    () => ({ ...stored, weaponText: weapons[set] ?? "" }),
    [stored, weapons, set],
  );
  function patch(value: Partial<Settings>) {
    const next = { ...stored, ...value };
    save(next);
    try {
      localStorage.setItem(key, JSON.stringify({ ...next, weaponText: "" }));
      warn("");
    } catch {
      warn("Settings cannot be saved in this browser.");
    }
  }
  const x = useMemo(
    () =>
      character({
        draft,
        points,
        reference,
        initial,
        hero,
        kit,
        data,
        settings,
        set,
      }),
    [draft, points, reference, initial, hero, kit, data, settings, set],
  );
  const otherSet = preview?.lane.startsWith("set") && preview.lane !== set;
  const projected =
    preview && !otherSet
      ? character({
          draft: { ...draft, nodes: preview.nodes },
          points,
          reference,
          initial,
          hero,
          kit,
          data,
          settings,
          set,
        })
      : undefined;
  function delta(v: number) {
    return (v > 0 ? "+" : "") + fmt(v);
  }
  function input(
    k:
      | "chaosRes"
      | "stages"
      | "shock"
      | "wither"
      | "spreads"
      | "poisons"
      | "level"
      | "penalty"
      | "enemy"
      | "chance"
      | "gemLevel"
      | "hit",
    title: string,
    min: number,
    max: number,
  ) {
    return (
      <>
        {" "}
        <label>
          {title}
          <input
            type="number"
            required
            aria-label={title}
            min={min}
            max={max}
            defaultValue={settings[k]}
            key={k + resetId}
            onChange={(e) => {
              if (e.target.value && e.target.validity.valid)
                patch({ [k]: e.target.valueAsNumber });
            }}
            onBlur={(e) => (e.target.value = String(settings[k]))}
          />
        </label>
        <small
          className={s.rangeHint}
          role="status"
        >{`Enter a whole number from ${min} to ${max}. Using ${settings[k]}.`}</small>
      </>
    );
  }
  const [resetId, bumpReset] = useState(0);
  const fight = x.encounter,
    cycle = data.cycles[x.gemId];
  const availableSpells = x.picked.filter(
    (e) => e.id !== x.gemId && canTrigger(data.gems[e.id]),
  );
  function cycleField(k: CycleKey) {
    const [original, min, max] = encounterFields[k],
      label =
        k === "energy" && fight.values.event
          ? "Energy per event"
          : k === "units"
            ? fight.values.event === 2
              ? "Metres rolled"
              : fight.values.event === 3
                ? "Charm charges consumed"
                : "Enemy power"
            : original,
      cfg = settings.encounters[x.encounterId] ?? {};
    const changed = cfg[k] != null;
    return (
      <label key={x.encounterId + k + resetId + String(changed)}>
        {label}
        {changed ? " *" : ""}
        <input
          type="number"
          min={min}
          max={max}
          step={wholeField(k) ? 1 : "any"}
          aria-label={label}
          defaultValue={changed ? cfg[k] : ""}
          placeholder={
            x.perUseOnly && k === "interval"
              ? "Required"
              : String(+fight.values[k].toFixed(3))
          }
          onBlur={(e) => {
            const next = { ...cfg };
            if (!e.target.value) delete next[k];
            else if (e.target.validity.valid) next[k] = e.target.valueAsNumber;
            else {
              e.target.value = changed ? String(cfg[k]) : "";
              warn(label + " must be " + min + "–" + max);
              return;
            }
            patch({
              encounters: { ...settings.encounters, [x.encounterId]: next },
            });
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
      </label>
    );
  }
  const [filterGear, filterBy] = useState("");
  const [choice, choose] = useState("");
  const options = data.uniques
    .filter(
      (u) =>
        (u.name + " " + u.type + " " + (data.equipment[u.id]?.base ?? ""))
          .toLowerCase()
          .includes(filterGear.trim().toLowerCase()) &&
        !x.gear.some((e) => e.id === u.id),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  const selected = options.find((e) => e.id === choice);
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
  const occupied = x.gear.filter(
    (e) => selected && slot(e.type) === slot(selected.type),
  );
  const replace =
    occupied.length >= (selected?.type === "Ring" ? 2 : 1)
      ? occupied[0]
      : undefined;
  const attributeOptions = attributes.map((t) => <option key={t}>{t}</option>);
  return (
    <>
      <div className={s.insightRow}>
        <strong>{hero}</strong>
        <button onClick={openBuild}>Skills &amp; equipment</button>
      </div>
      {otherSet && (
        <small>
          Preview belongs to a different weapon set. Choose Follow tree to see
          its effect.
        </small>
      )}
      {projected && preview && (
        <div className={s.gain}>
          <strong>{preview.name + " · " + preview.count + " pts"}</strong>
          <Row
            name="Life + shield"
            value={delta(projected.life + projected.es - x.life - x.es)}
          />
          <Row
            name="Armour / evasion"
            value={
              delta(projected.armour - x.armour) +
              " / " +
              delta(projected.evasion - x.evasion)
            }
          />
          {x.hasHit && projected.hasHit && !x.perUseOnly && (
            <Row
              name="Full-rate hit DPS"
              value={delta(projected.dps - x.dps)}
            />
          )}
          {(x.dotDps > 0 || projected.dotDps > 0) && (
            <Row
              name="Active DoT / sec"
              value={delta(projected.dotDps - x.dotDps)}
            />
          )}
          {fight.ready && projected.encounter.ready && (
            <Row
              name="Fight average DPS"
              value={delta(projected.encounter.total - fight.total)}
            />
          )}
          <small>
            Preview for the selected set. Uncounted effects excluded.
          </small>
        </div>
      )}
      {x.skipped.length > 0 && (
        <small>
          {x.skipped.length + " lines excluded · see Not counted below"}
        </small>
      )}
      {warning && <small>{warning}</small>}
      {input("level", "Character level", 1, 100)}
      <label>
        Weapon set
        <select
          aria-label="Weapon set"
          value={mode === "set3" && !third ? "set1" : mode}
          onChange={(e) => switchSet(e.target.value as typeof mode)}
        >
          <option value="auto">Follow tree · {set.slice(-1)}</option>
          {sets
            .filter((k) => third || k !== "set3")
            .map((k) => (
              <option key={k} value={k}>
                Set {k.slice(-1)}
              </option>
            ))}
        </select>
      </label>
      <div className={s.totals}>
        {[
          ["Life", x.life],
          ["Shield", x.es],
          ["Mana", x.mana],
          ["Spirit", x.spirit],
        ].map(([k, v]) => (
          <span key={k}>
            <b>{v}</b>
            {k}
          </span>
        ))}
      </div>
      <Row
        name="Strength / Dex / Int"
        value={[x.str, x.dex, x.int].join(" / ")}
      />
      <label>
        <input
          type="checkbox"
          checked={settings.enforceGear}
          onChange={(e) => patch({ enforceGear: e.target.checked })}
        />
        Exclude gear below requirements
      </label>
      {x.needs.length > 0 && (
        <small role="status">
          {x.needs.length +
            (settings.enforceGear
              ? " items excluded. See Equipment for requirements."
              : " items below requirements. Included for planning. See Equipment.")}
        </small>
      )}
      <Row name="Life + ES + active mana guard" value={x.pool} />
      <details>
        <summary>Attribute choices · {x.choices.length}</summary>
        <label>
          Unassigned +5
          <select
            value={settings.attribute}
            onChange={(e) => patch({ attribute: e.target.value })}
          >
            {attributeOptions}
          </select>
        </label>
        {x.choices.map((id) => (
          <label key={id}>
            <button onClick={() => locate(id)}>#{id}</button>
            <select
              value={settings.choices[id] || ""}
              onChange={(e) => {
                const choices = { ...settings.choices };
                if (e.target.value) choices[id] = e.target.value;
                else delete choices[id];
                patch({ choices });
              }}
            >
              <option value="">Default</option>
              {attributeOptions}
            </select>
          </label>
        ))}
      </details>
      <details>
        <summary>Unique effects · {x.profiles.length}</summary>
        <small>
          1.0 profiles · Shared Build equipment. Rolls start at minimum. Set
          them to your item values and omit them from custom modifiers.
        </small>
        <input
          type="search"
          placeholder="Find unique, slot or base"
          aria-label="Filter unique items"
          value={filterGear}
          onChange={(e) => filterBy(e.target.value)}
        />
        <label>
          Unique item
          <select
            aria-label="Unique item"
            value={selected?.id ?? ""}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">
              {options.length ? "Choose a profile" : "No matching items"}
            </option>
            {options.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
                {["Grand Spectrum", "Grip of Kulemak"].includes(u.name)
                  ? " · " + u.id
                  : ""}
              </option>
            ))}
          </select>
        </label>
        {selected && (
          <>
            <small>
              {uniqueRules[selected.name]?.effect ??
                data.equipment[selected.id]?.base ??
                "Identity only · Add verified global modifiers manually."}
            </small>
            <button
              onClick={() => {
                try {
                  toggleKit(selected);
                  choose("");
                  filterBy("");
                  warn("");
                } catch {
                  warn(
                    "Could not update equipment. Check available Build slots and browser storage.",
                  );
                }
              }}
            >
              {replace ? "Replace " + replace.name : "Equip " + selected.name}
            </button>
          </>
        )}
        {x.profiles.map((e) => {
          const entry = data.equipment[e.id],
            rule = uniqueRules[e.name] ?? {
              effect: entry?.base ?? "Identity only",
              rolls: {},
            };
          const variants =
            e.name === "Grand Spectrum"
              ? ["Ruby", "Emerald", "Sapphire"].flatMap((t) =>
                  [1, 2, 3].map((n) => t + " " + n + " socketed"),
                )
              : Array.from(
                  new Set(
                    entry?.lines.flatMap((l) => (l[1] ? [l[1]] : [])) ?? [],
                  ),
                );
          return (
            <article key={e.id}>
              <strong>{e.name}</strong>
              <p>
                {e.name === "Grand Spectrum"
                  ? "One jewel · Select its colour and total socketed count. Enable in Combat conditions."
                  : rule.effect}
              </p>
              {!uniqueRules[e.name] && (
                <>
                  <small>
                    Check Applied lines and Not counted. Only recognised
                    modifiers affect stats.
                  </small>
                  <label>
                    Extra global modifiers for this item
                    <textarea
                      aria-label={"Extra modifiers · " + e.name}
                      rows={2}
                      maxLength={1200}
                      value={settings.itemExtras[e.id] ?? ""}
                      placeholder="Missing rolls only, one per line"
                      onChange={(ev) =>
                        patch({
                          itemExtras: {
                            ...settings.itemExtras,
                            [e.id]: ev.target.value,
                          },
                        })
                      }
                    />
                  </label>
                  {[
                    "Megalomaniac",
                    "Flesh Crucible",
                    "Prism of Belief",
                  ].includes(e.name) && (
                    <>
                      <small>
                        Enable this jewel in Combat conditions. Select only what
                        rolled on your item.
                      </small>
                      {Array.from(
                        { length: e.name === "Megalomaniac" ? 3 : 1 },
                        (_, i) => {
                          const skill = e.name === "Prism of Belief";
                          const label = skill
                            ? "Affected skill"
                            : e.name === "Megalomaniac"
                              ? "Notable"
                              : "Keystone";
                          const slot = skill ? e.id : e.id + "/node/" + i;
                          const list = skill
                            ? x.picked
                            : [...points.values()]
                                .filter((p) => p.type === label && !p.branch)
                                .sort((a, b) => a.name.localeCompare(b.name));
                          return (
                            <label key={slot}>
                              {label} {list.length && !skill ? i + 1 : ""}
                              <select
                                value={settings.variants[slot] ?? ""}
                                onChange={(ev) =>
                                  patch({
                                    variants: {
                                      ...settings.variants,
                                      [slot]: ev.target.value,
                                    },
                                  })
                                }
                              >
                                <option value="">
                                  Choose {label.toLowerCase()}
                                </option>
                                {list.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name}
                                  </option>
                                ))}
                              </select>
                            </label>
                          );
                        },
                      )}
                    </>
                  )}
                  {variants.length > 0 && (
                    <label>
                      Variant
                      <select
                        value={settings.variants[e.id] ?? ""}
                        onChange={(ev) =>
                          patch({
                            variants: {
                              ...settings.variants,
                              [e.id]: ev.target.value,
                            },
                          })
                        }
                      >
                        <option value="">Common lines only</option>
                        {variants.map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  {entry?.lines.map(([raw, group], index) => {
                    if (group && settings.variants[e.id] !== group) return null;
                    return (
                      <div key={index}>
                        <p>
                          {rolledLine(raw, e.id, index, settings.gearRolls)}
                        </p>
                        {Array.from(
                          raw.matchAll(
                            /\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g,
                          ),
                          ([, a, b], i) => {
                            const k = e.id + "/" + index + "/" + i,
                              lo = Math.min(+a, +b),
                              hi = Math.max(+a, +b);
                            return (
                              <label key={k}>
                                Roll {i + 1} · {lo}–{hi}
                                <input
                                  type="number"
                                  min={lo}
                                  max={hi}
                                  step={
                                    a.includes(".") || b.includes(".")
                                      ? "any"
                                      : 1
                                  }
                                  defaultValue={settings.gearRolls[k] ?? +a}
                                  onBlur={(ev) => {
                                    const v = ev.target;
                                    if (v.value && v.validity.valid)
                                      patch({
                                        gearRolls: {
                                          ...settings.gearRolls,
                                          [k]: v.valueAsNumber,
                                        },
                                      });
                                    else
                                      v.value = String(
                                        settings.gearRolls[k] ?? +a,
                                      );
                                  }}
                                  onKeyDown={(ev) => {
                                    if (ev.key === "Enter")
                                      ev.currentTarget.blur();
                                  }}
                                />
                              </label>
                            );
                          },
                        )}
                      </div>
                    );
                  })}
                </>
              )}
              {settings.enforceGear && x.unmetIds.has(e.id) && (
                <small>Excluded · Requirements not met</small>
              )}
              {Object.entries(rule.rolls ?? {}).map(([label, [min, max]]) => {
                const key = e.name + " · " + label;
                const value = settings.rolls[key];
                return (
                  <label key={key}>
                    {label}
                    <select
                      aria-label={key}
                      value={value >= min && value <= max ? value : min}
                      onChange={(ev) =>
                        patch({
                          rolls: {
                            ...settings.rolls,
                            [key]: Number(ev.target.value),
                          },
                        })
                      }
                    >
                      {Array.from({ length: max - min + 1 }, (_, i) => (
                        <option key={i}>{min + i}</option>
                      ))}
                    </select>
                  </label>
                );
              })}
              <button
                onClick={() => {
                  try {
                    toggleKit(e);
                    warn("");
                  } catch {
                    warn("Cannot update equipment in this browser.");
                  }
                }}
              >
                Unequip {e.name}
              </button>
            </article>
          );
        })}
      </details>
      <details open>
        <summary>Offence</summary>
        {x.picked.length > 0 && (
          <label>
            Main skill
            <select
              value={x.gemId}
              onChange={(e) => patch({ gem: e.target.value })}
            >
              {x.picked.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {x.gemId && x.gemLevel !== settings.gemLevel && (
          <Row name="Effective gem level" value={x.gemLevel} />
        )}
        {x.gemId ? (
          input("gemLevel", "Gem level", 1, 40)
        ) : (
          <small>{x.bare ? "Unarmed attack" : "Basic weapon attack"}</small>
        )}
        {x.gemId && x.supports.length > 0 && (
          <details>
            <summary>Link supports</summary>
            <small>
              Check compatibility in Build. Only tick supports that are linked
              in game. See Combat conditions for supported triggers.
            </small>
            {x.supports.map((g) => {
              const links = settings.links[x.gemId] ?? [];
              return (
                <label key={g.id}>
                  <input
                    type="checkbox"
                    checked={links.includes(g.id)}
                    onChange={(e) =>
                      patch({
                        links: {
                          ...settings.links,
                          [x.gemId]: e.target.checked
                            ? [...links, g.id]
                            : links.filter((i) => i !== g.id),
                        },
                      })
                    }
                  />
                  {g.name}
                </label>
              );
            })}
          </details>
        )}
        {x.attack && !x.skillBase && (
          <details>
            <summary>
              {x.override ? "Pasted weapon active" : "Paste weapon stats"}
            </summary>
            <textarea
              aria-label="Weapon text"
              rows={4}
              maxLength={10000}
              placeholder={
                "Physical Damage: 40-70\nAttacks per Second: 1.20\nCritical Hit Chance: 5%"
              }
              value={settings.weaponText}
              onChange={(e) =>
                setWeapons({ ...weapons, [set]: e.target.value })
              }
            />
            <small>
              {"Set " +
                set.slice(-1) +
                " only. Paste one English item to override the shared equipment base."}{" "}
              Include critical chance and individual damage types. Only the
              weapon panel is read. Closing stats clears this paste.
            </small>
            <button
              disabled={!settings.weaponText}
              onClick={() => setWeapons({ ...weapons, [set]: "" })}
            >
              Use database weapon
            </button>
          </details>
        )}
        {x.attack && <Row name="Accuracy rating" value={x.accuracy} />}
        {x.attack && input("chance", "Hit chance %", 0, 100)}
        {input(
          "enemy",
          settings.separateChaos
            ? "Enemy elemental res %"
            : "Enemy elemental & chaos res %",
          -100,
          90,
        )}
        <label>
          <input
            type="checkbox"
            checked={settings.separateChaos}
            onChange={(e) =>
              patch({
                separateChaos: e.target.checked,
                chaosRes: settings.enemy,
              })
            }
          />
          Separate chaos resistance
        </label>
        {settings.separateChaos &&
          input("chaosRes", "Enemy chaos res %", -100, 90)}
        <details>
          <summary>
            Combat conditions ·{" "}
            {x.conditions.filter((k) => settings.conditions[k]).length +
              Number(settings.wither > 0) +
              Number(
                data.dots[x.gemId]?.name === "Contagion" &&
                  settings.spreads > 0,
              )}{" "}
            active
          </summary>
          <small>
            Enable only effects present during the hit. Inflict assumes a
            successful application from an average hit. Enemy movement affects
            Bleeding only. Enemy status describes the target before the hit.
            Check Inflict only when the skill can apply the ailment.
          </small>
          {x.conditions.map((k) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={!!settings.conditions[k]}
                onChange={(e) => {
                  const conditions = {
                    ...settings.conditions,
                    [k]: e.target.checked,
                  };
                  if (e.target.checked)
                    for (const pair of opposites)
                      if (pair.includes(k))
                        for (const other of pair)
                          if (other !== k) conditions[other] = false;
                  patch({ conditions });
                }}
              />
              {k}
            </label>
          ))}
          {Object.entries(x.chances)
            .filter(([, n]) => n > 0)
            .map(([k, n]) => (
              <Row
                key={k}
                name={k + " chance from modifiers"}
                value={n + "%"}
              />
            ))}
          {settings.conditions["Shocked enemy"] &&
            input("shock", "Shock effect %", 0, 100)}
          {data.dots[x.gemId]?.name === "Worldcutter" &&
            input("stages", "Worldcutter stages", 1, 3)}
          {input("wither", "Withered stacks", 0, 10)}
          {data.dots[x.gemId]?.name === "Contagion" &&
            input("spreads", "Contagion spreads", 0, 3)}
          {x.conditions.includes("Inflict Poison") &&
            settings.conditions["Inflict Poison"] &&
            x.maxPoisons > 1 && (
              <label>
                Poison stack limit
                <select
                  value={Math.min(settings.poisons, x.maxPoisons)}
                  onChange={(e) => patch({ poisons: +e.target.value })}
                >
                  <option value="0">Auto · {x.maxPoisons}</option>
                  {Array.from({ length: x.maxPoisons }, (_, i) => (
                    <option key={i}>{i + 1}</option>
                  ))}
                </select>
              </label>
            )}
          <button
            onClick={() => {
              bumpReset((n) => n + 1);
              patch({
                conditions: {},
                wither: 0,
                spreads: 0,
                stages: 1,
                poisons: 0,
                shock: 20,
              });
            }}
          >
            Reset conditions
          </button>
          {x.inactive.map((l, i) => (
            <p key={i}>Inactive · {l}</p>
          ))}
        </details>
        <details open>
          <summary>Fight estimate · {fight.values.seconds}s</summary>
          {fight.ready ? (
            <>
              <div className={s.totals + " " + s.fightTotals}>
                <span>
                  <b>{fmt(fight.total)}</b>Avg DPS
                </span>
                <span>
                  <b>{fight.uses}</b>Uses
                </span>
                <span>
                  <b>{fmt(fight.hitDps)}</b>Hit/s
                </span>
                <span>
                  <b>{fmt(fight.dotDps)}</b>DoT/s
                </span>
              </div>
              {x.hasHit && (
                <Row name="Hit attempts in window" value={fight.attempts} />
              )}
              {cycle?.clip && (
                <Row name="Reloads completed" value={fight.reloads} />
              )}
              {fight.sacrifices > 0 && (
                <Row
                  name="Life sacrificed for bolts"
                  value={fight.sacrifices * 300}
                />
              )}
              {!!fight.values.witherGain && (
                <Row
                  name="Average Withered stacks"
                  value={fmt(fight.averageWither) + " / 10"}
                />
              )}
              {fight.payload && (
                <>
                  <Row
                    name={fight.payload.name + " triggers"}
                    value={fight.procs}
                  />
                  <Row name="Triggered hit DPS" value={fmt(fight.triggerDps)} />
                  {!!fight.blocked && (
                    <small>
                      {fight.blocked} triggers failed for lack of resources.
                    </small>
                  )}
                </>
              )}
              {(!!fight.values.drink || !!fight.values.heal) && (
                <Row
                  name="Mana / Life flasks used"
                  value={fight.drinks + " / " + fight.heals}
                />
              )}
              {(!!cycle?.flask || !!fight.values.drink) && (
                <Row name="Mana charges left" value={fmt(fight.manaCharges)} />
              )}
              {fight.pulses > 0 && (
                <Row
                  name={"Maelstrom · " + fight.pulses + " pulses"}
                  value={fmt(fight.flaskDps) + " DPS"}
                />
              )}
              {fight.waiting > 0.001 && (
                <Row name="Resource wait" value={fmt(fight.waiting) + "s"} />
              )}
              {fight.reason && (
                <small role="status">
                  {fight.reason} limited this rotation.
                </small>
              )}
              {x.hasHit && (
                <Row
                  name="Mean hit after armour"
                  value={
                    fight.attempts && (!x.attack || settings.chance)
                      ? (fight.hitDps * fight.values.seconds) /
                        fight.attempts /
                        (x.attack ? settings.chance / 100 : 1)
                      : x.expectedHit
                  }
                />
              )}
              {fight.dots.map((d) => (
                <div key={d.name}>
                  <Row
                    name={d.name + " · " + fmt(100 * d.coverage) + "% uptime"}
                    value={fmt(d.average) + "/s"}
                  />
                  {d.name === "Poison" && (
                    <Row
                      name="Average poison stacks"
                      value={fmt(d.stacks) + " / " + d.stackLimit}
                    />
                  )}
                </div>
              ))}
              <Row
                name="Mana / Life spent"
                value={fmt(fight.spent) + " / " + fmt(fight.spentLife)}
              />
            </>
          ) : (
            <small>
              {x.unavailable ||
                "Set seconds per use to estimate channel or trigger timing."}
            </small>
          )}
          <small>
            Grey numbers are automatic. Press Enter or leave a field to apply.
            Clear a starred override to restore the default.
          </small>
          {cycleField("seconds")}
          {!settings.conditions["Enemy armour fully broken"] &&
            cycleField("armour")}
          {cycleField("delay")}
          {x.hasHit &&
            (fight.values.hits > 1 || fight.values.spacing > 0) &&
            cycleField("spacing")}
          {x.hasHit && cycleField("hits")}
          {x.hasHit && (
            <details>
              <summary>Damage per hit · % of base hit</summary>
              <small>
                Use 100 for a normal hit or 0 for a miss. Each hit checks armour
                separately. Native ground effects do not scale with hit size.
              </small>
              {cycleField("first")}
              {fight.values.hits >= 2 && cycleField("second")}
              {fight.values.hits >= 3 && cycleField("third")}
              {fight.values.hits >= 4 && cycleField("later")}
            </details>
          )}
          {cycle?.clip && (
            <details open>
              <summary>Crossbow · {fight.values.clip} bolts</summary>
              {cycleField("clip")}
              {cycleField("reload")}
              <small>
                Starts loaded. Each shot uses one bolt regardless of target
                hits. Automatic reload follows the last attack.
              </small>
            </details>
          )}
          {x.hasHit && (
            <details>
              <summary>Withered · build up and expire</summary>
              {cycleField("witherGain")}
              {cycleField("witherTime")}
              <small>
                Set gain only if your hits inflict Withered. Each stack expires
                separately. Combat conditions provide permanent stacks, up to 10
                total.
              </small>
            </details>
          )}
          {x.hasHit && (
            <details>
              <summary>
                Triggered spell · {fight.payload?.name ?? "Off"}
              </summary>
              <small>
                Add a second triggerable hit spell to your build. Select it here
                and choose an event. For hits, enter energy after enemy power
                and threshold modifiers.
              </small>
              <label>
                Triggered spell
                <select
                  aria-label="Triggered spell"
                  value={settings.triggerSpells[x.encounterId] ?? ""}
                  onChange={(e) => {
                    const next = { ...settings.encounters[x.encounterId] };
                    delete next.threshold;
                    patch({
                      triggerSpells: {
                        ...settings.triggerSpells,
                        [x.encounterId]: e.target.value,
                      },
                      encounters: {
                        ...settings.encounters,
                        [x.encounterId]: next,
                      },
                    });
                  }}
                >
                  <option value="">Off</option>
                  {availableSpells.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </label>
              {fight.payload && (
                <>
                  <label>
                    Trigger event
                    <select
                      aria-label="Trigger event"
                      value={fight.values.event}
                      onChange={(e) => {
                        const next = {
                          ...settings.encounters[x.encounterId],
                          event: Number(e.target.value),
                        };
                        delete next.energy;
                        delete next.units;
                        patch({
                          encounters: {
                            ...settings.encounters,
                            [x.encounterId]: next,
                          },
                        });
                      }}
                    >
                      {eventNames.map((name, i) => (
                        <option value={i} key={name}>
                          {name === "CharmUse" ? "Charm use" : name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {fight.values.event ? (
                    <>
                      {cycleField("frequency")}
                      {fight.values.event !== 1 && cycleField("units")}
                      <Row name="Successful events" value={fight.events} />
                      <small>
                        Assumes one success each interval, starting after the
                        first interval. Energy uses gem level{" "}
                        {settings.gemLevel}. Enter the total energy per event to
                        override. Events do not interrupt your attacks.
                      </small>
                    </>
                  ) : (
                    <label>
                      <input
                        type="checkbox"
                        checked={!!fight.values.criticalOnly}
                        onChange={(e) =>
                          patch({
                            encounters: {
                              ...settings.encounters,
                              [x.encounterId]: {
                                ...settings.encounters[x.encounterId],
                                criticalOnly: Number(e.target.checked),
                              },
                            },
                          })
                        }
                      />
                      Critical hits only
                    </label>
                  )}
                  {!fight.values.energy && (
                    <small role="status">
                      No energy gain set. Enter energy per qualifying hit to
                      enable triggers.
                    </small>
                  )}
                  <div key={fight.values.event}>{cycleField("energy")}</div>
                  {cycleField("threshold")}
                  {cycleField("procCooldown")}
                  <Row
                    name="Mana / Life per trigger"
                    value={fight.payload.mana + " / " + fight.payload.life}
                  />
                  <small>
                    One spell, one immediate hit. Energy uses expected hit
                    chance and resets on reaching the threshold. No gain during
                    lockout. Check Spirit, gem links and eligibility in game. No
                    trigger chains or secondary DoT.
                  </small>
                </>
              )}
            </details>
          )}
          <details>
            <summary>Flasks · recovery and charges</summary>
            <small>
              Set a threshold above 0 to drink automatically. Defaults use
              Ultimate flasks unless an active unique replaces one. No kill
              refills unless included in charges per second.
            </small>
            {x.canDrink ? (
              cycleField("drink")
            ) : (
              <small>
                {x.constant
                  ? "Constant mana recovery included."
                  : "No manual mana recovery."}
              </small>
            )}
            {!cycle?.flask && cycleField("flask")}
            {cycleField("flaskGain")}
            {x.canDrink && cycleField("manaUse")}
            {cycleField("potionMP")}
            {cycleField("manaTime")}
            {x.canHeal ? (
              <>
                {cycleField("heal")}
                {cycleField("lifeFlask")}
                {cycleField("lifeGain")}
                {cycleField("lifeUse")}
                {cycleField("potionHP")}
                {cycleField("lifeTime")}
              </>
            ) : (
              <small>Perfect Timing flask cannot be used manually.</small>
            )}
          </details>
          {x.perUseOnly && cycleField("interval")}
          {(["Ignite", "Poison", "Bleeding"] as const).map(
            (name) =>
              x.dotRows.some((r) => r.name === name) && (
                <div key={name}>
                  {cycleField(name.toLowerCase() as CycleKey)}
                </div>
              ),
          )}
          {fight.ready && fight.dots.some((d) => !d.coverage) && (
            <small>
              Zero coverage · Check application chance, hit chance and
              resources. Ignite chance depends on target Flammability.
            </small>
          )}
          <details>
            <summary>Timing &amp; resources</summary>
            {!x.perUseOnly && cycleField("interval")}
            {cycleField("cooldown")}
            <Row name="Stored uses" value={fight.capacity} />
            {fight.chargesSpent > 1 && (
              <Row name="Charges per use" value={fight.chargesSpent} />
            )}
            {cycleField("mana")}
            {cycleField("life")}
            {cycleField("manaRecovery")}
            {cycleField("lifeRecovery")}
            {!!cycle?.flask && (
              <>
                <Row name="Flask charges per use" value={cycle.flask} />
                {cycleField("flask")}
              </>
            )}
            {!!cycle?.costs[x.gemLevel]?.Ward && (
              <>
                <Row name="Ward per use" value={cycle.costs[x.gemLevel].Ward} />
                {cycleField("ward")}
              </>
            )}
            {!!cycle?.costs[x.gemLevel]?.ManaPerMinute && (
              <Row
                name="Channel mana / life per s"
                value={fmt(fight.drain) + " / " + fmt(fight.lifeDrain)}
              />
            )}
          </details>
          <button
            onClick={() => {
              bumpReset((n) => n + 1);
              patch({
                triggerSpells: {
                  ...settings.triggerSpells,
                  [x.encounterId]: "",
                },
                encounters: { ...settings.encounters, [x.encounterId]: {} },
              });
            }}
          >
            Restore skill defaults
          </button>
          <small>
            Starts full, first use at 0s. Hits land together unless spaced.
            Delayed hits after the fight do not count. Independent applications
            refresh one effect or fill selected poison stacks. Assumes a
            stationary target. Flask effects do not stack. Rates without a
            listed duration last one use interval. Overrides are saved per skill
            and weapon set.
          </small>
        </details>
        {x.limits.map((note, i) => (
          <small key={i} role="status">
            {note}
          </small>
        ))}
        {x.unavailable ? (
          <p>{x.unavailable}</p>
        ) : (
          x.hasHit && (
            <>
              {!x.perUseOnly && <Row name="Estimated hit DPS" value={x.dps} />}
              <Row name="Mean hit incl. crit" value={x.hit} />
              {!x.perUseOnly && <Row name="Uses per second" value={x.speed} />}
              <Row name="Critical chance" value={fmt(x.crit) + "%"} />
              {x.breakdown
                .filter((b) => b.dmg > 0)
                .map((b) => (
                  <Row
                    key={b.type}
                    name={b.type + " before crit"}
                    value={b.dmg}
                  />
                ))}
            </>
          )
        )}
        {x.dotRows.length > 0 && (
          <article>
            <strong>Damage over time</strong>
            {x.dotRows.map((d) => (
              <div key={d.name}>
                <Row
                  name={
                    d.name +
                    (d.stacks > 1 ? " × " + d.stacks : "") +
                    " · " +
                    d.type +
                    "/s"
                  }
                  value={d.rate}
                />
                <small>
                  {d.duration > 0
                    ? fmt(d.duration) +
                      "s · " +
                      fmt(d.duration * d.rate) +
                      " total if maintained"
                    : "Active effect · duration not modelled"}
                </small>
              </div>
            ))}
            <Row name="Active DoT / sec" value={x.dotDps} />
            {x.hasHit && !x.perUseOnly && (
              <Row
                name="Hit + DoT at full uptime / sec"
                value={x.dps + x.dotDps}
              />
            )}
            <small>
              Assumes continuous uptime. No application chance, ramp, Decay
              depletion or secondary effects. Only one instance unless shown.
            </small>
          </article>
        )}
        <small>
          Full-uptime values above exclude armour and cooldowns. Fight estimate
          includes both. Set ailments and target state in Combat conditions.
          Only the configured trigger contributes to the fight estimate.
        </small>
      </details>
      <details open>
        <summary>Defence &amp; recovery</summary>
        {Object.entries({
          Armour: x.armour,
          Evasion: x.evasion,
          Deflection: x.deflection,
          "Block %": x.block,
          "Ailment threshold": x.ailment,
          "Stun threshold": x.stun,
          "Life / sec": x.lifeRegen,
          "Mana / sec": x.manaRegen,
          "ES recharge / sec": x.recharge,
        }).map(([k, v]) => (
          <Row key={k} name={k} value={v} />
        ))}
        {input("penalty", "Elemental penalty %", 0, 100)}
        {input("hit", "Incoming hit", 1, 10000000)}
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Type</th>
                <th>Res</th>
                <th>Taken</th>
                <th>Max hit</th>
                <th>EHP</th>
              </tr>
            </thead>
            <tbody>
              {x.defences.map((d) => (
                <tr key={d.type}>
                  <td>{d.type}</td>
                  <td title={"Before cap " + d.raw + "% · Cap " + d.cap + "%"}>
                    {d.immune
                      ? "Immune"
                      : d.type === "Physical"
                        ? "—"
                        : fmt(d.resistance) + "%"}
                  </td>
                  <td>{d.immune ? 0 : fmt(d.taken)}</td>
                  <td>{d.immune ? "∞" : fmt(d.max)}</td>
                  <td>{d.immune ? "∞" : fmt(Math.round(d.ehp))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <small>
          Single-type hits at full resources, before avoidance. Max hit is an
          approximate depletion threshold. EHP uses repeated hits of the
          selected size without recovery. Chaos consumes double shield.
        </small>
      </details>
      <details>
        <summary>Equipment · {x.gear.length}</summary>
        {x.gear.map((e) => (
          <p key={e.id}>{e.name}</p>
        ))}
        {x.needs.map((n) => (
          <p key={n}>Requires {n}</p>
        ))}
        <small>
          Only known base requirements are checked. Pasted weapons and custom
          bonuses remain active. Add only missing global bonuses separately.
        </small>
      </details>
      <details>
        <summary>Custom modifiers &amp; quest bonuses</summary>
        <textarea
          maxLength={6000}
          rows={5}
          value={settings.extra}
          placeholder={
            "+30 to Spirit\n+40 to maximum Life\n+20% to Fire Resistance"
          }
          onChange={(e) => patch({ extra: e.target.value })}
        />
        <small>
          One English modifier per line. Include only additional global effects.
          Saved in this browser by class.
        </small>
      </details>
      <details>
        <summary>Modifier totals</summary>
        {Object.entries(x.inc).map(([k, v]) => (
          <Row key={k} name={k} value={fmt(v) + "%"} />
        ))}
        {Object.entries(x.more).map(([k, v]) => (
          <Row key={k} name={k} value={"×" + fmt(v)} />
        ))}
      </details>
      <details>
        <summary>Applied lines · {x.applied.length}</summary>
        {x.applied.map((l, i) => (
          <p key={i}>{l}</p>
        ))}
      </details>
      <details>
        <summary>Not counted · {x.skipped.length}</summary>
        {x.skipped.map((l, i) => (
          <p key={i}>{l}</p>
        ))}
      </details>
      <small>
        Estimates for shared nodes, ascendancy and the selected weapon set.
        Check uncounted lines and gear requirements before spending points.
      </small>
    </>
  );
}
