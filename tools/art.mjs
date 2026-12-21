import sharp from "sharp";
for (let [i, names, cols, rows] of [
  [0, ["hero"], 1, 1],
  [1, ["builds", "ranger-wide", "database", "items"], 1, 4],
  [
    2,
    "warrior ranger sorceress witch monk mercenary huntress druid templar shadow passives helmet skill-gems support-gems bosses currency".split(
      " ",
    ),
    4,
    4,
  ],
]) {
  const s = sharp("proof/a" + i + ".png"),
    m = await s.metadata(),
    width = Math.floor(m.width / cols),
    height = Math.floor(m.height / rows);
  for (let [j, name] of names.entries())
    await s
      .clone()
      .extract({
        left: (j % cols) * width + 3,
        top: Math.floor(j / cols) * height + 3,
        width: width - 6,
        height: height - 6,
      })
      .webp({ quality: 91 })
      .toFile("public/images/" + name + ".webp");
}
await sharp("proof/a0.png")
  .resize(1200, 630, { position: "right" })
  .toFile("public/images/og-image.jpg");
