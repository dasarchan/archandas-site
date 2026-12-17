import { getCollection } from "astro:content";
import { getPostImage } from "../../lib/post-image.mjs";
import { createThumbnail } from "../../lib/thumbnail.mjs";

export async function getStaticPaths() {
  const posts = (await getCollection("posts")).filter((post) => !post.data.draft);
  const images = new Map();
  for (const post of posts) {
    const image = getPostImage(post);
    if (image?.local) images.set(image.id, image);
  }
  return [...images.values()].map((image) => ({
    params: { id: image.id }, props: { src: image.src },
  }));
}

export async function GET({ props }) {
  const image = await createThumbnail(props.src);
  return new Response(new Uint8Array(image), {
    headers: { "Content-Type": "image/jpeg" },
  });
}
