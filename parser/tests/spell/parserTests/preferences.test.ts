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
