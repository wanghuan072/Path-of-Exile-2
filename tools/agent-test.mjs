// No web server or network. Simulate the OpenAI wire protocol only in this test process.
import { registerHooks } from "node:module";
import assert from "node:assert/strict";
import fs from "node:fs";
import sharp from "sharp";
registerHooks({
  resolve(s, c, next) {
    return next(
      c.parentURL?.includes("/app/") &&
        [
          "./compare",
          "./chat-context",
          "./db",
          "./field-guides",
          "./ai-config",
          "./ai-usage",
          "./prompt-safety",
          "./billing/store",
          "./plan",
          "../postgres",
          "./agent-data",
          "./build-rules",
          "./market-data",
          "./knowledge",
          "./wiki-search",
          "./exchange-data",
          "./player-language",
          "./library-data",
          "./encounter-access",
          "./encounter-loot",
          "./endgame-data",
        ].includes(s)
        ? s + ".ts"
        : s,
      c,
    );
  },
});
const { getAIConfig } = await import("../app/ai-config.ts");
assert.equal(getAIConfig({ AI_PROVIDER: "hunyuan" }).chatEnabled, false);
assert.equal(
  getAIConfig({ AI_PROVIDER: "openai", AI_MODEL: "test", AI_API_KEY: "test" })
    .endpoint,
  "https://api.openai.com/v1/chat/completions",
);
assert.equal(
  getAIConfig({
    AI_PROVIDER: "hunyuan",
    AI_BASE_URL: "https://tokenhub-intl.tencentmaas.com/v1/",
  }).endpoint,
  "https://tokenhub-intl.tencentmaas.com/v1/chat/completions",
);
process.env.BILLING_DB_PATH = ":memory:";
delete process.env.DATABASE_URL;
delete process.env.VERCEL;
process.env.AI_PROVIDER = "hunyuan";
delete process.env.AI_TRUST_CLOUDFLARE_GEO;
delete process.env.AI_TOKENHUB_GLOBAL;
const routing = {
  AI_PROVIDER: "hunyuan",
  AI_MODEL: "hy4-flash",
  AI_API_KEY: "cn-key",
  AI_TRUST_CLOUDFLARE_GEO: "1",
  AI_INTL_API_KEY: "sg-key",
  AI_US_API_KEY: "us-key",
};
const location = (country) => new Headers({ "cf-ipcountry": country });
const endpoints = [
  ["CN", "tokenhub.tencentmaas.com", "cn-key"],
  ["US", "tokenhub-us.tencentcloudmaas.com", "us-key"],
  ["DE", "tokenhub-intl.tencentcloudmaas.com", "sg-key"],
  ["BR", "tokenhub-intl.tencentcloudmaas.com", "sg-key"],
  ["XX", "tokenhub-intl.tencentcloudmaas.com", "sg-key"],
];
for (const [country, host, key] of endpoints) {
  const config = getAIConfig(routing, location(country));
  assert.equal(new URL(config.endpoint).host, host);
  assert.equal(config.key, key);
  assert.equal(config.chatModel, "hy4-flash");
}
assert.equal(
  getAIConfig({ ...routing, AI_US_API_KEY: "" }, location("US")).key,
  "sg-key",
);
assert.equal(
  getAIConfig({ ...routing, AI_INTL_API_KEY: "" }, location("DE")).chatEnabled,
  false,
);
assert.equal(
  getAIConfig({ ...routing, AI_TRUST_CLOUDFLARE_GEO: "0" }, location("DE")).key,
  "cn-key",
);
assert.equal(getAIConfig(routing, new Headers()).key, "sg-key");
const globalRouting = { ...routing, AI_TOKENHUB_GLOBAL: "1" };
for (const headers of [
  location("CN"),
  location("US"),
  location("DE"),
  undefined,
]) {
  const config = getAIConfig(globalRouting, headers);
  assert.equal(
    config.endpoint,
    "https://tokenhub-intl.tencentcloudmaas.com/v1/chat/completions",
  );
  assert.equal(config.key, "sg-key");
  assert.equal(config.chatModel, "hy4-flash");
}
assert.equal(
  getAIConfig({ ...globalRouting, AI_INTL_API_KEY: "" }, location("CN"))
    .chatEnabled,
  false,
);
delete process.env.AI_MODEL;
delete process.env.AI_BASE_URL;
process.env.AI_API_KEY = "test";
process.env.VISION_MODEL = "hy4-flash";
const { WaffoPancake } = await import("@waffo/pancake-ts");
const {generateKeyPairSync,randomUUID} = await import("node:crypto");
process.env.WAFFO_SCAN_MERCHANT_ID="MER_abcdefghijklmnopqrstuv";
process.env.WAFFO_SCAN_PRIVATE_KEY=generateKeyPairSync("rsa",{modulusLength:2048}).privateKey.export({format:"pem",type:"pkcs8"});
const proto=Object.getPrototypeOf(new WaffoPancake({merchantId:process.env.WAFFO_SCAN_MERCHANT_ID,privateKey:process.env.WAFFO_SCAN_PRIVATE_KEY}).contentSafety);
let decision="allow";
let outputRule = () => undefined;
const checked=[];
proto.scanPrompt=async({prompt})=>{
  checked.push(prompt);
  const action = outputRule(prompt) ?? decision;
  return {action,reasonCode:action==="allow"?"allowed":action==="block"?"restricted_content":"review_required",requestId:randomUUID()};
};
const { chat, vision, relatedQuestions } = await import("../app/agent.ts");
const { db } = await import("../app/db.ts");
const { requestedPatch } = await import("../app/knowledge.ts");
const { lookupWiki, selectWikiPassages, wikiSearchTerms } =
  await import("../app/wiki-search.ts");
assert.equal(
  wikiSearchTerms("Energy Shield Recharge"),
  "Energy Shield Recharge",
);
assert.equal(wikiSearchTerms("my-account@example.com"), "");
assert.equal(wikiSearchTerms("https://example.com/secret"), "");
let wikiRequests = 0;
globalThis.fetch = async (url) => {
  wikiRequests++;
  assert.equal(url.hostname, "www.poe2wiki.net");
  if (url.searchParams.has("pageids")) {
    assert.equal(url.searchParams.get("pageids"), "10");
    return Response.json({
      query: {
        pages: [
          {
            pageid: 10,
            lastrevid: 20,
            extract:
              "Test fixture overview.\n== Recharge interruption ==\nAdditional evidence about recharge interruption that appears only within the article.",
          },
        ],
      },
    });
  }
  assert.equal(url.searchParams.get("gsrsearch"), "Energy Shield Recharge");
  return Response.json({
    query: {
      pages: [
        {
          ns: 0,
          pageid: 10,
          lastrevid: 20,
          title: "Energy Shield",
          extract:
            "Test fixture for the Energy Shield recharge and interruption rules.",
        },
      ],
    },
  });
};
const [wikiResult] = await lookupWiki(
  "Energy Shield Recharge",
  new AbortController().signal,
);
assert.equal(wikiResult.name, "Energy Shield");
assert.match(wikiResult.source[0], /oldid=20$/);
assert.equal(wikiResult.patch, "Patch unverified");
await lookupWiki("Energy Shield Recharge", new AbortController().signal);
assert.equal(wikiRequests, 2);
assert.match(wikiResult.body, /Recharge interruption/);
assert.match(
  selectWikiPassages(
    "Intro.\n== Encounter ==\nThe boss swings.\n== Rewards ==\nThe prize is awarded.",
    "奖励",
  ),
  /^Rewards/,
);
const { findCurrencyRate } = await import("../app/exchange-data.ts");
globalThis.fetch = async (url) => {
  const request = new URL(url);
  assert.equal(request.hostname, "poe.ninja");
  assert.equal(request.searchParams.get("league"), "Test League");
  return Response.json({
    core: { primary: "divine", items: [{ id: "divine", name: "Divine Orb" }] },
    items: [{ id: "exalted", name: "Exalted Orb" }],
    lines: [{ id: "exalted", primaryValue: 0.01 }],
  });
};
const tradeSignal = new AbortController().signal;
assert.equal(
  await findCurrencyRate(
    "Divine Orb | Standard",
    "Divine Orb in Hardcore Standard?",
    tradeSignal,
  ),
  undefined,
);
assert.equal(
  await findCurrencyRate(
    "Divine Orb | Standard",
    "Divine Orb in Standard?",
    tradeSignal,
    "Hardcore Standard",
  ),
  undefined,
);
const tradeQuery = "Exalted Orb | Test League";
assert.equal(
  await findCurrencyRate(tradeQuery, "Exalted Orb price?", tradeSignal),
  undefined,
);
const market = await findCurrencyRate(
  tradeQuery,
  "Exalted Orb price in Test League?",
  tradeSignal,
);
assert.match(market.body, /1 Exalted Orb is estimated at 0\.01 Divine Orb/);
assert.match(market.body, /League: Test League/);
assert.equal(requestedPatch("RePoE export 1.0.0.4.3"), undefined);
assert.equal(requestedPatch("Patch v1.0"), "1.0.0");
const repository = db();
const [ranger] = repository.findClasses("游侠升华怎么选？");
assert.equal(ranger.name, "Ranger");
assert.equal(repository.findClasses("女巫升华怎么选？")[0].name, "Witch");
const rangerBranches = repository.ascendancies(ranger);
assert(
  rangerBranches
    .find((branch) => branch.name === "Deadeye")
    .passives.some((entry) => entry.name === "Endless Munitions"),
);
assert(
  rangerBranches
    .find((branch) => branch.name === "Pathfinder")
    .passives.some((entry) => entry.name === "Overwhelming Toxicity"),
);
for (const [question, expected] of [
  ["闪抗的抗性上限怎么看？", "knowledge:resistance"],
  ["Does armour apply to damage over time?", "knowledge:damage-over-time"],
  ["第一章精魂奖励从哪拿？", "knowledge:freythorn-spirit"],
  [
    "How do I finish Reaching Clearfell and claim the reward?",
    "knowledge:clearfell",
  ],
  ["How do I dodge the Bloated Miller shockwave?", "knowledge:miller"],
  ["1.0.0 宝石重塑在哪里做？", "knowledge:1.0-gem-reshaping"],
  ["What did patch 1.0 change about jewel sockets?", "knowledge:1.0-jewels"],
  ["What does Ice Shot do?", "gem:Metadata/Items/Gem/SkillGemIceShot"],
  [
    "冰霜射击刷图和打Boss分别用什么辅助宝石？",
    "gem:Metadata/Items/Gem/SkillGemIceShot",
  ],
]) {
  const top = repository.search(question);
  if (expected.startsWith("gem:")) assert.equal(top[0]?.name, "Ice Shot");
  else assert.equal(top[0]?.id, expected, question);
}
assert.deepEqual(
  repository.search("What did patch 0.9.9 change about jewel sockets?"),
  [],
);
assert.deepEqual(repository.search("What is the 0.5.5f resistance cap?"), []);
assert.deepEqual(repository.search("internet banking"), []);
const wyvernQuestion =
  "What class should I play if I wanna spend all my time in wyvern form?";
const wyvernEvidence = repository.search(wyvernQuestion);
assert(
  wyvernEvidence.some(
    (entry) =>
      entry.kind === "skill-gems" &&
      String(entry.props.Types).includes("Wyvern"),
  ),
);
if (repository.byId.has("bulk:wiki:27546")) {
  assert(wyvernEvidence.some((entry) => entry.id === "bulk:wiki:27546"));
  assert(wyvernEvidence.some((entry) => entry.name === "Talisman"));
}
if (repository.byId.has("bulk:wiki:1412")) {
  for (const [query, title] of [
    ["How do I progress the Sorrow Among Stones quest?", "Sorrow Among Stones"],
    ["Where is The Rust King boss?", "The Rust King"],
  ]) {
    assert(
      repository
        .search(query)
        .some(
          (entry) =>
            entry.name === title &&
            entry.id.startsWith("bulk:wiki:") &&
            entry.source[0].includes("oldid="),
        ),
      query,
    );
  }
}
const { id: snapshot } = JSON.parse(fs.readFileSync("data/active.json"));
const { conversationPatch } = await import("../app/chat-context.ts");
const { findTreePath, readCurrencyHistory } =
  await import("../app/agent-data.ts");
const versionHistory = [
  { role: "user", content: "Only use patch 0.5.5f." },
  { role: "assistant", content: "I will check patch 1.0.0." },
  { role: "user", content: "What is the resistance cap?" },
];
assert.equal(conversationPatch(versionHistory), "0.5.5f");
assert.equal(
  conversationPatch([
    { role: "user", content: "按 0.5.5f 版本看，增加 0.5 秒有用吗？" },
  ]),
  "0.5.5f",
);
assert.equal(
  conversationPatch([...versionHistory, { role: "user", content: "不限版本" }]),
  undefined,
);
const offline = new Request("http://localhost/api/chat");
const strictEvents = (
  await chat({ snapshot, messages: versionHistory }, offline).text()
)
  .trim()
  .split("\n")
  .map(JSON.parse);
assert.match(
  strictEvents.find((event) => event.type === "answer")?.data ?? "",
  /patch 0\.5\.5f/,
);
assert(!strictEvents.some((event) => event.type === "source"));
const compatibility = await chat(
  {
    snapshot,
    messages: [
      {
        role: "user",
        content: "冰霜射击刷图和打Boss分别有哪些确认能装的辅助宝石？",
      },
    ],
  },
  offline,
).text();
assert.match(compatibility, /exported base skill types/);
assert.match(compatibility, /Socket space, attributes, support families/);
assert.match(compatibility, /Cold Attunement/);
assert(!/Cold Infusion|Primal Armament/.test(compatibility));
const skillComparison = await chat(
  {
    snapshot,
    messages: [
      {
        role: "user",
        content: "比较 Ice Shot 和 Lightning Arrow 各有哪些推荐辅助？",
      },
    ],
  },
  offline,
).text();
assert.match(skillComparison, /Ice Shot/);
assert.match(skillComparison, /Lightning Arrow/);
const ambiguousBoss = await chat(
  {
    snapshot,
    messages: [{ role: "user", content: "它到底为什么打不动 Boss？" }],
  },
  offline,
).text();
assert.match(ambiguousBoss, /Which boss are you fighting/);
assert(!ambiguousBoss.includes("Bloated Miller"));
globalThis.fetch = async (_url, options) => {
  const payload = JSON.parse(options.body);
  const facts = JSON.parse(payload.messages.at(-1).content);
  assert(
    facts.supportCatalog.some(
      (entry) =>
        entry.skill === "Ice Shot" &&
        entry.supports.some(
          (support) => support.name === "Chain I" && support.effect,
        ),
    ),
  );
  assert(
    facts.supportCatalog.some((entry) => entry.skill === "Lightning Arrow"),
  );
  return payload.stream
    ? new Response(
        'data: {"choices":[{"delta":{"content":"Skill mechanics and conditional recommendations"}}]}\n\ndata: [DONE]\n\n',
      )
    : Response.json({ choices: [{ message: { role: "assistant" } }] });
};
const composite = await chat(
  {
    snapshot,
    league: null,
    messages: [
      {
        role: "user",
        content:
          "先解释 Ice Shot 和 Lightning Arrow 的机制差异，再分别推荐辅助。",
      },
    ],
  },
  offline,
).text();
assert.match(composite, /Skill mechanics and conditional recommendations/);
const shortSupport = await chat(
  {
    snapshot,
    messages: [
      { role: "user", content: "冰霜射击有哪些辅助？" },
      { role: "assistant", content: "可以先看 Ice Shot 的推荐关联。" },
      { role: "user", content: "那 Chain I 能装吗？" },
    ],
  },
  offline,
).text();
assert.match(shortSupport, /Chain I \(catalog recommendation\)/);
assert(!shortSupport.includes("Chain Mail"));
const mixedVersions = await chat(
  {
    snapshot,
    messages: [
      { role: "user", content: "Compare patch 1.0 and 0.5 on jewel sockets." },
    ],
  },
  offline,
).text();
assert.match(mixedVersions, /1\.0\.0, 0\.5\.0/);
const main = repository.nodes.find(
  (entry) =>
    !entry.branch &&
    entry.edges.some((id) =>
      repository.nodes.some((other) => other.id === id && !other.branch),
    ),
);
const adjacent = main.edges.find((id) =>
  repository.nodes.some((entry) => entry.id === id && !entry.branch),
);
assert.equal(
  findTreePath(
    `${main.id} > ${adjacent}`,
    repository.nodes,
    repository.commit,
  )[0].props.Edges,
  1,
);
assert.deepEqual(
  readCurrencyHistory(
    "Standard | absent-first | absent-second | 1733511600 | 1733515200",
    "Standard",
  ),
  [],
);
const input = {
  messages: [{ role: "user", content: "Ice Shot" }],
  snapshot,
  items: [{ life: 42 }, { life: 38 }],
};
const req = new Request("http://localhost/api/chat");
for (const [id, question, patch, stage] of [
  [
    "page:boss:the-bodach",
    "How do I prepare for The Bodach?",
    undefined,
    undefined,
  ],
  ["page:patch:1.0.0c", "What changed in patch 1.0.0c?", "1.0.0c", undefined],
  [
    "bulk:build:lightning-arrow-deadeye:0",
    "Which upgrade should I make first?",
    undefined,
    "Act 1",
  ],
]) {
  let forwarded = false;
  globalThis.fetch = async (_url, options) => {
    const payload = JSON.parse(options.body);
    const context = JSON.parse(payload.messages.at(-1).content);
    assert.ok(
      context.evidence.some((entry) => entry.id === id),
      id,
    );
    assert.equal(context.stage, stage);
    assert.equal(context.requestedPatch, patch ?? null);
    forwarded = true;
    return payload.stream
      ? new Response(
          'data: {"choices":[{"delta":{"content":"Checked current page context."}}]}\n\ndata: [DONE]\n\n',
        )
      : Response.json({ choices: [{ message: { role: "assistant" } }] });
  };
  const result = chat(
    {
      snapshot,
      context: [id],
      patch,
      stage,
      messages: [{ role: "user", content: question }],
    },
    req,
  );
  assert.equal(result.status, 200, id);
  await result.text();
  assert.ok(forwarded, id);
}
assert.equal(
  chat({ ...input, context: ["page:boss:missing"] }, req).status,
  400,
);

globalThis.fetch = async (_url, options) => {
  const payload = JSON.parse(options.body);
  const evidence = JSON.parse(payload.messages.at(-1).content).evidence;
  const ranger = evidence.find((entry) => entry.name === "Ranger");
  assert(
    ranger.ascendancyDetails
      .find((branch) => branch.name === "Deadeye")
      .passives.some((passive) => passive.name === "Endless Munitions"),
  );
  assert(
    ranger.ascendancyDetails
      .find((branch) => branch.name === "Pathfinder")
      .passives.some((passive) => passive.name === "Enduring Elixirs"),
  );
  return payload.stream
    ? new Response(
        'data: {"choices":[{"delta":{"content":"Pathfinder for poison."}}]}\n\ndata: [DONE]\n\n',
      )
    : Response.json({ choices: [{ message: { role: "assistant" } }] });
};
for (const followUp of [
  [],
  [
    { role: "assistant", content: "Which skill or goal?" },
    { role: "user", content: "I use poison and want to sustain my flasks." },
  ],
]) {
  const result = await chat(
    {
      snapshot,
      messages: [
        { role: "user", content: "Which Ranger ascendancy fits my playstyle?" },
        ...followUp,
      ],
    },
    req,
  ).text();
  assert.match(result, /Endless Munitions/);
  assert.match(result, /Pathfinder for poison/);
  if (followUp.length) assert.match(result, /Enduring Elixirs/);
}
const currentNotes = repository.references.filter((e) =>
  e.id.startsWith("bulk:ggg:"),
);
const latest = currentNotes
  .map((e) => e.patch)
  .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
  .at(-1);
for (const query of [
  "What changed in the latest patch?",
  "最新补丁改动是什么？",
]) {
  const results = repository.search(query);
  assert(
    results.length &&
      results.every((x) => x.patch === latest && x.id.startsWith("bulk:ggg:")),
  );
}
assert.equal(
  conversationPatch(
    [{ role: "user", content: "What about the latest patch?" }],
    "1.0.0",
  ),
  undefined,
);
assert(
  repository
    .search("What changed in 1.0.0c Hotfix 5?")[0]
    ?.name.endsWith("Hotfix 5"),
);
assert.deepEqual(repository.search("What changed in 1.0.0c Hotfix 999?"), []);
const newestFix = currentNotes
  .filter((e) => /hotfix/i.test(e.name))
  .sort(
    (a, b) =>
      b.patch.localeCompare(a.patch, "en", { numeric: true }) ||
      Number(b.id.split(":")[3]) - Number(a.id.split(":")[3]),
  )[0];
assert.equal(
  repository.search("What did the latest hotfix change?")[0].name,
  newestFix.name,
);
const access = repository.search("Which bosses need keys or fragments?")[0];
assert.match(access.body, /The Arbiter of Ash.*Crisis Fragments/);
assert.match(access.body, /Atziri.*Royal Access Chamber/);
assert.equal(
  repository.search("How do I reach The Arbiter of Ash?")[0].props.Requirement,
  "Crisis Fragments",
);
const ringQuestion =
  "Which ring should I use for a Lightning Arrow Deadeye to increase damage?";
let seenRing;
const completeAnswer =
  'data: {"choices":[{"delta":{"content":"Simulated model reply."}}]}\n\ndata: [DONE]\n\n';
globalThis.fetch = async (_url, options) => {
  const payload = JSON.parse(options.body);
  if (!payload.stream)
    return Response.json({ choices: [{ message: { role: "assistant" } }] });
  seenRing = JSON.parse(payload.messages.at(-1).content);
  return new Response(completeAnswer);
};
const ringInput = {
  snapshot,
  messages: [{ role: "user", content: ringQuestion }],
};
assert.match(await chat(ringInput, req).text(), /Simulated model reply/);
assert.equal(seenRing.question, ringQuestion);
await chat(
  {
    ...ringInput,
    items: [
      { "Lightning Resistance%": 8, "Maximum Life": 42 },
      { "Lightning Resistance%": 26, "Maximum Life": 38 },
    ],
  },
  req,
).text();
assert.deepEqual(
  seenRing.calculation.map((x) => x.delta).sort((a, b) => a - b),
  [-4, 18],
);
for (const [wire, expected] of [
  [completeAnswer, 0],
  [completeAnswer.split("data: [DONE]")[0], 1],
  ["data: [DONE]\n\n", 1],
  [completeAnswer.replace('"delta":', '"finish_reason":"length","delta":'), 1],
]) {
  let releases = 0;
  globalThis.fetch = async (_url, options) =>
    JSON.parse(options.body).stream
      ? new Response(wire)
      : Response.json({ choices: [{ message: { role: "assistant" } }] });
  await chat(input, req, async () => {
    releases++;
  }).text();
  assert.equal(releases, expected);
}
for (const verdict of ["review","block","invalid"]) {
  decision=verdict;
  let refunds=0,calls=0;
  globalThis.fetch=async()=>{calls++;throw Error("Unexpected outbound call");};
  const denied = await chat(input,req,async()=>{refunds++;}).text();
  assert.match(denied,/"type":"error"/);
  assert.doesNotMatch(denied,/"type":"answer"/);
  assert.equal(refunds,1);
  assert.equal(calls,0);
  assert(checked.at(-1).includes(input.messages.at(-1).content));
}
decision="allow";
// Split the marker across SSE chunks. No prefix can reach the player on rejection.
const chunks = ["Private draft", " marker"];
const wireOutput = chunks.map(content =>
  "data: " + JSON.stringify({choices:[{delta:{content}}]}) + "\n\n"
).join("") + "data: [DONE]\n\n";
for (const verdict of ["block", "review", "invalid", "timeout", "allow"]) {
  outputRule = text => {
    if (text !== chunks.join("")) return;
    if (verdict === "timeout") throw new Error("Simulated scanner timeout");
    return verdict;
  };
  let refunds = 0;
  globalThis.fetch = async (_, options) => JSON.parse(options.body).stream
    ? new Response(wireOutput)
    : Response.json({choices:[{message:{role:"assistant"}}]});
  const result = await chat(input, req, async () => { refunds++; }).text();
  assert.equal(checked.at(-1), chunks.join(""));
  assert.equal(refunds, verdict === "allow" ? 0 : 1);
  if (verdict === "allow") {
    assert.match(result, /Private draft marker/);
    assert.equal(result.match(/"type":"answer"/g).length, 1);
  } else {
    assert.doesNotMatch(result, /Private draft|marker|"type":"answer"|"type":"done"/);
    assert.match(result, /"type":"error"/);
  }
}
outputRule = () => undefined;
const {checkOutput} = await import("../app/prompt-safety.ts");
await assert.rejects(checkOutput("chat", "Please paste your password", req.signal), {status:403});
await assert.rejects(checkOutput("chat", "a".repeat(10001), req.signal), {status:422});
console.log("PASS: output safety blocks partial replies and restores free attempts");
let restored = 0;
globalThis.fetch = async () => new Response(null, { status: 503 });
const degradedTurn = await chat(input, req, async () => {
  restored++;
}).text();
assert.match(degradedTurn, /"type":"degraded"/);
assert.equal(restored, 1);
let quotaCalls = 0;
globalThis.fetch = async () => {
  quotaCalls++;
  return Response.json({ error: { code: "401008" } }, { status: 402 });
};
const quotaResponse = await chat(input, req, async () => { restored++; }).text();
assert.match(quotaResponse, /temporarily offline/);
assert.doesNotMatch(quotaResponse, /Unmapped export|401008|"type":"answer"/);
assert.equal(restored, 2);
assert.equal(quotaCalls, 1);
assert.match(quotaResponse, /didn’t use a free question/);
const {chatHealth} = await import("../app/billing/store.ts");
assert.equal((await chatHealth("hy4-flash")).reason,"quota");
globalThis.fetch = async () => Response.json({error:{code:"401008"}});
assert.match(await chat(input,req,async()=>{restored++}).text(), /temporarily offline/);
assert.equal(restored,3);
// Keep a chat in flight while two independent follow-ups are being generated.
let unlock;
const gate = new Promise((resolve) => {
  unlock = resolve;
});
let concurrent = 0;
globalThis.fetch = async (_url, options) => {
  const payload = JSON.parse(options.body);
  if (payload.messages[0].content.startsWith("Suggest up to three")) {
    concurrent++;
    await gate;
    return Response.json({
      choices: [{ message: { content: '["Which supports suit Ice Shot?"]' } }],
    });
  }
  await gate;
  return payload.stream
    ? new Response(completeAnswer)
    : Response.json({ choices: [{ message: { role: "assistant" } }] });
};
const pending = chat(input, req).text();
const following = Array.from({ length: 2 }, () =>
  relatedQuestions({ question: "Ice Shot", answer: "Test answer" }, req),
);
await new Promise((r) => setTimeout(r, 30));
unlock();
assert.equal(concurrent, 2);
await pending;
assert.deepEqual(
  (await Promise.all(following)).map((x) => x.status),
  [200, 200],
);
const relatedHistory = [
  { role: "user", content: "Which supports work with Ice Shot?" },
  { role: "assistant", content: "Let's focus on Ice Shot for clearing packs." },
];
let count = 0;
globalThis.fetch = async (url, opt) => {
  assert.equal(url, "https://tokenhub.tencentmaas.com/v1/chat/completions");
  assert.equal(opt.headers.Authorization, "Bearer test");
  const data = JSON.parse(opt.body);
  assert.equal(data.model, "hy4-flash");
  if (data.messages[0].content.startsWith("Suggest up to three")) {
    assert.match(data.messages[0].content, /every question in English/);
    assert.deepEqual(JSON.parse(data.messages[1].content), {
      history: relatedHistory,
      question: "Ice Shot",
      answer: "test token",
    });
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify([
              "How do I scale Ice Shot damage?",
              "Which supports work with Ice Shot?",
              "How do I scale Ice Shot damage?",
              "冰霜射击如何提高伤害?",
            ]),
          },
        },
      ],
    });
  }
  count++;
  if (count === 1)
    return Response.json({
      choices: [
        {
          message: {
            role: "assistant",
            reasoning_content: "tool planning test",
            tool_calls: ["getSkillGem", "compareItems"].map((name, i) => ({
              type: "function",
              id: String(i),
              function: {
                name,
                arguments: JSON.stringify({ query: "Ice Shot" }),
              },
            })),
          },
        },
      ],
    });
  if (!data.stream) {
    const tools = data.messages
      .filter((x) => x.role === "tool")
      .map((x) => JSON.parse(x.content));
    assert.equal(
      data.messages.find((x) => x.tool_calls).reasoning_content,
      "tool planning test",
    );
    assert.equal(tools[0].data[0].name, "Ice Shot");
    assert.equal(tools[1].data[0].delta, -4);
    return Response.json({ choices: [{ message: { role: "assistant" } }] });
  }
  assert(!data.messages.some((message) => message.role === "tool"));
  assert(
    data.messages.some(
      (message) =>
        message.role === "system" &&
        message.content.includes("Always answer in English"),
    ),
  );
  const evidence = JSON.parse(data.messages.at(-1).content);
  assert(evidence.evidence.some((entry) => entry.name === "Ice Shot"));
  assert.equal(evidence.calculation[0].delta, -4);
  return new Response(
    "data: " +
      JSON.stringify({ choices: [{ delta: { content: "test token" } }] }) +
      "\n\ndata: [DONE]\n\n",
  );
};
const events = (await chat(input, req).text())
  .trim()
  .split("\n")
  .map((x) => JSON.parse(x));
assert.equal(count, 3);
assert.equal(events.at(-1).type, "done");
assert(events.some((x) => x.type === "source" && x.data.label === "Ice Shot"));
assert(events.some((x) => x.type === "answer"));
const related = await relatedQuestions(
  { history: relatedHistory, question: "Ice Shot", answer: "test token" },
  req,
);
assert.equal(related.status, 200);
assert.deepEqual((await related.json()).questions, [
  "How do I scale Ice Shot damage?",
]);
assert.equal(checked.at(-1), "How do I scale Ice Shot damage?");
outputRule = text => text === "How do I scale Ice Shot damage?" ? "block" : undefined;
const blockedRelated = await relatedQuestions({history: relatedHistory, question:"Ice Shot", answer:"test token"}, req);
assert.equal(blockedRelated.status, 403);
assert.doesNotMatch(await blockedRelated.text(), /scale Ice Shot/);
outputRule = () => undefined;
const shortFollowUp = "What about that one?";
let rewroteFollowUp = false;
globalThis.fetch = async (_url, options) => {
  const payload = JSON.parse(options.body);
  const content = JSON.parse(payload.messages.at(-1).content);
  if (payload.messages[0].content.startsWith("Extract one focused")) {
    assert.deepEqual(content, {
      history: relatedHistory,
      question: shortFollowUp,
    });
    rewroteFollowUp = true;
    return Response.json({
      choices: [{ message: { content: '["Ice Shot"]' } }],
    });
  }
  assert(content.evidence.some((item) => item.name === "Ice Shot"));
  assert(
    payload.messages.some(
      (message) =>
        message.role === "assistant" &&
        message.content === relatedHistory[1].content,
    ),
  );
  return payload.stream
    ? new Response(
        'data: {"choices":[{"delta":{"content":"For Ice Shot…"}}]}\n\ndata: [DONE]\n\n',
      )
    : Response.json({ choices: [{ message: { role: "assistant" } }] });
};
assert.match(
  await chat(
    {
      snapshot,
      messages: [...relatedHistory, { role: "user", content: shortFollowUp }],
    },
    req,
  ).text(),
  /For Ice Shot/,
);
assert(rewroteFollowUp);
globalThis.fetch = async () => new Response(null, { status: 429 });
assert.equal(
  (await relatedQuestions({ question: "Ice Shot", answer: "test token" }, req))
    .status,
  503,
);
for (const content of ["Answer from the tool-enabled response", ""]) {
  globalThis.fetch = async (_url, options) =>
    JSON.parse(options.body).stream
      ? new Response("data: [DONE]\n\n")
      : Response.json({
          choices: [{ message: { role: "assistant", content } }],
        });
  const result = (await chat(input, req).text())
    .trim()
    .split("\n")
    .map(JSON.parse);
  assert.equal(result.at(-1).type, "done");
  const answer = result.find((event) => event.type === "answer")?.data;
  if (content) assert.equal(answer, content);
  else assert.match(answer, /check these game details/);
}
globalThis.fetch = async (_url, options) =>
  JSON.parse(options.body).stream
    ? new Response(
        "data: " +
          JSON.stringify({
            choices: [{ delta: { content: "未经验证的中文回答" } }],
          }) +
          "\n\ndata: [DONE]\n\n",
      )
    : Response.json({ choices: [{ message: { role: "assistant" } }] });
const wrongLanguage = await chat(input, req).text();
assert.doesNotMatch(wrongLanguage, /\p{Unified_Ideograph}/u);
assert.match(wrongLanguage, /check these game details/);
globalThis.fetch = async (_url, options) => {
  const payload = JSON.parse(options.body);
  if (payload.stream) {
    assert(!payload.messages.some((message) => message.role === "tool"));
    const evidence = JSON.parse(payload.messages.at(-1).content).evidence;
    assert.equal(
      evidence.filter((entry) => entry.name === "Ice Shot").length,
      1,
    );
    return new Response(
      'data: {"choices":[{"delta":{"content":"Answer after tool limit"}}]}\n\ndata: [DONE]\n\n',
    );
  }
  return Response.json({
    choices: [
      {
        message: {
          role: "assistant",
          tool_calls: [
            "Ice Shot",
            "Ice Shot",
            "Ranger",
            "Witch",
            "Warrior",
            "Bow",
            "Helmet",
          ].map((query, index) => ({
            id: String(index),
            function: {
              name: "searchKnowledge",
              arguments: JSON.stringify({ query }),
            },
          })),
        },
      },
    ],
  });
};
assert.match(await chat(input, req).text(), /Answer after tool limit/);
globalThis.fetch = async () => new Response(null, { status: 429 });
const degraded = await chat(input, req).text();
assert.match(degraded, /check these game details/);
assert.match(degraded, /"type":"degraded"/);
assert.match(
  await chat(
    { snapshot, messages: [{ role: "user", content: "zzzxxxxyyy" }] },
    req,
  ).text(),
  /rate limit/,
);
globalThis.fetch = async (url, options) => {
  assert.equal(url, "https://tokenhub.tencentmaas.com/v1/chat/completions");
  const body = JSON.parse(options.body);
  assert.equal(body.model, "hy4-flash");
  assert.match(
    body.messages[0].content[1].image_url.url,
    /^data:image\/png;base64,/,
  );
  return Response.json({ choices: [{ message: { content: "Life = 38" } }] });
};
const png = await sharp({
  create: { width: 128, height: 128, channels: 3, background: "white" },
})
  .png()
  .toBuffer();
const imageForm = new FormData();
imageForm.set("image", new File([png], "item.png", { type: "image/png" }));
assert.deepEqual(
  await (
    await vision(new Request(req.url, { method: "POST", body: imageForm }))
  ).json(),
  { text: "Life = 38" },
);
assert.equal(checked.at(-1), "Life = 38");
outputRule = text => text === "Life = 38" ? "review" : undefined;
const heldStats = await vision(new Request(req.url, {method:"POST", body:imageForm}));
assert.equal(heldStats.status, 422);
assert.doesNotMatch(await heldStats.text(), /Life = 38/);
outputRule = () => undefined;
const form = new FormData();
form.set("image", new File(["not an image"], "bad.png", { type: "image/png" }));
assert.equal(
  (await vision(new Request(req.url, { method: "POST", body: form }))).status,
  422,
);

Object.assign(process.env, routing, { AI_WIKI_ENABLED: "0" });
for (const [country, host, key, globalMode] of [
  ...endpoints,
  ["CN", "tokenhub-intl.tencentcloudmaas.com", "sg-key", "1"],
  ["US", "tokenhub-intl.tencentcloudmaas.com", "sg-key", "1"],
]) {
  process.env.AI_TOKENHUB_GLOBAL = globalMode || "0";
  let calls = 0;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, `https://${host}/v1/chat/completions`);
    assert.equal(options.headers.Authorization, `Bearer ${key}`);
    const body = JSON.parse(options.body);
    assert.equal(body.model, "hy4-flash");
    calls++;
    if (body.stream)
      return new Response(
        'data: {"choices":[{"delta":{"content":"Routing test answer"}}]}\n\ndata: [DONE]\n\n',
      );
    if (typeof body.messages[0].content !== "string")
      return Response.json({
        choices: [{ message: { content: "Life = 38" } }],
      });
    if (body.messages[0].content.startsWith("Suggest up to three"))
      return Response.json({
        choices: [
          { message: { content: '["How do I scale Ice Shot damage?"]' } },
        ],
      });
    return Response.json({ choices: [{ message: { role: "assistant" } }] });
  };
  const geoRequest = new Request(req.url, {
    method: "POST",
    headers: location(country),
  });
  assert.match(await chat(input, geoRequest).text(), /Routing test answer/);
  const suggestions = await relatedQuestions(
    { question: "Ice Shot", answer: "Routing test answer" },
    geoRequest,
  );
  assert.equal(suggestions.status, 200);
  const image = new FormData();
  image.set("image", new File([png], "item.png", { type: "image/png" }));
  const read = await vision(
    new Request(req.url, {
      method: "POST",
      headers: location(country),
      body: image,
    }),
  );
  assert.deepEqual(await read.json(), { text: "Life = 38" });
  assert(calls >= 3);
}
console.log(
  "PASS: regional hostname, API key and Hy4 flash verified for chat, related questions and vision",
);
console.log(
  "PASS: TokenHub config, tool round trip, SSE, citations, rate limit and image input with simulated provider responses",
);
