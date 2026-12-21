export function hasNonLatinText(text: string) {
  return /[^\p{Script=Latin}\P{L}]/u.test(text);
}

export function playerError(message: unknown, fallback: string) {
  return typeof message === "string" &&
    message.trim() &&
    !hasNonLatinText(message)
    ? message
    : fallback;
}

const statAliases = new Map([
  ["闪电抗性", "Lightning Resistance"],
  ["雷电抗性", "Lightning Resistance"],
  ["火焰抗性", "Fire Resistance"],
  ["冰霜抗性", "Cold Resistance"],
  ["冰冷抗性", "Cold Resistance"],
  ["混沌抗性", "Chaos Resistance"],
  ["最大生命", "Maximum Life"],
  ["最大生命值", "Maximum Life"],
]);

export function englishStatName(stat: string) {
  const percent = /[%％]$/.test(stat);
  const name = statAliases.get(stat.replace(/[%％]$/, "").trim());
  return name ? name + (percent ? "%" : "") : stat;
}
