import { refreshExtensions } from "./refresh-extensions.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const dir = ".local/data-updates";
const stateFile = dir + "/state.json";
const lockFile = dir + "/lock";
const hour = 3_600_000;
fs.mkdirSync(dir, { recursive: true });
const logFile = dir + "/" + new Date().toISOString().slice(0, 10) + ".log";
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
function log(message) {
  const line = new Date().toISOString() + " " + message;
  fs.appendFileSync(logFile, line + "\n");
  console.log(line);
}

function run(script, args, env = {}) {
  return execFileSync(process.execPath, ["tools/" + script, ...args], {
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 8 * 1024 * 1024,
    env: { ...process.env, ...env },
  }).trim();
}

async function updateRepoe() {
  const active = read("data/active.json").id;
  assert(typeof active === "string" && /^[\w-]+$/.test(active));
  const raw = "data/raw/" + active + "/manifest.json";
  const current = fs.existsSync(raw)
    ? read(raw)
    : read("data/releases/" + active + "/catalog.json");
  current.exportVersion ??= current.version;
  assert(
    current.id === active &&
      current.exportVersion &&
      /^[a-f0-9]{40}$/.test(current.commit),
  );
  const response = await fetch("https://repoe-fork.github.io/poe2/", {
    signal: AbortSignal.timeout(25_000),
  });
  if (!response.ok)
    throw Error(
      "RePoE HTTP " +
        response.status +
        "; retry after: " +
        (response.headers.get("Retry-After") ?? "unspecified"),
    );
  const version = (await response.text()).match(
    /PoE2 version (\d+(?:\.\d+){2,5})/,
  )?.[1];
  assert(version, "RePoE export identifier not found.");
  if (version === current.exportVersion) return "RePoE unchanged: " + version;
  const incoming = version.split(".").map(Number);
  const existing = current.exportVersion.split(".").map(Number);
  const order =
    Array.from(
      { length: Math.max(incoming.length, existing.length) },
      (_, i) => (incoming[i] ?? 0) - (existing[i] ?? 0),
    ).find((difference) => difference !== 0) ?? 0;
  if (order <= 0) return "Skipped older RePoE export: " + version;

  const target =
    "repoe-" + version.replaceAll(".", "-") + "-" + current.commit.slice(0, 8);
  const env = {
    TREE_SNAPSHOT: current.commit,
    EXPECTED_ACTIVE_SNAPSHOT: active,
  };
  if (!fs.existsSync(`data/releases/${target}/seal`)) {
    for (const command of ["fetch", "normalize", "index", "diff"]) {
      run("data.mjs", [command, target], env);
      if (command === "fetch")
        assert.equal(
          read(`data/raw/${target}/manifest.json`).exportVersion,
          version,
        );
    }
    run("import-knowledge.mjs", ["--snapshot", target, "--refresh-local"]);
    run("import-crafting-rules.mjs", ["--snapshot", target]);
  }
  run("data.mjs", ["verify", target], env);
  run("knowledge-coverage.mjs", ["--snapshot", target]);
  const staged = read(`data/releases/${target}/crafting-rules.local.json`);
  assert(
    staged.snapshot === target &&
      ["mods", "support", "active"].every(
        (kind) => Object.keys(staged[kind] ?? {}).length > 0,
      ),
  );
  refreshExtensions(target,()=>run("data.mjs", ["publish", target], { ...env, LOCAL_REVIEW: "1" }));
  return "Activated " + target + " (previous " + active + ")";
}

const jobs = [
  [
    "ggg-history",
    hour,
    () => run("market.mjs", ["--incremental", "--hours", "24"]),
  ],
  ["poe-ninja", 2 * hour, () => run("import-estimates.mjs", [])],
  [
    "official-patches",
    3 * hour,
    () => run("import-patches.mjs", ["--incremental"]),
  ],
  ["feedback",6 * hour,async (cursor)=>(await import("./import-community.mjs")).refreshFeedback(cursor)],
  ["community", 6 * hour, async (cursor) => (await import("./import-community.mjs")).refreshCommunity(cursor)],
  ["repoe", 24 * hour, updateRepoe],
];
const selected = process.argv[2];
assert(
  !selected || jobs.some(([name]) => name === selected),
  "Unknown data source.",
);

function saveState(state) {
  const temporary = stateFile + "." + process.pid + ".tmp";
  try {
    fs.writeFileSync(temporary, JSON.stringify(state, null, 2));
    fs.renameSync(temporary, stateFile);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

function retryDelay(details, failures) {
  const value = details.match(/retry after:\s*([^\r\n]+)/i)?.[1]?.trim();
  const until =
    value && /^\d+$/.test(value)
      ? Number(value) * 1000
      : Date.parse(value ?? "") - Date.now();
  const fallback = /\b403\b/.test(details)
    ? 24 * hour
    : Math.min(
        6 * hour,
        (/\b429\b/.test(details) ? hour : 15 * 60_000) *
          2 ** Math.min(failures - 1, 5),
      );
  return Math.max(fallback, Number.isFinite(until) ? until : 0);
}

let lock;
try {
  lock = fs.openSync(lockFile, "wx");
} catch (error) {
  if (error.code !== "EEXIST") throw error;
  log("Skipped: another update owns the lock.");
  process.exit(0);
}
try {
  fs.writeFileSync(lock, String(process.pid));
  const successful = [];
  const state = fs.existsSync(stateFile) ? read(stateFile) : {};
  for (const [name, interval, update] of jobs) {
    if (selected && selected !== name) continue;
    const previous = state[name] ?? {};
    const started = Date.now();
    // Manual invocations also respect an active upstream backoff.
    if (previous.nextAt > started && (!selected || previous.failures)) continue;
    try {
      const result = await update(previous.cursor);
      if (name !== "repoe" && name !== "community" && name !== "feedback")
        run("pack-tools.mjs", [name]);
      state[name] = {
        ...(name === "community" || name === "feedback" ? {cursor: result.cursor} : {}),
        lastSuccess: new Date().toISOString(),
        nextAt:
          process.env.GITHUB_ACTIONS === "true"
            ? (Math.floor(started / interval) + 1) * interval
            : started + interval,
        failures: 0,
      };
      successful.push(name);
      log(name + ": " + (result?.summary || result || "complete"));
    } catch (error) {
      const details = [error.message, error.stdout, error.stderr]
        .filter(Boolean)
        .join("\n")
        .slice(0, 5000);
      const failures = (previous.failures ?? 0) + 1;
      state[name] = {
        ...previous,
        failures,
        nextAt: Date.now() + retryDelay(details, failures),
        lastFailure: new Date().toISOString(),
      };
      log(name + " retained the previous active data: " + details);
      process.exitCode = 1;
    }
    saveState(state);
  }
  run("seo-dates.mjs", []);
  fs.writeFileSync(dir + "/successful.json", JSON.stringify(successful));
} finally {
  fs.closeSync(lock);
  fs.unlinkSync(lockFile);
}
