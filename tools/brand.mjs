import sharp from "sharp";
import fs from "node:fs";
const logo = "public/images/logo.png";
await sharp(logo).resize(180).png().toFile("app/apple-icon.png");
const sizes = [16, 32, 48, 64, 128, 256];
const frames = await Promise.all(
  sizes.map((size) => sharp(logo).resize(size).png().toBuffer()),
);
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
frames.forEach((frame, i) => {
  const start = 6 + 16 * i;
  header[start] = header[start + 1] = sizes[i] % 256;
  header.writeUInt16LE(1, start + 4);
  header.writeUInt16LE(32, start + 6);
  header.writeUInt32LE(frame.length, start + 8);
  header.writeUInt32LE(offset, start + 12);
  offset += frame.length;
});
fs.writeFileSync("app/favicon.ico", Buffer.concat([header, ...frames]));
if (fs.existsSync("proof/classes.png"))
  await sharp("proof/classes.png")
    .webp({ quality: 90 })
    .toFile("public/images/classes.webp");
