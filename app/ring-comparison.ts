import type { Values } from "./compare";

export function lightningRingReply(
  question: string,
  inputs?: [Values, Values],
) {
  const compare =
    /\b(compare|which|better|choose|use|swap)\b|哪[枚个件]|对比|比较|怎么选|换/u;
  if (!(
    /\brings?\b|戒指/i.test(question) &&
    /\blightning\b|闪电|雷电/i.test(question) &&
    compare.test(question.toLowerCase())
  ))
    return;

  const getStat = (stats: Values, pattern: RegExp) =>
    Object.entries(stats).find(([name]) => pattern.test(name.trim()))?.[1];
  const resistance = /^(?:lightning\s+resistance|闪电抗性|雷电抗性)\s*%?$/i;
  const life = /^(?:maximum\s+life|max\s+life|life|最大生命(?:值)?)$/i;
  const left = inputs && getStat(inputs[0], resistance);
  const right = inputs && getStat(inputs[1], resistance);
  if (!inputs || left === undefined || right === undefined) {
    const pastedStats = !inputs && /\d\s*%|=\s*[+-]?\d/.test(question);
    return {
      needsGear: true,
      text:
        (pastedStats
          ? "Confirm which value belongs to each ring in the comparison fields. "
          : "") +
        "Enter the Lightning Resistance on each ring and I can tell you which gives you more. If their Maximum Life differs, include that too so I can show the trade-off.",
    };
  }
  const delta = Math.abs(Number((right - left).toFixed(5)));
  if (!delta)
    return {
      needsGear: false,
      text: "Both rings give the same Lightning Resistance. Swapping between them won't improve it.",
    };
  const preferred = right > left ? "B" : "A";
  const lifeA = getStat(inputs[0], life);
  const lifeB = getStat(inputs[1], life);
  const lifeDelta =
    lifeA !== undefined && lifeB !== undefined
      ? Number(((preferred === "A" ? 1 : -1) * (lifeA - lifeB)).toFixed(5))
      : undefined;
  const tradeoff = lifeDelta
    ? ` and ${lifeDelta > 0 ? "adds" : "costs"} ${Math.abs(lifeDelta)} Maximum Life`
    : "";
  return {
    needsGear: false,
    text: `If Lightning Resistance is your priority, use Ring ${preferred}. It gives ${delta} percentage points more Lightning Resistance${tradeoff}. To judge the effect on damage taken, share your current Lightning Resistance and its cap.`,
  };
}
