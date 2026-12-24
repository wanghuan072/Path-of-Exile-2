import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { character, defaults } from "../app/tree-stats.ts";
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const catalog = read(
  "data/releases/" + read("data/active.json").id + "/catalog.json",
);
const points = new Map(catalog.nodes.map((p) => [p.id, p]));
const data = read("public/tree-data/character.json");
assert.equal(data.commit, catalog.commit);
assert.equal(data.version, catalog.version);
for (const v of ["0.5.5h", "0.5.5", "0.5.4", "0.5.2", "0.5.1", "0.4.0"]) {
  const patch = read("public/tree-data/" + v + ".json");
  assert.equal(patch.commit, catalog.commit);
  assert.equal(patch.version, v);
  assert.equal(
    new Set(patch.changes.map((c) => c.id)).size,
    patch.changes.length,
  );
  for (const c of patch.changes) {
    assert.equal(points.has(c.id), c.kind !== "Removed");
    assert.equal(!!c.before, c.kind !== "New");
    if (c.kind === "Changed") {
      assert(c.fields.length);
      const n = points.get(c.id);
      assert(c.added.every((id) => n.edges.includes(id)));
      assert(c.lost.every((id) => !n.edges.includes(id)));
    }
  }
}
const calc = (overrides = {}, options = {}) =>
  character({
    draft: { nodes: {} },
    hero: "Warrior",
    initial: [15, 7, 7],
    kit: [],
    set: "set1",
    data,
    points,
    ...overrides,
    settings: { ...defaults, ...options },
  });
const copied =
  "Item Class: Bows\nPhysical Damage: 40-60 (augmented)\nFire Damage: 10-20\nAttacks per Second: 2\nCritical Hit Chance: 5%";
assert.equal(calc({}, { weaponText: copied }).dps, 136.5);
assert(calc({}, { weaponText: copied + "\n" + copied }).unavailable);
assert(calc({}, { weaponText: "Bad input" }).unavailable);
assert.equal(
  calc({}, { extra: "+25% to all elemental resistances" }).defences[1]
    .resistance,
  -35,
);
const baseline = calc();
assert.deepEqual(
  [
    baseline.life,
    baseline.mana,
    baseline.evasion,
    baseline.stun,
    baseline.ailment,
  ],
  [1126, 404, 7, 1126, 563],
);
assert.equal(baseline.defences[1].taken, 1600);
const find = (name, kind) =>
  catalog.entries.find((e) => e.kind === kind && e.name === name);
const weapons = catalog.entries.filter(
  (e) => e.kind === "items" && data.gear[e.id]?.attack_time,
);
assert(weapons.length > 0);
for (const weapon of weapons) {
  const r = calc({ kit: [weapon] });
  assert(
    !r.unavailable && Number.isFinite(r.dps) && r.dps > 0,
    weapon.name + " " + r.dps,
  );
}
const spear = find("Runeforged Winged Spear", "items");
assert.equal(data.gear[spear.id].physical_damage_min, 0);
assert(Math.abs(calc({ kit: [spear] }).dps - 111.72) < 1e-6);
for (const weaponText of [
  copied.replace("5%", ""),
  copied.replace("40-60", "60-40"),
  copied + "\nFire Damage: 1-2",
  copied.replace("Fire Damage", "Elemental Damage"),
]) {
  assert(calc({}, { weaponText }).unavailable, weaponText);
}
assert.equal(calc({}, { extra: "+5% to maximum Life" }).life, baseline.life);
assert.equal(calc({}, { extra: "-100 to Armour" }).armour, 0);
const robe = find("Vile Robe", "items"),
  fire = find("Fireball", "skill-gems");
const spell = calc({ kit: [robe, fire] }, { gemLevel: 1 });
assert.equal(spell.es, 171);
assert.equal(spell.breakdown[1].dmg, 11);
assert.equal(spell.attack, false);
const boosted = calc(
  { kit: [robe, fire] },
  {
    gemLevel: 1,
    extra:
      "100% increased Fire Damage\n+10 to all Attributes\n+150% to Fire Resistance\n+20 to maximum Life\n10% increased maximum Energy Shield\n10% more Damage\nUnknown condition",
  },
);
assert.equal(boosted.life, 1166);
assert.equal(boosted.es, 188);
assert.equal(boosted.defences[1].resistance, 75);
assert(Math.abs(boosted.dps / spell.dps - 2.2) < 1e-6);
assert.equal(boosted.skipped.length, 1);
const shared = {
  draft: { nodes: { 1: "set1", 2: "set2", 3: "shared", 4: "ascendancy" } },
  points: new Map(
    [
      "+10 to Strength",
      "+7 to Intelligence",
      "+5 to any Attribute",
      "+20 to Spirit",
    ].map((body, i) => [i + 1, { name: "Test", body }]),
  ),
};
const one = calc(shared),
  two = calc({ ...shared, set: "set2" }, { choices: { 3: "Dexterity" } });
assert.deepEqual(
  [one.str, one.int, one.spirit, two.str, two.dex, two.int, two.spirit],
  [30, 7, 20, 15, 12, 14, 20],
);
const ci = catalog.nodes.find((p) => p.name === "Chaos Inoculation");
const immune = calc({ draft: { nodes: { [ci.id]: "shared" } } });
assert.equal(immune.life, 1);
assert.equal(immune.defences[4].immune, true);
const bow = find("Gemini Bow", "items"),
  arrow = find("Lightning Arrow", "skill-gems");
const shot = calc({ kit: [bow, arrow] });
assert(!shot.unavailable && shot.dps > 0 && shot.breakdown[3].dmg > 0);
assert(calc({ kit: [arrow] }).unavailable);
for (const [id, g] of Object.entries(data.gems)) {
  for (const lv of Object.keys(g.levels)) {
    const result = calc(
      { kit: [bow, { kind: "skill-gems", id }] },
      { gemLevel: +lv },
    );
    assert(
      Number.isFinite(result.dps) && result.dps >= 0,
      g.name + " level " + lv,
    );
  }
}
for (const n of catalog.nodes) {
  const r = calc({ draft: { nodes: { [n.id]: "shared" } } });
  assert(
    [
      r.str,
      r.dex,
      r.int,
      r.life,
      r.mana,
      r.armour,
      r.es,
      r.dps,
      ...r.defences.map((d) => d.ehp),
    ].every(Number.isFinite),
    "Node " + n.id,
  );
}
const near = (a, b) => assert(Math.abs(a - b) < 1e-6, a + " != " + b);
const equip = (...names) => ({ kit: names.map((name) => find(name, "items")) });
const kaom = calc(equip("Kaom's Heart"), { extra: "+100 to Spirit" });
assert.deepEqual([kaom.life, kaom.armour, kaom.spirit], [2626, 496, 0]);
const howa = calc(equip("Astramentis", "Hand of Wisdom and Action"), {
  weaponText: copied,
});
assert.deepEqual([howa.int, howa.dex, howa.es], [77, 77, 15]);
near(howa.speed, 2.06);
near(howa.breakdown[3].dmg, 16.5);
const switched = calc(
  equip("Call of the Brotherhood", "Hand of Wisdom and Action"),
  {
    weaponText: copied,
    rolls: { "Hand of Wisdom and Action · Intelligence": 25 },
  },
);
near(switched.breakdown[2].dmg, 11);
near(switched.breakdown[3].dmg, 0);
const ming = calc(equip("Ming's Heart", "Vile Robe"), { weaponText: copied });
near(ming.breakdown[4].dmg, 19.5);
assert.equal(ming.es, 120);
const sin = calc(equip("Original Sin"), {
  weaponText: copied,
  enemy: 50,
  conditions: { "Enemy in Presence": true },
});
near(sin.breakdown[4].dmg, 15);
near(sin.breakdown[1].dmg, 0);
const ail = {
  "Inflict Poison": true,
  "Inflict Ignite": true,
  "Inflict Bleeding": true,
};
const effects = calc(
  {},
  {
    weaponText: copied,
    conditions: ail,
    enemy: 50,
    extra: "Damage Penetrates 40% Fire Resistance",
  },
);
near(effects.dotRows[0].rate, 1.575);
near(effects.dotRows[1].rate, 5.25);
near(effects.dotRows[2].rate, 15.75);
assert.deepEqual(
  effects.dotRows.map((d) => d.duration),
  [5, 4, 8],
);
const flame = calc(equip("Blackflame"), {
  weaponText: copied,
  conditions: ail,
  wither: 10,
});
assert.equal(flame.dotRows[0].type, "Chaos");
near(flame.dotRows[0].rate, 3.15 * 1.8 * 1.5);
near(flame.dotRows[0].duration, 2);
near(
  calc(equip("Blackflame"), {
    weaponText: copied,
    conditions: ail,
    enemy: 75,
    separateChaos: true,
    chaosRes: 25,
  }).dotRows[0].rate,
  3.15 * 1.8 * 0.75,
);
const cutterKit = {
  kit: [find("Worldcutter", "skill-gems"), find("Shortsword", "items")],
};
assert.equal(calc(cutterKit).dotDps, 0);
near(
  calc(cutterKit, { stages: 3, conditions: { "Blood Stance": true } }).dotDps,
  calc(cutterKit, { conditions: { "Blood Stance": true } }).dotDps * 4,
);
near(
  calc(
    {},
    {
      weaponText: copied,
      extra:
        "Gain 10% of Physical Damage as Extra Fire Damage\nGain 50% of Fire Damage as Extra Chaos Damage",
    },
  ).breakdown[4].dmg,
  7.5,
);
const crimson = catalog.nodes.find((n) => n.name === "Crimson Assault");
const bleed = calc(
  { draft: { nodes: { [crimson.id]: "shared" } } },
  {
    weaponText: copied,
    conditions: ail,
    extra: "Bleeding you inflict deals damage 5% faster",
  },
).dotRows[2];
near(bleed.duration, 1 / 1.05);
near(bleed.rate, 15.75 * 2 * 1.5 * 1.05);
const extra =
  "30% increased Damage with Hits against Rare and Unique Enemies\n20% increased Attack Damage while moving";
const idle = calc({}, { extra, weaponText: copied });
near(idle.dps, 136.5);
assert.equal(idle.inactive.length, 2);
near(
  calc(
    {},
    {
      extra,
      weaponText: copied,
      conditions: {
        "Rare or unique enemy": true,
        Moving: true,
        "Shocked enemy": true,
      },
    },
  ).dps,
  136.5 * 1.5 * 1.2,
);
const contagion = find("Contagion", "skill-gems"),
  drain = find("Essence Drain", "skill-gems");
const dot = calc(
  { kit: [contagion] },
  {
    spreads: 3,
    extra:
      "100% increased Spell Damage\n50% increased Damage with Hits\n50% increased Cast Speed",
  },
);
near(dot.dotDps, (5635 / 60) * 8);
assert(!dot.hasHit);
near(dot.dps, 0);
const acrimony = find("Acrimony", "support-gems");
near(
  calc({ kit: [drain, acrimony] }, { links: { [drain.id]: [acrimony.id] } })
    .dotDps,
  454.8 * 1.2,
);
const linked = find("Deadly Poison II", "support-gems");
const poison = calc(
  { kit: [drain, linked] },
  { conditions: ail, links: { [drain.id]: [linked.id] } },
);
near(poison.dotRows[0].rate, 454.8);
near(poison.dotRows[1].rate, poison.hit * 0.4);
const flask = { kit: [find("Bleeding Concoction", "skill-gems")] };
const flaskResult = calc(flask);
near(flaskResult.speed, 850 / 714);
near(flaskResult.crit, 5);
near(flaskResult.breakdown[0].dmg, 448 * 2.18);
near(flaskResult.chances.Bleeding, 100);
near(calc(flask, { weaponText: copied }).hit, flaskResult.hit);
near(calc(flask, { weaponText: "broken paste" }).hit, flaskResult.hit);
const trigger = calc({ kit: [find("Thunderous Impact", "skill-gems")] });
assert(trigger.perUseOnly && trigger.hit > 0 && trigger.dps === 0);
const speedGems = Object.values(data.gems).filter(
  (g) => g.speedMod || g.speedLevels,
);
assert.equal(speedGems.length, 91);
assert.equal(Object.values(data.cycles).filter((c) => c.clip).length, 17);
near(
  calc({ kit: [find("Blazing Vortex", "skill-gems")] }, { weaponText: copied })
    .speed,
  2.4,
);
near(
  calc({ kit: [contagion] }, { extra: "100% reduced Skill Effect Duration" })
    .dotDps,
  0,
);
const nodeDraft = (name) => ({
  nodes: { [catalog.nodes.find((n) => n.name === name).id]: "shared" },
});
const lock = calc(
  { draft: nodeDraft("Withering Disintegration"), kit: [drain] },
  { conditions: ail, wither: 10, extra: "20% increased Withered Magnitude" },
);
near(lock.dotDps, 0);
near(lock.hit, calc({ kit: [drain] }).hit * 1.6);
const avatar = calc(
  { draft: nodeDraft("Avatar of Fire") },
  { conditions: ail, weaponText: copied },
);
near(avatar.hit, 52.5 * 1.05);
assert.deepEqual(
  avatar.dotRows.map((d) => d.name),
  ["Ignite"],
);
function withSupport(skill, supportName, opts = {}) {
  const support = find(supportName, "support-gems");
  return calc(
    { kit: [skill, support] },
    { conditions: ail, links: { [skill.id]: [support.id] }, ...opts },
  );
}
const focus = withSupport(fire, "Elemental Focus");
assert(!focus.conditions.includes("Inflict Ignite"));
near(focus.dotDps, 0);
near(focus.hit, calc({ kit: [fire] }).hit * 1.25);
const control = withSupport(drain, "Controlled Destruction");
near(control.crit, 0);
near(control.hit, 197.5 * 1.3);
near(control.dotRows[0].rate, 454.8);
near(withSupport(drain, "Pure Brutality").dotDps, 0);
near(withSupport(drain, "Poison III").chances.Poison, 60);
assert(
  !withSupport(arrow, "Bloodlust", { weaponText: copied }).conditions.includes(
    "Inflict Bleeding",
  ),
);
near(calc({}, { conditions: ail, weaponText: copied, chance: 0 }).dotDps, 0);
for (const [name, level] of [
  ["Call of the Brotherhood", 32],
  ["Blackflame", 20],
  ["Original Sin", 20],
  ["Ming's Heart", 20],
  ["Astramentis", 24],
]) {
  const item = equip(name);
  const low = calc(item, { level: level - 1, enforceGear: true });
  assert(low.unmetIds.has(item.kit[0].id));
  assert.equal(low.applied.length, 0);
  assert.equal(calc(item, { level, enforceGear: true }).needs.length, 0);
}
const gloves = equip("Hand of Wisdom and Action");
assert.equal(
  calc(gloves, {
    enforceGear: true,
    rolls: {
      "Hand of Wisdom and Action · Intelligence": 25,
      "Hand of Wisdom and Action · Dexterity": 25,
    },
  }).es,
  0,
);
assert.equal(
  calc(gloves, { enforceGear: true, extra: "+17 to all Attributes" }).es,
  15,
);
assert.equal(
  calc(equip("Kaom's Heart"), { enforceGear: true, extra: "+100 to Spirit" })
    .spirit,
  100,
);
for (const [id, d] of Object.entries(data.dots)) {
  for (const lv of Object.keys(d.levels)) {
    const r = calc(
      {
        kit: [
          d.name === "Worldcutter" ? find("Shortsword", "items") : bow,
          { kind: "skill-gems", id },
        ],
      },
      { gemLevel: +lv, conditions: { "Blood Stance": true } },
    );
    assert(r.dotDps > 0 && Number.isFinite(r.dotDps), d.name + " " + lv);
  }
}
const fight = (values, settings = {}) =>
  calc(
    {},
    { weaponText: copied, encounters: { "set1/basic": values }, ...settings },
  ).encounter;
near(fight({}).total, 136.5);
near(
  fight({ armour: 500 }).total,
  2 * (0.95 * 25 + (0.05 * 100 * 2) / 3 + 15 * 1.05),
);
near(fight({ hits: 3 }).hitDps, 409.5);
assert.equal(fight({ cooldown: 3 }).uses, 4);
assert.equal(fight({ interval: 0.1 }).uses, 100);
assert.equal(fight({ mana: 100, manaRecovery: 0 }).uses, 4);
assert.equal(fight({ life: 1126 }).uses, 0);
const bleedFight = fight(
  { interval: 10, bleeding: 50, hits: 2 },
  { conditions: { "Inflict Bleeding": true } },
);
near(bleedFight.dots[0].coverage, 0.6);
// At least one bleed, plus the extra magnitude if any surviving bleed crit.
near(bleedFight.dotDps, 0.8 * 15 * (0.75 + 1 - 0.975 ** 2));
near(
  fight({ interval: 10, hits: 3, spacing: 1, seconds: 2, delay: 0.5 }).attempts,
  2,
);
near(
  fight(
    { interval: 10, hits: 2, spacing: 5, bleeding: 100 },
    { conditions: { "Inflict Bleeding": true } },
  ).dots[0].coverage,
  1,
);
near(fight({ delay: 10 }).total, 0);
near(
  fight({ armour: 500 }, { conditions: { "Shocked enemy": true } }).hitDps,
  1.2 * fight({ armour: 500 }).hitDps,
);
near(
  fight({ armour: 500 }, { conditions: { "Enemy armour fully broken": true } })
    .hitDps,
  2 * (50 * 1.25 + 15) * 1.05,
);
near(fight({ mana: 500, manaRecovery: 1000 }).uses, 0);
near(
  fight(
    { interval: 10, bleeding: 100, armour: 50000 },
    { conditions: { "Inflict Bleeding": true } },
  ).dotDps,
  0.8 * 15.75,
);
const doublePoison = catalog.nodes.find((n) =>
  n.body.includes(
    "Targets can be affected by +1 of your Poisons at the same time",
  ),
);
const double = calc(
  { draft: { nodes: { [doublePoison.id]: "shared" } } },
  {
    weaponText: copied,
    poisons: 2,
    conditions: { "Inflict Poison": true },
    encounters: { "set1/basic": { poison: 50, interval: 10, hits: 2 } },
  },
);
near(double.dotRows[0].duration, 3.2);
near(double.encounter.dots[0].stacks, 0.32);
near(double.encounter.dots[0].coverage, 0.24);
assert.equal(calc({ kit: [fire] }).encounter.values.mana, 104);
assert.equal(calc({ kit: [fire] }).encounter.reason, "Mana");
assert.equal(
  calc({ kit: [fire], draft: nodeDraft("Blood Magic") }).encounter.values.life,
  104,
);
assert.equal(
  calc({ kit: [find("Soulrend", "skill-gems")] }).encounter.values.hits,
  3,
);
assert.equal(calc(flask).encounter.reason, "Flask charges");
near(calc(equip("Voll's Protector")).es, 175);
near(calc(equip("Quill Rain")).speed, 2.5);
near(calc(equip("Dream Fragments", "Kalandra's Touch")).mana, 485);
near(calc(equip("The Surrender")).armour, 610);
near(calc(equip("Pillar of the Caged God")).hit, 15.125);
const grenade = find("Explosive Grenade", "skill-gems");
const grenades = (extra) =>
  calc(
    { kit: [grenade, find("Makeshift Crossbow", "items")] },
    {
      extra,
      encounters: { ["set1/" + grenade.id]: { mana: 0, interval: 0.25 } },
    },
  ).encounter;
assert.equal(grenades("").uses, 4);
assert.equal(grenades("100% increased Cooldown Recovery Rate").uses, 6);
const gas = find("Gas Grenade", "skill-gems");
const cross = find("Makeshift Crossbow", "items");
const second = find("Second Wind II", "support-gems");
const gasKit = { kit: [gas, cross, second] };
const gasCycle = (lv, hits = 1) =>
  calc(gasKit, {
    gemLevel: lv,
    encounters: {
      ["set1/" + gas.id]: { interval: 0.1, hits, seconds: 2, mana: 0 },
    },
  }).encounter;
assert.equal(gasCycle(1).capacity, 3);
assert.equal(gasCycle(20).capacity, 6);
assert.equal(gasCycle(20).attempts, 0);
assert.equal(gasCycle(20, 2).uses, 3);
assert.equal(gasCycle(20, 2).chargesSpent, 2);
const extended = calc(gasKit, { links: { [gas.id]: [second.id] } }).encounter;
assert.equal(extended.capacity, 12);
near(extended.values.cooldown, 5);
const belt = calc(
  { kit: [gas, cross, ...equip("Belmund's Bandolier").kit] },
  {
    extra:
      "50% reduced Grenade Detonation Time\n20% increased Cooldown Recovery Rate for Grenade Skills",
  },
).encounter;
assert.equal(belt.capacity, 7);
near(belt.values.delay, 1);
near(belt.values.cooldown, 2.5);
near(withSupport(fire, "Hourglass").encounter.uses, 1);
near(
  calc({
    kit: [
      find("Rending Dash", "skill-gems"),
      find("Shortsword", "items"),
      ...equip("Temporalis").kit,
    ],
  }).encounter.values.cooldown,
  2.1,
);
const spin = find("Cyclone", "skill-gems");
const channel = calc({
  kit: [spin, find("Shortsword", "items")],
  draft: nodeDraft("Blood Magic"),
}).encounter;
near(channel.spentLife, 2957 / 6);
near(channel.spent, 0);
const spellWith = (name) => calc({ kit: [fire, ...equip(name).kit] });
near(spellWith("The Covenant").encounter.values.life, 104);
near(spellWith("Blueflame Bracers").breakdown[1].dmg, 0);
near(spellWith("Blueflame Bracers").breakdown[2].dmg, 332.5);
near(spellWith("Ghostwrithe").life, 732);
const ringFight = (delay) =>
  calc(equip("Thief's Torment"), {
    weaponText: copied,
    encounters: {
      "set1/basic": { mana: 100, manaRecovery: 0, delay, hits: 2 },
    },
  }).encounter;
near(ringFight(0).uses, 5);
near(ringFight(11).uses, 4);
for (const [id, cycle] of Object.entries(data.cycles)) {
  for (const lv of Object.keys(cycle.costs)) {
    const result = calc(
      { kit: [bow, { kind: "skill-gems", id }] },
      { gemLevel: +lv },
    );
    const f = result.encounter;
    assert(
      [f.total, f.spent, f.spentLife, f.uses].every(
        (n) => Number.isFinite(n) && n >= 0,
      ),
      id + " cost level " + lv,
    );
  }
}
const sprig = find("Lifesprig", "items"),
  egg = find("Serpent's Egg", "items");
const tagged = calc(
  { kit: [sprig, egg, contagion] },
  { variants: { [egg.id]: "Hatched (Chaos)" } },
);
assert.equal(tagged.gemLevel, 22);
near(tagged.dotDps, calc({ kit: [contagion] }, { gemLevel: 22 }).dotDps);
assert.equal(calc({ kit: [sprig, sprig, contagion] }).gemLevel, 21);
near(spellWith("The Searing Touch").hit, calc({ kit: [fire] }).hit * 1.51);
near(
  calc({ kit: [sprig, contagion] }, { weaponText: copied }).dotDps,
  calc({ kit: [sprig, contagion] }).dotDps,
);
// Unequal hit sizes must pass through mitigation independently.
near(fight({ hits: 3, second: 200, third: 0 }).hitDps, 409.5);
near(
  fight({ hits: 2, second: 200, armour: 500 }).hitDps,
  fight({ armour: 500 }).hitDps + 2 * fight({ armour: 250 }).hitDps,
);
const strongBleed = fight(
  { interval: 10, hits: 2, second: 200, bleeding: 100 },
  { conditions: { "Inflict Bleeding": true } },
);
near(strongBleed.dotDps, 0.8 * 30 * 1.05);
const ramp = fight(
  { interval: 10, witherGain: 5, witherTime: 2, bleeding: 100 },
  { conditions: { "Inflict Bleeding": true } },
);
near(ramp.averageWither, 1);
near(ramp.dotDps, 15.75 * 0.85);
near(fight({ hits: 20, witherGain: 2, witherTime: 10 }).averageWither, 10);
const rounds = find("Armour Piercing Rounds", "skill-gems");
const roundsId = "set1/" + rounds.id;
const runClip = (values = {}, opts = {}, extras = [], weapon = cross) =>
  calc(
    { kit: [weapon, rounds, ...extras] },
    {
      gem: rounds.id,
      encounters: {
        [roundsId]: { interval: 0.5, mana: 0, seconds: 4, ...values },
      },
      ...opts,
    },
  ).encounter;
near(runClip().values.clip, 21);
near(runClip({}, { gemLevel: 1 }).values.clip, 12);
near(runClip({}, {}, [], find("Varnished Crossbow", "items")).values.clip, 22);
near(runClip({ clip: 2, reload: 1, hits: 3 }).uses, 4);
near(runClip({ clip: 2, reload: 1, hits: 3 }).attempts, 12);
near(runClip({ clip: 2, reload: 1 }).reloads, 1);
near(runClip({ clip: 2, reload: 0 }).uses, 8);
near(runClip({ clip: 2.2 }).values.clip, 21);
const nimble = find("Nimble Reload", "support-gems");
near(
  runClip({}, { links: { [rounds.id]: [nimble.id] } }, [nimble]).values.reload,
  0.5,
);
assert(calc({ kit: [rounds, bow] }).unavailable);
assert(calc({ kit: [rounds, ...equip("Redemption").kit] }).unavailable);
near(
  runClip({ clip: 1 }, {}, [], find("The Last Lament", "items")).sacrifices,
  3,
);
near(
  runClip({ clip: 1, reload: 0.5 }, {}, [], find("Rampart Raptor", "items"))
    .reloads,
  1,
);
const proc = (values, extras = []) =>
  runClip(
    { manaRecovery: 0, energy: 60, criticalOnly: 0, ...values },
    { triggerSpells: { [roundsId]: fire.id } },
    [fire, ...extras],
  );
near(proc({}).values.threshold, 120);
near(proc({}).procs, 3);
near(proc({}).blocked, 1);
near(proc({}).spent, 312);
near(proc({}).triggerDps, (3 * calc({ kit: [fire] }).hit) / 4);
near(proc({ criticalOnly: 1 }).procs, 0);
near(proc({ procCooldown: 2 }).procs, 2);
near(proc({ delay: 4 }).procs, 0);
near(proc({ drink: 80, potionMP: 500, manaTime: 1 }).procs, 4);
near(
  runClip({ energy: 60 }, { triggerSpells: { [roundsId]: rounds.id } }).procs,
  0,
);
near(
  fight({
    mana: 100,
    manaRecovery: 0,
    drink: 60,
    flask: 10,
    potionMP: 200,
    manaTime: 1,
  }).uses,
  6,
);
near(fight({ mana: 100, manaRecovery: 0, drink: 80, flask: 0 }).drinks, 0);
near(
  fight({
    life: 300,
    lifeRecovery: 0,
    heal: 60,
    lifeFlask: 10,
    potionHP: 600,
    lifeTime: 1,
  }).uses,
  5,
);
const thrown = flaskResult.encounter;
assert(
  calc(flask, { encounters: { [flaskResult.encounterId]: { flaskGain: 10 } } })
    .encounter.uses > thrown.uses,
);
const activeItem = (name, values = {}) =>
  calc(equip(name), {
    weaponText: copied,
    conditions: { [name + " active"]: true, "Enemy within 3 metres": true },
    encounters: { "set1/basic": values },
  });
near(activeItem("Keelhaul").encounter.values.potionMP, 403);
near(activeItem("Keelhaul").encounter.values.manaTime, 6);
near(activeItem("Blood of the Warrior").encounter.values.potionHP, 71);
near(
  activeItem("Melting Maelstrom", {
    drink: 99,
    mana: 25,
    interval: 1,
    manaRecovery: 0,
    seconds: 4,
  }).encounter.flaskDps,
  12.5,
);
near(activeItem("The Wanderer").ailment, baseline.ailment + 100);
near(activeItem("The Fall of the Axe").speed, 2.4);
near(calc(equip("Ingenuity", "Dream Fragments")).defences[2].raw, 24 - 60);
const prism = find("Prism of Belief", "items"),
  mega = find("Megalomaniac", "items");
near(
  calc(
    { kit: [fire, prism] },
    {
      conditions: { "Prism of Belief active": true },
      variants: { [prism.id]: fire.id },
    },
  ).gemLevel,
  21,
);
const beef = String(catalog.nodes.find((p) => p.name === "Beef").id);
near(
  calc(
    { kit: [mega] },
    {
      conditions: { "Megalomaniac active": true },
      variants: { [mega.id + "/node/0"]: beef, [mega.id + "/node/1"]: beef },
    },
  ).str,
  40,
);
near(
  proc({ event: 1, frequency: 0.5, energy: undefined, delay: 10 }).values
    .energy,
  39.25,
);
near(
  proc({ event: 1, frequency: 0.5, energy: undefined, delay: 10 }).events,
  7,
);
near(proc({ event: 1, frequency: 0.5, energy: undefined, delay: 10 }).procs, 1);
near(proc({ event: 2, units: 5, energy: undefined }).values.energy, 15.7);
near(proc({ event: 3, units: 10, energy: undefined }).values.energy, 31.4);
near(proc({ event: 4, units: 20, energy: undefined }).procs, 3);
near(proc({ event: 5, units: 10, energy: undefined }).values.energy, 15.7);
let appliedProfiles = 0;
for (const e of data.uniques) {
  const r = calc({ kit: [e] }, { conditions: { [e.name + " active"]: true } });
  if (r.applied.length) appliedProfiles++;
  assert(
    [
      r.encounter.total,
      r.life,
      r.armour,
      r.es,
      r.mana,
      r.speed,
      r.evasion,
      r.block,
    ].every(Number.isFinite),
    e.name,
  );
}
assert(appliedProfiles >= 450);
console.log(
  "PASS:",
  data.uniques.length,
  "unique IDs,",
  appliedProfiles,
  "with applied lines in default variant. Armour, overlap, resources, cooldowns.",
);
console.log(
  "PASS: 7 original unique profiles,",
  Object.keys(data.dots).length,
  "DoT skills, ailments, linked supports and conditions.",
);
console.log(
  "PASS: 6 patch comparisons,",
  catalog.nodes.length,
  "nodes,",
  Object.keys(data.gems).length,
  "skills,",
  weapons.length,
  "weapons, gear, attributes, sets and damage.",
);
