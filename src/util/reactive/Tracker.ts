import { READER_DIRTY, linkTracker, type TrackerReader, type TrackerSource } from "./trackers"

/**
 * A tracker:  ONE reactive slot, e.g. a property of one object, or the key set of its record.
 * - Holds no value:  the value lives in its object's record (see `extend.ts`).  A tracker only knows who read it.
 * - `track()` where the value is read, `changed()` after a REAL change -- callers skip `===` writes first.
 */
export class Tracker implements TrackerSource {
  /** Readers that read it since they last re-ran. */
  subs = new Set<TrackerReader>()
  /** Bumped by each `changed()`. */
  version = 0

  /** Its value's being read:  the reader collecting now, if any, depends on it. */
  track(): void {
    linkTracker(this)
  }

  /**
   * Its value REALLY changed:  every reader that read it is `READER_DIRTY`.
   * - Call ONLY for a real change -- `setProp()` already skips `===` writes.
   * - SIDE EFFECT:  readers react synchronously -- a Solid computation is scheduled, a derived value goes stale.
   */
  changed(): void {
    this.version++
    if (!this.subs.size) return
    for (const reader of [...this.subs]) reader.mark(READER_DIRTY)
  }
}
