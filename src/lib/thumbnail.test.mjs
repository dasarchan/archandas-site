import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import os from "node:os";
import { mkdtemp, mkdir, writeFile, rm, symlink } from "node:fs/promises";
import sharp from "sharp";
import { createThumbnail } from "./thumbnail.mjs";

test("thumbnails preserve the complete image and never enlarge small originals", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "blog-thumbnail-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "images"));
  for (const [width, height, expectedWidth, expectedHeight] of [[1024, 1536, 640, 960], [1200, 600, 960, 480], [50, 75, 50, 75]]) {
    const input = await sharp({ create: { width, height, channels: 4, background: "transparent" } }).png().toBuffer();
    await writeFile(path.join(root, "images", "poster.png"), input);
    const result = await createThumbnail("/images/poster.png", root);
    const metadata = await sharp(result).metadata();
    assert.equal(metadata.format, "jpeg");
    assert.equal(metadata.width, expectedWidth);
    assert.equal(metadata.height, expectedHeight);
  }
});

test("thumbnail generation cannot read outside public/images, including symlinks", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "blog-thumbnail-private-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "images"));
  await writeFile(path.join(root, "private.png"), "private");
  await symlink(path.join(root, "private.png"), path.join(root, "images/escape.png"));
  await assert.rejects(createThumbnail("/images/../private.png", root), /inside public\/images/);
  await assert.rejects(createThumbnail("/images/escape.png", root), /inside public\/images/);
});
