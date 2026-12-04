/**
 * A view's quoted word, on a view whose type declares a title, is its title (epic `data-explorer` P10, Q2b):
 * `<data-explorer "Recipes API"/>` ~== `<data-explorer title="Recipes API"/>`;  any other view's is still its id.
 */
import { beforeAll, describe, expect, test } from "vite-plus/test"

import { parseSpellProject, registerTestComponentPack } from "spell/parser/spell/test"

/** A project of these files:  each one's errors, warnings and compiled code, by its path. */
function compiled(files: Record<string, readonly string[]>) {
  const project = parseSpellProject(
    Object.entries(files).map(([path, lines]) => ({ path, contents: `${lines.join("\n")}\n` }))
  )
  return Object.fromEntries(project.files.map((file) => [file.path, file]))
}

const VIEWS = [
  `a "recipe" is a thing`,
  `a "data explorer" is a view`,
  `\tits "title" is text`,
  `\tto draw it`,
  `\t\t<text>{its title}</text>`,
  `a "tableau" is a view`,
  `\tto draw it`,
  `\t\t<text>T</text>`
]

/** A page drawing `lines`, after the views. */
const PAGE = (...lines: string[]) => [
  ...VIEWS,
  `a "main page" is a page`,
  `\tits "recipes" is a recipe`,
  `\tto draw it`,
  ...lines.map((line) => `\t\t${line}`)
]

describe("a titled view's quoted word (epic `data-explorer` P10, Q2b)", () => {
  beforeAll(registerTestComponentPack)

  test("its title;  any other view's still its id;  `id=` still names one", () => {
    const { "/A.spell": file } = compiled({
      "/A.spell": PAGE(`<data-explorer "Recipes API"/>`, `<data-explorer id="x" title="T"/>`, `<tableau "T1"/>`)
    })
    expect(file!.errors).toEqual([])
    expect(file!.compiled).toContain(`h("test-project-data-explorer", { title: "Recipes API" })`)
    expect(file!.compiled).toContain(`h("test-project-data-explorer", { id: "x", title: "T" })`)
    expect(file!.compiled).toContain(`h("test-project-tableau", { id: "T1" })`)
  })

  test("a quoted word naming something the page has too:  a warning saying how to draw that one", () => {
    const { "/A.spell": file } = compiled({ "/A.spell": PAGE(`<data-explorer "recipes"/>`) })
    expect(file!.errors).toEqual([])
    expect(file!.warnings.join("\n")).toContain(
      `<data-explorer "recipes"> takes "recipes" as its title, since it has one, not as the "recipes" this page has:  to draw that one, say id="recipes"`
    )
  })

  test("the view declared in a file read later:  an error saying to write `title=`", () => {
    const files = compiled({
      "/A.spell": [`a "main page" is a page`, `\tto draw it`, `\t\t<data-explorer "Recipes API"/>`],
      "/B.spell": VIEWS
    })
    expect(files["/A.spell"]!.errors.join("\n")).toContain(`say title="Recipes API", or declare the view first`)
  })

  test('in Spanish:  `su "título" es texto`', () => {
    const { "/A.es.spell": file } = compiled({
      "/A.es.spell": [
        `un "explorador" es una vista`,
        `\tsu "título" es texto`,
        `\tpara dibujarlo`,
        `\t\t<text>{su título}</text>`,
        `una "página principal" es una página`,
        `\tpara dibujarla`,
        `\t\t<explorador "Recetas"/>`
      ]
    })
    expect(file!.errors).toEqual([])
    expect(file!.compiled).toContain(`título: "Recetas"`)
  })
})
