import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import streamObject from "stream-json/streamers/stream-object.js";
import { validateContent } from "./content-review.mjs";
import { normalize } from "./normalize.mjs";
import {
  compilePlayerIndex,
  playerDiff,
  checkCoverage,
} from "./player-index.mjs";
const [, , task, supplied, input] = process.argv;
const id =
  supplied ||
  (["probe", "fetch"].includes(task)
    ? "candidate"
    : fs.existsSync("data/active.json")
      ? JSON.parse(fs.readFileSync("data/active.json")).id
      : "candidate");
assert(/^[\w-]+$/.test(id));
const root = "data/",
  dir = root + "raw/" + id + "/",
  out = root + "releases/" + id + "/",
  active = root + "active.json",
  json = JSON.stringify,
  read = (f) => JSON.parse(fs.readFileSync(f)),
  save = (f, x) => {
    fs.writeFileSync(f + ".tmp", json(x));
    fs.renameSync(f + ".tmp", f);
  },
  hash = (x) => createHash("sha256").update(x).digest("hex");
const commit =
  process.env.TREE_SNAPSHOT || "73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18";
assert(/^[a-f0-9]{40}$/.test(commit));
const repo = "https://repoe-fork.github.io/poe2/",
  names =
    "index characters ascendancies skill_gems uniques world_areas base_items item_classes skills mods mods_by_base tree".split(
      " ",
    );
const file = (n) =>
  n + (["index", "characters", "tree"].includes(n) ? "" : ".min") + ".json";
const url = (n) =>
  n === "tree"
    ? "https://raw.githubusercontent.com/grindinggear/poe2-skilltree-export/" +
      commit +
      "/data.json"
    : repo + file(n);
const curl = (u, ...args) =>
  execFileSync(
    process.platform === "win32" ? "curl.exe" : "curl",
    [
      "--compressed",
      "-fsS",
      "--max-time",
      "300",
      "--max-filesize",
      "134217728",
      "--retry",
      "2",
      "--retry-max-time",
      "60",
      ...args,
      u,
    ],
    { encoding: "utf8" },
  );
const version = (s) => s.match(/PoE2 version ([\d.]+)/)[1];
const inspect = async (n, path) => {
  let count = 0,
    sample,
    missing = {},
    seen = new Set();
  function row(k, v) {
    assert(
      v && typeof v === "object" && !seen.has(k),
      n + " invalid or duplicate " + k,
    );
    seen.add(k);
    count++;
    sample ??= v;
    for (const field of Object.keys(sample))
      if (v[field] == null) missing[field] = (missing[field] || 0) + 1;
  }
  if (["index", "characters", "tree"].includes(n)) {
    let a = read(path);
    assert(n === "tree" ? a.tree === "Default" : Array.isArray(a));
    Object.entries(n === "tree" ? a.nodes : a).forEach(([k, v]) => row(k, v));
  } else
    for await (const { key, value } of fs
      .createReadStream(path)
      .pipe(streamObject.withParserAsStream()))
      row(key, value);
  assert(count);
  return {
    count,
    keys: Object.keys(sample),
    nullRatio: Object.fromEntries(
      Object.entries(missing).map(([k, v]) => [k, v / count]),
    ),
    example: json(sample).slice(0, 320),
  };
};
fs.mkdirSync(dir, { recursive: true });
fs.mkdirSync(out, { recursive: true });
const lock = root + "publish.lock",
  lockfd = fs.openSync(lock, "wx");
try {
  const current = fs.existsSync(active) ? read(active).id : null;
  const path = out + "catalog.json",
    manifest = dir + "manifest.json";
  if (task === "fetch" || task === "probe") {
    assert(!fs.existsSync(out + "seal"), "Immutable run");
    const online =
        !input && (task === "fetch" || !fs.existsSync(dir + "directory.html")),
      source = input || dir;
    const listing = () =>
      online ? curl(repo) : fs.readFileSync(source + "/directory.html", "utf8");
    const page = listing(),
      v = version(page),
      files = {};
    if (task === "probe" && online) {
      const result = {
        repo,
        exportVersion: v,
        commit,
        files: names.map(file),
        available: names.filter(
          (n) => n === "tree" || page.includes("./" + file(n)),
        ),
      };
      save(dir + "probe.json", result);
      console.log(result);
    } else {
      if (!online && input && fs.existsSync(input + "/manifest.json"))
        assert.equal(read(input + "/manifest.json").commit, commit);
      if (online || input) fs.writeFileSync(dir + "directory.html", page);
      for (const n of names) {
        const f = file(n),
          p = dir + f,
          h = p.replace(".json", ".headers");
        if (n !== "tree") assert(page.includes("./" + f));
        if (input) fs.copyFileSync(source + "/" + f, p);
        if (online) {
          const checkpoint = dir + "progress.json";
          const prev = fs.existsSync(checkpoint)
            ? read(checkpoint)[n]
            : fs.existsSync(manifest) && read(manifest).files[n];
          const cached =
            prev &&
            prev.url === url(n) &&
            fs.existsSync(p) &&
            hash(fs.readFileSync(p)) === prev.sha256;
          const status = curl(
            url(n),
            "-H",
            "Accept: application/vnd.github.raw+json",
            ...(cached && prev.etag
              ? ["-H", "If-None-Match: " + prev.etag]
              : cached && prev.modified
                ? ["-H", "If-Modified-Since: " + prev.modified]
                : []),
            "-D",
            h + ".new",
            "-o",
            p + ".part",
            "-w",
            "%{http_code}",
          );
          if (status === "304") assert(cached);
          else {
            assert.equal(status, "200");
            await inspect(n, p + ".part");
            fs.renameSync(p + ".part", p);
            fs.renameSync(h + ".new", h);
          }
        }
        const shape = await inspect(n, p),
          raw = fs.readFileSync(p),
          headers = fs.existsSync(h) ? fs.readFileSync(h, "utf8") : "";
        files[n] = {
          ...shape,
          url: url(n),
          sha256: hash(raw),
          bytes: raw.length,
          etag: headers.match(/^etag: (.*)/im)?.[1],
          modified: headers.match(/^last-modified: (.*)/im)?.[1],
          checkedAt: new Date().toISOString(),
          rights: "local-review",
        };
        if (online)
          save(dir + "progress.json", {
            ...(fs.existsSync(dir + "progress.json")
              ? read(dir + "progress.json")
              : {}),
            ...files,
          });
        console.log(n, shape.count);
      }
      assert.equal(v, version(listing()));
      save(manifest, {
        id,
        commit,
        exportVersion: v,
        game: "poe2",
        locale: "en",
        schema: 1,
        files,
      });
    }
  } else {
    if (["normalize", "index"].includes(task))
      assert(
        current !== id && !fs.existsSync(out + "seal"),
        "Use a new run ID",
      );
    if (task === "normalize") {
      const m = read(manifest);
      assert.equal(m.commit, commit);
      assert(m.game === "poe2" && m.locale === "en" && m.id === id);
      const raw = {};
      for (const n of names) {
        const path = dir + file(n);
        assert.equal(hash(fs.readFileSync(path)), m.files[n].sha256);
        assert.equal(m.files[n].url, url(n));
        if (
          [
            "skills",
            "mods",
            "base_items",
            "skill_gems",
            "mods_by_base",
          ].includes(n)
        ) {
          const needed =
            n === "skills"
              ? new Set(
                  Object.values(raw.skill_gems).flatMap((x) => x.grants_skills),
                )
              : null;
          raw[n] = Object.create(null);
          for await (const { key, value } of fs
            .createReadStream(path)
            .pipe(streamObject.withParserAsStream())) {
            if (needed && !needed.has(key)) continue;
            if (n === "mods" && value.domain !== "item") continue;
            raw[n][key] = value;
          }
        } else raw[n] = read(path);
      }
      const { entries, nodes, rejects, art } = normalize(raw, m);
      fs.writeFileSync(
        out + "quarantine.jsonl",
        rejects.map((x) => json(x)).join("\n"),
      );
      save(out + "assets.json", art);
      save(path, {
        id,
        commit,
        version: m.exportVersion,
        checked: m.files.tree.checkedAt.slice(0, 10),
        entries,
        nodes,
        treeHash: hash(json(nodes)),
      });
    }
    const a = read(path);
    assert(a.id === id && a.version && a.commit);
    if (task === "verify" || task === "publish")
      validateContent({ catalog: a, rawBases: read(dir + file("base_items")) });
    const evidence = read(manifest);
    assert.equal(evidence.id, id);
    assert.equal(evidence.commit, a.commit);
    assert.equal(evidence.exportVersion, a.version);
    assert.equal(evidence.game, "poe2");
    assert.equal(evidence.locale, "en");
    for (const n of names) {
      const f = evidence.files[n];
      assert(f.rights === "local-review" && f.count > 0 && f.sha256 && f.url);
      assert.equal(hash(fs.readFileSync(dir + file(n))), f.sha256);
    }
    if (fs.existsSync(out + "seal"))
      assert.equal(read(out + "seal"), hash(fs.readFileSync(path)));
    const ids = new Set(a.entries.map((e) => e.id)),
      routes = new Set(a.entries.map((e) => e.href));
    assert.equal(ids.size, a.entries.length);
    assert.equal(routes.size, ids.size);
    for (const k of [
      "classes",
      "skill-gems",
      "items",
      "passives",
      "builds",
      "currency",
      "modifiers",
      "support-gems",
    ])
      assert(
        a.entries.some((e) => e.kind === k),
        k,
      );
    for (const e of a.entries) {
      assert(
        e.name &&
          e.source.length &&
          e.source.every((s) =>
            /^https:\/\/(www\.poe2wiki\.net|repoe-fork\.github\.io|www\.pathofexile\.com|github\.com)\//.test(
              s,
            ),
          ),
      );
      for (const r of e.links) assert(ids.has(r), r);
    }
    const nodeIds = new Set(a.nodes.map((x) => x.id));
    assert(nodeIds.size === a.nodes.length);
    for (const n of a.nodes)
      assert(
        n.edges.every((x) => nodeIds.has(x)) && (!n.href || routes.has(n.href)),
      );
    for (const e of a.entries) {
      assert(
        !e.image ||
          (/^[a-z-]+$/.test(e.image) &&
            fs.existsSync("public/images/" + e.image + ".webp")),
      );
      assert(!e.node || nodeIds.has(e.node));
    }
    assert(a.nodes.length && hash(json(a.nodes)) === a.treeHash);
    if (["index", "tools", "verify", "publish", "rollback"].includes(task)) {
      const target = out + "player-index.json";
      const baseline = root + "releases/" + current + "/player-index.json";
      // A damaged active pack must not prevent a repair or a rollback.
      const prior =
        task !== "rollback" && current !== id && fs.existsSync(baseline)
          ? read(baseline)
          : null;
      const next = compilePlayerIndex(
        a,
        read(dir + file("tree")),
        read(dir + file("base_items")),
        read(dir + file("mods")),
      );
      if (task !== "rollback") checkCoverage(prior, next);
      if (
        task === "index" ||
        task === "tools" ||
        (task === "rollback" && !fs.existsSync(target))
      ) {
        if (current !== id || !fs.existsSync(out + "player-diff.json"))
          save(out + "player-diff.json", playerDiff(prior, next));
        save(target, next);
      } else
        assert.deepEqual(
          read(target),
          next,
          "Player index is stale or damaged",
        );
      console.log("Player tools", next.counts);
    }
    const prev = current
        ? read(root + "releases/" + current + "/catalog.json").entries
        : [],
      map = new Map(prev.map((e) => [e.id, e]));
    const changes = [
      ...a.entries.filter((e) => json(map.get(e.id)) !== json(e)),
      ...prev.filter((e) => !ids.has(e.id)),
    ].map((e) => e.href);
    if (task === "diff" || task === "index") {
      const previous = new Map(prev.map((x) => [x.id, x])),
        next = new Map(a.entries.map((x) => [x.id, x]));
      const delta = [];
      for (const key of new Set([...previous.keys(), ...next.keys()])) {
        const before = previous.get(key),
          after = next.get(key);
        if (json(before) === json(after)) continue;
        const fields = [
          ...new Set([
            ...Object.keys(before || {}),
            ...Object.keys(after || {}),
          ]),
        ].filter((k) => json(before?.[k]) !== json(after?.[k]));
        delta.push({
          id: key,
          href: (after || before).href,
          change: !before
            ? "added"
            : !after
              ? "removed"
              : before.name !== after.name
                ? "renamed"
                : "changed",
          fields,
          referencedBy: (a.reverse?.[key] || []).slice(0, 100),
        });
      }
      save(out + "diff.json", delta);
    }
    if (task === "diff" || task === "index")
      save(out + "changes.json", changes);
    if (task === "index") {
      const reverse = {},
        words = {};
      for (const e of a.entries) {
        for (const r of e.links) (reverse[r] ??= []).push(e.id);
        for (const w of new Set(
          (e.name + " " + e.type + " " + e.body)
            .toLowerCase()
            .match(/[a-z0-9]+/g),
        ))
          if (!Object.hasOwn(Object.prototype, w)) (words[w] ??= []).push(e.id);
      }
      a.reverse = reverse;
      a.words = words;
      save(path, a);
      save(
        out + "routes.json",
        a.entries.map((e) => e.href),
      );
    }
    if (["publish", "rollback"].includes(task)) {
      if (process.env.EXPECTED_ACTIVE_SNAPSHOT)
        assert.equal(
          current,
          process.env.EXPECTED_ACTIVE_SNAPSHOT,
          "Active snapshot changed during preparation.",
        );
      assert(
        a.words && a.reverse && process.env.LOCAL_REVIEW === "1",
        "local review only",
      );
      const seal = hash(fs.readFileSync(path));
      assert.deepEqual(
        read(out + "routes.json"),
        a.entries.map((e) => e.href),
      );
      if (task === "rollback" || fs.existsSync(out + "seal"))
        assert.equal(read(out + "seal"), seal);
      else save(out + "seal", seal);
      save(active, {
        id,
        previous: current,
        seal,
        changed: changes.length,
        at: new Date(),
      });
    }
    console.log(
      task,
      id,
      Object.fromEntries(
        [...new Set(a.entries.map((e) => e.kind))].map((k) => [
          k,
          a.entries.filter((e) => e.kind === k).length,
        ]),
      ),
      a.nodes.length,
    );
  }
} finally {
  fs.closeSync(lockfd);
  fs.unlinkSync(lock);
}
