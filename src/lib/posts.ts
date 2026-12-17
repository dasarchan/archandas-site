import { getCollection, type CollectionEntry } from "astro:content";

export async function getPublishedPosts() {
  const posts = await getCollection("posts", (post) => !post.data.draft);
  return posts.sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
}

export function getPostSlug(post: CollectionEntry<"posts">) {
  return post.id.replace(/\.(md|mdx)$/, "").replace(/\/index$/, "");
}

export function getPostUrl(post: CollectionEntry<"posts">) {
  return `/blog/${getPostSlug(post)}/`;
}
