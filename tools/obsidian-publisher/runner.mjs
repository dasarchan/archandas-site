import path from "node:path";
import os from "node:os";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { mkdtemp, mkdir, readFile, writeFile, symlink, rm } from "node:fs/promises";
import { exportPost, hash, validateSlug } from "./export.mjs";

const repoPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const env = { ...process.env, PATH: `${path.dirname(process.execPath)}:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:${process.env.PATH ?? ""}`, ASTRO_TELEMETRY_DISABLED: "1", GIT_TERMINAL_PROMPT: "0", GIT_SSH_COMMAND: "ssh -o BatchMode=yes -o ConnectTimeout=15" };

export function run(command, args, cwd, timeout = 120000) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    const append = (chunk) => { output = (output + chunk).slice(-30000); };
    child.stdout.on("data", append);
    child.stderr.on("data", append);
    const timer = setTimeout(() => child.kill("SIGTERM"), timeout);
    child.once("error", (error) => { clearTimeout(timer); reject(error); });
    child.once("close", (code) => { clearTimeout(timer); code === 0 ? resolve(output.trim()) : reject(new Error(output.trim() || `Command failed: ${command}`)); });
  });
}

const redirectFile = "post-redirects.json";

async function readOptional(file) {
  try { return await readFile(file, "utf8"); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
}

export async function prepare(request, options = {}) {
  const mode = options.mode ?? "preview";
  const project = options.repoPath ?? repoPath;
  const exported = await exportPost({ ...request, repoPath: project });
  const temporary = await mkdtemp(path.join(os.tmpdir(), "archandas-blog-"));
  const checkout = path.join(temporary, "site");
  try {
    // An independent index and checkout keep unpublished changes out of the user's repository.
    await run("git", ["clone", "--shared", "--no-checkout", project, checkout], project);
    if (mode === "publish") {
      const remote = await run("git", ["remote", "get-url", "origin"], project);
      await run("git", ["remote", "set-url", "origin", remote], checkout);
      await run("git", ["fetch", "origin", "main"], checkout);
      await run("git", ["checkout", "--detach", "FETCH_HEAD"], checkout);
    } else await run("git", ["checkout", "--detach", "HEAD"], checkout);
    const postPath = `src/content/posts/${exported.slug}.md`;
    const changedPaths = [postPath, ...exported.assets.keys()];
    if (mode === "publish") {
      const oldSlug = request.renameFrom === undefined ? exported.slug : validateSlug(request.renameFrom);
      const oldPath = `src/content/posts/${oldSlug}.md`;
      const previous = await readOptional(path.join(checkout, oldPath));
      if (previous !== undefined && hash(previous) !== exported.sourceHash) throw new Error("This post changed on GitHub, or its URL is already in use. Import the latest published post before replacing it. Your draft has not been changed.");
      if (previous === undefined && (exported.sourceHash || request.renameFrom)) throw new Error("The published post was removed or renamed on GitHub. Import the latest published post before replacing it.");
      const redirectsPath = path.join(checkout, redirectFile);
      const redirects = JSON.parse((await readOptional(redirectsPath)) ?? "{}");
      if (Object.hasOwn(redirects, exported.slug)) throw new Error("This URL already redirects to a published article. Choose another URL name.");
      if (oldSlug !== exported.slug) {
        if (await readOptional(path.join(checkout, postPath)) !== undefined) throw new Error("The new URL is already in use. Choose another URL name.");
        // Keep all former addresses pointing directly to the current article.
        for (const [alias, target] of Object.entries(redirects)) {
          if (target === oldSlug) redirects[alias] = exported.slug;
        }
        redirects[oldSlug] = exported.slug;
        await writeFile(redirectsPath, JSON.stringify(redirects, null, 2) + "\n");
        await rm(path.join(checkout, oldPath));
        changedPaths.push(oldPath, redirectFile);
      }
      const [localLock, remoteLock] = await Promise.all([readFile(path.join(project, "package-lock.json")), readFile(path.join(checkout, "package-lock.json"))]);
      if (hash(localLock) !== hash(remoteLock)) throw new Error("The website dependencies changed on GitHub. Update the local website and run npm ci before publishing.");
    }
    await mkdir(path.join(checkout, "src/content/posts"), { recursive: true });
    await writeFile(path.join(checkout, postPath), exported.content);
    for (const [name, data] of exported.assets) {
      await mkdir(path.dirname(path.join(checkout, name)), { recursive: true });
      await writeFile(path.join(checkout, name), data);
    }
    await symlink(path.join(project, "node_modules"), path.join(checkout, "node_modules"), "dir");
    await run(process.execPath, [path.join(project, "node_modules/astro/bin/astro.mjs"), "check"], checkout);
    await run(process.execPath, [path.join(project, "node_modules/astro/bin/astro.mjs"), "build"], checkout);
    return { temporary, checkout, exported, postPath, changedPaths };
  } catch (error) {
    await rm(temporary, { recursive: true, force: true });
    throw error;
  }
}

export async function publish(request, options = {}) {
  const prepared = await prepare(request, { ...options, mode: "publish" });
  const { checkout, temporary, exported, changedPaths } = prepared;
  try {
    for (const name of ["user.name", "user.email"]) {
      const value = await run("git", ["config", "--get", name], options.repoPath ?? repoPath);
      await run("git", ["config", name, value], checkout);
    }
    await run("git", ["add", "--", ...changedPaths], checkout);
    const changes = await run("git", ["diff", "--cached", "--name-only"], checkout);
    if (changes) {
      await run("git", ["commit", "-m", `Publish: ${exported.title}`], checkout);
      try { await run("git", ["push", "origin", "HEAD:main"], checkout); }
      catch (error) { throw new Error(`GitHub did not accept the push. Your local draft is intact; retry after checking the connection or newer remote changes.\n${error.message}`); }
    }
    return { url: `https://archandas.com/blog/${exported.slug}/`, sourceHash: hash(exported.content), commit: await run("git", ["rev-parse", "HEAD"], checkout), changed: Boolean(changes) };
  } finally { await rm(temporary, { recursive: true, force: true }); }
}

export async function servePreview(prepared) {
  const root = path.join(prepared.checkout, "dist");
  const mime = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml", ".webp": "image/webp", ".gif": "image/gif", ".otf": "font/otf" };
  const server = http.createServer(async (req, res) => {
    try {
      const url = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
      const relative = url.endsWith("/") ? url + "index.html" : url;
      const target = path.resolve(root, "." + relative);
      if (!target.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
      const data = await readFile(target);
      res.writeHead(200, { "Content-Type": mime[path.extname(target)] ?? "application/octet-stream", "Cache-Control": "no-store" });
      res.end(data);
    } catch { res.writeHead(404).end("Not found"); }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, url: `http://127.0.0.1:${server.address().port}/blog/${prepared.exported.slug}/` };
}

async function main() {
  let input;
  if (process.argv[3]) input = await readFile(process.argv[3], "utf8");
  else {
    const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
    input = await new Promise((resolve, reject) => {
      lines.once("line", resolve);
      lines.once("close", () => reject(new Error("No article received.")));
      lines.once("error", reject);
    });
    lines.close();
  }
  if (input.length > 5 * 1024 * 1024) throw new Error("Post is too large.");
  const request = JSON.parse(input);
  if (process.argv[2] === "publish") console.log(JSON.stringify(await publish(request)));
  else if (process.argv[2] === "preview") {
    const prepared = await prepare(request);
    const { server, url } = await servePreview(prepared);
    console.log(JSON.stringify({ url }));
    const cleanup = async () => { server.close(); await rm(prepared.temporary, { recursive: true, force: true }); process.exit(0); };
    process.once("SIGTERM", cleanup);
    process.once("SIGINT", cleanup);
    setTimeout(cleanup, 60 * 60 * 1000).unref();
  } else throw new Error("Unknown publishing command.");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
