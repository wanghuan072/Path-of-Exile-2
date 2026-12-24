import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const file = "data/build-spirit.json";
const source = (snapshot) => "data/raw/" + snapshot + "/skills.min.json";

function qualityLines(sets, field) {
  const lines = new Map();
  for (const set of sets)
    for (const { stat, stats } of set.static?.[field] ?? []) {
      const rates = Object.entries(stats).filter(
        ([k]) => k !== "dummy_stat_display_nothing",
      );
      if (!rates.length) continue;
      const key = JSON.stringify(rates);
      if (lines.has(key)) continue;
      const template =
        stat ||
        (rates[0][0] === "active_skill_base_area_of_effect_radius"
          ? "+{active_skill_base_area_of_effect_radius/divide_by_ten_1dp_if_required} metres to radius"
          : "");
      if (!template) throw Error("Missing quality text: " + key);
      const text = template
        .replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, "$1")
        .replace(
          /, up to \{plague_bearer_maximum_stored_poison_damage\}[\s\S]*/,
          "",
        )
        .replace(
          "Gains a Stage every {base_active_skill_buff_stack_gain_frequency_ms/milliseconds_to_seconds_2dp_if_required} seconds, up to a maximum of",
          "Maximum",
        )
        .replace(
          "Withers enemies in your Presence every",
          "Wither interval in Presence",
        )
        .replace("Spawn a new Swarm once every", "Swarm interval")
        .replace(
          "at least {skill_attrition_culling_strike_at_x_or_more_stacks} seconds",
          "the required time (threshold change {skill_attrition_culling_strike_at_x_or_more_stacks} seconds)",
        )
        .replace(/ is \{/g, " change {")
        .replace(/\{([^}/]+)(?:\/([^}]+))?\}/g, (_, name, fmt) => {
          const i = rates.findIndex(([k]) => k === name);
          if (
            i < 0 ||
            (fmt &&
              !/^(negate|milliseconds_to_seconds_2dp_if_required|milliseconds_to_seconds_1dp|divide_by_ten_1dp_if_required)$/.test(
                fmt,
              ))
          )
            throw Error(template);
          return (
            "{" +
            i +
            ":" +
            (fmt === "negate"
              ? -1
              : fmt?.startsWith("milliseconds")
                ? 1000
                : fmt
                  ? 10
                  : 1) +
            "}"
          );
        });
      lines.set(key, {
        text,
        rates: rates.map(([, rate]) => rate),
        efficiency: stats["base_reservation_efficiency_+%"] ?? 0,
      });
    }
  return [...lines.values()];
}

function extract(snapshot) {
  const skills = read(source(snapshot));
  const raw = "data/raw/" + snapshot + "/";
  const definitions = read(raw + "skill_gems.min.json");
  const bases = Object.values(read(raw + "base_items.min.json"));
  const guides = read("data/build-guides.local.json");
  const weapons = new Set(
    guides.flatMap((g) =>
      g.stages.flatMap((s) =>
        s.gear
          .filter((x) => x.includes(", Weapon "))
          .map((x) => x.split(", ")[0]),
      ),
    ),
  );
  const requirements = Object.fromEntries(
    bases
      .filter(
        (x) =>
          weapons.has(x.name) &&
          x.release_state === "released" &&
          x.requirements,
      )
      .map((x) => [x.name, x.requirements]),
  );
  const tiers = {};
  const unlocks = {};
  const { nodes, entries } = read(
    "data/releases/" + snapshot + "/catalog.json",
  );
  const gems = entries.filter((g) => g.kind === "skill-gems");
  const names = new Set(
    guides.flatMap((g) =>
      g.stages.flatMap((s) => s.skills.map((n) => n.toLowerCase())),
    ),
  );
  names.add("comet");
  const quality = {};
  const triggers = {};
  const cycles = {};
  const cycleStats = {
    "wind dancer": [
      "wind_dancer_stages_gained_every_x_ms",
      "wind_dancer_maximum_number_of_stages",
    ],
    "ghost dance": [
      "base_cooldown_modifiable_repeat_interval_ms",
      "ghost_dance_max_stacks",
    ],
    "withering presence": [
      "skill_withering_presence_frequency_ms",
      "base_skill_effect_duration",
    ],
    "herald of thunder": ["herald_of_thunder_storm_max_hits"],
    "jagged edge": [
      "skill_buff_grants_maximum_jagged_edges_+",
      "skill_buff_grants_jagged_edge_base_buff_duration_ms",
    ],
  };
  const costs = {};
  const supports = entries
    .flatMap((g) => {
      if (g.kind !== "support-gems") return [];
      const amount = skills[g.props.Grants]?.static?.reservations?.spirit;
      if (!amount) return [];
      const allowed = String(g.props.Allowed);
      if (
        ![
          "Persistent Buff AND",
          "Banner Persistent Buff AND AND",
          "Companion",
          "Herald",
        ].includes(allowed) ||
        g.props.Excluded
      )
        throw Error("Review support restrictions: " + g.name);
      return [
        {
          name: g.name,
          // Subjugation was renamed from Refraction III and keeps its category.
          family:
            g.name === "Subjugation"
              ? "Refraction"
              : g.name.replace(/ I+$/, ""),
          lineage: g.props.Tags.split(", ").includes("lineage"),
          amount,
          effect: g.body.split("\n")[0],
          needs: allowed.split(" ").filter((t) => t !== "AND"),
        },
      ];
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  const tags = {};
  for (const name of names) {
    const matches = gems.filter((g) => g.name.toLowerCase() === name);
    // Weapon-granted variants can share a name with a cuttable gem.
    const gem =
      matches.find((g) => definitions[g.id.slice(4)]?.crafting_level > 0) ??
      matches[0];
    const tier = definitions[gem?.id.slice(4)]?.crafting_level;
    if (tier) tiers[name] = tier;
    const node = nodes.find((n) =>
      n.body?.includes("Grants Skill: {" + gem?.name + "}"),
    );
    if (node && !tier) unlocks[name] = node.name;
    const raw = skills[gem?.props.Grants?.split(",")[0]];
    const sets = gem.props.Grants.split(", ").flatMap(
      (k) => skills[k]?.stat_sets ?? [],
    );
    if (cycleStats[name]) {
      const set = sets[0];
      cycles[name] = Object.values(set.per_level).map((level) =>
        cycleStats[name].map((key) => {
          const idx = set.static.stats.findIndex((x) => x.id === key);
          const value = level.stats[idx]?.value ?? set.static.stats[idx]?.value;
          if (!Number.isFinite(value)) throw Error("Review cycle: " + key);
          return value;
        }),
      );
    }
    quality[name] = [
      qualityLines(sets, "quality_stats"),
      qualityLines(sets, "alt_quality_stats"),
    ];
    if (["cast on critical", "cast on elemental ailment"].includes(name)) {
      const set = sets[0];
      const i = set.static.stats.findIndex(
        (x) => x.id === "energy_generated_+%",
      );
      triggers[name] = Array.from(
        { length: 20 },
        (_, j) => set.per_level[j + 1].stats[i].value,
      );
    }
    const fixed = raw?.static?.reservations?.spirit;
    const curse = raw?.stat_sets?.[0]?.static?.stats?.find(
      (x) => x.id === "blasphemy_base_spirit_reservation_per_socketed_curse",
    )?.value;
    if (curse) costs[name] = { unit: "curse", values: [curse] };
    else if (raw?.per_level?.[1]?.reservations?.spirit) {
      const values = Array.from(
        { length: Object.keys(raw.per_level).length },
        (_, i) => raw.per_level[i + 1]?.reservations?.spirit,
      );
      if (!values.every(Number.isFinite))
        throw Error("Incomplete reservations for " + name);
      costs[name] = { unit: "minion", values };
    } else if (fixed) costs[name] = { unit: "skill", values: [fixed] };
    else if (
      /Persistent|Reservation/i.test(gem?.props.Types) ||
      name === "tame beast"
    )
      costs[name] = { unit: "manual", values: [] };
    if (costs[name])
      tags[name] = gem.props.Types.split(", ").filter((t) =>
        [
          "Persistent",
          "Buff",
          "Herald",
          "Companion",
          "Banner",
          "Meta",
          "CreatesMinion",
        ].includes(t),
      );
  }
  const mods = read(raw + "mods.min.json");
  const affixes = Object.entries(mods)
    .filter(([key]) =>
      /^(IncreasedSpirit|LocalIncreasedSpiritPercent|GlobalMinionSpellSkillGemLevel(?:WeaponPrefix)?)\d+$/.test(
        key,
      ),
    )
    .map(([, m]) => ({
      name: m.name,
      level: m.required_level,
      slots: m.spawn_weights
        .filter((t) => t.weight)
        .map((t) => t.tag.replaceAll("_", " "))
        .join(" / "),
      stat: m.stats[0].id,
      min: m.stats[0].min,
      max: m.stats[0].max,
    }))
    .filter((m) => m.slots);
  return {
    snapshot,
    costs,
    tiers,
    unlocks,
    requirements,
    supports,
    tags,
    quality,
    triggers,
    cycles,
    affixes,
  };
}

export function validateSpirit(check, snapshot) {
  // Verification of a candidate runs before its generated files replace the active ones.
  const active = read("data/active.json").id;
  const saved = read(file);
  const generated = existsSync(source(snapshot)) ? extract(snapshot) : null;
  const candidate = snapshot !== active && saved.snapshot !== snapshot;
  if (candidate && !generated)
    throw Error("No candidate Spirit data for " + snapshot);
  const data = candidate ? generated : saved;
  check(
    data.snapshot === snapshot,
    "Refresh Spirit costs with node tools/build-spirit.mjs",
  );
  if (generated)
    check(
      JSON.stringify(data) === JSON.stringify(generated),
      "Spirit costs changed. Run node tools/build-spirit.mjs",
    );
  check(
    data.tiers?.["skeletal brute"] > 0 &&
      data.costs["skeletal brute"]?.values[data.tiers["skeletal brute"] - 1] >
        0,
    "Missing Brute starting tier",
  );
  check(
    data.requirements?.["Masterwork Trap"]?.level > 0,
    "Trap requirements missing",
  );
  check(
    data.supports?.some((g) => g.name === "Clarity I" && g.amount > 0) &&
      Object.keys(data.costs).every((name) => data.tags?.[name]),
    "Missing reservation support data",
  );
  for (const name of [
    "skeletal sniper",
    "skeletal brute",
    "blasphemy",
    "cast on critical",
    "herald of thunder",
  ])
    check(data.costs[name]?.values?.[0] > 0, "Missing Spirit cost for " + name);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  writeFileSync(
    file,
    JSON.stringify(extract(read("data/active.json").id), null, 2) + "\n",
  );
