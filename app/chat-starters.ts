import type { Entry } from "./db";
import type { Guide } from "./build-rules";

export type Starters = {
  title: string;
  questions: [string, string, string, string];
};
function prompts(title: string, ...questions: Starters["questions"]): Starters {
  return { title, questions };
}
const openings: Record<string, string> = {
  Witch:
    "Should I level my Witch with minions or chaos spells if I have no gear saved?",
  Ranger:
    "Should I start my Ranger with Lightning Arrow or Ice Shot? What changes against bosses?",
  Duelist:
    "How can I keep my Duelist dealing damage when a boss forces me to move?",
  Shadow:
    "How should I level a Shadow with traps, and when is poison worth investing in?",
  Warrior:
    "How do I time my Warrior's slams without getting hit during the wind-up?",
  Sorceress:
    "How can I keep my Sorceress casting against bosses without running out of mana?",
  Huntress:
    "How should I alternate spear throws and melee attacks on a Huntress?",
  Mercenary:
    "Which crossbow skills work well together on a Mercenary while levelling?",
  Monk: "How do I keep a quarterstaff Monk alive in melee during Act 1?",
  Druid:
    "What should I prioritise on a Druid who switches between spells and shapeshifting?",
};
export function classQuestions(entry: Entry, guides: Guide[]): Starters {
  const n = entry.name,
    branches = entry.asc?.map((x) => x.name) ?? [];
  const lead = guides.find((g) => g.stages[0]?.stage === "Act 1")?.stages[0]
    ?.skills[0];
  return prompts(
    n + " · Choosing a build",
    openings[n] ?? "Which " + n + " skills work well in Act 1 with basic gear?",
    "Which early defensive passives should I take on my " + n + "?",
    lead
      ? "Which supports should I try first with " + lead + " on my " + n + "?"
      : "Which weapon stats matter most for my " + n + " in Act 1?",
    branches.length > 1
      ? "How do " +
          branches.slice(0, -1).join(", ") +
          " and " +
          branches.at(-1) +
          " compare for boss fights?"
      : "How can I improve my " + n + " against bosses?",
  );
}
export function buildQuestions(
  title: string,
  stage: string,
  skills: string[],
  previous?: Guide["stages"][number],
): Starters {
  const skill = skills[0] || title,
    added = previous && skills.find((x) => !previous.skills.includes(x));
  const when =
    stage === "campaign"
      ? "during the campaign"
      : /endgame/i.test(stage)
        ? "in the endgame"
        : "in " + stage;
  const first =
    stage === "Act 1"
      ? "How do I get " +
        title +
        " started in Act 1 before I have all the gems?"
      : /maps/i.test(stage)
        ? "What should I upgrade on " + title + " to survive my first maps?"
        : added
          ? "How should I work " +
            added +
            " into my " +
            title +
            " rotation " +
            when +
            "?"
          : "What should I upgrade first for " +
            title +
            " " +
            when +
            " on a tight budget?";
  return prompts(
    title + " · " + stage,
    first,
    "Which supports help " + skill + " against bosses " + when + "?",
    "Which gear stats give " + skill + " the biggest boost " + when + "?",
    "How can I improve my defences on " +
      title +
      " " +
      when +
      " without losing too much damage?",
  );
}
export function campaignQuestions(act?: number): Starters {
  const area = act ? "Act " + act : "the campaign";
  return prompts(
    act ? area + " · Quest route" : "Campaign rewards",
    "Which permanent bonuses can I miss in " + area + "?",
    "Which optional bosses in " + area + " are worth a detour?",
    "How can I check which rewards I've already claimed in " + area + "?",
    act
      ? "Which quests do I need to finish before leaving " + area + "?"
      : "Where can I pick up permanent Spirit bonuses?",
  );
}
export function entryQuestions(
  n: string,
  kind: string,
  type = "",
  path = "",
  unique = false,
): Starters {
  const ask = (...qs: Starters["questions"]) => prompts(n, ...qs);
  if (kind === "bosses")
    return ask(
      type === "campaign"
        ? "Where do I find " +
            n +
            ", and how can I beat this boss while levelling?"
        : "How do I beat " + n + ", and which attacks should I dodge first?",
      "Which defences should I prioritise against " + n + "?",
      "When is it safe to deal damage during the " + n + " fight?",
      type === "campaign"
        ? "Is " + n + " optional, and what do I get for defeating this boss?"
        : "How do I unlock " + n + ", and which drops depend on difficulty?",
    );
  if (kind === "skill-gems")
    return ask(
      "Which supports work best with " + n + " for clearing and for bosses?",
      "How do I use " + n + " in a rotation?",
      "What can stop " + n + " from working?",
      "Which weapon stats scale " + n + "?",
    );
  if (kind === "support-gems")
    return ask(
      "Which skills can I link to " + n + ", and what restrictions apply?",
      "How can I check if " + n + " is active?",
      "What trade-offs does " + n + " have?",
      "When should I replace " + n + " for boss fights?",
    );
  if (kind === "modifiers")
    return ask(
      "Which bases can roll " + n + ", and what item level do they need?",
      "Which modifiers conflict with " + n + "?",
      "How can I craft " + n + " on a suitable base?",
      "Which builds benefit from " + n + "?",
    );
  if (path.endsWith("/essences") || /essence/i.test(n))
    return ask(
      "Which base should I use " + n + " on, and what can I craft next?",
      "What does " + n + " guarantee?",
      "Can " + n + " overwrite an existing modifier?",
      "When should I save " + n + " for later?",
    );
  if (path.endsWith("/omens") || /omen/i.test(type))
    return ask(
      "What triggers " + n + ", and how do I avoid wasting it?",
      "How do I prepare an item for " + n + "?",
      "Which other Omens conflict with " + n + "?",
      "When is " + n + " worth using?",
    );
  if (path.endsWith("/augments") || /rune|soul core/i.test(n))
    return ask(
      "Which equipment can take " +
        n +
        ", and how does its effect change by slot?",
      "How can I replace " + n + "?",
      "Which builds benefit from " + n + "?",
      "What should I use instead of " + n + " on a budget?",
    );
  if (kind === "currency")
    return ask(
      "When should I use " + n + ", and when should I save it?",
      "Which items can I use " + n + " on?",
      "What can I lose by using " + n + "?",
      "How can I get " + n + " without trading?",
    );
  return ask(
    unique
      ? "Which builds are worth using " +
          n +
          " for, and what are the alternatives?"
      : "What should I look for on " + n + " before spending currency on it?",
    "Which stats matter most on " + n + "?",
    "How can I get " + n + " without trading?",
    "When should I replace " + n + "?",
  );
}
export function pageQuestions(path: string) {
  path = path.split(/[?#]/)[0].replace(/\/+$/, "");
  const section = path.split("/").at(-1);
  if (path === "/database/bosses/campaign")
    return prompts("Campaign bosses","Which campaign bosses grant permanent bonuses?","How do I find a missed optional boss?","Which resistances should I check before a boss fight?","How can I improve single-target damage while levelling?");
  if (path === "/database/bosses/endgame" || path === "/endgame")
    return prompts("Endgame bosses","How do I unlock my first pinnacle encounter?","Which boss keys should I save?","How can I prepare for a new boss without wasting attempts?","How do I check which drops require higher difficulty?");
  if (path === "/database/bosses")
    return prompts("Bosses","Which bosses should I fight for permanent upgrades?","How do I prepare for a boss that keeps killing me?","How do boss-specific drops work?","Which bosses need keys to enter?");
  if (section === "modifiers")
    return prompts("Item modifiers","How do I find the minimum item level for a modifier?","How can I tell whether two modifiers conflict?","How do I count open prefixes and suffixes?","How do I check which bases can roll a modifier?");
  if (path === "/campaign") return campaignQuestions();
  if (path === "/guides")
    return prompts(
      "Campaign and endgame",
      "Which campaign rewards should I collect before starting maps?",
      "How do I prepare for my first map?",
      "How do I keep finding Waystones?",
      "Which optional bosses give permanent upgrades?",
    );
  if (path === "/skill-tree")
    return prompts(
      "Passive tree",
      "How should I plan my first passive points?",
      "When should I take a keystone?",
      "How do weapon set points work?",
      "How can I fix a passive route that leaves me too fragile?",
    );
  if (path === "/updates")
    return prompts(
      "Patch notes",
      "What changed in the latest Path of Exile 2 patch?",
      "Which skills changed in the latest patch?",
      "How did the latest patch affect mapping?",
      "What changed for crafting in the latest patch?",
    );
  if (path === "/market")
    return prompts(
      "Market",
      "How do I compare recent trades with listings?",
      "How do I spot an unreliable price?",
      "How does league choice affect prices?",
      "Why might a currency trade not fill?",
    );
  if (path === "/tools/anoint-calculator")
    return prompts(
      "Anointing",
      "How do I choose a notable for my amulet?",
      "Which materials do I need to anoint an amulet?",
      "How do I compare anoint costs?",
      "Can I replace an existing anoint?",
    );
  if (path === "/tools/item-analyzer")
    return prompts(
      "Item upgrades",
      "How do I tell if an item is worth crafting on?",
      "How do I compare two weapons?",
      "Which modifiers can I still add?",
      "How can I check the item level?",
    );
  if (path === "/tools")
    return prompts(
      "Gear and crafting",
      "How do I compare two weapons for my build?",
      "Is it cheaper to craft or buy an upgrade?",
      "How do I choose an anoint?",
      "How should I value my crafting materials?",
    );
  if (section === "currency")
    return prompts(
      "Currency",
      "Which currency should I save for endgame crafting?",
      "When should I use an Exalted Orb on a rare item?",
      "How do I compare trade rates before exchanging currency?",
      "What can go wrong when I use a Chaos Orb?",
    );
  if (section === "essences")
    return prompts(
      "Essences",
      "How do I pick an essence for the modifier I want?",
      "How do essence tiers change what I can craft?",
      "Which bases should I keep for essence crafting?",
      "What should I check before using a Perfect Essence?",
    );
  if (section === "omens")
    return prompts(
      "Omens",
      "How do I tell when an Omen will trigger?",
      "Which Omens help protect a good modifier?",
      "How do I avoid consuming the wrong Omen?",
      "Can I use more than one Omen on a craft?",
    );
  if (section === "augments")
    return prompts(
      "Runes and augments",
      "How do I choose between a Rune and a Soul Core?",
      "Which sockets should I use to cover missing resistances?",
      "How does the same Rune differ on a weapon and armour?",
      "What happens when I replace a socketed augment?",
    );
  if (section === "support-gems")
    return prompts(
      "Support gems",
      "Why is a support gem greyed out for my skill?",
      "Which restrictions should I check before cutting a support?",
      "How do supports change mana costs?",
      "When should I swap supports for a boss fight?",
    );
  if (section === "skill-gems")
    return prompts(
      "Skill gems",
      "How do I choose my main damage skill for the campaign?",
      "Which skills work well together on a budget?",
      "When should I level a skill gem?",
      "What should I check if a skill stops working after a weapon swap?",
    );
  if (path.startsWith("/database")) {
    const names: Record<string, string> = {
      items: "equipment",
      "unique-items": "unique items",
    };
    const n = names[section ?? ""] ?? "gear and gems";
    return prompts(
      "Database · " + n,
      "How should I choose " + n + " for my build?",
      "Which " + n + " should I look for early in the campaign?",
      "How can I get " + n + " without trading?",
      "What mistakes should I avoid with " + n + " in early maps?",
    );
  }
}
