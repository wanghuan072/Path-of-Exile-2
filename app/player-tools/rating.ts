import { weapon } from "./checks.mjs";
export function quality(text: string) {
  const w = weapon(text);
  if (
    !w?.physical ||
    /^[ \t]*(Corrupted|Mirrored|Sanctified|Unidentified)\b/im.test(text) ||
    /quality.*instead/i.test(text)
  )
    return null;
  const entries = text.match(/^[ \t]*Quality:[^\r\n]*/gim) ?? [];
  if (entries.length > 1) return null;
  const raw = entries[0];
  const q = raw
    ? Number(raw.match(/:\s*\+?(\d+)%?(?:\s+\(augmented\))?\s*$/)?.[1])
    : 0;
  if (!(q >= 0 && q < 20)) return null;
  const physical = (w.physical * 120) / (100 + q);
  return { q, physical, total: w.total - w.physical + physical };
}
