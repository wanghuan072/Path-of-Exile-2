import assert from "node:assert/strict";
import fs from "node:fs";

const base = process.env.SITE_URL || "http://localhost:3000";
const sessionCookie = process.env.AI_QA_SESSION_COOKIE;
assert(
  sessionCookie,
  "AI_QA_SESSION_COOKIE must contain a local test account session.",
);
assert(
  ["localhost", "127.0.0.1", "[::1]"].includes(new URL(base).hostname),
  "Run this live QA against a local site.",
);
const { id: snapshot } = JSON.parse(
  fs.readFileSync("data/active.json", "utf8"),
);
const user = (content) => ({ role: "user", content });
async function post(path, input) {
  const response = await fetch(new URL(`/api/${path}`, base), {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: sessionCookie },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(70_000),
    redirect: "error",
  });
  assert.equal(
    response.status,
    200,
    `${path}: expected an enabled local Agent`,
  );
  return response;
}

async function ask(messages) {
  const response = await post("chat", { messages, snapshot });
  const events = (await response.text()).trim().split("\n").map(JSON.parse);
  assert.equal(events.at(-1).type, "done", JSON.stringify(events.at(-1)));
  return {
    answer: events
      .filter(({ type }) => type === "answer")
      .map(({ data }) => data)
      .join(""),
    sources: events
      .filter(({ type }) => type === "source")
      .map(({ data }) => data),
  };
}

const strict = await ask([
  user("只按 0.5.5f 版本回答。"),
  user("那抗性上限是多少？"),
]);
assert.match(strict.answer, /0\.5\.5f/);
assert(!strict.answer.includes("75%"));
assert.equal(strict.sources.length, 0);
const strictRelated = await post("related", {
  patch: "0.5.5f",
  history: [user("只按 0.5.5f 版本回答。")],
  question: "那抗性上限是多少？",
  answer: strict.answer,
});
assert((await strictRelated.json()).questions.length > 0);
console.log("PASS: explicit patch carries over without unmapped evidence");

const gems = await ask([
  user("冰霜射击刷图和打 Boss 分别有哪些确认能装的辅助宝石？"),
]);
assert.match(gems.answer, /兼容性仍未核实/);
assert.match(gems.answer, /Cold Attunement/);
assert(!/Cold Infusion|Primal Armament/.test(gems.answer));
console.log("PASS: exact gem names and unverified compatibility");

const history = [
  user(
    "I play a poison Ranger and prefer to keep my bow setup. Which ascendancy should I look at?",
  ),
  { role: "assistant", content: "Consider Pathfinder for the poison setup." },
];
const latest = user("How does that help with bosses?");
const { answer } = await ask([...history, latest]);
assert.match(answer, /Pathfinder|poison/i);
const response = await post("related", {
  history,
  question: latest.content,
  answer: answer.slice(0, 2200),
});
const { questions } = await response.json();
assert(questions.length >= 1 && questions.length <= 3);
assert(questions.some((question) => /Pathfinder|poison|boss/i.test(question)));
console.log(
  "PASS: live provider answers a contextual follow-up and suggests related questions",
);
