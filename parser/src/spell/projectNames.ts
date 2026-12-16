/**
 * A project's name for people, from its folder's:  `SpellLocation.titleFor()`'s, and `kebab()`'s.
 * - Imports nothing:  the editor's servers load it in plain node, for a project's startup screen and its tab's title
 *   (the app's `startupScreen.ts`), with no parser.
 */

/**
 * `name` as a project's name:  lower case, words split by `-`, `[a-z0-9]` alone.
 * - `"Drawable Solitaire"` => `drawable-solitaire`,  `"myApp"` => `my-app`
 * - `""` if nothing's left
 */
export function kebabName(name: string): string {
  return name
    .replace(/([\p{Ll}\d])(\p{Lu})/gu, "$1-$2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

/** A project's `name` for people:  `drawable-solitaire` => `Drawable Solitaire`;  any other name as it is. */
export function projectTitleFor(name: string): string {
  if (name !== kebabName(name)) return name
  return name.replace(
    /(^|-)([a-z0-9])/g,
    (_all, dash: string, letter: string) => `${dash ? " " : ""}${letter.toUpperCase()}`
  )
}
