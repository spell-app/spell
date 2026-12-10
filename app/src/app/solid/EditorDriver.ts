import { createEffect } from "solid-js"

import { E } from "spell/element"
import { SP } from "spell/parser/spell"
import { editor, runtimeConsole } from "spell/app/app/editor"
import { debugging } from "spell/app/app/Debugging"
import { appTexts } from "spell/app/app/ui/AppTexts"
import { codeEditorNow } from "spell/app/app/pages/editorHotkeys"
import { CodeOutputShown } from "spell/app/app/solid/CodeOutput"
import type { SpellCodeMirror } from "spell/app/app/ui/codemirror/SpellCodeMirror"
import { AppAnatomy, type AnatomyLook } from "./AppAnatomy"
import { ChangeThis } from "./ChangeThis"
import { CodeSettings } from "./CodeSettings"
import { CodeShown, EditorMode, ProgramPanelShown, type Mode, type ProgramTabId } from "./EditorMode"
import { EDITOR_TOURS, EditorTours } from "./EditorTours"
import { Inspector, type InspectorPanel } from "./Inspector"
import { InspectorWrites } from "./InspectorWrites"
import { LineNumbers } from "./InputEditor"
import { Palette } from "./Palette"

/****************
 * ### `EditorDriver`
 * What the words that drive the editor DO (epic `language` P71):  `switch the editor to edit mode`, `show the editor
 * inspector`, `when entering edit mode` ... and the editor's own menus, which run the same commands.
 * - The commands' list, and who may use each, is the language's:  `SP.EDITOR_COMMANDS`.
 * - Compiled Spell finds it by a global symbol (`core.driveEditor()`, `core.whenEditor()`):  the core never imports
 *   the editor, and each app's copy of the core finds the same one.
 *   - `install()` puts it there, once, as the editor's own Spell loads (`MenuBar.tsx`).
 *   - Outside the editor there's none, so the words do nothing.
 * - Who may (Owen, epic `editor` Q7):
 *   - the editor's own Spell, and its menus:  every command
 *   - an app's own Spell:  only a command that SHOWS something, and only just after a click or a key press in the app
 *     (the core says which, `EditorCaller`);  else it says why on the app's console
 * - It sends the events `when` and `after` hear (`SP.EDITOR_EVENTS`), from what the editor shows, whoever changed it:
 *   so a toggle sends the show or the hide it did, and a click on the top bar's buttons sends them too.
 ****************/
export class EditorDriver {
  /** The driver on the page, once installed. */
  private static installed: EditorDriver | undefined

  /** Each event's listeners. */
  private readonly listeners = new Map<string, Set<(about: unknown) => void>>()
  /** The mode before the one showing now:  `switch the editor back` goes there. */
  private previousMode: Mode | undefined
  /** A restart was asked for:  the next run sends `restarting`, not `compiling`. */
  private isRestarting = false

  /**
   * Put the driver on the page, once, and start sending its events.
   * - SIDE EFFECT:  `globalThis[Symbol.for("spell:editor")]`.
   */
  static install(): EditorDriver {
    if (EditorDriver.installed) return EditorDriver.installed
    const driver = new EditorDriver()
    EditorDriver.installed = driver
    ;(globalThis as Record<symbol, unknown>)[EDITOR_KEY] = driver
    driver.followTheEditor()
    return driver
  }

  /**
   * Do `command` for compiled Spell, when `from` may (see the class):  else a line saying why not, for the app's
   * console, in the editor's language.
   */
  run = (command: string, args: readonly unknown[], from: SP.EditorCaller): string | void => {
    const spec = (SP.EDITOR_COMMANDS as Record<string, SP.EditorCommandSpec | undefined>)[command]
    if (!spec) return appTexts.text("driveEditorUnknown", { command })
    if (!from.editor) {
      if (!spec.shows) return appTexts.text("driveEditorNotShown", { command })
      if (!from.gesture) return appTexts.text("driveEditorNoClick", { command })
    }
    return this.do(command as SP.EditorCommandName, args.flat())
  }

  /** Call `listener` each time the editor sends `event`, with what it's about;  returns how to stop. */
  on = (event: string, listener: (about: unknown) => void): (() => void) => {
    let listeners = this.listeners.get(event)
    if (!listeners) this.listeners.set(event, (listeners = new Set()))
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  /**
   * Do `command` with `args`, asking nobody:  the editor's menus (`EDITOR_MENU_COMMANDS`), and `run()` once allowed.
   * - Returns a line saying why it couldn't, if it couldn't.  NEVER throws:  work that fails later is the editor's
   *   error.
   */
  do(command: SP.EditorCommandName, args: readonly unknown[] = []): string | void {
    const [first, second, third] = args
    // Spell's text and numbers:  a thing has no name to give here
    const text = (value: unknown) => (typeof value === "string" || typeof value === "number" ? String(value) : "")
    const line = (value: unknown) => Math.max(0, Number(value) - 1)
    const later = (work: Promise<unknown>) => {
      work.catch((error: unknown) => editor.showError(error))
    }
    switch (command) {
      case "switchTo":
        return this.switchTo(first as Mode)
      case "switchBack":
        return this.previousMode ? this.switchTo(this.previousMode) : undefined
      case "startInspecting":
        if (!Inspector.isOpen) Inspector.toggle()
        else Inspector.startInspecting()
        return
      case "stopInspecting":
        return Inspector.stopInspecting()
      case "inspect":
        return this.inspect(args)
      case "showInCode": {
        const element = isObject(first) && Inspector.elementDrawing(first)
        if (!element || !Inspector.showWritten(element)) return this.cant(command, "driveWhyNothingDrawn")
        return
      }
      case "showInAnatomy": {
        const element = isObject(first) ? Inspector.elementDrawing(first) : undefined
        if (!element) return this.cant(command, "driveWhyNothingDrawn")
        AppAnatomy.show()
        AppAnatomy.focusOn(element)
        return
      }
      case "showAnatomyAs":
        AppAnatomy.show()
        AppAnatomy.setLook(first as AnatomyLook)
        return
      case "show":
      case "hide":
      case "toggle":
        return this.showPanel(first as SP.EditorPanelName, command)
      case "pinAddPalette":
      case "unpinAddPalette":
        // REFACTOR:  the add palette has no pin of its own yet;  its bar stays open until it's hidden
        return Palette.showBar(command === "pinAddPalette")
      case "softWrap":
        return CodeSettings.choose("wrapLines", !!first)
      case "open":
        later(this.open(text(first), second === undefined ? undefined : line(second)))
        return
      case "find":
        later(this.find(text(first), second === undefined ? undefined : text(second)))
        return
      case "saveDraft":
        return later(editor.saveDraft())
      case "discardDraft":
        return later(editor.deleteDraft())
      case "makeNew":
        if (first === "app") return later(editor.createApp())
        if (first === "project") return later(editor.createProject())
        return later(editor.createFile())
      case "makePropertyEditor":
        return later(editor.createPropertyEditor(typeof first === "string" ? first : typeNameOf(first)))
      case "restartApp":
        this.isRestarting = true
        return later(editor.restartApp())
      case "resetApp":
        return later(editor.resetApp())
      case "runTests":
        return later(editor.runTests())
      case "clearConsole":
        runtimeConsole()?.clear()
        return
      case "startDebugging":
        return debugging.start()
      case "stopDebugging":
        return debugging.stop()
      case "addBreakpoint":
        return this.addBreakpoint(line(first), text(second))
      case "step":
        if (first === "into") debugging.stepInto()
        else if (first === "out") debugging.stepOut()
        else debugging.stepOver()
        return
      case "continueDebugging":
        debugging.goOn()
        return
      case "explainLines":
        later(this.explain(text(third), line(first), line(second)))
        return
      case "explainThing":
        later(this.explainThing(first))
        return
      case "goHome":
        return editor.showProjectChooser()
      case "showProjectSettings":
        return editor.showProjectSettings()
      case "showProjectVersions":
        return later(editor.showVersions())
      case "chatWithAgent":
        return this.chat(text(first))
      case "startEditorTour":
        return this.startTour(text(first))
      default:
        /* if (command satisfies never) */ return appTexts.text("driveEditorUnknown", { command })
    }
  }

  ////////////////
  // ## The commands
  ////////////////

  /** Show the project in `mode`;  Design needs a view to design, Site a site. */
  private switchTo(mode: Mode): string | void {
    if (mode === "site" && !EditorMode.hasSite) return this.cant("switchTo", "driveWhyNoSite")
    EditorMode.show(mode)
  }

  /** Inspect each of `things`, the last one picked;  open the Inspector to show it. */
  private inspect(things: readonly unknown[]): string | void {
    const elements = things.filter(isObject).flatMap((thing) => Inspector.elementDrawing(thing) ?? [])
    const last = things.at(-1)
    if (things.length === 1 && isObject(last)) return Inspector.inspectThing(last)
    if (!elements.length) return this.cant("inspect", "driveWhyNothingDrawn")
    Inspector.open()
    Inspector.selectAll(elements)
  }

  /**
   * Show, hide or toggle `panel`.
   * - `show` never hides, `hide` never shows (Owen, epic `editor` Q4).
   * - A card of the Inspector opens the Inspector to show it;  a tab of the Program panel opens the panel.
   */
  private showPanel(panel: SP.EditorPanelName, way: "show" | "hide" | "toggle"): string | void {
    const isShowing = panelShowing(panel)
    const shows = way === "toggle" ? !isShowing : way === "show"
    if (shows === isShowing && isShowing !== undefined) return
    const path = editor.project?.path
    switch (panel) {
      case "inspector":
        return shows ? Inspector.open() : Inspector.close()
      case "code":
        if (shows) EditorMode.show("edit")
        return CodeShown.set(path, shows)
      case "compiled":
        if (shows) EditorMode.show("edit")
        return CodeOutputShown.set(shows ? CodeOutputShown.shownOrNext : undefined)
      case "program":
        if (shows) this.showProgramPanel()
        else ProgramPanelShown.set(false)
        return
      case "console":
      case "viewTree":
      case "viewReference":
        if (!shows) return ProgramPanelShown.set(false)
        this.showProgramPanel()
        return ProgramPanelShown.showTab(PROGRAM_TAB_OF[panel])
      case "properties":
      case "inspectorCode":
      case "views": {
        const card = INSPECTOR_CARD_OF[panel]
        if (shows) Inspector.open()
        if (Inspector.isFolded(card) === shows) Inspector.toggleFolded(card)
        return
      }
      case "addPalette":
        Palette.showBar(shows)
        if (shows) EditorMode.show("edit")
        return
      case "lineNumbers":
        if (LineNumbers.isShowing !== shows) LineNumbers.toggle()
        return
      case "anatomy":
        return shows ? AppAnatomy.show() : AppAnatomy.hide()
      case "keyboardShortcuts":
        // REFACTOR:  the shortcuts dialog has no way to close it from outside;  its own ✕ and Esc do
        if (!shows) return this.cant(way, "driveWhyCantHide")
        this.send("showing", panel)
        return editor.showShortcuts()
      case "help":
        return this.showMenu(HELP_MENU, shows, panel)
      case "toursMenu":
        if (!shows) return this.cant(way, "driveWhyCantHide")
        this.send("showing", panel)
        return EditorTours.showToursMenu()
      default:
        /* if (panel satisfies never) */ return this.cant(way, "driveWhyNoPanel")
    }
  }

  /** The Program panel, under the code, in Edit. */
  private showProgramPanel(): void {
    CodeShown.set(editor.project?.path, true)
    ProgramPanelShown.set(true)
    EditorMode.show("edit")
  }

  /** Open or close one of the top bar's menus, by its button's id. */
  private showMenu(id: string, shows: boolean, panel: SP.EditorPanelName): void {
    const popup = document.querySelector<HTMLElement & { visible: boolean }>(`ui-popup[for="${id}"]`)
    if (!popup) return
    popup.visible = shows
    this.send(shows ? "showing" : "hiding", panel)
  }

  /** Open file `name` (`Card.spell`) in the code, at `line` (from 0) when given. */
  private async open(name: string, line?: number): Promise<void> {
    const file = InspectorWrites.fileNamed(name)
    if (!file)
      throw new TypeError(
        appTexts.text("driveEditorCant", { command: `open "${name}"`, why: appTexts.text("driveWhyNoFile") })
      )
    CodeShown.set(editor.project?.path, true)
    EditorMode.show("edit")
    const at = { line: line ?? 0, ch: 0 }
    await editor.showFileAt(file.path, line === undefined ? undefined : { anchor: at, head: at })
  }

  /** Find `words` in the code:  in file `name` when given, else the file showing. */
  private async find(words: string, name?: string): Promise<void> {
    if (name) await this.open(name)
    else EditorMode.show("edit")
    codeEditorNow()?.find(words)
  }

  /** A breakpoint at `line` (from 0) of file `name`, beside the ones it has. */
  private addBreakpoint(line: number, name: string): string | void {
    const file = InspectorWrites.fileNamed(name)
    if (!file) return this.cant("addBreakpoint", "driveWhyNoFile")
    const lines = debugging.breakpoints.get(file.path) ?? []
    if (!lines.includes(line)) debugging.setBreakpoints(file.path, [...lines, line])
  }

  /** Explain This, on lines `from` to `to` (from 0) of file `name`:  as the code's right click does. */
  private async explain(name: string, from: number, to: number): Promise<void> {
    await this.open(name)
    const file = InspectorWrites.fileNamed(name)
    if (!file) return
    const lastLine = (file.contents ?? "").split("\n")[to] ?? ""
    await editor.showFileAt(file.path, { anchor: { line: from, ch: 0 }, head: { line: to, ch: lastLine.length } })
    await this.explainSelection()
  }

  /** Explain This, on the code that draws `thing`. */
  private async explainThing(thing: unknown): Promise<void> {
    const element = isObject(thing) ? Inspector.elementDrawing(thing) : undefined
    if (!element || !Inspector.showWritten(element)) {
      throw new TypeError(
        appTexts.text("driveEditorCant", { command: "explain", why: appTexts.text("driveWhyNothingDrawn") })
      )
    }
    await this.explainSelection()
  }

  /** Explain This on the code editor's selection, its lines' words asked of its language. */
  private async explainSelection(): Promise<void> {
    const [{ explainedLines }, { ExplainThis }] = await Promise.all([
      import("spell/app/app/ui/codemirror/CodeMirrorMenu"),
      import("./ExplainThis")
    ])
    const code = codeEditorNow() as SpellCodeMirror | undefined
    if (!code) return
    await ExplainThis.open(await explainedLines(code), code.file.project?.projectId)
  }

  /** Ask the agent `text` about what's selected in the app:  Change This, sent at once. */
  private chat(text: string): string | void {
    if (!Inspector.selected) return this.cant("chatWithAgent", "driveWhyNothingSelected")
    ChangeThis.open()
    void ChangeThis.send(text)
  }

  /** Start the editor's tour `name`:  by its id (`design`) or its title in the Help menu. */
  private startTour(name: string): string | void {
    const tour = EDITOR_TOURS.find(
      (each) => each.id === name.toLowerCase() || appTexts.text(each.menu).toLowerCase() === name.toLowerCase()
    )
    if (!tour) return this.cant("startEditorTour", "driveWhyNoTour")
    EditorTours.start(tour.id)
  }

  /** Why `command` can't be done now:  `why`, a key of the editor's texts. */
  private cant(command: string, why: DriveRefusal): string {
    return appTexts.text("driveEditorCant", { command, why: appTexts.text(why) })
  }

  ////////////////
  // ## The events
  ////////////////

  /** Tell `event`'s listeners, with what it's about.  NEVER throws:  a listener that throws is logged. */
  send(event: SP.EditorEventName, about?: unknown): void {
    for (const listener of this.listeners.get(event) ?? []) {
      try {
        listener(about)
      } catch (error) {
        console.error(error)
      }
    }
  }

  /** Send each event as what the editor shows changes, for as long as the page lasts. */
  private followTheEditor(): void {
    E.Reactive.ownRoot(() => {
      this.follow(
        () => modeOf(EditorTours.modeNow()),
        (now, before) => {
          if (before) {
            this.previousMode = before
            this.send("exiting", before)
          }
          this.send("entering", now)
        }
      )
      this.follow(
        () => Inspector.isInspecting,
        (now) => this.send(now ? "inspectingStarts" : "inspectingStops")
      )
      this.follow(
        () => Inspector.inspected?.value,
        (now) => {
          if (now) this.send("inspecting", now)
        }
      )
      for (const panel of SP.EDITOR_PANELS) {
        this.follow(
          () => panelShowing(panel),
          (now, before) => {
            if (now !== undefined && before !== undefined) this.send(now ? "showing" : "hiding", panel)
          }
        )
      }
      this.follow(
        () => editor.file?.path,
        (now) => {
          if (now) this.send("opening", now.split("/").at(-1))
        }
      )
      this.follow(
        () => editor.programRuns,
        (_now, before) => {
          if (before === undefined) return
          this.send(this.isRestarting ? "restarting" : "compiling")
          this.isRestarting = false
        }
      )
      this.follow(
        () => debugging.stopped,
        (now) => {
          if (now) this.send("pausing", now.path.split("/").at(-1))
        }
      )
    })
  }

  /**
   * Call `changed` each time `read` gives a new value (not the first time, unless it's set), with the one before.
   * - Effects never compare by themselves:  this does.
   */
  private follow<T>(read: () => T, changed: (now: T, before: T | undefined) => void): void {
    let before: T | undefined
    let isFirst = true
    createEffect(read, (now) => {
      const was = before
      const wasFirst = isFirst
      before = now
      isFirst = false
      if (wasFirst ? now === undefined || now === false : now === was) return
      changed(now, wasFirst ? undefined : was)
    })
  }
}

/** Where the editor puts its driver, on `globalThis`:  the core reads it there (`core.driveEditor()`). */
const EDITOR_KEY = Symbol.for("spell:editor")

/** The Help menu's button's id, in the top bar (`MenuBar.tsx`). */
const HELP_MENU = "HelpBarMenu"

/** The Program panel's tab for each panel the words name. */
const PROGRAM_TAB_OF: Record<"console" | "viewTree" | "viewReference", ProgramTabId> = {
  console: "output",
  viewTree: "tree",
  viewReference: "reference"
}

/** The Inspector's card for each card the words name. */
const INSPECTOR_CARD_OF: Record<"properties" | "inspectorCode" | "views", InspectorPanel> = {
  properties: "properties",
  inspectorCode: "code",
  views: "views"
}

/** Why the editor can't do a command:  a key of its texts. */
type DriveRefusal =
  | "driveWhyNothingDrawn"
  | "driveWhyNothingSelected"
  | "driveWhyNoSite"
  | "driveWhyNoFile"
  | "driveWhyNoTour"
  | "driveWhyNoPanel"
  | "driveWhyCantHide"

/**
 * Is `panel` showing now (reactive)?  `undefined` for a dialog or a menu nothing here can read:  only `show`
 * sends its event.
 */
function panelShowing(panel: SP.EditorPanelName): boolean | undefined {
  const path = editor.project?.path
  // the code and what shows beside it show only in Edit and Design, as View's ticks say
  const isEditing = EditorMode.isEditing(modeOf(EditorTours.modeNow()))
  const showsCode = isEditing && !CodeShown.isClosed(path)
  const showsProgram = showsCode && ProgramPanelShown.isShowing
  switch (panel) {
    case "inspector":
      return Inspector.isOpen
    case "code":
      return showsCode
    case "compiled":
      return isEditing && !!CodeOutputShown.target
    case "program":
      return showsProgram
    case "console":
    case "viewTree":
    case "viewReference":
      return showsProgram && ProgramPanelShown.tab === PROGRAM_TAB_OF[panel]
    case "properties":
    case "inspectorCode":
    case "views":
      return Inspector.isOpen && !Inspector.isFolded(INSPECTOR_CARD_OF[panel])
    case "addPalette":
      return isEditing && Palette.isBarShown
    case "lineNumbers":
      return LineNumbers.isShowing
    case "anatomy":
      return AppAnatomy.isShowing
    default:
      /* if (panel is a dialog or a menu) */ return undefined
  }
}

/** The mode the editor's page shows, by the words' name for it:  `runner` is `run`. */
function modeOf(page: string): Mode {
  return (page === "runner" ? "run" : page) as Mode
}

/** Is `value` an object:  one of the program's things? */
function isObject(value: unknown): value is object {
  return typeof value === "object" && value !== null
}

/** The type name of `thing`, for `make a property editor for the stock`. */
function typeNameOf(thing: unknown): string | undefined {
  return isObject(thing) ? thing.constructor.name : undefined
}
