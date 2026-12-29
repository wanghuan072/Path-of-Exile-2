import type { Entry } from "./db";

const uses: Record<string, string> = {
  "One Hand Sword":
    "A blade for close combat that leaves your other hand free for a shield or a second weapon.",
  "Two Hand Sword":
    "A two-handed blade for a melee build that commits both hands to its attacks.",
  Spear:
    "Switch between striking up close and throwing your spear from a distance.",
  Focus:
    "Pair this off-hand piece with a one-handed weapon to support your spells.",
  Bow: "A ranged weapon for picking off enemies before they close the gap. Pair it with a quiver to shape your attacks.",
  Crossbow:
    "Load ammunition to switch how you fight, from clearing a crowd to focusing fire on a single target.",
  Quiver:
    "A companion to your bow. Look for effects that complement the arrows you fire most often.",
  Staff:
    "A two-handed choice for spellcasters who prefer to put both hands behind their magic.",
  Wand: "A spellcaster’s weapon that leaves your other hand free for a focus or shield.",
  Sceptre:
    "A natural choice when your build needs Spirit for persistent skills.",
  LifeFlask:
    "Keep it ready for the moments when a hit slips through your defences.",
  ManaFlask:
    "Use it to keep casting or attacking when your mana starts to run low.",
  Ring: "A flexible jewellery slot for covering gaps in your defences or fine-tuning your damage.",
  Belt: "A place to carry charms and round out your character’s defences.",
  Amulet:
    "A piece of jewellery that can help meet the requirements of your skills and equipment.",
  Boots:
    "Footwear that can help you stay mobile when a fight forces you to reposition.",
  Gloves:
    "A slot where offensive bonuses can sit alongside the defences your build needs.",
  Helmet: "Headgear that helps round out your defensive setup.",
  "Body Armour":
    "A foundation for your defences. Choose a base that suits how you want to survive incoming hits.",
};
const swapChecks: Record<string, string> = {
  Headhunter:
    "Compare your defences before the first rare kill, when you have no stolen modifiers.",
  "Kaom's Heart":
    "List every skill that reserves Spirit before you commit to this chest.",
  Astramentis:
    "Try removing it in town and check which gems you can no longer use.",
  "The Adorned":
    "Count the corrupted jewels that match the rarity on your copy before giving up a socket.",
  "Hand of Wisdom and Action":
    "Compare the next 20-point breakpoint for Dexterity with the next one for Intelligence.",
  "Prism of Belief":
    "Check the exact skill name against your main gem before comparing jewel prices.",
  Goldrim:
    "When replacing it, check all three elemental resistances on your character sheet.",
};

export function gearIntro(
  e: Entry,
  base: string | undefined,
  lines: { text: string; qualifier?: string }[],
) {
  const text = lines
    .filter((l) => !l.qualifier)
    .map((l) => l.text)
    .join(" ");
  if (/Death's Chords/i.test(text))
    return "Each volley plays another note in Death’s Chords. As enemies fall, the bow restores life and mana for the next refrain.";
  if (/additional (arrow|projectile)/i.test(text))
    return "Extra projectiles spread your attacks across a wider group of enemies.";
  if (/movement speed/i.test(text) && /increased movement speed/i.test(text))
    return "The extra mobility helps you slip past enemies and make room for your next attack.";
  if (/to all elemental resistances/i.test(text))
    return "A way to shore up your fire, cold and lightning defences together.";
  if (/gain .*life per enemy killed/i.test(text))
    return "Defeating enemies replenishes your life as you move through a pack.";
  if (/increased attack speed/i.test(text))
    return "Faster attacks leave more room to strike between an enemy’s blows.";
  if (/increased cast speed/i.test(text))
    return "Quicker casts make it easier to weave spells between dodges.";
  if (/increased critical hit chance/i.test(text))
    return "A choice for builds that rely on landing critical hits more often.";
  if (e.name === "Crude Bow")
    return "A simple bow for your first steps on the coast. Keep your distance and try out arrow skills before settling on a build.";
  if (e.props.Rarity === "Unique")
    return (
      (base
        ? "A unique take on the " +
          base +
          ". " +
          (uses[e.type] ||
            "Its fixed set of modifiers gives it a different role from a crafted base.")
        : "A unique item with its own set of modifiers.") +
      uniqueNote(e.name, lines)
    );
  return (
    uses[e.type] ||
    "A " +
      e.name +
      " can serve as the starting point for a crafted piece of equipment."
  );
}
function uniqueNote(
  name: string,
  lines: { text: string; qualifier?: string }[],
) {
  if (swapChecks[name]) return " " + swapChecks[name];
  const effect = lines
    .filter((l) => !l.qualifier && !/[#{}]/.test(l.text))
    .at(1)?.text;
  return effect ? " " + effect : "";
}
export function prose(e: Entry) {
  const line = e.body
    .replace(/\r?\n(?=[a-z])/g, " ")
    .split(/\r?\n|Right click this item/i)[0]
    .replace(
      /^While this item is active in your inventory your next /i,
      "Your next ",
    )
    .trim()
    .split(/(?<=\.)\s+/)[0];
  if (
    line &&
    !/[0-9_%{}]|unverified|export|raw stat/i.test(line) &&
    line.length < 250
  )
    return line.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, "$1");
  if (e.kind === "support-gems")
    return "Socket this support into a compatible skill to change how it works.";
  if (e.kind === "skill-gems")
    return "A skill gem you can customise with compatible supports.";
  if (e.type === "SoulCore")
    return "Socket this augment into compatible gear. Its effect depends on the equipment you choose.";
  if (e.type === "Omen" || /omen/i.test(e.name))
    return "An omen that changes what happens when its condition is met.";
  if (/essence/i.test(e.name))
    return "Use this essence to target a particular modifier while crafting.";
  return "Check which equipment this item works with before using it.";
}
