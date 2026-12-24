import { readFileSync } from "node:fs";
import { validateSpirit } from "./build-spirit.mjs";
import assert from "node:assert/strict";
import {
  currencyStatus,
  unavailableCurrency,
} from "../app/currency-availability.mjs";
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const slug = (g) => g.source.split("/").at(-1);
const rituals = [
  "Grim Portents",
  "Grave Tidings",
  "Desert Omens",
  "Ash and Bone",
  "Savage Wilds",
  "Blood Offerings",
  "Blood in the Water",
  "Tidal Omens",
];
const trials = [
  ["Ngamahu", "Strength", "Fire"],
  ["Tasalio", "Intelligence", "Cold"],
  ["Tawhoa", "Dexterity", "Lightning"],
];
const trialReward =
  trials
    .map(
      ([name, attr, res]) =>
        name + " offers +5 " + attr + " or +5% " + res + " Resistance",
    )
    .join(". ") + ".";
const water =
  "Destroy the roach nests on the waterwheel in The Cisterns. Return to Elwynian and use the Mysterious Vial";
const navali = "Pay respects at Navali's Rest in the Eye of Hinekora";
const dual =
  "Two Hungering Longswords require a way to wield two-handed swords in one hand. Giant's Blood triples martial weapon attribute requirements and halves the inherent Life from Strength. Check both weapons after allocating it. Keep a single two-handed sword until you meet the requirements.";
const signature = (s) => JSON.stringify([s.gear, s.skills, s.priorities]);
const weaponNames = (s) =>
  s.gear
    .filter((n) => /, Weapon [12]$/.test(n))
    .map((n) => n.slice(0, n.lastIndexOf(", ")));
const optionalMoves = new Map([
  ["earthshatter-warbringer", "Shield Charge"],
  ["plant-oracle-druid", "Pounce"],
]);

// Only repair known import patterns. New source formats must pass review independently.
export function reviewGuides(guides) {
  return guides.map((g) => {
    const key = slug(g);
    let stages = g.stages.map((s) => {
      const weapons = weaponNames(s);
      const move = optionalMoves.get(key);
      if (
        move &&
        weapons.length === 1 &&
        (move === "Pounce" ? / Staff$/ : / Maul$/).test(weapons[0])
      )
        return { ...s, skills: s.skills.filter((n) => n !== move) };
      if (
        key === "cyclone-duelist-endgame" &&
        weapons.length === 2 &&
        weapons.every((n) => n === "Hungering Longsword")
      )
        return { ...s, requirement: dual };
      return s;
    });
    if (
      key === "trap-shadow-infiltrator-endgame" &&
      stages.length > 1 &&
      new Set(stages.map(signature)).size === 1
    )
      stages = [{ ...stages[0], stage: "Endgame trap setup" }];
    return { ...g, stages };
  });
}

export function reviewQuests(records) {
  return records.map((r) => {
    let { title, body } = r;
    if (r.id.startsWith("bulk:gameplay:quest:")) {
      if (rituals.includes(title))
        body = body.replace(
          "Complete Rituals in these areas:{0}.",
          "Open your quest tracker and check the areas listed for this Ritual quest. Complete the Ritual encounters in each listed area, then check the tracker for any unfinished areas.",
        );
      if (
        title === "Restoring the Supply" &&
        body.endsWith("Speak to Elwynian about the Well.")
      )
        body += " " + water + ".";
    }
    if (r.id.startsWith("bulk:gameplay:reward:")) {
      if (
        title === "Act 4 permanent reward — Halls of the Dead" &&
        body.includes("Trial of Ngkanu.")
      )
        body =
          "Location: Halls of the Dead. Objective: Complete the three trials. Reward listed: " +
          trialReward;
      if (
        title === "Act 4 permanent reward — Halls of the Dead" &&
        body.includes("Navali's Rest.")
      ) {
        title = "Act 4 permanent reward — Eye of Hinekora";
        body =
          "Location: Eye of Hinekora. Objective: " +
          navali +
          ". Reward listed: 5% increased maximum Mana.";
      }
      if (title === "Act 5 permanent reward — The Cisterns")
        body = body.replace("Defeat Waterwheel.", water + ".");
    }
    return { ...r, title, body };
  });
}

export function validateContent({
  catalog = read(
    "data/releases/" + read("data/active.json").id + "/catalog.json",
  ),
  guides = read("data/build-guides.local.json"),
  records = read("data/gameplay-import.local.json"),
  rawBases,
} = {}) {
  const errors = [];
  const check = (ok, msg) => {
    if (!ok) errors.push(msg);
  };
  const items = new Map(
    catalog.entries
      .filter((e) => e.kind === "items" && e.props.Rarity === "Base")
      .map((e) => [e.name, e]),
  );
  // The compact public base list omits trap tools and talismans. Accept
  // reviewed trap names in packaged builds and verify against the raw export on publication.
  const traps = new Set([
    "Clamping Trap",
    "Medallion Trap",
    "Amphora Trap",
    "Masterwork Trap",
  ]);
  if (rawBases)
    for (const e of Object.values(rawBases)) {
      if (
        e.release_state === "released" &&
        ["TrapTool", "Talisman"].includes(e.item_class)
      )
        items.set(e.name, { type: e.item_class, props: e.properties ?? {} });
    }
  const gems = new Set(
    catalog.entries
      .filter((e) => e.kind === "skill-gems")
      .map((e) => e.name.trim().toLowerCase()),
  );
  const coins = catalog.entries.filter((e) => e.kind === "currency");
  for (const coin of unavailableCurrency) {
    const row = coins.find((e) => e.id === coin.id);
    check(
      !row || row.name === coin.name,
      "Currency identity changed: " + coin.name,
    );
    check(currencyStatus(coin) === "Unavailable", "Availability: " + coin.name);
  }
  validateSpirit(check, catalog.id);
  const plans = read("data/build-playbooks.json");
  const combos = read("data/build-interactions.json");
  const knownUniques = read("data/unique-details.json").items;
  const activeGems = catalog.entries.filter((e) => e.kind === "skill-gems");
  const supports = catalog.entries.filter((e) => e.kind === "support-gems");
  const bySlug = new Map(guides.map((g) => [slug(g), g]));
  check(
    Object.keys(plans).every((key) => bySlug.has(key)),
    "Playbook missing its guide",
  );
  check(bySlug.size === guides.length, "Duplicate guide URL");
  for (const key of [
    ...optionalMoves.keys(),
    "cyclone-duelist",
    "cyclone-duelist-endgame",
    "trap-shadow-infiltrator-endgame",
  ]) {
    check(bySlug.has(key), "Missing guide " + key);
  }
  const advice = readFileSync("app/BuildAdvice.tsx", "utf8");
  for (const g of guides) {
    const key = slug(g);
    const plan = plans[key];
    const combo = combos.builds[key];
    const support = supports.find((e) => e.name === combo?.support);
    check(
      combo?.note &&
        support &&
        activeGems.some(
          (e) => e.name === combo.skill && e.links.includes(support.id),
        ) &&
        g.stages.some((stage) => stage.skills.includes(combo.skill)) &&
        catalog.nodes.some((n) => n.branch && n.name === combo.node),
      "Review support and ascendancy: " + key,
    );
    for (const item of new Set(
      g.stages.flatMap((s) => s.gear.map((x) => x.split(", ")[0])),
    ))
      if (knownUniques[item.toLowerCase()])
        check(
          combos.uniques[item]?.trim(),
          "Missing unique interaction: " + item,
        );
    check(
      plan?.boss &&
        plan.packs &&
        plan.upgrade &&
        plan.order?.length > 0 &&
        new Set(plan.order).size === plan.order.length &&
        plan.order.every((slot) =>
          g.stages.some((s) => s.gear.some((x) => x.endsWith(", " + slot))),
        ) &&
        Object.keys(plan.steps).length === g.stages.length &&
        g.stages.every((s) => plan.steps[s.stage]?.trim()),
      "Missing build playbook: " + key,
    );
    const seen = new Set();
    if (
      [
        "earthshatter-warbringer",
        "plant-oracle-druid",
        "cyclone-duelist",
      ].includes(key)
    )
      check(g.stages.length === 6, g.title + " incomplete levelling route");
    if (key === "trap-shadow-infiltrator-endgame")
      check(
        g.stages.length === 1 &&
          g.stages[0].skills.includes("Shrapnel Trap") &&
          weaponNames(g.stages[0]).includes("Masterwork Trap"),
        g.title + " review trap setup",
      );
    if (key === "cyclone-duelist-endgame")
      check(
        g.stages.length === 2 && g.stages[1].requirement === dual,
        g.title + " review dual-wield transition",
      );
    check(
      /^https:\/\/poe2source\.com\/build-guides\/[a-z0-9-]+$/.test(g.source) &&
        g.stages.length,
      g.title + " missing source or stages",
    );
    for (const s of g.stages) {
      const where = g.title + " / " + s.stage + " — ";
      check(!seen.has(signature(s)), where + "duplicate loadout");
      seen.add(signature(s));
      check(
        s.gear.length && s.skills.length && s.stage.trim(),
        where + "empty stage",
      );
      const names = weaponNames(s);
      const weapons = names.map((n) => items.get(n));
      check(
        names.length > 0 && names.length <= 2,
        where + "missing or extra weapon slots",
      );
      names.forEach((n, i) =>
        check(
          weapons[i] || (!rawBases && traps.has(n)),
          where + "unknown weapon " + n,
        ),
      );
      const types = weapons.map((w) => w?.type);
      const skills = s.skills.map((n) => n.toLowerCase().trim());
      for (const skill of skills)
        check(gems.has(skill), where + "unknown skill " + skill);
      if (skills.includes("shield charge"))
        check(
          weapons.some(
            (w) => w && /Shield$/.test(w.type) && Number(w.props.armour) > 0,
          ),
          where + "Shield Charge needs an armoured shield",
        );
      if (skills.includes("pounce"))
        check(types.includes("Talisman"), where + "Pounce needs a talisman");
      if (skills.includes("cyclone"))
        check(
          types.includes("Two Hand Sword") ||
            types.filter((t) => t === "One Hand Sword").length === 2,
          where + "Cyclone requires swords",
        );
      if (
        types.some((t) => /^Two Hand (Sword|Mace|Axe)$/.test(t)) &&
        types.length > 1
      )
        check(
          s.requirement === dual &&
            names.every((n) => n === "Hungering Longsword"),
          where + "missing two-handed weapon requirement",
        );
      const move = optionalMoves.get(key);
      if (move)
        check(
          types[0] === (move === "Pounce" ? "Staff" : "Two Hand Mace"),
          where + "review weapon swap instructions",
        );
      check(
        !unavailableCurrency.some((c) =>
          JSON.stringify(s).toLowerCase().includes(c.name.toLowerCase()),
        ),
        where + "unavailable currency",
      );
      check(!/\{\d+\}/.test(JSON.stringify(s)), where + "placeholder");
    }
  }
  const route = bySlug.get("cyclone-duelist");
  check(
    route?.stages.every((s) => s.skills.includes("Charged Slash")) &&
      advice.includes(
        'href="/builds/guides/cyclone-duelist-endgame#stage-1"',
      ) &&
      bySlug
        .get("cyclone-duelist-endgame")
        ?.stages[0]?.skills.includes("Cyclone"),
    "Cyclone transition missing",
  );
  const quest = records.filter((r) => r.topic === "quests");
  const has = (title, ...parts) =>
    quest.some(
      (q) => q.title === title && parts.every((v) => q.body.includes(v)),
    );
  for (const r of quest) {
    check(
      !/\{\d+\}|Defeat Waterwheel|Trial of Ngkanu/i.test(
        r.title + " " + r.body,
      ),
      r.title + " invalid objective",
    );
    if (r.body.includes("Navali's Rest"))
      check(
        r.title.includes("Eye of Hinekora") &&
          !r.body.includes("Halls of the Dead"),
        r.title + " wrong Navali location",
      );
  }
  for (const [i, name] of rituals.entries())
    check(
      has(
        name,
        "Act " + (1 + Math.floor(i / 2)),
        "Recorded objective: ",
        "Ritual",
      ),
      "Ritual quest " + name,
    );
  check(
    has("Act 4 permanent reward — Halls of the Dead", trialReward),
    "Act 4 trial pairs",
  );
  for (const [name, attr, res] of trials)
    for (const [label, value] of [
      [attr, "+5 to " + attr],
      [res, "+5% to " + res + " Resistance"],
    ])
      check(
        has(
          "Permanent reward — " + label + " Tattoo of " + name,
          value,
          name + "'s trial",
        ),
        "Tattoo mismatch " + label,
      );
  check(
    has(
      "Act 4 permanent reward — Eye of Hinekora",
      navali,
      "5% increased maximum Mana",
    ) &&
      has(
        "Permanent reward — Eye of Hinekora",
        "Navali",
        "5% increased maximum Mana",
      ),
    "Navali reward",
  );
  check(
    has(
      "Act 5 permanent reward — The Cisterns",
      water,
      "5% increased maximum Life",
    ) && has("Restoring the Supply", water),
    "Waterwheel objective",
  );
  assert(!errors.length, "Content review required\n" + errors.join("\n"));
  return {
    guides: guides.length,
    stages: guides.flatMap((g) => g.stages).length,
    quests: quest.length,
    unavailable: coins.filter((e) => currencyStatus(e) === "Unavailable")
      .length,
  };
}
