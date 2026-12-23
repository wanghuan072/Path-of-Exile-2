import type { Base, Mod } from "./context.mjs";
export const stats = {
  energy_shield: "Energy shield",
  armour: "Armour",
  evasion: "Evasion",
  ward: "Ward",
  pdps: "Physical DPS",
  level: "Required level",
};
export type Stat = keyof typeof stats;
export const goals: Record<string, RegExp> = {
  Life: /\blife\b/i,
  "Energy Shield": /energy shield/i,
  Damage: /damage/i,
  Critical: /critical/i,
  "Attack Speed": /attack speed/i,
  "Movement Speed": /movement speed/i,
  Mana: /mana/i,
  Minions: /minion/i,
  Defence: /armour|evasion|block|defence|resistance|ward/i,
  Attributes: /strength|dexterity|intelligence|attributes/i,
  Spirit: /\bspirit\b/i,
  Resistances: /resistance/i,
};
export function ranked<T extends Base>(
  bases: T[],
  type: string,
  stat: Stat,
  level: number,
  hybrid: boolean,
) {
  return bases
    .filter(
      (b) =>
        b.type === type &&
        b.level <= level &&
        (stat === "level" || b[stat] > 0) &&
        (!hybrid ||
          [b.armour, b.evasion, b.energy_shield, b.ward].filter(Boolean)
            .length > 1),
    )
    .sort(
      (a, b) =>
        b[stat] - a[stat] ||
        a.level - b.level ||
        a.name.localeCompare(b.name, "en"),
    );
}
export function targets(mods: Mod[], goal: string) {
  const groups = new Map<string, Mod[]>();
  for (const m of mods) {
    if (goals[goal] && !goals[goal].test(m.text)) continue;
    const key = m.side + " " + m.group;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(m);
  }
  return Array.from(groups.values(), (tiers) =>
    tiers.sort((a, b) => b.level - a.level),
  );
}
export function recipeCost(
  names: string[],
  unit: string,
  quote: (a: string, b: string) => { rate: number } | null,
) {
  return names.reduce((sum, n) => sum + (quote(n, unit)?.rate ?? NaN), 0);
}

export function shortage(liquids: string[], stock: Record<string, number>) {
  const remaining = { ...stock };
  return liquids.filter((n) => {
    if (!(remaining[n] > 0)) return true;
    remaining[n]--;
    return false;
  });
}
