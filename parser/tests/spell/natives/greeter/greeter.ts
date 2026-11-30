/**
 * The code file of a made-up Greeter project, which its Spell would call with `call native`:  it imports a sibling
 * (`./words.ts`) and a file in another project's folder (`../measure/measure.ts`), so it runs only bundled with them.
 */
import { capitalized, HELLO } from "./words"
import { lengthOf } from "../measure/measure.ts"

/** A greeting for `name`. */
export function greet(name: string): string {
  return `${capitalized(HELLO)}, ${capitalized(name)}!`
}

/** How long the greeting for `name` is, in letters. */
export function greetingLength(name: string): number {
  return lengthOf(greet(name))
}
