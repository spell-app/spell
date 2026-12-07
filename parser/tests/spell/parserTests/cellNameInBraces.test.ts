/**
 * A cell's column named in braces, worked out for each column a loop inside the row makes:
 * `<cell {its title} sort={its property}>`, as `<cell "Name">` names one written out.
 */
import { describe, expect, test } from "vite-plus/test"

import { PG } from "spell/parser/page"
import { SP } from "spell/parser/spell"
import { parseSpellProject } from "spell/parser/spell/test"

/** A project of these lines:  its one file's errors and compiled code, each call on one line however it's wrapped. */
function compiled(lines: readonly string[], path = "/Shelves.spell") {
  const file = parseSpellProject([{ path, contents: `${lines.join("\n")}\n` }]).files[0]!
  const code = file.compiled
    .replace(/\(\s+/g, "(")
    .replace(/,?\s+\)/g, ")")
    .replace(/,\s+/g, ", ")
  return { errors: file.errors.map((error) => `${error}`), compiled: code }
}

/** A box and a column type, then a page of `lines`. */
const PAGE = (...lines: string[]) => [
  `a "column" is a thing`,
  `\tits "property" is text`,
  `\tits "title" is text`,
  `a "box" is a thing`,
  `\tits "name" is text`,
  `Shelf Screen is a page`,
  `\tits "boxes" is a list of boxes`,
  `\tits "shown" is a list of columns`,
  `\tto draw it`,
  ...lines
]

/** The same, in Spanish. */
const PAGINA = (...lines: string[]) => [
  `una "columna" es una cosa`,
  `\tsu "propiedad" es texto`,
  `\tsu "título" es texto`,
  `una "caja" es una cosa`,
  `\tsu "nombre" es texto`,
  `Pantalla Estante es una página`,
  `\tsus "cajas" es una lista de cajas`,
  `\tsus "mostradas" es una lista de columnas`,
  `\tpara dibujarla`,
  ...lines
]

describe("a cell named in braces", () => {
  test("the tokenizer reads it as the cell's column, worked out", () => {
    const element = SP.english.parser.tokenizer.matchJSXElement('<cell {its title} sort={its property}>x</cell>')
    const [named, sort] = (element as { attributes?: { name: string; value: unknown }[] }).attributes!
    expect(named!.name).toBe("data-column")
    expect(`${(named!.value as { contents?: string }).contents}`).toBe("its title")
    expect(sort!.name).toBe("sort")
  })

  test("the editor's view of the cell keeps its name and what it's in", () => {
    const text = [
      `"shelf" is a page`,
      `\t<for box in its boxes as="table">`,
      `\t\t<for column in the shown>`,
      `\t\t\t<cell {its title} sort={its property}>x</cell>`,
      `\t\t</for>`,
      `\t</for>`
    ].join("\n")
    const file = PG.PageView.read(text, { path: "Shelves.spell" })
    const cell = [...file.walk()]
      .map(({ node }) => node)
      .find((node) => node.kind === "element" && node.name === "cell")
    if (cell?.kind !== "element") throw new TypeError("no cell")
    const named = cell.attributes.find((attribute) => attribute.name === "data-column")
    expect([named?.value, named?.quote]).toEqual(["its title", "{"])
    expect(cell.attributes.find((attribute) => attribute.name === "sort")?.value).toBe("its property")
  })

  test("a loop's cell:  each row's cell names it, and the head's loop heads each column with it", () => {
    const { errors, compiled: code } = compiled(
      PAGE(
        `\t\t<for box in its boxes as="table" sortable>`,
        `\t\t\t<for column in the shown>`,
        `\t\t\t\t<cell {its title} sort={its property}>`,
        `\t\t\t\t\t<if its property is "name"><text>{box's name}</text></if>`,
        `\t\t\t\t</cell>`,
        `\t\t\t</for>`,
        `\t\t</for>`
      )
    )
    expect(errors).toEqual([])
    expect(code).toContain(`h("cell", { "data-column": () => column.title, sort: () => column.property }`)
    expect(code).toContain(
      `core.drawEach(this.shown, (column) => h("cell", { sort: () => column.property, "data-key": () => column.title }, () => column.title))`
    )
  })

  test("outside a loop, an error on its line:  its name goes in quotes", () => {
    const { errors } = compiled(PAGE(`\t\t<for box in its boxes as="table">`, `\t\t\t<cell {its name}>x</cell>`, `\t\t</for>`))
    expect(errors).toEqual([
      `11:3 A <cell>'s name in braces is worked out for each column a loop makes:  outside one, write it in quotes, <cell "Name">`
    ])
  })

  test("in Spanish:  <celda {su título}>, its error in Spanish", () => {
    const loop = compiled(
      PAGINA(
        `\t\t<para caja en sus cajas como="tabla">`,
        `\t\t\t<para columna en las mostradas>`,
        `\t\t\t\t<celda {su título}>x</celda>`,
        `\t\t\t</para>`,
        `\t\t</para>`
      ),
      "/Estantes.es.spell"
    )
    expect(loop.errors).toEqual([])
    expect(loop.compiled).toContain(`h("celda", { "data-key": () => columna.título }, () => columna.título)`)
    const alone = compiled(
      PAGINA(`\t\t<para caja en sus cajas como="tabla">`, `\t\t\t<celda {su nombre}>x</celda>`, `\t\t</para>`),
      "/Estantes.es.spell"
    )
    expect(alone.errors).toEqual([
      `11:3 El nombre de una <celda> entre llaves se calcula para cada columna que hace un bucle:  fuera de uno, escríbelo entre comillas, <celda "Nombre">`
    ])
  })
})
