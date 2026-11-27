import { currentPlatform } from "spell/util/platform"

/**
 * How much of what places read a page holds, and for how long (epic `data` P59, "How Long It's Held").
 * - `deviceLimits()`:  the ONE place that works it out for the device the page is on.
 * - `HoldTimers`:  what's let go once nothing has used it for a while, on ONE timer per place.
 * - Imports only `spell/util/platform`:  the parser's core reaches it through the places folder it loads (`HoldTimers`),
 *   and the places' own reads (`PlaceReads`) use it.
 */

/** How long a place holds what it read after nothing uses it, on a device with room:  5 minutes (TanStack Query's `gcTime`). */
export const HOLD_AFTER_UNUSED = 5 * 60_000

/** How many rows' data one read of a list keeps, as pages, on a device with room:  the far-off pages are read again. */
export const MOST_ROWS_KEPT = 2000

/** How many different things' told changes wait for the next frame:  past it, they're dropped, and the list is read again. */
export const MOST_CHANGES_WAITING = 1000

/** What a page holds on this device:  `deviceLimits()`. */
export type DeviceLimits = {
  /** How many rows' data one read of a list keeps:  `MOST_ROWS_KEPT` on a device with room. */
  mostRowsKept: number
  /** How long, in ms, what a place read is held once nothing uses it:  `HOLD_AFTER_UNUSED` on a device with room. */
  holdAfterUnused: number
}

/** What a device of each size holds, from the smallest up:  the first whose `memory` (GB) it has at most. */
const LIMITS_BY_MEMORY: readonly (DeviceLimits & { memory: number })[] = [
  { memory: 2, mostRowsKept: 500, holdAfterUnused: 2 * 60_000 },
  { memory: 4, mostRowsKept: 1000, holdAfterUnused: 3 * 60_000 },
  { memory: Infinity, mostRowsKept: MOST_ROWS_KEPT, holdAfterUnused: HOLD_AFTER_UNUSED }
]

/**
 * What this device holds, by how much memory it has.
 * - Where the browser says (`navigator.deviceMemory`, Chrome and Edge):  2 GB or less, about 500 rows a list and 2 minutes;
 *   4 GB, 1,000 and 3 minutes;  8 GB or more, `MOST_ROWS_KEPT` and `HOLD_AFTER_UNUSED`.
 * - Where it doesn't (Safari, Firefox):  a phone (`currentPlatform()`) is taken to be the smallest;  anything else, the largest.
 * - With no page (node, a server):  the largest.
 * - A program's own line wins over the hold:  `hold what it read for 10 minutes after nothing uses it`.
 * - NEVER throws.
 */
export function deviceLimits(): DeviceLimits {
  const memory = (globalThis.navigator as { deviceMemory?: number } | undefined)?.deviceMemory
  let isPhone = false
  try {
    isPhone = memory === undefined && typeof matchMedia === "function" && currentPlatform() === "phone"
  } catch (ignored) {
    // no page to ask:  the largest
  }
  const gigabytes = memory ?? (isPhone ? 0 : Infinity)
  const { mostRowsKept, holdAfterUnused } = LIMITS_BY_MEMORY.find((each) => gigabytes <= each.memory)!
  return { mostRowsKept, holdAfterUnused }
}

/****************
 * ### `HoldTimers`
 * What's let go once nothing has used it for a while:  each item held until its time, on ONE timer per place, never one per item.
 * - `hold()` starts an item's time;  `use()` ends it, as something reads it again.
 * - At an item's time it's handed to `expire()`, once;  then it's forgotten here.
 * - The timer never keeps node running (`unref()`).
 * - What it holds is the caller's:  a read of the program's (`SavedRead`, in the parser's core), a released read (`PlaceReads`).
 ****************/
export class HoldTimers<Item> {
  /** Each place's items, each with the time it goes. */
  private readonly byPlace = new Map<string, PlaceHold<Item>>()

  constructor(private readonly expire: (item: Item) => void) {}

  /** `item` of `placeName` goes `ms` from now, unless it's used before then. */
  hold(placeName: string, item: Item, ms: number): void {
    let held = this.byPlace.get(placeName)
    if (!held) this.byPlace.set(placeName, (held = { items: new Map() }))
    const at = Date.now() + ms
    held.items.set(item, at)
    if (held.at === undefined || at < held.at) this.wake(placeName, held, at)
  }

  /** `item` of `placeName` is used again:  it stays.  Returns whether it was waiting to go. */
  use(placeName: string, item: Item): boolean {
    return this.byPlace.get(placeName)?.items.delete(item) ?? false
  }

  /** Is `item` of `placeName` waiting to go? */
  isHolding(placeName: string, item: Item): boolean {
    return !!this.byPlace.get(placeName)?.items.has(item)
  }

  /** Stop every timer, forgetting what was held:  nothing expires. */
  stop(): void {
    for (const held of this.byPlace.values()) clearTimeout(held.timer)
    this.byPlace.clear()
  }

  /** `placeName`'s timer goes off `at`, in place of any it had. */
  private wake(placeName: string, held: PlaceHold<Item>, at: number): void {
    clearTimeout(held.timer)
    held.at = at
    held.timer = setTimeout(() => this.due(placeName), Math.max(0, at - Date.now()))
    ;(held.timer as { unref?: () => void }).unref?.()
  }

  /** `placeName`'s timer went off:  what's due goes, and the timer waits for the next.  NEVER throws. */
  private due(placeName: string): void {
    const held = this.byPlace.get(placeName)
    if (!held) return
    held.at = undefined
    held.timer = undefined
    const now = Date.now()
    let next = Infinity
    for (const [item, at] of [...held.items]) {
      if (at > now) {
        next = Math.min(next, at)
        continue
      }
      held.items.delete(item)
      try {
        this.expire(item)
      } catch (ignored) {
        console.error("HoldTimers:  letting go of what nothing used failed", ignored)
      }
    }
    if (next !== Infinity) this.wake(placeName, held, next)
    else if (!held.items.size) this.byPlace.delete(placeName)
  }
}

/** One place's held items, and its one timer. */
type PlaceHold<Item> = {
  /** Each item, with the time it goes. */
  items: Map<Item, number>
  /** When its timer goes off, while one's set. */
  at?: number | undefined
  /** Its timer. */
  timer?: ReturnType<typeof setTimeout> | undefined
}
