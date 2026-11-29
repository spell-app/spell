/**
 * Composite / derived collection methods for `spell`,
 * built on the primitive accessors in `collection-core.ts` (`itemCountOf`, `getItemAt`, `getIteratorFor`, etc).
 * - An array's positions are its indexes, from 0, as javascript counts (epic `python-target` P23):
 *   see `positions.ts`.
 * - Collection methods work with objects as well as arrays, unless specified.
 *   - For objects: use natural key order for position.
 * - TODO: collections for `words`, `lines`, etc?
 */
import { textOrder } from "spell/util/string"
import { Steps, Tracker, schemaOf } from "spell/util/reactive"
import { core } from "./core"
// Import directly, never through the barrel:
// `spell/parser/core/model` loads this file, and must not load drawing (Solid)
import { assert } from "./assert"
import { List } from "./classes/List"
import { defineCoreModule, waitsAsSteps } from "./core.types"
import { isSomething, placingChange, type CollectionOf } from "./collection-core"

/** A valid `{ start, end }` range of indexes, as `Array.slice()` takes them:  from `start` up to, not including, `end`. */
export type Range = {
  /** Its first index, from 0. */
  start: number
  /** The index after its last. */
  end: number
}

/**
 * Iteration callback shared by `forEach`/`map`/`filter`/`all`/`any`/etc: `(value, position, collection) => ...`
 * - `value`:  an item of the collection, `T` -- see `CollectionOf`.
 * - `position`:  where it is, an index from 0 -- a plain object's:  its key.
 * - Those helpers take it as `CollectionIterationCallback<NoInfer<T>>`:
 *   ONLY the collection says what `T` is, so a callback taking a `Card` is checked against a `List<Card>`,
 *   and refused for a list of who-knows-what.
 */
export type CollectionIterationCallback<T = unknown> = (
  value: T,
  position: string | number,
  collection: unknown
) => unknown

/**
 * Which of two sort keys goes first -- see `core.sortedBy()`.
 * - Nothing goes last;  text in the language's own order, ignoring case;  anything else compares as javascript's `<` does.
 * - Python's core sorts the same, but for accents, which it reads as their plain letter:  `_sort_key()`.
 */
export function compareSortKeys(one: unknown, other: unknown): number {
  // `newest first`:  the same keys, the other way round;  nothing still goes last
  if (one instanceof Descending || other instanceof Descending) {
    const [first, second] = [Descending.keyOf(one), Descending.keyOf(other)]
    if (first === undefined || first === null || second === undefined || second === null)
      return compareSortKeys(first, second)
    return compareSortKeys(second, first)
  }
  if (one === undefined || one === null) return other === undefined || other === null ? 0 : 1
  if (other === undefined || other === null) return -1
  if (typeof one === "string" && typeof other === "string") return programTextOrder().compare(one, other)
  if ((one as number) < (other as number)) return -1
  return (one as number) > (other as number) ? 1 : 0
}

/**
 * A sort key read backwards:  what `core.descending()` hands `core.sortedBy()`, for `sorted by its sent, newest first`.
 * - Only `compareSortKeys()` reads it.
 */
export class Descending {
  constructor(readonly key: unknown) {}

  /** `key`'s own value, unwrapped. */
  static keyOf(key: unknown): unknown {
    return key instanceof Descending ? key.key : key
  }
}

/**
 * A sort a page holds:  a sort name or a field, and which way -- `its "order" is a sort:  completion, newest first`.
 * - Made by `core.sort()`, frozen:  a new sort is a new value, so whatever reads it follows it.
 * - What `sorted by the order` asks for (`core.sortedByValue()`, `core.savedThingsSortedBy()`), and what a table's
 *   header click sets (`<ui-table sort="the order">`, `core.nextSort()`);  Spell UI's `TableSortValue` is its shape.
 */
export type PageSort = {
  /** The sort's name, or a field, in its words as written:  `completion`, `created at`. */
  readonly by: string
  /** Largest, newest or last first. */
  readonly descending: boolean
}

/**
 * How each sort a read has used finds the way round a NEW sort starts, for the read's things:  `true` newest first,
 * `false` oldest, `undefined` when nothing says (`core.nextSort()`).
 * - A read of a place says what its place can do (`core.savedThingsSortedBy()`);  a sort no read has used starts
 *   oldest first.
 * - Keyed by the sort value, which a new one hands on.
 */
export const SORT_WAYS = new WeakMap<PageSort, (by: string) => boolean | undefined>()

/** Where each sort a table shows lives:  the thing and its property a click writes the next one into (`core.sortShown()`). */
export const SORT_HOMES = new WeakMap<PageSort, { owner: object; property: string }>()

/**
 * A search a page holds:  a text to look for, by property -- `its "searches" is a search` (epic `data-explorer` P3).
 * - Made by `core.search()`, frozen:  a new search is a new value, so whatever reads it follows it, as a sort a page
 *   holds is (`PageSort`).
 * - What `, matching its searches` asks for (`core.matchingValue()`, `core.savedThingsMatching()`), and what a table's
 *   boxes write (`<ui-table search="its searches">`, `core.nextSearch()`).
 */
export type PageSearch = {
  /** Each box's text, by its property's words as written:  `{ title: "sky" }`.  Never an empty text. */
  readonly texts: Readonly<Record<string, string>>
}

/** Where each search a table shows lives:  the thing and its property a box writes the next one into (`core.searchShown()`). */
export const SEARCH_HOMES = new WeakMap<PageSearch, { owner: object; property: string }>()

/**
 * A search as a table shows it (`core.searchShown()`):  the page's, and which of its texts were matched on this page,
 * over the rows read, not by their place (`onPage`), so its boxes can say so (epic `data-explorer` I10).
 */
export type ShownSearch = PageSearch & { readonly onPage?: readonly string[] }

/** Which of each search's texts the last read matching it matched here:  `noteSearchedOnPage()`. */
const SEARCHED_ON_PAGE = new WeakMap<PageSearch, { keys: readonly string[]; shown: ShownSearch }>()

/** Changes when a search's `SEARCHED_ON_PAGE` does:  a table showing it draws its boxes again. */
const searchedOnPageChanged = new Tracker()

/**
 * SIDE EFFECT:  the read of `search` just made matched `keys` on this page, the rest at its place
 * (`core.savedThingsMatching()`):  a table showing `search` marks their boxes (`core.searchShown()`).
 */
export function noteSearchedOnPage(search: PageSearch, keys: readonly string[]): void {
  const was = SEARCHED_ON_PAGE.get(search)?.keys ?? []
  if (was.length === keys.length && was.every((key, at) => key === keys[at])) return
  const shown: ShownSearch = Object.freeze({ texts: search.texts, onPage: Object.freeze([...keys]) })
  SEARCHED_ON_PAGE.set(search, { keys, shown })
  searchedOnPageChanged.changed()
}

/** `value` as text, to look for or look in:  a text, a number, yes or no, a date;  anything else, nothing. */
function textOf(value: unknown): string {
  if (typeof value === "string") return value
  if (typeof value === "number" || typeof value === "boolean") return `${value}`
  return value instanceof Date ? value.toISOString() : ""
}

/** Is `value` a search a page holds (`core.search()`'s)? */
export function isPageSearch(value: unknown): value is PageSearch {
  const texts = (value as PageSearch | null | undefined)?.texts
  return typeof value === "object" && value !== null && typeof texts === "object" && texts !== null
}

/** Is `value` a sort a page holds (`core.sort()`'s)? */
export function isPageSort(value: unknown): value is PageSort {
  return typeof value === "object" && value !== null && typeof (value as PageSort).by === "string"
}

/**
 * The field of `Class`'s things that `words` names, however it's spelled:  `created at` => `createdAt`;
 * `undefined` when it declares none.
 */
export function declaredFieldNamed(Class: Function | undefined, words: string): string | undefined {
  if (!Class) return undefined
  const wanted = wordsOf(words)
  for (let schema = schemaOf(Class) as ReturnType<typeof schemaOf> | undefined; schema; schema = schema.parent) {
    for (const name of schema.declared.keys()) if (wordsOf(name) === wanted) return name
  }
  return undefined
}

/**
 * The property of `Class`'s things that `words` names, however it's spelled:  a declared field (`declaredFieldNamed()`),
 * else one worked out each time it's read, a getter on its class:  `last outcome` => `lastOutcome`.
 * - `undefined` when it has neither.
 */
export function propertyNamed(Class: Function | undefined, words: string): string | undefined {
  const field = declaredFieldNamed(Class, words)
  if (field !== undefined || !Class) return field
  const wanted = wordsOf(words)
  for (let at = Class.prototype as object | null; at && at !== Object.prototype; at = Object.getPrototypeOf(at)) {
    for (const name of Object.getOwnPropertyNames(at)) {
      if (name !== "constructor" && wordsOf(name) === wanted) return name
    }
  }
  return undefined
}

/** A name as its letters and digits alone, lower case:  `created at`, `createdAt`, `created_at` => `createdat`. */
function wordsOf(name: string): string {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "")
}

/** The order text sorts in, in the program's own language:  `ñ` after `n` in Spanish, case ignored (`textOrder()`). */
function programTextOrder(): Intl.Collator {
  return textOrder(core.message("language"))
}

/** A list with guards, e.g. a `List` -- see `core.move()`, `List.moveHere()`. */
type Guarded = {
  /** Move `thing` here, if allowed -- returns whether it moved. */
  moveHere(thing: unknown): boolean
  /** Would we take `thing`, moved here? */
  canTake(thing: unknown): unknown
  /** Would we give up `thing`, moved elsewhere? */
  canGiveUp(thing: unknown): unknown
}

export const collectionOtherMethods = defineCoreModule({
  ////////////////
  // ## composite accessors
  ////////////////

  /**
   * Does `collection` include ALL of the specified `values`?
   * - If more than one value specified, all must be included.
   * - Compiles from `theList includes thing` / `thing is in theList` / `thing is either red or green`
   *   -- see `rules/expressions/`.
   * - Text ignores capitals:  `"Hello" includes "hello"`, what a person searching expects (epic `language`, Q12).
   *   `core.includesExactly()` doesn't.  A list's items are always compared exactly.
   */
  includes(collection?: unknown, ...values: unknown[]): boolean {
    if (typeof collection !== "string") return core.includesExactly(collection, ...values)
    if (!values.length) return false
    const text = collection.toLocaleLowerCase()
    return values.every((value) => text.includes(asText(value).toLocaleLowerCase()))
  },

  /**
   * `core.includes()`, capitals counting:  `its code includes exactly "A"`.
   * - Compiles from `includes exactly`.
   */
  includesExactly(collection?: unknown, ...values: unknown[]): boolean {
    if (typeof collection === "string" && values.length) {
      return values.every((value) => collection.includes(asText(value)))
    }
    if (!assert.isDefined(collection, "core.includes(collection)")) return false
    if (!values.length) return false
    return core.all(values, (value) => core.positionOf(collection, value) !== undefined)
  },

  /**
   * Does `collection` include any of the specified `values`?
   * - If more than one value specified, only one must be included.
   */
  includesAny(collection?: unknown, ...values: unknown[]): boolean {
    if (!assert.isDefined(collection, "core.includesAny(collection)")) return false
    return core.any(values, (value) => core.positionOf(collection, value) !== undefined)
  },

  ////////////////
  // ## copying and merging -- arrays only
  ////////////////

  /**
   * Return a duplicate of the list.
   * - Compiles from `a copy of the piles` / `a duplicate of list the piles as a list` -- see `rules/lists/CopyList.ts`.
   * - Typed as what it makes:  a `Pile` copied is a `Pile`;  copied `as` a class, that class.
   */
  duplicateList<C, K = C>(collection?: C, constructor?: new () => K): K {
    if (!assert.isArrayLike(collection, "core.duplicateList(collection)")) return false as K
    // a copy owns nothing -- see `core.newScratch()`
    const result = constructor ? core.newScratch(constructor) : core.newThingLike(collection)
    return core.mergeListsInto(result, collection) as K
  },

  /** Merge all `source` list(s) into `destination`, in place. */
  mergeListsInto(destination?: unknown, ...sources: unknown[]): unknown {
    if (!assert.isArrayLike(destination, "core.mergeListsInto(collection)")) return false
    sources.forEach((source) => {
      if (source) core.forEach(source, (item) => core.append(destination, item))
    })
    return destination
  },

  /**
   * Given a list of lists, merge into a new one of the same type as the first in the list.
   * - Compiles from `merge the piles` / `merge the piles as a list` -- see `rules/lists/MergeLists.ts`.
   * - Typed as what it makes:  piles merged are a `Pile`;  merged `as` a class, that class.
   */
  mergeLists<T = unknown, K = T>(collections?: CollectionOf<T>, constructor?: new () => K): K | undefined {
    if (!assert.isArrayLike(collections, "core.mergeLists(collection)")) return undefined
    let merged: unknown
    // a merge owns nothing -- see `core.newScratch()`
    if (constructor) {
      merged = core.newScratch(constructor)
    } else {
      const first = core.getItemAt(collections, 0)
      if (!assert.isArrayLike(first, "core.mergeLists(collection)")) return undefined
      merged = core.newThingLike(first)
    }
    core.forEach(collections, (next) => core.mergeListsInto(merged, next))
    return merged as K
  },

  ////////////////
  // ## numeric iteration -- arrays only
  ////////////////

  /**
   * Is `thing` the first thing in `collection`?  Or, for text, how it starts, ignoring capitals (`language` Q12).
   * - Compiles from `my-list starts with thing` -- see `rules/lists/StartsWith.ts`.
   */
  startsWith(collection?: unknown, thing?: unknown): boolean {
    if (typeof collection === "string" && thing != null) {
      return collection.toLocaleLowerCase().startsWith(asText(thing).toLocaleLowerCase())
    }
    return core.startsWithExactly(collection, thing)
  },

  /** `core.startsWith()`, capitals counting:  compiles from `starts with exactly`. */
  startsWithExactly(collection?: unknown, thing?: unknown): boolean {
    if (typeof collection === "string" && thing != null) return collection.startsWith(asText(thing))
    if (!assert.isArrayLike(collection, "core.startsWith(collection)")) return false
    if (thing == null) return false
    return core.getItemAt(collection, 0) === thing
  },

  /**
   * Is `thing` the last thing in `collection`?  Or, for text, how it ends, ignoring capitals (`language` Q12).
   * - Compiles from `my-list ends with thing` -- see `rules/lists/EndsWith.ts`.
   */
  endsWith(collection?: unknown, thing?: unknown): boolean {
    if (typeof collection === "string" && thing != null) {
      return collection.toLocaleLowerCase().endsWith(asText(thing).toLocaleLowerCase())
    }
    return core.endsWithExactly(collection, thing)
  },

  /** `core.endsWith()`, capitals counting:  compiles from `ends with exactly`. */
  endsWithExactly(collection?: unknown, thing?: unknown): boolean {
    if (typeof collection === "string" && thing != null) return collection.endsWith(asText(thing))
    if (!assert.isArrayLike(collection, "core.endsWith(collection)")) return false
    if (thing == null) return false
    return core.getItemAt(collection, core.itemCountOf(collection) - 1) === thing
  },

  /** Add `things` to front of `collection`, pushing everything else down.  Array only. */
  prepend(collection?: unknown, ...things: unknown[]): void {
    core.addAtPosition(collection, 0, ...things)
  },

  /**
   * Add `things` to end of `collection`.  Array only.
   * - Its length, read to find the end, isn't followed:  see `placingChange()`.
   */
  append(collection?: unknown, ...things: unknown[]): void {
    placingChange(() => core.addAtPosition(collection, core.itemCountOf(collection), ...things))
  },

  /**
   * Add `things` just before `item` in `collection`, pushing `item` and what follows down.  Array only.
   * - `item` isn't in `collection`:  added at the START.
   * - Compiles from `add thing to my-list before other-thing` -- see `rules/lists/ListAddRelative.ts`.
   *   `List.addBefore()` calls it.
   */
  addBefore(collection?: unknown, item?: unknown, ...things: unknown[]): void {
    placingChange(() => {
      if (!assert.isArrayLike(collection, "core.addBefore(collection)")) return
      const position = core.positionOf(collection, item) as number | undefined
      core.addAtPosition(collection, position ?? 0, ...things)
    })
  },

  /**
   * Add `things` just after `item` in `collection`, pushing what follows it down.  Array only.
   * - `item` isn't in `collection`:  added at the END.
   * - Compiles from `add thing to my-list after other-thing` -- see `rules/lists/ListAddRelative.ts`.
   *   `List.addAfter()` calls it.
   */
  addAfter(collection?: unknown, item?: unknown, ...things: unknown[]): void {
    placingChange(() => {
      if (!assert.isArrayLike(collection, "core.addAfter(collection)")) return
      const position = core.positionOf(collection, item) as number | undefined
      if (position === undefined) core.append(collection, ...things)
      else core.addAtPosition(collection, position + 1, ...things)
    })
  },

  /**
   * Set the items from index `start` on to `values`, in turn.
   * - Replaces existing values.
   */
  setItemsOf(collection?: unknown, start?: number, ...values: unknown[]): void {
    if (!assert.isArrayLike(collection, "core.setItemsOf(collection)")) return
    values.forEach((value, index) => {
      core.setItemAt(collection, (start ?? 0) + index, value)
    })
  },

  /** Reverse list in-place.  Array only. */
  reverse(collection?: unknown): void {
    if (!assert.isArrayLike(collection, "core.reverse(collection)")) return
    const reversed = core.valuesOf(collection).reverse()
    core.setItemsOf(collection, 0, ...reversed)
  },

  /**
   * The valid range of indexes from `start` up to, not including, `end`, as `Array.slice()` reads them,
   * in a collection of `itemCount` items:  `undefined` if they make no range.
   * - A negative `start` or `end` counts from the end;  a `start` further back than the first:  none.
   * - No `start` (or not a number):  the first;  no `end`:  the end.
   */
  _validateRangeBetween(
    start: number | null | undefined,
    end: number | null | undefined,
    itemCount: number
  ): Range | undefined {
    if (itemCount === 0) return undefined
    if (core.isANumber(start) && start < -itemCount) return undefined
    const from = !core.isANumber(start) ? 0 : start < 0 ? itemCount + start : start
    const to = !core.isANumber(end) ? itemCount : end < 0 ? Math.max(itemCount + end, 0) : Math.min(end, itemCount)
    return from < to ? { start: from, end: to } : undefined
  },

  /**
   * The items of `collection` from index `start` up to, not including, `end`:  `slice()`'s range.
   * - Array only.
   * - Negative counts from the end;  no `end`:  to the end.
   * - Nothing in range:  an empty one of its kind -- see `emptyRangeOf()`.
   * - Compiles from `items 2 to 4 of my-list`, its indexes worked out:
   *   `myList.slice(1, 4)` -- see `rules/lists/RangeBetweenExpression.ts`.
   */
  rangeBetween(collection?: unknown, start?: number | null, end?: number | null): unknown {
    if (!assert.isArrayLike(collection, "core.rangeBetween(collection)")) return []
    const range = core._validateRangeBetween(start, end, core.itemCountOf(collection))
    if (!range) return emptyRangeOf(collection)
    const results = core.newThingLike(collection)
    for (let i = range.start; i < range.end; i++) {
      core.append(results, core.getItemAt(collection, i))
    }
    return results
  },

  /**
   * Remove the items of `collection` from index `start` up to, not including, `end`, as `rangeBetween()` reads them.
   * - Array only.
   * - Slides other items into the gaps.
   * - A `List` removes each through its own `removeItem()`, last first, so it keeps its owners -- see `List`.
   * - Compiles from `remove items 2 to 4 of my-list` -- see `rules/lists/ListRemoveRange.ts`.
   */
  removeRangeBetween(collection?: unknown, start?: number | null, end?: number | null): void {
    placingChange(() => {
      if (!assert.isArrayLike(collection, "core.removeRangeBetween(collection)")) return
      const range = core._validateRangeBetween(start, end, core.itemCountOf(collection))
      if (!range) return
      if (typeof (collection as { removeItem?: unknown }).removeItem === "function") {
        for (let index = range.end - 1; index >= range.start; index--) core.removeItemAt(collection, index)
        return
      }
      Array.prototype.splice.call(collection, range.start, range.end - range.start)
    })
  },

  /**
   * The valid range of `count` items from index `start`, in a collection of `itemCount` items:
   * `undefined` if they make no range.
   * - A negative `start` counts from the end, but the range runs in list order;  further back than the first:  none.
   */
  _validateRangeStartingAt(
    start: number | null | undefined,
    count: number | null | undefined,
    itemCount: number
  ): Range | undefined {
    if (core.isANumber(start) && (start < -itemCount || start >= itemCount)) return undefined
    const from = !core.isANumber(start) ? 0 : start < 0 ? itemCount + start : start
    const to = core.isANumber(count) ? from + count : itemCount
    return core._validateRangeBetween(from, to, itemCount)
  },

  /**
   * `count` items of `collection` from index `start` on.  Array only.
   * - Negative `start` takes from the end of the list (but returns in list order).
   * - Compiles from `top 2 items of my-list` / `first 2 words in "..."` / `last two cards from deck`
   *   -- see `rules/lists/RangeCountExpression.ts`.
   * - Typed as its collection:  a range of a `Pile` is a `Pile`.
   */
  rangeStartingAt<C>(collection?: C, start?: number | null, count?: number | null): C {
    // text:  its letters, as text -- `the first 2 letters in its name`, a chat's initials (epic `atmosphere` T61)
    if (typeof collection === "string") {
      const letters = core._validateRangeStartingAt(start, count, collection.length)
      return (letters ? collection.slice(letters.start, letters.end) : "") as C
    }
    if (!assert.isArrayLike(collection, "core.rangeStartingAt(collection)")) return [] as C
    const range = core._validateRangeStartingAt(start, count, core.itemCountOf(collection))
    if (!range) return emptyRangeOf(collection) as C
    return core.rangeBetween(collection, range.start, range.end) as C
  },

  ////////////////
  // ## iteration
  ////////////////

  /**
   * Execute `method` for each item in `collection`, ignoring results.
   * - `method` gets `(value, position, collection)`, the position an index from 0 (a plain object's:  its key).
   */
  forEach<T = unknown>(collection?: CollectionOf<T>, method?: CollectionIterationCallback<NoInfer<T>>): void {
    if (!assert.isDefined(collection, "core.forEach(collection)")) return
    if (!method) return
    const iterator = core.getIteratorFor(collection)
    let result = iterator.next()
    while (!result.done) {
      const [value, position, coll] = result.value
      method(value, position, coll)
      result = iterator.next()
    }
  },

  /**
   * Execute `method` for each item of map, waiting for each to end before the next.
   * - The entire thing will finish when all waiting is done.
   * - Results are ignored.
   * - `method` gets `(value, position, collection)`, as `forEach()`.
   * - Steps (`core.steps()`), so an action's loop that waits runs as part of the action,
   *   its changes held with the action's (epic `solid-2-final` P27).
   */
  forEachSequential<T = unknown>(
    collection?: CollectionOf<T>,
    method?: CollectionIterationCallback<NoInfer<T>>
  ): Steps<void> {
    return Steps.of(undefined, function* inTurn() {
      if (!assert.isDefined(collection, "core.forEachSequential(collection)")) return
      if (!method) return
      const iterator = core.getIteratorFor(collection)
      let result = iterator.next()
      while (!result.done) {
        const [value, position, coll] = result.value
        core.RUNTIME?.actions.throwIfCanceled()
        yield method(value, position, coll)
        result = iterator.next()
      }
    })
  },

  /**
   * Execute `method` for each item in `collection`, returning results in same type as `collection`.
   * - Compiles from `for each number from 1 to 10: ...` / `repeat 3 times: ...` as
   *   `core.map(core.getRange(...), (number) => { ... })` -- see `rules/lists/`.
   * - `method` gets `(value, position, collection)`, as `forEach()`.
   * TODO: rename???
   */
  map<T = unknown>(collection?: CollectionOf<T>, method?: CollectionIterationCallback<NoInfer<T>>): unknown {
    if (!assert.isDefined(collection, "core.map(collection)")) return undefined
    const results = core.newThingLike(collection)
    if (!method) return results
    core.forEach(collection, (value, position, coll) => {
      core.setItemAt(results, position, method(value, position, coll))
    })
    return results
  },

  /**
   * What `method` answers for each item of `collection`, in a new plain `List`, in the items' order
   * (epic `language` I155).
   * - Compiles from `the shorthand of the cards in the deck`:  `core.mapToList(this, (card) => card.shorthand)`
   *   -- see `rules/properties/PropertyExpression.ts`.
   * - Not `core.map()`, which makes a list of `collection`'s own kind:  a deck of shorthands.
   * - A scratch list:  it owns nothing -- see `core.newScratch()`.
   */
  mapToList<T = unknown>(collection?: CollectionOf<T>, method?: CollectionIterationCallback<NoInfer<T>>): List {
    const results = core.newScratch(List) as List
    if (!assert.isDefined(collection, "core.mapToList(collection)") || !method) return results
    core.forEach(collection, (value, position, coll) => results.append(method(value, position, coll)))
    return results
  },

  /**
   * What `pick` takes from each item of `collection`, in a new plain `List`, in the items' order,
   * leaving out each item it takes nothing from (epic `language` T152).
   * - Compiles from `the last card of each column`:  `core.pickFromEach(core.everyThing(Column), (column) => column.lastItem)`
   *   -- see `rules/lists/ItemOfEach.ts`.
   * - An empty column has no last card:  it adds nothing, never an empty place.
   * - A scratch list:  it owns nothing -- see `core.newScratch()`.
   */
  pickFromEach<T = unknown>(collection?: CollectionOf<T>, pick?: CollectionIterationCallback<NoInfer<T>>): List {
    const results = core.newScratch(List) as List
    if (!assert.isDefined(collection, "core.pickFromEach(collection)") || !pick) return results
    core.forEach(collection, (value, position, coll) => {
      const picked = pick(value, position, coll)
      if (picked !== undefined && picked !== null) results.append(picked)
    })
    return results
  },

  /**
   * Return new `collection` of only things which match `condition` filter.
   * - For array: returns a compacted collection of same type.
   * - For object: returns new type of collection with just specified keys.
   * - Compiles from `words in "a word list" where ...` -- see `rules/lists/ListFilter.ts`.
   * - Typed as its collection:  the piles filtered are a `List<Pile>`, a `Pile` filtered is a `Pile`.
   */
  filter<T = unknown, C extends CollectionOf<T> = CollectionOf<T>>(
    collection?: C & CollectionOf<T>,
    condition?: CollectionIterationCallback<NoInfer<T>>
  ): C {
    if (!assert.isDefined(collection, "core.filter(collection)")) return undefined as C
    if (!condition) condition = (it) => it
    const results = core.newThingLike(collection)
    let filter: CollectionIterationCallback<T>
    if (core.isArrayLike(collection)) {
      filter = (value, position, _collection) => {
        if (condition!(value, position, _collection)) core.append(results, value)
      }
    } else {
      filter = (value, position, _collection) => {
        if (condition!(value, position, _collection)) core.setItemAt(results, position, value)
      }
    }
    core.forEach(collection, filter)
    return results as C
  },

  /**
   * Return new `collection` of the same things, in order of what `key` says of each:  smallest first.
   * - Compiles from `every card, sorted by its rank` -- see `rules/lists/ListSortedBy.ts`.
   * - Two with the same key keep their order;  one with no key goes last.
   * - Text compares ignoring case:  `apple` before `Bread`.  Accents aren't considered:  see epic `data` P10.
   * - A plain object's values, in an array.
   * - NEVER waits:  a `key` that waits is `sortedByInTurn()`'s, which compiled spell writes for it.
   */
  sortedBy<T = unknown, C extends CollectionOf<T> = CollectionOf<T>>(
    collection?: C & CollectionOf<T>,
    key?: CollectionIterationCallback<NoInfer<T>>
  ): C {
    if (!assert.isDefined(collection, "core.sortedBy(collection)")) return undefined as C
    const keyed: Array<{ value: T; sortKey: unknown }> = []
    core.forEach(collection, (value, position, _collection) => {
      const sortKey = key ? key(value, position, _collection) : value
      if (sortKey instanceof Promise)
        throw new TypeError("core.sortedBy():  a sort key can't wait:  it would sort by promises, in no order")
      keyed.push({ value, sortKey })
    })
    return inOrderOfKeys(collection, keyed) as C
  },

  /**
   * As `sortedBy()`, when `key` waits:  each item's key asked in turn, its answer waited for, then sorted by them.
   * - Compiled spell writes it for a sort whose key waits:  `sorted by its name`, where some `name` waits.
   */
  async sortedByInTurn<T = unknown, C extends CollectionOf<T> = CollectionOf<T>>(
    collection?: C & CollectionOf<T>,
    key?: CollectionIterationCallback<NoInfer<T>>
  ): Promise<C> {
    if (!assert.isDefined(collection, "core.sortedByInTurn(collection)")) return undefined as C
    const keyed: Array<{ value: T; sortKey: unknown }> = []
    await core.forEachSequential(collection, async (value: T, position, _collection) => {
      keyed.push({ value, sortKey: key ? await key(value, position, _collection) : value })
    })
    return inOrderOfKeys(collection, keyed) as C
  },

  /**
   * `key` read backwards, as a sort key:  `sorted by its sent, newest first` (epic `atmosphere` T48).
   * - `core.sortedBy()` puts the largest first;  an item with no key still goes last.
   */
  descending(key?: unknown): Descending {
    return new Descending(key)
  },

  /**
   * `owner`'s property that `name` names:  what `row's (prop) property` compiles to (epic `data-explorer` P3).
   * - `name`:  text, its words or its key (`start time`, `startTime`, `start_time`), or a place's property
   *   (`core.collectionsIn()`'s), by its name.
   * - A thing:  the property its type declares by that name, read as any read of it is (a link follows);  one it
   *   doesn't declare reads nothing.
   * - A plain object:  the key as written, else one whose words are the same;  else nothing.
   */
  propertyNamed(owner: unknown, name: unknown): unknown {
    if (!owner || typeof owner !== "object") return undefined
    const words = typeof name === "string" ? name : (name as { name?: unknown } | undefined)?.name
    if (typeof words !== "string" || !words.trim()) return undefined
    const record = owner as Record<string, unknown>
    const prototype = Object.getPrototypeOf(owner) as object | null
    if (prototype !== Object.prototype && prototype !== null) {
      const key = declaredFieldNamed(owner.constructor, words)
      return key === undefined ? undefined : record[key]
    }
    if (Object.hasOwn(record, words)) return record[words]
    const wanted = wordsOf(words)
    const key = Object.keys(record).find((each) => wordsOf(each) === wanted)
    return key === undefined ? undefined : record[key]
  },

  /**
   * A sort a page holds (`PageSort`):  `its "order" is a sort:  completion, newest first` starts as
   * `core.sort("completion", true)`.
   * - `by`:  a sort name or a field, its words as written;  `descending`:  largest, newest or last first.
   */
  sort(by: string, descending = false): PageSort {
    return Object.freeze({ by: `${by}`.trim(), descending: !!descending })
  },

  /**
   * `collection`, sorted by `sort`, a sort a page holds:  `the scores sorted by the order`, a list kept here.
   * - Its `by` is a property of the items, however it's spelled (`created at` => `createdAt`), a field or one worked
   *   out each time it's read (`last outcome` => `lastOutcome`);  a read of a place hands a sort its place has a name
   *   for to the place (`core.savedThingsSortedBy()`).
   * - `field`:  the field to sort by, when the caller knows it better (a named sort's own field);  else `by`'s.
   * - No sort, or none of the items has that field:  as it was.
   */
  sortedByValue<T = unknown, C extends CollectionOf<T> = CollectionOf<T>>(
    collection: (C & CollectionOf<T>) | undefined,
    sort: PageSort | undefined,
    field?: string
  ): C {
    if (!collection || !isPageSort(sort)) return collection as C
    let key = field
    if (key === undefined) {
      core.forEach(collection, (item) => {
        key ??= propertyNamed((item as object | undefined)?.constructor, sort.by)
      })
    }
    key ??= sort.by
    const name = key
    return core.sortedBy(collection, (item) => {
      const value = (item as Record<string, unknown> | undefined)?.[name]
      return sort.descending ? new Descending(value) : value
    })
  },

  /**
   * A search a page holds (`PageSearch`):  `its "searches" is a search` starts as `core.search()`, nothing to look for.
   * - `texts`:  each property's text, by its words;  an empty one is left out.
   */
  search(texts: Readonly<Record<string, unknown>> = {}): PageSearch {
    const kept = Object.entries(texts)
      .map(([key, text]) => [key, textOf(text)] as const)
      .filter(([, text]) => text.trim() !== "")
    return Object.freeze({ texts: Object.freeze(Object.fromEntries(kept)) })
  },

  /**
   * `collection`, only the items whose every property `search` has a text for holds that text, capitals aside:
   * `the kept, matching its searches`, a list kept here (epic `data-explorer` P3).
   * - Each property read by its words, as `row's (prop) property` reads it (`core.propertyNamed()`).
   * - No search, or nothing to look for:  as it was.
   */
  matchingValue<T = unknown, C extends CollectionOf<T> = CollectionOf<T>>(
    collection: (C & CollectionOf<T>) | undefined,
    search: PageSearch | undefined
  ): C {
    if (!collection || !isPageSearch(search)) return collection as C
    const wanted = Object.entries(search.texts).map(([key, text]) => [key, text.toLocaleLowerCase()] as const)
    if (!wanted.length) return collection as C
    return core.filter(collection, (item) =>
      wanted.every(([key, text]) =>
        textOf(collectionOtherMethods.propertyNamed(item, key)).toLocaleLowerCase().includes(text)
      )
    ) as C
  },

  /**
   * The search `owner`'s `property` holds, for a table to show:  `<ui-table search="its searches">` is
   * `"prop:search": () => core.searchShown(this, "searches")`.
   * - SIDE EFFECT:  remembers where it lives (`SEARCH_HOMES`), so a box typed in writes the next one there
   *   (`listenForTableSearches()`).
   * - Once a read matching it matched some of its texts on this page, not at its place (`noteSearchedOnPage()`):
   *   the same texts with those keys as `onPage`, so the table marks their boxes (epic `data-explorer` I10).
   */
  searchShown(owner: object, property: string): ShownSearch | undefined {
    const search = (owner as Record<string, unknown>)[property]
    if (!isPageSearch(search)) return undefined
    SEARCH_HOMES.set(search, { owner, property })
    // which of its texts were matched on this page (`noteSearchedOnPage()`):  the same texts, their boxes marked
    searchedOnPageChanged.track()
    const shown = SEARCHED_ON_PAGE.get(search)?.shown
    if (!shown?.onPage?.length) return search
    SEARCH_HOMES.set(shown, { owner, property })
    return shown
  },

  /** The search after `current` once the box under the heading for `key` holds `text`:  the rest as they were. */
  nextSearch(current: PageSearch | undefined, key: string, text: string): PageSearch {
    return collectionOtherMethods.search({ ...current?.texts, [key]: text })
  },

  /**
   * The sort `owner`'s `property` holds, for a table to show:  `<ui-table sort="the order">` is
   * `"prop:sort": () => core.sortShown(this, "order")`.
   * - SIDE EFFECT:  remembers where it lives (`SORT_HOMES`), so a header click writes the next one there
   *   (`listenForTableSorts()`).
   */
  sortShown(owner: object, property: string): PageSort | undefined {
    const sort = (owner as Record<string, unknown>)[property]
    if (!isPageSort(sort)) return undefined
    SORT_HOMES.set(sort, { owner, property })
    return sort
  },

  /**
   * The sort after `current` once a table's header asking for `by` is clicked:
   * - the same `by`:  the other way round
   * - another:  the way its read's place can sort it, if it can only one way (a sort it names runs newest first);
   *   else oldest first
   * - The new sort finds its way round as `current` did (`SORT_WAYS`).
   */
  nextSort(current: PageSort | undefined, by: string): PageSort {
    const ways = current && SORT_WAYS.get(current)
    const descending = current?.by === by ? !current.descending : (ways?.(by) ?? false)
    const next = collectionOtherMethods.sort(by, descending)
    if (ways) SORT_WAYS.set(next, ways)
    return next
  },

  /** The first `count` items of `collection`, as a list that owns none of them:  `the first 20 recipes where ...`. */
  firstFew<T = unknown, C extends CollectionOf<T> = CollectionOf<T>>(
    collection: (C & CollectionOf<T>) | undefined,
    count: number
  ): C {
    const results = core.isArrayLike(collection) ? core.newThingLike(collection!) : []
    let taken = 0
    core.forEach(collection as C & CollectionOf<T>, (value) => {
      if (taken++ < count) core.append(results, value)
    })
    return results as C
  },

  /** The sum of `collection`'s items:  `the total of its prices`.  What isn't a number counts as nothing. */
  totalOf(collection?: unknown): number {
    let total = 0
    core.forEach(collection as CollectionOf<unknown>, (value) => {
      if (typeof value === "number") total += value
    })
    return total
  },

  /**
   * As `filter()`, when `condition` waits:  each item asked in turn, its answer waited for.
   * - Compiled spell writes it for a `where` whose condition waits.
   */
  async filterInTurn<T = unknown, C extends CollectionOf<T> = CollectionOf<T>>(
    collection?: C & CollectionOf<T>,
    condition?: CollectionIterationCallback<NoInfer<T>>
  ): Promise<C> {
    if (!assert.isDefined(collection, "core.filterInTurn(collection)")) return undefined as C
    if (!condition) condition = (it) => it
    const results = core.newThingLike(collection)
    const isList = core.isArrayLike(collection)
    await core.forEachSequential(collection, async (value: T, position, _collection) => {
      if (!(await condition!(value, position, _collection))) return
      if (isList) core.append(results, value)
      else core.setItemAt(results, position, value)
    })
    return results as C
  },

  /**
   * The item at `index` among the items `condition` says yes to, asking one item at a time and stopping at the answer:
   * `the first card in the columns where it can play the card`.
   * - From the end for an index below 0:  `-1` is the last that says yes.
   * - So a `condition` that does something (`can play the card`, which plays it) does it to no item after its answer.
   * - `undefined` when too few say yes.
   */
  itemWhere<T = unknown>(
    collection?: CollectionOf<T>,
    condition?: CollectionIterationCallback<NoInfer<T>>,
    index = 0
  ): T | undefined {
    if (!assert.isDefined(collection, "core.itemWhere(collection)")) return undefined
    let wanted = index < 0 ? -index - 1 : index
    for (const [value, position, _collection] of entriesInTurn<T>(collection, index < 0)) {
      if (!(condition ? condition(value, position, _collection) : value)) continue
      if (wanted-- === 0) return value
    }
    return undefined
  },

  /** As `itemWhere()`, when `condition` waits:  each item asked in turn, its answer waited for. */
  async itemWhereInTurn<T = unknown>(
    collection?: CollectionOf<T>,
    condition?: CollectionIterationCallback<NoInfer<T>>,
    index = 0
  ): Promise<T | undefined> {
    if (!assert.isDefined(collection, "core.itemWhereInTurn(collection)")) return undefined
    let wanted = index < 0 ? -index - 1 : index
    for (const [value, position, _collection] of entriesInTurn<T>(collection, index < 0)) {
      if (!(condition ? await condition(value, position, _collection) : value)) continue
      if (wanted-- === 0) return value
    }
    return undefined
  },

  /**
   * Return `true` if all items in collection match `condition`,
   * called as `condition(value, position, collection)`.
   */
  all<T = unknown>(collection?: CollectionOf<T>, condition?: CollectionIterationCallback<NoInfer<T>>): boolean {
    if (!assert.isDefined(collection, "core.all(collection)")) return false
    if (!condition) condition = (it) => it
    const iterator = core.getIteratorFor(collection)
    let result = iterator.next()
    if (result.done) return false
    while (!result.done) {
      if (!condition(...result.value)) return false
      result = iterator.next()
    }
    return true
  },

  /**
   * Return `true` if at least one item in collection matches `condition`,
   * called as `condition(value, position, collection)`.
   * - Compiles from `my-list has items where ...` -- see `rules/lists/ListMembershipTest.ts`.
   */
  any<T = unknown>(collection?: CollectionOf<T>, condition?: CollectionIterationCallback<NoInfer<T>>): boolean {
    if (!assert.isDefined(collection, "core.any(collection)")) return false
    if (!condition) condition = (it) => it
    const iterator = core.getIteratorFor(collection)
    let result = iterator.next()
    if (result.done) return false
    while (!result.done) {
      if (condition(...result.value)) return true
      result = iterator.next()
    }
    return false
  },

  /**
   * Remove the items at `positions` of `collection`.
   * - For array: `positions` are indexes, from 0.
   * - For object: `positions` are string keys.
   */
  removeItemsAt(collection?: unknown, ...positions: Array<string | number>): void {
    if (!assert.isDefined(collection, "core.removeItemsAt(collection)")) return
    // Sort numeric positions DESCENDING so we don't have to worry about renumbering as we go.
    // NOTE: MUST pass a comparator:
    // bare `.sort()` is lexicographic, so positions 2 and 10 came back in the wrong order,
    // and removal renumbered the wrong items.
    if (core.isArrayLike(collection)) positions = positions.sort((a, b) => Number(b) - Number(a))
    positions.forEach((position) => core.removeItemAt(collection, position))
  },

  /**
   * Remove all occurrences of `things` from collection, in-place.
   * - For object: removes `values`.
   * - Compiles from `remove thing from my-list` -- see `rules/lists/ListRemove.ts`.
   */
  remove(collection?: unknown, ...things: unknown[]): void {
    if (!assert.isDefined(collection, "core.remove(collection)")) return
    placingChange(() => {
      for (const thing of things) {
        for (let at = core.positionOf(collection, thing); at !== undefined; at = core.positionOf(collection, thing)) {
          core.removeItemAt(collection, at)
        }
      }
    })
  },

  /**
   * Remove items from `collection` which match `condition`, called as `condition(value, position, collection)`.
   * - Compiles from `remove items from my-list where ...` -- see `rules/lists/ListRemoveWhere.ts`.
   */
  removeWhere<T = unknown>(collection?: CollectionOf<T>, condition?: CollectionIterationCallback<NoInfer<T>>): void {
    if (!assert.isDefined(collection, "core.removeWhere(collection)")) return
    const itemsToRemove = core.filter(collection, condition)
    if (core.isArrayLike(collection)) core.remove(collection, ...(itemsToRemove as unknown[]))
    else core.removeItemsAt(collection, ...Object.keys(itemsToRemove as object))
  },

  ////////////////
  // ## Moving -- a list's guards
  ////////////////

  /**
   * Move `thing` to `collection` -- `move the card to the tableau`:
   * if the list holding it lets it go, and `collection` takes it.
   * - Returns whether it moved:  refused, nothing changes.
   *   See `List.moveHere()`.
   * - A plain list has no guards:  `thing` is just added.
   * - Nothing (`undefined` / `null`) never moves:  no, and nothing changes (epic `language` T153).
   * - Compiles from `move thing to my-list`, a statement or a yes / no -- see `rules/lists/ListMove.ts`.
   */
  move(thing?: unknown, collection?: unknown): boolean {
    if (!assert.isArrayLike(collection, "core.move(thing, collection)")) return false
    if (!isSomething(thing)) return false
    const guarded = collection as Partial<Guarded>
    if (typeof guarded.moveHere === "function") return guarded.moveHere(thing)
    core.append(collection, thing)
    return true
  },

  /**
   * Would `collection` take `thing`, moved there?
   * - A plain list takes anything;  a `List` asks its own `List.canTake()`.
   * - Compiles from `the tableau can take the card` -- see `rules/lists/CanTake.ts`.
   */
  canTake(collection?: unknown, thing?: unknown): boolean {
    if (!assert.isArrayLike(collection, "core.canTake(collection)")) return false
    const guarded = collection as Partial<Guarded>
    return typeof guarded.canTake === "function" ? !!guarded.canTake(thing) : true
  },

  /**
   * Would `collection` give up `thing`, moved elsewhere?
   * - A plain list gives up anything;  a `List` asks its own `List.canGiveUp()`.
   * - Compiles from `the pile can give up the card` -- see `rules/lists/CanGiveUp.ts`.
   */
  canGiveUp(collection?: unknown, thing?: unknown): boolean {
    if (!assert.isArrayLike(collection, "core.canGiveUp(collection)")) return false
    const guarded = collection as Partial<Guarded>
    return typeof guarded.canGiveUp === "function" ? !!guarded.canGiveUp(thing) : true
  },

  ////////////////
  // ## Randomizing / random item selection
  ////////////////

  // Each draws from `core.random()`, so `seedRandom()` makes it repeatable.

  /** Return a random key of `collection`. */
  _randomKeyOf(collection?: unknown): string | number | undefined {
    if (!assert.isDefined(collection, "core._randomKeyOf(collection)")) return undefined
    if (core.itemCountOf(collection) === 0) return undefined
    const position = core.randomNumber(1, core.itemCountOf(collection))
    // from 1, then an index:  the same numbers as ever from the same seed
    if (core.isArrayLike(collection)) return (position as number) - 1
    return core.keysOf(collection)[(position as number) - 1]
  },

  /**
   * Return a single item from `collection`, picked randomly.
   * - Compiles from `a random item of my-list` / `a random card from the deck`
   *   -- see `rules/lists/RandomItemExpression.ts`.
   * - Typed by `collection`, as `getItemAt()`.
   */
  randomItemOf<T = unknown>(collection?: CollectionOf<T>): T | undefined {
    if (!assert.isDefined(collection, "core.randomItemOf(collection)")) return undefined
    const key = core._randomKeyOf(collection)
    if (key === undefined) return undefined
    return core.getItemAt(collection, key)
  },

  /**
   * Return list of up to `count` items from `collection`, picked randomly, each item at most once.
   * - Returns same type as was passed in.
   * - Compiles from `2 random items of my-list` / `3 random cards from deck`
   *   -- see `rules/lists/RandomItemsExpression.ts`.
   */
  randomItemsOf(collection?: unknown, count?: number): unknown {
    if (!assert.isDefined(collection, "core.randomItemsOf(collection)")) return undefined
    if (!core.isANumber(count)) count = core.itemCountOf(collection)
    const results = core.newThingLike(collection)
    if (count === 0) return results
    const shuffledKeys = core.shuffled(core.keysOf(collection)).slice(0, count)
    if (core.isArrayLike(collection)) {
      shuffledKeys.forEach((key) => {
        core.append(results, core.getItemAt(collection, key))
      })
    } else {
      shuffledKeys.forEach((key) => {
        core.setItemAt(results, key, core.getItemAt(collection, key))
      })
    }
    return results
  },

  /**
   * Randomize `collection` in-place.
   * - No-op for a plain-object collection -- only array-like collections are reordered.
   * - Compiles from `shuffle my-list` / `randomize my-list` -- see `rules/lists/ListShuffle.ts`.
   */
  randomize(collection?: unknown): void {
    if (!assert.isDefined(collection, "core.randomize(collection)")) return
    if (!core.isArrayLike(collection)) return
    const randomized = core.randomItemsOf(collection)
    core.setItemsOf(collection, 0, ...(randomized as unknown[]))
  },

  /**
   * Return smallest item of `collection` according to `<` comparison.
   * - Compiles from `smallest of prices` / `smallest value in prices` -- see `rules/math/Min.ts`.
   */
  smallestOf(collection?: unknown): unknown {
    if (!assert.isDefined(collection, "core.smallestOf(collection)")) return undefined
    if (core.itemCountOf(collection) === 0) return undefined
    const values = core.valuesOf(collection) as Array<number | string>
    return values.reduce((smallest, next) => (next < smallest ? next : smallest), values[0])
  },

  /**
   * Return largest item of `collection` according to `>` comparison.
   * - Compiles from `largest of the prices` / `biggest in prices` -- see `rules/math/Max.ts`.
   */
  largestOf(collection?: unknown): unknown {
    if (!assert.isDefined(collection, "core.largestOf(collection)")) return undefined
    if (core.itemCountOf(collection) === 0) return undefined
    const values = core.valuesOf(collection) as Array<number | string>
    return values.reduce((largest, next) => (next > largest ? next : largest), values[0])
  }
})
waitsAsSteps(collectionOtherMethods.forEachSequential)
Object.assign(core, collectionOtherMethods)

/**
 * What a range of `collection` that holds nothing is:
 * - for a `List`, an empty SCRATCH list of its class, e.g. an empty `Pile`,
 *   so `List.slice()` is always one of its own
 * - else `[]`, as before lists had methods
 */
function emptyRangeOf(collection: unknown): unknown {
  return collection instanceof List ? core.newThingLike(collection) : []
}

/** `value` as text, to look for it in text:  `"x5" includes 5`. */
function asText(value: unknown): string {
  return typeof value === "string" ? value : String(value as number)
}

/** `collection`'s `[value, position, collection]` entries, in order, or from the end:  for `core.itemWhere()`. */
function entriesInTurn<T>(collection: CollectionOf<T>, fromTheEnd: boolean): Array<[T, string | number, unknown]> {
  const entries: Array<[T, string | number, unknown]> = []
  core.forEach(collection, (value, position, _collection) => {
    entries.push([value as T, position as string | number, _collection])
  })
  return fromTheEnd ? entries.reverse() : entries
}

/** `keyed`'s values in order of their keys, smallest first, as a collection like `collection`:  `core.sortedBy()`'s. */
function inOrderOfKeys<T>(collection: unknown, keyed: Array<{ value: T; sortKey: unknown }>): unknown {
  keyed.sort((one, other) => compareSortKeys(one.sortKey, other.sortKey))
  const results = core.isArrayLike(collection) ? core.newThingLike(collection) : []
  for (const { value } of keyed) core.append(results, value)
  return results
}
