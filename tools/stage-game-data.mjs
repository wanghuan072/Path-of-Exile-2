import {validatedFeedback,validatedIndex} from "../app/forum-index.ts";
import { verifyExtensions } from "./refresh-extensions.mjs";
import fs from "node:fs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
const read = (path) => JSON.parse(fs.readFileSync(path, "utf8"));
const successful = read(".local/data-updates/successful.json");
const files = [];
if(successful.includes("feedback")){
  validatedFeedback(read("data/game-feedback.json"));
  files.push("data/game-feedback.json");
}
if (successful.includes("community")) {
  assert(validatedIndex(read("data/game-community.json")).length);
  files.push("data/game-community.json");
}
if (successful.includes("ggg-history"))
  files.push(
    "data/market/tool-exchange.json",
    "data/market/week.json.gz",
    "data/market/exchange/*.json.gz",
  );
if (successful.includes("poe-ninja"))
  files.push("data/market/tool-prices.json");
if (successful.includes("official-patches"))
  files.push("data/game-patches.json");
if (successful.includes("repoe")) {
  const { id } = read("data/active.json");
  assert(/^[\w-]+$/.test(id));
  verifyExtensions(".", id);
  files.push(
    "data/unique-details.json",
    "data/base-facts.json",
    "data/catalog-extra.json",
    "data/player-materials.json",
    "data/build-spirit.json",
    "data/artwork/entities.json",
    "public/images/branches/*.webp",
    "public/images/game/*.webp",
    "data/active.json",
    "data/game-entries.json",
    "data/tool-rules.json",
  );
  for (const name of [
    "catalog.json",
    "player-index.json",
    "player-diff.json",
    "rule-changes.json",
    "routes.json",
    "seal",
    "assets.json",
    "changes.json",
    "diff.json",
    "quarantine.jsonl",
  ]) {
    const file = "data/releases/" + id + "/" + name;
    if (fs.existsSync(file)) files.push(file);
  }
}
if (successful.includes("official-patches") || successful.includes("repoe"))
  files.push("seo/lastmod.json");
if (files.length)
  execFileSync("git", ["add", "--", ...files], { stdio: "inherit" });
