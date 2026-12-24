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

// Only player messages carry intent. Keep versionScopes strict for evidence.
export function questionVersions(input: string) {
  const text = input.normalize("NFKC");
  const pair = /(?:^|[^\d.])v?([01]\.\d+(?:\.\d+[a-z]?)?)\s*(?:vs\.?|versus|→|对比|對比|到|和|与|and|to)\s*(?:patch\s+|version\s+|v)?([01]\.\d+(?:\.\d+[a-z]?)?)\b(?!\.\d|\s*(?:%|seconds?\b|metres?\b|meters?\b|damage\b|attacks?\b|秒|米|伤害|倍))/i.exec(text);
  if (pair && (/\b(?:compar\w*|difference\w*|between|versus|vs|changed|versions?|patch\w*)\b|对比|對比|变化|区别|差异|版本|→/i.test(text)))
    return [...new Set([...pair.slice(1).map(v=>v.toLowerCase()),...versionScopes(text)])];
  const focus = text
    .replace(/(?:(?:playing|played|been here)\s+(?:the game\s+)?since|(?:started playing|joined|returning|last played|quit|took a break)\s+(?:back )?(?:in|since|from|at|during))\s+(?:patch\s+|version\s+|v)?\d+\.\d+(?:\.\d+[a-z]?)?\b/gi," ")
    .replace(/(?:从|從|自)?\s*v?\d+\.\d+(?:\.\d+[a-z]?)?\s*(?:版本)?(?:就|开始|開始|一直)*(?:入坑|退坑|老玩家|回归|回歸|玩到现在|玩到現在|玩起|玩了)/gi," ")
    .replace(/(?:从|從|自)\s*v?\d+\.\d+(?:\.\d+[a-z]?)?\s*(?:版本)?(?:就|开始|開始|一直)+玩/gi," ");
  if (!/\b(?:compar\w*|between|difference\w*|versus|vs|changed since)\b|对比|差异|区别|比较/i.test(text) &&
      /\b(?:now|today|currently|latest patch)\b|现在|現在|目前|最新版本/i.test(focus)) {
    return versionScopes(focus.replace(/(?:back in|used to .{0,35} in|以前在|之前在)\s*(?:patch\s+|v)?\d+\.\d+(?:\.\d+[a-z]?)?/gi," "));
  }
  return versionScopes(focus);
}

export function changesSince(question: string) {
  return /\b(?:changed|changes|different|difference|fixed|buffed|nerfed)\b.{0,40}\bsince\s+(?:patch\s+|v)?\d+\.\d+|从\s*\d+\.\d+.{0,12}到现在.{0,12}(?:变化|改动)/i.test(question);
}

export function conversationPatch(messages: Message[], previous?: string) {
  let patch = previous;
  for (const { role, content } of messages) {
    if (role !== "user") continue;
    if (versionReset.test(content) || changesSince(content)) {
      patch = undefined;
      continue;
    }
    const unique = questionVersions(content);
    // Inherit a single scope. Multi-version comparisons remain explicit for this turn.
    if (unique.length === 1) patch = unique[0];
    if (unique.length > 1 || (!unique.length && (latestUpdate.test(content) || versionScopes(content).length)))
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
