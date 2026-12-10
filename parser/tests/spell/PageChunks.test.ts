import { describe, expect, test } from "vite-plus/test"

import { SP } from "spell/parser/spell"

/** A built site, as the javascript writer writes one:  a file's code between each separator. */
const SITE = [
  `import { core, Page, Site, h } from "@spell/core"\n\nexport class Home extends Page {\n  draw() {\n    return h("h1", "Home")\n  }\n}\nexport const home = new Home()`,
  `export class Grammar extends Page {\n  draw() {\n    // a comment naming home is no use of it\n    return h("p", "home, in words")\n  }\n}\nexport const grammar = new Grammar()`,
  `export class Card extends Page {}\nexport const card = new Card()\nexport class Deck extends Page {}`,
  `export class Notes extends Page {}\nexport const notes = new Notes()`,
  `export class Guide extends Site {\n  static pages = [{ page: "Home" }, { page: "Grammar" }, { page: "Notes" }]\n  get first() {\n    return home\n  }\n}\nexport const guide = new Guide()\nif (!core.isCarryingOver) guide.start()`
].join("\n// -----------\n")
const COMPILED = `${SITE}\n//# sourceMappingURL=Guide.spell.js.map\n`

describe("SP.PageChunks.split():  a built site's pages, each a chunk of its own (solid-2-final P13)", () => {
  test("a page alone in its file that nothing else names is cut out;  the rest stays in the main chunk", () => {
    const { main, pages } = SP.PageChunks.split(COMPILED)
    // Home:  named by the site's own code;  Card:  two pages in one file;  the site:  it starts the program
    expect([...pages.keys()]).toEqual(["Grammar", "Notes"])
    expect(main).toContain("export class Home extends Page")
    expect(main).toContain("export class Deck extends Page")
    expect(main).not.toContain("class Grammar")
    expect(main).not.toContain("class Notes")
    expect(main).toMatch(/^\/\/ spell-lazy-pages: Grammar,Notes$/m)
  })

  test("a page whose file holds a view one of the site's dialogs draws stays in the main chunk:  any page opens it", () => {
    const withDialog = COMPILED.replace(
      "export class Notes extends Page {}",
      "export class Notes extends Page {}\nexport class AddNoteDialog extends View {}"
    ).replace(
      'static pages = [{ page: "Home" }, { page: "Grammar" }, { page: "Notes" }]',
      'static pages = [{ page: "Home" }, { page: "Grammar" }, { page: "Notes" }]\n  static dialogs = [{ name: "add note dialog", view: "AddNoteDialog" }]'
    )
    const { main, pages } = SP.PageChunks.split(withDialog)
    expect([...pages.keys()]).toEqual(["Grammar"])
    expect(main).toContain("export class AddNoteDialog extends View")
  })

  test("a page whose file holds a view another page draws, by its element's tag, stays in the main chunk", () => {
    // the compiler draws a view by its tag, in quotes:  `h("guide-shelf-card")`, never its class's name
    const withSharedView = COMPILED.replace(
      "export class Notes extends Page {}",
      'export class Notes extends Page {}\nexport class ShelfCard extends View {\n  static elementTag = core.defineElement(this, "Guide")\n}'
    ).replace('return h("p", "home, in words")', 'return h("guide-shelf-card", { slot: "title" })')
    const { main, pages } = SP.PageChunks.split(withSharedView)
    expect([...pages.keys()]).toEqual(["Grammar"])
    expect(main).toContain("export class ShelfCard extends View")
    // drawn by no other file:  its page is still a chunk of its own
    const ownView = withSharedView.replace('h("guide-shelf-card", { slot: "title" })', 'h("p", "home, in words")')
    expect([...SP.PageChunks.split(ownView).pages.keys()]).toEqual(["Grammar", "Notes"])
  })

  test("a page template and a page built on it, which the compiler puts together, stay in the main chunk (data-explorer I14)", () => {
    const templated = [
      `import { core, Page, Site, h } from "@spell/core"\n\nexport class FilmPage extends Page {}\n\nexport class Home extends FilmPage {}\nexport const home = new Home()`,
      `export class Shelf extends FilmPage {}\nexport const shelf = new Shelf()`,
      `export class Guide extends Site {\n  static pages = [{ page: "Home" }, { page: "Shelf" }]\n}\nexport const guide = new Guide()\nif (!core.isCarryingOver) guide.start()`
    ].join("\n// -----------\n")
    const { main, pages } = SP.PageChunks.split(templated)
    // the template's file holds two pages:  cut as one, the site found neither Home nor the template
    expect([...pages.keys()]).toEqual(["Shelf"])
    expect(main).toContain("export class FilmPage extends Page")
    expect(main).toContain("export class Home extends FilmPage")
    // a page built on a template, alone in its file, is a page's chunk:  it reads the template from the main chunk
    expect(pages.get("Shelf")).toContain("export class Shelf extends FilmPage")
  })

  test("the main chunk keeps every line where it was, so its source map holds", () => {
    const { main } = SP.PageChunks.split(COMPILED)
    expect(main.split("\n")).toHaveLength(COMPILED.split("\n").length)
    const at = (text: string, line: string) => text.split("\n").indexOf(line)
    expect(at(main, "export const guide = new Guide()")).toBe(at(COMPILED, "export const guide = new Guide()"))
    expect(main.endsWith("//# sourceMappingURL=Guide.spell.js.map\n")).toBe(true)
  })

  test("a page's chunk is its file's code under the program's imports", () => {
    const { pages } = SP.PageChunks.split(COMPILED)
    expect(pages.get("Notes")).toBe(
      `import { core, Page, Site, h } from "@spell/core"\nexport class Notes extends Page {}\nexport const notes = new Notes()`
    )
  })

  test("a program with no page alone in its file comes back as it was", () => {
    const whole = `import { core, App } from "@spell/core"\nexport class Game extends App {}\nexport const game = new Game()`
    expect(SP.PageChunks.split(whole)).toEqual({ main: whole, pages: new Map() })
  })
})

describe("SP.PageChunks for a site compiled page by page (editor P46)", () => {
  test("withLazyPages():  the frame names every page alone, after its code, so no line moves", () => {
    const frame = SP.PageChunks.withLazyPages(COMPILED, ["Home", "Grammar"])
    expect(frame).toMatch(/^\/\/ spell-lazy-pages: Home,Grammar$/m)
    expect(frame.split("\n").slice(0, SITE.split("\n").length)).toEqual(SITE.split("\n"))
    expect(frame.endsWith("// spell-lazy-pages: Home,Grammar\n//# sourceMappingURL=Guide.spell.js.map\n")).toBe(true)
    expect(SP.PageChunks.withLazyPages(COMPILED, [])).toBe(COMPILED)
  })

  test("chunkOfPage():  a page's file under the program's imports, the first file's too", () => {
    expect(SP.PageChunks.chunkOfPage(COMPILED, "Notes")).toBe(
      `import { core, Page, Site, h } from "@spell/core"\nexport class Notes extends Page {}\nexport const notes = new Notes()`
    )
    const home = SP.PageChunks.chunkOfPage(COMPILED, "Home")!
    expect(home.match(/^import /gm)).toHaveLength(1)
    expect(home).toContain("export const home = new Home()")
    expect(SP.PageChunks.chunkOfPage(COMPILED, "Missing")).toBeUndefined()
  })
})
