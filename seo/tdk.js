import { buildRedirects } from "./build-paths.js";
import detailData from "../data/page-tdk.json" with { type: "json" };

export const origin = "https://pathofexile2.tools";
export const legal = {
  "/legal/privacy-policy": "Privacy Policy",
  "/legal/terms-of-service": "Terms of Service",
  "/legal/copyright": "Copyright",
  "/legal/about-us": "About Us",
  "/legal/contact-us": "Contact Us",
};
export const redirects = {
  ...buildRedirects,
  "/privacy": "/legal/privacy-policy",
  "/terms": "/legal/terms-of-service",
  "/about": "/legal/about-us",
  "/contact": "/legal/contact-us",
};
const entries = {
  "/": [
    "Path of Exile 2",
    "Path of Exile 2 - AI Assistant, Builds and Skill Tree",
    "Plan your Path of Exile 2 character with class guides, a passive tree planner and gear tips. Ask Exile AI about a boss, a skill or your next upgrade.",
  ],
  "/classes": [
    "Path of Exile 2 Classes",
    "Path of Exile 2 Classes - Ascendancies and Playstyles",
    "Compare Path of Exile 2 classes by starting attributes, skills and ascendancies. See which classes suit ranged attacks, close combat, spells or minions.",
  ],
  "/builds": [
    "Path of Exile 2 Builds",
    "Path of Exile 2 Builds - Leveling and Endgame Guides",
    "Browse Path of Exile 2 builds by class, ascendancy and stage. See which gems to equip, which stats to look for and when to replace your campaign gear.",
  ],
  "/guides": [
    "Path of Exile 2 Guides",
    "Path of Exile 2 Guides - Campaign Rewards and the Atlas",
    "Use these Path of Exile 2 guides to collect permanent bonuses across six acts, choose your first Waystones and decide which Atlas maps to run next.",
  ],
  "/campaign": [
    "Path of Exile 2 Campaign",
    "Path of Exile 2 Campaign - Quests and Rewards by Act",
    "Follow the Path of Exile 2 campaign across all six acts. Find your next quest, check the area for an optional boss and keep track of permanent rewards.",
  ],
  "/campaign/rewards": [
    "PoE 2 Permanent Rewards",
    "PoE 2 Permanent Rewards - Boss Bonuses and Act Checklists",
    "Use the PoE 2 permanent rewards checklist to track passive points, Spirit and resistance bonuses. Check the act and objective before revisiting an area.",
  ],
  "/skill-tree": [
    "PoE 2 Passive Skill Tree",
    "PoE 2 Passive Skill Tree Planner - Plan Your Build",
    "Use the PoE 2 passive skill tree planner to trace a route, allocate ascendancy and weapon set points, and export a build you can import again later.",
  ],
  "/updates": [
    "Path of Exile 2 Patch Notes",
    "Path of Exile 2 Patch Notes - Updates and Hotfixes",
    "Read Path of Exile 2 patch notes by version. Check recent hotfixes, see which skills changed and review boss adjustments before heading back into maps.",
  ],
  "/database": [
    "Path of Exile 2 Database",
    "Path of Exile 2 Database - Gear, Skill Gems and Boss Drops",
    "Search the Path of Exile 2 database for gear, skills, supports and currency. Check a boss location, find its drops or see which affixes a base can roll.",
  ],
  "/database/items": [
    "PoE 2 Items",
    "PoE 2 Items - Weapon Bases, Armour and Equipment Slots",
    "Browse PoE 2 items by base type, slot and required level. Compare weapon damage and armour values, then check which modifiers can roll on your chosen base.",
  ],
  "/database/unique-items": [
    "PoE 2 Unique Items",
    "PoE 2 Unique Items - Gear Bases, Modifiers and Boss Drops",
    "Find PoE 2 unique items by name or equipment slot. Check the base type, read each modifier and look for known boss drops before you start farming.",
  ],
  "/database/skill-gems": [
    "PoE 2 Skill Gems",
    "PoE 2 Skill Gems - Active Skills, Spirit Gems and Effects",
    "Search PoE 2 skill gems by tag or damage type. Read skill effects, check costs at different levels and see which builds use your favourite attacks or spells.",
  ],
  "/database/support-gems": [
    "PoE 2 Support Gems",
    "PoE 2 Support Gems - Effects and Skill Restrictions",
    "Browse PoE 2 support gems by tag. Read how each support changes a skill and check its restrictions before you spend an uncut gem on your next setup.",
  ],
  "/database/modifiers": [
    "PoE 2 Item Modifiers",
    "PoE 2 Item Modifiers - Prefixes, Suffixes and Affix Groups",
    "Filter PoE 2 item modifiers by equipment base and item level. Check affix ranges, pin the stats you want and spot shared groups before you start crafting.",
  ],
  "/database/currency": [
    "PoE 2 Currency",
    "PoE 2 Currency - Crafting Orbs, Essences and Their Effects",
    "Look up PoE 2 currency by name or type. Check what an orb can change, which items it works on and how to use essences, omens and other crafting materials.",
  ],
  "/database/bosses": [
    "PoE 2 Bosses",
    "PoE 2 Bosses - Campaign Locations, Endgame Keys and Drops",
    "Find PoE 2 bosses by name, act or area. Check which encounters grant permanent bonuses and what you need to enter endgame fights for specific drops.",
  ],
  "/database/bosses/campaign": [
    "PoE 2 Campaign Bosses",
    "PoE 2 Campaign Bosses - Act Locations and Permanent Rewards",
    "Track PoE 2 campaign bosses across six acts. Check the area level, find optional encounters and see which fights unlock permanent bonuses for your character.",
  ],
  "/database/bosses/endgame": [
    "PoE 2 Endgame Bosses",
    "PoE 2 Endgame Bosses - Entry Requirements, Keys and Loot",
    "Look up PoE 2 endgame bosses by encounter or item name. Check entry keys, fight locations and difficulty requirements for the drops you want to farm.",
  ],
  "/pricing": [
    "Exile AI Pricing",
    "Exile AI Pricing - Free Questions and Monthly Plan",
    "Compare Exile AI pricing for Path of Exile 2 players. Check the daily free allowance, monthly price, renewal terms and how to cancel your subscription.",
  ],
  "/refunds": [
    "Exile AI Cancellation",
    "Exile AI Cancellation and Refund Policy for Monthly Plans",
    "Read the Exile AI cancellation and refund policy. Learn how to stop monthly renewals, request help with a payment and check the progress of a refund.",
  ],
  "/account": [
    "Exile AI Account",
    "Exile AI Account - Sign In, Manage Your Profile and Billing",
    "Sign in to your Exile AI account with Google or a username and password. Manage your profile, review billing and ask questions about Path of Exile 2.",
  ],
  "/legal/privacy-policy": [
    "Exile AI Privacy Policy",
    "Exile AI Privacy Policy - Accounts, Chat and Billing",
    "Read the Exile AI privacy policy to see how account details, chat requests, uploaded images and billing records are handled and how to request changes.",
  ],
  "/legal/terms-of-service": [
    "Exile AI Terms of Service",
    "Exile AI Terms of Service - Accounts and Subscriptions",
    "Read the Exile AI terms of service for account access, acceptable use, monthly subscriptions, billing and your responsibilities when using the site.",
  ],
  "/legal/copyright": [
    "Exile AI Copyright",
    "Exile AI Copyright - Game Artwork, Fan Guides and Reuse",
    "Read the Exile AI copyright notice for Path of Exile 2 artwork, names, original guides and site content. Learn how to report a rights concern by email.",
  ],
  "/legal/about-us": [
    "About Exile AI",
    "About Exile AI - Build Planning for Path of Exile 2",
    "Learn about Exile AI, an independent Path of Exile 2 fan site for planning builds, finding boss rewards and checking gear as you progress through Wraeclast.",
  ],
  "/legal/contact-us": [
    "Contact Exile AI",
    "Contact Exile AI - Account, Billing and Game Guide Support",
    "Contact Exile AI for help with your account, subscription or a website issue. Find out what to include when reporting an error in a Path of Exile 2 guide.",
  ],
};
export const records = Object.fromEntries(
  Object.entries(entries).map(([url, [keyword, title, description]]) => [
    url,
    { keyword, title, description },
  ]),
);
export function tdk(path) {
  const value = records[path] || detailData[path];
  if (!value) throw new Error("Missing page metadata for " + path);
  return value;
}
export const pageLabels = {
  "/database/items": "Weapons, Armour and Equipment Bases",
  "/database/unique-items": "Base Types, Mods and Drops",
  "/database/skill-gems": "Active Skills and Spirit Gems",
  "/database/support-gems": "Effects and Restrictions",
  "/database/modifiers": "Prefixes and Suffixes",
  "/database/currency": "Crafting Orbs and Materials",
  "/builds": "Leveling and Gear Guides",
};

const pageDescriptions = {
  "/database/items":
    "Compare weapons and armour by slot, level and base type. Check base damage, defences and requirements before choosing your next upgrade.",
  "/database/unique-items":
    "Look up unique equipment by slot. Compare base types, read special modifiers and check known boss drops before you farm.",
  "/database/skill-gems":
    "Search attacks, spells and Spirit gems by tag. Check skill effects, costs and level requirements before changing your setup.",
  "/database/support-gems":
    "Check how each support changes a skill. Compare gem tags and read restrictions before cutting a gem for your build.",
  "/database/modifiers":
    "Search prefixes and suffixes by equipment base. Check item levels, stat ranges and shared groups before crafting.",
  "/database/currency":
    "Find orbs, essences and crafting materials. Check what each currency changes and which items you can use it on before crafting.",
  "/builds":
    "Browse leveling and endgame guides by class. Compare opening skills and gear priorities before you choose your next character.",
};

export function metadataFor(path, page = 1, index = true) {
  const meta = tdk(path);
  const { keyword } = meta;
  const paged = page > 1 && pageLabels[path];
  const name = paged
    ? keyword + " - " + pageLabels[path] + " - Page " + page
    : meta.title;
  const description = paged
    ? keyword + ", page " + page + ". " + pageDescriptions[path]
    : meta.description;
  const url = origin + path + (page > 1 ? "?page=" + page : "");
  const image = origin + "/images/og-image.png";
  return {
    title: name,
    description,
    keywords: [keyword, "Path of Exile 2", "Exile AI"],
    alternates: { canonical: url },
    robots: { index, follow: path !== "/account" },
    openGraph: {
      title: name,
      description,
      url,
      siteName: "Exile AI",
      type: "website",
      locale: "en_US",
      images: [
        {
          url: image,
          width: 1200,
          height: 630,
          alt: "Exile AI – Path of Exile 2 tools",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: name,
      description,
      images: [image],
    },
  };
}
