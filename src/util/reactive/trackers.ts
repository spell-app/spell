/**
 * Trackers:  the small SYNCHRONOUS reactive core under spell state -- `Observable`, `Thing`, the editor.
 * - Why not Solid signals:  Solid 2 stages writes (a read right after a write sees the OLD value until a flush), and
 *   spell is imperative -- `set x to 1` then `print x` must print 1.  Measured:  `guides/solid/solid-2.html` §2.
 * - The truth is each object's record (a `Map`, see `extend.ts`), read and written synchronously.  Trackers only say WHO
 *   read WHAT, and tell them when it changes.
 * - Push-pull with an equality cutoff:  a write marks direct readers READER_DIRTY and everything further down READER_CHECK;  a
 *   READER_CHECK reader re-validates by pulling its derived sources, and only re-runs if one REALLY changed.
 * - Readers are `Reaction`s:  one per Solid computation (the host's bridge, see `bridgeSolid()`), or per
 *   `observe()`.  Derived values (`Derived`) are both reader and source.
 *
 * ONE context per page, on `globalThis`:  every copy of this module shares it.
 * - A page holds several copies:  the app's own `spell/util`, plus each `spell-runtime.js` (one per `<spell-viewer>`, see
 *   `packages/app/src/runner/spellRuntime.ts`).  A Solid computation reads trackers of ALL of them, so they must share
 *   the "who's reading now" slot, the pending checks and the host's flush.
 * - Hence duck-typing across copies:  a source is `{ subs, version, refresh? }`, never checked with `instanceof`.
 * - NOTE: `CONTEXT_VERSION` guards the shape:  bump it when `TrackersContext` changes, so two builds never share a
 *   context they read differently.
 */

////////////////
// ## The page's context
////////////////

/** Shape version of `TrackersContext` -- see the header. */
const CONTEXT_VERSION = 3

/** Key of the page's `TrackersContext` on `globalThis`. */
const CONTEXT_KEY = Symbol.for("spell:trackers")

/** The page's context, shared by every copy of this module -- see the header. */
export const trackersContext: TrackersContext = sharedContext()

////////////////
// ## Tracking
////////////////

/**
 * Is a reader collecting right now?  Cheap test before linking, e.g. in `getProp()`.
 * - NOTE: `false` inside `untrackReads()`, and outside any reader.
 */
export function isTracking(): boolean {
  return trackersContext.collector !== null
}

/** Subscribe the current reader to `source`, remembering the version it saw.  No reader:  nothing. */
export function linkTracker(source: TrackerSource): void {
  const reader = trackersContext.collector
  if (!reader) return
  source.subs.add(reader)
  reader.srcs.set(source, source.version)
}

/** Forget everything `reader` read:  before it reads again, or when it's disposed. */
export function unlinkTrackers(reader: TrackerReader): void {
  for (const source of reader.srcs.keys()) source.subs.delete(reader)
  reader.srcs.clear()
}

/**
 * Run `fn` with `reader` collecting what it reads -- forgetting what it read last time first.
 * - Nests:  the outer reader collects again once `fn` returns, or throws.
 */
export function trackReads<T>(reader: TrackerReader, fn: () => T): T {
  unlinkTrackers(reader)
  const outer = trackersContext.collector
  trackersContext.collector = reader
  try {
    return fn()
  } finally {
    trackersContext.collector = outer
  }
}

/** Run `fn` with nobody collecting:  what it reads isn't a dependency of the reader running now. */
export function untrackReads<T>(fn: () => T): T {
  const outer = trackersContext.collector
  trackersContext.collector = null
  try {
    return fn()
  } finally {
    trackersContext.collector = outer
  }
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
 * Settle spell state's readers NOW:  run pending derived checks, THEN each host's own flush, e.g. Solid's
 * `flush()`.
 * - `core.flush()`.  Tests and imperative code call this, NEVER Solid's `flush()` directly:  a Solid
 *   computation reading only a derived value hears of a change on a microtask -- see `scheduleTrackerCheck()`.
 * - NEVER inside a Solid `action`, effect apply or `onSettled`:  Solid's own rule for its `flush()`.
 */
export function flushTrackers(): void {
  runTrackerChecks()
  for (const hostFlush of trackersContext.hostFlushes) hostFlush()
}

/**
 * Have `flushTrackers()` call `hostFlush` too, e.g. Solid's `flush()` -- see `bridgeSolid()`.
 * - Once per function:  it's a `Set`.
 */
export function addHostFlush(hostFlush: () => void): void {
  trackersContext.hostFlushes.add(hostFlush)
}

////////////////
// ## Shared types
////////////////

/** Anything a reader can read:  a `Tracker`, or a `Derived` value.  `version` bumps on every REAL change. */
export type TrackerSource = {
  /** Readers that read it since they last re-ran. */
  subs: Set<TrackerReader>
  /** Bumped on every real change -- readers compare it with what they saw. */
  version: number
  /** Bring the value up to date, if it's derived -- see `sourcesChanged()`. */
  refresh?(): void
}

/** Anything that reads sources:  a `Derived` value, or a `Reaction`. */
export type TrackerReader = {
  /** Each source it read since it last ran, with the version it saw. */
  srcs: Map<TrackerSource, number>
  /** A source changed (`READER_DIRTY`), or a derived source MAY have (`READER_CHECK`). */
  mark(state: ReaderState): void
}

/** A reader `scheduleTrackerCheck()` can queue:  it re-validates itself. */
export type CheckableReader = TrackerReader & {
  /** Re-validate:  re-run if a source really changed -- see `sourcesChanged()`. */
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

/** What every copy of this module on a page shares -- see the header. */
export type TrackersContext = {
  /** Shape version -- see `CONTEXT_VERSION`. */
  version: number
  /** The reader collecting right now, if any -- see `trackReads()`. */
  collector: TrackerReader | null
  /** Readers waiting for their check -- see `scheduleTrackerCheck()`. */
  pending: Set<CheckableReader>
  /** Is a `runTrackerChecks()` microtask queued? */
  checkScheduled: boolean
  /** Each host's own flush, e.g. Solid's -- see `flushTrackers()`. */
  hostFlushes: Set<() => void>
  /** Is what's reading now only showing it?  See `whileOnlyShowing()`. */
  isOnlyShowing: boolean
  /** Each Solid's `enableExternalSource` we've bridged, so we bridge each once -- see `bridgeSolid()`. */
  bridged: WeakSet<Function>
}

////////////////
// ## Helpers
////////////////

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
    pending: new Set(),
    checkScheduled: false,
    hostFlushes: new Set(),
    isOnlyShowing: false,
    bridged: new WeakSet()
  }
  Object.defineProperty(holder, CONTEXT_KEY, { value: context })
  return context
}
