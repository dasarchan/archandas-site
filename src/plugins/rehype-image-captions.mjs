import { visit, SKIP } from "unist-util-visit";

const isElement = (node, tag) => node?.type === "element" && node.tagName === tag;
const isWhitespace = (node) => node.type === "text" && !node.value.trim();
const content = (node) => (node.children ?? []).filter((child) => !isWhitespace(child));
const isImage = (node) => isElement(node, "img") || (
  isElement(node, "a") && content(node).length === 1 && isElement(content(node)[0], "img")
);
const element = (tagName, children) => ({ type: "element", tagName, properties: {}, children });

export default function rehypeImageCaptions() {
  return (tree) => {
    visit(tree, "element", (node, index, parent) => {
      if (!isElement(node, "p") || !parent || typeof index !== "number") return;
      const items = content(node);
      let image;
      let caption;
      let prefix = [];
      let removeCount = 1;

      // Obsidian often keeps the image and italic caption in the same paragraph.
      if (isElement(items.at(-1), "em") && isImage(items.at(-2))) {
        image = items.at(-2);
        caption = items.at(-1);
        const imageIndex = node.children.indexOf(image);
        const between = node.children.slice(imageIndex + 1, node.children.indexOf(caption));
        if (items.length > 2 && !between.some((child) => child.type === "text" && child.value.includes("\n"))) return;
        prefix = node.children.slice(0, imageIndex);
      } else if (items.length === 1 && isImage(items[0])) {
        image = items[0];
        let next = index + 1;
        while (parent.children[next] && isWhitespace(parent.children[next])) next++;
        const following = parent.children[next];
        if (isElement(following, "p") && content(following).length === 1 && isElement(content(following)[0], "em")) {
          caption = content(following)[0];
          removeCount = next - index + 1;
        }
      } else return;

      const figure = element("figure", [image]);
      figure.properties.className = ["image-figure"];
      if (caption) figure.children.push(element("figcaption", [caption]));
      const replacements = prefix.some((child) => !isWhitespace(child))
        ? [element("p", prefix), figure]
        : [figure];
      parent.children.splice(index, removeCount, ...replacements);
      return [SKIP, index + replacements.length];
    });
  };
}
