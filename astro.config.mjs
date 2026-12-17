import { defineConfig } from "astro/config";
import { unified } from "@astrojs/markdown-remark";
import remarkIns from "remark-ins";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeImageCaptions from "./src/plugins/rehype-image-captions.mjs";
import rehypePostCover from "./src/plugins/rehype-post-cover.mjs";

export default defineConfig({
  site: "https://archandas.com",
  markdown: {
    processor: unified({
      remarkPlugins: [remarkIns, remarkMath],
      rehypePlugins: [rehypeKatex, rehypeImageCaptions, rehypePostCover],
    }),
  },
});
