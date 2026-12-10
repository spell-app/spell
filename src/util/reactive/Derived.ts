import {
  READER_CHECK,
  READER_CLEAN,
  READER_DIRTY,
  linkTracker,
  scheduleTrackerCheck,
  sourcesChanged,
  trackReads,
  type CheckableReader,
  type ReaderState,
  type TrackerReader,
  type TrackerSignal,
  type TrackerSource
} from "./trackers"

/**
 * A memoized derived value -- `this.derive(name, fn)`, `@derived get x()`:  re-computed only when what it read
 * changed, and its readers re-run only when its VALUE changed (the equality cutoff, `===`).
 * - Both a source (its readers link to it) and a reader (it links to what `fn` reads).
 * - Lazy:  computed on read, never ahead.  A write only marks it, see `mark()`.
 * - Its Solid readers follow a signal of its own:  a source changed, it's checked on a microtask (or
 *   `flushTrackers()`), and tells them only if its value really moved (`tell()`).
 * - What `fn` reads is its own, even when a Solid computation reads it:  that one follows the derived value alone.
 * - Only for pure, worth-it getters (loops, list aggregates):  memoizing a cheap getter is ~2x SLOWER
 *   (`agents/solid/solid-2.md`).
 */
export class Derived<T = unknown> implements TrackerSource, TrackerReader, CheckableReader {
  /** Plain readers that read it since they last re-ran, if any. */
  subs: Set<TrackerReader> | null = null
  /** Each source `fn` read last run, with the version it saw. */
  srcs = new Map<TrackerSource, number>()
  /** Bumped when its value REALLY changes -- not on every re-compute. */
  version = 0
  /** Its value-less Solid signal, once a Solid computation read it. */
  signal: TrackerSignal | null = null
  /** The version its Solid readers last heard of -- see `tell()`. */
  told = 0
  /** Up to date, maybe stale, or stale -- see `mark()`. */
  state: ReaderState = READER_DIRTY
  /** Its value as of the last compute. */
  value!: T

  /**
   * - `fn` computes it, called with `this` ~== `self`.
   * - `self` is the object it's a property of.
   * - `equals(old, next)` true keeps the OLD value:  `version` stays, so readers don't re-run.  Default `===`.
   */
  constructor(
    private fn: (this: any) => T,
    private self: unknown,
    private equals: (old: T, next: T) => boolean = isIdentical
  ) {}

  /**
   * A source changed (`READER_DIRTY`), or a derived source MAY have (`READER_CHECK`).
   * - Passes READER_CHECK on to its own plain readers, once:  they re-validate by pulling, see `refresh()`.
   * - Its Solid readers:  it checks itself on a microtask, see `check()`.
   */
  mark(state: ReaderState): void {
    if (this.state >= state) return
    const wasClean = this.state === READER_CLEAN
    this.state = state
    if (!wasClean) return
    const subs = this.subs
    if (subs !== null && subs.size) for (const reader of [...subs]) reader.mark(READER_CHECK)
    if (this.signal !== null) scheduleTrackerCheck(this)
  }

  /**
   * Compute with `fn` from now on, if it isn't the one it has:  e.g. a getter a live edit changed (`deriveWith()`).
   * - Stale then, as when a source changed:  its next read works it out again, and its readers hear if it moved.
   */
  computeWith(fn: (this: any) => T): void {
    if (fn === this.fn) return
    this.fn = fn
    this.mark(READER_DIRTY)
  }

  /** Bring `value` up to date;  bump `version` only if the new value differs. */
  refresh(): void {
    if (this.state === READER_CHECK) this.state = sourcesChanged(this) ? READER_DIRTY : READER_CLEAN
    if (this.state !== READER_DIRTY) return
    const next = trackReads(this, () => this.fn.call(this.self))
    this.state = READER_CLEAN
    if (this.version === 0 || !this.equals(this.value, next)) {
      this.value = next
      this.version++
    }
  }

  /** A microtask after a source changed:  up to date, then its Solid readers told if its value moved. */
  check(): void {
    this.refresh()
    this.tell()
  }

  /** Tell its Solid readers if its value moved since they last heard. */
  tell(): void {
    if (this.signal === null || this.version === this.told) return
    this.told = this.version
    this.signal[1]()
  }

  /** Its value, up to date -- and whoever is reading now depends on it. */
  get(): T {
    this.refresh()
    linkTracker(this)
    return this.value
  }
}

/** `Derived`'s default equality:  `===`. */
function isIdentical(old: unknown, next: unknown): boolean {
  return old === next
}
