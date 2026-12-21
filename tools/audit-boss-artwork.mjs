import assert from "node:assert/strict";
import fs from "node:fs/promises";

const root = ".local/game-artwork/";
const { snapshot, entries } = JSON.parse(
  await fs.readFile(root + "audit.json", "utf8"),
);
const media = "https://nextlevelguides.app/path-of-exile-2/acts-5-and-6/";
const tracker =
  "https://devtrackers.gg/pathofexile/p/1e84dd50-path-of-exile-2-boss-wallpapers";
const official =
  "https://www.pathofexile.com/forum/view-thread/3856010/filter-account-type/staff";
const get = async (url) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(18000) });
  assert.ok(response.ok, `HTTP ${response.status} from ${url}`);
  return response.text();
};
const [wallpapers, press] = await Promise.all([get(tracker), get(media)]);
const clean = (name) =>
  name.normalize("NFKC").toLowerCase().replace(/[.,]/g, "").trim();
const results = new Map();
function match(name, image, source, credit, reviewed) {
  const candidates = entries.filter(
    (row) =>
      (reviewed
        ? row.id === reviewed.id
        : ["campaign-bosses", "pinnacle-bosses"].includes(row.kind)) &&
      clean(row.name) === clean(name),
  );
  if (reviewed)
    assert.equal(candidates.length, 1, "Missing encounter: " + reviewed.id);
  if (candidates.length !== 1) return;
  const [row] = candidates;
  results.set(row.id, {
    id: row.id,
    name: row.name,
    kind: row.kind,
    page: row.page,
    image,
    source,
    credit,
    ...(reviewed && { sha256: reviewed.sha256 }),
  });
}
assert.ok(wallpapers.includes(official), "Could not verify publisher source");
for (const [, name, url] of wallpapers.matchAll(
  /<h3>([^<]+)<\/h3>\s*<br><img src="(https:\/\/web\.poecdn\.com\/public\/news\/2025-09-18\/wallpapers\/[\w]+\.png)"/g,
))
  match(name, url, official, "Boss Rush wallpaper © Grinding Gear Games");
for (const [, figure] of press.matchAll(
  /<figure\b[^>]*>([\s\S]*?)<\/figure>/g,
)) {
  const src = figure.match(/\bsrc="(\/_astro\/[^"]+\.webp)"/)?.[1];
  const name = figure.match(
    /<figcaption><span>([^<]+)<\/span><span class="shot__credit">Image: Grinding Gear Games/,
  )?.[1];
  if (src && name)
    match(
      name,
      new URL(src, media).href,
      media,
      "1.0 press kit image © Grinding Gear Games",
    );
}
const wiki = "https://www.poe2wiki.net";
const encounterFiles = [
  [
    "Arbiter of Divinity",
    "The_Arbiter_of_Divinity_key_art.jpg",
    "Official key art © Grinding Gear Games",
  ],
  [
    "Atziri",
    "Atziri_corrupted_cinematic.jpg",
    "Cinematic still © Grinding Gear Games",
  ],
  [
    "Tangmazu, the Raven Trickster",
    "The_Raven_Trickster.png",
    "Promotional image © Grinding Gear Games",
  ],
  [
    "The Vessel of Kulemak",
    "Vessel_of_Kulemak.png",
    "In-game screenshot © Grinding Gear Games",
  ],
];
await Promise.all(
  encounterFiles.map(async ([name, file, credit]) => {
    const source = wiki + "/wiki/File:" + file;
    try {
      const page = await get(source);
      const fileLink = page.match(
        /class="fullImageLink"[^>]*>\s*<a href="(\/images\/[0-9a-f]\/[0-9a-f]{2}\/[^"]+)"/,
      )?.[1];
      assert.ok(
        fileLink && decodeURIComponent(fileLink.split("/").at(-1)) === file,
      );
      assert.ok(page.includes("Files copyright of Grinding Gear Games"));
      match(name, new URL(fileLink, wiki).href, source, credit);
    } catch {
      console.warn("Could not verify original artwork for " + name);
    }
  }),
);
const deliriumSource = "https://mobalytics.gg/poe-2/guides/simulacrum";
const deliriumImages = "https://cdn.mobalytics.gg/uploads/images/poe-2/";
// These stills were checked visually against the in-game boss name or wave panel.
for (const [id, name, file, sha256] of [
  [
    "pinnacle:kosis-the-revelation",
    "Kosis, The Revelation",
    "Kosis.png",
    "df3fcb390b970a46d400267808a5cf0c8f900660488bb266394ead46623d2531",
  ],
  [
    "pinnacle:omniphobia-fear-manifest",
    "Omniphobia, Fear Manifest",
    "Omniphobia_Simulacrum.png",
    "0da3791989cb94184a9dcd6d88ea5dfb7b439876430e2c947f2de533cfe34169",
  ],
  [
    "pinnacle:simulacrum",
    "Simulacrum",
    "Trial_of_Suffering.png",
    "4b55f4eaef1e2c91f760941eb9cc9e56f8ca2b0c037f95a591c32cc8656915d1",
  ],
]) {
  match(
    name,
    deliriumImages + file,
    deliriumSource,
    "Gameplay screenshot via Mobalytics · Game © Grinding Gear Games",
    { id, sha256 },
  );
}
const sekhemasSource =
  "https://ninthskygames.com/en/poe2/guides/poe2-trial-of-the-sekhemas";
match(
  "Zarokh, the Temporal",
  new URL(
    "/img/poe2/guides/poe2-trial-of-the-sekhemas/zarokh.avif",
    sekhemasSource,
  ).href,
  sekhemasSource,
  "Gameplay still by Primo Plays Poe, via 9SKY · Game © Grinding Gear Games",
  {
    id: "pinnacle:zarokh-the-temporal",
    sha256: "8036ccd65197fa4848945613ace08350be555fbe7ac5c61590d858f5db59aedf",
  },
);
const gggStills =
  "https://ninthskygames.com/img/poe2/guides/poe2-pinnacle-bosslar/";
const bodachGuide =
  "https://ninthskygames.com/en/poe2/guides/poe2-bodach-guide";
const campaignGuide =
  "https://www.poe2forge.com/guides/path-of-exile-2-campaign-walkthrough/";
const campaignStills = "https://www.poe2forge.com/img/official/";
for (const [name, id, image, source, credit, sha256] of [
  [
    "The Bodach",
    "pinnacle:the-bodach",
    gggStills + "bodach-emerges.avif",
    bodachGuide,
    "Return of the Ancients trailer still via 9SKY · Game © Grinding Gear Games",
    "e2606e1a80fce6ed37836b2869206c1758ad398040c19b4c7d94a8c592ebaeb0",
  ],
  [
    "The Aberration",
    "pinnacle:the-aberration",
    gggStills + "aberration.avif",
    "https://ninthskygames.com/en/poe2/guides/poe2-aberration-guide",
    "Return of the Ancients trailer still via 9SKY · Game © Grinding Gear Games",
    "5e4ef4445868f99f760580dd37fe1f0d163a403dfd750e50e7da1c2afb93b3b2",
  ],
  [
    "The King in the Mists",
    "pinnacle:the-king-in-the-mists",
    gggStills + "king-in-the-mists.avif",
    bodachGuide,
    "Crux of Nothingness gameplay via 9SKY · Game © Grinding Gear Games",
    "33c0ae91807949de0d06dd8837d522f51a2a10d1dddaafd9eb7290675955fe62",
  ],
  [
    "The Trialmaster",
    "pinnacle:the-trialmaster",
    "https://cdn.mobalytics.gg/assets/poe-2/images/guides/trialmaster/Avoid.png",
    "https://mobalytics.gg/poe-2/guides/the-trialmaster",
    "Gameplay screenshot via Mobalytics · Game © Grinding Gear Games",
    "a130014d3ad59bb5880b8acb741cfdd667807cc887067f4ef6fdef2dac1a8f81",
  ],
  [
    "The King in the Mists",
    "campaign:1:The King in the Mists:Freythorn",
    campaignStills + "pt-a1-king-in-the-mists.webp",
    campaignGuide,
    "Freythorn gameplay via PoE2 Forge · Game © Grinding Gear Games",
    "26ad43c93e3166012d7e67bdc9455ebbfbc883da3005bfedf0e3e304cd14f9c2",
  ],
  [
    "Count Geonor",
    "campaign:1:Count Geonor:Ogham Manor",
    campaignStills + "pt-a1-count-geonor-human.webp",
    campaignGuide,
    "Ogham Manor gameplay via PoE2 Forge · Game © Grinding Gear Games",
    "908219c85fcfafabe65826a5003c12c51ca313772fc2a82b578f030d452e6a89",
  ],
]) {
  match(name, image, source, credit, { id, sha256 });
}
const campaignScreenshots = JSON.parse(
  await fs.readFile("data/reviewed-campaign-screenshots.json", "utf8"),
);
for (const { id, name, file, sha256 } of campaignScreenshots) {
  assert.match(file, /^act[56]-[a-z0-9-]+$/);
  assert.match(sha256, /^[a-f0-9]{64}$/);
  const source = new URL(
    "/guides/path-of-exile-2-act-" + file[3] + "-walkthrough/",
    campaignGuide,
  ).href;
  match(
    name,
    campaignStills + file + ".webp",
    source,
    "Gameplay screenshot via PoE2 Forge · Game © Grinding Gear Games",
    { id, sha256 },
  );
}
assert.ok(results.size >= 12);
const file = root + "boss-audit.json";
await fs.writeFile(
  file + ".tmp",
  JSON.stringify({ snapshot, mappings: [...results.values()] }, null, 2) + "\n",
);
await fs.rename(file + ".tmp", file);
console.log(`${results.size} named encounter images matched for localhost`);
