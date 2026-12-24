// Based on the reservation order in Path of Building PoE2, CalcDefence.lua.
// A curse contributes to one aura. Reviving minions pay separately for each copy.
export type ReservationInput = {
  base: number;
  count?: number;
  unit?: string;
  linked?: number;
  efficiency?: number;
  lessHalf?: boolean;
  dialla?: boolean;
  communion?: boolean;
  heightened?: boolean;
  hulking?: boolean;
  forge?: "base" | "legacy";
};
export function reservation({
  base,
  count = 1,
  unit = "skill",
  linked = 0,
  efficiency = 0,
  lessHalf = false,
  dialla = false,
  communion = false,
  heightened = false,
  hulking = false,
  forge,
}: ReservationInput) {
  const copies = unit === "minion" ? count : 1;
  const flat = forge ? 0 : base * (unit === "curse" ? count : 1);
  const supports = forge === "legacy" ? 0 : linked;
  const percent =
    (dialla ? 90 : 100) * (heightened ? 140 : hulking ? 130 : 100);
  const scaled = (value: number) =>
    (value * percent) / (100 * (100 + efficiency) * (lessHalf ? 2 : 1));
  const each = communion ? 0 : Math.round(scaled(flat + supports));
  const life = communion ? Math.round(scaled(flat + supports) * 66) / 100 : 0;
  return {
    each,
    life,
    total: each * copies,
    add: communion ? 0 : each - Math.round(scaled(flat)),
  };
}

type QualityLine = { text: string; rates: number[]; efficiency: number };
export function qualityEffect(lines: QualityLine[], amount: number) {
  const scale = (rate: number) => Math.trunc((rate * amount) / 1000);
  return {
    efficiency: scale(Math.max(0, ...lines.map((l) => l.efficiency))),
    effects: lines.map((l) =>
      l.text.replace(/\{(\d+):(-?\d+)\}/g, (_, i, d) =>
        String(scale(l.rates[Number(i)]) / Number(d)),
      ),
    ),
  };
}

// Measurements already include the character's modifiers. Excess is lost on trigger.
export function triggerCycle(
  max: number,
  gain: number,
  frequency: number,
  stored: number,
) {
  if (
    ![max, gain, frequency, stored].every(Number.isFinite) ||
    max <= 0 ||
    gain <= 0 ||
    frequency <= 0 ||
    stored < 0 ||
    stored >= max
  )
    return null;
  // The planner accepts thousandths. Compare integer units at exact thresholds.
  const units = (value: number) => Math.round(value * 1000);
  if (!units(gain) || units(max) <= units(stored)) return null;
  const first = Math.ceil((units(max) - units(stored)) / units(gain));
  const repeat = Math.ceil(units(max) / units(gain));
  return { first, repeat, seconds: repeat / frequency };
}
export function cycleDescription(
  name: string,
  [a, b]: number[],
  variant: number,
  bonus: number,
) {
  const standard = variant === 0 ? bonus : 0;
  const alternate = variant === 1 ? bonus : 0;
  switch (name) {
    case "wind dancer":
      return (
        a / 1000 +
        " s per stage · " +
        b +
        " stages in " +
        (a * b) / 1000 +
        " s from an empty timer. An enemy hit consumes all stages."
      );
    case "ghost dance":
      return (
        a / 1000 +
        " s per Shroud · " +
        (b + alternate) +
        " Shrouds in " +
        (a * (b + alternate)) / 1000 +
        " s before recovery modifiers. Each hit consumes one."
      );
    case "withering presence":
      return (
        "In Presence · one pulse every " +
        (a + alternate) / 1000 +
        " s · Withered lasts " +
        (b + standard) / 1000 +
        " s. Leaving range stops new pulses."
      );
    case "herald of thunder":
      return (
        "After killing a shocked enemy with a non-Herald attack hit, the next " +
        (a + standard) +
        " attack hits call bolts. No qualifying kill means no refresh."
      );
    case "jagged edge":
      return (
        "Extract Impales to build up to " +
        (a + standard) +
        " shards · " +
        (b + alternate) / 1000 +
        " s duration. A higher cap alone grants no shards."
      );
  }
}

export function reservedSockets(types: string[], unit: string, count: number) {
  if (unit === "curse") return count;
  return types.includes("Meta") ? 1 : 0;
}
type Support = { name: string; family: string; lineage: boolean };
export function conflict(gem: Support, here: Support[], all: Support[]) {
  if (here.some((other) => other.family === gem.family)) return "Same category";
  if (gem.lineage && all.some((other) => other.name === gem.name))
    return "Already socketed";
  return "";
}
