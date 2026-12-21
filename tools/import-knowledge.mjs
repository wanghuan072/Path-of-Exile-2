import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const wiki = "https://www.poe2wiki.net";
const wikiLicense = "https://creativecommons.org/licenses/by-nc-sa/3.0/";
const roots = [
  ["quests", "Quests"],
  ["bosses", "Unique monsters"],
  ["mechanics", "Game mechanics"],
  ["areas", "Areas"],
  ["classes", "Ascendancy classes"],
  ["classes", "Character classes", false],
  ["mechanics", "Gem tags", false],
  ["mechanics", "Item classes", false],
  ["mechanics", "League mechanics", true, true],
  ["mechanics", "Leagues", true, true],
  ["bosses", "Bosses", true, true],
  ["quests", "Quest items", true, true],
];
const hubs = [
  ["quests", "List of quest rewards"],
  ["quests", "Quest item"],
  ["quests", "Campaign"],
  ["mechanics", "Encounter"],
  ["mechanics", "League"],
  ["mechanics", "Conquerors of Wraeclast"],
  ["mechanics", "Atlas"],
];
const read = (path) => JSON.parse(fs.readFileSync(path, "utf8"));
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const staged = process.argv.includes("--snapshot");
const snapshot = staged
  ? process.argv[process.argv.indexOf("--snapshot") + 1]
  : read("data/active.json").id;
assert(typeof snapshot === "string" && /^[\w-]+$/.test(snapshot));
const legacyOutput = "data/knowledge-import.local.json";
const scopedOutput = `data/releases/${snapshot}/knowledge-import.local.json`;
const output =
  staged || fs.existsSync(scopedOutput) ? scopedOutput : legacyOutput;
const activeId = read("data/active.json").id;
const activeScoped = `data/releases/${activeId}/knowledge-import.local.json`;
const priorOutput = fs.existsSync(output)
  ? output
  : fs.existsSync(activeScoped)
    ? activeScoped
    : legacyOutput;
const rawRoot = "data/raw/" + snapshot;
const manifest = read(rawRoot + "/manifest.json");
assert.equal(manifest.game, "poe2");
assert.equal(manifest.id, snapshot);
let requests = 0;
const pace = new Int32Array(new SharedArrayBuffer(4));

function api(params) {
  if (requests) Atomics.wait(pace, 0, 0, 1250);
  const url = new URL("/w/api.php", wiki);
  url.search = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    maxlag: "5",
    ...params,
  });
  const response = execFileSync(
    process.platform === "win32" ? "curl.exe" : "curl",
    [
      "-fsS",
      "--compressed",
      "--max-time",
      "20",
      "--retry",
      "2",
      "--retry-max-time",
      "45",
      "--user-agent",
      "ExileAI-LocalResearch/1.0",
      url.toString(),
    ],
    { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 },
  );
  requests++;
  const result = JSON.parse(response);
  assert(!result.error, JSON.stringify(result.error));
  return result;
}

function categoryPages(category) {
  const result = [];
  let continuation = {};
  do {
    const page = api({
      list: "categorymembers",
      cmtitle: "Category:" + category,
      cmnamespace: "0|14",
      cmtype: "page|subcat",
      cmlimit: "500",
      ...continuation,
    });
    assert(Array.isArray(page.query?.categorymembers));
    result.push(...page.query.categorymembers);
    continuation = page.continue;
  } while (continuation);
  return result;
}

function stripWikiMarkup(value) {
  return (
    value
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<ref\b[^>]*>[\s\S]*?<\/ref>|<ref\b[^>]*\/\s*>/gi, "")
      // Remove nested templates without interpreting their markup or executing Lua.
      .split(/(\{\{|\}\})/)
      .reduce(
        (state, fragment) => {
          if (fragment === "{{") state.depth++;
          else if (fragment === "}}" && state.depth) state.depth--;
          else if (!state.depth) state.text += fragment;
          return state;
        },
        { depth: 0, text: "" },
      )
      .text.replace(/^\{\|.*$|^\|\}.*$|^\|[-+].*$/gm, "")
      .replace(/^[!|]\s*/gm, "")
      .replace(/\s*[!|]{2}\s*/g, " | ")
      .replace(/\[\[(?:File|Image|Category):[^\]]+\]\]/gi, "")
      .replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, "$2")
      .replace(/\[\[([^\]]+)\]\]/g, "$1")
      .replace(/\[https?:\/\/[^\s\]]+\s*([^\]]*)\]/g, "$1")
      .replace(/<[^>]+>|'{2,}/g, "")
      .replace(/^\s*[:*#]+\s*/gm, "")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  );
}

function wikiCorpus(onlyNewRoots = false, priority = false) {
  const rights = api({ meta: "siteinfo", siprop: "rightsinfo" }).query
    ?.rightsinfo;
  assert.equal(
    rights?.url,
    wikiLicense,
    "Wiki licence changed. Review before importing text.",
  );
  const pages = new Map();
  const categories = new Map();
  const fetchedCategories = new Map();
  const getCategory = (name) => {
    if (!fetchedCategories.has(name))
      fetchedCategories.set(name, categoryPages(name));
    return fetchedCategories.get(name);
  };
  const selectedRoots = priority
    ? roots.filter(
        ([topic, , , optional]) =>
          topic === "quests" || topic === "bosses" || optional,
      )
    : onlyNewRoots
      ? roots.filter((root) => root[2] === false || root[3])
      : roots;
  for (const [
    topic,
    category,
    includeChildren = true,
    optional,
  ] of selectedRoots) {
    const top = getCategory(category);
    const childCategories = top
      .filter(
        (member) =>
          member.ns === 14 &&
          !/icons?|images?|media|templates|stubs/i.test(member.title),
      )
      .map((member) => member.title.replace(/^Category:/, ""));
    const members =
      includeChildren && !priority
        ? [...top, ...childCategories.flatMap(getCategory)]
        : top;
    const unique = new Set();
    for (const member of members) {
      if (member.ns !== 0 || !Number.isSafeInteger(member.pageid)) continue;
      unique.add(member.pageid);
      if (!pages.has(member.pageid))
        pages.set(member.pageid, { ...member, topic });
    }
    if (!optional && !priority)
      assert(unique.size > 0, "Empty Wiki category: " + category);
    categories.set(category, unique.size);
    console.log(category, unique.size, "pages");
  }
  const hubPages = api({
    titles: hubs.map(([, title]) => title).join("|"),
    redirects: "1",
  });
  for (const page of hubPages.query?.pages ?? []) {
    if (!Number.isSafeInteger(page.pageid) || page.missing || page.ns !== 0)
      continue;
    const topic = hubs.find(
      ([, title]) =>
        title === page.title ||
        hubPages.query?.redirects?.some(
          (entry) => entry.from === title && entry.to === page.title,
        ),
    )?.[0];
    if (topic) pages.set(page.pageid, { ...page, topic });
  }
  assert(
    pages.size < 8000,
    "Unexpected crawl size. Review category expansion.",
  );
  const ids = [...pages.keys()].sort((a, b) => a - b);
  const records = [];
  let empty = 0;
  for (let start = 0; start < ids.length; start += 40) {
    const batch = ids.slice(start, start + 40);
    const response = api({
      pageids: batch.join("|"),
      prop: "revisions",
      rvprop: "ids|timestamp|content",
      rvslots: "main",
    });
    assert.equal(
      response.query?.pages?.length,
      batch.length,
      "Incomplete Wiki batch.",
    );
    for (const page of response.query.pages) {
      const meta = pages.get(page.pageid);
      const revision = page.revisions?.[0];
      assert(
        meta &&
          revision &&
          Number.isSafeInteger(revision.revid) &&
          !page.missing,
      );
      const raw = revision.slots?.main?.content;
      assert.equal(
        typeof raw,
        "string",
        "Missing page content for " + page.pageid,
      );
      const excerpt = stripWikiMarkup(raw)
        .split(
          /^={2,}\s*(?:References|External links|See also|Version history|Gallery).*$/im,
        )[0]
        .trim();
      if (excerpt.length < 35 || /^redirect/i.test(excerpt)) {
        empty++;
        continue;
      }
      const record = {
        id: "bulk:wiki:" + page.pageid,
        topic: meta.topic,
        title: page.title,
        body: excerpt.slice(0, 3200),
        patch: null,
        updated: revision.timestamp,
        revision: revision.revid,
        source:
          wiki +
          "/w/index.php?" +
          new URLSearchParams({
            title: page.title.replaceAll(" ", "_"),
            oldid: String(revision.revid),
          }),
        license: wikiLicense,
      };
      records.push(record);
      let part = 0;
      for (const section of excerpt.slice(3200).split(/\n(?=={2,})/)) {
        const heading = section.match(/^={2,}\s*(.*?)\s*={2,}/)?.[1];
        for (let start = 0; start < section.length; start += 3200) {
          const body = section.slice(start, start + 3200).trim();
          if (body.length < 35) continue;
          records.push({
            ...record,
            id: record.id + ":section:" + ++part,
            title: heading ? page.title + " — " + heading : page.title,
            body,
          });
        }
      }
    }
    if ((start + 40) % 200 === 0)
      console.log("Wiki revisions checked", Math.min(start + 40, ids.length));
  }
  assert(records.length > 0);
  return { records, empty, categoryCounts: Object.fromEntries(categories) };
}

function areas() {
  const evidence = manifest.files.world_areas;
  const bytes = fs.readFileSync(rawRoot + "/world_areas.min.json");
  assert.equal(
    hash(bytes),
    evidence.sha256,
    "Area export does not match its release manifest.",
  );
  const data = JSON.parse(bytes);
  const records = [];
  for (const [id, area] of Object.entries(data)) {
    if (
      !area.name?.trim() ||
      /^(?:null|test|unused|dnt)/i.test(area.name) ||
      !Array.isArray(area.connections) ||
      !Array.isArray(area.bosses)
    )
      continue;
    const connections = [
      ...new Set(
        area.connections.map((key) => data[key]?.name).filter(Boolean),
      ),
    ];
    const facts = [
      `The source export records ${area.name} as ${area.is_town ? "a town" : "an area"}.`,
      Number.isInteger(area.act) && area.act > 0
        ? "Export act identifier: " + area.act + "."
        : "",
      area.area_level > 0 ? "Export area level: " + area.area_level + "." : "",
      area.has_waypoint ? "Waypoint recorded." : "",
      connections.length
        ? "Recorded connections: " + connections.join(", ") + "."
        : "",
    ].filter(Boolean);
    records.push({
      id: "bulk:repoe:area:" + id,
      topic: "areas",
      title: area.name,
      body: facts.join(" "),
      patch: null,
      source: evidence.url,
    });
  }
  assert(records.length > 0);
  return records;
}

function supplementalItems() {
  const evidence = manifest.files.base_items;
  const bytes = fs.readFileSync(rawRoot + "/base_items.min.json");
  assert.equal(
    hash(bytes),
    evidence.sha256,
    "Item export does not match its release manifest.",
  );
  const catalog = read("data/releases/" + snapshot + "/catalog.json");
  const publishedIds = new Set(catalog.entries.map((entry) => entry.id));
  const itemClasses = new Set([
    "StackableCurrency",
    "Omen",
    "AtlasCurrency",
    "MapFragment",
    "Breachstone",
    "SoulCore",
    "Expedition2Logbooks",
    "UncutSkillGemStackable",
    "UncutSupportGemStackable",
    "UncutReservationGemStackable",
  ]);
  const records = [];
  for (const [id, item] of Object.entries(JSON.parse(bytes))) {
    const description = item.properties?.description;
    if (
      item.release_state !== "released" ||
      !itemClasses.has(item.item_class) ||
      typeof description !== "string" ||
      !description.trim() ||
      !item.name ||
      /^(?:test|unused|dnt)/i.test(item.name) ||
      publishedIds.has("base:" + id)
    )
      continue;
    const clean = (text) =>
      text.replace(/\[([^\]|]+)\|([^\]]+)\]/g, "$2").replace(/[\[\]]/g, "");
    const body = [
      clean(description),
      typeof item.properties.directions === "string"
        ? clean(item.properties.directions)
        : "",
    ]
      .filter(Boolean)
      .join("\n");
    records.push({
      id: "bulk:repoe:item:" + id,
      topic: "currency",
      title: item.name,
      body,
      patch: null,
      source: evidence.url,
      itemClass: item.item_class,
    });
  }
  return records;
}

const exportedAreas = areas();
const exportedItems = supplementalItems();
console.log("RePoE area records", exportedAreas.length);
console.log("Supplemental RePoE item records", exportedItems.length);
const extend = process.argv.includes("--wiki-extend");
const priority = process.argv.includes("--wiki-priority");
const refreshLocal = process.argv.includes("--refresh-local");
const cachedPages =
  process.argv[process.argv.indexOf("--wiki-cached-response") + 1];
const fromCache = process.argv.includes("--wiki-cached-response");
const community =
  !fromCache && (extend || priority || process.argv.includes("--wiki-local"))
    ? wikiCorpus(extend, priority)
    : { records: [], empty: 0, categoryCounts: {} };
if (fromCache) {
  assert(
    cachedPages,
    "Provide the path to a downloaded PoE2 Wiki API response.",
  );
  const response = read(cachedPages);
  const catalog = read("data/releases/" + snapshot + "/catalog.json");
  const classNames = new Set(
    catalog.entries
      .filter((entry) => entry.kind === "classes")
      .map((entry) => entry.name),
  );
  assert(Array.isArray(response.query?.pages));
  for (const page of response.query.pages) {
    const revision = page.revisions?.[0];
    const raw = revision?.slots?.main?.content;
    assert(
      Number.isSafeInteger(page.pageid) &&
        page.ns === 0 &&
        typeof raw === "string",
    );
    const body = stripWikiMarkup(raw)
      .split(
        /^={2,}\s*(?:References|External links|See also|Version history|Gallery).*$/im,
      )[0]
      .trim();
    if (body.length < 35) continue;
    const source = new URL("/w/index.php", wiki);
    source.searchParams.set("title", page.title.replaceAll(" ", "_"));
    if (revision.revid)
      source.searchParams.set("oldid", String(revision.revid));
    else source.searchParams.set("curid", String(page.pageid));
    community.records.push({
      id: "bulk:wiki:" + page.pageid,
      topic: classNames.has(page.title) ? "classes" : "mechanics",
      title: page.title,
      body: body.slice(0, 3200),
      patch: null,
      source: source.toString(),
      license: wikiLicense,
      revision: revision.revid,
      contentSha256: hash(raw),
    });
  }
  assert(community.records.length > 0);
}
if (
  (extend || priority || fromCache || refreshLocal) &&
  fs.existsSync(priorOutput)
) {
  const prior = read(priorOutput);
  assert.equal(prior.schema, 1);
  const combined = new Map(
    prior.records
      .filter((record) => record.id.startsWith("bulk:wiki:"))
      .map((record) => [record.id, record]),
  );
  const refreshed = new Set(
    community.records.map((record) => record.id.split(":section:")[0]),
  );
  for (const id of combined.keys()) {
    if (refreshed.has(id.split(":section:")[0])) combined.delete(id);
  }
  for (const record of community.records) combined.set(record.id, record);
  community.records = [...combined.values()];
  community.empty += prior.wikiSkippedNoText;
  community.categoryCounts = {
    ...prior.categoryCounts,
    ...community.categoryCounts,
  };
}
const records = [...community.records, ...exportedAreas, ...exportedItems];
assert.equal(new Set(records.map((record) => record.id)).size, records.length);
const result = {
  schema: 1,
  snapshot,
  localOnly: true,
  generated: new Date().toISOString(),
  wikiSkippedNoText: community.empty,
  categoryCounts: community.categoryCounts,
  records,
};
const temporary = output + "." + process.pid + ".tmp";
try {
  fs.writeFileSync(temporary, JSON.stringify(result));
  fs.renameSync(temporary, output);
} finally {
  if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
}
console.log("Imported", records.length, "records;", requests, "Wiki requests.");
