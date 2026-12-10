import { afterAll, describe, expect, test, vi } from "vite-plus/test"

import { core } from "spell/parser/core"
import { parseSpellProject, runSpellFiles } from "spell/parser/spell/test"

/**
 * A list of choices that can be nothing, read from a web server that sends `null` for one with none:
 * `its "shelf" is one of top, middle, bottom or nothing` -- `nothing` is no fourth choice, and the property may be
 * nothing, as `yes, no or nothing` may.
 */

afterAll(() => void vi.unstubAllGlobals())

/** `contents` compiled, as one file at `path`. */
function compile(contents: string, path = "/T.spell") {
  const [file] = parseSpellProject([{ path, contents }]).files
  return { compiled: file!.compiled, errors: file!.errors }
}

describe("a list of choices that can be nothing:  `one of a, b or nothing`", () => {
  test("`nothing` is no choice:  the property may be nothing (`orNothing`)", () => {
    const { compiled, errors } = compile('a "box" is a thing\n\tits "shelf" is one of top, middle, bottom or nothing\n')
    expect(errors).toEqual([])
    expect(compiled).toContain('static Shelves = ["top", "middle", "bottom"]')
    expect(compiled).toContain('this.declareProp("shelf", { oneOf: Box.Shelves, orNothing: true })')
  })

  test("said with `as`, and in Spanish:  `uno de a, b o nada`", () => {
    const en = compile('a "box" is a thing\n\tits "shelf" as one of top or nothing\n')
    expect(en.errors).toEqual([])
    expect(en.compiled).toContain('static Shelves = ["top"]')
    expect(en.compiled).toContain("orNothing: true")
    const es = compile('una "caja" es una cosa\n\tsu "estante" es uno de arriba, abajo o nada\n', "/T.es.spell")
    expect(es.errors).toEqual([])
    expect(es.compiled).toContain('static Estantes = ["arriba", "abajo"]')
    expect(es.compiled).toContain("orNothing: true")
  })

  test("a plain list is as it was:  no `orNothing`", () => {
    const { compiled } = compile('a "box" is a thing\n\tits "shelf" is one of top or bottom\n')
    expect(compiled).toContain('this.declareProp("shelf", { oneOf: Box.Shelves })')
  })

  test("a new one is nothing until it's set;  set to nothing again, no warning", () => {
    core.resetRuntime()
    const contents = 'a "box" is a thing\n\tits "shelf" is one of top or bottom or nothing\n'
    const { Box } = runSpellFiles([{ path: "/T.spell", contents }])("Box") as {
      Box: new () => { shelf: unknown }
    }
    const warn = vi.spyOn(core.console, "warn")
    const box = new Box()
    expect(box.shelf).toBe(undefined)
    box.shelf = "top"
    expect(box.shelf).toBe("top")
    box.shelf = undefined
    expect(box.shelf).toBe(undefined)
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  test("from a place:  `null` and left out are nothing, and `is nothing` is true for them", async () => {
    vi.stubGlobal("fetch", async () =>
      Response.json([
        { id: "1", name: "a", shelf: "top" },
        { id: "2", name: "b", shelf: null },
        { id: "3", name: "c" }
      ])
    )
    core.resetRuntime()
    const contents = `store is a web server at "https://store.test"
	it is read only

a "box" is a thing
	it is loaded from "/boxes"
	its "name" is text
	its "shelf" is one of top, middle, bottom or nothing
	its "spot" is
		if its shelf is nothing
			return "nowhere"
		return its shelf
`
    const { Box } = runSpellFiles([{ path: "/T.spell", contents }], { registered: true })("Box") as {
      Box: new () => unknown
    }
    const { items } = (await core.savedThings(Box)) as unknown as {
      items: { name: string; shelf: unknown; spot: string }[]
    }
    expect(items.map(({ name, shelf, spot }) => [name, shelf, spot])).toEqual([
      ["a", "top", "top"],
      ["b", undefined, "nowhere"],
      ["c", undefined, "nowhere"]
    ])
  })
})
