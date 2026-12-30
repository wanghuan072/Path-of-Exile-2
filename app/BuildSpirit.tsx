"use client";
import {
  cycleDescription,
  qualityEffect,
  triggerCycle,
  reservation,
  reservedSockets,
  conflict,
} from "./build-reservation";
import { useState } from "react";
import {
  cycles,
  snapshot,
  quality,
  affixes,
  triggers,
  costs,
  tiers,
  tags,
  supports,
} from "../data/build-spirit.json";
import s from "./library.module.css";

const valid = (value: string) => /^\d{1,5}$/.test(value);
const conditions: Record<string, string> = {
  "jagged edge": "Requires Impale extraction",
  "herald of blood": "Check for Bleeding and Blood Loss",
  "scavenged plating": "Requires a full Armour Break",
  "projected mirage": "Socket a projectile attack first",
  "cast on critical": "Needs a socketed spell and critical hits",
  "cast on elemental ailment": "Socket the spell and test ailment generation",
  "tame beast": "Enter the captured companion’s reservation",
};
const mechanics: Record<string, [string, string]> = {
  "viper strike": [
    "1.0.0 introduced Viper Strike. Start with a fresh target and compare Poison after the first hit and the follow-up. A dying pack can hide weak single-target damage.",
    "Viper_Strike",
  ],
  "charged slash": [
    "1.0.0 introduced Charged Slash. Check Shock on the boss before relying on Herald of Thunder. The Herald needs a kill with a non-Herald attack hit against a shocked enemy.",
    "Charged_Slash",
  ],
  cyclone: [
    "1.0.1 shortened the minimum channel and recovery and raised base damage by about 28%. Retest short passes. Older Blood Price helmets kept their old mods. Check for Blood Magic before switching from mana to Life sustain.",
    "Cyclone",
  ],
  earthshatter: [
    "1.0.0 raised pillar duration from 6 to 8 seconds and changed the cap from 6 to 6–9 at levels 7–20. Detonate before expiry. Count pillars near the boss, not every spike you created.",
    "Earthshatter",
  ],
  "essence drain": [
    "1.0.0 added Decay. After a skill consumes Decay, check the remaining debuffs before refreshing. A lone boss gives no chain of kills to spread damage.",
    "Essence_Drain",
  ],
  contagion: [
    "1.0.1 changed Poison spread from one enemy to 3–5 at levels 1–20. This affects Poison spread only. Do not multiply Essence Drain damage on one boss.",
    "Contagion",
  ],
  "explosive grenade": [
    "1.0.0 cut heat consumption from 15 to 5 per grenade. Check the heat bar after the first throw before planning a second volley.",
    "Explosive_Grenade",
  ],
  "lightning arrow": [
    "1.0.0 raised attack speed from 90% to 100% of base. Recheck mana use over a sustained volley. Place rods again when the target moves.",
    "Lightning_Arrow",
  ],
  "cast on critical": [
    "1.0.0 removed a hidden energy multiplier. A small critical hit may add little energy against a high ailment threshold. Measure on the boss itself.",
    "Cast_on_Critical",
  ],
  "poisonburst arrow": [
    "1.0.0 raised base Poison duration from 3 to 4 seconds. Refresh against moving targets. Herald of Plague spreads Poison on a kill, so budget for direct hits on a lone boss.",
    "Poisonburst_Arrow",
  ],
  "scrap collector": [
    "1.0.0 introduced Scrap Collector. Detonate first, collect within 8 seconds and count four parts per Ordnance. Missed pickups give no extra uses.",
    "Scrap_Collector",
  ],
  "skeletal sniper": [
    "1.0.0 cut Command: Gas Arrow cooldown from 6 to 4 seconds. Check command mana before repeating. Beidat’s Will now reserves 33% Life, previously 25%.",
    "Skeletal_Sniper",
  ],
  spark: [
    "1.0.0 reduced the projectile quality option from +4 to +3 at 20%. Faster projectiles and extra projectiles change coverage differently. Check actual hits on a lone boss.",
    "Spark",
  ],
  "cast on elemental ailment": [
    "1.0.0 corrected Ignite energy scaling. Duration and magnitude matter. Freeze from a skill hit grants 10 energy per monster Power, Shock grants 1 and Chill alone grants none.",
    "Cast_on_Elemental_Ailment",
  ],
  "wind dancer": [
    "1.0.0 changed Gale Force’s 20% quality option from 50% to 40% more damage per stage lost and removed melee scaling. A hit spends all stages. Retreat while evasion rebuilds.",
    "Wind_Dancer",
  ],
  "lightning spear": [
    "1.0.0 halved the double charge benefit quality bonus at 20% from 20% to 10%. Plan the next attack without assuming a double benefit.",
    "Lightning_Spear",
  ],
  "falling thunder": [
    "1.0.0 raised the per-charge quality bonus at 20% from 20% to 30% more damage. The Shock quality option replaced charge retention. Count consumed Power Charges only.",
    "Falling_Thunder",
  ],
};
function EnergyCheck({ name, active }: { name: string; active: boolean }) {
  const [values, set] = useState(["", "", "", "0"]);
  const cycle = values.every((v) => /^\d{1,6}(\.\d{1,3})?$/.test(v))
    ? triggerCycle(
        Number(values[0]),
        Number(values[1]),
        Number(values[2]),
        Number(values[3]),
      )
    : null;
  const levels = triggers[name.toLowerCase() as keyof typeof triggers];
  return (
    <details className={s.lineage}>
      <summary>
        {name} · energy cycle{active ? "" : " (off)"}
      </summary>
      <p>
        Increased energy gained from gem level alone · {levels[0]}% at level 1
        to {levels[19]}% at 20.{" "}
        {name.toLowerCase() === "cast on critical"
          ? "Count critical hits from skills. Hit size relative to the target’s ailment threshold affects gain."
          : "Count actual Freeze, Shock or Ignite applications from skill hits."}
      </p>
      {active && (
        <>
          <p>
            Use the displayed maximum for all socketed spells and measured gain
            after bonuses. Recheck after changing sockets, gear or target.
            Excess energy is lost on trigger.
          </p>
          <div className={s.budgetRow}>
            {[
              "Maximum energy",
              "Energy per event",
              "Events per second",
              "Stored energy",
            ].map((label, i) => (
              <label key={label}>
                {label}
                <input
                  inputMode="decimal"
                  value={values[i]}
                  onChange={(e) =>
                    set(values.map((v, j) => (i === j ? e.target.value : v)))
                  }
                />
              </label>
            ))}
          </div>
          <p role="status">
            {cycle
              ? "Next trigger in " +
                cycle.first +
                (cycle.first === 1
                  ? " event · then every "
                  : " events · then every ") +
                cycle.repeat +
                (cycle.repeat === 1 ? " event (~" : " events (~") +
                Number(cycle.seconds.toPrecision(3)) +
                " s). Assumes equal gains, sufficient resources and ready spells."
              : "Enter positive values and stored energy below maximum. No qualifying events means no trigger."}
          </p>
        </>
      )}
    </details>
  );
}
function CyclePreview({
  name,
  variant,
  amount,
}: {
  name: string;
  variant: number;
  amount: number;
}) {
  const table = cycles[name as keyof typeof cycles];
  const first = tiers[name as keyof typeof tiers] ?? 1;
  const [level, setLevel] = useState(first);
  if (!table) return null;
  const rate = variantsFor(name)[variant][0]?.rates[0] ?? 0;
  return (
    <div className={s.budgetRow}>
      <label>
        Effective level including gear and supports{" "}
        <select
          aria-label="Cycle level"
          value={level}
          onChange={(e) => setLevel(Number(e.target.value))}
        >
          {table.slice(first - 1).map((_, i) => (
            <option key={i}>{first + i}</option>
          ))}
        </select>
      </label>
      <span>
        Base cycle at {amount}% quality ·{" "}
        {cycleDescription(
          name,
          table[level - 1],
          variant,
          Math.trunc((rate * amount) / 1000),
        )}
      </span>
    </div>
  );
}
type Setting = { amount: number; variant: number };
const variantsFor = (name: string) =>
  quality[name.toLowerCase() as keyof typeof quality] ?? [[], []];
type FlatSupport = (typeof supports)[number];
function defaults(names: string[], skip: string[]) {
  return names.flatMap((name) => {
    const cost = costs[name.toLowerCase() as keyof typeof costs];
    if (!cost) return [];
    const { unit, values } = cost;
    const key = name.toLowerCase();
    const first =
      unit === "minion" ? (tiers[key as keyof typeof tiers] ?? 1) : 1;
    const types: string[] = tags[key as keyof typeof tags] ?? [];
    const options = supports.filter((g) =>
      g.needs.every((tag) => types.includes(tag)),
    );
    const condition = skip.includes(name)
      ? "Check remaining energy shield"
      : conditions[key];
    return [
      {
        name,
        unit,
        values,
        first,
        types,
        options,
        links: [] as FlatSupport[],
        mastery: false,
        final: false,
        multiplier: false,
        efficiency: "",
        condition,
        active:
          !skip.includes(name) &&
          !condition &&
          unit !== "manual" &&
          (unit !== "curse" ||
            names.some((n) => ["Despair", "Elemental Weakness"].includes(n))),
        level: first,
        count: "1",
        price: String(values[first - 1] ?? ""),
      },
    ];
  });
}
export function BuildSpirit({
  skills,
  skip = [],
  guideKey = "",
  ventor = false,
  gear = [],
}: {
  skills: string[];
  skip?: string[];
  guideKey?: string;
  ventor?: boolean;
  gear?: string[];
}) {
  const [rows, setRows] = useState(() => defaults(skills, skip));
  const [capacity, setCapacity] = useState("");
  const [extra, setExtra] = useState("0");
  const [solid, setSolid] = useState(false);
  const [life, setLife] = useState("");
  const [roll, setRoll] = useState("");
  const [idols, setIdols] = useState("");
  const [forge, setForge] = useState("");
  const [legacy, setLegacy] = useState(false);
  const [lineage, setLineage] = useState("");
  const [swap, setSwap] = useState("");
  const [efficiency, setEfficiency] = useState("");
  const [otherLife, setOtherLife] = useState("");
  const [ringIncluded, setRingIncluded] = useState(false);
  const [lifeIncluded, setLifeIncluded] = useState(false);
  const [settings, setSettings] = useState<Record<string, Setting>>({});
  const [focus, setFocus] = useState(skills[0]);
  const [oldItem, setOldItem] = useState("");
  const [newItem, setNewItem] = useState("");
  const [affix, setAffix] = useState("base_spirit_from_equipment");
  const [reset, setReset] = useState(0);
  if (!rows.length) return null;
  const allLinks = rows.flatMap((r) => r.links);
  const sockets = (row: (typeof rows)[number]) =>
    row.links.length +
    Number(row.mastery) +
    Number(row.multiplier) +
    reservedSockets(row.types, row.unit, Number(row.count));
  const validEfficiency = (v: string) =>
    v === "" || (/^-?\d{1,3}$/.test(v) && Number(v) > -100);
  const efficiencyTotal = (r: (typeof rows)[number]) =>
    Number(efficiency) +
    Number(r.efficiency) +
    2 * Number(idols) +
    qualityBonus(r.name);
  const invalidBonus =
    (life !== "" && (!valid(life) || Number(life) < 1)) ||
    (roll !== "" && (!valid(roll) || Number(roll) > 20)) ||
    (idols !== "" && !valid(idols)) ||
    !validEfficiency(efficiency) ||
    (otherLife !== "" &&
      (!/^\d{1,3}(\.\d{1,2})?$/.test(otherLife) || Number(otherLife) > 100));
  const bonus =
    (lifeIncluded ? 0 : Math.floor(Number(life) / 25)) +
    (ringIncluded ? 0 : Number(roll));
  const before = Number(capacity) + bonus;
  const choices = rows.flatMap((row) => {
    if (
      !row.active ||
      row.final ||
      row.name === forge ||
      row.unit === "manual" ||
      sockets(row) >= 5 ||
      row.price !== String(row.values[row.level - 1])
    )
      return [];
    const options = [];
    if (row.unit !== "minion" || row.level < row.values.length)
      options.push({
        id: "dialla:" + row.name,
        name: row.name,
        label: "Dialla’s Desire",
        convert: false,
      });
    if (
      row.types.includes("Persistent") &&
      !row.types.includes("CreatesMinion")
    )
      options.push({
        id: "atziri:" + row.name,
        name: row.name,
        label: "Atziri’s Communion",
        convert: true,
      });
    return options;
  });
  const selected = choices.find((x) => x.id === lineage);
  const inspect =
    skills.some((n) => n.toLowerCase() === "cast on elemental ailment") &&
    !skills.includes("Comet")
      ? [...skills, "Comet"]
      : skills;
  const diallaOn = (n: string) => selected?.name === n && !selected.convert;
  const setting = (n: string) =>
    settings[n] ?? { amount: 0, variant: variantsFor(n)[0].length ? 0 : 1 };
  const current = setting(focus);
  const variants = variantsFor(focus);
  const focusRow = rows.find((r) => r.name === focus);
  const change = (patch: Partial<Setting>) =>
    setSettings({ ...settings, [focus]: { ...current, ...patch } });
  const effective = current.amount + (diallaOn(focus) ? 5 : 0);
  const qualityBonus = (name: string) =>
    qualityEffect(
      variantsFor(name)[setting(name).variant],
      setting(name).amount + (diallaOn(name) ? 5 : 0),
    ).efficiency;
  const delta = Number(newItem) - Number(oldItem);
  const notes = skills.map((n) => mechanics[n.toLowerCase()]).filter(Boolean);
  const costOf = (row: (typeof rows)[number]) => {
    const base = Number(row.price),
      count = Number(row.count);
    if (row.final) return { each: base, total: base * count, life: 0, add: 0 };
    const dialla = selected?.name === row.name && !selected.convert;
    return reservation({
      base: dialla && row.unit === "minion" ? row.values[row.level] : base,
      unit: row.unit,
      count,
      linked: row.links.reduce((sum, g) => sum + g.amount, 0),
      efficiency: efficiencyTotal(row),
      lessHalf:
        solid && row.types.includes("Buff") && row.types.includes("Persistent"),
      forge: forge === row.name ? (legacy ? "legacy" : "base") : undefined,
      dialla,
      communion: selected?.name === row.name && selected.convert,
      heightened: row.multiplier && row.unit === "curse",
      hulking: row.multiplier && row.unit === "minion",
    });
  };
  const enabled = (name: string) =>
    rows.some((r) => r.active && r.name.toLowerCase() === name.toLowerCase());
  const has = (name: string) =>
    skills.some((n) => n.toLowerCase() === name.toLowerCase());
  const linked = (name: string) =>
    rows.some(
      (r) => r.active && !r.final && r.links.some((g) => g.family === name),
    );
  const hints = [
    gear.includes("Blood Price") &&
      linked("Clarity") &&
      "Blood Magic leaves no mana to regenerate. Remove Clarity if this helmet has Blood Magic. Check life after a short channel.",
    gear.includes("Blood Price") &&
      enabled("Berserk") &&
      "With Blood Magic, Cyclone and Berserk can both drain Life. Test a short pass without Berserk first.",
    gear.includes("Visage of Ayah") &&
      (enabled("Convalescence") || linked("Mysticism")) &&
      "Check your remaining energy shield after Eldritch Battery. With none to recharge, Convalescence cannot restore a buffer. Recheck full-shield conditions.",
    gear.includes("Call of the Brotherhood") &&
      enabled("Cast on Elemental Ailment") &&
      "After lightning converts to cold, check for Freeze. Chill does not fuel this trigger. Remove Elemental Focus from the hit you need for ailments.",
    gear.includes("Yoke of Suffering") &&
      enabled("Siphon Elements") &&
      "Infusions depend on actual ailment applications. Count the ailments on the boss before relying on Yoke.",
    enabled("Blasphemy") &&
      (!has("Despair") && !has("Elemental Weakness")
        ? "No curse listed. Socket one before relying on the aura."
        : "A curse socketed in Blasphemy works in aura range. Use a separate manual setup to curse from a distance."),
    enabled("Herald of Ash") &&
      "Overkill with a non-Herald attack to ignite nearby enemies. Do not rely on the explosion against a lone boss.",
    enabled("Scrap Collector") &&
      "Detonate traps before collecting scrap. Four parts grant one Ordnance. Save extra uses for a target that stops moving.",
    enabled("Mana Remnants") &&
      "Against a boss without adds, check for critical hits on an enemy with an elemental ailment. Collect the remnant before committing more mana.",
    enabled("Withering Presence") &&
      "Wither applies near you. Check whether it stays on the boss when you retreat to cast.",
    enabled("Plague Bearer") &&
      "Build stored poison before releasing it. Leave room for Wind Dancer if closing the gap is unsafe.",
    enabled("Wind Dancer") &&
      enabled("Wild Protector") &&
      "Let the bear take the first engagement. Check your evasion after a hit consumes Wind Dancer stages.",
    enabled("War Banner") &&
      "Build Glory before placing the banner. An available reservation does not mean the banner is ready.",
    enabled("Herald of Thunder") &&
      "Against a lone boss, do not assume lightning bolts without a shocked enemy killed by a non-Herald attack hit.",
    enabled("Herald of Plague") &&
      "Poison spread needs a kill. On an isolated target, test whether this Spirit is better spent elsewhere.",
    enabled("Ghost Dance") &&
      "Ghost Dance needs both evasion and an energy shield pool. Check both after replacing your chest.",
    enabled("Raging Spirits") &&
      "Keep casting a fire spell such as Flame Wall. Spending all your mana on commands can interrupt skull generation.",
    enabled("Cast on Critical") &&
      "Socket a spell, then check actual critical hits and energy generation before giving up the manual cast.",
    enabled("Hollow Focus") &&
      "Cull a fresh bell with Killing Palm to gain a Power Charge. A normal hit can destroy the bell before the cull.",
    linked("Cannibalism") &&
      "Life on kill cannot sustain repeated casts against a boss without adds.",
    linked("Deadly Herald") &&
      enabled("Herald of Plague") &&
      "Check which Herald actually deals damage. Poison spread alone does not give the Herald a damaging hit.",
  ].filter(Boolean);
  const excluded = rows.filter((r) => !r.active);
  const badSockets = rows.find((r) => r.active && !r.final && sockets(r) > 5);
  const badEfficiency = rows.find(
    (r) =>
      r.active &&
      !r.final &&
      (!validEfficiency(r.efficiency) || efficiencyTotal(r) <= -100),
  );
  const pending =
    invalidBonus ||
    !!badSockets ||
    !!badEfficiency ||
    rows.some(
      (r) =>
        r.active && (!valid(r.price) || !valid(r.count) || Number(r.count) < 1),
    ) ||
    !valid(extra);
  const used = pending
    ? 0
    : rows.reduce(
        (n, r) => n + (r.active ? costOf(r).total : 0),
        Number(extra),
      );
  const lifePercent = pending
    ? 0
    : Math.round(
        100 *
          (Number(otherLife) +
            (life ? 33 : 0) +
            rows.reduce((n, r) => n + (r.active ? costOf(r).life : 0), 0)),
      ) / 100;
  const left = before - used;
  const update = (index: number, patch: Partial<(typeof rows)[number]>) => {
    const next = { ...rows[index], ...patch };
    if (
      selected?.name === next.name &&
      (next.final ||
        !next.active ||
        ("price" in patch && !("level" in patch)) ||
        sockets(next) >= 5 ||
        (next.unit === "minion" && next.level >= next.values.length))
    )
      setLineage("");
    if (forge === next.name && (!next.active || next.final)) {
      setForge("");
      setLegacy(false);
    }
    setRows((old) =>
      old.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    );
  };
  return (
    <details className={s.budget}>
      <summary>
        <span>Spirit planner</span> ·{" "}
        <span>
          {pending || (capacity !== "" && !valid(capacity))
            ? "Check amounts"
            : used + " reserved"}
        </span>
        {lifePercent > 0 && (
          <span>
            {" "}
            · {lifePercent}% Life{lifePercent >= 100 ? " · cannot sustain" : ""}
          </span>
        )}
        <span>
          {excluded.length ? " · " + excluded.length + " off" : ""}
          {!pending && valid(capacity) && left < 0
            ? " · short by " + -left
            : ""}
        </span>
      </summary>
      <p>
        Start with your total Spirit before reservations. Untick unused skills.
        Minions start at their first cuttable tier. Select the effective gem
        level including gear bonuses. Changing level restores the base cost.
        Enter the cost before the options you simulate below. Leave modifiers
        off if already reflected in game. Use Final cost for a value copied from
        the game. It bypasses simulated discounts and links on that skill.
        Estimates round once per skill or per minion.
      </p>
      <div className={s.budgetRow}>
        <label>
          Total Spirit{" "}
          <input
            inputMode="numeric"
            placeholder="Total"
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
          />
        </label>
        <label>
          Other costs{" "}
          <input
            inputMode="numeric"
            value={extra}
            onChange={(e) => setExtra(e.target.value)}
          />
        </label>
        <button
          type="button"
          onClick={() =>
            setRows(
              rows.map((row) => ({
                ...row,
                active: row.active || row.unit !== "manual",
              })),
            )
          }
        >
          Try all known costs
        </button>
        <button
          type="button"
          onClick={() => {
            setRows(defaults(skills, skip));
            setSettings({});
            setFocus(skills[0]);
            setOldItem("");
            setNewItem("");
            setAffix("base_spirit_from_equipment");
            setReset(reset + 1);
            setExtra("0");
            setLineage("");
            setCapacity("");
            setSwap("");
            setLifeIncluded(false);
            setRingIncluded(false);
            setEfficiency("");
            setOtherLife("");
            setLife("");
            setRoll("");
            setIdols("");
            setForge("");
            setLegacy(false);
            setSolid(false);
          }}
        >
          Reset stage
        </button>
      </div>
      <details className={s.lineage}>
        <summary>
          Gem quality & triggers ·{" "}
          {Object.values(settings).filter((x) => x.amount).length} adjusted
        </summary>
        <p>
          Choose the effect printed on your gem. Values below are changes from
          zero quality, never the full skill stats. Only the selected variant
          applies. Use quality before Dialla’s Desire. Enter additional
          efficiency separately.
        </p>
        <select
          aria-label="Inspect skill quality"
          value={focus}
          onChange={(e) => setFocus(e.target.value)}
        >
          {inspect.map((n) => (
            <option key={n} value={n}>
              {n}
              {skills.includes(n) ? "" : " (optional)"}
              {settings[n]?.amount ? " · " + settings[n].amount + "%" : ""}
            </option>
          ))}
        </select>
        {variants.some((v) => v.length) ? (
          <>
            <div className={s.budgetRow}>
              <label>
                Quality
                <select
                  aria-label="Gem quality"
                  value={current.amount}
                  onChange={(e) => change({ amount: Number(e.target.value) })}
                >
                  {Array.from({ length: 41 }, (_, i) => (
                    <option key={i} value={i}>
                      {i}%
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" onClick={() => change({ amount: 20 })}>
                Try 20%
              </button>
              <button type="button" onClick={() => change({ amount: 0 })}>
                Clear quality
              </button>
              <span>
                {effective}% effective
                {diallaOn(focus) ? " · includes Dialla +5%" : ""}
              </span>
            </div>
            {variants.map(
              (lines, index) =>
                lines.length > 0 && (
                  <div className={s.budgetRow} key={index}>
                    <label>
                      <input
                        type="radio"
                        aria-label={
                          index ? "Alternate quality" : "Standard quality"
                        }
                        checked={current.variant === index}
                        onChange={() => change({ variant: index })}
                      />
                      {index ? "Alternate" : "Standard"} · {effective || 20}%{" "}
                      {effective ? "" : "preview"}
                    </label>
                    <span style={{ whiteSpace: "pre-line" }}>
                      {qualityEffect(lines, effective || 20).effects.join("\n")}
                    </span>
                  </div>
                ),
            )}
            <CyclePreview
              key={focus + reset}
              name={focus.toLowerCase()}
              variant={current.variant}
              amount={effective}
            />
            {focusRow && (
              <p>
                {focusRow.final
                  ? "Final cost overrides quality efficiency."
                  : !focusRow.active
                    ? "Skill off. Enable it to include reservation."
                    : "Applied to this skill only · +" +
                      qualityBonus(focus) +
                      "% reservation efficiency."}
              </p>
            )}
          </>
        ) : (
          <p>No verified quality line for this skill in the snapshot.</p>
        )}
        {skills
          .filter((n) => triggers[n.toLowerCase() as keyof typeof triggers])
          .map((n) => (
            <EnergyCheck
              key={
                n +
                reset +
                JSON.stringify(settings[n]) +
                diallaOn(n) +
                enabled(n)
              }
              name={n}
              active={enabled(n)}
            />
          ))}
      </details>
      <details className={s.lineage}>
        <summary>Equipment affixes · compare Spirit</summary>
        <p>
          Enter your current total above. Compare only the item being replaced.
          Use the item’s final Spirit, including its local sceptre modifier.
          Leave out bonuses already added elsewhere in this planner.
        </p>
        <div className={s.budgetRow}>
          <label>
            Remove Spirit{" "}
            <input
              inputMode="numeric"
              value={oldItem}
              onChange={(e) => setOldItem(e.target.value)}
            />
          </label>
          <label>
            Add Spirit{" "}
            <input
              inputMode="numeric"
              value={newItem}
              onChange={(e) => setNewItem(e.target.value)}
            />
          </label>
          {(oldItem || newItem) && (
            <span role="status">
              {pending || !valid(capacity)
                ? "Check the current budget first."
                : ![oldItem, newItem].every((v) => !v || valid(v)) ||
                    Number(oldItem) > Number(capacity)
                  ? "Check item values against current Spirit."
                  : "After swap · " +
                    (before + delta) +
                    " Spirit · " +
                    (left + delta < 0
                      ? "short by " + -(left + delta)
                      : left + delta + " remaining")}
            </span>
          )}
        </div>
        <p>
          Comparison only. Global scaling and weapon-granted skills can change
          the result. Update minion levels in the rows below if gear changes
          them.
        </p>
        <select
          aria-label="Affix group"
          value={affix}
          onChange={(e) => setAffix(e.target.value)}
        >
          <option value="base_spirit_from_equipment">Flat Spirit</option>
          <option value="local_spirit_+%">Local Spirit on sceptre</option>
          <option value="minion_skill_gem_level_+">Minion gem levels</option>
        </select>
        {affixes
          .filter((m) => m.stat === affix)
          .map((m) => (
            <div key={m.name} className={s.budgetRow}>
              <strong>{m.name}</strong>
              <span>
                +{m.min}
                {m.max !== m.min ? "–" + m.max : ""}
                {affix === "local_spirit_+%" ? "%" : ""} · {m.slots} · item
                level {m.level}+
              </span>
            </div>
          ))}
      </details>
      {notes.length > 0 && (
        <details className={s.lineage}>
          <summary>Patch differences & rotation · {notes.length}</summary>
          <p>
            Data snapshot {snapshot.split("-").slice(1, -1).join(".")}. Later
            changes below are reference notes only.
          </p>
          {notes.map(([note, path]) => (
            <p key={path}>
              <a href={"https://poe2db.tw/us/" + path}>
                {path.replaceAll("_", " ")}
              </a>{" "}
              · {note}
            </p>
          ))}
        </details>
      )}
      <details className={s.lineage}>
        <summary>Other reservation modifiers</summary>
        <div className={s.budgetRow}>
          <label>
            Global reservation efficiency (%){" "}
            <input
              inputMode="numeric"
              value={efficiency}
              placeholder="0"
              onChange={(e) => setEfficiency(e.target.value)}
            />
          </label>
          <label>
            Other Life reserved (%){" "}
            <input
              inputMode="decimal"
              value={otherLife}
              placeholder="0"
              onChange={(e) => setOtherLife(e.target.value)}
            />
          </label>
        </div>
        <label>
          Other weapon set · total Spirit{" "}
          <input
            inputMode="numeric"
            placeholder="Optional"
            value={swap}
            onChange={(e) => setSwap(e.target.value)}
          />
        </label>
        {swap !== "" && !pending && (
          <p>
            {valid(swap)
              ? "With the same skills and levels, the other set is " +
                (Number(swap) < used
                  ? "short by " + (used - Number(swap)) + " Spirit"
                  : "within budget with " +
                    (Number(swap) - used) +
                    " Spirit left") +
                ". Recheck weapon-granted skills and gem levels after swapping."
              : "Enter a whole Spirit total for the other set."}
          </p>
        )}
        <p>
          Enter additional bonuses only. Exclude the Idols, life costs and
          supports already selected here. Use a minus sign for reduced
          efficiency.
        </p>
      </details>
      {guideKey === "grenade-gemling" && (
        <div className={s.budgetRow}>
          <label>
            <input
              type="checkbox"
              checked={solid}
              onChange={(e) => setSolid(e.target.checked)}
            />{" "}
            A Solid Plan · 50% less reservation for persistent buffs
          </label>
          <span>Supporting Fire is a minion, outside this discount.</span>
        </div>
      )}
      {guideKey === "skeletal-sniper-infernalist" && (
        <div className={s.budgetRow}>
          <label>
            Beidat’s Will · maximum Life{" "}
            <input
              inputMode="numeric"
              placeholder="Off"
              value={life}
              onChange={(e) => setLife(e.target.value)}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={lifeIncluded}
              onChange={(e) => setLifeIncluded(e.target.checked)}
            />
            Total Spirit already includes this passive
          </label>
          <span>
            {valid(life)
              ? "+" + Math.floor(Number(life) / 25) + " base Spirit · "
              : ""}
            Reserves 33% of Life.
          </span>
        </div>
      )}
      {guideKey === "twister-huntress" && (
        <div className={s.budgetRow}>
          <label>
            Idolatry · equipped Idols{" "}
            <input
              inputMode="numeric"
              placeholder="Off"
              value={idols}
              onChange={(e) => setIdols(e.target.value)}
            />
          </label>
          <span>
            2% increased reservation efficiency per Idol. Check resistances
            after swapping augments.
          </span>
        </div>
      )}
      {guideKey.includes("infiltrator") && (
        <div className={s.budgetRow}>
          <label>
            Cadigan’s Forge{" "}
            <select
              value={forge}
              onChange={(e) => {
                if (e.target.value === selected?.name) setLineage("");
                setForge(e.target.value);
                setLegacy(false);
              }}
            >
              <option value="">Off</option>
              {rows
                .filter((r) => r.active && !r.final)
                .map((r) => (
                  <option key={r.name}>{r.name}</option>
                ))}
            </select>
          </label>
          <span>
            Only select the skill actually assigned in game. From 1.0.1 the base
            reservation is removed. Linked supports still cost Spirit. Check
            Runic Ward separately.
          </span>
          {forge && (
            <label>
              <input
                type="checkbox"
                checked={legacy}
                onChange={(e) => setLegacy(e.target.checked)}
              />{" "}
              Compare 1.0.0 · remove support reservation too
            </label>
          )}
        </div>
      )}
      {ventor && (
        <div className={s.budgetRow}>
          <label>
            Ventor’s Gamble · Spirit roll{" "}
            <input
              inputMode="numeric"
              placeholder="0–20"
              value={roll}
              onChange={(e) => setRoll(e.target.value)}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={ringIncluded}
              onChange={(e) => setRingIncluded(e.target.checked)}
            />
            Total Spirit already includes this ring
          </label>
          {!pending && valid(capacity) && valid(roll) && (
            <span>
              Without the ring ·{" "}
              {left - Number(roll) < 0
                ? "short by " + (Number(roll) - left)
                : left - Number(roll) + " remaining"}
            </span>
          )}
        </div>
      )}
      {invalidBonus && (
        <p>
          Enter positive maximum Life, 0–100% other Life reserved and
          whole-number modifiers.
          {ventor ? " Ventor’s Gamble grants 0–20 Spirit." : ""}
        </p>
      )}
      {bonus > 0 && !invalidBonus && (
        <p>
          Added Spirit +{bonus}
          {valid(capacity) ? " · estimated total " + before : ""}. Use the final
          in-game total instead if percentage bonuses apply.
        </p>
      )}
      {choices.length > 0 && (
        <details className={s.lineage}>
          <summary>
            Compare a lineage support
            {selected ? " · " + selected.label + " / " + selected.name : ""}
          </summary>
          <p>
            Select an active gem at its base price. Linked flat costs are
            included. Overriding the price, reaching the level cap or using its
            last socket clears the comparison.
          </p>
          <select
            aria-label="Lineage comparison"
            value={selected?.id ?? ""}
            onChange={(e) => setLineage(e.target.value)}
          >
            <option value="">No lineage support</option>
            {choices.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.label}
              </option>
            ))}
          </select>
          {selected &&
            (selected.convert ? (
              <p>
                Atziri’s Communion converts reservation to Life. Check the
                estimated total below. Check your remaining Life before enabling
                it. Cannot support minion creation.
              </p>
            ) : (
              <p>
                Dialla’s Desire applies a 90% reservation multiplier and +1 gem
                level. For minions the next level is used before rounding.
                Dialla adds 5% quality to the selected variant.
              </p>
            ))}
        </details>
      )}
      {rows.map(
        (
          {
            name,
            active,
            level,
            unit,
            values,
            price,
            count,
            first,
            condition,
            options,
            links,
            mastery,
            final,
            multiplier,
            efficiency: localEfficiency,
          },
          i,
        ) => (
          <div className={s.budgetRow} key={name}>
            <label>
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => {
                  if (forge === name) {
                    setForge("");
                    setLegacy(false);
                  }
                  update(i, { active: e.target.checked });
                }}
              />{" "}
              {name}
              {condition
                ? " · " + condition
                : unit === "manual"
                  ? " · verify in game"
                  : ""}
            </label>
            {!final && unit === "minion" && (
              <label>
                Gem Lv{" "}
                <select
                  aria-label={name + " gem level"}
                  disabled={!active}
                  value={level}
                  onChange={(e) =>
                    update(i, {
                      mastery: false,
                      level: Number(e.target.value),
                      price: String(values[Number(e.target.value) - 1]),
                    })
                  }
                >
                  {values.slice(first - 1).map((_, j) => (
                    <option key={j}>{j + first}</option>
                  ))}
                </select>
              </label>
            )}
            {(unit === "curse" || unit === "minion") && (
              <label>
                {unit === "curse" ? "Curses" : "Minions"}{" "}
                <input
                  aria-label={name + " count"}
                  inputMode="numeric"
                  disabled={!active}
                  value={count}
                  onChange={(e) => update(i, { count: e.target.value })}
                />
              </label>
            )}
            <label>
              {unit === "curse" || unit === "minion" ? "Each" : "Cost"}{" "}
              <input
                aria-label={name + " cost"}
                inputMode="numeric"
                disabled={!active}
                value={price}
                placeholder="Check"
                onChange={(e) => update(i, { price: e.target.value })}
              />
            </label>
            {active && (
              <label>
                <input
                  type="checkbox"
                  aria-label={name + " final cost"}
                  checked={final}
                  onChange={(e) =>
                    update(i, {
                      final: e.target.checked,
                      price: e.target.checked
                        ? ""
                        : String(values[level - 1] ?? ""),
                    })
                  }
                />
                Final cost
              </label>
            )}
            {active && final && (
              <small>
                Enter the in-game Spirit per unit including links. Simulated
                links and discounts are paused. Count any Life reservation under
                Other reservation modifiers.
              </small>
            )}
            {active && !final && (
              <details className={s.rowModifiers}>
                <summary>Skill modifiers</summary>
                <label>
                  Extra efficiency (%){" "}
                  <input
                    value={localEfficiency}
                    aria-label={name + " extra efficiency"}
                    onChange={(e) => update(i, { efficiency: e.target.value })}
                  />
                </label>
                {(unit === "curse" || unit === "minion") && (
                  <label>
                    <input
                      type="checkbox"
                      checked={multiplier}
                      onChange={(e) =>
                        update(i, { multiplier: e.target.checked })
                      }
                    />
                    {unit === "curse"
                      ? "Heightened Curse · 140% reservation"
                      : "Hulking Minions · 130% reservation"}
                  </label>
                )}
                {unit === "curse" && (
                  <small>
                    Count only socketed curses. Quality efficiency is included
                    above.
                  </small>
                )}
              </details>
            )}
            {active && !final && unit === "minion" && (
              <label>
                <input
                  type="checkbox"
                  disabled={!mastery && level >= values.length}
                  checked={mastery}
                  onChange={(e) => {
                    const next = level + (e.target.checked ? 1 : -1);
                    update(i, {
                      mastery: e.target.checked,
                      level: next,
                      price: String(values[next - 1]),
                    });
                  }}
                />{" "}
                Minion Mastery (+1 level)
              </label>
            )}
            {active && !final && options.length > 0 && (
              <div className={s.socketList}>
                <select
                  aria-label={name + " reservation support"}
                  disabled={
                    sockets(rows[i]) + Number(selected?.name === name) >= 5
                  }
                  value=""
                  onChange={(e) => {
                    const gem = options.find((g) => g.name === e.target.value);
                    if (gem && !conflict(gem, links, allLinks))
                      update(i, { links: [...links, gem] });
                  }}
                >
                  <option value="">Add Spirit support</option>
                  {options.map((g) => (
                    <option
                      key={g.name}
                      value={g.name}
                      disabled={!!conflict(g, links, allLinks)}
                    >
                      {g.name} (+{g.amount}) {conflict(g, links, allLinks)}
                    </option>
                  ))}
                </select>
                <small>
                  {sockets(rows[i]) + Number(selected?.name === name)} / 5
                  sockets counted. Check your unlocked sockets.{" "}
                  {rows[i].types.includes("Meta") && unit !== "curse"
                    ? "One slot kept for the triggered skill."
                    : ""}
                </small>
                {links.map((g) => (
                  <span key={g.name}>
                    <a
                      rel="nofollow" href={
                        "/database/support-gems?q=" + encodeURIComponent(g.name)
                      }
                    >
                      {g.name} +{g.amount}
                    </a>{" "}
                    <button
                      type="button"
                      aria-label={"Remove " + g.name + " from " + name}
                      onClick={() =>
                        update(i, { links: links.filter((x) => x !== g) })
                      }
                    >
                      ×
                    </button>
                    <small>{g.effect}</small>
                  </span>
                ))}
              </div>
            )}
            {active &&
              !pending &&
              valid(price) &&
              valid(count) &&
              Number(count) > 0 && (
                <span>
                  {costOf(rows[i]).total} Spirit
                  {!final && qualityBonus(name) > 0
                    ? " · quality +" + qualityBonus(name) + "% efficiency"
                    : ""}
                  {selected?.name === name &&
                    (selected.convert
                      ? " · " + costOf(rows[i]).life + "% Life"
                      : " · Dialla +1 level")}
                  {forge === name
                    ? " · Forge"
                    : !final &&
                        links.length &&
                        !(selected?.name === name && selected.convert)
                      ? " including " + costOf(rows[i]).add + " from supports"
                      : ""}
                  {unit === "minion" &&
                  forge !== name &&
                  valid(capacity) &&
                  !pending &&
                  costOf(rows[i]).each > 0
                    ? " · fits " +
                      Math.max(
                        0,
                        Math.floor(
                          (left + costOf(rows[i]).total) / costOf(rows[i]).each,
                        ),
                      ) +
                      " with other selections"
                    : ""}
                </span>
              )}
            {active && unit === "curse" && Number(count) > 1 && (
              <span>
                {guideKey.includes("lich")
                  ? "Incessant Cacophony adds one curse if allocated. Each socketed curse still reserves Spirit."
                  : "Check your curse limit before reserving more than one."}
              </span>
            )}
          </div>
        ),
      )}
      {badSockets && (
        <p>
          {badSockets.name} exceeds five sockets. Remove a support or reduce the
          number of socketed skills.
        </p>
      )}
      {badEfficiency && (
        <p>{badEfficiency.name} needs valid net efficiency above −100%.</p>
      )}
      {hints.length > 0 && (
        <details className={s.lineage}>
          <summary>Rotation checks · {hints.length}</summary>
          {hints.map((hint, i) => (
            <p key={i}>{hint}</p>
          ))}
        </details>
      )}
      <output>
        {pending || (capacity !== "" && !valid(capacity))
          ? badSockets || badEfficiency
            ? "Check sockets and efficiency above."
            : "Check the amounts above. Use whole numbers for Spirit and select at least one unit or untick that skill."
          : used +
            " reserved" +
            (capacity === ""
              ? " · enter total Spirit to check capacity"
              : left < 0
                ? " · short by " +
                  -left +
                  " Spirit. Disable a skill or reduce the count."
                : " · " + left + " remaining")}
      </output>
      {lifePercent > 0 && (
        <p role="status">
          Estimated Life reserved · {lifePercent}%
          {lifePercent >= 100
            ? " · no Life left. Disable a reservation before using this setup."
            : " · " +
              Number((100 - lifePercent).toFixed(2)) +
              "% available before damage."}
        </p>
      )}
      <p>
        Only checked costs are counted. Check socket limits in game. Use the
        manual cost for unlisted effects. Check the active weapon set and any
        Spirit on your sceptre or body armour.{" "}
        {excluded.length > 0 &&
          "Excluded: " + excluded.map((r) => r.name).join(", ") + ". "}
        {rows.some((r) => r.active && r.unit === "manual" && !r.price) &&
          "Enter the missing in-game cost, including zero for a free skill."}
      </p>
    </details>
  );
}
