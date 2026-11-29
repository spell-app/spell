/**
 * A field holding other things' ids, and the field beside it that loads them (epic `data` P54, Owen's words):
 * `its "author keys" is a list of text`, then `its "authors" are the authors whose ids are its author keys`.
 * - Asked all at once:  a place that takes many ids is asked ONCE (`?ids=a,b`, epic `data` P57).
 * - One id the same, `its "owner" is the user whose id is its owner id`.
 */
import { afterEach, describe, expect, test, vi } from "vite-plus/test"

import { observe } from "spell/util"
import { core } from "spell/parser/core"
import { runSpell } from "spell/parser/spell/test"

const HOST = "https://library.test"

/** A stand-in library:  each address asked, answered from `routes`, else 404. */
function serve(routes: Record<string, unknown>): string[] {
  const asked: string[] = []
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = `${input instanceof Request ? input.url : input instanceof URL ? input.href : input}`
    asked.push(decodeURIComponent(url))
    const route = routes[decodeURIComponent(url)]
    return route === undefined ? new Response("no", { status: 404 }) : Response.json(route)
  })
  return asked
}

const LINES = [
  `library is a web server at "${HOST}"`,
  '\tit gives many at once by "ids"',
  '\tbooks live at "/books"',
  '\tauthors live at "/authors"',
  'a "book" is a thing',
  "\tit lives in library",
  '\tits "title" is text',
  '\tits "author keys" is a list of text, stored as "author_key"',
  '\tits "authors" are the authors whose ids are its author keys',
  '\tits "editor key" is text',
  '\tits "editor" is the author whose id is its editor key',
  'an "author" is a thing',
  "\tit lives in library",
  '\tits "name" is text'
]

afterEach(() => void vi.unstubAllGlobals())

describe("things loaded by the ids a field holds", () => {
  test("every id asked in ONE request, in their order, one id read in the same moment too", async () => {
    const asked = serve({
      [`${HOST}/books`]: [{ id: "b1", title: "Dune", author_key: ["a2", "a1"], editor_key: "a3" }],
      [`${HOST}/authors?ids=a2,a1,a3`]: [
        { id: "a1", name: "Frank" },
        { id: "a2", name: "Brian" },
        { id: "a3", name: "Sterling" }
      ]
    })
    core.resetRuntime()
    const { Book } = runSpell(LINES)("Book")
    const [book] = (await core.savedThings(Book as new () => unknown)).items as Array<{
      authors: unknown
      editor: unknown
    }>
    const namesOf = () =>
      (book!.authors as { items?: Array<{ name: string }> } | undefined)?.items?.map(({ name }) => name)
    // followed, as a drawing follows it:  a read nothing follows asks again each time
    let names: string[] | undefined
    let editor: string | undefined
    // each throws while it waits, as a drawing's read does:  then it's read again, once its answer comes
    const stop = observe(() => {
      try {
        names = namesOf()
      } catch {}
      try {
        editor = (book!.editor as { name?: string } | undefined)?.name
      } catch {}
    })
    await vi.waitFor(() => expect(names ?? namesOf()).toEqual(["Brian", "Frank"]))
    // the editor too, asked in the same moment:  one request for the three
    expect(asked.filter((url) => url.includes("/authors"))).toEqual([`${HOST}/authors?ids=a2,a1,a3`])
    await vi.waitFor(() => expect(editor ?? (book!.editor as { name?: string } | undefined)?.name).toBe("Sterling"))
    stop()
  })
})
