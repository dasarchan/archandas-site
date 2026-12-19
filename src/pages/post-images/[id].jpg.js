import { getCollection } from "astro:content";
import { getPostImage, getShareId } from "../../lib/post-image.mjs";
import { createShareImage, createThumbnail } from "../../lib/thumbnail.mjs";

export async function getStaticPaths() {
  const posts = (await getCollection("posts")).filter((post) => !post.data.draft);
  const images = new Map();
  for (const post of posts) {
    const image = getPostImage(post);
    if (!image?.local) continue;
    const { title, description } = post.data;
    images.set(image.id, { src: image.src });
    images.set(getShareId(image, post.data), { src: image.src, share: { title, description } });
  }
  return [...images].map(([id, props]) => ({ params: { id }, props }));
}

export async function GET({ props }) {
  const image = props.share ? await createShareImage(props.src, props.share) : await createThumbnail(props.src);
  return new Response(new Uint8Array(image), {
    headers: { "Content-Type": "image/jpeg" },
  });
}
