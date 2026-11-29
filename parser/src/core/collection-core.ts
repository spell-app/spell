/**
 * Primitive collection methods for `spell` -- the accessors/setters every other collection method
 * (here and in `collection-other.ts`) is built from.
 * - An array's positions are its indexes, counted from 0, as javascript counts (epic `python-target` P23);
 *   negative counts from the end.
 *   - spell code counting from 1 is turned into indexes as it compiles:  see `positions.ts`.
 * - Collection methods work with objects as well as arrays, unless specified.
 *   - For objects: use natural key order for position.
 * - TODO: collections for `words`, `lines`, etc?
 */
import { range } from "lodash-es"

import { untrackReads } from "spell/util/reactive"
import { core } from "./core"
// Import directly, never through the barrel:
// `spell/parser/core/model` loads this file, and must not load drawing (Solid)
import { assert } from "./assert"
import type { List } from "./classes/List"
import { defineCoreModule } from "./core.types"
import { zeroIndexOf } from "./positions"

/**
 * Loose shape for the duck-typed "collection" concept used throughout `core`:
 * either an array/array-like thing, a plain object (used as a keyed collection),
 * or a custom collection class (e.g. `List`) implementing some/all of these methods.
 */
export type CollectionLike = {
  /** Dynamic index signature -- lets us read/write arbitrary object keys through this type. */
  [key: string]: unknown
  /** Array-like item count, e.g. `Array.length`. */
  length?: number
  /** Custom collection's own item count, preferred over `length`/`keysOf()` when present. */
  itemCount?(): number
  /** Custom collection's own keys, in iteration order. */
  getKeys?(): Array<string | number>
  /** Custom collection's own values, in iteration order. */
  getValues?(): unknown[]
  /** Custom collection's own getter, of the item at `position`. */
  getItem?(position: string | number): unknown
  /** Custom collection's own setter, of the item at `position`. */
  setItem?(position: string | number, value: unknown): unknown
  /** Custom collection's own insert-at-position. */
  addAtPosition?(start: number, ...things: unknown[]): void
  /** Custom collection's own remover, of the item at `position`. */
  removeItem?(position: string | number): void
  /** Custom collection's own "position of value" lookup. */
  positionOf?(thing: unknown): string | number | undefined
  /** Custom collection's own remove-everything. */
  clear?(): void
  /** Custom collection's own `[value, position, collection]` iterator factory. */
  iterator?(): Iterator<[unknown, string | number, unknown]>
}

/**
 * ANY collection argument -- its items `T`, when TypeScript can tell:  a `List<T>` or a `T[]`.
 * - Else `T` is `unknown`, e.g. for a `List` with no item type, a plain object, `unknown` or `any`.
 * - `NonNullable<unknown> | null | undefined` is `unknown`, spelled out so `T` is still INFERRED
 *   from a list or an array -- `this` in a `List<Card>` sub-class too,
 *   which a conditional type (`C extends List<infer T>`) leaves unresolved.
 * - A list as its `getItem()` only, NOT all of `List<T>`:
 *   inferring from `this` in a sub-class's `draw()` would read `draw()` itself, a circular inference (TS7023).
 * - Taken by the helpers whose result or callback follows their collection, e.g. `getItemAt()`, `forEach()`.
 */
export type CollectionOf<T = unknown> =
  | Pick<List<T>, "getItem">
  | readonly T[]
  | NonNullable<unknown>
  | null
  | undefined

/**
 * Position type of collection `C`, as `positionOf()` returns it:  an index, from 0, for a `List` or an array.
 * - Else a string key or a position, e.g. for a plain object.  `undefined` / `null` add nothing.
 * - NOTE:  unresolved for `this` in a `List` sub-class, unlike `CollectionOf`.
 */
export type KeyOf<C> = C extends null | undefined
  ? never
  : C extends List | readonly unknown[]
    ? number
    : string | number

/**
 * Is `value` something, not nothing (`undefined` / `null`)?
 * - Nothing is never added to a list, nor looped over (epic `language` T153).
 */
export function isSomething(value: unknown): boolean {
  return value !== undefined && value !== null
}

/**
 * Run `change`, a change to a collection that reads it to work out where the change goes
 * (its length, an item's position, whether it's a list at all):  what it reads isn't followed,
 * as `List`'s own changes aren't (`List.writeItems()`).
 * - Why:  a computation that fills a NEW list as it runs would follow that list, so each item added would run it
 *   again, making another new list, forever.
 *   - e.g. the Deck's `the shorthand of each card in the deck` (`mapToList()`, then `append()`), read by a bare memo:
 *     picking the deck in the editor's Inspector froze the page (epic `editor` I393).
 *   - The trackers' backstop can't stop it:  it skips a second write to the SAME list, and each run's list is new.
 * - What the change writes still tells whoever reads the collection.
 * - For `core.addAtPosition()`, where every way spell adds comes, and the helpers that work out its position.
 */
export function placingChange<T>(change: () => T): T {
  return untrackReads(change)
}

/** Cast a genuinely-dynamic `collection` argument to its duck-typed shape. */
function asCollection(collection: unknown): CollectionLike {
  return collection as CollectionLike
}

export const collectionCoreMethods = defineCoreModule({
  ////////////////
  // ## primitive accessors/setters
  ////////////////

  /**
   * Number of items in `collection`.
   * - For object: number of "own" keys.
   */
  itemCountOf(collection?: unknown): number {
    if (!assert.isDefined(collection, "core.itemCountOf(collection)")) return 0
    const coll = asCollection(collection)
    if (typeof coll.itemCount === "function") return coll.itemCount()
    if (core.isArrayLike(collection)) return coll.length ?? 0
    return core.keysOf(collection).length
  },

  /**
   * Is `collection` empty?
   * - Compiles from `thing is empty` / `thing is not empty` -- see `rules/expressions/IsEmpty.ts`.
   * TODO: `null` or `undefined`???
   */
  isEmpty(collection?: unknown): boolean {
    if (!assert.isDefined(collection, "core.isEmpty(collection)")) return true
    if (typeof collection === "number") return isNaN(collection)
    return core.itemCountOf(collection) === 0
  },

  /**
   * Return proper `Array` of "keys" of `collection`.
   * - For array: returns its indexes, from 0.
   * - For object: returns "own" keys in insertion order.
   * TODO: `itemsOf()` is not quite right either...
   */
  keysOf(collection?: unknown): Array<string | number> {
    if (!assert.isDefined(collection, "core.keysOf(collection)")) return []
    const coll = asCollection(collection)
    if (typeof coll.getKeys === "function") return coll.getKeys()
    if (core.isArrayLike(collection)) {
      return range(0, core.itemCountOf(collection))
    }
    return Object.keys(coll)
  },

  /**
   * Return proper `Array` of values of `collection`.
   * - For array: returns clone of the array.
   * - For object: returns array of "own" values.
   */
  valuesOf(collection?: unknown): unknown[] {
    if (!assert.isDefined(collection, "core.valuesOf(collection)")) return []
    const coll = asCollection(collection)
    if (typeof coll.getValues === "function") return coll.getValues()
    if (core.isArrayLike(collection)) return Array.from(collection as ArrayLike<unknown>)
    return Object.values(coll)
  },

  /**
   * Position of the first `thing` in `collection` -- see `positionOf()`, below, which it is.
   * - Compiles from `position of thing in my-list` -- see `rules/lists/ListPosition.ts`.
   */
  positionOf,

  /**
   * The item at `position` of `collection`.
   * - For array: `position` is an index, from 0;  negative from the end.
   * - For text: its CHARACTERS, by code point, so an emoji like `"🂡"` is one, not its two UTF-16 halves.
   *   - The same as Python's `spell_core`, which indexes text by code point.
   *   - e.g. `character 2 of "🂡🂢"` is `"🂢"`;  `the last character of` it too.
   *   - NOTE:  `the length of` text still counts UTF-16 units (javascript's `length`).
   * - For object: `position` is its string key.
   * - Compiles from `item 1 of my-list` / `the first item of my-list`, its index worked out -- see `rules/lists/`.
   * - Typed by `collection`:  a `List<Card>`'s is a `Card`, if it has one -- see `CollectionOf`.
   */
  getItemAt<T = unknown>(collection?: CollectionOf<T>, position?: string | number): T | undefined {
    if (!assert.isDefined(collection, "core.getItemAt(collection)")) return undefined
    // a number reads as its digits:  `the first letter of its rank` is "7" for a 7
    if (typeof collection === "string" || typeof collection === "number") {
      const characters = Array.from(`${collection}`)
      const index = zeroIndexOf(position as number, characters.length)
      return index === undefined ? undefined : (characters[index] as T | undefined)
    }
    const coll = asCollection(collection)
    if (typeof coll.getItem === "function") return coll.getItem(position as string | number) as T | undefined
    if (core.isArrayLike(collection)) {
      const index = zeroIndexOf(position as number, core.itemCountOf(collection))
      return index === undefined ? undefined : (coll[index] as T | undefined)
    }
    return coll[position as string] as T | undefined
  },

  /**
   * Set the item at `position` of `collection` to `value`.
   * - For array: `position` is an index, from 0;  negative from the end.
   *   No such index (past the end, `NaN`):  nothing changes.
   * - For object: `position` is its string key.
   */
  setItemAt(collection?: unknown, position?: string | number, value?: unknown): unknown {
    if (!assert.isDefined(collection, "core.setItemAt(collection)")) return undefined
    const coll = asCollection(collection)
    if (typeof coll.setItem === "function") return coll.setItem(position as string | number, value)

    if (core.isArrayLike(collection)) {
      const index = zeroIndexOf(position as number, core.itemCountOf(collection))
      if (index !== undefined) coll[index] = value
    } else coll[position as string] = value
    return value
  },

  /**
   * Add `things` in the middle of the `collection` at index `start`, from 0, moving things from `start` on down.
   * Array only.
   * - Compiles from `add thing to my-list at position of other-thing (+ 1)` -- see `rules/lists/`.
   * - Adding nothing (`undefined` / `null`) adds nothing:  people skip it, as `add the top card of an empty stock`
   *   should (epic `language` T153).
   *   Every way spell adds comes here:  `append()`, `prepend()`, `addBefore()`, `addAfter()`, `move()`, merging.
   * - What it reads of `collection` to make the change isn't followed:  see `placingChange()`.
   */
  addAtPosition(collection?: unknown, start?: number, ...things: unknown[]): void {
    placingChange(() => {
      if (!assert.isArrayLike(collection, "core.addAtPosition(collection)")) return
      things = things.filter(isSomething)
      if (!things.length) return
      const coll = asCollection(collection)
      const at = start ?? 0
      if (typeof coll.addAtPosition === "function") {
        coll.addAtPosition(at, ...things)
        return
      }
      Array.prototype.splice.call(collection, at, 0, ...things)
    })
  },

  /**
   * Remove the item at `position` of `collection`.
   * - For array: `position` is an index, from 0;  negative from the end.
   *   - The items after it slide back into place.
   *   - No such position:  nothing changes.
   * - For object: `position` is its string key, which is deleted.
   * - Compiles from `remove last card of deck` / `remove item 4 of my-list` -- see `rules/lists/`.
   */
  removeItemAt(collection?: unknown, position?: string | number): void {
    if (!assert.isDefined(collection, "core.removeItemAt(collection)")) return
    const coll = asCollection(collection)
    if (coll.removeItem) {
      coll.removeItem(position as string | number)
      return
    }
    if (core.isArrayLike(collection)) {
      const index = zeroIndexOf(position as number, core.itemCountOf(collection))
      if (index !== undefined) Array.prototype.splice.call(collection, index, 1)
    } else delete coll[position as string]
  },

  /**
   * Remove all things from the `collection`, in-place.
   * - Compiles from `empty my-list` / `clear the cards of the deck` -- see `rules/lists/ListEmpty.ts`.
   */
  clear(collection?: unknown): void {
    if (!assert.isDefined(collection, "core.clear(collection)")) return
    const coll = asCollection(collection)
    if (typeof coll.clear === "function") {
      coll.clear()
      return
    }
    const keys = core.keysOf(collection).reverse()
    keys.forEach((key) => core.removeItemAt(collection, key))

    // For arrays, try to set the `length` to 0
    // Might fail on a read-only object.
    if (typeof coll.length === "number") {
      try {
        coll.length = 0
      } catch (e) {
        // TODO???
      }
    }
  },

  /**
   * Return an invoked iterator which yields `[value, position, collection]` for each item in the collection.
   * - Backs nearly every other iteration method here and in `collection-other.ts` (`forEach`, `map`, `all`, ...).
   * - Skips an empty item (`undefined` / `null`):  a loop never runs its body on nothing (epic `language` T153).
   *   Each item keeps its own position all the same.
   * - Typed by `collection`, so their callbacks are too -- see `CollectionOf`.
   * - e.g.
   *   ```
   *   iterator = core.getIteratorFor(collection)
   *   let result = iterator.next()
   *   while (!result.done) {
   *     const [ value, position, collection ] = result.value
   *     result = iterator.next()
   *   }
   *   ```
   */
  getIteratorFor<T = unknown>(collection?: CollectionOf<T>): Iterator<[T, string | number, unknown]> {
    if (!assert.isDefined(collection, "core.getIteratorFor(collection)")) {
      return (function* emptyIterator() {
        // THIS SPACE INTENTIONALLY LEFT BLANK
      })()
    }
    const coll = asCollection(collection)
    if (typeof coll.iterator === "function") return coll.iterator() as Iterator<[T, string | number, unknown]>

    if (core.isArrayLike(collection)) {
      return (function* numericIterator() {
        const count = core.itemCountOf(collection)
        for (let position = 0; position < count; position++) {
          const value = core.getItemAt(collection, position)
          if (isSomething(value)) yield [value, position, collection] as [T, number, unknown]
        }
      })()
    }
    const keys = core.keysOf(collection)
    return (function* keyedIterator() {
      for (let i = 0; i < keys.length; i++) {
        const value = core.getItemAt(collection, keys[i])
        if (isSomething(value)) yield [value, keys[i], collection] as [T, string | number, unknown]
      }
    })()
  }
})
Object.assign(core, collectionCoreMethods)

/**
 * Index of `thing` in `collection`, from 0:  `undefined` if it isn't there, never `-1`.
 * - In a plain object:  its key.
 * - Hand-written TypeScript imports it by name, `import { positionOf } from "@spell/core"`,
 *   then calls `positionOf(Card.Ranks, this.rank)`.
 *   Compiled JavaScript calls it as `core.positionOf(...)`:  the SAME function.
 * - Typed `number` when `thing` is of an array's own item type, e.g. a `Rank` in `Card.Ranks` (`as const`):
 *   a value of an enumeration's type is always in it.
 *   TYPES ONLY:  it's the same call.
 *   - Else typed by `collection`, see `KeyOf`:  a `List`'s is `number | undefined` either way.
 * - Was `itemOf()` before epic `output-targets` P16, and still answers to it:  see `deprecated.ts`.
 */
export function positionOf<T>(collection: readonly T[], thing: NoInfer<T>): number
export function positionOf<C>(collection?: C, thing?: unknown): KeyOf<C> | undefined
export function positionOf<C>(collection?: C, thing?: unknown): KeyOf<C> | undefined {
  if (!assert.isDefined(collection, "core.positionOf(collection)")) return undefined
  const coll = asCollection(collection)
  if (typeof coll.positionOf === "function") return coll.positionOf(thing) as KeyOf<C> | undefined
  const iterator = core.getIteratorFor(collection)
  let result = iterator.next()
  while (!result.done) {
    const [value, position] = result.value
    if (value === thing) return position as KeyOf<C>
    result = iterator.next()
  }
  return undefined
}
