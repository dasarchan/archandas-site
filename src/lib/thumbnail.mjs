import path from "node:path";
import { realpath, readFile } from "node:fs/promises";
import sharp from "sharp";
import { escapeXml } from "./feed.mjs";

async function openCover(src, publicDirectory = path.resolve("public")) {
  const root = await realpath(path.join(publicDirectory, "images"));
  const pathname = decodeURIComponent(new URL(src, "https://archandas.com").pathname);
  const file = await realpath(path.join(publicDirectory, pathname));
  if (!file.startsWith(root + path.sep)) throw new Error("Cover image must be inside public/images.");
  return sharp(await readFile(file)).rotate();
}

export async function createThumbnail(src, publicDirectory) {
  const image = await openCover(src, publicDirectory);
  return image
    .resize({ width: 960, height: 960, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}

async function typeset(value, style, file, size, maxHeight) {
  const fontfile = path.resolve("public/fonts/linux-libertine", file);
  for (;;) {
    const text = sharp({ text: {
      text: escapeXml(value), font: `Linux Libertine O,serif ${style} ${size}`, fontfile,
      width: 640, wrap: "word-char", rgba: true,
    } });
    const { height } = await text.metadata();
    if (height <= maxHeight || size <= 16) {
      return text.resize({ height: maxHeight, withoutEnlargement: true })
        .png().toBuffer({ resolveWithObject: true });
    }
    size = Math.floor(size * 0.88);
  }
}

export async function createShareImage(src, { title, description }, publicDirectory) {
  const cover = await openCover(src, publicDirectory);
  const poster = await cover.resize({ width: 420, height: 550, fit: "contain", background: "white" })
    .png().toBuffer();
  const byline = await typeset("Dispatches from Archan", "", "LinLibertine_R.otf", 34, 50);
  const headline = await typeset(title, "Bold", "LinLibertine_RB.otf", 82, 210);
  const subtitle = description.trim()
    ? await typeset(description, "Italic", "LinLibertine_RI.otf", 48, 180)
    : undefined;
  const rule = { create: { width: 640, height: 2, channels: 3, background: "black" } };
  // Center the text block and keep the full poster inside a 2:1 preview crop.
  const blockHeight = byline.info.height + 64 + headline.info.height + (subtitle ? 28 + subtitle.info.height : 0);
  const top = Math.round((630 - blockHeight) / 2);
  const lineY = top + byline.info.height + 20;
  const layers = [
    { input: poster, left: 38, top: 40 },
    { input: byline.data, left: 500, top },
    { input: rule, left: 500, top: lineY },
    { input: headline.data, left: 500, top: lineY + 44 },
  ];
  if (subtitle) layers.push({ input: subtitle.data, left: 500, top: lineY + 44 + headline.info.height + 28 });
  return sharp({ create: { width: 1200, height: 630, channels: 3, background: "white" } })
    .composite(layers)
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer();
}
