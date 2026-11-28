/**
 * A fake service that TELLS of its changes, every way one does, for the change streams' tests (epic `data` P63):
 * beside the recipe servers and the fake atmosphere.
 *
 * ```ts
 * const service = await new StreamingServer().start()
 * service.tell({ collection: "recipes", id: "r-1", row: { id: "r-1", name: "Dal" } })
 * ```
 *
 * - Its paths, each telling every message since where the asker stands:
 *   - `/events`:  Server-Sent Events, each with its `id:`;  where to carry on from in `Last-Event-ID`
 *   - `/lines`:  one JSON message a line, kept open (NDJSON);  where to carry on from in `?since=`
 *   - `/poll`:  a long poll:  `{ messages, at }`, at once if there's anything new, else after `pollWait` ms;  `?since=`
 *   - `/socket`:  a websocket, one JSON message a frame;  `?since=`
 *   - `/graphql`:  a websocket speaking `graphql-transport-ws`, a GraphQL server's subscriptions (`tellGraph()`)
 * - A message is its value with `at` added (its number, from 1);  an event's `id:` is that number.
 * - What a test drives:  `tell()`, `dropConnections()`, `forgetBefore()` (a 410 for anyone asking from before),
 *   `failNext()`, `slowBody` (each message in two pieces), and `asks` (every request it had), `heard` (what sockets said).
 * - No webhooks:  epic `data` Q12.
 * - Node only;  a test helper:  nothing here is careful about anything but being a fair fake.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http"
import type { AddressInfo } from "node:net"
import type { Duplex } from "node:stream"

import { acceptWebSocket, textFrame } from "spell/server/webSocket"

/** The sub-protocol of a GraphQL server's subscriptions over a websocket. */
export const GRAPHQL_WS_PROTOCOL = "graphql-transport-ws"

/** How long a long poll waits for something new, ms, unless a test says. */
const POLL_WAIT_MS = 20_000

/** A subscription's root field:  the first name inside its braces. */
const ROOT_FIELD = /\{\s*(\w+)/

/** One request it had, for a test to look at. */
export type StreamAsk = {
  /** The path, with no query. */
  path: string
  /** The query. */
  query: Record<string, string>
  /** Where the asker said it stood:  `Last-Event-ID` or `?since=`. */
  since?: string
}

/** One message it told:  its number, and what it said. */
type Told = { at: number; value: Record<string, unknown> }

/** One open stream:  how to send it a message, and end it. */
type Open = { send(told: Told): void; end(): void; path: string }

/** One GraphQL subscription:  its socket, its id, its root field. */
type Subscription = { socket: Duplex; id: string; field: string }

/****************
 * ### `StreamingServer`
 * See the file's docs.
 ****************/
export class StreamingServer {
  /** Every request it had. */
  readonly asks: StreamAsk[] = []
  /** What each socket said to it, in order. */
  readonly heard: unknown[] = []
  /** Each message in two pieces, a moment apart:  a reader must put them together. */
  slowBody = false
  /** How long a long poll waits for something new, ms. */
  pollWait = POLL_WAIT_MS
  /** Its address, once started. */
  url = ""

  /** Everything it told. */
  private readonly told: Told[] = []
  /** Every stream open now. */
  private readonly open = new Set<Open>()
  /** Long polls waiting for something new. */
  private readonly polls = new Set<() => void>()
  /** Their answers, for a drop to end. */
  private readonly pollAnswers = new Set<ServerResponse>()
  /** Every GraphQL subscription. */
  private readonly subscriptions = new Set<Subscription>()
  /** It forgot what it told before this:  asking from before is a 410. */
  private forgotten = 0
  /** The next requests that fail, and how. */
  private failing: number[] = []
  /** Its server. */
  private server: Server | undefined

  /** Start it on a free port. */
  async start(): Promise<this> {
    const server = createServer((request, response) => this.answer(request, response))
    server.on("upgrade", (raw: IncomingMessage, socket: Duplex) => this.upgrade(raw, socket))
    await new Promise<void>((done, fail) => {
      server.once("error", fail)
      server.listen(0, "127.0.0.1", done)
    })
    this.server = server
    this.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    return this
  }

  /** Stop it. */
  async close(): Promise<void> {
    this.dropConnections()
    const server = this.server
    if (!server) return
    await new Promise<void>((done) => {
      server.closeAllConnections()
      server.close(() => done())
    })
  }

  /** A socket's address for `path`. */
  socketUrl(path: string): string {
    return `${this.url.replace(/^http/, "ws")}${path}`
  }

  /** Tell everyone listening `value`:  answers its number. */
  tell(value: Record<string, unknown>): number {
    const told = { at: this.told.length + 1, value }
    this.told.push(told)
    for (const open of this.open) open.send(told)
    for (const answer of [...this.polls]) answer()
    return told.at
  }

  /** Tell every GraphQL subscription to `field` that `row` changed. */
  tellGraph(field: string, row: Record<string, unknown>): void {
    for (const { socket, id, field: subscribed } of this.subscriptions) {
      if (subscribed === field) sendJson(socket, { id, type: "next", payload: { data: { [field]: row } } })
    }
  }

  /** End every open stream and socket, as a dropped wifi would. */
  dropConnections(): void {
    for (const open of [...this.open]) open.end()
    this.open.clear()
    for (const response of this.pollAnswers) response.destroy()
    this.pollAnswers.clear()
    for (const { socket } of this.subscriptions) socket.destroy()
    this.subscriptions.clear()
  }

  /** Forget what it told before `at`:  anyone asking from before then is told to start over (410). */
  forgetBefore(at: number): void {
    this.forgotten = at
  }

  /** The next `count` requests fail with `status`. */
  failNext(count: number, status = 503): void {
    this.failing.push(...Array.from({ length: count }, () => status))
  }

  /** The GraphQL subscriptions open now, by their root field. */
  get subscribedFields(): string[] {
    return [...this.subscriptions].map(({ field }) => field)
  }

  ////////////////
  // ## Answering
  ////////////////

  /** A request:  one of its streams, or a 404. */
  private answer(request: IncomingMessage, response: ServerResponse): void {
    const url = new URL(request.url ?? "/", "http://fake")
    const query = Object.fromEntries(url.searchParams)
    const said = request.headers["last-event-id"]
    const since = typeof said === "string" ? said : query.since
    this.asks.push({ path: url.pathname, query, ...(since !== undefined && { since }) })
    const failing = this.failing.shift()
    if (failing !== undefined) return void response.writeHead(failing).end()
    if (since !== undefined && Number(since) < this.forgotten) return void response.writeHead(410).end()
    const from = Number(since ?? this.told.length)
    if (url.pathname === "/events") return this.stream(response, "text/event-stream", from, eventText, "/events")
    if (url.pathname === "/lines") return this.stream(response, "application/x-ndjson", from, lineText, "/lines")
    if (url.pathname === "/poll") return this.poll(response, from)
    response.writeHead(404).end()
  }

  /** Keep `response` open, telling it each message after `from`, as `textOf()` writes it. */
  private stream(
    response: ServerResponse,
    type: string,
    from: number,
    textOf: (told: Told) => string,
    path: string
  ): void {
    response.writeHead(200, { "content-type": type, "cache-control": "no-cache", "access-control-allow-origin": "*" })
    response.flushHeaders()
    const open: Open = {
      path,
      send: (told) => this.write(response, textOf(told)),
      end: () => response.destroy()
    }
    for (const told of this.told) if (told.at > from) open.send(told)
    this.open.add(open)
    response.on("close", () => this.open.delete(open))
  }

  /** Write `text`, in two pieces a moment apart if it's slow. */
  private write(response: ServerResponse, text: string): void {
    if (!this.slowBody) return void response.write(text)
    const half = Math.floor(text.length / 2)
    response.write(text.slice(0, half))
    setTimeout(() => response.write(text.slice(half)), 5)
  }

  /** A long poll:  what's after `from`, at once if there's any, else once something comes or it's waited long enough. */
  private poll(response: ServerResponse, from: number): void {
    const answer = () => {
      this.polls.delete(answer)
      clearTimeout(timer)
      const messages = this.told.filter(({ at }) => at > from).map(messageOf)
      const at = Math.max(from, this.told.length)
      response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ messages, at }))
    }
    const timer = setTimeout(answer, this.pollWait)
    if (this.told.some(({ at }) => at > from)) return answer()
    this.polls.add(answer)
    this.pollAnswers.add(response)
    response.on("close", () => {
      this.polls.delete(answer)
      this.pollAnswers.delete(response)
      clearTimeout(timer)
    })
  }

  ////////////////
  // ## Sockets
  ////////////////

  /** A socket:  plain messages at `/socket`, a GraphQL server's subscriptions at `/graphql`. */
  private upgrade(raw: IncomingMessage, socket: Duplex): void {
    const url = new URL(raw.url ?? "/", "http://fake")
    const since = url.searchParams.get("since") ?? undefined
    this.asks.push({ path: url.pathname, query: Object.fromEntries(url.searchParams), ...(since && { since }) })
    if (url.pathname === "/graphql") return this.graph(raw, socket)
    if (url.pathname !== "/socket") return void socket.destroy()
    const heard = (text: string) => this.heard.push(JSON.parse(text))
    if (!acceptWebSocket(raw, socket, { onText: heard })) return
    const open: Open = {
      path: "/socket",
      send: (told) => void socket.write(textFrame(JSON.stringify(messageOf(told)))),
      end: () => socket.destroy()
    }
    const from = Number(since ?? this.told.length)
    for (const told of this.told) if (told.at > from) open.send(told)
    this.open.add(open)
    socket.on("close", () => this.open.delete(open))
  }

  /** A GraphQL server's socket, as `graphql-transport-ws` says:  `connection_init`, then each `subscribe`. */
  private graph(raw: IncomingMessage, socket: Duplex): void {
    const heard = (text: string) => {
      const message = JSON.parse(text) as { type: string; id?: string; payload?: { query?: string } }
      this.heard.push(message)
      if (message.type === "connection_init") return sendJson(socket, { type: "connection_ack" })
      if (message.type === "ping") return sendJson(socket, { type: "pong" })
      if (message.type === "complete") {
        for (const each of this.subscriptions)
          if (each.socket === socket && each.id === message.id) {
            this.subscriptions.delete(each)
          }
        return
      }
      if (message.type !== "subscribe" || !message.id) return
      const field = ROOT_FIELD.exec(message.payload?.query ?? "")?.[1]
      if (field) this.subscriptions.add({ socket, id: message.id, field })
    }
    if (!acceptWebSocket(raw, socket, { onText: heard, protocol: GRAPHQL_WS_PROTOCOL })) return
    socket.on("close", () => {
      for (const each of this.subscriptions) if (each.socket === socket) this.subscriptions.delete(each)
    })
  }
}

/** A message as lines, a poll and a socket tell it:  its value, and where it stands. */
function messageOf({ at, value }: Told): Record<string, unknown> {
  return { ...value, at }
}

/** A message as a Server-Sent Event:  its `id:` where it stands. */
function eventText({ at, value }: Told): string {
  return `id: ${at}\ndata: ${JSON.stringify(value)}\n\n`
}

/** A message as one line. */
function lineText(told: Told): string {
  return `${JSON.stringify(messageOf(told))}\n`
}

/** Send `socket` `value`, as JSON. */
function sendJson(socket: Duplex, value: unknown): void {
  socket.write(textFrame(JSON.stringify(value)))
}
