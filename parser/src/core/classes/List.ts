/**
 * Base classes for spell.
 */
import { range } from "lodash-es"

import {
  Tracker,
  isTracking,
  ITEMS_KEY,
  Observable,
  peekProp,
  peekState,
  untrackReads,
  isLastToConstruct,
  nestedIsReactiveIn,
  rawOf,
  refusesPropWrite,
  refusesStateWrite,
  runsCreate,
  typedJSON,
  type PropInfo
} from "spell/util"
import { registerThing, noteItems, noteKept, noteMade, noteSetting, core } from "spell/parser/core/core"
import { isSomething } from "spell/parser/core/collection-core"
import type { CollectionIterationCallback } from "spell/parser/core/collection-other"
import type { Drawing } from "spell/parser/core/drawing"
import type { PropCheck } from "spell/parser/core/core.types"
import { zeroIndexOf } from "spell/parser/core/positions"
import { declareAction, runCreate, type ActionInfo } from "spell/parser/core/undoing"

import { defineDefaultType, ID_PROP } from "./ids"

/**
 * `List`: our array concept -- what `a deck is a list` extends.
 * - Counted from 0, as an array is (epic `python-target` P23):
 *   spell code counting from 1 is turned into indexes as it compiles -- see `positions.ts`.
 * - Backed by reactive `items` state rather than a raw JS array,
 *   so mutations (`add`, `setItem`, ...) trigger re-renders of anything observing this `List`.
 * - Copy on write:  each mutation sets `items` to a NEW array --
 *   a tracker notifies on a new value, never on a change made in place.
 * - Delegates JS collection duck-typing (`itemCount`, `getKeys`, `getItem`, ...)
 *   to `core`'s generic collection methods -- see `CollectionLike` in `collection-core.ts`.
 * - Has its own list methods for hand-written TypeScript, e.g. `pile.filter(...)`, `pile.lastItem`:
 *   each calls its `core` twin -- see "List methods" below.
 * - Iterable:  `for (const card of pile)`.
 * - EXCLUSIVE lists (`exclusive`, from `a card belongs to one pile`):
 *   an item is in at most ONE list of a FAMILY (epic page D7, D8).
 *   - a family:  the exclusive class and its sub-classes, e.g. every `Pile`, `Tableau`, `Foundation`
 *   - adding an item takes it out of the list of its family holding it;  adding one we hold moves it
 *   - removing it leaves it with no owner
 *   - `Pile.ownerOf(card)` is who holds it, tracked -- what `the pile of a card` compiles to
 *   - `Pile.lastOwnerOf(card)` is who held it before its latest move, tracked -- `the last pile of a card`
 *   - a collection helper's result, e.g. `filter()`'s, owns nothing:  see `asScratch()`
 *   - every change to `items` goes through `writeItems()`, which keeps the owners
 * - GUARDS:  what a list takes and gives up when something MOVES, e.g. `a tableau can take a card if: ...`
 *   (epic page Q23 - Q25) -- see `canTake()`, `canGiveUp()`, `moveHere()`.
 *   - Only a move asks.  `add`, `remove` and `clear` never do:  dealing, gathering cards back.
 */
export class List<T = unknown> extends Observable<Record<string, unknown>, { items: T[] }> {
  /**
   * `true` on an exclusive list class, e.g. `Pile`:  the ROOT of its family -- see class docs.
   * - Compiled from `a card belongs to one pile` as `Pile.exclusive = true`,
   *   just after both classes:  sub-classes inherit it, even one declared before that line.
   * - Set it before making a list of the family:  what a list held already has no owner.
   */
  static exclusive = false

  /**
   * Is a list of this class saved in a FILE OF ITS OWN, rather than inside what holds it?  See `Thing.savedInFile`.
   * - Compiled from `a club is saved in its own file.`, as `static savedInFile = true` in its class.
   */
  static savedInFile = false

  /** `a hand is saved inline.`:  saying the default, since decision Q42.  See `Thing.savedInline`. */
  static savedInline = false

  /**
   * Make our method `name` an action:  ONE undo step, or one that can't be undone (epic `prefs-and-undo` P6).
   * - In a static block after the method:  `static { this.declareAction("shuffle", { undoneAs: "Shuffle" }) }`.
   * - Or `{ cantBeUndone: "clears history" }`, e.g. a new game -- see `ActionInfo`, `undoing.ts`.
   * - throws `TypeError` if `name` isn't one of our methods, or `info` says neither kind, or both
   */
  static declareAction(name: string, info: ActionInfo): void {
    declareAction(this, name, info)
  }

  static {
    // `type`'s getter / setter, on the prototype, not in the class body:  see `List.type`, below the class
    defineDefaultType(this.prototype)
    this.declareProp("id", ID_PROP)
    this.declareProp("name", { type: "text" })
    // `name`'s getter / setter, on the prototype, not in the class body:  see `List.name`, below the class
    Object.defineProperty(this.prototype, "name", {
      get(this: List) {
        return this.getProp<string | undefined>("name")
      },
      set(this: List, name: string | undefined) {
        this.setProp("name", name)
      },
      configurable: true
    })
  }

  /**
   * The list of our family holding `item`, if any -- tracked:  a reader re-runs when it changes.
   * - Compiled spell's `the pile of a card`:  `Card.prototype.pile` is `get() { return Pile.ownerOf(this) }`.
   * - `undefined` if we're not exclusive, or `item` can't be owned (not an object).
   * - Typed as one of us:  `Pile.ownerOf(card)` is a `Pile`, as only a `Pile` (or a sub-class) can hold it.
   */
  static ownerOf<L extends List>(this: abstract new (...args: never[]) => L, item: unknown): L | undefined {
    return ListFamily.of(this as unknown as typeof List)?.ownerOf(item) as L | undefined
  }

  /**
   * The list of our family that held `item` before its latest move, if any -- tracked (epic `language` P56):
   * compiled spell's `the card's last pile`, `get lastPile() { return Pile.lastOwnerOf(this) }`.
   * - Every move sets it, whatever moved it (`add`, `move`, a drag, the deal):  kept until its next move.
   * - Nothing before its first;  taken out of every list, it's the one it left.
   * - Part of the undo step that moved it:  undo puts it back as it was, and so does an action that cancels.
   * - `undefined` if we're not exclusive, or `item` can't be owned.
   */
  static lastOwnerOf<L extends List>(this: abstract new (...args: never[]) => L, item: unknown): L | undefined {
    return ListFamily.of(this as unknown as typeof List)?.lastOwnerOf(item) as L | undefined
  }

  /**
   * SIDE EFFECT:  a sub-class's instance, e.g. a `Deck`, registers itself in `core.things`.
   * - See `registerThing()`.
   * - `props` optional:  `a new deck` compiles to `new Deck()`.
   */
  constructor(props?: Record<string, unknown>) {
    super(props)
    registerThing(this)
    // made while no action runs, e.g. on the opening:  what its creation hook changes is no undo step
    if (runsCreate(List, new.target)) runCreate(this, props)
    // its starting values are set:  a change from now on is heard (`when its score changes`);  `@thing`'s say so later
    if (isLastToConstruct(List, new.target)) noteMade(this)
  }

  /** `items` array as state. */
  /*@state*/ get items(): T[] {
    return this.getState<T[]>("items", () => [])
  }
  set items(items: T[]) {
    this.writeItems(items)
  }

  /**
   * SIDE EFFECT:  we own nothing, even if we're exclusive.  Returns us.
   * - For a SCRATCH result, e.g. what `filter()`, `map()`, `a copy of` make (epic page D8):
   *   filtering a pile mustn't take its cards.
   * - Call it before adding anything:  what we hold already stays owned.
   */
  asScratch(): this {
    SCRATCH_LISTS.add(this)
    return this
  }

  /**
   * Set reactive `property` to `value` -- see `Thing.setProp()`, which this mirrors.
   * - `check`:  how compiled spell said it before the class schema, still honoured.
   */
  protected setProp<T>(property: string, _value: T, check?: PropCheck) {
    // nested JSON read through its proxy is written back as what's behind it (`Nested.ts`):  the record holds it raw
    const value = rawOf(_value)
    if (check) core.checkProp(property, value, check)
    // a drawing's second change to it is skipped BEFORE anyone hears of it (`Thing.setProp()`)
    if (peekProp(this, property) !== value && refusesPropWrite(this, property)) return value
    noteSetting(this, property, value)
    return super.setProp(property, value)
  }

  /** A declared prop was set:  warn on the PROGRAM's console if `value` isn't what `info` declares. */
  protected checkPropType(property: string, value: unknown, info: PropInfo): void {
    core.checkProp(property, value, info)
  }

  /**
   * Called once per instance, after constructor props are assigned -- override in a subclass to set up initial state.
   * - NOTE: same timing as `Thing.create()`:  a hand-written subclass with fields MUST be `@thing`.
   * - `props`:  what it was made with, as `Thing.create()`'s.
   */
  create(_props?: Record<string, unknown>): void {}

  /**
   * Our id, as a thing's:  a list is a thing in spell -- see `Thing.id`.
   * - Made the first time it's read, then kept;  set it to choose one.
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
   * `list.draw()` draws its items, each in its own error boundary -- or, while it's empty, its placeholder.
   * - Override in a subclass to draw a wrapper element, etc.,
   *   and use `draw items of {list}` or `draw each of {list}` to draw the items inside it.
   *   An override draws its own placeholder, if it wants one:  `{draw its placeholder}` in spell.
   * - `draw the deck` calls it through `core.drawThing()` (`drawing.ts`).
   */
  draw(): Drawing {
    // the placeholder in a function of its own:  only it re-runs as the list empties and fills,
    // so the items keep their nodes (`core.drawItems()` keeps each by identity)
    return [() => (this.isEmpty ? this.drawItsPlaceholder() : undefined), this.drawItsItems()]
  }

  /**
   * What an empty list draws in place of its items -- nothing, unless a subclass says.
   * - e.g. the outline of a pile's spot:  in spell, `- to draw its placeholder:` in a list type's body.
   * - `draw()` calls it while the list is empty.
   */
  drawItsPlaceholder(): Drawing | undefined {
    return undefined
  }

  /**
   * Its items, each drawn in its own error boundary, kept by identity -- see `core.drawItems()`.
   * - Compiles from `draw each card in the deck` / `draw cards of the deck` => `core.drawItems(deck)`
   *   -- see `rules/draw/DrawItems.ts`.
   */
  drawItsItems(): Drawing {
    return core.drawItems(this)
  }

  /** Syntactic sugar for `itemCount()`. */
  get length(): number {
    return this.itemCount()
  }

  /** Append `items` to the end of this list -- delegates to `core.append()`.  See `append()`, which chains. */
  add(...items: T[]): void {
    core.append(this, ...items)
  }

  /** The index `index` reaches in our items:  `undefined` for none.  Negative counts from the end, `-1` the last. */
  _getZeroIndex(index: number): number | undefined {
    return zeroIndexOf(index, this.items.length)
  }

  ////////////////
  // ## Collection methods
  ////////////////

  /** Return the current number of `items`. */
  itemCount(): number {
    return this.items.length || 0
  }
  /** Our indexes, from 0. */
  getKeys(): number[] {
    return range(0, this.length)
  }
  /** Return a CLONE of our `items` as a normal `Array`. */
  getValues(): T[] {
    return [...this.items]
  }
  /**
   * The index of the first `thing` in our list, from 0 -- `the position of card in the pile`.
   * - `undefined` if we don't hold it, never `-1`.
   */
  positionOf(thing: unknown): number | undefined {
    // widened:  we may be asked for anything
    const index = (this.items as unknown[]).indexOf(thing)
    return index === -1 ? undefined : index
  }
  /** @deprecated  `positionOf()`, since epic `output-targets` P16:  TypeScript compiled before it calls this. */
  itemOf(thing: unknown): number | undefined {
    return this.positionOf(thing)
  }
  /**
   * The item at `index`, from 0, or `undefined`.  Negative counts from the end:  `-1` is the last.
   * - Not a whole number, e.g. `position(0)`'s `NaN`:  none.
   */
  getItem(index: number): T | undefined {
    const zeroIndex = this._getZeroIndex(index)
    return zeroIndex === undefined ? undefined : this.items[zeroIndex]
  }
  /** The item at `index`, as an array's `at()` -- `getItem()`, which it is. */
  at(index: number): T | undefined {
    return this.getItem(index)
  }
  /**
   * Set the item at `index` to `value`.  Replaces whatever was there;  no such index:  nothing changes.
   * - From 0;  negative counts from the end.
   * - NOTE: an exclusive list may hold an item twice for a moment,
   *   e.g. while `reverse()` sets each position in turn.
   */
  setItem(index: number, value: T): void {
    // what it reads to work out the change isn't followed:  see `writeItems()`
    untrackReads(() => {
      const zeroIndex = this._getZeroIndex(index)
      if (zeroIndex === undefined) return
      const items = [...this.items]
      items[zeroIndex] = value
      this.writeItems(items)
    })
  }
  /**
   * Add one or more `things` to our items at index `start`, from 0, as `splice()` adds them.
   * - Pushes the items from `start` on over to make room;  past the end:  at the end.
   * - Exclusive:  one we hold already MOVES here -- we hold each item once.
   * - Nothing (`undefined` / `null`) is never added, as `core.addAtPosition()` (epic `language` T153).
   */
  addAtPosition(start: number, ...things: T[]): void {
    things = things.filter(isSomething)
    if (!things.length) return
    // what it reads to work out the change isn't followed:  see `writeItems()`
    untrackReads(() => this.addAtPositionNow(start, things))
  }

  /** `addAtPosition()`'s change, untracked. */
  private addAtPositionNow(start: number, things: T[]): void {
    let items = [...this.items]
    // past the end:  at the end;  negative from the end;  further back than the front:  the front
    let itemStart = start >= items.length ? items.length : (this._getZeroIndex(start) ?? 0)
    if (this.family) {
      const moving = new Set<unknown>(things.filter(isOwnable))
      itemStart -= items.slice(0, itemStart).filter((item) => moving.has(item)).length
      items = items.filter((item) => !moving.has(item))
    }
    items.splice(itemStart, 0, ...things)
    this.writeItems(items)
  }
  /**
   * Remove the item at `index`, pulling in other objects to fill the gap.  No such index:  nothing changes.
   * - From 0;  negative counts from the end.
   */
  removeItem(index: number): void {
    // what it reads to work out the change isn't followed:  see `writeItems()`
    untrackReads(() => {
      const zeroIndex = this._getZeroIndex(index)
      if (zeroIndex === undefined || zeroIndex >= this.items.length) return
      const items = [...this.items]
      items.splice(zeroIndex, 1)
      this.writeItems(items)
    })
  }
  /** Clear all `items` from our list. */
  clear(): void {
    this.writeItems([])
  }

  ////////////////
  // ## List methods
  //  What hand-written TypeScript calls, e.g. `allPiles.filter((pile) => pile.droppable)`
  //  (epic `output-targets`, Q33, Q35).
  //  Each does EXACTLY what its `core` twin does, by calling it:  one copy of the logic.
  //  - every position is an index, from 0, as an array's
  //  - a list result is SCRATCH, of our class, and owns nothing:
  //    filtering the piles never takes a card out of its pile -- see `asScratch()`
  //  - a callback gets `(value, position, list)`, as `core.forEach()`'s does
  //  - a change returns us, so calls chain:  `pile.append(card).reverse()`
  ////////////////

  /** First item, `undefined` if we're empty -- `the first item of my-list`. */
  get firstItem(): T | undefined {
    return this.getItem(0)
  }

  /** Last item, `undefined` if we're empty -- `the last item of my-list`. */
  get lastItem(): T | undefined {
    return this.getItem(-1)
  }

  /** Do we hold nothing?  `my-list is empty` -- see `core.isEmpty()`. */
  get isEmpty(): boolean {
    return core.isEmpty(this)
  }

  /** Largest item, by `>`;  `undefined` if we're empty -- `the largest of my-list`, see `core.largestOf()`. */
  get max(): T | undefined {
    return core.largestOf(this) as T | undefined
  }

  /** Smallest item, by `<`;  `undefined` if we're empty -- `the smallest of my-list`, see `core.smallestOf()`. */
  get min(): T | undefined {
    return core.smallestOf(this) as T | undefined
  }

  /**
   * Our items, as a new plain array -- see `getValues()`.
   * - NOTE:  no `keys` getter beside it:  `keys()` is `Observable`'s, a list's PROPS, which the Thing Explorer reads.
   *   Our indexes are `getKeys()`, `[0, 1, ... length - 1]`.
   */
  get values(): T[] {
    return this.getValues()
  }

  /** One item, picked at random;  `undefined` if we're empty -- `a random card from the deck`. */
  randomItem(): T | undefined {
    return core.randomItemOf<T>(this)
  }

  /**
   * Up to `count` items, picked at random, each at most once -- scratch, of our class.
   * - No `count`:  all of them, shuffled.
   * - `3 random cards from the deck`, see `core.randomItemsOf()`.
   */
  randomItems(count?: number): this {
    return core.randomItemsOf(this, count) as this
  }

  /**
   * Do we hold EVERY one of `values`?  `false` for none -- `my-list includes thing`, see `core.includes()`.
   * - Asks about anything, not just a `T`:  `pile.includes(maybeCard)`.
   */
  includes(...values: unknown[]): boolean {
    return core.includes(this, ...values)
  }

  /** Do we hold ANY of `values`?  See `core.includesAny()`. */
  includesAny(...values: unknown[]): boolean {
    return core.includesAny(this, ...values)
  }

  /**
   * Does `condition` say yes for every item?  No `condition`:  is every item truthy?
   * - NOTE:  `false` if we're empty, as `core.all()`.
   */
  all(condition?: ListCallback<T, this>): boolean {
    return core.all<T>(this, condition as Callback<T>)
  }

  /**
   * Does `condition` say yes for any item?
   * - No `condition`:  is any item truthy?  See `core.any()`.
   */
  any(condition?: ListCallback<T, this>): boolean {
    return core.any<T>(this, condition as Callback<T>)
  }

  /**
   * Call `callback` for each item, in order -- `for each card in the pile: ...`.
   * - Doesn't wait for one that returns a promise:  write a `for (const card of pile)` loop for that.
   */
  forEach(callback: ListCallback<T, this>): void {
    core.forEach<T>(this, callback as Callback<T>)
  }

  /**
   * What `callback` answers for each item, in a scratch list of our class -- see `core.map()`.
   * - NOTE:  typed as a plain `List<R>`:  TypeScript can't say "our class, holding `R`".
   */
  map<R>(callback: ListCallback<T, this, R>): List<R> {
    return core.map<T>(this, callback as Callback<T>) as List<R>
  }

  /**
   * The items `condition` says yes to, in a scratch list of our class:
   * a `Pile` filtered is a `Pile`, which owns none of them.
   * - No `condition`:  the truthy ones.
   * - `words in "a word list" where ...`, see `core.filter()`.
   */
  filter(condition?: ListCallback<T, this>): this {
    return core.filter<T, this>(this, condition as Callback<T>)
  }

  /** SIDE EFFECT:  add `things` at the end.  Returns us -- see `core.append()`. */
  append(...things: T[]): this {
    core.append(this, ...things)
    return this
  }

  /** SIDE EFFECT:  add `things` at the start, pushing the rest down.  Returns us -- see `core.prepend()`. */
  prepend(...things: T[]): this {
    core.prepend(this, ...things)
    return this
  }

  /**
   * SIDE EFFECT:  add `things` at index `position`, pushing what was there down.  Returns us.
   * - `add card to the pile at position 2`, see `core.addAtPosition()`.
   */
  addAt(position: number, ...things: T[]): this {
    core.addAtPosition(this, position, ...things)
    return this
  }

  /**
   * SIDE EFFECT:  add `things` just before `item`.  Returns us.
   * - `item` isn't here:  at the START.
   * - `add card to the pile before other-card`, see `core.addBefore()`.
   */
  addBefore(item: unknown, ...things: T[]): this {
    core.addBefore(this, item, ...things)
    return this
  }

  /**
   * SIDE EFFECT:  add `things` just after `item`.  Returns us.
   * - `item` isn't here:  at the END.
   * - `add card to the pile after other-card`, see `core.addAfter()`.
   */
  addAfter(item: unknown, ...things: T[]): this {
    core.addAfter(this, item, ...things)
    return this
  }

  /** SIDE EFFECT:  take out every one of `things`, wherever it is.  Returns us -- see `core.remove()`. */
  remove(...things: unknown[]): this {
    core.remove(this, ...things)
    return this
  }

  /** SIDE EFFECT:  take out each item `condition` says yes to.  Returns us -- see `core.removeWhere()`. */
  removeWhere(condition: ListCallback<T, this>): this {
    core.removeWhere<T>(this, condition as Callback<T>)
    return this
  }

  /**
   * SIDE EFFECT:  take out the items from index `start` up to, not including, `end`, as `slice()` reads them.
   * - Returns us.
   * - `remove items 2 to 4 of my-list`, its indexes worked out, see `core.removeRangeBetween()`.
   */
  removeBetween(start: number, end: number): this {
    core.removeRangeBetween(this, start, end)
    return this
  }

  /**
   * SIDE EFFECT:  set the items from `position` on to `values`, replacing what's there.  Returns us.
   * - See `core.setItemsOf()`.
   */
  setItems(position: number, ...values: T[]): this {
    core.setItemsOf(this, position, ...values)
    return this
  }

  /** SIDE EFFECT:  reverse our order, in place.  Returns us -- see `core.reverse()`. */
  reverse(): this {
    core.reverse(this)
    return this
  }

  /** SIDE EFFECT:  shuffle our items, in place -- `shuffle the deck`.  Returns us, see `core.randomize()`. */
  randomize(): this {
    core.randomize(this)
    return this
  }

  /**
   * The items from index `index` to the end, in a scratch list of our class.
   * - A negative `index` counts from the end:  `-2` is the last two.
   * - See `core.rangeStartingAt()`.
   */
  startingFrom(index: number): this {
    return core.rangeStartingAt(this, index, undefined)
  }

  /**
   * The items from `item` to the end, in a scratch list of our class -- `cards of the pile starting with card`.
   * - NOTE:  `item` isn't here:  ALL of them.
   *   As compiled spell does it, `rangeStartingAt(list, positionOf(list, item))`.
   */
  startingWith(item: unknown): this {
    return core.rangeStartingAt(this, core.positionOf(this, item))
  }

  /**
   * The items from index `start` up to, not including, `end`, in a scratch list of our class, as an array's `slice()`.
   * - Negative counts from the end;  no `end`:  to the end.  Out of range:  an empty one.
   * - `items 1 to 2 of my-list` compiles to `myList.slice(0, 2)` -- see `core.rangeBetween()`.
   */
  slice(start?: number, end?: number): this {
    return core.rangeBetween(this, start, end) as this
  }

  /** Is `thing` our first item?  `false` for `undefined` -- see `core.startsWith()`. */
  startsWith(thing: unknown): boolean {
    return core.startsWith(this, thing)
  }

  /** Is `thing` our last item?  `false` for `undefined` -- see `core.endsWith()`. */
  endsWith(thing: unknown): boolean {
    return core.endsWith(this, thing)
  }

  /**
   * A scratch copy of us, of our class:
   * `a copy of discards`, or `a copy of discards as a pile` when a discard-pile already is a pile (Q36).
   */
  clone(): this {
    return core.duplicateList(this)
  }

  /** A scratch copy of us, as `Class` -- `a copy of discards as a hand`.  See `core.duplicateList()`. */
  cloneAs<L>(Class: new () => L): L {
    return core.duplicateList(this, Class)
  }

  /** SIDE EFFECT:  add every item of each of `lists`, in turn.  Returns us -- see `core.mergeListsInto()`. */
  appendAll(...lists: unknown[]): this {
    core.mergeListsInto(this, ...lists)
    return this
  }

  /**
   * We're a list of lists:  their items, all in one scratch list -- `merge the piles`.
   * - No `Class`:  of our first list's class, `undefined` if we're empty.
   * - `merge the piles as a pile`:  of `Class`.
   * - See `core.mergeLists()`.
   */
  merged(): T | undefined
  merged<L>(Class: new () => L): L
  merged<L>(Class?: new () => L): T | L | undefined {
    return core.mergeLists<T, T | L>(this, Class)
  }

  /** Are we of type `typeName`, or a sub-type of it?  e.g. `"pile"`, `"list"` -- see `core.isOfType()`. */
  isOfType(typeName: string): boolean {
    return core.isOfType(this, typeName)
  }

  ////////////////
  // ## Exclusive lists
  ////////////////

  /** Our family's owners, if we're an exclusive list that isn't scratch -- see class docs. */
  private get family(): ListFamily | undefined {
    if (SCRATCH_LISTS.has(this)) return undefined
    return ListFamily.of(this.constructor as typeof List)
  }

  /**
   * Make `next` our items:  EVERY change to them comes here.
   * - Noted first (`noteItems()`):  the undo history records it while an undoable action runs.
   * - An exclusive list keeps its family's owners here:
   *   - an item going out, no longer anywhere in `next`, has no owner (epic page D8)
   *   - an item coming in is ours, THEN leaves the list of our family that held it --
   *     in that order, so its owner changes once:  a reader never sees it ownerless mid-move
   * - SIDE EFFECT:  the list it left changes too, and readers of each item's owner re-run
   * - What it reads, and what our other changes read to work out the next items, is NEVER followed:
   *   a drawing filling a new list as it draws (`core.map()`, `filter()`) would read its items, then change them,
   *   and Solid would run it again, making another list ... (epic `solid-2-final` P25).
   */
  private writeItems(next: T[]): void {
    untrackReads(() => this.writeItemsNow(next))
  }

  /** `writeItems()`'s work, untracked. */
  private writeItemsNow(next: T[]): void {
    // a drawing's second change to them is skipped BEFORE anyone hears of it (`Thing.setProp()`)
    if (refusesStateWrite(this, "items")) return
    const before = peekState<T[]>(this, "items") ?? []
    noteItems(this, before, next)
    const { family } = this
    // the page hears of what's moving FIRST, while its elements are where they were:  they slide to where they land
    if (core.beforeMove) {
      const moving = [...this.reordered(before, next), ...(family ? this.arriving(next) : [])]
      if (moving.length) core.beforeMove(moving)
    }
    if (!family) {
      this.setState("items", next)
      return
    }
    const previous = this.items
    this.setState("items", next)
    const kept = new Set(next)
    for (const item of previous) {
      if (!kept.has(item) && family.ownerOf(item, "UNTRACKED") === this) family.setOwner(item, undefined)
    }
    for (const item of next) {
      const owner = family.ownerOf(item, "UNTRACKED")
      if (owner === this) continue
      family.setOwner(item, this)
      owner?.release(item)
    }
  }

  /** What in `next` is moving here from another list of our family:  `writeItems()`'s `core.beforeMove`. */
  private arriving(next: T[]): T[] {
    const { family } = this
    return next.filter((item) => {
      const owner = family!.ownerOf(item, "UNTRACKED")
      return owner !== undefined && owner !== this
    })
  }

  /**
   * What we hold before and after, when `next` puts it in another ORDER (epic `solid-2-final` P33):
   * `writeItems()`'s `core.beforeMove`, so each slides to its new place (a sort, a shuffle, a card moved up).
   * - None when only some came or went:  the rest close up by themselves, the page's gap (app's `Glides`).
   * - None past `MOST_REORDERED` items:  measuring each would cost more than the slide is worth.
   */
  private reordered(before: readonly T[], next: readonly T[]): T[] {
    if (before.length < 2 || next.length < 2 || next.length > MOST_REORDERED) return []
    const wasHere = new Set(before)
    const stays = new Set(next.filter((item) => wasHere.has(item) && typeof item === "object" && item !== null))
    if (stays.size < 2) return []
    const was = before.filter((item) => stays.has(item))
    const now = next.filter((item) => stays.has(item))
    return was.some((item, at) => item !== now[at]) ? now : []
  }

  /** SIDE EFFECT:  `item` leaves us, wherever it is -- it's joining another list of our family. */
  private release(item: unknown): void {
    this.writeItems(untrackReads(() => this.items).filter((it) => it !== item))
  }

  ////////////////
  // ## Guards
  ////////////////

  /**
   * Will we take `item`, moved here?  Yes -- unless a sub-class says otherwise:
   * `a tableau can take a card if: ...` compiles to `canTake(card) {...}` in `Tableau`.
   * - Only a move asks (`moveHere()`):  `add` never does, e.g. dealing (epic page Q25).
   * - Compiled spell's `the tableau can take the card` -- see `core.canTake()`.
   */
  canTake(_item: unknown): boolean {
    return true
  }

  /**
   * Will we give up `item`, moved to another list of our family?  Yes -- unless a sub-class says otherwise:
   * `a foundation can never let go of a card` compiles to `canGiveUp(card) { return false }`.
   * - Only a move asks (`moveHere()`):  `remove` and `clear` never do,
   *   e.g. gathering every card back to deal again (epic page Q25).
   * - Compiled spell's `the pile can give up the card` -- see `core.canGiveUp()`.
   */
  canGiveUp(_item: unknown): boolean {
    return true
  }

  /**
   * Move `item` here, if the list holding it lets it go and we take it -- `move the card to the tableau`.
   * - Returns whether it moved.  Refused:  nothing changes.
   * - The list holding it:  the one of our family, if we're exclusive.  Else none is asked:  just `canTake()`.
   * - Then added, as `add`:  its owner changes ONCE -- see `writeItems()`.
   * - See `core.move()`.
   * - Nothing (`undefined` / `null`) never moves:  no, and nothing changes (epic `language` T153).
   */
  moveHere(item: T): boolean {
    if (!isSomething(item)) return false
    const owner = this.family?.ownerOf(item, "UNTRACKED")
    if (owner && !owner.canGiveUp(item)) return false
    if (!this.canTake(item)) return false
    this.add(item)
    return true
  }

  /**
   * Move `items` here, before `before` -- at our end with none.
   * - What a page calls as people drag to reorder us (epic `outline-spell` P30, `core.moveBefore()`).
   * - Ours already:  they just change places, in the order given.
   * - Another list's:  only those it lets go and we take, as `moveHere()`;  the rest stay where they are.
   * - `before` one of `items`:  the next of ours after it that isn't.
   * - Returns whether any moved.
   */
  moveBefore(items: T[], before?: T): boolean {
    // what it reads to work out the change isn't followed:  see `writeItems()`
    const current = untrackReads(() => this.items)
    const moving = items.filter((item) => current.includes(item) || this.wouldTake(item))
    if (!moving.length) return false
    let place = before === undefined ? -1 : current.indexOf(before)
    while (place >= 0 && moving.includes(current[place]!)) place = place + 1 < current.length ? place + 1 : -1
    const anchor = place < 0 ? undefined : current[place]
    const rest = current.filter((item) => !moving.includes(item))
    const at = anchor === undefined ? rest.length : rest.indexOf(anchor)
    this.writeItems([...rest.slice(0, at), ...moving, ...rest.slice(at)])
    return true
  }

  /** Would `item`, another list's, come here as `moveHere()` moves it:  its list lets it go, and we take it? */
  private wouldTake(item: T): boolean {
    const owner = this.family?.ownerOf(item, "UNTRACKED")
    return (!owner || owner.canGiveUp(item)) && this.canTake(item)
  }

  /** Convert to string by joining with comma. */
  toString(): string {
    return this.items.join(", ")
  }

  /**
   * Our JSON:  our class's name as `"$type"`, our own props,
   * then our items under `"$items"` (`ITEMS_KEY`), each by its own JSON (epic `output-targets`, Q49, J53).
   * ```
   * { "$type": "Pile", "name": "stock", "$items": [{ "$type": "Card", ... }] }
   * ```
   * - A plain `List`, with no props, or a scratch list:  `{ "$type": "List", "$items": [...] }`.
   * - So it reads back as what it was:  `core.fromJSON()` (`json.ts`).
   * - `"$items"` never collides with a prop, as `"$type"` never does:  no prop is named `$...`.
   * - Tracked:  a reader re-runs when a prop or the items change (and, through each item's `toJSON()`, when they do).
   */
  toJSON(): Record<string, unknown> {
    return { ...typedJSON(this), [ITEMS_KEY]: this.items }
  }

  /**
   * Our items, in order:  `for (const card of pile) { ... }`, `[...pile]`.
   * - Over a copy of our `items`, frozen as they were when it started:
   *   a loop moving cards out of the pile still sees each one.
   */
  [Symbol.iterator](): Iterator<T> {
    return [...this.items][Symbol.iterator]()
  }
}

// a list's own props' JSON is reactive, as a thing's (`Thing.ts`);  its items are its own, copied on write
nestedIsReactiveIn(List)

/** `List`'s members declared beside it, for TypeScript:  see each one. */
export interface List<T = unknown> {
  /**
   * What it's called, e.g. `"stock"` -- `undefined` until given one (epic `spanish` P15).
   * - Every list has one, built in:  compiled spell's `the name of the pile` (Spanish's `el nombre de la pila`).
   * - Set it as it's made, `new Pile({ name: "stock" })`, or later.
   * - A reactive prop, declared as text (`declareProp()`), its getter / setter put on the prototype as the class is made.
   * - Declared HERE, not in the class body:  so a sub-class may declare it again, as text --
   *   `a pile has a name as text`, compiled to `@prop({ type: "text" }) accessor name!: string`.
   *   A getter / setter in the class body would make that a TypeScript error (TS2612).
   * - Finds one list by name:  `tableau T1` -- see `thingNamed()`.
   */
  name: string | undefined
  /**
   * The name of our type, `"Pile"`, unless our type declares a `type` of its own:  see `spellType`, Spell's own.
   * - Declared HERE, not in the class body, as `name` is:  its getter goes on the prototype (`defineDefaultType()`).
   */
  type: unknown
}

/**
 * What a `List` method calls for each item, e.g. `filter()`'s condition:  `(value, position, list)`.
 * - `position` is an index, from 0;  `list` is the list it was called on, typed as it is:  a `Pile`'s is a `Pile`.
 * - `R`:  what it answers -- `map()`'s result items, else anything (tested for truth).
 */
export type ListCallback<T, L, R = unknown> = (value: T, position: number, list: L) => R

/** Its `core` twin's callback:  a `ListCallback` passes as one, as a list's keys are its positions. */
type Callback<T> = CollectionIterationCallback<T>

/**
 * Lists that own nothing -- see `List.asScratch()`.
 * - A `WeakSet`, as `items` may be set before our fields are.
 */
const SCRATCH_LISTS = new WeakSet<List>()

/** The most items a list reordered tells the page of, to slide them:  `reordered()`. */
const MOST_REORDERED = 200

/** How many families have been made:  each one's `lastKey`. */
let familiesMade = 0

/** Each exclusive family's owners, by its root class -- see `ListFamily.of()`. */
const FAMILIES = new WeakMap<typeof List, ListFamily>()

/**
 * Who holds each item, for ONE family of exclusive lists, e.g. every `Pile` -- see `List`'s class docs.
 * - Plain `WeakMap`s:  an item, or a list, that's gone is forgotten.
 * - Each item's owner is tracked with its own `Tracker`, made when someone reads it.
 */
class ListFamily {
  /** Each item's list. */
  owners = new WeakMap<object, List>()
  /** Each item's tracker, once someone has read its owner. */
  trackers = new WeakMap<object, Tracker>()
  /** Each item's list before its latest move:  `List.lastOwnerOf()`. */
  lastOwners = new WeakMap<object, List>()
  /** Each item's tracker, once someone has read its last owner. */
  lastTrackers = new WeakMap<object, Tracker>()
  /** What the undo history and a cancel call this family's last owners (`noteKept()`):  one per family. */
  readonly lastKey = `last-owner-${++familiesMade}`

  /** Family of `listClass`, if it's exclusive:  rooted at the HIGHEST class up its chain that says so. */
  static of(listClass: typeof List): ListFamily | undefined {
    if (!listClass.exclusive) return undefined
    let root = listClass
    for (let at = listClass; at && at !== List; at = Object.getPrototypeOf(at) as typeof List) {
      if (Object.hasOwn(at, "exclusive") && at.exclusive) root = at
    }
    let family = FAMILIES.get(root)
    if (!family) FAMILIES.set(root, (family = new ListFamily()))
    return family
  }

  /** `item`'s list -- tracked, unless `UNTRACKED`. */
  ownerOf(item: unknown, untracked?: "UNTRACKED"): List | undefined {
    if (!isOwnable(item)) return undefined
    if (!untracked && isTracking()) {
      let tracker = this.trackers.get(item)
      if (!tracker) this.trackers.set(item, (tracker = new Tracker()))
      tracker.track()
    }
    return this.owners.get(item)
  }

  /** `item`'s list before its latest move -- tracked.  See `List.lastOwnerOf()`. */
  lastOwnerOf(item: unknown): List | undefined {
    if (!isOwnable(item)) return undefined
    if (isTracking()) {
      let tracker = this.lastTrackers.get(item)
      if (!tracker) this.lastTrackers.set(item, (tracker = new Tracker()))
      tracker.track()
    }
    return this.lastOwners.get(item)
  }

  /**
   * SIDE EFFECT:  `owner` holds `item` now -- `undefined`:  nothing does.  Readers re-run if it changed.
   * - The list that held it is its last owner now (`lastOwnerOf()`), noted for undo and a cancel (`noteKept()`).
   *   Not while undo or redo put items back:  they put its last owner back themselves.
   */
  setOwner(item: unknown, owner: List | undefined): void {
    if (!isOwnable(item) || this.owners.get(item) === owner) return
    const was = this.owners.get(item)
    if (owner) this.owners.set(item, owner)
    else this.owners.delete(item)
    this.trackers.get(item)?.changed()
    if (owner) HOLDERS.set(item, owner)
    else if (HOLDERS.get(item) === was) HOLDERS.delete(item)
    if (!core.RUNTIME?.history.isApplying) this.moved(item, was)
  }

  /**
   * SIDE EFFECT:  `item`'s last owner is `from` now, noted (`noteKept()`):  it's just moved out of `from`, or
   * undo or a cancel puts its last owner back.  Readers re-run.
   */
  private moved(item: object, from: List | undefined): void {
    const was = this.lastOwners.get(item)
    if (was === from) return
    noteKept(item, this.lastKey, was, from, (value) => this.moved(item, value as List | undefined))
    if (from) this.lastOwners.set(item, from)
    else this.lastOwners.delete(item)
    this.lastTrackers.get(item)?.changed()
  }
}

/**
 * `New`, a new version of class `Old`, keeps its family's owners, if `Old` roots a family:  a card still knows its pile.
 * - For a program edited as it runs (`core.takeNewClasses()`).
 */
export function carryListFamily(Old: typeof List, New: typeof List): void {
  const family = FAMILIES.get(Old)
  if (family) FAMILIES.set(New, family)
}

/** Each item's last exclusive list, of any family:  where an event sent to it goes next -- see `holderOf()`. */
const HOLDERS = new WeakMap<object, List>()

/**
 * The exclusive list holding `item`, of whatever family, e.g. the pile holding a card:
 * the next stop up an event's chain (`send()` in `sending.ts`, epic `elemental-spell` P9).
 * - The one that took it last, when lists of two families hold it.
 * - Untracked:  reading it never makes a reader re-run.
 */
export function holderOf(item: unknown): List | undefined {
  return isOwnable(item) ? HOLDERS.get(item) : undefined
}

/** Can a list own `item`:  an object -- a `WeakMap` key.  A number or text can't be. */
function isOwnable(item: unknown): item is object {
  return (typeof item === "object" && item !== null) || typeof item === "function"
}
