import test from "node:test";
import assert from "node:assert/strict";
import { renderFeedItem } from "./feed.mjs";

const post = { title: "Trading Tokens", description: "A & B < C", url: "https://archandas.com/blog/tokenomics/", pubDate: new Date("2026-11-21") };

test("feed images use absolute URLs and appear in both summaries and Media RSS", () => {
  const item = renderFeedItem({ ...post, image: { thumbnail: "/post-images/cover.jpg", alt: 'A "poster" & more' } }, "https://archandas.com");
  assert.match(item, /<media:thumbnail url="https:\/\/archandas.com\/post-images\/cover.jpg"/);
  assert.match(item, /<media:content[^>]+medium="image"/);
  assert.match(item, /&lt;img src=&quot;https:\/\/archandas.com\/post-images\/cover.jpg&quot;/);
  assert.match(item, /A &amp;amp; B &amp;lt; C/);
  assert.match(item, /A &amp;quot;poster&amp;quot; &amp;amp; more/);
  assert.match(item, /<guid>https:\/\/archandas.com\/blog\/tokenomics\/<\/guid>/);
});

test("text-only items retain their plain description and identity", () => {
  const item = renderFeedItem(post, "https://archandas.com");
  assert.match(item, /<description>A &amp; B &lt; C<\/description>/);
  assert.doesNotMatch(item, /media:|&lt;img/);
});
