/**
 * Barrel for `spell/util/reactive`:  the reactive engine every reactive class shares.
 * - Flattened into `spell/util` by `../index.ts`.
 * - Trackers (`trackers.ts`, `Tracker`, `Derived`, `Reaction`):  who read what, and telling them when it changed;
 *   `useSolid()`, which the HOST calls with its Solid, `observe()` for plain code, and the guard (`guardedDrawing()`).
 * - The records (`extend.ts`):  each object's props and state, read and written synchronously:
 *   `getProp()` / `setProp()`, `getState()` / `setState()`, `derive()`.
 * - `Schema`:  each class's declared prop types.
 * - `PropRules`:  their rules, what a value must be beyond its type.
 * - The decorators (`decorators.ts`):  `@prop`, `@state`, `@derived`.
 * - `Nested`:  nested JSON a program's thing holds, read through a proxy on trackers;  `markRaw()` keeps a value plain.
 * - GENERIC:  no lodash, no Solid, nothing spell-specific.
 *   - So any package may import it, Spell UI included:
 *     file by file, as `ui`'s `src/util/index.ts` imports util's other generic files.
 *   - Spell's own layer on top (`Observable`, `@thing`) is in `spell/util/spell`.
 * - NOTE: its files import each other as peers, never through `spell/util`, which re-exports this folder:  a cycle.
 */

export * from "./trackers"
export * from "./Tracker"
export * from "./Derived"
export * from "./Reaction"
export * from "./Schema"
export * from "./PropRules"
export * from "./extend"
export * from "./decorators"
export * from "./Steps"
export * from "./Nested"
