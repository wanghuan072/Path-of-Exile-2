import assert from "node:assert/strict";
import { createHash } from "node:crypto";
const slug = (s) =>
  s
    .toLowerCase()
    .replaceAll("'", "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const clean = (s) =>
  s.replace(/\[(?:[^|\]]+\|)?([^\]]+)\]/g, "$1").replace(/<\/?\w+>/g, "");
export function normalize(r, m) {
  const entries = [],
    rejects = [],
    routes = new Set(),
    art = [],
    paths = new Set();
  function walk(rows, p = "") {
    for (const x of rows)
      if (x.type === "directory")
        walk(x.contents, p + (x.name === "." ? "" : x.name + "/"));
      else if (x.type === "file") paths.add(p + x.name);
  }
  walk(r.index);
  const source = (k) => m.files[k].url;
  const official =
    "https://github.com/grindinggear/poe2-skilltree-export/blob/" +
    m.commit +
    "/data.json";
  function add(
    kind,
    id,
    name,
    type,
    body,
    src,
    props = {},
    links = [],
    extra = {},
  ) {
    assert(name && id && type, id);
    const prefix = ["classes", "guides", "updates", "builds"].includes(kind)
      ? "/"
      : kind === "passives"
        ? "/skill-tree/"
        : "/database/";
    let href = prefix + kind + "/" + (slug(name) || slug(id));
    if (routes.has(href))
      href += "-" + createHash("sha256").update(id).digest("hex").slice(0, 8);
    routes.add(href);
    const e = {
      kind,
      id,
      href,
      name,
      type,
      body: clean(body),
      source: src,
      props,
      links,
      patch: "Unmapped export",
      aliases: [],
      ...extra,
    };
    entries.push(e);
    return e;
  }
  for (const [k, v] of Object.entries(r.world_areas))
    if (!v.name || k === "NULL")
      rejects.push([k, "area sentinel or missing name"]);
  const nodes = Object.entries(r.tree.nodes)
    .filter(([k]) => k !== "root")
    .map(([k, x]) => {
      assert(
        +k === x.skill &&
          Number.isFinite(x.x) &&
          Number.isFinite(x.y) &&
          r.tree.groups[x.group],
      );
      const edges = [
        ...new Set([...x.in, ...x.out].filter((v) => v !== "root").map(Number)),
      ];
      assert(edges.every((v) => r.tree.nodes[v]));
      const type = x.isKeystone
        ? "Keystone"
        : x.isNotable
          ? "Notable"
          : x.isJewelSocket
            ? "Jewel"
            : x.classStartIndex
              ? "Start"
              : x.ascendancyId
                ? "Ascendancy"
                : "Passive";
      const name = x.name || type,
        body = x.stats.map(clean).join("\n");
      const e =
        (x.isKeystone || x.isNotable) &&
        body &&
        add(
          "passives",
          "node:" + k,
          name,
          type,
          body,
          [official],
          { Hash: k, Branch: x.ascendancyId || "Main tree" },
          [],
          { node: +k, patch: "GGG " + m.commit.slice(0, 8) },
        );
      return {
        id: +k,
        x: x.x,
        y: x.y,
        edges,
        name,
        type,
        body,
        branch: x.ascendancyId,
        href: e?.href || undefined,
      };
    });
  const styles = {
    Ranger: "Ranged",
    Witch: "Minions · Spellcaster",
    Warrior: "Melee",
    Huntress: "Melee · Ranged",
    Mercenary: "Ranged",
    Sorceress: "Spellcaster",
    Druid: "Melee · Spellcaster",
    Monk: "Melee",
    Shadow: "Melee",
    Duelist: "Melee",
  };
  for (const [i, c] of r.tree.classes.entries()) {
    const a = r.characters.find((x) => x.name === c.name),
      asc = c.ascendancies.filter(
        (x) =>
          x.name &&
          r.ascendancies[x.id]?.character?.[0] === a.metadata_id &&
          !r.ascendancies[x.id].disabled,
      );
    if (!asc.length || !styles[c.name]) {
      rejects.push([c.name, "unconfirmed class"]);
      continue;
    }
    const { strength, dexterity, intelligence, life, mana } = a.base_stats;
    assert.deepEqual(
      [strength, dexterity, intelligence],
      [c.base_str, c.base_dex, c.base_int],
    );
    add(
      "classes",
      "class:" + a.metadata_id,
      c.name,
      styles[c.name],
      "Starting attributes and ascendancies. Playstyle tags are editorial suggestions.",
      [official, source("characters"), source("ascendancies")],
      {
        Strength: strength,
        Dexterity: dexterity,
        Intelligence: intelligence,
        Life: life,
        Mana: mana,
        Ascendancies: asc.map((x) => x.name).join(", "),
      },
      [],
      {
        image: slug(c.name) === "duelist" ? "templar" : slug(c.name),
        node: nodes.find((n) => r.tree.nodes[n.id].classStartIndex?.includes(i))
          .id,
        asc: asc.map((x) => ({ id: x.id, name: x.name })),
      },
    );
  }
  function image(id, file) {
    if (!file || /[:\\]|\.\.|^\//.test(file)) return;
    art.push({
      id,
      file,
      match:
        ["webp", "png"].find((ext) => paths.has(file.replace(/dds$/, ext))) ||
        null,
      rights: "blocked",
    });
  }
  const byKey = new Map();
  for (const [key, x] of Object.entries(r.skill_gems)) {
    const b = x.base_item,
      skills = x.grants_skills.map((k) => r.skills[k]);
    if (
      key !== b.id ||
      !b.display_name ||
      b.release_state !== "released" ||
      !skills.length ||
      skills.some((s) => !s) ||
      /DNT|Unused|Unique|Debug|Royale|Playtest/i.test(key + b.display_name)
    ) {
      rejects.push([key, "missing skill or excluded gem"]);
      continue;
    }
    const s = skills[0],
      support = x.gem_type === "support",
      g = s.support_gem,
      levels = Object.entries(s.per_level || {})
        .filter(([, l]) => l.costs || l.required_level)
        .map(([level, l]) => ({
          level,
          ...l.costs,
          Requirement: l.required_level,
        }));
    for (const row of levels)
      for (const group of s.stat_sets || []) {
        const value = group.per_level?.[row.level]?.damage_multiplier;
        if (value != null)
          row[(group.label?.[0] || group.id) + " damage multiplier (raw)"] =
            value;
      }
    const effects = (s.stat_sets || [])
      .map((group) => {
        const text = [
          ...new Set(
            Object.values(group.static?.stat_text || {}).filter(
              (t) => t && !t.includes("{"),
            ),
          ),
        ].join("\n");
        return text && (group.label?.[0] ? group.label[0] + " · " : "") + text;
      })
      .filter(Boolean)
      .join("\n");
    const e = add(
      support ? "support-gems" : "skill-gems",
      "gem:" + key,
      b.display_name,
      x.gem_type,
      [
        x.support_text ||
          skills
            .map(
              (t) => t.active_skill?.description || t.support_gem?.description,
            )
            .filter(Boolean)
            .join("\n"),
        effects,
      ]
        .filter(Boolean)
        .join("\n") || "See the exported constraints below.",
      [source("skill_gems"), source("skills")],
      {
        Family: x.support_gem_family || undefined,
        Tags: x.tags?.join(", "),
        Grants: x.grants_skills.join(", "),
        Types: s.active_skill?.types?.join(", "),
        Allowed: g?.allowed_types?.join(" "),
        Excluded: g?.excluded_types?.join(" "),
        "Cost multiplier (raw)": s.static?.cost_multiplier,
      },
      [],
      { levels, aliases: x.grants_skills },
    );
    byKey.set(key, e);
    image(e.id, x.icon_dds_file);
  }
  for (const [key, e] of byKey)
    e.links = (r.skill_gems[key].recommended_supports || [])
      .filter((k) => byKey.has(k))
      .map((k) => byKey.get(k).id);
  const slots = new Set(
    "Helmet BodyArmour Gloves Boots Bow Ring Belt Amulet Shield Quiver Staff Wand Sceptre Crossbow Spear Claw Focus Flail OneHandMace TwoHandMace OneHandSword TwoHandSword Dagger Quarterstaff".split(
      " ",
    ),
  );
  for (const slot of [
    "Body Armour",
    "One Hand Sword",
    "Two Hand Sword",
    "One Hand Mace",
    "Two Hand Mace",
    "One Hand Axe",
    "Two Hand Axe",
    "TowerShield",
    "Targe",
    "CrestShield",
    "Buckler",
    "Talisman",
    "Warstaff",
    "Focii",
    "Mace",
    "Sword",
    "Flask",
    "Jewel",
    "Charm",
    "LifeFlask",
    "ManaFlask",
  ])
    slots.add(slot);
  for (const [k, x] of Object.entries(r.uniques)) {
    if (
      !slots.has(x.item_class) ||
      !x.name ||
      x.is_alternate_art ||
      x.renamed_version ||
      /DNT|Unused/.test(x.name)
    ) {
      rejects.push([k, "unique outside scope or variant"]);
      continue;
    }
    const e = add(
      "items",
      "unique:" + k,
      x.name,
      x.item_class,
      "Unique identity only. Base, defence and rolled modifiers are unverified.",
      [source("uniques")],
      { Rarity: "Unique", Slot: x.item_class, Identity: x.id },
    );
    image(e.id, x.visual_identity?.dds_file);
  }
  const bases = new Map();
  for (const [k, x] of Object.entries(r.base_items)) {
    const p = x.properties,
      cur = x.item_class === "StackableCurrency";
    if (
      (!cur && (!k.includes("/Four") || /Unique|Demigod/i.test(k))) ||
      !x.name ||
      x.release_state !== "released" ||
      /DNT|Unused|Royale|Test/.test(k + x.name) ||
      !(slots.has(x.item_class) || (cur && p.description))
    ) {
      rejects.push([k, "outside selected bases"]);
      continue;
    }
    assert(r.item_classes[x.item_class], x.item_class);
    const props = cur
      ? { Instructions: clean(p.directions || ""), "Stack size": p.stack_size }
      : {
          Slot: x.item_class,
          Rarity: "Base",
          ...x.requirements,
          ...Object.fromEntries(
            Object.entries(p || {}).map(([k, v]) => [
              k,
              typeof v === "object" && v?.min != null
                ? v.min === v.max
                  ? v.min
                  : v.min + "–" + v.max
                : JSON.stringify(v),
            ]),
          ),
        };
    const e = add(
      cur ? "currency" : "items",
      "base:" + k,
      x.name,
      x.item_class,
      cur
        ? p.description
        : "Base values only. Item level and random rolls belong to individual drops.",
      [source("base_items")],
      props,
    );
    bases.set(k, e);
    image(e.id, x.visual_identity?.dds_file);
  }
  const mods = new Map();
  for (const table of Object.values(r.mods_by_base))
    for (const group of Object.values(table)) {
      const targets = group.bases
        .map((k) => bases.get(k))
        .filter((e) => e?.kind === "items");
      if (!targets.length) continue;
      for (const gen of ["prefix", "suffix"])
        for (const family of Object.values(group.mods[gen] || {}))
          for (const k of Object.keys(family)) {
            const x = r.mods[k];
            if (
              !x ||
              x.domain !== "item" ||
              x.generation_type !== gen ||
              !x.name ||
              !x.stats.length
            )
              continue;
            if (!mods.has(k))
              mods.set(
                k,
                add(
                  "modifiers",
                  "mod:" + k,
                  x.name + " · " + k,
                  gen,
                  x.stats
                    .map((s) => s.id + "  " + s.min + " – " + s.max + " (raw)")
                    .join("\n"),
                  [source("mods"), source("mods_by_base")],
                  {
                    Domain: x.domain,
                    Group: x.groups.join(", "),
                    "Required level (export)": x.required_level,
                  },
                ),
              );
            for (const t of targets)
              if (!t.links.includes("mod:" + k)) t.links.push("mod:" + k);
          }
    }
  const area = Object.values(r.world_areas).find(
    (x) =>
      x.name === "The Riverbank" &&
      x.act === 1 &&
      x.bosses.some((v) => v.endsWith("/SwollenMillerBoss")),
  );
  if (area)
    add(
      "bosses",
      "boss:miller",
      "The Bloated Miller",
      "Act 1",
      "The Riverbank · Reaching Clearfell. Historical encounter record. A raised log telegraphs a forward shockwave. A roar calls in Drowned. Editorial tip: move sideways during the wind-up and keep space for the adds. Current phases and loot have not been confirmed.",
      [
        source("world_areas"),
        "https://www.poe2wiki.net/wiki/The_Bloated_Miller?oldid=135292",
      ],
      {
        Location: area.name,
        Act: area.act,
        Attribution: "PoE2 Wiki contributors · revision 135292",
      },
    );
  const find = (id) => entries.find((x) => x.id === id);
  for (const [cls, gem, node, focus, tip] of [
    [
      "Ranger",
      "IceShot",
      30,
      "Mapping",
      "Aim through the leading enemy so the cone reaches the pack behind it. Check single-target performance separately.",
    ],
    [
      "Warrior",
      "RollingSlam",
      3762,
      "Melee",
      "Practise the timing of successive slams. Leave space to disengage between attacks.",
    ],
    [
      "Witch",
      "SkeletalSniper",
      17754,
      "Minions",
      "Check how many minions you can sustain before reserving more resources.",
    ],
    [
      "Sorceress",
      "Arc",
      2857,
      "Mapping",
      "Check whether you can reliably shock a single target before investing in another shock.",
    ],
  ]) {
    const c = entries.find((x) => x.kind === "classes" && x.name === cls),
      g = byKey.get(
        "Metadata/Items/" +
          (gem === "IceShot" ? "Gem" : "Gems") +
          "/SkillGem" +
          gem,
      ),
      n = find("node:" + node),
      asc = c.asc.find((x) => x.id === n.props.Branch);
    assert(g && asc, gem);
    add(
      "builds",
      "build:" + gem,
      g.name + " " + asc.name,
      focus,
      tip,
      [official, ...g.source],
      {
        Class: cls,
        Ascendancy: asc.name,
        Focus: focus,
        Author: "Exile AI editorial",
        Budget: "Flexible · no required unique in this outline",
      },
      [c.id, g.id, n.id],
      {
        image: c.image,
        node,
        stages: {
          campaign:
            "Start once " +
            g.name +
            " is available and usable. Test its cost against a single pack. Keep your current setup if you cannot sustain it.",
          "early-maps":
            "After unlocking maps, test " +
            g.name +
            " in a familiar area. Compare clear time and survival before changing a second slot. Review " +
            n.name +
            " once eligible.",
        },
      },
    );
  }
  for (const [title, id, body, img] of [
    [
      "How to position Ice Shot",
      "IceShot",
      "Line up two targets. Hit the nearer one and watch the shards behind it. Repeat from the side and compare coverage. A lone target cannot demonstrate pack coverage.",
      "ranger-wide",
    ],
    [
      "Choosing a Deadeye passive",
      "IceShot",
      "Inspect Gathering Winds and Endless Munitions on the tree. Compare a skill-use trigger with an extra projectile. Check that your skill fires projectiles before prioritising the latter.",
      "passives",
    ],
    [
      "Testing a slam rotation",
      "RollingSlam",
      "Read Ancestral Empowerment. Use two slams yourself and compare the second use with the first. Separate triggered skills from your test.",
      "warrior",
    ],
    [
      "Planning around shock",
      "Arc",
      "Read Strike Twice. Test shock application before changing gear. The ability to sustain two shocks does not guarantee that either will apply.",
      "sorceress",
    ],
  ]) {
    const b = find("build:" + id);
    add(
      "guides",
      "guide:" + slug(title),
      title,
      "Build Basics",
      body,
      b.source,
      { Author: "Exile AI editorial" },
      [
        b.id,
        ...b.links.slice(1),
        ...(title.startsWith("Choosing") ? ["node:12033"] : []),
      ],
      { image: img },
    );
  }
  const miller = find("boss:miller");
  if (miller)
    add(
      "guides",
      "guide:miller",
      "Reading the Bloated Miller’s attacks",
      "Bosses",
      "On the Riverbank, watch the log before committing to an attack. Step sideways when the boss winds up. After a roar, check for newly summoned enemies before re-engaging. If you are getting cornered, reposition before attacking again. Historical observations only.",
      miller.source,
      { Author: "Exile AI editorial", Attribution: miller.props.Attribution },
      [miller.id],
      { image: "bosses" },
    );
  for (const [patch, date, num, msg] of [
    [
      "1.0.0",
      "2026-12-08",
      4023062,
      "GGG announced the full release notes and moved subsequent updates to the Path of Exile 2 forum. This notice does not establish the patch of the data export.",
    ],
    [
      "0.5.5h",
      "2026-11-18",
      4016665,
      "Fixed blocked Atlas Delirium quest progress, lost Runeforging unlocks during certain migrations and missing leap damage for Cinder Spider.",
    ],
    [
      "0.5.5f",
      "2026-11-06",
      4012719,
      "Prepared support for an announcement and supporter packs. The original notice also reported a delay on Xbox.",
    ],
  ])
    add(
      "updates",
      "patch:" + patch,
      "Patch " + patch,
      "GGG announcement",
      msg,
      ["https://www.pathofexile.com/forum/view-thread/" + num],
      { Published: date },
      [],
      { patch },
    );
  return { entries, nodes, rejects, art };
}
