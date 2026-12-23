import { weapon as weaponStats } from "./checks.mjs";
import { rank, metrics, slots, recipesFor, analyse } from "./engine.mjs";

export function prepareTools(catalog, index) {
  if (
    !index ||
    index.schema !== 1 ||
    catalog.id !== index.id ||
    catalog.commit !== index.commit ||
    catalog.version !== index.version
  )
    throw Error("Mismatched player index");
  const mods = catalog.entries
    .filter((e) => e.kind === "modifiers")
    .map((e) => ({
      id: e.id,
      name: e.name.split(" · ")[0],
      side: e.type,
      group: e.props.Group,
      level: e.props["Required level (export)"],
      text: index.labels[e.id],
    }));
  const numbers = new Map(mods.map((m, i) => [m.id, i]));
  const unique = new Map(),
    pools = [];
  const bases = catalog.entries
    .filter((e) => e.kind === "items" && e.props.Rarity === "Base")
    .map((e) => {
      const ids = e.links
        .filter((k) => k.startsWith("mod:"))
        .map((k) => numbers.get(k));
      const key = ids.join(",");
      if (!unique.has(key)) {
        unique.set(key, pools.length);
        pools.push(ids);
      }
      const p = e.props;
      return {
        id: e.id,
        name: e.name,
        type: e.type,
        pool: unique.get(key),
        level: +p.level || 0,
        str: +p.strength || 0,
        dex: +p.dexterity || 0,
        int: +p.intelligence || 0,
        energy_shield: +p.energy_shield || 0,
        armour: +p.armour || 0,
        evasion: +p.evasion || 0,
        ward: +p.ward || 0,
        pdps:
          p.attack_time > 0
            ? (500 * (+p.physical_damage_min + +p.physical_damage_max)) /
              p.attack_time
            : 0,
      };
    });
  if (
    index.counts.bases !== bases.length ||
    index.counts.mods !== mods.length ||
    index.counts.recipes !== index.recipes.length ||
    mods.some((m) => !m.text) ||
    pools.some((p) => p.includes(undefined))
  )
    throw Error("Incomplete player index");
  return {
    bases,
    pools,
    mods,
    recipes: index.recipes,
    version: index.version,
    commit: index.commit,
  };
}

const slotPatterns = [
  /chest|body armou?r|robes?|胸甲|衣服/i,
  /helm|tiara|头盔/i,
  /gloves?|手套/i,
  /boots?|sandals|鞋/i,
  /\bfocus\b(?!\s+on)|法器/i,
];
export function toolEvidence(data, text, kind) {
  const { bases, mods, pools, recipes, commit, version } = data;
  const q = text.toLowerCase();
  function fact(path, name, body, links = [], category = "items") {
    if (kind && kind !== category) return [];
    const tree = category === "passives";
    return [
      {
        id: "player-tool:" + path,
        kind: category,
        name,
        body,
        href: path,
        type: "Local calculation",
        links,
        props: {},
        aliases: [],
        patch: tree ? "GGG " + commit.slice(0, 8) : "Unmapped export",
        source: [
          tree
            ? "https://github.com/grindinggear/poe2-skilltree-export/blob/" +
              commit +
              "/data.json"
            : "https://repoe-fork.github.io/poe2/base_items.min.json",
          ...(!tree && path.includes("analyzer")
            ? ["https://repoe-fork.github.io/poe2/mods.min.json"]
            : []),
        ],
      },
    ];
  }
  if (!q.includes("rarity:") && /anoint|instil|灌注|涂油|liquid /i.test(q)) {
    const liquids = [
      ...text.matchAll(/\b(?:(?:Diluted|Concentrated) )?Liquid \w+/gi),
    ].map((m) => m[0].toLowerCase());
    const id = q.match(/(?:node|passive)\s*#?(\d{1,5})\b/)?.[1];
    const names = new Map(
      recipes.flatMap((r) => r.liquids).map((n) => [n.toLowerCase(), n]),
    );
    const order = liquids.map((l) => names.get(l));
    const words = " " + q.replace(/[^a-z0-9' -]/g, " ") + " ";
    let matches = id
      ? recipes.filter((r) => String(r.id) === id)
      : liquids.length === 3 && !order.includes(undefined)
        ? recipesFor(recipes, "", order)
        : recipes.filter((r) =>
            words.includes(" " + r.name.toLowerCase() + " "),
          );
    if (matches.length && !id && !liquids.length) {
      const longest = Math.max(...matches.map((r) => r.name.length));
      matches = matches.filter((r) => r.name.length === longest);
    }
    if (matches.length)
      return fact(
        "/tools/anoint-calculator",
        "Ordered instilling recipes",
        matches
          .slice(0, 4)
          .map(
            (r) =>
              r.name +
              " (#" +
              r.id +
              ") " +
              r.liquids.join(" → ") +
              " — " +
              r.effect +
              (r.only ? " (instilling only)" : ""),
          )
          .join("\n"),
        [],
        "passives",
      );
    if (liquids.length === 3 && !order.includes(undefined))
      return fact(
        "/tools/anoint-calculator",
        "Ordered instilling recipes",
        "No recipe in this order. Check permutations.",
        [],
        "passives",
      );
  }
  // Compare pasted weapons separately; never combine two items' affixes.
  const headers = [...text.matchAll(/^[ \t]*Rarity:/gim)];
  if (headers.length > 1) {
    if (headers.length !== 2) return [];
    const pair = headers.map((h, i) => weaponStats(text.slice(h.index, headers[i+1]?.index)));
    if (pair.some(w => !w)) return [];
    return fact("/tools/item-analyzer", "Weapon DPS comparison",
      pair.map((w,i) => "Weapon " + (i+1) + " displayed DPS " + w.total.toFixed(2) +
        " (physical " + w.physical.toFixed(2) + ", elemental " + w.elemental.toFixed(2) +
        ", chaos " + w.chaos.toFixed(2) + ").").join(" ") +
        " Before character and skill effects.");
  }
  if (/Rarity: /i.test(text)) {
    const item = analyse(text, bases, pools, mods);
    const displayed = weaponStats(text);
    if (item?.base)
      return fact(
        "/tools/item-analyzer",
        "Equipment analysis",
        item.base.name +
          " " +
          item.rarity +
          " ilvl " +
          (item.level || "unknown") +
          ". " +
          item.status +
          (item.free
            ? " Open prefixes " +
              item.free.prefix +
              ", open suffixes " +
              item.free.suffix +
              "."
            : "") +
          (displayed ? " Weapon DPS " + displayed.total.toFixed(1) : "") +
          " Ordinary candidate tiers after group and level filters: " +
          (item.candidates.length || "none confirmed") +
          (item.candidates.length
            ? ". Examples: " +
              item.candidates
                .slice(0, 5)
                .map((m) => m.side + " " + m.text + " (ilvl " + m.level + ")")
                .join(" | ")
            : "") +
          ". No roll probabilities.",
        [item.base.id],
      );
  }
  if (
    /(?:\bilvl|item level|物等|物品等级)/i.test(q) &&
    /energy shield|\bes\b|能量护盾/i.test(q) &&
    /flat|固定|\bt1\b|最高档/i.test(q) &&
    !/%|percent|百分比/.test(q)
  ) {
    const level = Number(
      q.match(/(?:ilvl|item level|物等|物品等级)\s*:?\s*(\d{1,3})/i)?.[1] ||
        q.match(/(\d{1,3})\s*(?:ilvl|物等)/)?.[1],
    );
    const found = bases
      .filter((b) => q.includes(b.name.toLowerCase()))
      .sort((a, b) => b.name.length - a.name.length);
    const b = found[0];
    if (b && b.name !== found[1]?.name && level > 0 && level <= 100) {
      const top = pools[b.pool]
        .map((i) => mods[i])
        .filter((m) => /^mod:LocalIncreasedEnergyShield\d+$/.test(m.id))
        .sort((x, y) => y.level - x.level)[0];
      if (top)
        return fact(
          "/tools/item-analyzer",
          b.name + " flat ES prefix",
          top.text +
            " requires ilvl " +
            top.level +
            ". At ilvl " +
            level +
            " the level requirement is " +
            (level >= top.level ? "met" : "not met") +
            ". Check free prefixes and group " +
            top.group +
            ".",
          [b.id, top.id],
        );
    }
  }
  const metric = /energy shield|\bes\b|能量护盾/.test(q)
    ? "energy_shield"
    : /physical dps|pdps|物理秒伤/.test(q)
      ? "pdps"
      : /evasion|闪避/.test(q)
        ? "evasion"
        : /\bward\b/.test(q)
          ? "ward"
          : /armour|护甲/.test(q)
            ? "armour"
            : null;
  if (
    metric &&
    /best|highest|top |ranking|which base|pure es|最高|排行|最佳|纯能量护盾/.test(
      q,
    ) &&
    /bas(?:e|es)|armou?r|gear|底材|基底|装备/.test(q)
  ) {
    const level = Number(
      q.match(/(?:character level|level|等级)\s*(\d{1,3})/)?.[1] || 100,
    );
    const requested = q.match(/^which (.+?) bases have the highest /)?.[1];
    const explicit = bases.find(
      (b) => b.type.toLowerCase() === requested,
    )?.type;
    const slot =
      requested === "equipment"
        ? ""
        : explicit || slots.find((_, i) => slotPatterns[i].test(q));
    const weapon =
      metric === "pdps"
        ? [
            "Crossbow",
            "Bow",
            "Spear",
            "Dagger",
            "Two Hand Mace",
            "One Hand Mace",
            "Warstaff",
          ].find((n) => q.includes(n.toLowerCase()))
        : undefined;
    const pure = !/hybrid|mixed|混合/.test(q);
    const rows = rank(
      bases,
      metric,
      requested === "equipment" ? "" : explicit || weapon || slot,
      level,
      pure,
      /runeforged/.test(q),
    );
    const best =
      slot || weapon
        ? rows.slice(0, 5)
        : [...new Set(rows.map((r) => r.type))]
            .map((t) => rows.find((b) => b.type === t))
            .slice(0, 12);
    if (best.length)
      return fact(
        "/database/best-bases",
        "Base " + metrics[metric] + " ranking",
        "Export " +
          version +
          ", max required level " +
          level +
          ", before quality or rolls. " +
          (pure && metric !== "pdps" ? "Single defence only. " : "") +
          best
            .map((b) => b.type + " — " + b.name + " " + +b[metric].toFixed(2))
            .join(" | "),
        best.map((b) => b.id),
      );
  }
  return [];
}
