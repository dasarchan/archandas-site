import path from "node:path";
import { createHash } from "node:crypto";
import { readFile, realpath } from "node:fs/promises";
import { parse, stringify } from "yaml";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkStringify from "remark-stringify";
import remarkMath from "remark-math";
import { findAndReplace } from "mdast-util-find-and-replace";
import { visit } from "unist-util-visit";

export const hash = (data) => createHash("sha256").update(data).digest("hex");

export function readPost(source) {
  const match = source.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) throw new Error("Add the post properties first (use New blog post).");
  const data = parse(match[1]);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid post properties.");
  return { data, body: source.slice(match[0].length) };
}

export function writePost(data, body) {
  return `---\n${stringify(data).trimEnd()}\n---\n${body}`;
}

export function validateSlug(slug) {
  if (typeof slug !== "string" || !/^[a-z0-9][a-z0-9_-]*$/.test(slug)) {
    throw new Error("The URL name must use lowercase letters, numbers, hyphens, or underscores.");
  }
  return slug;
}

export async function within(root, target) {
  const [base, file] = await Promise.all([realpath(root), realpath(target)]);
  if (file !== base && !file.startsWith(base + path.sep)) throw new Error("A file points outside the vault.");
  return file;
}

export function validateMetadata(data) {
  for (const key of ["title", "description"]) {
    if (typeof data[key] !== "string" || !data[key].trim()) throw new Error(`Please fill in the ${key}.`);
  }
  if (data.tldr != null && typeof data.tldr !== "string") {
    throw new Error("The TL;DR must be plain text.");
  }
  const date = String(data.pubDate ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(date).toISOString().slice(0, 10) !== date) {
    throw new Error("Choose a valid publish date.");
  }
  if (data.tags !== undefined && (!Array.isArray(data.tags) || data.tags.some((t) => typeof t !== "string"))) {
    throw new Error("Tags must be a list of text values.");
  }
}

function splitReference(url) {
  const index = url.search(/[?#]/);
  return index < 0 ? [url, ""] : [url.slice(0, index), url.slice(index)];
}

export async function exportPost({ source, notePath, vaultRoot, files, repoPath, renameTo }) {
  const { data, body } = readPost(source);
  validateMetadata(data);
  const slug = validateSlug(renameTo ?? data.blogSlug);
  if (!notePath.startsWith("Blog/") || !notePath.endsWith(".md")) throw new Error("Select a Markdown post inside Blog.");
  await within(path.join(vaultRoot, "Blog"), path.join(vaultRoot, notePath));
  const processor = unified().use(remarkParse).use(remarkGfm).use(remarkMath).use(remarkStringify, { bullet: "-", fences: true });
  const tree = processor.parse(body);
  // Resolve Obsidian links on text nodes only, leaving code and ordinary Markdown intact.
  findAndReplace(tree, [/(!?)\[\[([^\]\n]+)\]\]/g, (_, embed, target) => {
    const [reference, alias] = target.split("|");
    if (embed) return { type: "image", url: reference, alt: /^\d+(x\d+)?$/.test(alias ?? "") ? "" : (alias ?? path.basename(reference)), title: null };
    return { type: "link", url: reference, children: [{ type: "text", value: alias ?? reference }], title: null };
  }]);
  const nodes = [];
  visit(tree, (node) => { if (node.type === "image" || node.type === "link" || node.type === "definition") nodes.push(node); });
  const assets = new Map();
  const knownFiles = new Set(files);
  for (const node of nodes) {
    if (/^https?:\/\//i.test(node.url) || /^mailto:/i.test(node.url) || node.url.startsWith("#")) continue;
    if (/^[a-z][a-z0-9+.-]*:/i.test(node.url)) throw new Error(`Unsupported link: ${node.url}`);
    const [raw, suffix] = splitReference(node.url);
    const target = decodeURIComponent(raw);
    if (target.startsWith("/") && node.type !== "image") continue;
    let relative;
    for (const candidate of [path.posix.normalize(path.posix.join(path.posix.dirname(notePath), target)), path.posix.normalize(target)]) {
      if (knownFiles.has(candidate)) { relative = candidate; break; }
      if (knownFiles.has(candidate + ".md")) { relative = candidate + ".md"; break; }
    }
    if (!relative && !target.startsWith("/")) {
      const matches = files.filter((file) => file.endsWith("/" + target) || path.posix.basename(file) === target || path.posix.basename(file, ".md") === target);
      if (matches.length > 1) throw new Error(`Ambiguous attachment or note: ${target}. Use its full vault path.`);
      relative = matches[0];
    }
    if (relative?.endsWith(".md")) {
      if (node.type === "image") throw new Error("Embedded notes are not supported. Link to the post instead.");
      if (!relative.startsWith("Blog/")) throw new Error(`This link points to a private note: ${target}`);
      const linkedPath = await within(vaultRoot, path.join(vaultRoot, relative));
      const linked = readPost(await readFile(linkedPath, "utf8")).data;
      if (linked.draft !== false) throw new Error(`This link points to an unpublished draft: ${target}`);
      node.url = `/blog/${validateSlug(linked.blogSlug)}/${suffix}`;
      continue;
    }
    let buffer;
    if (relative) buffer = await readFile(await within(vaultRoot, path.join(vaultRoot, relative)));
    else if (target.startsWith("/images/")) {
      buffer = await readFile(await within(path.join(repoPath, "public/images"), path.join(repoPath, "public", target)));
    } else throw new Error(`Cannot find attachment or note: ${target}`);
    const extension = path.extname(relative ?? target).toLowerCase();
    if (![".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".svg", ".pdf", ".mp3", ".mp4", ".webm"].includes(extension)) {
      throw new Error(`Unsupported attachment type: ${extension}`);
    }
    if (buffer.length > 25 * 1024 * 1024) throw new Error("An attachment is over 25 MB. Please reduce its size.");
    const filename = `${hash(buffer).slice(0, 20)}${extension}`;
    const assetPath = `public/images/blog/${slug}/${filename}`;
    assets.set(assetPath, buffer);
    node.url = `/images/blog/${slug}/${filename}${suffix}`;
  }
  const metadata = {
    title: data.title.trim(), description: data.description.trim(),
    ...(data.tldr?.trim() ? { tldr: data.tldr.trim() } : {}),
    pubDate: String(data.pubDate),
    ...(data.updatedDate ? { updatedDate: String(data.updatedDate) } : {}),
    draft: false, tags: data.tags ?? [],
  };
  return { slug, title: metadata.title, sourceHash: data.blogSourceHash, content: writePost(metadata, processor.stringify(tree)), assets };
}
