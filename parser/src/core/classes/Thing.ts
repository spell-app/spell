/**
 * Base classes for spell.
 */
import {
  isLastToConstruct,
  nestedIsReactiveIn,
  Observable,
  peekProp,
  rawOf,
  refusesPropWrite,
  runsCreate,
  schemaOf,
  typedJSON,
  type PropInfo
} from "spell/util"
import { CLASSES_DECLARED, heldByRun, registerThing, noteMade, noteSetting, core } from "spell/parser/core/core"
import type { Drawing } from "spell/parser/core/drawing"
import { Eventful } from "spell/parser/core/SpellEvent"
import type { PropCheck } from "spell/parser/core/core.types"
import { rememberedStartFor, rememberSetting } from "spell/parser/core/remembered"
import { declareAction, runCreate, type ActionInfo } from "spell/parser/core/undoing"

import { defineDefaultType, hasChosenId, ID_PROP } from "./ids"

/**
 * `Thing`: base for all object-like things in spell -- what `a task is a thing` extends.
 * All things can be drawn, with Solid (`drawing.ts`), e.g.:
 *  ```spell
 *    a task is a thing
 *    a task has a name as text
 *    to draw (a task)
 *      return <div>{its name}</div>
 *    ...
 *    it = a new task with name = "Test Drawing"
 *    draw it
 *  ```
 * - `Eventful(Observable)` gives every `Thing` `on`/`off`/`once`/`trigger`, for spell's event syntax,
 *   on top of `Observable`'s reactive `props`/`state` -- see `SpellEvent.ts`.
 * - Every thing has an `id`, built in:  made the first time it's read, or set -- see `id`.
 */
export class Thing extends Eventful(Observable) {
  /**
   * Is a thing of this class saved in a FILE OF ITS OWN, rather than inside what holds it (decision Q42)?
   * - Compiled from `a person is saved in its own file.`, as `static savedInFile = true` in its class:
   *   sub-classes inherit it.
   * - The saver gives such a thing an entry of its own, and what holds it a reference to that.
   * - Every other thing is written whole inside what holds it, and a reference after (`saving.ts`).
   */
  static savedInFile = false

  /**
   * Is a thing of this class saved inside what holds it?  The default since decision Q42, so this only says it.
   * - Compiled from `a dated-event is saved inline.`, as `static savedInline = true`.
   * - Kept so a program compiled before then still loads.
   */
  static savedInline = false

  /**
   * Are our records published as a Lexicon, AT Protocol's schema language (epic `atmosphere` P10)?
   * - Its name, `"xyz.statusphere.status"`, compiled from `- it is published as "xyz.statusphere.status"`;
   *   `true` from `- it is published`, named by the project's address (`nsidFor()`).
   * - `spell space lexicon publish` publishes only these;  `spell compile` writes every library type's.
   */
  static publishedAs: string | boolean = false

  /**
   * Does a thing of this class keep every key it's given, not only the fields it declares (epic `data`, an object type)?
   * - Compiled from `an "asset meta" is an object`, as `static keepsEveryKey = true` on a `Thing`:  its own fields read
   *   as they're declared (a date as a date), and any other key a row sends is kept as it came, on the thing itself, so
   *   `its meta's owner` reads it;  written back whole, every key (`keptKeysOf()`).
   * - Every other thing keeps only what it declares, or what's set on it.
   */
  static keepsEveryKey = false

  /**
   * The most bytes a read of one of these takes, a json document's (epic `system-page` T62):  past it, the read stops,
   * failing as "limit" (`ListQuery.mostBytes`).
   * - Compiled from `a "data file" is a json document, up to 1 MB`, as `static mostBytes = 1000000`;
   *   a json document that doesn't say gets 1 MB.
   * - Every other thing:  none of its own;  only the place's ceiling.
   */
  static mostBytes: number | undefined = undefined

  /**
   * Make our method `name` an action:  ONE undo step, or one that can't be undone (epic `prefs-and-undo` P6).
   * - In a static block after the method:  `static { this.declareAction("turnOver", { undoneAs: "Turn Card" }) }`.
   * - Or `{ cantBeUndone: "clears history" }`, e.g. a new game -- see `ActionInfo`, `undoing.ts`.
   * - throws `TypeError` if `name` isn't one of our methods, or `info` says neither kind, or both
   */
  static declareAction(name: string, info: ActionInfo): void {
    declareAction(this, name, info)
  }

  static {
    // `type`'s getter / setter, on the prototype, not in the class body:  see `Thing.type`, below the class
    defineDefaultType(this.prototype)
    this.declareProp("id", ID_PROP)
  }

  /**
   * SIDE EFFECT:  registers itself in `core.things`, for the Thing Explorer -- see `registerThing()`.
   * - `props` optional:  `a new game` compiles to `new Game()`.
   */
  constructor(props?: Record<string, unknown>) {
    super(props)
    registerThing(this)
    // make its early starting values now (`PropInfo.early`), e.g. a solitaire's piles -- unless `props` gave them
    for (const name of schemaOf(new.target).earlyProps()) this.getProp(name)
    // made while no action runs, e.g. on the opening:  what its creation hook changes is no undo step
    if (runsCreate(Thing, new.target)) runCreate(this, props)
    // its starting values are set:  a change from now on is heard (`when its score changes`);  `@thing`'s say so later
    if (isLastToConstruct(Thing, new.target)) noteMade(this)
  }

  /**
   * Called once per instance, after constructor props are assigned -- override in a subclass to set up initial state.
   * - `props`:  what it was made with, `new Task({ title })`, for a hook that takes them,
   *   `- when creating a task (with title as text):` (epic `spanish` P28).
   * - Exactly once, whichever runs it.
   * - NOTE: runs from THIS constructor, before any subclass field initializer:
   *   a plain field set here is clobbered by its initializer.
   *   - Compiled classes have no fields, so they're safe.
   *   - A hand-written subclass with fields MUST be `@thing` (`spell/util`),
   *     which runs `create()` after them instead.
   */
  create(_props?: Record<string, unknown>): void {}

  /**
   * Reactive `property` -- see `Observable.getProp()`.
   * - Compiled property getters call this, e.g. `get title() { return this.getProp('title') }`.
   * - Declared `remembered`, and still unset:  what the app remembered for it, last run (`remembered.ts`).
   */
  protected getProp<T>(property: string, initializer?: () => T): T {
    if (!initializer && peekProp(this, property) === undefined) {
      initializer = rememberedStartFor(this, property, () => this.rememberedKeyFor(property)) as (() => T) | undefined
    }
    return super.getProp(property, initializer)
  }

  /**
   * Declare a prop -- see `Observable.declareProp()`.
   * - SIDE EFFECT:  the class can be found by its name, before any of its things is made:
   *   so a place's row can make the thing held inside it, `its "thumbnail" is a thumbnail` (`PlaceThings`).
   */
  static declareProp(name: string, info: PropInfo): void {
    super.declareProp(name, info)
    CLASSES_DECLARED.set(this.name, heldByRun(`class:${this.name}`, this))
  }

  /**
   * Set reactive `property` to `value` -- see `Observable.setProp()`.
   * - Compiled property setters call this, e.g. `set title(value) { this.setProp('title', value) }`.
   *   - What it's checked against is declared in the class's schema:
   *     `static { this.declareProp('title', { type: 'text' }) }`.
   * - `check`:  how compiled spell said it BEFORE the schema, e.g. `this.setProp('title', value, { type: 'text' })` --
   *   still honoured, warning first if it fails, so programs compiled then still run.
   * - Declared `remembered`:  kept for the app's next run too (`remembered.ts`).
   * - Same as `List.setProp()`.
   */
  protected setProp<T>(property: string, _value: T, check?: PropCheck) {
    // nested JSON read through its proxy is written back as what's behind it (`Nested.ts`):  the record holds it raw
    const value = rawOf(_value)
    if (check) core.checkProp(property, value, check)
    // a drawing's second change to it is skipped BEFORE anyone hears of it:  undo, places, `when it changes`
    if (peekProp(this, property) !== value && refusesPropWrite(this, property)) return value
    noteSetting(this, property, value)
    super.setProp(property, value)
    rememberSetting(this, property, value, () => this.rememberedKeyFor(property))
    return value
  }

  /**
   * The key our remembered prop `property` is kept under, in the app's preferences:
   * `<id>.<property>`, e.g. `main.theme` -- see `remembered.ts`.
   * - Only with an id the program chose, or loaded (`hasChosenId()`):
   *   a made-up one is new each run, so nothing kept under it would be found again.
   * - `undefined` without one:  then it isn't remembered, said once on the console.
   * - `App` keeps its own by name alone, `theme`.
   */
  protected rememberedKeyFor(property: string): string | undefined {
    return hasChosenId(this) ? `${this.id}.${property}` : undefined
  }

  /** A declared prop was set:  warn on the PROGRAM's console if `value` isn't what `info` declares -- see `checkProp()`. */
  protected checkPropType(property: string, value: unknown, info: PropInfo): void {
    core.checkProp(property, value, info)
  }

  /**
   * Our id:  what we're saved and referred to by, e.g. `dated-event-k3x9q2mf` -- see `newThingId()`.
   * - Made the first time it's read, then kept:  a thing whose id is never read has none, nor has its JSON.
   * - Set it to choose one:  `new Person({ id: "owen" })`, `person.id = "owen"`.
   * - Built in:  a program never declares it.  Same as `List.id`.
   */
  get id(): string {
    return this.getProp<string>("id")
  }
  set id(id: string) {
    this.setProp("id", id)
  }

  /**
   * Spell's own name for our type:  our class's, `"Cable"`, unless set on this one (`thing.type = "..."`).
   * - What `its spell type` reads (epic `data` P54):  ALWAYS Spell's, even when our type declares a field `type`
   *   of its own, a place's `"type": "cat6"`, which `its type` then reads instead.
   * - So the core reads this, never `type`.
   */
  get spellType(): string {
    // set on this one, on a type with no `type` field of its own:  `overrideProp()` keeps it as an own getter
    const own = Object.getOwnPropertyDescriptor(this, "type")
    const said = own?.get?.call(this) as unknown
    return typeof said === "string" ? said : this.constructor.name
  }

  /**
   * Are we of type `typeName`, or a sub-type of it?  e.g. `"card"` for a joker, if `a joker is a card`.
   * - What `core.isOfType(thing, typeName)` does.
   * - Hand-written TypeScript says `card instanceof Joker` for a class it can name (Q37).
   */
  isOfType(typeName: string): boolean {
    return core.isOfType(this, typeName)
  }

  /**
   * Our JSON:  our class's name as `"$type"`, then our props -- `{ "$type": "Card", "rank": "ace", ... }`.
   * - So it reads back as what it was:  `core.fromJSON()` (`json.ts`).
   * - `"$type"` is our CLASS's name, even if this instance overrides `type`:  the class is what's rebuilt.
   * - Tracked:  a reader re-runs when a prop comes, goes or changes, e.g. `<ui-form debug>`.
   * - An object type's other keys too, as they came (`keptKeysOf()`):  a json document's whole file.
   */
  toJSON(): Record<string, unknown> {
    const json = typedJSON(this)
    for (const [key, value] of keptKeysOf(this)) if (!(key in json)) json[key] = value
    return json
  }

  /**
   * Subclasses (or a spell-compiled `to draw` method) implement this to draw themselves.
   * - `draw the card` calls it through `core.drawThing()`, in the card's own error boundary (`drawing.ts`).
   * - throws:  a thing with no `to draw` can't be drawn.  Its boundary shows a stand-in.
   */
  draw(): Drawing {
    throw new Error(`${this.spellType} does not implement draw()`)
  }
}

// a program's JSON is reactive:  `the task's tags` changed in place tells what drew them (epic `solid-2-final` P28)
nestedIsReactiveIn(Thing)

/** `Thing`'s members declared beside it, for TypeScript:  see each one. */
export interface Thing {
  /**
   * The name of our type, `"Card"`, unless our type declares a `type` of its own (epic `data` P54):
   * see `spellType`, Spell's own, which the core reads.
   * - Declared HERE, not in the class body:  so a type whose data has a `type` declares it again, any kind,
   *   `@prop(...) accessor type!: CableType`;  a getter in the class body would make that a TypeScript error (TS2612).
   * - Its getter / setter go on the prototype as the class is made (`defineDefaultType()`).
   */
  type: unknown
}

/**
 * Does `thing` keep `key` as it came, on itself:  its class keeps every key (`Thing.keepsEveryKey`) and declares no
 * field `key`.
 */
export function keepsKeyAsItCame(thing: object, key: string): boolean {
  const Class = thing.constructor as { keepsEveryKey?: boolean }
  return Class.keepsEveryKey === true && !schemaOf(Class as never).info(key)
}

/** The keys a thing of an object type keeps as they came, and their values (`Thing.keepsEveryKey`):  none for any other. */
export function keptKeysOf(thing: object): Array<[string, unknown]> {
  if ((thing.constructor as { keepsEveryKey?: boolean }).keepsEveryKey !== true) return []
  return Object.entries(thing).filter(([key]) => keepsKeyAsItCame(thing, key))
}
