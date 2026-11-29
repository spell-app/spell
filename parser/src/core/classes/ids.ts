/**
 * Every spell thing's `id`, built in:  what a thing is saved and referred to by (epic `people-and-orgs`, Q9).
 * - `Thing` and `List` each declare it, the same way:  `static { this.declareProp("id", ID_PROP) }`.
 * - A program never declares it:  it's there on every thing, and on every list.
 * - Imports only `spell/util` and lodash:  `Thing.ts` and `List.ts` both import it.
 */
import { kebabCase } from "lodash-es"

import { peekProp, type PropInfo } from "spell/util"

/** Characters a made-up id's random part is written in:  base 36, lower case. */
const ID_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz"

/** How many random characters a made-up id ends with:  36^8, about 2.8 million million. */
const ID_LENGTH = 8

/**
 * A new id for `thing`:  its kind, then 8 random base-36 characters, e.g. `dated-event-k3x9q2mf`.
 * - Its kind is its class's name in lower kebab case:  `DatedEvent` => `dated-event`.
 * - Random from `crypto.getRandomValues()`, NEVER the core's seeded random (`ParkMiller`) or `Math.random()`:
 *   ids get saved, so they must differ from run to run, even when a seeded run repeats everything else.
 */
export function newThingId(thing: object): string {
  const kind = kebabCase(thing.constructor.name) || "thing"
  return `${kind}-${randomBase36(ID_LENGTH)}`
}

/** The id `ID_PROP` made up for each thing:  if its id is a different one now, it was chosen (`hasChosenId()`). */
const madeIds = new WeakMap<object, string>()

/**
 * How `Thing` and `List` declare their `id`:  text, made on first read (`newThingId()`), then kept.
 * - Made only when read:  a thing whose id nobody reads has none, so its JSON has none either.
 * - Settable, e.g. `new Person({ id: "owen" })` or `person.id = "owen"`:  a set id wins.
 */
export const ID_PROP: PropInfo = {
  type: "text",
  init(this: object) {
    const id = newThingId(this)
    madeIds.set(this, id)
    return id
  }
}

/**
 * How `App` declares its `id`:  its own name, lower kebab case, e.g. `solitaire` for `solitaire is an app`
 * (Spanish `solitario`), rather than a made-up one (language T147).
 * - A program has one app, so its name is enough to tell it apart:  the same id every run.
 * - So it counts as chosen (`hasChosenId()`):  `Solitaire#solitaire` finds it.
 * - Still made only when read, and settable:  a set id, or a loaded one, wins.
 */
export const APP_ID_PROP: PropInfo = {
  type: "text",
  init(this: object) {
    return kebabCase(this.constructor.name) || "app"
  }
}

/**
 * Did the program choose `thing`'s id, or load it, rather than one being made up for it (`newThingId()`)?
 * - e.g. `new Settings({ id: "main" })`, or a thing read back from a saved file:  the same id every run.
 * - A member's thing, named by its member (`"stock" is a new stock pile` => `{ id: "stock" }`), and an app
 *   (`APP_ID_PROP`) are chosen too.
 * - A made-up id is new each run, so nothing kept under it would be found again:
 *   what's remembered for a thing is kept under its chosen id (`Thing.rememberedKeyFor()`).
 * - Reads no id:  a thing whose id is never read still has none.
 */
export function hasChosenId(thing: object): boolean {
  const id = peekProp<string>(thing, "id")
  return id !== undefined && madeIds.get(thing) !== id
}

/**
 * `length` random base-36 characters, from `crypto.getRandomValues()`.
 * - Each byte of 252 or more is skipped, so every character is equally likely:  252 is 36 * 7.
 */
function randomBase36(length: number): string {
  let text = ""
  while (text.length < length) {
    for (const byte of crypto.getRandomValues(new Uint8Array(length))) {
      if (byte < 252 && text.length < length) text += ID_ALPHABET[byte % 36]
    }
  }
  return text
}

////////////////
// ## Its type
////////////////

/**
 * SIDE EFFECT:  `prototype`'s `type`, by default its class's name, `"Card"`:  what a type declaring no `type` of its own
 * reads (epic `data` P54).
 * - On the prototype, not in `Thing`'s or `List`'s class body:  so a type whose data has a `type` of its own declares it,
 *   `its "type" is one of cat3, cat6`, compiled to `@prop(...) accessor type!: ...`, which a getter in the class body
 *   would make a TypeScript error (TS2612), as `List.name`'s is.
 * - Set on one thing, it's that one's only:  `overrideProp()`'s own getter, which `spellType` reads.
 * - The core reads `spellType`, never this.
 */
export function defineDefaultType(prototype: object): void {
  Object.defineProperty(prototype, "type", {
    get(this: object) {
      return this.constructor.name
    },
    set(this: { override(name: string, value: unknown): void }, type: unknown) {
      this.override("type", type)
    },
    configurable: true
  })
}
