import type { GamePage, PlayerReport } from "./agent-enrichment";
import { usableSource, type VersionPlan } from "./agent-version";
import { versionScopes } from "./chat-context";
import {
  citationView,
  claimAt,
  validateCitations,
  translatedMatch,
  referenceLink,
  normalizeMarkers,
  stripEvidenceTags,
  inspectReference,
  sourceDiagnostics,
} from "./game-search";
import { hasNonLatinText } from "./player-language";
type SearchMessage = {
  search_results?: unknown;
  annotations?: unknown;
  content?: unknown;
};
function citationRows(value: unknown) {
  if (!Array.isArray(value)) return;
  return value.slice(0, 64).flatMap((entry) => {
    if (entry?.type !== "url_citation") return [];
    const citation = entry.url_citation ?? entry;
    return [
      {
        index: citation.index ?? entry.index,
        url: citation.url,
        name: citation.title ?? citation.name,
        snippet: citation.snippet,
      },
    ];
  });
}
export class SearchSources {
  readonly rows: unknown[] = [];
  readonly paths: Record<string, number> = {};
  private seen = new Set<string>();
  invalidFields = 0;
  missingUrl = 0;
  duplicates = 0;
  truncated = 0;

  collect(frame: {
    choices?: {
      message?: SearchMessage;
      delta?: SearchMessage;
      search_results?: unknown;
    }[];
    search_results?: unknown;
  }) {
    const choice = frame?.choices?.[0];
    const before = this.rows.length;
    for (const [path, group] of Object.entries({
      message: choice?.message?.search_results,
      delta: choice?.delta?.search_results,
      choice: choice?.search_results,
      root: frame?.search_results,
      annotations: citationRows(choice?.message?.annotations),
      deltaAnnotations: citationRows(choice?.delta?.annotations),
      deltaParts: Array.isArray(choice?.delta?.content)
        ? citationRows(
            choice.delta.content
              .slice(0, 64)
              .flatMap((part) =>
                Array.isArray(part?.annotations)
                  ? part.annotations.slice(0, 64)
                  : [],
              ),
          )
        : undefined,
      parts: Array.isArray(choice?.message?.content)
        ? citationRows(
            choice.message.content
              .slice(0, 64)
              .flatMap((part) =>
                Array.isArray(part?.annotations)
                  ? part.annotations.slice(0, 64)
                  : [],
              ),
          )
        : undefined,
    })) {
      if (group === undefined) continue;
      if (!Array.isArray(group)) {
        this.invalidFields++;
        continue;
      }
      this.paths[path] = (this.paths[path] ?? 0) + group.length;
      this.truncated += Math.max(0, group.length - 64);
      for (const row of group.slice(0, 64)) {
        if (typeof row?.url !== "string" || !row.url.trim()) {
          this.missingUrl++;
          continue;
        }

        // Keep different IDs for the same URL and conflicting URLs for the same ID.
        const key = JSON.stringify([
          row.index,
          row.url,
          row.name ?? row.title,
          row.snippet,
        ]);
        if (this.seen.has(key)) {
          this.duplicates++;
          continue;
        }
        if (this.rows.length >= 64) {
          this.truncated++;
          continue;
        }
        this.seen.add(key);
        this.rows.push(row);
      }
    }
    return this.rows.length > before;
  }

  get state() {
    return this.rows.length
      ? "rows"
      : this.missingUrl
        ? "missing_url"
        : this.invalidFields
          ? "unexpected"
          : Object.keys(this.paths).length
            ? "empty_array"
            : "absent";
  }
}

// The same approval object follows one turn across both generation paths.
const dispatchedTurns = new WeakSet<object>();
export function claimDispatch(turn: object) {
  if (dispatchedTurns.has(turn)) throw Error("Duplicate dispatch");
  dispatchedTurns.add(turn);
}

// IDs belong to this response only. Never infer offsets from the order of rows.
function providerIndex(value: unknown) {
  const n =
    typeof value === "string" && /^\d+$/.test(value.trim())
      ? Number(value)
      : value;
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : null;
}

// Only allow harmless differences in tracking parameters or fragments.
// The destination always comes from the provider, never the generated text.
function articleKey(href: string) {
  const url = new URL(href);
  url.hash = "";
  for (const name of Array.from(url.searchParams.keys()))
    if (/^(utm_.*|fbclid|gclid)$/i.test(name)) url.searchParams.delete(name);
  return url.href;
}

// Allow a reported loadout, never a new mechanical rule. The entire
// observation (including all quantities and qualifiers) must be present.
function reportedSetup(claim: string, snippet: string) {
  const reported = claim.match(/^(?:有玩家反馈|一名玩家报告|プレイヤーの報告|한 플레이어의 보고|un jugador informó|un joueur rapporte|ein spieler berichtet)\s*[:：]\s*[“「"]?(.+?)[”」"]?$/iu);
  if (reported && !/\d|confirmed|guaranteed|always|官方|保证|必定|已修复/i.test(reported[1])) {
    const normalize=(s:string)=>s.normalize("NFKC").trim().replace(/[.。]$/,"").toLowerCase();
    return reported[1].length>=10 && normalize(reported[1])===normalize(snippet);
  }
  const attribution = /^(?:a|one) player reported (?:that )?/i;
  if (!attribution.test(claim) ||
      !/\b(?:lost|died|survived|failed|saw|noticed|experienced|encountered|couldn't|could not|was unable)\b/i.test(claim) ||
      /\b(?:always|confirmed|guaranteed|fixed|everyone|all players|must|should|caused by)\b/i.test(claim)) return false;
  const normalize = (s: string) => s.toLowerCase().trim()
    .replace(attribution, "").replace(/^(?:i|they) /, "")
    .replace(/\b(?:my|their)\b/g, "their").replace(/\s+/g, " ").replace(/[.]$/, "");
  const body = normalize(claim);
  return body.split(" ").length >= 5 && body === normalize(snippet);
}

// Split dense prose only after citation numbering. Preserve Markdown lists,
// headings, decimals and the connection between each sentence and its links.
function readableParagraphs(answer: string) {
  return answer.split("\n").map(line => {
    if (line.length < 290 || /^\s*(?:[-*•#>|`]|\d+[.)]\s)/.test(line)) return line;
    const blocks: string[] = [];
    for (const sentence of line.split(/(?<=[.!?])\s+(?=(?:\*\*)?[A-Z])|(?<=[。！？])(?=[^\s\[])/)) {
      const last = blocks.at(-1);
      if (last && (last.length < 105 || last.length + sentence.length < 255))
        blocks[blocks.length - 1] += (/[。！？]$/.test(last) ? "" : " ") + sentence;
      else blocks.push(sentence);
    }
    return blocks.join("\n\n");
  }).join("\n");
}

export function linkAnswer(
  text: string,
  rows: unknown[],
  reports: PlayerReport[] = [],
  upgrades: ReadonlyMap<string, string> = new Map(),
  articles: GamePage[] = [],
  subjects: {name:string;aliases?:string[]}[] = [],
  plan?: VersionPlan,
) {
  const pages = new Map<string, { url: string; title: string }>();
  const snippets = new Map<string, string[]>();
  const ids = new Map<number, string | null>();
  const returnedUrls = new Map<string, string>();
  const rejected: Record<string, number> = {};
  const audit: {
    index: number | null;
    domain?: string;
    reason?: string;
    url?: string;
  }[] = [];
  const conflicts = new Set<number>();
  function count(reason: string) {
    rejected[reason] = (rejected[reason] ?? 0) + 1;
  }
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const { url, name, title, index } = row as Record<string, unknown>;
    const inspected = inspectReference(url);
    const wrongPatch = plan && [name, title, (row as {snippet?:unknown}).snippet]
      .some(v => typeof v === "string" && !usableSource(v, plan.targets));
    const result = wrongPatch ? "wrong_patch" : typeof inspected !== "string" && inspected.host.endsWith("nga.cn") &&
      !/(?:\bpoe\s*2\b|path of exile\s*2|流放之路\s*2|流亡黯道\s*2)/i.test(
        [name, title, (row as {snippet?:unknown}).snippet].filter(v=>typeof v === "string").join(" "))
      ? "community_topic" : inspected;
    const link = typeof result === "string" ? undefined : result;
    const n = providerIndex(index);
    const reason = typeof result === "string" ? result : undefined;
    audit.push({
      index: n,
      domain: sourceDiagnostics([row])[0],
      reason,
      url: link?.url,
    });
    if (n === null) count("invalid_index");
    else {
      const target = link?.url ?? null;
      if (ids.has(n) && ids.get(n) !== target) conflicts.add(n);
      ids.set(n, target);
    }
    if (!link || typeof url !== "string") {
      count(reason ?? "invalid_url");
      continue;
    }
    const snippet = (row as { snippet?: unknown }).snippet;
    if (typeof snippet === "string" && snippet.trim()) {
      const excerpts = snippets.get(link.url) ?? [];
      const excerpt = snippet.trim().slice(0, 1800);
      if (!excerpts.includes(excerpt) && excerpts.length < 8)
        excerpts.push(excerpt);
      snippets.set(link.url, excerpts);
    }
    returnedUrls.set(articleKey(url), link.url);
    const label = [name, title].find(
      (v): v is string =>
        typeof v === "string" &&
        !!v.trim() &&
        !hasNonLatinText(v) &&
        !/[<>\r\n]|https?:/i.test(v),
    );
    if (!pages.has(link.url) || pages.get(link.url)?.title === link.host)
      pages.set(link.url, {
        title: label?.trim().slice(0, 160) || link.host,
        url: link.url,
      });
  }
  if (conflicts.size) rejected.conflicting_index = conflicts.size;
  const providerAvailable = pages.size;
  const providerCited = new Set<string>();
  const reportCited = new Set<string>();
  // Community IDs cannot collide with Tencent's own result IDs.
  const community = reports.map((report) => {
    if (plan && (!usableSource(report.name,plan.targets) || !usableSource(report.body,plan.targets))) return;
    const ref = referenceLink(report.url);
    if (
      !ref ||
      (ref.tier !== "community" &&
        !(
          report.origin === "feedback" &&
          /^https:\/\/pathofexile2\.com\/en\/community\/post\/\d+$/.test(
            ref.url,
          )
        ))
    )
      return;
    if (!pages.has(ref.url))
      pages.set(ref.url, { url: ref.url, title: report.name });
    return ref.url;
  });
  const independentCited = new Set<string>();
  const independent = articles.map((p) => {
    if (plan && (!usableSource(p.name,plan.targets) || !usableSource(p.body,plan.targets))) return;
    const ref = referenceLink(p.url);
    if (
      !ref ||
      ref.host !==
        {
          wiki: "poe2wiki.net",
          guide: "poe2startertools.com",
          field: "pathofexile2wiki.wiki",
          skill: "poe2db.tw",
        }[p.origin]
    )
      return;
    if (!pages.has(ref.url))
      pages.set(ref.url, { url: ref.url, title: p.name });
    return ref.url;
  });
  const cited = new Map<string, number>();
  // A provider row, an independent article and a player report can share a
  // URL. Keep their evidence separate until each marker has passed review.
  const candidates: {
    url: string;
    excerpts: string[];
    channel: Set<string>;
  }[] = [];
  const slots = new Map<string, number>();
  const misses = new Map<number, number>();
  let missing = 0;
  function mark(
    url: string | undefined,
    reason: string,
    origin?: { id: string; body: string; channel: Set<string> },
  ) {
    if (!url) {
      missing++;
      count(reason);
      return "";
    }
    const key = origin?.id ?? url;
    if (!slots.has(key)) {
      candidates.push({
        url,
        excerpts: origin ? [origin.body] : (snippets.get(url) ?? []),
        channel: origin?.channel ?? providerCited,
      });
      slots.set(key, candidates.length);
    }
    return "[" + slots.get(key) + "]";
  }
  function byIndex(key: string, destination?: string) {
    const n = providerIndex(key);
    const url = n === null ? undefined : ids.get(n);
    const reason =
      n !== null && conflicts.has(n)
        ? "ambiguous_marker"
        : url === null
          ? "filtered_marker"
          : !url
            ? "unknown_marker"
            : destination !== undefined && destination !== url
              ? "mismatched_link"
              : "";
    if (reason && n !== null && (misses.has(n) || misses.size < 64))
      misses.set(n, (misses.get(n) ?? 0) + 1);
    return mark(reason ? undefined : (url ?? undefined), reason);
  }

  const normalized = normalizeMarkers(
    stripEvidenceTags(text)
      .replace(
        /[\[【][ \t]*((?:[CD]?\d{1,3}[ \t]*[,，][ \t]*)+[CD]?\d{1,3})[ \t]*[\]】]/gi,
        (_, group: string) =>
          group
            .split(/\s*[,，]\s*/)
            .map((id) => "[" + id + "]")
            .join(""),
      )
      .replace(/【\s*([CD][1-9]\d?)\s*】|\[\s*([CD][1-9]\d?)\s*\]/gi,
        (_, wide, narrow) => "[" + (wide || narrow) + "]")
      .replace(/\[\[(\d+)\]\((https?:\/\/[^\s)]+)\)\]/gi, "[$1]($2)")
      .replace(/\[[GF]\d+\]|【[GF]\d+】/gi, "")
      .replace(
        /\[\[?(?:sources?|citations?|ref)\s*:?\s*(\d+(?:\s*[,，]\s*\d+)*)\]\]?|【\s*(\d+)†source】/gi,
        (_, a, b) => "[" + (a || b) + "]",
      ),
  );
  function matchedUrl(href: string) {
    const verified = upgrades.get(href) ?? href;
    return referenceLink(verified)
      ? returnedUrls.get(articleKey(verified))
      : undefined;
  }
  // One pass: a new display number must never be interpreted as a provider ID.
  const mapped = normalized
    .replace(
      /\[([^\]\n]{1,180})\]\((https?:\/\/[^\s)]+)\)|https?:\/\/[^\s<>]+|\[([CD]?\d+)\]/gi,
      (raw: string, label?: string, href?: string, key?: string) => {
        if (key && /^D/i.test(key))
          return mark(
            independent[Number(key.slice(1)) - 1],
            "unknown_article",
            {
              id: key.toUpperCase(),
              body: articles[Number(key.slice(1)) - 1]?.body ?? "",
              channel: independentCited,
            },
          );
        if (key && /^C/i.test(key))
          return mark(community[Number(key.slice(1)) - 1], "unknown_report", {
            id: key.toUpperCase(),
            body: reports[Number(key.slice(1)) - 1]?.body ?? "",
            channel: reportCited,
          });
        if (key) return byIndex(key);
        if (!href || !label) {
          // A bare permalink is usable only if it matches an approved search row.
          const bare = raw.replace(/[.,;!?)\]]+$/, "");
          return (
            mark(matchedUrl(bare), "unmatched_link") + raw.slice(bare.length)
          );
        }
        const url = matchedUrl(href);
        if (/^\d+$/.test(label.trim())) return byIndex(label.trim(), url ?? "");
        const visible = label.replace(/https?:\/\/\S+/gi, "").trim();
        return [visible, mark(url, "unmatched_link")].filter(Boolean).join(" ");
      },
    )
    .replace(/(\[\d+\])(?:[ \t]*\1)+/g, "$1")
    .replace(/[ \t]+([,.;!?])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
  const ordered = [
    ...candidates.map((c) => pages.get(c.url)!),
    ...pages.values(),
  ];
  const labels = [
    ...new Set(
      articles
        .filter((a) => a.origin !== "guide" && a.origin !== "field")
        .map((a) => a.name.toLowerCase()),
    ),
  ].sort((a, b) => b.length - a.length);
  const claimChecks = { matched: 0, unknown: 0, removed: 0 };
  const reportUrls = new Set(community);
  // Check the excerpt on the cited page only. Never substitute an adjacent ID.
  const reviewed = mapped.replace(/\[(\d{1,3})\]/g, (marker, num, offset) => {
    const candidate = candidates[Number(num) - 1];
    if (!candidate) return "";
    const source = pages.get(candidate.url)!;
    const original = claimAt(mapped, offset)
      .replace(/^(?:check|tip|example|first|next|then|step \d+):[ \t]+/i, "");
    // Only bind a localised name when the catalogue identifies one subject.
    const aliases=subjects.flatMap(({name,aliases})=>(aliases??[])
      .filter(alias=>alias.length>=2 && original.startsWith(alias))
      .map(alias=>({name,alias}))).sort((a,b)=>b.alias.length-a.alias.length);
    const first=aliases[0];
    const claim=first && !aliases.some(x=>x.alias===first.alias && x.name!==first.name)
      ? first.name + " " + original.slice(first.alias.length).trimStart() : original;
    const tier = reportUrls.has(source.url)
      ? "community"
      : referenceLink(source.url)?.tier;
    const hardFact =
      /官方确认|官方確認|已证实|保证修复|公式確認|공식 확인|\b(?:confirmed bug|officially confirmed|guaranteed fix|fixed in patch)\b/i.test(
        claim,
      );
    const exactStat =
      /\b\d+(?:\.\d+)?[ -]*(?:%|(?:metres?|meters?|seconds?|mana|damage|radius|missiles?|arrows?|seals?|chains?|charges?|projectiles?|stacks?|spirit|cooldown|life|armour|resistance)\b)/i.test(
        claim,
      );
    const clean = claim.toLowerCase().replace(/^(?:the |for |using )/, "");
    const subject = labels.find(
      (l) =>
        clean === l ||
        clean.startsWith(l + " ") ||
        clean.startsWith(l + "'s") ||
        clean.startsWith(l + "’s"),
    );
    const named = claim.match(
      /^(?:The )?([A-Z][a-z'’-]+(?: [A-Z][a-z'’-]+){0,4})(?= (?:is|has|fires|creates|deals|chains|triggers|grants|repeats|can|cannot|requires|adds|gives)\b)/,
    )?.[1];
    const topic =
      subject ??
      (named && !/^(It|This|That|You|They|He|She)$/.test(named)
        ? named.toLowerCase()
        : undefined);
    // Shared skill names or generic verbs alone do not establish an effect.
    // Require the damage type and the supporting words in the same sentence.
    const damageTypes = [
      ...claim.matchAll(
        /\b(cold|fire|lightning|physical|chaos|elemental) damage\b/gi,
      ),
    ].map((m) => m[1].toLowerCase());
    // A rule describing an effect cannot by itself justify an economic
    // recommendation, an alternative reward or a destructive outcome.
    const alternative = /\b(?:instead(?: of)?|rather than|in place of|alternative reward|can (?:choose|take|opt for)|can be taken|choose between|either .{1,90} or)\b/i;
    const conditions = [
      /\b(?:sell(?:ing)?|resale|profitable|profit|market value|opportunity (?:value|cost)|prices?|cheaper|worth more|trade value)\b/i,
      /\b(?:destroy(?:s|ed)?|consum(?:e|es|ed)|irreversible|permanently lost)\b/i,
      alternative,
      /\b(?:trad[e]?able|trade it|can be (?:traded|sold)|can sell)\b/i,
      /\b(?:once per|single[- ]use|one use|only once|one time)\b/i,
    ];
    const required = conditions.filter(pattern => pattern.test(claim));
    const stated = plan ? versionScopes(claim) : [];
    const scope = stated.length ? stated : plan?.targets;
    const matched = candidate.excerpts.some((excerpt) =>
      excerpt.split(/(?<=[.!?])\s+|[。！？\n]/).some((line) => {
        const snippet = line.trim();
        if (scope && (!usableSource(snippet,scope) || !usableSource(source.title,scope))) return false;
        if (translatedMatch(claim,snippet,tier)) return true;
        if (tier === "community" && reportedSetup(claim, snippet)) return true;
        if (tier === "community" && (exactStat || /\d/.test(claim))) return false;
        if (required.some(pattern => !pattern.test(snippet))) return false;
        // Preserve numerical ceilings and eligibility. "Up to N" is not
        // "always N", and a rule for an unmodified item may differ.
        const cap = snippet.match(/\b(?:up to|at most|maximum of)\s+(\d+)\s+([a-z]+)\b/i);
        if (cap && new RegExp("\\b" + cap[1] + "\\s+" + cap[2] + "\\b", "i").test(claim) &&
            !/\b(?:up to|at most|maximum of|as many as)\b/i.test(claim)) return false;
        for (const [positive, negative] of [
          [/\bcorrupted\b/i, /\buncorrupted\b/i],
          [/\b(?:tradable|tradeable)\b/i, /\b(?:untradable|untradeable|account.bound)\b/i],
        ]) {
          if ((positive.test(claim) && negative.test(snippet) && !positive.test(snippet)) ||
              (negative.test(claim) && positive.test(snippet) && !negative.test(snippet))) return false;
        }
        const evidence = (source.title + " " + snippet).toLowerCase();
        if (
          topic &&
          !(" " + evidence.replace(/[^a-z0-9'’-]+/g, " ") + " ").includes(
            " " + topic + " ",
          )
        )
          return false;
        if (
          damageTypes.some(
            (type) => !snippet.toLowerCase().includes(type + " damage"),
          )
        )
          return false;
        if (
          tier === "database" &&
          /\b(?:support gem|the [a-z '-]{2,35} support (?:is|adds|has|grants|gives|fires|can)|supported (?:attacks?|skills?))\b/i.test(
            claim,
          ) &&
          !/\bsupport(?:s|ed|ing)?\b/i.test(evidence)
        )
          return false;
        // An exact short description can have too few long words for
        // overlap scoring. Require the entire sentence, including subject.
        const literal = (s: string) => s.trim().toLowerCase().replace(/[.]$/, "").replace(/\s+/g, " ");
        if ((tier === "database" || tier === "official") && topic &&
            !/\d/.test(claim) && claim.split(/\s+/).length >= 4 &&
            literal(claim) === literal(snippet)) return true;
        return validateCitations(claim + " [1]", [
          {
            title: source.title,
            snippet,
            tier,
            kind: tier === "community" ? "unverified player report" : "excerpt",
          },
        ]).endsWith("[1]");
      }),
    );
    // A guide or a player anecdote is not a stat table. Reject precise
    // claims if we cannot tie the quantity to this passage and its units.
    if (
      !matched ||
      (hardFact && tier !== "official") ||
      (exactStat && tier === "guide")
    ) {
      claimChecks.removed++;
      if (!candidate.excerpts.length) claimChecks.unknown++;
      count(
        candidate.excerpts.length ? "unsupported_claim" : "missing_excerpt",
      );
      return "";
    }
    claimChecks.matched++;
    candidate.channel.add(candidate.url);
    return marker;
  });
  const view = citationView(reviewed, ordered);
  const answer = readableParagraphs(view.body.trim());
  if (!answer) throw Error("Empty answer after removing unsupported links.");
  const sources = view.entries.map((e) => e.source);
  for (const [i, source] of sources.slice(0, view.cited).entries())
    cited.set(source.url, i + 1);
  // No raw URL, user query, page title or snippet goes into logs.
  const indexTrace = audit.map(({ index, domain, reason, url }) => ({
    index,
    domain,
    state:
      reason ??
      (index === null
        ? "invalid_index"
        : conflicts.has(index)
          ? "conflict"
          : url && providerCited.has(url)
            ? "cited_page"
            : "background"),
    display:
      !reason &&
      index !== null &&
      !conflicts.has(index) &&
      url &&
      providerCited.has(url)
        ? cited.get(url)
        : undefined,
  }));
  return {
    answer,
    sources,
    missing,
    cited: cited.size,
    rejected,
    indexTrace,
    unmatchedIds: Object.fromEntries(misses),
    providerAvailable,
    providerCited: providerCited.size,
    independentCited: independentCited.size,
    claimChecks,
    feedbackCited: reports.filter(
      (r) => r.origin === "feedback" && reportCited.has(r.url),
    ).length,
    forumCited: reports.filter(
      (r) => r.origin === "forum" && reportCited.has(r.url),
    ).length,
    archiveCited: reports.filter(
      (r) => r.origin === "archive" && reportCited.has(r.url),
    ).length,
  };
}
