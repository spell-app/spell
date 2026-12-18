/**
 * Running a program's ACTIONS, the one way every press, key and menu item runs them (epic `elemental-spell` P10).
 * - An action is a template's method with a description (`described.ts`):  its title, icon, shortcuts, when it's
 *   enabled or selected, what its undo is called (Q33, Q38).
 * - `core.runAction(thing, "turnOver", "key")` is the ONE choke point:
 *   - it runs nothing while the action isn't enabled
 *   - it runs one at a time (`ActionQueue`, epic `language` Q6):  a repeat is ignored, another waits its turn
 *   - an action `undoable as "Turn Card"` runs as one undo step (`undoing.ts`, C11)
 *   - then it tells whoever listens that the person did it, and how (`core.onActionRun()`):  tours, analytics, tests
 * - Shortcuts:  `core.runShortcut(focused, key)` finds the first ENABLED action bound to the key, starting at the
 *   focused thing and going up its chain to the app (Q35 B), and runs it;  then up the chains of the things whose
 *   drawings hold the focus, when the page hands those too.
 *   `meta` is command on a Mac, control elsewhere (Q31).
 * - MENUS:  a template's named lists of its actions (Q34, Q41), `- its "game menu" is a menu of "deal" and "undo"`,
 *   compiled to `core.describeMenu(Game, "gameMenu", { items: ["deal", "undo"] })`.
 *   - `core.menuOf(thing, "game menu")` finds it on the thing or up its chain, and gives its items, each an action
 *     ready to draw:  a toolbar, the app's menu bar or a context menu draws the same list.
 *   - `core.menuBarOf(app)`:  the one its app names as its menu bar, `- its menu bar is "game menu"`.
 * - `undo` and `redo` are the app's own actions:  their titles follow the history, `Undo Turn Card`.
 * - Part of `core`:  imported by `spell/parser/core`'s barrel for its side effect.
 * - The queue's other doors:  `core.runPressed()` / `core.pressed()`, a click on a thing or in a drawing.
 *   `core.meanwhile()` and `core.holdWhile()` run what the program starts itself, reporting what fails.
 * - Knows nothing of the page:
 *   the runner calls it from its keys and clicks, and Spell UI's `<ui-action>` draws what `menuOf()` gives.
 */
import { CanceledError, Steps, initialCaps } from "spell/util"
import { OwnControls } from "spell/element/OwnControls"

import { core } from "./core"
import { ActionQueue } from "./ActionQueue"
import { defineCoreModule } from "./core.types"
import { describedMethods, type ActionDescription } from "./described"
import { chainOf, waitOf } from "./sending"
import { ActionCanceled, runActing, type ActionInfo } from "./undoing"
import { drawnMenuItemsOf, keysGoToThePage, titleOfThing } from "./ui"

/** The ways an action is run, for whoever listens:  a key, a click on a button or menu item, or code. */
export type ActionWay = "key" | "click" | "menu" | "code"

/** What `core.onActionRun()` listeners hear:  the person did `name` (`title`) on `thing`, by `way`. */
export type ActionRun = {
  thing: object
  name: string
  title: string
  way: ActionWay
  /** Told if it's canceled (`core.cancelActions()`):  who started it drops what's theirs. */
  signal: AbortSignal
}

/**
 * One item of a menu, ready to draw:  an action on its thing, or a line between groups.
 * - Live:  `title`, `isEnabled` and `isSelected` read the thing each time, so a drawing that reads them follows it.
 * - `run()` runs it through `core.runAction()`, as a click on a menu item does.
 */
export type MenuItem =
  | {
      kind: "action"
      /** the action's method, e.g. `turnOver` */
      name: string
      /** the thing it runs on */
      thing: object
      readonly title: string
      icon?: string
      /** its first shortcut, as written, e.g. `meta+T` */
      shortcut?: string
      readonly isEnabled: boolean
      readonly isSelected: boolean
      run(way?: ActionWay): boolean
      /**
       * The attributes its row takes from the tag that wrote it, `<action "undo" icon-only />` in a `<context-menu>`:
       * `{ "icon-only": true }`;  none for a template's menu
       */
      readonly attributes?: Readonly<Record<string, string | boolean>>
    }
  | { kind: "separator" }
  | {
      kind: "menu"
      /** the menu's name as described, e.g. `fileMenu` */
      name: string
      /** the thing its items run on */
      thing: object
      readonly title: string
      /** its items, read afresh each time:  a menu filled from a list follows the list */
      readonly items: MenuItem[]
    }

/**
 * A menu's description, as compiled spell writes it.
 * - `items`:  its items' names, `-` for a line between groups;  a name that's another of the class's menus is a
 *   sub-menu (epic `language` P19), e.g. a menu bar's `["fileMenu", "editMenu"]`
 * - `title`, `titleFrom`:  its title, as an action's (`- titled "File"`);  else its name in words, `file menu`
 * - `each`, `action`:  a menu filled from a list (Q21):  the getter whose list it shows, and the action each
 *   item runs with it, e.g. `{ each: "moreExamplesItems", action: "openExample" }`;  then `items` is empty
 */
export type MenuDescription = { items: string[]; title?: string; titleFrom?: string; each?: string; action?: string }

/**
 * A function `core.steps()` runs:  a generator, on `this`, ending with a `T`.
 * - Each `yield`'s answer is whatever it waited for, as `await`'s is:  so compiled TypeScript reads it untyped.
 */
export type StepsRun<S, T> = (this: S) => Generator<unknown, T, any>

/** What's listening for actions run:  `core.onActionRun()`. */
const LISTENERS = new Set<(run: ActionRun) => void>()

/** Each class's own menus, by name. */
const MENUS = new WeakMap<Function, Map<string, MenuDescription>>()

export const actingMethods = defineCoreModule({
  /**
   * Run action `name` on `thing`, the ONE way every key, click and menu item runs one:  see the module's docs.
   * - Returns false, running nothing, while it isn't enabled, or `thing` has no such method.
   * - True otherwise, the person's press taken:  it ran, waits its turn, or is ignored as a repeat (`ActionQueue`).
   * - `way`:  how the person ran it, for the listeners.
   * - `args`:  what to call it with, e.g. the Inspector's.
   * - The listeners hear of it as it starts, not if it fails right there.
   * - A program running elsewhere (Python, `core.remote`):  it runs there, by its name,
   *   `{ "call": "auto_play", "on": "Solitaire#1" }`;  the page only asks if it's enabled (epic `language` T51).
   * - NEVER throws:  a failure is said on the program's console.
   */
  runAction(thing: object, name: string, way: ActionWay = "code", args: unknown[] = []): boolean {
    const method = (thing as Record<string, unknown>)[name]
    if (typeof method !== "function" || !actingMethods.isActionEnabled(thing, name)) return false
    const description = describedAction(thing, name)
    const queue = queueNow()
    const title = actingMethods.actionTitle(thing, name)
    const action = {
      thing,
      name,
      title,
      replacesLast: description?.replacesLast,
      run: () => (core.remote ? core.remote.run(thing, name, args) : (method.apply(thing, args) as unknown)),
      canRun: () => actingMethods.isActionEnabled(thing, name),
      onStart: (signal: AbortSignal) => tellListeners({ thing, name, title, way, signal })
    }
    if (description?.refusedWhileBusy && queue.isBusy) return true
    queue.enter(action)
    return true
  },

  /**
   * Run `run`, something a person pressed that isn't an action by name, through the queue (`ActionQueue`):
   * a click on a thing, a drop.
   * - `thing`, `name`:  a repeat is the same `name` on the same `thing`, e.g. `click`.
   * - `canRun`:  may it still run, when its turn comes?
   * - A program running elsewhere (Python, `core.remote`) keeps its own queue, so this only asks it.
   * - NEVER throws.
   */
  runPressed(thing: unknown, name: string, run: () => unknown, canRun?: () => boolean): void {
    queueNow().enter({ thing, name, title: name, run, canRun })
  },

  /**
   * `handler`, a click's in a drawing, as compiled spell writes it:  `onClick: core.pressed(this, () => this.deal())`.
   * - Pressed, it runs through the queue (`core.runPressed()`).  Its text is its name, so it's a repeat of itself
   *   however often the drawing is drawn.
   * - Only a handler written `async` holds the queue:  `() => core.notify("Saved!")` hands back a toast's promise,
   *   which a click needn't wait for.
   * - A click a control inside handled is that control's, as a browser's nested controls are (epic `data-explorer`
   *   I21):  a row's or a cell's `onClick` doesn't run for a click on a link or a button in it, which ran first and
   *   would be replaced, clicks running one after another.
   *   - Handled:  its own `onClick` ran, or its `link` was followed (`OwnControls.handledBy()`), or it's a control the
   *     browser acts on (a link, a button, a field:  `E.OwnControls`), inside the element and not its own drawing (a
   *     `<ui-button>`'s `<button>`).
   */
  pressed(thing: unknown, handler: (event: Event) => unknown): (event: Event) => void {
    const name = handler.toString()
    return (event) => {
      if (isInnerPress(event)) return
      actingMethods.runPressed(thing, name, () => waitOf(handler, handler(event)))
    }
  },

  /**
   * Steps running `run`, a generator function, on `self`:  what compiled spell's actions that wait are
   * (epic `solid-2-final` P27).
   *
   * ```js
   * dealTheCards() {
   *   return core.steps(this, function* dealTheCards() {
   *     this.score = 0
   *     yield core.pauseFor(20, "msec")
   *     yield this.turnOverTheNextCard()
   *   })
   * }
   * ```
   *
   * - Starts at once, as an `async` function does, and is a promise to whatever waits for it.
   * - Each `yield` is a wait:  a promise's answer, or other steps run as part of these.
   * - A person's action that is steps is held (`ActionQueue`):  the screen shows what it changes from its first wait on
   *   together, when it ends;  each pause (`core.pauseFor()`) shows what it changed so far.
   * - See `Steps`, in `spell/util`.
   */
  steps<S, T>(self: S, run: StepsRun<S, T>): Steps<T> {
    return Steps.of(self, run)
  },

  /**
   * Wait for `value` in steps, its answer typed:  what compiled TypeScript writes for each wait,
   * `const card = yield* core.waitFor(core.choose(cards))` (epic `solid-2-final` P27).
   * - A plain `yield`'s answer has no type, as its generator can't say what each wait gives;  this one's is `value`'s.
   * - Compiled javascript writes a plain `yield`:  the same wait.
   */
  *waitFor<T>(value: T): Generator<unknown, Awaited<T>, unknown> {
    return (yield value) as Awaited<T>
  },

  /**
   * Run `run` now, not holding the caller up:  it goes on beside whatever comes next, and its failure is said on the
   * program's console, rather than vanishing.
   * - Outside the queue:  people's actions don't wait for it.
   * - Returns when it has ended, however it ended.
   * - NEVER throws.
   */
  meanwhile(run: () => unknown): Promise<void> {
    const report = (error: unknown) => {
      if (!(error instanceof CanceledError)) core.console.error(error)
    }
    try {
      return Promise.resolve(run()).then(() => undefined, report)
    } catch (error) {
      report(error)
      return Promise.resolve()
    }
  },

  /**
   * Run each of `runs` at once, ending when they've all ended -- compiled from `at the same time:`, each its line.
   * - None waits:  they've ended by the time it returns, and nothing need wait for it.
   * - One that fails doesn't stop the others:  the first failure is thrown once they've all ended.
   */
  together(...runs: Array<() => unknown>): Promise<void> {
    return allEnded(runs.map((run) => run()))
  },

  /**
   * Call `method` for every item at once, ending when they've all ended -- a loop right in `at the same time:`.
   * - `method` gets `(value, position, collection)`, as `forEach()`.
   * - Throws as `together()` does.
   */
  eachTogether(collection: unknown, method: (...args: never[]) => unknown): Promise<void> {
    return allEnded(core.map(collection as never, method as never) as Iterable<unknown>)
  },

  /**
   * Run `run`, one of the program's own top-level steps, as `core.meanwhile()`, with people's actions waiting for it:
   * `core.holdWhile(() => solitaire.startANewGame())`.
   * - So the first draw comes at once, and a click during the opening deal waits its turn.
   * - Steps (`core.steps()`) are held, as a person's action is:  the opening deal shows dealt, never half dealt.
   * - Not while a recompiled program loads:  its pauses never end, so it would hold everything back for good.
   * - No undo step:  what the program does to start (the opening deal) is no one's to undo, as an action run by it
   *   that `can't be undone` -- even an action it calls, every one being undoable (epic `language` P55, Q60).
   *   Python's does the same, as its `create()` runs before its actions are described.
   */
  holdWhile(run: () => unknown): void {
    const history = core.RUNTIME?.history
    const unrecorded = history ? () => history.run({ cantBeUndone: "keeps history" }, run) : run
    const step = actingMethods.meanwhile(() => {
      const ran = unrecorded()
      // steps:  the opening deal is held too, as an action is (`ActionQueue`):  its pauses show it card by card
      // not while a recompiled program loads:  its pauses never end, and a held run would keep the page's changes
      const holds = Steps.isSteps(ran) && !ran.isDone && !isStepping() && !core.isCarryingOver
      return holds ? Steps.held(ran) : ran
    })
    if (!core.isCarryingOver) core.RUNTIME?.actions.holdFor(step)
  },

  /**
   * Run `open`, the program's whole opening -- importing it, which runs its top level -- as can't be undone:
   * `program = await core.runOpening(() => import(url))`.
   * - So nothing it does as it starts is an undo step, and Undo isn't lit the moment it opens (epic `language` J180):
   *   not an action it calls at its top level, nor one that action calls.
   * - Its top-level tests run inside it too:  what they change is no step either.
   * - Ends when `open`'s promise settles;  what a person does afterwards is an undo step as before.
   *   - An action it started that waits, not held (`holdWhile()`), keeps its step open past the opening:
   *     what it changes once the opening's over is recorded.
   * - Every runner runs a program through it:  the app's, VS Code's and `<spell-viewer>`'s (`runCompiled()`),
   *   and `spell run` / `spell test`'s (`runProject.ts`).
   *   Python's is `core.run_opening()`, around its `run_program()`.
   * - No program running:  `open` just runs.
   */
  runOpening<T>(open: () => T): T {
    const history = core.RUNTIME?.history
    return history ? history.run({ cantBeUndone: "keeps history" }, open) : open()
  },

  /**
   * Run `act`, a top-level action's steps, as an action:  ONE undo step titled `undoneAs`, or none (`cantBeUndone`).
   * Returns what `act` returns.
   *
   * ```js
   * export function dealTheCards() {
   *   return core.asAction({ undoneAs: "Deal the Cards" }, () => {
   *     solitaire.deal()
   *   })
   * }
   * ```
   *
   * - `act`, one that waits:  a generator function, run as steps (`core.steps()`), `function* () { ... }`.
   * - What compiled spell writes for an action outside any type (`to deal the cards`, epic `language` J149):
   *   a type's is declared on its class instead (`describeAction()`), which a function has none of.
   * - As a declared action runs (`UndoHistory.run()`):  one it's called by takes it in, its step and all.
   * - `cancels`:  it may `cancel` -- see `cancel()`.
   * - No program running:  `act` just runs.
   */
  asAction<T>(info: ActionInfo, act: (() => T) | (() => Generator<unknown, T, unknown>)): T {
    const run = isGeneratorFunction(act) ? () => Steps.of(undefined, act) as T : (act as () => T)
    const acting = () => runActing(run, { cancels: info.cancels, after: [] }) as T
    const history = core.RUNTIME?.history
    return history ? history.run(info, acting) : acting()
  },

  /**
   * Call off the action running, compiled from `cancel` (epic `language` P56):  `if (!core.canTake(pile, this)) core.cancel()`.
   * - Every change it made is put back, it leaves no undo step, its after hooks don't run, and it answers no:
   *   see `runActing()` (`undoing.ts`).
   * - Throws `ActionCanceled`, which the action catches:  NEVER returns.
   */
  cancel(): never {
    throw new ActionCanceled("canceled")
  },

  /**
   * Cancel what a person started that's still running or waiting:  it stops at its next wait, silently (`ActionQueue`).
   * - With `thing`, or its action `name` too, only theirs.  True if anything was.
   * - What it wrote to properties stays.
   */
  cancelActions(thing?: object, name?: string): boolean {
    return queueNow().cancel(thing, name)
  },

  /** The action a person started that's running now:  its `thing`, its `name`, and a `signal` told if it's canceled. */
  runningAction() {
    return core.RUNTIME?.actions.current
  },

  /** When action `name` on `thing` ends, or is dropped, if it's running or waiting its turn:  e.g. a button's busy state. */
  actionFinishing(thing: object, name: string): Promise<void> | undefined {
    return core.RUNTIME?.actions.finishing(thing, name)
  },

  /**
   * Is action `name` enabled on `thing` now:  its `enabled when` says yes, or it has none.
   * - A failing `enabled when` counts as no.  Live:  a drawing that asks follows it.
   */
  isActionEnabled(thing: object, name: string): boolean {
    return testOf(thing, describedAction(thing, name)?.enabledWhen) ?? true
  },

  /** Is action `name` selected on `thing` now (its menu item ticked):  its `selected when` says so.  Live. */
  isActionSelected(thing: object, name: string): boolean {
    return testOf(thing, describedAction(thing, name)?.selectedWhen) ?? false
  },

  /**
   * Action `name`'s title on `thing`, as people read it:  its description's, its live title's (`Undo Turn Card`),
   * else its method's name in words.
   * - In the page's language, when a host gave the core that language's titles (`useTitles()`):
   *   `Compilar y ejecutar` for `Compile and Run`;  a live title (a fill-in) stays as the program says it.
   */
  actionTitle(thing: object, name: string): string {
    const description = describedAction(thing, name)
    if (description?.titleFrom) {
      const title = (thing as Record<string, unknown>)[description.titleFrom]
      if (typeof title === "string") return title
    }
    const title = description?.title ?? wordsOf(name)
    return core._titles?.[title] ?? title
  },

  /** The page's language's word for each action title, by its title as written:  `undefined` for none -- see `useTitles()`. */
  _titles: undefined as Partial<Record<string, string>> | undefined,

  /**
   * Show action titles in the page's language (epic `language` P18, Q20):
   * `titles` from the program's words file in that language (`words.titles`), by each title as written.
   * - e.g. the editor, in Spanish, running its English menus:  `{ "Compile and Run": "Compilar y ejecutar" }`.
   * - `undefined`:  each title as the program writes it.
   * - A title it has no words for stays as written.
   */
  useTitles(titles?: Partial<Record<string, string>>): void {
    core._titles = titles
  },

  /** Listen for every action run through `runAction()`.  Returns how to stop. */
  onActionRun(listener: (run: ActionRun) => void): () => void {
    LISTENERS.add(listener)
    return () => void LISTENERS.delete(listener)
  },

  /**
   * Run the action key `key` is a shortcut for:  the first ENABLED one, starting at `focused` and going up its chain
   * to the app (Q35 B).  True if one ran:  the page then keeps the key from anything else.
   * - `focused`:  the focused thing, or a list of things, the focused one first, then each thing whose drawing holds
   *   it, innermost first (the page's `SpellElement`):  each one's chain in turn, the app last of all.
   *   So a view's shortcuts work wherever the focus is in what it draws, a view drawn inside it too
   *   (a record a dialog draws, its keys the dialog's).
   * - `key`:  the key's name and the modifiers down with it, as a keyboard event has them.
   * - `isMac`:  `meta` in a shortcut is command on a Mac, control elsewhere (Q31).
   * - An action bound to the key but not enabled lets it go on to the next one (Q35).
   * - None while the page takes the keys, the editor's Edit (`core._giveKeysToPage()`, epic `editor` T171).
   */
  runShortcut(focused: object | readonly object[] | undefined, key: ShortcutKey, isMac = false): boolean {
    if (keysGoToThePage()) return false
    for (const thing of focusChainOf(focused)) {
      for (const [name, description] of describedMethods.actionsOf(thing.constructor)) {
        if (!description.shortcuts?.some((shortcut) => shortcutMatches(shortcut, key, isMac))) continue
        if (actingMethods.runAction(thing, name, "key")) return true
      }
    }
    return false
  },

  /**
   * Describe class `Class`'s menu `name`, e.g. `gameMenu`:  what compiled spell writes after the class, for
   * `- its "game menu" is a menu of "deal" and "undo"`.  Its items are method names;  `-` is a line between groups.
   */
  describeMenu(Class: Function, name: string, description: MenuDescription): void {
    let own = MENUS.get(Class)
    if (!own) MENUS.set(Class, (own = new Map()))
    own.set(menuKey(name), description)
  },

  /** Every menu class `Class` describes, its own and its super-classes', by name as matched (`gamemenu`). */
  menusOf(Class: Function): Map<string, MenuDescription> {
    return menusOf(Class)
  },

  /**
   * Menu `name` (`game menu`, `gameMenu` or `GameMenu`) for `thing`:  the first of `thing`, then up its chain to the
   * app (Q41:  a card's context menu may be its game's), that has it.  Its items ready to draw (`MenuItem`), each on
   * the thing that has the menu;  `undefined` if none has it.
   * - An item naming another of its menus is a sub-menu, `{ kind: "menu", title, items }` (epic `language` P19):
   *   so a menu bar is a menu of menus.
   * - A menu filled from a list gives an item per thing in it, its title the thing's (Q21).
   * - An item naming no method or menu of that thing is left out, with a warning.
   * - None of a template's by that name:  a menu the program DREW with that name, `<menu "game menu">`, as its rows show
   *   now, so `context-menu="game menu"` reuses it as a right-click menu (epic `language` T156).
   */
  menuOf(thing: object | undefined, name: string): MenuItem[] | undefined {
    const key = menuKey(name)
    for (const holder of chainOf(thing)) {
      const description = menusOf(holder.constructor).get(key)
      if (description) return menuItems(holder, description, new Set([key]))
    }
    // none of a template's:  a menu the program drew with that name, `<menu "game menu">` (epic `language` T156)
    return drawnMenuItemsOf(name)
  },

  /**
   * Action `name` (`autoPlay`) for `thing`, ready to draw:  the first of `thing`, then up its chain to the app, that
   * has a method of that name -- `undefined` if none has.
   * - What `<action "auto play"/>` draws its button from (`core.drawAction()`, epic `language`):
   *   so a card's drawing can draw its game's actions, and any drawing the app's `undo` and `redo`.
   * - Live, as a menu's item is:  its `title`, `isEnabled` and `isSelected` read the thing each time.
   */
  actionOf(thing: object | undefined, name: string): (MenuItem & { kind: "action" }) | undefined {
    for (const holder of chainOf(thing)) {
      if (typeof (holder as Record<string, unknown>)[name] === "function") return actionItem(holder, name)
    }
    return undefined
  },

  /**
   * The items of a menu written in a drawing, `<context-menu>` (epic `language`), ready to draw:
   * each of `items` an action found from `thing` up its chain (`actionOf()`), `-` a line between groups.
   * - What a right click on the element around it shows (`core.drawContextMenu()`).
   * - An item with its tag's attributes, `["undo", { "icon-only": true }]`:  they go to its row (`attributes`);
   *   its `title` is its text, over the action's own (`title="Restart"`), as on a button.
   * - An action nothing up the chain has is left out, with a warning:  the compiler said so already.
   * - `{ menu: "game menu" }`:  that menu's items, in its place (`menuOf()`:  a template's, else a drawn one;
   *   `<context-menu "game menu">`, epic `language` T156).
   */
  menuItemsOf(thing: object | undefined, items: readonly ContextMenuItem[]): MenuItem[] {
    return items.flatMap((entry): MenuItem[] => {
      // another menu's items, by its name:  `<context-menu "game menu">` (epic `language` T156)
      if (typeof entry === "object" && "menu" in entry) return actingMethods.menuOf(thing, entry.menu) ?? []
      const [name, given] = typeof entry === "string" ? [entry, undefined] : entry
      if (name === "-") return [{ kind: "separator" }]
      const item = actingMethods.actionOf(thing, name)
      if (!item) console.warn(`<context-menu>:  nothing here has an action \`${name}\``)
      if (!item || !given) return item ? [item] : []
      const { title, ...attributes } = given
      // the action's own, read live, under what the tag gave
      const own: PropertyDescriptorMap = { attributes: { value: attributes } }
      if (typeof title === "string") own.title = { value: title }
      return [Object.create(item, own) as typeof item]
    })
  },

  /**
   * The app's MENU BAR, ready to draw:  the menu its class names, `static menuBar = "game menu"`
   * (`- its menu bar is "game menu"`).  `undefined` when it names none.
   */
  menuBarOf(app: object | undefined): MenuItem[] | undefined {
    const name = (app?.constructor as { menuBar?: unknown } | undefined)?.menuBar
    return typeof name === "string" ? actingMethods.menuOf(app, name) : undefined
  }
})
Object.assign(core, actingMethods)

/**
 * One item of a menu written in a drawing, as compiled spell writes it (`core.drawContextMenu()`):
 * an action's method (`autoPlay`), `-` a line between groups, or an action with its tag's attributes,
 * `["undo", { "icon-only": true }]`.
 */
export type ContextMenuItem =
  | string
  | readonly [name: string, attributes: Readonly<Record<string, string | boolean>>]
  /** every item of the menu of that name, drawn or a template's, as it shows now (epic `language` T156) */
  | { readonly menu: string }

/**
 * Where a key goes, in order (`core.runShortcut()`):  each of `focused`'s chains in turn, the focused thing's first,
 * each thing once, and the app last of all, after every one of them.
 */
function* focusChainOf(focused: object | readonly object[] | undefined): Generator<object> {
  const starts: readonly (object | undefined)[] = Array.isArray(focused) ? focused : [focused]
  const app = core.RUNTIME?.app as object | undefined
  const seen = new Set<object>()
  for (const start of starts) {
    for (const thing of chainOf(start)) {
      if (thing === app || seen.has(thing)) continue
      seen.add(thing)
      yield thing
    }
  }
  if (app) yield app
}

/** A pressed key, as a keyboard event has it:  its name and the modifiers down with it. */
export type ShortcutKey = {
  key: string
  metaKey?: boolean
  ctrlKey?: boolean
  shiftKey?: boolean
  altKey?: boolean
}

/**
 * This run's queue.
 * - A throwaway one, so an action simply runs:  before any program runs, and for a program running elsewhere
 *   (Python, `core.remote`), which keeps its own (`action_queue.py`).
 */
function queueNow(): ActionQueue {
  return (!core.remote && core.RUNTIME?.actions) || new ActionQueue()
}

/** SIDE EFFECT:  tell who's listening that the person did `run`. */
function tellListeners(run: ActionRun): void {
  for (const listener of [...LISTENERS]) {
    try {
      listener(run)
    } catch (error) {
      console.warn(`core.onActionRun():  a listener failed on ${run.name}`, error)
    }
  }
}

/** Every menu class `Class` describes, its own and its super-classes', by name (a sub-class's wins). */
function menusOf(Class: Function): Map<string, MenuDescription> {
  const chain: Function[] = []
  for (let at: Function | null = Class; at && at !== Function.prototype;) {
    chain.unshift(at)
    at = Object.getPrototypeOf(at) as Function | null
  }
  const menus = new Map<string, MenuDescription>()
  for (const each of chain) for (const [name, menu] of MENUS.get(each) ?? []) menus.set(name, menu)
  return menus
}

/** `game menu`, `gameMenu`, `GameMenu`, `game-menu` => `gamemenu`:  how menus are matched by name. */
function menuKey(name: string): string {
  return name.replace(/[\s_-]+/g, "").toLowerCase()
}

/**
 * Menu `key`'s items on `holder`, as its description says:  each name's item, or one per item of its list.
 * - `seen`:  the menus it's inside, so a menu inside itself is left out, with a warning, not drawn forever.
 */
function menuItems(holder: object, description: MenuDescription, seen: Set<string>): MenuItem[] {
  if (description.each) return listItems(holder, description)
  return description.items.flatMap((item) => menuItem(holder, item, seen))
}

/** A menu filled from a list (Q21):  an item per thing in `holder`'s `each` list, running its `action` with it. */
function listItems(holder: object, { each, action }: MenuDescription): MenuItem[] {
  const list = (holder as Record<string, unknown>)[each!]
  const things = Array.isArray(list) ? list : list && typeof list === "object" ? [...(list as Iterable<unknown>)] : []
  return things.map((it) => ({
    kind: "action",
    name: action!,
    thing: holder,
    get title() {
      return titleOfThing(it)
    },
    get isEnabled() {
      return actingMethods.isActionEnabled(holder, action!)
    },
    isSelected: false,
    run: (way: ActionWay = "menu") => actingMethods.runAction(holder, action!, way, [it])
  }))
}

/** Menu `name`'s title on `holder`:  its live title, its written one, else its name in words -- as an action's. */
function menuTitle(holder: object, name: string, description: MenuDescription): string {
  if (description.titleFrom) {
    const title = (holder as Record<string, unknown>)[description.titleFrom]
    if (typeof title === "string") return title
  }
  const title = description.title ?? wordsOf(name)
  return core._titles?.[title] ?? title
}

/**
 * A menu's item `name` on `holder`:  a separator for `-`, a sub-menu for one of its menus, else its action;
 * none for a name it has no method or menu for.
 */
function menuItem(holder: object, name: string, seen: Set<string>): MenuItem[] {
  if (name === "-") return [{ kind: "separator" }]
  const key = menuKey(name)
  const menu = menusOf(holder.constructor).get(key)
  if (menu && typeof (holder as Record<string, unknown>)[name] !== "function") {
    if (seen.has(key)) {
      console.warn(`menu:  ${holder.constructor.name}'s \`${name}\` is inside itself`)
      return []
    }
    const inside = new Set([...seen, key])
    return [
      {
        kind: "menu",
        name,
        thing: holder,
        get title() {
          return menuTitle(holder, name, menu)
        },
        get items() {
          return menuItems(holder, menu, inside)
        }
      }
    ]
  }
  if (typeof (holder as Record<string, unknown>)[name] !== "function") {
    console.warn(`menu:  ${holder.constructor.name} has no action \`${name}\``)
    return []
  }
  return [actionItem(holder, name)]
}

/**
 * Action `name` of `holder` as a menu item, ready to draw:  its title, enabled and selected read live.
 * - A menu's action, and the button `<action "auto play"/>` draws (`core.actionOf()`).
 * - `run()` runs it through `core.runAction()`;  a menu's way unless told otherwise.
 */
function actionItem(holder: object, name: string): MenuItem & { kind: "action" } {
  const description = describedAction(holder, name)
  return {
    kind: "action",
    name,
    thing: holder,
    get title() {
      return actingMethods.actionTitle(holder, name)
    },
    icon: description?.icon,
    shortcut: description?.shortcuts?.[0],
    get isEnabled() {
      return actingMethods.isActionEnabled(holder, name)
    },
    get isSelected() {
      return actingMethods.isActionSelected(holder, name)
    },
    run: (way: ActionWay = "menu") => actingMethods.runAction(holder, name, way)
  }
}

/** `thing`'s description of action `name`, if it has one. */
function describedAction(thing: object, name: string): ActionDescription | undefined {
  return describedMethods.actionsOf(thing.constructor).get(name)
}

/** What `thing`'s getter `getter` says, as true or false;  `undefined` with no getter named;  false if it throws. */
function testOf(thing: object, getter: string | undefined): boolean | undefined {
  if (!getter) return undefined
  try {
    return !!(thing as Record<string, unknown>)[getter]
  } catch (error) {
    console.warn(`${getter} failed`, error)
    return false
  }
}

/**
 * A method's name in words, in Initial Caps, for an action or menu described with no title:
 * `startNewGame` => `Start New Game` (epic `language` P48:  "the default title should be the action name in Initial Caps").
 * - The compiler writes an action's default the same way, from its words as written (`MethodDefinition`).
 */
function wordsOf(name: string): string {
  return initialCaps(name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase())
}

/**
 * Does `shortcut`, as a template writes it (`meta+T`, `meta+shift+Z`, `F2`), name `key`?
 * - `meta`:  command on a Mac, control elsewhere;  `control`, `shift`, `option` / `alt`, `command` as written.
 * - The key itself matches by name, any case:  `T`, `t`, `Escape`, `space`.
 * - Every modifier the shortcut names must be down, and no other.
 */
export function shortcutMatches(shortcut: string, key: ShortcutKey, isMac = false): boolean {
  const parts = shortcut
    .toLowerCase()
    .split("+")
    .map((part) => part.trim())
  const keyName = parts.pop()
  if (!keyName) return false
  const wants = { meta: false, control: false, shift: false, option: false }
  for (const part of parts) {
    if (part === "meta" || part === "mod") wants[isMac ? "meta" : "control"] = true
    else if (part === "command" || part === "cmd") wants.meta = true
    else if (part === "control" || part === "ctrl") wants.control = true
    else if (part === "shift") wants.shift = true
    else if (part === "option" || part === "alt") wants.option = true
    else return false
  }
  const pressed = key.key === " " ? "space" : key.key.toLowerCase()
  const named = keyName === "spacebar" ? "space" : keyName
  return (
    pressed === named &&
    !!key.metaKey === wants.meta &&
    !!key.ctrlKey === wants.control &&
    !!key.shiftKey === wants.shift &&
    !!key.altKey === wants.option
  )
}

/** When each of `waits` has ended;  then throws the first failure, if any. */
async function allEnded(waits: Iterable<unknown>): Promise<void> {
  const ended = await Promise.allSettled(waits)
  const failed = ended.find((each) => each.status === "rejected")
  if (failed) throw (failed as PromiseRejectedResult).reason
}

/**
 * Did a control inside the element `event` is heard on handle it (`core.pressed()`)?  Notes it's handled otherwise.
 * - An event that isn't a DOM event (a test's, a remote program's) never is.
 */
function isInnerPress(event: Event): boolean {
  if (typeof event?.composedPath !== "function") return false
  const element = event.currentTarget as Element | null
  if (!element?.matches) return false
  if (OwnControls.isHandledInside(event, element)) return true
  if (OwnControls.isClicked(event, { upTo: element, focusable: false, ownShadow: false })) return true
  OwnControls.handledBy(event, element)
  return false
}

/** Is `run` a generator function, `function* () {...}`? */
function isGeneratorFunction(run: Function): run is () => Generator<unknown, unknown, unknown> {
  return run instanceof GENERATOR_FUNCTION
}

/** The class of every generator function. */
const GENERATOR_FUNCTION = function* () {}.constructor

/** Is a debugging build's function running (`core._stepper.isStepping`)?  Then nothing is held. */
function isStepping(): boolean {
  return !!(core as { _stepper?: { isStepping: boolean } })._stepper?.isStepping
}
