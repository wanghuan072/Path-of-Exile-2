type Message = { role: "user" | "assistant"; content: string };

export const latestUpdate =
  /\b(?:latest|newest|current|most recent)\s+(?:(?:game|poe\s*2|path of exile 2)\s+)?(?:patch(?:es)?|hotfix(?:es)?|version|update)\b|(?:最新|当前|當前)(?:的)?\s*(?:(?:poe|流放之路|流亡黯道)\s*2\s*)?(?:补丁|補丁|热修|熱修|版本|更新)/i;
export const versionReset =
  /\b(?:ignore|forget) (?:the |earlier |previous )?(?:patch|version)\b|\b(?:any (?:patch|version) is fine|no (?:patch|version) restriction)\b|不限版本|不限定版本|忽略版本|不看版本/i;

// Keep a release family distinct from a request for its launch patch.
export function versionScopes(text: string) {
  text = text.normalize("NFKC").replace(/(?<![\d.])v?(\d+\.\d+)\.x\b/gi, "v$1");
  return [
    ...new Set(
      [
        ...text.matchAll(
          /(?<![\d.])v?(\d+\.\d+(?:\.\d+[a-z]?)?)\b(?!\.\d|[\d%％])/gi,
        ),
      ]
        .filter(
          ({ 0: token, 1: value, index }) =>
            value.split(".").length === 3 ||
            token.toLowerCase().startsWith("v") ||
            /^\s*\d+\.\d+\s*$/.test(text) ||
            /(?:\bpatch|\bversion|\bpoe\s*2|\bpath of exile 2|补丁|版本|流放之路\s*2)\s*[:：]?\s*$/i.test(
              text.slice(0, index),
            ) ||
            /(?:\bpatch(?:es)?|\bversion(?:s)?|补丁|版本)\s*[:：]?\s*v?\d+\.\d+(?:\.\d+[a-z]?)?\s*(?:and|vs\.?|versus|与|和|、|\/|→|到)\s*$/i.test(
              text.slice(0, index),
            ) ||
            /^\s*(?:补丁|版本|正式版|赛季|release\b|patch\b|league\b)/i.test(text.slice(index + token.length)) ||
            (/^[01]\.\d+$/.test(value) && /(?:^|\bin\s+|\bsince\s+|按|从|自)\s*$/i.test(text.slice(0,index))
              && !/^\s*(?:seconds?\b|s\b|metres?\b|meters?\b|attacks?\b|damage\b|mana\b|秒|米|倍|攻速|伤害|x\b)/i.test(text.slice(index + token.length))),
        )
        .map(([, value]) => value.toLowerCase()),
    ),
  ];
}

export function mentionedPatches(text: string) {
  return versionScopes(text).map(v => v.split(".").length === 2 ? v + ".0" : v);
}

export function conversationPatch(messages: Message[], previous?: string) {
  let patch = previous;
  for (const { role, content } of messages) {
    if (role !== "user") continue;
    if (versionReset.test(content)) {
      patch = undefined;
      continue;
    }
    const unique = versionScopes(content);
    // Inherit a single scope. Multi-version comparisons remain explicit for this turn.
    if (unique.length === 1) patch = unique[0];
    if (unique.length > 1 || (!unique.length && latestUpdate.test(content)))
      patch = undefined;
  }
  return patch;
}

export function compactText(text: string, limit: number) {
  if (text.length <= limit) return text;
  const marker = "\n[…]\n";
  const start = Math.floor((limit - marker.length) * 0.7);
  return (
    text.slice(0, start) + marker + text.slice(-(limit - marker.length - start))
  );
}

export function recentContext(
  messages: Message[],
  turns: number,
  limits: Record<Message["role"], number>,
) {
  return messages.slice(-turns * 2).map(({ role, content }) => ({
    role,
    content: compactText(content, limits[role]),
  }));
}
