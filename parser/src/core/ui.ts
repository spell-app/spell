import { SPELL_COLORS } from "spell/util/spell/constants"
import { after, soon } from "spell/util/timing"
import { Tracker, schemaOf, showNow, type Schema } from "spell/util/reactive"
import type { DrawnWindow } from "spell/element/drawnWindow"

import { core, whileReading } from "./core"
import { defineCoreModule } from "./core.types"
import { SEARCH_HOMES, SORT_HOMES, isPageSearch, isPageSort, type PageSort } from "./collection-other"
import type { MenuItem } from "./acting"
import { printAlone } from "./printing"

/** The program said `scroll to the top`, this moment. */
let wentToTheTop = false

/**
 * Did the program just say `scroll to the top`?  A long list drawn now stays there, rather than going back to where it was.
 * - True until the current task's done, as what it changes draws straight after it.
 */
export function isGoingToTheTop(): boolean {
  return wentToTheTop
}

/**
 * What a Spell drawing hands every long list it draws (`drawnInWindow()`, `spell/element`'s), spread into its settings.
 * - `changes`:  a tracker says how many are drawn, so a Spell action waiting on a read never holds it back.
 * - `isGoingToTheTop`:  `scroll to the top` keeps a list coming back at the top.
 */
export const SPELL_WINDOW = {
  changes: () => new Tracker(),
  isGoingToTheTop
} satisfies Partial<DrawnWindow<unknown>>

/**
 * Assembled `core` UI-interaction methods:
 * - time (`pauseFor`)
 * - talking to the person running the program, on Spell UI's toasts and dialogs:
 *   `notify`, `alert`, `confirm`, `prompt`, `choose` (spell's `rules/UI/`)
 * - Sounds and videos are `media.ts`.
 * - stylesheet installation (`installStyles`)
 * - printing the app alone (`openPrinting`, `printing.ts`)
 * - Drawing (`h()`, `drawThing()` ...) is `drawing.ts`.
 */
export const uiMethods = defineCoreModule({
  /**
   * Bring the top of the app back into view:  what `scroll to the top` compiles to.
   * - Under node, or before the app's drawn:  nothing.
   */
  scrollToTop(): void {
    wentToTheTop = true
    soon(() => {
      wentToTheTop = false
    })
    ;(core as { appRoot?: Element }).appRoot?.scrollIntoView?.({ block: "start" })
  },

  /**
   * Open the browser's Print dialog for the app alone, not the page around it:  what `open printing` compiles to.
   * - What prints is the app's drawing, as the program's own CSS styles it for print (`@media print`).
   * - In the editor, or a new tab:  the runner's toolbars and side bars are left out (`printAlone()`).
   * - Under node:  nothing.
   * - NEVER throws.
   */
  openPrinting(): void {
    if (typeof document === "undefined") return
    printAlone((core as { appElement?: () => Element | null }).appElement?.() ?? undefined)
  },

  ////////////////
  // ## Time
  ////////////////

  /** Multiplier from a unit name to milliseconds, e.g. `core.TIME_UNITS_MAP.tick`. */
  TIME_UNITS_MAP: {
    second: 1000,
    seconds: 1000,
    sec: 1000,

    millisecond: 1,
    milliseconds: 1,
    msec: 1,
    // a "tick" (from hypercard) is 1/60th of a second
    tick: 1000 / 60,
    ticks: 1000 / 60,

    minute: 60_000,
    minutes: 60_000,
    hour: 3_600_000,
    hours: 3_600_000,
    day: 86_400_000,
    days: 86_400_000
  } as Record<string, number>,

  /**
   * Return promise which resolves after `number` `units` have elapsed.
   * - `units` looked up in `TIME_UNITS_MAP`; unrecognized `units` fall back to seconds.
   * - Compiles from spell `pause for 300 msec`, any duration (see `rules/async/Pause.ts`);  caller `await`s it.
   * - NEVER resolves while a recompiled program loads to take over the last run's things (`isCarryingOver`):
   *   - what its top level sets going stops at its first pause, e.g. `reset the game`'s new deal
   *   - and the game in progress carries on instead
   * - An action canceled while it waits here stops at once (`CanceledError`, `ActionQueue`).
   * - Inside a held action (`Steps.held()`):  the screen shows what the action changed so far first (`showNow()`),
   *   so a deal that pauses between cards shows each card as it's dealt (epic `solid-2-final` J100).
   *   - A wait for data (a place, a fetch, a promise) stays held:  only a pause lets the screen catch up.
   */
  pauseFor(number: number, units = "seconds"): Promise<void> {
    // inside a held action:  a pause is a moment the person should see, so the screen catches up first
    showNow()
    if (core.isCarryingOver) return new Promise(() => {})
    const multiplier = core.TIME_UNITS_MAP[units] || 1000
    // default to 0 if `isNaN`
    const delay = Math.round(number * multiplier) || 0
    if (core.RUNTIME) return core.RUNTIME.actions.pause(delay)
    return after(delay / 1000)
  },

  ////////////////
  // ## Talking to the person
  //
  // On the page's Spell UI (its runtime, one per page):  a toast, or a dialog.
  // With no Spell UI -- under node, `spell run` -- each prints on the program's console instead,
  // and a question takes its default answer.
  ////////////////

  /**
   * Show `message` for a moment, in a toast -- compiled from `notify "Saved!"`.
   * - `options`, from the clauses written after the message:  `NotifyOptions`
   *   - e.g. `notify success "Saved!" at the top right for 5 seconds` =>
   *     `core.notify("Saved!", { class: "success", position: "top right", time: 5, units: "seconds" })`
   * - Shown once Spell UI's runtime has loaded;  its message read as Markdown where it has some (`toastOptionsFor()`).
   * - Returns a promise of the toast being gone:  `notify "..." for 5 seconds` waits for it, plain `notify` doesn't.
   *   - One that stays until it's closed answers at once, so nothing waits on it for good.
   * - No Spell UI:  printed on the console, and gone at once.
   * - NEVER throws:  a toast that can't show says so on the console.
   */
  async notify(message: unknown, options: NotifyOptions = {}): Promise<void> {
    // inside a held action:  the toast shows now, with what the action changed so far
    showNow()
    const ui = pageUI()
    if (!ui) return core.console.info(String(message))
    try {
      const page = await ui.load()
      // the first toast of a page with none drawn yet:  its element is loaded now, not by every page up front
      await page.toasts.ready()
      const toast = page.toast(toastOptionsFor(String(message), options))
      if (!toastStays(options)) await toast.closed
    } catch (error) {
      core.console.error("notify:  can't show a toast", error)
    }
  },

  /**
   * Show `message` in a dialog, and wait until it's closed -- compiled from `alert "Yo!"` (`await`ed).
   * - Its message is read as Markdown where it has some:  `alert "# You won!"` (`dialogFor()`).
   * - `options`:  its button's words, `alert "You won!" with "New game"`;  or, once a title or a size is written,
   *   `DialogOptions`:  `alert "You won!" titled "Solitaire" in big text` => `{ title: "Solitaire", size: "big" }`
   */
  async alert(message: unknown, options?: string | DialogOptions): Promise<void> {
    core.RUNTIME?.actions.throwIfCanceled()
    showNow()
    const ui = pageUI()
    if (!ui) return (core.console.info(String(message)), keepResult(OK))
    await (await ui.load()).modals.alert(dialogFor(message, options))
    keepResult(OK)
  },

  /**
   * Warn the person in a dialog, and wait until it's closed -- compiled from `warn "Careful!"` (`await`ed).
   * - No Spell UI:  printed as a warning on the console.
   */
  async warn(message: unknown, options?: string | DialogOptions): Promise<void> {
    core.RUNTIME?.actions.throwIfCanceled()
    showNow()
    const ui = pageUI()
    if (!ui) return (core.console.warn(String(message)), keepResult(OK))
    await (await ui.load()).modals.alert(dialogFor(message, options))
    keepResult(OK)
  },

  /**
   * Ask a yes / no question in a dialog:  `true` for ok -- compiled from `confirm "Delete?"` (`await`ed).
   * - `options`:  the ok button's words, then `cancelText`;  or `DialogOptions`, as `alert`'s
   * - No Spell UI:  `true`, printed with the question.
   */
  async confirm(message: unknown, options?: string | DialogOptions, cancelText?: string): Promise<boolean> {
    core.RUNTIME?.actions.throwIfCanceled()
    showNow()
    const ui = pageUI()
    if (!ui) {
      core.console.info(core.message("confirm-default", { question: String(message) }))
      return (keepResult(OK), true)
    }
    const yes = await (await ui.load()).modals.confirm(dialogFor(message, options, cancelText))
    keepResult(yes ? OK : CANCEL)
    return yes
  },

  /**
   * Ask for some text in a dialog:  what was typed -- compiled from `prompt "Name?" with "Untitled"` (`await`ed),
   * `value` its starting text, into a new `it` (spell's `prompt` rule).
   * - HyperTalk's way (epic `language` P64):  the text typed is the value, empty text if they cancel;
   *   `the result` is the button that closed it, `ok` or `cancel`.
   * - Its message is read as Markdown where it has some, as `alert`'s is (`dialogFor()`).
   * - No Spell UI:  `value`, printed with the question, and `ok`.
   */
  async prompt(message: unknown, value?: string): Promise<string> {
    core.RUNTIME?.actions.throwIfCanceled()
    showNow()
    const ui = pageUI()
    if (!ui) return (core.console.info(`${String(message)} (${value ?? ""})`), keepResult(OK), value ?? "")
    const typed = await (await ui.load()).modals.prompt({ ...dialogFor(message), value })
    keepResult(typed === undefined ? CANCEL : OK)
    return typed ?? ""
  },

  /**
   * Ask the person to pick from `list` in a dialog:  the thing picked -- compiled from `choose a card from the cards`
   * (`await`ed), into a new `it` (spell's `choose` rule;  epic `language` P66).
   * - `list`:  a list, each item a row named by its title, label or name, else itself as text (`titleOfThing()`);
   *   or a record, its keys the rows and its values what's picked (`choicesOf()`)
   * - `options`:  the words written, the question, the counts:  `ChooseOptions`
   * - Several (`options.things`):  a list of what was picked.
   * - Typed as the item (or a list of them) for compiled TypeScript to read it;
   *   cancelled, it's really nothing, as a program says `if the result is ok` first.
   * - HyperTalk's way, as `prompt`'s:  `the result` is `ok` or `cancel`;  cancelled, it's nothing (several:  an empty list).
   * - An empty list:  no dialog;  `cancel`, and nothing.
   * - No Spell UI:  the question printed, and the first row picked (several:  as few as it takes).
   */
  choose<T, Options extends ChooseOptions = ChooseOptions>(
    list: Iterable<T> | Readonly<Record<string, T>> | undefined,
    options?: Options
  ): Promise<Chosen<T, Options>> {
    return chooseFrom(choicesOf(list), options ?? {}) as Promise<Chosen<T, Options>>
  },

  /**
   * Ask the person to pick one of Spell UI's colors, each drawn as a chip:  its hue name, `red` -- compiled from
   * `choose a color` (epic `language` P66).
   * - Each row says the color's name in the program's language (`color-names`), and gives back its hue name,
   *   which any color setting takes (`notify ... in red`).
   * - As `choose()` otherwise.
   */
  chooseColor(options: ChooseOptions = {}): Promise<string> {
    const names = core.message("color-names").split(",")
    const choices = SPELL_COLORS.map((color, index) => ({
      title: names[index]?.trim() || color,
      value: color as unknown,
      color: color as string
    }))
    return chooseFrom(choices, options) as Promise<string>
  },

  /**
   * The page's dialog behind `choose()`:  which rows were picked, by position, or `undefined` if cancelled.
   * - `rows`:  each row's words, and a color to draw as a chip beside them
   * - A program running elsewhere (Python's) asks its page for this, as it has the rows' words itself.
   * - No Spell UI:  the question printed, and the first rows picked.
   */
  async choosePositions(
    message: unknown,
    rows: readonly ChoiceRow[],
    options: ChoosePositionsOptions = {}
  ): Promise<number[] | undefined> {
    core.RUNTIME?.actions.throwIfCanceled()
    showNow()
    const ui = pageUI()
    if (!ui) {
      core.console.info(`${String(message)} (${rows[0]?.title ?? ""})`)
      return firstPositions(rows.length, options)
    }
    return (await ui.load()).modals.choose({ ...dialogFor(message), rows: [...rows], ...options })
  },

  ////////////////
  // ## Drawn things, by name
  ////////////////

  /**
   * Show what the program drew and named `name`:  what `show "you won"` compiles to (epic `language` P61).
   * - Named by the quoted word on its tag, `<modal "you won">`, drawn with its words joined by `-` as its id,
   *   `you-won`:  found by that id, in the app's page and inside its views (`drawnNamed()`).
   * - A modal, a menu or a popup shows (its `visible`).
   * - A modal:  the promise ends once it closes, with its answer, which `the result` is then (epic `language` T155):
   *   - `ok` or `cancel` from a button that says so (`<action ok />`), else that button's action's name
   *   - `cancel` for Escape, the dimmer and its close icon
   *   - nothing for `hide "you won"`, which leaves `the result` as it was
   *   - `show "you won"` awaits it:  the lines after it run once it closes;  `... without waiting` doesn't.
   * - Anything else, or under node with no page:  ends at once, with nothing.
   * - Inside a held action (`Steps.held()`):  the screen shows what the action changed so far, then this (`showNow()`).
   * - `thing`:  what it's shown with, `show "edit card" with the card` (epic `language` P64), which the modal draws
   *   and edits ITSELF, not a copy (`core.drawShown()`):  so its Cancel doesn't undo what was changed in it.
   * - throws `TypeError` when nothing drawn has that name
   */
  showDrawn(name: string, thing?: unknown): Promise<unknown> {
    // inside a held action:  the screen shows what it changed so far, and what this shows
    showNow()
    if (thing !== undefined) showIn(name, thing)
    const element = setDrawnVisible("showDrawn", name, true)
    if (!element || !isDialog(element)) return Promise.resolve(undefined)
    return whileShowing(element)
  },

  /**
   * Hide what the program drew and named `name`:  what `hide "you won"` compiles to.
   * - As `showDrawn()`:  a modal closes, and a `show` waiting for it goes on.
   * - `answer`:  what `the result` is then;  a modal's button that closed it gives its own (`closeDialogOf()`).
   *   `hide "you won"` gives none.
   * - throws `TypeError` when nothing drawn has that name
   */
  hideDrawn(name: string, answer?: unknown): void {
    const element = setDrawnVisible("hideDrawn", name, false)
    if (element && isDialog(element)) finishShowing(element, answer)
  },

  /**
   * Leave the modal open after the action that's running now:  what `... without closing` compiles to, before its
   * statement (epic `language` T155).
   * - A modal's button closes it once its action has run (`<action>` in its `<actions>`), unless the action said this.
   * - Anything else:  nothing.
   */
  keepOpen(): void {
    keptOpen = true
  },

  /**
   * What closed the last dialog:  what `the result` compiles to (epic `language` T155).
   * - A modal's (`showDrawn()`):  `ok`, `cancel`, or its button's action's name, `save the thing`
   * - `alert`, `warn`:  `ok`;  `confirm`, `prompt`, `choose`:  `ok` or `cancel` (their answer is `it`, epic `language` P64, P66)
   * - What an action gives back, when it runs as a statement (`deal the cards`, P64;  `keepResult()`)
   * - Nothing, before any has closed.
   */
  result(): unknown {
    return resultBox().value
  },

  /**
   * `the result` is `value` from now on, and give it back:  what an action that gives back a value compiles to,
   * run as a statement on its own line (epic `language` P64, Q70).
   * - `deal the cards`, then `if the result is ...`:  `core.answered(this.dealTheCards())`
   * - Used as a value (`set x to the score of the game`), a call isn't wrapped:  `the result` stays as it was.
   * - A promise (an action that waits):  the compiler awaits it first, `core.answered(await this.deal())`.
   */
  answered<T>(value: T): T {
    keepResult(value)
    return value
  },

  /**
   * Is the last dialog's answer `value`:  what `the result is ok` compiles to (epic `language` T155).
   * - Text compares with no regard to case:  `the result is "Save the Thing"` for a button of `"save the thing"`.
   */
  resultIs(value: unknown): boolean {
    const result = resultBox().value
    if (typeof result === "string" && typeof value === "string") return result.toLowerCase() === value.toLowerCase()
    return result === value
  },

  ////////////////
  // ## Styles
  ////////////////

  /**
   * Create/initialize a `name`d stylesheet with specified `css` text.
   * - `name`:  the `.css` file's full path, e.g. `@group/project/styles.css` (see the `css` rule):  each file keeps
   *   its own entry in `projectSheet()` and its own `<style>`, so a program's `.css` files all apply, from every project.
   * - If you call this a second time with same `name`, it replaces only that one's CSS:  as a file is edited.
   * - Compiles from a bare (unquoted) CSS text literal, e.g. a spell `.css` file's contents.
   * - Newlines in `css` arrive escaped as `¬` (see the `css` rule, `rules/UI/CSSStyles.ts`),
   *   since they survived being embedded in a backtick template literal:
   *   unmunged back to `\n` here before use.
   * - Goes in `core.domRoot()`:  the app's shadow root if it's in one, so its styles stay inside it --
   *   else `document`'s `<head>`.
   */
  installStyles(name = "anonymous-css", safeCSS = ""): void {
    // UN-munge `¬` back to return character
    const css = safeCSS.replace(/¬/g, "\n")

    const id = `--spell-styles--${name}--`
    const newElement = document.createElement("style")
    newElement.id = id
    newElement.type = "text/css"
    newElement.appendChild(document.createTextNode(css))
    projectCss.set(name, css)
    uiMethods.projectSheet()?.replaceSync([...projectCss.values()].join("\n"))
    const root = core.domRoot()
    const oldElement = root.getElementById(id)
    if (oldElement) {
      oldElement.parentNode!.replaceChild(newElement, oldElement)
    } else {
      const parent = root === document ? (document.head ?? document.body) : root
      parent.appendChild(newElement)
    }
  },

  /**
   * The project's `.css` as one sheet, which each view adopts into its shadow root, so a person's stylesheet styles
   * what they drew, wherever they drew it (epic `language`, Q13).
   * - ONE sheet per program, changed in place as its files install:  a view gets what's installed later too.
   * - `undefined` with no `CSSStyleSheet`, as under node.
   */
  projectSheet(): CSSStyleSheet | undefined {
    if (typeof CSSStyleSheet === "undefined") return undefined
    return (projectSheet ??= new CSSStyleSheet())
  },

  ////////////////
  // ## Widget defaults
  ////////////////

  /**
   * The app's widget defaults from `file`:  what an app's `<ui-defaults>` block compiles to (epic `language` P29).
   * - `defaults`:  tag => attribute => value, in Spell UI's own names, e.g. `{ "ui-button": { appearance: "pill" } }`
   *   (the compiler translates a Spanish page's `<es-boton apariencia="píldora"/>`).
   * - `file`:  where they're written, e.g. `/Theme.spell`, or another project's file, `@spell/library/theme/ui-defaults.spell`:
   *   the Inspector names it beside a value that came from them (`uiDefaults().sources`).
   * - Kept for this run (`core.RUNTIME`);  a later file's value for the same attribute wins.
   * - The app's element takes them as the app mounts (`mountApp()`), and again when a file adds some after:
   *   through the page's `giveDefaults`, as core never imports Spell UI.
   */
  useDefaults(file: string, defaults: UIDefaultsTable): void {
    const kept = core.getRuntimeState("uiDefaults", () => new Map<string, UIDefaultsTable>())
    kept.set(file, defaults)
    if (typeof document === "undefined") return
    const element = core.appElement() as (HTMLElement & { spellRoot?: unknown }) | null
    if (element?.spellRoot) uiMethods.handDefaultsTo(element)
  },

  /**
   * This run's widget defaults, merged in the order their files gave them (`useDefaults()`):
   * - `defaults`:  tag => attribute => value, as `<ui-root defaults>` takes them
   * - `sources`:  tag => attribute => the file it came from
   * - `undefined` when the program has none.
   */
  uiDefaults(): { defaults: UIDefaultsTable; sources: Record<string, Record<string, string>> } | undefined {
    const kept = core.RUNTIME?.uiDefaults as Map<string, UIDefaultsTable> | undefined
    if (!kept?.size) return undefined
    const defaults: Record<string, Record<string, string | number | boolean>> = {}
    const sources: Record<string, Record<string, string>> = {}
    for (const [file, table] of kept) {
      for (const [tag, attributes] of Object.entries(table)) {
        Object.assign((defaults[tag] ??= {}), attributes)
        for (const attribute of Object.keys(attributes)) (sources[tag] ??= {})[attribute] = file
      }
    }
    return { defaults, sources }
  },

  /**
   * How the page gives an element widget defaults for everything drawn inside it (`useDefaults()`):
   * the app's runner sets it, as Spell UI's `RootSettings` (`E.RootSettings.set(element, { defaults })`).
   * - None (node, a page with no Spell UI):  the defaults are kept, and given to nothing.
   */
  giveDefaults: undefined as ((element: Element, defaults: UIDefaultsTable | undefined) => void) | undefined,

  /** Give `element`, where the app is drawn, this run's widget defaults (`giveDefaults`):  none clears them. */
  handDefaultsTo(element: Element): void {
    core.giveDefaults?.(element, uiMethods.uiDefaults()?.defaults)
  }
})
Object.assign(core, uiMethods)

////////////////
// ## Undo keys
////////////////

/**
 * An app's widget defaults:  tag => attribute => value, in Spell UI's own names (`core.useDefaults()`).
 * - e.g. `{ "ui-button": { appearance: "pill" }, "ui-segment": { appearance: "raised" } }`
 */
export type UIDefaultsTable = Readonly<Record<string, Readonly<Record<string, string | number | boolean>>>>

/**
 * Show or hide what the program drew and named `name` (`core.showDrawn()`, `core.hideDrawn()`), for `method`:
 * the element, `undefined` under node, with no page.
 * - Shown by its `visible`, as Spell UI's modal is.
 * - throws `TypeError` when nothing drawn has that name, or it can't be shown
 */
function setDrawnVisible(method: string, name: string, visible: boolean): Element | undefined {
  if (typeof document === "undefined") return undefined
  const element = drawnNamed(name)
  if (!element) {
    throw new TypeError(`core.${method}():  nothing drawn is named "${name}";  name it on its tag, <modal "${name}">`)
  }
  if (!("visible" in element)) {
    throw new TypeError(`core.${method}():  <${element.localName}> "${name}" can't be shown or hidden`)
  }
  ;(element as { visible?: boolean }).visible = visible
  return element
}

////////////////
// ## A modal's answer (epic `language` T155)
//
// `show "you won"` waits until the modal closes;  `the result` is then what closed it.
// - A button in its actions closes it once its action has run (`core.drawAction()`'s `in-dialog`), with its answer:
//   `closeDialogOf()`, unless the action said `... without closing` (`core.keepOpen()`).
// - Escape, the dimmer and its close icon close it themselves:  heard as Spell UI's `ui-closed`, answering `cancel`;
//   its own approve buttons answer `ok`.
// - A program running elsewhere (Python's):  its page sends the button's call with what it closes, and the program
//   hides the modal once the call has run, by `hideDrawn()` with the answer (`closingCallNow()`, `page.ts`).
////////////////

/** What a dialog answers:  `ok`, and `cancel`. */
const OK = "ok"
const CANCEL = "cancel"

/**
 * The event a modal sends once it's closed, by each language a program draws in:  Spell UI's English, and its Spanish
 * dictionary's (`es-cerrado`, `components.es.ts`).  Written out, not asked of Spell UI:  the core sits below it.
 */
const DIALOG_CLOSED = ["ui-closed", "es-cerrado"]

/** Why a modal closed itself (Spell UI's `ModalCloseReason`) that answers `ok`:  one of its own approve buttons. */
const APPROVED = "approve"

/** A modal shown, by its element:  how to end what waits on it, and the action that waited, if one did. */
const SHOWING = new WeakMap<Element, { finish: (answer: unknown) => void; heldBy: unknown }>()

/** Did the action running now say `... without closing` (`core.keepOpen()`)? */
let keptOpen = false

/** A modal's call to a program running elsewhere, while its button sends it:  see `closingCallNow()`. */
let closingCall: { name: string; answer: unknown } | undefined

/** Is `element` a modal, whose closing ends `show`'s wait?  Spell UI's, by its tag in any language:  `es-modal`. */
function isDialog(element: Element): boolean {
  return element.localName.endsWith(DIALOG_TAG_END)
}

/** How a modal's tag ends, in every language Spell UI draws in:  `ui-modal`, `es-modal`. */
const DIALOG_TAG_END = "-modal"

/**
 * Until `dialog` closes:  its answer -- see `core.showDrawn()`.
 * - Shown again while it shows:  the same wait.
 * - SIDE EFFECT:  hears its own closing (Escape, the dimmer, its close icon) until then.
 */
function whileShowing(dialog: Element): Promise<unknown> {
  return new Promise((resolve) => {
    const previous = SHOWING.get(dialog)
    const closed = (event: Event) => {
      const reason = (event as CustomEvent<{ reason?: string } | undefined>).detail?.reason
      finishShowing(dialog, reason === APPROVED ? OK : CANCEL)
    }
    for (const name of DIALOG_CLOSED) dialog.addEventListener(name, closed)
    SHOWING.set(dialog, {
      finish: (answer) => {
        for (const name of DIALOG_CLOSED) dialog.removeEventListener(name, closed)
        previous?.finish(answer)
        resolve(answer)
      },
      heldBy: core.RUNTIME?.actions?.current?.signal
    })
  })
}

/**
 * SIDE EFFECT:  `dialog` has closed with `answer`:  `the result` is it, and a `show` waiting for it goes on.
 * - No answer (`hide "you won"`):  the result stays as it was.
 */
function finishShowing(dialog: Element, answer: unknown): void {
  const showing = SHOWING.get(dialog)
  if (answer !== undefined) keepResult(answer)
  if (!showing) return
  SHOWING.delete(dialog)
  showing.finish(answer)
}

/** SIDE EFFECT:  `the result` is `answer` from now on (`core.result()`). */
function keepResult(answer: unknown): void {
  resultBox().value = answer
}

/** Where this run keeps `the result`. */
function resultBox(): { value: unknown } {
  return core.getRuntimeState("result", () => ({ value: undefined as unknown }))
}

/**
 * The modal around `from`, if any:  the nearest one around the element, or around where the event happened
 * (through shadow roots too).
 */
export function dialogAround(from: Event | Element | null | undefined): Element | undefined {
  const path =
    from && "composedPath" in from ? from.composedPath() : from ? ancestorsOf(from as Element) : ([] as EventTarget[])
  // by its tag, not `instanceof Element`:  a page's own `Element` may not be this realm's (a test's fake page)
  return path.find((at): at is Element => typeof (at as Element).localName === "string" && isDialog(at as Element))
}

/** `element` and every element around it, nearest first. */
function ancestorsOf(element: Element): Element[] {
  const found: Element[] = []
  for (let at: Element | null = element; at; at = at.parentElement) found.push(at)
  return found
}

/**
 * Run `run`, a modal's button's click (`core.drawAction()`'s `in-dialog`), then close the modal around `button` (it,
 * or its click), with
 * `answer`, once it has run -- unless it said `... without closing` (`core.keepOpen()`).
 * - `run`:  starts its action, through the core's queue;  false if it didn't start (not enabled), which closes nothing.
 * - `thing`, `name`:  the action's, by which the queue says when it's done.
 * - None:  it just closes, `<action ok />` with no action of that name.
 * - A `show` waiting inside an action while the modal's up lets this click's action run, rather than holding it
 *   behind itself for good (`ActionQueue.letNextRun()`).
 * - A program running elsewhere (Python's):  the call goes with what it closes (`closingCallNow()`), and the program
 *   hides it once the call has run, unless it said `... without closing`.
 * - NEVER throws.
 */
export function closeDialogOf(
  button: Event | Element | null | undefined,
  answer: unknown,
  action?: { thing: object; name: string; run: () => boolean }
): void {
  const dialog = dialogAround(button)
  if (!action) {
    if (dialog) closeDialog(dialog, answer)
    return
  }
  if (core.remote) {
    closingCall = dialog ? { name: dialog.id, answer } : undefined
    try {
      action.run()
    } finally {
      closingCall = undefined
    }
    return
  }
  const queue = core.RUNTIME?.actions
  const held = dialog && SHOWING.get(dialog)?.heldBy
  if (held && queue?.current?.signal === held) queue.letNextRun()
  keptOpen = false
  if (!action.run()) return
  const finished = queue?.finishing(action.thing, action.name) ?? Promise.resolve()
  void finished.then(() => {
    const kept = keptOpen
    keptOpen = false
    if (dialog && !kept) closeDialog(dialog, answer)
  })
}

/** SIDE EFFECT:  `dialog` closes, with `answer`. */
function closeDialog(dialog: Element, answer: unknown): void {
  ;(dialog as { visible?: boolean }).visible = false
  finishShowing(dialog, answer)
}

/**
 * The modal a page's call to its program closes once it has run, while a modal's button sends it
 * (`closeDialogOf()`):  its name (its id) and the button's answer;  `undefined` for any other call.
 * - `page.ts`'s `sendCall()` sends it as the call's `closes`.
 */
export function closingCallNow(): { name: string; answer: unknown } | undefined {
  return closingCall
}

/**
 * The items of the menu the program drew and named `name`, `<menu "game menu">`, as its rows show them now:
 * for a right-click menu that reuses it, `<context-menu "game menu" />` or `context-menu="game menu"`
 * (epic `language` T156) -- `undefined` when nothing drawn has that name.
 * - Each action's row holds its action (`core.drawAction()`'s `in-menu`), read live;  a divider is a line between groups.
 * - Under node, with no page:  `undefined`.
 */
export function drawnMenuItemsOf(name: string): MenuItem[] | undefined {
  if (typeof document === "undefined") return undefined
  const menu = drawnNamed(name)
  if (!menu) return undefined
  return [...menu.querySelectorAll(MENU_ROW_TAG)].flatMap((row): MenuItem[] => {
    if (row.getAttribute("kind") === MENU_DIVIDER) return [{ kind: "separator" }]
    const action = (row as { action?: MenuItem }).action
    return action ? [action] : []
  })
}

/** A drawn menu's rows, and the kind of one that's a line between groups:  Spell UI's `<ui-action kind="divider">`. */
const MENU_ROW_TAG = "ui-action"
const MENU_DIVIDER = "divider"

////////////////
// ## What a modal is shown with (epic `language` P64)
//
// `show "edit card" with the card`:  the modal draws the card itself (`core.drawShown()`), and edits it in place.
////////////////

/** What each modal was last shown with, by its id (`drawnIdOf()`), and how its drawing hears it change. */
type ShownThing = { thing: unknown; changed: Tracker }

/** Each modal's `ShownThing`, by its id:  this run's (`core.getRuntimeState()`). */
function shownThings(): Map<string, ShownThing> {
  return core.getRuntimeState("shownThings", () => new Map<string, ShownThing>())
}

/** The modal `name`'s `ShownThing`, made the first time it's asked for. */
function shownThingOf(name: string): ShownThing {
  const id = drawnIdOf(name)
  const things = shownThings()
  let shown = things.get(id)
  if (!shown) things.set(id, (shown = { thing: undefined, changed: new Tracker() }))
  return shown
}

/** SIDE EFFECT:  modal `name` is shown with `thing` from now on:  its drawing draws it (`shownIn()`). */
function showIn(name: string, thing: unknown): void {
  const shown = shownThingOf(name)
  if (shown.thing === thing) return
  shown.thing = thing
  shown.changed.changed()
}

/**
 * What modal `name` was last shown with, `show "edit card" with the card` -- `undefined` if it never was.
 * - Read in a drawing, it draws again when the modal is shown with something else (`core.drawShown()`).
 */
export function shownIn(name: string): unknown {
  const shown = shownThingOf(name)
  shown.changed.track()
  return shown.thing
}

/** The id the program's drawing gives what it named `name`:  its words joined by `-`, `you-won` for `"you won"`. */
function drawnIdOf(name: string): string {
  return name.trim().split(/\s+/).join("-")
}

/**
 * What the program drew and named `name`:  the element whose id is its words joined by `-`, `you-won` for
 * `"you won"` -- `undefined` for none.
 * - Looked for in the app's page (`core.domRoot()`), then inside every view drawn there:
 *   a view draws in a shadow root of its own, which `getElementById()` can't see into.
 */
function drawnNamed(name: string): Element | undefined {
  const id = drawnIdOf(name)
  const roots: Array<Document | ShadowRoot> = [core.domRoot()]
  for (const root of roots) {
    const found = root.getElementById(id)
    if (found) return found
    for (const element of root.querySelectorAll("*")) if (element.shadowRoot) roots.push(element.shadowRoot)
  }
  return undefined
}

/** The project's `.css` so far, by file:  `core.installStyles()`, for `core.projectSheet()`. */
const projectCss = new Map<string, string>()

/** The sheet of `projectCss`, made when first asked for. */
let projectSheet: CSSStyleSheet | undefined

/**
 * What a `<ui-table editable>` the program drew asks for, written into the program's things (epic `mockup` P9).
 * Returns how to stop.
 * - It hears Spell UI's `ui-editing` on `element`, its app's, in every language a program draws in (`es-editando`
 *   from a Spanish `<es-tabla>`;  epic `mockup` P14, T23), and takes one whose rows are THINGS (objects of a class,
 *   not plain data):  it cancels it, so the table leaves its rows alone and follows the things as they change.
 * - Everything one edit asks for is ONE undo step, `Edit Table`:
 *   - `set`:  the thing's property, written as any write is, so a thing kept in a place sends it there
 *   - `add`:  a new thing of the rows' class, its fields filled, kept where its class is (`core.saveThing()`),
 *     else added to the list the table was handed
 *   - `remove`:  out of its place (`core.removeSaved()`), else out of that list
 * - A table of plain rows is left to itself:  it shows its own changes.
 * - `core.mountApp()` calls it, and its `unmount()` stops it.
 * - NEVER throws:  a write that fails is said on the program's console, and the rest still go.
 */
export function listenForTableEdits(element: HTMLElement): () => void {
  const onEditing = (event: Event) => {
    const { edits } = ((event as CustomEvent).detail ?? {}) as { edits?: readonly TableEdit[] }
    // the table itself, though it's drawn inside a view's shadow root:  `target` would be that view
    const table = event.composedPath()[0] as { rows?: unknown } | undefined
    if (!Array.isArray(edits) || !edits.length || !holdsThings(table?.rows, edits)) return
    event.preventDefault()
    // a new thing's save may wait for its place to be ready:  the step stays open until it's in
    const write = () => {
      const saving: Promise<void>[] = []
      for (const edit of edits) {
        try {
          const saved = writeTableEdit(edit, table!.rows)
          if (saved) saving.push(saved)
        } catch (error) {
          core.console.warn("editable table:  a change didn't go", error)
        }
      }
      return saving.length ? Promise.all(saving).then(() => undefined) : undefined
    }
    const history = core.RUNTIME?.history
    // un-awaited on purpose:  each write says its own failure on the program's console
    if (history) void history.transaction(core.message("table-edit"), write)
    else void write()
  }
  for (const name of TABLE_EDITING) element.addEventListener(name, onEditing)
  return () => {
    for (const name of TABLE_EDITING) element.removeEventListener(name, onEditing)
  }
}

/**
 * What a `<ui-table sort="the order">` the program drew asks for, written into the page's sort.  Returns how to stop.
 * - It hears Spell UI's `ui-sorting` on `element`, its app's, in every language a program draws in (`es-ordenando`),
 *   from a table showing a sort a page holds (`core.sortShown()`).
 * - It cancels it, so the table never sorts by itself, and writes the next sort (`core.nextSort()`) where the shown one
 *   lives:  the table follows it, and so does every read sorted by it, which asks again.
 * - Any other table's is left to it.
 * - `core.mountApp()` calls it, and its `unmount()` stops it.
 */
export function listenForTableSorts(element: HTMLElement): () => void {
  const onSorting = (event: Event) => {
    const { key } = ((event as CustomEvent).detail ?? {}) as { key?: string }
    // the table itself, though it's drawn inside a view's shadow root:  `target` would be that view
    const shown = (event.composedPath()[0] as { sort?: unknown } | undefined)?.sort
    const home = isPageSort(shown) ? SORT_HOMES.get(shown) : undefined
    if (!home || key === undefined) return
    event.preventDefault()
    ;(home.owner as Record<string, unknown>)[home.property] = core.nextSort(shown as PageSort, key)
  }
  for (const name of TABLE_SORTING) element.addEventListener(name, onSorting)
  return () => {
    for (const name of TABLE_SORTING) element.removeEventListener(name, onSorting)
  }
}

/**
 * What a `<ui-table search="its searches">` the program drew is typed into, written into the page's search (epic
 * `data-explorer` P3).  Returns how to stop.
 * - It hears Spell UI's `ui-searching` on `element`, its app's, in every language a program draws in (`es-buscando`),
 *   its `detail` the heading's property and the box's text (`{ key: "title", text: "sky" }`), from a table showing a
 *   search a page holds (`core.searchShown()`).
 * - It cancels it, so the table never filters by itself, and writes the next search (`core.nextSearch()`) where the
 *   shown one lives:  every read matching it asks again.
 * - Any other table's is left to it.
 * - `core.mountApp()` calls it, and its `unmount()` stops it.
 */
export function listenForTableSearches(element: HTMLElement): () => void {
  const onSearching = (event: Event) => {
    const { key, text } = ((event as CustomEvent).detail ?? {}) as { key?: string; text?: string }
    // the table itself, though it's drawn inside a view's shadow root:  `target` would be that view
    const shown = (event.composedPath()[0] as { search?: unknown } | undefined)?.search
    const home = isPageSearch(shown) ? SEARCH_HOMES.get(shown) : undefined
    if (!home || key === undefined) return
    event.preventDefault()
    ;(home.owner as Record<string, unknown>)[home.property] = core.nextSearch(shown as never, key, `${text ?? ""}`)
  }
  for (const name of TABLE_SEARCHING) element.addEventListener(name, onSearching)
  return () => {
    for (const name of TABLE_SEARCHING) element.removeEventListener(name, onSearching)
  }
}

/**
 * Name the columns a `<ui-table>` shows for `list`, a list of `Class`'s things (epic `mockup` P9):
 * its `tableColumns`, which Spell UI's table reads when it's handed no `columnDefs`.
 * - So an empty list still has its columns, and a table of it can take its first row.
 * - Each declared property, in the order declared (a parent class's first), headed by its words
 *   (`filmTitle` => `film title`), of its kind:  `number`, `date`, `choice` (true or false:
 *   a tick box), one of its values (`its "size" is small or large`);  a list, or a thing, isn't a column.
 * - A link loaded by an id (`its "job" is a job, loaded by job id`, epic `data-explorer` P7) is ONE column with its
 *   id property, of kind `link`, where the id property is:  its cells show the id, as a link (`idKey`), and read
 *   no job;  it's read only, as its id is.
 * - NOT Spell's own `created` and `modified` (`savedIn.times`, epic `data` T57):  it stamps them, nobody types them.
 *   A type that declares its own `created` has it as a column, like any property.
 * - SIDE EFFECT:  a getter on `list`, not enumerable, so its JSON and its items don't change.
 */
export function nameTableColumns(list: object, Class: Function): void {
  LIST_CLASS.set(list, Class)
  Object.defineProperty(list, "tableColumns", { get: () => tableColumnsOf(Class), configurable: true })
}

/** `Class`'s columns:  see `nameTableColumns()`.  The same list each time, so a table keeps its column cells. */
function tableColumnsOf(Class: Function): TableColumn[] {
  let columns = CLASS_COLUMNS.get(Class)
  if (!columns) CLASS_COLUMNS.set(Class, (columns = columnsFor(Class)))
  return columns
}

/** Each class's columns, as `tableColumnsOf()` made them. */
const CLASS_COLUMNS = new WeakMap<Function, TableColumn[]>()

/**
 * `Class`'s columns, worked out:  each declared property a table can show, as `declaredPropertiesOf()` walks them.
 * - A link loaded by an id is a column of its own, where the property holding its id would be, showing that id.
 */
function columnsFor(Class: Function): TableColumn[] {
  const properties = declaredPropertiesOf(Class)
  // each link loaded by an id, by the property holding its id:  its column goes where that property's would
  const loadedBy = new Map<string, DeclaredProperty>()
  for (const property of properties) if (property.loadedBy) loadedBy.set(property.loadedBy, property)
  const columns: TableColumn[] = []
  for (const { key, words: header, type, values, loadedBy: isLoaded } of properties) {
    if (isLoaded) continue
    const link = loadedBy.get(key)
    if (link && !columns.some((column) => column.key === link.key)) {
      columns.push({ key: link.key, header: link.words, type: "link", idKey: key, readOnly: true })
    } else if (values?.length)
      columns.push({ key, header, type: "choice", choices: values.map((value) => ({ value })) })
    else if (type === "number" || type === "date") columns.push({ key, header, type })
    else if (type === "choice") columns.push({ key, header, type: "yes-no" })
    else if (!type || type === "text") columns.push({ key, header, type: "text" })
  }
  columns.push(...sparklineColumnsOf(Class))
  return columns
}

/**
 * `Class`'s lists shown as sparklines, a column each (epic `ui-chart` P3):
 * `its weekly visits are shown as a sparkline` compiles to `static weeklyVisitsShownAs = "line"`.
 * - After its other columns, in the order declared;  read only, every row in ONE range (the table's own default).
 */
function sparklineColumnsOf(Class: Function): TableColumn[] {
  const schemas: Schema[] = []
  for (let schema = schemaOf(Class as never) as Schema | undefined; schema; schema = schema.parent)
    schemas.unshift(schema)
  const columns: TableColumn[] = []
  for (const schema of schemas) {
    for (const [key, info] of schema.declared) {
      const kind = (Class as unknown as Record<string, unknown>)[`${key}ShownAs`]
      if (!info.itemType || typeof kind !== "string" || columns.some((column) => column.key === key)) continue
      const header = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase()
      columns.push({ key, header, type: "text", readOnly: true, sparkline: kind === "line" ? true : { kind } })
    }
  }
  return columns
}

/**
 * `Class`'s declared properties, in the order declared (a parent class's first):  the ONE walk a table's columns
 * (`nameTableColumns()`) and a place's collections (`core.collectionsIn()`) are made from.
 * - Each by its key (`filmTitle`) and its words (`film title`), its declared type (`text`, `Card`), and its values
 *   (`its "size" is small or large`).
 * - NOT a list, nor `id`, nor Spell's own `created` and `modified` (`savedIn.times`, epic `data` T57):  it stamps them,
 *   nobody types them.  A type that declares its own `created` has it, like any property.
 */
export function declaredPropertiesOf(Class: Function): DeclaredProperty[] {
  const schemas: Schema[] = []
  for (let schema = schemaOf(Class as never) as Schema | undefined; schema; schema = schema.parent)
    schemas.unshift(schema)
  const times = (Class as { savedIn?: { times?: readonly string[] } }).savedIn?.times ?? []
  const properties: DeclaredProperty[] = []
  for (const schema of schemas) {
    for (const [key, info] of schema.declared) {
      if (info.itemType || properties.some((property) => property.key === key)) continue
      if (key === "id" || times.includes(key)) continue
      const values = typeof info.oneOf === "function" ? info.oneOf() : info.oneOf
      const words = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase()
      properties.push({
        key,
        words,
        ...(info.type !== undefined && { type: info.type }),
        ...(values && { values }),
        ...(info.link && info.loadedBy && { loadedBy: info.loadedBy })
      })
    }
  }
  return properties
}

/** One of a type's declared properties:  see `declaredPropertiesOf()`. */
export type DeclaredProperty = {
  /** Its key, as compiled code names it:  `filmTitle`. */
  key: string
  /** Its words:  `film title`. */
  words: string
  /** Its declared type, as the runtime names it:  `text`, `number`, `Card`. */
  type?: string
  /** The values it may hold:  `its "size" is small or large`. */
  values?: readonly unknown[]
  /** A link loaded by an id:  the property holding its id (`its "job" is a job, loaded by job id`). */
  loadedBy?: string
}

/** One column of Spell UI's `<ui-table>`, as far as the core names it:  Spell UI's `TableColumn`. */
type TableColumn = {
  /** the property */
  key: string
  /** its words */
  header: string
  /** what it holds */
  type: "text" | "number" | "date" | "yes-no" | "choice" | "link"
  /** `choice`:  its values */
  choices?: { value: unknown }[]
  /** `link`:  the property holding its id, which its cells show */
  idKey?: string
  /** `link`, a sparkline:  a person can't change it in the table */
  readOnly?: boolean
  /** a list drawn as a sparkline a row:  `true`, or its kind (Spell UI's `TableSparkline`) */
  sparkline?: true | { kind: string }
}

/** Does a table of `rows`, edited by `edits`, hold things, not plain data?  A list the core named does, empty too. */
function holdsThings(rows: unknown, edits: readonly TableEdit[]): boolean {
  if (rows && typeof rows === "object" && LIST_CLASS.has(rows)) return true
  const first = edits.find((edit) => edit.row)?.row ?? firstOf(rows)
  return !!first && typeof first === "object" && !isPlainData(first)
}

/** The class of the things of each list `nameTableColumns()` named:  what a row added to it is made as. */
const LIST_CLASS = new WeakMap<object, Function>()

/** One edit of a table of things:  see `listenForTableEdits()`.  A new thing's save, while it waits for its place. */
function writeTableEdit(edit: TableEdit, rows: unknown): Promise<void> | undefined {
  if (edit.kind === "set") {
    ;(edit.row as Record<string, unknown>)[edit.key!] = edit.value
    return undefined
  }
  if (edit.kind === "remove") {
    const Class = (edit.row as object).constructor as { savedIn?: unknown }
    if (Class.savedIn) core.removeSaved(edit.row)
    else (rows as { remove?(...things: unknown[]): unknown }).remove?.(edit.row)
    return undefined
  }
  const first = firstOf(rows)
  const Class = ((rows && typeof rows === "object" && LIST_CLASS.get(rows)) ||
    (first as object | undefined)?.constructor) as ((new () => object) & { savedIn?: unknown }) | undefined
  if (!Class) {
    core.console.warn("editable table:  can't add a row to an empty table of things:  it doesn't know their kind")
    return undefined
  }
  const thing = new Class()
  // its first values are part of making it, no step of their own:  undoing the add takes it out whole,
  // where undoing a field after would write it back to its place
  whileReading(() => Object.assign(thing, edit.values))
  if (Class.savedIn) {
    return core.saveThing(thing).catch((error: unknown) => core.console.warn("editable table:", error))
  }
  ;(rows as { add?(...things: unknown[]): unknown }).add?.(thing)
  return undefined
}

/** The first of `rows`, an array or any other list. */
function firstOf(rows: unknown): unknown {
  if (!rows || typeof rows !== "object" || !(Symbol.iterator in rows)) return undefined
  for (const row of rows as Iterable<unknown>) return row
  return undefined
}

/** Is `value` plain data, an object literal, rather than a thing of a class? */
function isPlainData(value: object): boolean {
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

/** One change a `<ui-table editable>` asks for:  Spell UI's `TableEdit`, as far as the core reads it. */
type TableEdit = {
  /** `set`, `add` or `remove` */
  kind: "set" | "add" | "remove"
  /** `set`, `remove`:  the row, the very thing */
  row?: object
  /** `set`:  the property */
  key?: string
  /** `set`:  its new value */
  value?: unknown
  /** `add`:  the new row's values by property */
  values?: Record<string, unknown>
}

/**
 * The event an editable table sends, by each language a program draws in:  Spell UI's English, and its Spanish
 * dictionary's (`es-editando`, `UITable.es.ts`).  A new language's table adds its name here.
 * - Written out, not asked of Spell UI:  the core sits below it.
 */
const TABLE_EDITING = ["ui-editing", "es-editando"]

/** The event a sortable table sends as a header asks to sort, by each language a program draws in (`UITable.es.ts`). */
const TABLE_SORTING = ["ui-sorting", "es-ordenando"]

/** The event a table sends as a box under a heading is typed in, by each language a program draws in. */
const TABLE_SEARCHING = ["ui-searching", "es-buscando"]

/** The keys that undo and redo, as Spell UI's keyboard names them:  `Mod` is ⌘ on a Mac, Ctrl elsewhere. */
const UNDO_KEYS = [
  { chord: "Mod+Z", action: "undo" },
  { chord: "Mod+Shift+Z", action: "redo" }
] as const

/** `<input type>`s nobody types into, so the app's keys stay live:  Spell UI's list, copied. */
const NON_TEXT_INPUTS = new Set(["button", "checkbox", "radio", "range", "reset", "submit", "color", "file", "image"])

/**
 * ⌘Z and ⇧⌘Z undo and redo the running program's history (epic `prefs-and-undo` P6).  Returns how to stop.
 * - While `element`, its app's, has the focus, or nothing does.
 * - Through the page's Spell UI keyboard registry (`UI.keyboard`), in its page scope:
 *   a modal open over the app keeps its own keys (Q19).
 * - A text field keeps its own ⌘Z:  the key passes on to it.  So does a key with nothing to undo.
 * - `layered`:  over the page's own ⌘Z on purpose (the editor's), which gets what this passes on (epic `editor` I104).
 *   - So in the editor, a key pressed in the app or on nothing undoes the program's move first;
 *     with none to undo, the editor's change (epic `editor` I167).
 * - A page drawing a program that runs elsewhere (Python's) undoes there:  the app's `undo` action, run by the core
 *   (`core.runAction()`), as its `<action "undo"/>` is (epic `language` P54).
 * - No Spell UI on the page (node, a bare page):  nothing listens.
 * - `core.mountApp()` calls it, and its `unmount()` stops it.
 * - NEVER throws:  a registry that fails to load is logged.
 */
export function listenForUndoKeys(element: HTMLElement): () => void {
  const ui = pageUI()
  if (!ui) return () => {}
  let stops: Array<() => void> = []
  let isStopped = false
  ui.load()
    .then((runtime) => {
      if (isStopped) return
      stops = UNDO_KEYS.map(({ chord, action }) =>
        runtime.keyboard.register({ chord, handler: (event) => undoKeyPressed(event, element, action), layered: true })
      )
    })
    .catch((error) => console.error(error))
  return () => {
    isStopped = true
    stops.forEach((stop) => stop())
  }
}

/**
 * Does the page around the program take its keys now?  The editor's Edit and Design (epic `editor` T171):
 * its own Undo and Redo, and no shortcut of the program's (`core.runShortcut()`).
 * - Set by `core._giveKeysToPage()`, outside the core contract (its `_`):  only the editor's runtime copy is told.
 * - Kept across `resetRuntime()`:  it's the page's, not a run's.
 */
let keysGoToPage = false

/** Does the page around the program take its keys now (`keysGoToPage`)? */
export function keysGoToThePage(): boolean {
  return keysGoToPage
}

Object.assign(core, {
  /** The page takes the program's keys, or gives them back:  see `keysGoToPage`. */
  _giveKeysToPage(isTaken: boolean): void {
    keysGoToPage = isTaken
  }
})

/** Undo or redo for a key pressed:  true if it did, false to pass the key on (see `listenForUndoKeys()`). */
function undoKeyPressed(event: KeyboardEvent, element: HTMLElement, action: "undo" | "redo"): boolean {
  // the editor's Edit:  ⌘Z is the editor's own (epic `editor` T171)
  if (keysGoToPage) return false
  const path = event.composedPath()
  const [focused] = path
  if (isTypedIn(focused)) return false
  if (!path.includes(element) && focused !== element.ownerDocument.body) return false
  const { history, actions, app } = core.RUNTIME
  // a program running elsewhere (Python's) undoes in its own history:  its app's action, run there
  if (core.remote) return app ? core.runAction(app, action, "key") : false
  // while an action runs, undo is refused, as from a menu (epic `language`, J2);  the key is still taken
  if (actions.isBusy) return true
  return action === "undo" ? history.undo() : history.redo()
}

/**
 * Is `target` somewhere people type, with an undo of its own?  A text field, a text area, a select, editable text.
 * - The same test as Spell UI's keyboard registry:  a copy, as core never imports `ui`.
 */
function isTypedIn(target: EventTarget | undefined): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) {
    return true
  }
  return target instanceof HTMLInputElement && !NON_TEXT_INPUTS.has(target.type)
}

/**
 * What `choose` takes after what it picks from (epic `language` P66):  the words written, and its clauses.
 * - `thing` or `things` say what's picked, for the question when none is written:  `Choose a card`.
 */
export type ChooseOptions = {
  /** one, as written:  `"a card"`, `"one"` */
  thing?: string
  /** several, as written:  `"cards"`;  `it` is a list */
  things?: string
  /** `with prompt "Which card?"`:  the question */
  prompt?: string
  /** `showing 10 at a time`:  how many rows show before the list scrolls */
  shown?: number
  /** `between 2 and 4 cards`:  the fewest that may be picked */
  least?: number
  /** `up to 2 cards`:  the most that may be picked */
  most?: number
}

/** What `choose()` gives back:  one of `list`'s items, or a list of them when several are picked (`things`). */
export type Chosen<T, Options extends ChooseOptions> = Options extends { things: string } ? T[] : T

/** One row of `choose`'s dialog:  its words, and its color's hue name when it's a color (`chooseColor()`). */
export type ChoiceRow = { title: string; color?: string }

/** A row and what picking it gives back. */
type Choice = ChoiceRow & { value: unknown }

/** How many rows `choosePositions()` may pick, and how many show at once. */
export type ChoosePositionsOptions = {
  /** pick several:  checks, then ok */
  several?: boolean
  /** the fewest */
  least?: number
  /** the most */
  most?: number
  /** how many rows show before the list scrolls */
  shown?: number
}

/**
 * `choose()` and `chooseColor()`, once their rows are made:  ask, then what was picked, and `the result`.
 * - See `choose()`.
 */
async function chooseFrom(choices: Choice[], options: ChooseOptions): Promise<unknown> {
  core.RUNTIME?.actions.throwIfCanceled()
  const several = options.things !== undefined
  const nothing = several ? [] : undefined
  if (!choices.length) return (keepResult(CANCEL), nothing)
  const { least, most, shown } = options
  const rows = choices.map(({ title, color }) => (color ? { title, color } : { title }))
  const positions = await core.choosePositions(chooseMessage(options), rows, { several, least, most, shown })
  if (!positions) return (keepResult(CANCEL), nothing)
  keepResult(OK)
  const picked = positions.map((position) => choices[position]?.value)
  return several ? picked : picked[0]
}

/**
 * The rows of what `choose` picks from, and what each gives back.
 * - A list (or anything listed:  a `Set`):  each item, named by `titleOfThing()`
 * - A record, or a `Map`:  its keys the rows, its values what's picked (Q73)
 * - Anything else:  none.
 */
function choicesOf(list: unknown): Choice[] {
  if (list instanceof Map) return [...list].map(([key, value]) => ({ title: String(key), value }))
  if (Array.isArray(list) || (typeof list === "object" && list !== null && Symbol.iterator in list)) {
    return [...(list as Iterable<unknown>)].map((value) => ({ title: titleOfThing(value), value }))
  }
  if (isRecord(list)) return Object.entries(list).map(([title, value]) => ({ title, value }))
  return []
}

/** Is `value` a plain record, `{ "Easy": 1 }`, and not a thing? */
function isRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

/**
 * What a list's item says it's called:  its `title`, else its `label`, else its `name`, else itself as text.
 * - How a menu filled from a list names its items too (`acting.ts`), and `choose`'s rows.
 */
export function titleOfThing(thing: unknown): string {
  const named = thing as { title?: unknown; label?: unknown; name?: unknown } | undefined
  if (typeof named?.title === "string") return named.title
  if (typeof named?.label === "string") return named.label
  if (typeof named?.name === "string") return named.name
  return String(thing)
}

/**
 * `choose`'s question:  the one written, else from the words written, in the program's language:
 * `Choose a card`, `Choose up to 2 cards`.
 */
function chooseMessage({ prompt, thing = "", things, least, most }: ChooseOptions): string {
  if (prompt !== undefined) return prompt
  if (things === undefined) return core.message("choose-thing", { thing })
  if (least !== undefined && most !== undefined) return core.message("choose-between", { least, most, things })
  if (most !== undefined) return core.message("choose-up-to", { most, things })
  return core.message("choose-things", { things })
}

/** With no Spell UI:  the first row, or as many of the first as `least` asks. */
function firstPositions(count: number, { several, least = 1 }: ChoosePositionsOptions): number[] | undefined {
  if (!count) return undefined
  const picked = several ? Math.min(Math.max(least, 1), count) : 1
  return Array.from({ length: picked }, (_, position) => position)
}

/**
 * What core uses of the page's Spell UI runtime (`UI`, `spell-ui`):  typed here, as core never imports `ui`.
 * - Its `modals` work once the `ui-modal` family is defined:  a runner's page defines every family.
 */
type PageUI = {
  /** resolves with the runtime once its services are in:  `UI.load()` */
  load(): Promise<PageUI>
  /** a toast:  `UI.toast()`, its options the ones `notify` uses (Spell UI's `ToastOptions`) */
  toast(options: PageToastOptions): { closed: Promise<void> }
  /** toasts:  `UI.toasts`;  `ready()` resolves once one can show, importing the family the first time */
  toasts: { ready(): Promise<void> }
  /** dialogs that answer with a promise:  `UI.modals` */
  modals: {
    alert(options: PageDialog): Promise<void>
    confirm(options: PageDialog): Promise<boolean>
    prompt(options: PageDialog & { value?: string }): Promise<string | undefined>
    choose(options: PageDialog & ChoosePositionsOptions & { rows: ChoiceRow[] }): Promise<number[] | undefined>
  }
  /** the page's keyboard shortcuts:  `UI.keyboard`;  `register()` answers how to stop */
  keyboard: {
    register(registration: {
      chord: string
      handler: (event: KeyboardEvent) => boolean
      /** over another registration of the chord on purpose:  no warning (`KeyRegistrationOptions.layered`) */
      layered?: boolean
    }): () => void
  }
}

/**
 * What `alert`, `warn` and `confirm` take after their message, once a title or a size is written
 * (spell's `dialogArguments()`;  epic `language` T143, T144).
 * - Older compiled code passes the buttons' words one by one instead, and still works.
 */
export type DialogOptions = {
  /** `titled "Solitaire"`:  its heading */
  title?: string
  /** `in big text`:  its message's size, Spell UI's size word (`small`, `big`, `huge`) */
  size?: string
  /** `with "New game"`:  the ok button's words */
  okText?: string
  /** `confirm`'s cancel button's words */
  cancelText?: string
}

/** A dialog as the page's Spell UI takes it:  `UI.modals`' `ModalOptions`, the part core uses. */
type PageDialog = {
  message: string
  title?: string
  size?: string
  okText?: string
  cancelText?: string
  /** read the message as Markdown where it has some:  always, for a Spell program's dialogs */
  markdown?: boolean
  /** the element it opens in, wearing that element's theme:  the running site's frame (`dialogFor()`) */
  within?: Element
}

/**
 * The dialog `alert`, `warn`, `confirm` and `prompt` ask the page for:  `message` as text, and their buttons' words,
 * passed one by one (`okText`, `cancelText`) or as `DialogOptions`.
 * - Its message is read as Markdown (epic `language` T145):  `alert "# You won!"` draws a heading, `**42**` bold.
 *   Spell UI draws it sanitized, and only where it has Markdown in it:  a plain message looks as it always did.
 * - A program with a site:  it opens inside the site's frame (`SiteBase.dialogPlace`), so it wears the site's theme
 *   (its font, colours and buttons), not the page's around it (the editor's, in Run).
 */
function dialogFor(message: unknown, options: string | DialogOptions = {}, cancelText?: string): PageDialog {
  const words = typeof options === "string" ? { okText: options, cancelText } : options
  const within = (core.RUNTIME?.site as { dialogPlace?: Element } | undefined)?.dialogPlace
  return { ...words, message: String(message), markdown: true, ...(within && { within }) }
}

/**
 * What `notify` takes after its message, one option per clause of `notify` (`rules/UI/Notify.ts`).
 * - Named as Spell UI's toast options are (`ToastOptions`), but for `time`, `units` and `button`.
 */
export type NotifyOptions = {
  /** bold first line:  `titled "Better?"` */
  title?: string
  /** its kind and colour words:  `"success"`, `"inverted red"` */
  class?: string
  /** where on the screen:  `"top left"`, `"centered"`, `"bottom right"` (Spell UI's default) */
  position?: string
  /** how long it shows, in `units`:  `for 5 seconds`;  `0`, `until clicked`;  none, as long as reading it takes */
  time?: number
  /** `time`'s unit, a key of `core.TIME_UNITS_MAP`;  default `"seconds"` */
  units?: string
  /** a bar counting the time down:  `with a progress bar at the top` */
  showProgress?: "top" | "bottom"
  /** the bar fills up instead of emptying:  `... filling up` */
  progressUp?: boolean
  /** toasts at its position line up side by side */
  horizontal?: boolean
  /** `false`:  the countdown keeps running under the pointer, `without pausing` */
  pauseOnHover?: boolean
  /** a button that closes it:  `with "Got it"`;  it stays until it's closed */
  button?: string
  /** buttons that DO something, e.g. Retry and Show me:  each closes it;  it stays until it's closed */
  actions?: readonly NotifyAction[]
}

/** One button of `NotifyOptions.actions`. */
export type NotifyAction = {
  /** what it says */
  text: string
  /** pressed */
  click: () => void
}

/** What core hands Spell UI's `UI.toast()`:  a copy of the part of its `ToastOptions` that `notify` uses. */
type PageToastOptions = Omit<NotifyOptions, "time" | "units" | "button" | "actions"> & {
  message: string
  /** read the message as Markdown where it has some:  always, for a Spell program's toasts (epic `language` P64) */
  markdown?: boolean
  displayTime?: number | "auto"
  actions?: { text: string; click?: () => void }[]
}

/**
 * `notify`'s message and options as Spell UI's toast options:  its time in milliseconds, its button an action.
 * - Its message is read as Markdown, as a dialog's is (epic `language` P64):  Spell UI draws it sanitized, and only
 *   where it has Markdown in it.
 */
function toastOptionsFor(message: string, options: NotifyOptions): PageToastOptions {
  const { time, units = "seconds", button, actions: pressed = [], ...toastOptions } = options
  const actions = [...pressed, ...(button ? [{ text: button }] : [])]
  const displayTime = actions.length
    ? 0
    : time === undefined
      ? "auto"
      : Math.round(time * (core.TIME_UNITS_MAP[units] ?? 1000))
  return { ...toastOptions, message, markdown: true, displayTime, ...(actions.length ? { actions } : {}) }
}

/** Does a toast stay until it's closed?  It has a button, or a time of 0. */
function toastStays(options: NotifyOptions): boolean {
  return !!options.button || options.time === 0
}

/**
 * The page's Spell UI runtime, if there is one -- `undefined` under node, or on a page without Spell UI.
 * - Where Spell UI keeps it, so every bundle on the page shares it (`RUNTIME_KEY`, `ui`'s `runtime.types.ts`).
 */
function pageUI(): PageUI | undefined {
  return (globalThis as Record<symbol, PageUI | undefined>)[UI_RUNTIME_KEY]
}

/** Spell UI's `RUNTIME_KEY`:  a copy, as core never imports `ui`. */
const UI_RUNTIME_KEY = Symbol.for("spell-ui:runtime")
