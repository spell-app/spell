import { createMemo, createSignal, flush, getObserver, onCleanup, type Accessor, type SourceAccessor } from "solid-js"

import { Tracker, useSolid, type SolidForTrackers } from "spell/util/reactive"

import type {
  PendingChanges,
  PendingGroup,
  PlaceConflict,
  PlaceLostText,
  PlaceRowsChange,
  PlaceThingDeleted,
  PlaceWriteFailure
} from "./PendingChanges"
import type { PlaceResult, PlaceResultProps } from "./PlaceResult"
import type { Places } from "./Places"
import { newId } from "./refs"
import { idOfRow, type PlaceRow } from "./places.types"

/**
 * Places for a Solid app:  Spell's offline edits, many tabs and three-way merges, for any Solid app (epic `solid-2-final`
 * P31 and P37, Q36).
 * - `createPlace()`:  a place's list as a Solid async value, which writes too (`set()`, `add()`, `remove()`)
 * - `inOneGo()`:  several changes as one, sent together, or not at all
 * - `createPending()`:  what's waiting to save, as Solid values
 * - `createConflicts()`:  what needs a person, as one Solid list
 * - The places folder's ONE file that imports Solid:  taken by file, `spell/places/solid`, in NO barrel, so a page that
 *   reads a place without Solid never loads it.
 *   - NEVER imported by `spell/places`' other files, nor by the parser's core:  a compiled program reads places through
 *     its own `SavedRead`, which keeps its rows as ids in a Solid store (epic `data` J314).
 * - All four stand on what the folder already does:  the pending changes (`PendingChanges`), their groups, the save
 *   queue, healing and the four listeners on `Places`.  Nothing here sends, merges or heals by itself.
 * - Offline and many tabs come from how `Places` is made:  `new Places({ keepPendingAs: "todo-app" })` keeps what's
 *   pending on this device, so it outlives the tab, and the next tab sends it.
 * - Hands the trackers this Solid (`useSolid()`), so rows read in plain Solid code follow their fields.
 */

/****************
 * ### `createPlace()`
 * A place's list, read as a Solid async value, for any Solid app:  `<Loading>`, `isPending()` and `refresh()` work on
 * it as on any async memo, over any place (a web server, a sheet, an atmosphere account ...).
 * - It reads through the one read path:  `Places.read()`, so readers of one list share one request (`PlaceReads`),
 *   its pages come from the one pager (`pagesOf()`, through `PlaceQuery`), each row is the cache's ONE row for its id
 *   (`PlaceCache`), what's pending sits on top, and sign-in and healing work as in Spell.
 * - Its value is the rows themselves, the cache's own, held in a memo, NEVER in a Solid store:
 *   a store would proxy them, and `===` would break (epic `data` J314:  things looked up by id, never proxied).
 *   Each row's fields are reactive already, so a JSX read of `row.title` follows a change to that field alone.
 * - `ask`:  what to read, as an accessor;  a change reads that instead, and the last reader of the old one leaving
 *   aborts it.
 * - The first load:  pending until the place answers, so `<Loading>` shows its fallback;  a failure throws to `<Errored>`.
 * - `refresh(rows)`:  asks the place again (`PlaceResult.reload()`), the old rows showing meanwhile.
 *   - Quiet, as Solid's refresh is:  `affects(rows)` before it, and `isPending(() => rows())` is true until it answers.
 *   - A refresh that fails keeps the rows, as in Spell:  `rows.result().status` is `"couldn't update"`, and its
 *     `loadError` says why.
 * - Other rows put on its read show at once, with no request of its own:  another place put behind the name
 *   (`Places.useInstead()`), a heal.
 * - Writing:  `set()`, `add()` and `remove()` change what shows at once, and the pending changes send it in the
 *   background, again until it goes through.
 *   - The read's own collection and type, and each field's value now, go with each change:  the app never passes them.
 *   - A row the place renamed (one that makes its own ids), or that a heal found gone, changes in the list too.
 *   - Call them from an event handler, as any Solid write.
 *   - Before the first answer they throw:  there's no list to change yet.
 * - Leaves its read when its owner is disposed:  call it in a component, or another owner.
 ****************/
export function createPlace(places: Places, ask: Accessor<PlaceResultProps>): PlaceValue {
  const result = createMemo(() => {
    const reader = places.read(ask())
    onCleanup(() => reader.leave())
    return reader
  })
  /** The last reader asked, and the rows it had then:  how a re-run says what woke it. */
  let asked: { reader: PlaceResult; rows: PlaceRow[] | undefined } | undefined
  const rows = createMemo((): PlaceRow[] | Promise<PlaceRow[]> => {
    const reader = result()
    const now = reader.contents
    const before = asked?.reader === reader ? asked : undefined
    asked = { reader, rows: now }
    // Other rows arrived (its answer, a heal, a swap, a write here):  show them
    if (before && now !== undefined && now !== before.rows) return now
    // Asked again with nothing new:  that's `refresh()`.
    // A microtask later, out of this run:  inside it, the reload's own writes woke the memo again (measured), and it asked twice
    if (before) return Promise.resolve().then(() => reloaded(reader))
    return reader.load().then((loaded) => loaded ?? [])
  })
  onCleanup(places.onRows((change) => rowsChangedUnder(places, result(), change)))

  /** The read now, its place's pending changes, the field naming its rows' ids, and the group a change joins now. */
  const writing = (method: string) => {
    const reader = result()
    if (reader.contents === undefined)
      throw new TypeError(`createPlace().${method}():  the place hasn't answered yet, so there's no list to change`)
    const pending = places.pendingFor(reader.placeName)
    const idField = reader.place.describe().idOf
    const group = groupNow(pending, reader)
    const thing = { collection: reader.collection, ...(reader.type !== undefined && { type: reader.type }) }
    return { reader, pending, idField, thing, ...(group !== undefined && { group }) }
  }

  return Object.assign(rows, {
    result,
    set(id: string, field: string, value: unknown) {
      const { reader, pending, idField, thing, group } = writing("set")
      const row = rowById(reader, id, idField)
      pending.setField({ ...thing, id, field, value, was: row?.[field], ...(group !== undefined && { group }) })
      showPending(places, reader)
    },
    add(fields: PlaceRow) {
      const { reader, pending, idField, thing, group } = writing("add")
      const given = idField === undefined ? undefined : idOfRow(fields, idField)
      const id = given ?? newId("new")
      pending.insert({ ...thing, id, fields, ...(group !== undefined && { group }) })
      showPending(places, reader)
      return id
    },
    remove(id: string) {
      const { reader, pending, thing, group } = writing("remove")
      pending.delete({ ...thing, id, ...(group !== undefined && { group }) })
      showPending(places, reader)
    }
  }) as PlaceValue
}

/** A place's list as a Solid async value:  its rows, the read behind them, and how to change them. */
export type PlaceValue = SourceAccessor<PlaceRow[]> & {
  /** The read behind the rows:  its `status`, `loadError`, `total`, `notes` ...;  reactive. */
  result: Accessor<PlaceResult>
  /**
   * Change one field of one row:  shown at once, sent in the background.
   * - throws `TypeError` before the place has answered
   */
  set(id: string, field: string, value: unknown): void
  /**
   * A new row, under an id made here unless `fields` names one;  returns that id.
   * - A place that makes its own ids renames it once it answers:  the row in the list takes the new id.
   * - throws `TypeError` before the place has answered
   */
  add(fields: PlaceRow): string
  /**
   * Take a row out:  shown at once, sent in the background.
   * - throws `TypeError` before the place has answered
   */
  remove(id: string): void
}

/** `reader` asked again;  a failure keeps the rows it had, and says so on the reader. */
async function reloaded(reader: PlaceResult): Promise<PlaceRow[]> {
  try {
    return (await reader.reload()) ?? []
  } catch (error) {
    if (reader.contents !== undefined) return reader.contents
    throw error
  }
}

/** The row `id` of `reader`'s list, as it shows now. */
function rowById(reader: PlaceResult, id: string, idField: string | undefined): PlaceRow | undefined {
  return reader.contents?.find((row) => idOfRow(row, idField) === id)
}

/**
 * `reader`'s rows, with what's pending on top, as the list shows them:  a row added, a row gone, a row a change moves
 * out of its filter.
 * - Rows of a typed read are the cache's own (`Places.keepRow()`):  a changed field changed there already.
 * - Its `contents` change only when the list does, so the memo above follows only that.
 */
function showPending(places: Places, reader: PlaceResult): void {
  const now = reader.contents
  if (now === undefined) return
  const { placeName, collection, type, query } = reader
  const idField = reader.place.describe().idOf
  const replayed = places.pendingIfAny(placeName)?.replayOn(collection, now, query) ?? now
  const rows = replayed.map((row) => {
    const id = idOfRow(row, idField)
    return type === undefined || id === undefined ? row : places.keepRow(placeName, type, id, row)
  })
  if (rows.length !== now.length || rows.some((row, index) => row !== now[index])) reader.contents = rows
  hubFor(places).pendingChanged(placeName)
}

/** Rows changed under `reader`'s list:  a row the place renamed takes its new id, and one a heal found gone goes. */
function rowsChangedUnder(
  places: Places,
  reader: PlaceResult,
  { placeName, collection, renamed = [], removed = [] }: PlaceRowsChange
): void {
  const now = reader.contents
  if (now === undefined || placeName !== reader.placeName || collection !== reader.collection) return
  if (!renamed.length && !removed.length) return
  const idField = reader.place.describe().idOf
  const gone = new Set(removed)
  const rows = now
    .filter((row) => !gone.has(idOfRow(row, idField) ?? ""))
    .map((row) => {
      const id = idOfRow(row, idField)
      const to = renamed.find(({ from }) => from === id)?.to
      if (to === undefined || idField === undefined) return row
      return (reader.type !== undefined && places.cache.rowFor(reader.type, to)) || { ...row, [idField]: to }
    })
  if (rows.length !== now.length || rows.some((row, index) => row !== now[index])) reader.contents = rows
}

/****************
 * ### `inOneGo()`
 * Every change `run` makes to `placeName` goes as ONE:  sent together, or, if it throws, not at all, and the screen
 * goes back.
 * - The same word as Spell's own `in one go:` (`core.inOneGo()`), and the same groups under it (`startGroup()`):
 *   held until `run` ends, never kept on the device while it runs, so closing the tab drops it.
 * - `run` may be async:  the group stays open until its promise settles, and a rejection drops it.
 *   Anything written to that place meanwhile joins it, as with Spell's (javascript can't say whose write is whose).
 * - Inside another `inOneGo()` of the same place:  it joins the outer one.
 * - As true as the place can make it:  one that isn't `atomic` is sent the group's changes one by one.
 * - Returns what `run` returns.
 * - throws what `run` threw;  throws `PlaceError` if nothing goes by that name
 ****************/
export function inOneGo<T>(places: Places, placeName: string, run: () => T): T {
  const pending = places.pendingFor(placeName)
  const outer = openGroups.get(pending)
  if (outer) return run()
  const group: OpenGroup = { group: pending.startGroup(), before: new Map() }
  openGroups.set(pending, group)
  const ended = (isDone: boolean) => {
    if (openGroups.get(pending) === group) openGroups.delete(pending)
    if (isDone) return group.group.end()
    group.group.cancel()
    // the rows it added or removed go back:  the pending changes put back each field it changed
    for (const [reader, rows] of group.before) reader.contents = rows
    hubFor(places).pendingChanged(placeName)
  }
  let answer: T
  try {
    answer = run()
  } catch (error) {
    ended(false)
    throw error
  }
  if (!(answer instanceof Promise)) {
    ended(true)
    return answer
  }
  return answer.then(
    (value: unknown) => (ended(true), value),
    (error: unknown) => {
      ended(false)
      throw error
    }
  ) as unknown as T
}

/** An `inOneGo()` running:  its group, and each list's rows before its first change. */
type OpenGroup = { group: PendingGroup & { number: number }; before: Map<PlaceResult, PlaceRow[] | undefined> }

/** The `inOneGo()` running for each place's pending changes. */
const openGroups = new WeakMap<PendingChanges, OpenGroup>()

/** The group a change to `pending` joins now, noting `reader`'s rows before its first change;  none:  no `inOneGo()`. */
function groupNow(pending: PendingChanges, reader: PlaceResult): number | undefined {
  const open = openGroups.get(pending)
  if (!open) return undefined
  if (!open.before.has(reader)) open.before.set(reader, reader.contents)
  return open.group.number
}

/****************
 * ### `createPending()`
 * What's waiting to save to `placeName`, as Solid values:  for a "3 waiting to save" line, or a page that waits.
 * - `count()`, `hasPending()`:  every change not yet confirmed, this tab's and what a closed tab left.
 * - `saved()`:  a promise for when it's all gone through, however long that takes (offline, it waits);
 *   `true`, or `false` if the place refused some of it meanwhile (`createConflicts()` lists that).
 * - SIDE EFFECT:  hears the places' refusals and conflicts from now on, as `createConflicts()` does.
 * - throws `PlaceError` if nothing goes by that name
 ****************/
export function createPending(places: Places, placeName: string): PendingValue {
  const pending = places.pendingFor(placeName)
  const hub = hubFor(places)
  const tracker = hub.pendingTracker(placeName)
  const count = () => {
    tracker.track()
    return pending.changes.length
  }
  return {
    count,
    hasPending: () => count() > 0,
    saved: async () => {
      const refusedBefore = hub.refusalsOf(placeName)
      while (pending.hasPending) {
        await pending.settled
        if (pending.hasPending) await new Promise<void>((done) => hub.nextChange(placeName, done))
      }
      return hub.refusalsOf(placeName) === refusedBefore
    }
  }
}

/** What's waiting to save to one place:  `createPending()`. */
export type PendingValue = {
  /** How many changes aren't confirmed yet;  reactive. */
  count: Accessor<number>
  /** Is anything not confirmed yet?  Reactive. */
  hasPending: Accessor<boolean>
  /** Resolves once everything waiting has gone through:  `true`, or `false` if some was refused.  NEVER rejects. */
  saved(): Promise<boolean>
}

/****************
 * ### `createConflicts()`
 * What needs a person, across every place, newest last, as ONE Solid list:  the four listeners `Places` has, in one.
 * - `"merged"`:  someone else saved the same field meanwhile;  yours won, and theirs is kept here (`useTheirs()`)
 * - `"refused"`:  the place said no;  what was shown went back (`retry()`)
 * - `"text lost"`:  someone else's change replaced your long text, kept here (`useMine()`)
 * - `"deleted"`:  someone deleted what you were changing (`restore()`)
 * - Each goes from the list once it's taken up, or `dismiss()`ed.
 * - The same list for every caller with these places;  what was raised before anyone listened is in it.
 * - A Solid app draws its own notices from it:  Spell's Retry, Show Me and Use Theirs notices are the program's.
 ****************/
export function createConflicts(places: Places): Accessor<PlaceProblem[]> {
  const hub = hubFor(places)
  return () => {
    hub.problemsTracker.track()
    return hub.problems
  }
}

/** One thing that needs a person:  `createConflicts()`. */
export type PlaceProblem =
  | { kind: "merged"; conflict: PlaceConflict; useTheirs(): void; dismiss(): void }
  | { kind: "refused"; failure: PlaceWriteFailure; retry(): void; dismiss(): void }
  | { kind: "text lost"; lost: PlaceLostText; useMine(): void; dismiss(): void }
  | { kind: "deleted"; deleted: PlaceThingDeleted; restore(): void; dismiss(): void }

/****************
 * ### `PlacesHub`
 * What this file hears from one `Places`, once:  its problems, its refusals, and when each place's pending changes move.
 * - Made on first use, and kept as long as the `Places` is (a `WeakMap`):  its listeners are never stopped.
 * - Its trackers tell Solid's readers;  NEVER a Solid signal written here, so a change heard inside a computation is safe.
 ****************/
class PlacesHub {
  /** What needs a person, newest last:  a new array each change. */
  problems: PlaceProblem[] = []
  /** Changes when `problems` does. */
  readonly problemsTracker = new Tracker()
  /** How many refusals each place has had, by name. */
  private readonly refusals = new Map<string, number>()
  /** Each place's pending changes' tracker, by name. */
  private readonly trackers = new Map<string, Tracker>()
  /** Who waits for each place's next change, by name. */
  private readonly waiting = new Map<string, (() => void)[]>()

  constructor(private readonly places: Places) {
    places.onConflict((conflict) =>
      this.raise({ kind: "merged", conflict, useTheirs: () => conflict.useTheirs(), dismiss: () => {} })
    )
    places.onWriteFailed((failure) => {
      this.refusals.set(failure.placeName, this.refusalsOf(failure.placeName) + 1)
      this.raise({ kind: "refused", failure, retry: () => failure.retry(), dismiss: () => {} })
    })
    places.onLost((lost) => this.raise({ kind: "text lost", lost, useMine: () => lost.useMine(), dismiss: () => {} }))
    places.onThingDeleted((deleted) =>
      this.raise({ kind: "deleted", deleted, restore: () => deleted.restore(), dismiss: () => {} })
    )
    places.onRows(({ placeName }) => this.pendingChanged(placeName))
  }

  /** How many refusals `placeName` has had since this heard. */
  refusalsOf(placeName: string): number {
    return this.refusals.get(placeName) ?? 0
  }

  /** The tracker of `placeName`'s pending changes, following where its saving stands from its first use. */
  pendingTracker(placeName: string): Tracker {
    let tracker = this.trackers.get(placeName)
    if (tracker) return tracker
    this.trackers.set(placeName, (tracker = new Tracker()))
    this.places.pendingFor(placeName).onStateChange(() => this.pendingChanged(placeName))
    return tracker
  }

  /** `placeName`'s pending changes may have moved:  who reads them, and who waits, hear. */
  pendingChanged(placeName: string): void {
    this.trackers.get(placeName)?.changed()
    for (const done of this.waiting.get(placeName)?.splice(0) ?? []) done()
  }

  /** Call `done` once `placeName`'s pending changes next move. */
  nextChange(placeName: string, done: () => void): void {
    this.pendingTracker(placeName)
    let waiting = this.waiting.get(placeName)
    if (!waiting) this.waiting.set(placeName, (waiting = []))
    waiting.push(done)
  }

  /** `problem` needs a person:  in the list, newest last, until it's taken up or dismissed. */
  private raise(problem: PlaceProblem): void {
    const goes = () => this.forget(problem)
    const takeUp = (take: () => void) => () => (goes(), take())
    problem.dismiss = goes
    if (problem.kind === "merged") problem.useTheirs = takeUp(problem.useTheirs)
    else if (problem.kind === "refused") problem.retry = takeUp(problem.retry)
    else if (problem.kind === "text lost") problem.useMine = takeUp(problem.useMine)
    else /* if (problem.kind === "deleted") */ problem.restore = takeUp(problem.restore)
    this.problems = [...this.problems, problem]
    this.problemsTracker.changed()
  }

  /** `problem` is dealt with. */
  private forget(problem: PlaceProblem): void {
    if (!this.problems.includes(problem)) return
    this.problems = this.problems.filter((each) => each !== problem)
    this.problemsTracker.changed()
  }
}

/** Each `Places`' hub. */
const hubs = new WeakMap<Places, PlacesHub>()

/** `places`' hub, made on first use. */
function hubFor(places: Places): PlacesHub {
  let hub = hubs.get(places)
  if (!hub) hubs.set(places, (hub = new PlacesHub(places)))
  return hub
}

// oxlint-disable-next-line react-hooks/rules-of-hooks -- the trackers' `useSolid()` is no React hook
useSolid({ createSignal, getObserver, flush } as unknown as SolidForTrackers)
