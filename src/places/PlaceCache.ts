import { HeldMap } from "spell/util/HeldMap"
import { Tracker, isTracking, markRaw } from "spell/util/reactive"

import type { PlaceRow } from "./places.types"

/****************
 * ### `PlaceCache`
 * Every row we hold, by its type and its id:  ONE row per id, handed to everyone who asks.
 * - So two parts showing one recipe show one thing, and a change appears in both.
 * - A row's fields are reactive (trackers):  what read one re-runs when it really changes, a field it didn't have yet too.
 *   - So a row is marked raw (`markRaw()`):  a thing holding it never reads it through a nested proxy too.
 * - A row is the plain data the place sent, until something reads it while it's followed (epic `data` P59, I155):
 *   - each row is a `Proxy` over that data, class-less as the Solid rules allow, so `===`, spreading and JSON are the data's
 *   - a field gets its tracker only when a computation first reads it:  a row nobody draws costs about its data
 *   - measured in node, a row of 8 fields:  6.8 KB in the cache as a getter and a record each;  now 0.2 KB, about its data,
 *     and reading every field of 20,000 rows 3 ms, was 62
 * - Keyed by type, then id, never by text (`refText()`):
 *   a place's own ids may hold what a saved reference can't, e.g. an email address's `@`.
 * - `letGo()`:  a row nothing reads any more is held weakly, so it leaves memory unless something still holds it,
 *   which then keeps the same row (`HeldMap`).
 * - Knows nothing of places, Things or how a row got here.
 ****************/
export class PlaceCache {
  /** Each type's rows, by id. */
  private rows = new Map<string, HeldMap<string, PlaceRow>>()

  /**
   * The ONE row for `type` and `id`, with `fields` written into it:  made the first time.
   * - Fields not named stay as they were:  a read that selected only some takes nothing from the row.
   */
  keep(type: string, id: string, fields: PlaceRow): PlaceRow {
    let rowsOfType = this.rows.get(type)
    if (!rowsOfType) this.rows.set(type, (rowsOfType = new HeldMap()))
    const row = rowsOfType.get(id)
    if (!row) {
      const made = reactiveRow({ ...fields })
      rowsOfType.set(id, made)
      return made
    }
    for (const [field, value] of Object.entries(fields)) row[field] = value
    return row
  }

  /** The row for `type` and `id`, if we hold it, or something else still does. */
  rowFor(type: string, id: string): PlaceRow | undefined {
    return this.rows.get(type)?.get(id)
  }

  /**
   * Stop holding the row for `type` and `id`:  the next `keep()` makes a new one.
   * - Whoever still holds the old row keeps it, and no longer hears of changes.
   */
  forget(type: string, id: string): void {
    this.rows.get(type)?.delete(id)
  }

  /**
   * Nothing reads the row for `type` and `id` now:  it's held weakly, see the class.
   * - Unlike `forget()`, whoever still holds it keeps hearing of changes, and the next `keep()` finds it.
   */
  letGo(type: string, id: string): void {
    this.rows.get(type)?.letGo(id)
  }

  /** How many rows of `type` are held now, not counting those let go:  for tests and measuring. */
  heldCount(type: string): number {
    return this.rows.get(type)?.size ?? 0
  }

  /** The trackers of `row`'s fields that something has read:  whose a tracker is (`Places.originOf()`). */
  static trackersOf(row: object): Tracker[] {
    return [...(ROW_TRACKERS.get(DATA_OF.get(row) ?? (row as PlaceRow))?.values() ?? [])]
  }
}

/** Each row's data:  the object behind its proxy. */
const DATA_OF = new WeakMap<object, PlaceRow>()

/** Each row's trackers, by field:  only those a computation read. */
const ROW_TRACKERS = new WeakMap<PlaceRow, Map<string, Tracker>>()

/** What every row's proxy does:  a tracked read makes the field's tracker;  a real change tells it. */
const ROW_HANDLER: ProxyHandler<PlaceRow> = {
  get(data, field, receiver) {
    if (typeof field === "string" && isTracking()) trackerOf(data, field).track()
    return Reflect.get(data, field, receiver) as unknown
  },
  set(data, field, value: unknown) {
    if (typeof field !== "string") return Reflect.set(data, field, value)
    if (field in data && data[field] === value) return true
    data[field] = value
    ROW_TRACKERS.get(data)?.get(field)?.changed()
    return true
  },
  deleteProperty(data, field) {
    if (typeof field !== "string" || !(field in data)) return Reflect.deleteProperty(data, field)
    delete data[field]
    ROW_TRACKERS.get(data)?.get(field)?.changed()
    return true
  }
}

/** A row over `data`:  see the class. */
function reactiveRow(data: PlaceRow): PlaceRow {
  // reactive field by field already:  never a nested proxy over it too, held in a thing's prop
  const row = markRaw(new Proxy(data, ROW_HANDLER))
  markRaw(data)
  DATA_OF.set(row, data)
  return row
}

/** `field`'s tracker on `data`, made the first time. */
function trackerOf(data: PlaceRow, field: string): Tracker {
  let trackers = ROW_TRACKERS.get(data)
  if (!trackers) ROW_TRACKERS.set(data, (trackers = new Map()))
  let tracker = trackers.get(field)
  if (!tracker) trackers.set(field, (tracker = new Tracker()))
  return tracker
}
