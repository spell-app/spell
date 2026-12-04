import { NO_TOKEN_ANSWER, STALE_TOKEN_ANSWER, type PlaceLines } from "spell/places/places.types"
import { SRV } from "spell/server"

import type { PlaceServer } from "./PlaceServer"

/** What a page sends to watch a list:  `place-watch`. */
export const PLACE_WATCH_EVENT = "place-watch"

/** What a page sends to stop watching one:  `place-stop`. */
export const PLACE_STOP_EVENT = "place-stop"

/** What a page is told when a list it watches changed:  `place-changed`, `{ id }`;  it then asks what changed, as itself. */
export const PLACE_CHANGED_EVENT = "place-changed"

/** What a page is told of a watch it asked for:  `place-watching`, `{ id, tells }`, and why not when it doesn't. */
export const PLACE_WATCHING_EVENT = "place-watching"

/** The most watches one page's socket holds:  past it, a watch is refused. */
const MOST_WATCHES_A_PAGE = 200

/** How long a list's changes are gathered before the page is told:  a burst of writes is one announcement. */
const GATHER_MS = 50

/** One `PlaceWatches` per live channel. */
const ONE_PER_CHANNEL = new WeakMap<SRV.LiveReload, PlaceWatches>()

/** The place servers routed behind each guard, which a watch may name. */
const SERVERS_BEHIND = new WeakMap<SRV.Guard, Set<PlaceServer>>()

/** The guards a `PlaceWatches` hears pages for:  only their place servers' lists say they tell (`tells`). */
const WATCHED_GUARDS = new WeakSet<SRV.Guard>()

/****************
 * ### `PlaceWatches`
 * Pages watching lists of our server's places, on each page's ONE live socket (live reload's;  epic `data` P60, Q1 A, Q18 A).
 *
 * ```text
 * page:   { event: "place-watch", data: { id, url, collection, token, lines } }
 * server: { event: "place-watching", data: { id, tells: true } }
 *         { event: "place-changed", data: { id } }       ← each time that list changed
 * page:   POST <url>/changes, as itself                   ← what changed, only what it may read
 * page:   { event: "place-stop", data: { id } }
 * ```
 *
 * - The server only ANNOUNCES:  "recipes changed".  Each page then asks what changed with its own sign-in, so nobody is
 *   told of rows they can't read, and nothing of a row goes down the socket.
 * - A watch is the place's own (`Place.watch()`), held for as long as some page watches:  `PlaceEvents` hears the first
 *   watcher come and the last one leave, so a folder nobody's looking at is watched by nobody.
 *   - Kept per place, list and who's asking:  the place is opened as whoever's signed in on that page's socket.
 * - Only a place that tells by itself (`live` `"push"` or `"notify"`, a folder, a file) is watched here:  one that only
 *   polls (a sheet, Airtable) answers `tells: false`, and the page asks again on its timer, as it did;  no server timer
 *   (epic `data` J108, Q2 A).
 * - Behind the same check as a write:  this run's token in the message, or a device signed in.
 * - A page's socket closing stops its watches.  At most 200 a page (`MOST_WATCHES_A_PAGE`).
 * - The place servers it reaches are those routed behind the same guard (`PlaceWatches.served()`):  so the app's
 *   project data folders are watched with no word of them here.
 * - Its browser half is `RemotePlace.watch()`.  Node only.
 ****************/
export class PlaceWatches {
  /** The guard whose token a watch must carry. */
  private readonly guard: SRV.Guard
  /** Each page's watches, by its socket:  what stops each, by its id. */
  private readonly watchesOf = new Map<SRV.LiveSocket, Map<string, Watch>>()

  constructor({ live, guard }: PlaceWatchesProps) {
    this.guard = guard
    WATCHED_GUARDS.add(guard)
    live.hear(PLACE_WATCH_EVENT, (data, page) => void this.watch(data, page))
    live.hear(PLACE_STOP_EVENT, (data, page) => this.stop((data as { id?: unknown } | null)?.id, page))
  }

  /** The ONE for this page server's live channel, hearing its pages from its first call. */
  static for({ live, guard }: PlaceWatchesProps): PlaceWatches {
    let watches = ONE_PER_CHANNEL.get(live)
    if (!watches) ONE_PER_CHANNEL.set(live, (watches = new PlaceWatches({ live, guard })))
    return watches
  }

  /** SIDE EFFECT:  `server`, routed behind `guard`, may be named by a watch:  `PlaceServer.route()` says so. */
  static served(guard: SRV.Guard, server: PlaceServer): void {
    let servers = SERVERS_BEHIND.get(guard)
    if (!servers) SERVERS_BEHIND.set(guard, (servers = new Set()))
    servers.add(server)
  }

  /** Do pages behind `guard` watch lists here?  Only then does a list say it tells. */
  static isListening(guard: SRV.Guard): boolean {
    return WATCHED_GUARDS.has(guard)
  }

  /** How many watches are held now, every page's:  for a test. */
  get count(): number {
    let count = 0
    for (const watches of this.watchesOf.values()) count += watches.size
    return count
  }

  /**
   * A page asked to watch a list:  held, and answered `place-watching`.
   * - NEVER throws:  a watch it can't hold is answered `tells: false`, and why.
   */
  private async watch(data: unknown, page: SRV.LiveSocket): Promise<void> {
    const { id, url, collection, token, lines } = (data ?? {}) as WatchAsk
    if (typeof id !== "string" || typeof url !== "string" || typeof collection !== "string") return
    const answer = (tells: boolean, why?: string) =>
      page.send(PLACE_WATCHING_EVENT, { id, tells, ...(why !== undefined && { why }) })
    const request = new SRV.Request(page.request)
    const watches = this.watchesFor(page)
    if (watches.has(id)) return answer(true)
    if (watches.size >= MOST_WATCHES_A_PAGE) return answer(false, "too many")
    const path = new URL(url, "http://watched.place").pathname
    const server = [...(SERVERS_BEHIND.get(this.guard) ?? [])].find((each) => each.serves(path))
    if (!server) return answer(false, "no such place")
    server.putPersonOn(request)
    // a page with no token (the editor's, served by vite:  it holds none) isn't stale:  it's told so, and asks on its timer
    if (request.person === undefined && !token) return answer(false, NO_TOKEN_ANSWER)
    if (request.person === undefined && token !== this.guard.token) return answer(false, STALE_TOKEN_ANSWER)
    // held at once, so a stop that comes while the place opens stops it as it's made
    const watch: Watch = {}
    watches.set(id, watch)
    try {
      const stop = await server.watch({ path, collection, request, lines }, () => this.changed(watch, id, page))
      if (watches.get(id) !== watch) return stop?.()
      if (!stop) {
        watches.delete(id)
        return answer(false, "doesn't tell")
      }
      watch.stop = stop
      answer(true)
    } catch (error) {
      watches.delete(id)
      answer(false, (error as Error).message)
    }
  }

  /** Stop watch `id` of `page`.  NEVER throws. */
  private stop(id: unknown, page: SRV.LiveSocket): void {
    if (typeof id !== "string") return
    const watches = this.watchesOf.get(page)
    const watch = watches?.get(id)
    if (!watch) return
    watches!.delete(id)
    stopWatch(watch)
  }

  /** `page`'s watches, made as it first watches, and stopped as its socket closes. */
  private watchesFor(page: SRV.LiveSocket): Map<string, Watch> {
    let watches = this.watchesOf.get(page)
    if (watches) return watches
    this.watchesOf.set(page, (watches = new Map()))
    page.onClose(() => {
      for (const watch of watches!.values()) stopWatch(watch)
      watches!.clear()
      this.watchesOf.delete(page)
    })
    return watches
  }

  /** Watch `id`'s list changed:  `page` is told, once for a burst of changes. */
  private changed(watch: Watch, id: string, page: SRV.LiveSocket): void {
    if (watch.telling) return
    watch.telling = setTimeout(() => {
      watch.telling = undefined
      page.send(PLACE_CHANGED_EVENT, { id })
    }, GATHER_MS)
  }
}

/** Constructor props of `PlaceWatches`. */
export type PlaceWatchesProps = {
  /** The page server's live channel, whose sockets pages watch on. */
  live: SRV.LiveReload
  /** The page server's guard:  whose token a watch carries, and whose place servers it may name. */
  guard: SRV.Guard
}

/** What a page sends to watch a list. */
type WatchAsk = {
  /** Its own name for the watch:  what it's told by. */
  id?: unknown
  /** The place's address:  `/api/places/spaces/owen@spell/recipes`. */
  url?: unknown
  /** The list. */
  collection?: unknown
  /** This run's write token, as the page has it. */
  token?: unknown
  /** What the program's lines say about the place, as its reads send them. */
  lines?: PlaceLines
}

/** One watch held. */
type Watch = {
  /** Stops the place's own watch:  left out while it opens. */
  stop?: () => void
  /** The announcement waiting to go. */
  telling?: NodeJS.Timeout
}

/** Stop `watch`, and its announcement waiting.  NEVER throws. */
function stopWatch(watch: Watch): void {
  clearTimeout(watch.telling)
  watch.telling = undefined
  try {
    watch.stop?.()
  } catch (error) {
    console.error("PlaceWatches:  a place's watch threw as it stopped", error)
  }
}
