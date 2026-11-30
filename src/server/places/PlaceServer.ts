import {
  PLACE_CREDENTIAL,
  PLACES_PREFIX,
  PlaceError,
  idOfRow,
  type ListQuery,
  type Place,
  type PlaceChange,
  type PlaceContext,
  type PlaceErrorCause,
  type PlaceErrorKind,
  type PlaceLines,
  type PlaceRow
} from "spell/places/places.types"
import { SRV } from "spell/server"

import { pagesOfList } from "spell/places/pagesOf"

import { PlaceKeys } from "./PlaceKeys"
import { PlaceWatches } from "./PlaceWatches"
import { ServerPages } from "./ServerPages"
import { TAKEN_DOWN_STATUS } from "./takenDown"

/** The biggest request:  a big batch of changes. */
const BODY_LIMIT = 10 * 1024 * 1024

/** How many changes' ids it remembers, per place. */
const CHANGES_REMEMBERED = 1000

/** What each thing a place throws is answered with:  `RemotePlace` turns them back. */
const STATUS_OF_KIND: Record<PlaceErrorKind, number> = {
  refused: 422,
  "not found": 404,
  "out of date": 409,
  "no such place": 404,
  "over the ceiling": 413
}

/****************
 * ### `PlaceServer`
 * Any place over HTTP, on the kit's router:  the one small server side a place needs (epic `data` P5, J9, Q11).
 *
 * ```ts
 * new PlaceServer({ places: { recipes: new FolderPlace({ storage }) }, keys }).route(router, guard)
 * ```
 *
 * - Its browser half is `RemotePlace`.  Every request is a `POST` of JSON under `/api/places/<name>/`:
 *   `list`, `getMany`, `apply`, `call`, `changes`;  and `GET /api/places/<name>`, what the place can do.
 * - HOLDS KEYS, and never answers with one.  There's no route for them, and every answer, errors too, goes through
 *   `PlaceKeys.scrubbed()`:  a service that echoes its key sends it no further than here.
 * - STANDS BEHIND `Guard`, reads too:  a read can spend a key, and without it any web page could reach a local server holding some.
 *   - A device signed in (`SignInCheck`, `spell/server/signIn`, epic `atmosphere` P3) needs no run token:  so a page on a
 *     server with a sign-in check works from another device, once the server has a public address (epic `atmosphere` P8).
 * - A program's lines about a place come with each request (`lines`), and a place that takes them follows them (`Place.withLines()`):  no key among them.
 * - A refusal says why (`whyNot`), so `RemotePlace` can pass it on, per field and per owner.
 * - Answers:  refused 422, not found 404, out of date 409, too much 413;  anything else 500, which counts as no answer, so a change resends.
 *   - Refused as taken down (epic `atmosphere` P6):  451, `TAKEN_DOWN_STATUS`, still a refusal to `RemotePlace`.
 * - A change's `changeId` it has seen is made once:  it's answered with what it made.
 * - Asked to make changes one at a time (`apply` with `oneAtATime`, epic `data` J304):  a failure says how many came
 *   before it (`kept`), so the asker sends again only what it never tried.  A Python program's saves to a data folder.
 * - Each read stops as the asker hangs up.
 * - A list of a place that can't page (a sheet, a folder) is answered a page at a time (`ServerPages`, epic `data` P57):
 *   read whole once, its pages then asked as a page needs them, each with a `nextPage` that names that read.
 * - A place may be OPENED by its name, as it's first asked for, rather than listed (`open`):  a name then holds `/`s,
 *   an address, `/api/places/spaces/owen@spell/recipes/list` (the app's project data folders, epic `atmosphere` P1).
 * - Who's asking (`identityOf`) goes to the place as `PlaceContext.identity`:  what decides what they own.
 * - A place read DIRECT, apart from here (epic `atmosphere` P5):
 *   `POST /api/places/<name>/credential` hands who's asking a credential to read it (`credentialFor`), as a cookie,
 *   and answers where it's read, `{ readsAt }`.
 * - Who's asking, left out:  nobody in particular, and a place that cares refuses or trusts as it says.
 * - WATCHED from a page's live socket (`PlaceWatches`, epic `data` P60):  a place that tells by itself (a folder,
 *   a file) says so in its lists (`tells`), and a page then watches it rather than asking again on its timer;  each
 *   change is announced to the page (`watch()`), which asks what changed, as itself (`changes`).
 * - Node only.  Knows nothing of what a place is.
 ****************/
export class PlaceServer {
  /** Each place, by the name it's served under. */
  private readonly places: Readonly<Record<string, Place>>
  /** The keys it holds. */
  private readonly keys: PlaceKeys
  /** Where it listens. */
  private readonly prefix: string
  /** What each change's id made, by place:  oldest first. */
  private readonly changesMade = new Map<string, Map<string, PlaceRow | undefined>>()
  /** A failure of `apply` with `oneAtATime`:  how many of the changes asked came before it, kept. */
  private readonly keptBefore = new WeakMap<object, number>()
  /** Opens a place by its name, for one not in `places`. */
  private readonly open: PlaceServerProps["open"]
  /** Who's asking. */
  private readonly identityOf: PlaceServerProps["identityOf"]
  /** A credential to read a place direct. */
  private readonly credentialFor: PlaceServerProps["credentialFor"]
  /** Lists of a place that can't page, answered a page at a time. */
  private readonly pages = new ServerPages()
  /** Who's signed in on a request the router never saw:  a page's live socket's (`watch()`). */
  private readonly signIn: PlaceServerProps["signIn"]
  /** The guard it's routed behind:  whether pages watch here (`PlaceWatches.isListening()`). */
  private guard: SRV.Guard | undefined

  constructor({
    places = {},
    keys = new PlaceKeys(),
    prefix = PLACES_PREFIX,
    open,
    identityOf = (request) => request.person,
    credentialFor,
    signIn
  }: PlaceServerProps) {
    this.signIn = signIn
    this.places = places
    this.keys = keys
    this.prefix = prefix
    this.open = open
    this.identityOf = identityOf
    this.credentialFor = credentialFor
  }

  /** Add its routes to `router`, each behind `guard`:  this run's token, the server's own host and origin. */
  route(router: SRV.Router, guard: SRV.Guard): this {
    this.guard = guard
    PlaceWatches.served(guard, this)
    const body = SRV.parseBodies({ limit: BODY_LIMIT })
    const checks = [guard.hostCheck, guard.writeCheck, body]
    const answering =
      (answer: Answerer): SRV.Handler =>
      (request, reply) =>
        this.answering(request, reply, answer)
    // a place opened by its name may have an address for one:  `/`s and all
    const place = this.open ? ":place*" : ":place"
    router.get(
      `${this.prefix}/${place}`,
      ...checks,
      answering(({ place }) => ({ capabilities: place.describe() }))
    )
    router.post(
      `${this.prefix}/${place}/list`,
      ...checks,
      answering((ask) => this.list(ask))
    )
    router.post(
      `${this.prefix}/${place}/getMany`,
      ...checks,
      answering((ask) => this.getMany(ask))
    )
    router.post(
      `${this.prefix}/${place}/apply`,
      ...checks,
      answering((ask) => this.apply(ask))
    )
    router.post(
      `${this.prefix}/${place}/call`,
      ...checks,
      answering((ask) => this.call(ask))
    )
    router.post(
      `${this.prefix}/${place}/changes`,
      ...checks,
      answering((ask) => this.changes(ask))
    )
    if (this.credentialFor) {
      router.post(
        `${this.prefix}/${place}/${PLACE_CREDENTIAL}`,
        ...checks,
        answering((ask) => this.credential(ask))
      )
    }
    return this
  }

  ////////////////
  // ## Each request
  ////////////////

  /**
   * `POST list`:  `{ collection, query }` => a `ListAnswer`, and `versions`, each thing's version by id.
   * - One page at a time, for a place that can't page itself (`ServerPages`).
   */
  private async list({ place, placeName, body, context }: PlaceAsk): Promise<object> {
    const { collection, query = {} } = body as { collection?: string; query?: ListQuery }
    const named = this.collectionOrDie(collection)
    const answer =
      (await this.pages.answerFor({ place, placeName, collection: named, query, context })) ??
      (await place.list(named, query, context))
    // after the list:  a sheet says what it holds once its columns are read
    const { timesHeld } = place.describe()
    const tells = this.guard !== undefined && PlaceWatches.isListening(this.guard) && tellsByItself(place)
    return {
      ...answer,
      ...(timesHeld && { timesHeld }),
      ...(tells && { tells }),
      versions: this.versionsOf(place, collection!, answer.rows)
    }
  }

  /** `POST getMany`:  `{ collection, ids, select? }` => `{ rows, versions }`. */
  private async getMany({ place, body, context }: PlaceAsk): Promise<object> {
    const { collection, ids, select } = body as { collection?: string; ids?: string[]; select?: string[] }
    if (!Array.isArray(ids)) throw new SRV.HttpError(400, "send JSON { collection, ids }")
    const named = this.collectionOrDie(collection)
    const rows = place.getMany
      ? await place.getMany(named, ids, { ...context, ...(select && { select }) })
      : await this.rowsWithIds(place, named, ids, context)
    return { rows, versions: this.versionsOf(place, named, rows) }
  }

  /** `ids`' rows, looked for page by page in a place that can't look them up:  past its first page too (epic `data` I147). */
  private async rowsWithIds(
    place: Place,
    collection: string,
    ids: readonly string[],
    context: PlaceContext
  ): Promise<PlaceRow[]> {
    const left = new Set(ids)
    const rows: PlaceRow[] = []
    const { idOf } = place.describe()
    for await (const { rows: page } of pagesOfList(place, collection, {}, context)) {
      for (const row of page) if (left.delete(idOfRow(row, idOf) ?? "")) rows.push(row)
      if (!left.size) break
    }
    return rows
  }

  /**
   * `POST apply`:  `{ changes, oneAtATime? }` => an `ApplyAnswer`, and `versions`, by collection then id.
   * - A change whose id it's seen isn't made again.
   * - `oneAtATime`:  each change made alone, in order;  a failure is answered with how many came before it, `kept`.
   */
  private async apply({ place, placeName, body, context }: PlaceAsk): Promise<object> {
    const { changes, oneAtATime } = body as { changes?: PlaceChange[]; oneAtATime?: boolean }
    if (!Array.isArray(changes)) throw new SRV.HttpError(400, "send JSON { changes }")
    if (!place.apply) {
      throw new PlaceError(`PlaceServer:  "${placeName}" can't be written`, {
        cause: { kind: "refused", whyNot: "place" }
      })
    }
    const made = this.madeBy(placeName)
    const fresh = changes.filter(({ changeId }) => changeId === undefined || !made.has(changeId))
    const answer = !fresh.length
      ? { rows: [] }
      : oneAtATime
        ? await this.eachAlone(place, { changes, fresh, made }, context)
        : await place.apply(fresh, context)
    this.remember(made, place, fresh, answer.rows)
    const seenAgain = changes.flatMap((change) => (fresh.includes(change) ? [] : (made.get(change.changeId!) ?? [])))
    const rows = [...answer.rows, ...seenAgain]
    return { ...answer, rows, versions: this.versionsAfter(place, changes) }
  }

  /**
   * `fresh`, those of `changes` not made before, each made alone, in order:  what they made.
   * - Each is remembered as made by `apply()`, once all are;  those before a failure, here.
   * - throws what a change failed with, remembering what came before it as made (`keptBefore`)
   */
  private async eachAlone(
    place: Place,
    { changes, fresh, made }: EachAlone,
    context: PlaceContext
  ): Promise<{ rows: PlaceRow[] }> {
    const rows: PlaceRow[] = []
    for (const [index, change] of fresh.entries()) {
      try {
        rows.push(...(await place.apply!([change], context)).rows)
      } catch (error) {
        this.remember(made, place, fresh.slice(0, index), rows)
        if (error instanceof Object) this.keptBefore.set(error, changes.indexOf(change))
        throw error
      }
    }
    return { rows }
  }

  /** `POST call`:  `{ name, input }` => `{ result }`. */
  private async call({ place, placeName, body, context }: PlaceAsk): Promise<object> {
    const { name, input } = body as { name?: string; input?: unknown }
    if (!place.call || typeof name !== "string") {
      throw new PlaceError(`PlaceServer:  "${placeName}" has no operation "${name}"`, { cause: { kind: "not found" } })
    }
    return { result: await place.call(name, input, context) }
  }

  /** `POST changes`:  `{ collection, token }` => a `ChangesAnswer`. */
  private changes({ place, placeName, body, context }: PlaceAsk): Promise<object> {
    const { collection, token } = body as { collection?: string; token?: string }
    if (!place.changesSince) {
      throw new PlaceError(`PlaceServer:  "${placeName}" can't say what changed`, { cause: { kind: "not found" } })
    }
    if (typeof token !== "string") throw new SRV.HttpError(400, "send JSON { collection, token }")
    return place.changesSince(this.collectionOrDie(collection), token, context)
  }

  /**
   * `POST credential`:  a credential to read the place direct, as a cookie => `{ readsAt }`.
   * - throws what `credentialFor` throws:  a refusal for someone who may not read it
   */
  private async credential({ place, placeName, context, reply }: PlaceAsk): Promise<object> {
    const made = await this.credentialFor!({ place, placeName, identity: context.identity })
    if (!made) {
      throw new PlaceError(`PlaceServer:  "${placeName}" isn't read direct`, { cause: { kind: "not found" } })
    }
    reply.set("Set-Cookie", made.cookie)
    return { readsAt: made.readsAt }
  }

  ////////////////
  // ## Watching, for a page's live socket
  ////////////////

  /** Is `path` one of its places' addresses:  its prefix, then a name? */
  serves(path: string): boolean {
    return path.startsWith(`${this.prefix}/`) && path.length > this.prefix.length + 1
  }

  /** SIDE EFFECT:  who's signed in on `request`, a page's live socket's, is on it (`request.person`).  NEVER throws. */
  putPersonOn(request: SRV.Request): void {
    this.signIn?.putPersonOn(request)
  }

  /**
   * Watch `collection` of the place at `path` for a page (`PlaceWatches`):  `onChanged` each time it changes.
   * - Opened as whoever `request` is, a page's live socket's, and as its program's `lines` say, as its reads are.
   * - Returns what stops it;  `undefined` for a place that doesn't tell by itself (`tellsByItself()`).
   * - throws what opening the place throws:  `HttpError(404)` for no such place
   */
  async watch(
    {
      path,
      collection,
      request,
      lines
    }: { path: string; collection: string; request: SRV.Request; lines?: PlaceLines },
    onChanged: () => void
  ): Promise<(() => void) | undefined> {
    const placeName = decodeURIComponent(path.slice(this.prefix.length + 1))
    const place = this.placeForLines(await this.placeOrDie(placeName, this.identityOf?.(request)), { lines })
    if (!tellsByItself(place)) return undefined
    return place.watch!({ collection: this.collectionOrDie(collection) }, onChanged)
  }

  ////////////////
  // ## Answering
  ////////////////

  /**
   * Answer a request with what `answer` makes, its keys scrubbed:  what any failure comes to, too.
   * - NEVER throws.
   * - A real failure is logged here:  nothing but the scrubbed message goes on.
   */
  private async answering(request: SRV.Request, reply: SRV.Reply, answer: Answerer): Promise<void> {
    const stop = new AbortController()
    reply.raw.once("close", () => {
      if (!reply.raw.writableEnded) stop.abort(new DOMException("The asker hung up", "AbortError"))
    })
    let status = 200
    let answered: unknown
    try {
      const placeName = request.params.place ?? ""
      const identity = this.identityOf?.(request)
      answered = await answer({
        place: this.placeForLines(await this.placeOrDie(placeName, identity), request.body),
        placeName,
        body: request.body,
        reply,
        context: { signal: stop.signal, ...(identity !== undefined && { identity }) }
      })
    } catch (error) {
      status = PlaceServer.statusOf(error)
      const { kind, whyNot, needs } =
        error instanceof PlaceError ? (error.cause ?? {}) : ({} as Partial<PlaceErrorCause>)
      const kept = error instanceof Object ? this.keptBefore.get(error) : undefined
      answered = {
        error: (error as Error).message,
        ...(kind && { kind }),
        ...(whyNot && { whyNot }),
        ...(needs && { needs }),
        ...(kept !== undefined && { kept })
      }
      if (status >= 500 && !stop.signal.aborted) console.error(this.keys.scrubbed(`PlaceServer:  ${String(error)}`))
    }
    if (reply.raw.destroyed) return
    reply.status(status).noStore().type("application/json")
    reply.send(this.keys.scrubbed(JSON.stringify(answered ?? {})))
  }

  /** What to answer a failure with:  for another route that answers what a place throws (a space's export). */
  static statusOf(error: unknown): number {
    if (error instanceof PlaceError && error.cause?.whyNot === "taken down") return TAKEN_DOWN_STATUS
    if (error instanceof PlaceError && error.kind) return STATUS_OF_KIND[error.kind]
    return error instanceof SRV.HttpError ? error.status : 500
  }

  /** The place by this name, listed or opened.  - throws `HttpError(404)` */
  private async placeOrDie(name: string, identity: string | undefined): Promise<Place> {
    const place = Object.hasOwn(this.places, name) ? this.places[name] : await this.open?.(name, identity)
    if (!place) throw new SRV.HttpError(404, `no place is served as "${name}"`)
    return place
  }

  /** `place`, as the program asking describes it:  what its lines say go with each request.  - throws what `withLines()` throws */
  private placeForLines(place: Place, body: unknown): Place {
    const { lines } = (body ?? {}) as { lines?: PlaceLines }
    return (lines && place.withLines?.(lines)) ?? place
  }

  /** - throws `HttpError(400)` for a request that names no collection */
  private collectionOrDie(collection: unknown): string {
    if (typeof collection !== "string" || !collection) throw new SRV.HttpError(400, "a collection is required")
    return collection
  }

  /** Each of `rows`' version, by id, as `place` has just shown them. */
  private versionsOf(place: Place, collection: string, rows: readonly PlaceRow[]): Record<string, string> {
    const versions: Record<string, string> = {}
    for (const row of rows) {
      const id = idOfRow(row, place.describe().idOf)
      const version = id === undefined ? undefined : place.versionOf?.(collection, id)
      if (version !== undefined) versions[id!] = version
    }
    return versions
  }

  /** Each changed thing's version now:  by collection, then id. */
  private versionsAfter(place: Place, changes: readonly PlaceChange[]): Record<string, Record<string, string>> {
    const versions: Record<string, Record<string, string>> = {}
    for (const { collection, id } of changes) {
      const version = id === undefined ? undefined : place.versionOf?.(collection, id)
      if (version !== undefined) (versions[collection] ??= {})[id!] = version
    }
    return versions
  }

  /** What each change's id made, for this place. */
  private madeBy(placeName: string): Map<string, PlaceRow | undefined> {
    let made = this.changesMade.get(placeName)
    if (!made) this.changesMade.set(placeName, (made = new Map()))
    return made
  }

  /** Remember these changes as made, and how they came out:  only the last `CHANGES_REMEMBERED`. */
  private remember(
    made: Map<string, PlaceRow | undefined>,
    place: Place,
    changes: readonly PlaceChange[],
    rows: readonly PlaceRow[]
  ): void {
    const { idOf } = place.describe()
    for (const { changeId, id } of changes) {
      if (changeId === undefined) continue
      made.set(
        changeId,
        rows.find((row) => idOfRow(row, idOf) === id)
      )
    }
    for (const oldest of made.keys()) {
      if (made.size <= CHANGES_REMEMBERED) break
      made.delete(oldest)
    }
  }
}

/** Does `place` tell of its changes by itself, so a page can watch it rather than ask again:  a folder, a file. */
function tellsByItself(place: Place): boolean {
  const { live } = place.describe()
  return !!place.watch && (live === "push" || live === "notify")
}

/** What `PlaceServer.eachAlone()` makes:  a request's changes, those not made before, and what each id made. */
type EachAlone = {
  /** every change asked, in order */
  changes: readonly PlaceChange[]
  /** those of them not made before */
  fresh: readonly PlaceChange[]
  /** what each change's id made, for the place */
  made: Map<string, PlaceRow | undefined>
}

/** Constructor props of a `PlaceServer`. */
export type PlaceServerProps = {
  /**
   * Who's signed in on a request the router never saw:  a page's live socket's, for its watches (`watch()`,
   * `PlaceWatches`).  The server's `SignInCheck`.  Left out:  a watch's place is opened as nobody signed in.
   */
  signIn?: { putPersonOn(request: SRV.Request): void }
  /** Each place, by the name it's served under.  Left out:  none, but what `open` opens. */
  places?: Readonly<Record<string, Place>>
  /**
   * The place by this name, for one not in `places`:  made as it's first asked for, and kept by whoever makes it.
   * - `identity`:  who's asking (`identityOf`), for a name that means something different to each person.
   * - `undefined`:  no such place, 404.  Given, a name may hold `/`s.
   */
  open?: (name: string, identity: string | undefined) => Place | undefined | Promise<Place | undefined>
  /**
   * Who's asking, by the request:  `PlaceContext.identity`.
   * - Left out:  whoever's signed in on the device asking (`request.person`, the server's `SignInCheck`),
   *   else nobody in particular.
   */
  identityOf?: (request: SRV.Request) => string | undefined
  /** The keys it holds:  what's scrubbed from every answer. */
  keys?: PlaceKeys
  /** Where it listens;  default `/api/places`. */
  prefix?: string
  /**
   * A credential for `identity` to read `place` direct, apart from this server (epic `atmosphere` P5):
   * the cookie to set, and where it's read.
   * - `undefined`:  that place isn't read direct, 404.  Left out:  none is, and there's no `credential` route.
   * - throws `PlaceError` `"refused"` for someone who may not read it
   */
  credentialFor?: (ask: {
    place: Place
    placeName: string
    identity: string | undefined
  }) => Promise<PlaceCredentialMade | undefined>
}

/** A credential to read a place direct, as `PlaceServer` hands it out. */
export type PlaceCredentialMade = {
  /** The whole `Set-Cookie` value:  the credential, and the path only its read address has. */
  cookie: string
  /** Where the place is read direct:  `/api/reads/spaces/@family/cookbook`. */
  readsAt: string
}

/** One request, as its route's method sees it. */
type PlaceAsk = {
  /** The place named. */
  place: Place
  /** Its name. */
  placeName: string
  /** The JSON sent. */
  body: unknown
  /** The reply:  for a header an answer sets (a credential's cookie). */
  reply: SRV.Reply
  /** What goes to the place:  a signal that fires when the asker hangs up, and who's asking. */
  context: { signal: AbortSignal; identity?: string }
}

/** Makes one request's answer.  - throws what it can't answer */
type Answerer = (ask: PlaceAsk) => object | Promise<object>
