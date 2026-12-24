import { latestUpdate, versionScopes } from "./chat-context";

export function releaseLine(version: string) {
  return version.split(".").slice(0, 2).join(".");
}

export function versionPlan(
  question: string,
  requested?: string,
  official?: string,
) {
  const latest =
    official && /^[1-9]\d*\.\d+\.\d+[a-z]?$/.test(official)
      ? official
      : undefined;
  const current = latest ? releaseLine(latest) : "1.0";
  const versions = versionScopes(question);
  const comparison = versions.length > 1;
  const targets = comparison ? versions : [requested ?? current];
  const currentRules =
    !comparison &&
    (!requested || requested === current || requested === latest);
  const target = comparison ? targets.join(" vs ") : targets[0];
  const update =
    latestUpdate.test(question) ||
    /hotfix|热修/i.test(question) ||
    (versions.length === 1 &&
      /\b(?:patch|notes|update|changed)\b|补丁|改动|更新内容/i.test(question));
  const notesOnly =
    update &&
    !comparison &&
    (!requested || requested === latest) &&
    (/\b(?:changes?|changed|new|notes|fix(?:ed|es)?|hotfix(?:es)?|buff\w*|nerf\w*|affect\w*)\b|改动|变化|调整|削弱|加强|更新内容|修复|热修|影響|影响/i.test(
      question,
    ) ||
      /^(?:what(?:'s| is) (?:the )?)?(?:latest (?:patch|update|version)|最新(?:补丁|版本|更新))[?？\s]*$/i.test(
        question,
      ));
  return {
    latest,
    current,
    targets,
    currentRules,
    comparison,
    notesOnly,
    instruction: [
      "Path of Exile 2 full release starts at 1.0. Never import PoE 1 rules.",
      "Answer for " +
        target +
        (comparison ? ". Label each version separately." : "."),
      latest
        ? "Newest imported official patch: " +
          latest +
          ". Use it as the baseline for current play, including earlier rules still in effect. Check for later official changes before claiming anything is current."
        : "The latest patch number is unverified. Do not guess it.",
      "A two-part version includes subsequent fixes in that release line. A specific patch excludes later changes. Newer applicable official changes override older advice. Never use Early Access or undated anecdotes to establish current mechanics.",
    ].join(" "),
  };
}
export type VersionPlan = ReturnType<typeof versionPlan>;

export function fitsVersion(value: string, targets: string[]) {
  return targets.some(
    (target) =>
      value === target ||
      releaseLine(value) === target ||
      (value === releaseLine(target) && target.startsWith(value + ".")),
  );
}

// Require a game/version cue for two-part numbers. Never treat costs, timers,
// damage multipliers or four-part export IDs as patches.
export function usableSource(text: string, targets: string[]) {
  if (
    /\b(?:poe|path of exile)\s*1\b(?!\.\d)|流放之路\s*1\b(?!\.\d)/i.test(
      text,
    ) &&
    !/\b(?:poe|path of exile)\s*2\b|流放之路\s*2\b/i.test(text)
  )
    return false;
  const versions = versionScopes(text);
  // Old guide headings often omit the word "patch".
  const heading = text.match(
    /^\s*\[?(0\.\d+|1\.\d+)\]?\s+(?:build|guide|starter|攻略|开荒)/i,
  );
  if (heading) versions.push(heading[1]);
  if (versions.length) return versions.some((v) => fitsVersion(v, targets));
  return !(
    /(?:\bearly access\b|抢先体验|搶先體驗)/i.test(text) &&
    targets.every((t) => !t.startsWith("0.")) &&
    !/full release|正式版/i.test(text)
  );
}

export function preferVersion<T extends { name: string; body: string }>(
  rows: T[],
  plan: VersionPlan,
) {
  const score = (row: T) => {
    const versions = versionScopes(row.name + " " + row.body);
    if (!versions.length) return 0;
    if (plan.latest && versions.includes(plan.latest)) return 2;
    return 1;
  };
  return rows
    .filter(
      (row) =>
        usableSource(row.name, plan.targets) &&
        usableSource(row.body, plan.targets),
    )
    .sort((a, b) => score(b) - score(a));
}
