export const builds = [
  "General",
  "Melee",
  "Ranged",
  "Spell",
  "Minion",
  "Damage over time",
];
// Qualitative priorities, not character-specific survival estimates.
const rules: [RegExp, string, string[]?][] = [
  [
    /monsters reflect .*damage/i,
    "Check reflected damage protection for your damage type.",
    builds,
  ],
  [
    /players have no .*regeneration|players have blood magic/i,
    "Verify resource costs and sustain before entering.",
    builds,
  ],
  [
    /players take .*chaos damage per second/i,
    "Check chaos resistance and continuous recovery.",
    builds,
  ],
  [
    /critical damage bonus|unique boss deals .*increased damage|damaging totems|cursed with (vulnerability|punishment)/i,
    "Expect larger incoming hits. Check mitigation and curse protection.",
  ],
  [
    /reduced chance to block|less armour/i,
    "Your physical defences may be weaker.",
    ["Melee"],
  ],
  [
    /monster (fire|cold|lightning|chaos) resistance|monster physical damage reduction|cannot inflict exposure|less projectile damage/i,
    "Check enemy mitigation and your main damage type.",
  ],
  [
    /maximum player resistances|penetrates? .*resistances|elemental weakness|players have .*maximum resistances/i,
    "Check your elemental mitigation before entering.",
    builds,
  ],
  [
    /less recovery rate|cannot regenerate|cannot leech|reduced recovery/i,
    "Your usual healing or sustain may not keep up.",
    builds,
  ],
  [
    /extra chaos|poison on hit/i,
    "Check chaos resistance and poison protection.",
    builds,
  ],
  [
    /additional projectiles|increased area of effect/i,
    "Leave room to avoid overlapping attacks.",
    ["Melee", "Minion"],
  ],
  [
    /attack speed|cast speed|movement speed|temporal chains|chilled ground/i,
    "Less time to dodge. Keep a movement skill ready.",
    ["Melee", "Ranged"],
  ],
  [
    /armoured|evasive|accuracy rating|break armour|stun buildup|bleeding on hit/i,
    "Check accuracy, physical mitigation and bleed protection.",
    ["Melee", "Ranged"],
  ],
  [
    /cooldown recovery|reduced flask charges|mana cost/i,
    "Check whether your rotation relies on cooldowns, mana or flasks.",
    ["Spell"],
  ],
  [
    /ailment threshold|avoid .*ailments|(?:less|reduced) effect of curses/i,
    "Check whether your damage relies on ailments or curses.",
    ["Damage over time"],
  ],
  [
    /increased critical (?:hit|strike)|extra (?:fire|cold|lightning)|increased monster damage|monsters deal .*damage|more monster damage|more effectiveness/i,
    "Expect harder hits. Check your defences.",
    ["Minion", "Melee"],
  ],
  [
    /ignited ground|shocked ground|burning ground/i,
    "Keep moving and avoid patches of dangerous ground.",
    ["Minion"],
  ],
  [
    /monster elemental resistances|monster life|extra maximum energy shield|enfeeble|reduced extra damage from critical/i,
    "Expect slower kills. Check your damage type.",
  ],
  [
    /rare monsters have .*additional modifier|rare monsters have .*more chance|delirious|monster level of area/i,
    "Expect tougher encounters.",
  ],
];
export function scan(text: string, build: string, custom: string) {
  const lines = text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (
    lines.filter((l) => /^Item Class:/i.test(l)).length !== 1 ||
    !lines.some((l) => /^Item Class:\s*Waystones?$/i.test(l)) ||
    lines.filter((l) => /^Rarity:/i.test(l)).length !== 1 ||
    lines.some((l) => /^Unidentified$/i.test(l))
  )
    return null;
  const start = lines.findIndex((l) => /^-{3,}$/.test(l));
  if (start < 0) return null;
  const modifiers = [...new Set(lines.slice(start + 1))].filter(
    (l) =>
      !/^(-{3,}$|\{.*\}$|(?:item level|waystone tier|tier|map tier|monster level|quality|waystone drop chance|item quantity|item rarity|monster pack size):|corrupted$|can be used in|travel to this map|waystones can only)/i.test(
        l,
      ),
  );
  return assess(modifiers, build, custom);
}
export function assess(lines: string[], build: string, custom = "") {
  const keywords = custom
    .toLowerCase()
    .split(/[,，]/)
    .map((s) => s.trim())
    .filter(Boolean);
  return lines
    .map((line) => {
      const term = keywords.find((k) => line.toLowerCase().includes(k));
      if (term)
        return {
          line,
          level: "Avoid",
          reason: "Matches your avoid list: " + term,
        };
      const rule = rules.find(([pattern]) => pattern.test(line));
      if (rule)
        return {
          line,
          level: rule[2]?.includes(build) ? "Avoid" : "Watch",
          reason: rule[1],
        };
      if (
        /^[+]?\d+% (?:more|increased) (?:waystones found in area|rarity of items found in this area|quantity of items found in this area|pack size|magic and rare monsters)$/i.test(
          line,
        )
      )
        return {
          line,
          level: "Bonus",
          reason: "Loot or pack density modifier.",
        };
      return {
        line,
        level: "Unrated",
        reason: "No matching rule. Check this line yourself.",
      };
    })
    .sort(
      (a, b) =>
        ["Avoid", "Watch", "Unrated", "Bonus"].indexOf(a.level) -
        ["Avoid", "Watch", "Unrated", "Bonus"].indexOf(b.level),
    );
}

export const commonMods = [
  "Lower maximum Player Resistances",
  "Monster Damage Penetrates Elemental Resistances",
  "Elemental Weakness",
  "Less Recovery Rate of Life and Energy Shield",
  "Monsters deal Damage as Extra Chaos",
  "Poison on Hit",
  "Additional Projectiles",
  "Increased Area of Effect",
  "Temporal Chains",
  "Increased Attack Speed",
  "Chilled Ground",
  "Monsters Break Armour",
  "Monsters are Evasive",
  "Reduced Flask Charges",
  "Less Cooldown Recovery Rate",
  "Increased Ailment Threshold",
  "Less effect of Curses on Monsters",
  "More Monster Damage",
  "Ignited Ground",
  "More Monster Life",
  "Monster Elemental Resistances",
  "Rare Monsters have an additional Modifier",
];
export function combinations(lines: string[]) {
  const has = (pattern: RegExp) => lines.some((l) => pattern.test(l));
  const notes: string[] = [];
  if (
    has(/maximum player resistances|elemental weakness/i) &&
    has(/penetrates .*resistances|extra (fire|cold|lightning)|ignited ground/i)
  )
    notes.push(
      "Elemental pressure · Lower protection can compound incoming elemental damage. Check resistances and ground effects.",
    );
  if (
    has(/less recovery|reduced flask/i) &&
    has(/poison|bleeding|ignited ground|extra chaos/i)
  )
    notes.push(
      "Sustain risk · Damage over time or extra chaos can outpace recovery. Check chaos resistance and ailment removal.",
    );
  if (
    has(/additional projectiles|area of effect/i) &&
    has(/temporal chains|chilled ground|attack speed/i)
  )
    notes.push(
      "Less room to dodge · Wide attacks and slower reactions can overlap. Keep a movement skill ready.",
    );
  return notes;
}
