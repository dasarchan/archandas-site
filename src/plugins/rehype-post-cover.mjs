import { getPostImage } from "../lib/post-image.mjs";

export default function rehypePostCover() {
  return (tree, file) => {
    if (!file.path?.replaceAll("\\", "/").includes("/src/content/posts/")) return;
    const metadata = file.data.astro.frontmatter;
    delete metadata.articleCover;
    const block = tree.children[0];
    if (block?.tagName !== "figure" && block?.tagName !== "p") return;
    const first = block.children[0];
    const link = first?.tagName === "a" ? first : undefined;
    const image = link ? link.children[0] : first;
    if (image?.tagName !== "img") return;
    const cover = getPostImage({ body: file.toString() });
    if (!cover) return;

    // Keep the caption's formatted links and emphasis with the poster.
    const caption = block.children.find((child) => child.tagName === "figcaption");
    metadata.articleCover = {
      ...cover,
      href: link?.properties.href || cover.src,
      caption: caption ? this.stringify(caption, file) : undefined,
    };
    if (block.tagName === "figure" || block.children.length === 1) {
      tree.children.shift();
    } else {
      // A single newline can leave the first sentence in the image paragraph.
      block.children.shift();
      if (block.children[0]?.tagName === "br") block.children.shift();
    }
  };
}
