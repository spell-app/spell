/**
 * A json document (epic `system-page` T62):  an object type, `a "data file" is a json document`, whose things keep every
 * key they're sent, AS IT WAS SENT, read from a thing's own address:
 * `- its "file" is a data file, loaded from "/systems/{id}/file"`.
 * - Compiled spell, on `core`, reading a fake web server.
 * - Its keys keep the server's names (`channel_data`, `odd key`), not ours:  the read is `asSent`.
 * - Its JSON is the whole file:  what `<json from={its file}>` shows.
 */
import { afterEach, describe, expect, test, vi } from "vite-plus/test"

import { core } from "spell/parser/core"
import { parseSpellProject, runSpell } from "spell/parser/spell/test"

const HOST = "https://web.test"

const LINES = [
  `acme is a web server at "${HOST}":`,
  `\t- it writes names like "hair_color"`,
  `a "system" is a thing:`,
  `\t- it is loaded from "/systems"`,
  `\t- its "name" is text`,
  `\t- its "file" is a data file, loaded from "/systems/{id}/file"`,
  `a "data file" is a json document:`,
  `\t- it lives in acme`
]

/** The file the server holds for system 7:  any keys, any depth, a list inside it. */
const FILE = { channel_data: [{ gain_db: 1.5 }, { gain_db: 2 }], "odd key": "x", nested: { deeper: { n: 1 } } }

/** A server holding one system and its file;  what it was asked, in order. */
function serve(): string[] {
  const asked: string[] = []
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = `${input instanceof Request ? input.url : input instanceof URL ? input.href : input}`
    asked.push(url)
    if (url === `${HOST}/systems`) return Response.json([{ id: 7, name: "Lab one" }])
    if (url === `${HOST}/systems/7/file`) return Response.json(FILE)
    return new Response("no", { status: 404 })
  })
  return asked
}

afterEach(() => void vi.unstubAllGlobals())

describe("a json document", () => {
  test("is an object type, in either language:  it keeps every key", () => {
    const { compiled, errors } = parseSpellProject([{ path: "/T.spell", contents: `${LINES.join("\n")}\n` }]).files[0]!
    expect(errors).toEqual([])
    expect(compiled).toContain("export class DataFile extends Thing {\n  static keepsEveryKey = true")
    expect(compiled).toContain(`listsUnder: { systems: { file: "/systems/{id}/file" } }`)
    const es = [
      `acme es un servidor web en "${HOST}":`,
      `un "sistema" es una cosa:`,
      `\t- vive en acme`,
      `\t- su "archivo" es un archivo de datos, cargado desde "/systems/{id}/file"`,
      `un "archivo de datos" es un documento json:`,
      `\t- vive en acme`
    ]
    const spanish = parseSpellProject([{ path: "/T.es.spell", contents: `${es.join("\n")}\n` }]).files[0]!
    expect(spanish.errors).toEqual([])
    expect(spanish.compiled).toContain("static keepsEveryKey = true")
  })

  test("read from its owner's address, it keeps every key as it was sent, and its JSON is the whole file", async () => {
    const asked = serve()
    core.resetRuntime()
    const { System } = runSpell(LINES)("System, DataFile")
    delete (System as { savedIn: { select?: unknown } }).savedIn.select
    const [one] = (await core.savedThings(System as new () => unknown)).items as object[]
    const file = (await core.answerOf(one, "file")) as { toJSON(): Record<string, unknown> }
    const { $type, ...json } = file.toJSON()
    expect($type).toBe("DataFile")
    // the server's names, not ours (`channelData`), though the place writes names like "hair_color"
    expect(json).toEqual(FILE)
    expect(asked).toEqual([`${HOST}/systems`, `${HOST}/systems/7/file`])
  })
})
