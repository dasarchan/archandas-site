import test from "node:test";
import assert from "node:assert/strict";
import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import rehypeImageCaptions from "./rehype-image-captions.mjs";
import rehypePostCover from "./rehype-post-cover.mjs";
import { getPostImage } from "../lib/post-image.mjs";

const processor = await createMarkdownProcessor({
  rehypePlugins: [rehypeImageCaptions, rehypePostCover],
});
const render = (body, path = "../content/posts/example.md") =>
  processor.render(body, { fileURL: new URL(path, import.meta.url) });

test("the title gets the feed poster, leaving the rest of the article intact", async () => {
  const body = "![Cover](/images/poster.png)\n\n## Introduction\n\n![Chart](/images/chart.png)\n*Source.*";
  const { code, metadata } = await render(body);
  const cover = metadata.frontmatter.articleCover;
  assert.equal(cover.thumbnail, getPostImage({ body }).thumbnail);
  assert.equal(cover.href, "/images/poster.png");
  assert.equal(cover.alt, "Cover");
  assert.doesNotMatch(code, /poster\.png/);
  assert.match(code, /Introduction/);
  assert.match(code, /chart\.png/);
  assert.match(code, /<figcaption><em>Source\.<\/em><\/figcaption>/);
});

test("a linked poster keeps its link and formatted caption in the header", async () => {
  const { code, metadata } = await render("[![Poster](/images/p.png)](/source/)\n*By [Artist](/artist/).*\n\nText.");
  const cover = metadata.frontmatter.articleCover;
  assert.equal(cover.href, "/source/");
  assert.match(cover.caption, /<figcaption><em>By <a href="\/artist\/">Artist<\/a>\.<\/em><\/figcaption>/);
  assert.equal(code.trim(), "<p>Text.</p>");
});

test("the first paragraph survives a cover with no blank line", async () => {
  const { code, metadata } = await render("![][cover]\nFirst sentence.\n\n[cover]: /images/p.png");
  assert.equal(metadata.frontmatter.articleCover.src, "/images/p.png");
  assert.match(code, /First sentence\./);
  assert.doesNotMatch(code, /<img/);
});

test("non-post pages and posts with illustrations only in the body keep their images", async () => {
  for (const result of [
    await render("![](/images/one.png)", "../pages/about.md"),
    await render("Text.\n\n![](/images/one.png)"),
  ]) {
    assert.equal(result.metadata.frontmatter.articleCover, undefined);
    assert.match(result.code, /<img/);
  }
});
