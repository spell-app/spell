import { describe, expect, it, vi } from "vite-plus/test"

import { Fixture } from "spell/test-helpers/Fixture"
import { RovingTabindex } from "spell/ui/runtime/RovingTabindex"

/** Dispatch a `keydown` from `target`. */
function press(target: EventTarget, key: string) {
  target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, composed: true, cancelable: true }))
}

/** A four-item list;  item `c` is disabled. */
function list() {
  return Fixture.render(`
    <ul role="listbox">
      <li role="option">a</li>
      <li role="option">b</li>
      <li role="option" aria-disabled="true">c</li>
      <li role="option">d</li>
    </ul>`)
}

describe("RovingTabindex.attach()", () => {
  it("makes one tab stop and moves it with arrows, skipping disabled items", () => {
    const container = list()
    const onChange = vi.fn()
    const roving = RovingTabindex.attach({ container, items: "li", onChange })
    const items = roving.items
    expect(items.map((item) => item.tabIndex)).toEqual([0, -1, -1, -1])
    items[0]!.focus()
    press(items[0]!, "ArrowDown")
    expect(document.activeElement).toBe(items[1])
    press(items[1]!, "ArrowDown")
    expect(document.activeElement).toBe(items[3])
    expect(items.map((item) => item.tabIndex)).toEqual([-1, -1, -1, 0])
    expect(onChange).toHaveBeenLastCalledWith(items[3], 3)
    roving.detach()
  })

  it("wraps by default, and not with wrap: false", () => {
    const container = list()
    const roving = RovingTabindex.attach({ container, items: "li" })
    roving.focus(3)
    press(roving.items[3]!, "ArrowDown")
    expect(roving.activeIndex).toBe(0)
    roving.detach()

    const stuck = RovingTabindex.attach({ container: list(), items: "li", wrap: false })
    stuck.focus(3)
    press(stuck.items[3]!, "ArrowDown")
    expect(stuck.activeIndex).toBe(3)
    stuck.detach()
  })

  it("moves to the ends with Home / End;  horizontal ignores the vertical arrows", () => {
    const container = list()
    const roving = RovingTabindex.attach({ container, items: "li", orientation: "horizontal" })
    roving.focus(1)
    press(roving.items[1]!, "ArrowDown")
    expect(roving.activeIndex).toBe(1)
    press(roving.items[1]!, "ArrowRight")
    expect(roving.activeIndex).toBe(3)
    press(roving.items[3]!, "Home")
    expect(roving.activeIndex).toBe(0)
    press(roving.items[0]!, "End")
    expect(roving.activeIndex).toBe(3)
    roving.detach()
  })

  it("right to left, Left and Right swap:  from `dir` or the container's CSS `direction`", () => {
    for (const set of [
      (box: HTMLElement) => box.setAttribute("dir", "rtl"),
      (box: HTMLElement) => (box.style.direction = "rtl")
    ]) {
      const container = list()
      set(container)
      const roving = RovingTabindex.attach({ container, items: "li", orientation: "horizontal" })
      roving.focus(1)
      press(roving.items[1]!, "ArrowLeft")
      expect(roving.activeIndex).toBe(3)
      press(roving.items[3]!, "ArrowRight")
      expect(roving.activeIndex).toBe(1)
      roving.detach()
    }
  })

  it("reads the direction only for Left and Right:  Up, Down, Home and End need no style read", () => {
    const container = list()
    const roving = RovingTabindex.attach({ container, items: "li", orientation: "both" })
    roving.focus(0)
    const spy = vi.spyOn(window, "getComputedStyle")
    try {
      for (const key of ["ArrowDown", "ArrowUp", "End", "Home"]) press(roving.items[roving.activeIndex]!, key)
      expect(spy).not.toHaveBeenCalledWith(container)
      press(roving.items[roving.activeIndex]!, "ArrowRight")
      expect(spy).toHaveBeenCalledWith(container)
    } finally {
      spy.mockRestore()
      roving.detach()
    }
  })

  it("follows focus moved by click or script", () => {
    const container = list()
    const roving = RovingTabindex.attach({ container, items: "li" })
    roving.items[1]!.focus()
    expect(roving.activeIndex).toBe(1)
    expect(roving.items[1]!.tabIndex).toBe(0)
    roving.detach()
  })

  it("refresh() keeps the tab stop on its item wherever it moved, else on its index", () => {
    const container = list()
    const roving = RovingTabindex.attach({ container, items: "li:not([hidden])" })
    const [a, b, , d] = roving.items
    b!.focus()
    a!.hidden = true
    roving.refresh()
    expect(roving.activeItem).toBe(b)
    expect(roving.activeIndex).toBe(0)
    // the tab stop's own item leaves:  the item now at its index takes it
    b!.hidden = true
    roving.refresh()
    expect(roving.activeItem!.textContent).toBe("c")
    expect(d!.tabIndex).toBe(-1)
    roving.detach()
  })
})
