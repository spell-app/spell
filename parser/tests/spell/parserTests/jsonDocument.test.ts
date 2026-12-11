/**
 * A json document (epic `system-page` T62):  an object type, `a "data file" is a json document`, whose things keep every
 * key they're sent, AS IT WAS SENT, read from a thing's own address:
 * `- its "file" is a data file, loaded from "/systems/{id}/file"`.
 * - Compiled spell, on `core`, reading a fake web server.
 * - Its keys keep the server's names (`channel_data`, `odd key`), not ours:  the read is `asSent`.
 * - Its JSON is the whole file:  what `<json value={its file}>` shows.
 * - Its read stops at its `, up to 1 MB` (1 MB when it doesn't say):  past it, it fails as "limit".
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

/** A server holding one system and its file (`file()`'s answer, else `FILE`);  what it was asked, in order. */
function serve(file: () => Response = () => Response.json(FILE)): string[] {
  const asked: string[] = []
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = `${input instanceof Request ? input.url : input instanceof URL ? input.href : input}`
    asked.push(url)
    if (url === `${HOST}/systems`) return Response.json([{ id: 7, name: "Lab one" }])
    if (url === `${HOST}/systems/7/file`) return file()
    return new Response("no", { status: 404 })
  })
  return asked
}

/** `LINES`, its json document read as far as `upTo`, `, up to 2 KB`. */
function linesUpTo(upTo: string): string[] {
  return LINES.map((line) =>
    line === `a "data file" is a json document:` ? `a "data file" is a json document${upTo}:` : line
  )
}

/** The compiled code of `lines`, and its errors. */
function compile(lines: string[], path = "/T.spell") {
  return parseSpellProject([{ path, contents: `${lines.join("\n")}\n` }]).files[0]!
}

/** System 7's file, read through `lines`:  what it read, or what it failed with. */
async function readFile(lines: string[]): Promise<unknown> {
  core.resetRuntime()
  const { System } = runSpell(lines)("System, DataFile")
  delete (System as { savedIn: { select?: unknown } }).savedIn.select
  const [one] = (await core.savedThings(System as new () => unknown)).items as object[]
  return core.answerOf(one, "file").then(
    (file) => file,
    (error: unknown) => error
  )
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

  test("an object field in its owner's row keeps every key inside it as it was sent too:  only the row's own are ours", async () => {
    // a record's free-form fields, as a lab service sends a measurement's `meta` or an analysis's `output_data`
    const sent = { id: 7, display_name: "Lab one", output_data: FILE, meta: { settings: { bias_voltage_V: 15 } } }
    vi.stubGlobal("fetch", async () => Response.json([sent]))
    core.resetRuntime()
    const lines = [
      `acme is a web server at "${HOST}":`,
      `\t- it writes names like "hair_color"`,
      `a "system" is a thing:`,
      `\t- it is loaded from "/systems"`,
      `\t- it lives in acme`,
      `\t- its "display name" is text`,
      `\t- its "output data" is an object, stored as "output_data"`,
      `\t- its "meta" is an object`
    ]
    const { System } = runSpell(lines)("System")
    delete (System as { savedIn: { select?: unknown } }).savedIn.select
    const [one] = (await core.savedThings(System as new () => unknown)).items as Array<Record<string, unknown>>
    // the row's own fields by our names;  what's inside them, by the server's
    expect(one!.displayName).toBe("Lab one")
    expect(JSON.parse(JSON.stringify(one!.outputData))).toEqual(FILE)
    expect(JSON.parse(JSON.stringify(one!.meta))).toEqual(sent.meta)
  })
})

describe("a json document's most, `, up to 1 MB`", () => {
  test("is its bytes, 1 MB when it doesn't say;  in either language;  only a json document takes one", () => {
    expect(compile(LINES).compiled).toContain("static mostBytes = 1000000")
    const twoKB = compile(linesUpTo(", up to 2 KB"))
    expect(twoKB.errors).toEqual([])
    expect(twoKB.compiled).toContain("static mostBytes = 2000")
    expect(compile(linesUpTo(", up to 3 megabytes")).compiled).toContain("static mostBytes = 3000000")
    const es = compile(
      [
        `acme es un servidor web en "${HOST}":`,
        `un "archivo de datos" es un documento json, hasta 5 MB:`,
        `\t- vive en acme`
      ],
      "/T.es.spell"
    )
    expect(es.errors).toEqual([])
    expect(es.compiled).toContain("static mostBytes = 5000000")
    // an object type that isn't a json document has none;  nor does a thing take one
    expect(compile([`an "asset meta" is an object`]).compiled).not.toContain("mostBytes")
    expect(compile([`a "card" is a thing, up to 1 MB`]).errors).not.toEqual([])
  })

  test('a file that says it\'s bigger is never read:  it fails as "limit"', async () => {
    let read = false
    serve(
      () =>
        new Response(
          new ReadableStream(
            {
              pull() {
                read = true
              }
            },
            { highWaterMark: 0 }
          ),
          { headers: { "Content-Length": "2001", "Content-Type": "application/json" } }
        )
    )
    const error = await readFile(linesUpTo(", up to 2 KB"))
    expect(core.errorIs(error, "limit")).toBe(true)
    expect(read).toBe(false)
  })

  test("one that doesn't say is read as it comes, and dropped once it's past", async () => {
    const chunk = new TextEncoder().encode(`"${"x".repeat(998)}",`)
    let sent = 0
    let cancelled = false
    serve(
      () =>
        new Response(
          new ReadableStream(
            {
              start(controller) {
                controller.enqueue(new TextEncoder().encode("["))
              },
              pull(controller) {
                sent++
                controller.enqueue(chunk)
              },
              cancel() {
                cancelled = true
              }
            },
            { highWaterMark: 0 }
          )
        )
    )
    const error = await readFile(linesUpTo(", up to 2 KB"))
    expect(core.errorIs(error, "limit")).toBe(true)
    expect(cancelled).toBe(true)
    // `[` and two 1,000-byte pieces are past 2 KB:  nothing after them is asked for
    expect(sent).toBe(2)
  })

  test("one under it reads whole", async () => {
    serve()
    const file = (await readFile(linesUpTo(", up to 1 KB"))) as { toJSON(): Record<string, unknown> }
    const { $type: _, ...json } = file.toJSON()
    expect(json).toEqual(FILE)
  })
})
