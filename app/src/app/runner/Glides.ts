import { flatParentFor, isScreenHeld } from "spell/util"
import { E } from "spell/ui/core"

/****************
 * ### `Glides`
 * A view that MOVES glides from where it was on screen to where it lands,
 * e.g. a card played from a tableau onto a foundation.
 *
 * - How:  note where it was, let it move, then slide it back from there (the "FLIP" technique).
 *   1. just before the move, core asks the page (`core.beforeMove`, set by `installSpellElements()`):
 *      we note where each moving thing's element is (`noteWhereThingsAre()`)
 *   2. the move draws the thing again, in its new list's element:
 *      a NEW element, which tells us it's drawn (`drawn()`)
 *   3. before the next paint, the new element starts where the old one was, and slides home (`glide()`)
 * - The slide is the element's `translate`, not its `transform`:
 *   a pile's layout may rotate its cards (`fanned`), and `translate` adds to that, where a `transform` would replace it.
 * - A list being reordered (epic `outline-spell` P30):
 *   - it notes where its items are (`noteForLater()`)
 *   - it glides them once its children are drawn again (`glideNoted()`)
 *   - which may be later:  a program running elsewhere, e.g. in Python, moves them when its patch comes
 * - A thing TURNED OVER as it moves (a card turned face up and put on the discards, in one step):
 *   it rises over everything where it was, still showing the side it showed there, for a beat (`TURN_BEAT_MS`),
 *   then turns as it glides, both in one motion (epic `editor` I100).
 *   - Its side is its element's `direction` attribute, a two sided view's (`up`, `down`):
 *     the one thing it reads of what an element draws.
 * - A move inside a program's action that holds the screen (epic `solid-2-final` P27) is drawn when the action ends,
 *   or at its next pause:  the note waits for it, measured again before each paint while the screen is held
 *   (`isScreenHeld()`, epic `solid-2-final` P33), up to `NOTE_KEPT_S` seconds.
 * - A list put in another order (a sort, a shuffle) glides its things too:  core says so as it moves them.
 * - The list a thing LEAVES keeps its gap until the thing has gone (`closeGap()`):
 *   the other elements beside it stay where they were while it waits, then slide together as it glides away.
 *   - Without it, a column's cards below a card taken from its middle jump up under it at once,
 *     and hide that it rose.
 * - None with reduced motion:  the thing just lands.
 * - STATIC and page-wide on purpose:  every runtime copy on a page shares the page's elements.
 * - Knows nothing of core:  core hands it things, and its elements say what they draw.
 ****************/
export class Glides {
  /**
   * Thing `thing` is drawn in `element`, now its latest:  if it was moving, it glides there before the next paint.
   * - SIDE EFFECT:  `element` is the one `noteWhereThingsAre()` measures next time `thing` moves.
   */
  static drawn(thing: object, element: HTMLElement): void {
    Glides.elements.set(thing, new WeakRef(element))
    if (Glides.startedAt.has(thing)) E.beforeNextPaint(() => Glides.glide(thing))
  }

  /**
   * Note where each of `things` is on screen, just before it moves -- what `core.beforeMove` calls.
   * - A thing with no element on the page is skipped:  it has nowhere to glide from.
   * - NEVER throws.
   */
  static noteWhereThingsAre(things: unknown[]): void {
    const noted = Glides.note(things)
    const moving = new Set(noted.map((thing) => Glides.elementOf(thing)))
    for (const thing of noted) {
      // where its list's other elements are, to close its gap once it has gone (`closeGap()`)
      const element = Glides.elementOf(thing)
      if (element) Glides.gapAround.set(thing, Glides.whereSiblingsAre(element, moving))
    }
    // drawn again in the same element (moved within its list):  `drawn()` never hears of it
    if (noted.length) E.beforeNextPaint(() => Glides.glideAll(noted))
  }

  /**
   * Note where each of `things` is on screen, to glide them when told (`glideNoted()`), not before the next paint:
   * a list's items, about to be reordered, maybe by a program running elsewhere.
   * - Forgotten after `NOTE_KEPT_S` seconds, if nothing glides them:  a move that changed nothing.
   * - NEVER throws.
   */
  static noteForLater(things: unknown[]): void {
    const noted = Glides.note(things)
    // never canceled, and forgetting can't throw:  the catch is only for the lint
    E.after(NOTE_KEPT_S, () => noted.forEach((thing) => Glides.startedAt.delete(thing))).catch(() => {})
  }

  /** Each of `things` noted (`noteForLater()`) slides from there to where it is now, before the next paint. */
  static glideNoted(things: unknown[]): void {
    E.beforeNextPaint(() => Glides.glideAll(things.filter((thing) => !!thing && typeof thing === "object")))
  }

  /** Note where each of `things` with an element on the page is now:  returns them -- none with reduced motion. */
  private static note(things: unknown[]): object[] {
    if (Glides.isStill) return []
    const noted: object[] = []
    for (const thing of things) {
      if (!thing || typeof thing !== "object") continue
      const element = Glides.elementOf(thing)
      if (!element?.isConnected) continue
      Glides.startedAt.set(thing, element.getBoundingClientRect())
      Glides.notedAt.set(thing, performance.now())
      Glides.gapAround.delete(thing)
      const side = element.getAttribute(SIDE_ATTRIBUTE)
      if (side) Glides.sideAt.set(thing, side)
      else Glides.sideAt.delete(thing)
      noted.push(thing)
    }
    return noted
  }

  /**
   * Slide each of `things` (`glide()`):  every one measured first, then every one started.
   * - A slide started is a style change:  a measure after it would make the browser restyle the page again,
   *   once per thing and per element beside it.
   * - An element beside two of them closes up once, for the first:  as when the second measured it mid-slide.
   * - One inside another's element (a list in a moving item) is measured after the outer one starts, as it always was:
   *   it rides inside it, so it glides from where the outer slide puts it.
   */
  private static glideAll(things: object[]): void {
    const elements = new Set(things.map((thing) => Glides.elementOf(thing)))
    const isInsideAnother = (thing: object) => {
      const element = Glides.elementOf(thing)
      for (let at = element && flatParentFor(element); at; at = flatParentFor(at)) {
        if (elements.has(at as HTMLElement)) return true
      }
      return false
    }
    const measured = things.map((thing) => (isInsideAnother(thing) ? undefined : Glides.measure(thing)))
    const closed = new Set<HTMLElement>()
    things.forEach((thing, index) => Glides.glide(thing, measured[index] ?? Glides.measure(thing), closed))
  }

  /** Where `thing`'s element is now, and each element of its gap:  `undefined` if it isn't moving or isn't on the page. */
  private static measure(thing: object): Measured | undefined {
    const element = Glides.elementOf(thing)
    if (!Glides.startedAt.has(thing) || !element?.isConnected) return undefined
    const gap = (Glides.gapAround.get(thing) ?? []).map((noted) => ({
      ...noted,
      now: noted.element.isConnected ? noted.element.getBoundingClientRect() : undefined
    }))
    return { element, to: element.getBoundingClientRect(), gap }
  }

  /**
   * Slide `thing`'s element from where it was noted to where it is now (`measured`, else measured here).
   * - `closed`:  the elements beside things that already closed up in this batch (`glideAll()`).
   * - Once:  the note is used up, so a second call does nothing.
   * - Raised above everything while it slides, so it passes over the piles between.
   */
  private static glide(thing: object, measured = Glides.measure(thing), closed = new Set<HTMLElement>()): void {
    const from = Glides.startedAt.get(thing)
    if (!from || !measured || measured.element !== Glides.elementOf(thing)) return
    const { element, to, gap } = measured
    const dx = from.left - to.left
    const dy = from.top - to.top
    // not drawn yet:  the program's action holds the screen until it ends, or pauses
    if (!dx && !dy && isScreenHeld() && performance.now() - (Glides.notedAt.get(thing) ?? 0) < NOTE_KEPT_S * 1000) {
      E.beforeNextPaint(() => Glides.glide(thing))
      return
    }
    const wasSide = Glides.sideAt.get(thing)
    Glides.startedAt.delete(thing)
    Glides.sideAt.delete(thing)
    Glides.gapAround.delete(thing)
    if (!dx && !dy) return Glides.closeGap(gap, { waitMs: 0, durationMs: GLIDE_MS, easing: GLIDE_EASING }, closed)
    const side = element.getAttribute(SIDE_ATTRIBUTE)
    if (wasSide && side && side !== wasSide) {
      Glides.closeGap(gap, { waitMs: TURN_BEAT_MS, durationMs: TURN_MS, easing: TURN_EASING }, closed)
      return Glides.turnAndGlide(element, `${dx}px ${dy}px`, wasSide, side)
    }
    Glides.closeGap(gap, { waitMs: 0, durationMs: GLIDE_MS, easing: GLIDE_EASING }, closed)
    element.animate(
      [
        { translate: `${dx}px ${dy}px`, zIndex: GLIDING_Z_INDEX },
        { translate: "0 0", zIndex: GLIDING_Z_INDEX }
      ],
      { duration: GLIDE_MS, easing: GLIDE_EASING }
    )
  }

  /**
   * `element` turned over as it moved:  raised where it was (`from`, a `translate`), showing `wasSide`, for a beat;
   * then it turns to `side` as it glides home.
   * - Its own turn (a two sided view's `transition` on `transform`) is cancelled:  this one turns it, in step with the glide.
   */
  private static turnAndGlide(element: HTMLElement, from: string, wasSide: string, side: string): void {
    for (const animation of element.getAnimations()) {
      if (animation instanceof CSSTransition && animation.transitionProperty === "transform") animation.cancel()
    }
    const beat = TURN_BEAT_MS / (TURN_BEAT_MS + TURN_MS)
    element.animate(
      [
        { offset: 0, translate: from, transform: turnedTo(wasSide), zIndex: GLIDING_Z_INDEX },
        { offset: beat, translate: from, transform: turnedTo(wasSide), zIndex: GLIDING_Z_INDEX, easing: TURN_EASING },
        { offset: 1, translate: "0 0", transform: turnedTo(side), zIndex: GLIDING_Z_INDEX }
      ],
      { duration: TURN_BEAT_MS + TURN_MS }
    )
  }

  /**
   * Where each element beside `element` is now, in the list it's about to leave:  its gap, for `closeGap()`.
   * - Every other child of its parent:  its list's other things' elements, and whatever else the list draws there.
   * - Not those `moving` too:  each glides on its own.
   */
  private static whereSiblingsAre(element: HTMLElement, moving: Set<HTMLElement | undefined>): NotedElement[] {
    const siblings = element.parentElement ? [...element.parentElement.children] : []
    return siblings
      .filter((sibling): sibling is HTMLElement => sibling instanceof HTMLElement && !moving.has(sibling))
      .map((sibling) => ({ element: sibling, at: sibling.getBoundingClientRect() }))
  }

  /**
   * The elements beside a thing that left (`gap`) stay where they were for `waitMs`, then slide to where they are now:
   * the list closes up once the thing has gone, not the moment it moved.
   * - One that moved too (taken in the same step, so no longer on the page), or didn't shift, is left alone.
   */
  private static closeGap(
    gap: MeasuredElement[],
    how: { waitMs: number; durationMs: number; easing: string },
    closed: Set<HTMLElement>
  ): void {
    for (const { element, at, now } of gap) {
      if (!now || !element.isConnected || closed.has(element)) continue
      const dx = at.left - now.left
      const dy = at.top - now.top
      if (!dx && !dy) continue
      element.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], {
        delay: how.waitMs,
        duration: how.durationMs,
        easing: how.easing,
        fill: "backwards"
      })
      closed.add(element)
    }
  }

  /** Does the person want no motion?  Then nothing glides. */
  private static get isStill(): boolean {
    return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches
  }

  /** `thing`'s latest element, while something else keeps it:  see `elements`. */
  private static elementOf(thing: object): HTMLElement | undefined {
    return Glides.elements.get(thing)?.deref()
  }

  /**
   * Each thing's latest element, held weakly:  a thing outlives its drawings (a site's page, drawn again on each visit),
   * and holding the element kept every drawing it was ever in (epic `solid-2-final` I34).
   */
  private static readonly elements = new WeakMap<object, WeakRef<HTMLElement>>()

  /** Where each moving thing's element was, noted just before it moved;  gone once it has glided. */
  private static readonly startedAt = new WeakMap<object, DOMRect>()

  /** When each moving thing was noted, in `performance.now()`'s milliseconds:  how long its note waits while held. */
  private static readonly notedAt = new WeakMap<object, number>()

  /** The elements beside each moving thing where it was, and where they were:  its gap (`closeGap()`). */
  private static readonly gapAround = new WeakMap<object, NotedElement[]>()

  /** The side each moving thing showed where it was (`SIDE_ATTRIBUTE`), if it has sides. */
  private static readonly sideAt = new WeakMap<object, string>()
}

/** An element, and where it was on screen when noted. */
interface NotedElement {
  /** the element */
  element: HTMLElement
  /** where it was */
  at: DOMRect
}

/** An element of a gap, measured again just before it closes:  `now` is `undefined` once it's off the page. */
interface MeasuredElement extends NotedElement {
  /** where it is now */
  now: DOMRect | undefined
}

/** A moving thing's element and its gap, measured before any slide starts (`Glides.glideAll()`). */
interface Measured {
  /** its element */
  element: HTMLElement
  /** where it is now */
  to: DOMRect
  /** the elements beside it where it was */
  gap: MeasuredElement[]
}

/** How long a slide takes, in milliseconds. */
const GLIDE_MS = 250

/** How it slides:  quickly at first, settling into place. */
const GLIDE_EASING = "cubic-bezier(0.2, 0.7, 0.3, 1)"

/**
 * How long a note lasts, in seconds, if nothing glides it:  kept for later (`noteForLater()`), or waiting for a held
 * action to be drawn (`glide()`).
 */
const NOTE_KEPT_S = 3

/** Above the board while it slides. */
const GLIDING_Z_INDEX = 1000

/** The attribute saying which side a two sided view shows:  `up` or `down`. */
const SIDE_ATTRIBUTE = "direction"

/** How long a thing turned over as it moves waits, raised where it was, before it turns and glides, in milliseconds. */
const TURN_BEAT_MS = 150

/** How long it then takes to turn and glide home, in milliseconds:  a two sided view's turn (`--spell-turn-time`). */
const TURN_MS = 300

/** How it turns and glides:  as a two sided view turns. */
const TURN_EASING = "ease-in-out"

/** A two sided view's `transform` showing `side`, as its own styles turn it (`TwoSidedView.css`). */
function turnedTo(side: string): string {
  const turn = side === "up" ? "0deg" : "180deg"
  return `perspective(var(--spell-turn-perspective, 100em)) rotateY(${turn})`
}
