/**
 * The window and what's on it, readable ANYWHERE (epic `solid-2-final` P35, Q41):  `core.screen`,
 * what `the window width`, `dark mode is on` and `its visible width` compile to.
 *
 * ```ts
 * core.screen.width                 // `the window width`:  the page's own area, without the browser's bars
 * core.screen.height                // `the window height`
 * core.screen.isSize("small")       // `the screen is small`:  Spell UI's sizes, by the window's width
 * core.screen.darkMode              // `dark mode is on`;  `light mode is on` is `lightMode`
 * core.screen.reduceMotion          // `reduce motion is on`:  the person asked their system for less animation
 * core.screen.tabHidden             // `the browser tab is hidden`;  `when the browser tab is hidden:` hears it change
 * core.screen.scrolledDown          // `the window is scrolled down`
 * core.screen.scrollY               // `the window scroll`, `the scroll position`:  how far down, in pixels, 0 at the top
 * core.screen.scrollX               // `the window scroll x`:  how far across
 * core.screen.fullScreen            // `the app is full screen`;  `go full screen`, `exit full screen`
 * core.screen.visibleWidthOf(card)  // `its visible width`:  how wide its drawing is on the page right now
 * ```
 *
 * - Each value is reactive:  a drawing that shows one redraws as it changes, and only then.
 * - The page keeps it up to date:  `core.screen.listen(window)`, called once by the page that runs the program
 *   (spell-app's runner), from the browser's own events.
 *   - `spell run` and tests have no page:  a window of 1024 by 768, light, nothing hidden or scrolled;
 *     a test may `set()` it.
 * - A thing's drawing:  the page tells it which element draws each thing (`watch()`), so `its visible width` can
 *   measure it, and `- when it comes on screen:` can be sent as it's scrolled into view (`onScreenChange`).
 * - Its events for the program, `browser-tab-hidden` and `browser-tab-shown`, go to everyone, as `trigger` sends:
 *   `when the browser tab is hidden:`, `when the browser tab is shown:` (Q42).
 * - Imports `spell/util` and the core's `trigger()`:  no browser global but the window `listen()` is handed.
 */
import { getState, setState, Tracker } from "spell/util"

import { trigger } from "./runtime"

/** Spell UI's page sizes, by the window's width:  `small` under 768 pixels, `large` from 992 (its `media.css`). */
export const SCREEN_SIZES = { small: 0, medium: 768, large: 992 } as const

/** A screen size:  `the screen is small`. */
export type ScreenSize = keyof typeof SCREEN_SIZES

/** What `the browser tab is hidden` sends as it changes:  `when the browser tab is hidden:` hears the first. */
export const TAB_EVENTS = { hidden: "browser-tab-hidden", shown: "browser-tab-shown" } as const

/** What a thing's view is sent as its drawing scrolls into view, or out:  `- when it comes on screen:`. */
export const ON_SCREEN_EVENTS = { comes: "comes-on-screen", goes: "goes-off-screen" } as const

/** The window's fields, as `set()` takes them. */
export type ScreenFields = {
  /** the page's own width, in pixels:  `innerWidth` */
  width: number
  /** the page's own height, in pixels, without the browser's bars:  `innerHeight` */
  height: number
  darkMode: boolean
  reduceMotion: boolean
  /** the person can't see the page:  another tab, or the window hidden */
  tabHidden: boolean
  /** scrolled down from the top at all */
  scrolledDown: boolean
  /** how far down it's scrolled, in pixels:  0 at the top */
  scrollY: number
  /** how far across it's scrolled, in pixels:  0 at the left */
  scrollX: number
  fullScreen: boolean
}

/** A thing's drawing, as `watch()` knows it:  its element, and its size once something asked. */
type Watched = { element: Element; size?: { width: number; height: number }; resizes?: ResizeObserver }

/** The window and what's on it:  see the module's docs.  ONE per running core, `core.screen`. */
export class ScreenState {
  /** Each field as its own reactive state:  a reader of one re-runs only as it changes. */
  private field<K extends keyof ScreenFields>(key: K): ScreenFields[K] {
    return getState(this, key, () => STARTING[key])
  }
  /** Each thing's drawing, and its size, by thing. */
  private watched = new WeakMap<object, Watched>()
  /** Each thing's visible size, once asked, and its tracker:  a reader of one re-runs as it changes. */
  private sizes = new WeakMap<object, VisibleSize>()
  /** The window `listen()` was handed, for `goFullScreen()` and the observers. */
  private window: Window | undefined
  /** What sees each watched thing's drawing come into view, once one has a handler for it. */
  private onScreenObserver: IntersectionObserver | undefined
  /** The thing each observed element draws. */
  private thingOfElement = new WeakMap<Element, object>()
  /**
   * Called as a watched thing's drawing comes on screen or goes off it:  the page sends `comes-on-screen` or
   * `goes-off-screen` to it there.
   */
  onScreenChange: ((thing: object, event: (typeof ON_SCREEN_EVENTS)[keyof typeof ON_SCREEN_EVENTS]) => void) | undefined

  get width(): number {
    return this.field("width")
  }
  get height(): number {
    return this.field("height")
  }
  get darkMode(): boolean {
    return this.field("darkMode")
  }
  get lightMode(): boolean {
    return !this.field("darkMode")
  }
  get reduceMotion(): boolean {
    return this.field("reduceMotion")
  }
  get tabHidden(): boolean {
    return this.field("tabHidden")
  }
  get scrolledDown(): boolean {
    return this.field("scrolledDown")
  }
  get fullScreen(): boolean {
    return this.field("fullScreen")
  }
  /** How far down the window is scrolled, in pixels, 0 at the top:  `the window scroll`, `the scroll position`. */
  get scrollY(): number {
    return this.field("scrollY")
  }
  /** How far across the window is scrolled, in pixels, 0 at the left:  `the window scroll x`. */
  get scrollX(): number {
    return this.field("scrollX")
  }

  /** The window's size, as Spell UI names it:  `small`, `medium` or `large` -- see `SCREEN_SIZES`. */
  get size(): ScreenSize {
    const width = this.field("width")
    return width >= SCREEN_SIZES.large ? "large" : width >= SCREEN_SIZES.medium ? "medium" : "small"
  }

  /** Is the window `size`:  `the screen is small`. */
  isSize(size: string): boolean {
    return this.size === size
  }

  /**
   * How wide `thing`'s drawing is on the page right now, in pixels:  `its visible width`.
   * - 0 while it isn't drawn;  measured from the first time it's asked, and again as it changes size.
   */
  visibleWidthOf(thing: unknown): number {
    return this.visibleSizeOf(thing).width
  }

  /** How tall `thing`'s drawing is on the page right now, in pixels:  `its visible height` -- see `visibleWidthOf()`. */
  visibleHeightOf(thing: unknown): number {
    return this.visibleSizeOf(thing).height
  }

  /**
   * Fill the whole screen with the page:  `go full screen`.
   * - The browser lets a page do it only as the person clicks or presses a key:  an action they started.
   * - NEVER throws:  a browser that says no leaves it as it was, said on the console.
   */
  async goFullScreen(): Promise<void> {
    const document = this.window?.document
    if (!document?.documentElement?.requestFullscreen || document.fullscreenElement) return
    await document.documentElement.requestFullscreen().catch((error: unknown) => console.warn("go full screen:", error))
  }

  /** Back from full screen:  `exit full screen`.  Not full screen:  nothing.  NEVER throws. */
  async exitFullScreen(): Promise<void> {
    const document = this.window?.document
    if (!document?.fullscreenElement || !document.exitFullscreen) return
    await document.exitFullscreen().catch((error: unknown) => console.warn("exit full screen:", error))
  }

  /** SIDE EFFECT:  change some fields, e.g. a test's `core.screen.set({ width: 400 })`;  readers re-run. */
  set(fields: Partial<ScreenFields>): void {
    const wasHidden = this.field("tabHidden")
    for (const [key, value] of Object.entries(fields)) if (value !== undefined) setState(this, key, value)
    const isHidden = this.field("tabHidden")
    if (isHidden !== wasHidden) trigger(isHidden ? TAB_EVENTS.hidden : TAB_EVENTS.shown)
  }

  /** SIDE EFFECT:  `thing`'s drawing is `width` by `height` now, e.g. a test's;  its readers re-run. */
  setVisibleSize(thing: object, width: number, height: number): void {
    const size = this.sizeRecord(thing)
    if (size.width === width && size.height === height) return
    size.width = width
    size.height = height
    size.tracker.changed()
  }

  /**
   * `element` draws `thing`:  so `its visible width` can measure it, and `- when it comes on screen:` can be sent.
   * - The page calls it as a view's element is put on the page;  the latest element of a thing wins.
   * - Returns what forgets it again, as the element is taken off the page.
   */
  watch(thing: object, element: Element): () => void {
    const watched: Watched = { element }
    this.watched.set(thing, watched)
    this.thingOfElement.set(element, thing)
    if (hasOnScreenHandler(thing)) this.observeOnScreen(element)
    if (this.sizes.has(thing)) this.measure(thing, watched)
    return () => {
      watched.resizes?.disconnect()
      this.onScreenObserver?.unobserve(element)
      if (this.watched.get(thing) === watched) this.watched.delete(thing)
    }
  }

  /**
   * Keep up with the window:  its size, its colours and motion, the tab, its scroll and full screen.
   * - Reads them all at once, then listens for each change.
   * - Returns what stops listening.
   */
  listen(window: Window): () => void {
    this.window = window
    const document = window.document
    const dark = window.matchMedia?.("(prefers-color-scheme: dark)")
    const motion = window.matchMedia?.("(prefers-reduced-motion: reduce)")
    const read = () =>
      this.set({
        width: window.innerWidth,
        height: window.innerHeight,
        darkMode: !!dark?.matches,
        reduceMotion: !!motion?.matches,
        tabHidden: document.visibilityState === "hidden",
        fullScreen: !!document.fullscreenElement,
        ...scrollOf(window)
      })
    read()
    const stops = [
      on(window, "resize", read),
      on(window, "scroll", () => this.set(scrollOf(window)), { passive: true }),
      on(document, "visibilitychange", read),
      on(document, "fullscreenchange", read),
      dark && on(dark, "change", read),
      motion && on(motion, "change", read)
    ]
    return () => {
      for (const stop of stops) if (stop) stop()
      this.onScreenObserver?.disconnect()
      this.onScreenObserver = undefined
    }
  }

  ////////////////
  // ## A thing's drawing
  ////////////////

  /** `thing`'s visible size, measured from the first time it's asked -- see `visibleWidthOf()`. */
  private visibleSizeOf(thing: unknown): { width: number; height: number } {
    if (!thing || typeof thing !== "object") return NO_SIZE
    const isNew = !this.sizes.has(thing)
    const size = this.sizeRecord(thing)
    size.tracker.track()
    const watched = this.watched.get(thing)
    if (isNew && watched) queueMicrotask(() => this.measure(thing, watched))
    return size
  }

  /** `thing`'s size record, made the first time. */
  private sizeRecord(thing: object): VisibleSize {
    let size = this.sizes.get(thing)
    if (!size) this.sizes.set(thing, (size = { width: 0, height: 0, tracker: new Tracker() }))
    return size
  }

  /** Measure `watched`'s element now, and again as it changes size. */
  private measure(thing: object, watched: Watched): void {
    const box = watched.element.getBoundingClientRect?.()
    if (box) this.setVisibleSize(thing, Math.round(box.width), Math.round(box.height))
    const Observer = (this.window as ObserverWindow | undefined)?.ResizeObserver
    if (!Observer || watched.resizes) return
    const resizes = new Observer(([entry]: ResizeObserverEntry[]) => {
      const { width, height } = entry!.target.getBoundingClientRect()
      this.setVisibleSize(thing, Math.round(width), Math.round(height))
    })
    watched.resizes = resizes
    resizes.observe(watched.element)
  }

  /** Watch `element` come into view and go out of it, for its thing's handlers. */
  private observeOnScreen(element: Element): void {
    const Observer = (this.window as ObserverWindow | undefined)?.IntersectionObserver
    if (!Observer) return
    const observer = (this.onScreenObserver ??= new Observer((entries: IntersectionObserverEntry[]) => {
      for (const entry of entries) {
        const thing = this.thingOfElement.get(entry.target)
        if (thing) this.onScreenChange?.(thing, entry.isIntersecting ? ON_SCREEN_EVENTS.comes : ON_SCREEN_EVENTS.goes)
      }
    }))
    observer.observe(element)
  }
}

/** A window's observers, which TypeScript's `Window` doesn't list. */
type ObserverWindow = Window & {
  ResizeObserver?: typeof ResizeObserver
  IntersectionObserver?: typeof IntersectionObserver
}

/** A thing's visible size, and who read it. */
type VisibleSize = { width: number; height: number; tracker: Tracker }

/** The size of nothing drawn. */
const NO_SIZE = Object.freeze({ width: 0, height: 0 })

/** The window with no page:  1024 by 768, light, nothing hidden or scrolled. */
const STARTING: ScreenFields = Object.freeze({
  width: 1024,
  height: 768,
  darkMode: false,
  reduceMotion: false,
  tabHidden: false,
  scrolledDown: false,
  scrollY: 0,
  scrollX: 0,
  fullScreen: false
})

/** How far `window` is scrolled, in whole pixels:  its fields `scrolledDown`, `scrollY` and `scrollX`. */
function scrollOf(window: Window): Pick<ScreenFields, "scrolledDown" | "scrollY" | "scrollX"> {
  const scrollY = Math.max(0, Math.round(window.scrollY ?? 0))
  return { scrolledDown: scrollY > 0, scrollY, scrollX: Math.max(0, Math.round(window.scrollX ?? 0)) }
}

/** Has `thing` a handler for its drawing coming on screen or going off it? */
function hasOnScreenHandler(thing: object): boolean {
  const named = thing as Record<string, unknown>
  return typeof named.onComesOnScreen === "function" || typeof named.onGoesOffScreen === "function"
}

/** Listen for `type` on `target`:  returns what stops it. */
function on(target: EventTarget, type: string, listener: () => void, options?: AddEventListenerOptions): () => void {
  target.addEventListener(type, listener, options)
  return () => target.removeEventListener(type, listener, options)
}
