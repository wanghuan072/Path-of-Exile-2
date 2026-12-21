import assert from "node:assert/strict";
import fs from "node:fs";

const read = (path) => JSON.parse(fs.readFileSync(path, "utf8"));
const stage = process.argv.indexOf("--snapshot");
const id = stage === -1 ? read("data/active.json").id : process.argv[stage + 1];
assert(typeof id === "string" && /^[\w-]+$/.test(id));
const snapshot = read("data/releases/" + id + "/catalog.json");
const records = read("data/knowledge.json");
const topics = ["mechanics", "quests", "bosses", "patches"];
const allowedHosts = new Set([
  "www.poe2wiki.net",
  "pathofexile2.com",
  "www.pathofexile.com",
]);
const ids = new Set(snapshot.entries.map((entry) => entry.id));
for (const record of records) {
  assert(/^knowledge:[a-z0-9.-]+$/.test(record.id) && !ids.has(record.id));
  ids.add(record.id);
  assert(topics.includes(record.topic));
  assert(
    record.title.trim() && record.body.trim() && record.body.length <= 3000,
  );
  assert(record.patch === null || /^\d+\.\d+\.\d+[a-z]?$/.test(record.patch));
  assert(
    record.aliases.length && record.aliases.every((alias) => alias.trim()),
  );
  assert(record.sources.length);
  for (const source of record.sources) {
    const url = new URL(source);
    assert(
      url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        allowedHosts.has(url.host),
    );
  }
}
const scoped = `data/releases/${id}/knowledge-import.local.json`;
const bulkFile =
  stage !== -1 || fs.existsSync(scoped)
    ? scoped
    : process.env.AI_KNOWLEDGE_FILE || "data/knowledge-import.local.json";
if (stage !== -1 || process.env.AI_KNOWLEDGE_FILE)
  assert(fs.existsSync(bulkFile), "Configured knowledge batch is missing.");
const bulk = fs.existsSync(bulkFile) ? read(bulkFile) : null;
if (bulk) {
  assert.equal(
    bulk.snapshot,
    id,
    "Reimport the batch for the active snapshot.",
  );
  assert.equal(bulk.schema, 1);
  assert.equal(bulk.localOnly, true);
  const bulkTopics = new Set([...topics, "areas", "classes", "currency"]);
  for (const record of bulk.records) {
    assert(record.id.startsWith("bulk:") && !ids.has(record.id));
    ids.add(record.id);
    assert(bulkTopics.has(record.topic) && record.patch === null);
    assert(record.body.length > 0 && record.body.length <= 3200);
    const url = new URL(record.source);
    assert.equal(url.protocol, "https:");
    if (record.id.startsWith("bulk:wiki:")) {
      assert.equal(url.hostname, "www.poe2wiki.net");
      if (record.revision)
        assert.equal(url.searchParams.get("oldid"), String(record.revision));
      else {
        assert.equal(
          url.searchParams.get("curid"),
          record.id.split(":").at(-1),
        );
        assert.match(record.contentSha256, /^[a-f0-9]{64}$/);
      }
      assert.equal(
        record.license,
        "https://creativecommons.org/licenses/by-nc-sa/3.0/",
      );
    } else {
      assert.equal(url.hostname, "repoe-fork.github.io");
    }
  }
  console.log(
    "Bulk knowledge",
    bulk.generated,
    "(" + bulk.records.length + " records)",
  );
  console.table(
    Object.entries(Object.groupBy(bulk.records, (entry) => entry.topic)).map(
      ([topic, entries]) => ({
        topic,
        wiki: entries.filter((e) => e.license).length,
        export: entries.filter((e) => !e.license).length,
      }),
    ),
  );
}

console.log("Catalog snapshot", id);
console.table(
  Object.entries(Object.groupBy(snapshot.entries, (entry) => entry.kind)).map(
    ([kind, entries]) => ({ kind, records: entries.length }),
  ),
);
console.table(
  topics.map((topic) => {
    const matches = records.filter((record) => record.topic === topic);
    return {
      topic,
      references: matches.length,
      versioned: matches.filter((record) => record.patch !== null).length,
      unmapped: matches.filter((record) => record.patch === null).length,
    };
  }),
);
