export function weapon(text) {
  if (text.length > 16000) return null;
  const lines = text
    .trim()
    .split(/\r?\n/)
    .map((l) =>
      l.trim().replace(/\s*\((?:augmented|unmet|\d+[-–]\d+)\)/gi, ""),
    );
  if (lines.filter((l) => /^Rarity:/i.test(l)).length > 1) return null;
  const speed = lines.filter((l) => /^Attacks per Second:/i.test(l));
  const aps = Number(speed[0]?.match(/:\s*(\d*\.?\d+)$/)?.[1]);
  if (speed.length !== 1 || !Number.isFinite(aps) || aps < 0.01 || aps > 100)
    return null;
  const parts = { physical: 0, elemental: 0, chaos: 0 };
  const seen = new Set();
  for (const line of lines) {
    const m = line.match(
      /^(physical|elemental|cold|fire|lightning|chaos) damage:\s*(.*)$/i,
    );
    if (!m) continue;
    const type = m[1].toLowerCase();
    if (seen.has(type)) return null;
    seen.add(type);
    const key = type === "physical" || type === "chaos" ? type : "elemental";
    if (
      key === "elemental" &&
      type !== "elemental" &&
      lines.some((l) => /^Elemental Damage:/i.test(l))
    )
      continue;
    for (const pair of m[2].split(",")) {
      const r = pair.trim().match(/^(\d+)\s*[-–]\s*(\d+)$/);
      if (!r || !Number.isSafeInteger(+r[2]) || +r[1] > +r[2]) return null;
      parts[key] += ((+r[1] + +r[2]) * aps) / 2;
    }
  }
  const total = parts.physical + parts.elemental + parts.chaos;
  return total > 0 && Number.isFinite(total) ? { ...parts, total, aps } : null;
}
