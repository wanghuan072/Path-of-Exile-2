import fs from "node:fs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import os from "node:os";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "exile-schema-"));
const script = path.resolve("tools/data.mjs");
const active = JSON.parse(fs.readFileSync("data/active.json"));
const source = path.resolve("data/raw", active.id);
const input = dir + "/source";
fs.mkdirSync(input);
fs.copyFileSync(source + "/directory.html", input + "/directory.html");
fs.copyFileSync(source + "/index.json", input + "/index.json");
const cases = ["<html>Access denied</html>", "[]", '[{"metadata_id":"x"}]'];
for (const [i, raw] of cases.entries()) {
  fs.writeFileSync(input + "/characters.json", raw);
  const result = spawnSync(
    process.execPath,
    [script, "fetch", "invalid" + i, input],
    { cwd: dir, encoding: "utf8" },
  );
  assert.notEqual(result.status, 0);
  assert(!fs.existsSync(dir + "/data/active.json"));
}
const manifest = JSON.parse(fs.readFileSync(source + "/manifest.json"));
for (const key of Object.keys(manifest.files)) {
  const f =
    key +
    (["index", "characters", "tree"].includes(key) ? "" : ".min") +
    ".json";
  fs.copyFileSync(source + "/" + f, input + "/" + f);
}
function run(task, id, ok) {
  const result = spawnSync(
    process.execPath,
    [script, task, id, ...(task === "fetch" ? [input] : [])],
    { cwd: dir, encoding: "utf8" },
  );
  assert.equal(result.status === 0, ok, result.stderr.slice(0, 300));
}
fs.writeFileSync(
  input + "/manifest.json",
  JSON.stringify({ ...manifest, commit: "invalid" }),
);
run("fetch", "wrong-tree", false);
fs.writeFileSync(input + "/manifest.json", JSON.stringify(manifest));
const rows = JSON.parse(fs.readFileSync(input + "/characters.json"));
for (const row of rows) {
  row.renamed = row.metadata_id;
  delete row.metadata_id;
}
fs.writeFileSync(input + "/characters.json", JSON.stringify(rows));
run("fetch", "drift", true);
run("normalize", "drift", false);
assert(!fs.existsSync(dir + "/data/active.json"));
assert.deepEqual(JSON.parse(fs.readFileSync("data/active.json")), active);
for (const entry of fs.readdirSync(dir, {
  recursive: true,
  withFileTypes: true,
})) {
  if (entry.isFile()) fs.unlinkSync(path.join(entry.parentPath, entry.name));
}
console.log(
  "PASS: invalid JSON, empty input, interrupted import, wrong commit, schema drift. Existing release unchanged.",
);
