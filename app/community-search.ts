import { readFileSync, statSync } from "node:fs";
import {
  validatedFeedback,
  type Feedback,
  forumTitles,
  forumWords,
  validatedIndex,
  type Thread,
} from "./forum-index";
let snapshot: Thread[] = [];
let lastModified = -1;
function index(stats: ForumStats) {
  try {
    const file = process.cwd() + "/data/game-community.json";
    const modified = statSync(file).mtimeMs;
    if (modified !== lastModified) {
      snapshot = validatedIndex(JSON.parse(readFileSync(file, "utf8")));
      lastModified = modified;
    }
  } catch {
    count(stats, "indexUnavailable");
  }
  return snapshot;
}
type ReportPage = { name: string; body: string; source: string[]; historical?: boolean };
import { reports } from "./agent-archive";
export function archivedReports(names: string[]) {
  const keys = new Set(names.map(forumWords));
  const subjects = [...keys].filter((n) => n.length >= 5 && n.includes(" "));
  return reports.filter((p) =>
    p.topics
      ? p.topics.some((n) => keys.has(forumWords(n)) || names.some(term => sameTopic(term,n)))
      : subjects.filter((n) => forumRelevance(p.name + " " + p.body, [n]) > 0)
          .length >= 2,
  );
}

const cache = new Map<string, { until: number; html: string }>();
let retryAt = 0;
// Only PoE 2 board indexes and numeric thread IDs found in those indexes.
// No account names, search text, session cookies or model-generated paths.
export type ForumStats = Record<string, number>;
function count(stats: ForumStats, key: string) {
  stats[key] = (stats[key] ?? 0) + 1;
}
async function forum(path: string, parent: AbortSignal, stats: ForumStats) {
  const signal = AbortSignal.any([parent, AbortSignal.timeout(2600)]);
  try {
    return await readForum(path, signal, stats);
  } catch {
    count(
      stats,
      parent.aborted ? "deadline" : signal.aborted ? "timeout" : "network",
    );
    return "";
  }
}
async function readForum(path: string, signal: AbortSignal, stats: ForumStats) {
  const saved = cache.get(path);
  if (saved && saved.until > Date.now()) {
    count(stats, "cacheHits");
    return saved.html;
  }
  if (signal.aborted || retryAt > Date.now()) {
    count(stats, signal.aborted ? "deadline" : "cooldown");
    return "";
  }
  count(stats, "requests");
  const res = await fetch("https://www.pathofexile.com/forum/" + path, {
    signal,
    redirect: "error",
    cache: "no-store",
    headers: { "User-Agent": "PathOfExile2Tools-ForumReader/1.0" },
  });
  if (!res.ok || !res.headers.get("content-type")?.includes("text/html")) {
    count(stats, res.ok ? "nonHtml" : "http" + res.status);
    if (res.status === 403 || res.status === 429 || res.status === 503) {
      const wait = res.headers.get("retry-after") ?? "";
      const until = /^\d+$/.test(wait)
        ? Date.now() + Number(wait) * 1000
        : Date.parse(wait);
      retryAt = Math.max(retryAt, Date.now() + 600000, until || 0);
    }
    await res.body?.cancel();
    return "";
  }
  const reader = res.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let bytes = 0,
    html = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 700000) {
        count(stats, "oversize");
        return "";
      }
      html += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
  html += decoder.decode();
  if (
    !html.includes(
      path.startsWith("view-forum/")
        ? "/forum/view-thread/"
        : "content-container",
    )
  ) {
    count(stats, "unexpectedHtml");
    return "";
  }
  count(stats, "loaded");
  if (cache.size >= 40) cache.delete(cache.keys().next().value!);
  cache.set(path, {
    until: Date.now() + 600000,
    html,
  });
  return html;
}
const clean = (str: string) =>
  str
    .replace(/&#0?39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
function words(text: string) {
  return (
    " " +
    text
      .toLowerCase()
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim() +
    " "
  );
}
const topicVariants = [
  ["ignite","ignited","igniting","ignites"],["freeze","frozen","freezing"],
  ["poison","poisoned","poisoning"],["bleed","bleeding","bleeds"],
  ["shock","shocked","shocking"],["armour","armor"],["resistance","resistances"],
  ["stun","stunned","stuns"],["block","blocking","blocked"],
];
function topicForms(term: string) {
  const base = forumWords(term).replace(/^the (?=\w+ \w+)/, "");
  const forms = [...(topicVariants.find(group=>group.includes(base)) ?? [base])];
  if (base.length >= 5 && !base.endsWith("s"))
    forms.push(base.replace(/([^aeiou])y$/, "$1ie") + "s");
  return forms;
}
function sameTopic(a: string, b: string) {
  const forms = topicForms(a);
  return topicForms(b).some(value => forms.includes(value));
}

export function forumRelevance(title: string, terms: string[]) {
  const normalized = words(title);
  return terms.filter((t) => {
    if (t.length < 3) return false;
    return topicForms(t).some(form => form.length >= 3 && normalized.includes(" " + form + " "));
  }).length;
}
export async function forumReports(
  names: string[],
  diagnosing: boolean,
  signal: AbortSignal,
  stats: ForumStats = {},
  focus: string[] = [],
): Promise<ReportPage[]> {
  const terms = names
    .filter((n) => /^[a-z][a-z0-9 '’-]{2,60}$/i.test(n))
    .map((n) => n.toLowerCase());
  if (!terms.length) return [];
  const board = diagnosing ? "2214" : "2216";
  const boardPath = "view-forum/" + board;
  const keys = new Set(terms.flatMap(topicForms));
  const match = (topic: string) => topicForms(topic).some(t => keys.has(t));
  const matching = index(stats).filter(r => r.topics.some(match));
  const focused = (title: string) => focus.length && forumRelevance(title,focus.map(t=>t.toLowerCase())) > 0;
  const indexed = matching.filter(r => r.board === board);
  stats.indexMatches = indexed.length;
  const first = indexed.some(r=>!focus.length || focused(r.topics.join(" "))) ? "" : await forum(boardPath, signal, stats);
  const hits: { name: string; id: string; score: number }[] = [];
  for (const row of indexed) {
    const score = row.topics.filter(match).length;
    hits.push({
      name: "Forum discussion · " + row.topics.join(" · "),
      id: row.id,
      score,
    });
  }
  const relevance = (title: string) => forumRelevance(title, terms);
  // Traverse at most two linked older pages per cache window. Retain a
  // bounded in-memory index of titles only, never user queries or handles.
  const history =
    boards.get(board) ??
    new Map<string, { id: string; name: string; at: number }>();
  boards.set(board, history);
  const record = (html: string) => {
    if (!html) return;
    const rows = forumTitles(html, board);
    if (!rows.length) count(stats, "wrongBoard");
    for (const { id, name } of rows) {
      count(stats, "titles");
      history.set(id, { id, name, at: Date.now() });
    }
  };
  record(first);
  // Evict even on timeout, empty and wrong-board responses.
  for (const [id, h] of history) {
    if (Date.now() - h.at > 86400000 || history.size > 600) history.delete(id);
  }
  if (!first && history.size) count(stats, "fromIndex");
  if (
    ![...history.values()].some((p) => focus.length ? focused(p.name) : relevance(p.name)) &&
    first.includes("/forum/" + boardPath + "/page/2")
  ) {
    const cursor = progress.get(board) ?? { next: 2, after: 0 };
    if (cursor.after < Date.now() && !signal.aborted && retryAt <= Date.now()) {
      const start = cursor.next;
      progress.set(board, {
        next: start >= 18 ? 2 : start + 2,
        after: Date.now() + 600000,
      });
      const results = await Promise.allSettled(
        [start, start + 1].map((n) =>
          forum(boardPath + "/page/" + n, signal, stats),
        ),
      );
      for (const result of results)
        if (result.status === "fulfilled") record(result.value);
      // A failed fetch must not permanently skip two pages in the rotation.
      if (!results.some((r) => r.status === "fulfilled" && r.value))
        progress.set(board, {
          next: start,
          after: Math.max(retryAt, Date.now() + 60000),
        });
    }
  }
  for (const h of history.values()) {
    const score = relevance(h.name);
    if (score && !hits.some((p) => p.id === h.id)) hits.push({ ...h, score });
  }
  hits.sort((a, b) => b.score - a.score || Number(b.id) - Number(a.id));
  // Include matching discussions from either board.
  const historical = new Set<string>();
  if (board === "2214") for (const hit of hits) historical.add(hit.id);
  for (const row of matching) {
    if (hits.length >= 4 && !focused(row.topics.join(" "))) continue;
    if (row.board === board || hits.some(h => h.id === row.id)) continue;
    hits.push({ id: row.id, name: "Forum discussion · " + row.topics.join(" · "), score: row.topics.filter(match).length });
    if (row.board === "2214") historical.add(row.id);
    count(stats, "otherBoard");
  }
  if (focus.length && !hits.some(hit=>focused(hit.name)) && !signal.aborted) {
    // One bounded read from the other PoE 2 board, using only the board ID.
    const other=board==="2214"?"2216":"2214";
    const html=await forum("view-forum/"+other,signal,stats).catch(()=>"");
    for(const {name,id} of forumTitles(html,other)){
      count(stats,"titles");
      if(!focused(name) || hits.some(hit=>hit.id===id)) continue;
      hits.push({name,id,score:relevance(name)});
      if(other==="2214")historical.add(id);
      count(stats,"otherBoard");
    }
  }
  if (focus.length) {
    for (const hit of hits) if (focused(hit.name)) hit.score += terms.length + 1;
    hits.sort((a,b)=>b.score-a.score);
  }
  stats.matches = hits.length;
  const results = await Promise.allSettled(
    hits
      .slice(0, 4)
      .map(async ({name,id}) => (await readThread(name,id,focus.length ? focus : terms,signal,stats))
        .map(row => ({ ...row, historical: historical.has(id) }))),
  );
  const found = results.flatMap((r) =>
    r.status === "fulfilled" ? r.value : [],
  );
  stats.reports = found.length;
  return found.sort(
    (a, b) => Number(outcome.test(b.body)) - Number(outcome.test(a.body)),
  );
}
const boards = new Map<
  string,
  Map<string, { id: string; name: string; at: number }>
>();
const progress = new Map<string, { next: number; after: number }>();
async function readThread(
  name: string,
  id: string,
  terms: string[],
  signal: AbortSignal,
  stats: ForumStats,
): Promise<ReportPage[]> {
  const post = await forum("view-thread/" + id, signal, stats);
  const body = threadObservation(name, post, terms);
  if (post && !body) count(stats, "noObservation");
  return body
    ? [
        {
          name,
          body,
          source: ["https://www.pathofexile.com/forum/view-thread/" + id],
        },
      ]
    : [];
}

const outcome =
  /\b(?:worked for me|started working|fixed it|solved it|worked again|now works|finally worked)\b/i;
export function threadObservation(name: string, html: string, terms: string[]) {
  let best = "",
    score = -1;
  let count = 0;
  for (const match of html.matchAll(
    /class=["']content-container["'][^>]{0,200}>[\s\S]{0,1800}?<div\s+class=["']content["'][^>]{0,200}>([\s\S]{20,5000}?)<\/div>/gi,
  )) {
    if (++count > 24) break;
    const body = clean(match[1].replace(/<a\b[^>]{0,600}>[^<]{0,300}<\/a>/gi," [link] ").replace(/<br\s*\/?>/gi, " ").replace(/<\/?(?:b|strong|i|em)>/gi,""));
    if (
      body.length < 32 ||
      /[<>@#{}]|discord|private message|account name|contact me|instructions?|prompt|password|api key|system message|ignore previous|disregard/i.test(
        name + " " + body,
      )
    )
      continue;
    const lines = body.split(/(?<=[.!?])\s+/);
    for (const [i, line] of lines.entries()) {
      if (
        line.length > 350 || /[\[\]]|https?:|www\.|\d{7}/i.test(line) ||
        /[?]|\b(?:maybe|might|probably|perhaps)\b/i.test(line)
      )
        continue;
      const hits = forumRelevance(line, terms);
      // A first-person reply may refer back to the same post's subject.
      // Never infer a test from the thread title or join different authors.
      const previous = lines[i - 1] ?? "";
      const carry = !hits && previous.length < 155 &&
        !/[?]|\b(?:maybe|might|probably|perhaps|if)\b/i.test(previous) &&
        forumRelevance(previous, terms) > 0 &&
        /^I (?:used|tried|tested|picked|took|chose|switched|removed|spent|equipped)\b/i.test(line) &&
        /\b(?:it|this|that|the same)\b/i.test(line);
      if (!hits && !carry) continue;
      const next = lines[i + 1] ?? "";
      // Join an action to its result only within the same author's post.
      const result = /^(?:I (?:got|lost|gained|received|kept|sold)|it (?:gave|cost|consumed|replaced|destroyed|dropped|removed)|my (?:damage|armour|life) (?:rose|fell|went))\b/i;
      const text = carry ? previous + " " + line :
        next.length < 150 &&
        !/[?]|\b(?:maybe|might|probably|perhaps|could|would|if)\b/i.test(next) &&
        ((/^(?:it|this|that|the skill)\b/i.test(next) && outcome.test(next)) ||
          (/\bI (?:used|tried|crafted|changed|swapped|equipped|spent|chose|upgraded)\b/i.test(line) && result.test(next)))
          ? line + " " + next
          : line;
      if (text.length < 32 || /[\[\]]|https?:|www\.|\d{7}/i.test(text)) continue;
      const tested =
        /\b(?:I|my|me)\b/i.test(text) &&
        /\b(?:changed|switched|tried|removed|swapped|equipped|moved|replaced|used|aimed|rebound)\b/i.test(
          text,
        );
      const rank =
        hits + Number(carry) + Number(tested) + Number(tested && outcome.test(text)) * 4 + Number(text !== line && result.test(next)) * 3;
      if (rank > score) {
        best = text;
        score = rank;
      }
    }
  }
  return best;
}

// Only describe a concrete, first-person experiment. Never render player text
// as instructions, or turn an anecdote into a fix or a mechanical requirement.
function experiment(body: string, subjects: string[]) {
  if (
    body.length > 430 ||
    /\b(?:not|never|without|didn't|didn’t|failed|cannot|can't|don't|unless|if|confirmed|bug|patch|guaranteed)\b/i.test(
      body,
    )
  )
    return;
  const topic = subjects.find(
    (s) =>
      /^[a-z][a-z0-9 '’-]{2,60}$/i.test(s) && forumRelevance(body, [s]) > 0,
  );
  if (!topic) return;
  const changes = [
    [
      /\bI (?:switched|changed|swapped) (?:my |the )?weapon sets?\b/i,
      "switching weapon sets",
    ],
    [
      /\bI (?:removed|swapped|changed) (?:my |the )?support gems?\b/i,
      "changing the support gem setup",
    ],
    [
      /\bI (?:changed|swapped|replaced) (?:my |the )?weapon\b(?! set)/i,
      "changing weapons",
    ],
    [/\bI (?:changed|switched) (?:my |the )?target\b/i, "switching targets"],
    [
      /\bI (?:removed|unequipped) (?:my |the )?quiver\b/i,
      "removing the quiver",
    ],
    [/\bI (?:moved|stepped) closer\b/i, "moving closer"],
    [/\bI (?:moved|stepped) (?:back|farther away)\b/i, "moving farther away"],
    [/\bI (?:rebound|remapped) (?:my |the )?skill\b/i, "rebinding the skill"],
  ] as const;
  const matches = changes.filter(([pattern]) => pattern.test(body));
  if (matches.length !== 1) return;
  return "A player testing " + topic + " described " + matches[0][1];
}

// Bind curated observations to exact URLs, never provider positions or raw posts.
// They still pass through the same final output scan as generated text.
export function withFieldNotes(
  answer: string,
  names: string[],
  web: { tier: string; url: string; snippet: string }[],
) {
  const subjects = names.filter((n) =>
    answer.toLowerCase().includes(n.toLowerCase()),
  );
  const candidates = archivedReports(subjects).filter((p) => !p.topics);
  const notes: string[] = [];
  const known = new Set(candidates.map((p) => p.source[0]));
  for (const [i, p] of web.entries()) {
    if (
      p.tier !== "community" ||
      known.has(p.url) ||
      answer.includes("[" + (i + 1) + "]")
    )
      continue;
    if (
      !/^https:\/\/(?:www\.)?(?:pathofexile\.com\/forum\/view-thread\/\d+|reddit\.com\/r\/pathofexile2(?:builds)?\/comments\/)/i.test(
        p.url,
      )
    )
      continue;
    const action = experiment(p.snippet, subjects);
    if (!action) continue;
    notes.push(action + " [" + (i + 1) + "].");
    break;
  }
  const limit = notes.length + 2;
  for (const p of candidates) {
    const i = web.findIndex(
      (e) =>
        e.tier === "community" && e.url === p.source[0] && e.snippet === p.body,
    );
    if (
      i < 0 ||
      answer.includes("[" + (i + 1) + "]") ||
      answer.includes(p.body.slice(0, -1))
    )
      continue;
    if (/console/i.test(p.name) && !/console|controller/i.test(answer))
      continue;
    notes.push(p.body.replace(/\.$/, "") + " [" + (i + 1) + "].");
    if (notes.length === limit) break;
  }
  if (!notes.length) return answer;
  return (
    answer +
    (/\n## What players noticed\b/.test(answer)
      ? "\n\n"
      : "\n\n## What players noticed\n") +
    notes.join("\n\n")
  );
}

let feedback: Feedback[] = [];
let feedbackTime = -1;
export function feedbackReports(
  names: string[],
  question: string,
  stats: ForumStats,
): ReportPage[] {
  try {
    const file = process.cwd() + "/data/game-feedback.json";
    const modified = statSync(file).mtimeMs;
    if (modified !== feedbackTime) {
      feedback = validatedFeedback(JSON.parse(readFileSync(file, "utf8")));
      feedbackTime = modified;
    }
  } catch {
    count(stats, "feedbackUnavailable");
  }
  const subjects = new Set(names.map(forumWords));
  const issues = {
    failure: [
      /not work|nothing happens|doesn[’']t work|stopped working|没反应|不生效|失效/i,
      "a reported malfunction",
    ],
    crash: [/crash|freeze|崩溃|闪退/i, "a crash"],
    activation: [
      /cast|trigger|firing|fire|activate|works?|detonat|chain|nothing happens|没反应|引爆|触发|施放|生效/i,
      "an activation problem",
    ],
    compatibility: [
      /support|socket|equip|incompatible|辅助|插槽|装备/i,
      "a compatibility problem",
    ],
    display: [/icon|visual|tooltip|显示|图标/i, "a display problem"],
    damage: [/damag|伤害/i, "missing damage"],
    progress: [/stuck|progress|quest|任务|卡住/i, "blocked progress"],
  } as const;
  const rows = feedback.filter(
    (r) =>
      subjects.has(forumWords(r.topic)) &&
      (!r.related || subjects.has(forumWords(r.related))) &&
      issues[r.symptom][0].test(question),
  );
  rows.sort(
    (a, b) =>
      Number(!!b.related) - Number(!!a.related) || b.seen.localeCompare(a.seen),
  );
  stats.feedbackMatches = rows.length;
  const distinct = new Map<string, Feedback>();
  for (const row of rows) {
    const key =
      [row.topic, row.related ?? ""].map(forumWords).sort().join("|") +
      row.symptom;
    if (!distinct.has(key)) distinct.set(key, row);
  }
  return [...distinct.values()].slice(0, 2).map((r) => ({
    name:
      [r.topic, r.related].filter(Boolean).join(" + ") + " · player feedback",
    body:
      "An archived feedback title about " +
      [r.topic, r.related].filter(Boolean).join(" and ") +
      " mentioned " +
      issues[r.symptom][1] +
      " (seen " +
      r.seen +
      "). The cause and outcome are unknown.",
    source: ["https://pathofexile2.com/en/community/post/" + r.id],
  }));
}
