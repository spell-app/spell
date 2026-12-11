/**
 * The words that drive the Spell editor (epic `language` P71):  what compiled Spell calls to ask the editor to do
 * something, and to hear what it did.
 * - `switch the editor to edit mode` => `core.driveEditor("switchTo", "edit")`;  the commands' list is the language's,
 *   `SP.EDITOR_COMMANDS`
 * - `when entering edit mode` => `core.whenEditor("entering", () => ..., "edit")`
 * - Core never imports the editor:  the editor puts ONE driver object on its page, by a global symbol,
 *   `globalThis[Symbol.for("spell:editor")]`, and these read it there each time.
 *   - Outside the editor (a published app, a guide's demo) there's none:  the words do nothing, quietly.
 * - Who may drive it (Owen, epic `editor` Q7):  the editor decides, from what this says of the caller:
 *   - `editor`:  the editor's own Spell, its layout's copy of the core (`core.appLayout`)
 *   - `gesture`:  the app's last click or key press in its own area was just now (`GESTURE_LASTS_MS`), so a click
 *     that loads a file first, then opens it, still counts as the click (`listenForGestures()`, from `mountApp()`)
 * - NEVER throws:  a word the editor won't take says why on the program's console.
 * - Part of `core`:  imported by `spell/parser/core`'s barrel for its side effect.
 */
import { core } from "./core"
import { defineCoreModule } from "./core.types"

/** Where the editor puts its driver, on `globalThis`. */
const EDITOR_KEY = Symbol.for("spell:editor")

/**
 * How long a click or key press in the app lets it drive the editor:  long enough for a file to load, then open.
 * - Spell's own timing, not the browser's user activation:  that one ends at its first use, and counts the editor's
 *   own clicks as well.
 */
export const GESTURE_LASTS_MS = 10_000

/** The browser events that count as the person acting in the app. */
const GESTURE_EVENTS = ["pointerdown", "keydown"] as const

/** When this core's app last saw the person click or press a key in it:  `performance.now()`, else none yet. */
let lastGestureAt: number | undefined

/** The editor's driver, as the editor puts it on its page:  only the half compiled Spell calls. */
export type EditorDriver = {
  /**
   * Do `command` with `args`, as `from` says the caller is;  says why not when it won't:  a line for the program's
   * console, in the words the program reads.
   */
  run(command: string, args: readonly unknown[], from: EditorCaller): string | void
  /** Call `listener` each time the editor sends `event`, with what it's about;  returns how to stop. */
  on(event: string, listener: (about: unknown) => void): () => void
}

/** Who asks the editor:  see the module's docs. */
export type EditorCaller = {
  /** the editor's own Spell */
  editor: boolean
  /** just after a click or a key press in the app */
  gesture: boolean
}

/** `core`'s editor methods. */
export const editorDrivingMethods = defineCoreModule({
  /**
   * Ask the editor to do `command`, one of `SP.EDITOR_COMMANDS`, with `args`:  what every word that drives the editor
   * compiles to, `switch the editor to edit mode` => `core.driveEditor("switchTo", "edit")`.
   * - Starts the editor's work and goes on:  it never waits for it.
   * - NEVER throws:  outside the editor, nothing;  a word the editor won't take says why on the console.
   */
  driveEditor(command: string, ...args: unknown[]): void {
    const driver = editorDriver()
    if (!driver) return
    try {
      const refused = driver.run(command, args, { editor: !!core.appLayout, gesture: isGestureFresh() })
      if (refused) core.console.warn(refused)
    } catch (error) {
      core.console.warn(error)
    }
  },

  /**
   * Run `run` each time the editor sends `event`, one of `SP.EDITOR_EVENTS`, about `about` (when given):
   * what `when entering edit mode` and `after compiling the app` compile to.
   * - `about`:  what it must be about, its mode, panel or file's name, or the thing inspected;  a function is asked
   *   each time, so `when inspecting the stock` follows the stock.
   * - As the program runs, adding no undo step, as `when the app is idle` does;  stopped when the program is.
   * - Returns how to stop.  NEVER throws:  outside the editor, it never runs.
   */
  whenEditor(event: string, run: () => unknown, about?: unknown): () => void {
    const runtime = core.RUNTIME
    const driver = editorDriver()
    if (!runtime || !driver) return () => {}
    const unrecorded = () => runtime.history.run({ cantBeUndone: "keeps history" }, run)
    const stopHearing = driver.on(event, (said) => {
      if (about !== undefined && !isAbout(said, about)) return
      // `meanwhile()` reports a failure itself, and never rejects
      void core.meanwhile(unrecorded)
    })
    const stop = () => {
      stopHearing()
      runtime.timers.delete(stop)
    }
    runtime.timers.add(stop)
    return stop
  }
})
Object.assign(core, editorDrivingMethods)

/** The editor's driver on this page, if any. */
function editorDriver(): EditorDriver | undefined {
  return (globalThis as Record<symbol, EditorDriver | undefined>)[EDITOR_KEY]
}

/** Is what the editor said, `said`, what the line asks about, `about`?  A function is asked now. */
function isAbout(said: unknown, about: unknown): boolean {
  const wanted = typeof about === "function" ? (about as () => unknown)() : about
  if (Array.isArray(said)) return said.includes(wanted)
  if (typeof said === "string" && typeof wanted === "string") return said.toLowerCase() === wanted.toLowerCase()
  return said === wanted
}

/** Did the person click or press a key in the app just now (`GESTURE_LASTS_MS`)? */
function isGestureFresh(): boolean {
  return lastGestureAt !== undefined && performance.now() - lastGestureAt < GESTURE_LASTS_MS
}

/**
 * Note each click and key press the person makes in `element`, the app's:  what lets the app drive the editor just
 * after (`driveEditor()`).  Returns how to stop.
 * - Only the person's own (`isTrusted`):  a click the program makes itself never counts.
 * - `core.mountApp()` calls it, and its `unmount()` stops it.
 */
export function listenForGestures(element: HTMLElement): () => void {
  const noteGesture = (event: Event) => {
    if (event.isTrusted) lastGestureAt = performance.now()
  }
  for (const name of GESTURE_EVENTS) element.addEventListener(name, noteGesture, { capture: true })
  return () => {
    for (const name of GESTURE_EVENTS) element.removeEventListener(name, noteGesture, { capture: true })
  }
}
