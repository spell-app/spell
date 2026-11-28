import { afterEach, describe, expect, test } from "vite-plus/test"

import { captureSite } from "spell/app/app/components/spell-viewer/siteCapture"

/**
 * A `<spell-viewer>` written down as markup that paints before any script (epic `solid-2-final` P36):
 * on a stand-in viewer, a plain element with a shadow root, so no program runs.
 */
describe("captureSite()", () => {
  afterEach(() => document.body.replaceChildren())

  /** A stand-in viewer, its shadow root holding `html`, adopting `css`. */
  function viewerWith(html: string, css: string): HTMLElement {
    const viewer = document.createElement("spell-viewer")
    viewer.setAttribute("project", "@spell/examples/Galaxy")
    const root = viewer.attachShadow({ mode: "open" })
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(css)
    root.adoptedStyleSheets = [sheet]
    root.innerHTML = html
    document.body.append(viewer)
    return viewer
  }

  test("its shadow roots as declarative templates, each adopted sheet a linked file", () => {
    const viewer = viewerWith('<p>Films</p><a href="/films/1">A New Hope</a>', "p { color: red }")
    const inner = document.createElement("div")
    viewer.shadowRoot!.append(inner)
    inner.attachShadow({ mode: "open" }).innerHTML = "<b>inside</b>"
    const captured = captureSite({ sheetsHref: "/__sheets/" })
    const [file] = Object.keys(captured.sheets)
    expect(captured.sheets[file!]).toContain("color: red")
    expect(captured.viewer).toMatch(
      /^<spell-viewer project="@spell\/examples\/Galaxy"><template shadowrootmode="open">/
    )
    expect(captured.viewer).toContain(`<link rel="stylesheet" href="/__sheets/${file}"><p>Films</p>`)
    expect(captured.viewer).toContain('<div><template shadowrootmode="open"><b>inside</b></template></div>')
    expect(captured.links).toContain(new URL("/films/1", location.href).href)
    // the page as it was
    expect(viewer.shadowRoot!.querySelector("spell-sheet-links")).toBeNull()
  })

  test("a custom state its sheets select, as the attribute they select too", () => {
    class Card extends HTMLElement {
      constructor() {
        super()
        this.attachInternals().states.add("in-card")
      }
    }
    customElements.define("test-capture-card", Card)
    viewerWith("<ui-x></ui-x>", ":state(in-card) { color: blue }")
    const ui = document.createElement("test-capture-card")
    document.querySelector("spell-viewer")!.shadowRoot!.append(ui)
    const captured = captureSite({ sheetsHref: "/s/" })
    expect(Object.values(captured.sheets)[0]).toContain(':is(:state(in-card), [data-ui-states~="in-card"])')
    // a program's own element (defined, not Spell UI's or the app's):  a stand-in, selected by the tag it was
    expect(captured.viewer).toContain('<spell-drawn-view data-spell-tag="test-capture-card" data-ui-states="in-card">')
    expect(ui.hasAttribute("data-ui-states")).toBe(false)
  })
})
