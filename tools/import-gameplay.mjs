import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import { chromium } from "playwright";

import {reviewQuests,validateContent} from "./content-review.mjs";
const output = "data/gameplay-import.local.json";
const questUrl = "https://poe2db.tw/us/Quest";
const leagueUrl = "https://poe2db.tw/us/Conquerors_of_Wraeclast_league";
const bossUrl = "https://www.pathofexile2guide.com/pinnacle-bosses/";
const observed = new Date().toISOString();
const records = new Map();
try {
  for (const record of JSON.parse(await fs.readFile(output, "utf8")))
    records.set(record.id, record);
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

function record(category, topic, title, body, source, key = title) {
  const id = createHash("sha256").update(key).digest("hex").slice(0, 20);
  return {
    id: "bulk:gameplay:" + category + ":" + id,
    topic,
    title,
    body,
    source,
    observed,
    patch: null,
  };
}

function replace(category, previous, minimum) {
  const unique = new Map(previous.map((entry) => [entry.id, entry]));
  assert(unique.size >= minimum, "Incomplete source for " + category);
  for (const id of records.keys()) {
    if (id.startsWith("bulk:gameplay:" + category + ":")) records.delete(id);
  }
  for (const [id, entry] of unique) records.set(id, entry);
  console.log(category, unique.size);
}

const browser = await chromium
  .launch()
  .catch(() => chromium.launch({ channel: "chrome" }));
let failures = 0;
try {
  const page = await browser.newPage();
  async function collect(url, read) {
    try {
      await page.goto(url, { timeout: 25_000, waitUntil: "domcontentloaded" });
      assert.equal(new URL(page.url()).origin, new URL(url).origin);
      await read();
    } catch (error) {
      failures++;
      console.error(url, error.message);
    }
  }

  await collect(questUrl, async () => {
    const { quests, bonuses, acts } = await page.evaluate(() => ({
      quests: [...document.querySelectorAll("#Quest .col .flex-grow-1")].map(
        (card) => ({
          title: card.querySelector("a.Quest")?.textContent.trim(),
          properties: [...card.querySelectorAll(":scope > .property")]
            .map((node) => node.textContent.trim())
            .filter(Boolean),
          objective: card
            .querySelector(":scope > .implicitMod")
            ?.textContent.trim(),
        }),
      ),
      bonuses: [
        ...document.querySelectorAll("#QuestChoicePassive .col .flex-grow-1"),
      ].map((card) => ({
        title: card.querySelector("a.PassiveSkills")?.textContent.trim(),
        stats: [...card.querySelectorAll(".implicitMod")].map((node) =>
          node.textContent.trim(),
        ),
        objective: card
          .querySelector(":scope > .text-secondary")
          ?.textContent.trim(),
      })),
      acts: [
        ...document.querySelectorAll(
          "#markContent h2,#markContent h3,#markContent h4,#markContent h5",
        ),
      ]
        .filter((heading) => /^Act [1-6]$/.test(heading.textContent.trim()))
        .map((heading) => {
          let table = heading.nextElementSibling;
          while (
            table &&
            table.tagName !== "TABLE" &&
            !/^H[1-6]$/.test(table.tagName)
          )
            table = table.nextElementSibling;
          return {
            act: heading.textContent.trim(),
            rows:
              table?.tagName === "TABLE"
                ? [...table.rows]
                    .slice(1)
                    .map((row) =>
                      [...row.cells].map((cell) =>
                        cell.textContent.trim().replace(/\s+/g, " "),
                      ),
                    )
                : [],
          };
        }),
    }));
    const published = (name) =>
      name && !/\b(DNT|unused|test|placeholder)\b/i.test(name);
    const campaign = quests
      .filter(
        ({ title, properties }) =>
          published(title) &&
          properties.some((part) => /^Act [1-6]$/.test(part)),
      )
      .map(({ title, properties, objective }) =>
        record(
          "quest",
          "quests",
          title,
          properties.join(" · ") +
            (objective ? "\nRecorded objective: " + objective : ""),
          questUrl + "#Quest",
          title + ":" + properties.join("|"),
        ),
      );
    const rewards = bonuses
      .filter(
        ({ title, stats, objective }) =>
          published(title) && stats.length && objective,
      )
      .map(({ title, stats, objective }) =>
        record(
          "reward",
          "quests",
          "Permanent reward — " + title,
          "Listed permanent bonus or choice: " +
            stats.join("; ") +
            ". Unlock: " +
            objective +
            ". Treat alternatives as choices when they share an unlock.",
          questUrl + "#QuestChoicePassive",
          [title, objective, ...stats].join("|"),
        ),
      );
    for (const { act, rows } of acts) {
      for (const [zone, action, reward] of rows) {
        if (
          !zone ||
          !action ||
          !reward ||
          !/passive skill points?|\bspirit\b|maximum life|resistance|maximum mana|charm slots?|tattoo|permanent/i.test(
            reward,
          )
        )
          continue;
        rewards.push(
          record(
            "reward",
            "quests",
            act + " permanent reward — " + zone,
            "Location: " +
              zone +
              ". Objective: " +
              action +
              ". Reward listed: " +
              reward +
              ".",
            questUrl + "#markContent",
            [act, zone, action].join("|"),
          ),
        );
      }
    }
    replace("quest", campaign, 30);
    replace("reward", rewards, 20);
  });

  await collect(bossUrl, async () => {
    const rows = await page
      .locator("main table")
      .first()
      .evaluate((table) => {
        const headings = [...table.rows[0].cells].map((cell) =>
          cell.textContent.trim(),
        );
        if (
          headings.join("|") !==
          "Boss|What opens the fight|Named uniques and keys"
        )
          return [];
        return [...table.rows]
          .slice(1)
          .map((row) =>
            [...row.cells].map((cell) =>
              cell.textContent.trim().replace(/\s+/g, " "),
            ),
          );
      });
    replace(
      "drops",
      rows
        .filter(([name, , loot]) => name && loot)
        .map(([name, , loot]) =>
          record(
            "drops",
            "bosses",
            name + " — pinnacle encounter drops",
            "Named drops or keys listed for the 1.0 release encounter: " +
              loot +
              ". Community compilation citing Maxroll. For tiers, prerequisites and guaranteed drops, consult the source. Drop odds are not established by this list.",
            bossUrl + "#every-pinnacle-at-a-glance",
          ),
        ),
      10,
    );
  });

  await collect(leagueUrl, async () => {
    const groups = await page.evaluate(() =>
      ["QuestQuest", "Troops", "Buildings", "Missionss"].map((group) => [
        group,
        [...document.querySelectorAll("#" + group + " .col .flex-grow-1")].map(
          (card) => ({
            name:
              card.querySelector("a.Quest")?.textContent.trim() ??
              [...card.childNodes]
                .find(
                  (node) =>
                    node.nodeType === Node.TEXT_NODE && node.textContent.trim(),
                )
                ?.textContent.trim(),
            facts: [...card.children]
              .filter(
                (node) =>
                  node.matches(".property,.implicitMod,.explicitMod") ||
                  node.querySelector(":scope > .text-secondary") ||
                  node.querySelector(".itemQuantity"),
              )
              .map((node) => node.textContent.trim().replace(/\s+/g, " "))
              .filter(Boolean),
          }),
        ),
      ]),
    );
    const label = {
      QuestQuest: "League quest",
      Troops: "Troop",
      Buildings: "Building",
      Missionss: "Mission",
    };
    for (const [group, entries] of groups) {
      const category = "league-" + group.toLowerCase();
      replace(
        category,
        entries
          .filter(
            ({ name, facts }) =>
              name &&
              !/\b(DNT|unused|test|placeholder)\b/i.test(name) &&
              facts.length,
          )
          .map(({ name, facts }) =>
            record(
              category,
              group === "QuestQuest" ? "quests" : "mechanics",
              name + " — " + label[group],
              "Conquerors of Wraeclast league. " +
                label[group] +
                ": " +
                name +
                ". Listed data: " +
                facts.join(" · "),
              leagueUrl + "#" + group,
              name + "|" + facts.join("|"),
            ),
          ),
        8,
      );
    }
  });
} finally {
  await browser.close();
}

assert(records.size, "No gameplay records to write.");
const reviewed=reviewQuests([...records.values()]);
validateContent({records:reviewed});
const temporary = output + "." + process.pid + ".tmp";
try {
  await fs.writeFile(temporary, JSON.stringify(reviewed));
  await fs.rename(temporary, output);
} finally {
  await fs.rm(temporary, { force: true });
}
if (failures) process.exitCode = 1;
