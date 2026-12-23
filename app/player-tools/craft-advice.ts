import materials from "../../data/player-materials.json" with { type: "json" };
import { analyse } from "./engine.mjs";
import { weapon } from "./checks.mjs";
import type { ToolData } from "./context.mjs";
import {
  clipboardIssue,
  craftingBases,
  incompleteRolls,
  modifierLines,
} from "./plan";

type Material = {
  name: string;
  kind: string;
  effects?: Record<string, string | undefined>;
  orb?: string;
  side?: string;
};
const rows: Material[] = materials.rows;
const keywords = [
  ["life", /\blife\b|生命/i],
  ["mana", /\bmana\b|魔力/i],
  ["energy shield", /energy shield|\bes\b|能量护盾/i],
  ["resistance", /resist|抗性/i],
  ["fire", /fire|火焰/i],
  ["cold", /cold|冰霜/i],
  ["lightning", /lightning|闪电/i],
  ["chaos", /chaos|混沌/i],
  ["movement speed", /movement speed|移速/i],
  ["attack speed", /attack speed|攻速/i],
  ["physical", /physical|物理/i],
  ["critical", /crit|暴击/i],
] as const;

type CraftFacts = {
  stop?: string;
  free?: { prefix: number; suffix: number };
  weapons?: NonNullable<ReturnType<typeof weapon>>[];
  [key: string]: unknown;
};
export function craftAdvice(
  text: string,
  data: ToolData,
  snapshot: string,
): CraftFacts | undefined {
  const parts = text
    .split(/(?=^[ \t]*Rarity:)/im)
    .filter((s) => /^[ \t]*Rarity:/im.test(s));
  if (!parts.length) return;
  if (parts.length === 2) {
    const weapons = parts.map((s) => weapon(s));
    if (weapons.every((w) => w !== null))
      return {
        weapons,
        scope:
          "Displayed weapon DPS only. Excludes skills and character bonuses.",
      };
  }
  const stop = (reason: string) => ({ stop: reason, odds: "unknown" });
  const problem = clipboardIssue(text);
  if (problem) return stop(problem);
  const item = analyse(text, craftingBases(data.bases), data.pools, data.mods);
  if (!item?.base)
    return stop("Confirm the exact base with complete English item text.");
  const { base, rarity, level, flags, free, affixes } = item;
  const pool = data.pools[base.pool].map((i) => data.mods[i]);
  if (
    flags.length ||
    !pool.length ||
    !["Normal", "Magic", "Rare"].includes(rarity) ||
    /flask$/i.test(base.type) ||
    !Number.isInteger(level) ||
    level < 1 ||
    level > 100
  )
    return stop(
      "This item state or base is outside ordinary crafting rules. Do not spend currency yet.",
    );
  const blank = rarity === "Normal";
  if (
    !blank &&
    (!free ||
      affixes.some((a) => !a.group) ||
      incompleteRolls(item, pool, modifierLines(text)))
  )
    return stop(
      "Confirm all modifier lines and groups with Ctrl + Alt + C before spending currency.",
    );
  const occupied = affixes.flatMap((a) => a.group?.split(", ") ?? []);
  if (new Set(occupied).size !== occupied.length)
    return stop("Conflicting modifier groups. Check the full item text.");
  const question =
    text.split(/^[ \t]*(?:Item Class|Rarity):/im)[0] +
    " " +
    text
      .split(/\r?\n/)
      .filter((l) => /[?？]/.test(l))
      .join(" ");
  const terms = keywords
    .filter(([, pattern]) => pattern.test(question.replace(/Chaos Orb/gi, "")))
    .map(([key]) => key);
  const matches = (line: string) =>
    terms.every((word) => line.toLowerCase().includes(word));
  const side = /\bprefix(?:es)?\b|前缀/i.test(question)
    ? "prefix"
    : /\bsuffix(?:es)?\b|后缀/i.test(question)
      ? "suffix"
      : undefined;
  const target = pool.filter(
    (m) => (!side || m.side === side) && matches(m.text),
  );
  const within = target.filter((m) => m.level <= level);
  const unlocked = within.filter(
    (m) => !m.group.split(", ").some((g) => occupied.includes(g)),
  );
  const upgrade = rarity === "Magic" && !unlocked.some((m) => free?.[m.side]);
  const allowed = unlocked.filter((m) => blank || upgrade || free?.[m.side]);
  const orb = blank
    ? "Orb of Transmutation"
    : rarity === "Rare"
      ? "Exalted Orb"
      : upgrade
        ? "Regal Orb"
        : "Orb of Augmentation";
  const sides = new Set(allowed.map((m) => m.side));
  const advice = !target.length
    ? "No matching ordinary modifier confirmed."
    : !within.length
      ? "Below the required item level."
      : !unlocked.length
        ? "Modifier group occupied."
        : !allowed.length
          ? "No open slot on the required side."
          : "One random addition. Recheck the result before the next step.";
  const options = [];
  if (/\bOrb of Alchemy\b/i.test(question))
    options.push(
      rarity === "Rare"
        ? { unavailable: "Orb of Alchemy", requires: "Normal or magic" }
        : {
            cost: ["Orb of Alchemy"],
            result: "Rare with four random modifiers. Existing rolls are lost.",
          },
    );
  if (/\bChaos Orb\b/i.test(question))
    options.push(
      rarity !== "Rare"
        ? { unavailable: "Chaos Orb", requires: "Rare" }
        : {
            cost: ["Chaos Orb"],
            result:
              "Removes a random modifier before adding a random one. This can lose a wanted roll.",
          },
    );
  if (/\bFracturing Orb\b/i.test(question))
    options.push(
      rarity !== "Rare" || affixes.length < 4
        ? {
            unavailable: "Fracturing Orb",
            requires:
              "Unfractured rare with at least four fracturable modifiers",
          }
        : {
            cost: ["Fracturing Orb"],
            condition:
              "Confirm at least four fracturable modifiers. Locks one at random.",
          },
    );
  if (allowed.length) options.push({ cost: [orb], result: advice });
  if (snapshot === materials.id) {
    const slot =
      /^(Body Armour|Helmet|Boots|Gloves|TowerShield|CrestShield|Targe|Buckler|Focus)$/.test(
        base.type,
      )
        ? "armour"
        : /^(Staff|Wand)$/.test(base.type)
          ? base.type.toLowerCase()
          : /Sword|Axe|Mace|^(Bow|Crossbow|Warstaff|Spear|Claw|Dagger|Flail)$/.test(
                base.type,
              )
            ? "weapon"
            : "";
    const named = rows
      .filter((r) => text.toLowerCase().includes(r.name.toLowerCase()))
      .sort((a, b) => b.name.length - a.name.length);
    for (const r of rows) {
      const explicit = named.some(
        (n) =>
          n === r && !named.some((o) => o !== r && o.name.endsWith(r.name)),
      );
      if (r.kind === "omen") {
        if (
          r.orb === orb &&
          sides.has(r.side as "prefix" | "suffix") &&
          (side || explicit || sides.size === 1)
        )
          options.push({
            cost: [r.name, orb],
            result:
              "Restricts the addition to a " +
              r.side +
              ", not a particular roll.",
          });
        else if (explicit)
          options.push({
            unavailable: r.name,
            requires: r.orb + " with an eligible " + r.side,
          });
        continue;
      }
      const rune = r.kind === "rune";
      const effect = r.effects?.[rune ? slot : base.type];
      if (
        !explicit &&
        (!terms.length ||
          !effect ||
          !matches(effect) ||
          (rune && !/rune|socket|符文|插槽/i.test(question)))
      )
        continue;
      if (
        !effect ||
        (!rune && rarity !== (r.kind === "upgrade" ? "Magic" : "Rare"))
      ) {
        if (explicit)
          options.push({
            unavailable: r.name,
            reason: "Wrong base type or rarity.",
          });
        continue;
      }
      if (!explicit && !unlocked.length && !rune) continue;
      options.push({
        cost: [r.name],
        effect,
        condition: rune
          ? "Requires a compatible free socket. Does not use an affix slot."
          : r.kind === "replace"
            ? "Removes a random modifier first. Risk of losing a wanted roll."
            : "Upgrades magic to rare. Check group conflicts and material restrictions before use.",
      });
    }
  }
  const displayed = weapon(text);
  return {
    base: base.name,
    rarity,
    level,
    free: blank ? undefined : (free ?? undefined),
    occupied,
    target: terms,
    side,
    advice,
    candidates: allowed
      .sort((a, b) => b.level - a.level)
      .slice(0, 5)
      .map((m) => ({
        effect: m.text,
        minimumItemLevel: m.level,
        side: m.side,
      })),
    options: options.slice(0, 8),
    odds: "Unknown. Eligibility flags are not probabilities. Costs are per attempt.",
    weapons: displayed ? [displayed] : undefined,
  };
}
