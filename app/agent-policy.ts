import { troubleshooting, type searchEvidence } from "./game-search";

const rules = [
  [
    "market",
    /\b(prices?|trade|market|exchange rate|worth in|hourly trades?)\b|价格|交易|汇率/i,
    "Separate completed trades from estimates. Include league, currency and observation time. Never invent a quote.",
  ],
  [
    "patch",
    /\b(patch|hotfix|nerfed|buffed|changelog)\b|补丁|削弱|加强/i,
    "Use dated patch notes. Identify the version and distinguish changes from unchanged mechanics.",
  ],
  [
    "support",
    /\bsupports?\b|辅助宝石|辅助技能/i,
    "Check restrictions against the actual skill. Explain what applies and what does not.",
  ],
  [
    "craft",
    /\b(craft\w*|prefix\w*|suffix\w*|modifiers?|affix\w*|runes?)\b|制作|词缀|符文/i,
    "Check base eligibility and prerequisites before irreversible steps. Separate guaranteed and random outcomes.",
  ],
  [
    "boss",
    /\b(boss\w*|drops?|encounters?)\b|首领|掉落/i,
    "Separate access, difficulty and drop conditions. For combat, pair a visible cue with a response.",
  ],
  [
    "campaign",
    /\b(quests?|act[s]? \d|campaign|rewards?)\b|任务|奖励|剧情/i,
    "Give location, prerequisite, next action and reward when known. Flag permanent choices.",
  ],
  [
    "passive",
    /\b(passives?|skill tree|weapon sets?)\b|天赋|武器组/i,
    "Explain the starting point, path constraints and point cost only when verified.",
  ],
  [
    "build",
    /\b(builds?|rotation|mapping|levell?ing|gear|classes|ascendanc\w*)\b|开荒|构筑|升华|配装|连招/i,
    "Start with the player's stage and goal. Explain the trade-off and a practical next upgrade. Separate guide choices from requirements.",
  ],
  [
    "skill",
    /\b(skills?|gems?|damage|trigger\w*)\b|技能|宝石|伤害/i,
    "Explain the trigger, target and effect in order. Use a practical example.",
  ],
] as const;
export function planTurn(question: string) {
  const rule = rules.find(([, pattern]) => pattern.test(question));
  const diagnosing = troubleshooting(question);
  const market = rule?.[0] === "market";
  const intent = market
    ? "market"
    : diagnosing
      ? "diagnosis"
      : (rule?.[0] ?? "general");
  return {
    intent,
    market,
    diagnosing,
    brief:
      /\b(?:one (?:sentence|line)|briefly|short answer)\b|一句话|简短/i.test(
        question,
      ),
    community: [
      "diagnosis",
      "build",
      "boss",
      "support",
      "craft",
      "skill",
    ].includes(intent),
    guidance:
      intent === "diagnosis"
        ? "Start with the most likely cause conditionally. Give a controlled test, the expected observation and what to change for each outcome. Attribute player observations, never present them as confirmed bugs."
        : (rule?.[2] ??
          "Answer the player's decision first. Give a practical example where useful."),
  };
}
export function canCombine(
  question: string,
  source: string | undefined,
  personal: boolean,
  hasHistory: boolean,
  anchorCount: number,
) {
  const dependent =
    hasHistory &&
    !anchorCount &&
    /\b(?:it|those|these|that one|this one|they|previous|instead|above|same|its|my build|my gear)\b|上面|上个|刚才|之前|这个|那个/i.test(
      question,
    );
  return (
    (source === "lite" || source === "standard") && !personal && !dependent
  );
}

type Page = ReturnType<typeof searchEvidence>[number];
// Input has passed URL, game, patch and subject filters. Prefer primary
// mechanics, then independent perspectives. Ties never depend on arrival time.
export function selectEvidence(
  pages: Page[],
  primary: ReadonlySet<string>,
  names: string[],
  limit: number,
) {
  const chosen: Page[] = [];
  const hosts = new Set<string>(),
    tiers = new Set<string>();
  const terms = names.map((n) => n.toLowerCase());
  const candidates = pages
    .filter((p) => p.snippet.trim())
    .sort((a, b) => a.url.localeCompare(b.url));
  while (chosen.length < limit) {
    let best: Page | undefined,
      score = -Infinity;
    for (const page of candidates) {
      if (chosen.some((p) => p.url === page.url || p.snippet === page.snippet))
        continue;
      if (
        page.tier === "community" &&
        chosen.filter((p) => p.tier === "community").length >= 2
      )
        continue;
      const text = (page.title + " " + page.snippet).toLowerCase();
      const rank =
        (primary.has(page.url) ? 100 : 0) +
        (tiers.has(page.tier) ? 0 : 16) +
        (hosts.has(page.host) ? 0 : 8) +
        terms.filter((t) => text.includes(t)).length * 2 +
        (page.host === "pathofexile.com" ? 1 : 0);
      if (rank > score) {
        best = page;
        score = rank;
      }
    }
    if (!best) break;
    chosen.push({ ...best });
    hosts.add(best.host);
    tiers.add(best.tier);
  }
  return chosen;
}

export function reviewStatus(
  attempted: boolean,
  accepted: boolean,
  checks: Record<string, unknown>,
) {
  if (!attempted) return "not_run";
  if (!accepted) return "failed";
  if (checks.partial || checks.omitted) return "partial";
  return checks.restored ||
    checks.recovered ||
    checks.dropped ||
    checks.added ||
    checks.missing
    ? "repaired"
    : "passed";
}

// Preserve the provider prefix for numeric markers. Sent references are a
// reservation, not candidates for eviction when another reader finishes late.
export function mergeEvidence(
  native: Page[],
  sent: Page[],
  late: Page[],
  primary: ReadonlySet<string>,
) {
  const byURL = new Map(native.map((row) => [row.url, { ...row }]));
  for (const row of sent) {
    const existing = byURL.get(row.url);
    if (existing) {
      existing.snippet = row.snippet;
      existing.title = row.title;
      existing.kind = row.kind;
    } else byURL.set(row.url, { ...row });
  }
  for (const row of late) {
    if (byURL.size >= 24) break;
    if (byURL.has(row.url)) continue;
    const slug = "/wiki/" + row.title.replaceAll(" ", "_");
    if (
      !primary.has(row.url) &&
      [...byURL.values()].some(
        (other) =>
          other.snippet === row.snippet ||
          (other.host === row.host &&
            (other.title === row.title ||
              new URL(other.url).pathname === slug)),
      )
    )
      continue;
    byURL.set(row.url, { ...row });
  }
  return [...byURL.values()];
}
