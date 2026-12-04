/**
 * Two places of one name in one program (epic `language` P69, bug 3):  two imported projects that each have a `store`,
 * or a project's own `store` beside an import's.
 * - Importing a project runs its whole module, so each of its places is declared, picked or not;
 *   two of one name would mix up silently, the last one declared winning.
 * - Each place is known by its project as well as its name (epic `language` J310):  `@test/store-a#store` beside
 *   `@test/store-b#store`, so both work side by side, whatever the import order.
 * - Only places of projects with no address (a test's) can still share an id:  the compiler refuses them
 *   (`SP.SpellDeclarations.importScope()`, `checkImportClashes()`), and the core says so too, as a safety net
 *   (`ProgramPlaces.declare()`).
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test"

import { core, Place, Thing } from "spell/parser/core"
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

/** A library's declarations, compiled from `contents`, in a project with no address. */
function declarationsOf(contents: string) {
  return compiledSpellProject([{ path: "/Library.spell", contents }]).declarations
}

/** A library compiled from `contents` as project `projectPath`:  its code and declarations. */
function library(projectPath: string, contents: string) {
  return compiledSpellProject([{ path: "/Library.spell", contents }], { projectPath })
}

/** The import layer for `imports`, each `[project, declarations, picks]`. */
function importsOf(imports: Array<[string, SP.SpellDeclarationsData, string[]?]>) {
  const root = SP.Language.rootScopeFor([SP.Language.forFile("/App.spell")])
  return SP.SpellDeclarations.importScope(
    root,
    imports.map(([from, declarations, picks]) => ({ from, declarations, ...(picks && { import: picks }) }))
  )
}

describe("each place known by its project (J310):  the write-up's three projects", () => {
  const a = library("@test/store-a", STORE_A)
  const b = library("@test/store-b", STORE_B)
  /** `@test/store-a` whole, `@test/store-b` for `Film` alone, in `order`. */
  const IMPORTS = {
    "a first": [
      { from: "@test/store-a", declarations: a.declarations, module: "@spell/project/@test/store-a" },
      { from: "@test/store-b", declarations: b.declarations, import: ["Film"], module: "@spell/project/@test/store-b" }
    ],
    "b first": [
      { from: "@test/store-b", declarations: b.declarations, import: ["Film"], module: "@spell/project/@test/store-b" },
      { from: "@test/store-a", declarations: a.declarations, module: "@spell/project/@test/store-a" }
    ]
  } satisfies Record<string, SP.DeclarationsImport[]>
  const APP = "to look:\n\tset books to every book\n\tset films to every film"

  /** The app, compiled against its imports in `order`. */
  function app(order: keyof typeof IMPORTS) {
    const root = SP.Language.rootScopeFor([SP.Language.forFile("/App.spell")])
    const imports = SP.SpellDeclarations.importScope(root, IMPORTS[order])
    return compiledSpellProject([{ path: "/App.spell", contents: APP }], {
      parentScope: imports,
      projectPath: "@test/app"
    })
  }

  it("each library's place, and what's saved in it, by its project and name", () => {
    expect(a.code).toContain('name: "@test/store-a#store"')
    expect(a.code).toContain('place: "@test/store-a#store"')
    expect(b.code).toContain('name: "@test/store-b#store"')
    expect(b.code).toContain('place: "@test/store-b#store"')
    // its declarations keep the name people write, and say the project
    const place = b.declarations.statements.find(({ place }) => place)?.place
    expect(place).toMatchObject({ name: "store", project: "@test/store-b" })
  })

  it("the app compiles in either order;  B's place type stays off its import line", () => {
    for (const order of ["a first", "b first"] as const) {
      const { code } = app(order)
      expect(code).toContain('import { Book, Store } from "@spell/project/@test/store-a"')
      expect(code).toContain('import { Film } from "@spell/project/@test/store-b"')
    }
  })

  it("B's place is still films' place to the compiler:  its kind, as B says it", () => {
    const root = SP.Language.rootScopeFor([SP.Language.forFile("/App.spell")])
    const imports = SP.SpellDeclarations.importScope(root, IMPORTS["b first"])
    const film = imports.types.get("Film", "LOCAL_ONLY")?.savedPlace()
    expect(film?.placeType.placeProject).toBe("@test/store-b")
    expect(film?.placeType.placeKind).toBe("web server")
    expect(imports.types.get("Store", "LOCAL_ONLY")?.placeProject).toBe("@test/store-a")
  })

  it("`every collection in` a place names it by its id too, so a page in another project lists its collections", async () => {
    const root = SP.Language.rootScopeFor([SP.Language.forFile("/App.spell")])
    const imports = SP.SpellDeclarations.importScope(root, [IMPORTS["a first"][0]!])
    const contents = "to list:\n\tset collections to every collection in store"
    const { code } = compiledSpellProject([{ path: "/App.spell", contents }], {
      parentScope: imports,
      projectPath: "@test/app"
    })
    expect(code).toContain('core.collectionsIn("@test/store-a#store")')
    // run, the place it names is the one A declared:  its collection, books
    core.resetRuntime()
    runModule(a.code)
    const collections = await core.collectionsIn("@test/store-a#store")
    expect(collections.map(({ name }) => name)).toEqual(["books"])
  })

  describe("as the program runs", () => {
    afterEach(() => vi.unstubAllGlobals())

    /** Every address asked, as A's module, B's and the app's run in `order`, and the app reads books and films. */
    async function asked(order: keyof typeof IMPORTS): Promise<string[]> {
      const urls: string[] = []
      vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
        urls.push(String(input instanceof Request ? input.url : input))
        return Promise.resolve(Response.json([]))
      })
      core.resetRuntime()
      const modules = order === "a first" ? [a.code, b.code] : [b.code, a.code]
      const classes: Record<string, unknown> = {}
      for (const code of modules) Object.assign(classes, runModule(code))
      const { Book, Film } = classes as Record<string, typeof Thing>
      await core.savedThings(Book!)
      await core.savedThings(Film!)
      return urls
    }

    it("books read from A's address and films from B's, whatever the import order", async () => {
      for (const order of ["a first", "b first"] as const) {
        const urls = await asked(order)
        expect(urls.some((url) => url.startsWith("https://a.example.com") && url.includes("books"))).toBe(true)
        expect(urls.some((url) => url.startsWith("https://b.example.com") && url.includes("films"))).toBe(true)
        expect(urls.some((url) => url.startsWith("https://b.example.com") && url.includes("books"))).toBe(false)
      }
    })
  })
})

/** Run a library's compiled `code` on the core, as its module would:  what it exports, by name. */
function runModule(code: string): Record<string, unknown> {
  const body = code.replace(/^import .*$/gm, "").replace(/^export /gm, "")
  const names = [...code.matchAll(/^export (?:class|const|function) (\w+)/gm)].map(([, name]) => name)
  // oxlint-disable-next-line no-implied-eval -- running compiled spell, as a runner does, is the test
  const run = new Function("core", "Thing", "Place", `${body}\nreturn { ${names.join(", ")} }`)
  return run(core, Thing, Place) as Record<string, unknown>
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
