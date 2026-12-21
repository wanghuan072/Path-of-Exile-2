import { chromium } from "playwright";
import sharp from "sharp";
import fs from "node:fs";
const a = JSON.parse(
  fs.readFileSync(
    "data/releases/" +
      JSON.parse(fs.readFileSync("data/active.json")).id +
      "/catalog.json",
  ),
);
const urls = [
  "/",
  "/builds",
  "/builds/ice-shot-deadeye",
  "/classes",
  "/classes/ranger",
  "/skill-tree?node=30",
  "/skill-tree/passives/gathering-winds",
  "/database",
  "/database/items",
  "/database/items/goldrim",
  ...[
    "skill-gems",
    "support-gems",
    "currency",
    "bosses",
    "modifiers",
    "guides",
    "updates",
  ].flatMap((k) => {
    let e = a.entries.find(
      (e) => e.kind === k && (k !== "skill-gems" || e.name === "Ice Shot"),
    );
    return [e.href.slice(0, e.href.lastIndexOf("/")), e.href];
  }),
  "/about",
  "/contact",
  "/terms",
  "/privacy",
];
const browser = await chromium.launch({ channel: "chrome" }),
  report = [];
try {
  for (const width of [1440, 1024, 768, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.on("pageerror", (e) => console.log("error", e.message.slice(0, 180)));
    for (const [i, url] of urls.entries()) {
      if (i && [1024, 768].includes(width)) continue;
      const path = "proof/" + width + "-" + i;
      try {
        const r = await page.goto(
          (process.env.SITE_URL || "http://localhost:3000") + url,
          { timeout: 25000 },
        );
        await page.locator("h1").first().waitFor({ timeout: 4000 });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout([2, 4, 5, 6].includes(i) ? 1300 : 250);
        const result = await page.evaluate(() => [
          document.body.scrollWidth,
          document.querySelectorAll("h1").length,
          document.title,
        ]);
        report.push([width, i, url, r.status(), ...result]);
        console.log(width, i, r.status(), result[0]);
        await page.addStyleTag({
          content: "nextjs-portal{display:none!important}",
        });
        const shot = await page.screenshot({
          fullPage: true,
          path: path + ".png",
        });
        await sharp(shot)
          .resize(width === 390 ? 135 : 310)
          .jpeg()
          .toFile(path + ".jpg");
      } catch (e) {
        console.log(url, e.message.slice(0, 180));
      }
    }
    await page.close();
  }
} finally {
  fs.writeFileSync("proof/screens.json", JSON.stringify(report, null, 2));
  await browser.close();
}
