const { Plugin, Modal, Notice, Setting, PluginSettingTab, MarkdownView, TFile, normalizePath } = require("obsidian");
const { spawn } = require("node:child_process");
const path = require("node:path");
const os = require("node:os");
const fs = require("node:fs/promises");
const { shell } = require("electron");

const defaults = { repoPath: "", nodePath: "node" };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const slugify = (text) => text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

module.exports = class BlogPlugin extends Plugin {
  async onload() {
    this.settings = { ...defaults, ...await this.loadData() };
    this.previews = new Set();
    this.views = new WeakSet();
    this.busy = false;
    this.addRibbonIcon("file-plus", "New blog post", () => new PostModal(this).open());
    this.addRibbonIcon("eye", "Preview blog post", () => this.preview());
    this.addRibbonIcon("upload", "Publish blog post", () => this.editPost());
    this.addCommand({ id: "new-post", name: "New blog post", callback: () => new PostModal(this).open() });
    this.addCommand({ id: "preview", name: "Preview current blog post", callback: () => this.preview() });
    this.addCommand({ id: "publish", name: "Publish current blog post", callback: () => this.editPost() });
    this.addCommand({ id: "open-live", name: "Open current post on website", callback: () => {
      const file = this.current();
      if (file) {
        const slug = this.app.metadataCache.getFileCache(file)?.frontmatter?.blogSlug;
        if (slug && /^[a-z0-9][a-z0-9_-]*$/.test(slug)) shell.openExternal(`https://archandas.com/blog/${slug}/`);
      }
    } });
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => this.addHeaderActions()));
    this.app.workspace.onLayoutReady(() => this.addHeaderActions());
    this.registerEvent(this.app.workspace.on("file-menu", (menu, file) => {
      if (file instanceof TFile && file.path.startsWith("Blog/") && file.extension === "md") {
        menu.addItem((item) => item.setTitle("Preview on blog").setIcon("eye").onClick(() => this.preview(file)));
        menu.addItem((item) => item.setTitle("Publish to blog").setIcon("upload").onClick(() => new PostModal(this, file).open()));
      }
    }));
    this.addSettingTab(new BlogSettings(this.app, this));
  }

  onunload() { for (const child of this.previews) child.kill(); }

  addHeaderActions() {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view || this.views.has(view)) return;
    this.views.add(view);
    const preview = view.addAction("eye", "Preview blog post", () => this.preview());
    const publish = view.addAction("upload", "Publish blog post", () => this.editPost());
    this.register(() => { preview.remove(); publish.remove(); });
  }

  current(file = this.app.workspace.getActiveFile()) {
    if (!(file instanceof TFile) || file.extension !== "md" || !file.path.startsWith("Blog/")) {
      new Notice("Open a post in the Blog folder first."); return null;
    }
    return file;
  }

  editPost() { const file = this.current(); if (file) new PostModal(this, file).open(); }

  async request(file) {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    let source;
    if (view?.file?.path === file.path) {
      source = view.editor.getValue();
      await this.app.vault.modify(file, source);
    } else source = await this.app.vault.read(file);
    return {
      source, notePath: file.path, vaultRoot: this.app.vault.adapter.getBasePath(),
      files: this.app.vault.getFiles().map((entry) => entry.path),
    };
  }

  async execute(mode, request) {
    const temporary = await fs.mkdtemp(path.join(os.tmpdir(), "obsidian-blog-request-"));
    const requestPath = path.join(temporary, "article.json");
    await fs.writeFile(requestPath, JSON.stringify(request), { mode: 0o600 });
    return new Promise((resolve, reject) => {
      const child = spawn(this.settings.nodePath, [path.join(this.settings.repoPath, "tools/obsidian-publisher/runner.mjs"), mode, requestPath], {
        cwd: this.settings.repoPath,
        env: { ...process.env, PATH: `${path.dirname(this.settings.nodePath)}:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:${process.env.PATH || ""}` },
        stdio: ["ignore", "pipe", "pipe"],
      });
      this.previews.add(child);
      let output = "", errors = "", settled = false;
      const timer = setTimeout(() => { child.kill(); reject(new Error("Publishing timed out. Your draft is still saved locally.")); }, 240000);
      child.stdout.on("data", (data) => {
        output += data;
        if (mode === "preview" && output.includes("\n") && !settled) {
          try {
            const result = JSON.parse(output.trim()); settled = true; clearTimeout(timer);
            fs.rm(temporary, { recursive: true, force: true });
            this.previews.add(child); resolve({ ...result, child });
          } catch (error) { child.kill(); reject(error); }
        }
      });
      child.stderr.on("data", (data) => { errors = (errors + data).slice(-20000); });
      child.on("error", (error) => { clearTimeout(timer); fs.rm(temporary, { recursive: true, force: true }); reject(error); });
      child.on("close", (code) => {
        clearTimeout(timer); this.previews.delete(child);
        fs.rm(temporary, { recursive: true, force: true });
        if (settled) return;
        if (code !== 0) { reject(new Error(errors || "The publishing process stopped.")); return; }
        try { resolve(JSON.parse(output.trim())); } catch { reject(new Error(errors || "No result from publisher.")); }
      });
    });
  }

  failure(error) {
    const modal = new Modal(this.app);
    modal.setTitle("Blog action needs attention");
    modal.contentEl.createEl("pre", { text: error.message, cls: "blog-error" });
    new Setting(modal.contentEl).addButton((button) => button.setButtonText("Close").onClick(() => modal.close()));
    modal.open();
  }

  async preview(selected) {
    const file = this.current(selected); if (!file) return;
    if (this.busy) { new Notice("Another blog action is still running."); return; }
    this.busy = true;
    const notice = new Notice("Building private preview...", 0);
    try {
      const result = await this.execute("preview", await this.request(file));
      const modal = new Modal(this.app);
      modal.setTitle("Article preview");
      modal.modalEl.addClass("blog-preview-modal");
      modal.contentEl.createEl("iframe", { attr: { src: result.url, title: "Blog article preview" }, cls: "blog-preview-frame" });
      new Setting(modal.contentEl).addButton((button) => button.setButtonText("Open in browser").onClick(() => shell.openExternal(result.url)));
      modal.onClose = () => result.child.kill();
      modal.open();
    } catch (error) { this.failure(error); }
    finally { notice.hide(); this.busy = false; }
  }
};

class PostModal extends Modal {
  constructor(plugin, file = null) { super(plugin.app); this.plugin = plugin; this.file = file; }

  async onOpen() {
    const data = this.file ? (this.app.metadataCache.getFileCache(this.file)?.frontmatter ?? {}) : {};
    this.setTitle(this.file ? "Publish article" : "New blog post");
    let title = data.title || this.file?.basename || "";
    let description = data.description || "";
    let tldr = String(data.tldr ?? "");
    let slug = data.blogSlug || (this.file ? this.file.basename : "");
    let date = data.pubDate ? String(data.pubDate).slice(0, 10) : today();
    let tags = Array.isArray(data.tags) ? data.tags.join(", ") : "";
    let slugInput;
    new Setting(this.contentEl).setName("Title").addText((input) => input.setValue(title).onChange((value) => {
      if (!this.file && (!slug || slug === slugify(title))) { slug = slugify(value); slugInput?.setValue(slug); }
      title = value;
    }));
    new Setting(this.contentEl).setName("Description").addTextArea((input) => input.setValue(description).onChange((value) => description = value));
    new Setting(this.contentEl).setName("TL;DR (optional)").addTextArea((input) =>
      input.setPlaceholder("Short summary").setValue(tldr).onChange((value) => tldr = value));
    new Setting(this.contentEl).setName("URL name").addText((input) => {
      slugInput = input;
      input.setValue(slug).onChange((value) => slug = value);
    });
    new Setting(this.contentEl).setName("Publish date").addText((input) => { input.inputEl.type = "date"; input.setValue(date).onChange((value) => date = value); });
    new Setting(this.contentEl).setName("Tags").addText((input) => input.setValue(tags).onChange((value) => tags = value));
    const status = this.contentEl.createEl("p", { cls: "blog-publish-status" });
    new Setting(this.contentEl)
      .addButton((button) => button.setButtonText("Cancel").onClick(() => this.close()))
      .addButton((button) => button.setButtonText(this.file ? "Publish" : "Create draft").setCta().onClick(async () => {
        if (!title.trim() || !/^[a-z0-9][a-z0-9_-]*$/.test(slug)) { status.setText("Enter a title and a valid lowercase URL name."); return; }
        if (this.file && !description.trim()) { status.setText("Enter a short description before publishing."); return; }
        if (this.plugin.busy) { status.setText("Another blog action is still running."); return; }
        button.setDisabled(true);
        const fields = {
          title: title.trim(), description: description.trim(), tldr: tldr.trim(), pubDate: date,
          tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
        };
        let request;
        try {
          if (!this.file) {
            if (!this.app.vault.getAbstractFileByPath("Blog")) await this.app.vault.createFolder("Blog");
            const target = normalizePath(`Blog/${slug}.md`);
            if (this.app.vault.getAbstractFileByPath(target)) throw new Error("A post with this URL name already exists.");
            const file = await this.app.vault.create(target, "---\ntitle: Draft\ndraft: true\n---\n\n");
            await this.app.fileManager.processFrontMatter(file, (frontmatter) => Object.assign(frontmatter, fields, { draft: true, blogSlug: slug }));
            await this.app.workspace.getLeaf(false).openFile(file);
            this.close(); return;
          }
          this.plugin.busy = true;
          request = await this.plugin.request(this.file);
          const publishedSlug = data.blogSourceHash ? data.blogSlug : undefined;
          if (publishedSlug && publishedSlug !== slug) {
            request.renameFrom = publishedSlug;
            request.renameTo = slug;
          }
          await this.app.fileManager.processFrontMatter(this.file, (frontmatter) => Object.assign(frontmatter, fields, { blogSlug: publishedSlug || slug }));
          request.source = await this.app.vault.read(this.file);
          status.setText("Checking the article, building the site, and publishing to GitHub...");
          const result = await this.plugin.execute("publish", request);
          await this.app.fileManager.processFrontMatter(this.file, (frontmatter) => { frontmatter.blogSlug = request.renameTo || publishedSlug || frontmatter.blogSlug; frontmatter.blogSourceHash = result.sourceHash; frontmatter.draft = false; });
          this.contentEl.empty();
          this.setTitle(result.changed ? "Sent to GitHub" : "Already up to date");
          this.contentEl.createEl("p", { text: result.changed ? "Your article was pushed. The website deployment is starting." : "The published article matches this version." });
          this.contentEl.createEl("a", { text: "View article", href: result.url });
          new Setting(this.contentEl).addButton((action) => action.setButtonText("Done").setCta().onClick(() => this.close()));
        } catch (error) { status.setText(error.message); button.setDisabled(false); }
        finally { this.plugin.busy = false; }
      }));
  }
}

class BlogSettings extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  display() {
    this.containerEl.empty();
    new Setting(this.containerEl).setName("Website repository").addText((input) => input.setValue(this.plugin.settings.repoPath).onChange(async (value) => { this.plugin.settings.repoPath = value; await this.plugin.saveData(this.plugin.settings); }));
    new Setting(this.containerEl).setName("Node executable").addText((input) => input.setValue(this.plugin.settings.nodePath).onChange(async (value) => { this.plugin.settings.nodePath = value; await this.plugin.saveData(this.plugin.settings); }));
  }
}
