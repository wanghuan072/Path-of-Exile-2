type Message = { role: "user" | "assistant"; content: string };

export const latestUpdate =
  /\b(?:latest|newest|current|most recent)\s+(?:game\s+)?(?:patch(?:es)?|hotfix(?:es)?|version|update)\b|(?:最新|当前)(?:的)?(?:补丁|热修|版本|更新)/i;
export const versionReset =
  /\b(?:ignore|forget) (?:the |earlier |previous )?(?:patch|version)\b|\b(?:any (?:patch|version) is fine|no (?:patch|version) restriction)\b|不限版本|不限定版本|忽略版本|不看版本/i;

export function mentionedPatches(text: string) {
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
            /(?:\bpatch|\bversion|补丁|版本)\s*[:：]?\s*$/i.test(
              text.slice(0, index),
            ) ||
            /(?:\bpatch(?:es)?|\bversion(?:s)?|补丁|版本)\s*[:：]?\s*v?\d+\.\d+(?:\.\d+[a-z]?)?\s*(?:and|vs\.?|versus|与|和|、|\/|→|到)\s*$/i.test(
              text.slice(0, index),
            ) ||
            /^\s*(?:补丁|版本)/.test(text.slice(index + token.length)),
        )
        .map(([, value]) =>
          value.split(".").length === 2 ? value + ".0" : value.toLowerCase(),
        ),
    ),
  ];
}

export function conversationPatch(messages: Message[], previous?: string) {
  let patch = previous;
  for (const { role, content } of messages) {
    if (role !== "user") continue;
    if (versionReset.test(content)) {
      patch = undefined;
      continue;
    }
    const unique = mentionedPatches(content);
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
