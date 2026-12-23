import { weapon } from "../app/player-tools/checks.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import {
  checkCoverage,
  compilePlayerIndex,
  playerDiff,
} from "./player-index.mjs";
import { prepareTools } from "../app/player-tools/context.mjs";
import { rank, recipesFor, analyse } from "../app/player-tools/engine.mjs";

const json = (file) => JSON.parse(fs.readFileSync(file));
const id = json("data/active.json").id;
const dir = "data/releases/" + id + "/";
const catalog = json(dir + "catalog.json"),
  index = json(dir + "player-index.json");
const data = prepareTools(catalog, index);
assert.throws(
  () => prepareTools(catalog, { ...index, id: "other" }),
  /Mismatched/,
);
assert.throws(
  () => checkCoverage(index, { counts: { recipes: 1 } }),
  /unexpected drop/,
);
const tree = {
  nodes: {
    a: { skill: 1, name: "X", stats: ["X"], recipe: ["Oil", "Oil", "Oil"] },
    b: { skill: 2, name: "Y", stats: ["Y"], recipe: ["Oil", "Oil", "Oil"] },
  },
};
const minimal = {
  nodes: [{ id: 1 }, { id: 2 }],
  entries: [{ kind: "currency", name: "Oil" }],
};
assert.throws(() => compilePlayerIndex(minimal, tree), /Duplicate recipe/);
tree.nodes.b.recipe[0] = "Missing";
assert.throws(() => compilePlayerIndex(minimal, tree), /Unresolved liquid/);
assert.equal(
  new Set(data.recipes.map((r) => r.liquids.join("|"))).size,
  data.recipes.length,
);
const pinned = id === "repoe-1-0-0-5-3-73854d1d";
const first = data.recipes[0];
assert.deepEqual(recipesFor(data.recipes, "", first.liquids), [first]);
const sorted = rank(data.bases, "energy_shield", "Body Armour");
assert(
  sorted.length &&
    sorted.every(
      (b, i) => !i || b.energy_shield <= sorted[i - 1].energy_shield,
    ),
);
// Balance numbers and named recipes belong to this release only.
if (pinned) {
  const fear = "Concentrated Liquid Fear";
  assert.deepEqual(
    [1, 2, 3].map(
      (n) => recipesFor(data.recipes, "", Array(n).fill(fear)).length,
    ),
    [99, 10, 1],
  );
  assert.equal(
    recipesFor(data.recipes, "", [fear, fear, fear])[0].name,
    "Necrolyte",
  );

  const liquids = [
    "Liquid Envy",
    "Concentrated Liquid Suffering",
    "Concentrated Liquid Isolation",
  ];
  const result = recipesFor(data.recipes, "", liquids);
  assert.equal(result.length, 1);
  assert.equal(result[0].name, "Cataclysm");
  assert.equal(
    recipesFor(data.recipes, "", [liquids[0], liquids[2], liquids[1]])[0].name,
    "Right Hand of Darkness",
  );
  assert.equal(
    recipesFor(data.recipes, "Devastation", []).filter(
      (r) => r.name === "Devastation",
    ).length,
    2,
  );
  assert.deepEqual(
    playerDiff(index, { ...index, recipes: index.recipes.slice(1) }).removed,
    [index.recipes[0].id],
  );
  const best = rank(data.bases, "energy_shield", "Body Armour");
  assert.equal(best[0].name, "Vile Robe");
  assert.equal(best[0].energy_shield, 171);
  assert(
    !rank(data.bases, "energy_shield", "Body Armour", 64).some(
      (b) => b.name === "Vile Robe",
    ),
  );
  const sample =
    "Item Class: Body Armours\nRarity: Rare\nDusk Shell\nVile Robe\n--------\nItem Level: 79\n--------\n";
  const affix = '{ Suffix Modifier "of the Pupil" }\n+6 to Intelligence';
  const parse = (text) => analyse(text, data.bases, data.pools, data.mods);
  const item = parse(sample + affix);
  assert.deepEqual(item.free, { prefix: 3, suffix: 2 });
  assert(!item.candidates.some((m) => m.group === "Intelligence"));
  const top = (m) => m.id === "mod:LocalIncreasedEnergyShield11";
  assert(item.candidates.some(top));
  const {
    nextCraft,
    clipboardIssue,
    craftingBases,
    modifierLines,
    incompleteRolls,
  } = await import("../app/player-tools/plan.ts");
  const good = sample + affix;
  const bow =
    sample.replace("Vile Robe", "Gemini Bow") +
    '{ Prefix Modifier "Squire\'s" }\n18% increased Physical Damage\n+17 to Accuracy Rating';
  const dual = parse(bow),
    pool = data.pools[dual.base.pool].map((i) => data.mods[i]);
  assert.ok(dual.affixes[0].group);
  assert.deepEqual(modifierLines(bow), [
    ["18% increased Physical Damage", "+17 to Accuracy Rating"],
  ]);
  assert.equal(incompleteRolls(dual, pool, modifierLines(bow)), false);
  assert.equal(
    incompleteRolls(dual, pool, modifierLines(bow.split("\n+17")[0])),
    true,
  );
  assert.equal(
    nextCraft(dual, dual.candidates[0], { incomplete: true }).orb,
    undefined,
  );
  assert.equal(
    nextCraft({ ...item, free: { prefix: 0, suffix: 0 } }, undefined, {
      needsGoal: true,
    }).title,
    "All rare slots are full",
  );
  assert.equal(clipboardIssue(good), "");
  assert.match(
    clipboardIssue(good.replace("{", "+25 to Strength\n--------\n{")),
    /header/,
  );
  assert.equal(
    clipboardIssue(
      good.replace("{", "+25 to Strength (implicit)\n--------\n{"),
    ),
    "",
  );
  assert.match(clipboardIssue(good + "\n" + good), /Multiple/);
  assert.match(clipboardIssue(good + "\nItem Level: 20"), /Conflicting/);
  assert.match(clipboardIssue(good + "\n--------\n+45 to Life"), /header/);
  assert.match(clipboardIssue(good.replace("Rare", "Normal")), /Normal/);
  assert.match(clipboardIssue(good.repeat(200)), /too long/);
  const ring = good.replace("Vile Robe", "Two-Stone Ring");
  const lookup = craftingBases(data.bases);
  // Use one synthetic advanced item per supported name and pool. An ordinary
  // rare must never receive an add-orb recommendation outside its candidate set.
  for (const base of lookup) {
    const pool = data.pools[base.pool].map((i) => data.mods[i]);
    if (!pool.length) continue;
    const first = pool[0];
    const side = first.side === "prefix" ? "Prefix" : "Suffix";
    const raw = [
      "Rarity: Rare",
      base.name,
      "--------",
      "Item Level: 100",
      "--------",
      "{ " + side + ' Modifier "' + first.name + '" }',
      first.text,
    ].join("\n");
    const parsed = analyse(raw, lookup, data.pools, data.mods);
    assert.equal(parsed?.base?.pool, base.pool, base.name);
    assert.equal(
      incompleteRolls(parsed, pool, modifierLines(raw)),
      false,
      base.name,
    );
    const candidates = new Set(parsed.candidates.map((m) => m.id));
    for (const target of pool) {
      assert.equal(
        Boolean(nextCraft(parsed, target).orb),
        candidates.has(target.id),
        base.name + " / " + target.id,
      );
    }
  }
  for (const recipe of data.recipes)
    assert.ok(
      recipesFor(data.recipes, "", recipe.liquids).includes(recipe),
      recipe.name,
    );
  assert.equal(
    analyse(ring, lookup, data.pools, data.mods).base.name,
    "Two-Stone Ring",
  );
  assert.equal(
    craftingBases([item.base, { ...item.base, pool: 999 }]).length,
    2,
  );
  assert.equal(
    nextCraft(item, undefined, { needsGoal: true }).title,
    "Choose an upgrade",
  );
  assert.equal(
    nextCraft(parse(good.replace("Rare", "Unique")), undefined).title,
    "Unsupported rarity",
  );
  assert.equal(
    nextCraft(parse(good.replace("Item Level: 79", "")), undefined).title,
    "Check item level",
  );
  const target = item.candidates.find(top);
  assert.equal(nextCraft(item, target).orb, "Exalted Orb");
  assert.equal(
    nextCraft(item, { ...target, group: "Intelligence" }).orb,
    undefined,
  );
  assert.equal(
    nextCraft({ ...item, level: 78 }, target).title,
    "Item level too low",
  );
  assert.equal(
    nextCraft(parse(sample + affix + "\nCorrupted"), target).orb,
    undefined,
  );
  assert.equal(
    nextCraft(parse(sample + "+6 to Intelligence"), target).orb,
    undefined,
  );
  const magic = parse(sample.replace("Rare", "Magic") + affix);
  assert.equal(nextCraft(magic, target).orb, "Orb of Augmentation");
  const suffix = item.candidates.find((m) => m.side === "suffix");
  assert.equal(nextCraft(magic, suffix).orb, "Regal Orb");
  assert.equal(
    nextCraft({ ...item, free: { prefix: 1, suffix: 0 } }, suffix).title,
    "No open suffix",
  );
  assert.equal(
    nextCraft({ ...item, rarity: "Normal", affixes: [] }, target, {
      blank: true,
    }).orb,
    "Orb of Transmutation",
  );
  assert(!parse(sample.replace("79", "78") + affix).candidates.some(top));
  assert.equal(parse(sample + "+6 to Intelligence").free, null);
  assert.equal(parse(sample + affix + "\nCorrupted").candidates.length, 0);
  assert.equal(
    parse(sample + affix.replace("Pupil", "Unknown")).candidates.length,
    0,
  );
  assert.equal(parse(sample + affix + "\n" + sample), null);
  assert.equal(
    parse(
      "Rarity: Rare\nAsh\nDesolate Crossbow\n--------\nPhysical Damage: 28-113\nElemental Damage: 9-9, 2-38\nAttacks per Second: 1.55",
    ).dps,
    154.225,
  );
}
registerHooks({
  resolve(s, c, next) {
    return next(
      c.parentURL?.includes("/app/") && s.startsWith(".") && !/\.\w+$/.test(s)
        ? s + ".ts"
        : s,
      c,
    );
  },
});
const { db } = await import("../app/db.ts");
if (pinned) {
  const {craftAdvice}=await import("../app/player-tools/craft-advice.ts");
  const rare='Rarity: Rare\nVile Robe\n--------\nItem Level: 79\n--------\n{ Suffix Modifier "of the Pupil" }\n+6 to Intelligence';
  const magic=rare.replace("Rare","Magic");
  const advice=(q,t=rare)=>craftAdvice(q+"\n"+t,data,id);
  assert.deepEqual(advice("How do I add a life prefix?").options[0].cost,["Exalted Orb"]);
  assert.deepEqual(advice("How do I add a life prefix?",magic).options[0].cost,["Orb of Augmentation"]);
  assert.deepEqual(advice("How do I add a fire resistance suffix?",magic).options[0].cost,["Regal Orb"]);
  assert.ok(advice("Life prefix?",magic).options.some(o=>o.cost?.includes("Essence of the Body")));
  assert.ok(advice("Life prefix?").options.some(o=>o.cost?.includes("Omen of Sinistral Exaltation")));
  assert.ok(advice("Fire resistance rune?").options.some(o=>o.cost?.includes("Desert Rune")));
  assert.ok(advice("Fracturing Orb?").options.some(o=>o.unavailable==="Fracturing Orb"));
  assert.equal(advice("Chaos Orb?").options[0].cost[0],"Chaos Orb");
  assert.match(advice("Life prefix?",rare+"\nCorrupted").stop,/outside/);
  assert.ok(advice("Life prefix?",rare+"\nItem Level: 50").stop);
  assert.ok(advice("Life prefix?",rare.replace("of the Pupil","Unknown")).stop);
  assert.ok(advice("Life prefix?",rare.replace("79","0")).stop);
  assert.match(advice("Life prefix?").odds,/unknown/i);
}
{
  const sim = await import("../app/player-tools/simulation.ts");
  const mod = (id, side) => ({ id, side, group: id, level: 10, name: id });
  const p = mod("Life", "prefix"),
    q = mod("Armour", "prefix"),
    s = mod("Speed", "suffix"),
    t = mod("Fire", "suffix");
  const start = { rarity: "Normal", affixes: [] };
  const { steps } = sim.route(start, [p, q, s, t], 10);
  assert.deepEqual(
    steps.map((x) => x.orb),
    [sim.transmute, sim.augment, sim.regal, sim.exalt],
  );
  assert.deepEqual(
    steps.map((x) => x.roll),
    [p, s, q, t],
  );
  const magic = sim.advance(start, steps[0]);
  assert.deepEqual(sim.possibleRolls(magic, steps[1], [q, s], 10, false), [s]);
  assert.deepEqual(sim.possibleRolls(start, steps[0], [p, q, s], 10, true), [
    p,
    q,
  ]);
  assert.equal(sim.route(magic, [p], 10).done.length, 1);
  assert.equal(
    sim.route(magic, [{ ...q, group: "Armour, Life" }], 10).blocked.length,
    1,
  );
  assert.equal(sim.route(start, [p], 9).steps.length, 0);
  const fullSide = { rarity: "Rare", affixes: [p, q, mod("Mana", "prefix")] };
  assert.equal(
    sim.route(fullSide, [mod("Other", "prefix")], 10).blocked.length,
    1,
  );
  const history = [...steps, { ...steps[3], omen: "unknown" }];
  const prices = (n) => (n === "unknown" ? undefined : 2);
  assert.equal(sim.bill(history, prices).total, 10);
  assert.deepEqual(sim.bill(history, prices).missing, ["unknown"]);
  assert.equal(sim.bill(history.slice(0, -1), prices).total, 8);
  assert.equal(start.affixes.length, 0);
  const rare = { rarity: "Rare", affixes: [q] };
  const miss = { ...p, id: "lowerLife" };
  const afterMiss = sim.planState(
    rare,
    { goals: [p], history: [{ rarity: "Rare", orb: sim.exalt, roll: miss }] },
    10,
  );
  assert.equal(afterMiss.plan.blocked.length, 1);
  assert.equal(afterMiss.reason(mod("Mana", "prefix")), "");
  assert.match(afterMiss.reason(p), /Already/);
  assert.match(afterMiss.reason(miss), /group/);
  const normalPlan = sim.planState(start, { goals: [p, s], history: [] }, 10);
  assert.equal(normalPlan.reason(q), "");
  const hitOther = sim.planState(
    start,
    { goals: [p, s], history: [{ ...steps[0], roll: s }] },
    10,
  );
  assert.deepEqual(hitOther.plan.done, [s]);
  assert.deepEqual(
    hitOther.plan.steps.map((x) => x.orb),
    [sim.augment],
  );
  assert.equal(hitOther.plan.steps[0].roll, p);
  const fullMagic = { rarity: "Magic", affixes: [p, s] };
  const regalStep = sim.nextStep(fullMagic, q, 10);
  assert.equal(regalStep.orb, sim.regal);
  assert.deepEqual(
    sim.possibleRolls(fullMagic, regalStep, [p, s, q, t], 10, true),
    [q],
  );
  for (const rate of [undefined, 0, -1, NaN, Infinity]) {
    const missing = sim.bill(history, () => rate);
    assert.equal(missing.priced, false);
    assert.equal(missing.missing.length, 5);
    assert.equal(missing.total, 0);
  }
  const quoted = sim.bill(history, (n) => (n === "unknown" ? 1.5 : 0.25));
  assert.equal(quoted.total, 2.75);
  assert.equal(quoted.lines.find((l) => l.name === sim.exalt).qty, 2);
  assert.equal(sim.bill(history.slice(0, -1), () => 0.25).total, 1);
}
{
  const { weekly } = await import("../app/player-tools/weekly.ts");
  const end = 168 * 3600,
    a = { name: "A" },
    b = { name: "B" };
  const input = {
    end,
    labels: ["League", "a", "b"],
    hours: { 0: [0, 1, 2, 15, 30], 3600: [0, 2, 1, 6, 3] },
  };
  const coins = new Map([
    ["a", a],
    ["b", b],
  ]);
  const result = weekly(input, { end, coins: [a, b] }, coins);
  assert.deepEqual(result.coverage, [2, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(result.leagues[0].pairs[0].slice(0, 4), [0, 1, 18, 36]);
  assert.equal(weekly(input, { end: end + 3600 }, coins), undefined);
}
const {modifierEvidence} = await import("../app/build-rules.ts");
const search = (q) => db().search(q)[0];
{
  const {byId} = db();
  const bases = [...byId.values()].filter(b => b.kind === "items" && b.props.Rarity === "Base");
  let checked = 0;
  for (const base of bases) {
    const mods = modifierEvidence(base, "ilvl 50 suffix", byId);
    for (const m of mods) {
      assert.ok(base.links.includes(m.id));
      assert.equal(m.type, "suffix");
      assert.ok(m.props["Required level (export)"] <= 50);
      checked++;
    }
  }
  assert.ok(checked > 0);
  console.log("Verified modifier selection across", bases.length, "bases and", checked, "sampled suffixes");
  if (pinned) {
    const robe = bases.find(b => b.name === "Vile Robe");
    const gates = q => modifierEvidence(robe, q, byId).map(m => m.props["Required level (export)"]);
    assert.deepEqual(gates("flat ES ilvl 78").slice(0,2), [79,70]);
    assert.deepEqual(gates("life prefix ilvl 50").slice(0,3), [80,46,54]);
    assert.deepEqual(gates("fire resistance suffix ilvl 50").slice(0,3), [82,48,60]);
  }
}
assert.equal(db().playerTools?.commit, index.commit);
assert(
  search("How do I anoint node " + first.id + "?").body.includes(
    first.liquids.join(" → "),
  ),
);
assert(
  search("Which chest base has the highest ES?").body.includes(
    sorted[0].name + " " + sorted[0].energy_shield,
  ),
);
if (pinned) {
  assert.match(
    search("Which chest base has the highest ES?").body,
    /Vile Robe 171/,
  );
  assert.match(
    search("If I focus on pure ES on my gear, which INT armor bases are best?")
      .body,
    /Vile Robe 171/,
  );
  assert.match(
    search("How do I anoint Cataclysm?").body,
    /Liquid Envy → Concentrated Liquid Suffering/,
  );
  assert.match(
    search("Can ilvl 78 Vile Robe roll T1 flat ES?").body,
    /not met/,
  );
  assert.match(
    search(
      'Rarity: Rare\nVile Robe\n--------\nItem Level: 79\n--------\n{ Suffix Modifier "of the Pupil" }\n+6 to Intelligence',
    ).body,
    /Open prefixes 3, open suffixes 2/,
  );
}
assert(
  !db()
    .search("How do I anoint Cataclysm?", { patch: "0.1.0" })
    .some((e) => e.id.startsWith("player-tool:")),
);

const roll =
  "Physical Damage: 10-20 (augmented)\nElemental Damage: 2-4, 1-9\nCold Damage: 2-4\nChaos Damage: 3-5\nAttacks per Second: 2.00 (augmented)";
const pairText = "Rarity: Rare\n"+roll+"\nRarity: Rare\n"+roll.replace("2.00", "1.00");
assert.match(search(pairText).body, /Weapon 1 displayed DPS 54\.00.*Weapon 2 displayed DPS 27\.00/);
assert.ok(!db().search(pairText+"\nRarity: Rare").some(e=>e.id.startsWith("player-tool:")));
assert.deepEqual(weapon(roll), {
  physical: 30,
  elemental: 16,
  chaos: 8,
  total: 54,
  aps: 2,
});
assert.equal(weapon(roll.replace("10-20", "20-10")), null);
assert.equal(weapon(roll.replace("2.00", "0")), null);
assert.equal(weapon(roll + "\n" + roll), null);
assert.equal(weapon(roll.replace("2.00", "0.00000001")), null);
assert.equal(weapon(roll.replace("10-20", "10-" + "9".repeat(22))), null);
assert.equal(weapon(roll + " ".repeat(16000)), null);
const { summarize, exchange, marketPair } =
  await import("../app/player-tools/prices.ts");
const { quality } = await import("../app/player-tools/rating.ts");
const { playerTools } = await import("../app/player-tools/menu.ts");
const paths = playerTools.map((t) => t.href);
assert.deepEqual(paths, ["/tools/item-analyzer", "/tools/anoint-calculator"]);
const { additions } = await import("../app/directory.ts");
const { redirects } = await import("../seo/tdk.js");
assert.deepEqual(
  Object.keys(additions)
    .filter((p) => p.startsWith("/tools/"))
    .sort(),
  [...paths].sort(),
);
assert.equal(redirects["/tools/gear-score"], "/tools/item-analyzer");
assert.equal(
  redirects["/database/best-bases"],
  "/database/items?view=rankings",
);
assert.equal(
  redirects["/tools/waystone-checker"],
  "/guides/poe-2-endgame-atlas-waystones#map-checker",
);
assert.equal(additions["/market"], "Market");
assert.equal(redirects["/tools/weapon-dps"], paths[0]);
assert.equal(redirects["/tools/currency-calculator"], "/market");
for (const path of paths) assert.ok(!redirects[path]);
const { scan, assess, commonMods, combinations, builds } =
  await import("../app/player-tools/hazards.ts");
for (const build of builds)
  assert.ok(assess(commonMods, build).every((r) => r.level !== "Unrated"));
assert.equal(
  combinations(["Additional Projectiles", "Temporal Chains"]).length,
  1,
);
assert.deepEqual(combinations(["Additional Projectiles"]), []);
const { ranked, targets, recipeCost, shortage } =
  await import("../app/player-tools/browse.ts");
const { compileMaterials } = await import("./player-materials.mjs");
const pack = compileMaterials(".", id);
assert.deepEqual(json("data/player-materials.json"), pack);
const { readStats, potential, materialOptions, runeEffect } =
  await import("../app/player-tools/gear.ts");
const stats = readStats(
  "Energy Shield: 270 (augmented)\nItem Level: 80\n+25(21-30)% to Fire and Cold Resistances\n+5% to all Elemental Resistances\n+15 to all Attributes\n+10 to Intelligence\n+85 to maximum Energy Shield",
);
assert.equal(stats.get("Energy Shield"), 270);
assert.equal(stats.get("Fire resistance (%)"), 30);
assert.equal(stats.get("Cold resistance (%)"), 30);
assert.equal(stats.get("Lightning resistance (%)"), 5);
assert.equal(stats.get("Intelligence"), 25);
assert.equal(
  runeEffect("Bow", { bow: "specific", weapon: "general" }),
  "specific",
);
assert.equal(runeEffect("Ring", { armour: "bad" }), "");
assert.deepEqual(shortage(["a", "a", "b"], { a: 1, b: 1 }), ["a"]);
for (const r of data.recipes) {
  const stock = {};
  for (const n of r.liquids) stock[n] = (stock[n] ?? 0) + 1;
  assert.deepEqual(shortage(r.liquids, stock), []);
  stock[r.liquids[0]]--;
  assert.deepEqual(shortage(r.liquids, stock), [r.liquids[0]]);
}
if (pinned) {
  const liquids = [
    "Liquid Envy",
    "Concentrated Liquid Suffering",
    "Concentrated Liquid Isolation",
  ];
  assert.equal(
    data.recipes.filter(
      (r) =>
        !shortage(r.liquids, Object.fromEntries(liquids.map((n) => [n, 1])))
          .length,
    ).length,
    5,
  );
  const robe = data.bases.find((b) => b.name === "Vile Robe");
  const pool = data.pools[robe.pool].map((i) => data.mods[i]);
  const current = pool.find((m) => m.name === "Incandescent");
  const assessment = potential(current, pool, 78);
  assert.equal(assessment.rank, 2);
  assert.equal(assessment.canImprove, false);
  assert.equal(potential(current, pool, 79).canImprove, true);
  const life = pool.find(
    (m) => /to maximum Life$/.test(m.text) && !m.text.includes("\n"),
  );
  const options = (rarity, occupied = []) =>
    materialOptions(pack.rows, robe.type, rarity, life, pool, occupied);
  assert(options("Magic").some((r) => r.name === "Essence of the Body"));
  assert(
    !options("Magic", [life.group]).some(
      (r) => r.name === "Essence of the Body",
    ),
  );
  assert(!options("Rare").some((r) => r.kind === "upgrade"));
  assert.deepEqual(
    options("Rare")
      .filter((r) => r.kind === "omen")
      .map((r) => r.name),
    ["Omen of Sinistral Exaltation"],
  );
  assert(!options("Normal").some((r) => r.kind === "omen"));
}
const shields = ranked(data.bases, "Body Armour", "energy_shield", 65, false);
assert.ok(
  shields.length &&
    shields.every(
      (b, i) =>
        b.level <= 65 &&
        b.energy_shield > 0 &&
        (!i || b.energy_shield <= shields[i - 1].energy_shield),
    ),
);
const hybrid = ranked(data.bases, "Body Armour", "level", 100, true);
assert.ok(
  hybrid.length &&
    hybrid.every(
      (b) =>
        [b.armour, b.evasion, b.energy_shield, b.ward].filter(Boolean).length >
        1,
    ),
);
const groups = targets(data.mods, "Life");
assert.ok(
  groups.length &&
    groups.every((g) =>
      g.every(
        (m, i) =>
          m.side === g[0].side &&
          m.group === g[0].group &&
          /life/i.test(m.text) &&
          (!i || m.level <= g[i - 1].level),
      ),
    ),
);

const stone =
  "Item Class: Waystones\nRarity: Rare\nWaystone (Tier 10)\n--------\nMonsters fire 2 additional Projectiles\nUnknown modifier";
assert.equal(scan(stone, "Melee", "")[0].level, "Avoid");
assert.equal(scan(stone, "Spell", "")[0].level, "Watch");
assert.equal(scan(stone, "Spell", "")[1].level, "Unrated");
assert.equal(scan(stone, "Spell", "PROJECTILES")[0].level, "Avoid");
assert.equal(scan(stone + "\nUnidentified", "Melee", ""), null);
assert.equal(scan(stone + "\n" + stone, "Melee", ""), null);
assert.equal(scan(stone.replace("Waystones", "Bows"), "General", ""), null);
for (const line of [
  "Monsters reflect 12% of Physical Damage",
  "Players have no Life or Mana Regeneration",
  "Players take 10 Chaos Damage per second",
])
  assert.equal(assess([line], "General")[0].level, "Avoid");
assert.equal(
  assess(["Monsters have +15% Critical Damage Bonus"], "General")[0].level,
  "Watch",
);
const coins = new Map(
  ["a", "Exalted Orb", "b", "c"].map((name) => [name, { name }]),
);
const end = 48 * 3600;
const testBook = summarize(end, coins, (h) =>
  h === 0 || h === end - 3600
    ? {
        a: {
          league: "L",
          hour: h,
          pair: ["a", "Exalted Orb"],
          volumes: [2, h ? 8 : 4],
        },
        b: {
          league: "L",
          hour: h,
          pair: ["b", "Exalted Orb"],
          volumes: [1, 2],
        },
        c: {
          league: "L",
          hour: h,
          pair: ["c", "Exalted Orb"],
          volumes: [0, 20],
        },
        d: { league: "Q", hour: h, pair: ["a", "b"], volumes: [1, 100] },
      }
    : undefined,
);
const { quote } = exchange(testBook, "L");
assert.equal(quote("a", "b").rate, 2);
assert.equal(recipeCost(["a", "a", "b"], "b", quote), 5);
assert.ok(Number.isNaN(recipeCost(["a", "a", "c"], "b", quote)));
assert.equal(quote("a", "b").via, "Exalted Orb");
assert.equal(quote("b", "a").rate, 0.5);
assert.equal(quote("a", "c"), null);
assert.deepEqual(
  marketPair(exchange(testBook, "Q"), "Exalted Orb", "Divine Orb"),
  { unit: "a", source: "b" },
);
assert.deepEqual(
  marketPair(exchange(testBook, "missing"), "Exalted Orb", "Divine Orb"),
  { unit: "", source: "" },
);
assert.equal(exchange(testBook, "Q").quote("a", "b").rate, 100);
assert.equal(exchange(testBook, "L", 0, 4).quote("a", "b").rate, 1);
const w =
  "Physical Damage: 110-110\nQuality: +10%\nFire Damage: 20-20\nAttacks per Second: 1";
assert.equal(quality(w).total, 140);
assert.equal(quality(w + "\nQuality: +12%"), null);
assert.equal(quality(w + "\n  Corrupted"), null);
assert.equal(quality(w + "\nCorrupted"), null);
assert.equal(quality(w.replace("+10%", "+20%")), null);
console.log("Player tools OK", id, index.counts);
