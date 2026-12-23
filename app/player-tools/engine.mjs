export const metrics = {
  energy_shield: "Energy Shield",
  armour: "Armour",
  evasion: "Evasion",
  ward: "Ward",
  pdps: "Physical DPS",
};
export const slots = ["Body Armour", "Helmet", "Gloves", "Boots", "Focus"];
export function rank(
  bases,
  metric,
  slot = "",
  level = 100,
  pure = true,
  forged = false,
) {
  return bases
    .filter(
      (b) =>
        b[metric] > 0 &&
        (!slot || slot === b.type) &&
        b.level <= level &&
        (forged || !b.name.startsWith("Runeforged ")) &&
        (!pure ||
          metric === "pdps" ||
          !["energy_shield", "armour", "evasion", "ward"].some(
            (k) => k !== metric && b[k] > 0,
          )),
    )
    .sort(
      (a, b) =>
        b[metric] - a[metric] ||
        a.level - b.level ||
        a.name.localeCompare(b.name),
    );
}
export function recipesFor(rows, query, liquids) {
  const terms = query.trim().toLowerCase().split(/\s+/);
  return rows.filter((r) => {
    const hay = [r.name, r.effect, r.id, ...r.liquids].join(" ").toLowerCase();
    if (!terms.every((t) => hay.includes(t))) return false;
    return liquids.every((v, i) => !v || r.liquids[i] === v);
  });
}
export function analyse(text, bases, pools, mods) {
  const lines = text
    .trim()
    .split(/\r?\n/)
    .map((l) => l.trim());
  const get = (key) =>
    lines
      .find((l) => l.startsWith(key + ":"))
      ?.slice(key.length + 1)
      .trim() || "";
  const rarity = get("Rarity"),
    level = /^\d{1,3}$/.test(get("Item Level"))
      ? Number(get("Item Level"))
      : NaN;
  const end = lines.findIndex((l) => /^-{4,}$/.test(l));
  if (
    end < 0 ||
    !rarity ||
    lines.filter((l) => l.startsWith("Rarity:")).length !== 1
  )
    return null;
  const title =
    lines
      .slice(0, end)
      .filter((l) => l && !l.includes(":"))
      .at(-1) || "";
  const matches = bases
    .filter(
      (b) =>
        title === b.name ||
        ((rarity === "Magic" || title.startsWith("Superior ")) &&
          (" " + title + " ").includes(" " + b.name + " ")),
    )
    .sort((a, b) => b.name.length - a.name.length);
  const base =
    matches[0] && matches[0].name.length !== matches[1]?.name.length
      ? matches[0]
      : undefined;
  const pool = base ? (pools[base.pool] || []).map((i) => mods[i]) : [];
  const stats = lines.filter((l) =>
    /\((?:implicit|rune|enchant|augmented rune)\)$/i.test(l),
  );
  const affixes = lines.flatMap((l) => {
    const m = l.match(
      /^\{\s*(.*?)\b(Prefix|Suffix) Modifier\b(?:\s+"([^"]+)")?(?:\s+\(Tier:\s*(\d+)\))?/i,
    );
    if (!m) return [];
    const side = m[2].toLowerCase(),
      name = m[3] || "";
    const links = pool.filter(
      (x) => x.side === side && x.name === name && x.level <= level,
    );
    const groups = [...new Set(links.map((x) => x.group))];
    return [
      {
        side,
        name,
        tier: m[4],
        special: !!m[1],
        group: groups.length === 1 ? groups[0] : null,
      },
    ];
  });
  const occupied = new Set(affixes.flatMap((a) => a.group?.split(", ") || []));
  const prefix = affixes.filter((x) => x.side === "prefix").length,
    suffix = affixes.length - prefix;
  const cap = rarity === "Rare" ? 3 : rarity === "Magic" ? 1 : 0;
  const flags = lines.filter((l) =>
    /^(Corrupted|Mirrored|Sanctified|Unidentified|Split|Fractured Item|Desecrated|Bloodforged)\b/i.test(
      l,
    ),
  );
  const blocked = flags.some((x) =>
    /^(Corrupted|Mirrored|Sanctified|Unidentified)/i.test(x),
  );
  const uncertain =
    !base ||
    !pool.length ||
    !(level > 0 && level <= 100) ||
    !cap ||
    !affixes.length ||
    lines.some(
      (line, i) =>
        /^\{.*(?:Prefix|Suffix) Modifier/i.test(line) &&
        (!line.endsWith("}") ||
          !lines[i + 1] ||
          /^(?:\{|-{4})/.test(lines[i + 1])),
    ) ||
    affixes.filter((a) => a.group).length !==
      new Set(affixes.map((a) => a.group).filter(Boolean)).size ||
    prefix > cap ||
    suffix > cap ||
    affixes.some((a) => a.special) ||
    /Modifiers? allowed|(?:additional|fewer) (?:prefix|suffix)|\b(?:desecrated|bloodforged|distorted)\b/i.test(
      text,
    ) ||
    lines.some(
      (l) =>
        l.startsWith("{") &&
        !/\b(?:prefix|suffix|implicit|enchant|rune) modifier\b/i.test(l),
    );
  const free = uncertain
    ? null
    : { prefix: cap - prefix, suffix: cap - suffix };
  const unknown = affixes.some((a) => !a.group);
  const candidates =
    !free || blocked || unknown
      ? []
      : pool
          .filter(
            (m) =>
              free[m.side] > 0 &&
              m.level <= level &&
              !m.group.split(", ").some((g) => occupied.has(g)),
          )
          .sort((a, b) => b.level - a.level);
  const status = blocked
    ? "Item state blocks ordinary crafting."
    : !free
      ? "Slots unconfirmed. Use advanced English text for identified, ordinary rare or magic equipment."
      : !free.prefix && !free.suffix
        ? "No open affix slots."
        : unknown
          ? "Unresolved modifier group. Candidate list withheld."
          : rarity === "Magic"
            ? "Magic item. Exalted Orbs require a rare item."
            : "Open slot detected. Check the target group before adding a modifier.";
  const aps = parseFloat(get("Attacks per Second"));
  const ranges = [
    "Physical",
    "Chaos",
    ...(get("Elemental Damage")
      ? ["Elemental"]
      : ["Lightning", "Fire", "Cold"]),
  ].flatMap((k) => [...get(k + " Damage").matchAll(/(\d+)\s*[-–]\s*(\d+)/g)]);
  const dps =
    Number.isFinite(aps) && aps > 0 && ranges.length
      ? ranges.reduce((sum, m) => sum + (+m[1] + +m[2]) / 2, 0) * aps
      : null;
  return {
    base,
    title,
    rarity,
    level,
    quality: parseInt(get("Quality"), 10),
    stats,
    affixes,
    flags,
    free,
    prefix,
    suffix,
    status,
    candidates,
    dps,
  };
}
