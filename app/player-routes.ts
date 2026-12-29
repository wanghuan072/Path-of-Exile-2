type Guide = {
  title: string;
  rows: [heading: string, body: string, label: string, href: string][];
};
const rewards = "/campaign/rewards",
  bosses = "/database/bosses",
  arrow = "/builds/guides/lightning-arrow-deadeye",
  spin = "/builds/guides/cyclone-duelist-endgame";
const guides: Record<string, Guide> = {
  "/database/skill-gems": {
    title: "From a skill to a build",
    rows: [
      [
        "How do I use Tempest Bell?",
        "Check how the Monk builds charges between packs and how the sequence changes when there are no extra enemies in the arena.",
        "Whirling Martial Artist",
        "/builds/guides/whirling-martial-artist",
      ],
      [
        "When does Spark need a new setup?",
        "Compare the supports and equipment for the initial swap with the later Comet setup before you spend currency.",
        "Spark Comet Stormweaver",
        "/builds/guides/spark-stormweaver-endgame",
      ],
      [
        "Ready to add a support?",
        "Match the action the support modifies to the skill you use. A projectile hit and a secondary effect can behave differently even when they share one skill button.",
        "Read support restrictions",
        "/database/support-gems",
      ],
    ],
  },
  "/database/support-gems": {
    title: "Support choices in practice",
    rows: [
      [
        "How does a shorter fuse change the timing?",
        "Compare the opening for Explosive Spear with the moment you can safely close in for a finishing strike.",
        "Spear Spirit Walker",
        "/builds/guides/spear-spirit-walker",
      ],
      [
        "Why do my traps feel slow between packs?",
        "Check the cooldown support in the endgame setup and compare it with how often you actually place traps.",
        "Trap Shadow Infiltrator",
        "/builds/guides/trap-shadow-infiltrator-endgame",
      ],
    ],
  },
  [bosses]: {
    title: "PoE 2 boss questions",
    rows: [
      [
        "Where can I find a campaign boss?",
        "Search by area if you missed the name during the fight. In Act 1, Clearfell leads you to Beira of the Rotten Pack. For the King in the Mists, head to Freythorn.",
        "Find a boss by act",
        bosses + "/campaign",
      ],
      [
        "Which optional bosses give permanent rewards?",
        "Start with the permanent rewards filter. The Crowbell in the Hunting Grounds and Candlemass in Ogham Manor are two early detours worth checking. Match the reward against your character before backtracking.",
        "Check permanent bonuses by act",
        rewards,
      ],
      [
        "How do I unlock an endgame boss?",
        "Pick the encounter first. Check its entry requirement and the name of the key before you buy fragments. If you want a particular unique, confirm the drop is listed for that fight.",
        "Check endgame keys and drops",
        bosses + "/endgame",
      ],
      [
        "Why did a boss fight change after a patch?",
        "Check the hotfix date as well as the patch number. The Act 6 finale, for example, gained flask charges between phases in a 1.0.0c hotfix. Older videos may show a different fight.",
        "Read the encounter changes",
        "/updates",
      ],
    ],
  },
  [arrow]: {
    title: "Lightning Arrow Deadeye questions",
    rows: [
      [
        "Why does Lightning Arrow clear packs but struggle against one boss?",
        "Give the beams a target. Place Lightning Rod close to where the boss will stop, then fire Lightning Arrow at the boss. When the boss moves out of the cluster, lay fresh rods during the next opening.",
        "Check Lightning Rod and Lightning Arrow",
        "/database/skill-gems?q=Lightning+Rod",
      ],
      [
        "Which bow should I upgrade first?",
        "The Act 1 setup uses a Warden Bow. Keep the same quiver and supports while testing a replacement. Compare damage per hit and attack speed, then check whether you can sustain a full burst between dodges.",
        "Compare bow bases",
        "/database/items?slot=Bow",
      ],
      [
        "Is this Ranger build a good fit for me?",
        "Try the two-skill rhythm in Act 1. If you enjoy placing rods and repositioning between volleys, keep going. If you prefer aiming at the front of a pack to hit enemies behind it, try Ice Shot with the same bow.",
        "Compare Ice Shot Deadeye",
        "/builds/ice-shot-deadeye",
      ],
    ],
  },
  [spin]: {
    title: "Troubleshooting Cyclone in maps",
    rows: [
      [
        "Why does Cyclone stop mid-fight?",
        "Watch your mana while channelling in a safe stretch of the map. If it empties, test the most recent support change first. If the skill is unavailable immediately after a weapon swap, check both swords and the gem requirements.",
        "Review support costs",
        "/database/support-gems",
      ],
      [
        "Why am I taking more hits after switching swords?",
        "Run the same map tier with the old setup. Check what changed on your character sheet, then try shorter passes along the edge of the pack. On chilled ground, allow extra time to move out of a slam.",
        "Check Cyclone hotfixes",
        "/updates",
      ],
      [
        "When should I stop attacking a boss?",
        "Pick a safe exit before you start a pass. If you keep ending up inside a ground effect, shorten the pass and save Engage for the next opening. Practise the sequence before spending another entry key.",
        "Look up the encounter",
        bosses,
      ],
    ],
  },
  "/updates": {
    title: "What to retest after a patch",
    rows: [
      [
        "1.0.1 · Trap placement",
        "The base active trap limit rose from five to seven. Test how many you can place before the boss becomes targetable, then check whether the extra setup time costs you an attack window.",
        "Review the endgame trap setup",
        "/builds/guides/trap-shadow-infiltrator-endgame",
      ],
      [
        "1.0.1 · Crossbow mana",
        "Fragmentation Rounds and Ice Shards had different cost reductions. Check each skill separately before dropping mana recovery from your gear.",
        "Look up crossbow skills",
        "/database/skill-gems?q=Crossbow",
      ],
      [
        "1.0.0c · Chilled ground",
        "Cyclone now respects chilled ground. If your old route through a pack leaves you in a telegraphed attack, try a shorter pass on clear ground before changing your weapon.",
        "Revisit Cyclone in maps",
        spin,
      ],
    ],
  },
  "/guides/poe-2-campaign-permanent-rewards": {
    title: "Checking a second character",
    rows: [
      [
        "Which rewards are still missing?",
        "Start at the last waypoint you remember and work back through the act. Check the reward on this character before repeating the encounter.",
        "Open the act-by-act reward list",
        rewards,
      ],
    ],
  },
  "/campaign/rewards": {
    title: "Tracking down a missing reward",
    rows: [
      [
        "Finished the act but missed a bonus?",
        "Check the optional encounters first. In Act 3, Mighty Silverfist is in the Jungle Ruins while Ignagduk is in the Azak Bog. Check both areas before replaying the main quest.",
        "Find optional campaign bosses",
        bosses + "/campaign",
      ],
      [
        "Planning around passive points?",
        "Count only the rewards this character has collected. Set the planner budget to match, then see which branch you can reach before the next reward.",
        "Plan your next passive points",
        "/skill-tree",
      ],
    ],
  },
  "/database/bosses/campaign": {
    title: "Before leaving an act",
    rows: [
      [
        "Which fights are worth a detour?",
        "A cleared route to the next act can still leave optional bonuses behind. Compare the area names above with the rewards you have collected.",
        "Review permanent rewards",
        rewards,
      ],
    ],
  },
  "/database/bosses/endgame": {
    title: "Before using a key",
    rows: [
      [
        "Can your build handle a single target?",
        "Try your boss rotation on a map boss without relying on nearby monsters for kills. Watch your flask charges and mana through the fight.",
        "Check boss-related hotfixes",
        "/updates",
      ],
    ],
  },
  "/builds/ice-shot-deadeye": {
    title: "Another way to play a bow Ranger",
    rows: [
      [
        "Prefer setting up damage before a boss moves?",
        "Keep your bow and test Lightning Rod near the boss. Follow with Lightning Arrow and compare the time you spend placing rods with the time you spend lining up Ice Shot.",
        "Try Lightning Arrow Deadeye",
        arrow,
      ],
    ],
  },
  "/classes/duelist": {
    title: "Taking a Duelist into maps",
    rows: [
      [
        "Ready to switch weapons?",
        "Start with the single-sword setup and compare its requirements with the two-sword stage before buying a second weapon.",
        "Check Cyclone upgrades",
        spin,
      ],
    ],
  },
  "/classes/ranger": {
    title: "Before buying a new bow",
    rows: [
      [
        "Struggling with a campaign boss?",
        "Check for missed permanent bonuses first. A detour to an optional encounter may give you the points you need to reach your next passive.",
        "Find missed campaign rewards",
        rewards,
      ],
    ],
  },
};
const lookups: Record<string, Guide["rows"][number]> = {
  items: [
    "Choosing a crafting base?",
    "Check the base requirements before buying. Then select that base in the modifier list and enter the item level to see which affixes are available.",
    "Check eligible modifiers",
    "/database/modifiers",
  ],
  "unique-items": [
    "Hunting for a specific drop?",
    "Check the encounter and its entry cost before buying a key. A listed drop is a possibility, not a guarantee.",
    "Check boss drops",
    bosses,
  ],
  currency: [
    "About to spend currency on a weapon?",
    "Check the target rarity and the wording of the currency effect. If you need one particular roll, verify that the base and item level allow it first.",
    "Look up affix requirements",
    "/database/modifiers",
  ],
  essences: [
    "Which base should take the essence?",
    "Compare the effect for your equipment class before committing. Keep the base with the requirements your character can already meet.",
    "Compare equipment bases",
    "/database/items",
  ],
};
export function routesFor(path: string): Guide | undefined {
  if (Object.hasOwn(guides, path)) return guides[path];
  const key = path.match(/^\/database\/([a-z-]+)$/)?.[1];
  if (key && Object.hasOwn(lookups, key))
    return { title: "Using this list", rows: [lookups[key]] };
}
