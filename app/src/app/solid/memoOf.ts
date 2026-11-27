import { createMemo, getOwner, type Accessor } from "solid-js"

import { guardedDrawing } from "spell/util"
import { E } from "spell/element"

import "./trackersOnSolid"

/**
 * A Solid accessor over a read of spell state:
 * `read()` re-runs when a tracker it read changes, and Solid code reading the accessor re-runs after.
 * - Spell state is trackers (`spell/util`'s `trackers.ts`):  spell Things, `SP.*`, the editor.
 *   - Each tracker keeps a Solid signal of its own (`./trackersOnSolid` hands the trackers the page's Solid),
 *     so a plain read in JSX (`{editor.notice}`) is reactive too.
 *   - `memoOf()` adds a memo:  `read()` runs once per change, however many places read the accessor,
 *     and Solid code can hold the accessor.
 * - Re-reads on Solid's schedule (a microtask, or `flush()`):
 *   NEVER in the middle of a program's own writes, and ten writes cost one read.
 *   - So it's safe for reads that run a PROGRAM's code, e.g. a Thing's computed property
 *     (what `{ deferred: true }` used to ask for).
 * - NEVER re-reads for a change `read()` makes itself (`guardedDrawing()`):
 *   a computed property that builds a new pile on every read would re-read forever.
 * - Every re-read notifies (`equals: false`):  the value may be the same object with something else changed.
 *   Read narrowly (`() => editor.project?.title`, not `() => editor`).
 * - The value is Solid's, so STAGED:
 *   right after a write, the accessor still has the old value until the microtask or `flush()` (`core.flush()`).
 *   A plain `editor.x` read is never stale.
 * - Boxed, so `read()` may return a function or a Promise as a VALUE:  Solid would call / await them.
 * - Owned by the calling owner (component, root), and disposed with it.
 *   - With no owner, it gets a Solid root of its own (`E.Reactive.ownRoot()`), which lives until `dispose()`:
 *     call it.
 */
export function memoOf<T>(read: () => T): MemoAccessor<T> {
  if (getOwner()) return Object.assign(boxedMemo(read), { dispose: () => {} })
  return E.Reactive.ownRoot((dispose) => Object.assign(boxedMemo(read), { dispose }))
}

/** What `memoOf()` returns:  the accessor, plus `dispose()` to stop tracking early (or with no owner). */
export type MemoAccessor<T> = Accessor<T> & {
  /** Stop re-reading;  the accessor keeps its last value.  A no-op for one an owner disposes. */
  dispose(): void
}

/** A memo of `read()`, boxed -- see `memoOf()`. */
function boxedMemo<T>(read: () => T): Accessor<T> {
  const box = createMemo(
    guardedDrawing(() => ({ value: read() })),
    { equals: false }
  )
  return () => box().value
}
