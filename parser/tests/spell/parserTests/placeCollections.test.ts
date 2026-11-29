/**
 * A place's collections, listed and read at run time (epic `data-explorer` P2):  `every collection in family cookbook`,
 * each one's `its name`, `its properties`;  `the first 50 things in its collection, sorted by its order`.
 */
import { describe, expect, test } from "vite-plus/test"

import { parseSpellProject } from "spell/parser/spell/test"

/** A project of these files:  each one's errors and compiled code, by its path. */
function compiled(files: Record<string, readonly string[]>) {
  const project = parseSpellProject(
    Object.entries(files).map(([path, lines]) => ({ path, contents: `${lines.join("\n")}\n` }))
  )
  return Object.fromEntries(project.files.map((file) => [file.path, file]))
}

/** A web server with two collections, in a file of its own. */
const PLACE = [
  `family cookbook is a web server at "https://api.example.com/v1"`,
  `\trecipes live at "/dishes"`,
  `\t\tit filters by cuisine`,
  `\t\tit searches titles with "q"`,
  `\t\trecipes can be sorted by:`,
  `\t\t\t- "newest" as "-created", by created at`,
  `\tcooks live at "/cooks"`,
  `a "recipe" is a thing`,
  `\tit is saved in family cookbook`,
  `\tits "title" is text`,
  `\tits "cuisine" is one of italian, thai or mexican`,
  `\tits "created at" is a date`,
  `a "cook" is a thing`,
  `\tit is saved in family cookbook`,
  `\tits "name" is text`
]

/** A page in another file, holding the collection it shows;  then `lines` under it. */
const PAGE = (...lines: string[]) => [
  `a "cookbook page" is a view`,
  `\tits "collection" is a collection`,
  `\tits "order" is a sort:  newest`,
  ...lines
]

/** `code` with each call's arguments on one line, however long:  `f(\n  a,\n  b\n)` => `f(a, b)`. */
function oneLine(code: string): string {
  return code
    .replace(/\(\s*\n\s*/g, "(")
    .replace(/,\s*\n\s*/g, ", ")
    .replace(/\s*\n\s*\)/g, ")")
}

describe("every collection in a place", () => {
  test("named in another file:  read at run time, each one's words resolved through `collection`", () => {
    const files = compiled({
      "/Place.spell": PLACE,
      "/Page.spell": PAGE(
        `\tto draw it`,
        `\t\t<for collection in every collection in family cookbook>`,
        `\t\t\t<text>{its name}:  {the number of items in its properties}, sorted {its named sorts}</text>`,
        `\t\t</for>`
      )
    })
    const page = files["/Page.spell"]!
    expect(page.errors).toEqual([])
    expect(page.compiled).toContain(`yield core.collectionsIn("family_cookbook")`)
    expect(page.compiled).toContain(`collection.name`)
    expect(page.compiled).toContain(`collection.properties`)
    expect(page.compiled).toContain(`collection.namedSorts`)
  })

  test("each property's words:  its kind, its link, what its place does with it", () => {
    const { "/Page.spell": page } = compiled({
      "/Place.spell": PLACE,
      "/Page.spell": PAGE(
        `\tto draw it`,
        `\t\t<for prop in its collection's properties>`,
        `\t\t\t<text>{its name} {its kind} {its link} {its filterable} {its searchable} {its sortable}</text>`,
        `\t\t</for>`
      )
    })
    expect(page!.errors).toEqual([])
    for (const read of ["name", "kind", "link", "filterable", "searchable", "sortable"]) {
      expect(oneLine(page!.compiled)).toContain(`prop.${read}`)
    }
  })

  test("its properties where ...:  a filter of them, as of any list's items (epic `data-explorer` I9)", () => {
    const { "/Page.spell": page } = compiled({
      "/Place.spell": PLACE,
      "/Page.spell": PAGE(
        `\tits "searched" is the properties in its collection's properties where its searchable is yes`,
        `\tto draw it`,
        `\t\t<for prop in the properties in its collection's properties where its kind is "date">`,
        `\t\t\t<text>{its name}</text>`,
        `\t\t</for>`
      )
    })
    expect(page!.errors).toEqual([])
    expect(oneLine(page!.compiled)).toContain(
      `core.filter(this.collection.properties, (property) => property.searchable`
    )
    expect(oneLine(page!.compiled)).toContain(
      `core.filter(this.collection.properties, (property) => property.kind === "date")`
    )
  })

  test("a loop over a loop's collection's properties, its item called `property`", () => {
    const { "/Page.spell": page } = compiled({
      "/Place.spell": PLACE,
      "/Page.spell": PAGE(
        `\tto draw it`,
        `\t\t<for collection in every collection in family cookbook>`,
        `\t\t\t<for property in collection's properties>`,
        `\t\t\t\t<text>{its name}</text>`,
        `\t\t\t</for>`,
        `\t\t</for>`
      )
    })
    expect(page!.errors).toEqual([])
    expect(oneLine(page!.compiled)).toContain(`collection.properties`)
    expect(oneLine(page!.compiled)).toContain(`property.name`)
  })

  test("in Spanish:  `cada colección en`, `su nombre`, `sus propiedades`", () => {
    const files = compiled({
      "/Lugar.es.spell": [
        `recetario familiar es un servidor web en "https://api.example.com/v1"`,
        `\tlas recetas están en "/dishes"`,
        `una "receta" es una cosa:`,
        `\tse guarda en recetario familiar`,
        `\tsu "título" es texto`
      ],
      "/Pagina.es.spell": [
        `una "página del recetario" es una vista`,
        `\tpara dibujarla`,
        `\t\t<para colección en cada colección en recetario familiar>`,
        `\t\t\t<text>{su nombre}:  {el número de elementos en sus propiedades}</text>`,
        `\t\t</para>`
      ]
    })
    const page = files["/Pagina.es.spell"]!
    expect(page.errors).toEqual([])
    expect(page.compiled).toContain(`yield core.collectionsIn("recetario_familiar")`)
    expect(page.compiled).toContain(`.properties`)
  })

  test("named in a file read before the place's own", () => {
    const files = compiled({
      "/Page.spell": PAGE(
        `\tto draw it`,
        `\t\t<for collection in every collection in family cookbook>`,
        `\t\t\t<text>{its type as upper case}</text>`,
        `\t\t</for>`
      ),
      "/Place.spell": PLACE
    })
    const page = files["/Page.spell"]!
    expect(page.errors).toEqual([])
    expect(page.compiled).toContain(`yield core.collectionsIn("family_cookbook")`)
    // its type is known text:  read as the built-in member it is
    expect(page.compiled).toContain(`collection.type.toLocaleUpperCase()`)
  })

  test("a type that's no place:  an error saying so", () => {
    const { "/Page.spell": page } = compiled({
      "/Place.spell": PLACE,
      "/Page.spell": PAGE(`\tits "all" is every collection in cookbook page`)
    })
    expect(page!.errors.join("\n")).toContain(`isn't a place`)
  })
})

describe("the first few things in a collection picked at run time", () => {
  test("a read of its type, one page of that many", () => {
    const { "/Page.spell": page } = compiled({
      "/Place.spell": PLACE,
      "/Page.spell": PAGE(`\tits "rows" is the first 50 things in its collection`)
    })
    expect(page!.errors).toEqual([])
    expect(oneLine(page!.compiled)).toContain(
      `await core.savedThings(core.collectionType(this.collection), { page: { size: 50 } }, how)`
    )
  })

  test("sorted by a sort the page holds:  handed to its place as a read of a type is", () => {
    const { "/Page.spell": page } = compiled({
      "/Place.spell": PLACE,
      "/Page.spell": PAGE(`\tits "rows" is the first 50 things in its collection, sorted by the order`)
    })
    expect(page!.errors).toEqual([])
    expect(oneLine(page!.compiled)).toContain(
      `await core.savedThingsSortedBy(this.order, core.collectionType(this.collection), { page: { size: 50 } }, how)`
    )
  })

  test("`sorted by its order`:  `its` in a sort's key is each thing, so it's each thing's own order, as ever", () => {
    const { "/Page.spell": page } = compiled({
      "/Place.spell": PLACE,
      "/Page.spell": PAGE(`\tits "rows" is the first 50 things in its collection, sorted by its order`)
    })
    expect(page!.errors).toEqual([])
    expect(oneLine(page!.compiled)).toContain(`sort: [{ field: "order" }]`)
  })
})

describe("every thing in a collection picked at run time (epic `data-explorer` I11)", () => {
  test("a read of its type, as `every recipe` is:  drawn, its later pages read as they come near the view", () => {
    const { "/Page.spell": page } = compiled({
      "/Place.spell": PLACE,
      "/Page.spell": PAGE(
        `\tits "rows" is every thing in its collection`,
        `\tto draw it`,
        `\t\t<for row in every thing in its collection as="table">`,
        `\t\t\t<cell "Id">{row's id}</cell>`,
        `\t\t</for>`
      )
    })
    expect(page!.errors).toEqual([])
    expect(oneLine(page!.compiled)).toContain(`await core.savedThings(core.collectionType(this.collection), {}, how)`)
    expect(oneLine(page!.compiled)).toContain(`core.savedThings(core.collectionType(this.collection), {}, "as drawn")`)
  })

  test("sorted by a sort the page holds, matching its searches:  handed to its place as a read of a type is", () => {
    const { "/Page.spell": page } = compiled({
      "/Place.spell": PLACE,
      "/Page.spell": PAGE(
        `\tits "searches" is a search`,
        `\tits "rows" is every thing in its collection, sorted by the order, matching its searches`
      )
    })
    expect(page!.errors).toEqual([])
    expect(page!.compiled).toMatch(
      /core\.savedThingsMatching\(\s*this\.searches,\s*this\.order,\s*core\.collectionType\(this\.collection\),\s*\{\},\s*how\s*\)/
    )
  })

  test("in Spanish:  `cada cosa en su colección`", () => {
    const { "/Pagina.es.spell": page } = compiled({
      "/Pagina.es.spell": [
        `una "página de recetas" es una vista`,
        `\tsu "colección" es una colección`,
        `\tsus "filas" son cada cosa en su colección`
      ]
    })
    expect(page!.errors).toEqual([])
    expect(oneLine(page!.compiled)).toContain(`await core.savedThings(core.collectionType(this.colección), {}, how)`)
  })
})
