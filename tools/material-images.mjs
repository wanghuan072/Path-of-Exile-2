import fs from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createHash } from "node:crypto";
import sharp from "sharp";
const read = (f) => JSON.parse(fs.readFileSync(f));
const { id } = read("data/active.json"),
  b = read("data/raw/" + id + "/base_items.min.json"),
  file = "data/artwork/entities.json",
  art = read(file);
const jobs = Object.entries(b).filter(
    ([, v]) =>
      v.release_state === "released" &&
      ["Omen", "SoulCore"].includes(v.item_class),
  ),
  cache = new Map();
let count = 0,
  failed = 0;
async function worker() {
  while (jobs.length) {
    const [key, e] = jobs.shift(),
      target = "bulk:repoe:item:" + key;
    if (art[target] || !e.visual_identity?.dds_file?.endsWith(".dds")) continue;
    const source =
      "https://repoe-fork.github.io/poe2/" +
      e.visual_identity.dds_file.slice(0, -4) +
      ".webp";
    if (!source.startsWith("https://repoe-fork.github.io/poe2/Art/")) continue;
    try {
      if (!cache.has(source))
        cache.set(
          source,
          promisify(execFile)("curl", ["-fsSL", "--max-time", "12", source], {
            encoding: "buffer",
          }),
        );
      const { stdout } = await cache.get(source),
        { format, width, height } = await sharp(stdout).metadata();
      if (format !== "webp" || width < 20 || height < 20) continue;
      const src =
        "/images/game/" +
        createHash("sha256").update(stdout).digest("hex") +
        ".webp";
      if (!fs.existsSync("public" + src))
        fs.writeFileSync("public" + src, stdout);
      art[target] = {
        name: e.name,
        kind: "currency",
        credit: "Game artwork © Grinding Gear Games",
        source,
        width,
        height,
        src,
      };
      count++;
    } catch {
      failed++;
    }
  }
}
await Promise.all(Array.from({ length: 4 }, worker));
if(failed)throw Error("Unverified material downloads: "+failed);
fs.writeFileSync(file + ".tmp", JSON.stringify(art) + "\n");
fs.renameSync(file + ".tmp", file);
console.log({ count, failed });
