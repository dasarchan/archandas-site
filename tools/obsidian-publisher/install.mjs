import path from "node:path";
import { fileURLToPath } from "node:url";
import { readdir, readFile, writeFile, mkdir, copyFile, access } from "node:fs/promises";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkStringify from "remark-stringify";
import remarkMath from "remark-math";
import { visit } from "unist-util-visit";
import { readPost, writePost, hash, within } from "./export.mjs";

const directory = path.dirname(fileURLToPath(import.meta.url));
const project = path.resolve(directory, "../..");
const vault = path.resolve(process.argv[2] ?? "/Users/archandas/Desktop/obsidian/writings");
const exists = async (name) => access(name).then(() => true, () => false);
const nodePath = await exists("/opt/homebrew/bin/node") ? "/opt/homebrew/bin/node" : process.execPath;
async function readSettings(name, fallback) {
  try { return JSON.parse(await readFile(path.join(vault, ".obsidian", name), "utf8")); }
  catch (error) { if (error.code === "ENOENT") return fallback; throw error; }
}
async function settings(name, value) { await writeFile(path.join(vault, ".obsidian", name), JSON.stringify(value, null, 2) + "\n"); }

await mkdir(path.join(vault, ".obsidian/plugins/archandas-blog"), { recursive: true });
await mkdir(path.join(vault, "Blog"), { recursive: true });
await mkdir(path.join(vault, "Attachments/Website"), { recursive: true });
await mkdir(path.join(vault, "Templates"), { recursive: true });
for (const file of ["main.js", "styles.css", "manifest.json"]) {
  await copyFile(path.join(directory, file), path.join(vault, ".obsidian/plugins/archandas-blog", file));
}
await writeFile(path.join(vault, ".obsidian/plugins/archandas-blog/data.json"), JSON.stringify({ repoPath: project, nodePath }, null, 2) + "\n");

const imported = [];
for (const filename of await readdir(path.join(project, "src/content/posts"))) {
  if (!filename.endsWith(".md")) continue;
  const target = path.join(vault, "Blog", filename);
  if (await exists(target)) continue;
  const source = await readFile(path.join(project, "src/content/posts", filename), "utf8");
  const { data, body } = readPost(source);
  const processor = unified().use(remarkParse).use(remarkMath).use(remarkStringify, { bullet: "-", fences: true });
  const tree = processor.parse(body);
  const assets = [];
  visit(tree, (node) => { if ((node.type === "image" || node.type === "definition") && node.url?.startsWith("/images/")) assets.push(node); });
  for (const node of assets) {
    const file = await within(path.join(project, "public"), path.join(project, "public", decodeURIComponent(node.url)));
    const relative = `Attachments/Website/${node.url.slice(1)}`;
    const destination = path.join(vault, relative);
    await mkdir(path.dirname(destination), { recursive: true });
    if (!await exists(destination)) await copyFile(file, destination);
    node.url = "../" + relative;
  }
  const slug = filename.slice(0, -3);
  await writeFile(target, writePost({ ...data, draft: data.draft ?? false, blogSlug: slug, blogSourceHash: hash(source) }, processor.stringify(tree)), { flag: "wx" });
  imported.push(filename);
}

const app = await readSettings("app.json", {});
await settings("app.json", { ...app, useMarkdownLinks: true, newLinkFormat: "relative", attachmentFolderPath: "Attachments", showUnsupportedFiles: false });
await settings("appearance.json", { ...await readSettings("appearance.json", {}), showRibbon: true });
const enabled = await readSettings("community-plugins.json", []);
if (!enabled.includes("archandas-blog")) enabled.push("archandas-blog");
await settings("community-plugins.json", enabled);
await settings("templates.json", { ...await readSettings("templates.json", {}), folder: "Templates" });
const template = path.join(vault, "Templates/Blog post.md");
if (!await exists(template)) await writeFile(template, writePost({ title: "", description: "", tldr: "", pubDate: "{{date:YYYY-MM-DD}}", draft: true, tags: [], blogSlug: "" }, "\n"));
const guide = path.join(vault, "Blog publishing.md");
if (!await exists(guide)) await copyFile(path.join(directory, "VAULT-GUIDE.md"), guide);
console.log(JSON.stringify({ vault, imported, plugin: "archandas-blog" }, null, 2));
