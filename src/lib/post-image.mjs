import { createHash } from "node:crypto";
import { unified } from "unified";
import remarkParse from "remark-parse";

const parser = unified().use(remarkParse);

export function getPostImage(post) {
  const tree = parser.parse(post.body ?? "");
  const first = tree.children.find((node) => node.type !== "definition");
  if (first?.type !== "paragraph") return undefined;
  let image = first.children[0];
  if (image?.type === "link" && image.children.length === 1) image = image.children[0];
  if (!["image", "imageReference"].includes(image?.type)) return undefined;
  const src = image.type === "image" ? image.url : tree.children.find(
    (node) => node.type === "definition" && node.identifier === image.identifier,
  )?.url;
  if (!src || (!src.startsWith("/images/") && !/^https?:\/\//i.test(src))) return undefined;
  let url;
  try { url = new URL(src, "https://archandas.com"); }
  catch { return undefined; }
  const local = src.startsWith("/images/");
  if (local && !url.pathname.startsWith("/images/")) return undefined;
  const id = createHash("sha256").update(src).digest("hex").slice(0, 20);
  return {
    src,
    alt: image.alt ?? "",
    thumbnail: local ? `/post-images/${id}.jpg` : src,
    id,
    local,
  };
}

export function getShareId(cover, { title, description }) {
  const key = JSON.stringify(["card-v2", cover.id, title, description]);
  return createHash("sha256").update(key).digest("hex").slice(0, 20) + "-share";
}

export function getShareImage(cover, data) {
  return cover?.local ? `/post-images/${getShareId(cover, data)}.jpg` : cover?.src;
}
