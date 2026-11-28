/**
 * Reading a service that TELLS of its changes, as they happen, instead of being asked again (epic `data` P63):
 * Wikimedia's recent changes, Mastodon's, a GraphQL server's subscriptions, our own server.
 *
 * ```ts
 * const stream = new ChangeStream({
 *   address: "https://stream.wikimedia.org/v2/stream/recentchange",
 *   onMessage: ({ data }) => heard(JSON.parse(data))
 * })
 * ```
 *
 * - The four ways a service tells, each a connection `Reconnecting` opens again after a break:
 *   - Server-Sent Events (`text/event-stream`):  read with `fetch` and its body, not `EventSource`,
 *     so headers, a `POST` and aborting work;  each event's `id:` is where it stands
 *   - lines that keep coming, one message a line (NDJSON, `application/x-ndjson`)
 *   - a websocket (a `ws:` or `wss:` address)
 *   - a long poll:  each answer a JSON list of messages, asked again at once;  or a list under `results`, `messages`,
 *     `changes` or `events`, beside where it stands now (`at`, `last_seq`, `cursor`), as CouchDB's `_changes` says,
 *     so an answer with nothing new still says where to carry on from
 * - Which one is the answer's own:  its content type says (`howOf()`).  An address alone is enough.
 * - Coming back carries on from where it stood:  `Last-Event-ID` for events, `?since=` for the others,
 *   on THE backoff (`backoffFor()`:  1 s, doubling to 10 s).
 *   - Events from another site, in a page:  `?since=` and the time it last heard one, in ms, instead.
 *     A browser asks that site first whether it takes a `Last-Event-ID` header, and Wikimedia's says no:
 *     sent, the stream would never come back.
 *   - A service that forgot that far back (`410 Gone`) starts over:  `onStartOver()`, so a place reads again whole.
 * - A page opens at most ONE to each address:  `ChangeStream.listen()` shares it among everyone listening.
 * - A `ChangeMapping` turns a service's messages into a place's changes (`PlaceEvent`s):
 *   `CHANGES_AS_THEY_ARE` (our server, a Quart app), `eachMessageARow()` (Wikimedia's, each one a new row).
 * - ANSWERS AS THEY COME (epic `data` P66):  one answer read once, with no coming back, each piece of its text as it
 *   arrives (`piecesOf()`):  a model's, word by word.
 *   - Its messages are read the same way (`messagesIn()`), and an `AnswerMapping` picks the text out of them:
 *     Anthropic's, OpenAI's, or bare text lines (`ANSWER_MAPPINGS`).
 * - Generic:  no place, no Spell;  imports `spell/util`'s `Reconnecting` and the places' types.
 *   Taken by file (`spell/places/streamReaders`), in no barrel:  a page that never hears a stream pays nothing.
 */
import { Reconnecting, socketOpener, type ConnectionEvents, type Opener } from "spell/util/ReconnectingSocket"

import { BrokenAnswerError, type AnswerShape, type PlaceEvent, type PlaceRow } from "./places.types"

/** Every way a service tells of its changes:  see the file's docs. */
export const StreamHows = ["server-sent events", "lines", "socket", "long poll"] as const
/** How a service tells of its changes:  see `StreamHows`. */
export type StreamHow = (typeof StreamHows)[number]

/** What a fetched stream says it takes, best first. */
const ACCEPTS = "text/event-stream, application/x-ndjson, application/json;q=0.9"

/** The question a stream that isn't events is asked where to carry on from, unless it says another. */
const CARRY_ON_QUESTION = "since"

/** Content types of lines that keep coming, one message a line. */
const LINES_TYPES = /ndjson|jsonl|json-seq|ldjson|x-json-stream/i

/** The answer a service gives when it forgot what came before where we stood. */
const GONE = 410

/** The answer that says stop asking:  Server-Sent Events' "no content". */
const NO_CONTENT = 204

/** A line end, as Server-Sent Events have them. */
const LINE_END = /\r\n|\r|\n/

/** One message a service told. */
export type StreamMessage = {
  /** What it said:  an event's data, a line, a socket's message, one of a long poll's. */
  data: string
  /** Where it stands after this message, if it said:  its `id:`, or its mapping's `atOf()`. */
  at?: string
  /** An event's type, as Server-Sent Events name them (`event:`).  Left out:  a plain message. */
  event?: string
}

/****************
 * ### `ChangeStream`
 * One service's stream of changes, heard for as long as it's open, coming back after every break -- see the file's docs.
 ****************/
export class ChangeStream {
  /** Where it stands:  what the last message said, sent again on coming back. */
  at: string | undefined
  /** How the service tells, once known:  its props', else its first answer's. */
  how: StreamHow | undefined
  /** It isn't open now:  not yet, or a break.  What it's heard may be out of date. */
  isAway = true
  /** When it last heard a message, ms:  where events from another site carry on from (`addressFrom()`). */
  private heardAt: number | undefined
  /** Its connection, coming back. */
  private readonly connection: Reconnecting

  constructor(private readonly props: ChangeStreamProps) {
    this.at = props.startAt
    this.how = props.how ?? (/^wss?:/i.test(props.address) ? "socket" : undefined)
    this.connection = new Reconnecting(this.how === "socket" ? this.socketOpener() : this.fetchedOpener(), {
      ...(props.firstWait !== undefined && { firstWait: props.firstWait }),
      onOpen: () => this.opened(),
      onClose: () => this.closed(),
      onMessage: (data) => this.heard(messageOf(data))
    })
  }

  /** Is it open now? */
  get isOpen(): boolean {
    return this.connection.isOpen
  }

  /** Send `text` up a socket, if one's open.  Answers whether it went:  never throws. */
  send(text: string): boolean {
    return this.connection.send(text)
  }

  /** Stop hearing it:  no more tries. */
  close(): void {
    this.connection.close()
  }

  /**
   * Hear `address` through the ONE stream this page keeps to it:  made for the first listener, closed after the last.
   * - The first listener's props make it:  a second's `onMessage` and listeners are its own.
   * - Returns what stops this listener.
   */
  static listen(props: ChangeStreamProps): () => void {
    const key = `${props.how ?? ""}\n${props.address}`
    let shared = SHARED.get(key)
    if (!shared) {
      const listeners = new Set<ChangeListener>()
      const each = (call: (listener: ChangeListener) => void) => [...listeners].forEach(call)
      const stream = new ChangeStream({
        ...props,
        onMessage: (message) => each((listener) => listener.onMessage(message)),
        onAway: () => each((listener) => listener.onAway?.()),
        onBack: () => each((listener) => listener.onBack?.()),
        onStartOver: () => each((listener) => listener.onStartOver?.())
      })
      shared = { stream, listeners }
      SHARED.set(key, shared)
    }
    const listener: ChangeListener = props
    shared.listeners.add(listener)
    const { stream, listeners } = shared
    return () => {
      listeners.delete(listener)
      if (listeners.size || SHARED.get(key)?.stream !== stream) return
      SHARED.delete(key)
      stream.close()
    }
  }

  ////////////////
  // ## Opening
  ////////////////

  /** A socket's opener:  its address says where to carry on from. */
  private socketOpener(): Opener {
    return socketOpener(() => this.addressFrom(), this.props.protocols)
  }

  /** Each try, one fetch:  events, lines or a long poll, as its answer says. */
  private fetchedOpener(): Opener {
    return (told) => {
      const aborting = new AbortController()
      void this.read(told, aborting.signal).catch((error: unknown) => {
        if (!aborting.signal.aborted) console.error(`ChangeStream:  couldn't read ${this.props.address}`, error)
        told.closed()
      })
      return { close: () => aborting.abort() }
    }
  }

  /** Read one answer, and on for a long poll, until it ends:  then `closed()`.  - throws for no answer */
  private async read(told: ConnectionEvents, signal: AbortSignal): Promise<void> {
    const { fetch: fetchIt = fetch, method = "GET", body, headers = {} } = this.props
    for (;;) {
      const response = await fetchIt(this.addressFrom(), {
        method,
        ...(body !== undefined && { body }),
        headers: {
          accept: ACCEPTS,
          ...headers,
          ...(this.at !== undefined && this.how !== "long poll" && !this.isElsewhere && { "last-event-id": this.at })
        },
        signal
      })
      if (response.status === NO_CONTENT) return this.close()
      if (response.status === GONE) return this.startOver(told)
      if (!response.ok || !response.body) return told.closed()
      this.how ??= howOf(response)
      told.opened()
      if (this.how !== "long poll") {
        for await (const message of messagesIn(response, { how: this.how })) heardMessage(told, message)
        return told.closed()
      }
      const { messages, at } = pollAnswerOf(await response.text())
      for (const item of messages) told.heard(item)
      if (at !== undefined) this.at = at
      if (signal.aborted) return
    }
  }

  /** The service forgot where we stood:  start from now, and say so, so whoever hears reads again whole. */
  private startOver(told: ConnectionEvents): void {
    this.at = undefined
    this.props.onStartOver?.()
    told.closed()
  }

  /**
   * The address, saying where to carry on from:  a stream of events says it in a header instead, unless it's from
   * another site (`isElsewhere`), which is asked for what came since it last heard one.
   */
  private addressFrom(): string {
    const { address, carryOnWith = CARRY_ON_QUESTION } = this.props
    if (this.at === undefined || this.how === undefined) return address
    const isEvents = this.how === "server-sent events"
    if (isEvents && (!this.isElsewhere || this.heardAt === undefined)) return address
    const url = new URL(address, typeof location === "undefined" ? undefined : location.href)
    url.searchParams.set(carryOnWith, isEvents ? `${this.heardAt}` : this.at)
    return url.href
  }

  /** Is it another site's, in a page:  one a browser won't send a `Last-Event-ID` header to unasked? */
  private get isElsewhere(): boolean {
    if (typeof location === "undefined") return false
    return new URL(this.props.address, location.href).origin !== location.origin
  }

  ////////////////
  // ## Hearing
  ////////////////

  /** Open:  a socket says hello;  coming back, it says it's back. */
  private opened(): void {
    for (const hello of this.props.hello ?? []) this.connection.send(hello)
    this.isAway = false
    this.props.onBack?.()
  }

  /** A break. */
  private closed(): void {
    this.isAway = true
    this.props.onAway?.()
  }

  /** A message:  it says where it stands now, then it's heard.  NEVER throws:  a listener's throw is logged. */
  private heard(message: StreamMessage): void {
    const at = message.at ?? this.props.atOf?.(message.data)
    if (at !== undefined) this.at = at
    this.heardAt = Date.now()
    try {
      this.props.onMessage({ ...message, ...(at !== undefined && { at }) })
    } catch (error) {
      console.error(`ChangeStream:  a message from ${this.props.address} couldn't be heard`, error)
    }
  }
}

/** Constructor props of a `ChangeStream`. */
export type ChangeStreamProps = ChangeListener & {
  /** Where it's heard:  a web address, or a socket's (`ws:`, `wss:`). */
  address: string
  /** How it tells.  Left out:  `socket` for a socket's address, else its first answer says (`howOf()`). */
  how?: StreamHow
  /** What a socket is sent each time it opens:  a subscription, say. */
  hello?: readonly string[]
  /** The sub-protocols a socket offers. */
  protocols?: readonly string[]
  /** Where a message says it stands, when it isn't an event's `id:`. */
  atOf?: (data: string) => string | undefined
  /** Where to start from:  left out, from now. */
  startAt?: string
  /** The question a stream that isn't events is asked where to carry on from:  default `since`. */
  carryOnWith?: string
  /** How a fetched one is asked:  default `GET`. */
  method?: string
  /** What a fetched one is sent. */
  body?: string
  /** A fetched one's headers:  NEVER a key written in a program (`WebPlace`). */
  headers?: Readonly<Record<string, string>>
  /** How long the first try after a break waits, ms;  default 1 s. */
  firstWait?: number
  /** Fetches:  a test's, or a place's own.  Default the page's. */
  fetch?: typeof fetch
}

/** What hears a stream. */
export type ChangeListener = {
  /** Hear each message. */
  onMessage: (message: StreamMessage) => void
  /** A break:  what's heard may be out of date until it's back. */
  onAway?: () => void
  /** Open again:  the first time, and after each break. */
  onBack?: () => void
  /** The service forgot where it stood:  read again whole. */
  onStartOver?: () => void
}

/** Each address's one stream on this page, and who listens:  `ChangeStream.listen()`. */
const SHARED = new Map<string, { stream: ChangeStream; listeners: Set<ChangeListener> }>()

/** How a fetched answer tells, by its content type:  lines, unless it says events or JSON. */
export function howOf(response: Response): StreamHow {
  const type = response.headers.get("content-type") ?? ""
  if (/text\/event-stream/i.test(type)) return "server-sent events"
  if (LINES_TYPES.test(type)) return "lines"
  if (/json/i.test(type)) return "long poll"
  return "lines"
}

/**
 * A reader of Server-Sent Events, piece by piece, as the spec reads them:  each event's `data:` lines joined, its `id:`
 * and `event:`, heard at its blank line.  `undefined`:  the end, where an event left unfinished is dropped.
 */
function eventsIn(hear: (message: StreamMessage) => void): (text: string | undefined) => void {
  let rest = ""
  let data: string[] = []
  let id: string | undefined
  let event: string | undefined
  const line = (text: string) => {
    if (!text) {
      if (data.length) hear({ data: data.join("\n"), ...(id && { at: id }), ...(event && { event }) })
      data = []
      event = undefined
      return
    }
    if (text.startsWith(":")) return
    const colon = text.indexOf(":")
    const field = colon < 0 ? text : text.slice(0, colon)
    const value = colon < 0 ? "" : text.slice(colon + 1).replace(/^ /, "")
    if (field === "data") data.push(value)
    else if (field === "id" && !value.includes("\0")) id = value
    else if (field === "event") event = value
  }
  return (text) => {
    if (text === undefined) return
    rest += text
    // a piece can end inside a line, or between \r and \n:  what's after the last whole line waits for the next piece
    const end = rest.endsWith("\r") ? rest.length - 1 : rest.length
    const lines = rest.slice(0, end).split(LINE_END)
    rest = lines.pop()! + rest.slice(end)
    lines.forEach(line)
  }
}

/** A reader of lines that keep coming:  each line not blank is one message.  `undefined`:  the end. */
function linesIn(hear: (line: string) => void): (text: string | undefined) => void {
  let rest = ""
  return (text) => {
    const lines = (rest + (text ?? "")).split(/\r?\n/)
    rest = text === undefined ? "" : lines.pop()!
    for (const each of lines) if (each.trim()) hear(each)
  }
}

/**
 * The messages of ONE answer, read to its end as they come:  its events, or its lines, as its content type says
 * (`howOf()`;  JSON whole is read as lines).
 * - No coming back after a break:  `ChangeStream` does that, around it.
 * - Leaving a `for await` over it early cancels the rest of the body.
 * - `how`:  what the caller already knows it is.
 * - `asText`:  the body is plain text, each piece of it one message as it arrives, line ends and all.
 * - throws what reading the body throws:  an abort, a connection dropped
 */
export async function* messagesIn(
  response: Response,
  { how = howOf(response), asText = false }: { how?: StreamHow; asText?: boolean } = {}
): AsyncGenerator<StreamMessage> {
  if (!response.body) return
  const heard: StreamMessage[] = []
  const take = asText
    ? (text: string | undefined) => void (text && heard.push({ data: text }))
    : how === "server-sent events"
      ? eventsIn((message) => heard.push(message))
      : linesIn((data) => heard.push({ data }))
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let isDone = false
  try {
    while (!isDone) {
      const { value, done } = await reader.read()
      // a character split between two pieces waits for the second
      if (value) take(decoder.decode(value, { stream: true }))
      if (done) {
        take(decoder.decode())
        take(undefined)
        isDone = true
      }
      yield* heard.splice(0)
    }
  } finally {
    // left before its end:  the rest isn't wanted
    if (!isDone) await reader.cancel().catch(() => undefined)
  }
}

/** Where a long poll's answer may hold its list:  SEE the file's docs. */
const POLL_LISTS = ["results", "messages", "changes", "events"] as const

/** Where a long poll's answer may say where it stands. */
const POLL_STANDS = ["at", "last_seq", "cursor"] as const

/**
 * The messages of one long poll's answer, each as its own text, and where it stands if it says -- see the file's docs.
 * - Anything else:  one message.
 * - throws `SyntaxError` for an answer that isn't JSON
 */
function pollAnswerOf(text: string): { messages: string[]; at?: string } {
  if (!text.trim()) return { messages: [] }
  const answer = JSON.parse(text) as unknown
  const texts = (list: unknown[]) => list.map((each) => JSON.stringify(each))
  if (Array.isArray(answer)) return { messages: texts(answer) }
  const record = (answer ?? {}) as Record<string, unknown>
  const list = POLL_LISTS.map((name) => record[name]).find(Array.isArray)
  if (!list) return { messages: [JSON.stringify(answer)] }
  const stands = POLL_STANDS.map((name) => record[name]).find((value) => value !== undefined && value !== null)
  return { messages: texts(list), ...(stands !== undefined && { at: `${stands as string | number}` }) }
}

/** Tell `told` of an event with its `id:` or type:  `Reconnecting` hears only text, so it's carried as JSON. */
function heardMessage(told: ConnectionEvents, message: StreamMessage): void {
  told.heard(message.at === undefined && message.event === undefined ? message.data : wrapped(message))
}

/** An event with an `id:` or a type, as one text:  `ChangeStream.heard()` unwraps it. */
function wrapped(message: StreamMessage): string {
  return `${WRAPPED}${JSON.stringify(message)}`
}

/** What starts a wrapped event's text:  no line of a stream can hold it (a NUL). */
const WRAPPED = "\0event\0"

/** `data` as a message:  a wrapped event unwrapped. */
function messageOf(data: string): StreamMessage {
  return data.startsWith(WRAPPED) ? (JSON.parse(data.slice(WRAPPED.length)) as StreamMessage) : { data }
}

////////////////
// ## Mappings
////////////////

/**
 * How a service's messages become a place's changes.
 * - `eventsOf()`:  NEVER throws for a message it can't read:  it gives none, and says so on the console.
 */
export type ChangeMapping = {
  /** What a socket is sent each time it opens:  a subscription, say. */
  hello?: readonly string[]
  /** The changes one message tells. */
  eventsOf(message: StreamMessage): PlaceEvent[]
  /** Where a message says it stands, when it isn't an event's `id:`. */
  atOf?(data: string): string | undefined
}

/**
 * Each message is a place's change already, or a list of them, as our server and a Quart app send them:
 * `{ "collection": "recipes", "id": "r-1", "row": {...}, "at": "17" }`;  `at` is where it stands.
 */
export const CHANGES_AS_THEY_ARE: ChangeMapping = {
  eventsOf: ({ data }) => {
    const told = jsonOf(data)
    const events = (Array.isArray(told) ? told : [told]) as unknown[]
    return events.filter(isPlaceEvent).map(({ at: _at, ...event }) => ({ ...event, id: `${event.id}` }))
  },
  atOf: (data) => {
    const told = jsonOf(data)
    const last = Array.isArray(told) ? told.at(-1) : told
    const at = (last as { at?: unknown } | undefined)?.at
    return at === undefined || at === null ? undefined : `${at as string | number}`
  }
}

/**
 * Each message is one row of `collection`, by its `idOf` field:  Wikimedia's recent changes, each a new one.
 * - `keep`:  only the rows it says yes to, e.g. not Wikimedia's canary events (`meta.domain` `"canary"`).
 * - `removed`:  a row that says the thing's gone.
 */
export function eachMessageARow(
  collection: string,
  {
    idOf = "id",
    keep,
    removed
  }: { idOf?: string; keep?: (row: PlaceRow) => boolean; removed?: (row: PlaceRow) => boolean } = {}
): ChangeMapping {
  return {
    eventsOf: ({ data }) => {
      const row = jsonOf(data) as PlaceRow | undefined
      if (!row || typeof row !== "object" || (keep && !keep(row))) return []
      const id = row[idOf]
      if (id === undefined || id === null) return []
      const known = `${id as string | number}`
      return [removed?.(row) ? { collection, id: known, was: row } : { collection, id: known, row }]
    }
  }
}

/** `data` read as JSON:  `undefined`, said on the console, for what isn't. */
function jsonOf(data: string): unknown {
  try {
    return JSON.parse(data)
  } catch (error) {
    console.error("ChangeStream:  a message that isn't JSON", error)
    return undefined
  }
}

/** Is `value` a place's change, as `CHANGES_AS_THEY_ARE` reads one? */
function isPlaceEvent(value: unknown): value is PlaceEvent & { at?: unknown } {
  if (!value || typeof value !== "object") return false
  const { collection, id } = value as Record<string, unknown>
  return typeof collection === "string" && (typeof id === "string" || typeof id === "number")
}

////////////////
// ## Answers as they come
////////////////

/**
 * How one kind of service's answer, sent as it's made, holds its text (epic `data` P66):  a model's, word by word.
 * - `pieceOf()`, `isLast()` and `failureOf()`:  NEVER throw for a message they can't read.
 */
export type AnswerMapping = {
  /** The text a message adds:  `undefined` for one that adds none (a ping, the answer's start). */
  pieceOf(message: StreamMessage): string | undefined
  /**
   * Is this the answer's last message?
   * - Left out:  the answer ends where its body does.
   * - Given:  a body that ends before it broke off (`BrokenAnswerError`).
   */
  isLast?(message: StreamMessage): boolean
  /** What went wrong, for a message saying the answer failed part way:  `undefined` for any other. */
  failureOf?(message: StreamMessage): string | undefined
  /** Its body is the text itself, plain, each piece as it arrives:  no messages to pick it out of. */
  isPlainText?: boolean
}

/**
 * Anthropic's Messages API, streamed:  each `content_block_delta`'s `text_delta`, to `message_stop`;
 * an `error` event fails it.
 */
const ANTHROPIC_ANSWER: AnswerMapping = {
  pieceOf: ({ data }) => {
    const told = quietJsonOf(data) as { type?: string; delta?: { type?: string; text?: unknown } } | undefined
    if (told?.type !== "content_block_delta" || told.delta?.type !== "text_delta") return undefined
    return typeof told.delta.text === "string" ? told.delta.text : undefined
  },
  isLast: ({ data }) => (quietJsonOf(data) as { type?: string } | undefined)?.type === "message_stop",
  failureOf: ({ data }) => {
    const told = quietJsonOf(data) as { type?: string; error?: { message?: string } } | undefined
    return told?.type === "error" ? (told.error?.message ?? "the model's service said it failed") : undefined
  }
}

/** The answer's end, in OpenAI's Chat Completions. */
const OPENAI_DONE = "[DONE]"

/**
 * OpenAI's two streamed answers:
 * - Chat Completions:  each `choices[0].delta.content`, to `data: [DONE]`
 * - Responses:  each `response.output_text.delta`, to `response.completed`
 * - either's `error`, or the Responses' `response.failed`, fails it
 */
const OPENAI_ANSWER: AnswerMapping = {
  pieceOf: ({ data }) => {
    if (data === OPENAI_DONE) return undefined
    const told = quietJsonOf(data) as
      | { type?: string; delta?: unknown; choices?: { delta?: { content?: unknown } }[] }
      | undefined
    const piece = told?.type === "response.output_text.delta" ? told.delta : told?.choices?.[0]?.delta?.content
    return typeof piece === "string" ? piece : undefined
  },
  isLast: ({ data }) =>
    data === OPENAI_DONE || (quietJsonOf(data) as { type?: string } | undefined)?.type === "response.completed",
  failureOf: ({ data }) => {
    if (data === OPENAI_DONE) return undefined
    const told = quietJsonOf(data) as
      | { type?: string; error?: { message?: string }; response?: { error?: { message?: string } } }
      | undefined
    if (told?.type === "response.failed") return told.response?.error?.message ?? "the model's service said it failed"
    return told?.error ? (told.error.message ?? "the model's service said it failed") : undefined
  }
}

/**
 * A plain server's answer:  bare text lines, as they were sent, blank ones too, ending where its body does.
 * - Read as it arrives, not line by line:  a line grows word by word, as a model's does.
 */
const TEXT_LINES_ANSWER: AnswerMapping = { isPlainText: true, pieceOf: ({ data }) => data }

/** Each kind of answer a place can hear as it comes, by its shape's name. */
export const ANSWER_MAPPINGS: Readonly<Record<AnswerShape, AnswerMapping>> = {
  anthropic: ANTHROPIC_ANSWER,
  openai: OPENAI_ANSWER,
  "text lines": TEXT_LINES_ANSWER
}

/**
 * ONE answer's text, each piece as it arrives:  read once, with no coming back, as a model can't carry on from where
 * it stood (epic `data` P66).
 * - `mapping`:  how its messages hold the text;  a shape's name, or one of a caller's own.
 * - Leaving a `for await` over it early cancels the rest.
 * - throws `BrokenAnswerError` when the answer says it failed, breaks off (a connection dropped), or stops before its
 *   last message;  an abort as it is
 */
export async function* piecesOf(response: Response, mapping: AnswerShape | AnswerMapping): AsyncGenerator<string> {
  const reads = typeof mapping === "string" ? ANSWER_MAPPINGS[mapping] : mapping
  const messages = messagesIn(response, { asText: !!reads.isPlainText })
  try {
    for (;;) {
      let next: IteratorResult<StreamMessage>
      try {
        next = await messages.next()
      } catch (error) {
        if ((error as Error).name === "AbortError") throw error
        throw new BrokenAnswerError(`the answer broke off:  ${(error as Error).message}`, { cause: error })
      }
      if (next.done) break
      const failure = reads.failureOf?.(next.value)
      if (failure !== undefined) throw new BrokenAnswerError(failure)
      const piece = reads.pieceOf(next.value)
      if (piece) yield piece
      if (reads.isLast?.(next.value)) return
    }
  } finally {
    // its end, a failure, or its reader leaving:  the rest of the body isn't wanted
    await messages.return(undefined)
  }
  if (reads.isLast) throw new BrokenAnswerError("the answer stopped before its end")
}

/** `data` read as JSON, or `undefined`:  a model's answer holds pings and words that aren't, said nowhere. */
function quietJsonOf(data: string): unknown {
  try {
    return JSON.parse(data)
  } catch {
    return undefined
  }
}
