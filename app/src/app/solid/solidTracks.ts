/**
 * Solid's Performance panel tracks, for Spell's own (`PerfTracks`, epic `solid-2-final` P41):  the first place read
 * or action painted in a dev build turns Solid's tracks on too, so its `Async` and `Effects` sit beside them.
 * - Import for its SIDE EFFECT, in a page's entry:  the editor's (`index.tsx`) and the run page's.
 * - NOT in `trackersOnSolid.ts`:  the element builds share one Solid (`spell-solid.js`), which has no tracks to share.
 * - A no-op in a production build:  Solid's own adapter is one there.
 */
import { enablePerformanceTracks } from "@solidjs/web/performance-tracks"

import { PerfTracks } from "spell/util/PerfTracks"

PerfTracks.takeSolidTracks(enablePerformanceTracks)
