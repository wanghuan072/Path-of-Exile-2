import type { Entry } from "./db";

type Chapter = {
  key: string;
  heading: string;
  image?: [string, string];
  text: string;
  checks: [string, string][];
  tip: string;
  link?: [string, string];
};
export type FieldGuide = {
  slug: string;
  label: string;
  name: string;
  cover: string;
  intro: string;
  question: string;
  aliases: string[];
  source: string[];
  chapters: Chapter[];
  faq: [string, string][];
};
export const fieldGuides: FieldGuide[] = [
  {
    slug: "poe-2-campaign-permanent-rewards",
    label: "Campaign",
    name: "PoE 2 Campaign Guide: Permanent Rewards in Acts 1–6",
    cover: "forest",
    aliases: [
      "剧情",
      "永久奖励",
      "开荒",
      "permanent buffs",
      "leveling guide",
      "100 spirit",
      "passive points",
    ],
    intro:
      "Missing Spirit, resistances or passive points? Follow the six acts in order, or jump straight to the reward your character needs. Mark each stop after you claim the bonus.",
    question: "Which campaign rewards should I revisit first for my character?",
    source: [
      "https://poe2db.tw/us/Quest#QuestChoicePassive",
      "https://mobalytics.gg/poe-2/guides/0-5-campaign-checklist-stats-rewards-skillpoints-and-more",
      "https://www.gamesnews.gg/guides/poe-2-leveling-guide-1-0-acts-permanent-buffs-passive-points",
    ],
    chapters: [
      {
        key: "act-1",
        heading: "Act 1 · Make the first detours count",
        image: [
          "campaign-area:1:Freythorn",
          "Freythorn • Finish the ritual encounter here for the first 30 Spirit.",
        ],
        text: "If you have just unlocked a persistent skill and cannot turn it on, make Freythorn your first stop. For a character struggling to survive the end of the act, check Clearfell and Ogham Manor instead. Two separate errands also give passive points. You can finish one without having touched the other.",
        checks: [
          [
            "Clearfell · +10% Cold Resistance",
            "Defeat Beira of the Rotten Pack and use the Head of the Winter Wolf. Check Cold Resistance on the character panel before replacing gear.",
          ],
          [
            "Hunting Grounds · 2 passive points",
            "Hunt down The Crowbell. Collect the book and use it, then open the tree to spend the points.",
          ],
          [
            "Freythorn · +30 Spirit",
            "Complete the rituals and defeat the King in the Mists. Use the Gembloom Skull. Check total Spirit as well as what remains after reservations.",
          ],
          [
            "Ogham Farmlands · 2 passive points",
            "Retrieve Una’s Lute and return it to Una. An instrument still in your inventory means you have a hand-in left.",
          ],
          [
            "Ogham Manor · +20 maximum Life",
            "Look for Candlemass, the Living Rite, while exploring the manor. Defeat him and claim the permanent Life bonus.",
          ],
        ],
        tip: "If you are two points behind a guide, check the lute hand-in and The Crowbell separately. A completed act alone tells you very little about these two stops.",
      },
      {
        key: "act-2",
        heading: "Act 2 · Bring both relics to the altar",
        image: [
          "campaign-area:2:Valley of the Titans",
          "Valley of the Titans • The altar is the destination. Bring one relic from Keth and one from The Bone Pits.",
        ],
        text: "Treat the two halves of Ancient Vows as a single trip. Collect each relic while you are already in its zone. If the altar offers no choice, check which half you are carrying before searching the whole valley again.",
        checks: [
          [
            "Keth · 2 passive points and a relic",
            "Defeat Kabala, Constrictor Queen, for the book. Separately, look for the Kabala Clan Relic in the zone.",
          ],
          [
            "The Bone Pits → Valley of the Titans · Charm choice",
            "Collect the Sun Clan Relic. Place both relics at the altar. Both options add a Charm slot. Choose between 30% increased charges gained and 30% increased effect duration.",
          ],
          [
            "Deshar · 2 passive points",
            "Find the Final Letter and deliver it to Shambrin. Finish the dialogue and use the reward.",
          ],
          [
            "The Spires of Deshar · +10% Lightning Resistance",
            "Interact with the Sisters of Garukhan shrine. This is a separate stop from the letter in Deshar.",
          ],
        ],
        tip: "Do your charms run dry between packs? Consider charges gained. If charges are plentiful but the protection expires during a fight, consider duration.",
      },
      {
        key: "act-3",
        heading: "Act 3 · Finish the resistance trio",
        image: [
          "campaign-area:3:The Azak Bog",
          "The Azak Bog • Ignagduk is the second of the three Spirit stops.",
        ],
        text: "This act has three independent priorities. Get the second Spirit bonus if you need another reservation, find Blackjaw for Fire Resistance, and keep the Sacrificial Heart until you reach its altar. The Venom Crypts reward is a separate choice.",
        checks: [
          [
            "Jungle Ruins · 2 passive points",
            "Defeat Mighty Silverfist and use the book. If you are passing through quickly, check the boss marker before leaving the ruins.",
          ],
          [
            "The Azak Bog · +30 Spirit",
            "Defeat Ignagduk, the Bog Witch, and consume the reward. With Freythorn complete, these two rewards contribute 60 Spirit together.",
          ],
          [
            "Jiquani’s Machinarium · +10% Fire Resistance",
            "Find and defeat Blackjaw, the Remnant. With Beira and the Sisters shrine, you now have a separate +10% bonus to each elemental resistance.",
          ],
          [
            "The Venom Crypts · Pick one benefit",
            "Investigate the Orok poison. Compare 25% increased Stun Threshold, 30% increased Elemental Ailment Threshold and 25% increased Mana Regeneration Rate.",
          ],
          [
            "Aggorat · 2 passive points",
            "Look for the Sacrificial Heart from enemies and offer it at the altar. Finding the heart is only the first half of this objective.",
          ],
        ],
        tip: "For the poison choice, reproduce the problem you want to solve. Watch whether a cast fails because your mana runs out or because a hit interrupts you. Those symptoms point to different rewards.",
      },
      {
        key: "act-4",
        heading: "Act 4 · Choose bonuses around your gear",
        image: [
          "campaign-area:4:Eye of Hinekora",
          "Eye of Hinekora • Check the Silent Hall for the tribute to Navali.",
        ],
        text: "Open your equipment and gem requirements before choosing trial rewards. For example, a character five Dexterity short of a gem requirement may get immediate use from an attribute. A character with room to spare may prefer resistance for the next gear swap.",
        checks: [
          [
            "Journey’s End · 2 passive points",
            "Complete the Dark Mists encounter and defeat Omniphobia, Fear Manifest. Check the encounter objective if the boss has not appeared.",
          ],
          [
            "Eye of Hinekora · 5% increased maximum Mana",
            "Pay respects to Navali in the Silent Hall. This increases the size of your mana pool. It is separate from the regeneration choice in Act 3.",
          ],
          [
            "Halls of the Dead · Trial choices",
            "Compare Ngamahu’s Strength or Fire Resistance, Tasalio’s Intelligence or Cold Resistance and Tawhoa’s Dexterity or Lightning Resistance. Each offers 5 of the attribute or 5% resistance.",
          ],
          [
            "Whakapanu Island · Defence choice",
            "Hunt the Great White One. Compare the general increase to Armour, Evasion and Energy Shield with the alternative that changes elemental protection, Deflection and recharge.",
          ],
          [
            "Solitary Confinement · Flask recovery",
            "Find the Goddess of Justice. Pick 30% increased recovery from Life Flasks or Mana Flasks according to which flask you rely on most.",
          ],
          [
            "Trial of the Ancestors · 2 passive points",
            "Finish the trial and speak with Hinekora to complete the hand-in.",
          ],
        ],
        tip: "Before you switch rings, note which requirements the old ring satisfies. Spending a reward to cover a real shortfall can free up that slot for a stronger replacement.",
      },
      {
        key: "act-5",
        heading: "Act 5 · Find the last 40 Spirit",
        image: [
          "campaign-area:5:The Hallowed Tombs",
          "The Hallowed Tombs • Look here for the entrance to the Blighted Crypt.",
        ],
        text: "Plan two short trips from the main route. The Hallowed Tombs lead toward the Spirit reward, while the Plaza of Patrons leads to the arena. Leave time to return to town for rewards that need a conversation.",
        checks: [
          [
            "Blighted Crypt · +40 Spirit",
            "Destroy the Heart of the Blight, defeat the Blighted Revulsion and consume the Gemcrust Skull. This brings the three campaign Spirit rewards to 100.",
          ],
          [
            "The Cisterns · 5% increased maximum Life",
            "Clear the nests blocking the waterwheel. Return to Elwynian in the Hideaway and use the Mysterious Vial.",
          ],
          [
            "The Grand Arena · 2 passive points",
            "Enter from the Plaza of Patrons and defeat Thrax. Pick up Veronica and return to the Hideaway to finish the errand.",
          ],
          [
            "Den of Pleasure · 2 passive points",
            "Enter from Fallen Estates, defeat Armando, the Showman, and use the Book of Specialisation.",
          ],
        ],
        tip: "Missing exactly 40 Spirit from the three rewards? Check the Crypt and your inventory for the skull before returning to the earlier acts.",
      },
      {
        key: "act-6",
        heading: "Act 6 · Review your character before maps",
        image: [
          "campaign-area:6:Oriana's Dream",
          "Oriana’s Dream • Check your passive reward before moving on to the final campaign encounter.",
        ],
        text: "This is a good time to compare your character with the guide you are following. Match the stage and level first. Check unspent points, then review any missing books above. A guide showing early maps may already include a reward collected after the final campaign fight.",
        checks: [
          [
            "Oriana’s Dream · 2 passive points",
            "Defeat Oriana, the Fractured. Collect and use the reward before counting the remaining difference.",
          ],
          [
            "Nexus of Nightmare → Ziggurat Refuge",
            "Finish the Beast encounter. Follow Legacy of the Precursors and collect the Book of Specialisation from Doryani. Use the book before reviewing your tree.",
          ],
        ],
        tip: "Record maximum Life, your three elemental resistances and available Spirit with your normal equipment on. That gives you a useful baseline when comparing the first items you find in maps.",
      },
    ],
    faq: [
      [
        "Why is my available Spirit below 100?",
        "The three campaign rewards contribute 30, 30 and 40. Reserved Spirit, equipment and other character effects can change what the panel shows as available. Inspect active reservations before repeating a zone.",
      ],
      [
        "Which rewards should I check if lightning keeps killing me?",
        "Start at the Sisters of Garukhan shrine in Act 2. Then review Tawhoa’s choice in Act 4 and compare your rings with both equipped. Check the actual resistance displayed in the area where you are dying.",
      ],
      [
        "Does a tick here mean the game has granted the reward?",
        "You mark each stop yourself. This checklist is saved in this browser and has no connection to your game account. Use a fresh list when changing characters.",
      ],
    ],
  },
  {
    slug: "poe-2-endgame-atlas-waystones",
    label: "Endgame",
    name: "PoE 2 Endgame Guide: First Maps, Waystones and the Atlas",
    cover: "world",
    aliases: [
      "异界",
      "终局",
      "地图",
      "换界石",
      "waystone sustain",
      "mapping",
      "fortress",
      "atlas passive points",
    ],
    intro:
      "Finished Act 6? Open your first map, build a reserve of Waystones and follow the Fortress quest. Use the checks below to work out why your next tier, gateway or Atlas point has not appeared.",
    question:
      "I finished Act 6. How should I choose my next Atlas map and manage my Waystones?",
    source: [
      "https://pathofexile2.com/en/community/post/683",
      "https://poe2db.tw/us/Legacy_of_the_Precursors",
      "https://poe2db.tw/us/Waystones",
      "https://outputlag.com/guides/path-of-exile-2-1-0-endgame-atlas-guide-waystones/",
      "https://www.pathofexile2guide.com/pinnacle-bosses/",
    ],
    chapters: [
      {
        key: "first-map",
        heading: "Open your first map",
        image: [
          "atlas:Augury",
          "Augury • An example Atlas location. Choose a reachable node on your own Atlas for the first run.",
        ],
        text: "The Atlas presents three decisions at once. The node determines where you go, the Waystone sets the tier and can add modifiers, and the active quest tells you what advances the story. For the first run, keep it simple. Pick a reachable map you expect to finish and leave extra mechanics for later.",
        checks: [
          [
            "Collect both rewards at the Ziggurat Refuge",
            "After the Beast, track Legacy of the Precursors. Travel to the Refuge, speak to Doryani and use the Book of Specialisation. Take his Waystone before heading to the device.",
          ],
          [
            "Read the Waystone before committing",
            "At the Map Device, choose an accessible node and check the tier and modifiers. Pay particular attention to anything that affects your main defence or recovery. Save your harder stones for a second attempt after you know the layout.",
          ],
          [
            "Finish the boss and check the quest",
            "Defeat the map boss and check the completion message. Collect drops before leaving. Talk to Doryani again and look for the objective pointing you toward a Precursor Tower.",
          ],
        ],
        tip: "If your first map is locked, check the selected node, then the Waystone, then the quest text. A spare stone does not unlock a disconnected destination.",
        link: ["Browse endgame bosses", "/database/bosses/endgame"],
      },
      {
        key: "waystones",
        heading: "Build a Waystone reserve",
        image: [
          "atlas:Savannah",
          "Savannah • When you are low on Waystones, favour a layout you already know how to finish.",
        ],
        text: "Suppose you have a single Tier 5 stone with difficult modifiers and three comfortable Tier 4 stones. If the last boss nearly killed you, use a Tier 4 to practice and collect replacements. Once you can reliably finish a boss, use the Tier 5 on a route that can advance your tier. This is a way to manage risk, not a drop guarantee.",
        checks: [
          [
            "Identify a Powerful Map Boss",
            "Inspect the Atlas for a boss encounter. For a higher-tier Waystone drop from the map, the key enemy is the final Powerful Map Boss. Clearing another group of normal enemies cannot substitute for that kill.",
          ],
          [
            "Keep a fallback tier",
            "Set aside a stone you can finish even after a bad run. If you spend your highest stone and get no upgrade, go back to the reserve and look for another boss route.",
          ],
          [
            "Check Doryani if your supply runs out",
            "Inspect his current Waystone stock and compare the cost with your gold. Buy a manageable tier if available. Check the newly selected stone for risky modifiers before opening the map.",
          ],
        ],
        tip: "Track three things over a few runs. Did you reach the boss? Did you kill it? What tier came back? Repeated deaths call for a safer map. Repeated completions without upgrades call for a closer look at the boss type.",
      },
      {
        key: "tower",
        heading: "Reveal the route to the Fortress",
        text: "A map completion, a Tower activation and a reward from the Atlas tree are separate events. If your map is marked complete but your quest is unchanged, read the next objective before spending another Waystone. A missed interaction can look like a missing connection.",
        checks: [
          [
            "Reach a Precursor Tower",
            "Pick connected nodes that move you toward the Tower. Compare two routes by how many difficult encounters you must finish, even when one looks shorter on the screen.",
          ],
          [
            "Activate the Precursor Beacon",
            "Complete the Tower encounter and interact with the Beacon. Inspect the newly revealed area. Look for the Ancient Gateway and follow the quest marker into the Fortress.",
          ],
          [
            "Try one Tablet at a time",
            "Read the encounter or boss change on a Precursor Tablet. Use an eligible Tablet with a fresh map at the Map Device. Try it on a tier you know so you can tell what the extra encounter changed.",
          ],
        ],
        tip: "For a clean comparison, keep the map tier steady when testing a new mechanic. Raising the tier and adding a difficult encounter together makes it hard to tell what caused a failed run.",
        link: ["Find boss drops", "/database/bosses/endgame"],
      },
      {
        key: "points",
        heading: "Find the right Atlas passive points",
        image: [
          "atlas:Fortress",
          "Fortress map • A map name alone does not establish a passive reward. Inspect the icon and current objective.",
        ],
        text: "In the 1.0 rules, the core Atlas tree takes 75 points to fill. There are more eligible rewards than you need. You can leave an awkward route for later and still progress. A passive point for your character and a point for a league mechanic have different destinations.",
        checks: [
          [
            "Check the core reward first",
            "Look for marked maps inside the Fortress and objectives that award core Atlas points. An ordinary map can help you reach one of these destinations without granting a core point itself.",
          ],
          [
            "Check the relevant mechanic tree",
            "League pinnacle fights can grant points for their own trees. The 1.0 change sets the award at three for the affected encounters and explicitly excludes Expedition from that change.",
          ],
          [
            "Spend for the content you actually finish",
            "Read the complete description of a choice node. Consider how often you run the affected encounter and whether the difficulty increase is worth it. Leave an optional difficulty increase alone if the boss is already a problem.",
          ],
        ],
        tip: "If you cannot see the point you expected, write down which encounter you completed and the exact reward it advertised. Check the core and mechanic trees separately before running the map again.",
        link: ["Read the 1.0 release changes", "/updates#v-1.0.0"],
      },
      {
        key: "monolith",
        heading: "Open the Burning Monolith",
        image: [
          "atlas:The Burning Monolith",
          "The Burning Monolith • Check the sealed passage again after resolving the two Enigma Chambers.",
        ],
        text: "On your first visit the sealed door is a clue to the next part of the quest. Check which chamber you still need. Players discussing repeat attempts may be describing a different set of keys from the one in your quest log.",
        checks: [
          [
            "Western route · Ancient Crisis Fragment",
            "Follow the Western Gateway objectives, operate the levers and defeat the Precursor Separator. Continue into the Western Enigma Chamber. Defeat Count Geonor and collect the fragment.",
          ],
          [
            "Eastern route · Weathered Crisis Fragment",
            "Work through the Eastern Gateway and its Refiner encounter. Enter the Eastern Enigma Chamber, defeat Doryani and collect the fragment. If the chamber is already cleared, follow the prompt to open a fresh copy.",
          ],
          [
            "Return for the Arbiter of Ash",
            "Bring the quest fragments to the Monolith and interact with the seals. Enter the passage when the quest advances. For repeat attempts, check the separate three-fragment route through the Citadels.",
          ],
        ],
        tip: "Before leaving a chamber in a party, check your own inventory and quest text. Another player collecting their reward does not tell you whether your objective advanced.",
        link: [
          "Check the Arbiter of Ash encounter",
          "/database/bosses?q=The+Arbiter+of+Ash",
        ],
      },
      {
        key: "origin",
        heading: "Prepare for the Origin Tower",
        image: [
          "pinnacle:arbiter-of-divinity",
          "Arbiter of Divinity • The Origin Core belongs to this encounter. Save Crisis Fragments for the Monolith.",
        ],
        text: "The next pair of components has an entirely different purpose. Check your current gateway objective, review the map’s requirements, and plan each Halls run around completing the fight. Save spare high-tier stones for another attempt.",
        checks: [
          [
            "Patriarch Halls · Origin Spark",
            "Defeat Phyx and collect the Spark. Check your quest inventory before deciding which Hall to open next.",
          ],
          [
            "Matriarch Halls · Origin Cradle",
            "Defeat Phya for the Cradle. If the encounter fails, read the Map Device requirements before spending another high-tier stone.",
          ],
          [
            "Assemble the Origin Core",
            "Take both pieces to the Precursor Reactor at the Origin Tower. Collect the Core and carry it to the summit for the Arbiter of Divinity.",
          ],
        ],
        tip: "If the next fight looks too difficult, return to a map you can clear safely. Use one run to test a specific change, such as replacing a ring or improving recovery, before investing another key.",
        link: [
          "View the Origin Tower encounter",
          "/database/bosses?q=Arbiter+of+Divinity",
        ],
      },
    ],
    faq: [
      [
        "Why did I finish a map without getting a higher tier?",
        "A qualifying boss gives you a chance at an upgrade. A completed map alone guarantees no particular Waystone. Check whether the final Powerful Map Boss was present and defeated.",
      ],
      [
        "Do I have to complete every Fortress icon?",
        "No. The available rewards exceed the 75 points required by the 1.0 core tree. Choose icons and quest objectives you can reach reliably.",
      ],
      [
        "Should I add a Tablet when my maps already feel difficult?",
        "Try the same tier without extra encounter pressure first. If you can finish the map consistently, add one mechanic and compare the result.",
      ],
    ],
  },
  {
    slug: "poe-2-craft-or-buy",
    label: "Crafting",
    name: "PoE 2 Crafting Guide: Craft or Buy Your Next Ring?",
    cover: "items",
    aliases: ["craft or buy", "ring upgrade", "crafting budget"],
    intro: "A ring with better damage drops, but taking off your old one leaves a hole in your defences. Keep both rings for a moment. Here is how to work out exactly what the new one needs, what a failed attempt would cost and when a finished ring is the better deal.",
    question: "How do I decide whether to craft a ring or buy a finished one?",
    source: [],
    chapters: [
      {
        key: "compare", heading: "What would the swap actually cost you?",
        text: "Start in town with your usual equipment and weapon set. Write down your maximum life, the resistances you rely on and the attributes required by your most demanding gem. Take off just the ring you want to replace. If a skill turns grey, solve that problem first. A damage upgrade for a skill you can no longer use has very little value.",
        checks: [
          ["Work out the minimum roll", "Suppose your target is 75% lightning resistance. Without the old ring you have 53%. Your replacement needs to supply 22 percentage points if nothing else changes. A ring with 15% leaves you seven short. This calculation uses the character panel after removal, so you do not have to guess how much of the old bonus was hidden above the cap."],
          ["Separate requirements from preferences", "Put those 22 points and any missing attributes in the first column. Put extra life, damage and other improvements in a second column. Only compare damage between candidates that pass the first column. If you can cover the gap on boots, include the cost of those boots and check what you lose by taking off the old pair."],
        ],
        tip: "Keep the original ring intact. Put the spare in the Crafting Assistant so a disappointing outcome still leaves you with a playable character.",
        link: ["Open the Crafting Assistant", "/tools/item-analyzer"],
      },
      {
        key: "inspect", heading: "Can this ring roll what you need?",
        text: "Copy the spare with Ctrl + Alt + C in the English client. Open Paste from game and check the base, rarity and item level against the tooltip. A blank base in the planner represents a fresh start. Using it in place of your partly finished rare can make a blocked modifier look available.",
        checks: [
          ["Check the side of the open slot", "Look up the resistance you need in the modifier list and check its category. If it needs a suffix and the only available space is a prefix, adding a random modifier cannot fill that gap. Keep the item for another character or look for a different starting ring."],
          ["Inspect the tier and modifier group", "Check that your item level can reach a roll high enough to solve the problem. Read both ends of the range. A tier that reaches 22 only at its upper end is a riskier target than one whose minimum is already 22. Check whether another modifier in the same group blocks it."],
        ],
        tip: "A line printed on an item is not always a separate explicit modifier. Check the advanced description before counting slots by eye.",
        link: ["Check modifier groups and tiers", "/database/modifiers"],
      },
      {
        key: "budget", heading: "Price a failed attempt before a successful one",
        text: "Look for a finished ring that meets your minimum requirements. Compare a few offers in your league and ignore extras you would never pay for separately. Use one currency for every figure. The market board helps convert materials, but a completed currency trade cannot tell you what a player will accept for a particular ring.",
        checks: [
          ["Set a ceiling", "Imagine a suitable finished ring costs 12 units and you have 17. If you want to keep the option to buy it, you can risk five units. With materials worth two units per attempt, two attempts cost four. A third would leave only 11. These are example prices, and the calculation assumes each attempt has the same cost."],
          ["Preview a miss", "In Plan a craft, try a result that fills the last useful slot with something else. Check what it would take to get back to your starting position. If the next try needs a fresh base, include that price too. A cheap first step can become expensive when it consumes the only spare you own."],
        ],
        tip: "Materials in your stash still have a use elsewhere. Count their replacement value, especially if you also need them for a weapon upgrade.",
        link: ["Compare currency rates", "/market"],
      },
      {
        key: "verify", heading: "Test the upgrade before selling the old ring",
        text: "Equip the candidate and restore the same weapon set you used for the first reading. Check your skill bar, life and resistances again. If the numbers surprise you, take a second look at bonuses on the other ring and on gear that depends on your attributes.",
        checks: [
          ["Try a familiar encounter", "Choose a fight you know well. Keep the other equipment and skills fixed. Notice whether you can finish a pack before moving and whether you spend more flask charges than usual. One fast clear can be luck, so compare similar fights before paying for another small damage gain."],
          ["Keep a fallback", "If the new ring works only with a temporary bonus active, try the start of a boss encounter without that bonus. Keep the old ring for that fight if it gives you a more reliable opening. You can revisit the swap after your next armour upgrade."],
        ],
        tip: "Write down the remaining shortfall in your stash notes. The next pair of boots you find might solve the problem without another roll.",
        link: ["Review your first maps", "/guides/poe-2-endgame-atlas-waystones"],
      },
    ],
    faq: [
      ["Is an available modifier a guaranteed outcome?", "No. Eligibility tells you the modifier can appear. Other outcomes may still share the pool, and the resulting value can fall below your minimum."],
      ["Should I spend the full budget if the first attempt works?", "Stop and test the ring. If it already fixes the problem, compare any further improvement with what the same currency could buy in another slot."],
      ["Why did my resistance barely move after the swap?", "Check whether you were already above the displayed cap. Compare the uncapped values where available and repeat the test with the same weapon set and temporary effects."],
    ],
  },
];

export const guideEntries: Entry[] = fieldGuides.map((g) => ({
  kind: "guides",
  id: "guide:" + g.slug,
  href: "/guides/" + g.slug,
  name: g.name,
  type: g.label,
  body: g.intro,
  aliases: g.aliases,
  source: g.source,
  patch: "1.0",
  props: { Author: "Path of Exile 2" },
  links: [],
}));
