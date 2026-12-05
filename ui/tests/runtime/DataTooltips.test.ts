import { afterEach, beforeAll, describe, expect, it } from "vite-plus/test"
import { userEvent } from "vite-plus/test/browser"

import { Fixture } from "spell/test-helpers/Fixture"
import { cssSecondsFor } from "spell/ui/util"
import { UI } from "spell/ui/core"

/** The shared bubble. */
function bubble() {
  return document.querySelector<HTMLElement>(".ui-tooltip-bubble")!
}

/** Is the bubble showing, in the top layer? */
function isShowing() {
  return Boolean(bubble()?.matches(":popover-open"))
}

/** A frame that would cut off anything positioned inside it, holding one target. */
function framed(attributes: string) {
  const frame = Fixture.render(
    `<div style="position: fixed; left: 200px; top: 300px; width: 60px; height: 40px; overflow: hidden">
      <button aria-label="target" style="width: 50px; height: 24px" data-tooltip="Add users now" ${attributes}>x</button>
    </div>`
  )
  return frame.querySelector("button")!
}

describe("DataTooltips", () => {
  beforeAll(async () => {
    await UI.load()
    document.documentElement.style.setProperty("--ui-tooltip-delay", "0ms")
  })

  afterEach(async () => {
    await userEvent.unhover(document.body)
    await userEvent.keyboard("{Escape}")
  })

  it("stands the CSS tooltip down, and leaves a visible one", () => {
    expect(document.documentElement.hasAttribute("data-ui-top-layer-tooltips")).toBe(true)
    const button = framed("")
    expect(getComputedStyle(button, "::after").display).toBe("none")
    const visible = framed('data-variation="visible"')
    expect(getComputedStyle(visible, "::after").display).not.toBe("none")
  })

  it("stands the CSS tooltip down in a shadow root too, which the root's attribute can't reach", () => {
    // a Spell view's shadow root, with the page's sheets in it (`Styles.adoptPageSheetsInto()`):  its CSS bubble
    // showed at once, cut off by the frame around it, until the top-layer one came over it (epic `system-page` I24)
    const root = Fixture.render(`<div></div>`).attachShadow({ mode: "open" })
    root.adoptedStyleSheets = ["layers", "native"].map((name) => UI.styles.sheet(name)!)
    root.innerHTML = `<button data-tooltip="Add users now">x</button>
      <button data-tooltip="Always" data-variation="visible">y</button>`
    const [button, visible] = root.querySelectorAll("button")
    expect(getComputedStyle(button, "::after").content).not.toBe("none")
    expect(getComputedStyle(button, "::after").display).toBe("none")
    expect(getComputedStyle(button, "::before").display).toBe("none")
    expect(getComputedStyle(visible, "::after").display).not.toBe("none")
  })

  it("shows on hover, in the top layer, outside a frame that would clip it", async () => {
    const button = framed("")
    await userEvent.hover(button)
    await expect.poll(isShowing).toBe(true)
    expect(bubble().textContent).toBe("Add users now")
    const box = bubble().getBoundingClientRect()
    expect(box.width).toBeGreaterThan(60)
    expect(box.bottom).toBeLessThanOrEqual(button.getBoundingClientRect().top)
    await userEvent.unhover(button)
    await expect.poll(isShowing).toBe(false)
  })

  it.each([
    ["top left", "top"],
    ["top center", "top"],
    ["top right", "top"],
    ["bottom left", "bottom"],
    ["bottom center", "bottom"],
    ["bottom right", "bottom"],
    ["left center", "left"],
    ["left top", "left"],
    ["left bottom", "left"],
    ["right center", "right"],
    ["right top", "right"],
    ["right bottom", "right"]
  ])("data-position=%j shows on its side", async (position, side) => {
    const button = framed(`data-position="${position}"`)
    await userEvent.hover(button)
    await expect.poll(isShowing).toBe(true)
    await expect.poll(() => bubble().getAttribute("data-side")).toBe(side)
    expect(bubble().getAttribute("data-position")).toBe(position)
  })

  it("a target cut short by the box around it:  shows at the part that shows, not its whole text", async () => {
    const box = Fixture.render(
      `<div style="position: fixed; left: 100px; top: 300px; width: 80px; overflow: hidden; white-space: pre"><span data-tooltip="A playing card, face up or face down">A playing card, face up or face down</span></div>`
    )
    const target = box.querySelector("span")!
    const seen = box.getBoundingClientRect()
    expect(target.getBoundingClientRect().right).toBeGreaterThan(seen.right + 50)
    await userEvent.hover(box)
    await expect.poll(isShowing).toBe(true)
    const placed = document.querySelector<HTMLElement>(".ui-tooltip-target")!.getBoundingClientRect()
    expect(placed.left).toBeCloseTo(seen.left, 0)
    expect(placed.right).toBeCloseTo(seen.right, 0)
  })

  it("flips to stay in the window, and says so for its arrow", async () => {
    const frame = Fixture.render(
      `<button aria-label="target" style="position: fixed; left: 300px; top: 0; height: 24px" data-tooltip="Near the top">x</button>`
    )
    await userEvent.hover(frame)
    await expect.poll(isShowing).toBe(true)
    await expect.poll(() => bubble().getAttribute("data-side")).toBe("bottom")
    expect(bubble().getBoundingClientRect().top).toBeGreaterThanOrEqual(0)
  })

  it("bottom center by the window's right edge:  slides in, wholly inside, its arrow at the target", async () => {
    const button = Fixture.render(
      `<button aria-label="target" style="position: fixed; right: 4px; top: 0; width: 24px; height: 24px"
        data-tooltip="Theme and light / dark:  Fruity, Light" data-position="bottom center">x</button>`
    )
    await userEvent.hover(button)
    await expect.poll(isShowing).toBe(true)
    // its layout box:  it may still be growing in from 80%
    const { offsetLeft: left, offsetTop: top, offsetWidth: width } = bubble()
    const target = button.getBoundingClientRect()
    expect(left + width).toBeLessThanOrEqual(document.documentElement.clientWidth)
    expect(top).toBeGreaterThanOrEqual(target.bottom)
    const arrowAt = left + Number.parseFloat(bubble().style.getPropertyValue("--ui-tooltip-arrow-at"))
    expect(arrowAt).toBeGreaterThan(target.left)
    expect(arrowAt).toBeLessThan(target.right)
  })

  it("breaks its text where the text does", async () => {
    const button = framed("")
    button.setAttribute("data-tooltip", "One idea\nAnother")
    await userEvent.hover(button)
    await expect.poll(isShowing).toBe(true)
    const lineHeight = Number.parseFloat(getComputedStyle(bubble()).lineHeight)
    expect(bubble().getBoundingClientRect().height).toBeGreaterThan(lineHeight * 2)
  })

  it("shows at the boxes a target draws when it has none of its own (display: contents)", async () => {
    const host = Fixture.render(`<span data-tooltip="Contents" style="display: contents"></span>`)
    const inner = host.attachShadow({ mode: "open" })
    inner.innerHTML = `<button aria-label="target" style="position: fixed; left: 300px; top: 200px; width: 40px">x</button>`
    const button = inner.querySelector("button")!
    await userEvent.hover(button)
    await expect.poll(isShowing).toBe(true)
    const target = button.getBoundingClientRect()
    const box = bubble().getBoundingClientRect()
    expect(box.bottom).toBeLessThanOrEqual(target.top)
    expect(Math.abs(box.left + box.width / 2 - (target.left + target.width / 2))).toBeLessThan(2)
  })

  it("waits out the hover delay, and a focus doesn't", async () => {
    const button = framed("")
    button.style.setProperty("--ui-tooltip-delay", "400ms")
    await userEvent.hover(button)
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(isShowing()).toBe(false)
    await userEvent.unhover(button)
    button.focus()
    await userEvent.tab({ shift: true })
    await userEvent.tab()
    expect(button.matches(":focus-visible")).toBe(true)
    expect(isShowing()).toBe(true)
    await userEvent.keyboard("{Escape}")
    expect(isShowing()).toBe(false)
  })

  it("waits as long as the browser's own `title` tooltip on a Mac by default:  1.5s (epic `editor` T164)", () => {
    const { style } = document.documentElement
    style.removeProperty("--ui-tooltip-delay")
    try {
      expect(cssSecondsFor(document.documentElement, "--ui-tooltip-delay")).toBe(1.5)
      expect(cssSecondsFor(document.documentElement, "--ui-hover-delay")).toBe(0.8)
    } finally {
      style.setProperty("--ui-tooltip-delay", "0ms")
    }
  })

  it("only ours shows:  an empty `title` on what's under the pointer while it's on a target, put back as it leaves", async () => {
    const row = Fixture.render(
      `<div title="What the row is"><button aria-label="Star it" data-tooltip="Star it" title="Star it">*</button></div>`
    )
    const button = row.querySelector("button")!
    const inner = button.appendChild(document.createElement("span"))
    inner.textContent = "x"
    inner.title = "Inner"
    await userEvent.hover(inner)
    await expect.poll(isShowing).toBe(true)
    expect(inner.getAttribute("title")).toBe("")
    expect(button.getAttribute("title")).toBe("Star it")
    expect(row.getAttribute("title")).toBe("What the row is")
    await userEvent.unhover(button)
    await expect.poll(() => inner.getAttribute("title")).toBe("Inner")
  })

  it("leaves the `title` of an element around the target alone:  a component may draw it (epic `epic-engine` I469)", async () => {
    const item = Fixture.render(`<x-item title="The item's title"></x-item>`)
    const inner = item.attachShadow({ mode: "open" })
    inner.innerHTML = `<button aria-label="Do this" data-tooltip="Do this"><svg width="16" height="16"><rect width="16" height="16" /></svg></button>`
    const button = inner.querySelector("button")!
    // the SVG under the pointer has no tooltip of its own:  the button around it is what gets the empty `title`
    await userEvent.hover(inner.querySelector("svg")!)
    await expect.poll(isShowing).toBe(true)
    expect(item.getAttribute("title")).toBe("The item's title")
    expect(button.getAttribute("title")).toBe("")
    await userEvent.unhover(button)
    await expect.poll(() => button.hasAttribute("title")).toBe(false)
  })

  it("a mouse click doesn't pin it open", async () => {
    const button = framed("")
    await userEvent.click(button)
    await userEvent.unhover(button)
    await expect.poll(isShowing).toBe(false)
  })

  it("a focus handed back by a script or a closing menu doesn't show it, Escape or not (epic `editor` I368)", async () => {
    const button = framed("")
    const item = Fixture.render(`<button aria-label="In the menu">In the menu</button>`) as HTMLButtonElement
    // a menu that hands focus back to its button as Escape closes it
    item.addEventListener("keydown", (event) => event.key === "Escape" && button.focus())
    item.focus()
    await userEvent.keyboard("{Escape}")
    expect(document.activeElement).toBe(button)
    expect(button.matches(":focus-visible")).toBe(true)
    expect(isShowing()).toBe(false)
    item.focus()
    button.focus()
    expect(isShowing()).toBe(false)
  })

  it("a press hides it, until the pointer leaves the target and comes back (epic `editor` I368)", async () => {
    const button = framed("")
    await userEvent.hover(button)
    await expect.poll(isShowing).toBe(true)
    await userEvent.click(button)
    await expect.poll(isShowing).toBe(false)
    await userEvent.hover(button, { position: { x: 2, y: 2 } })
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(isShowing()).toBe(false)
    await userEvent.unhover(button)
    await userEvent.hover(button)
    await expect.poll(isShowing).toBe(true)
  })

  it("finds a target in a shadow root, and shows a changed text as it changes", async () => {
    const host = Fixture.render(`<div></div>`)
    const inner = host.attachShadow({ mode: "open" })
    inner.innerHTML = `<button aria-label="target" data-tooltip="Inside">x</button>`
    const button = inner.querySelector("button")!
    await userEvent.hover(button)
    await expect.poll(isShowing).toBe(true)
    expect(bubble().textContent).toBe("Inside")
    button.setAttribute("data-tooltip", "Changed")
    await expect.poll(() => bubble().textContent).toBe("Changed")
  })

  it("shows on a pointer move onto a target with no `pointerover` before it (Chromium sends none at times)", async () => {
    const host = Fixture.render(`<div><button aria-label="target" data-tooltip="Moved onto">x</button></div>`)
    const button = host.querySelector("button")!
    button.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, composed: true }))
    await expect.poll(isShowing).toBe(true)
    expect(bubble().textContent).toBe("Moved onto")
    button.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, composed: true }))
    expect(bubble().textContent).toBe("Moved onto")
  })

  it("takes the colours the target resolves, so a theme around it still shows", async () => {
    const wrapper = Fixture.render(
      `<div><button aria-label="target" data-tooltip="Red" data-variation="red">x</button></div>`
    )
    await userEvent.hover(wrapper.querySelector("button")!)
    await expect.poll(isShowing).toBe(true)
    const red = getComputedStyle(Fixture.render(`<span style="color: var(--ui-red)"></span>`)).color
    expect(getComputedStyle(bubble()).backgroundColor).toBe(red)
  })

  describe("rich content", () => {
    it("shows a title, rows, a list and a note from a script, every string as text", async () => {
      const button = framed("")
      button.removeAttribute("data-tooltip")
      UI.dataTooltips.set(button, {
        title: "<b>port</b>",
        rows: [
          ["device", "ring 4"],
          ["loss", "3.2 dB", "negative"]
        ],
        list: [{ icon: "bolt", text: "fast", detail: "2 ns" }],
        note: "click:  show it"
      })
      await userEvent.hover(button)
      await expect.poll(isShowing).toBe(true)
      expect(bubble().hasAttribute("data-rich")).toBe(true)
      expect(bubble().querySelector(".title")!.textContent).toBe("<b>port</b>")
      expect(bubble().querySelector("b")).toBe(null)
      expect([...bubble().querySelectorAll(".rows > dt")].map((label) => label.textContent)).toEqual(["device", "loss"])
      expect(bubble().querySelector(".rows > dd.negative")!.textContent).toBe("3.2 dB")
      expect(bubble().querySelector(".list ui-icon")!.getAttribute("name")).toBe("bolt")
      expect(bubble().querySelector(".list .detail")!.textContent).toBe("2 ns")
      expect(bubble().querySelector(".note")!.textContent).toBe("click:  show it")
      // the labels one width, so the values line up
      const [first, second] = bubble().querySelectorAll(".rows > dd")
      expect(first.getBoundingClientRect().left).toBeCloseTo(second.getBoundingClientRect().left, 0)
    })

    it("asks a function only when the tip shows, each time;  undefined takes it away", async () => {
      const button = framed("")
      button.removeAttribute("data-tooltip")
      let asked = 0
      UI.dataTooltips.set(button, () => `Asked ${++asked}`)
      expect(asked).toBe(0)
      await userEvent.hover(button)
      await expect.poll(isShowing).toBe(true)
      expect(bubble().textContent).toBe("Asked 1")
      expect(bubble().hasAttribute("data-rich")).toBe(false)
      expect(bubble().hasAttribute("data-hoverable")).toBe(false)
      await userEvent.unhover(button)
      await expect.poll(isShowing).toBe(false)
      await userEvent.hover(button)
      await expect.poll(isShowing).toBe(true)
      expect(bubble().textContent).toBe("Asked 2")
      UI.dataTooltips.set(button, undefined)
      await expect.poll(isShowing).toBe(false)
    })

    it("a script's tip wins over the element's data-tooltip", async () => {
      const button = framed("")
      UI.dataTooltips.set(button, "From the script")
      await userEvent.hover(button)
      await expect.poll(isShowing).toBe(true)
      expect(bubble().textContent).toBe("From the script")
    })

    it("copies a named <template> in, which wins over a data-tooltip beside it", async () => {
      const host = Fixture.render(
        `<div><button aria-label="target" data-tooltip="Plain" data-tooltip-template="speed-tip">x</button>
          <template id="speed-tip"><b>Fast mode</b><p>Skips the checks.</p></template></div>`
      )
      await userEvent.hover(host.querySelector("button")!)
      await expect.poll(isShowing).toBe(true)
      expect(bubble().querySelector("b")!.textContent).toBe("Fast mode")
      expect(bubble().querySelector("p")!.textContent).toBe("Skips the checks.")
      expect(bubble().hasAttribute("data-hoverable")).toBe(true)
    })

    it("finds a template in the target's own shadow root first", async () => {
      const host = Fixture.render(`<div></div>`)
      const inner = host.attachShadow({ mode: "open" })
      inner.innerHTML = `<button aria-label="target" data-tooltip-template="own">x</button><template id="own">Inside</template>`
      await userEvent.hover(inner.querySelector("button")!)
      await expect.poll(isShowing).toBe(true)
      expect(bubble().textContent).toBe("Inside")
    })
  })

  describe("hoverable", () => {
    it("a rich tip stays while the pointer moves into it, and its text can be selected", async () => {
      const button = framed("")
      UI.dataTooltips.set(button, { title: "/top/ring_4/port_a", note: "copy me" })
      await userEvent.hover(button)
      await expect.poll(isShowing).toBe(true)
      expect(bubble().hasAttribute("data-hoverable")).toBe(true)
      expect(getComputedStyle(bubble()).pointerEvents).toBe("auto")
      expect(getComputedStyle(bubble()).userSelect).toBe("text")
      await userEvent.hover(bubble().querySelector(".title")!)
      await new Promise((resolve) => setTimeout(resolve, 400))
      expect(isShowing()).toBe(true)
      // text selected in it keeps it, after the pointer has gone
      getSelection()!.selectAllChildren(bubble().querySelector(".title")!)
      await userEvent.unhover(bubble())
      await new Promise((resolve) => setTimeout(resolve, 400))
      expect(isShowing()).toBe(true)
      await userEvent.keyboard("{Escape}")
      await expect.poll(isShowing).toBe(false)
      getSelection()!.removeAllRanges()
    })

    it("waits a moment after the pointer leaves, then goes;  a plain tip goes at once", async () => {
      const button = framed("")
      UI.dataTooltips.set(button, { title: "Rich" })
      await userEvent.hover(button)
      await expect.poll(isShowing).toBe(true)
      await userEvent.unhover(button)
      expect(isShowing()).toBe(true)
      await expect.poll(isShowing).toBe(false)
      const plain = framed("")
      await userEvent.hover(plain)
      await expect.poll(isShowing).toBe(true)
      await userEvent.unhover(plain)
      expect(isShowing()).toBe(false)
    })

    it("a plain tip is hoverable with data-tooltip-hoverable;  a rich one isn't with hoverable: false", async () => {
      const plain = framed("data-tooltip-hoverable")
      await userEvent.hover(plain)
      await expect.poll(isShowing).toBe(true)
      expect(bubble().hasAttribute("data-hoverable")).toBe(true)
      await userEvent.keyboard("{Escape}")
      const rich = framed("")
      UI.dataTooltips.set(rich, { title: "Not hoverable" }, { hoverable: false })
      await userEvent.hover(rich)
      await expect.poll(() => bubble().textContent).toBe("Not hoverable")
      expect(bubble().hasAttribute("data-hoverable")).toBe(false)
    })
  })

  it("position pointer:  10px right of the pointer, level with the target's top", async () => {
    const button = Fixture.render(
      `<button aria-label="target" style="position: fixed; left: 100px; top: 200px; width: 200px; height: 30px">x</button>`
    )
    UI.dataTooltips.set(button, { title: "By the pointer" }, { position: "pointer" })
    let pointerX = 0
    const onMove = (event: PointerEvent) => (pointerX = event.clientX)
    document.addEventListener("pointermove", onMove, true)
    await userEvent.hover(button, { position: { x: 50, y: 10 } })
    await expect.poll(isShowing).toBe(true)
    document.removeEventListener("pointermove", onMove, true)
    expect(pointerX).toBeGreaterThan(100)
    expect(bubble().offsetLeft).toBeCloseTo(pointerX + 10, 0)
    expect(bubble().offsetTop).toBeCloseTo(200, 0)
    expect(bubble().hasAttribute("data-side")).toBe(false)
  })

  it("moving on to another target waits --ui-tooltip-next-delay, at once by default", async () => {
    const host = Fixture.render(
      `<div style="position: fixed; left: 100px; top: 200px"><button aria-label="one" data-tooltip="One">1</button><button aria-label="two" data-tooltip="Two">2</button></div>`
    )
    const [one, two] = host.querySelectorAll("button")
    await userEvent.hover(one)
    await expect.poll(() => isShowing() && bubble().textContent).toBe("One")
    await userEvent.hover(two)
    expect(bubble().textContent).toBe("Two")
    host.style.setProperty("--ui-tooltip-next-delay", "300ms")
    await userEvent.hover(one)
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(bubble().textContent).toBe("Two")
    await expect.poll(() => isShowing() && bubble().textContent).toBe("One")
  })

  it("names the bubble in the target's aria-describedby while it shows, and puts its own back", async () => {
    const button = framed('aria-describedby="hint"')
    await userEvent.hover(button)
    await expect.poll(isShowing).toBe(true)
    expect(button.getAttribute("aria-describedby")).toBe("hint ui-tooltip-bubble")
    await userEvent.unhover(button)
    await expect.poll(isShowing).toBe(false)
    expect(button.getAttribute("aria-describedby")).toBe("hint")
  })

  it("finds a target redrawn under the pointer while its tip waits", async () => {
    const host = Fixture.render(
      `<div style="position: fixed; left: 100px; top: 200px"><button aria-label="target" style="width: 80px; height: 30px">x</button></div>`
    )
    host.style.setProperty("--ui-tooltip-delay", "200ms")
    const button = host.querySelector("button")!
    UI.dataTooltips.set(button, "Before")
    await userEvent.hover(button)
    const redrawn = button.cloneNode(true) as HTMLButtonElement
    UI.dataTooltips.set(redrawn, "Redrawn")
    button.replaceWith(redrawn)
    await expect.poll(isShowing).toBe(true)
    expect(bubble().textContent).toBe("Redrawn")
  })
})
