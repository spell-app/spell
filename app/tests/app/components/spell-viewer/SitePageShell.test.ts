import { parseHTML } from "linkedom"
import { describe, expect, test } from "vite-plus/test"

import { SitePageShell } from "spell/app/app/components/spell-viewer/SitePageShell"

/** The page a Spell site's address is answered with, whole or streamed in pieces (epic `solid-2-final` P36). */
describe("SitePageShell", () => {
  const page = { project: "@spell/examples/StarWarsSite", base: "/sites/x", elementUrl: "/element/spell-viewer.js" }

  test("empty:  a viewer for the project under its base, its script last", () => {
    const html = SitePageShell.html({ ...page, title: "StarWarsSite" })
    const { document } = parseHTML(html)
    expect(document.title).toBe("StarWarsSite")
    expect(document.querySelector("spell-viewer")?.getAttribute("project")).toBe(page.project)
    expect(html.lastIndexOf("spell-viewer.js")).toBeGreaterThan(html.indexOf("<spell-viewer"))
  })

  test("drawn:  the server's viewer in its place, the head's tags and sheets in the head", () => {
    const drawing = '<spell-viewer project="p"><template shadowrootmode="open"><p>Films</p></template></spell-viewer>'
    const html = SitePageShell.html({
      ...page,
      drawing,
      headTags: "<title data-spell-head>Films</title>",
      pageSheets: ["/__sheets/a.css"]
    })
    expect(html).toContain(drawing)
    expect(html.match(/<title/g)).toHaveLength(1)
    expect(html.indexOf('href="/__sheets/a.css"')).toBeLessThan(html.indexOf("<body>"))
  })

  test("settled:  the viewer's own shadow root alone, nested ones kept, in a script that can't end early", () => {
    const drawing =
      '<spell-viewer><template shadowrootmode="open"><ui-card><template shadowrootmode="open"><slot></slot>' +
      "</template>A </script> film</ui-card></template><p>light</p></spell-viewer>"
    const script = SitePageShell.settled(drawing)
    const json = /setHTMLUnsafe\((.*)\)/.exec(script)![1]!
    expect(json).not.toContain("</script>")
    expect(JSON.parse(json)).toBe(
      '<ui-card><template shadowrootmode="open"><slot></slot></template>A </script> film</ui-card>'
    )
    expect(SitePageShell.settled("<div>no viewer</div>")).toBe("")
  })
})
