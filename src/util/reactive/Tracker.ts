import { linkTracker, sourceChanged, type TrackerReader, type TrackerSignal, type TrackerSource } from "./trackers"

/**
 * A tracker:  ONE reactive slot, e.g. a property of one object, or the key set of its record.
 * - Holds no value:  the value lives in its object's record (see `extend.ts`).  A tracker only knows who read it.
 * - `track()` where the value is read, `changed()` after a REAL change -- callers skip `===` writes first.
 * - Its Solid signal is made on the first read inside a Solid computation:  until then it costs three fields.
 */
export class Tracker implements TrackerSource {
  /** Plain readers that read it since they last re-ran (`observe()`, a derived value), if any. */
  subs: Set<TrackerReader> | null = null
  /** Bumped by each `changed()`. */
  version = 0
  /** Its value-less Solid signal, once a Solid computation read it. */
  signal: TrackerSignal | null = null
  /** The one Solid computation that has read its signal, while only one has -- see `TrackerSource`. */
  soleReader: WeakRef<object> | null = null

  /** Its value's being read:  whoever is reading now follows it -- see `linkTracker()`. */
  track(): void {
    linkTracker(this)
  }

  /**
   * Its value REALLY changed:  its Solid readers run again on Solid's schedule, its plain readers are told now.
   * - Call ONLY for a real change -- `setProp()` already skips `===` writes.
   * - SIDE EFFECT:  a derived value reading it goes stale;  an `observe()` reading it runs again at once.
   */
  changed(): void {
    this.version++
    sourceChanged(this)
  }
}
