/**
 * A search a page holds, a read matching it, a table showing it, and a property read by a name held in a variable
 * (epic `data-explorer` P3):  `its "searches" is a search`, `..., matching its searches`, `<table search="its searches">`,
 * `row's (prop) property`.
 */
import { beforeAll, describe, expect, test } from "vite-plus/test"

import { parseSpellProject, registerTestComponentPack } from "spell/parser/spell/test"

/** A project of these lines:  its one file's errors and compiled code, each call on one line however it's wrapped. */
function compiled(lines: readonly string[], path = "/A.spell") {
  const file = parseSpellProject([{ path, contents: `${lines.join("\n")}\n` }]).files[0]!
  const code = file.compiled
    .replace(/\(\s+/g, "(")
    .replace(/,?\s+\)/g, ")")
    .replace(/,\s+/g, ", ")
  return { errors: file.errors, compiled: code }
}

/** A web server, and a page holding a collection, a sort and a search;  then its `lines`. */
const PAGE = (...lines: string[]) => [
  `family cookbook is a web server at "https://api.example.com/v1"`,
  `\trecipes live at "/dishes"`,
  `\t\tit filters by cuisine`,
  `\t\tit searches titles with "q"`,
  `a "recipe" is a thing`,
  `\tit is saved in family cookbook`,
  `\tits "title" is text`,
  `\tits "cuisine" is text`,
  `a "cookbook page" is a view`,
  `\tits "collection" is a collection`,
  `\tits "order" is a sort:  title`,
  `\tits "searches" is a search`,
  ...lines
]

/** The same, in Spanish. */
const PAGINA = (...lines: string[]) => [
  `recetario familiar es un servidor web en "https://api.example.com/v1"`,
  `\tlas recetas están en "/dishes"`,
  `una "receta" es una cosa:`,
  `\tse guarda en recetario familiar`,
  `\tsu "título" es texto`,
  `una "página del recetario" es una vista:`,
  `\tsu "colección" es una colección`,
  `\tsu "búsqueda" es una búsqueda`,
  ...lines
]

describe("a search a page holds", () => {
  test("`is a search` starts it empty", () => {
    const { errors, compiled: code } = compiled(PAGE())
    expect(errors).toEqual([])
    expect(code).toContain(`this.declareProp("searches", { init: () => core.search() })`)
  })

  test("in Spanish:  `es una búsqueda`", () => {
    const { errors, compiled: code } = compiled(PAGINA(), "/A.es.spell")
    expect(errors).toEqual([])
    expect(code).toContain(`this.declareProp("búsqueda", { init: () => core.search() })`)
  })
})

describe("a read matching it", () => {
  test("sorted, then matching:  one read, handed the sort and the search, following both", () => {
    const { errors, compiled: code } = compiled(
      PAGE(`\tits "rows" is the first 50 things in its collection, sorted by the order, matching its searches`)
    )
    expect(errors).toEqual([])
    expect(code).toContain(
      `await core.savedThingsMatching(this.searches, this.order, core.collectionType(this.collection), { page: { size: 50 } }, how)`
    )
    expect(code).toMatch(
      /\(\) => \[this\.(collection|order|searches), this\.(collection|order|searches), this\.(collection|order|searches)\]\)/
    )
  })

  test("matching, then sorted:  the same read", () => {
    const { errors, compiled: code } = compiled(
      PAGE(`\tits "rows" is the first 50 things in its collection, matching its searches, sorted by the order`)
    )
    expect(errors).toEqual([])
    expect(code).toContain(
      `await core.savedThingsMatching(this.searches, this.order, core.collectionType(this.collection), { page: { size: 50 } }, how)`
    )
  })

  test("a read of a type, with no sort", () => {
    const { errors, compiled: code } = compiled(PAGE(`\tits "rows" is every recipe, matching its searches`))
    expect(errors).toEqual([])
    expect(code).toContain(`await core.savedThingsMatching(this.searches, undefined, Recipe, {}, how)`)
  })

  test("a list kept here:  matched here", () => {
    const { errors, compiled: code } = compiled(
      PAGE(`\tits "kept" is a list of recipes`, `\tits "shown" is its kept, matching its searches`)
    )
    expect(errors).toEqual([])
    expect(code).toContain(`core.matchingValue(this.kept, this.searches)`)
  })

  test("what's no search a page holds:  an error saying so", () => {
    const { errors } = compiled(PAGE(`\tits "rows" is every recipe, matching its order`))
    expect(errors.join("\n")).toContain(`"its order" isn't a search the page holds`)
  })

  test("in Spanish:  `que coincidan con su búsqueda`", () => {
    const { errors, compiled: code } = compiled(
      PAGINA(`\tsus "filas" son las primeras 50 cosas de su colección, que coincidan con su búsqueda`),
      "/A.es.spell"
    )
    expect(errors).toEqual([])
    expect(code).toContain(
      `core.savedThingsMatching(this.búsqueda, undefined, core.collectionType(this.colección), { page: { size: 50 } }, how)`
    )
  })
})

describe("a table showing it", () => {
  beforeAll(registerTestComponentPack)

  test("`search` on the table shows the page's search, for its boxes to set", () => {
    const { errors, compiled: code } = compiled(
      PAGE(
        `\tits "rows" is every recipe, matching its searches`,
        `\tto draw it`,
        `\t\t<table sortable sort="the order" search="its searches">`,
        `\t\t\t<row header>`,
        `\t\t\t\t<cell sort="title">Title</cell>`,
        `\t\t\t</row>`,
        `\t\t</table>`
      )
    )
    expect(errors).toEqual([])
    expect(code).toContain(`"prop:search": () => core.searchShown(this, "searches")`)
    expect(code).toContain(`"prop:sort": () => core.sortShown(this, "order")`)
  })

  test("naming no search a page holds:  an error saying so", () => {
    const { errors } = compiled(PAGE(`\tto draw it`, `\t\t<table search="the order">`, `\t\t</table>`))
    expect(errors.join("\n")).toContain(`names the search its boxes show and set`)
  })
})

describe("a property read by a name held in a variable", () => {
  test("a loop over a collection's properties, reading each row's", () => {
    const { errors, compiled: code } = compiled(
      PAGE(
        `\tits "rows" is the first 50 things in its collection`,
        `\tto draw it`,
        `\t\t<for row in its rows>`,
        `\t\t\t<for prop in the collection's properties>`,
        `\t\t\t\t<text>{row's (prop) property}, {the row's (its name) property}</text>`,
        `\t\t\t</for>`,
        `\t\t</for>`
      )
    )
    expect(errors).toEqual([])
    // drawn in braces:  shown as Spell shows its kind, whatever it turns out to be (epic `data-explorer` I15)
    expect(code).toContain(`core.propertyShown(row, prop)`)
    expect(code).toContain(`core.propertyShown(row, prop.name)`)
  })

  test("in Spanish:  `la propiedad (prop) de la fila`", () => {
    const { errors, compiled: code } = compiled(
      PAGINA(
        `\tpara dibujarla`,
        `\t\t<para fila en las primeras 5 cosas de su colección>`,
        `\t\t\t<para prop en las propiedades de la colección>`,
        `\t\t\t\t<text>{la propiedad (prop) de fila}</text>`,
        `\t\t\t</para>`,
        `\t\t</para>`
      ),
      "/A.es.spell"
    )
    expect(errors).toEqual([])
    expect(code).toContain(`core.propertyShown(fila, prop)`)
  })
})

describe("a list table searching and sorting by column", () => {
  beforeAll(registerTestComponentPack)

  test("a cell's `search` goes to its heading, as its `sort` does", () => {
    const { errors, compiled: code } = compiled(
      PAGE(
        `\tits "rows" is every recipe, matching its searches`,
        `\tto draw it`,
        `\t\t<for row in its rows as="table" sortable sort="the order" search="its searches">`,
        `\t\t\t<cell "Title" sort="title" search="title">{its title}</cell>`,
        `\t\t</for>`
      )
    )
    expect(errors).toEqual([])
    expect(code).toContain(`h("ui-cell", { sort: "title", search: "title", "data-key": "Title" }, "Title")`)
    expect(code).toContain(`"prop:search": () => core.searchShown(this, "searches")`)
  })

  test("a column per property:  the table's sort and search in braces, each cell's `value`, its heading its property", () => {
    const { errors, compiled: code } = compiled(
      PAGE(
        `\tits "rows" is the first 50 things in its collection, sorted by the order, matching its searches`,
        `\tto draw it`,
        `\t\t<for row in its rows as="table" sortable sort={the order} search={the searches}>`,
        `\t\t\t<for property in the collection's properties>`,
        `\t\t\t\t<cell value={the row's (its name) property} sort={its name} search={its name} />`,
        `\t\t\t</for>`,
        `\t\t</for>`
      )
    )
    expect(errors).toEqual([])
    expect(code).toContain(`"prop:sort": () => core.sortShown(this, "order")`)
    expect(code).toContain(`"prop:search": () => core.searchShown(this, "searches")`)
    // each row's cell:  its value, drawn as `{...}` is
    expect(code).toContain(
      `h("ui-cell", { sort: () => property.name, search: () => property.name }, () => core.propertyShown(row, property.name))`
    )
    // its heading:  a loop of its own, each headed by the property it sorts by
    expect(code).toContain(
      `h("ui-cell", { sort: () => property.name, search: () => property.name, "data-key": "" }, () => property.name)`
    )
  })

  test("`value` on any cell:  what it shows, when it holds nothing else", () => {
    const { errors, compiled: code } = compiled(
      PAGE(
        `\tto draw it`,
        `\t\t<table>`,
        `\t\t\t<row><cell value={its order} /><cell value="x">y</cell></row>`,
        `\t\t</table>`
      )
    )
    expect(errors).toEqual([])
    expect(code).toContain(`h("ui-cell", () => this.order)`)
    expect(code).toContain(`h("ui-cell", { value: "x" }, "y")`)
  })
})
