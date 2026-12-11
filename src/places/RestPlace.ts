import type { ApiMethod } from "spell/util/fetching"

import {
  ANY_FIELD,
  canDoAll,
  idOfRow,
  MovedVersions,
  PlaceError,
  ROW_ASKED_AS,
  ANTHROPIC_VERSION,
  MODEL_DEFAULTS,
  type AnswerShape,
  type ApplyAnswer,
  type FieldAbility,
  type ListAnswer,
  type ListHandled,
  type ListQuery,
  type PageKind,
  type Place,
  type PlaceCapabilities,
  type PlaceChange,
  type PlaceContext,
  type PlaceErrorKind,
  type PlaceEvent,
  type PlaceRow,
  type SelectingContext,
  type SortField,
  type WatchTarget,
  type WriteAnswer,
  type WriteKind,
  type WriteQuestion
} from "./places.types"
import { FieldNames, type NameStyle } from "./FieldNames"
import { DEFAULT_CEILING } from "./PlaceQuery"
import { CHANGES_AS_THEY_ARE, ChangeStream, eachMessageARow, type ChangeMapping, type StreamHow } from "./streamReaders"
import { jsonIn, valueAt, WebPlace, type WebPlaceProps } from "./WebPlace"
import { rowsIn } from "./wrappedRows"

/** The word for every operation, in a list of enabled ones:  `enabled operations are all`. */
const ALL_OPERATIONS = "all"

/** Reading, as an operation (epic `data` P49, Q61):  `enabled operations are read` is read only. */
const READ_OPERATION = "read"

/** Each kind of write, as the operation a list of enabled ones names it. */
const OPERATION_OF_WRITE: Readonly<Record<WriteKind, string>> = { insert: "add", update: "change", delete: "delete" }

/** What a refusal says can be done, by operation:  "look at jobs", "add new ones". */
const CAN_DO: Readonly<Record<string, (things: string) => string>> = {
  read: (things) => `look at ${things}`,
  add: () => "add new ones",
  change: () => "change them",
  delete: () => "delete them"
}

/** What a refusal says can't be done, by operation:  "Jobs can't be deleted here." */
const PAST_OF: Readonly<Record<string, string>> = {
  read: "looked at",
  add: "added",
  change: "changed",
  delete: "deleted"
}

/** How many rows it asks for at a time on a place that pages, when nobody says. */
const REST_PAGE_SIZE = 100

/** The most ids asked for in one request, by `manyAtOnceBy`:  an address with more grows past what servers take. */
const MOST_IDS_AT_ONCE = 100

/** The answers that mean "someone got there first", on a place with versions. */
const OUT_OF_DATE_STATUSES = new Set([409, 412, 428])

/**
 * What it can do, unless it's told otherwise:  a plain web server, read and written, and nothing else promised.
 * - `makesIds`:  a new thing goes with no id, and takes the one the server's answer names (epic `data` I62):
 *   a server that kept the id it was sent would keep the browser's made-up one, `todo-vrkwtpbx`.
 */
const REST_CAPABILITIES: PlaceCapabilities = {
  kind: "web server",
  idOf: "id",
  makesIds: true,
  filter: "none",
  sort: "none",
  select: "none",
  page: "none",
  write: ["insert", "update", "delete"],
  atomic: false,
  live: "poll",
  abort: "hard"
}

/** What each part of a query is called in the URL, unless a place says otherwise. */
const REST_PARAMS: RestParams = { sort: "sort", select: "fields", limit: "limit", offset: "offset", cursor: "cursor" }

/** A `<...>; rel="next"` in a `Link` header. */
const NEXT_LINK = /<([^>]+)>\s*;[^,]*\brel="?next"?/

/** A cursor that's a whole address, as a `Link` header gives. */
const IS_ADDRESS = /^(https?:)?\/\//

/**
 * A next page written as a path on the same server:  `/items?page=2`, `?page=2`.
 * - Needs its `?`, as a cursor starting with `/` is no address:  base64's can.
 */
const IS_PATH_WITH_QUERY = /^\/[^?]*\?|^\?/

/****************
 * ### `RestPlace`
 * A plain web server as a place:  a mapping of its paths and field names, and nothing else (epic `data` P4).
 *
 * ```ts
 * new RestPlace({
 *   url: "https://example.com/api",
 *   collections: { recipes: { path: "/meals{/id}", fields: { title: "name" }, rowsAt: "data" } },
 *   can: { filter: ["cuisine"], sort: "every field", page: "cursor" },
 *   versions: { field: "version" }
 * })
 * ```
 *
 * - What it does for itself is what `can` says, and every list says so (`handled`):  the engine does the rest.
 * - Reads:  `list()` a page;  `getMany()` one `GET` per id, or, given `manyAtOnceBy`, one `GET` of the list's
 *   address for many ids at once (`?ids=r-1,r-2`;  epic `data` P57).
 *   A list under one thing is read at its own address (`ListQuery.under`):  a post's comments, `/posts/1/comments`.
 * - Paging:  the place's way, unless a collection says its own (`RestCollection.paging`, epic `data` P56).
 * - A named operation's braces:  from what's sent, else from where the thing was read (`call()`).
 * - Writes:  `POST`, `PATCH` (or `PUT`, the whole record:  `update`), `DELETE`, one at a time, in order.
 *   Each carries its `changeId` in a header, and `keepalive` when the page is going away.
 * - With `versions`, an update says what it was made from, in `If-Match`:
 *   - a server that's moved on answers 409, 412 or 428:  `"out of date"`, and the engine merges per field (`PendingChanges`)
 *   - `versionOf()` knows each thing's version from what it last read or wrote
 *   - no version known yet (only `GET`s carry an `ETag`, and a list has none):  `"out of date"` without asking, so the
 *     engine reads the thing and merges, which finds the version
 * - With none, the last save wins the whole record:  `versionCheck` is off, and the compiler can warn of that.
 * - A key is named, never written:  `WebPlace`.
 * - Rows have OUR field names everywhere but on the wire.
 *   A server's field matches ours by its words (`FieldNames`):  `hair_color` is our `hairColor`, with nothing said.
 *   `fields` names only what differs, and `namesLike` how the server spells a name it hasn't sent yet.
 ****************/
export class RestPlace extends WebPlace implements Place {
  /** What it says it can do. */
  private readonly capabilities: PlaceCapabilities
  /** Each collection's mapping. */
  private readonly collections: Readonly<Record<string, RestCollection>>
  /** What's the same of every collection. */
  private readonly allCollections: RestCollection | undefined
  /** How it knows versions. */
  private readonly versions: RestVersions | undefined
  /** How it updates. */
  private readonly updateMethod: "PATCH" | "PUT"
  /** What each part of a query is called. */
  private readonly params: RestParams
  /** How every collection pages, unless it says its own way:  `pagingOf()`. */
  private readonly paging: Paging
  /** Each thing's version, as last read or written, by collection and id. */
  private readonly seenVersions = new Map<string, string>()
  /** Where each thing read under another was read, by collection and id:  `/jobs/6f1c/steps`, for `call()`'s braces. */
  private readonly readUnder = new Map<string, string>()
  /** Each named operation's address. */
  private readonly operations: Readonly<Record<string, string | RestOperation>>
  /** Each collection's enabled operations, by its line (`limitOperations()`):  a collection not here takes every one. */
  private readonly enabled = new Map<string, ReadonlySet<string>>()
  /** How the server spells a field's name, for one it hasn't sent yet. */
  private readonly namesLike: NameStyle | undefined
  /** The query parameter it searches with, and which of our fields it searches. */
  private readonly searches: RestSearch | undefined
  /** The orders it has a name of its own for, for every list. */
  private readonly sortOrders: readonly RestSortOrder[]
  /** How every list is asked which way round a sort goes:  `RestAsks.sortDirections`, a list's own winning. */
  private readonly sortDirections: RestAsks["sortDirections"]
  /** What every list calls a filter's field and value:  `RestAsks.filteredWith`, a list's own winning. */
  private readonly filteredWith: RestAsks["filteredWith"]
  /** Each collection's field names, made when it's first used. */
  private readonly fieldNames = new Map<string, FieldNames>()
  /** Fields a program named for a collection after it was made:  `addFields()`. */
  private readonly addedFields = new Map<string, Record<string, string>>()
  /** The question its list is asked many ids with:  `RestPlaceProps.manyAtOnceBy`. */
  private readonly manyAtOnceBy: string | undefined
  /** Where it tells of its changes as they happen:  `RestPlaceProps.announces`. */
  private readonly announces: RestAnnouncements | undefined
  /** Everyone watching what it tells. */
  private readonly watchers = new Set<{ target: WatchTarget; onEvent: (event: PlaceEvent) => void }>()
  /** Everyone told when its stream comes back. */
  private readonly backListeners = new Set<() => void>()
  /** Everyone told when its stream breaks. */
  private readonly awayListeners = new Set<() => void>()
  /** Stops hearing its stream, while anyone watches. */
  private stopHearing: (() => void) | undefined

  constructor({
    collections = {},
    allCollections,
    can,
    versions,
    update = "PATCH",
    params,
    pageSize,
    pageNumbers,
    sendsNoCount = false,
    pagesByLastId,
    operations,
    namesLike,
    searches,
    sortOrders = [],
    sortDirections,
    filteredWith,
    manyAtOnceBy,
    announces,
    ...rest
  }: RestPlaceProps) {
    super(rest)
    this.manyAtOnceBy = manyAtOnceBy
    this.announces = announces
    this.namesLike = namesLike
    this.searches = searches
    this.sortOrders = sortOrders
    this.sortDirections = sortDirections
    this.filteredWith = filteredWith
    this.operations = operations ?? {}
    this.collections = collections
    this.allCollections = allCollections
    this.versions = versions
    this.updateMethod = update
    this.params = { ...REST_PARAMS, ...params }
    this.paging = {
      page: can?.page ?? REST_CAPABILITIES.page,
      limit: this.params.limit,
      offset: this.params.offset,
      cursor: this.params.cursor,
      size: pageSize ?? REST_PAGE_SIZE,
      asksForSize: pageSize !== undefined,
      firstPageNumber: pageNumbers?.first,
      sendsNoCount,
      pagesByLastId
    }
    this.capabilities = {
      ...REST_CAPABILITIES,
      ...can,
      ...(versions && { versionCheck: true }),
      // which fields it decides as it's asked:  a field it doesn't search it leaves the engine, which reads again
      ...((searches || Object.values(collections).some((each) => each.searches)) && { search: "every field" as const }),
      ...(announces && { live: "push" as const })
    }
  }

  /** What it can do. */
  describe(): PlaceCapabilities {
    return this.capabilities
  }

  ////////////////
  // ## What it tells
  ////////////////

  /**
   * Tell `onEvent` of each change to `target` its stream tells (`RestPlaceProps.announces`), in our field names.
   * - With no stream:  nothing.
   * - One stream however many watch, closed once none does.
   * - Returns what stops it.
   */
  watch(target: WatchTarget, onEvent: (event: PlaceEvent) => void): () => void {
    const watcher = { target, onEvent }
    this.watchers.add(watcher)
    this.hearIfWatched()
    return () => {
      this.watchers.delete(watcher)
      this.hearIfWatched()
    }
  }

  /** Hear each time its stream comes back after a break.  Returns what stops it. */
  onBack(listener: () => void): () => void {
    this.backListeners.add(listener)
    return () => this.backListeners.delete(listener)
  }

  /** Hear each time its stream breaks, while anyone watches.  Returns what stops it. */
  onAway(listener: () => void): () => void {
    this.awayListeners.add(listener)
    return () => this.awayListeners.delete(listener)
  }

  /** Its stream is heard while anyone watches, and only then. */
  private hearIfWatched(): void {
    const { announces } = this
    if (!announces) return
    if (!this.watchers.size) {
      // forgotten first, so its closing isn't told as a break
      const stop = this.stopHearing
      this.stopHearing = undefined
      stop?.()
      return
    }
    if (this.stopHearing) return
    const mapping = announces.mapping ?? (announces.list ? eachMessageARow(announces.list) : CHANGES_AS_THEY_ARE)
    let hasOpened = false
    this.stopHearing = ChangeStream.listen({
      address: /^\w+:/.test(announces.at) ? announces.at : `${this.url}/${announces.at.replace(/^\//, "")}`,
      ...(announces.how && { how: announces.how }),
      ...(mapping.hello && { hello: mapping.hello }),
      ...(mapping.atOf && { atOf: mapping.atOf }),
      onMessage: (message) => mapping.eventsOf(message).forEach((event) => this.told(event)),
      onBack: () => {
        if (hasOpened) this.backListeners.forEach((listener) => listener())
        hasOpened = true
      },
      // a break while it's still heard, not its closing
      onAway: () => {
        if (this.stopHearing) this.awayListeners.forEach((listener) => listener())
      }
    })
  }

  /**
   * Its stream told `event`, in the server's names:  everyone watching that hears it, in ours.
   * - Its row carries the thing's id in the place's id field, whatever the stream calls it:
   *   Wikimedia's stream says `id` where its list says `rcid`.
   */
  private told({ collection, row, was, ...event }: PlaceEvent): void {
    const { idOf } = this.capabilities
    const ours = row && this.noted(collection, row)
    const told: PlaceEvent = {
      ...event,
      collection,
      ...(ours && { row: idOf === undefined || ours[idOf] !== undefined ? ours : { ...ours, [idOf]: event.id } }),
      ...(was && { was: this.namesOf(collection).fromServer(was) })
    }
    for (const { target, onEvent } of [...this.watchers]) {
      if (target.collection !== collection || (target.id !== undefined && target.id !== told.id)) continue
      onEvent(told)
    }
  }

  /** Which parts of `query` it would do itself, for `collection`:  what `list()` would say it `handled`. */
  takes(collection: string, query: ListQuery): ListHandled {
    const handled: ListHandled = {}
    this.paramsFor(collection, query, handled)
    return handled
  }

  /**
   * SIDE EFFECT:  `collection`'s fields are also named `fields`, ours to the server's:  a type's `stored as`, known once it's read.
   * - A spelling already read stays:  only one that's new joins.
   */
  addFields(collection: string, fields: Readonly<Record<string, string>>): void {
    if (!Object.keys(fields).length) return
    this.addedFields.set(collection, { ...this.addedFields.get(collection), ...fields })
    this.fieldNames.delete(collection)
  }

  /**
   * SIDE EFFECT:  `collection` takes only these operations (epic `data` P49):  a thing's `enabled operations are ...`,
   * or a collection's, the two together narrowing.
   * - `read`, `add`, `change`, `delete`, and a named operation's name (`complete`);  `all` is every one.
   * - None at all:  `all operations are disabled`, so not even reading.
   * - A collection never limited takes every operation.
   */
  limitOperations(collection: string, operations: readonly string[]): void {
    if (operations.includes(ALL_OPERATIONS)) return
    const was = this.enabled.get(collection)
    this.enabled.set(collection, new Set(was ? operations.filter((each) => was.has(each)) : operations))
  }

  /**
   * Would it take this write?  Not one its collection's enabled operations leave out (`limitOperations()`).
   * - `whyNot`:  `"place"`, as no one may.
   */
  canWrite({ collection, kind }: WriteQuestion): WriteAnswer {
    if (kind && !this.isEnabled(collection, OPERATION_OF_WRITE[kind])) return { canWrite: false, whyNot: "place" }
    return { canWrite: true }
  }

  /**
   * Send a named operation:  what the server answers.
   * - Its address's braces are filled from the thing sent (`Api.url()`):  `/jobs/{id}/complete` from its id, any
   *   other name from its field by that name, the server's (epic `data` P49, Q48).
   * - A brace nothing sent fills is filled from where the thing is (epic `data` P56):  its address, word by word, under
   *   the operation's.  So `/jobs/{job_id}/complete` takes the job's id, and a step read at `/jobs/6f1c/steps`
   *   fills `/jobs/{job_id}/steps/{step_id}/retry` with its job's and its own.
   * - Its own method, `POST` unless its description said another.
   * - A row of `collection` goes in the server's own names, as a write does.
   * - throws `TypeError` for an operation it wasn't told of;  `PlaceError` `"refused"` for one its collection's
   *   enabled operations leave out, and for an answer that means something
   */
  async call(name: string, input: unknown, context: SelectingContext, collection?: string): Promise<unknown> {
    const operation = this.operations[name]
    if (operation === undefined) {
      throw new TypeError(`RestPlace.call():  nobody says where "${name}" is;  name it in \`operations\``)
    }
    // every operation it lists is a write, or an action:  a change
    this.refuseIfReadOnly()
    if (collection) this.refuseUnlessEnabled(collection, name)
    const { at, method = "POST" } = typeof operation === "string" ? { at: operation } : operation
    const data = collection && input ? this.onTheWire(collection, input as PlaceRow) : input
    const id = isOneRow(input) ? input.id : undefined
    const sent = isOneRow(data) ? { ...data, ...(id !== undefined && { id }) } : {}
    const where = collection && id !== undefined ? this.addressOfThing(collection, `${id as string}`) : undefined
    const urlData = { ...(where && bracesFrom(at, where)), ...sent }
    const url = IS_ADDRESS.test(at) ? at : `${this.url}${at}`
    const response = await this.answerTo({ url, urlData: urlData as never, method, data: data as never }, context)
    return jsonIn(response)
  }

  /**
   * Ask the operation `name` with `input` once, and hear its answer as it comes (epic `data` P66):  a model's, word by
   * word.
   * - Its operation says the shape of its answer (`RestOperation.answersAsItComes`), and its method, `POST` unless it
   *   says another;  `input` goes as its body, as it is, and fills its braces.
   * - A question isn't a write:  a read-only place asks it too.
   * - throws `TypeError` for an operation it wasn't told of, or one whose answer doesn't come piece by piece;
   *   as `WebPlace.piecesAnswering()` for the rest
   */
  askAsItComes(name: string, input: unknown, context: PlaceContext): AsyncGenerator<string> {
    const operation = this.operations[name]
    const shape = typeof operation === "object" ? operation.answersAsItComes : undefined
    if (!shape) {
      const fix =
        operation === undefined ? "name it in `operations`" : "say the shape its answer comes in, `answersAsItComes`"
      throw new TypeError(`RestPlace.askAsItComes():  "${name}" isn't an answer that comes as it's made;  ${fix}`)
    }
    const { at, method = "POST" } = operation as RestOperation
    const url = IS_ADDRESS.test(at) ? at : `${this.url}${at}`
    const urlData = isOneRow(input) ? input : {}
    const data = modelQuestion(operation as RestOperation, shape, input)
    const headers = shape === "anthropic" ? { "anthropic-version": ANTHROPIC_VERSION } : undefined
    const request = { url, urlData: urlData as never, method, data: data as never, ...(headers && { headers }) }
    return this.piecesAnswering(request, shape, context)
  }

  /**
   * Where the thing `id` of `collection` is, under the place's address:  `/jobs/6f1c/steps/3`, read under its job;
   * `/jobs/6f1c`, at its collection's own.
   */
  private addressOfThing(collection: string, id: string): string {
    const under = this.readUnder.get(versionKey(collection, id))
    const list = under ?? (this.mappingOf(collection).path ?? `/${collection}{/id}`).replace(/\{\/?id\}$/, "")
    return `${list.replace(/\/+$/, "")}/${encodeURIComponent(id)}`
  }

  /** Does `collection` take `operation`? */
  private isEnabled(collection: string, operation: string): boolean {
    return this.enabled.get(collection)?.has(operation) ?? true
  }

  /**
   * - throws `PlaceError` `"refused"` on a place that takes no writes (`write: "none"`):  read only by its line, or
   *   its deployment's, production's unless it says otherwise (`SP.SpellProject.deploymentAsRun()`)
   */
  private refuseIfReadOnly(): void {
    if (this.capabilities.write !== "none") return
    throw new PlaceError(`${this.url} is read only:  nothing can be changed there`, {
      cause: { kind: "refused", whyNot: "place" }
    })
  }

  /**
   * - throws `PlaceError` `"refused"` when `collection` doesn't take `operation`, saying what can be done instead,
   *   in short lines for people:  "Jobs can't be deleted here.\nHere you can look at jobs, add new ones and change them."
   */
  private refuseUnlessEnabled(collection: string, operation: string): void {
    if (this.isEnabled(collection, operation)) return
    const things = wordsOf(collection)
    const enabled = [...(this.enabled.get(collection) ?? [])]
    const can = enabled.map((each) => CAN_DO[each]?.(things) ?? `${wordsOf(each)} them`)
    const what = PAST_OF[operation]
    const refused = what
      ? `${capitalized(things)} can't be ${what} here.`
      : `"${capitalized(wordsOf(operation))}" isn't allowed for ${things} here.`
    const message = can.length
      ? `${refused}\nHere you can ${listed(can)}.\nTo do more, ask whoever looks after this data.`
      : `Nothing can be done with ${things} here:  even looking at them is turned off.`
    throw new PlaceError(message, { cause: { kind: "refused", whyNot: "place" } })
  }

  ////////////////
  // ## Reading
  ////////////////

  /**
   * One page of `collection`, doing what `can` says, and saying what it did.
   * - throws `PlaceError` for an answer that means something;  `TypeError` for an answer that isn't a list
   */
  async list(collection: string, query: ListQuery, context: PlaceContext): Promise<ListAnswer> {
    this.refuseUnlessEnabled(collection, READ_OPERATION)
    const paging = this.pagingOf(collection)
    const { isOne: isOneHere } = this.mappingOf(collection)
    // ONE thing under a thing isn't a list either:  its read sends no paging:  a revision's file
    const isOne = isOneHere || (query.under !== undefined && query.oneThing === true)
    const { page, at, size } = isOne ? { page: "none" as const, at: undefined, size: 1 } : this.pageOf(query, paging)
    const handled: ListHandled = {}
    // a next page's whole address carries the query its first page was asked with:  what that one did, this one did
    const asked = this.paramsFor(collection, query, handled)
    // a last row's id may look like an address, and still isn't where the next page is
    const nextAddress = page === "cursor" && !paging.pagesByLastId && at && IS_ADDRESS.test(at) ? at : undefined
    const data = nextAddress ? {} : asked
    if (page === "offset") {
      if (!paging.sendsNoCount) data[paging.limit] = size
      data[paging.offset] = Number(at ?? paging.firstPageNumber ?? 0)
    }
    if (page === "cursor") {
      // its next link says the rest, the size asked for included:  PokéAPI's `?offset=2000&limit=2000`
      if (paging.pagesByLastId) {
        if (!paging.sendsNoCount) data[paging.limit] = size
      } else if (query.page?.size !== undefined) data[paging.limit] = size
      else if (paging.asksForSize && !at) data[paging.limit] = paging.size
      if (at && !nextAddress) data[paging.cursor] = at
    }
    const url = nextAddress ?? (query.under ? this.addressUnder(query.under) : this.listAddress(collection, handled))
    const response = await this.answerTo({ url, urlData: {}, data }, context)
    // a json document's, read no further than its `, up to 1 MB`
    const body = await jsonIn(response, query.mostBytes)
    const { rowsAt, nextAt, askedBy } = this.mappingOf(collection)
    const held = valueAt(body, rowsAt)
    // nothing at all where its rows would be is no rows:  the Met's `objectIDs: null`, when a search finds nothing;
    // asked for by a query, it may answer with one thing, not a list:  Open-Meteo's forecast for one place;
    // a search at its own address answers its own way:  GitHub's `{ total_count, items: [...] }`;
    // so does a list under a thing:  Open Library's `{ links, size, entries: [...] }` (epic `data` T114);
    // and a search beside lists, its rows not where theirs are:  FastAPI's `{ results, total_count }` (epic `data` I140);
    // or a plain list beside lists whose rows are wrapped:  FastAPI's steps under a job (epic `data` P56);
    // ONE thing under a thing is that list's one row:
    // a system's snapshot, its own lists inside it, found at its owner or said by the read (epic `from-console` I4)
    const rows =
      held === null
        ? []
        : (askedBy || isOne || (query.under && this.isFoundAtItsOwner(collection))) && isOneRow(held)
          ? [held]
          : !Array.isArray(held) &&
              (query.under ||
                this.isSearchAddress(collection, url) ||
                (held === undefined && rowsAt !== undefined) ||
                // a list whose rows are wrapped, as no other's are:  `{ sources: [...], next_offset: 20 }`
                (rowsAt === undefined && held === body))
            ? (rowsIn(body)?.rows ?? (query.under && isOneRow(held) ? [held] : held))
            : held
    if (!Array.isArray(rows)) {
      throw new TypeError(
        `RestPlace.list():  "${collection}" didn't answer with a list${rowsAt ? ` at "${rowsAt}"` : ""};  say where it is with \`rowsAt\``
      )
    }
    // told no count, it gives what it gives:  a read asking for fewer takes the first of them;
    // and what's more than this place keeps at once (the Met Museum's every id) is cut, saying so (epic `data` T123)
    const { rows: mostRows } = { ...DEFAULT_CEILING, ...this.capabilities.ceiling }
    const wanted = paging.sendsNoCount && query.page?.size !== undefined ? rows.slice(0, query.page.size) : rows
    const kept = wanted.length > mostRows ? wanted.slice(0, mostRows) : wanted
    const sizeIsKnown = paging.asksForSize || query.page?.size !== undefined
    const nextPage = isOne
      ? undefined
      : this.nextPageOf({
          paging,
          page,
          at,
          size,
          sizeIsKnown,
          count: kept.length,
          body,
          nextAt,
          response,
          collection,
          lastRow: kept.at(-1)
        })
    // what it was asked for, sent as the query, each row holds
    const askedValues = handled.filter ? askedValuesIn(askedBy, query.filter) : undefined
    const read = (kept as unknown[]).map((row) =>
      withAsked(this.noted(collection, this.rowOf(collection, row), undefined, query.asSent), askedValues)
    )
    if (query.under) this.noteReadUnder(collection, query.under, read)
    const total = isOne
      ? undefined
      : totalIn(body, response, {
          rowsAt,
          rows: rows.length,
          // told no count, a page is as long as the server makes it:  this first one, full
          size: paging.sendsNoCount ? rows.length : size,
          isFirst: !at,
          nextPage,
          lastPageOf: page === "offset" && !paging.pagesByLastId ? pageAt(paging) : undefined
        })
    // its next page is a row's place:  so is any other row's
    const startsAtAnyRow =
      !isOne &&
      page === "offset" &&
      paging.firstPageNumber === undefined &&
      !paging.pagesByLastId &&
      !paging.sendsNoCount
    return {
      rows: read,
      ...(nextPage !== undefined && { nextPage }),
      ...total,
      ...(startsAtAnyRow && { startsAtAnyRow: true as const }),
      ...(kept.length < wanted.length && {
        notes: [
          `"${collection}" answered ${wanted.length} rows, and only the first ${mostRows} are kept:  ask for less, or raise its \`ceiling\``
        ]
      }),
      handled
    }
  }

  /**
   * The rows of `collection` with these ids.  An id it doesn't hold is left out.
   * - One request each, at each thing's own address;
   *   or, given `manyAtOnceBy`, several ids in one request of its list (`manyAtOnce()`).
   * - throws `PlaceError` for an answer that means something, but "not found"
   */
  async getMany(collection: string, ids: readonly string[], context: SelectingContext): Promise<PlaceRow[]> {
    this.refuseUnlessEnabled(collection, READ_OPERATION)
    const { isOne } = this.mappingOf(collection)
    if (this.manyAtOnceBy !== undefined && ids.length > 1 && !isOne) return this.manyAtOnce(collection, ids, context)
    const rows = await Promise.all(ids.map((id) => this.rowOrNothing(collection, id, context)))
    // each at its own address, by the id asked:  its own id may say otherwise (`ROW_ASKED_AS`)
    rows.forEach((row, at) => row && ROW_ASKED_AS.set(row, ids[at]!))
    return rows.filter((row) => !!row)
  }

  /**
   * The rows of `collection` with these ids, asked of its list with the ids joined by commas:
   * `/recipes?ids=r-1,r-2,r-3` (`manyAtOnceBy`, epic `data` P57).
   * - At most a page of ids a request, and never more than `MOST_IDS_AT_ONCE`:  40 ids are one request, 250 are three.
   * - Its rows are read as a list's are:  where its rows are, its field names, its versions noted.
   * - Only the ids asked for are kept, so a server that ignores the question costs a page, never a wrong row.
   * - The fields wanted are asked for too, on a place that names them (`context.select`).
   */
  private async manyAtOnce(collection: string, ids: readonly string[], context: SelectingContext): Promise<PlaceRow[]> {
    const paging = this.pagingOf(collection)
    const most = Math.min(paging.most ?? paging.size, MOST_IDS_AT_ONCE)
    const asked = this.paramsFor(collection, context.select ? { select: context.select } : {}, {})
    const groups: string[][] = []
    for (let start = 0; start < ids.length; start += most) groups.push(ids.slice(start, start + most))
    const wanted = new Set(ids)
    const { idOf } = this.capabilities
    const answers = await Promise.all(
      groups.map(async (group) => {
        const data = { ...asked, [this.manyAtOnceBy!]: group.join(",") }
        // a server that pages by its count gives its own page size unless it's told:  a whole group's worth
        if (paging.page === "offset" && !paging.sendsNoCount) data[paging.limit] = group.length
        const response = await this.answerTo({ url: this.pathOf(collection), urlData: {}, data }, context)
        const rows = rowsOfAnswer(await jsonIn(response), this.mappingOf(collection).rowsAt)
        return rows.map((row) => this.noted(collection, this.rowOf(collection, row)))
      })
    )
    return answers.flat().filter((row) => {
      const id = idOfRow(row, idOf)
      return id !== undefined && wanted.has(id)
    })
  }

  /** The version of this thing as it last read or wrote it. */
  versionOf(collection: string, id: string): string | undefined {
    return this.seenVersions.get(versionKey(collection, id))
  }

  ////////////////
  // ## Writing
  ////////////////

  /**
   * Make these changes, one at a time, in order.
   * - A version a change in this same batch just moved on from follows it:  one edit to two fields is one conflict at most.
   * - throws `PlaceError`:  refused, not found or out of date;  anything else for no answer.
   *   What came before it in the batch stays made;  the engine sends each alone, with the same ids.
   */
  async apply(changes: readonly PlaceChange[], context: PlaceContext): Promise<ApplyAnswer> {
    const rows: PlaceRow[] = []
    const moved = new MovedVersions()
    for (const change of changes) {
      const version = moved.versionFor(change)
      const row = await this.makeChange({ ...change, ...(version !== undefined && { version }) }, context)
      if (row) rows.push(row)
      if (change.id !== undefined) moved.note(change, version, this.versionOf(change.collection, change.id))
    }
    return { rows }
  }

  /** Answers of 409, 412 and 428 mean someone got there first, on a place with versions. */
  protected errorKindFor(status: number): PlaceErrorKind {
    if (this.versions && OUT_OF_DATE_STATUSES.has(status)) return "out of date"
    return super.errorKindFor(status)
  }

  /** Make one change:  its row, as the server now keeps it, if it said. */
  private async makeChange(change: PlaceChange, context: PlaceContext): Promise<PlaceRow | undefined> {
    const { kind, collection, id, changeId } = change
    this.refuseIfReadOnly()
    this.refuseUnlessEnabled(collection, OPERATION_OF_WRITE[kind])
    if (kind === "delete") {
      await this.answerTo({ ...this.thingAddress(collection, id!), method: "DELETE" }, context, changeId)
      this.seenVersions.delete(versionKey(collection, id!))
      return undefined
    }
    const response = await (kind === "insert" ? this.insert(change, context) : this.update(change, context))
    const row = (await jsonIn(response)) as PlaceRow | undefined
    const answered = valueAt(row, this.mappingOf(collection).rowAt) as PlaceRow | undefined
    return answered && typeof answered === "object"
      ? this.noted(collection, answered, response)
      : this.noteVersionOnly(collection, id, response)
  }

  /** `POST` a new thing. */
  private insert({ collection, fields = {}, changeId }: PlaceChange, context: PlaceContext): Promise<Response> {
    const url = this.pathOf(collection)
    return this.answerTo(
      { url, urlData: {}, method: "POST", data: this.onTheWire(collection, fields) },
      context,
      changeId
    )
  }

  /** `PATCH` the fields, or `PUT` the whole record as it stands now.  - throws `PlaceError` `"out of date"`:  see the class */
  private async update(
    { collection, id, fields = {}, version, changeId }: PlaceChange,
    context: PlaceContext
  ): Promise<Response> {
    if (this.versions && version === undefined) {
      throw new PlaceError(`RestPlace.apply():  no version known yet for "${id}" in "${collection}";  read it first`, {
        cause: { kind: "out of date" }
      })
    }
    const wire = this.onTheWire(collection, fields)
    const isWhole = this.updateMethod === "PUT"
    const data = isWhole ? { ...(await this.wholeRowOnTheWire(collection, id!, context)), ...wire } : wire
    const headers = this.versions && version !== undefined ? { "If-Match": version } : undefined
    return this.answerTo(
      { ...this.thingAddress(collection, id!), method: this.updateMethod, data, ...(headers && { headers }) },
      context,
      changeId
    )
  }

  /** The record as the server keeps it now, for a `PUT`.  Its version field is the server's to set. */
  private async wholeRowOnTheWire(collection: string, id: string, context: PlaceContext): Promise<PlaceRow> {
    const response = await this.answerTo(this.thingAddress(collection, id), context)
    const whole = valueAt(await jsonIn(response), this.mappingOf(collection).rowAt) as PlaceRow
    const field = this.versions && "field" in this.versions ? this.wireName(collection, this.versions.field) : undefined
    if (field === undefined) return whole
    const { [field]: _version, ...rest } = whole
    return rest
  }

  ////////////////
  // ## The mapping
  ////////////////

  /** The row of `collection` with this id;  `undefined` if there's none. */
  private async rowOrNothing(collection: string, id: string, context: PlaceContext): Promise<PlaceRow | undefined> {
    try {
      const response = await this.answerTo(this.thingAddress(collection, id), context)
      const row = this.noted(
        collection,
        valueAt(await jsonIn(response), this.mappingOf(collection).rowAt) as PlaceRow,
        response
      )
      // a server whose lists name each row by its address, and whose rows don't name themselves (PokéAPI's):
      // the id it was asked for is its id, so it's the same thing its list gave
      const { idOf } = this.capabilities
      if (idOf !== undefined && idOfRow(row, idOf) === undefined) row[idOf] = id
      return row
    } catch (error) {
      if (error instanceof PlaceError && error.kind === "not found") return undefined
      throw error
    }
  }

  /**
   * The filter, search, sort and selection of `query` that it can do, as URL params.  Notes what it did in `handled`.
   * - Each by what `collection` takes, said under its own line (`RestCollection.asks`), else by what the place takes.
   * - A filter goes in parts:  each field it takes is sent, and `handled.filter` only when that's all of them.
   *   The engine checks the rest over what comes back:  the server's narrowed it.
   * - A sort it has a name for goes as that name (`RestSortOrder`):  `?order_by=recency`, newest first only;
   *   the other way round, the engine sorts by its field (`sortFieldsOf()`).
   */
  private paramsFor(collection: string, query: ListQuery, handled: ListHandled): Record<string, unknown> {
    const { filter = {}, search = {}, sort = [], select } = query
    const { select: canSelect, idOf } = this.capabilities
    const { filter: canFilter, sort: canSort, sortParam, sortOrders, sortDirections } = this.asksOf(collection)
    const filteredWith = this.mappingOf(collection).asks?.filteredWith ?? this.filteredWith
    const data: Record<string, unknown> = {}
    const filtering = Object.keys(filter)
    const { askedBy } = this.mappingOf(collection)
    // what it's asked for by goes as the query:
    // the server's answer is the one for those values, whatever it says it holds
    if (filteredWith && filtering.length && !isAskedBy(askedBy, filtering)) {
      // a field and its value, two questions:  one field at a time, the rest the engine's
      const taken = filtering.find((field) => canDoAll(canFilter, [field]))
      if (taken !== undefined) {
        const [sent] = Object.entries(this.onTheWire(collection, pickedFrom(filter, [taken])))
        if (sent) {
          data[filteredWith.field] = sent[0]
          data[filteredWith.value] = sent[1]
        }
        if (filtering.length === 1) handled.filter = true
      }
    } else if (filtering.length && (canDoAll(canFilter, filtering) || isAskedBy(askedBy, filtering))) {
      Object.assign(data, this.onTheWire(collection, filter))
      handled.filter = true
    } else if (filtering.length) {
      const taken = filtering.filter((field) => canDoAll(canFilter, [field]))
      if (taken.length) Object.assign(data, this.onTheWire(collection, pickedFrom(filter, taken)))
    }
    // one parameter, so one field's text:  two at once stay the engine's
    const searching = Object.values(search)
    const searches = this.searchesOf(collection)
    if (searches && searching.length === 1 && isSearched(searches, Object.keys(search)[0]!)) {
      data[searches.param] = searching[0]
      handled.search = true
    }
    const named = sort.length === 1 ? namedSortFor(sortOrders, sort[0]!) : undefined
    // a sort it has a name for, asked the other way round:  by its field, if it sorts by that
    const fields = this.sortFieldsOf(collection, sort)
    if (named) {
      data[sortParam] = named.as
      handled.sort = true
    } else if (
      sort.length &&
      canDoAll(
        canSort,
        fields.map(({ field }) => field)
      )
    ) {
      // which way round in a question of its own:  only when it has a value for it, and every field goes that way
      const way = sortDirections && wayAskedFor(sortDirections, fields)
      if (!sortDirections) {
        const order = fields.map(
          ({ field, descending }) => `${descending ? "-" : ""}${this.wireName(collection, field)}`
        )
        data[sortParam] = order.join(",")
        handled.sort = true
      } else if (way !== undefined) {
        data[sortParam] = fields.map(({ field }) => this.wireName(collection, field)).join(",")
        data[sortDirections.param] = way
        handled.sort = true
      }
    }
    if (select && canDoAll(canSelect, select)) {
      const versionField = this.versions && "field" in this.versions ? this.versions.field : undefined
      const wanted = new Set([
        ...select,
        ...(idOf === undefined ? [] : [idOf]),
        ...(versionField ? [versionField] : [])
      ])
      data[this.params.select] = [...wanted].map((field) => this.wireName(collection, field)).join(",")
      handled.select = true
    }
    return data
  }

  /**
   * What `collection` takes, filtering and sorting:  its own lines' (`RestCollection.asks`), else the place's.
   * - Its own sort's question name, else the place's;  the orders it names, its own and then the place's.
   */
  private asksOf(collection: string): {
    filter: FieldAbility
    sort: FieldAbility
    sortParam: string
    sortOrders: readonly RestSortOrder[]
    sortDirections: RestAsks["sortDirections"]
  } {
    const { asks } = this.mappingOf(collection)
    return {
      filter: asks?.filter ?? this.capabilities.filter,
      sort: asks?.sort ?? this.capabilities.sort,
      sortParam: asks?.sortedWith ?? this.params.sort,
      sortOrders: [...(asks?.sortOrders ?? []), ...this.sortOrders],
      sortDirections: asks?.sortDirections ?? this.sortDirections
    }
  }

  /**
   * The fields `sort` is in order of, as `collection`'s rows hold them:  a sort it has a name for is its field
   * (`RestSortOrder.field`);  a name wins over a field of the same name.
   */
  sortFieldsOf(collection: string, sort: readonly SortField[]): SortField[] {
    const { sortOrders } = this.asksOf(collection)
    return sort.map((each) => {
      const named = sortOrders.find(({ name }) => name !== undefined && name === each.field)
      return named ? { ...each, field: named.field } : each
    })
  }

  /** Where a list of `collection` is asked for:  a search's own address, when it searched and has one (`RestSearch.at`). */
  private listAddress(collection: string, handled: ListHandled): string {
    const at = handled.search ? this.searchesOf(collection)?.at : undefined
    return at === undefined ? this.pathOf(collection) : `${this.url}${at}`
  }

  /**
   * Is `url` a page of `collection`'s search, at its own address:  the first, or a later one its `Link` header named?
   * - By its path alone, on both sides:  the search's own address may ask something of its own, `/v1.1/search?hasImages=true`.
   */
  private isSearchAddress(collection: string, url: string): boolean {
    const at = this.searchesOf(collection)?.at
    return at !== undefined && url.split("?")[0] === `${this.url}${at}`.split("?")[0]
  }

  /** How `collection` searches:  its own search (`RestCollection.searches`), else the place's. */
  private searchesOf(collection: string): RestSearch | undefined {
    return this.collections[collection]?.searches ?? this.searches
  }

  /**
   * A list's row as a row:  a plain id is a row holding only its id (epic `data` P34),
   * as the Met Museum lists `"objectIDs": [436524, ...]`,
   * each read whole from its own address (`its lists give only each one's "objectID"`).
   */
  private rowOf(collection: string, row: unknown): PlaceRow {
    if (typeof row !== "string" && typeof row !== "number") return row as PlaceRow
    const idOf = this.capabilities.idOf ?? REST_CAPABILITIES.idOf!
    return { [this.wireName(collection, idOf)]: row }
  }

  /** How to page this query, `paging`'s way. */
  private pageOf({ page }: ListQuery, paging: Paging): { page: PageKind; at: string | undefined; size: number } {
    // never more than a list's own most, whatever a read asks:  a server refuses more (`422`)
    return { page: paging.page, at: page?.at, size: Math.min(page?.size ?? paging.size, paging.most ?? Infinity) }
  }

  /**
   * How `collection` pages:  its own way, when it says one (`RestCollection.paging`, epic `data` P56), else the place's.
   * - Its own kind of paging is whole:  the names it asks with are its own, or the usual `limit`, `offset` and `cursor`.
   * - Only how many it gives:  the place's way, that many at a time.
   * - How many it gives is the most it's ever asked for (`Paging.most`):  `it gives up to 10 at a time`.
   */
  private pagingOf(collection: string): Paging {
    const own = this.mappingOf(collection).paging
    if (!own) return this.paging
    const size = own.pageSize === undefined ? {} : { size: own.pageSize, asksForSize: true, most: own.pageSize }
    if (own.page === undefined)
      return { ...this.paging, ...size, ...(own.params?.limit && { limit: own.params.limit }) }
    return {
      page: own.page,
      limit: own.params?.limit ?? REST_PARAMS.limit,
      offset: own.params?.offset ?? REST_PARAMS.offset,
      cursor: own.params?.cursor ?? REST_PARAMS.cursor,
      size: this.paging.size,
      asksForSize: this.paging.asksForSize,
      ...size,
      firstPageNumber: own.pageNumbers?.first,
      sendsNoCount: own.sendsNoCount ?? false,
      pagesByLastId: own.pagesByLastId
    }
  }

  /** SIDE EFFECT:  each of `rows` remembers where it was read, `under`, for a named operation's braces (`call()`). */
  private noteReadUnder(collection: string, under: string, rows: readonly PlaceRow[]): void {
    const at = IS_ADDRESS.test(under) ? under.slice(this.url.length) : under
    for (const row of rows) {
      const id = idOfRow(row, this.capabilities.idOf)
      if (id !== undefined) this.readUnder.set(versionKey(collection, id), at.split("?")[0]!)
    }
  }

  /**
   * What to ask for next.
   * - By offset:  a full page means there may be more.
   *   - Counting pages:  the next number.
   *   - Told no count and not told its size:  only an empty page says that was the last, and it goes on by what it got.
   * - By the last row's id:  `nextByLastId()`.
   * - By cursor:  what the answer says at `nextAt`, else its `Link` header.
   * - throws `TypeError` for a page that goes on from a last row with no id
   */
  private nextPageOf(ask: NextPageAsk): string | undefined {
    const { paging, page, at, size, sizeIsKnown, count, body, nextAt, response } = ask
    if (paging.pagesByLastId) return this.nextByLastId(ask, paging.pagesByLastId.moreAt)
    if (page === "offset") {
      const isFull = paging.sendsNoCount ? (sizeIsKnown ? count >= size : count > 0) : count === size
      if (!isFull) return undefined
      if (paging.firstPageNumber !== undefined) return String(Number(at ?? paging.firstPageNumber) + 1)
      return String(Number(at ?? 0) + (paging.sendsNoCount ? count : size))
    }
    if (page !== "cursor") return undefined
    const named = valueAt(body, nextAt)
    if (nextAt !== undefined)
      return named === null || named === undefined || named === ""
        ? undefined
        : this.wholeAddressOf(`${named as string}`, response)
    const link = NEXT_LINK.exec(response.headers.get("Link") ?? "")?.[1]
    return link === undefined ? undefined : this.wholeAddressOf(link, response)
  }

  /**
   * The id of this page's last row, when there's more after it.
   * - An empty page was the last, whatever it says.
   * - What the answer says at `moreAt` decides;  nothing there, or nothing told to look at:
   *   with its size known, a short page was the last;  not known, only an empty one.
   * - throws `TypeError` for a last row with no id, which would silently end the read
   */
  private nextByLastId(
    { size, sizeIsKnown, count, body, collection, lastRow }: NextPageAsk,
    moreAt: string | undefined
  ): string | undefined {
    if (count === 0) return undefined
    const more = moreAt === undefined ? undefined : valueAt(body, moreAt)
    const hasMore = more === undefined || more === null ? !sizeIsKnown || count >= size : !!more
    if (!hasMore) return undefined
    const idField = this.wireName(collection, this.capabilities.idOf ?? REST_CAPABILITIES.idOf!)
    const id = isOneRow(lastRow) ? lastRow[idField] : lastRow
    if (id === undefined || id === null || id === "") {
      throw new TypeError(
        `RestPlace.list():  the last row of "${collection}" has no "${idField}", so its next page can't be asked for;  say which field is its id`
      )
    }
    return `${id as string | number}`
  }

  /** A next page written as a path on this server, as a whole address;  anything else as it is. */
  private wholeAddressOf(next: string, response: Response): string {
    const base = response.url || this.url
    return IS_PATH_WITH_QUERY.test(next) && URL.canParse(next, base) ? new URL(next, base).href : next
  }

  /** `collection`'s mapping:  what it says, over what's said of every collection;  all defaults if neither says. */
  private mappingOf(collection: string): RestCollection {
    const own = this.collections[collection]
    const added = this.addedFields.get(collection)
    const fields = { ...this.allCollections?.fields, ...own?.fields, ...added }
    return { ...this.allCollections, ...own, fields }
  }

  /** Where the thing with this id is:  an id that's a whole address is where it is, as on a server whose rows name themselves. */
  private thingAddress(collection: string, id: string): { url: string; urlData: { id?: string } } {
    if (IS_ADDRESS.test(id)) return { url: id, urlData: {} }
    const { onePath } = this.mappingOf(collection)
    return { url: onePath === undefined ? this.pathOf(collection) : `${this.url}${onePath}`, urlData: { id } }
  }

  /** Where a list under one thing is:  a path under its address, or a whole address (`ListQuery.under`). */
  private addressUnder(under: string): string {
    return IS_ADDRESS.test(under) ? under : `${this.url}${under}`
  }

  /**
   * Is each of `collection`'s things found at an address holding its owner's id, with no list of its own:
   * `snapshots are found at "/instances/{id}/snapshot"`?
   * Then what's under a thing there is one of them.
   */
  private isFoundAtItsOwner(collection: string): boolean {
    return HOLDS_AN_ID.test(this.mappingOf(collection).path ?? "")
  }

  /** `collection`'s address template. */
  private pathOf(collection: string): string {
    return `${this.url}${this.mappingOf(collection).path ?? `/${collection}{/id}`}`
  }

  /** `row`'s fields, named as the server names them. */
  private onTheWire(collection: string, row: PlaceRow): PlaceRow {
    return this.namesOf(collection).toServer(row)
  }

  /** What the server calls this field. */
  private wireName(collection: string, field: string): string {
    return this.namesOf(collection).serverName(field)
  }

  /** `collection`'s field names:  what's named, and what it's read. */
  private namesOf(collection: string): FieldNames {
    let names = this.fieldNames.get(collection)
    if (!names) {
      names = new FieldNames(this.mappingOf(collection).fields, this.namesLike)
      this.fieldNames.set(collection, names)
    }
    return names
  }

  /**
   * `row` from the server, named our way, its version noted.  `response`:  where an `ETag` may be.
   * - `asSent`:  each field no program named keeps the server's name (`ListQuery.asSent`).
   */
  private noted(collection: string, wireRow: PlaceRow, response?: Response, asSent = false): PlaceRow {
    const names = this.namesOf(collection).fromServer(wireRow, asSent)
    const row = withPictures(names, this.mappingOf(collection).pictures)
    const id = idOfRow(row, this.capabilities.idOf)
    if (id !== undefined) this.noteVersion(collection, id, row, response)
    return row
  }

  /** A write answered with no row:  only its version can be noted. */
  private noteVersionOnly(collection: string, id: string | undefined, response: Response): undefined {
    if (id !== undefined) this.noteVersion(collection, id, {}, response)
  }

  /** Remember this thing's version:  the row's field, or the answer's `ETag`.  None to be found:  the old one stands. */
  private noteVersion(collection: string, id: string, row: PlaceRow, response: Response | undefined): void {
    if (!this.versions) return
    const version = "field" in this.versions ? row[this.versions.field] : response?.headers.get("ETag")
    if (version !== undefined && version !== null) {
      this.seenVersions.set(versionKey(collection, id), `${version as string | number}`)
    }
  }
}

/** Constructor props of a `RestPlace`. */
export type RestPlaceProps = WebPlaceProps & {
  /** Each collection's mapping, by the name we call it.  One not named:  `/<name>{/id}`, and the same field names. */
  collections?: Readonly<Record<string, RestCollection>>
  /** What's the same of every collection:  each one's own mapping wins, field by field. */
  allCollections?: RestCollection
  /** What this API does for itself, over a plain one that does nothing.  Declared per API:  they vary. */
  can?: Partial<Omit<PlaceCapabilities, "page">> & { page?: Exclude<PageKind, "range"> }
  /**
   * Each named operation's address under `url`, by its name, for `call()`:  `{ publish: "/recipes/publish" }`;
   * or its address and method, `{ complete: { at: "/jobs/{id}/complete", method: "PATCH" } }` (epic `data` P49).
   */
  operations?: Readonly<Record<string, string | RestOperation>>
  /** How it knows what version a thing is at.  Left out:  it doesn't, so the last save wins the whole record. */
  versions?: RestVersions
  /** How it updates:  `PATCH`, the fields changed (the default), or `PUT`, the whole record. */
  update?: "PATCH" | "PUT"
  /** What each part of a query is called in the URL, over `sort`, `fields`, `limit`, `offset` and `cursor`. */
  params?: Partial<RestParams>
  /**
   * How many rows it asks for at a time on a place that pages by offset, when nobody says;  default 100.
   * - Given, a place that pages by its next link is asked for that many too, on its first page
   *   (`it gives up to 2000 at a time`).
   */
  pageSize?: number
  /**
   * On a place that pages by offset, it counts pages, not rows, from `first`:  `?page=3` (epic `data` I35).
   * - `params.offset` names the page's question.
   */
  pageNumbers?: { first: number }
  /**
   * It's never told how many to give, paging by offset or by the last row's id:  `?start=40` alone, its page size its own.
   * - Without `pageSize`, a read goes on until a page comes back empty, one request more.
   */
  sendsNoCount?: boolean
  /**
   * With `can: { page: "cursor" }`, its next page is asked for by the last row's id, sent as `params.cursor`:
   * Stripe's `?starting_after=cus_123` (epic `data` I35).
   * - `moreAt`:  a dotted path in the answer that says whether there's more, Stripe's `has_more`.
   * - Left out, or nothing there:  a short page was the last when its size is known, else an empty one.
   */
  pagesByLastId?: { moreAt?: string }
  /** How the server spells a field's name it hasn't sent yet, for a write or a query:  `snake` for `hair_color`.  Left out:  ours. */
  namesLike?: NameStyle
  /**
   * How it searches, for text a field holds (`ListQuery.search`):  `{ param: "search", fields: ["names", "titles"] }`.
   * - It's handed one field's text at a time, as `?search=sky`:  however the server matches, the program checks what comes back.
   * - Left out:  it doesn't, so a search reads every page, and the engine looks through them.
   */
  searches?: RestSearch
  /**
   * The orders it has a name of its own for, for every list:  a sort by that field, that way round, alone, is sent as
   * that name, `?sort=recency` (`params.sort` names the question).
   * - A list's own come first (`RestCollection.asks`).
   */
  sortOrders?: readonly RestSortOrder[]
  /** How every list is asked which way round a sort goes, unless its own asks say:  `RestAsks.sortDirections`. */
  sortDirections?: RestAsks["sortDirections"]
  /** What every list calls a filter's field and value, unless its own asks say:  `RestAsks.filteredWith`. */
  filteredWith?: RestAsks["filteredWith"]
  /**
   * The question its list takes many ids in, joined by commas:  `ids`, for `/recipes?ids=r-1,r-2` (epic `data` P57).
   * - A program's line:  `it gives many at once by "ids"`.
   * - `getMany()` then asks for many things in one request, a page of ids at a time.
   * - Left out:  one request per thing, at its own address.
   */
  manyAtOnceBy?: string
  /**
   * Where it tells of its changes as they happen (epic `data` P63):  it's then heard live, not asked again.
   * - In a program:  `it announces changes at "..."`, under the server, or one step in under one list's line
   *   (`list`;  epic `data` Q131, Q132).
   */
  announces?: RestAnnouncements
}

/**
 * Where a web server tells of its changes, and how to read them (epic `data` P63).
 * - `{ at: "/recipes/changes" }`:  our server's way, each message a change as it is (`CHANGES_AS_THEY_ARE`).
 * - `{ at: "https://stream.wikimedia.org/v2/stream/recentchange", mapping: eachMessageARow("recentChanges") }`.
 */
export type RestAnnouncements = {
  /** Its address:  under the place's, or a whole one (`https:`, `wss:`). */
  at: string
  /** How it tells.  Left out:  its answer says (`ChangeStream`). */
  how?: StreamHow
  /**
   * How its messages are changes, in the server's field names.
   * - Left out:  each one a change as it is (`CHANGES_AS_THEY_ARE`), unless it names its `list`.
   */
  mapping?: ChangeMapping
  /**
   * Its messages are each one new thing of this list (`eachMessageARow()`):  a program's line one step in under the
   * list's, `it announces changes at "..."`.
   */
  list?: string
}

/**
 * A sort a web server has a name of its own for:  `{ name: "completion", as: "recency", field: "endTime" }`, said
 * `- "completion" as "recency", by end time` under `measurements can be sorted by:`.
 */
export type RestSortOrder = {
  /** What a read calls it:  a sort by this, as if it were a field, is this one.  Left out:  only by its field. */
  name?: string
  /** The field it's in order of, by our name. */
  field: string
  /** Newest, highest or last first.  Left out:  newest first, the only way a named sort runs. */
  descending?: boolean
  /** What the server calls it, sent as the sort. */
  as: string
}

/**
 * The value `directions` sends for the way round `fields` go:  `undefined` when they go different ways, or it has
 * none for theirs.
 */
function wayAskedFor(
  directions: NonNullable<RestAsks["sortDirections"]>,
  fields: readonly SortField[]
): string | undefined {
  const ways = new Set(fields.map(({ descending }) => !!descending))
  if (ways.size !== 1) return undefined
  return ways.has(true) ? directions.descending : directions.ascending
}

/**
 * The sort of `orders` that `asked` is:  by its name, whichever way a read asks it;  else by its field.
 * - Only the way round it runs (`RestSortOrder.descending`):  the other way is the engine's.
 * - A name wins over a field of the same name.
 */
function namedSortFor(orders: readonly RestSortOrder[], asked: SortField): RestSortOrder | undefined {
  const runs = (order: RestSortOrder) => (order.descending ?? true) === !!asked.descending
  const byName = orders.find(({ name }) => name !== undefined && name === asked.field)
  if (byName) return runs(byName) ? byName : undefined
  return orders.find((order) => order.field === asked.field && runs(order))
}

/**
 * What one list takes, when it isn't what the place takes:  said one step in under its `live at` line,
 * `it filters by job-id`, `it sorts by created-at with "order_by"`.
 * - Each part left out:  the place's.
 */
export type RestAsks = {
  /** Which fields it filters by itself. */
  filter?: FieldAbility
  /**
   * What it calls a filter's field and its value, asked as two questions:  `{ field: "field", value: "value" }`, said
   * `jobs can be filtered by any field, with "field" and "value"`, sends `?field=status&value=open`.
   * - One field at a time:  the rest of a filter is the engine's.
   */
  filteredWith?: { field: string; value: string }
  /** Which fields it sorts by itself. */
  sort?: FieldAbility
  /** What it calls a sort:  its own question name. */
  sortedWith?: string
  /** The orders it has a name of its own for. */
  sortOrders?: readonly RestSortOrder[]
  /**
   * How it's asked which way round a sort goes, in a question of its own:  `{ param: "order", descending: "desc",
   * ascending: "asc" }`, said `- newest first with "order" as "desc"` under `jobs can be sorted by any field, with "sort"`.
   * - Then each field goes as it is, `?sort=created_at&order=desc`, never `-created_at`.
   * - A way round it has no value for isn't its:  the engine sorts.
   */
  sortDirections?: { param: string; descending?: string; ascending?: string }
}

/**
 * Is `field` one of the `words` a server says it searches?  As written, or that plus `s` or `es`:  `names` is `name`.
 * - The compiler matches the same way (spell's `isSearchedField()`), so what it hands over is what this takes.
 * - A server naming no field searches all of each thing:  it takes `ANY_FIELD`, and only that.
 */
function isSearched({ fields }: RestSearch, field: string): boolean {
  if (!fields.length) return field === ANY_FIELD
  return fields.some((word) => word === field || word === `${field}s` || word === `${field}es`)
}

/** How a web server searches:  `- it searches names and titles with "search"`. */
export type RestSearch = {
  /** The query parameter that takes the text:  `search`. */
  param: string
  /**
   * The fields it looks in, by their words as a program wrote them:  `["names", "titles"]` (`isSearched()`).
   * - None:  it looks in all of each thing, `- it searches everything with "q"`, handed `ANY_FIELD` (epic `data` P34).
   */
  fields: readonly string[]
  /** Its own address under `url`, when a search isn't asked of a list's:  the Met Museum's `/v1.1/search`. */
  at?: string
}

/** A named operation's address, its braces filled from the thing sent, and its method (epic `data` P49). */
export type RestOperation = {
  /** Its address under `url`:  `/jobs/{id}/complete`. */
  at: string
  /** Its method:  `POST` when left out. */
  method?: ApiMethod
  /**
   * Its answer comes as it's made, piece by piece, in this shape:  a model's (epic `data` P66).
   * - Asked with `askAsItComes()`, never `call()`.
   */
  answersAsItComes?: AnswerShape
  /**
   * Which model answers, for a model's operation:  `- it uses "claude-sonnet-5-5"` (epic `solid-2-final` P35, Q43).
   * - Left out:  its shape's default (`MODEL_DEFAULTS`);  a model server is sent none.
   */
  model?: string
  /** The longest reply it may give, in tokens:  `- its replies are at most 2000 tokens`.  Left out:  as `model`. */
  mostTokens?: number
}

/** How one collection maps onto the server. */
export type RestCollection = {
  /** Its address under `url`, a template (`Api.url()`):  `/meals{/id}`.  Left out:  `/<name>{/id}`. */
  path?: string
  /**
   * Where ONE of them is, by its id, when that isn't `path` with its id:  GitHub's `/users/{id}`, its list at `/users`
   * (epic `data` P67, Q157).  Left out:  `path`.
   */
  onePath?: string
  /** Each field's name on the server, by ours:  `{ title: "name" }`.  One not named:  matched by its words (`FieldNames`). */
  fields?: Readonly<Record<string, string>>
  /** Where a list's rows are in its answer, a dotted path:  `data.items`.  Left out:  the answer is the list. */
  rowsAt?: string
  /** Where one row is in its answer, a dotted path.  Left out:  the answer is the row. */
  rowAt?: string
  /** Where a list's next cursor is in its answer, a dotted path.  Left out:  its `Link` header. */
  nextAt?: string
  /**
   * Fields holding a picture's id on another server, by ours, each with where its pictures are (epic `data` P29):
   * `{ coverI: "https://covers.openlibrary.org/b/id/{id}-M.jpg" }`.
   * - Each row read has its picture's address there instead:  `11481354` => `.../b/id/11481354-M.jpg`.
   * - Whatever the braces say, the value goes there.
   */
  pictures?: Readonly<Record<string, string>>
  /**
   * The fields it's asked for by, each a query parameter, by ours (epic `data` P33):
   * Open-Meteo's forecasts, `{ askedBy: ["latitude", "longitude"] }`, `/v1/forecast?latitude=52.52&longitude=13.41`.
   * - A filter on those fields goes as the query, and is taken as done:  its answer is for that place,
   *   whatever latitude it says it's for (`52.5126`, the nearest it has).
   * - Its answer may be one thing, not a list:  that's its one row.
   * - Each row it answers holds the value it was asked for, where the server leaves that field out:
   *   layer stacks asked for by their system, `?system=alpha`, each have `system: "alpha"`,
   *   so a read's `where its system is "alpha"` holds here too.
   */
  askedBy?: readonly string[]
  /**
   * It's ONE thing at its address, not a list:  a server's status, `{ ok: true, version: "2.1" }`.
   * - Read, it's a list of that one row, asked for with no page.
   */
  isOne?: boolean
  /**
   * How this collection searches, when it isn't the place's way (`RestPlace.searches`):
   * GitHub's users at `/search/users`, its repositories at `/search/repositories`, each with `q`.
   * - `users are searched with "q" at "/search/users"`
   */
  searches?: RestSearch
  /** What this list takes, filtering and sorting, when it isn't what the place takes:  see `RestAsks`. */
  asks?: RestAsks
  /**
   * How this collection pages, when it isn't the place's way (epic `data` P56):
   * a FastAPI list asked with `?take=&skip=` beside lists asked with `?limit=&offset=`.
   * - `jobs live at "/api/events"`, then one step in, `its next page is asked for with "take" and "skip"`.
   */
  paging?: RestPaging
}

/**
 * How one collection pages, its own way (`RestCollection.paging`):  the place's props of the same names, for it alone.
 * - `page`:  its kind of paging;  left out, the place's, and only its size is its own.
 */
export type RestPaging = Pick<RestPlaceProps, "pageSize" | "pageNumbers" | "sendsNoCount" | "pagesByLastId"> & {
  page?: "offset" | "cursor"
  /** What it calls how many, where from, and the cursor:  each left out, `limit`, `offset` and `cursor`. */
  params?: Partial<Pick<RestParams, "limit" | "offset" | "cursor">>
}

/** How a list is paged, worked out:  the place's (`RestPlace.paging`), or a collection's own (`pagingOf()`). */
type Paging = {
  /** Its kind. */
  page: PageKind
  /** What it calls how many. */
  limit: string
  /** What it calls where from. */
  offset: string
  /** What it calls a cursor. */
  cursor: string
  /** How many it asks for at a time. */
  size: number
  /** It was told how many to ask for, so a server that pages by its own next link is asked for that many too. */
  asksForSize: boolean
  /** It counts pages, not rows, from this number:  `RestPlaceProps.pageNumbers`. */
  firstPageNumber: number | undefined
  /** It's never told how many to give:  `RestPlaceProps.sendsNoCount`. */
  sendsNoCount: boolean
  /** The most a list gives at a time, said under its own line:  a read asking for more asks for this many. */
  most?: number
  /** Its next page is asked for by the last row's id:  `RestPlaceProps.pagesByLastId`. */
  pagesByLastId: { moreAt?: string } | undefined
}

/** A name as words:  `tenant_groups` => `tenant groups`, `renderConfig` => `render config`. */
function wordsOf(name: string): string {
  return name
    .replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2")
    .replace(/[_-]+/g, " ")
    .toLowerCase()
}

/** `text` with its first letter a capital. */
function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** Several things as a person lists them:  `a, b and c`. */
function listed(items: readonly string[]): string {
  return items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}` : (items[0] ?? "")
}

/** `filter`, with only these `fields`. */
function pickedFrom(filter: Record<string, unknown>, fields: readonly string[]): PlaceRow {
  return Object.fromEntries(fields.map((field) => [field, filter[field]]))
}

/** The values of `filter` for the fields a list is asked for by (`RestCollection.askedBy`):  none, `undefined`. */
function askedValuesIn(
  askedBy: readonly string[] | undefined,
  filter: Record<string, unknown> | undefined
): PlaceRow | undefined {
  if (!askedBy?.length || !filter) return undefined
  const asked = Object.entries(filter).filter(([field]) => askedBy.includes(field))
  return asked.length ? Object.fromEntries(asked) : undefined
}

/**
 * `row`, holding each value it was asked for where the server left that field out.
 * - A value the server gave stands:  Open-Meteo's `52.5126`, the nearest it has to `52.52`.
 * - SIDE EFFECT:  changes `row`.
 */
function withAsked(row: PlaceRow, asked: PlaceRow | undefined): PlaceRow {
  if (asked) for (const [field, value] of Object.entries(asked)) if (row[field] === undefined) row[field] = value
  return row
}

/** Is `filtering` only fields it's asked for by:  `RestCollection.askedBy`? */
function isAskedBy(askedBy: readonly string[] | undefined, filtering: readonly string[]): boolean {
  return !!askedBy?.length && filtering.every((field) => askedBy.includes(field))
}

/**
 * The braces of `template` that `address` fills, word by word from its start:  `/jobs/{job_id}/complete` and
 * `/jobs/6f1c` give `{ job_id: "6f1c" }`.
 * - Stops at the first word that differs, or where `address` ends.
 */
function bracesFrom(template: string, address: string): Record<string, string> {
  const words = template.split("?")[0]!.split("/")
  const said = address.split("/")
  const filled: Record<string, string> = {}
  for (let at = 0; at < Math.min(words.length, said.length); at++) {
    const brace = /^\{([^{}/]+)\}$/.exec(words[at]!)?.[1]
    if (brace) filled[brace] = decodeURIComponent(said[at]!)
    else if (words[at] !== said[at]) break
  }
  return filled
}

/** The fields an answer says how many there are in all, beside its rows:  FastAPI's `total`, GitHub's `total_count`. */
const TOTAL_FIELDS = [
  "total",
  "total_count",
  "totalCount",
  "total_results",
  "totalResults",
  "total_items",
  "totalItems"
]

/** The fields an answer says how many pages there are in. */
const PAGES_FIELDS = ["total_pages", "totalPages", "page_count", "pageCount", "num_pages", "pages"]

/** The headers a server says how many there are in all in. */
const TOTAL_HEADERS = ["X-Total-Count", "X-Total"]

/**
 * How many the whole query matches, as an answer says (`ListAnswer.total`):  nothing when it doesn't.
 * - A total beside its rows, `{ items: [...], total: 1234 }`, or a count header, `X-Total-Count: 1234`.
 * - Beside its rows wherever they are:  at its top, or beside a nested `rowsAt`'s,
 *   `{ data: { items: [...], total: 1234 } }`.  Its top first.
 * - A `count`:  Django's is the total, but Arena-like servers' is this page's rows.  So only one that can't be this
 *   page's:  more than its rows, or a first page with nothing after it.
 * - Only how many pages:  its pages times its size, an estimate, and where its last page is, to count exactly;
 *   a page of one row, or a first page with none after, exactly.
 */
function totalIn(
  body: unknown,
  response: Response,
  ask: TotalAsk
): Pick<ListAnswer, "total" | "totalIsEstimate" | "lastPage"> {
  for (const header of TOTAL_HEADERS) {
    const said = response.headers.get(header)
    if (said !== null && /^\d+$/.test(said.trim())) return { total: Number(said) }
  }
  const { rowsAt } = ask
  const holdsRowsAt = rowsAt?.includes(".") ? rowsAt.slice(0, rowsAt.lastIndexOf(".")) : undefined
  const holders = holdsRowsAt === undefined ? [body] : [body, valueAt(body, holdsRowsAt)]
  for (const holder of holders) {
    const total = totalBeside(holder, ask)
    if (total.total !== undefined) return total
  }
  return {}
}

/** What `totalIn()` looks at, besides the answer. */
type TotalAsk = {
  /** Where its rows are:  `RestCollection.rowsAt`. */
  rowsAt: string | undefined
  /** How many rows this page holds. */
  rows: number
  /** How many rows a page holds. */
  size: number
  /** This is the first page. */
  isFirst: boolean
  /** Where its next page is:  `undefined` for none. */
  nextPage: string | undefined
  /** Where the page that's this many pages in is, `0` the first:  `undefined` when it can't be asked for straight. */
  lastPageOf: ((pagesBefore: number, size: number) => string) | undefined
}

/**
 * Where the page this many pages in is, on a list paged by offset:  its number, or its first row's place.
 * - SEE:  `nextPageOf()`, which steps from one page to the next the same way.
 */
function pageAt({ firstPageNumber }: Paging): (pagesBefore: number, size: number) => string {
  return (pagesBefore, size) =>
    firstPageNumber === undefined ? String(pagesBefore * size) : String(firstPageNumber + pagesBefore)
}

/**
 * How many the whole query matches, as the fields of `holder`, beside its rows, say:  `totalIn()`.
 * - Only how many pages, and more than one:  the estimate says where its last page is (`ListAnswer.lastPage`).
 */
function totalBeside(
  holder: unknown,
  { rows, size, isFirst, nextPage, lastPageOf }: TotalAsk
): Pick<ListAnswer, "total" | "totalIsEstimate" | "lastPage"> {
  if (!holder || typeof holder !== "object" || Array.isArray(holder)) return {}
  const counted = (value: unknown) =>
    typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : undefined
  const fields = holder as Record<string, unknown>
  const total = TOTAL_FIELDS.map((field) => counted(fields[field])).find((each) => each !== undefined)
  if (total !== undefined) return { total }
  const count = counted(fields.count)
  if (count !== undefined && (count > rows || (isFirst && nextPage === undefined))) return { total: count }
  const pages = PAGES_FIELDS.map((field) => counted(fields[field])).find((each) => each !== undefined)
  if (pages === undefined) return {}
  if (size === 1) return { total: pages }
  if (isFirst && nextPage === undefined) return { total: rows }
  const rowsBefore = (pages - 1) * size
  return {
    total: pages * size,
    totalIsEstimate: true,
    ...(lastPageOf &&
      pages > 1 && {
        lastPage: { at: lastPageOf(pages - 1, size), size, rowsBefore }
      })
  }
}

/** Is this one thing's row, not a list:  a plain object? */
/**
 * The rows of a list's answer:  at `rowsAt`, else as they're wrapped (`rowsIn()`), else the answer itself.
 * - Nothing there is no rows;  one row alone is a list of it.
 * - throws `TypeError` for an answer that holds no list
 */
function rowsOfAnswer(body: unknown, rowsAt: string | undefined): unknown[] {
  const held = valueAt(body, rowsAt)
  if (held === null || held === undefined) return []
  if (Array.isArray(held)) return held
  const wrapped = rowsAt === undefined ? rowsIn(body)?.rows : undefined
  if (wrapped) return wrapped
  if (isOneRow(held)) return [held]
  throw new TypeError(`RestPlace.getMany():  its list didn't answer with a list${rowsAt ? ` at "${rowsAt}"` : ""}`)
}

/**
 * What a model's operation is sent:  `input` (its messages), with what its shape's server needs to answer as it comes
 * (epic `solid-2-final` P35, Q43).
 * - Anthropic's:  the model, `max_tokens` (it refuses a question without), `stream: true`
 * - OpenAI's:  the model, `max_completion_tokens`, `stream: true`
 * - a plain server's:  `input` as it is, with the model and `max_tokens` only when the place's lines name them
 * - What `input` says itself wins.
 */
function modelQuestion({ model, mostTokens }: RestOperation, shape: AnswerShape, input: unknown): unknown {
  if (!isPlainInput(input)) return input
  const defaults = MODEL_DEFAULTS[shape]
  const asked = { model: model ?? defaults.model, mostTokens: mostTokens ?? defaults.mostTokens }
  const named = {
    ...(asked.model !== undefined && { model: asked.model }),
    ...(asked.mostTokens !== undefined && {
      [shape === "openai" ? "max_completion_tokens" : "max_tokens"]: asked.mostTokens
    })
  }
  if (shape === "text lines") return { ...named, ...input }
  return { ...named, stream: true, ...input }
}

/** Is `input` a plain object, a question's body, not text or a list? */
function isPlainInput(input: unknown): input is Record<string, unknown> {
  return typeof input === "object" && input !== null && !Array.isArray(input)
}

function isOneRow(value: unknown): value is PlaceRow {
  return !!value && typeof value === "object" && !Array.isArray(value)
}

/** A name in braces inside an address, not its own id's place at the end (`{/id}`):  `/instances/{id}/snapshot`. */
const HOLDS_AN_ID = /\{[^{}/]+\}/

/** A name in braces, where a picture's id goes in its address. */
const PICTURE_ID = /\{[^{}]*\}/

/**
 * SIDE EFFECT:  `row`, each of its `pictures` fields holding its picture's address, not its id.
 * - SEE:  `RestCollection.pictures`
 */
function withPictures(row: PlaceRow, pictures: Readonly<Record<string, string>> | undefined): PlaceRow {
  for (const [field, address] of Object.entries(pictures ?? {})) {
    const id = row[field]
    if (typeof id === "string" || typeof id === "number") {
      row[field] = address.replace(PICTURE_ID, encodeURIComponent(`${id}`))
    }
  }
  return row
}

/**
 * How a place knows a thing's version:
 * - `{ field }`:  every row holds it, under this field of ours
 * - `{ header: "ETag" }`:  only answers about one thing carry it, in that header
 */
export type RestVersions = { field: string } | { header: "ETag" }

/** What each part of a query is called in the URL. */
export type RestParams = {
  /** The order:  `title,-rating`. */
  sort: string
  /** The fields wanted:  `id,title`. */
  select: string
  /** How many rows. */
  limit: string
  /** Where to start, on a place that pages by offset. */
  offset: string
  /** Where to start, on a place that pages by cursor. */
  cursor: string
}

/** What `nextPageOf()` looks at. */
type NextPageAsk = {
  /** How its list pages. */
  paging: Paging
  /** How it pages. */
  page: PageKind
  /** Where this page started. */
  at: string | undefined
  /** How many rows it asked for. */
  size: number
  /** Was it told that size, rather than taking the default? */
  sizeIsKnown: boolean
  /** The collection it's reading. */
  collection: string
  /** This page's last row, as the server sent it. */
  lastRow: unknown
  /** How many it got. */
  count: number
  /** The answer's JSON. */
  body: unknown
  /** Where the next cursor is in it. */
  nextAt: string | undefined
  /** The answer, for its `Link` header. */
  response: Response
}

/** Where a thing's version is kept. */
function versionKey(collection: string, id: string): string {
  return `${collection}\n${id}`
}
