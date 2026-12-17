import test from "node:test";
import assert from "node:assert/strict";
import { getPostImage } from "./post-image.mjs";

test("a leading image becomes a cover, even when followed by a caption", () => {
  const cover = getPostImage({ body: '\n![A poster](/images/poster.png "Title")\n*Caption.*\n\n## Introduction' });
  assert.equal(cover.src, "/images/poster.png");
  assert.equal(cover.alt, "A poster");
  assert.match(cover.thumbnail, /^\/post-images\/[a-f0-9]{20}\.jpg$/);
  assert.equal(cover.local, true);
});

test("linked images and reference-style Markdown covers work", () => {
  assert.equal(getPostImage({ body: "[![Poster](/images/poster.png)](https://example.com)" }).src, "/images/poster.png");
  assert.equal(getPostImage({ body: "![Poster][cover]\n\n[cover]: /images/poster.png" }).src, "/images/poster.png");
});

test("body illustrations, code examples and text-only posts do not become covers", () => {
  for (const body of ["", "## Heading\n\n![](/images/chart.png)", "Introduction.\n\n![](/images/chart.png)", "Text ![](/images/chart.png)", "```md\n![](/images/chart.png)\n```", "<img src='/images/chart.png'>"]) {
    assert.equal(getPostImage({ body }), undefined);
  }
});

test("replacement images get fresh URLs so feed readers do not reuse old covers", () => {
  const first = getPostImage({ body: "![](/images/first.png)" });
  const second = getPostImage({ body: "![](/images/replacement.png)" });
  assert.notEqual(first.thumbnail, second.thumbnail);
  assert.equal(first.thumbnail, getPostImage({ body: "![](/images/first.png)" }).thumbnail);
});

test("remote HTTPS covers work, but unsafe and private image URLs are ignored", () => {
  const remote = getPostImage({ body: "![Poster](https://example.com/poster.jpg)" });
  assert.equal(remote.local, false);
  assert.equal(remote.thumbnail, remote.src);
  for (const src of ["javascript:alert", "data:image/png;base64,abc", "../Attachments/private.png", "/images/../private.png", "https://[invalid"]) {
    assert.equal(getPostImage({ body: `![](${src})` }), undefined);
  }
});
