import { researchLabels } from "../app/play-guides.ts";
import fs from "node:fs";
import { setTimeout as pause } from "node:timers/promises";
import {
  validatedFeedback,
  symptomOf,
  forumTitles,
  forumWords,
  limit,
  validatedIndex,
} from "../app/forum-index.ts";

const file = "data/game-community.json";
const read = (path) => JSON.parse(fs.readFileSync(path, "utf8"));

function catalogue() {
  const { id } = read("data/active.json");
  if (!/^[a-z0-9_-]+$/i.test(id)) throw Error("Bad release");
  const terms = new Map();
  const aliases = new Map();
  const kinds = new Set([
    "classes",
    "skill-gems",
    "support-gems",
    "passives",
    "items",
    "bosses",
    "currency",
    "builds",
  ]);
  for (const { name, kind, aliases: variants = [] } of read(
    "data/releases/" + id + "/catalog.json",
  ).entries) {
    if (!kinds.has(kind) || !/^[a-z][a-z0-9 '’-]{2,60}$/i.test(name)) continue;
    const key = forumWords(name);
    if (key.length < 4 && kind !== "skill-gems") continue;
    if (
      /^(?:attack|damage|support|level|rare|magic|normal|life|mana|fire|cold|lightning|power|skill|map|boss|build|arrow|bow|staff|ring|boots|armour|shield|belt|helmet|gloves|armour break)$/.test(
        key,
      )
    )
      continue;
    terms.set(key, name);
    // Unambiguous public aliases only, never metadata IDs or raw player terms.
    for (const alias of [
      ...(Array.isArray(variants) ? variants : []),
      name + "s",
    ]) {
      if (
        typeof alias !== "string" ||
        !/^[a-z][a-z '-]{3,60}$/i.test(alias) ||
        (!alias.includes(" ") && alias !== name + "s") ||
        alias.endsWith("Player")
      )
        continue;
      if (alias === name + "s" && (/s$/i.test(name) || !name.includes(" ")))
        continue;
      const k = forumWords(alias);
      aliases.set(k, aliases.has(k) && aliases.get(k) !== name ? null : name);
    }
  }
  for (const [key, name] of aliases)
    if (name && !terms.has(key)) terms.set(key, name);
  if (!terms.size) throw Error("No catalogue terms");
  for (const name of researchLabels) {
    const key = forumWords(name);
    if (!terms.has(key) && !/^(armour|spirit|levelling|leveling|support gems|crafting|skill tree|shock)$/.test(key))
      terms.set(key, name);
  }
  return (title) => {
    const words = forumWords(title).split(" "),
      hits = new Set();
    for (let i = 0; i < words.length; i++) {
      for (let end = Math.min(i + 9, words.length); end > i; end--) {
        const term = terms.get(words.slice(i, end).join(" "));
        if (term) {
          hits.add(term);
          i = end - 1;
          break;
        }
      }
    }
    return [...hits].slice(0, 8);
  };
}

async function boardPage(board, page) {
  const path =
    "/forum/view-forum/" + board + (page === 1 ? "" : "/page/" + page);
  const response = await fetch("https://www.pathofexile.com" + path, {
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    headers: { "User-Agent": "PathOfExile2Tools-ForumReader/1.0" },
  });
  if (!response.ok) {
    const retry = response.headers.get("retry-after") || "";
    await response.body?.cancel();
    throw Error("Forum HTTP " + response.status + " retry after: " + retry);
  }
  if (!response.headers.get("content-type")?.includes("text/html"))
    throw Error("Invalid forum page");
  let html = "";
  const decoder = new TextDecoder();
  for await (const chunk of response.body) {
    html += decoder.decode(chunk, { stream: true });
    if (html.length > 900000) throw Error("Oversized forum page");
  }
  html += decoder.decode();
  const rows = forumTitles(html, board);
  if (rows.length < 3) throw Error("Forum layout or board mismatch");
  return rows;
}

export async function refreshCommunity(cursor = 2) {
  const previous = validatedIndex(read(file));
  const entries = new Map(previous.map((r) => [r.id, r]));
  const topicsFor = catalogue();
  const page =
    Number.isInteger(cursor) && cursor >= 2 && cursor <= 100 ? cursor : 2;
  let scanned = 0,
    matched = 0;
  // Refresh the front pages every run and steadily backfill older listings.
  for (const board of ["2214", "2216"]) {
    for (const n of [1, page, page + 1]) {
      if (scanned) await pause(1100);
      const titles = await boardPage(board, n);
      scanned += titles.length;
      for (const { id, name } of titles) {
        const topics = topicsFor(name);
        if (!topics.length) continue;
        matched++;
        entries.set(id, { id, board, topics });
      }
    }
  }
  if (!matched) throw Error("No game topics matched, keeping previous index");
  const next = validatedIndex(
    [...entries.values()]
      .sort((a, b) => Number(b.id) - Number(a.id))
      .slice(0, limit),
  );
  const changed = JSON.stringify(previous) !== JSON.stringify(next);
  if (changed) {
    const temp = file + "." + process.pid + ".tmp";
    try {
      fs.writeFileSync(temp, JSON.stringify(next) + "\n", { flag: "wx" });
      validatedIndex(read(temp));
      fs.renameSync(temp, file);
    } finally {
      fs.rmSync(temp, { force: true });
    }
  }
  return {
    cursor: page >= 100 ? 2 : page + 2,
    summary:
      scanned +
      " titles, " +
      next.length +
      " indexed threads, " +
      (changed ? "updated" : "unchanged"),
  };
}

// The post list is rendered by the same client as official patch notes.
// Retain a symptom category, not the wording, player handle or solution.
export async function refreshFeedback(cursor = 0) {
  const { chromium } = await import("playwright");
  const path = "data/game-feedback.json";
  const previous = validatedFeedback(read(path));
  const records = new Map(previous.map((r) => [r.id, r]));
  const topicsFor = catalogue();
  const browser = await chromium
    .launch()
    .catch(() => chromium.launch({ channel: "chrome" }));
  try {
    const page = await browser.newPage();
    const response = await page.goto(
      "https://pathofexile2.com/en/community/feedback",
      { timeout: 25000, waitUntil: "domcontentloaded" },
    );
    if (!response?.ok())
      throw Error(
        "Feedback HTTP " +
          response?.status +
          " retry after: " +
          ((await response?.headerValue("retry-after")) ?? ""),
      );
    const links = page.locator('a[href*="/community/post/"]');
    await links.first().waitFor({ timeout: 15000, state: "attached" });
    const seen = new Date().toISOString().slice(0, 10);
    const scanned = new Set();
    const pass =
      Number.isInteger(cursor) && cursor >= 0 && cursor < 8 ? cursor : 0;
    const depth =
      previous.length < 20
        ? 24
        : pass % 2 === 0
          ? 6
          : 24 + ((pass - 1) / 2) * 12;
    for (let i = 0; i < depth; i++) {
      if (
        !/^https:\/\/pathofexile2\.com\/en\/community\/feedback(?:\/|$)/.test(
          page.url(),
        )
      )
        throw Error("Unexpected feedback board");
      const rows = await links.evaluateAll((anchors) =>
        anchors.map((a) => [a.href, a.innerText.trim().split("\n")[0]]),
      );
      const before = scanned.size;
      for (const [href, title] of rows) {
        const id = href.match(
          /^https:\/\/pathofexile2\.com\/en\/community\/post\/(\d{1,10})\/?$/,
        )?.[1];
        if (!id || !title) continue;
        scanned.add(id);
        const topics = topicsFor(title);

        const symptom = symptomOf(title);
        if (
          !topics.length ||
          topics.length > 2 ||
          topics.some((t) => /^(?:voices|freeze)$/i.test(t)) ||
          !symptom
        ) {
          if (/\b(?:fixed|resolved|solved)\b/i.test(title)) records.delete(id);
          continue;
        }
        const old = records.get(id);
        if (
          old?.topic !== topics[0] ||
          old.symptom !== symptom ||
          old.related !== topics[1]
        )
          records.set(id, {
            id,
            topic: topics[0],
            ...(topics[1] ? { related: topics[1] } : {}),
            symptom,
            seen,
          });
      }
      if (before === scanned.size) break;
      await links.last().scrollIntoViewIfNeeded({ timeout: 2500 });
      await page.mouse.wheel(0, 1800);
      await pause(1200);
    }
    if (scanned.size < 3) throw Error("No usable feedback listing");
    if (previous.length && !records.size)
      throw Error("Unexpected empty feedback index");
    const next = validatedFeedback(
      [...records.values()]
        .sort((a, b) => Number(b.id) - Number(a.id))
        .slice(0, 2000),
    );
    if (JSON.stringify(previous) !== JSON.stringify(next)) {
      const temp = path + "." + process.pid + ".tmp";
      try {
        fs.writeFileSync(temp, JSON.stringify(next) + "\n", { flag: "wx" });
        validatedFeedback(read(temp));
        fs.renameSync(temp, path);
      } finally {
        fs.rmSync(temp, { force: true });
      }
    }
    return {
      cursor: (pass + 1) % 8,
      summary:
        scanned.size + " feedback links, " + next.length + " archived signals",
    };
  } finally {
    await browser.close();
  }
}
