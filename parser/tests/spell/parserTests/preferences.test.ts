/**
 * A preference:  a value kept for the person, from one visit to the next (epic `data-explorer` P4) --
 * `its "theme" is a preference:  one of light or dark, with default light`, its kind after the colon as a sort's is;
 * `, for each tab` keeps it for this browser tab only, the words a place has for it.
 */
import { beforeAll, describe, expect, test } from "vite-plus/test"

import { parseSpellProject, registerTestComponentPack } from "spell/parser/spell/test"

/** A project of these lines:  its one file's errors and compiled code. */
function compiled(lines: readonly string[], path = "/A.spell") {
  return parseSpellProject([{ path, contents: `${lines.join("\n")}\n` }]).files[0]!
}

describe("a preference", () => {
  beforeAll(registerTestComponentPack)

  test("`is a preference:` keeps its kind, its choices and its default, and is remembered", () => {
    const { errors, compiled: code } = compiled([
      `a "cookbook page" is a page:`,
      `\t- its "theme" is a preference:  one of light or dark, with default light`,
      `\t- its "servings" is a preference:  a number starting at 4`,
      `\t- its "show photos" is a preference, stored on this device:  yes or no`
    ])
    expect(errors).toEqual([])
    expect(code).toContain(
      `this.declareProp("theme", { oneOf: CookbookPage.Themes, remembered: true, init: () => "light" })`
    )
    expect(code).toMatch(/declareProp\("servings", \{ type: "number", remembered: true, init: \(\) => 4 \}/)
    expect(code).toMatch(/declareProp\("showPhotos", \{ type: "choice", remembered: true \}/)
  })

  test("`, for each tab`:  kept for this browser tab only", () => {
    const { errors, compiled: code } = compiled([
      `a "cookbook page" is a page:`,
      `\t- its "draft" is a preference, for each tab:  text`,
      `\t"layout" is a preference, stored on this device, for each tab:  one of grid or list`
    ])
    expect(errors).toEqual([])
    expect(code).toMatch(/declareProp\("draft", \{ type: "text", remembered: "tab" \}/)
    expect(code).toMatch(/declareProp\("layout", \{ oneOf: CookbookPage\.Layouts, remembered: "tab" \}/)
  })

  test("in Spanish:  `es una preferencia`, `, para cada pestaña`", () => {
    const { errors, compiled: code } = compiled(
      [
        `una "página de recetas" es una página:`,
        `\tsu "tema" es una preferencia:  uno de claro u oscuro`,
        `\tsu "borrador" es una preferencia, para cada pestaña:  texto`
      ],
      "/A.es.spell"
    )
    expect(errors).toEqual([])
    expect(code).toMatch(/declareProp\("tema", \{ oneOf: [^}]*remembered: true \}/)
    expect(code).toMatch(/declareProp\("borrador", \{ type: "text", remembered: "tab" \}/)
  })
})

describe("a yes or no's default (epic `data-explorer` P4)", () => {
  beforeAll(registerTestComponentPack)

  test("`yes or no, with default yes` starts it at yes, as a choice's default starts it", () => {
    const { errors, compiled: code } = compiled([
      `a "cookbook page" is a page:`,
      `\t- its "show photos" is a preference:  yes or no, with default yes`,
      `\t- its "picked" is yes or no, with default no`
    ])
    expect(errors).toEqual([])
    expect(code).toContain(`this.declareProp("showPhotos", { type: "choice", remembered: true, init: () => true })`)
    expect(code).toContain(`this.declareProp("picked", { type: "choice", init: () => false })`)
  })

  test("in Spanish:  `sí o no, por defecto sí`", () => {
    const { errors, compiled: code } = compiled(
      [`una "página de recetas" es una página:`, `\tsu "elegida" es sí o no, por defecto sí`],
      "/A.es.spell"
    )
    expect(errors).toEqual([])
    expect(code).toContain(`this.declareProp("elegida", { type: "choice", init: () => true })`)
  })
})

describe("a preference per collection (epic `data-explorer` P4, I5)", () => {
  beforeAll(registerTestComponentPack)

  /** A place with a collection, a preference per collection, and a page reading it:  `lines` in the page's body. */
  const PROGRAM = (...lines: string[]) => [
    `family cookbook is a web server at "https://api.example.com/v1"`,
    `\trecipes live at "/dishes"`,
    `a "recipe" is a thing`,
    `\tit is saved in family cookbook`,
    `\tits "title" is text`,
    `"visible properties" is a preference per collection, stored on this device`,
    `\tfor each property in the collection`,
    `\t\tits "visible" is yes or no, with default yes`,
    `\t\tits "width" is a number starting at 120`,
    `a "cookbook page" is a page`,
    `\tits "collection" is a collection`,
    ...lines
  ]

  test("a type of its own, made from `property`:  its values kept as any preference is", () => {
    const { errors, compiled: code } = compiled(PROGRAM())
    expect(errors).toEqual([])
    expect(code).toMatch(/export class VisibleProperty extends Thing \{\s*static preference = "visible properties"/)
    expect(code).toContain(`this.declareProp("visible", { type: "choice", remembered: true, init: () => true })`)
    expect(code).toMatch(/declareProp\("width", \{ type: "number", remembered: true, init: \(\) => 120 \}/)
  })

  test("`every visible property in the collection`:  the preference's things whose yes or no is yes", () => {
    const { errors, compiled: code } = compiled(
      PROGRAM(
        `\tto draw it`,
        `\t\t<for prop in every visible property in the collection>`,
        `\t\t\t<text>{its name} {prop's width}</text>`,
        `\t\t</for>`,
        `\tto hide (column as a visible property)`,
        `\t\tset the column's visible to no`
      )
    )
    expect(errors).toEqual([])
    expect(code).toContain(`core.propertiesWhere(this.collection, "visible", VisibleProperty)`)
    expect(code).toContain(`prop.name`)
    expect(code).toContain(`prop.width`)
    expect(code).toContain(`this.visible = false`)
  })

  test("a yes or no every property has reads the same way:  `every sortable property in the collection`", () => {
    const { errors, compiled: code } = compiled(
      PROGRAM(
        `\tto draw it`,
        `\t\t<for prop in every sortable property in the collection><text>{its name}</text></for>`
      )
    )
    expect(errors).toEqual([])
    expect(code).toContain(`core.propertiesWhere(this.collection, "sortable")`)
  })

  test("`every property in the collection`:  every one, the hidden ones too, each with its kept values (Q5)", () => {
    const { errors, compiled: code } = compiled(
      PROGRAM(
        `\tto draw it`,
        `\t\t<for prop in every property in the collection>`,
        `\t\t\t<checkbox checked={prop's visible}>{its name}</checkbox>`,
        `\t\t</for>`
      )
    )
    expect(errors).toEqual([])
    expect(code).toContain(`core.propertiesIn(this.collection, VisibleProperty)`)
    expect(code).toContain(`prop.visible`)
  })

  test("`every property in the collection` with no preference:  its plain properties;  with two, an error (Q5)", () => {
    const plain = compiled([
      `a "cookbook page" is a page`,
      `\tits "collection" is a collection`,
      `\tto draw it`,
      `\t\t<for prop in every property in the collection><text>{its name}</text></for>`
    ])
    expect(plain.errors).toEqual([])
    expect(plain.compiled).toContain(`core.propertiesIn(this.collection)`)
    const two = compiled(
      PROGRAM(
        `"column widths" is a preference per collection`,
        `\tfor each property in the collection`,
        `\t\tits "width" is a number`,
        `a "recipe page" is a page`,
        `\tits "collection" is a collection`,
        `\tto draw it`,
        `\t\t<for prop in every property in the collection><text>{its name}</text></for>`
      )
    )
    expect(two.errors.join("\n")).toContain(`can't tell which preference per collection's values to hold`)
    expect(two.errors.join("\n")).toContain(`"visible properties", "column widths"`)
  })

  test("a kept value read on a plain property, `the collection's properties`':  an error saying where they are (Q5)", () => {
    const { errors } = compiled(
      PROGRAM(
        `\tto draw it`,
        `\t\t<for prop in the collection's properties>`,
        `\t\t\t<text>{prop's visible} {its name}</text>`,
        `\t\t</for>`
      )
    )
    expect(errors).toHaveLength(1)
    expect(errors[0]).toContain(
      `A collection's plain properties don't hold "visible":  the "visible properties" preference keeps it, so read them from "every property in the collection"`
    )
  })

  test("a describing word both a property's own yes or no and the preference's:  an error naming both (Q7)", () => {
    const { errors } = compiled([
      `"sort choices" is a preference per collection`,
      `\tfor each property in the collection`,
      `\t\tits "sortable" is yes or no, with default yes`,
      ...PROGRAM(
        `\tto draw it`,
        `\t\t<for prop in every sortable property in the collection><text>{its name}</text></for>`
      )
    ])
    expect(errors.join("\n")).toContain(
      `"sortable" is both a property's own yes or no and one the "sort choices" preference keeps, so it can't say which`
    )
  })

  test("in a page's body too, its type the program's own", () => {
    const { errors, compiled: code } = compiled([
      `a "cookbook page" is a page`,
      `\tits "collection" is a collection`,
      `\t"visible properties" is a preference per collection`,
      `\t\tfor each property in the collection`,
      `\t\t\tits "visible" is yes or no, with default yes`,
      `\tto draw it`,
      `\t\t<for prop in every visible property in the collection><text>{its name}</text></for>`
    ])
    expect(errors).toEqual([])
    expect(code).toMatch(/export class VisibleProperty extends Thing \{\s*static preference = "visible properties"/)
    expect(code).toContain(`this.declareProp("visible", { type: "choice", remembered: true, init: () => true })`)
    expect(code).toContain(`core.propertiesWhere(this.collection, "visible", VisibleProperty)`)
  })

  test("`, for each tab`, and `its` before its name", () => {
    const { errors, compiled: code } = compiled([
      `its "column widths" is a preference per collection, for each tab`,
      `\tfor each property in the collection`,
      `\t\tits "width" is a number`
    ])
    expect(errors).toEqual([])
    expect(code).toMatch(/declareProp\("width", \{ type: "number", remembered: "tab" \}/)
  })

  test("a word no property's yes or no goes by, and `for each property` anywhere else:  errors saying so", () => {
    const { errors } = compiled(
      PROGRAM(`\tto draw it`, `\t\t<for prop in every hidden property in the collection><text>{its name}</text></for>`)
    )
    expect(errors.join("\n")).toContain(`"hidden" isn't a yes or no a property has`)
    const outside = compiled([
      `a "cookbook page" is a page`,
      `\tfor each property in the collection`,
      `\t\tits "x" is text`
    ])
    expect(outside.errors.join("\n")).toContain(`goes under a preference per collection`)
  })

  test("in Spanish:  `es una preferencia por colección`, `para cada propiedad de la colección`", () => {
    const { errors, compiled: code } = compiled(
      [
        `"propiedades visibles" es una preferencia por colección, se guarda en este dispositivo`,
        `\tpara cada propiedad de la colección`,
        `\t\tsu "visible" es sí o no, por defecto sí`,
        `una "página de recetas" es una página`,
        `\tsu "colección" es una colección`,
        `\tpara dibujarla`,
        `\t\t<para prop en cada propiedad visible en la colección><text>{su nombre}</text></para>`
      ],
      "/A.es.spell"
    )
    expect(errors).toEqual([])
    expect(code).toContain(`this.declareProp("visible", { type: "choice", remembered: true, init: () => true })`)
    // its type named as Spanish makes its name singular
    expect(code).toMatch(/core\.propertiesWhere\(this\.colección, "visible", PropiedadVisibl\w*\)/)
  })

  test("in Spanish:  `cada propiedad en la colección`, every one (Q5)", () => {
    const { errors, compiled: code } = compiled(
      [
        `"propiedades visibles" es una preferencia por colección, se guarda en este dispositivo`,
        `\tpara cada propiedad de la colección`,
        `\t\tsu "visible" es sí o no, por defecto sí`,
        `una "página de recetas" es una página`,
        `\tsu "colección" es una colección`,
        `\tpara dibujarla`,
        `\t\t<para prop en cada propiedad en la colección><text>{su nombre}</text></para>`
      ],
      "/A.es.spell"
    )
    expect(errors).toEqual([])
    expect(code).toMatch(/core\.propertiesIn\(this\.colección, PropiedadVisibl\w*\)/)
  })
})
