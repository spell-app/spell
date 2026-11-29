import { backoffFor } from "./retrying"
import { after, type CancelablePromise } from "./timing"

/** How long after an open connection closes it tries again, ms. */
const AFTER_OPEN_MS = 1000

/** The longest it waits between tries, ms. */
const MOST_WAIT_MS = 10_000

/****************
 * ### `Reconnecting`
 * A connection that comes back:  it opens one, and when it closes it opens another, until `close()`.
 *
 * ```ts
 * new Reconnecting((told) => openStream(address, told), { onMessage: (text) => heard(JSON.parse(text)) })
 * ```
 *
 * - What a connection IS is the opener's:  a websocket (`ReconnectingSocket`), a server's stream of events,
 *   lines that keep coming, a long poll (`ChangeStream`, in `spell/places/streamReaders`).
 * - The opener is asked again each try:  so it can say where to carry on from.
 * - Closed after it had opened:  it tries again after `firstWait` ms.
 * - A try that failed:  it waits twice as long each time, up to 10s, by THE backoff, `backoffFor()`.
 * - `send()` with nothing open answers false, and sends nothing:  what to do about it is the caller's.
 * - Imports only `retrying` and `timing`, and goes in no barrel:  a page takes it by file.
 ****************/
export class Reconnecting {
  /** The connection now, once one is opening. */
  private connection: Connection | undefined
  /** The connection now has opened. */
  private hasOpened = false
  /** The next try. */
  private retry: CancelablePromise<void> | undefined
  /** It was told to stop:  no more tries. */
  private isStopped = false
  /** Tries in a row that closed:  1 is the first wait. */
  private tries = 0

  constructor(
    private readonly opener: Opener,
    private readonly props: ReconnectingProps = {}
  ) {
    this.open()
  }

  /** Is a connection open now? */
  get isOpen(): boolean {
    return this.hasOpened && this.connection !== undefined
  }

  /** Send `text`, if a connection that sends is open.  Answers whether it went:  never throws. */
  send(text: string): boolean {
    if (!this.isOpen) return false
    return this.connection!.send?.(text) ?? false
  }

  /** Stop:  the connection closes, and no more tries. */
  close(): void {
    this.isStopped = true
    this.retry?.cancel()
    this.retry = undefined
    const connection = this.connection
    this.connection = undefined
    connection?.close()
  }

  /** Open a connection, and hear it. */
  private open(): void {
    if (this.isStopped) return
    let isCurrent = true
    let hasOpened = false
    const told: ConnectionEvents = {
      opened: () => {
        if (!isCurrent || hasOpened) return
        hasOpened = this.hasOpened = true
        this.tries = 0
        this.props.onOpen?.()
      },
      heard: (text) => {
        if (isCurrent) this.props.onMessage?.(text)
      },
      closed: () => {
        if (!isCurrent) return
        isCurrent = false
        this.connection = undefined
        this.hasOpened = false
        if (hasOpened) this.props.onClose?.()
        if (this.isStopped) return
        this.tries++
        const wait = backoffFor(this.tries, { firstMs: this.props.firstWait ?? AFTER_OPEN_MS, mostMs: MOST_WAIT_MS })
        this.retry = after(wait / 1000, () => this.open())
      }
    }
    this.hasOpened = false
    this.connection = this.opener(told)
  }
}

/** One connection an opener made:  how to send on it, if it sends, and close it. */
export type Connection = {
  /** Send `text`:  answers whether it went. */
  send?(text: string): boolean
  /** Close it.  It may still say `closed()`:  the one closed is no longer heard. */
  close(): void
}

/** What an opener tells of its connection, each at most once but `heard()`. */
export type ConnectionEvents = {
  /** It's open. */
  opened(): void
  /** It said `text`. */
  heard(text: string): void
  /** It closed, or never opened:  the next try waits. */
  closed(): void
}

/**
 * Opens one connection, telling `told` how it goes.
 * - NEVER throws:  a connection that can't open says `closed()`.
 * - `undefined`:  there's no way to open one here (no `WebSocket`), so it says nothing, and nothing tries again.
 */
export type Opener = (told: ConnectionEvents) => Connection | undefined

/** Constructor props of a `Reconnecting`. */
export type ReconnectingProps = {
  /** Hear a text message. */
  onMessage?: (text: string) => void
  /** A connection opened:  the first time, and each time it comes back. */
  onOpen?: () => void
  /** A connection that had opened closed. */
  onClose?: () => void
  /** How long the first try after a close waits, ms;  default 1s. */
  firstWait?: number
}

/****************
 * ### `ReconnectingSocket`
 * A websocket that comes back:  a `Reconnecting` whose connection is a websocket.
 *
 * ```ts
 * new ReconnectingSocket("/api/server/live", { onMessage: (text) => heard(JSON.parse(text)) })
 * ```
 *
 * - A relative address is read against this page's, and `http` becomes `ws`.
 * - The address can be a function, asked each try:  an address that says where to carry on from.
 * - No `WebSocket` in this browser or program:  it does nothing, quietly.
 * - NOT `spell/server`'s `liveClient`, which is served to pages as one function's text, so it can import nothing.
 * - Taken by file (`spell/util/ReconnectingSocket`), in no barrel.
 ****************/
export class ReconnectingSocket extends Reconnecting {
  constructor(address: string | URL | (() => string | URL), props: ReconnectingSocketProps = {}) {
    super(socketOpener(address, props.protocols), props)
  }
}

/** Constructor props of a `ReconnectingSocket`. */
export type ReconnectingSocketProps = ReconnectingProps & {
  /** The sub-protocols it offers the server, as `new WebSocket()` takes them. */
  protocols?: readonly string[]
}

/** Opens a websocket at `address`, offering `protocols`:  `undefined` where there's no `WebSocket`. */
export function socketOpener(address: string | URL | (() => string | URL), protocols?: readonly string[]): Opener {
  return (told) => {
    if (typeof WebSocket === "undefined") return undefined
    const url = socketAddressOf(typeof address === "function" ? address() : address)
    const socket = protocols ? new WebSocket(url, [...protocols]) : new WebSocket(url)
    socket.addEventListener("open", () => told.opened())
    socket.addEventListener("message", (message: MessageEvent<string>) => told.heard(message.data))
    socket.addEventListener("close", () => told.closed())
    return {
      send(text) {
        if (socket.readyState !== 1) return false
        socket.send(text)
        return true
      },
      close: () => socket.close()
    }
  }
}

/** `address` as a socket's:  read against this page's, with its scheme turned from `http` to `ws`. */
function socketAddressOf(address: string | URL): URL {
  const url = new URL(address, typeof location === "undefined" ? undefined : location.href)
  url.protocol = url.protocol.replace(/^http/, "ws")
  return url
}
