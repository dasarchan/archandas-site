import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import os from "node:os";
import { mkdtemp, mkdir, writeFile, rm, symlink } from "node:fs/promises";
import { exportPost, writePost, readPost, validateMetadata } from "./export.mjs";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkMath from "remark-math";
import { visit } from "unist-util-visit";
import { getPostImage } from "../../src/lib/post-image.mjs";
import { createMarkdownProcessor } from "@astrojs/markdown-remark";

const data = { title: "A post", description: "A description", pubDate: "2026-11-21", draft: true, blogSlug: "a-post", blogSourceHash: "private-hash" };
async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "blog-export-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "Blog"));
  await mkdir(path.join(root, "Attachments"));
  await writeFile(path.join(root, "Blog/a-post.md"), "");
  return { vaultRoot: root, repoPath: root, notePath: "Blog/a-post.md", files: ["Blog/a-post.md"] };
}

test("exports a draft without private metadata or changes to code", async (t) => {
  const request = await fixture(t);
  const result = await exportPost({ ...request, source: writePost(data, "A ++[link](https://example.com)++ and `![[private.png]]`.\n") });
  const post = readPost(result.content);
  assert.equal(post.data.draft, false);
  assert.equal(post.data.blogSourceHash, undefined);
  assert.equal(post.data.blogSlug, undefined);
  assert.match(post.body, /\+\+\[link\]/);
  assert.match(post.body, /`!\[\[private.png\]\]`/);
  assert.equal(result.assets.size, 0);
});

test("TL;DR is optional, independent of the description and separate from the article body", async (t) => {
  const request = await fixture(t);
  for (const tldr of [undefined, null, "", "   ", "  Summary: A & B  "]) {
    const source = writePost({ ...data, tldr }, "First paragraph.\n");
    const result = readPost((await exportPost({ ...request, source })).content);
    assert.equal(result.data.tldr, tldr?.trim() || undefined);
    assert.equal(result.data.description, data.description);
    assert.equal(result.body, "First paragraph.\n");
  }
  assert.throws(() => validateMetadata({ ...data, tldr: ["text"] }), /TL;DR/);
});

test("exports only referenced attachments with stable hashed URLs", async (t) => {
  const request = await fixture(t);
  await writeFile(path.join(request.vaultRoot, "Attachments/image.png"), "image data");
  await writeFile(path.join(request.vaultRoot, "Attachments/private.png"), "private");
  const result = await exportPost({ ...request, files: [...request.files, "Attachments/image.png", "Attachments/private.png"], source: writePost(data, "![[image.png]]\n\n![same](../Attachments/image.png)\n") });
  assert.equal(result.assets.size, 1);
  assert.match(result.content, /\/images\/blog\/a-post\/[a-f0-9]{20}\.png/);
  assert.doesNotMatch(result.content, /private|Attachments/);
});

test("a cover added in Obsidian survives export and becomes the feed image", async (t) => {
  const request = await fixture(t);
  await writeFile(path.join(request.vaultRoot, "Attachments/cover.png"), "cover image");
  for (const markdown of ["![[cover.png]]", "![Poster](../Attachments/cover.png)"]) {
    const result = await exportPost({
      ...request, files: [...request.files, "Attachments/cover.png"],
      source: writePost(data, `${markdown}\n\n## Introduction\n\nArticle text.\n`),
    });
    const cover = getPostImage(readPost(result.content));
    assert.equal(cover.local, true);
    assert.match(cover.src, /^\/images\/blog\/a-post\/[a-f0-9]{20}\.png$/);
    assert.match(cover.thumbnail, /^\/post-images\/[a-f0-9]{20}\.jpg$/);
    assert.equal(result.assets.size, 1);
  }
});

test("rejects symlink escapes and does not read private external files", async (t) => {
  const request = await fixture(t);
  const outside = await mkdtemp(path.join(os.tmpdir(), "blog-outside-test-"));
  t.after(() => rm(outside, { recursive: true, force: true }));
  await writeFile(path.join(outside, "secret.png"), "secret");
  await symlink(path.join(outside, "secret.png"), path.join(request.vaultRoot, "Attachments/escape.png"));
  await assert.rejects(exportPost({ ...request, files: [...request.files, "Attachments/escape.png"], source: writePost(data, "![[escape.png]]") }), /outside the vault/);
});

test("rejects private notes, unpublished links, and embedded notes", async (t) => {
  const request = await fixture(t);
  await writeFile(path.join(request.vaultRoot, "Private.md"), "private");
  await writeFile(path.join(request.vaultRoot, "Blog/draft.md"), writePost({ ...data, blogSlug: "draft" }, "draft"));
  const files = [...request.files, "Private.md", "Blog/draft.md"];
  await assert.rejects(exportPost({ ...request, files, source: writePost(data, "[[Private]]") }), /private note/);
  await assert.rejects(exportPost({ ...request, files, source: writePost(data, "[[draft]]") }), /unpublished draft/);
  await assert.rejects(exportPost({ ...request, files, source: writePost(data, "![[draft]]") }), /Embedded notes/);
});

test("converts published blog links and rejects duplicate attachment basenames", async (t) => {
  const request = await fixture(t);
  await writeFile(path.join(request.vaultRoot, "Blog/other.md"), writePost({ ...data, blogSlug: "other", draft: false }, "published"));
  const result = await exportPost({ ...request, files: [...request.files, "Blog/other.md"], source: writePost(data, "[[other#section|Read more]]") });
  assert.match(result.content, /\[Read more\]\(\/blog\/other\/#section\)/);
  await mkdir(path.join(request.vaultRoot, "Another"));
  await writeFile(path.join(request.vaultRoot, "Another/image.png"), "one");
  await writeFile(path.join(request.vaultRoot, "Attachments/image.png"), "two");
  await assert.rejects(exportPost({ ...request, files: [...request.files, "Another/image.png", "Attachments/image.png"], source: writePost(data, "![[image.png]]") }), /Ambiguous/);
});

test("Obsidian footnotes render with shared references and individual return links", async (t) => {
  const request = await fixture(t);
  const body = "First[^1], again[^1] and another[^2].\n\n[^1]: A *paper*.\n[^2]: https://example.com/source\n";
  const result = await exportPost({ ...request, source: writePost(data, body) });
  const renderer = await createMarkdownProcessor();
  const { code } = await renderer.render(readPost(result.content).body);
  assert.doesNotMatch(code, /\[\^/);
  assert.equal(code.match(/data-footnote-ref=/g)?.length, 3);
  assert.equal(code.match(/data-footnote-backref=/g)?.length, 3);
  assert.equal(code.match(/<li /g)?.length, 2);
  assert.match(code, /A <em>paper<\/em>/);
  assert.match(code, /href="https:\/\/example.com\/source"/);
});

test("validates publishing metadata", () => {
  assert.throws(() => validateMetadata({ ...data, description: "" }), /description/);
  assert.throws(() => validateMetadata({ ...data, pubDate: "2026-02-30" }), /publish date/);
  assert.throws(() => validateMetadata({ ...data, tags: "tag" }), /Tags/);
});

test("preserves inline and display LaTeX, literal currency, and code when publishing", async (t) => {
  const request = await fixture(t);
  const body = String.raw`Inline $x_i^2 + \frac{1}{2}$ with a price of \$30.

$$
\text{Price per barrel} = \text{WTI} + \$2
$$

Literal code: \`$not_math$\`.
`.replaceAll("\\`", "`");
  const result = await exportPost({ ...request, source: writePost(data, body) });
  const parser = unified().use(remarkParse).use(remarkMath);
  const extract = (markdown) => {
    const nodes = [];
    visit(parser.parse(markdown), (node) => {
      if (["math", "inlineMath", "inlineCode", "text"].includes(node.type)) nodes.push([node.type, node.value]);
    });
    return nodes;
  };
  assert.deepEqual(extract(readPost(result.content).body), extract(body));
  assert.equal(extract(body).filter(([type]) => type === "inlineMath").length, 1);
  assert.equal(extract(body).filter(([type]) => type === "math").length, 1);
});
