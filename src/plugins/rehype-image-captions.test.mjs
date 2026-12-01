import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import rehypeImageCaptions from "./rehype-image-captions.mjs";

const processor = await createMarkdownProcessor({
  rehypePlugins: [rehypeImageCaptions],
});
const render = async (source) => (await processor.render(source)).code;

test("image captions work with or without a blank line and preserve links", async () => {
  for (const separator of ["\n", "\n\n"]) {
    const html = await render(`![Description](/image.png)${separator}*Caption with a [source](https://example.com).*`);
    assert.match(html, /<figure class="image-figure"><img[^>]+alt="Description"/);
    assert.match(html, /<figcaption><em>Caption with a <a href="https:\/\/example.com">source<\/a>\.<\/em><\/figcaption><\/figure>/);
    assert.doesNotMatch(html, /<p>/);
  }
});

test("a captioned image following prose is split out without centering the prose", async () => {
  const html = await render("Keep this prose.![Diagram](/image.png)\n*Caption.*");
  assert.match(html, /^<p>Keep this prose\.<\/p><figure/);
  assert.match(html, /<figcaption><em>Caption\.<\/em><\/figcaption>/);
});

test("linked images, consecutive figures, and images without captions work", async () => {
  const html = await render("[![One](/one.png)](https://example.com)\n\n*Caption.*\n\n![Two](/two.png)\n\nNormal paragraph.");
  assert.equal((html.match(/<figure /g) ?? []).length, 2);
  assert.equal((html.match(/<figcaption>/g) ?? []).length, 1);
  assert.match(html, /<figure[^>]*><a href="https:\/\/example.com"><img/);
  assert.match(html, /<p>Normal paragraph\.<\/p>/);
});

test("ordinary emphasis and inline images are left alone", async () => {
  const html = await render("*An ordinary italic paragraph.*\n\nText ![icon](/icon.png) *more text*.\n\n`![code](/image.png)`");
  assert.doesNotMatch(html, /<figure|<figcaption/);
  assert.match(html, /<p><em>An ordinary italic paragraph\.<\/em><\/p>/);
});

test("the current Tokenomics post renders all four existing captions as figures", async () => {
  const source = await readFile(new URL("../content/posts/tokenomics.md", import.meta.url), "utf8");
  const html = await render(source);
  assert.equal((html.match(/<img /g) ?? []).length, 6);
  assert.equal((html.match(/<figure /g) ?? []).length, 4);
  assert.equal((html.match(/<figcaption>/g) ?? []).length, 4);
});
