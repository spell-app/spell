import { afterEach, beforeEach, describe, expect, test } from "vite-plus/test"

import { waitUntil as waitAtMost } from "spell/util/timing"
import {
  CHANGES_AS_THEY_ARE,
  ChangeStream,
  eachMessageARow,
  type StreamHow,
  type StreamMessage
} from "spell/places/streamReaders"
import { GraphPlace, RestPlace, type PlaceEvent } from "spell/places"
import { StreamingServer } from "spell/server/test/streamingServers"

/** The waits after a break, short for a test. */
const FIRST_WAIT = 20

/** A recipe's change, as our server tells it. */
const recipe = (id: string, name: string) => ({ collection: "recipes", id, row: { id, name } })

/** Wait until `read()` says yes:  fails the test after 3 seconds. */
async function waitUntil(read: () => unknown): Promise<void> {
  if (!(await waitAtMost(() => !!read(), { timeout: 3, every: 0.01 }))) throw new Error(`never came:  ${read}`)
}

let service: StreamingServer
let streams: ChangeStream[]

/** A stream of `path`, every message it hears in `heard`. */
function streamOf(path: string, more: Partial<ConstructorParameters<typeof ChangeStream>[0]> = {}) {
  const heard: StreamMessage[] = []
  const address = path === "/socket" ? service.socketUrl(path) : `${service.url}${path}`
  const stream = new ChangeStream({
    address,
    firstWait: FIRST_WAIT,
    atOf: CHANGES_AS_THEY_ARE.atOf,
    onMessage: (message) => heard.push(message),
    ...more
  })
  streams.push(stream)
  return { stream, heard, names: () => heard.flatMap((message) => CHANGES_AS_THEY_ARE.eventsOf(message)) }
}

beforeEach(async () => {
  service = await new StreamingServer().start()
  // a long poll is open once it's answered:  nothing new answers after this long
  service.pollWait = 100
  streams = []
})

afterEach(async () => {
  for (const stream of streams) stream.close()
  await service.close()
})

describe("ChangeStream", () => {
  const ways: [string, StreamHow][] = [
    ["/events", "server-sent events"],
    ["/lines", "lines"],
    ["/poll", "long poll"],
    ["/socket", "socket"]
  ]

  test.each(ways)("%s:  heard as it's told, the way its answer says (%s)", async (path, how) => {
    const { stream, names } = streamOf(path)
    await waitUntil(() => stream.isOpen)
    service.tell(recipe("r-1", "Dal"))
    service.tell(recipe("r-2", "Tacos"))
    await waitUntil(() => names().length === 2)
    expect(stream.how).toBe(how)
    expect(names().map(({ id, row }) => [id, row?.name])).toEqual([
      ["r-1", "Dal"],
      ["r-2", "Tacos"]
    ])
    expect(stream.at).toBe("2")
  })

  test.each(ways)("%s:  a dropped connection carries on from where it stood, nothing twice", async (path) => {
    const { stream, names } = streamOf(path)
    await waitUntil(() => stream.isOpen)
    service.tell(recipe("r-1", "Dal"))
    await waitUntil(() => names().length === 1)
    const asked = service.asks.length
    service.dropConnections()
    // told while it's away:  heard on coming back
    service.tell(recipe("r-2", "Tacos"))
    await waitUntil(() => names().length === 2)
    expect(names().map(({ id }) => id)).toEqual(["r-1", "r-2"])
    expect(service.asks.slice(asked).some(({ since }) => since === "1")).toBe(true)
  })

  test("a break says it's away, and back:  what's heard may be out of date meanwhile", async () => {
    const said: string[] = []
    const { stream } = streamOf("/events", { onAway: () => said.push("away"), onBack: () => said.push("back") })
    await waitUntil(() => stream.isOpen)
    expect(stream.isAway).toBe(false)
    service.failNext(2)
    service.dropConnections()
    await waitUntil(() => said.length === 3)
    expect(said).toEqual(["back", "away", "back"])
  })

  test("a service that forgot that far back:  it starts over from now, and says so", async () => {
    let startedOver = 0
    const { stream, names } = streamOf("/events", { onStartOver: () => startedOver++ })
    await waitUntil(() => stream.isOpen)
    service.tell(recipe("r-1", "Dal"))
    await waitUntil(() => names().length === 1)
    service.forgetBefore(5)
    service.dropConnections()
    await waitUntil(() => startedOver === 1 && stream.isOpen)
    expect(stream.at).toBeUndefined()
    for (let at = 2; at <= 6; at++) service.tell(recipe(`r-${at}`, "more"))
    await waitUntil(() => names().length === 6)
  })

  test("events from another site, in a page, carry on by when it last heard one:  no header a browser would refuse", async () => {
    globalThis.location = { href: "http://elsewhere.test/", origin: "http://elsewhere.test" } as Location
    try {
      const { heard } = streamOf("/events")
      await waitUntil(() => service.asks.length === 1)
      service.tell(recipe("r-1", "Dal"))
      await waitUntil(() => heard.length === 1)
      const before = Date.now()
      service.dropConnections()
      await waitUntil(() => service.asks.length === 2)
      const [, again] = service.asks
      expect(Number(again!.query.since)).toBeLessThanOrEqual(before)
      expect(Number(again!.query.since)).toBeGreaterThan(before - 3000)
    } finally {
      delete (globalThis as { location?: Location }).location
    }
  })

  test("a message in pieces is put back together", async () => {
    service.slowBody = true
    for (const path of ["/events", "/lines"]) {
      const { stream, names } = streamOf(path)
      await waitUntil(() => stream.isOpen)
      const before = names().length
      service.tell(recipe("r-9", "Chana masala"))
      await waitUntil(() => names().length > before)
      expect(names().at(-1)?.row?.name).toBe("Chana masala")
    }
  })

  test("a socket says its hello each time it opens", async () => {
    const hello = JSON.stringify({ subscribe: "recipes" })
    const { stream } = streamOf("/socket", { hello: [hello] })
    await waitUntil(() => service.heard.length === 1)
    service.dropConnections()
    await waitUntil(() => service.heard.length === 2)
    expect(service.heard).toEqual([{ subscribe: "recipes" }, { subscribe: "recipes" }])
    expect(stream.isOpen).toBe(true)
  })

  test("listen():  one stream to an address, however many listen;  closed after the last", async () => {
    const first: StreamMessage[] = []
    const second: StreamMessage[] = []
    const address = `${service.url}/events`
    const stopFirst = ChangeStream.listen({ address, firstWait: FIRST_WAIT, onMessage: (one) => first.push(one) })
    const stopSecond = ChangeStream.listen({ address, firstWait: FIRST_WAIT, onMessage: (one) => second.push(one) })
    await waitUntil(() => service.asks.length === 1)
    service.tell(recipe("r-1", "Dal"))
    await waitUntil(() => first.length === 1 && second.length === 1)
    expect(service.asks).toHaveLength(1)
    stopFirst()
    stopSecond()
    service.tell(recipe("r-2", "Tacos"))
    await new Promise((done) => setTimeout(done, 50))
    expect(first).toHaveLength(1)
  })
})

describe("eachMessageARow()", () => {
  test("each message a row of its collection, by its id;  the ones it isn't to keep left out", () => {
    const mapping = eachMessageARow("recentChanges", { keep: (row) => row.wiki !== "canary" })
    const message = (row: unknown) => ({ data: JSON.stringify(row) })
    expect(mapping.eventsOf(message({ id: 7, title: "Moon", wiki: "enwiki" }))).toEqual([
      { collection: "recentChanges", id: "7", row: { id: 7, title: "Moon", wiki: "enwiki" } }
    ])
    expect(mapping.eventsOf(message({ id: 8, wiki: "canary" }))).toEqual([])
    expect(mapping.eventsOf(message({ title: "no id" }))).toEqual([])
  })
})

describe("RestPlace's announcements", () => {
  test("watched, its stream is heard, in our names;  one stream for every collection;  gone after the last", async () => {
    const place = new RestPlace({
      url: service.url,
      collections: { recipes: { fields: { title: "name" } } },
      announces: { at: "/events" }
    })
    expect(place.describe().live).toBe("push")
    const heard: PlaceEvent[] = []
    const stop = place.watch({ collection: "recipes" }, (event) => heard.push(event))
    const stopOther = place.watch({ collection: "cooks" }, () => {})
    await waitUntil(() => service.asks.length === 1)
    service.tell(recipe("r-1", "Dal"))
    service.tell({ collection: "cooks", id: "c-1", row: { id: "c-1" } })
    await waitUntil(() => heard.length === 1)
    expect(heard).toEqual([{ collection: "recipes", id: "r-1", row: { id: "r-1", title: "Dal" } }])
    expect(service.asks).toHaveLength(1)
    stop()
    stopOther()
  })

  test("one list's stream, each message a new thing of it, its id where the list keeps it (epic `data` Q132)", async () => {
    const place = new RestPlace({
      url: service.url,
      can: { idOf: "rcid" },
      collections: { recentChanges: {} },
      announces: { at: "/events", list: "recentChanges" }
    })
    const heard: PlaceEvent[] = []
    const stop = place.watch({ collection: "recentChanges" }, (event) => heard.push(event))
    await waitUntil(() => service.asks.length === 1)
    service.tell({ id: 7, title: "Dune", wiki: "enwiki" })
    await waitUntil(() => heard.length === 1)
    expect(heard).toEqual([
      { collection: "recentChanges", id: "7", row: { id: 7, rcid: "7", title: "Dune", wiki: "enwiki" } }
    ])
    stop()
  })

  test("its stream back after a break:  what's waiting can go", async () => {
    const place = new RestPlace({ url: service.url, announces: { at: "/lines" } })
    let back = 0
    place.onBack(() => back++)
    const stop = place.watch({ collection: "recipes" }, () => {})
    await waitUntil(() => service.asks.length === 1)
    await new Promise((done) => setTimeout(done, 20))
    service.dropConnections()
    await waitUntil(() => back === 1)
    stop()
  })

  test("its stream breaking says so;  its closing doesn't (epic `data` Q130)", async () => {
    const place = new RestPlace({ url: service.url, announces: { at: "/lines" } })
    let away = 0
    place.onAway(() => away++)
    const stop = place.watch({ collection: "recipes" }, () => {})
    await waitUntil(() => service.asks.length === 1)
    await new Promise((done) => setTimeout(done, 20))
    service.dropConnections()
    await waitUntil(() => away === 1)
    await waitUntil(() => service.asks.length === 2)
    stop()
    await new Promise((done) => setTimeout(done, 20))
    expect(away).toBe(1)
  })
})

describe("GraphPlace's subscriptions", () => {
  test("watched, it subscribes over graphql-transport-ws, hears each row, and subscribes again after a break", async () => {
    const place = new GraphPlace({
      url: `${service.url}/graphql`,
      collections: {
        recipes: { list: "recipes", fields: ["id", "title: name"], changes: { subscription: "recipeChanged" } }
      }
    })
    expect(place.describe().live).toBe("push")
    const heard: PlaceEvent[] = []
    let back = 0
    place.onBack(() => back++)
    const stop = place.watch({ collection: "recipes" }, (event) => heard.push(event))
    await waitUntil(() => service.subscribedFields.length === 1)
    expect(service.heard.map((message) => (message as { type: string }).type)).toEqual(["connection_init", "subscribe"])
    service.tellGraph("recipeChanged", { id: "r-1", title: "Dal" })
    await waitUntil(() => heard.length === 1)
    expect(heard).toEqual([{ collection: "recipes", id: "r-1", row: { id: "r-1", title: "Dal" } }])
    service.dropConnections()
    await waitUntil(() => service.subscribedFields.length === 1 && back === 1)
    stop()
    await waitUntil(() => service.subscribedFields.length === 0)
  })

  test("a collection with no subscription isn't watched", () => {
    const place = new GraphPlace({ url: service.url, collections: { recipes: { list: "recipes", fields: ["id"] } } })
    expect(place.describe().live).toBe("poll")
    place.watch({ collection: "recipes" }, () => {})()
    expect(service.asks).toEqual([])
  })
})
