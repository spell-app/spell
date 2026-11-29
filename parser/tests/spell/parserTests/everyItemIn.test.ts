/**
 * `every` and `the first N` over a list's items, as over a type's (epic `data-explorer` P10, Q4):
 * `every recipe in its recipes where ...`, `the first 5 recipes in its recipes where ...`,
 * `the first 6 properties in mains`, `every collection in family cookbook where ...`.
 */
import { beforeAll, describe, expect, test } from "vite-plus/test"

import { parseSpellProject, registerTestComponentPack } from "spell/parser/spell/test"

/** A project of these lines:  its one file's errors and compiled code. */
function compiled(lines: readonly string[], path = "/A.spell") {
  return parseSpellProject([{ path, contents: `${lines.join("\n")}\n` }]).files[0]!
}

/** A place, a type saved in it, and a box holding a list of them:  `lines` in the box's action. */
const PROGRAM = (...lines: string[]) => [
  `family cookbook is a web server at "https://api.example.com/v1"`,
  `\trecipes live at "/dishes"`,
  `a "recipe" is a thing`,
  `\tit is saved in family cookbook`,
  `\tits "cuisine" is text`,
  `a "box" is a thing`,
  `\tits "recipes" is a list of recipes`,
  `\tits "collection" is a collection`,
  `\tto pick`,
  ...lines.map((line) => `\t\t${line}`)
]

describe("every and the first N over a list's items (epic `data-explorer` P10, Q4)", () => {
  beforeAll(registerTestComponentPack)

  test("`every recipe in its recipes where ...`:  its items that pass, as `the recipes in ... where` reads", () => {
    const { errors, compiled: code } = compiled(
      PROGRAM(
        `set a to every recipe in its recipes where its cuisine is "thai"`,
        `set b to the recipes in its recipes where its cuisine is "thai"`,
        `set c to every recipe in its recipes`
      )
    )
    expect(errors).toEqual([])
    const filter = `core.filter(await core.answerOf(this, "recipes"), (recipe) => recipe.cuisine === "thai")`
    expect(code).toContain(`const a = ${filter}`)
    expect(code).toContain(`const b = ${filter}`)
    expect(code).toContain(`const c = await core.answerOf(this, "recipes")`)
  })

  test("`the first 5 recipes in its recipes where ...`, and `the first 6 properties in mains`", () => {
    const { errors, compiled: code } = compiled(
      PROGRAM(
        `set a to the first 5 recipes in its recipes where its cuisine is "thai"`,
        `set mains to the collection's properties`,
        `set b to the first 6 properties in mains`,
        `set c to the first 6 properties in the collection's properties where its sortable`
      )
    )
    expect(errors).toEqual([])
    expect(code).toContain(
      `const a = core.rangeStartingAt(core.filter(await core.answerOf(this, "recipes"), (recipe) => recipe.cuisine === "thai"), 0, 5)`
    )
    expect(code).toContain(`const b = core.rangeStartingAt(mains, 0, 6)`)
    expect(code).toContain(
      `const c = core.rangeStartingAt(core.filter(this.collection.properties, (property) => property.sortable), 0, 6)`
    )
  })

  test("`every collection in family cookbook where ...`:  the place's collections that pass", () => {
    const { errors, compiled: code } = compiled(
      PROGRAM(`set a to every collection in family cookbook where its name is "recipes"`)
    )
    expect(errors).toEqual([])
    expect(code).toContain(
      `core.filter(await core.collectionsIn("family_cookbook"), (collection) => collection.name === "recipes")`
    )
  })

  test("a word naming another type than the list holds:  an error saying what it holds", () => {
    const { errors } = compiled(
      PROGRAM(
        `set mains to the collection's properties`,
        `set a to every recipe in mains where its cuisine is "thai"`,
        `set b to the first 2 recipes in mains where its cuisine is "thai"`
      )
    )
    expect(errors.join("\n")).toContain(`mains holds properties, not recipe`)
    expect(errors.join("\n")).toContain(`mains holds properties, not recipes`)
  })

  test("`for every recipe in its recipes`:  still a loop, its item named", () => {
    const { errors, compiled: code } = compiled(PROGRAM(`for every recipe in its recipes`, `\tprint its cuisine`))
    expect(errors).toEqual([])
    expect(code).toMatch(/core\.map\([^\n]*\(recipe\) =>/)
  })

  test("in Spanish:  `cada receta en sus recetas donde ...`, `las primeras 5 recetas en sus recetas donde ...`", () => {
    const { errors, compiled: code } = compiled(
      [
        `una "receta" es una cosa`,
        `\tsu "cocina" es texto`,
        `una "caja" es una cosa`,
        `\tsus "recetas" son una lista de recetas`,
        `\tpara elegir`,
        `\t\tfijar x en cada receta en sus recetas donde su cocina es "thai"`,
        `\t\tfijar y en las primeras 5 recetas en sus recetas donde su cocina es "thai"`
      ],
      "/A.es.spell"
    )
    expect(errors).toEqual([])
    expect(code).toMatch(/const x = core\.filter\([^\n]*\(receta\) => receta\.cocina === "thai"\)/)
    expect(code).toMatch(/const y = core\.rangeStartingAt\(core\.filter\([^\n]*, 0, 5\)/)
  })
})
