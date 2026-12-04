/**
 * A link loaded by an id property beside it (epic `data-explorer` P7):  `its "author" is an author, loaded by author key`.
 * - The id property stays a property of its own;  the link holds nothing, and reads the thing that id names,
 *   only when something reads it, once per thing:  `core.linked()`'s own path, `{ ids }`.
 * - A stand-in server:  what's been asked is what the test sees.
 */
import { afterEach, describe, expect, test, vi } from "vite-plus/test"

import { core } from "spell/parser/core"
import { parseSpellProject, registerTestComponentPack, runSpell } from "spell/parser/spell/test"

const HOST = "https://books.test"
const LE_GUIN = { key: "OL1A", name: "Ursula K. Le Guin" }
const TOLKIEN = { key: "OL2A", name: "J. R. R. Tolkien" }
const BOOKS = [
  { book_key: "B1", title: "A Wizard of Earthsea", author_key: "OL1A" },
  { book_key: "B2", title: "The Tombs of Atuan", author_key: "OL1A" },
  { book_key: "B3", title: "The Hobbit", author_key: "OL2A" },
  { book_key: "B4", title: "Nobody's", author_key: "OL404A" }
]
const ROUTES: Record<string, unknown> = {
  [`${HOST}/books`]: BOOKS,
  [`${HOST}/authors`]: [LE_GUIN, TOLKIEN],
  [`${HOST}/authors/OL1A`]: LE_GUIN,
  [`${HOST}/authors/OL2A`]: TOLKIEN
}

const LINES = [
  `library is a web server at "${HOST}":`,
  `\t- check it every 3600 seconds`,
  `\t- books live at "/books"`,
  `\t- a book's id is its "book_key"`,
  `\t- authors live at "/authors"`,
  `\t- an author's id is its "key"`,
  `a "book" is a thing:`,
  `\t- it lives in the library`,
  `\t- its "title" is text`,
  `\t- its "author key" is text`,
  `\t- its "author" is an author, loaded by author key`,
  `\t- to name its author:`,
  `\t\treturn the name of its author`,
  `an "author" is a thing:`,
  `\t- it lives in the library`,
  `\t- its "name" is text`
]

/** A server, by address:  what's been asked, oldest first. */
function serve(routes: Record<string, unknown> = ROUTES): string[] {
  const asked: string[] = []
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = `${input instanceof Request ? input.url : input instanceof URL ? input.href : input}`
    asked.push(url)
    const route = routes[url]
    return route === undefined ? new Response("no", { status: 404 }) : Response.json(route)
  })
  return asked
}

type Book = {
  title: string
  authorKey: string
  author: { name: string } | undefined
  nameItsAuthor(): Promise<string>
}

/** The books, read from the server. */
async function books(lines = LINES): Promise<Book[]> {
  core.resetRuntime()
  const Class = runSpell(lines)("Book").Book as { savedIn: { select?: unknown } } & (new () => unknown)
  delete Class.savedIn.select
  return (await core.savedThings(Class)).items as Book[]
}

/** What `lines` compile to, and what they say. */
function compiled(lines: readonly string[], path = "/T.spell") {
  return parseSpellProject([{ path, contents: `${lines.join("\n")}\n` }]).files[0]!
}

afterEach(() => void vi.unstubAllGlobals())

describe("a link loaded by an id", () => {
  test("compiles to a read that follows the id property, keeps the id property, and says nothing", () => {
    const { compiled: js, errors, warnings } = compiled(LINES)
    expect(errors).toEqual([])
    expect(warnings).toEqual([])
    expect(js).toContain(`get author() { return core.linked(this, "author", Author, "authorKey") }`)
    expect(js).toContain(`set author(value) { core.setLinkedId(this, "authorKey", value) }`)
    expect(js).toContain(`get authorKey() { return this.getProp("authorKey") }`)
    // its schema says it holds nothing itself, and which property holds its id
    expect(js).toMatch(/declareProp\("author", \{ type: "Author", link: true, inPlaces: false, loadedBy: "authorKey"/)
  })

  test("only shown in a drawing:  its id, drawn as a link, reading no author;  what reads into it still reads it (I15, I17)", () => {
    registerTestComponentPack()
    const { compiled: js, errors } = compiled([
      ...LINES,
      `a "book card" is a view:`,
      `\t- its "book" is a book`,
      `\t- to draw it:`,
      `\t\t<div>{its book's author} {the name of its book's author}</div>`,
      `\t\t<table><row><cell value={its book's author} /></row></table>`
    ])
    expect(errors).toEqual([])
    // shown:  `core.propertyShown()`, which draws the id the link is loaded by, never reading the link
    expect(js).toContain(`() => core.propertyShown(this.book, "author")`)
    expect(js).toContain(`h("ui-cell", () => core.whileWaiting(() => core.propertyShown(this.book, "author")))`)
    // read into:  the link, read as ever
    expect(js).toContain(`() => this.book?.author?.name`)
  })

  test("the id property reads as ever, and asks for nothing", async () => {
    const asked = serve()
    const [first] = await books()
    expect(first!.authorKey).toBe("OL1A")
    expect(asked).toEqual([`${HOST}/books`])
  })

  test("reading the link asks for its thing by the id, once per thing, shared by every row naming it", async () => {
    const asked = serve()
    const [earthsea, atuan, hobbit] = await books()
    expect(await earthsea!.nameItsAuthor()).toBe("Ursula K. Le Guin")
    expect(await atuan!.nameItsAuthor()).toBe("Ursula K. Le Guin")
    expect(await hobbit!.nameItsAuthor()).toBe("J. R. R. Tolkien")
    // at each one's own address, as the place reads one thing by its id
    expect(asked.filter((url) => url.startsWith(`${HOST}/authors`))).toEqual([
      `${HOST}/authors/OL1A`,
      `${HOST}/authors/OL2A`
    ])
    expect(earthsea!.author).toBe(atuan!.author)
  })

  test("read by a name held in a variable, in an action:  it waits for the thing, with one request (I24)", async () => {
    const lines = [
      ...LINES.slice(0, 13),
      `\t- to look up (field):`,
      `\t\treturn the book's (field) property`,
      ...LINES.slice(13)
    ]
    const { compiled: js, errors } = compiled(lines)
    expect(errors).toEqual([])
    expect(js).toMatch(
      /lookUpField\(field\) \{\s*return core\.steps\(this, function\* lookUpField\(\) \{\s*return yield core\.answerNamed\(this, field\)/
    )
    const asked = serve()
    const [earthsea] = (await books(lines)) as Array<Book & { lookUpField(field: string): Promise<{ name: string }> }>
    // nothing has read its author:  no hover, no drawing
    expect((await earthsea!.lookUpField("author")).name).toBe("Ursula K. Le Guin")
    expect(asked.filter((url) => url.startsWith(`${HOST}/authors`))).toEqual([`${HOST}/authors/OL1A`])
    // known now:  read by name again, at once, asking nothing more
    expect(await core.answerNamed(earthsea, "author key")).toBe("OL1A")
    expect(await earthsea!.lookUpField("author")).toBe(earthsea!.author)
    expect(asked.filter((url) => url.startsWith(`${HOST}/authors`))).toHaveLength(1)
  })

  test("read by a name in a getter or a drawing:  as ever, no wait (I24)", () => {
    registerTestComponentPack()
    const { compiled: js, errors } = compiled([
      ...LINES,
      `a "book card" is a view:`,
      `\t- its "book" is a book`,
      `\t- its "field" is text`,
      `\t- its "linked" is its book's (its field) property`,
      `\t- to draw it:`,
      `\t\t<div>{the name of its book's (its field) property}</div>`
    ])
    expect(errors).toEqual([])
    expect(js).not.toContain("answerNamed")
    expect(js).toContain(`core.propertyNamed(this.book, this.field)`)
  })

  test("a place that gives only the fields asked for is asked for the id property, once, never for the link", async () => {
    const asked = serve({
      [`${HOST}/books?fields=authorKey%2Cid`]: [{ id: "B1", authorKey: "OL1A" }],
      [`${HOST}/authors/OL1A`]: LE_GUIN
    })
    const lines = [
      `library is a web server at "${HOST}":`,
      `\t- it gives only the fields named in "fields"`,
      `\t- books live at "/books"`,
      `\t- authors live at "/authors"`,
      `\t- an author's id is its "key"`,
      `a "book" is a thing:`,
      `\t- it lives in the library`,
      `\t- its "author key" is text`,
      `\t- its "author" is an author, loaded by author key`,
      `\t- to name its author:`,
      `\t\treturn the name of its author`,
      `an "author" is a thing:`,
      `\t- it lives in the library`,
      `\t- its "name" is text`
    ]
    core.resetRuntime()
    const Class = runSpell(lines)("Book").Book as new () => unknown
    const [book] = (await core.savedThings(Class)).items as Book[]
    expect(await book!.nameItsAuthor()).toBe("Ursula K. Le Guin")
    // the select the compiler wrote names the id property:  no second read of every book for a field left out
    expect(asked).toEqual([`${HOST}/books?fields=authorKey%2Cid`, `${HOST}/authors/OL1A`])
  })

  test("an id the place doesn't hold is nothing", async () => {
    serve()
    const nobody = (await books())[3]!
    expect(await core.answerOf(nobody, "author")).toBeUndefined()
  })

  test("an id that's a number is followed as its text", async () => {
    const asked = serve({
      [`${HOST}/books`]: [{ book_key: "B5", title: "Numbered", author_key: 7 }],
      [`${HOST}/authors/7`]: { key: 7, name: "Seven" }
    })
    const lines = LINES.map((line) => line.replace(`"author key" is text`, `"author key" is a number`))
    const [numbered] = await books(lines)
    expect(await numbered!.nameItsAuthor()).toBe("Seven")
    expect(asked).toContain(`${HOST}/authors/7`)
  })

  test("setting the link sets its id property", async () => {
    serve()
    const [earthsea, , hobbit] = await books()
    await hobbit!.nameItsAuthor()
    core.flush()
    earthsea!.author = hobbit!.author
    expect(earthsea!.authorKey).toBe("OL2A")
  })

  test("the same words in Spanish", () => {
    const lines = [
      `biblioteca es un servidor web en "${HOST}":`,
      `\t- se revisa cada 3600 segundos`,
      `\t- los libros están en "/books"`,
      `\t- los autores están en "/authors"`,
      `un "libro" es una cosa:`,
      `\t- vive en la biblioteca`,
      `\t- su "clave de autor" es texto`,
      `\t- su "autor" es un autor, cargado por clave de autor`,
      `un "autor" es una cosa:`,
      `\t- vive en la biblioteca`,
      `\t- su "nombre" es texto`
    ]
    const { compiled: js, errors } = compiled(lines, "/T.es.spell")
    expect(errors).toEqual([])
    expect(js).toMatch(/core\.linked\(this, "autor", Autor, "\w+"\)/)
  })

  test("an id property its type doesn't declare, or a type kept nowhere:  each says so", () => {
    const noId = LINES.filter((line) => !line.includes(`"author key" is text`))
    expect(compiled(noId).errors.join("\n")).toContain(`A book has no "author key" to load its author by`)
    const kept = [
      `a "note" is a thing:`,
      `\t- its "text" is text`,
      `a "card" is a thing:`,
      `\t- its "note id" is text`,
      `\t- its "note" is a note, loaded by note id`
    ]
    expect(compiled(kept).errors.join("\n")).toContain(`A note isn't kept in a place`)
  })
})
