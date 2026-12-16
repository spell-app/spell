import { afterEach, describe, expect, it, vi } from "vite-plus/test"

import { whenBoxKnown } from "spell/element"

/**
 * `whenBoxKnown()`:  does an element draw no box of its own, asked without a style recalculation each.
 * - A see-through component answers from its state, at once;  else every element asked in one drawing has its
 *   `display` read together, just before the next paint, all reads before any answer.
 */
describe("whenBoxKnown()", () => {
  afterEach(() => {
    vi.restoreAllMocks()
    document.body.replaceChildren()
  })

  /** A `<div>` on the page, styled `display`. */
  function divShown(display: string): HTMLElement {
    const div = document.createElement("div")
    div.style.display = display
    document.body.append(div)
    return div
  }

  it("reads every element asked in one go, before the next paint, and answers each after all the reads", async () => {
    const order: string[] = []
    const original = window.getComputedStyle
    vi.spyOn(window, "getComputedStyle").mockImplementation((element, pseudo) => {
      order.push("read")
      return original(element, pseudo)
    })
    const heard: boolean[] = []
    for (const display of ["contents", "block", "contents"]) {
      whenBoxKnown(divShown(display), (drawsNoBox) => {
        order.push("answer")
        heard.push(drawsNoBox)
      })
    }
    await Promise.resolve()
    expect(heard).toEqual([])
    await new Promise(requestAnimationFrame)
    expect(heard).toEqual([true, false, true])
    expect(order).toEqual(["read", "read", "read", "answer", "answer", "answer"])
  })

  it("a cancelled ask is never answered", async () => {
    const heard: boolean[] = []
    const cancel = whenBoxKnown(divShown("contents"), (drawsNoBox) => heard.push(drawsNoBox))
    cancel()
    await new Promise(requestAnimationFrame)
    expect(heard).toEqual([])
  })

  it("`now()` answers at once what's been asked, as `ElementFixture.settle()` does", () => {
    const heard: boolean[] = []
    whenBoxKnown(divShown("contents"), (drawsNoBox) => heard.push(drawsNoBox))
    whenBoxKnown.now()
    expect(heard).toEqual([true])
  })

  it("a see-through component answers from its state, at once, reading no style", () => {
    const spy = vi.spyOn(window, "getComputedStyle")
    const view = divShown("block")
    Object.defineProperty(view, "component", { value: { letsPartsThrough: () => true } })
    const heard: boolean[] = []
    whenBoxKnown(view, (drawsNoBox) => heard.push(drawsNoBox))
    expect(heard).toEqual([true])
    expect(spy).not.toHaveBeenCalled()
  })
})
