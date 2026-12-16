import type { E } from "spell/element"

/****************
 * ### `whenBoxKnown()`
 * Does an element draw no box of its own (`display: contents`)?  For code that puts something on "its box":  the
 * shared sizes and opacity (`UIComponent.onSizesChanged()`), the box `resizable` resizes (`UIComponent.resizeBox`).
 * - A component that knows answers from its state, at once:  a see-through element (`SeeThroughElement`, a view's
 *   element laying out as its drawing) has no box while it lets parts through.
 * - Else its computed `display`, read just before the next paint, for EVERY element asked meanwhile in one go, all
 *   reads before any answer:  one style recalculation for the lot, the one the paint needs anyway.
 *   - Asked one at a time in the middle of a big drawing, each read forced one of its own (a page of 80 sized labels
 *     and cells:  about half a second);  read together a microtask later, still one restyling the whole new drawing
 *     in the middle of it (epic `system-page` I84).
 *   - With no frames to wait for (no `requestAnimationFrame()`), a microtask later.
 *   - `whenBoxKnown.now()` answers at once what's asked:  `ElementFixture.settle()` does, so a test reads the answer.
 * - `then` hears the answer;  returns a function that cancels it, if it hasn't been heard yet.
 * - Not on a server:  call it only where there's a page.
 ****************/
export function whenBoxKnown(domElement: Element, then: (drawsNoBox: boolean) => void): () => void {
  const known = knownDrawsNoBox(domElement)
  if (known !== undefined) {
    then(known)
    return () => {}
  }
  const ask: Ask = { domElement, then }
  if (!ASKED.length) {
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(answerAll)
    else queueMicrotask(answerAll)
  }
  ASKED.push(ask)
  return () => {
    ask.isCancelled = true
  }
}

/** A see-through component's own answer (`SeeThroughElement`), or `undefined` where only its `display` can say. */
function knownDrawsNoBox(domElement: Element): boolean | undefined {
  const component = (domElement as Partial<E.DOMElement>).component as Partial<E.SeeThroughElement> | undefined
  return component?.letsPartsThrough?.()
}

/** One element asked about, and who hears the answer. */
type Ask = { domElement: Element; then: (drawsNoBox: boolean) => void; isCancelled?: boolean }

/** Asked since the last answer:  `answerAll()` reads them all, then answers. */
const ASKED: Ask[] = []

/** Read every asked element's `display`, then answer each:  no write between two reads. */
function answerAll() {
  const asked = ASKED.splice(0)
  const live = asked.filter((ask) => !ask.isCancelled)
  const answers = live.map((ask) => getComputedStyle(ask.domElement).display === "contents")
  live.forEach((ask, index) => {
    if (!ask.isCancelled) ask.then(answers[index]!)
  })
}

/** Answer what's been asked now, not before the next paint:  for tests (`ElementFixture.settle()`). */
whenBoxKnown.now = answerAll
