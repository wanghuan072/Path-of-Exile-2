// Read-only. No server, model calls, network or credentials needed.
import { registerHooks } from "node:module";
import assert from "node:assert/strict";
registerHooks({
  resolve(s, c, next) {
    return next(
      c.parentURL?.includes("/app/") && s.startsWith(".") && !/\.\w+$/.test(s)
        ? s + ".ts"
        : s,
      c,
    );
  },
});
const { db } = await import("../app/db.ts");
const { library, libraryContext, campaignEncounters, buildGuideIdentity } =
  await import("../app/library-data.ts");
const {
  entryQuestions,
  buildQuestions,
  campaignQuestions,
  classQuestions,
  pageQuestions,
} = await import("../app/chat-starters.ts");
const catalog = db(),
  data = library();
let checked = 0;
function verify(id, starters) {
  assert.ok(
    id && id.length <= 300 && (catalog.byId.get(id) ?? libraryContext(id)),
    "Missing AI context: " + id,
  );
  if (starters) {
    assert.equal(new Set(starters.questions).size, 4, id);
    for (const text of starters.questions)
      assert.ok(
        text.endsWith("?") &&
          !/\b(?:null|undefined)\b|\[object Object\]/.test(text),
        text,
      );
  }
  checked++;
}
const campaign = campaignEncounters()?.items;
assert.ok(campaign?.length && data.bosses.length && data.guides.length);
for (const r of campaign) {
  const id = "campaign:" + r.act + ":" + r.name;
  verify(id, entryQuestions(r.name, "bosses", "campaign"));
  assert.equal(libraryContext(id)?.props.Area, r.location);
}
assert.equal(libraryContext("campaign:0:invalid"), undefined);
for (const b of data.bosses) {
  verify(b.id, entryQuestions(b.name, "bosses", "endgame"));
  verify("page:boss:" + b.slug);
}
for (const act of [1, 2, 3, 4, 5, 6, undefined])
  verify("page:campaign:" + (act ?? "rewards"), campaignQuestions(act));
for (const guide of data.guides)
  guide.stages.forEach((s, i) => {
    verify(
      "bulk:build:" + guide.source.split("/").at(-1) + ":" + i,
      buildQuestions(guide.title, s.stage, s.skills, guide.stages[i - 1]),
    );
  });
for (const e of catalog.list("classes"))
  verify(
    e.id,
    classQuestions(
      e,
      data.guides.filter((g) => buildGuideIdentity(g).cls?.id === e.id),
    ),
  );
for (const kind of [
  "items",
  "currency",
  "skill-gems",
  "support-gems",
  "modifiers",
  "passives",
  "builds",
]) {
  for (const e of catalog.list(kind))
    verify(
      e.id,
      ["passives", "builds"].includes(kind)
        ? undefined
        : entryQuestions(e.name, e.kind, e.type),
    );
}
for (const path of [
  "/campaign",
  "/guides",
  "/updates",
  "/skill-tree",
  "/tools",
  "/market",
  "/database/items",
  "/database/currency",
])
  assert.equal(pageQuestions(path).questions.length, 4, path);
console.log(
  "AI context checks passed:",
  checked,
  "including",
  campaign.length,
  "campaign encounters and",
  data.bosses.length,
  "endgame encounters",
);
