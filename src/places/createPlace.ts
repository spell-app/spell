import { createMemo, createSignal, flush, getObserver, onCleanup, type Accessor, type SourceAccessor } from "solid-js"

import { useSolid, type SolidForTrackers } from "spell/util/reactive"

import type { PlaceResult, PlaceResultProps } from "./PlaceResult"
import type { Places } from "./Places"
import type { PlaceRow } from "./places.types"

/**
 * A place's list, read as a Solid async value, for any Solid app:  `<Loading>`, `isPending()` and `refresh()` work on
 * it as on any async memo, over any place (a web server, a sheet, an atmosphere account ...).
 * - NEVER imported by `spell/places`' other files, nor by the parser's core:  a compiled program reads places through
 *   its own `SavedRead`, which keeps its rows as ids in a Solid store (epic `data` J314).
 * - Taken by file, `spell/places/createPlace`, in NO barrel:  the rest of the folder knows nothing of Solid, so a page
 *   that reads a place without Solid never loads it.
 * - It reads through the one read path:  `Places.read()`, so readers of one list share one request (`PlaceReads`),
 *   its pages come from the one pager (`pagesOf()`, through `PlaceQuery`), each row is the cache's ONE row for its id
 *   (`PlaceCache`), what's pending sits on top, and sign-in and healing work as in Spell.
 * - Its value is the rows themselves, the cache's own, held in a memo, NEVER in a Solid store:
 *   a store would proxy them, and `===` would break (epic `data` J314:  things looked up by id, never proxied).
 *   Each row's fields are reactive already, so a JSX read of `row.title` follows a change to that field alone.
 * - `ask`:  what to read, as an accessor;  a change reads that instead, and the last reader of the old one leaving
 *   aborts it.
 * - The first load:  pending until the place answers, so `<Loading>` shows its fallback;  a failure throws to `<Errored>`.
 * - `refresh(rows)`:  asks the place again (`PlaceResult.reload()`), the old rows showing meanwhile.
 *   - Quiet, as Solid's refresh is:  `affects(rows)` before it, and `isPending(() => rows())` is true until it answers.
 *   - A refresh that fails keeps the rows, as in Spell:  `rows.result().status` is `"couldn't update"`, and its
 *     `loadError` says why.
 * - Other rows put on its read show at once, with no request of its own:  another place put behind the name
 *   (`Places.useInstead()`), a heal.
 * - Leaves its read when its owner is disposed:  call it in a component, or another owner.
 * - Hands the trackers this Solid (`useSolid()`), so rows read in plain Solid code follow their fields.
 */
export function createPlace(places: Places, ask: Accessor<PlaceResultProps>): PlaceValue {
  const result = createMemo(() => {
    const reader = places.read(ask())
    onCleanup(() => reader.leave())
    return reader
  })
  /** The last reader asked, and the rows it had then:  how a re-run says what woke it. */
  let asked: { reader: PlaceResult; rows: PlaceRow[] | undefined } | undefined
  const rows = createMemo((): PlaceRow[] | Promise<PlaceRow[]> => {
    const reader = result()
    const now = reader.contents
    const before = asked?.reader === reader ? asked : undefined
    asked = { reader, rows: now }
    // Other rows arrived (its answer, a heal, a swap):  show them
    if (before && now !== undefined && now !== before.rows) return now
    // Asked again with nothing new:  that's `refresh()`.
    // A microtask later, out of this run:  inside it, the reload's own writes woke the memo again (measured), and it asked twice
    if (before) return Promise.resolve().then(() => reloaded(reader))
    return reader.load().then((loaded) => loaded ?? [])
  })
  return Object.assign(rows, { result }) as PlaceValue
}

/** A place's list as a Solid async value:  its rows, and the read behind them. */
export type PlaceValue = SourceAccessor<PlaceRow[]> & {
  /** The read behind the rows:  its `status`, `loadError`, `total`, `notes` ...;  reactive. */
  result: Accessor<PlaceResult>
}

/** `reader` asked again;  a failure keeps the rows it had, and says so on the reader. */
async function reloaded(reader: PlaceResult): Promise<PlaceRow[]> {
  try {
    return (await reader.reload()) ?? []
  } catch (error) {
    if (reader.contents !== undefined) return reader.contents
    throw error
  }
}

// oxlint-disable-next-line react-hooks/rules-of-hooks -- the trackers' `useSolid()` is no React hook
useSolid({ createSignal, getObserver, flush } as unknown as SolidForTrackers)
