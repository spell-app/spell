import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import { resolve } from "path"
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test"

import { SP } from "spell/parser/spell"
import { installDiskFetch, locationForDiskPath } from "spell/app/spaces/server/node/projects/disk-fetch"
import { fixtureFolder } from "spell/app/spaces/test"
import { registerTestComponentPack } from "spell/parser/spell/test"

/**
 * Compiles kept by what they were compiled from (`SP.CompileCache`, epic `language` P27):
 * Solitaire copied into a temp `@local/<folder>` group, as `SpellProject.imports.test.ts` does, compiled with a cache
 * kept in memory, then opened again as a reload would (`reopen()`).
 */
describe("SpellProject's compile cache", () => {
  const solitaire = fixtureFolder("@spell/examples/Solitaire")
  const workspace = mkdtempSync(resolve(tmpdir(), "spell-compile-cache-"))
  const FILES = ["Card.spell", "Deck.spell", "Pile.spell", "Solitaire.spell", "styles.css"]
  let entries: Map<string, string>
  let cache: SP.CompileCache

  /** Project `name` in the workspace:  Solitaire's files, then `json`'s imports ahead of them. */
  function makeProject(name: string, files = FILES, json: { imports?: unknown[] } = {}): SP.SpellProject {
    const dir = resolve(workspace, name)
    mkdirSync(dir)
    for (const file of files) copyFileSync(resolve(solitaire, file), resolve(dir, file))
    const imports = [...(json.imports ?? []), ...files.map((file) => ({ path: `/${file}`, active: true }))]
    writeFileSync(resolve(dir, SP.PROJECT_FILE), JSON.stringify({ imports }))
    const root = locationForDiskPath(resolve(dir, SP.PROJECT_FILE))!.projectRoot
    return new SP.SpellProject(`${root}/${name}`)
  }

  /** `project` as a reload finds it:  nothing parsed, nothing compiled. */
  function reopen(project: SP.SpellProject): void {
    project.resetCompiled()
    project.incremental = undefined
    project.compiledLanguages = undefined
    project.compiledFrom = undefined
  }

  /** What `project`'s compile wrote, to compare. */
  function output(project: SP.SpellProject) {
    const { compiled, declarations, words, targets } = project.cachedEntry()
    return { compiled, declarations, words, targets, map: project.sourceMapFileFor(project.targets[0]!).contents }
  }

  beforeAll(() => installDiskFetch())
  beforeEach(() => {
    entries = new Map()
    cache = SP.CompileCache.inMemory(entries)
    cache.logger.level = "OFF"
    SP.SpellProject.compileCache = cache
  })
  afterEach(() => {
    SP.SpellProject.compileCache = undefined
  })

  test("opened twice, Solitaire compiles once:  the second time it comes from the cache, the same", async () => {
    const project = makeProject("twice")
    await project.compile()
    expect(project.compiledFrom).toBe("compile")
    expect(cache.counts).toEqual({ compiled: 1, cached: 0 })
    expect(entries.size).toBe(1)
    const first = output(project)

    reopen(project)
    await project.compile()
    expect(project.compiledFrom).toBe("cache")
    expect(cache.counts).toEqual({ compiled: 1, cached: 1 })
    // nothing parsed:  a parse is still to come, for whatever needs one
    expect(project.spellFiles.every((file) => !file.match)).toBe(true)
    expect(output(project)).toEqual(first)
  })

  test("with the cache on and off, the output is the same", async () => {
    const project = makeProject("on-and-off")
    await project.compile()
    reopen(project)
    await project.compile()
    expect(project.compiledFrom).toBe("cache")
    const cached = output(project)

    SP.SpellProject.compileCache = undefined
    reopen(project)
    await project.compile()
    expect(project.compiledFrom).toBe("compile")
    expect(output(project)).toEqual(cached)
  })

  test("a compile behind a cache hit (cached:  false) gives what reads the parse:  another target's code", async () => {
    const project = makeProject("behind")
    await project.compile()
    const typescript = project.codeWithMapFor("ts/solid").code
    reopen(project)
    await project.compile()
    expect(project.compiledFrom).toBe("cache")

    // the editor's compileBehind() (epic `language` r11):  the compiled-code pane was empty after a cache hit
    await project.compile(undefined, { save: false, cached: false })
    expect(project.compiledFrom).toBe("compile")
    // not counted:  it never asked the cache
    expect(cache.counts).toEqual({ compiled: 1, cached: 1 })
    expect(project.compiled).toBeTruthy()
    expect(project.codeWithMapFor("ts/solid").code).toEqual(typescript)
  })

  test("a cache hit doesn't wait on saving its built files:  it saves them behind", async () => {
    const project = makeProject("save-behind")
    await project.compile()
    const compiled = project.compiled
    reopen(project)
    // as a page loaded again finds it:  nothing saved from it yet, so its built files are all sent
    ;(project as unknown as { savedTexts: WeakMap<object, string> }).savedTexts = new WeakMap()
    // a server that never answers the first built file saved:  the compile still comes back, with its program
    let sent = false
    project.declarationsFile.save = (() => {
      sent = true
      return new Promise(() => {})
    }) as typeof project.declarationsFile.save
    const contents = await project.compile()
    expect(project.compiledFrom).toBe("cache")
    expect(project.compiled).toEqual(compiled)
    expect(contents).toEqual(project.outputFile.contents)
    expect(sent).toBe(true)
  })

  test("an edit to any of its files compiles the project again:  Card, or Solitaire", async () => {
    const project = makeProject("edits")
    await project.compile()
    for (const name of ["Card.spell", "Solitaire.spell"]) {
      const file = project.spellFiles.find((it) => it.file === name)!
      await project.updateText(file, `${file.contents}\n// an edit\n`)
      reopen(project)
      await project.compile()
      expect(project.compiledFrom).toBe("compile")
    }
    expect(cache.counts).toEqual({ compiled: 3, cached: 0 })
    expect(entries.size).toBe(3)
  })

  test("the key follows a library imported as source:  an edit to it is a new key for the app", async () => {
    const lib = makeProject("srclib", ["Card.spell", "Deck.spell", "Pile.spell"])
    const app = makeProject("srcapp", ["Solitaire.spell", "styles.css"], {
      imports: [{ path: lib.projectId, source: true }]
    })
    const before = await cache.keyFor(app)
    expect(await cache.keyFor(app)).toBe(before)
    const card = lib.spellFiles.find((it) => it.file === "Card.spell")!
    card.contents = `${card.contents}\n<!-- an edit -->\n`
    expect(await cache.keyFor(app)).not.toBe(before)
  })

  test("a compile with parse errors isn't kept:  it compiles again, to show them", async () => {
    const project = makeProject("broken", ["Deck.spell"])
    await project.load(undefined)
    const deck = project.spellFiles[0]!
    await deck.load(undefined)
    deck.contents = `${deck.contents}\n<script>\nthis line means nothing at all ~~~\n</script>\n`
    await project.compile()
    expect(project.compiledCleanly).toBe(false)
    expect(entries.size).toBe(0)
  })
})

/**
 * A project split into pages alone in their files, as the editor compiles it:  limited to the pages in play
 * (`SpellProject.pagesInPlay`), and kept under a key naming them (epic `spell-main` I17).
 */
describe("the compile cache, for a project split into pages", () => {
  const workspace = mkdtempSync(resolve(tmpdir(), "spell-compile-cache-pages-"))
  const page = (name: string) => [`"${name} page" is a notebook page`, `\t# ${name}`, "\t<text>Counted</text>", ""]
  const FILES: Record<string, string> = {
    "Film.spell": page("film").join("\n"),
    "Other.spell": page("other").join("\n"),
    "Site.spell": [
      "guide is a site:",
      '\tit has a film page at "/films" , named "Film"',
      '\tit has an other page at "/other" , named "Other"',
      ""
    ].join("\n")
  }
  let entries: Map<string, string>
  let cache: SP.CompileCache

  /** Project `name` in the workspace:  the site and its two pages, each page alone in its file. */
  async function makeSite(name: string): Promise<SP.SpellProject> {
    const dir = resolve(workspace, name)
    mkdirSync(dir)
    for (const [file, text] of Object.entries(FILES)) writeFileSync(resolve(dir, file), text)
    const imports = Object.keys(FILES).map((file) => ({ path: `/${file}`, active: true }))
    writeFileSync(resolve(dir, SP.PROJECT_FILE), JSON.stringify({ imports }))
    const root = locationForDiskPath(resolve(dir, SP.PROJECT_FILE))!.projectRoot
    const project = new SP.SpellProject(`${root}/${name}`)
    await project.load(undefined)
    await Promise.all(project.spellFiles.map((file) => file.load(undefined)))
    return project
  }

  const pathOf = (project: SP.SpellProject, name: string) => project.spellFiles.find((it) => it.file === name)!.path

  beforeAll(() => {
    installDiskFetch()
    registerTestComponentPack()
  })
  beforeEach(() => {
    entries = new Map()
    cache = SP.CompileCache.inMemory(entries)
    cache.logger.level = "OFF"
    SP.SpellProject.compileCache = cache
  })
  afterEach(() => {
    SP.SpellProject.compileCache = undefined
  })

  test("the key names the pages in play:  never a whole compile's, nor another set's;  the same set, the same key", async () => {
    const project = await makeSite("keys")
    const film = pathOf(project, "Film.spell")
    const other = pathOf(project, "Other.spell")
    const whole = await cache.keyFor(project)
    project.pagesInPlay = new Set()
    const none = await cache.keyFor(project)
    project.pagesInPlay = new Set([film])
    const filmOnly = await cache.keyFor(project)
    project.pagesInPlay = new Set([other, film])
    const both = await cache.keyFor(project)
    expect(new Set([whole, none, filmOnly, both]).size).toBe(4)
    // the order they came into play in doesn't matter
    project.pagesInPlay = new Set([film, other])
    expect(await cache.keyFor(project)).toBe(both)
    // a path that's no page alone compiles nothing more:  the same key
    project.pagesInPlay = new Set([film, other, pathOf(project, "Site.spell")])
    expect(await cache.keyFor(project)).toBe(both)
    // pages in play on a project with none alone:  it compiles whole, so its key is the whole one's
    project.pagesInPlay = undefined
    expect(await project.alonePagesInPlay()).toBeUndefined()
  })

  test("an edit to a page out of play is a new key too:  every file's text is in it", async () => {
    const project = await makeSite("edit-out-of-play")
    project.pagesInPlay = new Set([pathOf(project, "Film.spell")])
    const before = await cache.keyFor(project)
    const other = project.spellFiles.find((it) => it.file === "Other.spell")!
    other.contents = `${other.contents}\t<text>More</text>\n`
    expect(await cache.keyFor(project)).not.toBe(before)
  })

  test("a limited compile is kept, and served again for that set of pages only, never saved", async () => {
    const project = await makeSite("limited")
    const film = pathOf(project, "Film.spell")
    project.pagesInPlay = new Set([film])
    // what saving sends:  a limited compile, from the cache or not, never calls it
    const writes = vi.spyOn(project as unknown as { writeOutput(): Promise<unknown> }, "writeOutput")
    await project.compile()
    expect(project.compiledFrom).toBe("compile")
    expect(project.compiledCleanly).toBe(true)
    expect(entries.size).toBe(1)
    const compiled = project.compiled

    // as a reload finds it:  the same page in play, from the cache
    project.resetCompiled()
    project.incremental = undefined
    for (const file of project.spellFiles) file.resetCompiled()
    await project.compile()
    expect(project.compiledFrom).toBe("cache")
    expect(project.compiled).toEqual(compiled)

    // another page in play:  a compile of its own
    project.incremental = undefined
    project.pagesInPlay.add(pathOf(project, "Other.spell"))
    await project.compile()
    expect(project.compiledFrom).toBe("compile")
    expect(entries.size).toBe(2)
    expect(writes).not.toHaveBeenCalled()
  })

  test("a page left out doesn't make a compile unclean:  it isn't parsed, and isn't in the program", async () => {
    const project = await makeSite("clean")
    project.pagesInPlay = new Set([pathOf(project, "Film.spell")])
    await project.compile(undefined, { save: false, cached: false })
    expect(project.spellFiles.find((it) => it.file === "Other.spell")!.match).toBeUndefined()
    expect(project.compiledCleanly).toBe(true)
  })

  test("takeFromCache():  a hit takes the entry, parsing nothing;  a miss, or a parse of our own, takes nothing", async () => {
    const project = await makeSite("take")
    project.pagesInPlay = new Set([pathOf(project, "Film.spell")])
    const key = (await project.compileCacheKey())!
    expect(await project.takeFromCache(key, { save: false })).toBe(false)
    await project.compile(undefined, { save: false })
    const compiled = project.compiled
    // parsed here:  what we have is never dropped for the cache's
    expect(project.needsFullParse).toBe(false)
    expect(await project.takeFromCache(key, { save: false })).toBe(false)

    project.resetCompiled()
    project.incremental = undefined
    expect(await project.takeFromCache(key, { save: false })).toBe(true)
    expect(project.compiledFrom).toBe("cache")
    expect(project.compiled).toEqual(compiled)
    expect(project.spellFiles.every((file) => !file.match)).toBe(true)
  })
})
