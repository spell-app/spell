/**
 * A view's own custom element:  `a card is a view` in a solitaire app is `<solitaire-card>`.
 * - A view class defines its element as it's declared, in a static field spell writes in it:
 *   `static elementTag = core.defineElement(this, "Solitaire")` -- so before the program draws anything.
 * - Core only names the tag and keeps it on the class.
 *   - The element itself is Spell UI's, made by the page running the program.
 *   - The page plugs in through `core.elementDefiner`, which app's `SpellElement.tsx` fills in.
 *   - Why:  core never imports Spell UI.
 *   - No definer (a runner without Spell UI, a test):  the tag is named, nothing is defined.
 * - A view built on a Spell UI element names it, `static uiElement = "ui-tree"` (`core.uiElementOf()`):
 *   the page builds its tag on that element.
 * - Compiled TypeScript also writes each type's element class, and hands it over (P10):
 *   `core.useElement(Card, CardElement)`.
 *   The page builds the tag on that class.
 * - Part of `core`:  imported by `spell/parser/core`'s barrel for its side effect.
 */

import { dedent, elementTagFor, schemaOf, type Schema } from "spell/util"

import { core, programThings, recordingSettings } from "./core"
import { defineCoreModule, VIEW_MARK } from "./core.types"
import type { ShownHistory } from "./undoing"
import { App } from "./classes/App"
import { View } from "./classes/View"
import { ViewableList } from "./classes/ViewableList"
import { List } from "./classes/List"

/** `core`'s methods for views' elements. */
export const elementsMethods = defineCoreModule({
  /**
   * How the page defines the element for a view class -- `undefined` until the page running programs sets it.
   * - app's `SpellElement.tsx` sets it, for every runner:  it builds a Spell UI component for the tag.
   * - Called once per class `defineElement()` is handed.
   */
  elementDefiner: undefined as ElementDefiner | undefined,

  /**
   * What the page does just before things MOVE, from one list to another or within one, e.g. a card onto the discards --
   * `undefined` until the page running programs sets it.
   * - app's `SpellElement.tsx` sets it:  it notes where each thing's element is on screen,
   *   so the element glides from there to where it lands.
   * - Called BEFORE the lists change, so their elements are still where they were (`List.writeItems()`), with:
   *   - the things arriving in a list from another of its family
   *   - the things of any list put in another order:  a sort, a shuffle, a card moved up (epic `solid-2-final` P33)
   * - Never for a thing added from nowhere, nor for one only joining a list outside a family.
   */
  beforeMove: undefined as ((things: unknown[]) => void) | undefined,

  /**
   * Where a page sends what its program runs, when the program runs ELSEWHERE, e.g. in Python --
   * `undefined` when it runs here.
   * - `startPage()` (`page.ts`) sets it.
   * - Then what the page does to the program runs there, by its Python names:
   *   a list's drag handlers, a reorder (`moveBefore()`), a property a form set, an event (`<thing>-drop`).
   */
  remote: undefined as RemoteProgram | undefined,

  /**
   * Run `owner`'s method `method` with `args`, e.g. a pile's `whenCardDroppedOn(card)`, for the page.
   * - In the program, wherever it runs (`remote`).
   * - Its result, here;  `undefined` there.
   */
  runHandler(owner: object, method: string, ...args: unknown[]): unknown {
    if (core.remote) return core.remote.run(owner, method, args)
    return (owner as Record<string, (...args: unknown[]) => unknown>)[method]!(...args)
  },

  /**
   * Move `items` into `list` before `before`, at its end with none -- see `List.moveBefore()`.
   * - What a page calls as people drag to reorder a list (epic `outline-spell` P30).
   * - In the program, wherever it runs (`remote`):  Python's list moves them, `move_before()`.
   */
  moveBefore(list: object, items: unknown[], before?: unknown): void {
    if (core.remote) return core.remote.run(list, "moveBefore", [items, before])
    ;(list as { moveBefore(items: unknown[], before?: unknown): boolean }).moveBefore(items, before)
  },

  /**
   * Run `owner`'s `while` handler `method` with `args`, e.g. a pile's `whileCardDraggedOver(card)`,
   * till `endWhile()`:  what it sets is put back then.
   * - `- while a card is dragged over it:` `set its hint to "drop here"`:  the hint goes back as the card leaves.
   * - One at a time per owner and method:  starting it again ends the last first.
   * - Only what it sets before it first waits;  what it adds to or takes from a list stays (`recordingSettings()`).
   * - In the program, wherever it runs (`remote`):  Python keeps its own.
   */
  startWhile(owner: object, method: string, ...args: unknown[]): void {
    if (core.remote) return core.remote.startWhile(owner, method, args)
    core.endWhile(owner, method)
    const undo = recordingSettings(() => core.runHandler(owner, method, ...args))
    let running = WHILES.get(owner)
    if (!running) WHILES.set(owner, (running = new Map()))
    running.set(method, undo)
  },

  /** End `owner`'s `while` handler `method`, started by `startWhile()`:  put back what it set.  Nothing if it isn't running. */
  endWhile(owner: object, method: string): void {
    if (core.remote) return core.remote.endWhile(owner, method)
    const undo = WHILES.get(owner)?.get(method)
    WHILES.get(owner)?.delete(method)
    undo?.()
  },

  /**
   * Name the element of view class `Class`, in project `project`, e.g. `<solitaire-card>` -- its tag.
   * - What a view class's static field calls as it's declared:
   *   `static elementTag = core.defineElement(this, "Solitaire")`.
   * - `name`:  the tag's own word, after the project's -- the class's name by default.
   *   An app's is `App` (`core.defineElement(this, "Solitaire", "App")`):  `<solitaire-app>`, not
   *   `<solitaire-solitaire>` (epic `elemental-spell` Q62).
   * - The page's `elementDefiner` hears of it once its class is whole:
   *   when one of its things is first drawn (`elementFor()`), else in a microtask.
   *   Not now:  the class's later statics, e.g. its `css`, aren't set yet.
   * - `undefined`, doing nothing, for a class that isn't a view.
   *   A view class of ANOTHER copy of the runtime (its own `View`) isn't one of ours:  a warning says so.
   * - SIDE EFFECT:  the class keeps its tag (`elementTagOf()`).
   * - SIDE EFFECT:  the program's things know the class now (`core.things`), before any of its things is made:
   *   so a card's element finds its pile's class on a page that only mirrors the program (`elementApiOf()`).
   */
  defineElement(Class: unknown, project: string, name?: string): string | undefined {
    if (!isViewClass(Class, "defineElement")) return undefined
    const tag = elementTagFor(project, name ?? Class.name)
    Object.defineProperty(Class, ELEMENT_TAG, { value: tag, configurable: true })
    programThings()?.addClasses({ [Class.name]: Class })
    queueMicrotask(() => {
      if (heldDefinitions) heldDefinitions.push([Class, tag])
      else tellDefiner(Class, tag)
    })
    return tag
  },

  /**
   * Hand the page `ElementClass`, the element class compiled TypeScript writes for view class `Class`
   * (epic `drawable-thing` P10, J41):
   * `core.useElement(Card, CardElement)`, right after `class CardElement extends SpellElement<Card>`.
   * - The page's `elementDefiner` builds `Class`'s tag on it, instead of on a bare element of its own.
   *   So the page stays the ONE place a tag is defined:  the compiled class never calls `define()`.
   * - Must come before the page's definer hears of `Class`:
   *   a microtask after `defineElement()`, or the first draw.
   * - No definer (no page, e.g. `spell run`, the core contract):
   *   only kept, so the run prints what the same program compiled to javascript prints.
   * - Nothing, for a class that isn't a view.
   * - SIDE EFFECT:  `Class` keeps it, as its own -- see `elementClassOf()`.
   */
  useElement(Class: unknown, ElementClass: Function): void {
    if (!isViewClass(Class, "useElement")) return
    Object.defineProperty(Class, ELEMENT_CLASS, { value: ElementClass, configurable: true })
  },

  /**
   * The element class handed for view class `Class` (`useElement()`) -- `undefined` if none was.
   * - `Class`'s OWN:  a sub-class with none of its own, e.g. a javascript `Tableau` below a TypeScript `Pile`,
   *   doesn't take its super-class's.
   */
  elementClassOf(Class: Function): Function | undefined {
    return Object.getOwnPropertyDescriptor(Class, ELEMENT_CLASS)?.value as Function | undefined
  },

  /**
   * The Spell UI element view class `Class` is built on, e.g. `ui-tree` for `a "netlist column" is a ui tree view`,
   * or `undefined` for a view drawn as its own.
   * - Compiled spell says it in the class:  `static uiElement = "ui-tree"`;  a sub-class inherits it.
   * - The page's `elementDefiner` builds the class's tag on that element (app's `SpellElement.defineFor()`).
   */
  uiElementOf(Class: Function): string | undefined {
    const { uiElement } = Class as { uiElement?: unknown }
    return typeof uiElement === "string" ? uiElement : undefined
  },

  /**
   * Tag of `drawable`'s element, defined on the page.
   * - `undefined` if its class has none, or the page can't define one (no `elementDefiner`):
   *   then it draws as any thing does.
   * - What `drawThing()` asks.
   * - SIDE EFFECT:  the page's `elementDefiner` hears of its class, if it hasn't yet.
   */
  elementFor(drawable: unknown): string | undefined {
    const tag = core.elementTagOf(drawable)
    if (!tag || !core.elementDefiner) return undefined
    tellDefiner((drawable as object).constructor, tag)
    return tag
  },

  /**
   * What view class `Class` shows on the outside of its element (epic `drawable-thing` P8):
   * - `properties`:  each property it declares (`a card has a rank as a number`), its own and its super-types',
   *   with its declared type, e.g. `{ name: "rank", type: "number" }`
   *   - a list it makes for itself, e.g. `a hand has cards as a list of cards`, is `type: "list"`
   *   - then each list it belongs to, the list holding it (P18) -- see `ownerPropertiesOf()`:
   *     `a card belongs to one pile` is `{ name: "pile", type: "Pile", owner: true }`
   *   - down to `View` / `ViewableList`:  NOT what every thing has built in, its `id`,
   *     which would clash with the element's own `id`, the name a page's layout finds a thing by (`thingFor()`)
   * - `methods`:  each method it has, its own and its super-types', down to `App` / `View` / `ViewableList`,
   *   e.g. `turn_over` -- NOT `draw()`, nor a method of several words with values in them (`is_a_$suit`)
   * - Names as compiled:  the page names them as it likes, e.g. `turnOver()`.
   */
  elementApiOf(Class: Function): ElementApi {
    const properties: ElementApi["properties"] = []
    const seen = new Set<string>()
    const baseSchemas = [schemaOf(View), schemaOf(ViewableList)]
    for (let schema = schemaOf(Class) as Schema | undefined; schema; schema = schema.parent) {
      if (baseSchemas.includes(schema)) break
      for (const [name, info] of schema.declared) {
        if (seen.has(name)) continue
        seen.add(name)
        const values = typeof info.oneOf === "function" ? info.oneOf() : info.oneOf
        const type = info.type ?? (info.init ? "list" : undefined)
        properties.push({ name, ...(type ? { type } : {}), ...(values ? { values: [...values] } : {}) })
      }
    }
    for (const owner of ownerPropertiesOf(Class)) {
      if (!seen.has(owner.name)) properties.push(owner)
    }
    const methods: string[] = []
    for (let proto = Class.prototype; proto && !BASE_PROTOTYPES.includes(proto); proto = Object.getPrototypeOf(proto)) {
      for (const [name, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(proto))) {
        if (typeof descriptor.value !== "function" || NOT_METHODS.has(name) || name.includes("$")) continue
        if (!methods.includes(name)) methods.push(name)
      }
    }
    return { properties, methods }
  },

  /**
   * The program's thing of class `Class` that a tag's `id` names (epic `drawable-thing` P9, J43):
   * e.g. the tableau named `T1` for `<solitaire-tableau id="T1">`.
   * - With `id`:  the thing `thingCalled()` finds, as for the reference `Tableau#T1`:
   *   - a sub-class's too:  `<solitaire-pile id="stock">` finds the stock, a `StockPile` (P18)
   *   - digits are a place:  `<solitaire-tableau id="1">` is the first tableau made
   * - No `id`:  its one thing of `Class` EXACTLY, if it made exactly one -- for a tag in a page's layout.
   * - `undefined` if none matches.
   * - Tracked:  a reader re-runs as things of `Class` are made (`core.things.ofClass()`).
   */
  thingFor(Class: Function, id?: string): object | undefined {
    if (id !== undefined) return core.thingCalled(Class as abstract new () => object, id)
    const things = core.things
      .ofClass(Class as abstract new () => object)
      .filter((thing) => thing.constructor === Class)
    return things.length === 1 ? things[0] : undefined
  },

  /** Tag of `drawable`'s element, e.g. `solitaire-card` -- `undefined` if its class has none. */
  elementTagOf(drawable: unknown): string | undefined {
    if (!drawable || typeof drawable !== "object") return undefined
    return (drawable.constructor as { [ELEMENT_TAG]?: string })[ELEMENT_TAG]
  }
})
Object.assign(core, elementsMethods)

// where every side names a view type's tag alike:  core, app's `SpellElement`, the TypeScript writer
export { elementTagFor }

/**
 * A view type's style sheet, as TEXT:  what its `<css>` block compiles to (epic `drawable-thing`, P10, J14).
 *
 * ```ts
 * export class Card extends View {
 *   static css = css`
 *     :host { display: inline-block }
 *     .red { color: crimson }
 *   `
 * }
 * Card.css   // ":host { display: inline-block }\n.red { color: crimson }"
 * ```
 *
 * - Takes off the indent its lines share, and the blank first and last lines:
 *   so the compiled file can indent the sheet inside its class, and the sheet is still exactly as written.
 * - Reads the template's RAW text, so CSS's own escapes stay as written, e.g. `content: "\201C"`.
 * - Text, not a `CSSStyleSheet`:  what reads a type's CSS takes text (app's `SpellElement.cssOf()`),
 *   and it works with no browser, e.g. in tests.
 * - Its name lets an editor colour the template as CSS, as Lit's `css` does:  spell's VS Code extension does.
 */
export function css(strings: TemplateStringsArray, ...values: unknown[]): string {
  return dedent(String.raw({ raw: strings.raw }, ...values))
}

/**
 * What a view class shows on the outside of its element -- see `core.elementApiOf()`.
 */
export type ElementApi = {
  /**
   * Its declared properties, as compiled, e.g. `short_rank`, with their declared types, e.g. `number`,
   * and their legal values if they have some, e.g. `[ace, 2, 3 ...]` for a rank.
   * - A type that's a class's name, e.g. `Pile`, holds a thing:  its element shows it as a reference, `Pile#T1`.
   */
  properties: Array<{
    name: string
    type?: string
    values?: unknown[]
    /** A list it belongs to, holding it (`a card belongs to one pile`):  read only, worked out by the list. */
    owner?: true
  }>
  /** Its methods, as compiled, e.g. `turn_over`. */
  methods: string[]
}

/**
 * The lists of `Class`'s things that each hold one at most, as properties of `Class`:
 * `a card belongs to one pile` is `{ name: "pile", type: "Pile", owner: true }` on `Card`.
 * - Compiled spell gives the card a getter for it, `the pile of a card` (`Pile.ownerOf(card)`),
 *   but declares nothing:  so it's found here, from the program's classes.
 * - Each is a list class that's:
 *   - exclusive, the root of its family:  `Pile.exclusive = true`
 *   - for items of `Class`, or of a type it extends:  `Pile.instanceType = Card`
 *   - read by a getter on `Class`'s things, named as spell names it:  `pile`
 * - Only the list classes the program's registry knows of so far (`core.things.knownClasses()`):
 *   a class is known once one of its things is made, or the program has run.
 *   - A view class's element asks once the program's code has run, so in practice they're all known.
 */
function ownerPropertiesOf(Class: Function): ElementApi["properties"] {
  const owners: ElementApi["properties"] = []
  for (const ListClass of core.things.knownClasses()) {
    const { exclusive, instanceType } = ListClass as unknown as { exclusive?: boolean; instanceType?: unknown }
    if (!(ListClass.prototype instanceof List) || !Object.hasOwn(ListClass, "exclusive") || !exclusive) continue
    if (typeof instanceType !== "function") continue
    if (Class !== instanceType && !(Class.prototype instanceof instanceType)) continue
    // A class name is singular already:  only lowercased, so the core never loads a language's inflector
    const name = ListClass.name.toLowerCase()
    if (hasGetter(Class.prototype as object, name)) owners.push({ name, type: ListClass.name, owner: true })
  }
  return owners
}

/** Does `prototype`, or one up its chain, have a getter `name`? */
function hasGetter(prototype: object, name: string): boolean {
  for (let at: object | null = prototype; at; at = Object.getPrototypeOf(at)) {
    const descriptor = Object.getOwnPropertyDescriptor(at, name)
    if (descriptor) return !!descriptor.get
  }
  return false
}

/** Where `elementApiOf()` stops looking for methods:  spell's own view classes, and what they're built on. */
const BASE_PROTOTYPES: object[] = [App.prototype, View.prototype, ViewableList.prototype, Object.prototype]

/** Methods that aren't a type's own API:  its drawing, and the class's own. */
const NOT_METHODS = new Set(["constructor", "draw"])

/** The classes whose element the page's `elementDefiner` has heard of. */
const DEFINED = new WeakSet<Function>()

/**
 * While a new version of the running program loads over it (`core.loadOverRunning()`):
 * the view classes whose tags the page hasn't heard of yet, held until the running things are theirs.
 * - `undefined`:  none held, the page hears of each class as usual.
 */
let heldDefinitions: Array<[Class: Function, tag: string]> | undefined

/**
 * Hold the page's `elementDefiner` back while a new version of the running program loads over it,
 * until `tellHeldDefinitions()` (epic `editor`, Live Edit Everywhere, I47).
 * - Why:  the page follows each of a tag's properties on the thing its element draws, e.g. a counter's `step`
 *   once an edit adds it.  Told while the new classes are only made, the running counter is still an OLD `Counter`:
 *   it has no `step` yet, so reading it follows nothing, and its element would never hear it change.
 * - For `core.loadOverRunning()` only.
 * - Anything still held from a load the runner never took over (`takeNewClasses()`) is dropped.
 */
export function holdElementDefinitions(): void {
  heldDefinitions = []
}

/**
 * Tell the page of each view class held back since `holdElementDefinitions()`, in the order they were declared.
 * - `drop`:  the new version failed to load, so its classes never run:  nothing is told.
 * - For `core.takeNewClasses()`, once the running things are the new classes, and `core.loadOverRunning()`.
 */
export function tellHeldDefinitions(how?: "drop"): void {
  const held = heldDefinitions ?? []
  heldDefinitions = undefined
  if (how !== "drop") for (const [Class, tag] of held) tellDefiner(Class, tag)
}

/** Tell the page's `elementDefiner` of view class `Class`, as tag `tag` -- once. */
function tellDefiner(Class: Function, tag: string): void {
  if (DEFINED.has(Class) || !core.elementDefiner) return
  DEFINED.add(Class)
  core.elementDefiner(tag, Class)
}

/**
 * Is `value` a class of views:  `View`, `ViewableList`, or below them?
 * - A view class of ANOTHER copy of the runtime, below its own `View`, isn't:
 *   `method` warns about it, as its element will never be defined.
 *   It's how a program run on one copy and linked to another fails;  silent, it drew as plain unknown tags.
 */
function isViewClass(value: unknown, method: string): value is Function {
  if (typeof value !== "function" || !value.name) return false
  const { prototype } = value as { prototype?: object }
  if (prototype instanceof View || prototype instanceof ViewableList) return true
  if (prototype && VIEW_MARK in prototype)
    console.warn(
      `core.${method}():  ${value.name} is a view of another copy of the runtime, not this one;\n` +
        "its element won't be defined.  The program should be linked to the runtime it runs on."
    )
  return false
}

/**
 * How the page defines the element for view class `Class`, as tag `tag` -- see `core.elementDefiner`.
 * - Called again for the same tag when a program runs again:  the new class takes the tag over.
 */
export type ElementDefiner = (tag: string, Class: Function) => void

/** Where a view class keeps its tag. */
const ELEMENT_TAG = Symbol.for("spell-parser:element-tag")

/** Where a view class keeps the element class compiled TypeScript handed for it -- see `useElement()`. */
const ELEMENT_CLASS = Symbol.for("spell-parser:element-class")

/**
 * A program running elsewhere, as a page reaches it (`core.remote`).
 * - `core.runHandler()`, `startWhile()`, `endWhile()` and `moveBefore()` run there (`run()` ...).
 * - So does a property the page set, and an event it sent (`set()`, `trigger()`).
 * - `method` is the page's name for it, `whenCardDroppedOn`:  the program's own, `when_card_dropped_on`, is its to say.
 */
export type RemoteProgram = {
  run(owner: object, method: string, args: unknown[]): void
  startWhile(owner: object, method: string, args: unknown[]): void
  endWhile(owner: object, method: string): void
  /** Set `owner`'s property there too:  the page changed it, e.g. a form a person typed in. */
  set(owner: object, property: string, value: unknown): void
  /** Send event `name` to the program's handlers, e.g. `card-drop`, with `details`:  `{ card, pile }`. */
  trigger(name: string, details: Record<string, unknown>): void
  /**
   * Its undo history, as it last said:  what the app's Undo and Redo show (epic `language` P54).
   * - Live:  a drawing that reads it redraws as the program's history changes.
   * - `undefined` until it says.
   */
  readonly history?: ShownHistory
}

/** The `while` handlers running, by owner and method:  what puts back what each set (`core.startWhile()`). */
const WHILES = new WeakMap<object, Map<string, () => void>>()
