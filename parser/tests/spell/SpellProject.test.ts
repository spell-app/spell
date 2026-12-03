import { afterEach, describe, test, expect, vi } from "vite-plus/test"

import { LoadableFile } from "spell/util"
import { P } from "spell/parser/parser"
import { TSWriter } from "spell/parser/parser/writers/TSWriter"
import { SP } from "spell/parser/spell"
import { parseSpellProject } from "spell/parser/spell/test"

// spell's project groups are spaces' (spell-app's):  a test double of them, registered as it loads (epic `repo-split` C11)
import "./projectGroups.double"

/**
 * `SpellProject` over projects written here, inline.
 * - A whole frozen project's parse (Solitaire's) is spell-app's test, beside the projects:
 *   its `tests/spell/SpellProject.test.ts`.
 */
describe("a program's own tests", () => {
  /** `files` combined as a project compiles them, then the lines that run the first time it loads. */
  function startLines(files: Array<{ path: string; contents: string }>): string[] {
    const parsed = parseSpellProject(files).files
    const parts = parsed.map(({ match, compiled }) =>
      match?.AST instanceof P.ASTStatementGroup ? match.AST : compiled
    )
    return SP.SpellProject.combineCompiled(parts)
      .split("\n")
      .filter((line) => line.startsWith("if (!core.isCarryingOver)"))
  }

  test("each `to test ...` runs at the end, in file order, the first time the program loads (P17)", () => {
    const lines = startLines([
      { path: "/A.spell", contents: "to test adding:\n\t1 + 1 should be 2" },
      { path: "/B.spell", contents: "to test subtracting:\n\t2 - 1 should be 1" }
    ])
    expect(lines).toEqual(["if (!core.isCarryingOver) testAdding()", "if (!core.isCarryingOver) testSubtracting()"])
  })

  test("not one the program already runs at its start:  `test adding`", () => {
    const lines = startLines([{ path: "/A.spell", contents: "to test adding:\n\t1 + 1 should be 2\ntest adding" }])
    expect(lines).toEqual(["if (!core.isCarryingOver) testAdding()"])
  })
})

describe("the program's `@spell/core` import names only the spell classes it uses (epic `elemental-spell` I2)", () => {
  /** The spell classes `contents`, a project's one file, imports from `@spell/core` when `writer` writes it. */
  function importedClasses(contents: string, writer: P.ProgramWriter = P.JSWriter.instance): string[] {
    const { scope, files } = parseSpellProject([{ path: "/test.spell", contents }])
    const parts = files.map(({ match, compiled }) => (match?.AST instanceof P.ASTStatementGroup ? match.AST : compiled))
    const header = SP.SpellProject.importHeaderFor(scope, writer)
    const code = SP.SpellProject.combineCompiled(parts, writer, header, scope)
    const imported = /^import \{ ([^}]*) \} from "@spell\/core"$/m.exec(code)?.[1] ?? ""
    const classes = Object.values(P.BUILT_IN_CLASS_NAMES)
    return imported.split(/,\s*/).filter((name) => classes.includes(name))
  }

  const THING = `a "card" is a thing where:\n\t- its "rank" is a number`
  const VIEW = `a "card" is a view where:\n\t- to draw it:\n\t\treturn <ui-text>card</ui-text>`
  const VIEWABLE_LIST = `${VIEW}\na "pile" is a viewable list of cards`

  test("a thing:  Thing alone", () => {
    expect(importedClasses(THING)).toEqual(["Thing"])
  })

  test("a view:  View alone", () => {
    expect(importedClasses(VIEW)).toEqual(["View"])
  })

  test("a list of views:  View and ViewableList, in the header's order", () => {
    expect(importedClasses(VIEWABLE_LIST)).toEqual(["View", "ViewableList"])
  })

  test("TypeScript's the same", () => {
    expect(importedClasses(VIEWABLE_LIST, TSWriter.instance)).toEqual(["View", "ViewableList"])
  })
})

// the bug of 2026-10-22:  a project copied to a folder of another name parsed its old words file as spell
describe("getFileForPath():  a file's kind is the END of its name", () => {
  /** The file `name` is, in a project. */
  function fileNamed(name: string): SP.AnySpellFile {
    return SP.SpellProject.getFileForPath(`@spell/test/calc2/${name}`)
  }

  test("spell source is `.spell`", () => {
    expect(fileNamed("Calculator.spell")).toBeInstanceOf(SP.SpellFile)
  })

  test("javascript, whatever comes before its `.js`:  an old name's words file, a minified helper", () => {
    expect(fileNamed("calculator.en.js")).toBeInstanceOf(SP.SpellJSFile)
    expect(fileNamed("Solitario.pt-BR.js")).toBeInstanceOf(SP.SpellJSFile)
    expect(fileNamed("helpers.min.js")).toBeInstanceOf(SP.SpellJSFile)
    expect(fileNamed("helpers.js")).toBeInstanceOf(SP.SpellJSFile)
  })

  test("CSS, and property editor pages", () => {
    expect(fileNamed("theme.dark.css")).toBeInstanceOf(SP.SpellCSSFile)
    expect(fileNamed(`Card${SP.EDITOR_PAGE_SUFFIX}`)).toBeInstanceOf(SP.SpellJSFile)
  })
})

/**
 * What a compile saves (epic `solid-2-final` P9):  `save: "later"` sends nothing till `saveUnsavedOutput()`,
 * and a built file is sent only when its text changed since we last sent it.
 */
describe("saving what a compile wrote", () => {
  const realFetch = LoadableFile.fetch
  afterEach(() => {
    LoadableFile.fetch = realFetch
  })

  /** A project with output written as a compile would, and every url saving it sends. */
  function compiledProject(projectName: string) {
    const project = new SP.SpellProject(`@spell/test/${projectName}`)
    project.contents = { manifest: {}, imports: [] }
    project.outputFile.contents = "export const one = 1\n"
    project.declarationsFile.contents = "{}"
    const sent: string[] = []
    LoadableFile.fetch = (async ({ url }: { url: string }) => {
      sent.push(url.split("/").at(-1)!)
      return ""
    }) as unknown as typeof LoadableFile.fetch
    return { project, sent }
  }

  test('`save: "later"`:  nothing sent, till `saveUnsavedOutput()`;  then once', async () => {
    const { project, sent } = compiledProject("LaterSaves")
    project.saveCompiled = "later"
    await project.saveOutput()
    expect(sent).toEqual([])
    expect(project.hasUnsavedOutput).toBe(true)
    await project.saveUnsavedOutput()
    expect(sent.sort()).toEqual(["LaterSaves.declarations.json5", "LaterSaves.en.js", "LaterSaves.spell.js"])
    expect(project.hasUnsavedOutput).toBe(false)
    sent.length = 0
    await project.saveUnsavedOutput()
    expect(sent).toEqual([])
  })

  test("a built file whose text hasn't changed isn't sent again", async () => {
    const { project, sent } = compiledProject("ChangedSaves")
    project.saveCompiled = true
    await project.saveOutput()
    expect(sent.length).toBe(3)
    sent.length = 0
    await project.saveOutput()
    expect(sent).toEqual([])
    project.outputFile.contents = "export const one = 2\n"
    await project.saveOutput()
    expect(sent).toEqual(["ChangedSaves.spell.js"])
  })

  test("a compile of some pages taken from elsewhere isn't saved:  its files load, to tell (editor I293)", async () => {
    const { project, sent } = compiledProject("SomePages")
    project.pagesInPlay = new Set()
    // a page is known by its text:  none is, till its file has loaded
    let isLoaded = false
    const page = { load: async () => (isLoaded = true) } as unknown as SP.SpellFile
    vi.spyOn(project, "load").mockResolvedValue(undefined as never)
    vi.spyOn(project, "spellFiles", "get").mockReturnValue([page])
    vi.spyOn(project, "hasAlonePages", "get").mockImplementation(() => isLoaded)
    const entry = { compiled: "", declarations: "{}", languages: [], words: {}, targets: {} }
    await project.takeCompiled(entry)
    expect(isLoaded).toBe(true)
    expect(sent).toEqual([])
  })

  test("a clean compile taken from elsewhere is kept in the compile cache, under the key it was asked by (I57)", async () => {
    const { project } = compiledProject("KeptElsewhere")
    const entries = new Map<string, string>()
    const cache = SP.CompileCache.inMemory(entries)
    vi.spyOn(cache, "keep")
    SP.SpellProject.compileCache = cache
    try {
      const entry = { compiled: "x", declarations: "{}", languages: [], words: {}, targets: {} }
      // with errors:  never kept;  no key:  never kept
      await project.takeCompiled({ ...entry, clean: false }, { save: false, cacheKey: "k1" })
      await project.takeCompiled({ ...entry, clean: true }, { save: false })
      expect(cache.keep).not.toHaveBeenCalled()
      await project.takeCompiled({ ...entry, clean: true }, { save: false, cacheKey: "k2" })
      // kept as compile() keeps its own:  the cache's own shape, without `clean`
      expect(cache.keep).toHaveBeenCalledWith("k2", entry)
      expect(project.compiledFrom).toBe("elsewhere")
    } finally {
      SP.SpellProject.compileCache = undefined
    }
  })

  test("the compile cache's key is of the text as typed:  an editor holding newer text hands it over first (editor I342)", async () => {
    const { project } = compiledProject("KeyAsTyped")
    const cache = SP.CompileCache.inMemory()
    vi.spyOn(cache, "keyFor").mockResolvedValue("key")
    SP.SpellProject.compileCache = cache
    try {
      let isHandedOver = false
      project.textLater({} as SP.SpellFile, () => (isHandedOver = true))
      expect(await project.compileCacheKey()).toBe("key")
      expect(isHandedOver).toBe(true)
    } finally {
      SP.SpellProject.compileCache = undefined
    }
  })
})

describe("SpellProject.holdReadsForIn():  a project's `holdReadsFor` (epic `data` P59, Q120)", () => {
  const PLACE = 'film archive is a web server at "https://swapi.py4e.com/api"\n'

  test("each place holds what it read as long as the project file says;  a place's own line wins", () => {
    const own = `${PLACE}\t- hold what it read for 1 hour after nothing uses it\n`
    const [byProject] = parseSpellProject([{ path: "/a.spell", contents: PLACE }], { holdReadsFor: 600 }).files
    const [byLine] = parseSpellProject([{ path: "/a.spell", contents: own }], { holdReadsFor: 600 }).files
    expect(byProject!.compiled).toContain("holdFor: 600")
    expect(byLine!.compiled).toContain("holdFor: 3600")
    expect(byLine!.compiled).not.toContain("holdFor: 600")
  })

  test("a project file that doesn't say:  no `holdFor`, the core's own 5 minutes", () => {
    const [file] = parseSpellProject([{ path: "/a.spell", contents: PLACE }]).files
    expect(file!.compiled).not.toContain("holdFor")
  })
})

/** A project's own elements, its component pack :  what its running code loads first. */
describe("a project's component pack", () => {
  test("its project file's `componentPack`:  its module, beside its compiled output", () => {
    const project = new SP.SpellProject("@spell/test/Widgets")
    project.contents = { manifest: {}, imports: [], componentPack: { name: "widgets", prefix: "widget-" } }
    expect(project.componentPack).toEqual({ name: "widgets", prefix: "widget-" })
    expect(project.packModule).toBe("@spell/pack/@spell/test/Widgets/__pack/widgets.pack.js")
    expect(project.packModules).toEqual([project.packModule])
    expect(project.withPackImports(`import { core } from "@spell/core"\n`)).toBe(
      `import {} from "@spell/pack/@spell/test/Widgets/__pack/widgets.pack.js"\nimport { core } from "@spell/core"\n`
    )
  })

  test("none declared:  no module, and its code as it was", () => {
    const project = new SP.SpellProject("@spell/test/Plain")
    project.contents = { manifest: {}, imports: [] }
    expect(project.componentPack).toBeUndefined()
    expect(project.packModules).toEqual([])
    expect(project.withPackImports("x\n")).toBe("x\n")
  })
})

// the bug of 2026-12-03:  every `.css` file compiled to `core.installStyles(undefined, ...)`, so one replaced the next
describe("a project's `.css` files each install a sheet of their own, named by their full path", () => {
  /** What `path`, a `.css` file holding `contents`, compiles to. */
  async function compiledCSS(path: string, contents: string): Promise<string | undefined> {
    const file = SP.SpellProject.getFileForPath(path) as SP.SpellCSSFile
    file.contents = contents
    return file.compile()
  }

  test("two files in one project:  two calls, each naming its own file", async () => {
    expect(await compiledCSS("@spell/test/twoSheets/page.css", ".page {}")).toBe(
      'core.installStyles("@spell/test/twoSheets/page.css", `.page {}`)'
    )
    expect(await compiledCSS("@spell/test/twoSheets/explorer.css", ".tree {}")).toBe(
      'core.installStyles("@spell/test/twoSheets/explorer.css", `.tree {}`)'
    )
  })
})
