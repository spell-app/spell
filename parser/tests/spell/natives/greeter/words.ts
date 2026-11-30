/** A sibling of greeter.ts, which imports it by a relative path:  the words a greeting is made of. */
export const HELLO = "hello"

/** `name`, with a capital first letter. */
export function capitalized(name: string): string {
  return name.slice(0, 1).toUpperCase() + name.slice(1)
}
