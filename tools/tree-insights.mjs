import fs from "node:fs";
import assert from "node:assert/strict";
import os from "node:os";
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const { id } = read("data/active.json");
const catalog = read("data/releases/" + id + "/catalog.json");
const versions = {
  "0.5.5h": "3817b72f523d9618e57aa47b29da86443210e95e",
  "0.5.5": "bd87e6512c92b868542eddfb1ba4ea8b6dc2da36",
  "0.5.4": "e773f6c71ddcee73093edae692754be9a8b5634d",
  "0.5.2": "1e9eb2d8c1946398c3aaaacfbaead5c75c0d1fa6",
  "0.5.1": "39eafcff848e5dec994c2d7c7cb9694158e69370",
  "0.4.0": "859f2b11e30d24ef3f58cc41a381fd90b2e1bf95",
};
const folder = "public/tree-data/";
fs.mkdirSync(folder, { recursive: true });
const write = (file, data) =>
  fs.writeFileSync(folder + file + ".json", JSON.stringify(data) + "\n");
const clean = (s) =>
  s.replace(/\[(?:[^|\]]+\|)?([^\]]+)\]/g, "$1").replace(/<\/?\w+>/g, "");
const current = new Map(catalog.nodes.map((p) => [p.id, p]));
for (const [version, hash] of Object.entries(versions)) {
  const file = os.tmpdir() + "/poetree-" + hash + ".json";
  let raw;
  if (fs.existsSync(file)) raw = read(file);
  else {
    const res = await fetch(
      "https://raw.githubusercontent.com/grindinggear/poe2-skilltree-export/" +
        hash +
        "/data.json",
    );
    assert(res.ok);
    raw = await res.json();
  }
  const old = new Map();
  for (const [k, n] of Object.entries(raw.nodes)) {
    if (k === "root") continue;
    assert(
      n.skill === Number(k) && Number.isFinite(n.x) && Number.isFinite(n.y),
    );
    const type = n.isKeystone
      ? "Keystone"
      : n.isNotable
        ? "Notable"
        : n.isJewelSocket
          ? "Jewel"
          : n.classStartIndex
            ? "Start"
            : n.ascendancyId
              ? "Ascendancy"
              : "Passive";
    old.set(+k, {
      id: +k,
      name: n.name || type,
      body: n.stats.map(clean).join("\n"),
      type,
      branch: n.ascendancyId,
      x: n.x,
      y: n.y,
      edges: [
        ...new Set([...n.in, ...n.out].filter((x) => x !== "root").map(Number)),
      ],
    });
  }
  assert(old.size > 4000);
  const changes = [];
  for (const [key, n] of old) {
    const p = current.get(key);
    const before = {
      name: n.name,
      body: n.body,
      type: n.type,
      branch: n.branch,
      x: n.x,
      y: n.y,
    };
    if (!p) {
      changes.push({ id: key, kind: "Removed", before });
      continue;
    }
    const added = p.edges.filter((x) => !n.edges.includes(x)),
      lost = n.edges.filter((x) => !p.edges.includes(x));
    const fields = ["name", "body", "type", "branch"].filter(
      (f) => n[f] !== p[f],
    );
    if (Math.hypot(n.x - p.x, n.y - p.y) > 1) fields.push("position");
    if (added.length || lost.length) fields.push("links");
    if (fields.length)
      changes.push({ id: key, kind: "Changed", before, fields, added, lost });
  }
  for (const p of current.values())
    if (!old.has(p.id)) changes.push({ id: p.id, kind: "New" });
  const counts = ["New", "Changed", "Removed"].map(
    (k) => changes.filter((c) => c.kind === k).length,
  );
  assert.equal(old.size + counts[0] - counts[2], current.size);
  write(version, { version, hash, commit: catalog.commit, changes });
  console.log(version, counts);
}
const files = "data/raw/" + id + "/";
const skills = read(files + "skills.min.json");
const uniqueSource = read("data/unique-details.json");
const basesByName = new Map();
for (const b of Object.values(read(files + "base_items.min.json"))) {
  if (b.release_state === "released" && b.name) basesByName.set(b.name, b);
}
// Current base and numeric components checked against PoE2DB item tables.
// Do not infer rolls from legacy or randomly generated variants.
const extraProfiles = {
  Megalomaniac: ["Diamond"],
  "Prism of Belief": ["Diamond", "+(1-3) to Level of selected Skill"],
  "Flesh Crucible": [
    "Diamond",
    "(20-10)% less maximum Life",
    "(20-10)% less maximum Mana",
    "(20-10)% less Armour, Evasion and Energy Shield",
    "(20-10)% less Spirit",
    "(20-10)% less Movement Speed",
    "(20-10)% less Damage",
  ],
  "Voll's Protector": [
    "Plated Vestments",
    "(150-200)% increased Armour and Energy Shield",
    "25% reduced maximum Mana",
    "+(13-17)% to Chaos Resistance",
    "25% chance to gain a Power Charge on Critical Hit",
  ],
  "The Surrender": [
    "Vaal Tower Shield",
    "(40-60)% increased Block chance",
    "(150-200)% increased Armour",
    "+(150-200) to Stun Threshold",
    "Recover 4% of maximum Life when you Block",
  ],
  Oaksworn: [
    "Sigil Crest Shield",
    "(20-30)% increased Block chance",
    "(80-120)% increased Armour and Energy Shield",
    "+(17-23)% to Chaos Resistance",
    "50% increased Life Regeneration Rate",
  ],
  "Pillar of the Caged God": [
    "Long Quarterstaff",
    "16% increased Melee Strike Range with this weapon",
    "1% increased Area of Effect for Attacks per 10 Intelligence",
    "1% increased Attack Speed per 10 Dexterity",
    "10% increased Weapon Damage per 10 Strength",
  ],
  "Seeing Stars": [
    "Marching Mace",
    "Adds (24-31) to (36-46) Cold Damage",
    "Adds (1-5) to (66-90) Lightning Damage",
    "(10-20)% increased Attack Speed",
    "Energy generation and aftershocks",
  ],
  Loreweave: [
    "Ornate Ringmail",
    "Adds (1-4) to (8-12) Physical Damage to Attacks",
    "+(200-300) to Accuracy Rating",
    "+(20-30) to maximum Mana",
    "(7-10)% increased Cast Speed",
    "Your Maximum Resistances are (75-80)%",
    "Skill quality, rarity and three random ring modifiers",
  ],
  "Tabula Rasa": ["Garment", "Has 6 Jewel Sockets"],
  "Echo of Kalandra": [
    "Primordial Blade",
    "Requires Level 90",
    "+(10-15) to all Attributes",
    "15% increased Attack Speed",
    "Socketed jewels, rarity and sword skill levels",
  ],
};
const equipment = {},
  cycles = {},
  multipliers = {};
const dots = {},
  uniques = [],
  gear = {},
  gems = {};
// Base reload seconds, https://poe2db.tw/us/Crossbows. The item export omits this stat.
const reloadTimes = new Map(
  [
    [0.5, "Runemastered Dyad"],
    [0.6, "Varnished|Painted|Runemastered Tense|Engraved"],
    [0.7, "Alloy|Intricate"],
    [
      0.75,
      "Sturdy|Bombard|Robust|Cannonade|Runeforged Sturdy|Runeforged Bombard|Stout|Siege",
    ],
    [0.8, "Makeshift|Dyad|Twin|Runeforged Makeshift|Runeforged Dyad|Gemini"],
    [
      0.85,
      "Tense|Blackfire|Piercing|Dedalian|Taut|Runeforged Tense|Flexed|Infernal|Elegant",
    ],
    [0.9, "Cumbrous"],
    [0.95, "Esoteric|Extravagant"],
    [1, "Construct|Bleak|Desolate"],
  ].flatMap(([time, names]) =>
    names.split("|").map((name) => [name + " Crossbow", time]),
  ),
);
reloadTimes.set("Conscripted Instrument", 0.7);
function reloadStats(name) {
  const reload = reloadTimes.get(name);
  return reload
    ? {
        reload,
        extraBolt: Number(
          !!basesByName
            .get(name)
            ?.implicits?.includes("CrossbowImplicitAdditionalAmmo1"),
        ),
      }
    : {};
}
const vals = [
  "armour",
  "energy_shield",
  "evasion",
  "block",
  "level",
  "strength",
  "dexterity",
  "intelligence",
  "physical_damage_min",
  "physical_damage_max",
  "attack_time",
  "critical_strike_chance",
];
for (const entry of catalog.entries) {
  const p = entry.props;
  if (entry.kind === "items" && p.Rarity === "Base")
    gear[entry.id] = Object.fromEntries(
      vals
        .filter(
          (k) =>
            Number(p[k]) > 0 ||
            (k === "physical_damage_min" && (p[k] === "0" || p[k] === 0)),
        )
        .map((k) => [k, Number(p[k])]),
    );
  if (gear[entry.id]) Object.assign(gear[entry.id], reloadStats(entry.name));
  if (entry.kind === "items" && p.Rarity === "Unique") {
    const { name, kind, id, type } = entry;
    uniques.push({ name, kind, id, type });
    const supplemental = extraProfiles[name];
    const info = supplemental
      ? {
          base: supplemental[0],
          modifiers: supplemental.slice(1).map((text) => ({ text })),
        }
      : uniqueSource.items[
          name.normalize("NFKC").replace(/[’‘]/g, "'").toLowerCase()
        ];
    if (info) {
      const base = basesByName.get(info.base);
      const stats = { ...base?.properties, ...base?.requirements };
      for (const k of vals) if (stats[k]?.min != null) stats[k] = stats[k].min;
      equipment[id] = {
        base: info.base,
        stats: base
          ? Object.fromEntries(
              vals
                .filter((k) => Number.isFinite(stats[k]))
                .map((k) => [k, stats[k]]),
            )
          : undefined,
        lines: info.modifiers
          .filter(
            (m) => !m.qualifier || !/(?:Pre |Legacy|^\d+\.)/i.test(m.qualifier),
          )
          .map((m) => [
            m.text,
            ...(m.qualifier && m.qualifier !== "Current" ? [m.qualifier] : []),
          ]),
      };
    }
  }
  if (equipment[entry.id]?.stats) {
    const item = equipment[entry.id];
    Object.assign(item.stats, reloadStats(item.base));
    if (entry.type === "Flask")
      Object.assign(item.stats, basesByName.get(item.base)?.properties);
  }
  if (entry.kind === "support-gems") {
    const mult = skills[p.Grants]?.static?.cost_multiplier;
    if (mult != null && mult !== 100) multipliers[entry.id] = mult;
  }
  if (entry.kind !== "skill-gems") continue;
  const [loader, shot] = (p.Grants ?? "").split(", ");
  const ammo =
    loader.endsWith("AmmoPlayer") &&
    shot &&
    loader !== "CrossbowRequiemAmmoPlayer"
      ? skills[loader]?.stat_sets?.[0]
      : null;
  const bolts = ammo?.static.stats.findIndex(
    (s) => s.id === "base_number_of_crossbow_bolts",
  );
  const basic = loader === "MeleeCrossbowPlayer";
  const skill = skills[ammo || basic ? (basic ? loader : shot) : p.Grants],
    set = skill?.stat_sets?.[0];
  if (set) {
    const costs = {};
    for (const [lv, row] of Object.entries(skill.per_level ?? {})) {
      if (+lv > 40) continue;
      const cost = { ...skill.static?.costs, ...row.costs };
      if (Object.keys(cost).length) costs[lv] = cost;
    }
    const value = (id) => set.static?.stats?.find((s) => s?.id === id)?.value;
    const timing = {};
    for (const [lv, row] of Object.entries(skill.per_level ?? {}))
      if (+lv <= 40 && (row.cooldown != null || row.stored_uses != null))
        timing[lv] = {
          cooldown: (row.cooldown ?? skill.static?.cooldown ?? 0) / 1000,
          charges: row.stored_uses ?? skill.static?.stored_uses ?? 1,
        };
    cycles[entry.id] = {
      clip: basic
        ? { 1: 7 }
        : bolts >= 0
          ? Object.fromEntries(
              Object.entries(ammo.per_level).map(([lv, row]) => [
                lv,
                row.stats?.[bolts]?.value ?? ammo.static.stats[bolts].value,
              ]),
            )
          : undefined,
      noIgnite: !!value("never_ignite") || undefined,
      timing: Object.keys(timing).length ? timing : undefined,
      costs,
      cooldown: (skill.static?.cooldown ?? 0) / 1000,
      charges: skill.static?.stored_uses ?? 1,
      cast: skill.cast_time / 1000,
      types: skill.active_skill?.types ?? [],
      fuse: value("base_skill_detonation_time") / 1000 || undefined,
      perProjectile: !!value("crossbow_barrage_uses_manual_cooldown_each_time"),
      repeats: value("active_skill_base_number_of_rapid_fire_repeats"),
      flask: value("flask_throw_base_charges_used"),
    };
  }
  // Keep native DoT components separate from hit multipliers and Decay buildup.
  for (const part of skill?.stat_sets ?? []) {
    const stats = part.static?.stats ?? [];
    const index = stats.findIndex((x) =>
      /^(?:base_(?:fire|physical|cold|chaos|lightning)_damage_to_deal|fungal_terrain_spore_cloud_physical_damage)_per_minute$/.test(
        x?.id,
      ),
    );
    if (index < 0) continue;
    const type = stats[index].id.match(/fire|chaos|physical|cold|lightning/)[0];
    const levels = {};
    for (const [lv, row] of Object.entries(part.per_level || {})) {
      const value = (i) => row.stats?.[i]?.value ?? stats[i]?.value ?? 0;
      const get = (k) => value(stats.findIndex((x) => x?.id === k));
      if (+lv > 40 || value(index) <= 0) continue;
      levels[lv] = [
        value(index) / 60,
        get("base_skill_effect_duration") / 1000,
        get("base_chaos_damage_to_deal_per_minute_if_target_has_decay") / 60,
      ];
    }
    if (Object.keys(levels).length)
      dots[entry.id] = {
        name: entry.name,
        type: type[0].toUpperCase() + type.slice(1),
        levels,
        keys: ["spell", "projectile"]
          .filter((k) =>
            stats.some(
              (x) =>
                x?.id === k + "_damage_modifiers_apply_to_skill_dot" && x.value,
            ),
          )
          .map((k) => k[0].toUpperCase() + k.slice(1) + " Damage"),
      };
  }
  if (!set || !skill.active_skill?.types?.includes("Hit")) continue;
  const attack = skill.active_skill.types.includes("Attack");
  if (!attack && !skill.active_skill.types.includes("Spell")) continue;
  const levels = {},
    builtIn = {};
  const stats = set.static?.stats ?? [];
  const fixed = (id) => stats.find((x) => x?.id === id)?.value;
  for (const [lv, values] of Object.entries(set.per_level || {})) {
    if (+lv > 40) continue;
    const damage = {};
    if (attack)
      for (const type of ["Physical", "Fire", "Cold", "Lightning", "Chaos"]) {
        const get = (range) =>
          values.stats?.[
            stats.findIndex(
              (x) =>
                x?.id ===
                "main_hand_weapon_" +
                  range +
                  "_" +
                  type.toLowerCase() +
                  "_damage",
            )
          ]?.value;
        const min = get("minimum"),
          max = get("maximum");
        if (min != null && max > 0)
          (builtIn[lv] ??= {})[type] = (min + max) / 2;
      }
    for (const text of Object.values(values.stat_text || {})) {
      const m = clean(text).match(
        /^Deals (\d+(?:\.\d+)?) to (\d+(?:\.\d+)?) (Fire|Lightning|Cold|Chaos|Physical) Damage$/i,
      );
      if (m) damage[m[3]] = [Number(m[1]), Number(m[2])];
    }
    if (
      attack
        ? values.damage_multiplier > 0
        : Object.keys(damage).length && skill.cast_time > 0
    )
      levels[lv] = attack ? values.damage_multiplier : damage;
  }
  const conversion = {};
  for (const stat of set.static?.stats || []) {
    const m = stat?.id?.match(
      /^active_skill_base_physical_damage_%_to_convert_to_(fire|cold|lightning|chaos)$/,
    );
    if (m && stat.value > 0)
      conversion[m[1][0].toUpperCase() + m[1].slice(1)] = stat.value;
  }
  if (Object.keys(levels).length)
    gems[entry.id] = {
      name: entry.name,
      attack,
      types: skill.active_skill.types,
      cast: skill.cast_time,
      speedMod: attack ? skill.static?.attack_speed_multiplier : undefined,
      speedLevels:
        attack &&
        Object.values(skill.per_level ?? {}).some(
          (v) => v.attack_speed_multiplier != null,
        )
          ? Object.fromEntries(
              Object.entries(skill.per_level)
                .filter(([, v]) => v.attack_speed_multiplier != null)
                .map(([lv, v]) => [lv, v.attack_speed_multiplier]),
            )
          : undefined,
      attackMs:
        fixed("main_hand_base_weapon_attack_duration_ms") ??
        fixed("active_skill_base_attack_time_override"),
      builtIn: Object.keys(builtIn).length ? builtIn : undefined,
      bleed: fixed("base_chance_to_inflict_bleeding_%"),
      poison: fixed("base_chance_to_poison_on_hit_%"),
      crit: set.static?.crit_chance || 0,
      conversion,
      levels,
    };
}
assert(Object.keys(gems).length > 20);
const unarmed = Object.fromEntries(
  read(files + "characters.json")
    .filter((c) =>
      catalog.entries.some((e) => e.kind === "classes" && e.name === c.name),
    )
    .map((c) => [c.name, c.base_stats.unarmed]),
);
const supports = Object.fromEntries(
  catalog.entries
    .filter((e) => e.kind === "support-gems")
    .map((e) => [e.id, e.body.split("\n").slice(1)]),
);
const triggerRates = {};
for (const event of ["Block", "Dodge", "CharmUse", "Freeze", "Shock"]) {
  const part = skills["MetaCastOn" + event + "Player"].stat_sets[0];
  const stats = part.static.stats;
  const gain =
    stats.find((s) => s.id.includes("_gain_X_centienergy_")).value / 100;
  const mod = stats.findIndex((s) => s.id === "energy_generated_+%");
  triggerRates[event] = Object.fromEntries(
    Object.entries(part.per_level)
      .filter(([lv]) => +lv <= 40)
      .map(([lv, row]) => [
        lv,
        gain * (1 + (row.stats?.[mod]?.value ?? 0) / 100),
      ]),
  );
}
write("character", {
  triggerRates,
  equipment,
  cycles: Object.fromEntries(
    Object.entries(cycles).filter(([k]) => gems[k] || dots[k]),
  ),
  multipliers,
  uniqueRevision: uniqueSource.revision,
  unarmed,
  dots,
  uniques,
  bases: Object.fromEntries(
    catalog.entries
      .filter(
        (e) =>
          gear[e.id] && ["Conqueror Plate", "Spiral Wraps"].includes(e.name),
      )
      .map((e) => [e.name, e.id]),
  ),
  supports,
  version: catalog.version,
  commit: catalog.commit,
  gear,
  gems,
});
console.log(
  "Gear and gems",
  Object.keys(gear).length,
  Object.keys(gems).length,
);
