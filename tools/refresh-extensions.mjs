import {compileMaterials,writeMaterials} from "./player-materials.mjs";
import fs from "node:fs";
import {auditRelease} from "./release-audit.mjs";
import path from "node:path";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
export function verifyExtensions(root, id) {
  const get = (f) => read(path.join(root, "data", f + ".json"));
  const extras = get("catalog-extra"),
    facts = get("base-facts"),
    uniques = get("unique-details");
  assert.deepEqual(get("player-materials"),compileMaterials(root,id),"Stale crafting material links");
  assert.equal(get("build-spirit").snapshot, id);
  assert.equal(extras.id, id);
  assert.equal(facts.id, id);
  assert.equal(get("game-entries").snapshot, id);
  assert.equal(get("tool-rules").snapshot, id);
  assert(Object.keys(uniques.items).length >= 450);
  assert(Object.keys(facts.facts).length >= 1000);
  assert(Object.values(extras.extra).filter((x) => x.effects).length >= 300);
  assert(Object.keys(extras.art).length >= 20);
  for (const src of Object.values(extras.art))
    assert(fs.statSync(path.join(root, "public", src)).size > 0);
}
export function refreshExtensions(id, activate) {
  assert(/^[a-z0-9-]+$/i.test(id));
  const scratch = fs.mkdtempSync(".local/data-updates/candidate-");
  const at = (f) => path.join(scratch, f);
  const copy = (f) => {
    fs.mkdirSync(path.dirname(at(f)), { recursive: true });
    fs.copyFileSync(f, at(f));
  };
  const previous = new Map();
  try {
    for (const f of [
      "catalog.json",
      "crafting-rules.local.json",
      "knowledge-import.local.json",
    ])
      copy("data/releases/" + id + "/" + f);
    for (const f of ["tree.json", "base_items.min.json", "mods.min.json", "skills.min.json", "skill_gems.min.json"])
      copy("data/raw/" + id + "/" + f);
    copy("data/build-guides.local.json");
    copy("data/unique-details.json");
    copy("data/artwork/entities.json");
    fs.writeFileSync(at("data/active.json"), JSON.stringify({ id }));
    const run = (name, ...args) =>
      execFileSync(
        process.execPath,
        [path.resolve("tools/" + name + ".mjs"), ...args],
        { cwd: scratch, windowsHide: true, timeout: 240000 },
      );
    run("build-spirit");
    run("pack-tools", "repoe");
    run("import-unique-details");
    run("base-facts");
    run("catalog-extra");
    fs.mkdirSync(at("public/images/game"), { recursive: true });
    run("material-images");
    writeMaterials(scratch,id);
    verifyExtensions(scratch, id);
    const report = auditRelease(scratch,id);
    const auditFile = "data/releases/" + id + "/rule-changes.json";
    fs.writeFileSync(at(auditFile), JSON.stringify(report));
    const names = [
      auditFile,
      "data/build-spirit.json",
      "data/game-entries.json",
      "data/tool-rules.json",
      "data/unique-details.json",
      "data/base-facts.json",
      "data/catalog-extra.json",
      "data/player-materials.json",
      "data/artwork/entities.json",
    ];
    for (const dir of ["public/images/game", "public/images/branches"])
      for (const file of fs.readdirSync(at(dir))) names.push(dir + "/" + file);
    for (const file of names) {
      const data = fs.readFileSync(at(file)),
        old = fs.existsSync(file) ? fs.readFileSync(file) : null;
      if (old?.equals(data)) continue;
      previous.set(file, old);
      fs.writeFileSync(file + ".candidate", data);
      fs.renameSync(file + ".candidate", file);
    }
    activate();
  } catch (error) {
    for (const [file, old] of previous) {
      if (old) fs.writeFileSync(file, old);
      else fs.rmSync(file, { force: true });
    }
    throw error;
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}
