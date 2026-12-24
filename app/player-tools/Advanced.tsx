"use client";
import { useState } from "react";
import { Thumb } from "./Thumb";
import { weapon } from "./checks.mjs";
import { quality } from "./rating";
import s from "./tools.module.css";
type Art = { name: string; image?: string };
function Paste({
  label,
  text,
  set,
  sample,
}: {
  label: string;
  text: string;
  set: (x: string) => void;
  sample: string;
}) {
  return (
    <>
      <div className={s.row}>
        <h2>{label}</h2>
        <div className={s.row}>
          <button onClick={() => set(sample)}>Try example</button>
          <button onClick={() => set("")}>Clear</button>
        </div>
      </div>
      <textarea
        autoComplete="off"
        aria-label={label}
        rows={8}

        placeholder={sample}
        value={text}
        onChange={(e) => set(e.target.value)}
      />
    </>
  );
}
const weaponsSample = [
  "Crude Bow\nPhysical Damage: 100-200\nAttacks per Second: 1.50",
  "Crude Bow\nPhysical Damage: 130-230\nAttacks per Second: 1.40",
];
export function Dps({
  weapons,
  texts,
  change,
  manual,
  toggle,
}: {
  weapons: Art[];
  texts: string[];
  change: (next: string[]) => void;
  manual: boolean[];
  toggle: (next: boolean[]) => void;
}) {
  const [ranges, edit] = useState<Record<string, string>[]>([{}, {}]);
  const inputs = texts.map((t, i) =>
    manual[i]
      ? Object.entries(ranges[i])
          .filter(([, v]) => v.trim())
          .map(([key, value]) => key + ": " + value)
          .join("\n")
      : t,
  );
  const values = inputs.map(weapon);
  const [a, b] = values;
  return (
    <>
      <div className={s.panel}>
        <p>
          Paste two English weapons of the same type or try both examples.
          Compare weapon damage only. Each damage range contributes its average
          × attacks per second. Use displayed values including quality. Skills,
          critical hits and character bonuses are excluded. Crossbow results
          exclude reload time.
        </p>
        {a && b && (
          <h2 aria-live="polite">
            {(a.total.toFixed(2) === b.total.toFixed(2)
              ? "Equal damage"
              : (a.total > b.total ? "Weapon A" : "Weapon B") +
                " leads by " +
                Math.abs(a.total - b.total).toFixed(2) +
                " DPS") +
              " · B vs A " +
              (Math.round((b.total / a.total - 1) * 1000) / 10).toFixed(1) +
              "%"}
          </h2>
        )}
      </div>
      <div className={s.duo}>
        {inputs.map((text, i) => {
          const header = text
            .slice(0, 16000)
            .split("\n", 5)
            .map((l) => " " + l.trim() + " ");
          const projected = quality(text),
            v = values[i],
            base = weapons
              .filter((x) => header.some((l) => l.includes(" " + x.name + " ")))
              .sort((x, y) => y.name.length - x.name.length)[0];
          return (
            <section className={s.panel} key={i}>
              <button
                aria-pressed={manual[i]}
                onClick={() => toggle(manual.map((v, j) => (i === j ? !v : v)))}
              >
                {manual[i] ? "Paste weapon text" : "Enter stats manually"}
              </button>
              {manual[i] ? (
                <>
                  <div className={s.row}>
                    <h2>{i ? "Weapon B" : "Weapon A"}</h2>
                    <button
                      onClick={() =>
                        edit(ranges.map((r, j) => (i === j ? {} : r)))
                      }
                    >
                      Clear
                    </button>
                  </div>
                  {[
                    "Physical Damage",
                    "Elemental Damage",
                    "Chaos Damage",
                    "Attacks per Second",
                    "Quality",
                  ].map((key, k) => (
                    <label key={key}>
                      {key}
                      <input
                        autoComplete="off"
                        maxLength={100}
                        placeholder={
                          ["20-50", "4-11, 1-23", "0-9", "1.50", "+10%"][k]
                        }
                        value={ranges[i][key] || ""}
                        onChange={(e) =>
                          edit(
                            ranges.map((r, j) =>
                              i === j ? { ...r, [key]: e.target.value } : r,
                            ),
                          )
                        }
                      />
                    </label>
                  ))}
                </>
              ) : (
                <Paste
                  label={i ? "Weapon B" : "Weapon A"}
                  text={text}
                  sample={weaponsSample[i]}
                  set={(x) => change(texts.map((t, j) => (j === i ? x : t)))}
                />
              )}
              <div className={s.identity} aria-live="polite">
                <Thumb src={base?.image} />
                <div>
                  <small>
                    {(base?.name ?? "Weapon") +
                      (v ? " · " + v.aps + " APS" : "")}
                  </small>
                  <h2>
                    {v
                      ? v.total.toFixed(2) + " DPS"
                      : text
                        ? text.length > 16000
                          ? "Text too long. Paste one weapon."
                          : "Check ranges and speed"
                        : "Waiting for stats"}
                  </h2>
                </div>
              </div>
              {projected && (
                <div className={s.mod}>
                  <strong>
                    {"20% quality · " + projected.total.toFixed(2) + " DPS"}
                  </strong>
                  <p>
                    {projected.physical.toFixed(2) +
                      " physical DPS · +" +
                      (projected.total - v!.total).toFixed(2) +
                      " from " +
                      projected.q +
                      "%"}
                  </p>
                  <small>
                    Estimate for standard martial weapons. Missing quality
                    assumes 0%. Non-physical damage stays unchanged.
                  </small>
                </div>
              )}
              {v && (
                <>
                  {(["physical", "elemental", "chaos"] as const).map((k) => (
                    <div key={k}>
                      <div className={s.row}>
                        <strong>{k.charAt(0).toUpperCase() + k.slice(1)}</strong>
                        <span>{v[k].toFixed(2)}</span>
                      </div>
                      <div className={s.track}>
                        <div
                          data-type={k}
                          style={{ width: (100 * v[k]) / v.total + "%" }}
                        />
                      </div>
                    </div>
                  ))}
                </>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
