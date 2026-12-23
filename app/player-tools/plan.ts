import type { analyse } from "./engine.mjs";
import type { Base, Mod } from "./context.mjs";
type Item = NonNullable<ReturnType<typeof analyse>>;
type Advice = {
  title: string;
  reason: string;
  orb?: string;
  alternative?: string;
};

// Duplicate database variants may share a name. Only their common crafting pool matters here.
export function craftingBases<T extends Base>(bases: T[]) {
  const variants = new Map<string, T>();
  for (const base of bases) {
    const key = JSON.stringify([base.name, base.type, base.pool]);
    if (!variants.has(key)) variants.set(key, base);
  }
  return [...variants.values()];
}

export function modifierLines(text: string) {
  const rolls: string[][] = [];
  let active: string[] | undefined;
  for (const line of text.split(/\r?\n/).map((l) => l.trim())) {
    if (/^\{.*\b(?:Prefix|Suffix) Modifier\b/i.test(line)) {
      active = [];
      rolls.push(active);
    } else if (
      /^(?:\{|-{4}|Note:|Corrupted|Mirrored|Sanctified|Unidentified|Split|Fractured Item|Desecrated|Bloodforged)/i.test(
        line,
      )
    )
      active = undefined;
    else if (line) active?.push(line);
  }
  return rolls;
}

export function incompleteRolls(item: Item, pool: Mod[], rolls: string[][]) {
  return item.affixes.some((a, i) => {
    if (!a.group) return false;
    const matching = pool.filter(
      (m) => m.name === a.name && m.side === a.side && m.level <= item.level,
    );
    return (
      matching.length > 0 &&
      !matching.some((m) => m.text.split("\n").length === rolls[i]?.length)
    );
  });
}

export function clipboardIssue(text: string) {
  if (text.length > 12000)
    return "The text is too long. Copy one item at a time.";
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  if (
    lines.filter((l) => /^Rarity:/i.test(l)).length > 1 ||
    lines.filter((l) => /^Item Class:/i.test(l)).length > 1
  )
    return "Multiple items detected. Clear the box and copy one item at a time.";
  if (lines.filter((l) => /^Item Level:/i.test(l)).length > 1)
    return "Conflicting item levels. Copy one complete item again.";
  if (!lines.some((l) => /^Rarity: (Magic|Rare|Normal)$/.test(l))) return "";
  if (
    lines.some((l) => /^Rarity: Normal$/.test(l)) &&
    lines.some((l) => /\b(prefix|suffix) modifier/i.test(l))
  )
    return "Normal equipment cannot have explicit prefixes or suffixes. Check the copied text.";
  // An unlabelled block can hide a filled slot when ordinary and advanced text are mixed.
  let afterLevel = false,
    header = false;
  const explicit = lines.some((line) =>
    /^\{.*\b(prefix|suffix) modifier/i.test(line),
  );
  for (const line of lines) {
    if (/^Item Level:/.test(line)) {
      afterLevel = true;
      continue;
    }
    if (!afterLevel || !line) continue;
    if (/^-{4,}$/.test(line)) {
      header = false;
      continue;
    }
    if (/^\{/.test(line)) {
      header = true;
    } else if (
      !header &&
      explicit &&
      !/\((?:implicit|rune|enchant|augmented rune)\)$/i.test(line) &&
      /^[+\-\d]|^Adds |^Grants /i.test(line)
    )
      return "A modifier section has no advanced header. Copy the full item with Ctrl + Alt + C.";
  }
  return "";
}

export function nextCraft(
  item: Item,
  target: Mod | undefined,
  {
    blank = false,
    needsGoal = false,
    incomplete = false,
  }: { blank?: boolean; needsGoal?: boolean; incomplete?: boolean } = {},
): Advice {
  if (!item.base)
    return {
      title: "Identify the base first",
      reason:
        "Copy one item with the original English base name. Ambiguous names cannot be checked safely.",
    };
  if (item.flags.length)
    return {
      title: "Hold off on crafting",
      reason:
        item.flags.join(", ") +
        " · This state needs separate rules. No ordinary orb is recommended.",
    };
  if (!["Normal", "Magic", "Rare"].includes(item.rarity))
    return {
      title: "Unsupported rarity",
      reason:
        "Use a normal, magic or rare item. Unique equipment does not use this ordinary modifier pool.",
    };
  if (!Number.isInteger(item.level) || item.level < 1 || item.level > 100)
    return {
      title: "Check item level",
      reason: blank
        ? "Use an item level from 1 to 100."
        : "Copy the complete item including its Item Level line. Character level is different.",
    };
  if (item.base.type.endsWith("Flask"))
    return {
      title: "Unsupported base",
      reason: "Flasks are not covered by this equipment planner.",
    };
  if (!blank && item.rarity === "Normal")
    return {
      title: "Plan on a blank base",
      reason:
        "Check the item level and confirm the base has no existing explicit modifiers before starting.",
    };
  if (!blank && (!item.free || item.affixes.some((a) => !a.group)))
    return { title: "Do not spend currency yet", reason: item.status };
  if (incomplete)
    return {
      title: "Check the modifier lines",
      reason:
        "The copied values do not match the expected number of lines. Copy the full advanced text before spending currency.",
    };
  if (
    item.rarity === "Rare" &&
    item.free?.prefix === 0 &&
    item.free.suffix === 0
  )
    return {
      title: "All rare slots are full",
      reason:
        "No additional prefix or suffix can be added. Keep this item intact or choose another base.",
    };
  if (needsGoal)
    return {
      title: "Choose an upgrade",
      reason:
        "Pick an effect or modifier above to check its tier, conflicts and available slots before spending currency.",
    };
  if (!target)
    return {
      title: "No ordinary modifier found",
      reason:
        "This base has no supported ordinary modifiers. Check the database before spending currency.",
    };
  if (target.level > item.level)
    return {
      title: "Item level too low",
      reason:
        "This tier needs item level " +
        target.level +
        ". Select a lower tier or change the base item.",
    };
  if (blank)
    return {
      title: "Start with a normal base",
      reason:
        "Transmutation adds one random modifier and makes the item magic. Check the result before spending more. Alchemy goes straight to rare with four random modifiers.",
      orb: "Orb of Transmutation",
      alternative: "Orb of Alchemy",
    };
  if (
    item.affixes.some((a) =>
      a.group?.split(", ").some((g) => target.group.split(", ").includes(g)),
    )
  )
    return {
      title: "This modifier group is occupied",
      reason:
        "A related modifier is already present. Another tier from the same group cannot be added. Pick another effect.",
    };
  if (item.rarity === "Magic" && item.free?.[target.side] === 0)
    return {
      title: "Upgrade to rare first",
      reason:
        "The magic " +
        target.side +
        " is full. A Regal Orb keeps existing modifiers and adds a random one while upgrading to rare. Recheck the result.",
      orb: "Regal Orb",
    };
  if (!item.free?.[target.side])
    return {
      title: "No open " + target.side,
      reason:
        "Adding another modifier cannot reach this target. Keep this item intact or start with another base.",
    };
  if (!item.candidates.some((m) => m.id === target.id))
    return {
      title: "Cannot confirm this roll",
      reason:
        "Review the base and modifier restrictions before using currency.",
    };
  if (item.rarity === "Magic")
    return {
      title: "Open magic " + target.side,
      reason:
        "Augmentation adds a random modifier without removing the existing one. Regal also adds one, but upgrades the item to rare.",
      orb: "Orb of Augmentation",
      alternative: "Regal Orb",
    };
  return {
    title: "Open rare " + target.side,
    reason:
      "An Exalted Orb adds one random modifier and keeps the current ones. It may fill a different slot or miss the target.",
    orb: "Exalted Orb",
  };
}
