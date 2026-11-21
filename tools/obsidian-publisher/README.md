# Obsidian Blog Publisher

A desktop-only Obsidian plugin for this Astro site. The vault is separate from the public Git repository. Only the selected article and explicitly referenced attachments are exported.

## Install

After installing website dependencies, quit Obsidian and run:

```sh
node tools/obsidian-publisher/install.mjs /path/to/vault
```

Reopen Obsidian and enable **Archan's Blog** in Community plugins if prompted. The installer preserves existing notes, imports missing website articles, copies their images, and configures Markdown links and an attachment folder. Re-running it updates the plugin without overwriting imported drafts.

Use **New blog post**, **Preview current blog post**, and **Publish current blog post** from the ribbon or command palette. Preview and Publish are also available in note headers and the file context menu. The vault guide has the writing workflow.

## Publishing

The plugin invokes Node directly with a private temporary JSON request file, never through a shell. The request is removed when the operation completes. The exporter parses YAML and Markdown, converts supported wiki links, and copies referenced assets using content hashes. Files must resolve inside the vault; unrelated notes are not copied. Links to unpublished or non-blog notes and embedded Markdown notes are rejected.

Publishing fetches `main` into an isolated temporary clone and compares the previous article hash before updating it. A clean build must pass before the article and assets are committed. Only a normal fast-forward push is attempted; a concurrent update is reported for retry. Draft metadata and Obsidian-only properties are omitted from public output. The local website working tree and index are never used for staging.

Each imported or published note stores `blogSlug` and `blogSourceHash`. The slug keeps the URL stable; the source hash detects edits made through another editor. To reconcile a conflict, preserve your local draft, compare it with the current website post, and import the reconciled version and matching hash. Do not clear the hash to bypass a conflict.

Preview uses the local repository's committed version in a temporary clone, makes the selected article visible only there, builds it, and serves the result on `127.0.0.1` using an unused port. Closing the preview or unloading the plugin stops the server and removes the clone. Previews expire after an hour.

## Development

```sh
node --test tools/obsidian-publisher/*.test.mjs
npm run build
```

No plugin bundler is required. `main.js` uses Obsidian's CommonJS plugin API; the Node exporter uses the website's dependencies. The plugin and exporter are MIT licensed (see LICENSE).
