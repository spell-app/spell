import type { SiteHead } from "spell/parser/core/core.types"

/****************
 * ### `SiteHeadTags`
 * What a site's page says of itself (`SiteHead`) as the tags in a page's `<head>` (epic `solid-2-final` P36):
 * its `<title>`, the words a search shows, and what a shared link shows (Open Graph's `og:*`, and the card a
 * shared link makes elsewhere, `twitter:card`).
 * - ONE list of tags (`tagsFor()`), written two ways:
 *   - as HTML, into each page a written-out site has (`html()`, `SiteWriter`)
 *   - into a live page's head, as each page shows (`showIn()`, `RunSiteHost.showHead()`)
 * - Plain data and the DOM's own calls:  no Solid, no Spell UI, so node writes the same tags a page does.
 * - Every tag it writes carries `data-spell-head`, so the next page's replace them and nothing else of the head.
 ****************/
export const SiteHeadTags = {
  /** The mark on every tag it writes. */
  MARK: "data-spell-head",

  /**
   * The head tags for `head`:
   * - `url`:  the page's own address, whole (`https://example.com/films/1`), for `og:url` and the link's canonical
   * - `picture`:  the picture to show when `head` has none (a picture of the page, `SiteWriter`'s);  `head`'s, and
   *   any relative one, made whole against `url`
   * - `siteName`:  the site's name, for `og:site_name`
   * - A part left out writes no tag:  no title, no `<title>`.
   */
  tagsFor(head: SiteHead, { url, picture, siteName }: HeadTagOptions = {}): HeadTag[] {
    const tags: HeadTag[] = []
    const meta = (key: "name" | "property", name: string, content: string | undefined) => {
      if (content) tags.push({ tag: "meta", attributes: { [key]: name, content } })
    }
    const image = wholeAddress(head.picture ?? picture, url)
    if (head.title) tags.push({ tag: "title", text: head.title })
    meta("name", "description", head.description)
    if (url) tags.push({ tag: "link", attributes: { rel: "canonical", href: url } })
    meta("property", "og:type", "website")
    meta("property", "og:title", head.title)
    meta("property", "og:description", head.description)
    meta("property", "og:url", url)
    meta("property", "og:site_name", siteName)
    meta("property", "og:image", image)
    meta("name", "twitter:card", image ? "summary_large_image" : "summary")
    return tags
  },

  /** `tags` as HTML, one a line, each marked (`MARK`), their text and attributes escaped. */
  html(tags: readonly HeadTag[]): string {
    return tags
      .map(({ tag, attributes = {}, text }) => {
        const attrs = Object.entries(attributes)
          .map(([name, value]) => ` ${name}="${escaped(value)}"`)
          .join("")
        const open = `<${tag} ${SiteHeadTags.MARK}${attrs}>`
        return tag === "title" ? `${open}${escaped(text ?? "")}</title>` : open
      })
      .join("\n")
  },

  /**
   * Show `head` in `document`'s head, as a page of a site shows (`RunSiteHost.showHead()`):
   * the tags the last page wrote go, then `head`'s are written;  a page with no title of its own keeps the document's.
   * - `options`:  as `tagsFor()`'s.
   * - NEVER throws.
   */
  showIn(document: Document, head: SiteHead, options: HeadTagOptions = {}): void {
    try {
      for (const old of document.head.querySelectorAll(`[${SiteHeadTags.MARK}]`)) old.remove()
      for (const { tag, attributes = {}, text } of SiteHeadTags.tagsFor(head, options)) {
        if (tag === "title") {
          document.title = text ?? ""
          continue
        }
        const element = document.createElement(tag)
        element.setAttribute(SiteHeadTags.MARK, "")
        for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value)
        document.head.append(element)
      }
    } catch (error) {
      console.error("SiteHeadTags.showIn():  the head wasn't changed", error)
    }
  }
}

/** One tag of a head:  `<meta property="og:title" content="...">`, `<title>...</title>`. */
export type HeadTag = {
  /** its tag */
  tag: "title" | "meta" | "link"
  /** its attributes, in order */
  attributes?: Record<string, string>
  /** its text:  a `<title>`'s */
  text?: string
}

/** `SiteHeadTags.tagsFor()`'s options:  SEE it. */
export type HeadTagOptions = {
  url?: string
  picture?: string
  siteName?: string
}

/** `address` made whole against `base`, when it's relative and there's a base;  else as it is. */
function wholeAddress(address: string | undefined, base: string | undefined): string | undefined {
  if (!address || !base) return address
  try {
    return new URL(address, base).href
  } catch {
    return address
  }
}

/** `text` safe inside an attribute's quotes, or a tag's text. */
function escaped(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}
