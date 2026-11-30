import { Tracker } from "spell/util/reactive/Tracker"

/****************
 * ### `AppContext`
 * The value an app hands the elements inside a root (`<ui-root appContext={value}>`, `root.appContext = value`),
 * followed as it changes (epic `solid-2-final` P30, TLDR 62).
 * - A component reads it through `UIComponent.appContext`:  in JSX, a getter or an effect, which runs again when the
 *   app hands the root another value.
 * - The value is the app's own, never wrapped, so `===` holds (an app's store, its API).
 *   - Its NAMED KEYS (a theme, a selection) follow their own changes when the app hands a reactive object:
 *     a Solid store, a Spell thing, a reactive class.  Changing one key runs again only what read it,
 *     across every shadow root;  handing a new value runs again what read the old one.
 * - How:  the first time an element reads a root's value, the root gets an `appContext` property of its own, a
 *   getter and setter over a TRACKER (`spell/util/reactive`), which keeps the value set before (a page may set it
 *   before the tag is defined:  a plain property on the plain element then).
 *   - An own property, not the class's:  every root's tag has it, `<spell-viewer>` and a translated `<ui-root>` too,
 *     and the upgrade step leaves it alone (`DOMElement`, "The upgrade step", takes only what a class has a setter for).
 * - Why not Solid's own context for custom elements (the compiler marks each custom element it creates with its
 *   owner, so a component may read the app's context):
 *   - it reaches only elements Solid's JSX made, with the page's one Solid:  not markup, another framework's
 *     elements, or what an element draws from HTML (`<ui-markdown>`'s `<ui-code>`)
 *   - it would make each element's Solid root a child of the app's, where Spell UI's draw in roots of their own
 *     on purpose (epic `spell-element`, Q9;  two tests pin it)
 * - Position in the import graph:  util's `Tracker` alone;  NEVER Solid, which the trackers are handed by the page.
 ****************/
export class AppContext {
  /**
   * `root`'s value, followed:  `null` when it holds none.
   * - SIDE EFFECT:  the first read gives `root` its own `appContext` getter and setter (`follow()`)
   */
  static of(root: Element): unknown {
    AppContext.follow(root).track()
    return (root as AppContextHolder).appContext ?? null
  }

  /** `root`'s tracker, made with its `appContext` getter and setter the first time. */
  private static follow(root: Element): Tracker {
    const made = AppContext.trackers.get(root)
    if (made) return made
    const tracker = new Tracker()
    AppContext.trackers.set(root, tracker)
    let value = (root as AppContextHolder).appContext
    Object.defineProperty(root, APP_CONTEXT, {
      configurable: true,
      enumerable: true,
      get: () => value,
      set: (next: unknown) => {
        if (next === value) return
        value = next
        tracker.changed()
      }
    })
    return tracker
  }

  /** Each root's tracker, once an element has read its value:  page-wide, so STATIC. */
  private static readonly trackers = new WeakMap<Element, Tracker>()
}

/** An element holding an app's value for the `ui-*` elements inside it:  a root. */
export type AppContextHolder = Element & { appContext?: unknown }

/** The root's property an app sets. */
const APP_CONTEXT = "appContext"
