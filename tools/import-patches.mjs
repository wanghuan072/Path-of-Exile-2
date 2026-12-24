import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { chromium } from "playwright";

import { validShortHotfix } from "./patch-validation.mjs";
const seedPosts = [
  ["1.0.0", "683"],
  ["1.0.0b", "8442"],
  ["1.0.0c", "12865"],
];
const output = "data/patch-notes.local.json";
const lock = await fs.open(output + ".lock", "wx");
try {
  await importPatches();
} finally {
  await lock.close();
  await fs.rm(output + ".lock", { force: true });
}

async function importPatches() {
  const incremental = process.argv.includes("--incremental");
  const postId = (record) => new URL(record.source).pathname.split("/").at(-1);
  const published = JSON.parse(await fs.readFile("data/game-patches.json", "utf8"));
  assert(Array.isArray(published) && published.length);
  let prior = published;
  try {
    prior = JSON.parse(await fs.readFile(output, "utf8"));
    assert(Array.isArray(prior));
    const known = new Set(prior.map(postId));
    prior.push(...published.filter(row => !known.has(postId(row))));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const records = [];
  const browser = await chromium
    .launch()
    .catch(() => chromium.launch({ channel: "chrome" }));
  try {
    const page = await browser.newPage();
    async function open(url) {
      const response = await page.goto(url, { timeout: 25_000 });
      assert(response, "Missing GGG response.");
      if (!response.ok())
        throw Error(
          "GGG HTTP " +
            response.status() +
            "; retry after: " +
            ((await response.headerValue("retry-after")) ?? "unspecified"),
        );
      assert.equal(new URL(page.url()).origin, "https://pathofexile2.com");
    }
    const notices = new Map();
    let posts = seedPosts;
    if (incremental) {
      await open("https://pathofexile2.com/en/community/patch-notes/top");
      const links = page.locator('a[href*="/community/post/"]');
      const titlePattern = /^(?:Content Update\s+)?v?(\d+\.\d+\.\d+[a-z]?)\b/i;
      await links
        .filter({ hasText: titlePattern })
        .first()
        .waitFor({ timeout: 20_000 });
      const listed = await links.evaluateAll((anchors) =>
        anchors.map((a) => [a.href, a.innerText.trim()]),
      );
      const discovered = new Map();
      for (const [href, title] of listed) {
        const url = new URL(href);
        const id = url.pathname.match(/\/community\/post\/(\d+)\/?$/)?.[1];
        const version = title.match(titlePattern)?.[1]?.toLowerCase();
        if (
          url.origin === "https://pathofexile2.com" &&
          id &&
          version &&
          /patch notes|hotfix|^content update/i.test(title)
        ) {
          discovered.set(id, version);
          notices.set(id, title);
        }
      }
      assert(
        discovered.size > 0,
        "No versioned notices found on the official patch feed.",
      );
      const known = new Set(prior.map(postId));
      const recent = [...discovered].sort(([a], [b]) => Number(b) - Number(a));
      const selected = [
        ...recent.filter(([id]) => !known.has(id)).slice(0, 12),
        ...recent.slice(0, 2),
      ];
      posts = [...new Map(selected).entries()].map(([id, version]) => [
        version,
        id,
      ]);
      if (!prior.length)
        posts = [
          ...new Map(
            [...posts, ...seedPosts].map(([version, id]) => [id, version]),
          ),
        ].map(([id, version]) => [version, id]);
    }
    for (const [patch, post] of posts) {
      const url = "https://pathofexile2.com/en/community/post/" + post;
      await open(url);
      const article = page.locator(".patch-notes__content").first();
      await article.waitFor({ timeout: 20_000 });
      const sections = await article.evaluate((article) => {
        const sections = [];
        let current;
        for (const block of article.children) {
          if (/^H[1-6]$/.test(block.tagName)) {
            current = {
              title: block.innerText.trim(),
              anchor: block.querySelector('a[href^="#"]')?.getAttribute("href"),
              blocks: [],
            };
            sections.push(current);
          } else if (current && block.innerText?.trim()) {
            current.blocks.push(block.innerText.trim());
          }
        }
        return sections;
      });
      const version = sections[0]?.title.match(
        /(?:^|\s)(\d+\.\d+\.\d+[a-z]?)\b/i,
      )?.[1];
      assert.equal(
        version?.toLowerCase(),
        patch,
        "Official patch heading changed.",
      );
      assert(
        sections.some(({ blocks }) => blocks.join(" ").length >= 60) ||
          validShortHotfix(sections, notices.get(post)),
        "Patch article was incomplete: " + patch + " post " + post,
      );
      let sequence = 0;
      for (const { title, anchor, blocks } of sections) {
        const text = blocks.join("\n");
        if (!text) continue;
        const body = text.match(/[\s\S]{1,1700}(?:\s|$)|\S{1,1700}/g) ?? [];
        for (const part of body) {
          records.push({
            id: "bulk:ggg:" + patch + ":" + post + ":" + ++sequence,
            topic: "patches",
            title: "Patch " + patch + " — " + title,
            body: part.trim(),
            source: url + (anchor?.startsWith("#") ? anchor : ""),
            patch,
          });
        }
      }
      assert(sequence > 0, "No patch content: " + patch);
      console.log(patch, sequence, "sections and excerpts");
    }
  } finally {
    await browser.close();
  }
  const temp = output + "." + process.pid + ".tmp";
  try {
    const updated = new Set(records.map(postId));
    const merged = [
      ...prior.filter((entry) => !updated.has(postId(entry))),
      ...records,
    ];
    assert(new Set(merged.map(({ id }) => id)).size === merged.length);
    merged.sort((a, b) => Number(postId(a)) - Number(postId(b)));
    const json = JSON.stringify(merged);
    // On a fresh runner prior may be the published snapshot. The packer
    // still needs its local input even when every article is unchanged.
    await fs.writeFile(temp, json);
    await fs.rename(temp, output);
  } finally {
    await fs.rm(temp, { force: true });
  }
}
