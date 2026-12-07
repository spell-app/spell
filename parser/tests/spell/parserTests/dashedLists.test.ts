/**
 * A list one item to a line (`SP.DashedList`):  a line ending its list's words in `:`, its items under it, each `- `.
 * - Where it may go:  a property's starting items, a `set`, a new name, what a step gives back, the last pair of a
 *   `new ... with`.
 * - Where it can't, and what's said there, in English and Spanish.
 */
import { describe, expect, test } from "vite-plus/test"

import { SP } from "spell/parser/spell"
import { parseSpellProject, runSpell } from "spell/parser/spell/test"

/** `lines` as one file:  its errors and compiled code, each call on one line however it's wrapped. */
function compiled(lines: readonly string[], path = "/Shelves.spell") {
  const file = parseSpellProject([{ path, contents: `${lines.join("\n")}\n` }]).files[0]!
  const code = file.compiled
    .replace(/\s+/g, " ")
    .replace(/\( /g, "(")
    .replace(/,? \)/g, ")")
  return { errors: file.errors.map((error) => `${error}`), compiled: code }
}

/** A box, with a name, a size and a property named `property`, an ordinary field. */
const BOX = [
  `a "box" is a thing`,
  `\tits "name" is text`,
  `\tits "size" is a number`,
  `\tits "property" is text`
]

/** The same, in Spanish. */
const CAJA = [`una "caja" es una cosa`, `\tsu "nombre" es texto`, `\tsu "tamaño" es un número`]

describe("a dashed list, where it may go", () => {
  test("a property's starting items:  plain values, and things from their pairs", () => {
    const { errors, compiled: code } = compiled([
      ...BOX,
      `a "shelf" is a thing`,
      `\tits "sizes" is a list of numbers:`,
      `\t\t- 25`,
      `\t\t// a comment, and a blank line, don't end it`,
      ``,
      `\t\t- 50`,
      `\tits "boxes" is a list of boxes:`,
      `\t\t- name = "top", size = 2, property = "name"`,
      `\t\t- name = "bottom"`,
      `\tits "count" is a number`
    ])
    expect(errors).toEqual([])
    expect(code).toContain(`init: () => new List({ instanceType: "number", items: [25, 50] })`)
    expect(code).toContain(
      `init: () => new List({ instanceType: "Box", items: [new Box({ name: "top", size: 2, property: "name" }), new Box({ name: "bottom" })] })`
    )
  })

  test("its items are there when it's made", () => {
    const run = runSpell([
      ...BOX,
      `a "shelf" is a thing`,
      `\tits "sizes" is a list of numbers:`,
      `\t\t- 25`,
      `\t\t- 50`,
      `\tits "boxes" is a list of boxes:`,
      `\t\t- name = "top", property = "title"`,
      `\t\t- name = "bottom"`,
      `shelf is a new shelf`
    ])
    const { shelf } = run("shelf") as {
      shelf: { sizes: { items: number[] }; boxes: { items: { name: string; property: string }[] } }
    }
    expect(shelf.sizes.items).toEqual([25, 50])
    expect(shelf.boxes.items.map((box) => box.name)).toEqual(["top", "bottom"])
    expect(shelf.boxes.items[0]!.property).toBe("title")
  })

  test("the subject left out, and `has ... as a new list of`", () => {
    const { errors, compiled: code } = compiled([
      `a "shelf" is a thing`,
      `\t- "sizes" is a list of numbers:`,
      `\t\t- 1`,
      `a shelf has widths as a new list of numbers:`,
      `\t- 2`
    ])
    expect(errors).toEqual([])
    expect(code).toContain(`new List({ instanceType: "number", items: [1] })`)
    expect(code).toContain(`new List({ instanceType: "number", items: [2] })`)
  })

  test("a set, a new name, what a step gives back, and the last pair of a new ... with", () => {
    const { errors, compiled: code } = compiled([
      ...BOX,
      `a "shelf" is a thing`,
      `\tits "sizes" is a list of numbers`,
      `\tits "boxes" is a list of boxes`,
      `\tto fill it`,
      `\t\tset its sizes to:`,
      `\t\t\t- 1`,
      `\t\t\t- 2`,
      `\t\tset the boxes to a new list of boxes:`,
      `\t\t\t- name = "a"`,
      `\t\twidths is a new list of numbers:`,
      `\t\t\t- 3`,
      `\t\tset crate to a new shelf with sizes = a new list of numbers:`,
      `\t\t\t- 4`,
      `\t\treturn a new list of boxes:`,
      `\t\t\t- name = "b"`
    ])
    expect(errors).toEqual([])
    expect(code).toContain(`this.sizes = [1, 2]`)
    expect(code).toContain(`this.boxes = new List({ instanceType: "Box", items: [new Box({ name: "a" })] })`)
    expect(code).toContain(`const widths = new List({ instanceType: "number", items: [3] })`)
    expect(code).toContain(`new Shelf({ sizes: new List({ instanceType: "number", items: [4] }) })`)
    expect(code).toContain(`return new List({ instanceType: "Box", items: [new Box({ name: "b" })] })`)
  })

  test("a value by name beside a line of pairs, and a new name's plain values say what they are", () => {
    const { errors, compiled: code } = compiled([
      ...BOX,
      `the spare is a new box with name = "spare"`,
      `to stack`,
      `\tset boxes to a new list of boxes:`,
      `\t\t- the spare`,
      `\t\t- name = "c"`,
      `\tset sizes to:`,
      `\t\t- 5`,
      `\t\t- 6`,
      `\treturn sizes`
    ])
    expect(errors).toEqual([])
    expect(code).toContain(`items: [spare, new Box({ name: "c" })]`)
    expect(code).toContain(`const sizes = [5, 6]`)
  })

  test("in Spanish", () => {
    const { errors, compiled: code } = compiled(
      [
        ...CAJA,
        `un "estante" es una cosa`,
        `\tsus "tamaños" es una lista de números:`,
        `\t\t- 25`,
        `\tsus "cajas" es una lista de cajas:`,
        `\t\t- nombre = "arriba", tamaño = 2`,
        `\tpara llenarlo`,
        `\t\tponer sus tamaños a:`,
        `\t\t\t- 1`,
        `\t\tdevolver una nueva lista de números:`,
        `\t\t\t- 7`
      ],
      "/Estantes.es.spell"
    )
    expect(errors).toEqual([])
    expect(code).toContain(`new List({ instanceType: "number", items: [25] })`)
    expect(code).toContain(`items: [new Caja({ nombre: "arriba", tamaño: 2 })]`)
    expect(code).toContain(`this.tamaños = [1]`)
    expect(code).toContain(`return new List({ instanceType: "number", items: [7] })`)
  })
})

describe("a dashed list, what's said where it's wrong", () => {
  test("each on the line it's about", () => {
    const { errors } = compiled([
      ...BOX,
      `a "shelf" is a thing`,
      `\tits "sizes" is a list of numbers:`,
      `\t\t- "fifty"`,
      `\t\t- size = 25`,
      `\t\t30`,
      `\t\t- it must not be empty`,
      `\t\t- 4`,
      `\t\t\t- 5`,
      `\tits "widths" is a list of numbers:`,
      `\tits "count" is a number`
    ])
    expect(errors).toEqual([
      `7:2 Each line under a list of numbers is one number:  "fifty" is a text`,
      `8:2 A number has no properties to set:  write each as a value, - 25`,
      `9:2 Each item of the list starts with "- ", one to a line`,
      `10:2 A rule about the list goes on its line, before the ":", e.g. ", which must not be empty"`,
      `12:3 One item to a line:  an item of a list has nothing indented under it`,
      `13:34 A list ends in ":" only when its items follow, indented under it, one to a line:  - 25`
    ])
  })

  test("pairs with no type to make", () => {
    const { errors } = compiled([`to stack`, `\tset columns to:`, `\t\t- name = "a"`, `\treturn columns`])
    expect(errors).toEqual([`3:2 Say what "columns" holds, e.g. "set columns to a new list of text"`])
  })

  test("values one to a line where a line's indented lines are its steps, or a value worked out", () => {
    const { errors } = compiled([
      `a "shelf" is a thing`,
      `\tits "sizes" is:`,
      `\t\t- 25`,
      `\tits "count" is a number`,
      `to count`,
      `\tfor each size in:`,
      `\t\t- 1`,
      `\t\t- 2`,
      `\treturn 3`,
      `to show the sizes:`,
      `\t- 25`
    ])
    expect(errors).toEqual([
      `2:1 Say what "sizes" holds, e.g. "its "sizes" is a list of numbers:"`,
      `6:1 What's indented under this line is its steps, not a list:  name the list first, e.g. its "..." is a list of numbers:, and use its name here`,
      `10:0 What's indented under this line is its steps, not a list:  name the list first, e.g. its "..." is a list of numbers:, and use its name here`
    ])
  })

  test("in Spanish", () => {
    const { errors } = compiled(
      [
        ...CAJA,
        `un "estante" es una cosa`,
        `\tsus "tamaños" es una lista de números:`,
        `\t\t- "cincuenta"`,
        `\t\t- tamaño = 25`,
        `\t\t30`,
        `\t\t- no debe estar vacía`,
        `\t\t- 4`,
        `\t\t\t- 5`,
        `\tsus "anchos" es una lista de números:`,
        `\tsus "altos" es:`,
        `\t\t- 1`,
        `\tsu "cuenta" es un número`
      ],
      "/Estantes.es.spell"
    )
    expect(errors).toEqual([
      `6:2 Cada línea bajo una lista de números es un número:  "cincuenta" es un texto`,
      `7:2 Un número no tiene propiedades que fijar:  escribe cada uno como un valor, - 25`,
      `8:2 Cada elemento de la lista empieza con "- ", uno por línea`,
      `9:2 Una regla sobre la lista va en su línea, antes de los ":", p. ej. ", que no debe estar vacía"`,
      `11:3 Un elemento por línea:  un elemento de una lista no lleva nada con sangría debajo`,
      `12:37 Una lista termina en ":" solo cuando la siguen sus elementos, con sangría debajo, uno por línea:  - 25`,
      `13:1 Di qué contiene "altos", p. ej. "sus "altos" es una lista de números:"`
    ])
    // what's under a step's line is its steps:  `para mostrar los tamaños:`, an action
    const steps = compiled([`para mostrar los tamaños:`, `\t- 25`], "/Estantes.es.spell")
    expect(steps.errors).toEqual([
      `1:0 Lo que va con sangría bajo esta línea son sus pasos, no una lista:  nombra la lista primero, p. ej. sus "..." es una lista de números:, y usa su nombre aquí`
    ])
  })
})

describe("a bracketed list of things ending its line:  an old form, written one to a line by its fix", () => {
  /** `lines` parsed:  its old forms' warnings, and its text upgraded. */
  function upgrade(lines: readonly string[], path = "/Shelves.spell") {
    const text = `${lines.join("\n")}\n`
    const file = parseSpellProject([{ path, contents: text }]).files[0]!
    const uses = SP.OldForms.uses({ match: file.match, parseText: text })
    return { uses, upgraded: SP.OldForms.upgraded(text, uses) }
  }

  test("a set, a new name, what a step gives back, the last pair of a new ... with:  each warned, each rewritten", () => {
    const { uses, upgraded } = upgrade([
      ...BOX,
      `a "shelf" is a thing`,
      `\tits "boxes" is a list of boxes`,
      `to stack`,
      `\tset boxes to [(a new box with name = "a", size = 1), (a new box with name = "b")]`,
      `\tspares is [(a new box)]`,
      `\tset crate to a new shelf with boxes = [(a new box with name = "c")]`,
      `\treturn [(a new box with name = "d")]`
    ])
    expect(uses.map((use) => [use.form.id, use.isDropped])).toEqual([
      ["bracketed-things", false],
      ["bracketed-things", false],
      ["bracketed-things", false],
      ["bracketed-things", false]
    ])
    expect(uses[0]!.message).toBe(
      'A list of things goes one to a line:  end this line "a new list of boxes:", then each under it, "- name = "a", size = 1".  ' +
        "Spell 0.11 changed this on 2026-12-06.  Your program still runs, but this line will give an error from Spell 1.0 on, so it's best to fix it now."
    )
    expect(upgraded).toContain(
      [
        `to stack`,
        `\tset boxes to a new list of boxes:`,
        `\t\t- name = "a", size = 1`,
        `\t\t- name = "b"`,
        `\tspares is a new list of boxes:`,
        `\t\t- a new box`,
        `\tset crate to a new shelf with boxes = a new list of boxes:`,
        `\t\t- name = "c"`,
        `\treturn a new list of boxes:`,
        `\t\t- name = "d"`
      ].join("\n")
    )
    // the upgraded file:  no old form, nothing wrong
    const again = parseSpellProject([{ path: "/Shelves.spell", contents: upgraded }]).files[0]!
    expect(again.errors.map(String)).toEqual([])
    expect(SP.OldForms.uses({ match: again.match, parseText: upgraded })).toEqual([])
  })

  test("not plain values, not a property worked out, not a list inside its line", () => {
    const { uses } = upgrade([
      ...BOX,
      `a "shelf" is a thing`,
      `\tits "spare" is [(a new box with name = "s")]`,
      `to stack`,
      `\tset sizes to [25, 50]`,
      `\tset count to the number of items in [(a new box), (a new box)] + 1`,
      `\treturn sizes`
    ])
    expect(uses).toEqual([])
  })

  test("in Spanish", () => {
    const { uses, upgraded } = upgrade(
      [...CAJA, `para apilar`, `\tponer cajas a [(una nueva caja con nombre = "a")]`, `\tdevolver cajas`],
      "/Estantes.es.spell"
    )
    expect(uses[0]!.message).toMatch(
      /^Una lista de cosas va una por línea:  termina esta línea con "una nueva lista de cajas:", y pon cada una debajo, "- nombre = "a""\./
    )
    expect(upgraded).toContain(`\tponer cajas a una nueva lista de cajas:\n\t\t- nombre = "a"\n`)
  })
})
