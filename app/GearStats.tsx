"use client";
import { useState } from "react";
import s from "./Preview.module.css";
export function GearStats({
  props: p,
  martial,
  unique,
  drop,
  size,
}: {
  props: Record<string, string | number>;
  martial: boolean;
  unique: boolean;
  drop?: number;
  size?: string;
}) {
  const [q, set] = useState(0);
  const factor = 1 + q / 100,
    aps = 1000 / Number(p.attack_time),
    min = Number(p.physical_damage_min),
    max = Number(p.physical_damage_max);
  const def = ["armour", "evasion", "energy_shield", "ward"].filter(
    (k) => Number(p[k]) > 0,
  );
  const phys = Number.isFinite(min + max) && max > 0;
  const boost = (martial && phys) || def.length > 0;
  const amount = (v: number) => Math.round(v * (boost ? factor : 1));
  const req = ["level", "strength", "dexterity", "intelligence"]
    .filter((k) => Number(p[k]) > 0)
    .map(
      (k) =>
        (({
          level: "Level ",
          strength: "Str ",
          dexterity: "Dex ",
          intelligence: "Int ",
        })[k] || "") + p[k],
    );
  return (
    <section className={s.sheet}>
      <strong>
        {unique ? "Base stats before unique modifiers" : "Base stats"}
      </strong>
      {boost && (
        <label>
          Quality <b>+{q}%</b>
          <input
            aria-label="Base quality"
            type="range"
            value={q}
            max={20}
            onChange={(e) => set(Number(e.target.value))}
          />
        </label>
      )}
      <dl>
        {phys && (
          <>
            <dt>Physical damage</dt>
            <dd>
              {amount(min)}–{amount(max)}
            </dd>
          </>
        )}
        {Number(p.critical_strike_chance) > 0 && (
          <>
            <dt>Critical hit chance</dt>
            <dd>{(Number(p.critical_strike_chance) / 100).toFixed(2)}%</dd>
          </>
        )}
        {aps > 0 && Number.isFinite(aps) && (
          <>
            <dt>Attacks per second</dt>
            <dd>{aps.toFixed(2)}</dd>
            {phys && (
              <>
                <dt>Physical DPS {q > 0 ? "(est.)" : ""}</dt>
                <dd>{(((amount(min) + amount(max)) * aps) / 2).toFixed(1)}</dd>
              </>
            )}
          </>
        )}
        {Number(p.range) > 0 && (
          <>
            <dt>Weapon range (units)</dt>
            <dd>{p.range}</dd>
          </>
        )}
        {def.map((k) => (
          <div key={k}>
            <dt>{k.replace("_", " ")}</dt>
            <dd>{amount(Number(p[k]))}</dd>
          </div>
        ))}
        {Number(p.block) > 0 && (
          <>
            <dt>Block chance</dt>
            <dd>{p.block}%</dd>
          </>
        )}
        {["life_per_use", "mana_per_use", "charges_max", "charges_per_use"]
          .filter((k) => Number(p[k]) > 0)
          .map((k) => (
            <div key={k}>
              <dt>{k.replaceAll("_", " ")}</dt>
              <dd>{p[k]}</dd>
            </div>
          ))}
        {req.length > 0 && (
          <>
            <dt>Requires</dt>
            <dd>{req.join(" · ")}</dd>
          </>
        )}
        {drop != null && !unique && (
          <>
            <dt>Drop level</dt>
            <dd>{drop}</dd>
          </>
        )}
        {size && (
          <>
            <dt>Inventory</dt>
            <dd>{size}</dd>
          </>
        )}
      </dl>
    </section>
  );
}
