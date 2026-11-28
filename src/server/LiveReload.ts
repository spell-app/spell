import { createHash, randomUUID } from "node:crypto"
import { readFileSync, statSync } from "node:fs"
import type { IncomingMessage } from "node:http"
import { join, relative, resolve, sep } from "node:path"
import type { Duplex } from "node:stream"

import type { PageSource, UpgradeHandler } from "spell/server"
// Import directly:  through the `SRV` barrel, the Linker's HTML parser lands in spell-epic's extension (I58)
import { FolderWatch } from "./FolderWatch"
import { acceptWebSocket, pingFrame, textFrame } from "./webSocket"

/**
 * Live reload over websockets:  watches folders, and tells every open page which file changed.
 * - `events` answers the `/api/server/live` websocket upgrade (`LIVE_EVENTS`):  each page keeps one open
 * - `liveClient()`, in the page, acts on each change:
 *   - the page's own file:  offers it the new version (the docs runtime patches itself in place, else it reloads)
 *   - a stylesheet it uses:  swaps it
 *   - a script it loaded, or one beside it:  hot-reloads (`liveAction()`)
 * - each message is JSON `{ event, data }`, e.g. `{ event: "change", data: { path: "/guides/x.html" } }`
 *   - a PAGE's change carries the page itself, as a navigation to it gets it, and its `ETag`:
 *     `{ path, html, etag }` (`pages`, `PAGE_LIMIT`;  epic `epic-engine` P40), so the page that shows it patches
 *     itself without fetching it
 * - a page's socket opens with `{ event: "hello", data: { run } }`:  this server's `run`
 *   - then each state kept for pages that connect later (`keep()`)
 *   - a page served by an EARLIER run (the server restarted:  a merge changed its code) reloads,
 *     so it gets the new `/api/server/live.js` and write token
 * - websockets, not server-sent events:  an `EventSource` holds one of Chrome's 6 connections per host for good,
 *   and every VS Code window shares them (see `webSocket.ts`)
 * - a write is often two (write, then a formatter), so each path waits `debounce` ms (250) for quiet
 * - a file rewritten with the SAME contents (a build that made the same bundle, a `touch`, a checkout) is not reported
 *   once it's been seen:  every report is a page's reason to reload (epic `epic-engine` I116)
 * - a ping every `heartbeat` ms (30s) keeps proxies and sleeping laptops from dropping the socket
 * - never reports dot files, `node_modules`, lock files or editor temp files:  its watching is `FolderWatch`'s
 * - what a PAGE sends on its socket, `{ event, data }` too, goes to whoever `hear()`s that event (epic `data` P60):
 *   the places' watches (`PlaceWatches`, `place-watch` / `place-stop`), each answered on that page's socket alone
 *   (`LiveSocket.send()`);  an event nobody hears is dropped, as everything a page sent was before
 * - From the goals server's `/api/events`.
 */
export class LiveReload {
  /** folder that paths are reported relative to, as URL paths (`/guides/x.html`) */
  readonly root: string

  /**
   * this run of the server, a random id:  every page gets it (`SPELL_SERVER.run`), and every socket hears it
   * when it opens (`hello`), so a page from an earlier run knows to reload
   */
  readonly run = randomUUID().slice(0, 8)

  /** ms a path must be quiet before it's reported */
  readonly debounce: number

  /** open websockets, one per page */
  private clients = new Set<Duplex>()

  /** one per watched folder */
  private watchers: FolderWatch[] = []

  /** pending reports, by URL path */
  private timers = new Map<string, NodeJS.Timeout>()

  /** each reported file's contents when last reported, a hash, by absolute path (`sameAsReported()`) */
  private reported = new Map<string, string>()

  /** keeps sockets alive */
  private beat?: NodeJS.Timeout

  /**
   * the page at a URL path, as it's served (`StaticHandler.render()`):  sent with its change;
   * `undefined`, or none set:  the change goes alone, and the page fetches itself
   */
  pages?: (path: string) => Promise<PageSource | undefined>

  constructor({ root, debounce = 250, heartbeat = 30_000 }: LiveReloadProps) {
    this.root = resolve(root)
    this.debounce = debounce
    if (heartbeat) {
      this.beat = setInterval(() => this.write(pingFrame()), heartbeat)
      this.beat.unref()
    }
  }

  /** how many pages are listening */
  get clientCount(): number {
    return this.clients.size
  }

  /**
   * the `/api/server/live` upgrade:  accepts the websocket, says `hello` (`run`),
   * and adds it to the clients until it closes
   */
  events: UpgradeHandler = (raw, socket) => {
    const page: LiveSocket = {
      request: raw,
      send: (event, data) => {
        if (!socket.destroyed) socket.write(textFrame(JSON.stringify({ event, data })))
      },
      onClose: (listener) => void socket.once("close", listener)
    }
    if (!acceptWebSocket(raw, socket, { onText: (text) => this.heard(text, page) })) return
    socket.write(textFrame(JSON.stringify({ event: "hello", data: { run: this.run } })))
    for (const { event, data } of this.standing.values()) socket.write(textFrame(JSON.stringify({ event, data })))
    this.clients.add(socket)
    socket.on("close", () => this.clients.delete(socket))
  }

  /**
   * Hear each `event` a page sends on its socket:  `listener` gets its `data`, and the page's socket, to answer it alone.
   * - One listener per event:  a second replaces the first.
   * - Returns what stops it.
   */
  hear(event: string, listener: LiveListener): () => void {
    this.listeners.set(event, listener)
    return () => {
      if (this.listeners.get(event) === listener) this.listeners.delete(event)
    }
  }

  /** Who hears each event pages send (`hear()`), by its name. */
  private readonly listeners = new Map<string, LiveListener>()

  /**
   * A page sent `text`:  handed to whoever hears its event.
   * - NEVER throws:  text that isn't `{ event, data }` JSON, or an event nobody hears, is dropped;  a listener that throws
   *   is logged, and the socket stays.
   */
  private heard(text: string, page: LiveSocket): void {
    let message: { event?: unknown; data?: unknown }
    try {
      message = JSON.parse(text) as typeof message
    } catch {
      return
    }
    const listener = typeof message?.event === "string" ? this.listeners.get(message.event) : undefined
    try {
      listener?.(message.data, page)
    } catch (error) {
      console.error(`LiveReload:  whoever hears "${String(message.event)}" threw;  the socket stays`, error)
    }
  }

  /**
   * Watch `dir` (recursively) and report its changes.
   * - `ignore`:  more paths (relative to `dir`, `/`-separated) never to report, e.g. `/(^|\/)experiments\//`
   * - `servedAt`:  the URL path the folder is served at, when that isn't its path from `root`
   *   (a folder laid over another, `StaticHandler.overlays`)
   *   - its changes are reported there, e.g. `/components/ui/_assets/` for `packages/ui/site/_assets/`,
   *     so a page loading `/components/ui/_assets/site.js` sees its script change
   *   - or a function of the URL paths it's served at NOW, each change reported at every one:
   *     e.g. the page server's epic folder, at `/` and under every worktree's address (`PageServer.serveContent()`)
   * - a missing folder is skipped
   * - SIDE EFFECT:  a `FolderWatch` per call, closed by `close()`
   */
  watch(dir: string, { ignore, servedAt }: { ignore?: RegExp; servedAt?: string | (() => string[]) } = {}): this {
    const folder = resolve(dir)
    const places = (): (string | undefined)[] =>
      servedAt === undefined
        ? [undefined]
        : (typeof servedAt === "string" ? [servedAt] : servedAt()).map((at) => at.replace(/\/?$/, "/"))
    const watcher = new FolderWatch(folder, { ignore }, ([inside]) => {
      const path = inside!.split("/").map(encodeURIComponent).join("/")
      for (const at of places()) this.changed(join(folder, inside!), at && `${at}${path}`)
    })
    if (watcher.isWatching) this.watchers.push(watcher)
    return this
  }

  /**
   * Report `file` (absolute) as changed, once it's been quiet for `debounce` ms.
   * - folders are skipped:  macOS reports a watched folder's own changes under its name (`docs` -> `docs/docs`)
   * - `served`:  the URL path to report;  default `file`'s path from `root`
   */
  changed(file: string, served?: string): void {
    if (statSync(file, { throwIfNoEntry: false })?.isDirectory()) return
    const path = served ?? `/${relative(this.root, file).split(sep).map(encodeURIComponent).join("/")}`
    clearTimeout(this.timers.get(path))
    this.timers.set(
      path,
      setTimeout(() => {
        this.timers.delete(path)
        if (!this.sameAsReported(file, path)) void this.report(path)
      }, this.debounce)
    )
  }

  /**
   * Does `file` hold what it held when it was last reported at `path`?  Records it now when not.
   * - a file not seen before, gone, or too big to read (`HASH_LIMIT`) is never the same:  it's reported
   * - by served path too:  a file served at several places (a worktree's address) is reported at each
   */
  private sameAsReported(file: string, path: string): boolean {
    let hash: string | undefined
    try {
      if ((statSync(file, { throwIfNoEntry: false })?.size ?? Infinity) <= LiveReload.HASH_LIMIT)
        hash = createHash("sha1").update(readFileSync(file)).digest("hex")
    } catch {
      // unreadable:  reported
    }
    const key = `${file}\0${path}`
    const same = hash !== undefined && this.reported.get(key) === hash
    if (hash === undefined) this.reported.delete(key)
    else this.reported.set(key, hash)
    return same
  }

  /**
   * Send `path`'s change, with the page when it's one (`pages`).
   * - NEVER throws:  a page that can't be rendered goes as a plain change
   */
  private async report(path: string): Promise<void> {
    const page = /\.html?$/i.test(path) ? await this.pages?.(path).catch(() => undefined) : undefined
    this.send("change", page ? { path, html: page.html, etag: page.etag } : { path })
  }

  /** the largest page sent with its change (`report()`), in bytes:  a bigger one is fetched by the page */
  static readonly PAGE_LIMIT = 4 * 1024 * 1024

  /** the largest file whose contents are compared before a report (`sameAsReported()`), in bytes */
  static readonly HASH_LIMIT = 32 * 1024 * 1024

  /** send event `event` with JSON `data` to every page now */
  send(event: string, data: unknown): void {
    this.write(textFrame(JSON.stringify({ event, data })))
  }

  /**
   * Send event `event` with JSON `data` to every page now, AND to every page that connects from now on, after its
   * `hello`, until `drop()`:  a state, not a moment, e.g. a rebuild holding what pages load (epic `editor` T178).
   * - `key`:  which state it is, so several of one event stand at once (one per checkout's rebuild);  default `event`
   */
  keep(event: string, data: unknown, key = event): void {
    this.standing.set(key, { event, data })
    this.send(event, data)
  }

  /** The state `key` is over:  `event` with `data` goes to every page now, and to none that connects later. */
  drop(event: string, data: unknown, key = event): void {
    this.standing.delete(key)
    this.send(event, data)
  }

  /** what every page hears as its socket opens, after `hello` (`keep()`), by key */
  private standing = new Map<string, { event: string; data: unknown }>()

  /** stop watching, close every socket */
  close(): void {
    for (const watcher of this.watchers) watcher.close()
    this.watchers = []
    for (const timer of this.timers.values()) clearTimeout(timer)
    this.timers.clear()
    clearInterval(this.beat)
    for (const client of this.clients) client.destroy()
    this.clients.clear()
  }

  /** write `frame` to every socket */
  private write(frame: Buffer): void {
    for (const client of this.clients) client.write(frame)
  }
}

/** One page's live socket, as whoever hears what pages send (`LiveReload.hear()`) sees it. */
export type LiveSocket = {
  /** The upgrade request it came on:  its cookies say who's signed in there. */
  request: IncomingMessage
  /** Send this page alone event `event`, with JSON `data`:  it hears it as `spell-server:<event>`.  NEVER throws. */
  send: (event: string, data: unknown) => void
  /** Run `listener` once, as the socket closes. */
  onClose: (listener: () => void) => void
}

/** Hears one event a page sends (`LiveReload.hear()`):  its `data`, as sent, and the page's socket. */
export type LiveListener = (data: unknown, page: LiveSocket) => void

/**
 * `new LiveReload()` props.
 * - `root`:  paths are reported relative to it
 * - `debounce` / `heartbeat`:  ms (see the class)
 */
export type LiveReloadProps = { root: string; debounce?: number; heartbeat?: number }
