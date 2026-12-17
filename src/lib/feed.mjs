export function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function renderFeedItem({ title, description, pubDate, url, image }, site) {
  const imageUrl = image ? new URL(image.thumbnail, site).href : undefined;
  const summary = imageUrl
    ? `<p><img src="${escapeXml(imageUrl)}" alt="${escapeXml(image.alt)}" /></p><p>${escapeXml(description)}</p>`
    : description;
  return `
    <item>
      <title>${escapeXml(title)}</title>
      <description>${escapeXml(summary)}</description>
      <link>${escapeXml(url)}</link>
      <guid>${escapeXml(url)}</guid>
      <pubDate>${pubDate.toUTCString()}</pubDate>
      ${imageUrl ? `<media:content url="${escapeXml(imageUrl)}" medium="image" /><media:thumbnail url="${escapeXml(imageUrl)}" />` : ""}
    </item>`;
}
