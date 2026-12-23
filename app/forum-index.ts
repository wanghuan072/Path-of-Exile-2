// Public index contains catalogue names and numeric GGG thread IDs only.
// Titles, posts and author details never enter a distributable snapshot.
export type Thread = { id: string; board: "2214" | "2216"; topics: string[] };
export const limit = 5000;
export function validatedIndex(value: unknown): Thread[] {
  if (!Array.isArray(value) || value.length > limit)
    throw Error("Invalid forum index");
  const ids = new Set<string>();
  for (const row of value) {
    if (
      !row ||
      Object.keys(row).sort().join() !== "board,id,topics" ||
      !["2214", "2216"].includes(row.board) ||
      typeof row.id !== "string" ||
      !/^\d{5,10}$/.test(row.id) ||
      ids.has(row.id) ||
      !Array.isArray(row.topics) ||
      !row.topics.length ||
      row.topics.length > 8 ||
      row.topics.some(
        (n: unknown) =>
          typeof n !== "string" || !/^[a-z][a-z0-9 '’-]{2,60}$/i.test(n),
      )
    )
      throw Error("Malformed forum thread");
    ids.add(row.id);
  }
  return value;
}
export function forumWords(text: string) {
  return text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
export function forumTitles(html: string, board: string) {
  const title = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim() ?? "";
  if (
    !(
      board === "2214"
        ? /^(?:Early Access|Path of Exile 2) Bug Reports\b/i
        : /^Path of Exile 2 Builds\b/i
    ).test(title)
  )
    return [];
  const rows = new Map<string, string>();
  for (const m of html.matchAll(
    /<a\b[^>]{0,300}?\bhref=["']\/forum\/view-thread\/(\d{5,10})\/?["'][^>]{0,300}>\s*([^<>]{5,180})<\/a>/gi,
  )) {
    const name = m[2]
      .replace(/&#0?39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&")
      .replace(/\s+/g, " ")
      .trim();
    if (!/[@#<>]|https?:|\d{7}/i.test(name)) rows.set(m[1], name);
  }
  return [...rows].map(([id, name]) => ({ id, name }));
}

export const symptoms = {
  activation:
    /\b(?:does not|doesn't|won't|will not|stopped|not|fails to|cannot) (?:activate|activating|trigger|triggering|cast|casting|fire|firing|detonate|detonating|proc|proccing|chain|chaining)\b/i,
  failure:
    /\b(?:not working|no longer works|stopped working|doesn[’']t work|does not work|won[’']t work|not functioning|does not function)\b/i,
  crash: /\b(?:crash(?:es|ing)?|crash to desktop|game freezes)\b/i,
  compatibility:
    /\b(?:incompatible with|cannot support|cannot be supported|cannot socket|can't socket|cannot equip|can't equip)\b/i,
  display:
    /\b(?:visual bug|visual glitch|visual issue|invisible|tooltip bug|missing icon|incorrect tooltip)\b/i,
  damage:
    /\b(?:deals? no damage|does no damage|not dealing damage|zero damage|deals? 0 damage|dealing 0 damage)\b/i,
  progress:
    /\b(?:cannot complete|can't complete|unable to complete|cannot progress|can't progress|stuck on (?:quest|act|mission)|progression blocked|softlock(?:ed)?)\b/i,
};
export type Feedback = {
  id: string;
  topic: string;
  related?: string;
  symptom: keyof typeof symptoms;
  seen: string;
};
export function validatedFeedback(value: unknown): Feedback[] {
  if (!Array.isArray(value) || value.length > 2000)
    throw Error("Invalid feedback");
  const ids = new Set<string>();
  for (const r of value) {
    if (
      !r ||
      !["id,seen,symptom,topic", "id,related,seen,symptom,topic"].includes(
        Object.keys(r).sort().join(),
      ) ||
      ("related" in r &&
        (typeof r.related !== "string" ||
          r.related === r.topic ||
          !/^[a-z][a-z0-9 '’-]{2,60}$/i.test(r.related))) ||
      typeof r.id !== "string" ||
      !/^\d{1,10}$/.test(r.id) ||
      ids.has(r.id) ||
      typeof r.topic !== "string" ||
      !/^[a-z][a-z0-9 '’-]{2,60}$/i.test(r.topic) ||
      typeof r.symptom !== "string" ||
      !Object.hasOwn(symptoms, r.symptom) ||
      typeof r.seen !== "string" ||
      !/^\d{4}-\d\d-\d\d$/.test(r.seen) ||
      !Number.isFinite(Date.parse(r.seen))
    )
      throw Error("Malformed feedback");
    ids.add(r.id);
  }
  return value;
}
export function symptomOf(title: string) {
  if (
    title.length > 180 ||
    /[?@<>]|https?:|\b(?:fixed|resolved|suggestion|solved|idea|please add|no longer (?!works))\b/i.test(
      title,
    )
  )
    return;
  const matches = Object.entries(symptoms).filter(([, pattern]) =>
    pattern.test(title),
  );
  return matches.length === 1 ? matches[0][0] : undefined;
}
