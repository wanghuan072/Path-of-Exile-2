type Guide = {
  title: string;
  rows: [heading: string, body: string, label: string, href: string][];
};
const rewards = "/campaign/rewards",
  bosses = "/database/bosses",
  arrow = "/builds/guides/lightning-arrow-deadeye",
  spin = "/builds/guides/cyclone-duelist-endgame";
const guides: Record<string, Guide> = {
  "/database/modifiers": {
    title: "Before you roll a rare item",
    rows: [
      [
        "Need one more resistance?",
        "Check the open suffixes first. If the item already has the resistance you want, compare its tier with the next available roll before risking another affix.",
        "Check your item",
        "/tools/item-analyzer",
      ],
      [
        "Can you spare a socket?",
        "If changing a suffix would cost you an attribute your gems need, check what a socket can supply on this equipment type instead.",
        "Compare runes and augments",
        "/database/augments",
      ],
    ],
  },
  "/database/essences": {
    title: "Keep the rolls you need",
    rows: [
      [
        "Starting with a fresh base?",
        "Choose the weapon or armour first. Check its requirements and base defences before spending an essence to secure one modifier.",
        "Compare equipment bases",
        "/database/items",
      ],
      [
        "Trying to protect a valuable roll?",
        "Read which crafting action each omen affects. Check the exact currency and whether the roll you want to keep is a prefix or a suffix.",
        "Check omen conditions",
        "/database/omens",
      ],
    ],
  },
  "/skill-tree": {
    title: "Before spending more passive points",
    rows: [
      [
        "Is one notable a long way off your route?",
        "Count the travel points and check which attributes you would lose by skipping them. Look up the notable to see whether you can get it on your amulet.",
        "Look up an anoint recipe",
        "/tools/anoint-calculator",
      ],
      [
        "Planning a first melee character?",
        "Start at the Warrior and trace the path to your first damage cluster. Check the campaign rewards for extra points before cutting a defensive branch.",
        "Explore Warrior builds and skills",
        "/classes/warrior",
      ],
    ],
  },
  "/market": {
    title: "Before exchanging currency",
    rows: [
      [
        "Can the orb change your item?",
        "Check the required rarity and what the orb can replace. Price the material only after checking that the item qualifies.",
        "Check currency effects",
        "/database/currency",
      ],
      [
        "Is the guaranteed effect useful?",
        "Read the line for your equipment type before comparing an essence with a cheaper random roll.",
        "Compare essence effects",
        "/database/essences",
      ],
    ],
  },
  "/classes/warrior": {
    title: "Planning a weapon upgrade",
    rows: [
      [
        "Is a unique mace worth the switch?",
        "Match its attack speed to the opening you have after a dodge. Read any restrictions before giving up the attributes on your current weapon.",
        "Browse unique equipment",
        "/database/unique-items",
      ],
    ],
  },
  "/classes/monk": {
    title: "Before switching to a quarterstaff",
    rows: [
      [
        "Can you use the whole sequence?",
        "Check the requirements for both the attack that sets up Tempest Bell and the skill you use to strike it.",
        "Read skill requirements",
        "/database/skill-gems",
      ],
    ],
  },
  "/classes/sorceress": {
    title: "Comparing spell setups",
    rows: [
      [
        "Would you rather prepare a volley or lay a trap?",
        "If you enjoy building up damage before an enemy arrives, compare Ember Fusillade with a Shadow’s trap sequence.",
        "Explore Shadow skills",
        "/classes/shadow",
      ],
    ],
  },
  "/classes/witch": {
    title: "Choosing what deals damage",
    rows: [
      [
        "Prefer to control the ground yourself?",
        "Compare commanding Snipers with placing plants in the path of a pack. Try each setup in a doorway before choosing how much time to spend directing minions.",
        "Druid planting skills",
        "/classes/druid",
      ],
    ],
  },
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
// One practical comparison per progression path. Keep the link to the class
// itself crawlable even when a planner or a gem search uses query parameters.
const comparisons: Record<string, Guide["rows"][number]> = {
  "poison-shadow-infiltrator": [
    "Prefer a longer attack window?",
    "Try a boss with frequent retreats. If you spend most of the fight running back into dagger range, compare the Monk’s bow opener before investing in a second dagger.",
    "Monk weapon choices",
    "/classes/monk",
  ],
  "trap-shadow-infiltrator-endgame": [
    "What if the boss never holds still?",
    "Compare the delay between laying a trap and triggering it with the travel time of a grenade. Both reward prediction, but only one asks you to manage a crossbow reload.",
    "Mercenary grenade play",
    "/classes/mercenary",
  ],
  "shrapnel-dart-trap-infiltrator": [
    "Can the opening survive a missed detonation?",
    "Try entering a pack with one trap ready and save the rest for the next group. If you prefer fighting while a planted effect grows, look at the Oracle opener.",
    "Druid and Oracle",
    "/classes/druid",
  ],
  "cyclone-duelist": [
    "How much room does a sword need?",
    "Run the same narrow doorway twice. In one pass start Charged Slash outside it. In the other, cross the threshold first. Compare where you finish with a spear user who can step away after attacking.",
    "Huntress spear movement",
    "/classes/huntress",
  ],
  "cyclone-duelist-endgame": [
    "Are both weapons pulling their weight?",
    "Write down the attack speed and physical damage on each sword separately. Compare the weaker hand with an unmodified base before spending on another damage roll.",
    "Browse weapon bases",
    "/database/items",
  ],
  "earthshatter-warbringer": [
    "Can you leave the danger zone in time?",
    "After placing the first set of pillars, count the safe steps you have before the next slam. For a melee approach with shorter commitments, compare the Duelist’s opening attacks.",
    "Duelist combat options",
    "/classes/duelist",
  ],
  "whirling-martial-artist": [
    "Is your bell in reach?",
    "Place the bell beside a stationary target and watch which hits connect. Repeat against a moving rare. If the difference is positioning, compare a melee route that follows its target through the pack.",
    "Duelist and Cyclone",
    "/classes/duelist",
  ],
  "essence-drain-contagion-lich": [
    "Which enemy should you tag first?",
    "Try the weakest monster near the middle of the group, then a tough enemy at its edge. Watch how long it takes for the first kill to start the spread. Compare a caster who can hit several targets straight away.",
    "Sorceress spell choices",
    "/classes/sorceress",
  ],
  "essence-drain-contagion-lich-endgame": [
    "Would another support help the first cast or the damage afterwards?",
    "Read the exact effect on the support. A modifier restricted to hits may change the opening impact without improving the damage you rely on while dodging.",
    "Check support gem wording",
    "/database/support-gems",
  ],
  "grenade-tactician": [
    "When should you start the reload?",
    "Try reloading while the boss is out of range. If you still lose your next opening to the fuse delay, compare a trap setup that lets you choose when to detonate.",
    "Shadow trap setups",
    "/classes/shadow",
  ],
  "lightning-arrow-deadeye": [
    "Should you replace the bow or change your rotation?",
    "Use the same quiver and a stationary target. Compare a short volley with a sustained one. If only the longer sequence stalls, check the resource cost of each skill before paying for a faster bow.",
    "Compare skill costs and requirements",
    "/database/skill-gems",
  ],
  "poisonburst-arrow-acolyte-of-chayula": [
    "Do you need a different bow build?",
    "Compare how often you can place Toxic Growth near a moving boss with how often you can land a direct arrow. If the setup feels too slow, try a Ranger rotation before buying another weapon.",
    "Ranger bow options",
    "/classes/ranger",
  ],
  "plant-oracle-druid": [
    "Which part of the setup needs a better support?",
    "Watch the first enemy to leave your plants. Check whether the support you want applies to the initial cast or the later effect before replacing a gem.",
    "Read active skill effects",
    "/database/skill-gems",
  ],
  "skeletal-sniper-infernalist": [
    "Will a unique leave enough Spirit?",
    "Before buying, remove the piece it would replace in town. Count how many Snipers remain active, then read the new item for restrictions on Spirit or minions.",
    "Check unique item restrictions",
    "/database/unique-items",
  ],
  "spark-stormweaver-endgame": [
    "Is the trigger doing enough work?",
    "Count Comet casts during one boss opening, then repeat without changing position. If you rarely see the trigger, compare the steady damage a Witch can maintain between dodges.",
    "Witch spell options",
    "/classes/witch",
  ],
  "ember-fusillade-stormweaver": [
    "Where can you practise a release?",
    "Choose a familiar campaign fight with a clear pause after an attack. Build a smaller volley during the first pause and a longer one during the next. Keep the one you can release without taking a hit.",
    "Find a campaign encounter",
    "/database/bosses/campaign",
  ],
  "spear-spirit-walker": [
    "When is a second approach worth it?",
    "After the explosion, check whether another close attack fits before the next telegraph. If you prefer to stay at range throughout the delay, compare the Mercenary’s grenade sequence.",
    "Mercenary weapon choices",
    "/classes/mercenary",
  ],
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
};
export function routesFor(path: string): Guide | undefined {
  const build = path.match(/^\/builds\/guides\/([a-z-]+)$/)?.[1];
  const comparison =
    build && Object.hasOwn(comparisons, build) ? comparisons[build] : undefined;
  if (Object.hasOwn(guides, path)) {
    const guide = guides[path];
    return comparison ? { ...guide, rows: [...guide.rows, comparison] } : guide;
  }
  if (comparison) return { title: "Testing the setup", rows: [comparison] };
  const key = path.match(/^\/database\/([a-z-]+)$/)?.[1];
  if (key && Object.hasOwn(lookups, key))
    return { title: "Using this list", rows: [lookups[key]] };
}
