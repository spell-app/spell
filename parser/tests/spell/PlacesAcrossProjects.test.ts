/**
 * Two places of one name in one program (epic `language` P69, bug 3):  two imported projects that each have a `store`,
 * or a project's own `store` beside an import's.
 * - Importing a project runs its whole module, so each of its places is declared, picked or not;
 *   two of one name would mix up silently, the last one declared winning.
 * - The compiler refuses them (`SP.SpellDeclarations.importScope()`, `checkImportClashes()`);
 *   the core says so too, as a safety net (`ProgramPlaces.declare()`).
 */
import { describe, expect, it } from "vite-plus/test"

import { core, Place } from "spell/parser/core"
import { SP } from "spell/parser/spell"
import { compiledSpellProject, parseSpellProject } from "spell/parser/spell/test"

const STORE_A = [
  'store is a web server at "https://a.example.com"',
  "a book is a thing:",
  "\t- it is saved in the store",
  '\t- its "title" is text'
].join("\n")

const STORE_B = [
  'store is a web server at "https://b.example.com"',
  "a film is a thing:",
  "\t- it is saved in the store",
  '\t- its "title" is text',
  "a director is a thing:",
  '\t- its "name" is text'
].join("\n")

/** A library's declarations, compiled from `contents`. */
function declarationsOf(contents: string) {
  return compiledSpellProject([{ path: "/Library.spell", contents }]).declarations
}

/** The import layer for `imports`, each `[project, declarations, picks]`. */
function importsOf(imports: Array<[string, SP.SpellDeclarationsData, string[]?]>) {
  const root = SP.Language.rootScopeFor([SP.Language.forFile("/App.spell")])
  return SP.SpellDeclarations.importScope(
    root,
    imports.map(([from, declarations, picks]) => ({ from, declarations, ...(picks && { import: picks }) }))
  )
}

describe("two places of one name in one program", () => {
  const a = declarationsOf(STORE_A)
  const b = declarationsOf(STORE_B)

  it("two imports that each have one:  an error naming the place and both projects", () => {
    expect(() =>
      importsOf([
        ["@test/store-a", a],
        ["@test/store-b", b, ["Director"]]
      ])
    ).toThrow(/two other projects, @test\/store-a and @test\/store-b, .* a place named "store"/)
  })

  it("whichever comes first", () => {
    expect(() =>
      importsOf([
        ["@test/store-b", b, ["Director"]],
        ["@test/store-a", a]
      ])
    ).toThrow(/@test\/store-b and @test\/store-a/)
  })

  it("a project's own place, named like one an import has but didn't pick:  an error naming both", () => {
    const imports = importsOf([["@test/store-b", b, ["Director"]]])
    const contents = 'store is a web server at "https://app.example.com"\nto look:\n\tprint every director'
    const { scope } = parseSpellProject([{ path: "/App.spell", contents }], { parentScope: imports })
    expect(() => SP.SpellDeclarations.checkImportClashes(scope)).toThrow(
      /Your project and @test\/store-b, .* a place named "store"/
    )
  })

  it("places of different names:  no error", () => {
    const other = declarationsOf(
      STORE_B.replace("store is", "shop is").replace("saved in the store", "saved in the shop")
    )
    expect(() =>
      importsOf([
        ["@test/store-a", a],
        ["@test/store-b", other, ["Director"]]
      ])
    ).not.toThrow()
  })
})

describe("the core, declaring a place's name twice", () => {
  class StoreA extends Place {}
  class StoreB extends Place {}

  it("from another place's line:  says so (under a test, throws)", () => {
    core.resetRuntime()
    core.place(new StoreA(), { name: "store", kind: "in memory" })
    expect(() => core.place(new StoreB(), { name: "store", kind: "in memory" })).toThrow(/"store" is declared twice/)
  })

  it("the same line run again:  nothing to say", () => {
    core.resetRuntime()
    core.place(new StoreA(), { name: "store", kind: "in memory" })
    expect(() => core.place(new StoreA(), { name: "store", kind: "in memory" })).not.toThrow()
  })
})
