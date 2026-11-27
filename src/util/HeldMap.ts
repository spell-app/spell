/****************
 * ### `HeldMap`
 * A `Map` that can let go of a value:  held weakly from then on, and found again while something else still holds it.
 * - `letGo(key)`:  the map stops holding the value.
 *   - Nothing else holds it:  the garbage collector takes it, and `get()` finds nothing.
 *   - Something does (a page's variable, an element drawn):  `get()` still finds the SAME value, and holds it again.
 * - So letting go never makes a second value for one key:  what a person still sees stays the one.
 * - Only objects are let go:  anything else is simply deleted.
 * - Iterating, `size` and `has()`'s fast path see only what's held;  `has()` counts a value still alive too.
 * - Generic:  the places' cache of rows and the core's things read from places use it (epic `data` P59).
 ****************/
export class HeldMap<K, V> extends Map<K, V> {
  /** What was let go and may still be alive, by key. */
  private readonly loose = new Map<K, WeakRef<V & object>>()
  /** Drops a loose key once its value is gone. */
  private readonly gone = new FinalizationRegistry<K>((key) => {
    const ref = this.loose.get(key)
    if (ref && ref.deref() === undefined) this.loose.delete(key)
  })

  /** The value for `key`:  held, or let go and still alive, which is then held again. */
  override get(key: K): V | undefined {
    const held = super.get(key)
    if (held !== undefined) return held
    const alive = this.loose.get(key)?.deref()
    if (alive === undefined) return undefined
    this.loose.delete(key)
    super.set(key, alive)
    return alive
  }

  /** Is there a value for `key`, held or still alive? */
  override has(key: K): boolean {
    return super.has(key) || this.loose.get(key)?.deref() !== undefined
  }

  /** Hold `value` under `key`, in place of anything let go there. */
  override set(key: K, value: V): this {
    this.loose?.delete(key)
    return super.set(key, value)
  }

  /** Forget `key` altogether:  held or let go. */
  override delete(key: K): boolean {
    const wasLoose = this.loose?.delete(key) ?? false
    return super.delete(key) || wasLoose
  }

  /** Forget everything, held or let go. */
  override clear(): void {
    this.loose?.clear()
    super.clear()
  }

  /** Stop holding `key`'s value:  see the class.  Returns whether it held one. */
  letGo(key: K): boolean {
    const value = super.get(key)
    if (value === undefined) return false
    super.delete(key)
    if (typeof value !== "object" || value === null) return true
    this.loose.set(key, new WeakRef(value as V & object))
    this.gone.register(value as V & object, key)
    return true
  }

  /** Is `key`'s value held now, not only let go? */
  isHeld(key: K): boolean {
    return super.has(key)
  }
}
