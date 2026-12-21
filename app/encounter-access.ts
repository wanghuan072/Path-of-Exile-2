export const additionalEncounters = [
  "Atziri",
  "The Vessel of Kulemak",
  "Kosis, The Revelation",
  "Omniphobia, Fear Manifest",
];
export const encounterAccessSource =
  "https://www.pathofexile2guide.com/pinnacle-bosses/";

export const encounterAccess: Record<
  string,
  {
    group: string;
    location: string;
    key: string;
    steps: string[];
    fixed?: string;
  }
> = {
  "the-arbiter-of-ash": {
    group: "Atlas",
    location: "Burning Monolith",
    key: "Crisis Fragments",
    steps: [
      "For the story encounter, collect the fragments from the two Enigma Chambers.",
      "For repeat attempts, gather the three Crisis Fragments from the Citadels.",
    ],
  },
  "arbiter-of-divinity": {
    group: "Atlas",
    location: "Origin Tower",
    key: "Origin Core",
    steps: [
      "Defeat Phyx in the Patriarch Halls for the Origin Spark.",
      "Defeat Phya in the Matriarch Halls for the Origin Cradle.",
      "Combine the two components at the Origin Tower, then use the Core.",
    ],
  },
  "xesht-we-that-are-one": {
    group: "Breach",
    location: "The Twisted Domain",
    key: "Breachlord Sac",
    steps: [
      "Obtain a Sac from the Hive Colony encounter with Tul and Esh.",
      "Use it at the receptacle behind the Dreamer in the Monastery of the Keepers.",
    ],
  },
  "the-king-in-the-mists": {
    group: "Ritual",
    location: "Crux of Nothingness",
    key: "An Audience with the King",
    steps: [
      "Earn Ritual Tribute to obtain An Audience with the King.",
      "Use it to reach the Crux of Nothingness on the Atlas.",
    ],
    fixed:
      "Head of the King starts the Rite of the Nameless chain that leads to The Bodach.",
  },
  "the-bodach": {
    group: "Ritual",
    location: "Caer Tarth",
    key: "Head of the King",
    steps: [
      "Defeat the endgame King in the Mists and take his Head to the Incomplete Effigy in Caer Tarth.",
      "Follow the Rite of the Nameless encounters for the effigy parts and Call of the Shadows.",
      "Finish the effigy chain to reach The Bodach beneath Caer Tarth.",
    ],
  },
  simulacrum: {
    group: "Delirium",
    location: "Delirious map",
    key: "Simulacrum",
    steps: [
      "Open the Simulacrum through the fogged Delirium area on the Atlas.",
    ],
    fixed:
      "A clear awards Raven’s Reflection, which opens Tangmazu’s encounter.",
  },
  "kosis-the-revelation": {
    group: "Delirium",
    location: "Simulacrum",
    key: "Simulacrum",
    steps: [
      "Enter the Simulacrum and progress through the waves. Kosis can appear as a wave boss.",
    ],
  },
  "omniphobia-fear-manifest": {
    group: "Delirium",
    location: "Simulacrum",
    key: "Simulacrum",
    steps: [
      "Enter the Simulacrum and progress through the waves. Omniphobia can appear as a wave boss.",
    ],
  },
  "tangmazu-the-raven-trickster": {
    group: "Delirium",
    location: "Withered Willow",
    key: "Raven’s Reflection",
    steps: [
      "Clear the Simulacrum to obtain Raven’s Reflection.",
      "Bring it to the Withered Willow.",
    ],
  },
  "the-aberration": {
    group: "Expedition",
    location: "Verisium Center",
    key: "The Triskelion Reforged",
    steps: [
      "Recover the Shattered Triskelion from Olroth and reforge it.",
      "Use the reforged key at the Verisium Center.",
    ],
  },
  "olroth-origin-of-the-fall": {
    group: "Expedition",
    location: "Expedition Logbook",
    key: "Expedition Logbook",
    steps: ["Enter an Expedition Logbook with the Olroth encounter."],
    fixed:
      "Defeating Olroth provides the Shattered Triskelion used to progress toward The Aberration.",
  },
  "zarokh-the-temporal": {
    group: "Trials",
    location: "Trial of the Sekhemas",
    key: "Four-trial Djinn Barya",
    steps: [
      "Use a Djinn Barya with four trials in an area of level 75 or higher.",
      "Clear the trial sequence to reach Zarokh.",
      "Match the unique relic to the item you want before starting. The Last Flame is tied to Temporalis.",
    ],
  },
  "the-trialmaster": {
    group: "Trials",
    location: "Trial of Chaos",
    key: "Ten-trial Ultimatum",
    steps: [
      "Complete a ten-round Ultimatum to collect the Fates.",
      "Use all three Fates to access the Trialmaster.",
    ],
  },
  atziri: {
    group: "Incursion",
    location: "Vaal Temple",
    key: "Royal Access Chamber",
    steps: [
      "Complete the Architect’s Chamber route to unlock the Royal Access Chamber.",
    ],
  },
  "the-vessel-of-kulemak": {
    group: "Abyss",
    location: "Well of Souls",
    key: "Kulemak’s Invitation",
    steps: [
      "Follow the Lightless bosses in the Abyssal Depths to obtain Kulemak’s Invitation.",
      "Use the invitation to open the encounter in the Well of Souls.",
    ],
  },
};
