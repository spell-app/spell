import { userEvent } from "vite-plus/test/browser"
import { afterEach, beforeAll, describe, expect, it, vi } from "vite-plus/test"

import type { SectionToggleDetail } from "spell/ui/components/components.types"
import { UI } from "spell/ui/runtime"
import { nextFrame } from "spell/ui/util"
import { expectAccessible } from "spell/test-helpers/A11y"

import { ElementFixture } from "spell/test-helpers/ElementFixture"
import { Fixture } from "spell/test-helpers/Fixture"
import type { DOMElement } from "spell/element"
import { ParentLink } from "spell/ui/core"

import "spell/ui/components/ui-section"
import "spell/ui/components/ui-icon"
import "spell/ui/components/ui-label"
import "spell/ui/components/ui-button"
import "spell/ui/components/ui-segment"

/** Element-markup rewrites of every example, by path. */
const EXAMPLES = import.meta.glob<string>("/src/components/ui-section/examples/elements/*.html", {
  query: "?raw",
  import: "default",
  eager: true
})

/** A `<ui-section>` DOM element with its controlled `open` property, and `collapsed`, its old name turned round. */
type SectionElement = DOMElement & { open: boolean; collapsed: boolean }

/** Render one `<ui-section>`;  returns it with its shadow parts. */
async function section(html: string) {
  const host = await ElementFixture.render<SectionElement>(html)
  return { host, ...parts(host) }
}

/** Shadow parts of a section DOM element;  absent ones are `null`. */
function parts(host: Element) {
  const shadow = host.shadowRoot!
  return {
    root: part("section")!,
    title: part("title")!,
    heading: part("heading")!,
    toggle: part("toggle")!,
    header: part("header")!,
    content: part("content")!,
    foldIcon: part("fold-icon"),
    icon: part("icon"),
    badge: part("badge"),
    actions: part("actions"),
    subhead: part("subhead")
  }

  /** The shadow element with part `name`, or `null`. */
  function part(name: string) {
    return shadow.querySelector<HTMLElement>(`[part~=${name}]`)
  }
}

/** `tag.class` of `element`'s children that are parts, in order (skips helpers such as a sticky sentinel). */
function shape(element: Element) {
  return [...element.children]
    .filter((child) => child.hasAttribute("part"))
    .map((child) => `${child.localName}.${child.className}`)
}

/** Collect `ui-opening` / `ui-closing` events from `host` (or `types`). */
function record(host: Element, types = ["ui-opening", "ui-closing"]) {
  const seen: { type: string; event: CustomEvent<SectionToggleDetail> }[] = []
  for (const type of types) {
    host.addEventListener(type, (event) => seen.push({ type, event: event as CustomEvent<SectionToggleDetail> }))
  }
  return seen
}

/** Whether the content box is folded:  `hidden="until-found"`, drawing nothing. */
function folded(content: HTMLElement) {
  return content.getAttribute("hidden") === "until-found" && content.getBoundingClientRect().height === 0
}

////////////////
// ## Rendering
////////////////

describe("<ui-section> definition", () => {
  it("registers its texts with UI.i18n when DEFINED", async () => {
    await UI.load()
    expect(UI.i18n.t("closeSection")).toBe("Close this section")
    expect(UI.i18n.t("openSection")).toBe("Open this section")
  })
})

describe("<ui-section> classes", () => {
  it.each([
    ["", "ui section"],
    ['color="teal" dividing sticky', "ui teal dividing sticky section"],
    ['size="small" block', "ui small block section"],
    ['size="medium"', "ui section"],
    // old names and new draw the same words (epic `ui-gaps` P4)
    ['appearance="bordered raised" padding="compact"', "ui compact bordered raised section"],
    [
      'padding="lg" attach-to="top" appearance="bordered"',
      "ui very padded top attached bordered section top-attached very-padded"
    ],
    ['align="center"', "ui center aligned section center-aligned"],
    ['scrolling="very short"', "ui very short scrolling section very-short very-short-scrolling"],
    ['sticky="stack"', "ui stack sticky section"],
    ['appearance="drawer"', "ui drawer section"],
    ['collapsible collapsed label="H" hint="S" level="3" badge="2" icon="bug" offset="4"', "ui section"]
  ])("<ui-section %s>", async (attributes, classes) => {
    const { root } = await section(`<ui-section ${attributes}>Body</ui-section>`)
    expect(root.localName).toBe("section")
    expect(root.className).toBe(classes)
  })

  it("`height` implies `scrolling`", async () => {
    const { root } = await section(`<ui-section height="40px">Body</ui-section>`)
    expect(root.classList.contains("scrolling")).toBe(true)
  })
})

describe("<ui-section> markup", () => {
  it("renders the title bar and the content box;  a plain title is a <span class=toggle>", async () => {
    const { root, title, heading, toggle, header, content } = await section(
      `<ui-section label="Title">Body</ui-section>`
    )
    expect(shape(root)).toEqual(["header.title", "div.content"])
    expect(title.getAttribute("part")).toBe("title")
    expect(shape(title)).toEqual(["h2.heading"])
    expect(heading.firstElementChild).toBe(toggle)
    expect(toggle.localName).toBe("span")
    expect(toggle.className).toBe("toggle")
    expect(shape(toggle)).toEqual(["span.header"])
    const headerSlot = header.querySelector("slot")!
    expect(headerSlot.name).toBe("label")
    expect(headerSlot.textContent).toBe("Title")
    expect(content.querySelector("slot:not([name])")).not.toBeNull()
  })

  it("renders every piece in contract order", async () => {
    const { root, title, toggle, foldIcon, icon, badge, actions, subhead } = await section(
      `<ui-section label="Tasks" icon="list check" badge="3/7" hint="Sub" collapsible>` +
        `<ui-button slot="actions" size="mini">Edit</ui-button>Body</ui-section>`
    )
    expect(shape(root)).toEqual(["header.title", "div.subhead", "div.content"])
    expect(shape(title)).toEqual(["h2.heading", "span.badge", "span.actions"])
    expect(toggle.localName).toBe("button")
    expect(shape(toggle)).toEqual(["span.fold icon", "span.icon", "span.header"])
    expect(foldIcon!.className).toBe("fold icon")
    expect(icon!.querySelector("slot")!.name).toBe("icon")
    expect(badge!.querySelector("slot")!.name).toBe("badge")
    expect(badge!.textContent).toBe("3/7")
    expect(actions!.querySelector("slot")!.name).toBe("actions")
    expect(subhead!.querySelector("slot")!.name).toBe("hint")
    expect(subhead!.textContent).toBe("Sub")
    await expect.poll(() => icon!.querySelector("svg")).not.toBeNull()
    await expect.poll(() => foldIcon!.querySelector("svg")).not.toBeNull()
  })

  it("renders the icon, badge, subhead and actions wrappers only when used", async () => {
    const { foldIcon, icon, badge, actions, subhead } = await section(`<ui-section label="H">Body</ui-section>`)
    expect([foldIcon, icon, badge, actions, subhead]).toEqual([null, null, null, null, null])
  })

  it("renders the wrappers for slotted content too", async () => {
    const { host, icon, badge, subhead, header } = await section(
      `<ui-section><ui-icon slot="icon" name="flask"></ui-icon><ui-label slot="badge" size="mini">New</ui-label>` +
        `<span slot="hint">Rich hint</span><span slot="label">Rich <code>title</code></span>Body</ui-section>`
    )
    expect(icon).not.toBeNull()
    expect(badge).not.toBeNull()
    expect(subhead).not.toBeNull()
    expect(host.querySelector("ui-icon")!.assignedSlot!.closest("[part~=icon]")).toBe(icon)
    expect(host.querySelector("ui-label")!.assignedSlot!.closest("[part~=badge]")).toBe(badge)
    expect(host.querySelector("[slot=label]")!.assignedSlot!.closest("[part~=header]")).toBe(header)
  })

  it("adds a wrapper when its slot gains a child", async () => {
    const { host } = await section(`<ui-section label="H">Body</ui-section>`)
    const badge = document.createElement("span")
    badge.slot = "badge"
    badge.textContent = "1"
    host.append(badge)
    await expect.poll(() => parts(host).badge).not.toBeNull()
    expect(badge.assignedSlot!.closest("[part~=badge]")).toBe(parts(host).badge)
  })

  it("is a block box, so its id is an anchor target", async () => {
    const { host } = await section(`<ui-section id="anchor" label="H">Body</ui-section>`)
    expect(getComputedStyle(host).display).toBe("block")
    expect(host.getBoundingClientRect().height).toBeGreaterThan(0)
  })

  it("draws the icon glyph from the attribute", async () => {
    const { icon } = await section(`<ui-section label="H" icon="lightbulb">Body</ui-section>`)
    await expect.poll(() => icon!.querySelector("svg")).not.toBeNull()
  })
})

describe("<ui-section> levels", () => {
  it("defaults to h2;  `level` sets it", async () => {
    expect((await section(`<ui-section label="H">x</ui-section>`)).heading.localName).toBe("h2")
    expect((await section(`<ui-section label="H" level="4">x</ui-section>`)).heading.localName).toBe("h4")
    expect((await section(`<ui-section label="H" level="1">x</ui-section>`)).heading.localName).toBe("h1")
  })

  it("nests one level below the enclosing section, with :state(nested)", async () => {
    const { host } = await section(
      `<ui-section label="A"><ui-section id="b" label="B"><ui-section id="c" label="C">x</ui-section></ui-section></ui-section>`
    )
    const [b, c] = [host.querySelector("#b")!, host.querySelector("#c")!]
    await expect.poll(() => parts(b).heading.localName).toBe("h3")
    await expect.poll(() => parts(c).heading.localName).toBe("h4")
    expect(b.matches(":state(nested)")).toBe(true)
    expect(c.matches(":state(nested)")).toBe(true)
    expect(host.matches(":state(nested)")).toBe(false)
  })

  it("counts from the parent's `level`, capped at h6", async () => {
    const { host } = await section(
      `<ui-section label="A" level="4"><ui-section id="b" label="B">x</ui-section></ui-section>`
    )
    await expect.poll(() => parts(host.querySelector("#b")!).heading.localName).toBe("h5")
    const deep = await section(
      `<ui-section label="A" level="6"><ui-section id="b" label="B">x</ui-section></ui-section>`
    )
    await expect.poll(() => parts(deep.host.querySelector("#b")!).heading.localName).toBe("h6")
  })

  it("an explicit `level` wins over nesting", async () => {
    const { host } = await section(
      `<ui-section label="A"><ui-section id="b" label="B" level="5">x</ui-section></ui-section>`
    )
    await expect.poll(() => parts(host.querySelector("#b")!).heading.localName).toBe("h5")
  })
})

////////////////
// ## Folding
////////////////

describe("<ui-section> folding", () => {
  it("makes the title a button controlling the content", async () => {
    const { toggle, content } = await section(`<ui-section label="H" collapsible>Body</ui-section>`)
    expect(toggle.localName).toBe("button")
    expect(toggle.getAttribute("type")).toBe("button")
    expect(toggle.getAttribute("aria-expanded")).toBe("true")
    expect(toggle.getAttribute("aria-controls")).toBe(content.id)
    expect(content.id).not.toBe("")
    expect(content.hasAttribute("hidden")).toBe(false)
  })

  it("leaves a click on a link inside a rich title to the link:  no fold", async () => {
    const { host } = await section(
      `<ui-section collapsible><span slot="label">See <a href="#nowhere">this</a></span>Body</ui-section>`
    )
    const seen = record(host)
    await userEvent.click(host.querySelector("a")!)
    await ElementFixture.tick()
    expect(seen).toEqual([])
    expect(host.open).toBe(true)
  })

  it("folds on a click:  a cancelable, composed ui-closing first, then `open` off", async () => {
    const { host, toggle, content } = await section(`<ui-section label="H" collapsible>Body</ui-section>`)
    const seen = record(host)
    await userEvent.click(toggle)
    await ElementFixture.tick()
    expect(seen.map(({ type }) => type)).toEqual(["ui-closing"])
    expect(seen[0]!.event).toMatchObject({
      target: host,
      cancelable: true,
      composed: true,
      bubbles: true,
      detail: { open: false, section: host, originalEvent: expect.any(MouseEvent) }
    })
    expect(host.open).toBe(false)
    expect(host.getAttribute("open")).toBe("false")
    expect(host.matches(":state(collapsed)")).toBe(true)
    expect(toggle.getAttribute("aria-expanded")).toBe("false")
    await expect.poll(() => folded(content)).toBe(true)
  })

  it("unfolds on the next click, announcing ui-opening", async () => {
    const { host, toggle, content } = await section(`<ui-section label="H" collapsible open="false">Body</ui-section>`)
    expect(folded(content)).toBe(true)
    expect(toggle.getAttribute("aria-expanded")).toBe("false")
    const seen = record(host)
    await userEvent.click(toggle)
    await ElementFixture.tick()
    expect(seen.map(({ type, event }) => [type, event.detail.open])).toEqual([["ui-opening", true]])
    expect(host.open).toBe(true)
    expect(host.getAttribute("open")).not.toBe("false")
    expect(host.matches(":state(collapsed)")).toBe(false)
    expect(toggle.getAttribute("aria-expanded")).toBe("true")
    expect(content.hasAttribute("hidden")).toBe(false)
  })

  it("toggles with Enter and Space", async () => {
    const { host, toggle } = await section(`<ui-section label="H" collapsible>Body</ui-section>`)
    const seen = record(host)
    toggle.focus()
    await userEvent.keyboard("{Enter}")
    await ElementFixture.tick()
    expect(host.open).toBe(false)
    await userEvent.keyboard(" ")
    await ElementFixture.tick()
    expect(host.open).toBe(true)
    expect(seen.map(({ type }) => type)).toEqual(["ui-closing", "ui-opening"])
  })

  it("is reached with Tab", async () => {
    const { host, toggle } = await section(`<ui-section label="H" collapsible>Body</ui-section>`)
    const before = document.createElement("button")
    before.textContent = "before"
    host.before(before)
    before.focus()
    await userEvent.tab()
    expect(host.shadowRoot!.activeElement).toBe(toggle)
  })

  it("keeps its state when a handler cancels", async () => {
    const { host, toggle, content } = await section(`<ui-section label="H" collapsible>Body</ui-section>`)
    host.addEventListener("ui-closing", (event) => event.preventDefault(), { once: true })
    await userEvent.click(toggle)
    await ElementFixture.tick()
    expect(host.open).toBe(true)
    expect(toggle.getAttribute("aria-expanded")).toBe("true")
    expect(content.hasAttribute("hidden")).toBe(false)
    host.open = false
    await ElementFixture.tick()
    host.addEventListener("ui-opening", (event) => event.preventDefault(), { once: true })
    await userEvent.click(toggle)
    await ElementFixture.tick()
    expect(host.open).toBe(false)
  })

  it("is controlled:  `open` set by the page folds and unfolds without events", async () => {
    const { host, toggle, content } = await section(`<ui-section label="H" collapsible>Body</ui-section>`)
    const seen = record(host)
    host.open = false
    await ElementFixture.tick()
    expect(toggle.getAttribute("aria-expanded")).toBe("false")
    await expect.poll(() => folded(content)).toBe(true)
    host.setAttribute("open", "")
    await ElementFixture.tick()
    expect(host.open).toBe(true)
    expect(toggle.getAttribute("aria-expanded")).toBe("true")
    expect(content.hasAttribute("hidden")).toBe(false)
    host.setAttribute("open", "false")
    await ElementFixture.tick()
    expect(host.open).toBe(false)
    expect(seen).toEqual([])
  })

  it("doesn't fold while `disabled`", async () => {
    const { host, toggle, content } = await section(`<ui-section label="H" collapsible disabled>Body</ui-section>`)
    const seen = record(host)
    expect(host.matches(":state(disabled)")).toBe(true)
    toggle.click()
    await ElementFixture.tick()
    expect(seen).toEqual([])
    expect(host.open).toBe(true)
    expect(content.hasAttribute("hidden")).toBe(false)
  })

  it("without `collapsible`:  no button, and the content always shows", async () => {
    const { toggle, content, foldIcon } = await section(`<ui-section label="H" open="false">Body</ui-section>`)
    expect(toggle.localName).toBe("span")
    expect(foldIcon).toBeNull()
    expect(content.hasAttribute("hidden")).toBe(false)
    expect(content.getBoundingClientRect().height).toBeGreaterThan(0)
  })

  it("unfolds when find-in-page matches inside, announcing an uncancelable ui-opening", async () => {
    const { host, toggle, content } = await section(
      `<ui-section label="H" collapsible open="false">Needle</ui-section>`
    )
    const seen = record(host)
    // what find-in-page does on a match in `hidden="until-found"`:  `beforematch`, then the browser drops `hidden`
    content.dispatchEvent(new Event("beforematch", { bubbles: true }))
    content.removeAttribute("hidden")
    await ElementFixture.tick()
    expect(seen.map(({ type }) => type)).toEqual(["ui-opening"])
    expect(seen[0]!.event.cancelable).toBe(false)
    expect(seen[0]!.event.detail.originalEvent).toBeUndefined()
    await expect.poll(() => host.open).toBe(true)
    expect(toggle.getAttribute("aria-expanded")).toBe("true")
  })

  it("animates the fold when the browser can grow to `auto`", async () => {
    const { host } = await section(`<ui-section label="H" collapsible>Body</ui-section>`)
    expect(host.matches(":state(animated)")).toBe(CSS.supports("interpolate-size: allow-keywords"))
  })
})

////////////////
// ## Look
////////////////

describe("<ui-section> look", () => {
  it("`size` scales the content's text, not the title's", async () => {
    const plain = await section(`<ui-section label="H">Body</ui-section>`)
    const large = await section(`<ui-section label="H" size="large">Body</ui-section>`)
    const font = (element: Element) => parseFloat(getComputedStyle(element).fontSize)
    expect(font(large.content)).toBeGreaterThan(font(plain.content))
    expect(font(large.heading)).toBe(font(plain.heading))
    const small = await section(`<ui-section label="H" size="small">Body</ui-section>`)
    expect(font(small.content)).toBeLessThan(font(plain.content))
    expect(font(small.heading)).toBe(font(plain.heading))
  })

  it("`height` caps the content, which scrolls", async () => {
    const { content } = await section(
      `<ui-section label="H" height="50px"><p style="height: 300px; margin: 0">Tall</p></ui-section>`
    )
    expect(content.getBoundingClientRect().height).toBeLessThanOrEqual(50)
    expect(content.scrollHeight).toBeGreaterThan(content.clientHeight)
    expect(["auto", "scroll"]).toContain(getComputedStyle(content).overflowY)
  })

  it("`scrolling` caps the content by its word", async () => {
    const tall = `<p style="height: 2000px; margin: 0">Tall</p>`
    const short = await section(`<ui-section label="H" scrolling="very short">${tall}</ui-section>`)
    const long = await section(`<ui-section label="H" scrolling="long">${tall}</ui-section>`)
    expect(short.content.scrollHeight).toBeGreaterThan(short.content.clientHeight)
    expect(short.content.clientHeight).toBeLessThan(long.content.clientHeight)
  })

  it("`loading` sets aria-busy and :state(loading)", async () => {
    const { host, root } = await section(`<ui-section label="H" loading>Body</ui-section>`)
    expect([host, root].some((element) => element.getAttribute("aria-busy") === "true")).toBe(true)
    expect(host.matches(":state(loading)")).toBe(true)
    host.removeAttribute("loading")
    await ElementFixture.tick()
    expect([host, root].some((element) => element.getAttribute("aria-busy") === "true")).toBe(false)
  })

  it("`inverted` sets :state(inverted) and the dark scheme", async () => {
    const { host, root } = await section(`<ui-section label="H" inverted>Body</ui-section>`)
    expect(host.matches(":state(inverted)")).toBe(true)
    expect(getComputedStyle(root).colorScheme).toBe("dark")
  })

  it("`text-align` aligns the title", async () => {
    const { title } = await section(`<ui-section label="H" align="center">Body</ui-section>`)
    const header = title.querySelector<HTMLElement>("[part~=header]")!
    const [bar, text] = [title.getBoundingClientRect(), header.getBoundingClientRect()]
    expect(Math.abs(bar.left + bar.width / 2 - (text.left + text.width / 2))).toBeLessThan(2)
  })
})

describe("<ui-section> sticky", () => {
  /**
   * A 200px scroll frame:  an outer sticky section holding 100px of text, a nested sticky section (600px of
   * text), then 600px more.
   */
  async function frame(attributes = "") {
    const scroller = await ElementFixture.render(
      `<div style="height: 200px; overflow: auto">` +
        `<ui-section id="outer" label="Outer" sticky ${attributes}>` +
        `<p style="height: 100px; margin: 0">A</p>` +
        `<ui-section id="inner" label="Inner" sticky><p style="height: 600px; margin: 0">B</p></ui-section>` +
        `<p style="height: 600px; margin: 0">C</p>` +
        `</ui-section></div>`
    )
    const [outer, inner] = [
      scroller.querySelector<SectionElement>("#outer")!,
      scroller.querySelector<SectionElement>("#inner")!
    ]
    await ElementFixture.settle(scroller)
    return { scroller, outer, inner }
  }

  it("sticks the title bar while the section is on screen, with :state(stuck)", async () => {
    const { scroller, outer } = await frame()
    const { title } = parts(outer)
    expect(getComputedStyle(title).position).toBe("sticky")
    await nextFrame()
    expect(outer.matches(":state(stuck)")).toBe(false)
    scroller.scrollTop = 300
    await expect.poll(() => outer.matches(":state(stuck)")).toBe(true)
    expect(title.getBoundingClientRect().top).toBeCloseTo(scroller.getBoundingClientRect().top, 0)
    scroller.scrollTop = 0
    await expect.poll(() => outer.matches(":state(stuck)")).toBe(false)
  })

  // epic `mockup` T55 (Owen:  "fade the white in as the heading scrolls up to the very top ... not a hard switch")
  // - These tests run with reduced motion, so no fade:  none of the fill until it's stuck.  The fade itself (none of it
  //   3em below, half of it half way, all of it stuck) was measured in Spell UI's Spell site, headless.
  it("`--ui-section-sticky-fill: fade`:  plain in the flow;  stuck, all of its fill", async () => {
    const scroller = await ElementFixture.render(
      `<div style="height: 200px; overflow: auto; --ui-section-sticky-fill: fade; --ui-section-sticky-background: rgb(0 0 255)">` +
        `<div style="height: 300px"></div>` +
        `<ui-section id="faded" label="Faded" sticky><p style="height: 600px; margin: 0">A</p></ui-section>` +
        `<div style="height: 600px"></div></div>`
    )
    const section = scroller.querySelector<SectionElement>("#faded")!
    await ElementFixture.settle(scroller)
    const { title } = parts(section)
    expect(matchMedia("(prefers-reduced-motion: reduce)").matches).toBe(true)
    scroller.scrollTop = 290
    await nextFrame()
    expect(getComputedStyle(title).backgroundColor).toBe("rgba(0, 0, 0, 0)")
    scroller.scrollTop = 400
    await expect.poll(() => section.matches(":state(stuck)")).toBe(true)
    await expect.poll(() => getComputedStyle(title).backgroundColor).toBe("rgb(0, 0, 255)")
  })

  it("stacks a nested sticky title just below its parent's", async () => {
    const { scroller, outer, inner } = await frame()
    scroller.scrollTop = 300
    await expect.poll(() => inner.matches(":state(stuck)")).toBe(true)
    const outerBar = parts(outer).title.getBoundingClientRect()
    await expect
      .poll(() => Math.abs(parts(inner).title.getBoundingClientRect().top - outerBar.bottom))
      .toBeLessThan(1.5)
  })

  it("keeps a top-level stuck title `offset` pixels down", async () => {
    const { scroller, outer, inner } = await frame(`offset="10"`)
    scroller.scrollTop = 300
    await expect.poll(() => outer.matches(":state(stuck)")).toBe(true)
    const top = scroller.getBoundingClientRect().top
    await expect.poll(() => parts(outer).title.getBoundingClientRect().top - top).toBeCloseTo(10, 0)
    const outerBar = parts(outer).title.getBoundingClientRect()
    await expect
      .poll(() => Math.abs(parts(inner).title.getBoundingClientRect().top - outerBar.bottom))
      .toBeLessThan(1.5)
  })

  /*
   * A positioned child with a z-index (a step's arrow, a table's stuck header) scrolls under the stuck title:
   * the title still covers it, even when the page sets the title's z-index low (the docs:  4) or to nothing.
   */
  it.each(["", "--ui-section-z-index: 2", "--ui-section-z-index: 0"])(
    "covers what scrolls under the stuck title, whatever its z-index (%s)",
    async (style) => {
      const scroller = await ElementFixture.render(
        `<div style="height: 200px; overflow: auto; ${style}">` +
          `<ui-section label="Sticky" sticky>` +
          `<div style="height: 100px"></div>` +
          `<div id="climber" style="position: relative; z-index: 50; height: 100px; background: red"></div>` +
          `<div style="height: 600px"></div>` +
          `</ui-section></div>`
      )
      const host = scroller.querySelector<SectionElement>("ui-section")!
      const climber = scroller.querySelector("#climber")!
      await ElementFixture.settle(scroller)
      // the climber's top at the frame's top:  it fills the stuck title's whole box
      scroller.scrollTop = climber.getBoundingClientRect().top - scroller.getBoundingClientRect().top
      await expect.poll(() => host.matches(":state(stuck)")).toBe(true)
      const { title } = parts(host)
      const bar = title.getBoundingClientRect()
      expect(climber.getBoundingClientRect().top).toBeCloseTo(bar.top, 0)
      const [x, y] = [bar.left + bar.width / 2, bar.top + bar.height / 2]
      expect(document.elementFromPoint(x, y)).toBe(host)
      expect(title.contains(host.shadowRoot!.elementFromPoint(x, y))).toBe(true)
    }
  )

  it("never sticks the subhead", async () => {
    const { subhead } = await section(`<ui-section label="H" hint="S" sticky>Body</ui-section>`)
    expect(getComputedStyle(subhead!).position).not.toBe("sticky")
  })
})

////////////////
// ## Groups
////////////////

describe("<ui-sections>", () => {
  /** Render a group;  returns it and its sections by id. */
  async function group(html: string) {
    const host = await ElementFixture.render<DOMElement & { collapsing: boolean }>(html)
    const byId = (id: string) => host.querySelector<SectionElement>(`#${id}`)!
    return { host, byId }
  }

  /** Does `section` fold:  its toggle is a `<button>`? */
  function foldable(section: Element) {
    return parts(section).toggle.localName === "button"
  }

  /** `section`'s box (the shadow `<section>`):  its page rectangle. */
  function box(section: Element) {
    return parts(section).root.getBoundingClientRect()
  }

  it.each([
    ["", "ui sections"],
    ["collapsing", "ui collapsing sections"]
  ])("<ui-sections %s> renders a group box around a slot", async (attributes, classes) => {
    const { host } = await group(`<ui-sections ${attributes}><ui-section label="A">x</ui-section></ui-sections>`)
    const root = host.shadowRoot!.querySelector<HTMLElement>("[part~=group]")!
    expect(root.localName).toBe("div")
    expect(root.className).toBe(classes)
    expect(root.querySelector("slot:not([name])")).not.toBeNull()
  })

  it("`collapsing`:  every section in it folds by default, sub-sections included", async () => {
    const { byId } = await group(
      `<ui-sections collapsing>` +
        `<ui-section id="a" label="A"><ui-section id="b" label="B"><ui-section id="c" label="C">x</ui-section>` +
        `</ui-section></ui-section><ui-section id="d" label="D" open="false">y</ui-section></ui-sections>`
    )
    for (const id of ["a", "b", "c", "d"]) await expect.poll(() => foldable(byId(id))).toBe(true)
    expect(folded(parts(byId("d")).content)).toBe(true)
    await userEvent.click(parts(byId("b")).toggle)
    await ElementFixture.tick()
    await expect.poll(() => byId("b").open).toBe(false)
  })

  it('a section opts out with `collapsible="false"`;  its sub-sections still follow the group', async () => {
    const { byId } = await group(
      `<ui-sections collapsing><ui-section id="a" label="A" collapsible="false" open="false">` +
        `<ui-section id="b" label="B">x</ui-section></ui-section></ui-sections>`
    )
    await expect.poll(() => foldable(byId("b"))).toBe(true)
    expect(foldable(byId("a"))).toBe(false)
    expect(folded(parts(byId("a")).content)).toBe(false)
    expect(byId("a").getAttribute("collapsible")).toBe("false")
  })

  it("a plain group changes nothing:  sections fold only with their own `collapsible`", async () => {
    const { byId } = await group(
      `<ui-sections><ui-section id="a" label="A">x</ui-section>` +
        `<ui-section id="b" label="B" collapsible>y</ui-section></ui-sections>`
    )
    await expect.poll(() => foldable(byId("b"))).toBe(true)
    expect(foldable(byId("a"))).toBe(false)
  })

  it("the NEAREST group decides:  a plain group inside a collapsing one turns the default off", async () => {
    const { byId } = await group(
      `<ui-sections collapsing><ui-section id="a" label="A">` +
        `<ui-sections><ui-section id="b" label="B">x</ui-section></ui-sections></ui-section></ui-sections>`
    )
    await expect.poll(() => foldable(byId("a"))).toBe(true)
    expect(foldable(byId("b"))).toBe(false)
  })

  it("follows `collapsing` set and removed later, and a section moved into the group", async () => {
    const { host, byId } = await group(`<ui-sections><ui-section id="a" label="A">x</ui-section></ui-sections>`)
    expect(foldable(byId("a"))).toBe(false)
    host.toggleAttribute("collapsing", true)
    await ElementFixture.tick()
    await expect.poll(() => foldable(byId("a"))).toBe(true)
    const outside = await ElementFixture.render<SectionElement>(`<ui-section id="moved" label="M">y</ui-section>`)
    expect(foldable(outside)).toBe(false)
    host.append(outside)
    await ElementFixture.tick()
    await expect.poll(() => foldable(outside)).toBe(true)
    host.toggleAttribute("collapsing", false)
    await ElementFixture.tick()
    await expect.poll(() => foldable(byId("a"))).toBe(false)
  })

  it("levels and :state(in-group):  a group is transparent to nesting", async () => {
    const { host, byId } = await group(
      `<ui-section id="outer" label="Outer"><ui-sections id="inner-group" collapsing>` +
        `<ui-section id="a" label="A"><ui-section id="b" label="B">x</ui-section></ui-section>` +
        `</ui-sections></ui-section>`
    )
    await expect.poll(() => parts(byId("a")).heading.localName).toBe("h3")
    await expect.poll(() => parts(byId("b")).heading.localName).toBe("h4")
    expect(byId("a").matches(":state(in-group)")).toBe(true)
    expect(byId("a").matches(":state(nested)")).toBe(true)
    expect(byId("b").matches(":state(in-group)")).toBe(false)
    expect(byId("b").matches(":state(nested)")).toBe(true)
    expect(host.matches(":state(nested)")).toBe(false)
    expect(foldable(host)).toBe(false)
  })

  it("stacks folded sections with no space between;  an open one keeps its space below, not above", async () => {
    const { byId } = await group(
      `<ui-sections collapsing>` +
        `<ui-section id="a" label="A" dividing open="false">x</ui-section>` +
        `<ui-section id="b" label="B" dividing open="false">x</ui-section>` +
        `<ui-section id="c" label="C" dividing>open</ui-section>` +
        `<ui-section id="d" label="D" dividing open="false">x</ui-section>` +
        `</ui-sections>`
    )
    await expect.poll(() => folded(parts(byId("a")).content)).toBe(true)
    const [a, b, c, d] = ["a", "b", "c", "d"].map((id) => box(byId(id)))
    expect(b!.top - a!.bottom).toBeCloseTo(0, 0)
    expect(c!.top - b!.bottom).toBeCloseTo(0, 0)
    expect(d!.top - c!.bottom).toBeCloseTo(24, 0)
  })

  it("keeps the usual space in a plain group, and a section's space around the group", async () => {
    const { host, byId } = await group(
      `<div><p style="margin: 0">Before</p><ui-sections id="g">` +
        `<ui-section id="a" label="A" collapsible open="false">x</ui-section>` +
        `<ui-section id="b" label="B" collapsible open="false">x</ui-section></ui-sections></div>`
    )
    await expect.poll(() => folded(parts(byId("a")).content)).toBe(true)
    expect(box(byId("b")).top - box(byId("a")).bottom).toBeCloseTo(24, 0)
    const before = host.querySelector("p")!.getBoundingClientRect()
    expect(box(byId("a")).top - before.bottom).toBeCloseTo(24, 0)
  })

  it("overlaps stacked boxes' edges:  no doubled border, and the first box stays inside the group", async () => {
    const { host, byId } = await group(
      `<ui-sections collapsing>` +
        `<ui-section id="a" label="A" appearance="styled" open="false">x</ui-section>` +
        `<ui-section id="b" label="B" appearance="styled" open="false">x</ui-section>` +
        `<ui-section id="c" label="C" appearance="styled">open</ui-section>` +
        `</ui-sections>`
    )
    await expect.poll(() => folded(parts(byId("a")).content)).toBe(true)
    const border = parseFloat(getComputedStyle(parts(byId("a")).root).borderBottomWidth)
    expect(border).toBeGreaterThan(0)
    expect(box(byId("a")).bottom - box(byId("b")).top).toBeCloseTo(border, 1)
    expect(box(byId("b")).bottom - box(byId("c")).top).toBeCloseTo(border, 1)
    expect(box(byId("a")).top).toBeCloseTo(host.getBoundingClientRect().top, 1)
  })
})

////////////////
// ## Source
////////////////

describe("<ui-section source>", () => {
  /** Fixture bodies the test server serves. */
  const DIR = "/src/test-helpers/fixtures/sources/bodies"

  /** A section DOM element with its source API. */
  type SourceSection = SectionElement & { load(): Promise<void>; reload(): Promise<void> }

  beforeAll(async () => {
    await UI.load()
  })

  afterEach(() => {
    UI.sources.forget()
    vi.restoreAllMocks()
  })

  /** Count the fetches of `file` from now on. */
  function fetches(file: string) {
    const spy = vi.spyOn(globalThis, "fetch")
    return () => spy.mock.calls.filter(([url]) => typeof url === "string" && url.endsWith(file)).length
  }

  /** Render a source section;  returns it with its parts. */
  async function sourced(html: string) {
    const host = await ElementFixture.render<SourceSection>(html)
    return { host, ...parts(host) }
  }

  it("fetches nothing while folded;  the first unfold fetches once, and shows the body", async () => {
    const count = fetches("body.html")
    const { host, toggle, content } = await sourced(
      `<ui-section label="H" source="${DIR}/body.html" collapsible open="false"><p class="wait">Wait</p></ui-section>`
    )
    await ElementFixture.tick()
    expect(count()).toBe(0)
    expect(host.matches(":state(loaded)")).toBe(false)
    toggle.click()
    await host.load()
    await ElementFixture.tick()
    expect(count()).toBe(1)
    expect(host.matches(":state(loaded)")).toBe(true)
    expect(host.querySelector(":scope > p.body")).not.toBeNull()
    expect(content.hasAttribute("hidden")).toBe(false)
    // folding and unfolding again keeps the body:  no second fetch
    toggle.click()
    await ElementFixture.tick()
    toggle.click()
    await ElementFixture.tick()
    expect(count()).toBe(1)
  })

  it("holds the content box closed while the body is on its way;  a slow one shows the placeholder, loading", async () => {
    let respond!: (response: Response) => void
    vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise<Response>((resolve) => (respond = resolve)))
    const { host, toggle, content, root } = await sourced(
      `<ui-section label="H" source="${DIR}/slow.html" collapsible open="false"><p>Wait</p></ui-section>`
    )
    toggle.click()
    await ElementFixture.tick()
    expect(host.open).toBe(true)
    expect(toggle.getAttribute("aria-expanded")).toBe("true")
    expect(content.getAttribute("hidden")).toBe("until-found")
    // past the hold:  the placeholder shows under the loading look
    await expect.poll(() => content.hasAttribute("hidden"), { timeout: 2000 }).toBe(false)
    expect(root.classList.contains("loading")).toBe(true)
    expect(host.matches(":state(loading)")).toBe(true)
    expect(root.getAttribute("aria-busy")).toBe("true")
    respond(new Response(`<p class="slow">Here</p>`))
    await host.load()
    await ElementFixture.tick()
    expect(host.querySelector("p.slow")).not.toBeNull()
    expect(root.classList.contains("loading")).toBe(false)
    expect(host.matches(":state(loading)")).toBe(false)
  })

  it("replaces the placeholder, keeps slotted title pieces, and announces ui-loaded", async () => {
    const loads: { source: string; content: string }[] = []
    const host = Fixture.render<SourceSection>(
      `<ui-section source="${DIR}/body.html">` +
        `<span slot="label">Title</span><ui-icon slot="icon" name="star"></ui-icon>Text <p>Placeholder</p>` +
        `</ui-section>`
    )
    host.addEventListener("ui-loaded", (event) => loads.push((event as CustomEvent).detail))
    await ElementFixture.settle(host.parentElement!)
    await host.load()
    await ElementFixture.tick()
    expect([...host.children].map((child) => child.localName)).toEqual(["span", "ui-icon", "p", "section"])
    expect(host.textContent).not.toContain("Placeholder")
    expect(host.textContent).not.toContain("Text")
    expect(loads).toEqual([{ source: `${DIR}/body.html`, content: expect.stringContaining("<title>A body</title>") }])
  })

  it("starts unfolded:  loads at once;  page CSS reaches the body (light DOM)", async () => {
    const { host } = await sourced(`<ui-section label="H" source="${DIR}/body.html"></ui-section>`)
    await host.load()
    await ElementFixture.tick()
    expect(host.querySelector("p.body")!.assignedSlot).not.toBeNull()
    expect(host.matches(":state(loaded)")).toBe(true)
  })

  it("points relative URLs where they pointed in the file, keeping each original", async () => {
    const { host } = await sourced(`<ui-section source="${DIR}/body.html"></ui-section>`)
    await host.load()
    const [link, anchor] = host.querySelectorAll("a")
    expect(link!.href).toBe(new URL(`${DIR}/next.html`, location.href).href)
    expect(link!.getAttribute("data-ui-include-href")).toBe("next.html")
    expect(anchor!.getAttribute("href")).toBe("#here")
  })

  it("`select` takes only the first match", async () => {
    const { host } = await sourced(`<ui-section source="${DIR}/body.html" selector="#item"></ui-section>`)
    await host.load()
    expect([...host.children].map((child) => child.id)).toEqual(["item"])
  })

  it("loads when the page sets `open` (a #id link's unfold), with no event", async () => {
    const count = fetches("body.html")
    const { host } = await sourced(
      `<ui-section id="s" label="H" source="${DIR}/body.html" collapsible open="false"></ui-section>`
    )
    const seen = record(host)
    host.setAttribute("open", "")
    await ElementFixture.tick()
    await host.load()
    expect(count()).toBe(1)
    expect(host.querySelector("p.body")).not.toBeNull()
    expect(seen).toEqual([])
  })

  it("`load()` inserts the body while folded, without unfolding", async () => {
    const { host, content } = await sourced(
      `<ui-section label="H" source="${DIR}/body.html" collapsible open="false"></ui-section>`
    )
    await host.load()
    await ElementFixture.tick()
    expect(host.querySelector("p.body")).not.toBeNull()
    expect(host.open).toBe(false)
    expect(content.getAttribute("hidden")).toBe("until-found")
  })

  it("`reload()` fetches again and replaces the body, never doubling it", async () => {
    const count = fetches("body.html")
    const { host } = await sourced(`<ui-section source="${DIR}/body.html"></ui-section>`)
    await host.load()
    expect(count()).toBe(1)
    await host.reload()
    await ElementFixture.tick()
    expect(count()).toBe(2)
    expect(host.querySelectorAll("p.body")).toHaveLength(1)
    expect(host.matches(":state(loaded)")).toBe(true)
  })

  it("`reload()` keeps the open body shown until the new one replaces it:  no blink (the live update)", async () => {
    const { host, content } = await sourced(`<ui-section source="${DIR}/body.html"></ui-section>`)
    await host.load()
    await ElementFixture.tick()
    const reloading = host.reload()
    await ElementFixture.tick()
    expect(content.hasAttribute("hidden")).toBe(false)
    expect(host.querySelector("p.body")).not.toBeNull()
    await reloading
    await ElementFixture.tick()
    expect(content.hasAttribute("hidden")).toBe(false)
    expect(host.querySelectorAll("p.body")).toHaveLength(1)
  })

  it("a missing file:  a cancelable ui-error, :state(error) and an error line;  a cancelled one shows none", async () => {
    const errors: string[] = []
    const host = Fixture.render<SourceSection>(`<ui-section source="${DIR}/missing.html">Wait</ui-section>`)
    host.addEventListener("ui-error", (event) => errors.push((event as CustomEvent).detail.kind))
    await ElementFixture.settle(host.parentElement!)
    await expect(host.load()).rejects.toThrow(/404/)
    await ElementFixture.tick()
    expect(errors).toEqual(["load"])
    expect(host.matches(":state(error)")).toBe(true)
    expect(host.textContent).toContain("Wait")
    const line = host.shadowRoot!.querySelector("[part~=error]")!
    expect(line.textContent).toBe(`Couldn't load ${DIR}/missing.html.`)
    expect(line.getAttribute("role")).toBe("alert")

    const quiet = Fixture.render<SourceSection>(`<ui-section source="${DIR}/missing-too.html"></ui-section>`)
    quiet.addEventListener("ui-error", (event) => event.preventDefault())
    await ElementFixture.settle(quiet.parentElement!)
    await quiet.load().catch(() => undefined)
    await ElementFixture.tick()
    expect(quiet.matches(":state(error)")).toBe(true)
    expect(quiet.shadowRoot!.querySelector("[part~=error]")).toBeNull()
  })

  it("refuses a body holding a source of its own file", async () => {
    const { host } = await sourced(`<ui-section source="${DIR}/loop.html"></ui-section>`)
    await host.load()
    await ElementFixture.settle(host)
    const inner = host.querySelector<SourceSection>("ui-section")!
    await inner.load().catch(() => undefined)
    await ElementFixture.tick()
    expect(inner.matches(":state(error)")).toBe(true)
    expect(inner.querySelector("p.loop")).toBeNull()
  })
})

////////////////
// ## Title bar extras
////////////////

describe("<ui-section> end chevron", () => {
  it('`fold-icon="end"`:  the chevron leaves the button for the far end of the bar, after the actions', async () => {
    const { title, toggle, foldIcon } = await section(
      `<ui-section label="H" collapsible fold-icon="end" style="width: 400px">` +
        `<ui-button slot="actions" size="mini">Edit</ui-button>Body</ui-section>`
    )
    expect(shape(toggle)).toEqual(["span.header"])
    expect(shape(title)).toEqual(["h2.heading", "span.actions", "span.fold icon"])
    expect(foldIcon!.getAttribute("aria-hidden")).toBe("true")
    await expect.poll(() => foldIcon!.querySelector("svg")).not.toBeNull()
    const bar = title.getBoundingClientRect()
    expect(Math.abs(bar.right - foldIcon!.getBoundingClientRect().right)).toBeLessThan(1)
  })

  it("folds on a click on the end chevron, as on the button;  turns while folded", async () => {
    const { host, toggle, foldIcon, content } = await section(
      `<ui-section label="H" collapsible fold-icon="end">Body</ui-section>`
    )
    const seen = record(host)
    await userEvent.click(foldIcon!)
    await ElementFixture.tick()
    expect(seen.map(({ type }) => type)).toEqual(["ui-closing"])
    expect(host.open).toBe(false)
    expect(toggle.getAttribute("aria-expanded")).toBe("false")
    await expect.poll(() => folded(content)).toBe(true)
    await expect.poll(() => getComputedStyle(foldIcon!).rotate).toBe("-90deg")
  })

  it('`fold-icon="start"` and no attribute:  the chevron stays first in the button', async () => {
    for (const html of [`fold-icon="start"`, ""]) {
      const { toggle, title } = await section(`<ui-section label="H" collapsible ${html}>Body</ui-section>`)
      expect(shape(toggle)).toEqual(["span.fold icon", "span.header"])
      expect(shape(title)).toEqual(["h2.heading"])
    }
  })

  it("without `collapsible`:  no chevron anywhere", async () => {
    const { foldIcon } = await section(`<ui-section label="H" fold-icon="end">Body</ui-section>`)
    expect(foldIcon).toBeNull()
  })
})

describe("`badge-place` (epic `data` I127)", () => {
  it('`badge-place="start"`:  the badge right after the title;  the actions and an end chevron still at the far end', async () => {
    const { host, title, header, badge, actions, foldIcon } = await section(
      `<ui-section label="Tasks" badge="3" badge-place="start" collapsible fold-icon="end" style="width: 800px">` +
        `<ui-button slot="actions" size="mini">Edit</ui-button>Body</ui-section>`
    )
    await expect.poll(() => foldIcon!.querySelector("svg")).not.toBeNull()
    expect(host.matches(":state(badge-at-start)")).toBe(true)
    const gap = badge!.getBoundingClientRect().left - header.getBoundingClientRect().right
    // the title bar's gap, a multiple of 4px:  never the far end
    expect(gap).toBeGreaterThan(0)
    expect(gap).toBeLessThanOrEqual(12)
    expect(gap % 4).toBe(0)
    const bar = title.getBoundingClientRect()
    expect(Math.abs(bar.right - foldIcon!.getBoundingClientRect().right)).toBeLessThan(1)
    expect(actions!.getBoundingClientRect().left).toBeGreaterThan(bar.left + bar.width / 2)
  })

  it("its default, `end`:  the badge at the far end, before the actions, as before", async () => {
    for (const html of [`badge-place="end"`, ""]) {
      const { host, header, badge, title } = await section(
        `<ui-section label="Tasks" badge="3" ${html} style="width: 800px">Body</ui-section>`
      )
      expect(host.matches(":state(badge-at-start)")).toBe(false)
      expect(badge!.getBoundingClientRect().left - header.getBoundingClientRect().right).toBeGreaterThan(400)
      expect(Math.abs(title.getBoundingClientRect().right - badge!.getBoundingClientRect().right)).toBeLessThan(1)
    }
  })
})

describe("<ui-section> description tip", () => {
  it("`info`:  a tooltip at the end of the title bar that describes the fold button", async () => {
    const { title, toggle, heading } = await section(
      `<ui-section label="Theme" description="The look of an app." collapsible>Body</ui-section>`
    )
    const tip = title.querySelector<HTMLElement>("[part~=tip]")!
    expect(shape(title)).toEqual(["h2.heading", "span.tip"])
    expect(tip.getAttribute("role")).toBe("tooltip")
    expect(tip.id).toBe("tip")
    expect(tip.textContent).toBe("The look of an app.")
    expect(toggle.getAttribute("aria-describedby")).toBe("tip")
    expect(heading.hasAttribute("aria-describedby")).toBe(false)
  })

  it("not collapsible:  the tip describes the heading", async () => {
    const { heading, toggle } = await section(`<ui-section label="H" description="Tip">Body</ui-section>`)
    expect(heading.getAttribute("aria-describedby")).toBe("tip")
    expect(toggle.hasAttribute("aria-describedby")).toBe(false)
  })

  it("is hidden until the pointer is on the title, or the fold button has keyboard focus", async () => {
    const { host, title, toggle } = await section(
      `<ui-section label="H" description="Tip" collapsible>Body</ui-section><button>after</button>`
    )
    const tip = title.querySelector<HTMLElement>("[part~=tip]")!
    expect(getComputedStyle(tip).visibility).toBe("hidden")
    await userEvent.hover(toggle)
    await expect.poll(() => getComputedStyle(tip).visibility).toBe("visible")
    expect(tip.getBoundingClientRect().top).toBeGreaterThanOrEqual(title.getBoundingClientRect().bottom)
    await userEvent.unhover(toggle)
    await expect.poll(() => getComputedStyle(tip).visibility).toBe("hidden")
    host.focus()
    await userEvent.tab()
    await expect.poll(() => getComputedStyle(tip).visibility).toBe("visible")
  })

  it('`slot="description"` is the rich version;  the tip appears when the slot gains a child', async () => {
    const { host } = await section(`<ui-section label="H">Body</ui-section>`)
    expect(parts(host).title.querySelector("[part~=tip]")).toBeNull()
    const rich = document.createElement("span")
    rich.slot = "description"
    rich.innerHTML = "A <b>theme</b> is a look."
    host.append(rich)
    await expect.poll(() => parts(host).title.querySelector("[part~=tip]")).not.toBeNull()
    expect(rich.assignedSlot!.closest("[part~=tip]")).not.toBeNull()
    expect(parts(host).heading.getAttribute("aria-describedby")).toBe("tip")
  })

  it("`--ui-section-tip-*` tokens reach the tip", async () => {
    const { title } = await section(
      `<ui-section label="H" description="Tip" style="--ui-section-tip-background: rgb(1, 2, 3); ` +
        `--ui-section-tip-color: rgb(4, 5, 6); --ui-section-tip-width: 100px">Body</ui-section>`
    )
    expect(getComputedStyle(title.querySelector("[part~=tip]")!)).toMatchObject({
      backgroundColor: "rgb(1, 2, 3)",
      color: "rgb(4, 5, 6)",
      maxWidth: "100px"
    })
  })
})

////////////////
// ## Errors
////////////////

describe("<ui-section> when its render throws", () => {
  it("shows its children in a bare `<slot>`", async () => {
    const { host } = await section(`<ui-section label="H" collapsible>Body</ui-section>`)
    await ElementFixture.breakRender(host)
    expect(host.matches(":state(errored)")).toBe(true)
    expect(host.shadowRoot!.firstElementChild?.localName).toBe("slot")
  })
})

////////////////
// ## Accessibility
////////////////

describe("<ui-section> accessibility", () => {
  it.each(Object.keys(EXAMPLES))("axe passes on %s", async (path) => {
    const root = await ElementFixture.render(EXAMPLES[path]!)
    // `heading-order` off:  the examples' `<h4>` labels sit between top-level sections' `<h2>`s,
    // an artifact of the fragments (on a page they'd come under an `h1`), not of the component
    await expectAccessible(root, { rules: { "heading-order": { enabled: false } } })
  })
})

describe("<ui-section> its words:  `<ui-field>`'s (epic `property-editor` P10)", () => {
  it("the old ones are gone (epic `repo-split` Q45):  `header`, `subhead`, `info`, attributes or slots, show nothing", async () => {
    const plain = await section(`<ui-section header="Title" subhead="Sub" info="Tip">Body</ui-section>`)
    expect(plain.header.textContent).toBe("")
    expect(plain.subhead).toBeNull()
    expect(plain.title.querySelector("[part~=tip]")).toBeNull()
    const rich = await section(`<ui-section><b slot="header">Rich</b>Body</ui-section>`)
    expect(rich.host.querySelector("[slot=header]")!.assignedSlot).toBeNull()
  })

  it("`ui-closing` / `ui-opening`, then `ui-closed` / `ui-opened` once it has folded", async () => {
    const { host, toggle } = await section(`<ui-section label="H" collapsible>Body</ui-section>`)
    const seen = record(host, ["ui-closing", "ui-closed", "ui-opening", "ui-opened"])
    await userEvent.click(toggle)
    await ElementFixture.tick()
    await userEvent.click(toggle)
    await ElementFixture.tick()
    await expect
      .poll(() => seen.map(({ type }) => type))
      .toEqual(["ui-closing", "ui-closed", "ui-opening", "ui-opened"])
  })

  it("`ui-closed` too when the page folds it", async () => {
    const { host } = await section(`<ui-section label="H" collapsible>Body</ui-section>`)
    const seen = record(host, ["ui-closed", "ui-opened"])
    host.open = false
    await expect.poll(() => seen.map(({ type, event }) => [type, event.detail.open])).toEqual([["ui-closed", false]])
  })

  it(":state(in-section) and :state(in-sections), the part's own, beside :state(nested) and :state(in-group)", async () => {
    const { host } = await section(
      `<ui-section label="A"><ui-sections><ui-section id="b" label="B">x</ui-section></ui-sections></ui-section>`
    )
    const b = host.querySelector("#b")!
    await expect.poll(() => b.matches(":state(in-sections)")).toBe(true)
    expect(b.matches(":state(in-group)")).toBe(true)
    // `nested` counts a section around it through the group;  the part's `in-section` only one directly around
    expect(b.matches(":state(nested)")).toBe(true)
    expect(b.matches(":state(in-section)")).toBe(false)
  })
})

////////////////
// ## Parent
////////////////

describe("<ui-section parent>", () => {
  afterEach(() => {
    ParentLink.reset()
    vi.restoreAllMocks()
  })

  it("nests in the section it names, in page order:  its level, nesting and folding follow", async () => {
    const page = await ElementFixture.render(
      `<div><ui-section id="flat-outer" label="Outer"><p>Own</p></ui-section>` +
        `<ui-section parent="flat-outer" label="A" collapsible><p>A's</p></ui-section>` +
        `<ui-section parent="flat-a" id="flat-b" label="B"></ui-section>` +
        `<ui-section parent="flat-outer" id="flat-a" label="C"></ui-section></div>`
    )
    await joined(page)
    const outer = page.querySelector<SectionElement>("#flat-outer")!
    expect([...outer.children].map((child) => child.getAttribute("label") ?? child.localName)).toEqual(["p", "A", "C"])
    const nested = outer.querySelector<SectionElement>("[label=A]")!
    expect(nested.matches(":state(nested)")).toBe(true)
    expect(parts(nested).heading.localName).toBe("h3")
    // a section nests in a joined one:  B in C (id `flat-a`), one level down
    const deepest = page.querySelector<SectionElement>("#flat-b")!
    expect(deepest.parentElement!.id).toBe("flat-a")
    expect(parts(deepest).heading.localName).toBe("h4")
    // folding works as for a nested one
    parts(nested).toggle.click()
    await ElementFixture.tick()
    expect(nested.open).toBe(false)
  })

  it("joins a <ui-sections> group;  warns ONCE for an id no element has", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    const page = await ElementFixture.render(
      `<div><ui-sections id="flat-group" collapsing></ui-sections>` +
        `<ui-section parent="flat-group" label="In"></ui-section>` +
        `<ui-section parent="no-such-section" label="X"></ui-section>` +
        `<ui-section parent="no-such-section" label="Y"></ui-section></div>`
    )
    await joined(page)
    const inGroup = page.querySelector<SectionElement>("[label=In]")!
    expect(inGroup.parentElement!.id).toBe("flat-group")
    expect(inGroup.matches(":state(in-group)")).toBe(true)
    expect(warn.mock.calls.filter(([message]) => String(message).includes("no-such-section"))).toHaveLength(1)
    expect(page.querySelectorAll(":scope > ui-section")).toHaveLength(2)
  })
})

////////////////
// ## The stack (`sticky="stack"`) and the drawer
////////////////

describe("<ui-section sticky=stack>", () => {
  /** Three closed-or-open nested sections in a stacked one, each in a wrapper of its own, as a notebook's cells. */
  const STACK = `
    <ui-section id="top" label="Top" sticky="stack">
      <div slot="actions"><ui-button>Act</ui-button></div>
      <div><!-- a cell that draws nothing --></div>
      <div><div><ui-section id="a" label="A" sticky="stack" collapsible open="false">a</ui-section></div></div>
      <div><ui-section id="b" label="B" sticky="stack" collapsible open="false">b</ui-section></div>
      <div><ui-section id="c" label="C" sticky="stack" collapsible>c</ui-section></div>
      <p>Between</p>
      <ui-section id="d" label="D" sticky="stack" collapsible open="false">d</ui-section>
    </ui-section>`

  /** Is `element` in each of `states`, and none of the others of the stack's? */
  function states(element: Element) {
    return ["stacked", "tucked", "tucks", "after-closed", "joins-above", "joins-below"].filter((state) =>
      element.matches(`:state(${state})`)
    )
  }

  it("finds each nested section's place past wrappers:  tucked first, closed ones joined, an open one after them", async () => {
    const { host } = await section(STACK)
    const [a, b, c, d] = ["#a", "#b", "#c", "#d"].map((id) => host.querySelector(id)!)
    await expect.poll(() => states(host)).toEqual(["stacked", "tucks"])
    await expect.poll(() => states(a!)).toEqual(["stacked", "tucked", "joins-below"])
    expect(states(b!)).toEqual(["stacked", "after-closed", "joins-above"])
    expect(states(c!)).toEqual(["stacked", "after-closed"])
    // a paragraph stands between C and D
    expect(states(d!)).toEqual(["stacked"])
  })

  it("splits the group where one opens, and joins it again as it closes", async () => {
    const { host } = await section(STACK)
    const [a, b] = ["#a", "#b"].map((id) => host.querySelector<SectionElement>(id)!)
    await expect.poll(() => states(a!)).toContain("joins-below")
    b!.open = true
    await expect.poll(() => states(a!)).toEqual(["stacked", "tucked"])
    expect(states(b!)).toEqual(["stacked", "after-closed"])
    b!.open = false
    await expect.poll(() => states(a!)).toContain("joins-below")
  })

  it("draws the group flush, round only at its ends", async () => {
    const { host } = await section(STACK)
    const [a, b] = ["#a", "#b"].map((id) => parts(host.querySelector(id)!).title)
    await expect.poll(() => getComputedStyle(a!).borderBottomLeftRadius).toBe("0px")
    expect(getComputedStyle(a!).borderTopLeftRadius).toBe("0px") // tucked under Top
    expect(getComputedStyle(b!).borderTopLeftRadius).toBe("0px")
    expect(getComputedStyle(b!).borderBottomLeftRadius).not.toBe("0px")
    expect(Math.round(b!.getBoundingClientRect().top - a!.getBoundingClientRect().bottom)).toBe(0)
  })

  it("a plain `sticky` section right inside a stack joins it, past plain wrappers;  inside another element, it doesn't", async () => {
    const { host } = await section(
      `<ui-section label="Top" sticky="stack">
        <div><ui-section id="joins" label="J" sticky>j</ui-section></div>
        <ui-segment><ui-section id="plain" label="P" sticky>p</ui-section></ui-segment>
      </ui-section>`
    )
    await expect.poll(() => states(host)).toContain("stacked")
    await expect.poll(() => states(host.querySelector("#joins")!)).toContain("stacked")
    expect(states(host.querySelector("#plain")!)).toEqual([])
  })
})

describe("<ui-section appearance=drawer>", () => {
  it("draws its content as a tinted panel under a raised title, the title's foot round while closed", async () => {
    const { host, title, content } = await section(
      `<ui-section label="Settings" appearance="drawer" collapsible>Body</ui-section>`
    )
    await expect.poll(() => getComputedStyle(content).backgroundColor).not.toBe("rgba(0, 0, 0, 0)")
    expect(getComputedStyle(title).boxShadow).not.toBe("none")
    expect(getComputedStyle(title).borderBottomLeftRadius).toBe("0px")
    host.open = false
    await expect.poll(() => getComputedStyle(title).borderBottomLeftRadius).not.toBe("0px")
  })
})

/** Let flat elements join their containers, and the containers hear of it. */
async function joined(page: Element) {
  await ElementFixture.tick()
  await ElementFixture.settle(page)
  await ElementFixture.tick()
}

describe("<ui-section hide-empty>", () => {
  afterEach(() => Fixture.cleanup?.())

  it("hides while nothing's in it to see, and shows as soon as something is", async () => {
    const { host } = await section(`<ui-section label="Films" hide-empty> </ui-section>`)
    expect(host.matches(":state(empty)")).toBe(true)
    expect(getComputedStyle(host).display).toBe("none")
    host.append(document.createElement("ui-loader"))
    await vi.waitFor(() => expect(host.matches(":state(empty)")).toBe(false))
    expect(getComputedStyle(host).display).not.toBe("none")
    host.replaceChildren(document.createComment(""), document.createTextNode("  "))
    await vi.waitFor(() => expect(host.matches(":state(empty)")).toBe(true))
  })

  it("a selector narrows what counts", async () => {
    const { host } = await section(`<ui-section label="Films" hide-empty="ui-label"><p>nothing yet</p></ui-section>`)
    await vi.waitFor(() => expect(host.matches(":state(empty)")).toBe(true))
    host.querySelector("p")!.append(document.createElement("ui-label"))
    await vi.waitFor(() => expect(host.matches(":state(empty)")).toBe(false))
  })

  it("without hide-empty, an empty section shows", async () => {
    const { host } = await section(`<ui-section label="Films"></ui-section>`)
    expect(host.matches(":state(empty)")).toBe(false)
  })
})
