/**
 * The mouse and the keys, readable ANYWHERE (epic `elemental-spell` P9, Q31, Q32;  HyperCard's `the shiftKey`):
 * `core.input`, what `the shift key is down` compiles to.
 *
 * ```ts
 * core.input.shiftKey            // `the shift key is down`
 * core.input.metaKey             // `the meta key is down`:  command on a Mac, control elsewhere
 * core.input.button              // `the mouse is down`, the left button
 * core.input.mouseStillDown      // `the mouse is still down`:  held a second, barely moving
 * core.input.isKeyDown(" ")      // `space is down`
 * core.input.thingUnderMouse     // `the thing under the mouse`, and every mouse event's original target
 * core.input.mouseX              // `the mouse x`, and `the mouse y`:  in the program's own pixels, page zoom and all
 * core.input.mouseLocation       // `the mouse location`:  both, said `120, 45`
 * core.input.focusedThing        // `the focused thing`:  the thing being typed in (epic `solid-2-final` P35, Q41)
 * core.input.selectedText        // `the selected text`:  the words the person highlighted
 * ```
 *
 * - NOT carried on an event:  a handler that waits reads what's true THEN, so it notes what it needs before it waits.
 * - The page keeps it up to date:  `core.input.listen(window)`, called once by the page that runs the program
 *   (spell-app's runner), from the browser's own key and mouse events, early (capture), before any handler.
 *   - `spell run` and tests have no page:  everything is up, nothing under the mouse;  a test may `set()` it.
 * - Reactive:  each read is tracked, so a drawing that shows `the shift key is down` redraws as it changes,
 *   and a `while` handler's condition is checked again (`whileHolds()`).
 * - The mouse's place has its own tracker:  a drawing showing `the shift key is down` doesn't redraw as it moves.
 *   - Counted from the program's own area (`listen()`'s `root`), in its pixels:  a page zoomed to 200% still says 100
 *     where the program's `left` of 100 is (Q41, Owen:  "make sure this respects page zoom").
 * - Imports only `spell/util`:  core's own, no browser global but the target `listen()` is handed.
 */
import { Tracker } from "spell/util"
import { after } from "spell/util/timing"

/** How long the mouse must stay down, barely moving, to be `still down` (Owen:  "more than (1?) second"). */
export const STILL_DOWN_MS = 1000

/** How far the mouse may move, in pixels, and still be `still down`. */
export const STILL_DOWN_SLOP = 4

/** The input state's fields, as `set()` takes them. */
export type InputFields = {
  /** command on a Mac, control elsewhere */
  metaKey: boolean
  shiftKey: boolean
  /** option on a Mac, alt elsewhere */
  optionKey: boolean
  controlKey: boolean
  /** the left (main) button */
  button: boolean
  rightButton: boolean
  centerButton: boolean
  /** held `STILL_DOWN_MS`, moving under `STILL_DOWN_SLOP` */
  mouseStillDown: boolean
  /** the thing whose element the mouse is over, if a view's element said so (`pointAt()`) */
  thingUnderMouse: object | undefined
  /** the thing whose element has the focus, if a view's element said so (`focusOn()`) */
  focusedThing: object | undefined
  /** the text the person has highlighted on the page, `""` for none */
  selectedText: string
}

/** Where the mouse is:  `the mouse location`, said as text `120, 45`. */
export type MouseLocation = {
  x: number
  y: number
  /** said as text:  `120, 45` */
  toString(): string
}

/** The mouse and keys:  see the module's docs.  ONE per running core, `core.input`. */
export class InputState {
  private fields: InputFields = upFields()
  private keys = new Set<string>()
  private tracker = new Tracker()
  /** Where the mouse is, and its own tracker:  it changes far more often than the rest. */
  private mouse = { x: 0, y: 0, tracker: new Tracker() }
  /** Where the mouse went down, and its timer, while it's down. */
  private press: { x: number; y: number; stopTimer?: () => void } | undefined
  /** Called as the mouse becomes still down, with what's under it:  the page sends `mouse still down` there. */
  onStillDown: ((thing: object | undefined) => void) | undefined
  /**
   * Is the page on a Mac, whose meta key is command:  as `listen()` was told.
   * - False until a page listens:  so a program run outside one (`spell run`, a test) says its keys the same everywhere.
   */
  isMac = false

  get metaKey() {
    return this.read().metaKey
  }
  get shiftKey() {
    return this.read().shiftKey
  }
  get optionKey() {
    return this.read().optionKey
  }
  get controlKey() {
    return this.read().controlKey
  }
  get button() {
    return this.read().button
  }
  get rightButton() {
    return this.read().rightButton
  }
  get centerButton() {
    return this.read().centerButton
  }
  get mouseStillDown() {
    return this.read().mouseStillDown
  }
  get thingUnderMouse() {
    return this.read().thingUnderMouse
  }
  get focusedThing() {
    return this.read().focusedThing
  }
  get selectedText() {
    return this.read().selectedText
  }
  /** How far the mouse is from the program's left edge, in its pixels:  `the mouse x`. */
  get mouseX(): number {
    this.mouse.tracker.track()
    return this.mouse.x
  }
  /** How far the mouse is from the program's top edge, in its pixels:  `the mouse y`. */
  get mouseY(): number {
    this.mouse.tracker.track()
    return this.mouse.y
  }
  /** Where the mouse is, both at once:  `the mouse location`, said as text `120, 45`. */
  get mouseLocation(): MouseLocation {
    this.mouse.tracker.track()
    const { x, y } = this.mouse
    return Object.freeze({ x, y, toString: () => `${x}, ${y}` })
  }

  /** Is the key named `key` down, by the browser's name for it (`"a"`, `" "`, `"Enter"`, `"ArrowUp"`)? */
  isKeyDown(key: string): boolean {
    this.tracker.track()
    return this.keys.has(key.toLowerCase())
  }

  /** SIDE EFFECT:  change some fields, e.g. a test's `core.input.set({ shiftKey: true })`;  readers re-run. */
  set(fields: Partial<InputFields>): void {
    const next = { ...this.fields, ...fields }
    if (Object.keys(next).every((key) => next[key as keyof InputFields] === this.fields[key as keyof InputFields])) {
      return
    }
    this.fields = next
    this.tracker.changed()
  }

  /** SIDE EFFECT:  the mouse is at (`x`, `y`) in the program's pixels, e.g. a test's;  its readers re-run. */
  moveMouse(x: number, y: number): void {
    if (x === this.mouse.x && y === this.mouse.y) return
    this.mouse.x = x
    this.mouse.y = y
    this.mouse.tracker.changed()
  }

  /** SIDE EFFECT:  `thing`'s element has the focus now, or none's (the page says so as the focus moves). */
  focusOn(thing: object | undefined): void {
    this.set({ focusedThing: thing })
  }

  /** SIDE EFFECT:  the mouse is over `thing`'s element now (a view's element says so as the mouse enters it). */
  pointAt(thing: object | undefined): void {
    this.set({ thingUnderMouse: thing })
  }

  /** SIDE EFFECT:  everything up, nothing under the mouse:  a new run, or the window losing the focus. */
  reset(): void {
    this.endPress()
    this.keys.clear()
    // the focus and the highlighted words outlast the window losing the focus:  the page says when they change
    this.set({ ...upFields(), focusedThing: this.fields.focusedThing, selectedText: this.fields.selectedText })
  }

  /**
   * Keep up with the page's keys and mouse:  listens on `target` (the window), early, before any handler.
   * - `isMac`:  whether the meta key is command (a Mac) or control;  the page's system says.
   * - `root`:  the program's own area, where the mouse is counted from, in its own pixels (its CSS zoom undone).
   * - Returns what stops listening.
   */
  listen(
    target: EventTarget,
    { isMac = false, root }: { isMac?: boolean; root?: () => Element | undefined } = {}
  ): () => void {
    this.isMac = isMac
    const keys = (event: Event) => this.noteKeys(event as KeyboardEvent, isMac)
    const mouse = (event: Event) => {
      this.noteMouse(event as MouseEvent, isMac)
      this.notePlace(event as MouseEvent, root?.())
    }
    const document = (target as Window).document
    const selection = () => this.set({ selectedText: `${document?.getSelection?.() ?? ""}` })
    const reset = () => this.reset()
    const listeners: Array<[string, (event: Event) => void]> = [
      ["keydown", keys],
      ["keyup", keys],
      ["mousedown", mouse],
      ["mouseup", mouse],
      ["mousemove", mouse],
      ["blur", reset],
      ["focus", reset]
    ]
    for (const [type, listener] of listeners) target.addEventListener(type, listener, { capture: true })
    document?.addEventListener("selectionchange", selection)
    return () => {
      for (const [type, listener] of listeners) target.removeEventListener(type, listener, { capture: true })
      document?.removeEventListener("selectionchange", selection)
    }
  }

  ////////////////
  // ## From the browser's events
  ////////////////

  /** A key went down or up:  the modifiers, and the key itself. */
  private noteKeys(event: KeyboardEvent, isMac: boolean): void {
    const key = event.key?.toLowerCase()
    if (key && event.type === "keydown") this.keys.add(key)
    else if (key) this.keys.delete(key)
    this.set(modifiersOf(event, isMac))
    this.tracker.changed()
  }

  /** The mouse went down, up or moved:  its buttons, the modifiers, and whether it's still down. */
  private noteMouse(event: MouseEvent, isMac: boolean): void {
    const buttons = event.buttons ?? 0
    this.set({
      ...modifiersOf(event, isMac),
      button: (buttons & 1) !== 0,
      rightButton: (buttons & 2) !== 0,
      centerButton: (buttons & 4) !== 0
    })
    if (event.type === "mousedown" && event.button === 0) this.startPress(event.clientX, event.clientY)
    else if (event.type === "mouseup" && event.button === 0) this.endPress()
    else if (event.type === "mousemove" && this.press) {
      const moved = Math.hypot(event.clientX - this.press.x, event.clientY - this.press.y)
      if (moved > STILL_DOWN_SLOP) this.endPress()
    }
  }

  /**
   * Where the mouse is now, from `root`'s top left, in its own pixels:  its CSS zoom undone, so the page's zoom
   * doesn't change what a program reads.
   */
  private notePlace(event: MouseEvent, root: Element | undefined): void {
    if (typeof event.clientX !== "number") return
    const box = root?.getBoundingClientRect?.()
    const zoom = (root as (Element & { currentCSSZoom?: number }) | undefined)?.currentCSSZoom || 1
    const x = (event.clientX - (box?.left ?? 0)) / zoom
    const y = (event.clientY - (box?.top ?? 0)) / zoom
    this.moveMouse(Math.round(x), Math.round(y))
  }

  /** The left button went down at (`x`, `y`):  after `STILL_DOWN_MS` without moving off, it's still down. */
  private startPress(x: number, y: number): void {
    this.endPress()
    this.press = { x, y }
    const timer = after(STILL_DOWN_MS / 1000, () => {
      this.set({ mouseStillDown: true })
      this.onStillDown?.(this.fields.thingUnderMouse)
    })
    // What `onStillDown` throws is reported, as a timer's error was
    timer.catch((error: unknown) => (error as Error)?.name !== "AbortError" && console.error(error))
    this.press.stopTimer = timer.cancel
  }

  /** The press is over (up, or moved off):  no longer still down. */
  private endPress(): void {
    this.press?.stopTimer?.()
    this.press = undefined
    this.set({ mouseStillDown: false })
  }

  /** The fields, read as a reactive value:  a reader re-runs as they change. */
  private read(): InputFields {
    this.tracker.track()
    return this.fields
  }
}

/** Every key and button up, nothing under the mouse. */
function upFields(): InputFields {
  return {
    metaKey: false,
    shiftKey: false,
    optionKey: false,
    controlKey: false,
    button: false,
    rightButton: false,
    centerButton: false,
    mouseStillDown: false,
    thingUnderMouse: undefined,
    focusedThing: undefined,
    selectedText: ""
  }
}

/** The modifier keys on a browser event:  the meta key is command on a Mac (`isMac`), control elsewhere. */
function modifiersOf(event: KeyboardEvent | MouseEvent, isMac: boolean): Partial<InputFields> {
  return {
    metaKey: isMac ? event.metaKey : event.ctrlKey,
    shiftKey: event.shiftKey,
    optionKey: event.altKey,
    controlKey: event.ctrlKey
  }
}
