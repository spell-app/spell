import { Api } from "spell/util/Api"
import { ApiError, type ApiRequest } from "spell/util/fetching"
import { rateLimitLeft, rateLimitResetAt, retryAfter } from "spell/util/retrying"
import { clockTime } from "spell/util/time"

import type { DeviceCopy, KeptCopy } from "./DeviceCopy"
import { keyHidden, putKeyOn, type KeyGoes } from "./keyGoes"
import {
  PAGE_SERVER_ANSWER_HEADER,
  PlaceError,
  STALE_TOKEN_ANSWER,
  TooSoonError,
  type AnswerShape,
  type PlaceCapabilities,
  type PlaceContext,
  type PlaceErrorKind,
  type WhyNotWritable
} from "./places.types"
import { piecesOf } from "./streamReaders"

/** The header a change's id goes in, unless the place says otherwise:  a server that remembers them makes it once. */
export const CHANGE_ID_HEADER = "Idempotency-Key"

/** The header the page server's `Guard` checks:  this page's write token, `window.SPELL_SERVER.token`. */
export const TOKEN_HEADER = "x-server-token"

/** What an answer heard as it comes is asked to be:  a stream of events, else lines. */
const AS_IT_COMES_ACCEPTS = "text/event-stream, application/x-ndjson, text/plain;q=0.9"

/** The answers that mean "ask again later", though a server sent them:  so they count as no answer, and it resends. */
const TRY_AGAIN_STATUSES = new Set([408, 425, 429])

/** The answers that mean the thing isn't there. */
const GONE_STATUSES = new Set([404, 410])

/** Who asked isn't signed in:  a refusal, `whyNot` `"signed out"` (epic `data` P50). */
const UNAUTHORIZED = 401

/** The longest a request waits by itself for a server's limit to pass:  past that, it says when, and isn't sent. */
const LONGEST_WAIT_MS = 15_000

/****************
 * ### `WebPlace`
 * What every place that reaches a server over HTTP shares:  `RestPlace` and `GraphPlace` are mappings on top.
 * - Requests through `Api`:  real aborts, and `keepalive` when the page is going away.
 * - A server's answer becomes what the engine needs to know (`PendingChanges`):
 *   - not found:  `PlaceError` `"not found"`
 *   - any other 4xx:  `PlaceError` `"refused"`, or what a subclass says it means (`errorKindFor()`)
 *   - a 5xx, a 408, a 425, a 429, or nothing at all:  thrown as it is, so it counts as no answer, and a change resends
 *   - so is a 403 whose rate limit says no requests are left, GitHub's way (epic `data` I92):  try later, not refused
 * - It waits out a rate limit (epic `data` T110), told by an answer's `retry-after`, or its limit having none left:
 *   - nothing's sent until then:  a wait of a few seconds is waited for
 *   - a longer one throws `TooSoonError` at once, saying when, and what's drawing the read tries again then
 *   - `waitsOutLimits`:  `false` for a place whose `RateQueue` does this itself
 * - A KEY is named, never written (epic `data`, Q11):
 *   - `keyNamed` says a place needs one, by name;
 *     with `keyIfSet`, it takes one when it's there, and goes without when it isn't, GitHub's way.
 *   - In a browser nothing can hold it, so every request refuses, saying so:  the program reaches it through a server side.
 *   - `throughPageServer`:  its address is this page's own server's
 *     (`AUTHENTICATED_PLACES_PREFIX`), which adds the key:  each request carries the page's write token, and a refusal
 *     the page server made itself says its own words (`PAGE_SERVER_ANSWER_HEADER`), the secret it needs that isn't set.
 *     - A stale write token, the page server restarted since (`STALE_TOKEN_ANSWER`), is no answer:  asked again, as
 *       `RemotePlace` does, until the page server's reload brings the new one (from-console I29).
 *   - On a server side, `keyFrom` finds it by that name (`PlaceKeys`, in `spell/server/places`), and it goes on each request.
 *   - There's no `headers` setting, so there's nowhere to write one.
 *   - It goes as `Authorization: Bearer`, or where `keyGoes` says (epic `data` T73):  a header of its own, or the address.
 *     What's said of a request hides it (`keyHidden()`), and a copy on this device is kept under the address without it.
 * - With `mostPerSecond`, it keeps to a server's pace (epic `data` P34):
 *   each request waits its turn, the Met Museum's 80 a second (`- it takes up to 80 requests a second`).
 * - With a `deviceCopy`, a read is answered from a copy kept on this device (epic `data` P36):  `answerFromCopy()`.
 * - An answer heard as it comes, piece by piece, is asked once (`piecesAnswering()`, epic `data` P66).
 * - Knows nothing of paths or queries.
 ****************/
export abstract class WebPlace {
  /** The address everything's under. */
  protected readonly url: string
  /** The name of the key it needs, if it does. */
  protected readonly keyNamed: string | undefined
  /** It goes without its key when nothing here holds it. */
  private readonly keyIfSet: boolean
  /** Finds that key, on a server side. */
  private readonly keyFrom: WebPlaceProps["keyFrom"]
  /** Where that key goes on a request:  left out, `Authorization: Bearer`. */
  private readonly keyGoes: KeyGoes | undefined
  /** The header a change's id goes in:  `false` for none. */
  private readonly changeIdHeader: string | false
  /** Sends the requests. */
  private readonly api = new Api()
  /** The most requests it sends a second:  left out, as many as are asked for. */
  private readonly mostPerSecond: number | undefined
  /** When the next request may go, in ms since 1970, keeping to `mostPerSecond`. */
  private nextTurn = 0
  /** Nothing's sent before this, in ms since 1970:  a server said so, or its rate limit has none left. */
  private askAgainAt = 0
  /** The copy of what it reads, kept on this device:  only when its line says so. */
  private readonly deviceCopy: DeviceCopy | undefined
  /** The addresses being read behind their stale copies:  one request each. */
  private readonly readingBehind = new Set<string>()
  /** Its address is this page's own server's, which adds its key:  see the class. */
  private readonly throughPageServer: boolean

  constructor({
    url,
    keyNamed,
    keyIfSet = false,
    keyFrom,
    keyGoes,
    changeIdHeader = CHANGE_ID_HEADER,
    mostPerSecond,
    deviceCopy,
    throughPageServer = false
  }: WebPlaceProps) {
    this.url = url.replace(/\/+$/, "")
    this.keyNamed = keyNamed
    this.keyIfSet = keyIfSet
    this.keyFrom = keyFrom
    this.keyGoes = keyGoes
    this.changeIdHeader = changeIdHeader
    this.mostPerSecond = mostPerSecond
    this.deviceCopy = deviceCopy
    this.throughPageServer = throughPageServer
  }

  /** What it says it can do:  see each subclass. */
  abstract describe(): PlaceCapabilities

  /**
   * Send `request`:  the OK response, body unread.
   * - `changeId`:  goes in its header, so a server that remembers them makes the change once.
   * - throws `PlaceError` for an answer that means something -- see the class;  anything else, for no answer
   */
  protected answerTo(request: ApiRequest, context: PlaceContext, changeId?: string): Promise<Response> {
    const isRead = (request.method ?? "GET") === "GET" && changeId === undefined && !context.keepalive
    if (isRead && request.headers === undefined && request.cache === undefined)
      return this.askedOnceInFlight(request, context)
    if (!this.deviceCopy) return this.askServer(request, context, changeId)
    if (isRead) return this.answerFromCopy(request, context)
    return this.askServer(request, context, changeId).then((response) => {
      // what it changed may be in any copy:  the next read of each asks the server
      void this.deviceCopy?.forgetAll()
      return response
    })
  }

  /**
   * A read, asked ONCE while it's in flight:  the same address asked again for the same person before it's answered
   * waits for that answer, its own copy of it, rather than asking again (two lists of one page drawn at once).
   * - Each asker's own signal gives up on it for that one alone;  the request stops when every one of them has.
   * - Answered, or failed, it's done:  the next read asks again.
   * - One every asker gave up on is done too, though its failure hasn't come back yet:  a page drawn again in that
   *   moment asks again, rather than hearing that it gave up (system-page I130).
   * - throws as `askServer()`, or the asker's signal's reason
   */
  private askedOnceInFlight(request: ApiRequest, context: PlaceContext): Promise<Response> {
    const key = `${context.identity ?? ""}\n${this.api.addressFor(request)}`
    const inFlight = this.readsInFlight.get(key)
    if (inFlight && !inFlight.stop.signal.aborted) {
      inFlight.askers++
      const copy = new Promise<Response>((resolve, reject) => inFlight.joined.push({ resolve, reject }))
      return askedFor(copy, inFlight, context.signal)
    }
    const shared: ReadInFlight = { joined: [], askers: 1, stop: new AbortController() }
    this.readsInFlight.set(key, shared)
    const own = { ...context, signal: shared.stop.signal }
    const asked = this.deviceCopy ? this.answerFromCopy(request, own) : this.askServer(request, own)
    // each who joined has its own copy, made before anyone reads the answer's body
    // a read given up on may end after the one that took its place began:  it leaves that one be
    const done = () => {
      if (this.readsInFlight.get(key) === shared) this.readsInFlight.delete(key)
    }
    const answered = asked.then(
      (response) => {
        done()
        for (const { resolve } of shared.joined) resolve(copyOf(response))
        return response
      },
      (error: unknown) => {
        done()
        for (const { reject } of shared.joined) reject(error)
        throw error
      }
    )
    return askedFor(answered, shared, context.signal)
  }

  /** Each read in flight, by who asks and its address:  `askedOnceInFlight()`. */
  private readonly readsInFlight = new Map<string, ReadInFlight>()

  /**
   * Send `request` once, and hear its answer AS IT COMES (epic `data` P66):  each piece of its text, as `shape` holds it.
   * - Never from a copy on this device, never sent again:  a model can't carry on from where it stood.
   * - Its key, its limits and its pace as any other request's.
   * - throws as `answerTo()`, and as `piecesOf()`
   */
  protected async *piecesAnswering(
    request: ApiRequest,
    shape: AnswerShape,
    context: PlaceContext
  ): AsyncGenerator<string> {
    const headers = new Headers(request.headers)
    if (!headers.has("accept")) headers.set("accept", AS_IT_COMES_ACCEPTS)
    const response = await this.askServer({ ...request, headers }, context)
    yield* piecesOf(response, shape)
  }

  /**
   * A read, answered from the copy kept on this device (`DeviceCopy`):
   * - a fresh copy:  at once, with no request
   * - a stale one:  at once, and read from the server behind it (`readBehind()`)
   * - none, or one a reload passed by (`readFromServerNext()`):  read from the server, waited on, and kept
   * - A write answered discards every copy:  what it changed may be in any of them.
   * - throws as `askServer()`
   */
  private async answerFromCopy(request: ApiRequest, context: PlaceContext): Promise<Response> {
    const copy = this.deviceCopy!
    const address = this.api.addressFor(request)
    const kept = await copy.read(address)
    if (kept && !copy.mustAskServer(kept)) {
      if (!copy.isFresh(kept)) this.readBehind(request, kept)
      return copy.responseOf(kept)
    }
    // past the browser's cache too, which asks with what it holds:  a 304 costs almost nothing
    const response = await this.askServer({ ...request, ...(kept && { cache: "no-cache" }) }, context)
    return copy.kept(address, response)
  }

  /**
   * SIDE EFFECT:  `request` is asked of the server again, behind its stale copy, `kept`:  a new answer is kept,
   * and if it differs, whoever hears the copy (`DeviceCopy.onChanged()`) reads again.
   * - Asked past the browser's cache (`no-cache`):
   *   it asks with the `ETag` it holds, `If-None-Match`, and a 304 comes back as the answer it already had.
   *   - A page can't send one itself:  swapi's CORS refuses the header.
   * - NEVER throws:  a failure leaves the copy as it was, logged.
   */
  private readBehind(request: ApiRequest, kept: KeptCopy): void {
    const copy = this.deviceCopy!
    if (this.readingBehind.has(kept.address)) return
    this.readingBehind.add(kept.address)
    void this.askServer({ ...request, cache: "no-cache" }, {})
      .then(async (response) => {
        const body = await response.text()
        await copy.keep(kept.address, { body, headers: [...response.headers.entries()] })
        if (body !== kept.body) copy.tellChanged()
      })
      .catch((ignored) => console.error(`${this.constructor.name}:  couldn't read ${kept.address} again`, ignored))
      .finally(() => this.readingBehind.delete(kept.address))
  }

  /** `answerTo()`, always of the server. */
  private async askServer(
    request: ApiRequest,
    { signal, keepalive }: PlaceContext,
    changeId?: string
  ): Promise<Response> {
    const key = await this.keyOrRefusal()
    const headers = new Headers(request.headers)
    const url = key === undefined ? request.url : this.urlWithKey(request, headers, key)
    if (changeId !== undefined && this.changeIdHeader) headers.set(this.changeIdHeader, changeId)
    const token = this.throughPageServer ? pageToken() : undefined
    if (token !== undefined) headers.set(TOKEN_HEADER, token)
    await this.waitOutLimit(signal)
    await this.waitForTurn()
    try {
      const response = await this.api.request<Response>({
        ...request,
        url,
        headers,
        responseType: "response",
        ...(signal && { signal }),
        ...(keepalive && { keepalive })
      })
      this.noteLimit(response)
      return response
    } catch (error) {
      withKeyHidden(error, key)
      if (!(error instanceof ApiError)) throw error
      if (error.response) this.noteLimit(error.response)
      if (!this.isAnAnswer(error.status) || isOutOfRequests(error) || this.isStaleToken(error)) throw error
      const kind = this.errorKindFor(error.status!)
      const message = (await this.pageServerSaid(error)) ?? (await this.messageOf(error))
      const whyNot =
        kind !== "refused" ? undefined : error.status === UNAUTHORIZED ? "signed out" : await this.whyNotOf(error)
      const needs = kind === "refused" ? await this.needsOf(error) : undefined
      throw new PlaceError(message, { cause: { kind, ...(whyNot && { whyNot }), ...(needs && { needs }) } })
    }
  }

  /**
   * `request`'s address, with `key` there if that's where it goes:  its template filled, so nothing's left to fill.
   * - SIDE EFFECT:  `key` is in `headers`, if it goes there.
   */
  private urlWithKey(request: ApiRequest, headers: Headers, key: string): string {
    if (!this.keyGoes || !("inAddress" in this.keyGoes)) {
      putKeyOn(request.url, headers, key, this.keyGoes)
      return request.url
    }
    return putKeyOn(this.api.url(request.url, request.urlData), headers, key, this.keyGoes)
  }

  /** Does it wait out a rate limit itself?  A place whose `RateQueue` already does says no. */
  protected get waitsOutLimits(): boolean {
    return true
  }

  /** SIDE EFFECT:  what `response` says of when to ask next is noted. */
  private noteLimit(response: Response): void {
    if (!this.waitsOutLimits) return
    const askAgainAt = askAgainAtIn(response)
    if (askAgainAt !== undefined) this.askAgainAt = Math.max(this.askAgainAt, askAgainAt)
  }

  /**
   * SIDE EFFECT:  waits out a limit a server named, if that's soon.
   * - throws `TooSoonError` when it isn't, with nothing sent:  saying when
   * - throws `signal`'s reason, when it's aborted while it waits
   */
  private async waitOutLimit(signal: AbortSignal | undefined): Promise<void> {
    const wait = this.askAgainAt - Date.now()
    if (wait <= 0) return
    if (wait > LONGEST_WAIT_MS) {
      const at = clockTime(new Date(this.askAgainAt))
      const message = `${this.constructor.name}:  ${this.url} says to wait:  it'll be asked again at ${at}`
      throw new TooSoonError(message, { cause: { retryAt: this.askAgainAt } })
    }
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, wait)
      signal?.addEventListener("abort", () => (clearTimeout(timer), reject(signal.reason)), { once: true })
    })
  }

  /** SIDE EFFECT:  waits until this request's turn, keeping to `mostPerSecond`;  at once without one. */
  private async waitForTurn(): Promise<void> {
    if (!this.mostPerSecond) return
    const now = Date.now()
    const turn = Math.max(now, this.nextTurn)
    this.nextTurn = turn + 1000 / this.mostPerSecond
    if (turn > now) await new Promise((resolve) => setTimeout(resolve, turn - now))
  }

  /** The page server restarted since this page was served:  no answer about the request (`STALE_TOKEN_ANSWER`). */
  private isStaleToken(error: ApiError): boolean {
    return this.throughPageServer && error.response?.headers.get(PAGE_SERVER_ANSWER_HEADER) === STALE_TOKEN_ANSWER
  }

  /** What the page server said of a refusal it made itself, for a place read through it:  see the class. */
  private async pageServerSaid(error: ApiError): Promise<string | undefined> {
    if (!this.throughPageServer || !error.response?.headers.get(PAGE_SERVER_ANSWER_HEADER)) return undefined
    const said = await error.response
      .clone()
      .json()
      .catch(() => undefined)
    return (said as { error?: string } | undefined)?.error
  }

  /** What to say of a failure that means something.  A subclass that knows why says that. */
  protected messageOf(error: ApiError): Promise<string> | string {
    return error.message
  }

  /** Why a refused write wasn't allowed:  a plain server says only no.  A subclass that knows why says that. */
  protected whyNotOf(_error: ApiError): Promise<WhyNotWritable> | WhyNotWritable {
    return "place"
  }

  /** The role a refused write would take (`PlaceErrorCause.needs`):  a plain server never says.  A subclass may. */
  protected needsOf(_error: ApiError): Promise<string | undefined> | string | undefined {
    return undefined
  }

  /** What a server's answer of `status`, a 4xx, means.  A subclass says more. */
  protected errorKindFor(status: number): PlaceErrorKind {
    return GONE_STATUSES.has(status) ? "not found" : "refused"
  }

  /** Is this status an answer about the request, rather than the server having no answer yet?  A subclass says more. */
  protected isAnAnswer(status: number | undefined): boolean {
    return status !== undefined && status >= 400 && status < 500 && !TRY_AGAIN_STATUSES.has(status)
  }

  /**
   * The key it needs, if it needs one.
   * - throws `PlaceError` `"refused"` when nothing here holds it, unless it goes without
   */
  private async keyOrRefusal(): Promise<string | undefined> {
    if (this.keyNamed === undefined) return undefined
    const key = await this.keyFrom?.(this.keyNamed)
    if (key !== undefined || this.keyIfSet) return key
    throw new PlaceError(
      `${this.constructor.name}:  ${this.url} needs the key named "${this.keyNamed}", and a key is never kept in a page;  this place has to go through a server side`,
      { cause: { kind: "refused", whyNot: "place" } }
    )
  }
}

/** Constructor props of a `WebPlace`. */
export type WebPlaceProps = {
  /** The address everything's under, e.g. `https://example.com/api`. */
  url: string
  /** The NAME of the key it needs:  it's never written here.  See `WebPlace`. */
  keyNamed?: string
  /**
   * It takes its key when `keyFrom` finds it, and goes without when it doesn't:  GitHub's 60 requests an hour.
   * - Default `false`.
   */
  keyIfSet?: boolean
  /**
   * Finds a key by its name:  only ever handed in on a server side (`PlaceKeys`).  Left out:  a place with `keyNamed` refuses.
   * - It can wait, for a key that's a token made from another (`GoogleToken`).
   */
  keyFrom?: (name: string) => string | undefined | Promise<string | undefined>
  /** Where the key goes on a request;  default `Authorization: Bearer <key>`.  SEE:  `KeyGoes`. */
  keyGoes?: KeyGoes
  /**
   * Its address is this page's own server's, which adds its key:  each request carries the
   * page's write token.  See the class.
   */
  throughPageServer?: boolean
  /** The header a change's id goes in;  default `CHANGE_ID_HEADER`;  `false`:  send none. */
  changeIdHeader?: string | false
  /**
   * The most requests it sends a second, a server's pace:  the Met Museum asks for 80 at most.
   * - Left out:  no limit.
   */
  mostPerSecond?: number
  /** A copy of what it reads, kept on this device:  `- keep a copy on each device`.  Left out:  nothing is kept. */
  deviceCopy?: DeviceCopy
}

/**
 * The JSON in `response`:  `undefined` when there's none.
 * - `mostBytes`:  read no further than that (`ListQuery.mostBytes`, a json document's `, up to 1 MB`):  `bytesUpTo()`.
 * - throws `SyntaxError` for JSON that doesn't parse:  that's no answer anyone can use;
 *   `PlaceError` `"over the ceiling"` for more than `mostBytes`
 */
export async function jsonIn(response: Response, mostBytes?: number): Promise<unknown> {
  const text =
    mostBytes === undefined
      ? await response.text()
      : new TextDecoder().decode(
          await bytesUpTo(response, mostBytes, () => {
            throw new PlaceError(`"${response.url}" is more than ${mostBytes} bytes, the most it reads`, {
              cause: { kind: "over the ceiling" }
            })
          })
        )
  return text.trim() ? (JSON.parse(text) as unknown) : undefined
}

/**
 * `response`'s body, stopping as soon as it's more than `most` bytes:  then `over()` throws.
 * - Its stated size first:  a `Content-Length` over it reads nothing.
 * - Else counted as it arrives:  once it's past, the rest is never fetched (its reader is cancelled).
 * - A file's place's ceiling (`SheetPlace`), and a json document's `, up to 1 MB` (`jsonIn()`).
 * - throws what `over()` throws;  what reading the body throws
 */
export async function bytesUpTo(response: Response, most: number, over: () => never): Promise<Uint8Array> {
  if (Number(response.headers.get("Content-Length")) > most) {
    void response.body?.cancel().catch(() => {})
    over()
  }
  if (!response.body) return new Uint8Array(await response.arrayBuffer())
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let read = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    read += value.length
    if (read > most) {
      void reader.cancel().catch(() => {})
      over()
    }
    chunks.push(value)
  }
  const all = new Uint8Array(read)
  let at = 0
  for (const chunk of chunks) {
    all.set(chunk, at)
    at += chunk.length
  }
  return all
}

/** What's at the dotted `path` in `value`, e.g. `data.items`.  `undefined` if nothing's there.  No path:  `value`. */
export function valueAt(value: unknown, path: string | undefined): unknown {
  if (path === undefined) return value
  let at = value
  for (const name of path.split(".")) at = (at as Record<string, unknown> | null | undefined)?.[name]
  return at
}

/**
 * When `response` says to ask again, in ms since 1970:  `undefined` when it says nothing about that.
 * - A 429 or a 503's `retry-after`;  else, with no requests left of its rate limit, when that resets.
 */
function askAgainAtIn(response: Response): number | undefined {
  const { status, headers } = response
  const said = status === 429 || status === 503 ? retryAfter(response) : undefined
  if (said !== undefined) return Date.now() + said
  return rateLimitLeft(headers) === 0 ? rateLimitResetAt(headers) : undefined
}

/** Does `error`'s answer say its rate limit has no requests left:  GitHub's 403, `x-ratelimit-remaining: 0`? */
function isOutOfRequests(error: ApiError): boolean {
  const headers = error.response?.headers
  return !!headers && rateLimitLeft(headers) === 0
}

/** This page's write token, from the server that served it:  `undefined` outside a page it served. */
export function pageToken(): string | undefined {
  return (globalThis as { SPELL_SERVER?: { token?: string } }).SPELL_SERVER?.token
}

/** One read asked of the server, and who's waiting for it:  `WebPlace.askedOnceInFlight()`. */
type ReadInFlight = {
  /** Those who asked after it was sent:  each answered with its own copy. */
  joined: Array<{ resolve: (response: Response) => void; reject: (error: unknown) => void }>
  /** How many still want it. */
  askers: number
  /** Stops the request, once nobody wants it. */
  stop: AbortController
}

/**
 * `answer`, for one asker of a read in flight:  given up on when `signal` is, and the request stopped once every asker
 * has given up.  - throws what `answer` throws, or `signal`'s reason
 */
function askedFor(answer: Promise<Response>, shared: ReadInFlight, signal: AbortSignal | undefined): Promise<Response> {
  if (!signal) return answer
  if (signal.aborted) {
    answer.catch(() => {})
    return giveUp(shared, signal)
  }
  return new Promise<Response>((resolve, reject) => {
    const abort = () => giveUp(shared, signal).catch(reject)
    signal.addEventListener("abort", abort, { once: true })
    answer.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort))
  })
}

/** One asker less:  the last stops the request.  Rejects with `signal`'s reason. */
function giveUp(shared: ReadInFlight, signal: AbortSignal): Promise<never> {
  if (--shared.askers <= 0) shared.stop.abort(signal.reason)
  return Promise.reject(signal.reason)
}

/**
 * SIDE EFFECT:  `key` is hidden in what `error` says, if it's there.
 * - Never by setting its `message`:  a `DOMException`'s (an `AbortError`) can't be set, and setting it would throw
 *   (system-page I130).  It's its own `message`, laid over the one it had.
 * - NEVER throws:  an error that can't take one (frozen) is left as it was.
 */
function withKeyHidden(error: unknown, key: string | undefined): void {
  if (!(error instanceof Error)) return
  const message = keyHidden(error.message, key)
  if (message === error.message) return
  try {
    Object.defineProperty(error, "message", { value: message, writable: true, configurable: true })
  } catch {
    // frozen:  as it was
  }
}

/** A copy of `response`, its body unread, saying where it came from as the answer did. */
function copyOf(response: Response): Response {
  const copy = response.clone()
  if (copy.url !== response.url) Object.defineProperty(copy, "url", { value: response.url })
  return copy
}
