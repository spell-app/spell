// Import directly:  the `spell/ui/core` barrel would bring Spell UI's element core into this small chunk
import { load } from "spell/ui/runtime/load"

/**
 * The editor's own icons, built into its bundle:  one file of SVGs instead of a request per icon
 * (epic `solid-2-final` J48;  opening Solitaire fetched 150 one by one, 50 KB brotli).
 * - Each entry:  an icon's names, then its SVG text.
 * - The editor's build fills this in (`appIconsInBuild()`, the app's `vite.config.ts`), from what its code names
 *   (`AppIcons`, in the app's tools);  every other build and the tests leave it empty, and fetch as before.
 * - A name it doesn't have still draws:  the icon packs fetch it.
 */
export const APP_ICONS: readonly (readonly [names: readonly string[], svg: string])[] = /* app icons */ []

/**
 * SIDE EFFECT:  register `APP_ICONS` with Spell UI as its runtime starts, before any element asks for an icon.
 * - `loadUI()` imports this chunk before Spell UI's elements, and it's much smaller:
 *   so its `load()` is the first, and its registering runs before any element's own wait for the runtime ends.
 * - Should Spell UI's elements win the race, those first icons are fetched, as before:  nothing breaks.
 */
if (APP_ICONS.length) {
  void load()
    .then((ui) => {
      for (const [names, svg] of APP_ICONS) for (const name of names) ui.icons.register(name, svg)
    })
    .catch((error: unknown) => console.error("the editor's icons:  couldn't register them", error))
}
