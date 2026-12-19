import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import os from "node:os";
import { mkdtemp, mkdir, writeFile, rm, symlink } from "node:fs/promises";
import sharp from "sharp";
import { createShareImage, createThumbnail } from "./thumbnail.mjs";

test("wide share previews retain both ends of a portrait poster", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "dispatch-share-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "images"));
  await sharp({ create: { width: 400, height: 500, channels: 3, background: "white" } })
    .extend({ top: 50, bottom: 50, background: "black" })
    .png().toFile(path.join(root, "images", "poster.png"));
  const data = { title: "Research & development: <new> " + "long title ".repeat(8), description: "A < B & C > D" };
  const preview = await createShareImage("/images/poster.png", data, root);
  const { format, width, height } = await sharp(preview).metadata();
  assert.deepEqual([format, width, height], ["jpeg", 1200, 630]);
  const pixels = await sharp(preview).greyscale().raw().toBuffer();
  assert.ok(pixels[50 * width + 248] < 10);
  assert.ok(pixels[580 * width + 248] < 10);
  assert.ok(pixels[50 * width + 10] > 245);
  const revised = await createShareImage("/images/poster.png", { ...data, description: "Another tagline" }, root);
  assert.notDeepEqual(preview, revised);
});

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
