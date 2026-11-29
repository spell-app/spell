import { parseHTML } from "linkedom"
import { describe, expect, test } from "vite-plus/test"

import { SiteHeadTags } from "spell/app/app/run/SiteHeadTags"

/** What a site's page says of itself, as the tags in a page's head (epic `solid-2-final` P36). */
describe("SiteHeadTags", () => {
  test("a page's head:  its title, words, address and picture, for a search and a shared link", () => {
    const tags = SiteHeadTags.tagsFor(
      { title: "A New Hope", description: "The fourth film", picture: "/__pictures/films-1.png" },
      { url: "https://galaxy.example.com/films/1", siteName: "Galaxy Guide" }
    )
    expect(SiteHeadTags.html(tags)).toBe(
      [
        "<title data-spell-head>A New Hope</title>",
        '<meta data-spell-head name="description" content="The fourth film">',
        '<link data-spell-head rel="canonical" href="https://galaxy.example.com/films/1">',
        '<meta data-spell-head property="og:type" content="website">',
        '<meta data-spell-head property="og:title" content="A New Hope">',
        '<meta data-spell-head property="og:description" content="The fourth film">',
        '<meta data-spell-head property="og:url" content="https://galaxy.example.com/films/1">',
        '<meta data-spell-head property="og:site_name" content="Galaxy Guide">',
        '<meta data-spell-head property="og:image" content="https://galaxy.example.com/__pictures/films-1.png">',
        '<meta data-spell-head name="twitter:card" content="summary_large_image">'
      ].join("\n")
    )
  })

  test("a part left out writes no tag;  text is escaped", () => {
    const html = SiteHeadTags.html(SiteHeadTags.tagsFor({ title: 'R2 & "C-3PO" <droids>' }))
    expect(html).toContain("<title data-spell-head>R2 &amp; &quot;C-3PO&quot; &lt;droids&gt;</title>")
    expect(html).not.toContain("description")
    expect(html).not.toContain("og:image")
    expect(html).toContain('content="summary"')
  })

  test("shown in a live page's head:  the last page's tags replaced, nothing else of the head", () => {
    const { document } = parseHTML(
      "<!doctype html><html><head><title>Spell</title><meta name=x></head><body></body></html>"
    )
    SiteHeadTags.showIn(document, { title: "Films", description: "All of them" })
    SiteHeadTags.showIn(document, { title: "People" })
    expect(document.title).toBe("People")
    expect(document.head.querySelectorAll("[data-spell-head]").length).toBe(3)
    expect(document.head.querySelector('meta[name="description"]')).toBeNull()
    expect(document.head.querySelector('meta[name="x"]')).not.toBeNull()
  })
})
