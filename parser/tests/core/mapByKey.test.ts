import { afterEach, describe, expect, test, vi } from "vite-plus/test"

import { core } from "spell/parser/core"
import { runSpellFiles } from "spell/parser/spell/test"

/**
 * A map keyed by name, read as a list of things with that name in their `key` (epic `data` P35's `code`, for names
 * that repeat):  compiled spell, on `core`, against a fake web server.
 * - A model kit:  its parts keyed by name, each part's sockets keyed by name, and its own parts inside, several levels
 *   deep.  Socket names repeat from part to part (`front`), so they can't be ids.
 * - `code` still reads as it did, and wins when a type declares both.
 */

const PLACE = `toy shop is a web server at "https://toys.example.com"
	it is read only
	kits live at "/kits"

a "kit" is a thing
	it is saved in toy shop
	its "title" is text
	its "parts" is a list of parts

a "part" is a thing
	its "key" is text
	its "kind" is text
	its "sockets" is a list of sockets
	its "parts" is a list of parts
	its "links" is a list of text

a "socket" is a thing
	its "key" is text
	its "side" is text

a "colour" is a thing
	its "code" is text
	its "key" is text
	its "name" is text
`

/** One kit, its parts three levels deep, as the server sends it:  each map keyed by name. */
const KITS = [
  {
    id: "k1",
    title: "Racer",
    parts: {
      chassis: {
        kind: "frame",
        sockets: { front: { side: "left" }, back: { side: "right" } },
        links: ["chassis.front axle.back"],
        parts: {
          axle: {
            kind: "rod",
            sockets: { front: { side: "left" }, back: { side: "left" } },
            parts: {
              wheel: { kind: "disc", sockets: { front: { side: "right" } }, parts: {} }
            }
          }
        }
      },
      spoiler: { kind: "wing", sockets: {}, parts: {} }
    }
  }
]

/** Waits for promises and timers. */
async function settled(): Promise<void> {
  for (let turns = 0; turns < 10; turns++) {
    await new Promise((resolve) => setTimeout(resolve, 5))
    core.flush()
  }
}

type Things<T = Record<string, unknown>> = { items: T[] }
type Part = {
  key: string
  kind: string
  sockets: Things<{ key: string; side: string }>
  parts: Things<Part>
  links: unknown
}

afterEach(() => void vi.unstubAllGlobals())

describe("a map keyed by name, read as a list of things with a key", () => {
  test("a kit's parts, their sockets and their own parts, three levels down, each a list of things with its key", async () => {
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = new URL(`${input instanceof Request ? input.url : input}`)
      return url.pathname === "/kits" ? Response.json(KITS) : new Response("Not Found", { status: 404 })
    })
    core.resetRuntime()
    const { Kit } = runSpellFiles([{ path: "/Toys.spell", contents: PLACE }])("Kit") as {
      Kit: (new () => unknown) & { savedIn: { select?: unknown } }
    }
    delete Kit.savedIn.select
    const [racer] = (await core.savedThings(Kit, {})).items as Array<{ title: string; parts: Things<Part> }>
    await settled()
    expect(racer!.title).toBe("Racer")
    expect(racer!.parts.items.map(({ key, kind }) => `${key} ${kind}`)).toEqual(["chassis frame", "spoiler wing"])
    const [chassis, spoiler] = racer!.parts.items
    expect(chassis!.sockets.items.map(({ key, side }) => `${key} ${side}`)).toEqual(["front left", "back right"])
    // a plain list of text stays one
    expect([...(chassis!.links as Iterable<string>)]).toEqual(["chassis.front axle.back"])
    const [axle] = chassis!.parts.items
    expect(axle!.key).toBe("axle")
    // the same socket name on another part:  a thing of its own, its side its own
    expect(axle!.sockets.items.map(({ key, side }) => `${key} ${side}`)).toEqual(["front left", "back left"])
    expect(axle!.sockets.items[0]).not.toBe(chassis!.sockets.items[0])
    const [wheel] = axle!.parts.items
    expect([wheel!.key, wheel!.kind]).toEqual(["wheel", "disc"])
    expect(wheel!.sockets.items.map(({ key, side }) => `${key} ${side}`)).toEqual(["front right"])
    // an empty map is an empty list
    expect(wheel!.parts.items).toEqual([])
    expect(spoiler!.sockets.items).toEqual([])
  })

  test("a type declaring both a code and a key:  the key goes in its code, as it did", async () => {
    const SHOP = `paint shop is a web server at "https://paints.example.com"
	it is read only
	tins live at "/tins"

a "tin" is a thing
	it is saved in paint shop
	its "colours" is a list of colours

${PLACE.slice(PLACE.indexOf('a "colour"'))}`
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = new URL(`${input instanceof Request ? input.url : input}`)
      return url.pathname === "/tins"
        ? Response.json([{ id: "t1", colours: { RED: { name: "Red" } } }])
        : new Response("Not Found", { status: 404 })
    })
    core.resetRuntime()
    const { Tin } = runSpellFiles([{ path: "/Paints.spell", contents: SHOP }])("Tin") as {
      Tin: (new () => unknown) & { savedIn: { select?: unknown } }
    }
    delete Tin.savedIn.select
    const [tin] = (await core.savedThings(Tin, {})).items as Array<{ colours: Things }>
    expect(tin!.colours.items.map(({ code, key, name }) => [code, key ?? "", name])).toEqual([["RED", "", "Red"]])
  })
})
