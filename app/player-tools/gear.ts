import type { Mod } from "./context.mjs";
import type { analyse } from "./engine.mjs";
type Affix = NonNullable<ReturnType<typeof analyse>>["affixes"][number];

export function shape(text: string) {
  return text
    .replace(/\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)|\d+(?:\.\d+)?/g, "#")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}
export function potential(affix: Affix, pool: Mod[], level: number) {
  const family = pool.filter(
    (m) => m.group === affix.group && m.side === affix.side,
  );
  const matches = family.filter(
    (m) => m.name === affix.name && m.level <= level,
  );
  if (matches.length !== 1) return;
  const current = matches[0];
  const tiers = family
    .filter((m) => shape(m.text) === shape(current.text))
    .sort((a, b) => b.level - a.level);
  if (new Set(tiers.map((m) => m.level)).size !== tiers.length) return;
  const best = tiers[0],
    rank = tiers.indexOf(current) + 1;
  return {
    rank,
    total: tiers.length,
    best,
    current,
    canImprove: tiers.some((m) => m.level > current.level && m.level <= level),
  };
}

export function readStats(raw: string) {
  const stats = new Map<string, number>();
  const add = (name: string, n: number) => {
    if (Number.isFinite(n)) stats.set(name, (stats.get(name) || 0) + n);
  };
  const lines = raw.split(/\r?\n/).map((l) => l.trim());
  const start = lines.findIndex((l) => /^Item Level:/.test(l));
  for (const [i, rawLine] of lines.entries()) {
    const line = rawLine
      .replace(
        /\s*\((?:augmented|implicit|enchant|rune|augmented rune|\d+(?:\.\d+)?[-–]\d+(?:\.\d+)?)\)/gi,
        "",
      )
      .trim();
    const defence = line.match(
      /^(Armour|Energy Shield|Evasion Rating|Ward):\s*([\d,]+)$/i,
    );
    if (defence && i < start)
      add(defence[1], Number(defence[2].replaceAll(",", "")));
    if (start < 0 || i <= start) continue;
    const flat = line.match(
      /^([+-]?\d+) to (maximum Life|maximum Mana|Strength|Dexterity|Intelligence|Spirit|Accuracy Rating|all Attributes)$/i,
    );
    if (flat) {
      const names =
        flat[2].toLowerCase() === "all attributes"
          ? ["Strength", "Dexterity", "Intelligence"]
          : [flat[2]];
      for (const name of names) add(name, Number(flat[1]));
    }
    const res = line.match(
      /^([+-]?\d+)% to ((?:Fire|Cold|Lightning|Chaos)(?: and (?:Fire|Cold|Lightning|Chaos))?|all Elemental) Resistance[s]?$/i,
    );
    if (res)
      for (const k of res[2].toLowerCase() === "all elemental"
        ? ["Fire", "Cold", "Lightning"]
        : res[2].split(/ and /i))
        add(k + " resistance (%)", Number(res[1]));
    const speed = line.match(
      /^(\d+)% increased (Movement Speed|Cast Speed|Attack Speed)$/i,
    );
    if (speed) add(speed[2] + " (%)", Number(speed[1]));
  }
  return stats;
}
export type Supply = {
  id: string;
  name: string;
  image?: string;
  kind: string;
  effects?: Record<string, string>;
  orb?: string;
  side?: string;
};
export function runeEffect(type: string, effects: Record<string, string>) {
  const key = type.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  const slot = key === "warstaff" ? "quarterstaff" : key;
  const category =
    /^(boots|body armour|gloves|helmet|targe|buckler|tower shield|crest shield|focus)$/.test(
      slot,
    )
      ? "armour"
      : /^(staff|sceptre|wand)$/.test(slot)
        ? "caster"
        : /^(bow|crossbow|spear|quarterstaff|dagger|claw|flail|(?:one|two) hand (?:sword|mace|axe))$/.test(
              slot,
            )
          ? "weapon"
          : "";
  return (
    effects[slot] ||
    (slot.endsWith(" sword") && effects.sword) ||
    (category && effects[category]) ||
    ""
  );
}
export function materialOptions(
  rows: Supply[],
  type: string,
  rarity: string,
  target: Mod | undefined,
  pool: Mod[],
  occupied: string[],
) {
  return rows.flatMap((row) => {
    if (!target && row.kind !== "rune") return [];
    if (row.kind === "omen" && target) {
      if (
        row.side !== target.side ||
        row.orb !==
          (rarity === "Magic"
            ? "Regal Orb"
            : rarity === "Rare"
              ? "Exalted Orb"
              : "")
      )
        return [];
      return [
        {
          ...row,
          effect: row.orb + " · " + row.side + " only",
          note: "Activate before using the orb. The modifier and tier are still random.",
        },
      ];
    }
    if (!row.effects) return [];
    if (row.kind === "rune") {
      const effect = runeEffect(type, row.effects);
      return effect
        ? [
            {
              ...row,
              effect,
              note: "Requires a compatible socket. Separate from prefix and suffix slots.",
            },
          ]
        : [];
    }
    const effect = row.effects[type];
    if (!effect || row.kind !== (rarity === "Rare" ? "replace" : "upgrade"))
      return [];
    const matches = pool.filter((m) => shape(m.text) === shape(effect));
    if (!matches.length || matches.some((m) => occupied.includes(m.group)))
      return [];
    return [
      {
        ...row,
        effect,
        note:
          row.kind === "replace"
            ? "Risk · Removes a random modifier before adding this effect."
            : (rarity === "Normal"
                ? "First make the base magic and check again. "
                : "") +
              "Upgrades magic to rare. Check the displayed range against your goal.",
      },
    ];
  });
}
