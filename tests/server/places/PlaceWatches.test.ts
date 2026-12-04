import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { afterEach, describe, expect, test, vi } from "vite-plus/test"

import { MemoryPlace, RemotePlace, type LiveChannel, type Place, type PlaceEvent } from "spell/places"
import { SRV } from "spell/server"
import { PlaceServer, PlaceWatches } from "spell/server/places"

/** Every server a test started, and its folder. */
const ends: (() => Promise<void>)[] = []

afterEach(async () => {
  await Promise.all(ends.splice(0).map((end) => end()))
})

/** A page server with live reload, serving `places` behind its guard, pages watching them on their live socket. */
async function pageServer(places: Record<string, Place>) {
  const root = mkdtempSync(join(tmpdir(), "spell-watches-"))
  const web = new SRV.WebServer({ root, mounts: [], live: true })
  const server = new PlaceServer({ places }).route(web.router, web.guard)
  const watches = PlaceWatches.for({ live: web.live!, guard: web.guard })
  const { port } = await web.listen({ port: 0 })
  ends.push(async () => {
    await web.close()
    rmSync(root, { recursive: true, force: true })
  })
  return { web, server, watches, port, token: web.guard.token }
}

/** A page's live socket on the page server at `port`:  a `LiveChannel`, and what it heard. */
async function livePage(port: number) {
  const socket = new WebSocket(`ws://127.0.0.1:${port}${SRV.LIVE_EVENTS}`)
  const heard: { event: string; data: unknown }[] = []
  const listeners = new Map<string, Set<(data: unknown) => void>>()
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(String(data)) as { event: string; data: unknown }
    heard.push(message)
    for (const listener of listeners.get(message.event) ?? []) listener(message.data)
  })
  await new Promise((done) => socket.addEventListener("open", done))
  const channel: LiveChannel = {
    send: (event, data) => {
      if (socket.readyState !== WebSocket.OPEN) return false
      socket.send(JSON.stringify({ event, data }))
      return true
    },
    on: (event, listener) => {
      let set = listeners.get(event)
      if (!set) listeners.set(event, (set = new Set()))
      set.add(listener)
      return () => set!.delete(listener)
    }
  }
  ends.push(async () => socket.close())
  return { socket, channel, heard }
}

/** A recipe box that tells of its changes, counting its lists. */
function recipeBox() {
  const box = new MemoryPlace({ collections: { recipes: [{ id: "r1", title: "Soup" }] } })
  const list = vi.spyOn(box, "list")
  const watch = vi.spyOn(box, "watch")
  return { box, list, watch }
}

describe("PlaceWatches", () => {
  test("a list of a place that tells says so;  one that only polls doesn't", async () => {
    const polled = new MemoryPlace({ collections: { recipes: [] }, capabilities: { live: "poll" } })
    const { port, token } = await pageServer({ box: recipeBox().box, polled })
    const page = await livePage(port)
    const told = new RemotePlace({ url: `http://127.0.0.1:${port}/api/places/box`, token, live: page.channel })
    const asked = new RemotePlace({ url: `http://127.0.0.1:${port}/api/places/polled`, token, live: page.channel })
    expect(told.describe().live).toBe("poll")
    await told.list("recipes", {}, {})
    await asked.list("recipes", {}, {})
    expect(told.describe().live).toBe("push")
    expect(asked.describe().live).toBe("poll")
  })

  test("5 pages watching one list are one watch of the place;  each is told only that it changed, and asks itself", async () => {
    const { box, watch } = recipeBox()
    const { port, token, watches } = await pageServer({ box })
    const pages = await Promise.all([1, 2, 3, 4, 5].map(() => livePage(port)))
    const heard: PlaceEvent[][] = []
    const stops = await Promise.all(
      pages.map(async ({ channel }, at) => {
        const remote = new RemotePlace({ url: `http://127.0.0.1:${port}/api/places/box`, token, live: channel })
        await remote.list("recipes", {}, {})
        heard[at] = []
        return remote.watch({ collection: "recipes" }, (event) => heard[at]!.push(event))
      })
    )
    await vi.waitFor(() => expect(watches.count).toBe(5))
    // one place, one watcher list:  its own watch is held per page's socket, all on the one place
    expect(watch).toHaveBeenCalledTimes(5)
    await box.apply([{ kind: "update", collection: "recipes", id: "r1", fields: { title: "Stew" } }], {})
    await vi.waitFor(() => expect(heard.every((events) => events.length === 1)).toBe(true))
    expect(heard[0]).toEqual([{ collection: "recipes", id: "r1", row: { id: "r1", title: "Stew" } }])
    // the announcement held no row:  only the watch's id
    const announced = pages[0]!.heard.find(({ event }) => event === "place-changed")
    expect(announced?.data).toEqual({ id: expect.any(String) })
    for (const stop of stops) stop()
    await vi.waitFor(() => expect(watches.count).toBe(0))
  })

  test("a page's socket closing stops its watches", async () => {
    const { box } = recipeBox()
    const { port, token, watches } = await pageServer({ box })
    const page = await livePage(port)
    const remote = new RemotePlace({ url: `http://127.0.0.1:${port}/api/places/box`, token, live: page.channel })
    await remote.list("recipes", {}, {})
    remote.watch({ collection: "recipes" }, () => {})
    await vi.waitFor(() => expect(watches.count).toBe(1))
    page.socket.close()
    await vi.waitFor(() => expect(watches.count).toBe(0))
  })

  test("a watch without this run's token is refused, and nothing's watched", async () => {
    const { box, watch } = recipeBox()
    const { port } = await pageServer({ box })
    const page = await livePage(port)
    page.channel.send("place-watch", { id: "w1", url: "/api/places/box", collection: "recipes", token: "old" })
    await vi.waitFor(() =>
      expect(page.heard.find(({ event }) => event === "place-watching")?.data).toEqual({
        id: "w1",
        tells: false,
        why: "stale token"
      })
    )
    expect(watch).not.toHaveBeenCalled()
  })

  test("a watch from a page with no token at all (the editor's) is refused as no token, not stale:  it says nothing", async () => {
    const { box, watch } = recipeBox()
    const { port } = await pageServer({ box })
    const page = await livePage(port)
    page.channel.send("place-watch", { id: "w1", url: "/api/places/box", collection: "recipes", token: "" })
    await vi.waitFor(() =>
      expect(page.heard.find(({ event }) => event === "place-watching")?.data).toEqual({
        id: "w1",
        tells: false,
        why: "no token"
      })
    )
    expect(watch).not.toHaveBeenCalled()
  })

  test("a place no server serves is refused", async () => {
    const { port, token } = await pageServer({ box: recipeBox().box })
    const page = await livePage(port)
    page.channel.send("place-watch", { id: "w2", url: "/api/places/nothing", collection: "recipes", token })
    await vi.waitFor(() =>
      expect(page.heard.find(({ event }) => event === "place-watching")?.data).toMatchObject({ id: "w2", tells: false })
    )
  })

  test("its socket opening again asks for every watch again, and what changed meanwhile;  the last one leaving stops it", async () => {
    const { box } = recipeBox()
    const { port, token } = await pageServer({ box })
    const sent: { event: string; data: unknown }[] = []
    const listeners = new Map<string, (data: unknown) => void>()
    const channel: LiveChannel = {
      send: (event, data) => sent.push({ event, data }) > 0,
      on: (event, listener) => {
        listeners.set(event, listener)
        return () => listeners.delete(event)
      }
    }
    const remote = new RemotePlace({ url: `http://127.0.0.1:${port}/api/places/box`, token, live: channel })
    await remote.list("recipes", {}, {})
    const heard: PlaceEvent[] = []
    const stop = remote.watch({ collection: "recipes" }, (event) => heard.push(event))
    remote.watch({ collection: "recipes" }, () => {})
    expect(sent.map(({ event }) => event)).toEqual(["place-watch"])
    await box.apply([{ kind: "update", collection: "recipes", id: "r1", fields: { title: "Stew" } }], {})
    listeners.get("live-open")!(undefined)
    expect(sent.map(({ event }) => event)).toEqual(["place-watch", "place-watch"])
    await vi.waitFor(() =>
      expect(heard).toEqual([{ collection: "recipes", id: "r1", row: { id: "r1", title: "Stew" } }])
    )
    stop()
    expect(sent).toHaveLength(2)
  })
})
