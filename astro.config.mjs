import { defineConfig } from "astro/config";
import { writeFile } from "node:fs/promises";
import postRedirects from "./post-redirects.json" with { type: "json" };
import { unified } from "@astrojs/markdown-remark";
import remarkIns from "remark-ins";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeImageCaptions from "./src/plugins/rehype-image-captions.mjs";
import rehypePostCover from "./src/plugins/rehype-post-cover.mjs";

const redirects = Object.fromEntries(Object.entries(postRedirects).map(([from, to]) =>
  [`/blog/${from}/`, `/blog/${to}/`]
));

export default defineConfig({
  site: "https://archandas.com",
  // Astro generates fallback pages on GitHub Pages. Cloudflare can redirect before serving HTML.
  redirects,
  integrations: [{
    name: "dispatch-redirects",
    hooks: {
      "astro:build:done": async ({ dir }) => {
        const rules = Object.entries(redirects).map(([from, to]) =>
          `${from} ${to} 301\n${from.slice(0, -1)} ${to} 301\n`
        );
        if (rules.length) await writeFile(new URL("_redirects", dir), rules.join(""));
      },
    },
  }],
  markdown: {
    processor: unified({
      remarkPlugins: [remarkIns, remarkMath],
      rehypePlugins: [rehypeKatex, rehypeImageCaptions, rehypePostCover],
    }),
  },
});
