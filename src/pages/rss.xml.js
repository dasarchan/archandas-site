import { getPostUrl, getPublishedPosts } from "../lib/posts";
import { getPostImage } from "../lib/post-image.mjs";
import { renderFeedItem } from "../lib/feed.mjs";

const site = "https://archandas.com";

export async function GET() {
  const posts = await getPublishedPosts();

  const items = posts
    .map((post) => renderFeedItem({
      ...post.data, url: `${site}${getPostUrl(post)}`, image: getPostImage(post),
    }, site))
    .join("");

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/">
      <channel>
        <title>Dispatches from Archan</title>
        <description>Dispatches from Archan in San Francisco.</description>
        <link>${site}</link>
        ${items}
      </channel>
    </rss>`,
    {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
      },
    },
  );
}
