/**
 * Solid's own `h()`, each live value in it guarded:  what everything in the core draws with (epic `solid-2-final` P25).
 * - A live value is a zero-argument function in a drawing, `() => this.shortSuit`:  Solid calls it, and again when what
 *   it read changes.
 * - Guarded (`guardedDrawing()`, `spell/util/reactive`):  a write it makes to what it read never runs it again.
 *   Solid 2 would run it again for that write, and one that writes a new value each time would run forever.
 * - Compiled javascript's `h` is `drawing.ts`'s, on this one;  the core's own classes (`View`, `TwoSidedView` ...) and
 *   the built-in templates import this one, `spell/parser/core/liveValues`, straight:
 *   it imports nothing of the core's, so no class needs `drawing.ts` (a circular import).
 */

import solidH from "@solidjs/h"
import { createMemo } from "solid-js"

import { guardedDrawing } from "spell/util/reactive"

/**
 * Solid's `h()`, each live value in its arguments guarded -- see the header.
 * - A live value:  a zero-argument function, a child (in a fragment too) or a prop's value.
 * - Not an event handler (`onClick`), a `ref`, a getter, nor a thunk `h()` made (`isElementThunk()`):
 *   those Solid takes as they are.
 * - A function that takes arguments is a callback, kept as it is.
 * - The props are copied when one is guarded:  the caller's object is never changed.
 */
export const guardedH = function h(...args: unknown[]) {
  if (args.length > 1) args[1] = withElementListeners(args[0], args[1])
  for (let at = 1; at < args.length; at++) {
    const arg = args[at]
    args[at] = at === 1 && isPropsObject(arg) ? guardedProps(arg) : guardedChild(arg)
  }
  return (solidH as (...args: unknown[]) => unknown)(...args)
} as unknown as typeof solidH

/** The same, by the name compiled code and the core's classes draw with. */
export const h = guardedH

/**
 * `props` of `tag`, each listener of the element's own event, `"on-ui-closed": () => () => this.end()`, handed to it
 * by a ref instead:  a copy if any is.
 * - Solid's `h()` takes `on-ui-closed` as an attribute, as it does any `on` with no capital after it:  it hands the
 *   element the function, which our elements listen with (`RichAttributes`), but its dev build logs
 *   `LOWERCASE_EVENT_ATTRIBUTE`, once per name.  The ref hands it over the same way, `setAttribute()`, unseen by Solid.
 * - The listener reads the live value as the event comes, so it's always the one the drawing says now.
 * - Only on a dashed tag, and only a function:  text stays an attribute.
 * - `tag`:  `h()`'s first argument;  `props`:  its second, which may be a child instead.
 */
export function withElementListeners(tag: unknown, props: unknown): unknown {
  if (typeof tag !== "string" || !tag.includes("-") || !isPropsObject(props)) return props
  let moved: Record<string, unknown> | undefined
  const refs: Array<(element: Element) => void> = []
  for (const key of Object.keys(props)) {
    if (!key.startsWith("on-")) continue
    const value = Object.getOwnPropertyDescriptor(props, key)?.value
    if (typeof value !== "function" || isElementThunk(value)) continue
    moved ??= Object.defineProperties({}, Object.getOwnPropertyDescriptors(props))
    delete moved[key]
    // a live value holds the listener;  a function that takes the event is the listener itself
    const listener = function (this: Element, event: Event) {
      const handler = value.length === 0 ? value() : value
      if (typeof handler === "function") return handler.call(this, event)
    }
    refs.push((element) => element.setAttribute(key, listener as unknown as string))
  }
  if (!moved) return props
  const ref = moved.ref
  moved.ref = [...(ref === undefined ? [] : Array.isArray(ref) ? ref : [ref]), ...refs]
  return moved
}

/** Is `value` a thunk Solid's `h()` made, which makes its element when called? */
export function isElementThunk(value: unknown): value is () => unknown {
  return typeof value === "function" && !!H_THUNK && (value as unknown as Record<symbol, unknown>)[H_THUNK] === true
}

/**
 * The symbol `h()` marks its thunks with (`$ELEMENT`, "hyper-element" in `@solidjs/h`).
 * - Not exported, so read off a thunk it made.
 *   `h("i")` only wraps its arguments:  nothing is made, and nothing touches the page.
 * - `undefined` if an `@solidjs/h` to come stops marking them:  `drawing.test.ts` pins it.
 */
export const H_THUNK: symbol | undefined = Object.getOwnPropertySymbols(solidH("i"))[0]

////////////////
// ## Helpers
////////////////

/** `props`, each live value guarded:  a copy if any is -- see `guardedH()`. */
function guardedProps(props: Record<string, unknown>): Record<string, unknown> {
  let guarded: Record<string, unknown> | undefined
  for (const key of Object.keys(props)) {
    if (key === "ref" || /^on[A-Z]/.test(key)) continue
    const value = Object.getOwnPropertyDescriptor(props, key)?.value
    if (!isLiveValue(value)) continue
    guarded ??= Object.defineProperties({}, Object.getOwnPropertyDescriptors(props))
    guarded[key] = guardedDrawing(value)
  }
  return guarded ?? props
}

/**
 * `child`, guarded if it's a live value;  each item of a fragment too -- see `guardedH()`.
 * - A live value that answers a fragment, a list, puts each live value in it in a memo of its own, as Solid's compiler
 *   puts a fragment's (`livesInMemos()`).
 */
function guardedChild(child: unknown): unknown {
  if (Array.isArray(child)) return child.map(guardedChild)
  if (!isLiveValue(child)) return child
  const guarded = guardedDrawing(child)
  return () => livesInMemos(guarded())
}

/**
 * `drawn`, what a live child answered, each live value in it (a list's, at any depth) in a memo of its own.
 * - A draw method of several lines answers a list:  `{draw the owners of it}`, `() => this.drawOwners()`, answers
 *   `[h("ui-text", "Owners:"), () => core.drawRead(...)]`.
 * - Left bare, Solid called each one inside the child's own run, which followed what it read:  one that MAKES a
 *   drawing (`core.drawRead()`, a `<for>` over a saved type) made a new read, which waited, then answered, which ran
 *   the child again, which made a new read ...  the page hung (epic `spell-main` I2).
 *   - The memo runs it again only for what IT read, as a drawing's own lines' are (`drawing.ts` `madeOnce()`).
 * - Made in the child's run, so let go when it runs again.
 */
function livesInMemos(drawn: unknown): unknown {
  if (Array.isArray(drawn)) return drawn.map(livesInMemos)
  return isLiveValue(drawn) ? createMemo(guardedDrawing(drawn)) : drawn
}

/** Is `value` a live value:  a function of no arguments, not a thunk `h()` made? */
function isLiveValue(value: unknown): value is () => unknown {
  return typeof value === "function" && value.length === 0 && !isElementThunk(value)
}

/** Is `arg`, `h()`'s second, its props:  a plain object, not a child? */
function isPropsObject(arg: unknown): arg is Record<string, unknown> {
  if (arg === null || typeof arg !== "object" || Array.isArray(arg)) return false
  const proto = Object.getPrototypeOf(arg)
  return proto === Object.prototype || proto === null
}
