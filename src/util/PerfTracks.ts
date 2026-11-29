/****************
 * ### `PerfTracks`
 * Spell's tracks in Chrome's Performance panel:  each place read, each write sent, and each person's action, as a
 * span of its own, beside Solid's (epic `solid-2-final` P39, TLDR 85).
 *
 * ```ts
 * const done = PerfTracks.start("Places", `read ${placeName} ${collection}`)
 * ...
 * done({ rows: 12 })        // or done({ failed: "offline" })
 * ```
 *
 * - Record a trace in the Performance panel:  a "Spell" group shows its tracks, `Places` and `Actions`;
 *   a slow load or action is a long bar, its tooltip what it was.
 * - Painted in a dev build in a browser (the editor, a docs page served by the page server), or once `enable()` is
 *   called (an observe build, a test);  anywhere else `start()` costs one check, and paints nothing.
 * - The first span turns Solid's own tracks on too, so its `Async` and `Effects` tracks sit beside them:
 *   the host hands in Solid's `enablePerformanceTracks()` (`takeSolidTracks()`, the app's `solidTracks.ts`, in the editor's and the run page's entries),
 *   as it hands the trackers its Solid:  util never imports Solid.  A no-op in a production build.
 * - Each span is a User Timing measure (Chrome's `detail.devtools`), cleared as soon as it's painted:
 *   other tools reading measures see them too, but nothing piles up.
 * - Plain DOM only:  places (`PlaceReads`, `PendingChanges`) and the program's action queue (`ActionQueue`) use it,
 *   and know nothing of the panel.
 ****************/
export class PerfTracks {
  /** Painting, whatever the build:  `enable()`. */
  private static isForced = false

  /** Solid's `enablePerformanceTracks()`, handed in by the host (`takeSolidTracks()`). */
  private static enableSolidTracks: (() => () => void) | undefined

  /** Solid's tracks, once turned on:  what turns them off. */
  private static solidRelease: (() => void) | undefined

  /** SIDE EFFECT:  the first span painted turns Solid's tracks on too, with `enable`, Solid's `enablePerformanceTracks`. */
  static takeSolidTracks(enable: () => () => void): void {
    PerfTracks.enableSolidTracks = enable
  }

  /** Does a span paint now? */
  static get isOn(): boolean {
    return PerfTracks.isForced || (IS_DEV_BUILD && typeof document !== "undefined")
  }

  /** Paint spans in any build, from now on;  returns what stops it. */
  static enable(): () => void {
    PerfTracks.isForced = true
    return () => {
      PerfTracks.isForced = false
      PerfTracks.solidRelease?.()
      PerfTracks.solidRelease = undefined
    }
  }

  /**
   * A span on `track`, from now until the function it returns is called, with what it found (`details`).
   * - `details.failed`:  painted red, saying why
   * - only its first call paints:  a later one (a failure's, then the end's) does nothing
   * - NEVER throws;  off (`isOn`):  a function that does nothing
   */
  static start(track: SpellTrack, label: string): (details?: SpanDetails) => void {
    if (!PerfTracks.isOn || typeof performance?.measure !== "function") return NOTHING
    PerfTracks.solidRelease ??= PerfTracks.enableSolidTracks?.()
    const start = performance.now()
    let isPainted = false
    return (details = {}) => {
      if (isPainted) return
      isPainted = true
      PerfTracks.paint(track, label, start, details)
    }
  }

  /** Paint the span, then clear its measure.  NEVER throws. */
  private static paint(track: SpellTrack, label: string, start: number, details: SpanDetails): void {
    try {
      const { failed, ...rest } = details
      const properties = Object.entries(rest).map(([key, value]) => [key, String(value)])
      if (failed) properties.unshift(["failed", failed])
      const name = `${track}:  ${label}`
      performance.measure(name, {
        start,
        end: performance.now(),
        detail: {
          devtools: {
            dataType: "track-entry",
            track,
            trackGroup: TRACK_GROUP,
            color: failed ? "error" : TRACK_COLORS[track],
            tooltipText: failed ? `${label}  -- failed:  ${failed}` : label,
            properties
          }
        }
      })
      performance.clearMeasures(name)
    } catch {
      // a browser without the extension:  nothing painted
    }
  }
}

/** Spell's tracks:  a place read or a write sent, and a person's action. */
export type SpellTrack = "Places" | "Actions"

/** What a span found, shown in its tooltip and properties:  `failed`, why it failed. */
export type SpanDetails = { failed?: string } & Record<string, string | number | boolean | undefined>

/** The group Spell's tracks are in, in the Performance panel. */
const TRACK_GROUP = "Spell"

/** Each track's colour, from Chrome's palette for the panel. */
const TRACK_COLORS: Record<SpellTrack, string> = { Places: "tertiary", Actions: "primary" }

/** Is this a dev build (Vite's `import.meta.env.DEV`)? */
const IS_DEV_BUILD = !!(import.meta as { env?: { DEV?: boolean } }).env?.DEV

/** A span that paints nothing. */
const NOTHING = (): void => {}
