import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  reviewGuides,
  reviewQuests,
  validateContent,
} from "./content-review.mjs";
import {
  currencyStatus,
  publicCurrency,
  unavailableCurrency,
} from "../app/currency-availability.mjs";
const read = (f) => JSON.parse(readFileSync("data/" + f + ".json", "utf8"));
const catalog = read("releases/" + read("active").id + "/catalog"),
  guides = read("build-guides.local"),
  records = read("gameplay-import.local");
console.log(
  "Content checks passed",
  validateContent({ catalog, guides, records }),
);
if (process.argv.includes("--self-test")) {
  assert.deepEqual(reviewGuides(guides), guides);
  assert.deepEqual(reviewQuests(records), records);
  for (const item of unavailableCurrency) {
    assert.equal(
      publicCurrency({ ...item, kind: "currency", props: {} }),
      false,
    );
    assert.equal(
      publicCurrency({
        ...item,
        id: "bulk:repoe:item:" + item.id.slice(5),
        kind: "currency",
        name: "alias",
        props: {},
      }),
      false,
    );
  }
  assert.equal(
    currencyStatus({ id: "unknown", name: "New Orb" }),
    "Unverified",
  );
  assert.equal(currencyStatus({ id: "x", name: "Exalted Orb" }), "Available");
  const check = (change, pattern, repair) => {
    const input = structuredClone({ guides, records });
    change(input);
    assert.throws(() => validateContent({ catalog, ...input }), pattern);
    if (repair)
      validateContent({
        catalog,
        guides: reviewGuides(input.guides),
        records: reviewQuests(input.records),
      });
  };
  const stage = (x, slug) =>
    x.guides.find((g) => g.source.endsWith("/" + slug)).stages[0];
  check(
    (x) => stage(x, "cyclone-duelist").skills.push("Missing Skill"),
    /unknown skill/,
  );
  check(
    (x) => stage(x, "plant-oracle-druid").gear.push("Missing Weapon, Weapon 2"),
    /unknown weapon/,
  );
  check(
    (x) => (stage(x, "cyclone-duelist").stage = "Missing stage"),
    /Missing build playbook/,
  );
  check((x) => x.guides.pop(), /Playbook missing its guide/);
  const { costs, tiers, unlocks, requirements } = read("build-spirit");
  const { supports, tags } = read("build-spirit");
  const {
    reservation,
    conflict,
    reservedSockets,
    qualityEffect,
    triggerCycle,
    cycleDescription,
  } = await import("../app/build-reservation.ts");
  const { quality, affixes, triggers } = read("build-spirit");
  for (const g of read("build-guides.local"))
    for (const s of g.stages)
      for (const name of s.skills) assert.ok(quality[name.toLowerCase()], name);
  for (const lines of Object.values(quality).flat())
    for (const q of [0, 5, 19, 20, 25])
      assert.doesNotMatch(
        qualityEffect(lines, q).effects.join(" "),
        /[{}\[\]]|NaN|undefined|Infinity/,
      );
  assert.equal(
    qualityEffect(quality["cast on elemental ailment"][1], 20).efficiency,
    40,
  );
  assert.equal(
    qualityEffect(quality["cast on elemental ailment"][0], 20).efficiency,
    0,
  );
  assert.equal(qualityEffect(quality["ghost dance"][0], 25).efficiency, 25);
  assert.match(qualityEffect(quality.spark[1], 19).effects[0], /\+2 /);
  assert.match(
    qualityEffect(quality["withering presence"][1], 20).effects[0],
    /-0.5 seconds/,
  );
  assert.equal(triggers["cast on critical"][19], 57);
  assert.ok(
    affixes.some(
      (x) => x.min === 30 && x.max === 33 && x.slots.includes("amulet"),
    ),
  );
  const { cycles } = read("build-spirit");
  assert.match(
    cycleDescription("wind dancer", cycles["wind dancer"][19], 1, 40),
    /3.36 s/,
  );
  assert.match(
    cycleDescription("ghost dance", cycles["ghost dance"][19], 1, 1),
    /4 Shrouds in 40.4 s/,
  );
  assert.match(
    cycleDescription(
      "withering presence",
      cycles["withering presence"][19],
      1,
      -500,
    ),
    /0.92 s/,
  );
  assert.equal(triggerCycle(0.9, 0.3, 1, 0.6).first, 1);
  assert.deepEqual(triggerCycle(100, 32, 2, 80), {
    first: 1,
    repeat: 4,
    seconds: 2,
  });
  assert.equal(triggerCycle(100, 32, 2, 100), null);
  assert.equal(triggerCycle(100, 0, 2, 20), null);
  assert.equal(reservation({ base: 30, linked: 10, efficiency: 10 }).total, 36);
  assert.equal(reservation({ base: 30, linked: 15, lessHalf: true }).total, 23);
  assert.equal(
    reservation({
      base: 60,
      unit: "curse",
      count: 2,
      linked: 10,
      heightened: true,
    }).total,
    182,
  );
  assert.equal(
    reservation({ base: 30, unit: "minion", count: 3, hulking: true }).total,
    117,
  );
  assert.equal(
    reservation({
      base: 65,
      unit: "minion",
      count: 2,
      hulking: true,
      dialla: true,
    }).total,
    152,
  );
  assert.equal(reservation({ base: 30, linked: 20, forge: "base" }).total, 20);
  assert.equal(reservation({ base: 30, linked: 20, forge: "legacy" }).total, 0);
  assert.equal(reservation({ base: 30, linked: 20, communion: true }).life, 33);
  assert.equal(reservedSockets(tags.blasphemy, "curse", 2), 2);
  assert.equal(reservedSockets(tags["cast on critical"], "skill", 1), 1);
  const support = (name) => supports.find((g) => g.name === name);
  assert(conflict(support("Subjugation"), [support("Refraction I")], []));
  assert(conflict(support("Seraph's Heart"), [], [support("Seraph's Heart")]));
  assert(!conflict(support("Clarity I"), [], [support("Clarity I")]));
  assert.equal(supports.find((g) => g.name === "Clarity I").amount, 10);
  assert(!supports.some((g) => g.name === "Efficiency I"));
  assert(tags["war banner"].includes("Buff"));
  assert(!tags["supporting fire"].includes("Buff"));
  assert(!costs["mortar cannon"]);
  assert.equal(tiers["skeletal brute"], 13);
  assert.equal(costs["skeletal brute"].values[tiers["skeletal brute"] - 1], 51);
  assert.equal(costs["skeletal sniper"].values[19], 30);
  assert.equal(costs.blasphemy.values[0], 60);
  assert.equal(unlocks["into the breach"], "Waking Dream");
  assert.equal(requirements["Tasalian Focus"].level, 80);
  assert.equal(costs["skeletal sniper"].unit, "minion");
  assert.equal(costs.blasphemy.unit, "curse");
  for (const { unit, values } of Object.values(costs)) {
    assert.equal(values.length === 0, unit === "manual");
    assert(values.every((n) => Number.isInteger(n) && n > 0));
    if (unit === "minion") assert(values.length >= 20);
  }
  const valid = structuredClone(guides);
  const shieldStage = stage({ guides: valid }, "poison-shadow-infiltrator");
  shieldStage.gear = [
    "Splintered Tower Shield, Weapon 2",
    "Simple Dagger, Weapon 1",
  ];
  shieldStage.skills = ["Shield Charge"];
  validateContent({ catalog, guides: valid, records });
  check(
    (x) => stage(x, "plant-oracle-druid").skills.push("Pounce"),
    /talisman/,
    true,
  );
  check(
    (x) => stage(x, "earthshatter-warbringer").skills.push("Shield Charge"),
    /armoured shield/,
    true,
  );
  check(
    (x) => (stage(x, "cyclone-duelist-endgame").skills = []),
    /Cyclone transition/,
  );
  check(
    (x) => stage(x, "cyclone-duelist").gear.push("Orb of Alteration"),
    /unavailable currency/,
  );
  check(
    (x) => {
      const t = x.guides.find((g) =>
        g.source.endsWith("/trap-shadow-infiltrator-endgame"),
      );
      t.stages.push({ ...t.stages[0], stage: "Duplicate" });
    },
    /duplicate loadout/,
    true,
  );
  check((x) => {
    x.records.find((r) => r.title === "Grim Portents").body += " {0}";
  }, /invalid objective/);
  check((x) => {
    x.records.find((r) => r.body.includes("Tasalio offers")).body =
      "Wrong choices";
  }, /trial pairs/);
  check((x) => {
    x.records.find((r) => r.body.includes("Navali's Rest")).title =
      "Halls of the Dead";
  }, /Navali/);
  check((x) => {
    x.records.find((r) => r.title === "Restoring the Supply").body =
      "Defeat Waterwheel";
  }, /Waterwheel/);
  console.log(
    "PASS: rejected incompatible builds, unverified transitions, duplicate stages, currency leaks, placeholders and reward conflicts.",
  );
}
