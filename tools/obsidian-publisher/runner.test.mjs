import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import os from "node:os";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { publish, run } from "./runner.mjs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { hash, writePost } from "./export.mjs";

async function fixture(t, failingBuild = false) {
  const root = await mkdtemp(path.join(os.tmpdir(), "blog-git-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const project = path.join(root, "site");
  const remote = path.join(root, "remote.git");
  const vault = path.join(root, "vault");
  await mkdir(project);
  await mkdir(path.join(vault, "Blog"), { recursive: true });
  await mkdir(path.join(project, "src/content/posts"), { recursive: true });
  await run("git", ["init", "--bare", "--initial-branch=main", remote], root);
  await run("git", ["init", "--initial-branch=main"], project);
  await run("git", ["config", "user.name", "Test Author"], project);
  await run("git", ["config", "user.email", "test@example.invalid"], project);
  await writeFile(path.join(project, "package-lock.json"), "{}");
  await writeFile(path.join(project, ".gitignore"), "node_modules\ndist\n");
  await writeFile(path.join(project, "keep.txt"), "original");
  await run("git", ["add", "."], project);
  await run("git", ["commit", "-m", "Initial"], project);
  await run("git", ["remote", "add", "origin", remote], project);
  await run("git", ["push", "-u", "origin", "main"], project);
  await mkdir(path.join(project, "node_modules/astro/bin"), { recursive: true });
  // A local stand-in keeps these Git transaction tests fast and independent of network access.
  await writeFile(path.join(project, "node_modules/astro/bin/astro.mjs"), failingBuild ? 'process.stderr.write("Build rejected");process.exit(1);' : 'import{mkdir,writeFile}from"node:fs/promises";await mkdir("dist",{recursive:true});await writeFile("dist/index.html","preview");');
  await writeFile(path.join(vault, "Blog/test-post.md"), "");
  const data = { title: "Test post", description: "Testing", pubDate: "2026-11-21", draft: true, blogSlug: "test-post" };
  const request = { vaultRoot: vault, notePath: "Blog/test-post.md", files: ["Blog/test-post.md"], source: writePost(data, "Public article.\n") };
  return { root, project, remote, vault, data, request };
}

test("publishes only the selected article and preserves the original checkout and index", async (t) => {
  const f = await fixture(t);
  await writeFile(path.join(f.project, "keep.txt"), "unpublished code change");
  await run("git", ["add", "keep.txt"], f.project);
  await writeFile(path.join(f.vault, "private.md"), "private vault note");
  const before = await run("git", ["status", "--porcelain"], f.project);
  const result = await publish(f.request, { repoPath: f.project });
  assert.equal(result.changed, true);
  assert.equal(await run("git", ["status", "--porcelain"], f.project), before);
  const names = await run("git", ["--git-dir", f.remote, "ls-tree", "-r", "--name-only", "main"], f.root);
  assert.match(names, /src\/content\/posts\/test-post.md/);
  assert.doesNotMatch(names, /private/);
  const kept = await run("git", ["--git-dir", f.remote, "show", "main:keep.txt"], f.root);
  assert.equal(kept, "original");
  const post = await run("git", ["--git-dir", f.remote, "show", "main:src/content/posts/test-post.md"], f.root);
  assert.match(post, /draft: false/);
  const second = await publish({ ...f.request, source: writePost({ ...f.data, blogSourceHash: result.sourceHash }, "Public article.\n") }, { repoPath: f.project });
  assert.equal(second.changed, false);
});

test("rejects a URL collision or stale source hash without pushing", async (t) => {
  const f = await fixture(t);
  await publish(f.request, { repoPath: f.project });
  const before = await run("git", ["--git-dir", f.remote, "rev-parse", "main"], f.root);
  await assert.rejects(publish(f.request, { repoPath: f.project }), /changed on GitHub/);
  await assert.rejects(publish({ ...f.request, source: writePost({ ...f.data, blogSourceHash: hash("stale") }, "Changed") }, { repoPath: f.project }), /changed on GitHub/);
  assert.equal(await run("git", ["--git-dir", f.remote, "rev-parse", "main"], f.root), before);
});

test("renaming moves the published post, preserves redirects and permits later edits", async (t) => {
  const f = await fixture(t);
  const options = { repoPath: f.project };
  const first = await publish(f.request, options);
  const rename = (from, to, sourceHash) => publish({
    ...f.request, renameFrom: from, renameTo: to,
    source: writePost({ ...f.data, blogSlug: from, blogSourceHash: sourceHash }, "Public article.\n"),
  }, options);
  const second = await rename("test-post", "next", first.sourceHash);
  assert.equal(second.url, "https://archandas.com/blog/next/");
  const last = await rename("next", "last", second.sourceHash);
  const git = (...args) => run("git", ["--git-dir", f.remote, ...args], f.root);
  assert.equal(await git("ls-tree", "-r", "--name-only", "main", "src/content/posts"), "src/content/posts/last.md");
  assert.deepEqual(JSON.parse(await git("show", "main:post-redirects.json")), { "test-post": "last", next: "last" });
  await assert.rejects(publish(f.request, options), /already redirects/);
  const edited = await publish({
    ...f.request, source: writePost({ ...f.data, blogSlug: "last", blogSourceHash: last.sourceHash }, "Revised.\n"),
  }, options);
  assert.equal(edited.changed, true);
});

test("renaming cannot overwrite another post or move a stale version", async (t) => {
  const f = await fixture(t);
  const options = { repoPath: f.project };
  const first = await publish(f.request, options);
  const other = await publish({ ...f.request, source: writePost({ ...f.data, blogSlug: "taken" }, "Other.\n") }, options);
  const rename = (renameTo, blogSourceHash) => publish({
    ...f.request, renameFrom: "test-post", renameTo,
    source: writePost({ ...f.data, blogSourceHash }, "Changed.\n"),
  }, options);
  await assert.rejects(rename("taken", first.sourceHash), /already in use/);
  await assert.rejects(rename("new", hash("stale")), /changed on GitHub/);
  await assert.rejects(rename("new", undefined), /changed on GitHub/);
  assert.equal(await run("git", ["--git-dir", f.remote, "rev-parse", "main"], f.root), other.commit);
});

test("a failing build never publishes the article", async (t) => {
  const f = await fixture(t, true);
  const before = await run("git", ["--git-dir", f.remote, "rev-parse", "main"], f.root);
  await assert.rejects(publish(f.request, { repoPath: f.project }), /Build rejected/);
  assert.equal(await run("git", ["--git-dir", f.remote, "rev-parse", "main"], f.root), before);
  assert.equal(await readFile(path.join(f.vault, "Blog/test-post.md"), "utf8"), "");
});

test("the desktop request-file protocol returns validation errors without hanging", async (t) => {
  const f = await fixture(t);
  const requestFile = path.join(f.root, "request.json");
  await writeFile(requestFile, JSON.stringify({ ...f.request, source: "Missing metadata" }));
  const script = fileURLToPath(new URL("./runner.mjs", import.meta.url));
  const result = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, "preview", requestFile], { stdio: ["ignore", "pipe", "pipe"] });
    let error = "";
    child.stderr.on("data", (data) => error += data);
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, error }));
    const timer = setTimeout(() => { child.kill(); reject(new Error("Worker timed out")); }, 10000);
    child.on("close", () => clearTimeout(timer));
  });
  assert.equal(result.code, 1);
  assert.match(result.error, /post properties/);
});
