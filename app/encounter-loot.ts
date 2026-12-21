type RewardPool = {
  method: string;
  items: string[];
  difficulty?: string;
  league?: string;
  source?: string;
};

type EncounterLoot = {
  sources: string[];
  pools: RewardPool[];
  completion?: string;
  league?: string;
};

const simulacrumSources = [
  "https://mobalytics.gg/poe-2/guides/simulacrum",
  "https://www.pathofexile2guide.com/simulacrum/",
];

const judgeSources = [
  "https://www.poe2wiki.net/wiki/The_Arbiter_of_Divinity",
  "https://ninthskygames.com/en/poe2/guides/poe2-arbiter-of-divinity-guide",
];

const zarokhSources = [
  "https://ninthskygames.com/en/poe2/guides/poe2-trial-of-the-sekhemas",
  "https://www.poe2wiki.net/wiki/Unique_relic",
];

export const encounterLoot: Record<string, EncounterLoot> = {
  "arbiter-of-divinity": {
    sources: judgeSources,
    pools: [
      {
        method:
          "Unique reward pool from the Arbiter of Divinity at the Origin Tower.",
        difficulty:
          "Verified for the repeatable Origin Core encounter. The quest version is unverified for these items.",
        items: [
          "Decree of Loyalty",
          "Decree of Acuity",
          "Decree of Flight",
          "Opportunity",
          "The Ordained",
          "Immaculate Adherence",
        ],
      },
      {
        method:
          "Additional drops from the repeatable Arbiter of Divinity encounter.",
        items: [
          "Seraph's Heart",
          "Her Declaration",
          "Arbiter's Reach",
          "Prototype Seventeen",
        ],
      },
    ],
  },
  atziri: {
    sources: [
      "https://www.poe2wiki.net/wiki/Atziri%2C_the_Red_Queen",
      "https://ninthskygames.com/en/poe2/guides/poe2-atziri-guide",
      "https://poe2.mgn.gg/the-last-of-the-druids",
    ],
    league:
      "Core Temple of Atziri content in 1.0. The original Fate of the Vaal challenge league is no longer required.",
    pools: [
      {
        method:
          "Defeat Atziri, the Red Queen, then use Atziri's Medallion at the chamber checkpoint to open Atziri's Vault. These uniques come from the vault.",
        items: [
          "Atziri's Step",
          "Drillneck",
          "Atziri's Splendour",
          "Atziri's Rule",
          "Atziri's Contempt",
          "Flesh Crucible",
        ],
      },
      {
        method:
          "Additional rewards reported in Atziri's Vault after opening it with Atziri's Medallion.",
        items: ["Atziri's Communion", "Atziri's Impatience", "Zerphi's Infamy"],
      },
      {
        method:
          "Dropped by Atziri after the encounter. Use it at the chamber checkpoint to open the vault.",
        items: ["Atziri's Medallion"],
      },
    ],
  },
  "kosis-the-revelation": {
    sources: simulacrumSources,
    pools: [],
    completion: "simulacrum",
  },
  "omniphobia-fear-manifest": {
    sources: simulacrumSources,
    pools: [],
    completion: "simulacrum",
  },
  simulacrum: {
    sources: simulacrumSources,
    pools: [
      {
        method:
          "Clear the Simulacrum and interact with the mirror after the final wave to collect the encounter rewards.",
        difficulty: "Completion of wave 7.",
        items: [
          "Assailum",
          "Collapsing Horizon",
          "Melting Maelstrom",
          "Perfidy",
          "Strugglescream",
          "Megalomaniac",
          "Voices",
          "Raven's Reflection",
        ],
      },
    ],
  },
  "tangmazu-the-raven-trickster": {
    sources: [simulacrumSources[0], "https://www.poe2wiki.net/wiki/Tangmazu"],
    pools: [
      {
        method:
          "Defeat Tangmazu in the Paracosm. Use Raven's Reflection at the Withered Willow to enter.",
        items: [
          "Veilpiercer",
          "Sadist's Mercy",
          "The Auspex",
          "Horror's Flight",
          "The Raven's Flock",
          "Split Personality",
          "Trickster's Shard",
          "Tangmazu's Thurible",
          "Raven-Touched Shard",
        ],
      },
    ],
  },
  "the-vessel-of-kulemak": {
    sources: [
      "https://www.poe2wiki.net/wiki/Vessel_of_Kulemak",
      "https://ninthskygames.com/en/poe2/guides/poe2-vessel-of-kulemak-guide",
      "https://www.poe2wiki.net/wiki/Version_0.4.0",
    ],
    league:
      "Core Abyss content in 1.0. The original Rise of the Abyssal challenge league is no longer required.",
    pools: [
      {
        method:
          "Defeat the Vessel of Kulemak through the Well of Souls and collect the encounter rewards.",
        items: ["Grip of Kulemak", "The Unborn Lich", "Tecrod's Revenge"],
      },
      {
        method: "Part of the Vessel of Kulemak's unique reward pool.",
        difficulty:
          "The basic clear can award belt variants whose sockets behave like gloves or a shield. The full-power clear opens the wider variant pool.",
        items: ["Darkness Enthroned"],
      },
      {
        method:
          "Choose to empower the Vessel three times, return the finger, and defeat the full-power Vessel.",
        difficulty: "Full-power encounter.",
        items: ["Undying Hate", "The Master's Reach"],
      },
    ],
  },
  "zarokh-the-temporal": {
    sources: zarokhSources,
    pools: [
      {
        method:
          "Defeat Zarokh on the fourth floor of the Trial of the Sekhemas. The encounter can award a unique challenge relic.",
        items: [
          "The Burden of Leadership",
          "The Desperate Alliance",
          "The Changing Seasons",
          "The Last Flame",
          "The Peacemaker's Draught",
        ],
      },
      {
        method:
          "Place The Burden of Leadership on the Relic Altar before the trial, then defeat Zarokh. The reward is one of the Sekhema's Resolve ring variants.",
        difficulty:
          "Four-floor challenge. The trial map conceals room information.",
        items: ["Safrin's Resolve", "Zaida's Longevity", "Eshtera's Path"],
      },
      {
        method:
          "Place The Desperate Alliance on the Relic Altar before the trial, then defeat Zarokh.",
        difficulty: "Four-floor challenge. The relic strengthens Zarokh.",
        items: ["Against the Darkness"],
      },
      {
        method:
          "Place The Changing Seasons on the Relic Altar before the trial, then defeat Zarokh.",
        difficulty:
          "Four-floor challenge. The relic prevents Honour restoration.",
        items: ["Sandstorm Visage"],
      },
      {
        method:
          "Place The Last Flame on the Relic Altar before the trial, then defeat Zarokh.",
        difficulty:
          "Area level 80 or higher. Maximum Honour is 1 and damage cannot be absorbed.",
        items: ["Temporalis"],
      },
      {
        method:
          "For a foil Temporalis, use Zarokh's Reliquary Key: Temporalis at the Atlas Reliquary Vault. The key can be awarded during the same Last Flame challenge.",
        difficulty:
          "The key comes from the area level 80+ Last Flame challenge.",
        source:
          "https://www.poe2wiki.net/wiki/Zarokh%27s_Reliquary_Key%3A_Temporalis",
        items: ["Temporalis", "Zarokh's Reliquary Key: Temporalis"],
      },
    ],
  },
};
