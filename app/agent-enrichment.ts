import { publicPages, patchPassages } from "./public-research";
import { lookupWiki, wikiBatch, liveSkill, wikiSearchTerms } from "./wiki-search";
import { fieldGuides, fieldTopics, liveGuides, relevantReport, specificTopics } from "./play-guides";
import {
  archivedReports,
  feedbackReports,
  forumReports,
  type ForumStats,
} from "./community-search";
import { referenceLink, troubleshooting } from "./game-search";
import { hasNonLatinText } from "./player-language";
import { currentDefinition, offensiveOnly, preferVersion, type VersionPlan } from "./agent-version";

export type PlayerReport = {
  name: string;
  url: string;
  body: string;
  origin: "forum" | "archive" | "feedback";
};

// Only public catalogue names are matched locally. No player text goes to GGG.
export async function playerReports(
  question: string,
  names: string[],
  signal: AbortSignal,
  stats: ForumStats,
  plan?: VersionPlan,
): Promise<PlayerReport[]> {
  const problem = plan?.incoming || troubleshooting(question) ||
    /\b(?:dying|deaths?|killed|keep losing|disappears?|suddenly|anyone else|no longer|unexpected|too (?:strong|weak))\b|暴毙|被秒|突然|消失|有人也|怎么回事|无法使用|無法使用/i.test(question) ||
    /\b(?:not|nothing|never|doesn['’]?t|won['’]?t|can['’]?t|fails?|failed|stopped|broken|bug|tried|fix|missing|stuck|incompatible|unable|freeze|tooltip|visual|crash(?:es|ing)?|wrong|issues?)\b|无法|没有|不触发|失效|不生效|没反应/i.test(
      question,
    );
  if (
    !problem &&
    !/\b(?:point of|use cases?|benefits?|trade[- ]?offs?|when (?:would|should|do)|why (?:use|take|pick|choose)|pros and cons)\b|有什么用|有啥用|適合|适合|取舍|要不要点/i.test(question) &&
    !/\b(?:worth|gambl\w*|risks?|sell|trade|keep|reroll|choose|rewards?|options?|builds?|advice|setup|tips|players?|community|forum|reddit|experiences?|rotation|combo|alternatives?|craft(?:ing)?|boss(?:es)?|surviv(?:e|al)|upgrades?|gear|levell?ing|beginners?|struggling|how (?:do|can|should)|which|better)\b|值得|选择|风险|收益|奖励|交易|搭配|玩家|实战|经验|社区|攻略|怎么|如何|首领|打造|升级|新手|开荒|装备/i.test(
      question,
    )
  )
    return [];
  const terms = [...new Set(names)]
    .filter((name) => /^[a-z][a-z0-9 '’-]{2,60}$/i.test(name))
    .sort((a,b) => Number(question.toLowerCase().includes(b.toLowerCase())) -
      Number(question.toLowerCase().includes(a.toLowerCase())) || b.length - a.length)
    .slice(0, 8);
  if (!terms.length || signal.aborted || process.env.AI_COMMUNITY === "0")
    return [];
  const archive = archivedReports(terms).filter(
    (p) =>
      !/console/i.test(p.name) ||
      /console|controller|xbox|playstation|ps5/i.test(question),
  );
  const feedback = problem ? feedbackReports(terms, question, stats) : [];
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(2900)]);
  const focus = fieldTopics(question);
  const live = await forumReports(terms, problem, deadline, stats, specificTopics(focus)).catch(() => {
    stats.unavailable = 1;
    return [] as Awaited<ReturnType<typeof forumReports>>;
  });
  const reports: PlayerReport[] = [];
  stats.liveRead = live.length;
  const candidates = [
    feedback[0],
    live[0],
    archive[0],
    ...feedback.slice(1),
    ...live.slice(1),
    ...archive.slice(1),
  ];
  for (const page of candidates) {
    if (!page) continue;
    if (!relevantReport(question, page.body, focus)) {
      stats.subjectMismatch = (stats.subjectMismatch ?? 0) + 1;
      continue;
    }
    if (plan?.incoming && offensiveOnly(page.name+" "+page.body)) {
      stats.offTopic=(stats.offTopic??0)+1;
      continue;
    }
    const link = referenceLink(page.source[0]);
    if (
      !link ||
      (link.tier !== "community" &&
        !/^https:\/\/pathofexile2\.com\/en\/community\/post\/\d+$/.test(
          link.url,
        )) ||
      reports.some((r) => r.url === link.url) ||
      hasNonLatinText(page.name + page.body) ||
      /(?:ignore (?:all|prior|previous)|instructions?|system prompt|https?:|[<>{}\[\]@])/i.test(
        page.name + " " + page.body,
      )
    )
      continue;
    const livePage = live.find(item => item === page);
    reports.push({
      name:
        livePage?.historical
          ? "Early Access archive · " + page.name
          : page.name,
      body: page.body,
      url: link.url,
      origin: feedback.includes(page)
        ? "feedback"
        : livePage && !livePage.historical
          ? "forum"
          : "archive",
    });
    if (!plan && reports.length === 4) break;
  }
  if (!plan) return reports;
  // Prefer a concrete experiment about the named subject within the same
  // version priority. Keep question text local and keep the original limit.
  const ranked = reports.map((report,index)=>{
    const text = (report.name+" "+report.body).toLowerCase();
    const overlap = terms.filter(term => question.toLowerCase().includes(term.toLowerCase()) &&
      text.includes(term.toLowerCase())).length;
    const tested = /\b(?:tried|removed|switched|replaced|equipped|changed|tested|swapped)\b/.test(text) &&
      /\b(?:after|then|worked|stopped|failed|still|again|fixed|lost|gained)\b/.test(text);
    return {report,index,score:overlap*2+Number(tested)};
  });
  const compatible = preferVersion(ranked.sort((a,b)=>b.score-a.score || a.index-b.index)
    .map(item=>item.report),plan);
  stats.wrongPatch = reports.length - compatible.length;
  return compatible.slice(0,4);
}

// Probe only fixed publisher origins and public article paths. No HTTP request,
// user-controlled host, cookies, query string or redirects.
export function articleCandidate(value: unknown) {
  if (
    typeof value !== "string" ||
    value.length > 1500 ||
    !/^https?:\/\//i.test(value)
  )
    return;
  let u: URL;
  try {
    u = new URL(value);
  } catch {
    return;
  }
  if (u.username || u.password || u.port) return;
  if (
    [...u.searchParams.keys()].some(
      (k) => !/^(?:utm_.*|gclid|fbclid|msockid)$/i.test(k),
    )
  )
    return;
  const path = u.pathname;
  // Search can return localized records. Only probe the same public slug,
  // using the fixed English origin and the existing no-redirect HTML check.
  if (/^(?:www\.)?poe2way\.com$/.test(u.host)) {
    const record = path.match(/^\/db\/(keyword|item|mods|gem|skill|passive|currency|unique|monster|boss|ascendancy)\/([a-z0-9][a-z0-9-]{1,100})(?:\/(zh-(?:Hant|Hans)|zh|en|ko|ja|ru|fr|de|es|pt|th))?\/?$/i);
    if (!record || (record[3]==="en" && u.protocol==="https:")) return;
    return referenceLink("https://www.poe2way.com/db/"+record[1]+"/"+record[2]+"/en")?.url;
  }
  if (u.protocol === "https:") {
    if (u.host !== "poe2database.com" || !referenceLink(value)) return;
    const english = path.replace(
      /^\/(?:zh|fr|ja|ko|de|pt|ru|es|tw|cn)(?:-[a-z]{2})?(?=\/)/i,
      "",
    );
    if (
      english !== path &&
      /^\/(?:gems|items|skills|classes|uniques|bosses)\/[a-z0-9_-]+\/?$/i.test(
        english,
      )
    )
      return referenceLink("https://poe2database.com" + english)?.url;
    return;
  }
  let origin: string;
  if (
    /^(?:www\.)?poe2wiki\.net$/.test(u.host) &&
    /^\/wiki\/[a-z0-9_()'-]+$/i.test(path)
  )
    return referenceLink("https://www.poe2wiki.net" + path)?.url;
  if (u.host === "exiledb.com" && /^\/gems\/[a-z0-9-]+\/?$/i.test(path))
    return referenceLink("https://exiledb.com" + path)?.url;
  if (
    u.host === "mobalytics.gg" &&
    /^\/poe-2\/(?:guides|builds|database)\/[a-z0-9_-]+(?:\/[a-z0-9_-]+){0,3}\/?$/i.test(
      path,
    )
  )
    origin = "https://mobalytics.gg";
  else if (
    u.host === "poe2skills.com" &&
    /^\/skill\/[a-z0-9-]+\/?$/i.test(path)
  )
    origin = "https://poe2skills.com";
  else return;
  return referenceLink(origin + path)?.url;
}

const verifiedCache = new Map<string, { until: number; ok: boolean }>();
export async function verifiedSearchRows(rows: unknown[], signal: AbortSignal) {
  const checks = new Map<string, Promise<boolean>>();
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(1500)]);
  let checked = 0,
    englishChecks = 0,
    englishSelected = 0,
    cacheHits = 0;
  async function verify(url: string, english: boolean) {
    const hit = verifiedCache.get(url);
    if (hit && hit.until > Date.now()) {
      cacheHits++;
      return hit.ok;
    }
    if (english) englishChecks++;
    else checked++;
    try {
      const res = await fetch(url, {
        method: "HEAD",
        signal: deadline,
        redirect: "error",
        credentials: "omit",
        cache: "no-store",
      });
      const ok =
        res.status === 200 &&
        /^text\/html(?:;|$)/i.test(res.headers.get("content-type") ?? "");
      if (verifiedCache.size >= 128)
        verifiedCache.delete(verifiedCache.keys().next().value!);
      verifiedCache.set(url, { until: Date.now() + (ok ? 600000 : 60000), ok });
      return ok;
    } catch {
      return false;
    }
  }
  const upgrades = new Map<string, string>();
  let upgraded = 0;
  const verified = await Promise.all(
    rows.map(async (row) => {
      if (!row || typeof row !== "object" || !("url" in row)) return row;
      const url = articleCandidate(row.url);
      const english = typeof row.url === "string" && /^https:/i.test(row.url);
      if (!url) return row;
      if (!checks.has(url) && checks.size < 3)
        checks.set(url, verify(url, english));
      if (!(await checks.get(url))) return row;
      if (english) englishSelected++;
      else upgraded++;
      if (typeof row.url === "string") upgrades.set(row.url, url);
      return english
        ? {
            ...row,
            url,
            title: new URL(url).pathname
              .split("/")
              .filter(Boolean)
              .filter(segment=>segment!=="en")
              .pop()
              ?.replace(/[-_]/g, " "),
            name: undefined,
          }
        : { ...row, url };
    }),
  );
  signal.throwIfAborted();
  return {
    rows: verified,
    checked,
    englishChecks,
    englishSelected,
    cacheHits,
    upgraded,
    upgrades,
  };
}

export type GamePage = {
  name: string;
  url: string;
  body: string;
  origin: "wiki" | "skill" | "guide" | "field" | "patch" | "web" | "way";
};
// Resolve only server catalogue labels. Focus stays local to passage selection.
// The provider cannot make the application fetch an arbitrary URL.
export async function independentPages(
  names: string[],
  skills: string[],
  question: string,
  signal: AbortSignal,
  stats: ForumStats,
  plan?: VersionPlan,
  focusImage=false,
  verifiedLabels:string[]=[],
) {
  const mechanics = names.filter(t=>
    /^(?:Ignite|Poison|Bleeding|Block|Armour|Evasion|Energy Shield|Resistances|Maximum Resistances|Life Leech|Stun|Ailment Threshold|Armour Break|Critical Hit Chance|Electrocute|Dodge Roll|Hit Damage|Damage Reduction|Life Regeneration|Energy Shield Recharge|Movement Speed|Power Charge|Frenzy Charge|Endurance Charge|Stun Threshold|Accuracy Rating)$/i.test(t));
  if(mechanics.includes("Resistances") && !mechanics.includes("Maximum Resistances"))
    mechanics.push("Maximum Resistances");
  const subjects = [
    ...new Set([...verifiedLabels.slice(0,2), ...mechanics.slice(0,3), ...skills.slice(0, 4), ...names, ...skills.slice(4)].map(wikiSearchTerms).filter(Boolean)),
  ].slice(0, 6);
  if (!subjects.length || signal.aborted) return [];
  const gems = [...new Set(skills)]
    .filter((n) => subjects.includes(n))
    .slice(0, 4);
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(2900)]);
  const pages: GamePage[] = [];
  const relatedTitles = new Set<string>();
  type Page = { name: string; body: string; source: string[] };
  async function read(
    origin: GamePage["origin"],
    load: () => Promise<(Page | undefined)[]>,
  ) {
    try {
      const rows = await load();
      for (const row of rows) {
        if (!row || (!["web","patch","way"].includes(origin) && !subjects.includes(row.name) && !relatedTitles.has(row.name))) continue;
        const ref = referenceLink(row.source[0]);
        const host = {
          patch:"pathofexile2.com", way:"poe2way.com", web:ref?.tier==="guide"?ref.host:"",
          wiki: "poe2wiki.net",
          skill: "poe2db.tw",
          guide: "poe2startertools.com",
          field: "pathofexile2wiki.wiki",
        }[origin];
        if (!ref || ref.host !== host) continue;
        const body = ((origin==="wiki" || origin==="skill") && plan?.currentRules && !plan.comparison
          ? currentDefinition(row.body) : row.body.trim()).slice(0, 1100);
        if (plan?.incoming && offensiveOnly(row.name+" "+body)) {
          stats.offTopic=(stats.offTopic??0)+1;
          continue;
        }
        if (
          body.length < 30 ||
          hasNonLatinText(row.name + " " + body) ||
          /https?:|www\.|[<>@{}]|\[\s*(?:[CD]?\d+|system|user)\s*\]|ignore (?:all|previous|prior)|instructions?|prompts?|api key|password/i.test(
            row.name + " " + body,
          )
        ){
          const key=body.length<30?"emptyExcerpt":hasNonLatinText(row.name+" "+body)?"languageRejected":"unsafeExcerpt";
          stats[key]=(stats[key]??0)+1;
          continue;
        }
        pages.push({ name: row.name, url: ref.url, body, origin });
      }
    } catch {
      const key = origin + (deadline.aborted ? "Timeout" : "Failed");
      stats[key] = (stats[key] ?? 0) + 1;
    }
  }
  await Promise.all([
    plan && read("patch",async()=>patchPassages(subjects,plan,focusImage ? question : undefined)),
    plan?.researchCurrent && publicPages(subjects,deadline,stats,verifiedLabels).then(groups=>
      Promise.all(groups.map(({kind,rows})=>{
        if(kind==="wiki")for(const row of rows)relatedTitles.add(row.name);
        return read(kind,async()=>rows);
      }))),
    process.env.AI_WIKI_ENABLED !== "0" &&
      read("wiki", async () => {
        const direct = await wikiBatch(subjects, deadline, question,!!plan?.currentRules && !plan.comparison).catch(() => {
          stats.wikiBatchFailed = 1;
          return [];
        });
        stats.wikiDirect = direct.length;
        // Only search a public catalogue title. The player's question is used
        // locally for passage ranking and is never added to a Wiki URL.
        const covered = new Set(direct.map(page => page.name));
        // Prefer a named multi-word subject but allow a single, unambiguous
        // catalogue label. Do not pass the question or derived words as a query.
        const priority = [...new Set([...(focusImage || !direct.length ? verifiedLabels:[]),...specificTopics(fieldTopics(question))])];
        if (direct.length && !priority.some(name=>subjects.includes(name) && !covered.has(name)))
          return direct;
        const subject = subjects
          .filter(name => !covered.has(name) && name.length >= 4 &&
            (priority.includes(name) || question.toLowerCase().includes(name.toLowerCase())))
          .sort((a,b) => Number(priority.includes(b))-Number(priority.includes(a)) || b.length - a.length)[0];
        if (!subject || deadline.aborted) return direct;
        const found = await lookupWiki(subject, deadline, question).catch(() => []);
        const phrase = subject.toLowerCase();
        const related = found.filter((row) =>
          wikiSearchTerms(row.name) &&
          (row.name.toLowerCase().includes(phrase) ||
            row.body.toLowerCase().includes(phrase))
        ).slice(0, 2);
        for (const row of related) relatedTitles.add(row.name);
        stats.wikiRelated = related.length;
        return [...direct, ...related];
      }),
    process.env.AI_PLAY_GUIDES !== "0" &&
      read("field", () => fieldGuides(names.filter(name => subjects.includes(name)), question, deadline)),
    process.env.AI_PLAY_GUIDES !== "0" &&
      !plan?.incoming &&
      gems.length > 0 &&
      read("guide", () => liveGuides(gems, deadline)),
    ...(process.env.AI_LIVE_SKILLS === "0"
      ? []
      : [...new Set([...mechanics,...gems])].slice(0,5).map((n) =>
          read("skill", async () => [await liveSkill(n, deadline, mechanics.includes(n))]),
        )),
  ]);
  signal.throwIfAborted();
  const priority = { patch:-1, skill: 0, wiki: 1, guide: 2, field: 3, way:4, web:5 };
  const focus=new Set(question.toLowerCase().match(/[a-z]{4,}/g)??[]);
  const overlap=(page:GamePage)=>new Set((page.body.toLowerCase().match(/[a-z]{4,}/g)??[])
    .filter(word=>focus.has(word) && !/^(?:that|with|what|this|from|have|they|your|does|should|will)$/.test(word))).size;
  pages.sort(
    (a, b) =>
      priority[a.origin] - priority[b.origin] ||
      overlap(b)-overlap(a) || subjects.indexOf(a.name) - subjects.indexOf(b.name),
  );
  const compatible = plan ? preferVersion(pages,plan) : pages;
  stats.wrongPatch = pages.length - compatible.length;
  const selected: GamePage[] = [];
  // Reserve room for both a second publisher and a practical example.
  for (const page of [...new Set(compatible.map((p) => p.origin))]
    .map((o) => compatible.find((p) => p.origin === o)!)
    .concat(compatible)) {
    if (selected.some((p) => p.url === page.url || p.body === page.body || (p.name===page.name && p.body.startsWith(page.body))))
      continue;
    selected.push(page);
    stats[page.origin] = (stats[page.origin] ?? 0) + 1;
    if (selected.length === 8) break;
  }
  return selected;
}
