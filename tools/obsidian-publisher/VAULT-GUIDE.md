# Blog Publishing

Your articles live in **Blog**. Everything stays on your Mac until you click Publish.

## Write

Click the **New blog post** icon in the left ribbon, or open the command palette and choose **Archan's Blog: New blog post**. Enter a title and URL name, then create a draft. You can fill in the description later.

Write normally in Obsidian. Paste or drag images into the article; they go into **Attachments**. Both ordinary Markdown links and Obsidian image embeds are supported. Links to other published posts in Blog work too. Links to private notes, draft posts, and embedded notes stop publication with an explanation.

Your imported articles retain their existing website URLs. Do not edit `blogSourceHash`; it prevents overwriting a newer version published elsewhere. Saving edits in Obsidian does not update the website, even when the draft property is false.

Use `$x^2$` for inline LaTeX and `$$` on separate lines around a display equation. Write currency as `\$30` so it stays a price rather than starting an equation.

For an optional italic summary above the article, enter plain text in **TL;DR** when creating or publishing a post, or edit the note's `tldr` property. The site adds the label automatically. Leave it blank to omit the summary. **Description** still supplies the subtitle and sharing preview.

### Images and captions

To give a post a thumbnail in the blog listing and RSS feed, place its cover image at the very beginning of the article, before any headings or text. Publish normally. Replacing that leading image updates the thumbnail automatically. Images farther down the article are not used as thumbnails. Posts without a leading image stay text-only. Cover thumbnails are resized without cropping; the original image stays in the article.

Images are centered automatically on the website. Put an italic paragraph directly beneath an image to give it a centered caption. A blank line between them is optional:

```markdown
![[diagram.png]]

*A caption with an optional [source](https://example.com).*
```

Ordinary Markdown images (`![Description](../Attachments/diagram.png)`) work the same way. Keep the image and caption separate from surrounding prose. Use the blog Preview action to see the website's centered layout; Obsidian's editor has its own styling.

## Preview

Click the **eye** at the top of the article, or choose **Archan's Blog: Preview current blog post**. This builds a private preview with the real website styling. It makes no GitHub commits. Closing the preview stops its local server.

Fill in the description and publish date before previewing.

## Publish

Click the **upload** icon at the top of the article. Review the title, description, date, URL name, and tags, then click **Publish**.

To change a published address, edit **URL name** in this dialog and publish. The old address redirects to the new one. You do not need to rename the note or edit its properties by hand.

The plugin copies only this article and its linked attachments to a temporary checkout, checks for changes on GitHub, runs the website checks and build, then commits and pushes. The existing GitHub deployment publishes the result, usually within a minute. The success link may show the old version until deployment finishes.

The same button publishes later edits. If the article changed on GitHub since your last import or publication, the plugin stops instead of replacing it. Your writing stays intact.

The plugin never syncs your whole vault. Unpublished drafts and unrelated notes are not sent to the public repository. Previewing or saving a draft never publishes it.

## Settings

In **Settings > Archan's Blog**, the website repository and Node executable are preconfigured. Publishing requires an internet connection and your existing GitHub Git authentication. No Obsidian Publish subscription or separate server is used.

Source and reinstall instructions are in the website repository under `tools/obsidian-publisher`.
