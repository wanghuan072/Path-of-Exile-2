import type { Point } from "./db";
import type { TreeReference } from "./tree-reference";
import type { PassiveDraft, WeaponSet } from "./passive-planner";
import type { Picked } from "./Loadout";

export const attributes = ["Strength", "Dexterity", "Intelligence"];
export const damageTypes = ["Physical", "Fire", "Cold", "Lightning", "Chaos"];
type Values = Record<string, number>;
type Gem = {
  name: string;
  attack: boolean;
  types: string[];
  cast: number;
  speedMod?: number;
  speedLevels?: Values;
  attackMs?: number;
  builtIn?: Record<number, Values>;
  bleed?: number;
  poison?: number;
  crit: number;
  conversion: Values;
  levels: Record<string, number | Record<string, [number, number]>>;
};
type CycleData = {
  types: string[];
  timing?: Record<number, { cooldown: number; charges: number }>;
  costs: Record<number, Values>;
  cooldown: number;
  charges: number;
  cast: number;
  repeats?: number;
  fuse?: number;
  perProjectile?: boolean;
  flask?: number;
  clip?: Values;
  noIgnite?: boolean;
};
export const eventNames = [
  "Hit / critical hit",
  "Block",
  "Dodge",
  "CharmUse",
  "Freeze",
  "Shock",
] as const;
export const encounterFields = {
  event: ["Trigger event", 0, eventNames.length - 1],
  frequency: ["Seconds between successful events", 0.01, 120],
  units: ["Units per event", 1, 1000],
  seconds: ["Fight length (s)", 1, 120],
  armour: ["Enemy armour", 0, 10000000],
  hits: ["Hits on one target per use", 1, 50],
  first: ["Hit 1 damage %", 0, 5000],
  second: ["Hit 2 damage %", 0, 5000],
  third: ["Hit 3 damage %", 0, 5000],
  later: ["Hit 4+ damage %", 0, 5000],
  clip: ["Bolts per clip", 1, 500],
  reload: ["Reload time (s)", 0, 60],
  witherGain: ["Stacks gained per landed hit", 0, 10],
  witherTime: ["Stack lifetime (s)", 0.01, 120],
  energy: ["Energy per qualifying hit", 0, 10000],
  threshold: ["Energy required", 1, 100000],
  criticalOnly: ["Critical hits only", 0, 1],
  procCooldown: ["Trigger lockout (s)", 0, 120],
  drink: ["Auto-use below mana %", 0, 100],
  heal: ["Auto-use below life %", 0, 100],
  flaskGain: ["Mana flask charges / s", 0, 500],
  lifeGain: ["Life flask charges / s", 0, 500],
  lifeFlask: ["Life flask charges", 0, 500],
  potionMP: ["Mana per flask", 0, 100000],
  potionHP: ["Life per flask", 0, 100000],
  manaTime: ["Mana flask duration (s)", 0.01, 120],
  lifeTime: ["Life flask duration (s)", 0.01, 120],
  manaUse: ["Mana charges per drink", 1, 500],
  lifeUse: ["Life charges per drink", 1, 500],
  spacing: ["Time between hits (s)", 0, 120],
  delay: ["First hit delay (s)", 0, 120],
  interval: ["Seconds per use", 0.01, 120],
  cooldown: ["Cooldown (s)", 0, 300],
  mana: ["Mana per use", 0, 100000],
  life: ["Life per use", 0, 100000],
  manaRecovery: ["Mana recovered / s", 0, 100000],
  lifeRecovery: ["Life recovered / s", 0, 100000],
  ignite: ["Ignite chance %", 0, 100],
  poison: ["Poison chance %", 0, 100],
  bleeding: ["Bleed chance %", 0, 100],
  flask: ["Mana flask charges", 0, 500],
  ward: ["Available Runic Ward", 0, 100000],
} as const;
export type CycleKey = keyof typeof encounterFields;
export const wholeField = (key: string) =>
  ["event", "hits", "clip", "criticalOnly", "witherGain"].includes(key);
type DotRow = {
  name: string;
  type: string;
  rate: number;
  duration: number;
  stacks: number;
};
// Expected occupied slots for independent applications, including a truncated final stack.
function occupied(trials: number, p: number, cap: number) {
  if (!trials || !p) return 0;
  if (p >= 1) return Math.min(cap, trials);
  let mass = Math.pow(1 - p, trials),
    missing = 0;
  for (let i = 0; i < Math.min(trials + 1, cap); i++) {
    missing += (cap - i) * mass;
    mass *= ((trials - i) / (i + 1)) * (p / (1 - p));
  }
  return Math.max(0, Math.min(cap, cap - missing));
}
export function armourFactor(armour: number, physical: number) {
  return physical <= 0 || armour <= 0
    ? 1
    : 1 - Math.min(0.9, armour / (armour + 10 * physical));
}
function simulate(
  values: Record<CycleKey, number>,
  meta: CycleData | undefined,
  resources: {
    mana: number;
    life: number;
    drain: number;
    lifeDrain: number;
    manaGain: number;
    lifeGain: number;
    capacity: number;
    ward: number;
    raptor: boolean;
    saveBolt: number;
    manual: boolean;
    persistentMP: boolean;
    persistentHP: boolean;
    maelstrom: number;
    charmMana: number;
    charmLife: number;
    lament: boolean;
    instant: number;
    maxManaCharges: number;
    maxLifeCharges: number;
    wither: number;
    dotPerStack: number;
  },
  hit: (weight: number, stacks: number) => number,
  payload: Payload | undefined,
  criticalChance: number,
  criticalBonus: number,
  accuracy: number,
  rows: DotRow[],
  ready: boolean,
) {
  const { seconds, hits, interval, cooldown, mana, life } = values;
  const capacity = cooldown ? Math.max(1, Math.floor(resources.capacity)) : 1;
  const times: number[] = [],
    completions: number[] = [];
  const chargesSpent =
    cooldown && meta?.perProjectile ? Math.min(capacity, hits) : 1;
  const weights = [
    values.first / 100,
    values.second / 100,
    values.third / 100,
    values.later / 100,
  ];
  const lanes = Array.from({ length: hits }, (_, i) => ({
    delay: values.delay + i * values.spacing,
    cursor: 0,
    index: Math.min(i, 3),
  }));
  const impacts: number[] = [],
    kinds: number[] = [];
  const eps = 1e-9;
  let mp = resources.mana,
    hp = resources.life,
    ward = values.ward;
  let spent = 0,
    spentLife = 0,
    refill = 0,
    now = 0,
    nextAction = 0,
    reason = "",
    waiting = 0;
  let bolts = values.clip,
    reloads = 0,
    freeUntil = 0,
    sacrifices = 0,
    reloadAt = Infinity;
  let procs = 0,
    blocked = 0,
    energy = 0,
    locked = 0,
    triggerDamage = 0;
  let manaCharges = values.flask,
    lifeCharges = values.lifeFlask,
    manaEnd = 0,
    lifeEnd = 0,
    drinks = 0,
    heals = 0;
  let saved = 0,
    pulseAt = Infinity,
    pulseStart = 0,
    pulses = 0,
    flaskDamage = 0;
  let channelEnd = 0,
    hitDamage = 0,
    expired = 0;
  const wait = (need: number, rate: number) =>
    need <= eps ? 0 : rate > 0 ? need / rate : Infinity;
  const activeStacks = (n: number) =>
    Math.min(10 - resources.wither, n * accuracy * values.witherGain);
  const potionRate = (amount: number, time: number) =>
    (amount * (1 - resources.instant)) / time;
  const flaskCost = meta?.flask ?? 0;
  const advance = (to: number, mr: number, lr: number) => {
    const span = to - now;
    mp = clamp(mp + mr * span, resources.mana);
    hp = Math.max(1, Math.min(resources.life, hp + lr * span));
    manaCharges = Math.min(
      Math.max(values.flask, resources.maxManaCharges),
      manaCharges + values.flaskGain * span,
    );
    lifeCharges = Math.min(
      Math.max(values.lifeFlask, resources.maxLifeCharges),
      lifeCharges + values.lifeGain * span,
    );
    if (now < channelEnd - eps) {
      spent += resources.drain * span;
      spentLife += resources.lifeDrain * span;
    }
    now = to;
  };
  const gainEnergy = (amount: number) => {
    if (!payload || now < locked - eps || !amount) return;
    energy += amount;
    if (energy < values.threshold - eps) return;
    energy = 0;
    if (mp + eps < payload.mana || hp < payload.life + 1 - eps) {
      blocked++;
      return;
    }
    mp -= payload.mana;
    hp -= payload.life;
    spent += payload.mana;
    spentLife += payload.life;
    triggerDamage += payload.hit;
    procs++;
    locked = now + Math.max(values.procCooldown, payload.cooldown);
  };
  let eventAt = payload && values.event ? values.frequency : Infinity,
    events = 0;
  // At the same timestamp resolve in-flight hits and refunds before a new action.
  while (ready && now < seconds - eps) {
    if (pulseAt <= now + eps) {
      flaskDamage += (spent - pulseStart) * resources.maelstrom;
      pulseStart = spent;
      pulses++;
      pulseAt += 3;
    }
    if (pulseAt > manaEnd + eps) pulseAt = Infinity;
    if (eventAt <= now + eps) {
      if (eventNames[values.event] === "CharmUse") {
        mp = Math.min(resources.mana, mp + resources.charmMana);
        hp = Math.min(resources.life, hp + resources.charmLife);
      }
      events++;
      gainEnergy(values.energy);
      eventAt += values.frequency;
    }
    if (reloadAt <= now + eps) {
      reloads++;
      bolts = values.clip;
      reloadAt = Infinity;
      if (resources.raptor) freeUntil = now + 4;
    }
    let nextImpact = Infinity;
    for (const lane of lanes) {
      while (lane.cursor < times.length) {
        const at = times[lane.cursor] + lane.delay;
        if (at > now + eps) {
          nextImpact = Math.min(nextImpact, at);
          break;
        }
        lane.cursor++;
        const weight = weights[lane.index];
        if (!weight) continue;
        while (
          expired < impacts.length &&
          impacts[expired] + values.witherTime <= now + eps
        )
          expired++;
        hitDamage +=
          hit(weight, activeStacks(impacts.length - expired)) * accuracy;
        impacts.push(now);
        kinds.push(lane.index);
        mp = Math.min(resources.mana, mp + resources.manaGain * accuracy);
        hp = Math.min(resources.life, hp + resources.lifeGain * accuracy);
        if (!values.event)
          gainEnergy(
            values.energy *
              accuracy *
              (values.criticalOnly ? criticalChance : 1),
          );
      }
    }
    if (!resources.persistentMP && mp >= resources.mana - eps) manaEnd = 0;
    if (!resources.persistentHP && hp >= resources.life - eps) lifeEnd = 0;
    const wantsMana =
      values.drink > 0 &&
      mp < (resources.mana * values.drink) / 100 - eps &&
      now >= manaEnd - eps &&
      values.potionMP > 0;
    const wantsLife =
      values.heal > 0 &&
      hp < (resources.life * values.heal) / 100 - eps &&
      now >= lifeEnd - eps &&
      values.potionHP > 0;
    if (wantsMana && manaCharges >= values.manaUse - eps) {
      manaCharges -= values.manaUse;
      drinks++;
      manaEnd = now + values.manaTime;
      if (resources.maelstrom && values.manaTime >= 3) {
        pulseAt = now + 3;
        pulseStart = spent;
      }
      mp = Math.min(resources.mana, mp + resources.instant * values.potionMP);
    }
    if (wantsLife && lifeCharges >= values.lifeUse - eps) {
      lifeCharges -= values.lifeUse;
      heals++;
      lifeEnd = now + values.lifeTime;
      hp = Math.min(resources.life, hp + resources.instant * values.potionHP);
    }
    const mr =
      values.manaRecovery +
      (now < manaEnd - eps ? potionRate(values.potionMP, values.manaTime) : 0) -
      (now < channelEnd - eps ? resources.drain : 0);
    const lr =
      values.lifeRecovery +
      (now < lifeEnd - eps ? potionRate(values.potionHP, values.lifeTime) : 0) -
      (now < channelEnd - eps ? resources.lifeDrain : 0);
    const next = Math.max(
      nextAction,
      cooldown && completions.length + chargesSpent > capacity
        ? completions[completions.length + chargesSpent - capacity - 1]
        : 0,
    );
    const span = Math.min(interval, Math.max(0, seconds - Math.max(next, now)));
    const needMP =
      mana + Math.max(0, resources.drain - values.manaRecovery) * span;
    const needHP =
      life + 1 + Math.max(0, resources.lifeDrain - values.lifeRecovery) * span;
    const mw = needMP > resources.mana + eps ? Infinity : wait(needMP - mp, mr);
    const lw = needHP > resources.life + eps ? Infinity : wait(needHP - hp, lr);
    const fw = wait(flaskCost - manaCharges, values.flaskGain);
    const costWait = Math.max(mw, lw, fw);
    const available =
      ward < resources.ward ? Infinity : Math.max(next, now + costWait);
    if (available <= now + eps && times.length < 12000) {
      mp -= mana;
      hp -= life;
      ward -= resources.ward;
      manaCharges -= flaskCost;
      spent += mana;
      spentLife += life;
      times.push(now);
      nextAction = now + interval;
      channelEnd = resources.drain || resources.lifeDrain ? nextAction : now;
      if (meta?.clip && now >= freeUntil - eps) {
        saved += resources.saveBolt;
        if (saved >= 1 - eps) saved -= 1;
        else if (bolts === 1 && resources.lament && hp >= 301) {
          hp -= 300;
          sacrifices++;
        } else if (--bolts === 0) {
          nextAction += resources.manual ? Infinity : values.reload;
          reloadAt = nextAction;
        }
      }
      if (cooldown)
        for (let i = 0; i < chargesSpent; i++) {
          refill = Math.max(now, refill) + cooldown;
          completions.push(refill);
        }
      continue;
    }
    const to = Math.min(
      seconds,
      nextImpact,
      available,
      reloadAt,
      pulseAt,
      eventAt,
      ...[manaEnd, lifeEnd, channelEnd].filter((t) => t > now + eps),
      wantsMana && manaCharges < values.manaUse - eps
        ? now + wait(values.manaUse - manaCharges, values.flaskGain)
        : Infinity,
      wantsLife && lifeCharges < values.lifeUse - eps
        ? now + wait(values.lifeUse - lifeCharges, values.lifeGain)
        : Infinity,
    );
    if (to >= seconds - eps && next < seconds - eps)
      reason =
        ward < resources.ward
          ? "Runic Ward"
          : fw === costWait
            ? "Flask charges"
            : mw >= lw
              ? "Mana"
              : "Life";
    waiting += Math.max(0, to - Math.max(now, next));
    if (to <= now) break;
    advance(to, mr, lr);
  }
  const attempts = impacts.length;
  let stackArea = 0;
  const extraStacks = (head: number, tail: number) => ({
    amount: activeStacks(tail - head),
    until: Math.min(
      seconds,
      impacts[tail] ?? Infinity,
      head < tail ? impacts[head] + values.witherTime : Infinity,
    ),
  });
  if (values.witherGain) {
    let head = 0,
      tail = 0;
    for (let t = 0; t < seconds;) {
      while (tail < attempts && impacts[tail] <= t) tail++;
      while (head < tail && impacts[head] + values.witherTime <= t) head++;
      const { amount, until } = extraStacks(head, tail);
      stackArea += (until - t) * amount;
      t = until;
    }
  }

  const dots = rows.map((row) => {
    const ail = ["Ignite", "Poison", "Bleeding"].includes(row.name);
    const chance = !row.rate
      ? 0
      : ail
        ? (values[row.name.toLowerCase() as CycleKey] / 100) * accuracy
        : accuracy;
    const duration = row.duration || interval;
    let uptime = 0,
      integral = 0,
      damage = 0,
      start = 0,
      end = 0,
      head = 0;
    const counts = [0, 0, 0, 0];
    // At each damage threshold, count trials that qualify on normal or critical hits.
    const strengths = ail
      ? [...new Set(weights.flatMap((n) => [n, n * (1 + criticalBonus)]))]
          .filter((n) => n > 0)
          .sort((a, b) => a - b)
      : [1];
    for (let t = 0; t < seconds;) {
      while (end < attempts && impacts[end] <= t) counts[kinds[end++]]++;
      while (start < end && impacts[start] + duration <= t)
        counts[kinds[start++]]--;
      while (head < end && impacts[head] + values.witherTime <= t) head++;
      const stacks = extraStacks(head, end);
      const next = Math.min(
        seconds,
        impacts[end] ?? Infinity,
        start < end ? impacts[start] + duration : Infinity,
        values.witherGain ? stacks.until : Infinity,
      );
      const trials = end - start;
      const slots = occupied(trials, chance, row.stacks);
      integral += (next - t) * slots;
      uptime += (next - t) * occupied(trials, chance, 1);
      let potency = 0,
        prev = 0;
      if (!ail) potency = slots;
      else if (slots)
        for (const strength of strengths) {
          let normal = 0,
            crit = 0;
          for (let i = 0; i < 4; i++) {
            if (weights[i] >= strength) normal += counts[i];
            else if (weights[i] * (1 + criticalBonus) >= strength)
              crit += counts[i];
          }
          let filled = occupied(normal, chance, row.stacks);
          if (crit && criticalChance) {
            let mass = (1 - chance) ** normal;
            for (let n = 0; n <= normal && n < row.stacks; n++) {
              if (chance === 1) mass = Number(n === normal);
              filled +=
                mass * occupied(crit, chance * criticalChance, row.stacks - n);
              if (chance !== 1)
                mass *= (((normal - n) / (n + 1)) * chance) / (1 - chance);
            }
          }
          potency += (strength - prev) * filled;
          prev = strength;
        }
      damage +=
        (next - t) * potency * (1 + stacks.amount * resources.dotPerStack);
      t = next;
    }
    return {
      name: row.name,
      stacks: integral / seconds,
      coverage: Math.min(1, uptime / seconds),
      stackLimit: row.stacks,
      average:
        ((row.rate / row.stacks) * damage) /
        seconds /
        (ail ? 1 + criticalChance * criticalBonus : 1),
    };
  });
  const hitDps = hitDamage / seconds;
  const triggerDps = triggerDamage / seconds;
  const dotDps = dots.reduce((n, d) => n + d.average, 0);
  return {
    ready,
    values,
    uses: times.length,
    capacity,
    chargesSpent,
    attempts,
    waiting,
    drain: resources.drain,
    lifeDrain: resources.lifeDrain,
    spent,
    spentLife,
    reason,
    dots,
    hitDps,
    dotDps,
    triggerDps,
    procs,
    events,
    blocked,
    payload,
    drinks,
    heals,
    manaCharges,
    lifeCharges,
    reloads,
    sacrifices,
    averageWither: resources.wither + stackArea / seconds,
    pulses,
    flaskDps: flaskDamage / seconds,
    total: hitDps + dotDps + triggerDps + flaskDamage / seconds,
  };
}
export type CharacterData = {
  equipment: Record<
    string,
    { base: string; stats?: Values; lines: [string, string?][] }
  >;
  triggerRates: Record<string, Values>;
  cycles: Record<string, CycleData>;
  multipliers: Values;
  version: string;
  commit: string;
  bases: Record<string, string>;
  dots: Record<
    string,
    {
      name: string;
      type: string;
      keys: string[];
      levels: Record<number, [number, number, number]>;
    }
  >;
  uniques: Picked[];
  gear: Record<string, Values>;
  unarmed: Record<string, Values>;
  supports: Record<string, string[]>;
  gems: Record<string, Gem>;
};
export const defaults = {
  conditions: {} as Record<string, boolean>,
  rolls: {} as Values,
  triggerSpells: {} as Record<string, string>,
  encounters: {} as Record<string, Partial<Record<CycleKey, number>>>,
  itemExtras: {} as Record<string, string>,
  gearRolls: {} as Values,
  variants: {} as Record<string, string>,
  enforceGear: false,
  separateChaos: false,
  chaosRes: 0,
  stages: 1,
  wither: 0,
  shock: 20,
  spreads: 0,
  poisons: 0,
  links: {} as Record<string, string[]>,
  level: 90,
  penalty: 60,
  hit: 1000,
  enemy: 0,
  gemLevel: 20,
  chance: 100,
  extra: "",
  weaponText: "",
  gem: "",
  attribute: "Strength",
  choices: {} as Record<number, string>,
};
export type Settings = typeof defaults;
export type Sources = {
  draft: PassiveDraft;
  points: Map<number, Point>;
  reference?: TreeReference;
  set: WeaponSet;
  initial: number[];
  hero: string;
  kit: Picked[];
  data: CharacterData;
  settings: Settings;
};
const clamp = (n: number, max = 100) => Math.max(0, Math.min(n, max));
const elements = damageTypes.slice(1, 4);
const scalars = [
  "Life",
  "Mana",
  "Energy Shield",
  "Spirit",
  "Armour",
  "Evasion Rating",
  "Accuracy Rating",
  "Block Chance",
  "Stun Threshold",
  "Elemental Ailment Threshold",
  "Attack Speed",
  "Cast Speed",
  "Skill Speed",
  "Movement Speed",
  "Critical Hit Chance",
  "Critical Damage Bonus",
  "Critical Spell Damage Bonus",
  "Mana Regeneration Rate",
  "Life Regeneration Rate",
  "Energy Shield Recharge Rate",
  "Area of Effect",
  "Projectile Speed",
  "Skill Effect Duration",
  "Cooldown Recovery Rate",
  "Detonation Time",
  "Mana Cost Efficiency",
  "Cost Efficiency",
  "Mana Cost",
  "Cost",
  "Life Cost",
  "Stun Buildup",
  "Minion Damage",
  ...attributes,
  "Attributes",
  "Damage",
  "Hit Damage",
  "Spell Hit Damage",
  ...damageTypes.map((k) => "Spell " + k + " Damage"),
  "Damage over Time",
  "Withered Magnitude",
  "Reload Speed",
  "Elemental Attack Damage",
  "Melee Physical Damage",
  "Ailment Magnitude",
  "Ailment Duration",
  ...["Ignite", "Bleeding", "Poison"].flatMap((k) => [
    k + " Magnitude",
    k + " Duration",
  ]),
  ...damageTypes.map((k) => k + " Damage over Time"),
  ...[
    "Elemental",
    "Attack",
    "Attack Area",
    "Spell",
    "Projectile",
    "Area",
    "Melee",
    "Bow",
    ...damageTypes,
  ].map((k) => k + " Damage"),
];
const labels = new Map(scalars.map((k) => [k.toLowerCase(), k]));
function label(text: string) {
  return labels.get(text.toLowerCase().replace(/^maximum /, ""));
}
const clean = (s: string) =>
  s
    .replace(/\[(?:[^|\]]+\|)?([^\]]+)\]/g, "$1")
    .replace(/<\/?\w+>/g, "")
    .trim();
export function parseWeapon(text: string) {
  const lines = text
    .replace(/\s*\(augmented\)/gi, "")
    .split(/\r?\n/)
    .map((l) => l.trim());
  const get = (name: string) =>
    lines
      .filter((l) => l.toLowerCase().startsWith(name.toLowerCase() + ":"))
      .map((l) => l.slice(l.indexOf(":") + 1).trim());
  if (get("Rarity").length > 1 || get("Attacks per Second").length !== 1)
    return;
  const critLines = [
    ...get("Critical Hit Chance"),
    ...get("Critical Strike Chance"),
  ];
  if (
    critLines.length !== 1 ||
    get("Item Class").length > 1 ||
    get("Elemental Damage").length
  )
    return;
  const speedText = get("Attacks per Second")[0];
  if (
    !/^\d+(?:\.\d+)?$/.test(speedText) ||
    !/^\d+(?:\.\d+)?%?$/.test(critLines[0])
  )
    return;
  const speed = Number(speedText),
    crit = Number(critLines[0].replace("%", ""));
  if (!(speed >= 0.01 && speed <= 100 && crit >= 0 && crit <= 100)) return;
  const damage: Values = {};
  for (const type of damageTypes) {
    const range = get(type + " Damage");
    if (!range.length) continue;
    const m = range[0].match(/^(\d{1,7})\s*[-–]\s*(\d{1,7})$/);
    if (!m || range.length > 1 || +m[1] > +m[2]) return;
    damage[type] = (+m[1] + +m[2]) / 2;
  }
  if (!Object.values(damage).some((v) => v > 0)) return;
  const type = get("Item Class")[0]?.trim().replace(/s$/i, "");
  return {
    damage,
    crit,
    speed,
    type: /^bow$/i.test(type)
      ? "Bow"
      : /^crossbow$/i.test(type)
        ? "Crossbow"
        : type,
  };
}
// 1.0 item variants. Base defences from the active catalog, rolls from PoE2DB /us/<item>.
export const uniqueRules: Record<
  string,
  {
    level?: number;
    base?: string;
    effect: string;
    rolls?: Record<string, [number, number]>;
  }
> = {
  "Kaom's Heart": { base: "Conqueror Plate", effect: "+1500 Life · No Spirit" },
  Astramentis: {
    level: 24,
    effect: "All attributes · Attack-only mitigation excluded",
    rolls: { "Implicit attributes": [5, 7], "All attributes": [50, 100] },
  },
  "Hand of Wisdom and Action": {
    base: "Spiral Wraps",
    effect:
      "Per 20 Int · 1–10 lightning to attacks. Per 20 Dex · 1% attack speed",
    rolls: { Dexterity: [15, 25], Intelligence: [15, 25] },
  },
  "Call of the Brotherhood": {
    level: 32,
    effect: "Lightning hits → cold · Freeze buildup excluded",
    rolls: {
      "Lightning res %": [20, 30],
      Intelligence: [10, 20],
      "Mana regen %": [25, 35],
    },
  },
  "Ming's Heart": {
    level: 20,
    effect: "Extra chaos · 20% reduced Life · 30% reduced global defences",
    rolls: { "Chaos res %": [7, 13], "Extra chaos %": [30, 40] },
  },
  Blackflame: {
    level: 20,
    effect: "Chaos Ignite · Withered also affects fire hits",
    rolls: {
      "Chaos res %": [7, 13],
      "Mana regen %": [15, 30],
      "Reduced Ignite duration %": [60, 75],
      "Ignite magnitude %": [80, 100],
    },
  },
  "Original Sin": {
    level: 20,
    effect: "Elemental hits → chaos · Enemy chaos res 0 in Presence (1.0)",
    rolls: { "Implicit chaos res %": [7, 13], "Chaos res %": [17, 23] },
  },
};
const triggers: [RegExp, string][] = [
  [/ against Rare (?:or|and) Unique Enemies$/i, "Rare or unique enemy"],
  [/ against Enemies that are on Low Life$/i, "Low Life enemy"],
  [/ against Enemies (?:that are )?on Full Life$/i, "Full Life enemy"],
  [/ while you have an active Charm$/i, "Active Charm"],
  [/ while affected by a Herald$/i, "Herald active"],
  [/ while your Companion is in your Presence$/i, "Companion in Presence"],
  [/ against Enemies that are not Poisoned$/i, "Unpoisoned enemy"],
  [/ if you have cast a Spell Recently$/i, "Cast a spell recently"],
  [/ while on Low Life$/i, "Low Life"],
  [/ while on Full Life$/i, "Full Life"],
  [/ while moving$/i, "Moving"],
  [/ while stationary$/i, "Stationary"],
  [/ while Surrounded$/i, "Surrounded"],
  [/ while Shapeshifted$/i, "Shapeshifted"],
  [/ while Leeching Life$/i, "Leeching Life"],
  [/ while Leeching$/i, "Leeching"],
  [/ while Dual Wielding$/i, "Dual wielding"],
  [/ while holding a Shield$/i, "Holding a shield"],
  [
    / against Enemies affected by Elemental Ailments$/i,
    "Elemental ailment on enemy",
  ],
  [/ (?:against Enemies|on targets) within 2 ?(?:m|metres)$/i, "Within 2m"],
  [/ against Enemies further than 6m$/i, "Beyond 6m"],
  [/ if you(?:'ve| have) dealt a Critical Hit Recently$/i, "Crit recently"],
  [/ if you(?:'ve| have) Killed Recently$/i, "Killed recently"],
  [/ if you(?:'ve| have) Triggered a Skill Recently$/i, "Triggered recently"],
  [
    / if you(?:'ve| have) consumed an Elemental Infusion Recently$/i,
    "Consumed infusion recently",
  ],
  [
    / if you(?:'ve| have) Consumed a Corpse Recently$/i,
    "Consumed corpse recently",
  ],
  [
    / if you(?:'ve| have) been Heavy Stunned Recently$/i,
    "Heavy stunned recently",
  ],
  [/ if you(?:'ve| have) Shocked an Enemy Recently$/i, "Shocked recently"],
  [/ if you(?:'ve| have) Chilled an Enemy Recently$/i, "Chilled recently"],
  ...[
    "Poisoned",
    "Bleeding",
    "Ignited",
    "Chilled",
    "Shocked",
    "Frozen",
    "Heavy Stunned",
    "Slowed",
    "Pinned",
    "Hindered",
    "Blinded",
    "Marked",
    "Immobilised",
    "Cursed",
    "Burning",
  ].map((k): [RegExp, string] => [
    new RegExp(" against " + k + " (?:Enemies|targets)$", "i"),
    k + " enemy",
  ]),
];
export const opposites = [
  ["Low Life", "Full Life"],
  ["Low Life enemy", "Full Life enemy"],
  ["Moving", "Stationary"],
  ["Unpoisoned enemy", "Poisoned enemy"],
  ["Within 2m", "Beyond 6m"],
  ["Holding a shield", "Dual wielding"],
];
export function rolledLine(
  raw: string,
  id: string,
  index: number,
  rolls: Values,
) {
  let slot = 0;
  return raw.replace(
    /\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g,
    (_, lo, hi) => {
      const v = rolls[id + "/" + index + "/" + slot++];
      return String(
        Number.isFinite(v) && v >= Math.min(+lo, +hi) && v <= Math.max(+lo, +hi)
          ? v
          : +lo,
      );
    },
  );
}
export function character(input: Sources) {
  // Remove unusable bases in passes: losing an attribute item can invalidate a second item.
  // Imported or older loadouts can contain duplicate IDs. A linked gem must only be counted once.
  if (new Set(input.kit.map((e) => e.id)).size !== input.kit.length)
    input = {
      ...input,
      kit: [...new Map(input.kit.map((e) => [e.id, e])).values()],
    };
  const planned = calculate(input);
  if (!input.settings.enforceGear || !planned.needs.length) return planned;
  let result = planned,
    kit = input.kit;
  const needs: string[] = [];
  const unmetIds = new Set<string>();
  while (result.unmetIds.size) {
    needs.push(...result.needs);
    for (const id of result.unmetIds) unmetIds.add(id);
    kit = kit.filter((e) => !result.unmetIds.has(e.id));
    result = calculate({ ...input, kit });
  }
  return {
    ...result,
    needs,
    unmetIds,
    profiles: planned.profiles,
    gear: planned.gear,
  };
}
type Payload = {
  name: string;
  hit: number;
  cooldown: number;
  mana: number;
  life: number;
  cast: number;
};
function calculate(input: Sources) {
  const { settings: s, data, kit, set } = input;
  const main =
    kit.find((e) => e.kind === "skill-gems" && e.id === s.gem) ??
    kit.find((e) => e.kind === "skill-gems");
  const id = s.triggerSpells[set + "/" + (main?.id || "basic")];
  const gem = data.gems[id];
  let payload: Payload | undefined;
  if (
    (!main || data.gems[main.id]) &&
    id &&
    id !== main?.id &&
    kit.some((e) => e.id === id && e.kind === "skill-gems") &&
    canTrigger(gem)
  ) {
    const sub = compute(
      { ...input, settings: { ...s, gem: id } },
      undefined,
      true,
    );
    const { mana, life, cooldown } = sub.encounter.values;
    if (!sub.unavailable)
      payload = {
        name: gem.name,
        cast: gem.cast / 1000,
        hit: sub.expectedHit,
        mana,
        life,
        cooldown,
      };
  }
  return compute(input, payload);
}
export function canTrigger(gem?: Gem) {
  return (
    !!gem &&
    !gem.attack &&
    gem.types.includes("Triggerable") &&
    !gem.types.includes("Triggered") &&
    !gem.types.includes("Channel")
  );
}
function compute(
  {
    draft,
    points,
    reference,
    set,
    initial,
    hero,
    kit,
    data,
    settings: s,
  }: Sources,
  payload?: Payload,
  preview = false,
) {
  const flat: Values = {},
    inc: Values = {},
    more: Values = {},
    penetrate: Values = {};
  const skipped: string[] = [],
    applied: string[] = [],
    choices: number[] = [];
  const flags = new Set<string>();
  const add = (v: Values, k: string, n: number) => {
    v[k] = (v[k] ?? 0) + n;
  };
  function parse(line: string, id: number) {
    if (line.length > 300 || /\d{8,}/.test(line)) return false;
    const attr = line.match(/^\+(\d+) to any Attribute$/i);
    if (attr) {
      if (id >= 0) choices.push(id);
      add(flat, s.choices[id] ?? s.attribute, +attr[1]);
      return true;
    }
    const resist = line.match(
      /^([+-]?\d+)% to (maximum )?(?:all )?((?:Fire|Cold|Lightning|Chaos|Elemental)(?: and (?:Fire|Cold|Lightning|Chaos))?) Resistances?$/i,
    );
    if (resist) {
      resist[3] = resist[3]
        .toLowerCase()
        .replace(/\b(?!and)\w/g, (x) => x.toUpperCase());
      for (const k of resist[3] === "Elemental"
        ? elements
        : resist[3].split(" and "))
        add(flat, (resist[2] ? "Cap " : "Res ") + k, +resist[1]);
      return true;
    }
    const pen = line.match(
      /^Damage Penetrates (\d+)% (Fire|Lightning|Cold|Chaos|Elemental) Resistance$/,
    );
    if (pen) {
      for (const k of pen[2] === "Elemental" ? elements : [pen[2]])
        add(penetrate, k, +pen[1]);
      return true;
    }
    const regen = line.match(
      /^Regenerate ([\d.]+)(%)? (?:of )?(?:maximum )?(Life|Mana) per second$/i,
    );
    if (regen && Number.isFinite(+regen[1])) {
      add(
        flat,
        (regen[3].toLowerCase() === "life" ? "Life" : "Mana") +
          " regen" +
          (regen[2] || ""),
        +regen[1],
      );
      return true;
    }
    const misc = line.match(
      /^(?:Gain Deflection Rating equal to (\d+)% of Evasion Rating|Add (\d+)% of maximum Energy Shield to your Stun Threshold|\+(\d+)% of Armour also applies to Elemental Damage|(\d+)% faster start of Energy Shield Recharge|Minions deal (\d+)% increased Damage)$/,
    );
    if (misc) {
      const i = misc.slice(1).findIndex(Boolean);
      add(
        inc,
        [
          "Deflection from Evasion",
          "ES to Stun",
          "Elemental Armour",
          "Recharge start",
          "Minion Damage",
        ][i],
        +misc[i + 1],
      );
      return true;
    }
    const damage = line.match(
      /^Adds (\d+) to (\d+) (Physical|Fire|Cold|Lightning|Chaos) Damage to (Attacks|Spells)$/i,
    );
    if (damage && +damage[1] <= +damage[2]) {
      add(
        flat,
        (damage[4] + " " + damage[3]).toLowerCase(),
        (+damage[1] + +damage[2]) / 2,
      );
      return true;
    }
    const bonus = line.match(/^([+-]?\d+(?:\.\d+)?)(%)? to (.+)$/i);
    const mod = line.match(
      /^(\d+(?:\.\d+)?)% (increased|reduced|less|more) (.+)$/i,
    );
    const m = bonus || mod;
    if (!m) return false;
    const parts = m[3]
      .replace(/^all Attributes$/i, "Attributes")
      .split(" and ")
      .map(label);
    if (parts.some((x) => !x)) return false;
    if (
      bonus &&
      parts.some(
        (x) =>
          ![
            "Life",
            "Mana",
            "Energy Shield",
            "Spirit",
            "Armour",
            "Evasion Rating",
            "Accuracy Rating",
            "Block Chance",
            "Strength",
            "Dexterity",
            "Intelligence",
            "Attributes",
            "Critical Hit Chance",
            "Critical Damage Bonus",
          ].includes(x!),
      )
    )
      return false;
    if (
      bonus &&
      parts.some(
        (k) =>
          Boolean(bonus[2]) !==
          [
            "Block Chance",
            "Critical Hit Chance",
            "Critical Damage Bonus",
          ].includes(k!),
      )
    )
      return false;
    if (new Set(parts).size !== parts.length) return false;
    if (
      mod &&
      /^(more|less)$/i.test(mod[2]) &&
      parts.some((k) => (more[k!] ?? 1) * (1 + Number(mod[1]) / 100) > 1e12)
    )
      return false;
    for (const k of parts as string[]) {
      const n = +m[1] * (/less|reduced/i.test(m[2]) ? -1 : 1);
      if (/^(more|less)$/i.test(m[2]))
        more[k] = (more[k] ?? 1) * Math.max(0, 1 + n / 100);
      else add(bonus ? flat : inc, k, n);
    }
    return true;
  }
  const conditions = new Set<string>([
    "Shocked enemy",
    "Enemy armour fully broken",
    "Enemy moving or aggravated",
  ]);
  const gains: {
    source?: string;
    from?: string;
    to: string;
    percent: number;
  }[] = [];
  const inactive: string[] = [];
  const picked = kit.filter((e) => e.kind === "skill-gems");
  const gemId = picked.find((x) => x.id === s.gem)?.id ?? picked[0]?.id ?? "";
  const skillTypes = data.gems[gemId]?.types ?? data.cycles[gemId]?.types;
  const grenade = skillTypes?.includes("Grenade");
  const active = (k: string) => s.conditions[k] === true;
  function read(line: string, id: number, source: string) {
    const text = clean(line);
    if (!text) return;
    const full = source + " · " + text;
    if (
      /^(?:Supported )?Grenade Skills have | for Grenade Skills$/i.test(text) &&
      !grenade
    ) {
      inactive.push(full);
      return;
    }
    const loading = text.match(
      /^(?:Supported Skills have )?(\d+)% (increased|reduced|less|more) (?:Crossbow )?Reload speed$/i,
    );
    if (loading) {
      if (parse(loading[1] + "% " + loading[2] + " Reload Speed", id))
        applied.push(full);
      else skipped.push(full);
      return;
    }
    const cooldownUses = text.match(
      /^(?:Grenade Skills have |Supported Non-Instant Skills have )?\+(\d+) Cooldown Uses?$/i,
    );
    if (cooldownUses) {
      add(flat, "Additional uses", +cooldownUses[1]);
      applied.push(full);
      return;
    }
    if (/ Grenade Detonation Time$/i.test(text) && !grenade) {
      inactive.push(full);
      return;
    }
    let part = text
      .replace(/ Grenade Detonation Time$/i, " Detonation Time")
      .replace(/^Supported Grenade Skills have | for Grenade Skills$/gi, "")
      .replace(/Mana Cost of Skills$/i, "Mana Cost")
      .replace(/ inflicted (?:with|by) Supported Skills$/i, " you inflict")
      .replace(
        / inflicted (?:with|by) Supported Skills against /i,
        " you inflict against ",
      )
      .replace(
        / inflicted on Frozen targets with Supported Skills$/i,
        " you inflict against Frozen targets",
      )
      .replace(/^Ignites from Supported Skills /, "Ignites you inflict ")
      .replace(/non-Ailment Damage over Time$/i, "Damage over Time")
      .replace("+1 Poisons from Supported Skills", "+1 of your Poisons")
      .replace(
        "Chaos Damage from Hits with Supported Skills also",
        "Chaos Damage from Hits also",
      );
    for (const [re, k] of triggers) {
      if (!re.test(part)) continue;
      conditions.add(k);
      if (k === "Leeching") conditions.add("Leeching Life");
      if (k === "Elemental ailment on enemy")
        for (const t of ["Ignited", "Frozen", "Chilled"])
          conditions.add(t + " enemy");
      if (
        !active(k) &&
        !(k === "Leeching" && active("Leeching Life")) &&
        !(
          k === "Elemental ailment on enemy" &&
          ["Ignited", "Shocked", "Frozen", "Chilled"].some((t) =>
            active(t + " enemy"),
          )
        )
      ) {
        inactive.push(full);
        return;
      }
      part = part.replace(re, "");
    }
    part = part
      .replace(/Elemental Damage with Attacks$/i, "Elemental Attack Damage")
      .replace(/^Attack Skills deal (.+) Damage$/i, "$1 Attack Damage")
      .replace(
        /^Projectiles deal (.+) Damage with Hits$/i,
        "$1 Projectile Damage",
      )
      .replace(/ Damage with Hits$/i, " Hit Damage")
      .replace(/Melee Hit Damage$/i, "Melee Damage")
      .replace(
        /Magnitude of (Poison|Ignite|Bleeding|(?:Damaging )?Ailments)(?: you inflict)?$/i,
        (_, k) => (/Ailments/i.test(k) ? "Ailment" : k) + " Magnitude",
      )
      .replace(/Duration of Poisons you inflict$/i, "Poison Duration")
      .replace(/Ignite Duration on Enemies$/i, "Ignite Duration");
    const fast = part.match(
      /^(Damaging Ailments|Poisons you inflict|Ignites you inflict|Bleeding you inflict) deals? damage (\d+)% faster$/i,
    );
    const stacks = part.match(
      /^Targets can be affected by \+(\d+) of your Poisons at the same time$/,
    );
    if (part.length > 300 || /\d{8,}/.test(part)) {
      skipped.push(full);
      return;
    }
    const chance = part.match(
      /^(\d+)% chance to (Poison|inflict Bleeding)(?: on Hit)?$/i,
    );
    if (chance) {
      add(
        flat,
        /Poison/i.test(chance[2]) ? "Poison chance" : "Bleeding chance",
        +chance[1],
      );
      applied.push(full);
      return;
    }
    const gain = part.match(
      /^(?:(Spells|Attacks) )?Gain (\d+)% of (?:(Physical|Fire|Cold|Lightning|Elemental|Chaos) )?Damage as [Ee]xtra (Physical|Fire|Cold|Lightning|Chaos) Damage$/,
    );
    if (gain)
      gains.push({
        source: gain[1],
        percent: +gain[2],
        from: gain[3],
        to: gain[4],
      });
    else if (fast)
      add(inc, fast[1].split(" ")[0].replace(/s$/, "") + " faster", +fast[2]);
    else if (stacks && +stacks[1] === 1 && source !== "Custom")
      add(flat, "Poison stacks", +stacks[1]);
    else if (
      [
        "Double the number of your Poisons that targets can be affected by at the same time",
        "Bleeding you inflict is Aggravated",
        "Base Bleeding Duration is 1 second",
        "Chaos Damage from Hits also Contributes to Flammability and Ignite Magnitudes",
        "Cold Damage from Hits also Contributes to Flammability and Ignite Magnitudes",
      ].includes(part)
    )
      flags.add(part);
    else if (!parse(part, id)) {
      skipped.push(full);
      return;
    }
    applied.push(full);
  }

  const limits: string[] = [];
  let costMultiplier = 1;
  const supports = kit.filter((e) => e.kind === "support-gems");
  for (const support of supports) {
    if (!gemId || !s.links[gemId]?.includes(support.id)) {
      skipped.push(support.name + " · Not linked");
      continue;
    }
    costMultiplier *= (data.multipliers[support.id] ?? 100) / 100;
    const lines = data.supports[support.id];
    if (!lines?.length) skipped.push(support.name + " · No numeric effect");
    else
      for (const line of lines) {
        const mod = clean(line).replace(/^Support · /, "");
        if (
          mod === "Supported Skills have Mana Costs Converted to Life Costs"
        ) {
          add(flat, "Skill to Life", 100);
          applied.push(support.name + " · " + mod);
          continue;
        }
        if (data.cycles[gemId]?.clip) {
          const load = mod.match(
            /^Supported Skills load (an|\d+) additional bolts?$/,
          );
          const save = mod.match(
            /^Bolts fired by Supported Crossbow Attacks have (\d+)% chance to not expend Ammunition$/,
          );
          if (
            load ||
            save ||
            mod === "Supported Crossbow Ammunition Skills cannot Reload"
          ) {
            if (load) add(flat, "Bolts", load[1] === "an" ? 1 : +load[1]);
            if (save) add(flat, "Save bolt", +save[1]);
            if (mod.endsWith("cannot Reload")) flags.add("Manual bolts");
            applied.push(support.name + " · " + mod);
            continue;
          }
        }
        const forced = mod.match(
          /^Supported Skills have a Cooldown of (\d+(?:\.\d+)?) seconds$/,
        );
        if (forced) {
          flat["Forced cooldown"] = Math.max(
            flat["Forced cooldown"] ?? 0,
            +forced[1],
          );
          applied.push(support.name + " · " + mod);
          continue;
        }
        if (mod === "Supported Skills have twice as many Cooldown Uses") {
          flags.add("Double uses");
          applied.push(support.name + " · " + mod);
          continue;
        }
        const noDamage = mod.match(
          /^Supported Skills deal no (Elemental|Physical|Chaos|Fire|Lightning|Cold) Damage$/,
        );
        if (noDamage) {
          for (const type of noDamage[1] === "Elemental"
            ? elements
            : [noDamage[1]])
            flags.add("No " + type);
          limits.push(support.name + " · " + mod);
          continue;
        }
        const blocked = mod.match(
          /^Supported Skills cannot (?:inflict )?(Elemental Ailments|Freeze, Shock or Ignite|Ignite|Bleeding|Poison|deal Critical Hits)$/i,
        );
        if (blocked) {
          const kind = /Critical/i.test(blocked[1])
            ? "Crit"
            : /Bleeding/i.test(blocked[1])
              ? "Bleeding"
              : /Poison/i.test(blocked[1])
                ? "Poison"
                : "Ignite";
          flags.add("No " + kind);
          limits.push(support.name + " · " + mod);
          continue;
        }
        read(
          mod
            .replace(/^Supported Skills (?:deal|have) /i, "")
            .replace(
              /^Supported Spells deal (.+) Hit Damage$/i,
              "$1 Spell Hit Damage",
            )
            .replace(/^Supported Attacks Gain /, "Attacks Gain "),
          -1,
          support.name,
        );
      }
  }
  const ids = Object.entries(draft.nodes)
    .filter(
      ([, lane]) => lane === set || lane === "shared" || lane === "ascendancy",
    )
    .map(([n]) => +n);
  const mastery = draft.masteries?.[set];
  if (mastery && !ids.includes(mastery)) ids.push(mastery);
  for (const jewel of kit) {
    if (
      jewel.kind !== "items" ||
      jewel.type !== "Jewel" ||
      !active(jewel.name + " active")
    )
      continue;
    const count =
      jewel.name === "Megalomaniac"
        ? 3
        : jewel.name === "Flesh Crucible"
          ? 1
          : 0;
    const kind = count === 3 ? "Notable" : "Keystone";
    let selected = 0;
    for (let i = 0; i < count; i++) {
      const p = points.get(Number(s.variants[jewel.id + "/node/" + i]));
      if (!p || p.type !== kind || p.branch) continue;
      if (ids.includes(p.id)) {
        inactive.push(jewel.name + " · Already allocated " + p.name);
        continue;
      }
      ids.push(p.id);
      selected++;
    }
    if (count && selected < Math.min(count, 2))
      limits.push(jewel.name + " · Select rolled passives under Equipment.");
  }
  for (const id of ids) {
    const p = points.get(id);
    if (!p) {
      skipped.push("Missing node #" + id);
      continue;
    }
    if (
      [
        "Blackflame Covenant",
        "Withering Disintegration",
        "Avatar of Fire",
        "Iron Reflexes",
        "Blood Magic",
        "Chaos Inoculation",
        "Mind Over Matter",
        "Eldritch Battery",
        "Resolute Technique",
      ].includes(p.name)
    ) {
      flags.add(p.name);
      applied.push(p.name + " · " + p.body);
      continue;
    }
    const variants = reference?.details[id]?.variants;
    const option = variants?.find(
      (v) => v.effect != null && v.effect === draft.variants?.[id],
    );
    if (variants?.length && !option)
      skipped.push(p.name + " · Select a variant");
    for (const l of option?.stats ?? p.body.split("\n")) read(l, id, p.name);
  }
  for (const line of s.extra.split("\n")) read(line, -1, "Custom");
  let weapon: Values | undefined,
    weaponType = "";
  const items = kit.filter((e) => e.kind === "items");
  const exclusive = items.find((e) => e.name === "Thief's Torment");
  const gear = items.filter((e) => {
    if (exclusive && e.type === "Ring" && e !== exclusive) {
      limits.push(e.name + " · Disabled by Thief's Torment");
      return false;
    }
    return true;
  });
  const profiles = items.filter((e) =>
    data.uniques.some((u) => u.id === e.id && u.name === e.name),
  );

  const bases = new Map<string, Values>();
  const attributeBonus = new Map<string, number[]>();
  const belt = gear.find((e) => e.name === "Ingenuity");
  const ringBonus = (side: string) => {
    if (!belt) return 0;
    const lines = data.equipment[belt.id]?.lines ?? [];
    const i = lines.findIndex(([l]) => l.includes(side + " Equipped Ring"));
    return i < 0
      ? 0
      : parseFloat(rolledLine(lines[i][0], belt.id, i, s.gearRolls)) / 100;
  };
  let rings = 0;
  const flaskBases: Record<string, Values> = {};
  const mirror = gear.find((e) => e.name === "Kalandra's Touch");
  const opposite =
    mirror && gear.find((e) => e !== mirror && e.type === "Ring");
  const weaponPaste =
    !!s.weaponText.trim() &&
    (!gemId || (data.gems[gemId]?.attack && !data.gems[gemId].builtIn));
  const widow = gear.find((e) => e.name === "Widowhail" && !weaponPaste);
  const quiverFactor = widow
    ? 1 +
      Number.parseFloat(
        rolledLine(
          data.equipment[widow.id]?.lines[0]?.[0] ?? "0",
          widow.id,
          0,
          s.gearRolls,
        ),
      ) /
        100
    : 1;
  if (opposite) applied.push("Kalandra's Touch · Reflecting " + opposite.name);
  for (const item of opposite
    ? gear.map((e) => (e === mirror ? opposite : e))
    : gear) {
    const amplify =
      item.type === "Ring" ? ringBonus(rings++ === 0 ? "left" : "right") : 0;
    const initialMods = amplify ? [{ ...flat }, { ...inc }] : [];
    const beforeAttr = attributes.map(
      (k) => (flat[k] ?? 0) + (flat.Attributes ?? 0),
    );
    let v = data.gear[item.id];
    const record = data.equipment[item.id];
    if (profiles.includes(item) && !Object.hasOwn(uniqueRules, item.name)) {
      const name = item.name;
      const override = weaponPaste && record?.stats?.attack_time;
      if (override) {
        skipped.push(name + " · Replaced by pasted weapon");
        continue;
      }
      const rows = record?.lines ?? [];
      const variant = s.variants[item.id];
      const local: Values = {},
        base = { ...record?.stats };
      if (!record?.stats) skipped.push(name + " · Base values unavailable");
      const conditional = ["Jewel", "Charm", "Flask"].includes(item.type);
      if (conditional) {
        conditions.add(name + " active");
        if (!active(name + " active")) {
          inactive.push(name + " · Enable only if active or socketed");
          continue;
        }
      }
      if (item.type === "Flask") {
        const slot = base.life_per_use ? "Life" : "Mana";
        if (flaskBases[slot]) {
          limits.push(
            name + " · Only the first active " + slot + " flask is counted.",
          );
          continue;
        }
        flaskBases[slot] = base;
      }
      flags.add(name);
      if (name === "Melting Maelstrom") conditions.add("Enemy within 3 metres");
      if (name === "Spinehail") conditions.add("Sacrificed a reviving minion");
      if (name === "Death Rush") conditions.add("Killed recently");
      if (name === "Grand Spectrum") {
        const count = Number(s.variants[item.id]?.split(" ")[1] ?? 0),
          kind = s.variants[item.id]?.split(" ")[0];
        if ([1, 2, 3].includes(count)) {
          if (kind === "Ruby") add(inc, "Life", 2 * count);
          if (kind === "Emerald") add(inc, "Spirit", 2 * count);
          if (kind === "Sapphire")
            for (const k of elements) add(flat, "Res " + k, 6 * count);
          applied.push(name + " · " + kind + " × " + count + " per jewel");
        } else limits.push("Grand Spectrum · Choose jewel and socketed count.");
      }
      for (const l of (s.itemExtras[item.id] ?? "").split("\n"))
        read(l, -1, name);
      const isWeapon = !!base.attack_time;
      for (const [index, [raw, group]] of rows.entries()) {
        if (group && variant !== group) {
          inactive.push(name + " · " + group + " · " + raw);
          continue;
        }
        let line = rolledLine(raw, item.id, index, s.gearRolls);
        if (
          item.type === "Quiver" &&
          widow &&
          /^(?:Adds \d+ to \d+ .* Damage to Attacks|[+-]\d+%? to (?:maximum |all )?[\w ]+|\d+% increased [\w ]+)$/.test(
            line,
          ) &&
          !line.includes(" per ")
        )
          line = line.replace(/\d+/g, (v) =>
            String(Math.floor(+v * quiverFactor + 1e-8)),
          );
        if (name === "Prism of Belief") {
          if (variant === gemId && gemId) {
            add(flat, "Gem levels", parseInt(line, 10));
            applied.push(name + " · " + line);
          } else
            inactive.push(
              name + " · Select the matching skill under Equipment.",
            );
          continue;
        }
        if (name === "Flesh Crucible" && line.includes("Armour, Evasion")) {
          for (const k of ["Armour", "Evasion Rating", "Energy Shield"])
            more[k] = (more[k] ?? 1) * (1 - parseInt(line, 10) / 100);
          applied.push(name + " · " + line);
          continue;
        }
        if (
          name === "Melting Maelstrom" &&
          line.startsWith("Every 3 seconds")
        ) {
          if (active("Enemy within 3 metres"))
            applied.push(name + " · " + line);
          else inactive.push(name + " · " + line);
          continue;
        }
        if (name === "Spinehail" && line.includes("as Extra Physical Damage")) {
          if (active("Sacrificed a reviving minion"))
            flags.add(
              "Sacrifice minion " + parseInt(line.split("Gain ")[1], 10),
            );
          else inactive.push(name + " · " + line);
          continue;
        }
        const charmRecovery = line.match(
          /^Recover (Life|Mana) equal to (\d+)% of (?:Mana|Life) Flask's Recovery Amount when used$/,
        );
        if (charmRecovery) {
          add(flat, "Charm " + charmRecovery[1], Number(charmRecovery[2]));
          if (
            payload &&
            eventNames[
              s.encounters[set + "/" + (gemId || "basic")]?.event ?? 0
            ] === "CharmUse"
          )
            applied.push(name + " · " + line);
          else inactive.push(name + " · Requires a simulated charm use.");
          continue;
        }
        const charge = line.match(
          /^(?:(Life|Mana) )?Flasks gain ([\d.]+) charges per Second$/i,
        );
        const recovery = line.match(
          /^(\d+)% (increased|more) (Life and Mana|Life|Mana) Recovery from Flasks$/i,
        );
        const potion = line.match(
          /^(\d+)% (increased|reduced|less) (Amount Recovered|Duration|Recovery rate|Charges per use|maximum Charges|Life Recovered)$/i,
        );
        const reloadMod = line.match(
          /^(\d+)% (reduced|increased) (?:Crossbow )?Reload speed$/i,
        );
        if (charge) {
          for (const pool of charge[1] ? [charge[1]] : ["Mana", "Life"])
            add(flat, pool + " refill", +charge[2]);
        } else if (recovery) {
          for (const pool of recovery[3].split(" and ")) {
            if (recovery[2] === "more")
              more[pool + " potion"] =
                (more[pool + " potion"] ?? 1) * (1 + Number(recovery[1]) / 100);
            else add(inc, pool + " potion", Number(recovery[1]));
          }
        } else if (reloadMod)
          add(
            inc,
            "Reload Speed",
            +reloadMod[1] * (reloadMod[2] === "reduced" ? -1 : 1),
          );
        else if (item.type === "Flask" && potion) {
          const pool = base.life_per_use ? "Life" : "Mana";
          const k = pool + " " + potion[3];
          if (potion[2] === "less")
            more[pool + " potion"] = 1 - Number(potion[1]) / 100;
          else add(inc, k, +potion[1] * (potion[2] === "reduced" ? -1 : 1));
        } else if (line === "20% of Flask Recovery applied Instantly")
          add(flat, "instant", 20);
        else if (line === "No Mana Recovery" && name === "Cradle of Blood")
          flags.add("No mana potion");
        else if (
          line === "This Flask cannot be Used but applies its Effect constantly"
        )
          flags.add("Constant mana");
        else if (line === "50% reduced Flask Life Recovery rate")
          add(inc, "Life Recovery rate", -50);
        else if (line === "50% reduced Flask Mana Recovery rate")
          add(inc, "Mana Recovery rate", -50);
        else if (line === "Defend with 200% of Armour during effect")
          flags.add("Double armour defence");
        else if (line === "+100 to Ailment Threshold")
          add(flat, "Ailment Threshold", 100);
        else if (name === "Ingenuity" && line.includes("Equipped Ring"))
          limits.push(
            "Ingenuity · First ring is left, second is right. Numeric bonuses only.",
          );
        else if (name === "The Last Lament" && line.startsWith("Sacrifice 300"))
          flags.add("Sacrifice bolt");
        else if (name === "Rampart Raptor" && line.startsWith("Bolts fired"))
          flags.add("Free bolts");
        else if (
          name === "Redemption" &&
          line.startsWith("Hits with this Weapon")
        )
          flags.add("Zero crit bonus");
        else {
          const def = line.match(
            /^(\d+)% (increased|reduced) ((?:Armour|Evasion(?: Rating)?|Energy Shield)(?:(?:, | and )(?:Armour|Evasion(?: Rating)?|Energy Shield))*)$/i,
          );
          const plus = line.match(
            /^\+(\d+) to (Armour|Evasion Rating|maximum Energy Shield)$/i,
          );
          const weaponMod = line.match(
            /^(\d+)% (increased|reduced) (Attack Speed|Physical Damage|Critical Hit Chance)$/i,
          );
          const added = line.match(
            /^Adds (\d+) to (\d+) (Physical|Cold|Fire|Lightning|Chaos) Damage$/,
          );
          const extraES = line.match(
            /^Gain (\d+)% of maximum (Life|Mana) as Extra maximum Energy Shield$/i,
          );
          const regen = line.match(
            /^([\d.]+) (Life|Mana) Regeneration per second$/,
          );
          const attCrit = line.match(/^\+([\d.]+)% to Critical Hit Chance$/);
          const level = line.match(/^Requires Level (\d+)$/);
          if (line === "35% of Maximum Life Converted to Energy Shield") {
            flags.add("Life to ES");
            applied.push(name + " · " + line);
            continue;
          }
          const reduction = line.match(
            /^Skills have -([\d.]+) seconds to Cooldown$/,
          );
          const costConversion = line.match(
            /^(\d+)% of (Skill|Spell) Mana Costs? Converted to Life Costs?$/,
          );
          const extraCost = line.match(
            /^Skills Gain (\d+)% of Mana Cost as Extra Life Cost$/,
          );
          const refund = line.match(
            /^Gain (\d+) (Life|Mana) per Enemy Hit with Attacks$/,
          );
          const converted = line.match(
            /^100% of (Fire|Cold|Lightning) Damage Converted to (Fire|Cold|Lightning) Damage$/,
          );
          if (
            reduction ||
            costConversion ||
            extraCost ||
            refund ||
            converted ||
            line === "Skill Mana Costs Converted to Life Costs"
          ) {
            if (reduction) add(flat, "Cooldown subtraction", +reduction[1]);
            if (costConversion)
              add(flat, costConversion[2] + " to Life", +costConversion[1]);
            if (extraCost) add(flat, "Extra life cost", +extraCost[1]);
            if (refund) add(flat, refund[2] + " per hit", +refund[1]);
            if (converted) add(flat, converted[1] + " to " + converted[2], 100);
            if (line === "Skill Mana Costs Converted to Life Costs")
              add(flat, "Skill to Life", 100);
            applied.push(name + " · " + line);
            continue;
          }
          const stun = line.match(/^\+(\d+) to Stun Threshold$/);
          const fixedCap = line.match(/^Your Maximum Resistances are (\d+)%$/);
          const plusSkill = line.match(
            /^\+(\d+) to Level of all (?:([A-Za-z]+(?: [A-Za-z]+)*) )?Skills?$/,
          );
          if (
            plusSkill &&
            (!plusSkill[2] ||
              plusSkill[2]
                .split(" ")
                .every((t) =>
                  t === "Elemental"
                    ? elements.some((k) => skillTypes?.includes(k))
                    : skillTypes?.includes(t),
                ))
          )
            add(flat, "Gem levels", +plusSkill[1]);
          else if (
            line === "Onslaught" ||
            line === "Grants Onslaught during effect" ||
            (line === "You gain Onslaught for 4 seconds on Kill" &&
              active("Killed recently"))
          ) {
            if (flags.has("Has Onslaught")) continue;
            flags.add("Has Onslaught");
            add(inc, "Skill Speed", 20);
            add(inc, "Movement Speed", 10);
          } else if (
            name === "Widowhail" &&
            line.includes("bonuses gained from Equipped Quiver")
          )
            limits.push(
              "Widowhail · Amplifies supported numeric quiver bonuses.",
            );
          else if (
            line === "Cold Damage also Contributes to Bleeding Magnitude"
          )
            flags.add("Cold bleed");
          else if (stun) add(flat, "Stun Threshold", +stun[1]);
          else if (fixedCap) flat.fixedCap = +fixedCap[1];
          else if (
            name === "Pillar of the Caged God" &&
            line.includes(" per 10 ")
          )
            flags.add("Pillar");
          else if (level) base.level = +level[1];
          else if (line === "Has no Attribute Requirements")
            base.strength = base.dexterity = base.intelligence = 0;
          else if (line === "Equipment has no Attribute Requirements")
            flags.add("No equipment requirements");
          else if (line === "Can't use other Rings")
            flags.add("Exclusive ring");
          else if (
            [
              "Blood Magic",
              "Resolute Technique",
              "Iron Reflexes",
              "Chaos Inoculation",
              "Mind Over Matter",
              "Eldritch Battery",
              "Zealot's Oath",
              "Avatar of Fire",
              "Withering Disintegration",
            ].includes(line)
          )
            flags.add(line);
          else if (extraES) add(flat, "ES from " + extraES[2], +extraES[1]);
          else if (regen) add(flat, regen[2] + " regen", +regen[1]);
          else if (
            def &&
            [
              "Helmet",
              "Gloves",
              "Body Armour",
              "Boots",
              "Shield",
              "Focii",
            ].includes(item.type)
          ) {
            for (const [k, word] of [
              ["armour", "Armour"],
              ["evasion", "Evasion"],
              ["energy_shield", "Energy Shield"],
            ])
              if (def[3].includes(word))
                add(local, k, +def[1] * (def[2] === "reduced" ? -1 : 1));
          } else if (
            plus &&
            [
              "Helmet",
              "Gloves",
              "Body Armour",
              "Boots",
              "Shield",
              "Focii",
            ].includes(item.type)
          )
            add(
              base,
              plus[2] === "Armour"
                ? "armour"
                : plus[2] === "Evasion Rating"
                  ? "evasion"
                  : "energy_shield",
              +plus[1],
            );
          else if (isWeapon && weaponMod)
            add(
              local,
              weaponMod[3],
              +weaponMod[1] * (weaponMod[2] === "reduced" ? -1 : 1),
            );
          else if (isWeapon && attCrit)
            add(base, "critical_strike_chance", 100 * Number(attCrit[1]));
          else if (isWeapon && added && +added[1] <= +added[2]) {
            if (added[3] === "Physical") {
              add(base, "physical_damage_min", +added[1]);
              add(base, "physical_damage_max", +added[2]);
            } else
              add(
                flat,
                "attacks " + added[3].toLowerCase(),
                (+added[1] + +added[2]) / 2,
              );
          } else if (
            name === "The Three Dragons" &&
            /^(Fire|Cold) Damage from Hits/.test(line)
          )
            flags.add("Cold replaces Fire");
          else if (
            name === "Rathpith Globe" &&
            line.startsWith("Non-Channelling")
          )
            flags.add("Rathpith");
          else {
            read(line.replace(/Evasion(?= and|$)/, "Evasion Rating"), -1, name);
            continue;
          }
        }
        applied.push(name + " · " + line);
      }
      for (const k of ["armour", "evasion", "energy_shield"])
        if (base[k])
          base[k] = Math.round(
            base[k] * Math.max(0, 1 + (local[k] ?? 0) / 100),
          );
      if (isWeapon) {
        for (const k of ["physical_damage_min", "physical_damage_max"])
          base[k] = Math.round(
            (base[k] ?? 0) *
              Math.max(0, 1 + (local["Physical Damage"] ?? 0) / 100),
          );
        base.attack_time /= Math.max(
          0.01,
          1 + (local["Attack Speed"] ?? 0) / 100,
        );
        base.critical_strike_chance *= Math.max(
          0,
          1 + (local["Critical Hit Chance"] ?? 0) / 100,
        );
      }
      v = base;
    } else if (profiles.includes(item)) {
      const name = item.name,
        rule = uniqueRules[name];
      flags.add(name);
      applied.push(name + " · " + rule.effect);
      const roll = (k: string) => {
        const [lo, hi] = rule.rolls![k],
          n = s.rolls[name + " · " + k];
        return Number.isInteger(n) && n >= lo && n <= hi ? n : lo;
      };
      v = rule.base
        ? data.gear[data.bases[rule.base]]
        : { level: rule.level ?? 0 };
      if (name === "Kaom's Heart") add(flat, "Life", 1500);
      if (name === "Astramentis") {
        add(
          flat,
          "Attributes",
          roll("Implicit attributes") + roll("All attributes"),
        );
        skipped.push(name + " · Attack-only physical mitigation");
      }
      if (name === "Hand of Wisdom and Action") {
        add(flat, "Dexterity", roll("Dexterity"));
      }
      if (name === "Call of the Brotherhood") {
        add(flat, "Res Lightning", roll("Lightning res %"));
        skipped.push(name + " · Freeze buildup");
      }
      if (rule.rolls?.Intelligence)
        add(flat, "Intelligence", roll("Intelligence"));
      if (rule.rolls?.["Mana regen %"])
        add(inc, "Mana Regeneration Rate", roll("Mana regen %"));
      if (rule.rolls?.["Chaos res %"])
        add(flat, "Res Chaos", roll("Chaos res %"));
      if (name === "Original Sin") {
        add(flat, "Res Chaos", roll("Implicit chaos res %"));
        conditions.add("Enemy in Presence");
      }
      if (name === "Ming's Heart") {
        add(inc, "Life", -20);
        for (const k of ["Armour", "Energy Shield", "Evasion Rating"])
          add(inc, k, -30);
        add(flat, "Extra chaos", roll("Extra chaos %"));
      }
      if (name === "Blackflame") {
        add(inc, "Ignite Magnitude", roll("Ignite magnitude %"));
        add(inc, "Ignite Duration", -roll("Reduced Ignite duration %"));
      }
    }
    if (amplify)
      [flat, inc].forEach((mods, i) => {
        for (const [k, n] of Object.entries(mods)) {
          if (
            !/^(?:Res |Life$|Mana$|Attributes$|Strength$|Intelligence$|Dexterity$|Spirit$|Accuracy Rating$|Evasion Rating$|Energy Shield$|Armour$|Critical |Attack Speed$|Cast Speed$|.*Damage$|.* regen|.* per hit|Extra chaos$|Ignite )/.test(
              k,
            )
          )
            continue;
          const diff = n - (initialMods[i][k] ?? 0);
          mods[k] =
            (initialMods[i][k] ?? 0) +
            Math.trunc(diff * (1 + amplify) + Math.sign(diff) * 1e-8);
        }
      });
    if (weaponPaste && v?.attack_time) continue;
    if (v) {
      bases.set(item.id, v);
      attributeBonus.set(
        item.id,
        attributes.map(
          (k, i) => (flat[k] ?? 0) + (flat.Attributes ?? 0) - beforeAttr[i],
        ),
      );
    }
    if (!v) {
      skipped.push(item.name + " · No base stats. Add actual modifiers below.");
      continue;
    }
    for (const [key, name] of Object.entries({
      armour: "Armour",
      evasion: "Evasion Rating",
      energy_shield: "Energy Shield",
      block: "Block Chance",
    }))
      if (v[key]) add(flat, name, v[key]);
    if (v.attack_time && v.physical_damage_max) {
      weapon = v;
      weaponType = item.type;
    }
  }
  const f = (name: string) => flat[name] ?? 0;
  const scale = (...names: string[]) =>
    Math.max(0, 1 + names.reduce((sum, k) => sum + (inc[k] ?? 0), 0) / 100) *
    names.reduce((n, k) => n * (more[k] ?? 1), 1);
  const [str, dex, int] = attributes.map((k, i) =>
    Math.max(
      0,
      Math.floor(
        (initial[i] + f(k) + f("Attributes")) * scale(k, "Attributes") + 1e-8,
      ),
    ),
  );
  if (flags.has("Hand of Wisdom and Action")) {
    add(inc, "Attack Speed", Math.floor(dex / 20));
    add(flat, "attacks lightning", 5.5 * Math.floor(int / 20));
  }
  const unmetIds = new Set<string>();
  const needs = gear.flatMap((item) => {
    const g = bases.get(item.id);
    if (!g) return [];
    const available = attributeBonus.has(item.id)
      ? attributes.map((k, i) =>
          Math.floor(
            (initial[i] +
              f(k) +
              f("Attributes") -
              Math.max(0, attributeBonus.get(item.id)?.[i] ?? 0)) *
              scale(k, "Attributes") +
              1e-8,
          ),
        )
      : [str, dex, int];
    const unmet = ["level", "strength", "dexterity", "intelligence"].filter(
      (k, i) =>
        (i === 0 || !flags.has("No equipment requirements")) &&
        g[k] > [s.level, ...available][i],
    );
    if (unmet.length) unmetIds.add(item.id);
    return unmet.length
      ? [item.name + " · " + unmet.map((k) => g[k] + " " + k).join(", ")]
      : [];
  });
  const ci = flags.has("Chaos Inoculation"),
    eb = flags.has("Eldritch Battery"),
    mom = flags.has("Mind Over Matter"),
    iron = flags.has("Iron Reflexes");
  const baseLife = Math.max(0, 16 + 12 * s.level + 2 * str + f("Life"));
  const lifeToShield = flags.has("Life to ES") ? baseLife * 0.35 : 0;
  const life = ci
    ? 1
    : Math.max(1, Math.round((baseLife - lifeToShield) * scale("Life")));
  const mana = flags.has("Blood Magic")
    ? 0
    : Math.max(
        0,
        Math.round(
          (30 +
            4 * s.level +
            2 * int +
            f("Mana") +
            (eb ? f("Energy Shield") : 0)) *
            scale("Mana"),
        ),
      );
  const es = eb
    ? 0
    : Math.max(
        0,
        Math.round(
          (f("Energy Shield") +
            lifeToShield +
            (life * f("ES from Life")) / 100 +
            (mana * f("ES from Mana")) / 100) *
            scale("Energy Shield"),
        ),
      );
  const armour = Math.round(
    Math.max(
      0,
      f("Armour") + (iron ? Math.max(0, 7 + f("Evasion Rating")) : 0),
    ) * scale("Armour"),
  );
  const evasion = iron
    ? 0
    : Math.round(
        Math.max(0, 7 + f("Evasion Rating")) * scale("Evasion Rating"),
      );
  const block = clamp(f("Block Chance") * scale("Block Chance"), 50);
  const pool = life + es + (mom ? mana : 0);
  const defences = damageTypes.map((type) => {
    const chaos = type === "Chaos",
      physical = type === "Physical",
      immune = chaos && ci;
    const cap = flat.fixedCap ?? Math.min(90, 75 + f("Cap " + type)),
      raw = f("Res " + type) - (chaos || physical ? 0 : s.penalty);
    const resistance = physical ? 0 : Math.min(raw, cap);
    const hp = pool - (chaos ? es / 2 : 0);
    const effectiveArmour =
      (flags.has("Double armour defence") ? 2 : 1) *
      (physical
        ? armour
        : chaos
          ? 0
          : (armour * clamp(inc["Elemental Armour"] ?? 0)) / 100);
    const taken = (hit: number) => {
      const n = hit * (1 - resistance / 100);
      return (
        n *
        (1 -
          (effectiveArmour
            ? Math.min(0.9, effectiveArmour / (effectiveArmour + 10 * n))
            : 0))
      );
    };
    let low = 0,
      high = Math.max(1, hp * 110);
    for (let i = 0; i < 42; i++) {
      const mid = (low + high) / 2;
      if (taken(mid) <= hp) low = mid;
      else high = mid;
    }
    return {
      type,
      immune,
      resistance,
      cap,
      raw,
      ehp: (hp * s.hit) / taken(s.hit),
      max: Math.round(low),
      taken: taken(s.hit),
    };
  });
  const override = weaponPaste ? parseWeapon(s.weaponText) : undefined;
  if (override) {
    weapon = {
      attack_time: 1000 / override.speed,
      physical_damage_min: override.damage.Physical ?? 0,
      physical_damage_max: override.damage.Physical ?? 0,
      critical_strike_chance: override.crit * 100,
    };
    weaponType = override.type ?? "";
  }
  const fist = data.unarmed[hero];
  const bare =
    !weapon &&
    !gemId &&
    fist &&
    !gear.some((e) =>
      /Bow|Sword|Wand|Mace|Axe|Dagger|Staff|Sceptre|Spear|Claw/i.test(e.type),
    );
  if (bare)
    weapon = {
      physical_damage_min: fist.min_physical_damage,
      physical_damage_max: fist.max_physical_damage,
      attack_time: fist.attack_time,
      critical_strike_chance: 500,
    };
  const gem = gemId ? data.gems[gemId] : undefined;
  let unavailable = "";
  const groundOnly = gem?.name === "Blood Nova";
  const gemLevel = s.gemLevel + f("Gem levels");
  const level = groundOnly ? undefined : gem?.levels[gemLevel];
  const own = gem?.builtIn?.[gemLevel];
  if (own) {
    weaponType = "";
    weapon = {
      physical_damage_min: own.Physical ?? 0,
      physical_damage_max: own.Physical ?? 0,
      critical_strike_chance: gem.crit,
      attack_time: gem.attackMs ?? 0,
    };
    limits.push(
      gem.name +
        " · Uses its own damage and attack time. Check costs under Timing & resources.",
    );
  }
  if (gem?.bleed) add(flat, "Bleeding chance", gem.bleed);
  if (gem?.poison) add(flat, "Poison chance", gem.poison);
  const dot = data.dots[gemId],
    native = dot?.levels[gemLevel];
  const attack = !groundOnly && (gem?.attack ?? !dot);
  if (groundOnly)
    skipped.push(
      "Blood Nova · Only Blood Ground is counted. Flask hit and Corrupted Blood excluded.",
    );
  const cutter = dot?.name === "Worldcutter";
  const perUseOnly = !!(
    cutter ||
    (own && !gem?.attackMs) ||
    skillTypes?.includes("Triggered")
  );
  if (perUseOnly)
    limits.push("Single hit only · Channel or trigger frequency unknown.");
  if (cutter) {
    conditions.add("Blood Stance");
    skipped.push("Worldcutter · Channel time and Sandstorm excluded.");
  }
  if (gemId && !level)
    unavailable = native ? "" : "No supported component at this gem level.";
  else if (attack && !own && s.weaponText.trim() && !override)
    unavailable =
      "Invalid weapon. Include attack speed, critical chance and named damage ranges. Replace combined Elemental Damage with individual types.";
  else if (attack && !weapon)
    unavailable = "Choose a weapon base under Build → Equipment.";
  else if (data.cycles[gemId]?.clip && flags.has("Redemption"))
    unavailable = "Redemption cannot fire ammunition.";
  else if (cutter && !/sword/i.test(weaponType))
    unavailable = "Worldcutter requires a sword.";
  else if (attack && gem?.types.includes("Bow") && weaponType !== "Bow")
    unavailable = "This attack requires a bow.";
  else if (
    attack &&
    (gem?.types.includes("Crossbow") || data.cycles[gemId]?.clip) &&
    weaponType !== "Crossbow"
  )
    unavailable = "This attack requires a crossbow.";
  else if (
    attack &&
    gem?.types.includes("Melee") &&
    /^(Cross)?bow$/i.test(weaponType)
  )
    unavailable = "Choose a melee weapon for this attack.";
  const tags = skillTypes ?? [
    "Attack",
    /bow/i.test(weaponType) ? "Projectile" : weaponType || bare ? "Melee" : "",
  ];
  const rathpith =
    flags.has("Rathpith") &&
    !tags.includes("Channelling") &&
    !tags.includes("Channel");
  if (rathpith && !attack) {
    add(inc, "Spell Damage", 7 * Math.floor(life / 100));
    add(inc, "Critical Hit Chance", Math.floor(life / 100));
  }
  if (flags.has("Pillar") && attack && !own) {
    add(inc, "Attack Speed", Math.floor(dex / 10));
    add(inc, "Attack Damage", 10 * Math.floor(str / 10));
    add(inc, "Area of Effect", Math.floor(int / 10));
  }
  const keys = [
    attack ? "Attack Damage" : "Spell Damage",
    ...["Projectile", "Melee", "Area"]
      .filter((t) => tags.includes(t))
      .map((t) => t + " Damage"),
  ];
  if (attack && tags.includes("Area")) keys.push("Attack Area Damage");
  if (attack && weaponType === "Bow") keys.push("Bow Damage");
  const base: Values = {};
  if (typeof level === "object")
    for (const [type, [lo, hi]] of Object.entries(level))
      base[type] = (lo + hi) / 2;
  else if (weapon) {
    const phys =
      ((((weapon.physical_damage_min ?? 0) + weapon.physical_damage_max) / 2) *
        (level ?? 100)) /
      100;
    base.Physical = phys + (f("attacks physical") * (level ?? 100)) / 100;
    const convert = base.Physical;
    for (const [k, n] of Object.entries(gem?.conversion ?? {})) {
      base[k] = (convert * n) / 100;
      base.Physical -= base[k];
    }
  }
  for (const type of damageTypes.filter((k) => !attack || k !== "Physical"))
    add(
      base,
      type,
      (f((attack ? "attacks " : "spells ") + type.toLowerCase()) +
        (attack
          ? own
            ? (own[type] ?? 0)
            : (override?.damage[type] ?? 0)
          : 0)) *
        (typeof level === "number" ? level / 100 : 1),
    );
  // Non-skill conversions share a single stage. Never chain one ring into another.
  const covenant =
    flags.has("Blackflame Covenant") && !attack && tags.includes("Fire");
  const original = flags.has("Original Sin");
  const avatar = flags.has("Avatar of Fire"),
    disintegrate = flags.has("Withering Disintegration");
  if (disintegrate)
    limits.push(
      "Withering Disintegration · No damage over time. Withered affects chaos hits.",
    );
  if (avatar) limits.push("Avatar of Fire · Only fire damage can be dealt.");
  const mayDeal = (type: string) =>
    !flags.has("No " + type) && (!avatar || type === "Fire");
  const before = { ...base };
  for (const k of damageTypes) {
    const conversions: Values = {};
    for (const t of elements)
      if (f(k + " to " + t)) add(conversions, t, f(k + " to " + t));
    if (original && elements.includes(k)) add(conversions, "Chaos", 100);
    if (k === "Fire" && covenant) add(conversions, "Chaos", 100);
    if (k === "Lightning" && flags.has("Call of the Brotherhood"))
      add(conversions, "Cold", 100);
    if (k !== "Fire" && avatar) add(conversions, "Fire", 75);
    const total = Object.values(conversions).reduce((sum, n) => sum + n, 0);
    for (const [target, n] of Object.entries(conversions)) {
      const amount = ((before[k] ?? 0) * n) / Math.max(100, total);
      add(base, k, -amount);
      add(base, target, amount);
    }
  }
  for (const flag of flags)
    if (
      flag.startsWith("Sacrifice minion ") &&
      attack &&
      weaponType === "Bow"
    ) {
      gains.push({ to: "Physical", percent: Number(flag.split(" ")[2]) });
      applied.push("Spinehail · Extra physical damage");
    }
  for (const gain of gains) {
    if (gain.source && gain.source !== (attack ? "Attacks" : "Spells"))
      continue;
    const total = Object.entries(before).reduce(
      (sum, [type, v]) =>
        !gain.from ||
        gain.from === type ||
        (gain.from === "Elemental" && elements.includes(type))
          ? sum + v
          : sum,
      0,
    );
    add(base, gain.to, (total * gain.percent) / 100);
  }
  if (f("Extra chaos"))
    add(
      base,
      "Chaos",
      (Object.values(before).reduce((a, b) => a + b, 0) * f("Extra chaos")) /
        100,
    );
  const enemyRes = (k: string) =>
    k === "Physical" ||
    (k === "Chaos" && original && active("Enemy in Presence"))
      ? 0
      : k === "Chaos" && s.separateChaos
        ? s.chaosRes
        : s.enemy;
  const stageFactor = cutter ? 1 + 1.5 * (s.stages - 1) : 1;
  const shock = active("Shocked enemy") ? s.shock : 0;
  const withered = s.wither * 5 * scale("Withered Magnitude");
  const dotTaken = (k: string) =>
    (1 - enemyRes(k) / 100) * (1 + (shock + withered) / 100);
  const speed =
    (scale("Skill Speed", attack ? "Attack Speed" : "Cast Speed") *
      1000 *
      (1 + (gem?.speedLevels?.[gemLevel] ?? gem?.speedMod ?? 0) / 100)) /
    (attack ? gem?.attackMs || weapon?.attack_time || 1000 : gem?.cast || 1000);
  const crit =
    flags.has("No Crit") || flags.has("Resolute Technique")
      ? 0
      : clamp(
          (((attack ? weapon?.critical_strike_chance : gem?.crit) ?? 0) / 100 +
            f("Critical Hit Chance")) *
            scale("Critical Hit Chance"),
        );
  const critBonus =
    attack && flags.has("Zero crit bonus")
      ? 0
      : Math.max(0, 1 + f("Critical Damage Bonus") / 100) *
        scale(
          "Critical Damage Bonus",
          ...(attack ? [] : ["Critical Spell Damage Bonus"]),
        );
  const pre: Values = {};
  const breakdown = damageTypes.map((type) => {
    const elemental = elements.includes(type);
    const res = enemyRes(type),
      resist = res > 0 ? Math.max(0, res - (penetrate[type] ?? 0)) : res;
    pre[type] =
      unavailable || (!level && gemId) || !mayDeal(type)
        ? 0
        : stageFactor *
          (base[type] ?? 0) *
          scale(
            "Damage",
            "Hit Damage",
            ...(!attack
              ? ["Spell Hit Damage", "Spell " + type + " Damage"]
              : []),
            ...(attack && elemental ? ["Elemental Attack Damage"] : []),
            ...(attack && tags.includes("Melee") && type === "Physical"
              ? ["Melee Physical Damage"]
              : []),
            ...keys,
            type + " Damage",
            ...(elemental ? ["Elemental Damage"] : []),
          );
    const dmg =
      pre[type] *
      (1 - resist / 100) *
      (1 +
        (shock +
          (type === "Physical" && active("Enemy armour fully broken")
            ? 25
            : 0) +
          ((type === "Fire" && flags.has("Blackflame")) ||
          (type === "Chaos" && disintegrate)
            ? withered
            : 0)) /
          100);
    return { type, dmg };
  });
  const hit =
    breakdown.reduce((n, d) => n + d.dmg, 0) * (1 + (crit / 100) * critBonus);
  const dps = perUseOnly ? 0 : hit * speed * (attack ? s.chance / 100 : 1);
  const dotRows: {
    name: string;
    type: string;
    rate: number;
    duration: number;
    stacks: number;
  }[] = [];
  if (
    native &&
    !disintegrate &&
    mayDeal(dot.type) &&
    (!cutter || active("Blood Stance")) &&
    (!attack || !unavailable)
  ) {
    const [value, time, extra] = native;
    if (extra) conditions.add("Enemy has Decay");
    const duration = time * scale("Skill Effect Duration");
    const rate =
      time > 0 && !duration
        ? 0
        : (value + (extra && active("Enemy has Decay") ? extra : 0)) *
          scale(
            "Damage",
            "Damage over Time",
            dot.type + " Damage",
            dot.type + " Damage over Time",
            ...dot.keys,
            ...(dot.keys.includes("Spell Damage")
              ? ["Spell " + dot.type + " Damage"]
              : []),
            ...(elements.includes(dot.type) ? ["Elemental Damage"] : []),
          ) *
          stageFactor *
          dotTaken(dot.type) *
          (dot.name === "Contagion" ? 1 + s.spreads : 1);
    dotRows.push({
      name: dot.name,
      type: dot.type,
      rate,
      duration,
      stacks: 1,
    });
  }
  const maxPoisons =
    (1 + f("Poison stacks")) *
    (flags.has(
      "Double the number of your Poisons that targets can be affected by at the same time",
    )
      ? 2
      : 1);
  const aggravated =
    active("Enemy moving or aggravated") ||
    flags.has("Bleeding you inflict is Aggravated");
  const ignite =
    (flags.has("Cold replaces Fire") ? 0 : pre.Fire) +
    (covenant ||
    flags.has(
      "Chaos Damage from Hits also Contributes to Flammability and Ignite Magnitudes",
    )
      ? pre.Chaos
      : 0) +
    (flags.has("Cold replaces Fire") ||
    flags.has(
      "Cold Damage from Hits also Contributes to Flammability and Ignite Magnitudes",
    )
      ? pre.Cold
      : 0);
  const ailments = [
    [
      "Ignite",
      flags.has("Blackflame") || covenant ? "Chaos" : "Fire",
      ignite * 0.2,
      5,
    ],
    ["Poison", "Chaos", (pre.Physical + pre.Chaos) * 0.2, 4],
    [
      "Bleeding",
      "Physical",
      (pre.Physical + (flags.has("Cold bleed") ? pre.Cold : 0)) *
        0.3 *
        (aggravated ? 2 : 1),
      flags.has("Base Bleeding Duration is 1 second") ? 1 : 8,
    ],
  ] as const;
  for (const [name, type, value, time] of ailments) {
    if (
      (name === "Ignite" && data.cycles[gemId]?.noIgnite) ||
      !value ||
      disintegrate ||
      flags.has("No " + name) ||
      !mayDeal(type)
    )
      continue;
    if (attack && (!s.chance || !speed)) {
      if (active("Inflict " + name))
        limits.push(name + " · No successful attacks.");
      continue;
    }
    conditions.add("Inflict " + name);
    if (!active("Inflict " + name)) continue;
    const faster =
      1 + ((inc["Damaging faster"] ?? 0) + (inc[name + " faster"] ?? 0)) / 100;
    const duration =
      (time * scale("Ailment Duration", name + " Duration")) / faster;
    const stacks =
      name === "Poison" ? Math.min(s.poisons || maxPoisons, maxPoisons) : 1;
    const rate =
      duration > 0
        ? value *
          (1 + (crit / 100) * critBonus) *
          scale("Ailment Magnitude", name + " Magnitude") *
          faster *
          dotTaken(type) *
          stacks
        : 0;
    dotRows.push({ name, type, rate, duration, stacks });
  }
  const chances: Values = {};
  for (const name of ["Poison", "Bleeding"])
    if (conditions.has("Inflict " + name)) {
      chances[name] = clamp(f(name + " chance"));
      if (
        active("Inflict " + name) &&
        !chances[name] &&
        !s.encounters[set + "/" + (gemId || "basic")]?.[
          name.toLowerCase() as CycleKey
        ]
      )
        limits.push(
          name +
            " assumed · No application chance found in counted modifiers. Check your skill or gear.",
        );
    }
  const lifeRegen =
    (f("Life regen") + (life * f("Life regen%")) / 100) *
    scale("Life Regeneration Rate");
  const manaRegen =
    (f("Mana regen") + mana * (0.04 + f("Mana regen%") / 100)) *
    scale("Mana Regeneration Rate") *
    (mom ? 0.5 : 1);
  const meta = data.cycles[gemId],
    cost = meta?.costs[gemLevel] ?? {};
  const encounterId = set + "/" + (gemId || "basic");
  const overrides = s.encounters[encounterId] ?? {};
  const manaFactor =
    (costMultiplier * (eb ? 2 : 1) * scale("Cost", "Mana Cost")) /
    Math.max(0.01, scale("Cost Efficiency", "Mana Cost Efficiency"));
  const manaCost = Math.floor((cost.Mana ?? 0) * manaFactor + 1e-8);
  const lifeCost = Math.floor(
    ((cost.Life ?? 0) * costMultiplier * scale("Cost", "Life Cost")) /
      Math.max(0.01, scale("Cost Efficiency")),
  );
  const blood = flags.has("Blood Magic");
  const lifeShare = blood
    ? 1
    : clamp(f("Skill to Life") + (attack ? 0 : f("Spell to Life"))) / 100;
  const extraShare = f("Extra life cost") / 100;
  const drain = ((cost.ManaPerMinute ?? 0) * manaFactor) / 60;
  const timing = meta?.timing?.[gemLevel] ?? meta;
  const cooldownBase = Math.max(
    0,
    Math.max(timing?.cooldown ?? 0, f("Forced cooldown")) -
      f("Cooldown subtraction"),
  );
  const capacity =
    ((timing?.charges || 1) + f("Additional uses")) *
    (flags.has("Double uses") ? 2 : 1);
  const potion = (pool: "Life" | "Mana") => {
    const base = flaskBases[pool];
    const lifePool = pool === "Life";
    const amount =
      (base?.[lifePool ? "life_per_use" : "mana_per_use"] ??
        (lifePool ? 920 : 310)) *
      scale(pool + " potion", pool + " Amount Recovered");
    const time =
      (((base?.duration ?? 30) / 10) * scale(pool + " Duration")) /
      Math.max(0.01, scale(pool + " Recovery rate"));
    return {
      amount,
      time,
      max: Math.floor(
        (base?.charges_max ?? 75) * scale(pool + " maximum Charges"),
      ),
      use: Math.max(
        1,
        Math.ceil(
          (base?.charges_per_use ?? 10) * scale(pool + " Charges per use"),
        ),
      ),
    };
  };
  const mpFlask = potion("Mana"),
    hpFlask = potion("Life");
  const constant = flags.has("Constant mana");
  if (meta?.clip && weapon?.attack_time && !override) {
    const original = gear.find((e) => bases.get(e.id) === weapon);
    const base = original && data.equipment[original.id]?.stats?.attack_time;
    if (base) add(inc, "Local reload", 100 * (base / weapon.attack_time - 1));
  }
  const clip = meta?.clip?.[gemLevel] ?? meta?.clip?.[1] ?? 1;
  if (meta?.clip) {
    if (f("Save bolt"))
      limits.push("Ammo conservation uses the average saving across shots.");
    if (flags.has("Manual bolts"))
      limits.push(
        "Automatic reload disabled. First clip only, no dodges simulated.",
      );
    if (!weapon?.reload)
      limits.push(
        "Reload base unavailable · Set actual reload time. Default 0.8s before speed modifiers.",
      );
    if (skillTypes?.includes("Merging"))
      limits.push(
        "Merging projectiles · Use one combined hit and adjust its damage for fragments landing together.",
      );
    if (gem?.name === "Plasma Blast")
      limits.push("Set seconds per use including charge time.");
    limits.push(
      "Ammunition · Primary impact only. Secondary explosions and Heat are not automatic.",
    );
  }
  if (s.triggerSpells[encounterId] && !payload && !preview)
    limits.push("Select an available triggerable spell in your build.");
  const cycleValues: Record<CycleKey, number> = {
    first: 100,
    second: 100,
    third: 100,
    later: 100,
    clip: clip + (weapon?.extraBolt ?? 0) + f("Bolts"),
    reload:
      (weapon?.reload ?? 0.8) /
      Math.max(
        0.01,
        scale("Attack Speed", "Skill Speed") *
          scale("Reload Speed") *
          scale("Local reload"),
      ),
    witherGain: 0,
    witherTime: 2,
    event: 0,
    units: 1,
    frequency: 1,
    energy: 0,
    threshold: Math.max(1, Math.round((payload?.cast ?? 1) * 100)),
    criticalOnly: 1,
    procCooldown: 0,
    drink: 0,
    heal: 0,
    flaskGain: f("Mana refill"),
    lifeGain: f("Life refill"),
    lifeFlask: hpFlask.max,
    potionMP: mpFlask.amount,
    potionHP: hpFlask.amount,
    manaTime: mpFlask.time,
    lifeTime: hpFlask.time,
    manaUse: mpFlask.use,
    lifeUse: hpFlask.use,
    spacing: 0,
    delay: (meta?.fuse ?? 0) * scale("Detonation Time"),
    armour: 0,
    seconds: 10,
    hits: 1 + (meta?.repeats ?? 0),
    cooldown: cooldownBase / Math.max(0.01, scale("Cooldown Recovery Rate")),
    interval:
      speed > 0
        ? gem || !gemId
          ? 1 / speed
          : (meta?.cast || 1) / scale("Cast Speed", "Skill Speed")
        : 0,
    mana: manaCost - Math.floor(lifeShare * manaCost),
    life:
      lifeCost +
      Math.floor(lifeShare * manaCost) +
      Math.floor(extraShare * manaCost) +
      (rathpith && !attack ? Math.floor(life * 0.06) : 0),
    manaRecovery: manaRegen,
    lifeRecovery: lifeRegen,
    ignite: 0,
    poison: chances.Poison ?? 0,
    bleeding: chances.Bleeding ?? 0,
    ward: 0,
    flask: meta?.flask && !flaskBases.Mana ? 0 : mpFlask.max,
  };
  for (const key of Object.keys(encounterFields) as CycleKey[]) {
    const value = overrides[key],
      [, min, max] = encounterFields[key];
    if (
      typeof value === "number" &&
      Number.isFinite(value) &&
      value >= min &&
      value <= max &&
      (!wholeField(key) || Number.isInteger(value))
    )
      cycleValues[key] = value;
  }
  if (cycleValues.event && overrides.energy === undefined) {
    const rate =
      data.triggerRates?.[eventNames[cycleValues.event]]?.[s.gemLevel];
    if (rate == null && payload)
      limits.push("Energy unavailable at this level. Enter energy per event.");
    cycleValues.energy =
      (rate ?? 0) * (cycleValues.event === 1 ? 1 : cycleValues.units);
  }
  if (constant) {
    cycleValues.manaRecovery += cycleValues.potionMP / cycleValues.manaTime;
    cycleValues.drink = 0;
  }
  if (flags.has("No mana potion")) cycleValues.drink = 0;
  if (flags.has("Opportunity")) cycleValues.heal = 0;
  if (
    meta?.perProjectile &&
    cycleValues.cooldown &&
    cycleValues.hits > capacity
  ) {
    cycleValues.hits = capacity;
    limits.push("Grenade hits capped by available cooldown uses.");
  }
  const phys = pre.Physical;
  const broken = active("Enemy armour fully broken");
  const loss = (n: number) =>
    n *
    (1 - armourFactor(broken ? 0 : cycleValues.armour, n)) *
    (1 + shock / 100);
  const expectedHit = Math.max(
    0,
    hit -
      (1 - crit / 100) * loss(phys) -
      (crit / 100) * loss(phys * (1 + critBonus)),
  );
  if (meta && !meta.costs[gemLevel] && !perUseOnly)
    limits.push(
      "Cost unavailable for this level · Set costs under Timing & resources if needed.",
    );
  if (broken && cycleValues.armour)
    limits.push(
      "Fully broken armour · Enemy armour ignored, +25% physical damage taken from hits.",
    );
  const perStack = (5 * scale("Withered Magnitude")) / (100 + shock + withered);
  const witherHit =
    breakdown
      .filter(
        (b) =>
          (b.type === "Fire" && flags.has("Blackflame")) ||
          (b.type === "Chaos" && disintegrate),
      )
      .reduce((n, b) => n + b.dmg, 0) *
    (1 + (crit / 100) * critBonus);
  const scaledHit = (weight: number, stacks: number) =>
    Math.max(
      0,
      (hit + witherHit * perStack * stacks) * weight -
        (1 - crit / 100) * loss(phys * weight) -
        (crit / 100) * loss(phys * weight * (1 + critBonus)),
    );
  if (!gem && gemId) {
    cycleValues.witherGain = 0;
    cycleValues.first = 100;
  }
  const encounter = simulate(
    cycleValues,
    meta,
    {
      capacity,
      charmMana: (f("Charm Mana") * cycleValues.potionHP) / 100,
      charmLife: (f("Charm Life") * cycleValues.potionMP) / 100,
      raptor: flags.has("Free bolts"),
      manual: flags.has("Manual bolts"),
      saveBolt: clamp(f("Save bolt")) / 100,
      persistentMP:
        flags.has("Melting Maelstrom") || flags.has("Uhtred's Chalice"),
      persistentHP: flags.has("Blood of the Warrior"),
      maelstrom:
        flags.has("Melting Maelstrom") &&
        active("Enemy within 3 metres") &&
        mayDeal("Chaos")
          ? (1 - enemyRes("Chaos") / 100) * (1 + shock / 100)
          : 0,
      lament: flags.has("Sacrifice bolt"),
      instant: clamp(f("instant")) / 100,
      maxManaCharges: mpFlask.max,
      maxLifeCharges: hpFlask.max,
      wither: s.wither,
      dotPerStack: perStack,
      mana,
      life,
      ward: cost.Ward ?? 0,
      drain: drain * (1 - lifeShare),
      lifeDrain: drain * (lifeShare + extraShare),
      manaGain: attack ? f("Mana per hit") : 0,
      lifeGain: attack ? f("Life per hit") : 0,
    },
    scaledHit,
    payload,
    crit / 100,
    critBonus,
    attack ? s.chance / 100 : 1,
    dotRows,
    !preview &&
      !unavailable &&
      cycleValues.interval > 0 &&
      (!perUseOnly || cycleValues.interval === overrides.interval),
  );
  const dotDps = dotRows.reduce((total, d) => total + d.rate, 0);
  return {
    encounter,
    constant,
    canDrink: !constant && !flags.has("No mana potion"),
    canHeal: !flags.has("Opportunity"),
    gemLevel,
    encounterId,
    expectedHit,
    skillBase: !!own,
    perUseOnly,
    chances,
    limits,
    unmetIds,
    dotRows,
    dotDps,
    profiles,
    conditions: [...conditions],
    inactive,
    maxPoisons,
    hasHit: !unavailable && (!gemId || !!level),
    supports,
    override,
    bare,
    accuracy: Math.round(
      Math.max(0, 6 * (s.level - 1 + dex) + f("Accuracy Rating")) *
        scale("Accuracy Rating") *
        (flags.has("Resolute Technique") ? 2 : 1),
    ),
    recharge: flags.has("Zealot\x27s Oath")
      ? 0
      : es * 0.125 * scale("Energy Shield Recharge Rate"),
    str,
    dex,
    int,
    life,
    mana,
    es,
    armour,
    evasion,
    block,
    pool,
    defences,
    choices,
    needs,
    applied,
    skipped,
    inc,
    more,
    gemId,
    picked,
    gear,
    unavailable,
    hit,
    dps,
    crit,
    speed,
    breakdown,
    attack,
    spirit: flags.has("Kaom's Heart")
      ? 0
      : Math.round(Math.max(0, f("Spirit")) * scale("Spirit")),
    deflection: (evasion * (inc["Deflection from Evasion"] ?? 0)) / 100,
    stun:
      (life + f("Stun Threshold") + (es * (inc["ES to Stun"] ?? 0)) / 100) *
      scale("Stun Threshold"),
    ailment:
      (life * 0.5 + f("Ailment Threshold")) *
      scale("Elemental Ailment Threshold"),
    lifeRegen:
      (f("Life regen") + (life * f("Life regen%")) / 100) *
      scale("Life Regeneration Rate"),
    manaRegen:
      (f("Mana regen") + mana * (0.04 + f("Mana regen%") / 100)) *
      scale("Mana Regeneration Rate") *
      (mom ? 0.5 : 1),
  };
}
