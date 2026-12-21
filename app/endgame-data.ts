import { cache } from "react";
import fs from "node:fs";

type MapArea = {
  name: string;
  type: string;
  biomes: string[];
  tags: string[];
  boss?: string;
  levels?: number[];
  available: boolean;
  enabledIn?: string;
  detailSource?: string;
};

export const endgameData = cache(() => {
  const file = "data/endgame-reference.json";
  if (!fs.existsSync(file)) return undefined;
  return JSON.parse(fs.readFileSync(file, "utf8")) as {
    snapshot: string;
    version: string;
    atlasSource: string;
    patch: string;
    maps: MapArea[];
    baseSource: string;
    bases: Record<string, { dropLevel: number }>;
    drops: { id: string; boss: string; source: string; encounter?: string }[];
  };
});

export const atlasMapSlug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export function legacyAtlasTarget(path: string) {
  const key = path.match(/^\/endgame\/maps\/([a-z0-9-]+)$/)?.[1];
  if (key && endgameData()?.maps.some((map) => atlasMapSlug(map.name) === key))
    return "/endgame?map=" + key + "#map-" + key;
}

export const atlasGuide = "https://www.pathofexile2guide.com/endgame-guide/";
const launch = "https://pathofexile2.com/en/community/post/683";
const patch = "https://pathofexile2.com/en/community/post/12865";
const boss = "/database/bosses/loot/";
export const endgameMechanics = [
  {
    id: "atlas-progression",
    name: "Atlas progression",
    start:
      "After Act 6, bring a Waystone to the Map Device and choose an accessible Atlas node.",
    reward:
      "Defeat the map boss to finish the node. Powerful Map Bosses can advance your Waystone tier.",
    detail:
      "The 1.0 main Atlas tree takes 75 points. Fortress maps still give their encounter rewards, while Atlas point progression no longer depends on completing particular Fortress maps.",
    source: launch,
  },
  {
    id: "tablets",
    name: "Precursor Towers and Tablets",
    start:
      "Clear a Tower and activate its Precursor Beacon. Add Tablets at the Map Device when opening a fresh map.",
    reward:
      "Beacons reveal nearby Atlas nodes and provide a Tablet. Tablet types add encounters or alter the map boss.",
    detail:
      "In 1.0, the Waystone’s own Waystone-drop modifiers can affect named Crisis and Origin fragments. That interaction was removed from the equivalent Tablet modifier.",
    source: launch,
  },
  {
    id: "fortress",
    name: "Citadels and the Fortress",
    start:
      "Progress through the Fortress gateways and Enigma Chambers for the quest fight. Obtain Crisis Fragments from Citadels for repeat Arbiter of Ash attempts.",
    reward:
      "Phyx and Phya provide the components for the Origin Core used at the Origin Tower.",
    href: boss + "the-arbiter-of-ash",
    source: atlasGuide,
  },
  {
    id: "breach",
    name: "Breach",
    start:
      "Open a Breach and clear the monsters that enter the area. Hive Colonies provide a second encounter path.",
    reward:
      "Look for Catalysts, Breach rings and the Breachlord Sac that opens the route to Xesht.",
    detail:
      "From 1.0.0c, an Unstable Breach and a Breach Hive can appear in the same map.",
    href: boss + "xesht-we-that-are-one",
    source: patch,
  },
  {
    id: "ritual",
    name: "Ritual",
    start: "Activate altars and spend earned Tribute on the reward screen.",
    reward:
      "Ritual offers Omens, equipment and access to the King in the Mists. His Head starts the route to The Bodach.",
    href: boss + "the-bodach",
    source: atlasGuide,
  },
  {
    id: "delirium",
    name: "Delirium",
    start:
      "Enter the fog through a Mirror of Delirium. The Simulacrum is a separate encounter.",
    reward:
      "Distilled Emotions and Simulacrum rewards lead to further encounters, including Tangmazu through Raven’s Reflection.",
    href: boss + "simulacrum",
    source: atlasGuide,
  },
  {
    id: "expedition",
    name: "Expedition",
    start:
      "Place explosives along the excavation site. Read the Remnant effects before setting the route.",
    reward:
      "Recover artifacts, Verisium or Logbooks. Logbooks can lead to Olroth, whose Shattered Triskelion opens the route toward The Aberration.",
    detail:
      "Expedition is excluded from the 1.0 change that reduced other league pinnacle rewards to three points for their mechanic trees.",
    href: boss + "olroth-origin-of-the-fall",
    source: launch,
  },
  {
    id: "abyss",
    name: "Abyss",
    start:
      "Follow Abyss fissures, clear the spawning monsters and watch for entries to the Abyssal Depths.",
    reward:
      "Abyssal crafting rewards and the Lightless boss chain can lead to Kulemak’s Invitation.",
    href: boss + "the-vessel-of-kulemak",
    source: atlasGuide,
  },
  {
    id: "incursion",
    name: "Vaal Temple",
    start:
      "Use the Vaal Beacon route to open the Temple and build access by clearing its rooms.",
    reward:
      "Temple rooms provide Vaal crafting opportunities. The Architect’s Chamber route leads toward Atziri’s Royal Access Chamber.",
    href: boss + "atziri",
    source: atlasGuide,
  },
  {
    id: "sekhemas",
    name: "Trial of the Sekhemas",
    start:
      "Use a Djinn Barya at the Relic Altar. A four-trial Barya is the route to Zarokh.",
    reward:
      "The run can award relics and jewels. Some of Zarokh’s named rewards require bringing a specific unique relic.",
    href: boss + "zarokh-the-temporal",
    source: atlasGuide,
  },
  {
    id: "chaos",
    name: "Trial of Chaos",
    start:
      "Use an Inscribed Ultimatum at the Temple of Chaos. Collect the three Fates from the ten-round trial to reach the Trialmaster.",
    reward:
      "Look for Soul Cores and currency, with separate named rewards from the Trialmaster.",
    href: boss + "the-trialmaster",
    source: atlasGuide,
  },
  {
    id: "conquerors",
    name: "Conquerors of Wraeclast",
    start:
      "Recruit troops, use faction outposts and complete battles and sieges as you progress through the league.",
    reward:
      "The league has dedicated crafting materials. In 1.0.0c, endgame missions added an owner-only gold cache and recruitment outposts gained Veteran and Elite units.",
    href: "/season",
    source: patch,
  },
] as const;
