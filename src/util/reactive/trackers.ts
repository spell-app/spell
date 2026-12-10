/**
 * Trackers:  the small SYNCHRONOUS reactive core under spell state -- `Observable`, `Thing`, the editor.
 * - Why not Solid signals for the values:  Solid 2 stages writes (a read right after a write sees the OLD value until a
 *   flush), and spell is imperative -- `set x to 1` then `print x` must print 1.  Measured:  `guides/solid/solid-2.html` §2.
 * - The truth is each object's record (a `Map`, see `extend.ts`), read and written synchronously:
 *   the ONE copy of each value.
 * - A tracker holds no value.  It knows who read it, and tells them when it changed:
 *   - a Solid computation (a memo, an effect's compute, a JSX expression) through the tracker's own Solid signal,
 *     value-less, made on its first read inside one (`linkTracker()`):  Solid follows it natively
 *   - plain code (`observe()`, a `Derived` value, `sourcesReadBy()`) through the tracker's own list of readers
 * - Push-pull with an equality cutoff, for plain readers:
 *   a write marks direct readers READER_DIRTY and everything further down READER_CHECK;
 *   a READER_CHECK reader re-validates by pulling its derived sources, and only re-runs if one REALLY changed.
 *   - A derived value tells ITS Solid readers through a signal of its own, after a microtask check,
 *     only if its value moved (`Derived.tell()`).
 * - `spell/util` imports no Solid:  the host hands its Solid in, once (`useSolid()`).
 *   A Solid computation that reads no tracker pays nothing.
 * - A drawing that writes what it read never wakes itself (`guardedDrawing()`, "lean"),
 *   and a computation's second write to one tracker before things settle is skipped, with a dev warning
 *   (`refusesWrite()`, "refuse"):  epic `solid-2-final` P25, the epic's `research/engine-b.md`.
 *
 * ONE context per page, on `globalThis`:  every copy of this module shares it.
 * - A page holds several copies:  the app's own `spell/util`, plus each `spell-runtime.js` (one per `<spell-viewer>`, see
 *   the app's `runner/spellRuntime.ts`).  A Solid computation reads trackers of ALL of them, so they must share
 *   the "who's reading now" slot, the pending checks, the page's Solid and the guard's state.
 * - Hence duck-typing across copies:  a source is `{ subs, version, signal, refresh?, tell? }`, never checked with
 *   `instanceof`.
 * - NOTE: `CONTEXT_VERSION` guards the shape:  bump it when `TrackersContext` changes, so two builds never share a
 *   context they read differently.
 */

////////////////
// ## The page's context
////////////////

/** Shape version of `TrackersContext` -- see the header. */
const CONTEXT_VERSION = 5

/** Key of the page's `TrackersContext` on `globalThis`. */
const CONTEXT_KEY = Symbol.for("spell:trackers")

/** The page's context, shared by every copy of this module -- see the header. */
export const trackersContext: TrackersContext = sharedContext()

/** The reader collecting inside `untrackReads()`:  it links nothing. */
const NOBODY: TrackerReader = { srcs: new Map(), mark() {} }

/** Each tracker's Solid signal:  value-less, every write a change, written inside a computation on purpose. */
const SIGNAL_OPTIONS = { equals: false, ownedWrite: true } as const

////////////////
// ## Solid
////////////////

/**
 * Hand the page's Solid to the trackers:  every Solid computation then follows the trackers it reads.
 * - The HOST calls it (the editor, a runner, `<spell-viewer>`), once, before it draws anything that reads spell state:
 *   `useSolid({ createSignal, getObserver, flush })` from `solid-js`.
 *   `util` and `core` never import Solid, so `spell-runtime.js` holds none.
 * - Kept in the page's shared context, so every `spell-runtime.js` copy's trackers use the page's one Solid.
 * - A second call with the same Solid does nothing, but add its `action` if the first had none;
 *   with another Solid, it warns and keeps the first:  one Solid per page.
 * - SIDE EFFECT:  `flushTrackers()` (`core.flush()`) now also calls this Solid's `flush()`.
 */
export function useSolid(solid: SolidForTrackers): void {
  const context = trackersContext
  if (!context.solid) {
    context.solid = solid
    return
  }
  if (context.solid.createSignal === solid.createSignal) {
    // the same Solid, handed in again with more of it:  a host that runs actions after Spell UI handed it in
    if (!context.solid.action && solid.action) {
      context.solid = { ...context.solid, action: solid.action, createOptimistic: solid.createOptimistic }
    }
    return
  }
  console.warn(
    "useSolid():  this page already hands the trackers another Solid;  keeping the first (one Solid per page)"
  )
}

/** The bits of Solid (`solid-js`) the trackers need -- typed here, so `util` never imports Solid. */
export type SolidForTrackers = {
  /** `solid-js`'s `createSignal`:  each tracker's value-less signal. */
  createSignal(value: undefined, options: { equals: false; ownedWrite: true }): TrackerSignal
  /** `solid-js`'s `getObserver`:  the computation running now, if any. */
  getObserver(): unknown
  /** `solid-js`'s `flush`. */
  flush(): void
  /**
   * `solid-js`'s `action`:  what a program's action runs inside, so the screen shows its writes together when it ends
   * (core's `Steps`, epic `solid-2-final` P27).
   * - Optional:  a host that runs no program (a page with only Spell UI on it) leaves it out.
   */
  action?<Args extends unknown[], R>(
    run: (...args: Args) => Generator<unknown, R, unknown>
  ): (...args: Args) => Promise<R>
  /**
   * `solid-js`'s `createOptimistic`:  the page's "a program's action is running" guess, `actionRunning()`,
   * set as a held action starts and back by itself when it ends -- see `Steps.held()`.
   * - Optional, with `action`.
   */
  createOptimistic?(value: boolean): readonly [() => boolean, (value: boolean) => unknown]
}

/** A tracker's Solid signal:  `[read, write]`, value-less. */
export type TrackerSignal = readonly [() => unknown, (value?: undefined) => unknown]

////////////////
// ## Tracking
////////////////

/**
 * Is anyone following reads right now:  a plain reader, a derived value, or a Solid computation?
 * Cheap test before linking, e.g. in `getProp()`.
 * - NOTE: `false` inside `untrackReads()` and Solid's `untrack()`, and outside any reader.
 */
export function isTracking(): boolean {
  const context = trackersContext
  const observer = context.solid === null ? null : context.solid.getObserver()
  if (observer !== null && observer !== context.collectorObserver) return true
  return context.collector !== null && context.collector !== NOBODY
}

/**
 * `source` is being read:  whoever is reading follows it.
 * - A plain reader or derived value collecting (`trackReads()`):  it's linked, with the version it saw.
 * - Else a Solid computation:  it reads `source`'s signal, made now if it has none.
 *   - Inside a guarded drawing (`guardedDrawing()`), the drawing reads it once it's done,
 *     so a write it makes meanwhile never wakes it.
 * - A Solid computation run INSIDE a plain reader's run is told apart by its observer:  its reads are its own.
 */
export function linkTracker(source: TrackerSource): void {
  const context = trackersContext
  const reader = context.collector
  const solid = context.solid
  const observer = solid === null ? null : solid.getObserver()
  if (reader !== null && observer === context.collectorObserver) {
    if (reader === NOBODY) return
    ;(source.subs ??= new Set()).add(reader)
    reader.srcs.set(source, source.version)
    return
  }
  if (observer === null) return
  const drawing = context.drawing
  if (drawing !== null && drawing.observer === observer) drawing.reads.push(source)
  else readSignal(source, solid!)
}

/** Forget everything `reader` read:  before it reads again, or when it's disposed. */
export function unlinkTrackers(reader: TrackerReader): void {
  for (const source of reader.srcs.keys()) source.subs?.delete(reader)
  reader.srcs.clear()
}

/**
 * Run `fn` with `reader` collecting what it reads -- forgetting what it read last time first.
 * - Nests:  the outer reader collects again once `fn` returns, or throws.
 * - What `fn` reads is `reader`'s alone, even inside a Solid computation:  e.g. a derived value's sources.
 */
export function trackReads<T>(reader: TrackerReader, fn: () => T): T {
  unlinkTrackers(reader)
  return collecting(reader, fn)
}

/** Run `fn` with nobody collecting:  what it reads isn't a dependency of the reader running now, Solid's included. */
export function untrackReads<T>(fn: () => T): T {
  return collecting(NOBODY, fn)
}

/**
 * Run `show` for what only SHOWS a value and needs nothing from it, e.g. an element mirroring its thing's properties
 * as attributes for the browser's inspector.
 * - A reader still follows what it reads:  so what's shown stays true.
 * - But it doesn't count as needing the value:  see `PropInfo.whenUnset`, `isOnlyShowing()`.
 */
export function whileOnlyShowing<T>(show: () => T): T {
  const outer = trackersContext.isOnlyShowing
  trackersContext.isOnlyShowing = true
  try {
    return show()
  } finally {
    trackersContext.isOnlyShowing = outer
  }
}

/** Is what's reading now only showing it?  See `whileOnlyShowing()`. */
export function isOnlyShowing(): boolean {
  return trackersContext.isOnlyShowing
}

/**
 * Every source `read()` read, all the way down:  a derived value it read, and what that read.
 * - For a question about what a value depends on (`Places.originOf()`), never for reacting:  nothing stays linked.
 * - It sees only what this run read:  a branch not taken isn't there.
 * - A Solid memo's value isn't a source:  what the memo read stays its own.
 * - throws what `read()` throws
 */
export function sourcesReadBy(read: () => unknown): Set<TrackerSource> {
  const reader: TrackerReader = { srcs: new Map(), mark() {} }
  const sources = new Set<TrackerSource>()
  try {
    trackReads(reader, read)
    const toVisit = [...reader.srcs.keys()]
    for (let source = toVisit.pop(); source; source = toVisit.pop()) {
      if (sources.has(source)) continue
      sources.add(source)
      const inner = (source as Partial<TrackerReader>).srcs
      if (inner) toVisit.push(...inner.keys())
    }
    return sources
  } finally {
    unlinkTrackers(reader)
  }
}

/**
 * Did any source `reader` read change since?  Brings derived sources up to date first (the "pull").
 * - Stops at the first change:  `reader` re-runs anyway, and re-reads the rest.
 */
export function sourcesChanged(reader: TrackerReader): boolean {
  for (const [source, seen] of reader.srcs) {
    source.refresh?.()
    if (source.version !== seen) return true
  }
  return false
}

////////////////
// ## The guard:  a drawing never wakes itself
////////////////

/**
 * `draw`, guarded:  a write it makes to what it read never runs it again ("lean", engine-b.md's guard).
 * - Why:  Solid 2 (since rc.23) runs a computation again when it writes a signal it read in the same run,
 *   so a drawing that writes `count + 1` would run forever.  Today's programs almost never do;  one that does
 *   now draws once, as before.
 * - How:  while `draw` runs, the trackers it reads are only noted;  once it's done, it reads their signals.
 *   A write meanwhile told every OTHER reader, but this one hadn't linked yet:  only someone else's change runs it again.
 *   - A derived value it read is brought up to date and tells its other readers first (`Derived.tell()`),
 *     so a write to its source doesn't run it again either.
 * - Only where it's wrapped:  core's `h()` (each live value), `drawThing()` / `@drawn`, the editor's `memoOf()`.
 *   Any other computation that writes what it read runs twice, and the backstop stops it (`refusesWrite()`).
 * - Keeps `draw`'s arity:  a zero-argument function stays one (Solid's `h()` reads those as getters).
 * - Outside a Solid computation it's just `draw`.
 */
export function guardedDrawing<Draw extends (previous?: any) => any>(draw: Draw): Draw {
  const guarded = (previous?: unknown): ReturnType<Draw> => {
    const context = trackersContext
    const solid = context.solid
    const observer = solid === null ? null : solid.getObserver()
    if (observer === null) return draw(previous)
    const outer = context.drawing
    const run: GuardedRun = { observer, reads: [] }
    context.drawing = run
    try {
      return draw(previous)
    } finally {
      context.drawing = outer
      for (const source of run.reads) {
        source.refresh?.()
        source.tell?.()
        readSignal(source, solid!)
      }
    }
  }
  return (draw.length === 0 ? () => guarded() : guarded) as Draw
}

/**
 * Would a write to `source` now be the running computation's SECOND to it, before things settle?
 * Then it's skipped:  the backstop that stops two drawings feeding each other, or an unguarded one writing a new
 * value every run ("refuse").
 * - Call BEFORE anything hears of the write (`noteSetting()`, `noteItems()`):
 *   else undo, places and `when it changes` would hear a write that never happened.
 * - Only inside a Solid computation, and only for a tracker a computation follows:
 *   event handlers, actions, places and effects' applies write as always.
 * - SIDE EFFECT:  a dev warning naming `name`, once per tracker until things settle.
 * - "Settle":  the microtask after the first write, or `flushTrackers()`.
 */
export function refusesWrite(source: TrackerSource, name: string): boolean {
  const context = trackersContext
  if (source.signal === null || context.written === null || context.solid === null) return false
  const observer = context.solid.getObserver()
  if (observer === null || !context.written.get(observer)?.has(source)) return false
  if (!import.meta.env?.PROD && !context.warned.has(source)) {
    context.warned.add(source)
    console.warn(
      `A drawing changes its "${name}" every time it draws:  the change is skipped from its second time on, so it ` +
        `can't go on forever.  Change it in an action, or in "when ... changes", instead.`
    )
  }
  return true
}

/** `source` was just written:  note who wrote it, for `refusesWrite()`.  Only inside a Solid computation. */
function noteWritten(context: TrackersContext, source: TrackerSource): void {
  const observer = context.solid!.getObserver()
  if (observer === null) return
  if (context.written === null) {
    context.written = new Map()
    queueMicrotask(forgetWrites)
  }
  let mine = context.written.get(observer)
  if (!mine) context.written.set(observer, (mine = new Set()))
  mine.add(source)
}

/** Things settled:  forget who wrote what -- see `refusesWrite()`. */
function forgetWrites(): void {
  trackersContext.written = null
  trackersContext.warned.clear()
}

/**
 * `source` REALLY changed:  tell its Solid readers (its signal), and mark its plain readers.
 * - What `Tracker.changed()` does;  a derived value tells through `Derived.tell()`.
 */
export function sourceChanged(source: TrackerSource): void {
  const context = trackersContext
  const signal = source.signal
  if (signal !== null && !isWrittenBySoleReader(context, source)) {
    noteWritten(context, source)
    signal[1]()
  }
  const subs = source.subs
  if (subs !== null && subs.size) for (const reader of [...subs]) reader.mark(READER_DIRTY)
}

/**
 * Is the Solid computation writing `source` now the only one that has read it (`readSignal()`)?
 * - Then its signal isn't written:  the writer reads its own write at once (the record is the truth), and nobody else
 *   in Solid follows it.  Written, Solid would run the writer again, for a write it made itself.
 * - Why:  a worked-out property that makes a NEW list and checks it as it fills it (`if places does not include spot`,
 *   then `add spot to places`) reads the list's items, then writes them, each run on a new list:  the guard's
 *   backstop (`refusesWrite()`), a SECOND write to one tracker, never stopped it, and the page froze.
 * - Anyone else reading it since, a reader from before, or a write from outside a computation:  written, as always.
 */
function isWrittenBySoleReader(context: TrackersContext, source: TrackerSource): boolean {
  const soleReader = source.soleReader
  if (!soleReader) return false
  const observer = context.solid?.getObserver() ?? null
  return observer !== null && soleReader.deref() === observer
}

////////////////
// ## Checks and flushing
////////////////

/**
 * Check `reader` on a microtask:  only derived values it read MAY have changed -- see `Reaction.mark()`.
 * - ONE microtask for every check queued before it runs.
 */
export function scheduleTrackerCheck(reader: CheckableReader): void {
  const context = trackersContext
  context.pending.add(reader)
  if (context.checkScheduled) return
  context.checkScheduled = true
  queueMicrotask(runTrackerChecks)
}

/** Forget a check `scheduleTrackerCheck()` queued, e.g. as its reader is disposed. */
export function cancelTrackerCheck(reader: CheckableReader): void {
  trackersContext.pending.delete(reader)
}

/** Run every check queued so far -- see `scheduleTrackerCheck()`. */
export function runTrackerChecks(): void {
  const context = trackersContext
  context.checkScheduled = false
  if (!context.pending.size) return
  const readers = [...context.pending]
  context.pending.clear()
  for (const reader of readers) reader.check()
}

/**
 * Settle spell state's readers NOW:  run pending derived checks, THEN the page's Solid `flush()`.
 * - `core.flush()`.  Tests and imperative code call this, NEVER Solid's `flush()` directly:  a Solid
 *   computation reading only a derived value hears of a change on a microtask -- see `scheduleTrackerCheck()`.
 * - Things settle:  the guard forgets who wrote what (`refusesWrite()`).
 * - NEVER inside a Solid `action`, effect apply or `onSettled`:  Solid's own rule for its `flush()`.
 *   - Except a program's held action (`Steps.held()`):  there it runs the checks, and leaves Solid alone,
 *     which refuses a flush inside an action (`FLUSH_IN_ACTION`):  the screen has its writes when the action ends.
 */
export function flushTrackers(): void {
  forgetWrites()
  runTrackerChecks()
  if (!trackersContext.heldTurns) trackersContext.solid?.flush()
}

////////////////
// ## Held runs:  the board as it was, until the action ends
////////////////

/** What `heldBefore()` gives for a value nobody's holding. */
export const NOT_HELD: unique symbol = Symbol("not held")

/**
 * SIDE EFFECT:  `target`'s `property` is changing in a held run's turn (`Steps.held()`):  keep what it was, the first time,
 * so a Solid reader that runs mid-action for another reason reads that (`heldBefore()`).
 * - `was`:  its value before;  `NOT_HELD` when it had none.
 * - Nothing outside a held turn, once the last held run has ended, or with the switch off (`showsBefore`).
 */
export function noteHeldWrite(target: object, property: string, was: unknown): void {
  const context = trackersContext
  // the last run ended, though its turn is still flushing (`Steps`' `endTurn()`):  nothing holds it, so nothing to keep,
  // and nothing would forget it (a list a reader filled there read as never filled, until the next action)
  if (!context.heldTurns || !context.heldRuns || !context.showsBefore) return
  const before = (context.before ??= new Map())
  let values = before.get(target)
  if (!values) before.set(target, (values = new Map()))
  if (!values.has(property)) values.set(property, was)
}

/**
 * What `target`'s `property` reads as to a Solid reader running mid-action, for another reason:
 * its value before the held run changed it, so the screen never shows a half-dealt board (epic `solid-2-final` P27,
 * "the midway tear").
 * - `NOT_HELD` for anything else:  the action itself, plain code, or a value no held run changed.
 * - `source`:  the value's tracker.  SIDE EFFECT:  its Solid readers are told again as the last held run ends
 *   (`noteHeldRun()`):  one that first read it mid-action, after the action changed it, would never hear of that change
 *   (a list read as drawn, whose items the action filled first).
 * - Read only while `trackersContext.before` holds something:  costs a check of `null` otherwise.
 */
export function heldBefore(target: object, property: string, source?: TrackerSource): unknown {
  const context = trackersContext
  const values = context.before!.get(target)
  if (!values?.has(property) || context.heldTurns || !context.solid?.getObserver()) return NOT_HELD
  if (source) (context.readBefore ??= new Set()).add(source)
  return values.get(property)
}

/**
 * Is a program's held action running (`Steps.held()`)?  A Solid optimistic value:  true from its first wait, false again
 * by itself as it ends.
 * - Read in a computation, it follows:  a page can show it's busy, `aria-busy` or a progress cursor.
 * - It's also what tells Solid the screen knows of the action (`SILENT_HOLD`'s acknowledgement):
 *   a held action with a pause showed nothing for its wait, which Solid's dev build warns of.
 * - `false` with no Solid, or one with no `createOptimistic`.
 */
export function actionRunning(): boolean {
  return runningGuess()?.[0]() ?? false
}

/**
 * Is the screen held for a program's action right now (`Steps.held()`)?  Then what it changed shows when it ends,
 * or at its next pause.
 * - Plain, not followed:  for code measuring the page, e.g. a slide waiting to see where a card lands (app's `Glides`).
 * - Every runtime copy on the page shares it (the page-wide trackers context).
 */
export function isScreenHeld(): boolean {
  return trackersContext.heldRuns > 0
}

/** The page's guess `actionRunning()` reads, made on first use;  `undefined` with no `createOptimistic`. */
export function runningGuess(): TrackersContext["running"] | undefined {
  const context = trackersContext
  const make = context.solid?.createOptimistic
  if (!make) return undefined
  return (context.running ??= make(false))
}

/**
 * SIDE EFFECT:  a held run starts, or ends (`Steps.held()`):  the last to end forgets what was held, and tells the
 * Solid readers that read a value as it was (`heldBefore()`).
 */
export function noteHeldRun(running: boolean): void {
  const context = trackersContext
  context.heldRuns += running ? 1 : -1
  if (context.heldRuns) return
  context.before = null
  // what Solid readers read as it was:  now they read what it is (`heldBefore()`)
  const readBefore = context.readBefore
  context.readBefore = null
  if (readBefore) for (const source of readBefore) source.signal?.[1]()
}

////////////////
// ## Shared types
////////////////

/** Anything a reader can read:  a `Tracker`, or a `Derived` value.  `version` bumps on every REAL change. */
export type TrackerSource = {
  /** Plain readers that read it since they last re-ran, if any. */
  subs: Set<TrackerReader> | null
  /** Bumped on every real change -- readers compare it with what they saw. */
  version: number
  /** Its Solid signal, once a Solid computation read it. */
  signal: TrackerSignal | null
  /**
   * The one Solid computation that has read its signal, while only one has:  `null` once another has.
   * - Only a source that keeps one (`Tracker`):  `undefined` otherwise.  See `isWrittenBySoleReader()`.
   */
  soleReader?: WeakRef<object> | null
  /** The version its Solid readers last heard of:  a derived value's, see `Derived.tell()`. */
  told?: number
  /** Bring the value up to date, if it's derived -- see `sourcesChanged()`. */
  refresh?(): void
  /** Tell its Solid readers if its value moved since they last heard, if it's derived -- see `Derived.tell()`. */
  tell?(): void
}

/** Anything that reads sources as plain code:  a `Derived` value, or a `Reaction` (`observe()`). */
export type TrackerReader = {
  /** Each source it read since it last ran, with the version it saw. */
  srcs: Map<TrackerSource, number>
  /** A source changed (`READER_DIRTY`), or a derived source MAY have (`READER_CHECK`). */
  mark(state: ReaderState): void
}

/** What `scheduleTrackerCheck()` can queue:  it re-validates itself. */
export type CheckableReader = {
  /** Re-validate:  re-run, or tell, if a source really changed -- see `sourcesChanged()`. */
  check(): void
}

/** A reader's state:  up to date, maybe stale (a derived source may have changed), or stale. */
export type ReaderState = typeof READER_CLEAN | typeof READER_CHECK | typeof READER_DIRTY

/** Up to date. */
export const READER_CLEAN = 0
/** A derived value it read MAY have changed:  check before re-running. */
export const READER_CHECK = 1
/** A tracker it read changed:  re-run. */
export const READER_DIRTY = 2

/** A guarded drawing running -- see `guardedDrawing()`. */
type GuardedRun = {
  /** Its Solid computation. */
  observer: unknown
  /** What it read so far:  it reads their signals once it's done. */
  reads: TrackerSource[]
}

/** What every copy of this module on a page shares -- see the header. */
export type TrackersContext = {
  /** Shape version -- see `CONTEXT_VERSION`. */
  version: number
  /** The plain reader collecting right now, if any -- see `trackReads()`. */
  collector: TrackerReader | null
  /** The Solid computation running when `collector` began:  one run inside it reads for itself -- see `linkTracker()`. */
  collectorObserver: unknown
  /** Readers waiting for their check -- see `scheduleTrackerCheck()`. */
  pending: Set<CheckableReader>
  /** Is a `runTrackerChecks()` microtask queued? */
  checkScheduled: boolean
  /** The page's Solid, once a host hands it in -- see `useSolid()`. */
  solid: SolidForTrackers | null
  /** Is what's reading now only showing it?  See `whileOnlyShowing()`. */
  isOnlyShowing: boolean
  /** The guarded drawing running now, if any -- see `guardedDrawing()`. */
  drawing: GuardedRun | null
  /** What each Solid computation wrote since things last settled -- see `refusesWrite()`. */
  written: Map<unknown, Set<TrackerSource>> | null
  /** Trackers the guard warned about since things last settled. */
  warned: Set<TrackerSource>
  /** How many held runs are taking a turn now, inside the page's Solid `action()` -- see `Steps.held()`. */
  heldTurns: number
  /** How many held runs are running -- see `Steps.held()`. */
  heldRuns: number
  /**
   * While a held run runs:  each value its turns changed, as it was before, by object, then name -- see `heldBefore()`.
   * - `null` while none runs, or nothing changed.
   */
  before: Map<object, Map<string, unknown>> | null
  /**
   * The trackers of values a Solid reader read as they were (`heldBefore()`), told again as the last held run ends.
   * - Optional:  a copy of this module from before it doesn't make it.
   */
  readBefore?: Set<TrackerSource> | null
  /** Do Solid readers read what a held run changed as it was before, until it ends?  See `heldBefore()`. */
  showsBefore: boolean
  /** The page's "a program's action is running" guess, made on first use -- see `actionRunning()`. */
  running: readonly [() => boolean, (value: boolean) => unknown] | null
}

////////////////
// ## Helpers
////////////////

/** Run `fn` with `reader` collecting, in the Solid computation running now -- see `trackReads()`. */
function collecting<T>(reader: TrackerReader, fn: () => T): T {
  const context = trackersContext
  const outer = context.collector
  const outerObserver = context.collectorObserver
  context.collector = reader
  context.collectorObserver = context.solid === null ? null : context.solid.getObserver()
  try {
    return fn()
  } finally {
    context.collector = outer
    context.collectorObserver = outerObserver
  }
}

/** The running Solid computation reads `source`'s signal, made now if it has none. */
function readSignal(source: TrackerSource, solid: SolidForTrackers): void {
  let signal = source.signal
  if (signal === null) {
    signal = source.signal = solid.createSignal(undefined, SIGNAL_OPTIONS)
    // nobody in Solid had read it:  they're told only of what changes from here
    if (source.told !== undefined) source.told = source.version
    // a tracker's first Solid reader is its only one, until another reads it (`sourceChanged()`)
    if (source.soleReader !== undefined) source.soleReader = new WeakRef(solid.getObserver() as object)
  } else if (source.soleReader) {
    if (source.soleReader.deref() !== solid.getObserver()) source.soleReader = null
  }
  signal[0]()
}

/**
 * The page's `TrackersContext`:  made by the first copy of this module to load, shared by the rest.
 * - NEVER share one of another shape:  throws, rather than mis-tracking silently.
 */
function sharedContext(): TrackersContext {
  const holder = globalThis as unknown as Record<symbol, TrackersContext | undefined>
  const existing = holder[CONTEXT_KEY]
  if (existing) {
    if (existing.version !== CONTEXT_VERSION) {
      throw new Error(
        `trackers:  this page already runs trackers context v${existing.version}, this copy needs v${CONTEXT_VERSION} -- ` +
          `two incompatible builds of spell/util on one page.`
      )
    }
    return existing
  }
  const context: TrackersContext = {
    version: CONTEXT_VERSION,
    collector: null,
    collectorObserver: null,
    pending: new Set(),
    checkScheduled: false,
    solid: null,
    isOnlyShowing: false,
    drawing: null,
    written: null,
    warned: new Set(),
    heldTurns: 0,
    heldRuns: 0,
    before: null,
    readBefore: null,
    showsBefore: true,
    running: null
  }
  Object.defineProperty(holder, CONTEXT_KEY, { value: context })
  return context
}
