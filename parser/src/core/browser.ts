/**
 * The browser's live values and its own abilities, for a program (epic `solid-2-final` P35, Q41):
 * `core.screen`, `core.clock`, `core.device`, and copying, saving as a file, sharing and system notifications.
 * - Spell's own, beside `core.input` (Q2 A):  each value a few lines over one browser event, reactive, so a drawing
 *   that shows it redraws as it changes (`screen.ts`, `clock.ts`, `device.ts`).
 * - The camera and the microphone (Q42):  `core.camera`, `core.microphone`, on only while the program uses them
 *   (`camera.ts`, `microphone.ts`);  `record from the microphone for 5 seconds` is `core.recordFromMicrophone(5)`.
 * - The page that runs the program starts them all at once:  `core.listenToBrowser(window, { isMac, root })`
 *   (spell-app's runner), the input's too.
 * - What the browser asks the person first (a notification, where they are) is asked the first time it's needed
 *   (Q3 A).
 * - NOT in Python's core:  a Python program's page has them (`not_ported_yet.json5`).
 */
import { core } from "./core"
import { defineCoreModule } from "./core.types"
import { CameraState } from "./camera"
import { Clock } from "./clock"
import { DeviceState } from "./device"
import { MicrophoneState } from "./microphone"
import type { SpellMedia } from "./media"
import { ScreenState } from "./screen"

/** What the page tells `listenToBrowser()`. */
export type BrowserListening = {
  /** the meta key is command (a Mac), else control */
  isMac?: boolean
  /** the program's own area, where the mouse is counted from */
  root?: () => Element | undefined
}

/** Cores listening to their page already:  each listens once. */
const LISTENING = new WeakSet<object>()

/** The browser's live values and abilities -- see the module's docs. */
export const browserMethods = defineCoreModule({
  /** The window and what's on it, readable anywhere:  `the window width` is `core.screen.width` -- see `screen.ts`. */
  screen: new ScreenState(),
  /** The clock drawings keep time by:  `now`, drawn, stays right -- see `clock.ts`. */
  clock: new Clock(),
  /** The device, readable anywhere:  `the device is offline` is `core.device.offline` -- see `device.ts`. */
  device: new DeviceState(),
  /** The device's camera:  `use the front camera` is `core.camera.use("front")` -- see `camera.ts`. */
  camera: new CameraState(),
  /** The device's microphone:  `the microphone level` is `core.microphone.level` -- see `microphone.ts`. */
  microphone: new MicrophoneState(),

  /**
   * Record from the microphone for `seconds`, and give back the sound it heard:
   * `record from the microphone for 5 seconds` (Q42).
   * - `stop recording` ends it sooner, with what it has.
   * - The first one asks the person;  if they say no, the sound is silent.
   * - NEVER fails -- see `MicrophoneState.record()`.
   */
  recordFromMicrophone(seconds: number): Promise<SpellMedia> {
    return browserMethods.microphone.record(seconds)
  },

  /**
   * Keep the program's live values up to date from `window`:  the screen, the clock, the device, the mouse and keys.
   * - The page calls it once, as the program first draws;  a second call does nothing.
   * - Returns what stops it all.
   */
  listenToBrowser(window: Window, { isMac = false, root }: BrowserListening = {}): () => void {
    if (LISTENING.has(core)) return () => {}
    LISTENING.add(core)
    const stops = [
      browserMethods.screen.listen(window),
      browserMethods.device.listen(window),
      core.input.listen(window, { isMac, root })
    ]
    browserMethods.clock.start()
    return () => {
      for (const stop of stops) stop()
      browserMethods.clock.stop()
      LISTENING.delete(core)
    }
  },

  /**
   * Run `run` once the person has touched nothing for `seconds`, while the program runs:
   * `when the app is idle for 5 minutes:`.
   * - Again each time they come back and go away again.
   * - Its steps add no undo step, as a timer's don't.
   * - Stops when the program ends or starts again.  No program running:  nothing starts.
   */
  whenIdle(seconds: number, run: () => unknown): () => void {
    const runtime = core.RUNTIME
    if (!runtime) return () => {}
    const unrecorded = () => runtime.history.run({ cantBeUndone: "keeps history" }, run)
    const stopWatching = browserMethods.device.whenIdle(seconds, () => core.meanwhile(unrecorded))
    const stop = () => {
      stopWatching()
      runtime.timers.delete(stop)
    }
    runtime.timers.add(stop)
    return stop
  },

  /**
   * Put `value` on the clipboard, as text:  `copy its link to the clipboard`.
   * - The browser lets a page do it only as the person clicks or presses a key.
   * - NEVER throws:  a browser that says no leaves the clipboard as it was, said on the console.
   */
  async copyToClipboard(value: unknown): Promise<void> {
    const clipboard = globalThis.navigator?.clipboard
    if (!clipboard?.writeText) return console.warn("copy to the clipboard:  this browser has no clipboard")
    await clipboard.writeText(textOf(value)).catch((error: unknown) => console.warn("copy to the clipboard:", error))
  },

  /**
   * Save `value` as a file named `name`, in the browser's Downloads folder, as any download:
   * `save the report as a file named "parts.csv"`.
   * - `value` as text, as a drawing says it;  always UTF-8, typed by the name's ending:  `.csv` `text/csv` (starting
   *   with a byte-order mark, so a spreadsheet reads its accents right), `.json` `application/json`, any other
   *   `text/plain`.
   * - The name as given, never changed, but for a folder in it:  saved under its last part, as browsers do.
   * - Nothing is sent to a server.  NEVER waits and NEVER throws:  what it couldn't do as asked is said on the
   *   console -- no name or no browser page (nothing saved), a folder in the name, a name with no ending.
   */
  saveAsFile(value: unknown, name: unknown): void {
    const given = textOf(name)
    const fileName = given.split(/[\\/]/).pop()!.trim()
    if (!fileName) return console.warn("save as a file:  the file has no name, so nothing was saved")
    const document = globalThis.document
    if (!document?.createElement) return console.warn("save as a file:  this needs a browser page, so nothing was saved")
    if (fileName !== given.trim())
      console.warn(`save as a file:  a file name can't hold a folder, so it was saved as "${fileName}"`)
    const ending = fileName.lastIndexOf(".") > 0 ? fileName.slice(fileName.lastIndexOf(".") + 1).toLowerCase() : ""
    if (!ending) console.warn(`save as a file:  "${fileName}" has no ending, so it was saved as plain text`)
    const type = FILE_TYPES[ending] ?? "text/plain"
    const text = (ending === "csv" ? "\uFEFF" : "") + textOf(value)
    const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }))
    const link = document.createElement("a")
    link.href = url
    link.download = fileName
    link.style.display = "none"
    document.body.append(link)
    try {
      link.click()
    } catch (error) {
      console.warn("save as a file:", error)
    } finally {
      link.remove()
      // let go of the text once the browser has surely read it:  at once, some browsers save nothing
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    }
  },

  /**
   * Open the device's own Share menu with `value`, a link or text, titled `title`:
   * `share the recipe's link titled "Soup"`.
   * - A browser with no Share menu (most on a computer) copies it to the clipboard instead.
   * - The person closing the menu is no error.  NEVER throws.
   */
  async share(value: unknown, title?: unknown): Promise<void> {
    const navigator = globalThis.navigator
    const text = textOf(value)
    if (!navigator?.share) return browserMethods.copyToClipboard(text)
    const shared: ShareData = /^https?:\/\//.test(text) ? { url: text } : { text }
    if (title !== undefined) shared.title = textOf(title)
    await navigator.share(shared).catch((error: unknown) => {
      if ((error as Error)?.name !== "AbortError") console.warn("share:", error)
    })
  },

  /**
   * Show `message` as the system's own notification, seen even when the program's tab is hidden:
   * `send a system notification "Timer done"`.
   * - The first one asks the person (Q3 A);  if they say no, nothing shows.
   * - NOT `notify`, which shows a notice inside the program.  NEVER throws.
   */
  async sendSystemNotification(message: unknown): Promise<void> {
    const Notice = (globalThis as { Notification?: typeof Notification }).Notification
    if (!Notice) return console.warn("send a system notification:  this browser can't")
    const allowed = Notice.permission === "granted" || (await Notice.requestPermission().catch(() => "denied"))
    if (allowed !== true && allowed !== "granted") return
    try {
      new Notice(textOf(message))
    } catch (error) {
      console.warn("send a system notification:", error)
    }
  }
})
Object.assign(core, browserMethods)

/** A saved file's type, by its name's ending:  any other is `text/plain`. */
const FILE_TYPES: Record<string, string> = { csv: "text/csv", json: "application/json" }

/** `value` as text, as a drawing says it. */
function textOf(value: unknown): string {
  return value == null ? "" : core.joined(value, "")
}
