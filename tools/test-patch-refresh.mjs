// Replay an unchanged feed on a fresh runner. No browser or network required.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const heading = "1.0.0c Hotfix 5";
const body = "Fixed an issue where the encounter could remain active after the boss was defeated.";
const source = "https://pathofexile2.com/en/community/post/15409";
const published = JSON.stringify([{
  id: "bulk:ggg:1.0.0c:15409:1",
  topic: "patches",
  title: "Patch 1.0.0c — " + heading,
  body, source, patch: "1.0.0c",
}]);
const page = {
  async goto(url) {
    assert.ok([source, "https://pathofexile2.com/en/community/patch-notes/top"].includes(url));
    this.current = url;
    return { ok: () => true };
  },
  url() { return this.current; },
  locator() { return this; },
  filter() { return this; },
  first() { return this; },
  async waitFor() {},
  async evaluateAll() { return [[source, heading]]; },
  async evaluate() {
    assert.equal(this.current, source);
    return [{ title: heading, blocks: [body] }];
  },
};
const original = process.cwd();
const launch = chromium.launch;
const dir = await mkdtemp(join(tmpdir(), "poe-patch-refresh-"));
try {
  process.chdir(dir);
  await mkdir("data");
  await writeFile("data/game-patches.json", published);
  chromium.launch = async () => ({ newPage: async () => page, close: async () => {} });
  process.argv.push("--incremental");
  await import("./import-patches.mjs");
  assert.equal(await readFile("data/patch-notes.local.json", "utf8"), published);
  const packer = fileURLToPath(new URL("./pack-tools.mjs", import.meta.url));
  execFileSync(process.execPath, [packer, "official-patches"]);
  assert.equal(await readFile("data/game-patches.json", "utf8"), published);
  console.log("PASS: unchanged patch feed packs byte-identically without a local snapshot");
  const later = {
    ...JSON.parse(published)[0],
    id: "bulk:ggg:1.1.2b:25409:1",
    title: "Patch 1.1.2b — Hotfix",
    patch: "1.1.2b",
    source: "https://pathofexile2.com/en/community/post/25409",
  };
  const newer = JSON.stringify([...JSON.parse(published), later]);
  await writeFile("data/game-patches.json", newer);
  await import("./import-patches.mjs?older-cache");
  execFileSync(process.execPath, [packer, "official-patches"]);
  assert.equal(await readFile("data/game-patches.json", "utf8"), newer);
  console.log("PASS: older local refresh cannot drop a newer published patch");
} finally {
  chromium.launch = launch;
  process.chdir(original);
  await rm(dir, { recursive: true, force: true });
}
