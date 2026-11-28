/**
 * Spell state -> Solid:  every Solid computation (JSX expression, memo, effect compute) follows the trackers it reads
 * -- spell Things, the editor, `SP.*`.  Import for its SIDE EFFECT, before rendering anything that reads spell state.
 * - Hands the page's Solid to the trackers (`useSolid()`):  each tracker then keeps a Solid signal of its own,
 *   which Solid follows natively.
 *   - And its `action()`:  a person's action in a program runs inside it, so the screen shows what the action changes
 *     together, when it ends (`Steps.held()`, epic `solid-2-final` P27).
 * - HERE, in the host, not in `spell/util` / `spell/parser/core`:  they never import Solid, so `spell-runtime.js` holds
 *   none (`element.build.test.ts`).  Each host imports this:  the editor app, the VS Code runner, `<spell-viewer>`,
 *   `<spell-editor>` -- and `memoOf()`.
 * - ONCE per page, however many hosts:  kept in the page's shared trackers context,
 *   which every `spell-runtime.js` copy shares too -- so their trackers use this one Solid.
 * - SIDE EFFECT:  `core.flush()` / `flushTrackers()` now also flush this Solid.
 * - And its Performance panel tracks (`enablePerformanceTracks()`):  Spell's own, places and actions
 *   (`PerfTracks`), turn them on with their first span, in a dev build (epic `solid-2-final` P41).
 */

import { action, createOptimistic, createSignal, flush, getObserver } from "solid-js"
import { enablePerformanceTracks } from "@solidjs/web/performance-tracks"

import { useSolid } from "spell/util"
import { PerfTracks } from "spell/util/PerfTracks"

// oxlint-disable-next-line react-hooks/rules-of-hooks -- the trackers' `useSolid()` is no React hook
useSolid({ createSignal, getObserver, flush, action, createOptimistic })
PerfTracks.takeSolidTracks(enablePerformanceTracks)
