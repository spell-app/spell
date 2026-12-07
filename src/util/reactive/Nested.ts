import { NOT_HELD, heldBefore, isTracking, noteHeldWrite, refusesWrite, trackersContext } from "./trackers"
import { Tracker } from "./Tracker"

/**
 * Nested JSON a thing holds, made reactive:  a plain object or array a prop holds is read through a PROXY on trackers
 * (epic `solid-2-final` P28, TLDR 6).
 * - So a program that changes one row of a list in place tells only what read that row:
 *   `rows[3].done = true` redraws the drawing of row 3, and nothing else.
 * - Only for a class that says so (`nestedIsReactiveIn()`):  core's `Thing`, and so every program's thing.
 *   Any other reactive class (the editor's store, a place's row) keeps its values as they are.
 * - Made the first time a prop's value is read (`getProp()`, `nestedFor()`):
 *   - one proxy per raw object, so `thing.rows === thing.rows`
 *   - a nested object or array read through it gets its own, lazily:  only what a program reads pays
 * - The raw object stays the one copy:
 *   - a read tracks that key's tracker;  a write writes the raw object, then tells that key's tracker,
 *     and the key set's when a key comes or goes
 *   - a write stores the raw value, never a proxy (`rawOf()`), so the record holds plain JSON all the way down:
 *     `structuredClone()`, a place and JSON see plain data
 *   - NOTE: a plain object a program builds itself, holding a proxy it read (`[thing.rows[0]]`), holds that proxy
 * - Never wrapped (the opt-out is these rules, no new phrase):
 *   - a frozen object
 *   - a class instance (a Thing, a `List`, a `Date`, a `Map` ...):  only plain objects and arrays
 *   - anything marked raw (`markRaw()`):  a place's row, which is reactive field by field already
 * - A write in place tells its OWNER, the thing and prop holding the root (`onNestedWrite()`):
 *   core's undo, places and `when it changes` hear it there.
 * - Costs about 2.5 times a plain read, on a read through it (the 10,000-row loop, measured in the epic's research).
 * - GENERIC:  no lodash, no Solid, nothing spell-specific, as the rest of this folder.
 */

////////////////
// ## Who may hold it
////////////////

/** Set on a class's prototype whose props' nested JSON is reactive:  see `nestedIsReactiveIn()`. */
export const NESTED_IS_REACTIVE = Symbol("nestedIsReactive")

/**
 * SIDE EFFECT:  the plain objects and arrays `Class`'s props hold, and its sub-classes', are reactive from now on.
 * - Core's `Thing` calls it, so every program's thing, `List`s and apps included, holds reactive JSON.
 */
export function nestedIsReactiveIn(Class: abstract new (...args: any[]) => object): void {
  Object.defineProperty(Class.prototype, NESTED_IS_REACTIVE, { value: true, configurable: true })
}

/** What's marked raw:  never wrapped -- see `markRaw()`. */
const MARKED_RAW = new WeakSet<object>()

/**
 * SIDE EFFECT:  `value` is never made reactive here, however it's held -- returns `value`.
 * - For Spell's own code, as Vue's `markRaw`:  a place's rows, reactive field by field already (`PlaceCache.keep()`).
 * - Only this object, not what's in it, nor others of its class (as Solid's own `markRaw` would).
 */
export function markRaw<T>(value: T): T {
  if (typeof value === "object" && value !== null) MARKED_RAW.add(value)
  return value
}

/** Is `value` plain JSON-shaped data we may wrap:  an unfrozen, unmarked plain object or array? */
function isWrappable(value: object): boolean {
  if (MARKED_RAW.has(value) || Object.isFrozen(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === Array.prototype || proto === null
}

////////////////
// ## Proxies
////////////////

/** Each raw object's handler, once it's been read through one. */
const HANDLERS = new WeakMap<object, NestedHandler>()
/** Each proxy's raw object. */
const RAWS = new WeakMap<object, object>()

/**
 * `value`, read from prop `property` of `target`:  its proxy when `value` is nested JSON a reactive class holds
 * (`nestedIsReactiveIn()`), else `value` as it is.
 * - `getProp()` calls it for every object a prop holds:  a class that isn't reactive pays one lookup.
 * - The same proxy every time, for the same raw object.
 */
export function nestedFor<T>(value: T, target: object, property: string): T {
  if ((target as any)[NESTED_IS_REACTIVE] !== true) return value
  return wrapped(value as object, { target, property, path: [] }) as T
}

/** `raw`'s proxy, made the first time with `owner` -- `raw` itself if it isn't wrappable, or is a proxy already. */
function wrapped(raw: object, owner: NestedOwner): object {
  const handler = HANDLERS.get(raw)
  if (handler) return handler.proxy
  if (RAWS.has(raw) || !isWrappable(raw)) return raw
  return new NestedHandler(raw, owner).proxy
}

/**
 * The raw object behind `value`, when it's one of our proxies -- else `value`.
 * - What a write stores:  `setProp()` unwraps, so a record holds plain data.
 * - Only `value` itself:  what's in a raw object is raw already, every write through a proxy unwrapping it.
 */
export function rawOf<T>(value: T): T {
  if (typeof value !== "object" || value === null) return value
  return (RAWS.get(value) as T | undefined) ?? value
}

/** Is `value` one of our proxies? */
export function isNested(value: unknown): boolean {
  return typeof value === "object" && value !== null && RAWS.has(value)
}

/**
 * The thing and prop holding the nested value `source` tracks, and its path down from the prop:
 * for telling whose a tracker is (`sourcesReadBy()`, a value's origin).
 * - `undefined` for any other tracker.
 */
export function nestedFieldOf(source: unknown): NestedField | undefined {
  return source instanceof NestedTracker ? source.field : undefined
}

/** Who holds a nested value:  the thing, its prop, and the keys down from the prop's value to it. */
export type NestedOwner = {
  /** The thing whose prop holds the root. */
  target: object
  /** That prop. */
  property: string
  /** The keys from the prop's value down to this object:  `[]` for the root, `["3"]` for `rows[3]`. */
  path: readonly string[]
}

/** A nested field:  its owner, and the path down to the field itself (`["3", "done"]`). */
export type NestedField = NestedOwner

/** What a value reads as to a Solid reader mid-action when a held run added its key:  unset. */
const UNSET_BEFORE = Symbol("unsetBefore")

/** A nested key's tracker:  it knows whose it is (`nestedFieldOf()`). */
class NestedTracker extends Tracker {
  constructor(
    /** The handler of the object holding the key. */
    private readonly handler: NestedHandler,
    /** The key. */
    private readonly key: string
  ) {
    super()
  }

  /** Whose it is:  the owner, and the path down to its key. */
  get field(): NestedField {
    const { target, property, path } = this.handler.owner
    return { target, property, path: [...path, this.key] }
  }
}

/****************
 * ### `NestedHandler`
 * The proxy over ONE raw object, and its trackers:  a tracker per key someone read, and one for its key set.
 * - Made the first time the object is read through a reactive prop (`nestedFor()`), kept by the raw object.
 * - Its owner is the first thing and prop it was read through:  the same object held twice tells the first.
 ****************/
class NestedHandler implements ProxyHandler<object> {
  /** The proxy everyone reads. */
  readonly proxy: object
  /** A tracker per key someone read, made on the first tracked read. */
  private trackers: Map<string, NestedTracker> | null = null
  /** The key set's tracker, for `Object.keys()`, `for ... in`, `in` and an array's length. */
  private keysTracker: Tracker | null = null

  constructor(
    private readonly raw: object,
    /** Who holds it. */
    readonly owner: NestedOwner
  ) {
    this.proxy = new Proxy(raw, this)
    HANDLERS.set(raw, this)
    RAWS.set(this.proxy, raw)
  }

  ////////////////
  // ## Reads
  ////////////////

  get(raw: any, key: string | symbol, receiver: unknown): unknown {
    // symbols, and what an object inherits (an array's `push`, `__proto__`):  not JSON, so never followed
    if (typeof key === "symbol") return Reflect.get(raw, key, receiver)
    const value = raw[key]
    if (typeof value === "function" || key === "__proto__") return value
    if (isTracking()) {
      const tracker = this.trackerFor(key)
      tracker.track()
      if (trackersContext.before !== null) {
        const before = heldBefore(raw, key, tracker)
        if (before === UNSET_BEFORE) return undefined
        if (before !== NOT_HELD) return this.child(before, key)
      }
    }
    return this.child(value, key)
  }

  has(raw: object, key: string | symbol): boolean {
    if (typeof key !== "symbol" && isTracking()) this.trackerFor(key).track()
    return Reflect.has(raw, key)
  }

  ownKeys(raw: object): ArrayLike<string | symbol> {
    if (isTracking()) (this.keysTracker ??= new Tracker()).track()
    return Reflect.ownKeys(raw)
  }

  /** Asked for each key by `Object.keys()`:  whether it's there is the key set's, its value is read with `get()`. */
  getOwnPropertyDescriptor(raw: object, key: string | symbol): PropertyDescriptor | undefined {
    if (isTracking()) (this.keysTracker ??= new Tracker()).track()
    return Reflect.getOwnPropertyDescriptor(raw, key)
  }

  ////////////////
  // ## Writes
  ////////////////

  set(raw: any, key: string | symbol, _value: unknown): boolean {
    if (typeof key === "symbol") return Reflect.set(raw, key, _value)
    const value = rawOf(_value)
    const had = Object.hasOwn(raw, key)
    const was = raw[key]
    if (had && was === value) return true
    const tracker = this.trackers?.get(key)
    // a drawing's second change to it is skipped BEFORE anyone hears of it, as a prop's is
    if (tracker && refusesWrite(tracker, key)) return true
    const isArray = Array.isArray(raw)
    const lengthWas = isArray ? (raw as unknown[]).length : 0
    const dropped = isArray && key === "length" ? droppedBy(raw, value as number) : null
    raw[key] = value
    // the owner hears once it's written, so a handler reading it reads the new value
    this.note(key, had, was, value)
    tracker?.changed()
    if (!had) this.keysTracker?.changed()
    if (dropped) this.dropped(dropped)
    if (isArray && key !== "length" && (raw as unknown[]).length !== lengthWas) {
      // the array grew by itself:  its length is a change of its own, for undo and whoever read it
      this.note("length", true, lengthWas, (raw as unknown[]).length)
      this.trackers?.get("length")?.changed()
    }
    return true
  }

  deleteProperty(raw: any, key: string | symbol): boolean {
    if (typeof key === "symbol" || !Object.hasOwn(raw, key)) return Reflect.deleteProperty(raw, key)
    const tracker = this.trackers?.get(key)
    if (tracker && refusesWrite(tracker, key)) return true
    const was = raw[key]
    delete raw[key]
    this.note(key, true, was, NESTED_UNSET)
    tracker?.changed()
    this.keysTracker?.changed()
    return true
  }

  ////////////////
  // ## Helpers
  ////////////////

  /** `value`, held under `key`:  its own proxy when it's nested JSON, owned by our owner, a key further down. */
  private child(value: unknown, key: string): unknown {
    if (typeof value !== "object" || value === null) return value
    // read before:  its proxy, with no owner made for it
    const handler = HANDLERS.get(value)
    if (handler) return handler.proxy
    const { target, property, path } = this.owner
    return wrapped(value, { target, property, path: [...path, key] })
  }

  /** `key`'s tracker, made if need be. */
  private trackerFor(key: string): NestedTracker {
    const trackers = (this.trackers ??= new Map())
    let tracker = trackers.get(key)
    if (!tracker) trackers.set(key, (tracker = new NestedTracker(this, key)))
    return tracker
  }

  /**
   * An array's length went down, dropping `items` (`droppedBy()`):  each is a delete of its own,
   * for undo and whoever read it -- setting `length` deletes them with no trap.
   */
  private dropped(items: Array<[key: string, was: unknown]>): void {
    for (const [key, was] of items) {
      this.note(key, true, was, NESTED_UNSET)
      this.trackers?.get(key)?.changed()
    }
    if (items.length) this.keysTracker?.changed()
  }

  /** SIDE EFFECT:  `key` changed from `was` (`had` it) to `value`:  held runs and the owner hear of it. */
  private note(key: string, had: boolean, was: unknown, value: unknown): void {
    if (trackersContext.heldTurns) noteHeldWrite(this.raw, key, had ? was : UNSET_BEFORE)
    if (!nestedWriteListener) return
    const { target, property, path } = this.owner
    nestedWriteListener({
      target,
      property,
      path: [...path, key],
      holder: this.raw,
      key,
      was: had ? was : NESTED_UNSET,
      value,
      put: (put) => {
        if (put === NESTED_UNSET) delete (this.proxy as Record<string, unknown>)[key]
        else (this.proxy as Record<string, unknown>)[key] = put
      }
    })
  }
}

/** The items of `raw` that setting its length to `length` drops, last first:  each one's key and value. */
function droppedBy(raw: unknown[], length: number): Array<[key: string, was: unknown]> {
  const items: Array<[key: string, was: unknown]> = []
  for (let index = raw.length - 1; index >= length; index--) {
    if (Object.hasOwn(raw, index)) items.push([String(index), raw[index]])
  }
  return items
}

////////////////
// ## Telling the owner
////////////////

/** What a nested key reads as when it isn't there:  a write's `was` when it's new, its `value` when it's deleted. */
export const NESTED_UNSET: unique symbol = Symbol("unset")

/** A write in place to nested JSON a thing holds:  what `onNestedWrite()`'s listener hears. */
export type NestedWrite = NestedField & {
  /** The raw object written, which holds `key`. */
  holder: object
  /** The key written in it. */
  key: string
  /** Its value before:  `NESTED_UNSET` when it's new. */
  was: unknown
  /** Its value now:  `NESTED_UNSET` when it's deleted. */
  value: unknown
  /** Set it back to `value`, as undo does, through the proxy:  so whoever reads it hears. `NESTED_UNSET` deletes it. */
  put(value: unknown): void
}

/** Who hears a nested write:  see `onNestedWrite()`. */
let nestedWriteListener: ((write: NestedWrite) => void) | undefined

/**
 * Hear every write in place to nested JSON a thing holds, just after it's written:
 * core's (`noteNestedSetting()`), for undo, places and `when it changes`.
 * - ONE listener per copy of this module:  each runtime copy's core hears its own proxies.
 * - Written by its proxy:  a `List`'s items or a Thing's prop set whole go to `setProp()`, as before.
 */
export function onNestedWrite(listener: ((write: NestedWrite) => void) | undefined): void {
  nestedWriteListener = listener
}
