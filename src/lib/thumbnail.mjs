import path from "node:path";
import { realpath, readFile } from "node:fs/promises";
import sharp from "sharp";

export async function createThumbnail(src, publicDirectory = path.resolve("public")) {
  const root = await realpath(path.join(publicDirectory, "images"));
  const pathname = decodeURIComponent(new URL(src, "https://archandas.com").pathname);
  const file = await realpath(path.join(publicDirectory, pathname));
  if (!file.startsWith(root + path.sep)) throw new Error("Cover image must be inside public/images.");
  return sharp(await readFile(file))
    .rotate()
    .resize({ width: 480, height: 480, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}
