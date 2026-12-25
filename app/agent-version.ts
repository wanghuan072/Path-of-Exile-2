import { changesSince, latestUpdate, questionVersions, versionScopes } from "./chat-context";

export function playerProblem(text:string) {
  if (/\b(?:my (?:minions?|totems?|companions?)|enemies|monsters|bosses) (?:are |keep )?(?:dying|killed|getting killed)|\b(?:enemy|monster|boss) defen[cs]es?|召唤物死亡|敌人防御/i.test(text) &&
      !/\b(?:i die|i keep dying|my deaths|my defen[cs]es?)\b|我被|我死/i.test(text)) return false;
  return /\b(?:my deaths?|dying|i die|i died|killed me|getting killed|(?:got|getting|being|am) one[- ]?shot|surviv\w*|taking damage|damage (?:taken|i take)|keep (?:losing (?:life|health)|getting hit)|defen[cs]es?|mitigat\w*|getting (?:hit|stunned|frozen|killed)|(?:avoid|counter|prevent) (?:damage|dying|hits|ailments))\b|暴毙|猝死|秒杀我|被秒|生存|受到伤害|承受伤害|防御|减伤|扛不住|总是死|被击杀|被擊殺|死亡|自保/i.test(text);
}

// Do not use an outgoing damage showcase as evidence about incoming damage.
export function offensiveOnly(text:string) {
  return /\b(?:\d[\d,.]*\s*[km]?\s*dps|(?:build|damage|dps) showcase|(?:top|highest|maximi[sz]e|boost|increase|my|your|build) (?:\w+ ){0,2}dps|deals? .{0,80}damage to enemies|(?:inflicts?|applies?) .{0,40}on enemies|damage output)\b|输出排行|秒伤|对敌人造成|提升输出/i.test(text) &&
    !/\b(?:damage taken|mitigat\w*|defen[cs]\w*|surviv\w*|recovery|immunity|dying|died|incoming damage)\b|减伤|承受伤害|防御|生存/i.test(text);
}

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
  const versions = questionVersions(question);
  if (versions.length===1 && versions[0]!==current && versions[0]!==latest &&
      changesSince(question))
    versions.push(current);
  const background = versionScopes(question).some(v=>!versions.includes(v));
  requested = versions.length === 1 ? versions[0] : background ? undefined : requested;
  const comparison = versions.length > 1;
  const targets = comparison ? versions : [requested ?? current];
  const currentRules =
    !comparison &&
    (!requested || requested === current || requested === latest);
  const target = comparison ? targets.join(" vs ") : targets[0];
  const incoming = playerProblem(question);
  const researchCurrent = currentRules || (comparison && targets.some(t=>t===current || t===latest));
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
    researchCurrent,
    incoming,
    background,
    notesOnly,
    instruction: [
      "Path of Exile 2 full release starts at 1.0. Never import PoE 1 rules.",
      ...(background ? ["A player's starting date is background. Focus on their current problem. Do not give a patch comparison unless asked."] : []),
      ...(incoming ? ["The player is asking about survival. Identify what can harm the player and distinguish the initial event from later effects. Player skill damage, build DPS and gem levels do not explain incoming damage. Avoid guessing an enemy, encounter, interface or cause."] : []),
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

// Only use the lead of a current database entry. A versioned title or a
// historical-only snippet is never evidence of current behaviour.
export function currentDefinition(text:string){
  // Flattened table rows and metadata often precede the lead. Strip
  // introduction metadata only, never an old rule or an old guide heading.
  const normalized=text
    .replace(/(?:^|[|·\n])\s*(?:release version|introduced in|added in|introduction version)\s*[:：]?\s*v?\d+\.\d+(?:\.\d+[a-z]?)?\s*(?=[|·\n]|$)/gi," ")
    .replace(/(?<=[.!?])\s+(?:version|patch)\s+(?:changes?|history)\b[\s\S]*/i,"")
    .replace(/\b(?:introduced|first released|originally added) (?:in )?(?:patch |version )?v?\d+\.\d+(?:\.\d+[a-z]?)?\s*(?=[|·\n])/gi,"")
    .replace(/^\s*(?:[|·]\s*)+/,"")
    .replace(/\s+\((?:introduced|added|first released) in (?:version |patch )?v?\d+\.\d+(?:\.\d+[a-z]?)?\)/gi,"");
  const lead=normalized.split(/(?:^|\s+|[|·—…])(?:version history|patch history|change ?log|version changes?|版本历史|更新历史|版本歷史|更新歷史)(?=\s|[:：|]|$)/i)[0]
    .replace(/(?:[|·—…]|\.{3})\s*$/,"").trim();
  return lead.split(/(?<=[.!?。])\s+(?=(?:(?:introduced|added|first released|originally added) in (?:patch |version )?\d+\.\d+|(?:version|patch)\s+\d+\.\d+(?:\.\d+[a-z]?)?\s*[:|–—-]\s*(?:added|introduced)\b|0\.\d+\.\d+[a-z]?\s+(?:introduced|added)\b))/i)[0].trim();
}
