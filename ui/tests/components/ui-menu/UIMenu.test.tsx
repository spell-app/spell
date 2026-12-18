import { userEvent } from "vite-plus/test/browser"
import { describe, expect, it, onTestFinished } from "vite-plus/test"

import { expectAccessible } from "spell/test-helpers/A11y"

import { ElementFixture } from "spell/test-helpers/ElementFixture"
import type { DOMElement } from "spell/element"

import "spell/ui/components/ui-action"
import "spell/ui/components/ui-menu"
import "spell/ui/components/ui-parts"
import "spell/ui/components/ui-icon"
import "spell/ui/components/ui-segment"
import "spell/ui/components/ui-dropdown"

/** Element-markup rewrites of every example, by path. */
const EXAMPLES = import.meta.glob<string>("/src/components/ui-menu/examples/elements/*.html", {
  query: "?raw",
  import: "default",
  eager: true
})

/** Three link items, the second selected. */
const LINKS =
  `<ui-item link="#a">A</ui-item>` + `<ui-item link="#b" selected>B</ui-item>` + `<ui-item link="#c">C</ui-item>`

/** Render one `<ui-menu>`;  returns it, its root and its item DOM elements. */
async function menu(attributes = "", items = LINKS) {
  const host = await ElementFixture.render<DOMElement>(`<ui-menu aria-label="Test" ${attributes}>${items}</ui-menu>`)
  const root = host.shadowRoot!.querySelector<HTMLElement>("[part~=menu]")!
  return { host, root, items: [...host.querySelectorAll<DOMElement>("ui-item")] }
}

/** An item DOM element's `[part~=item]` box. */
function boxOf(item: Element): HTMLElement {
  return item.shadowRoot!.querySelector<HTMLElement>("[part~=item]")!
}

/** Computed style of an item's box. */
function styleOf(item: Element) {
  return getComputedStyle(boxOf(item))
}

/** Width of the box `bar()` renders a menu in. */
const WIDTH = 800

/** Three link items of very different widths, the second selected. */
const UNEVEN =
  `<ui-item link="#a">A</ui-item>` +
  `<ui-item link="#b" selected>A much longer item</ui-item>` +
  `<ui-item link="#c">C</ui-item>`

/** Render one `<ui-menu>` in a `WIDTH`-wide box;  returns it, its root and its item DOM elements. */
async function bar(attributes = "", items = LINKS) {
  const box = await ElementFixture.render(
    `<div style="width: ${WIDTH}px"><ui-menu aria-label="Test" ${attributes}>${items}</ui-menu></div>`
  )
  const host = box.querySelector<DOMElement>("ui-menu")!
  const root = host.shadowRoot!.querySelector<HTMLElement>("[part~=menu]")!
  return { host, root, items: [...host.querySelectorAll<DOMElement>("ui-item")] }
}

/** Width from the first item box's left edge to the last one's right edge. */
function span(items: Element[]): number {
  return boxOf(items.at(-1)!).getBoundingClientRect().right - boxOf(items[0]!).getBoundingClientRect().left
}

/** `value` (a CSS colour, tokens allowed) as computed on a probe in the document. */
function colorOf(value: string): string {
  const probe = document.createElement("span")
  probe.style.color = value
  document.body.append(probe)
  const color = getComputedStyle(probe).color
  probe.remove()
  return color
}

////////////////
// ## Classes
////////////////

describe("<ui-menu> classes", () => {
  it.each([
    ["", "ui menu"],
    ['size="large"', "ui large menu"],
    ['size="medium"', "ui menu"],
    ['color="red"', "ui red menu"],
    ['appearance="secondary pointing"', "ui secondary pointing menu"],
    ['appearance="pointing"', "ui pointing menu"],
    ['appearance="tabular"', "ui tabular menu"],
    ['appearance="text" direction="vertical"', "ui vertical text menu"],
    ["pagination", "ui pagination menu"],
    ["icon", "ui icon menu"],
    ["labeled", "ui labeled icon menu"],
    ['fluid stackable appearance="borderless"', "ui fluid stackable borderless menu"],
    ['padding="compact" centered wrapping wrap', "ui compact centered wrapped wrapping menu"],
    ["inverted", "ui inverted menu"],
    ['appearance="link"', "ui link menu"],
    ['padding="none-x"', "ui horizontally fitted menu"],
    ['attach-to="both"', "ui attached menu"],
    ['attach-to="top"', "ui top attached menu top-attached"],
    ['fixed="bottom"', "ui bottom fixed menu bottom-fixed"],
    ['items="3"', "ui three item menu"],
    ['items="equal"', "ui equal width menu equal-width"],
    ["interactive", "ui menu"],
    ['appearance="segmented"', "ui segmented menu"],
    ['appearance="tabular"', "ui tabular menu"],
    // the new spelling wins over an old switch written beside it (`AttributeSpec.replaces`)
    ['appearance="pointing" secondary', "ui pointing menu"],
    ['appearance="pointing secondary"', "ui pointing secondary menu"],
    ["equal", "ui equal menu"]
  ])("<ui-menu %s>", async (attributes, classes) => {
    const { root } = await menu(attributes)
    expect(root.className).toBe(classes)
  })
})

////////////////
// ## Semantics
////////////////

describe("<ui-menu> semantics", () => {
  it("is a <nav> landmark named by the DOM element's aria-label", async () => {
    const { host, root } = await menu()
    expect(root.localName).toBe("nav")
    expect(root.getAttribute("aria-label")).toBe("Test")
    host.removeAttribute("aria-label")
    await expect.poll(() => root.hasAttribute("aria-label")).toBe(false)
  })

  it("renders link items as <a href>, the selected one aria-current=page", async () => {
    const { items } = await menu()
    const [a, b] = items.map(boxOf)
    expect(a).toMatchObject({ localName: "a", className: "item", ariaCurrent: null })
    expect(a!.getAttribute("href")).toBe("#a")
    expect(b!.className).toBe("active item")
    expect(b!.getAttribute("aria-current")).toBe("page")
    expect(items[1]!.matches(":state(selected)")).toBe(true)
    for (const item of items) {
      expect(item.matches(":state(in-menu)")).toBe(true)
      expect(item.internals.role).toBeNull()
    }
  })

  it("accepts `active` as an alias of `selected`", async () => {
    const { items } = await menu("", `<ui-item link="#x" active>X</ui-item><ui-item link="#y" active="no">Y</ui-item>`)
    expect(boxOf(items[0]!).className).toBe("active item")
    expect(boxOf(items[0]!).getAttribute("aria-current")).toBe("page")
    expect(boxOf(items[1]!).className).toBe("item")
  })

  it("renders a plain item as a <div>, a `link` item as a <button>, a header item as a bold <div>", async () => {
    const { items } = await menu(
      "",
      `<ui-item>Plain</ui-item><ui-item appearance="link" selected>Action</ui-item><ui-item kind="header">Head</ui-item>`
    )
    const [plain, action, header] = items.map(boxOf)
    expect(plain!.localName).toBe("div")
    expect(action).toMatchObject({
      localName: "button",
      type: "button",
      className: "active link item",
      ariaCurrent: "true"
    })
    expect(header!.localName).toBe("div")
    expect(header!.className).toBe("header item")
    expect(getComputedStyle(header!).fontWeight).toBe("700")
  })

  it("makes every item a <button> in a `link` or `pagination` menu", async () => {
    for (const attributes of ['appearance="link"', "pagination"]) {
      const { items } = await menu(attributes, `<ui-item>1</ui-item><ui-item link="#2">2</ui-item>`)
      expect(boxOf(items[0]!).localName).toBe("button")
      expect(boxOf(items[1]!).localName).toBe("a")
    }
  })

  it("renders a disabled link without href, aria-disabled", async () => {
    const { items } = await menu(
      "",
      `<ui-item link="#x" disabled>X</ui-item><ui-item appearance="link" disabled>Y</ui-item>`
    )
    const [link, button] = items.map(boxOf)
    expect(link).toMatchObject({ localName: "a", className: "disabled item", ariaDisabled: "true" })
    expect(link!.hasAttribute("href")).toBe(false)
    expect((button as HTMLButtonElement).disabled).toBe(true)
  })

  it("names an icon-only item with the DOM element's aria-label", async () => {
    const { items } = await menu("icon", `<ui-item link="#g" icon="gamepad" aria-label="Games"></ui-item>`)
    const box = boxOf(items[0]!)
    expect(box.getAttribute("aria-label")).toBe("Games")
    expect(box.querySelector("[part~=icon]")).not.toBeNull()
  })

  it.each([
    ["", "Inbox"],
    ['direction="vertical" appearance="text"', ""]
  ])(
    "<ui-menu %s> draws an item's `icon` shorthand 1em high (the glyph is the icon slot's fallback)",
    async (attributes, text) => {
      const { items } = await menu(attributes, `<ui-item link="#i" icon="inbox" aria-label="Inbox">${text}</ui-item>`)
      const icon = boxOf(items[0]!).querySelector("[part~=icon]")!
      await expect.poll(() => icon.querySelector("svg path")).not.toBeNull()
      const glyph = icon.querySelector("svg")!.getBoundingClientRect()
      expect(glyph.height).toBeCloseTo(16, 0)
      expect(glyph.width).toBeGreaterThan(0)
    }
  )

  it("keeps a top-level menu's 1em vertical margins by its DOM element's position (the root is an only child)", async () => {
    const holder = await ElementFixture.render(
      `<div><h4>Heading</h4><ui-menu aria-label="A">${LINKS}</ui-menu><ui-menu aria-label="B">${LINKS}</ui-menu></div>`
    )
    const [first, second] = [...holder.querySelectorAll<DOMElement>("ui-menu")].map((host) =>
      getComputedStyle(host.shadowRoot!.querySelector("[part~=menu]")!)
    )
    expect([first!.marginTop, first!.marginBottom]).toEqual(["16px", "16px"])
    expect([second!.marginTop, second!.marginBottom]).toEqual(["16px", "0px"])
  })

  it("a nested SEGMENTED menu is no sub-menu:  a control of its own, with its own look (the editor's modes)", async () => {
    const { host } = await menu(
      "",
      `<ui-item><ui-menu appearance="segmented"><ui-item selected>A</ui-item><ui-item>B</ui-item></ui-menu></ui-item>`
    )
    const segmented = host.querySelector<DOMElement>("ui-menu")!
    expect(segmented.matches(":state(in-menu)")).toBe(false)
    const root = segmented.shadowRoot!.querySelector<HTMLElement>("[part~=menu]")!
    expect(root.classList.contains("segmented")).toBe(true)
  })

  it("renders a nested <ui-menu> as a sub-menu:  no `ui`, its position, its items owned", async () => {
    const { host } = await menu(
      "",
      `<ui-item link="#a">A</ui-item><ui-menu position="right"><ui-item link="#b">B</ui-item></ui-menu>`
    )
    const sub = host.querySelector<DOMElement>("ui-menu")!
    const root = sub.shadowRoot!.querySelector<HTMLElement>("[part~=menu]")!
    expect(root.localName).toBe("div")
    expect(root.className).toBe("right menu")
    expect(sub.matches(":state(in-menu)")).toBe(true)
    const item = sub.querySelector<DOMElement>("ui-item")!
    expect(item.matches(":state(in-menu)")).toBe(true)
    expect(boxOf(item).localName).toBe("a")
    // a right sub-menu floats to the end:  its item sits right of the first
    expect(boxOf(item).getBoundingClientRect().left).toBeGreaterThan(
      boxOf(host.querySelector("ui-item")!).getBoundingClientRect().right + 50
    )
  })

  it("owns a <ui-header> inside an item (a vertical menu's sub header)", async () => {
    const { host } = await menu('direction="vertical"', `<ui-item><ui-header>Products</ui-header></ui-item>`)
    const header = host.querySelector<DOMElement>("ui-header")!
    await expect.poll(() => header.matches(":state(in-menu)")).toBe(true)
    const box = header.shadowRoot!.querySelector<HTMLElement>("[part~=header]")!
    expect(box.className).toBe("header")
    expect(getComputedStyle(box).marginBottom).toBe("8px")
  })

  it("leaves a dropdown's items to the dropdown (a barrier)", async () => {
    const { host } = await menu(
      "",
      `<ui-item><ui-dropdown label="Lang" aria-label="Lang"><ui-item value="en">English</ui-item></ui-dropdown></ui-item>`
    )
    const option = host.querySelector("ui-dropdown ui-item") as DOMElement
    expect(option.matches(":state(in-menu)")).toBe(false)
    expect(option.shadowRoot!.querySelector("[part~=item]")).toBeNull()
  })
})

////////////////
// ## Owner tokens reach the items
////////////////

describe("<ui-menu> owner tokens reach the items", () => {
  it("adopts UIMenu.css into each item", async () => {
    const { items } = await menu()
    expect(items[0]!.shadowRoot!.adoptedStyleSheets.length).toBeGreaterThan(1)
    expect(styleOf(items[0]!).display).toBe("flex")
    expect(styleOf(items[1]!).backgroundColor).not.toBe("rgba(0, 0, 0, 0)")
  })

  it("stacks items in a vertical menu, with a top divider", async () => {
    const { items } = await menu('direction="vertical"')
    expect(styleOf(items[0]!).display).toBe("block")
    expect(getComputedStyle(boxOf(items[1]!), "::before").height).toBe("1px")
    expect(getComputedStyle(boxOf(items[0]!), "::before").display).toBe("none")
  })

  it('a dashed divider item (`appearance="dashed"`):  2px dashed, the strong border colour, across a column, upright in a row', async () => {
    const items = `<ui-item>A</ui-item><ui-item kind="divider" appearance="dashed"></ui-item><ui-item kind="divider"></ui-item><ui-item>B</ui-item>`
    const column = await menu('direction="vertical"', items)
    const [dashed, plain] = [styleOf(column.items[1]!), styleOf(column.items[2]!)]
    // border-box:  its size is the line's alone
    expect([dashed.borderTopStyle, dashed.borderTopWidth, dashed.height]).toEqual(["dashed", "2px", "2px"])
    expect(dashed.borderTopColor).not.toBe(plain.backgroundColor)
    expect(plain.borderTopStyle).toBe("none")
    const row = await menu("", items)
    const upright = styleOf(row.items[1]!)
    expect([upright.borderInlineStartStyle, upright.borderInlineStartWidth, upright.width]).toEqual([
      "dashed",
      "2px",
      "2px"
    ])
  })

  it("underlines the active item of a secondary pointing menu", async () => {
    const { items } = await menu('appearance="secondary pointing"')
    expect(styleOf(items[1]!).borderBottomWidth).toBe("2px")
    expect(styleOf(items[1]!).fontWeight).toBe("700")
    expect(getComputedStyle(boxOf(items[1]!), "::after").display).toBe("none")
  })

  it("points at the content from the active item of a pointing menu", async () => {
    const { items } = await menu('appearance="pointing"')
    expect(getComputedStyle(boxOf(items[1]!), "::after").display).toBe("block")
    expect(getComputedStyle(boxOf(items[0]!), "::after").display).toBe("none")
  })

  it("draws tabs in a tabular menu", async () => {
    const { items } = await menu('appearance="tabular"')
    const active = styleOf(items[1]!)
    expect(active.borderTopWidth).toBe("1px")
    expect(active.marginBottom).toBe("-1px")
    expect(styleOf(items[0]!).borderTopWidth).toBe("2px")
  })

  it("paints the active item in the menu's colour, or its own", async () => {
    const { items } = await menu('color="red"')
    const red = styleOf(items[1]!).color
    const { items: plain } = await menu()
    expect(red).not.toBe(styleOf(plain[1]!).color)
    const { items: own } = await menu("", `<ui-item link="#x" color="red" selected>X</ui-item>`)
    expect(boxOf(own[0]!).className).toBe("red active ui-red item")
    expect(styleOf(own[0]!).color).toBe(red)
  })

  it("inverts:  the dark scheme reaches the items", async () => {
    const { root, items } = await menu("inverted")
    expect(getComputedStyle(root).colorScheme).toBe("dark")
    expect(styleOf(items[0]!).colorScheme).toBe("dark")
  })

  it("follows a dark page;  resets to light only inside something inverted", async () => {
    const page = await ElementFixture.render<HTMLElement>(
      `<div class="ui-dark"><ui-menu aria-label="A" appearance="secondary">${LINKS}</ui-menu>` +
        `<ui-segment inverted><ui-menu aria-label="B">${LINKS}</ui-menu></ui-segment></div>`
    )
    const [plain, nested] = [...page.querySelectorAll<DOMElement>("ui-menu")].map((host) =>
      host.shadowRoot!.querySelector<HTMLElement>("[part~=menu]")!
    )
    expect(getComputedStyle(plain!).colorScheme).toBe("dark")
    expect(styleOf(page.querySelector("ui-item")!).colorScheme).toBe("dark")
    expect(getComputedStyle(nested!).colorScheme).toBe("light")
  })

  it("divides the width evenly with `items`", async () => {
    const { root, items } = await menu('items="3"')
    const width = root.getBoundingClientRect().width
    expect(boxOf(items[0]!).getBoundingClientRect().width).toBeCloseTo(width / 3, -1)
  })

  it("follows an owner attribute change:  `link` turns plain items into buttons and back", async () => {
    const { host, items } = await menu("", `<ui-item>X</ui-item>`)
    expect(boxOf(items[0]!).localName).toBe("div")
    host.setAttribute("appearance", "link")
    await expect.poll(() => boxOf(items[0]!).localName).toBe("button")
    host.removeAttribute("appearance")
    await expect.poll(() => boxOf(items[0]!).localName).toBe("div")
  })
})

////////////////
// ## Tokens from outside
////////////////

describe("<ui-menu> tokens from outside", () => {
  /** An item's top padding. */
  function padding(item: Element): string {
    return styleOf(item).paddingTop
  }

  it("takes a token set on the DOM element, reaching its items", async () => {
    const { items } = await menu(`style="--ui-menu-item-padding: 20px"`)
    expect(padding(items[1]!)).toBe("20px")
  })

  it("takes a token set on an ANCESTOR", async () => {
    const wrapper = await ElementFixture.render(
      `<section style="--ui-menu-item-padding: 20px"><ui-menu aria-label="Test">${LINKS}</ui-menu></section>`
    )
    expect(padding(wrapper.querySelector("ui-item")!)).toBe("20px")
  })

  it("takes a token set through `::part(menu)`", async () => {
    const wrapper = await ElementFixture.render(
      `<div><style>.themed::part(menu) { --ui-menu-item-padding: 20px }</style>` +
        `<ui-menu class="themed" aria-label="Test">${LINKS}</ui-menu></div>`
    )
    expect(padding(wrapper.querySelector("ui-item")!)).toBe("20px")
  })

  it("takes a token set on `:root`", async () => {
    document.documentElement.style.setProperty("--ui-menu-item-padding", "20px")
    onTestFinished(() => {
      document.documentElement.style.removeProperty("--ui-menu-item-padding")
    })
    const { items } = await menu()
    expect(padding(items[1]!)).toBe("20px")
  })

  it("variations:  `secondary` swaps the padding, winning over the base token;  corners derive from the radius", async () => {
    const secondary = await menu('appearance="secondary" style="--ui-menu-item-padding: 20px"')
    expect(padding(secondary.items[1]!)).not.toBe("20px")
    const { root, items } = await menu(`style="--ui-menu-radius: 10px"`)
    expect(getComputedStyle(root).borderTopLeftRadius).toBe("10px")
    expect(styleOf(items[0]!).borderTopLeftRadius).toBe("10px")
    expect(styleOf(items[0]!).borderTopRightRadius).toBe("0px")
  })

  it("the bar's own tokens:  margin, min height, font family;  items' case, tracking and min height", async () => {
    const holder = await ElementFixture.render(
      `<div style="letter-spacing: 3px"><h4>Heading</h4>` +
        `<ui-menu aria-label="A" style="--ui-menu-margin: 5px; --ui-menu-min-height: 0px; ` +
        `--ui-menu-font-family: monospace; --ui-menu-item-transform: uppercase; --ui-menu-item-min-height: 40px">` +
        `${LINKS}</ui-menu><p>After</p></div>`
    )
    const host = holder.querySelector("ui-menu")!
    const root = getComputedStyle(host.shadowRoot!.querySelector("[part~=menu]")!)
    expect([root.marginTop, root.marginBottom, root.minHeight]).toEqual(["5px", "5px", "0px"])
    expect(root.fontFamily).toBe("monospace")
    const item = styleOf(host.querySelector("ui-item")!)
    expect([item.textTransform, item.minHeight]).toEqual(["uppercase", "40px"])
    // no `--ui-menu-item-letter-spacing`:  the item inherits the page's, as before
    expect(item.letterSpacing).toBe("3px")
    host.setAttribute("style", "--ui-menu-item-letter-spacing: 1px")
    await expect.poll(() => styleOf(host.querySelector("ui-item")!).letterSpacing).toBe("1px")
  })

  it("a header item's own box and type:  padding, family, weight, tracking", async () => {
    const { items } = await menu(
      `vertical style="--ui-menu-header-padding: 0px 12px 6px; --ui-menu-header-font-family: monospace; ` +
        `--ui-menu-header-weight: 500; --ui-menu-header-letter-spacing: 1px"`,
      `<ui-item kind="header">Group</ui-item>${LINKS}`
    )
    const header = styleOf(items[0]!)
    expect(header).toMatchObject({
      paddingTop: "0px",
      paddingLeft: "12px",
      paddingBottom: "6px",
      fontFamily: "monospace",
      fontWeight: "500",
      letterSpacing: "1px"
    })
    const plain = await menu('direction="vertical"', `<ui-item kind="header">Group</ui-item>${LINKS}`)
    expect(styleOf(plain.items[0]!).paddingTop).toBe(styleOf(plain.items[1]!).paddingTop)
    expect(Number(styleOf(plain.items[0]!).fontWeight)).toBeGreaterThanOrEqual(600)
  })
})

////////////////
// ## Variation tokens
////////////////

// epic `design-system`, I5 / I21 / I35
describe('<ui-menu appearance="header"> (a window\'s bar)', () => {
  it("is flat and short:  the whole width, no corners or margin, 40px tall, a hairline under it that takes no room (I36)", async () => {
    const { root } = await bar('appearance="header"')
    const style = getComputedStyle(root)
    expect(root.getBoundingClientRect().height).toBe(40)
    expect(root.getBoundingClientRect().width).toBe(WIDTH)
    expect(style.borderRadius).toBe("0px")
    // the hairline a shadow:  no border takes room
    expect(style.boxShadow).toMatch(/0px 1px 0px 0px/)
    expect(style.marginTop).toBe("0px")
    expect(style.borderBottomWidth).toBe("0px")
    expect(style.borderTopWidth).toBe("0px")
    expect(style.fontSize).toBe("13px")
  })

  it("takes its height, fill and line from its tokens", async () => {
    const { root } = await bar(
      'appearance="header" style="--ui-menu-header-bar-height: 48px; --ui-menu-header-bar-background: rgb(1, 2, 3); ' +
        '--ui-menu-header-bar-shadow: none"'
    )
    const style = getComputedStyle(root)
    expect(root.getBoundingClientRect().height).toBe(48)
    expect(style.backgroundColor).toBe("rgb(1, 2, 3)")
    expect(style.boxShadow).toBe("none")
  })

  it("leaves a segmented header alone:  it's the row of a pane's bar", async () => {
    const { root } = await bar('appearance="segmented header"')
    expect(getComputedStyle(root).borderBottomWidth).toBe("0px")
  })
})

// epic `editor` P5
describe("<ui-menu ticks> (things on or off)", () => {
  /** A ticks menu's two rows, the second on, and their boxes. */
  async function rows(attribute = "ticks") {
    const { host } = await menu(
      `direction="vertical" ${attribute}`,
      "<ui-action>Off</ui-action><ui-action selected>On</ui-action>"
    )
    const [off, on] = [...host.querySelectorAll("ui-action")]
    return { offBox: boxOf(off), onBox: boxOf(on) }
  }

  it("keeps every row's gutter, and shows the tick only while selected", async () => {
    const { offBox, onBox } = await rows()
    expect(getComputedStyle(offBox.querySelector(".tick")!).visibility).toBe("hidden")
    expect(getComputedStyle(onBox.querySelector(".tick")!).visibility).toBe("visible")
    expect(offBox.querySelector(".title")!.getBoundingClientRect().left).toBe(
      onBox.querySelector(".title")!.getBoundingClientRect().left
    )
  })

  it("says it's pressed, not current", async () => {
    const { offBox, onBox } = await rows()
    expect(onBox.getAttribute("aria-pressed")).toBe("true")
    expect(offBox.getAttribute("aria-pressed")).toBe("false")
    expect(onBox.hasAttribute("aria-current")).toBe(false)
  })

  it("draws no gutter without `ticks`", async () => {
    const { onBox } = await rows("")
    expect(onBox.querySelector(".tick")).toBeNull()
  })
})

describe('<ui-menu appearance="capsule"> (a group of actions)', () => {
  /** A capsule's box, inside a bar. */
  async function capsule(style = "") {
    const { host } = await bar(
      "",
      `<ui-menu appearance="capsule" style="${style}"><ui-item link="#a">A</ui-item></ui-menu>`
    )
    return host.querySelector<DOMElement>("ui-menu")!.shadowRoot!.querySelector<HTMLElement>("[part~=menu]")!
  }

  it("draws a nested menu as one rounded piece, its height and fill from its tokens", async () => {
    const root = await capsule("--ui-menu-capsule-height: 28px; --ui-menu-capsule-background: rgb(1, 2, 3)")
    const style = getComputedStyle(root)
    expect(root.classList.contains("capsule")).toBe(true)
    expect(style.minHeight).toBe("28px")
    expect(style.backgroundColor).toBe("rgb(1, 2, 3)")
    expect(style.borderRadius).toBe("999px")
  })
})

// epic `editor` P5
describe("<ui-menu> a theme's solid selection (`--ui-menu-active-fill`)", () => {
  const FILL = `style="--ui-menu-active-fill: rgb(1, 2, 3); --ui-menu-active-fill-color: rgb(4, 5, 6)"`
  /** The selected item's box. */
  async function selected(attributes: string) {
    const { items } = await bar(`${FILL} ${attributes}`, `<ui-item link="#a" selected>A</ui-item>`)
    return getComputedStyle(items[0]!.shadowRoot!.querySelector<HTMLElement>("[part~=item]")!)
  }

  it("fills a plain menu's active item", async () => {
    const style = await selected("")
    expect(style.backgroundColor).toBe("rgb(1, 2, 3)")
    expect(style.color).toBe("rgb(4, 5, 6)")
  })

  it.each(["text", "tabular", "secondary"])("leaves a %s menu's active item as it was", async (appearance) => {
    const style = await selected(`appearance="${appearance}"`)
    expect(style.backgroundColor).not.toBe("rgb(1, 2, 3)")
    expect(style.color).not.toBe("rgb(4, 5, 6)")
  })
})

describe("<ui-menu> variation tokens", () => {
  /** Three link items with icons, the second selected. */
  const ICONS =
    `<ui-item link="#a" icon="home">A</ui-item>` +
    `<ui-item link="#b" icon="home" selected>B</ui-item>` +
    `<ui-item link="#c" icon="home">C</ui-item>`

  /** Three button items (no `href`, in a `link` menu), the second selected. */
  const BUTTONS = `<ui-item value="a">A</ui-item><ui-item value="b" selected>B</ui-item><ui-item value="c">C</ui-item>`

  /** An item's icon box. */
  function iconOf(item: Element) {
    return getComputedStyle(boxOf(item).querySelector("[part~=icon]")!)
  }

  it("vertical:  its own tokens put the icon first and reach the item display and active corners", async () => {
    const { items } = await menu(
      `direction="vertical" style="--ui-menu-vertical-item-display: flex; --ui-menu-vertical-icon-float: none; ` +
        `--ui-menu-vertical-icon-margin: 0 12px 0 0; --ui-menu-vertical-active-radius: 9px"`,
      ICONS
    )
    expect(styleOf(items[1]!).display).toBe("flex")
    expect([iconOf(items[1]!).float, iconOf(items[1]!).marginRight]).toEqual(["none", "12px"])
    expect(styleOf(items[1]!).borderTopRightRadius).toBe("9px")
    const plain = await menu('direction="vertical"', ICONS)
    expect([iconOf(plain.items[1]!).float, styleOf(plain.items[1]!).display]).toEqual(["right", "block"])
  })

  it("vertical:  a generic token (a theme's `:root` base look) never reaches what it swaps", async () => {
    const { items } = await menu('direction="vertical" style="--ui-menu-icon-float: none"', ICONS)
    expect(iconOf(items[1]!).float).toBe("right")
  })

  it("secondary:  its own tokens reach padding, margin, corners, colour and fills", async () => {
    const { items } = await menu(
      `appearance="secondary" direction="vertical" style="--ui-menu-secondary-item-padding: 0px 12px; ` +
        `--ui-menu-secondary-vertical-item-margin: 0px 0px 4px; --ui-menu-secondary-item-radius: 12px; ` +
        `--ui-menu-secondary-item-color: rgb(1, 2, 3); --ui-menu-secondary-active-background: rgb(4, 5, 6); ` +
        `--ui-menu-secondary-active-color: rgb(7, 8, 9)"`
    )
    const [first, active, last] = items.map(styleOf)
    expect([first!.paddingTop, first!.paddingLeft, first!.marginBottom]).toEqual(["0px", "12px", "4px"])
    expect(first!.color).toBe("rgb(1, 2, 3)")
    for (const style of [first!, active!, last!])
      expect([style.borderTopLeftRadius, style.borderBottomRightRadius]).toEqual(["12px", "12px"])
    expect([active!.backgroundColor, active!.color]).toEqual(["rgb(4, 5, 6)", "rgb(7, 8, 9)"])
    // a lone selected item takes the same corners (it was the menu's `last` corners)
    const lone = await menu(
      'appearance="secondary" style="--ui-menu-secondary-item-radius: 12px"',
      `<ui-item link="#a" selected>A</ui-item>`
    )
    expect(styleOf(lone.items[0]!).borderTopRightRadius).toBe("12px")
  })

  it("secondary:  a theme's generic item padding doesn't leak in;  unset, the active text is the secondary hue's", async () => {
    const { items } = await menu(
      'appearance="secondary" style="--ui-menu-item-padding: 20px; --ui-menu-active-color: rgb(7, 8, 9)"'
    )
    expect(styleOf(items[1]!).paddingTop).not.toBe("20px")
    expect(styleOf(items[1]!).color).toBe(colorOf("var(--ui-secondary-text)"))
  })

  it("text:  its own tokens reach padding, colour and margin;  `--ui-menu-gap` spaces the items, none trailing", async () => {
    const { root, items } = await bar(
      `appearance="text" style="--ui-menu-text-item-padding: 0px; --ui-menu-text-item-color: rgb(1, 2, 3); ` +
        `--ui-menu-text-margin: 0px; --ui-menu-gap: 26px"`
    )
    const style = getComputedStyle(root)
    expect([style.marginTop, style.marginLeft, style.marginRight]).toEqual(["0px", "0px", "0px"])
    expect([styleOf(items[0]!).paddingLeft, styleOf(items[0]!).color]).toEqual(["0px", "rgb(1, 2, 3)"])
    const [a, b] = [boxOf(items[0]!), boxOf(items[1]!)].map((box) => box.getBoundingClientRect())
    expect(b!.left - a!.right).toBeCloseTo(26, 0)
    expect(getComputedStyle(root, "::after").display).toBe("none")
    expect(boxOf(items[0]!).getBoundingClientRect().left).toBeCloseTo(root.getBoundingClientRect().left, 0)
  })

  it("secondary:  hangs out by its items' side margin, unless `--ui-menu-secondary-inline-margin` (design-system I45)", async () => {
    const hung = await bar('direction="vertical" appearance="secondary"')
    expect(parseFloat(getComputedStyle(hung.root).marginLeft)).toBeLessThan(0)
    const flush = await bar(
      'direction="vertical" appearance="secondary" style="--ui-menu-secondary-inline-margin: 0px"'
    )
    const style = getComputedStyle(flush.root)
    expect([style.marginLeft, style.marginRight]).toEqual(["0px", "0px"])
  })

  it("text:  the current item is normal weight, unless `--ui-menu-text-active-weight` (design-system I44)", async () => {
    const plain = await menu('appearance="text" style="--ui-menu-item-weight: 500"')
    expect(styleOf(plain.items[1]!).fontWeight).toBe("400")
    const set = await menu('appearance="text" style="--ui-menu-item-weight: 500; --ui-menu-text-active-weight: 500"')
    expect(styleOf(set.items[1]!).fontWeight).toBe("500")
  })

  it("a `link` item (a `<button>`) fills a vertical menu's width (design-system I33)", async () => {
    const { root, items } = await bar('direction="vertical" fluid appearance="link"', BUTTONS)
    const box = boxOf(items[0]!)
    expect(box.localName).toBe("button")
    expect(box.getBoundingClientRect().width).toBeCloseTo(root.clientWidth, 0)
    const secondary = await bar('direction="vertical" appearance="secondary link" fluid', BUTTONS)
    expect(boxOf(secondary.items[2]!).getBoundingClientRect().width).toBeCloseTo(secondary.root.clientWidth, 0)
  })
})

////////////////
// ## `<ui-menu interactive>` (menubar)
////////////////

describe("<ui-menu interactive> (menubar)", () => {
  /** A menubar of four buttons, `Edit` selected, `Help` disabled. */
  const BAR =
    `<ui-item appearance="link" value="file">File</ui-item><ui-item appearance="link" value="edit" selected>Edit</ui-item>` +
    `<ui-item appearance="link" value="view">View</ui-item><ui-item kind="header">Group</ui-item>` +
    `<ui-item appearance="link" value="help" disabled>Help</ui-item>`

  it("renders role=menubar with menuitems;  item DOM elements are role=none", async () => {
    const { root, items } = await menu("interactive", BAR)
    expect(root).toMatchObject({ localName: "div", role: "menubar", ariaOrientation: null, ariaLabel: "Test" })
    expect(boxOf(items[0]!).getAttribute("role")).toBe("menuitem")
    expect(items[0]!.internals.role).toBe("none")
    expect(boxOf(items[3]!).hasAttribute("role")).toBe(false)
    expect(boxOf(items[4]!).getAttribute("aria-disabled")).toBe("true")
    const { root: vertical } = await menu('interactive direction="vertical"', BAR)
    expect(vertical.getAttribute("aria-orientation")).toBe("vertical")
  })

  /** The focused item DOM element, and whether its box has focus. */
  function focused(items: DOMElement[]) {
    const host = document.activeElement as DOMElement
    const index = items.indexOf(host)
    return { index, box: index >= 0 && host.shadowRoot!.activeElement === boxOf(host) }
  }

  it("is ONE tab stop -- the selected item -- and arrows / Home / End move between items", async () => {
    const { items } = await menu("interactive", BAR)
    await expect
      .poll(() => items.map((item) => boxOf(item).getAttribute("tabindex")))
      .toEqual(["-1", "0", "-1", null, "-1"])
    for (const item of items) expect(item.hasAttribute("tabindex")).toBe(false)
    const before = document.createElement("button")
    before.textContent = "before"
    items[0]!.closest("ui-menu")!.before(before)
    before.focus()
    await userEvent.tab()
    expect(focused(items)).toEqual({ index: 1, box: true })
    await userEvent.keyboard("{ArrowRight}")
    expect(focused(items).index).toBe(2)
    // the header isn't a stop, nor the disabled item:  wraps to the first
    await userEvent.keyboard("{ArrowRight}")
    expect(focused(items).index).toBe(0)
    await userEvent.keyboard("{End}")
    expect(focused(items).index).toBe(2)
    await userEvent.keyboard("{Home}")
    expect(focused(items).index).toBe(0)
    await userEvent.keyboard("{ArrowLeft}")
    expect(focused(items).index).toBe(2)
    await userEvent.tab()
    expect(focused(items).index).toBe(-1)
  })

  it("moves with ArrowDown / ArrowUp when vertical", async () => {
    const { items } = await menu('interactive direction="vertical"', BAR)
    await expect.poll(() => boxOf(items[1]!).getAttribute("tabindex")).toBe("0")
    boxOf(items[1]!).focus()
    await userEvent.keyboard("{ArrowDown}")
    expect(focused(items).index).toBe(2)
    await userEvent.keyboard("{ArrowUp}")
    expect(focused(items).index).toBe(1)
  })

  it("drops the tabindexes when it stops being interactive", async () => {
    const { host, root, items } = await menu("interactive", BAR)
    await expect.poll(() => boxOf(items[1]!).getAttribute("tabindex")).toBe("0")
    host.removeAttribute("interactive")
    await expect.poll(() => boxOf(items[0]!).hasAttribute("role")).toBe(false)
    const nav = host.shadowRoot!.querySelector("[part~=menu]")!
    expect(nav.localName).toBe("nav")
    expect(root.isConnected).toBe(false)
    for (const item of items) expect(boxOf(item).hasAttribute("tabindex")).toBe(false)
    expect(items[0]!.internals.role).toBeNull()
  })
})

////////////////
// ## `ui-select`
////////////////

describe("<ui-menu> ui-select", () => {
  /** Collect `ui-select` details from `host`. */
  function selections(host: Element) {
    const details: { value: string; item: Element; originalEvent?: Event }[] = []
    host.addEventListener("ui-choosing", (event) => details.push((event as CustomEvent).detail))
    return details
  }

  it("fires on a link or button item, with its value (else its text) and the item", async () => {
    const { host, items } = await menu(
      "",
      `<ui-item link="#a">Alpha</ui-item><ui-item appearance="link" value="b">Beta</ui-item><ui-item>Plain</ui-item>`
    )
    const details = selections(host)
    boxOf(items[0]!).addEventListener("click", (event) => event.preventDefault())
    await userEvent.click(boxOf(items[0]!))
    await userEvent.click(boxOf(items[1]!))
    await userEvent.click(boxOf(items[2]!))
    expect(details.map(({ value, item }) => [value, item])).toEqual([
      ["Alpha", items[0]],
      ["b", items[1]]
    ])
    expect(details[0]!.originalEvent).toBeInstanceOf(MouseEvent)
  })

  it("fires on Enter / Space on a menubar item, once from a sub-menu, never from a disabled item", async () => {
    const { host, items } = await menu(
      "interactive",
      `<ui-item appearance="link" value="a">A</ui-item><ui-item appearance="link" value="x" disabled>X</ui-item>` +
        `<ui-menu position="right"><ui-item appearance="link" value="s">S</ui-item></ui-menu>`
    )
    const details = selections(host)
    await expect.poll(() => boxOf(items[0]!).getAttribute("tabindex")).toBe("0")
    boxOf(items[0]!).focus()
    await userEvent.keyboard("{Enter}")
    await userEvent.keyboard(" ")
    boxOf(items[1]!).click()
    await userEvent.click(boxOf(items[2]!))
    expect(details.map(({ value }) => value)).toEqual(["a", "a", "s"])
  })
})

////////////////
// ## Appearance, alignment, equal
////////////////

describe('<ui-menu appearance="segmented" choose="many"> (toggles)', () => {
  const TOGGLES = `<ui-item value="a" selected>A</ui-item><ui-item value="b">B</ui-item><ui-item value="c">C</ui-item>`

  it("each item toggles on and off by itself, aria-pressed, with no thumb;  ui-changed says which are on", async () => {
    const { host, items } = await menu(`appearance="segmented" choose="many"`, TOGGLES)
    expect(host.shadowRoot!.querySelector("[part~=menu]")!.className).toContain("toggles")
    const seen: string[][] = []
    host.addEventListener("ui-changed", (event) =>
      seen.push((event as CustomEvent<{ values: string[] }>).detail.values)
    )
    expect(boxOf(items[0]!).getAttribute("aria-pressed")).toBe("true")
    expect(boxOf(items[1]!).getAttribute("aria-pressed")).toBe("false")
    expect(boxOf(items[0]!).hasAttribute("aria-current")).toBe(false)
    await userEvent.click(boxOf(items[2]!))
    await ElementFixture.settle()
    expect(items.map((item) => item.matches(":state(selected)"))).toEqual([true, false, true])
    await userEvent.click(boxOf(items[0]!))
    await ElementFixture.settle()
    expect(seen).toEqual([["a", "c"], ["c"]])
    expect(boxOf(items[0]!).getAttribute("aria-pressed")).toBe("false")
  })

  it("the only one on, turned off, turns on the next:  to its right, round to the first", async () => {
    const { host, items } = await menu(`appearance="segmented" choose="many"`, TOGGLES)
    const seen: string[][] = []
    host.addEventListener("ui-changed", (event) =>
      seen.push((event as CustomEvent<{ values: string[] }>).detail.values)
    )
    await userEvent.click(boxOf(items[0]!))
    await ElementFixture.settle()
    expect(items.map((item) => item.matches(":state(selected)"))).toEqual([false, true, false])
    await userEvent.click(boxOf(items[1]!))
    await userEvent.click(boxOf(items[2]!))
    await ElementFixture.settle()
    expect(items.map((item) => item.matches(":state(selected)"))).toEqual([true, false, false])
    expect(seen).toEqual([["b"], ["c"], ["a"]])
  })
})

describe("<ui-menu> appearance, alignment, equal", () => {
  it("segmented:  a bordered group hugging its items, the selected one filled with the primary colour", async () => {
    const { root, items } = await bar('appearance="segmented"')
    const box = styleOf(items[1]!)
    expect(getComputedStyle(root).borderTopStyle).toBe("solid")
    expect(root.clientWidth).toBeCloseTo(span(items), -0.5)
    expect(box.backgroundColor).toBe(colorOf("var(--ui-primary)"))
    expect(box.color).toBe(colorOf("var(--ui-primary-on)"))
    expect(styleOf(items[0]!).backgroundColor).not.toBe(box.backgroundColor)
  })

  it("segmented:  `color` fills the selected item and picks its on-colour", async () => {
    const { items } = await bar('appearance="segmented" color="teal"')
    expect(styleOf(items[1]!).backgroundColor).toBe(colorOf("var(--ui-teal)"))
    expect(styleOf(items[1]!).color).toBe(colorOf("var(--ui-teal-on)"))
  })

  it("segmented:  joined by default (square middle corners, hairlines, no shadow)", async () => {
    const { items } = await bar('appearance="segmented"')
    expect(styleOf(items[0]!).borderTopRightRadius).toBe("0px")
    expect(styleOf(items[1]!).boxShadow).toBe("none")
  })

  it("segmented:  its tokens draw a pill track with a raised thumb (design-system I6 / I14)", async () => {
    const { root, items } = await bar(
      `appearance="segmented" style="--ui-menu-segmented-background: rgb(1, 2, 3); ` +
        `--ui-menu-segmented-border: 1px solid rgb(4, 5, 6); --ui-menu-segmented-radius: 999px; ` +
        `--ui-menu-segmented-padding: 2px; --ui-menu-segmented-gap: 2px; --ui-menu-segmented-divider: transparent; ` +
        `--ui-menu-segmented-item-color: rgb(7, 8, 9); --ui-menu-segmented-item-radius: 999px; ` +
        `--ui-menu-segmented-active-background: rgb(255, 255, 255); ` +
        `--ui-menu-segmented-active-color: rgb(10, 11, 12); ` +
        `--ui-menu-segmented-active-shadow: rgb(0, 0, 0) 0px 1px 2px 0px"`
    )
    const track = getComputedStyle(root)
    expect([track.backgroundColor, track.borderTopColor, track.paddingTop]).toEqual([
      "rgb(1, 2, 3)",
      "rgb(4, 5, 6)",
      "2px"
    ])
    expect(track.borderTopLeftRadius).toBe("999px")
    const edges = root.getBoundingClientRect()
    const [a, b, c] = items.map((item) => boxOf(item).getBoundingClientRect())
    expect(a!.left - edges.left).toBeCloseTo(3, 0)
    expect(b!.left - a!.right).toBeCloseTo(2, 0)
    expect(edges.right - c!.right).toBeCloseTo(3, 0)
    const thumb = styleOf(items[1]!)
    expect([thumb.backgroundColor, thumb.color, thumb.boxShadow]).toEqual([
      "rgb(255, 255, 255)",
      "rgb(10, 11, 12)",
      "rgb(0, 0, 0) 0px 1px 2px 0px"
    ])
    expect(thumb.borderTopLeftRadius).toBe("999px")
    expect([styleOf(items[0]!).color, styleOf(items[0]!).borderTopRightRadius]).toEqual(["rgb(7, 8, 9)", "999px"])
    expect(getComputedStyle(boxOf(items[0]!), "::before").backgroundColor).toBe("rgba(0, 0, 0, 0)")
  })

  it("segmented:  moves `selected` to the chosen item itself;  a canceled ui-select keeps the old choice", async () => {
    const { host, items } = await menu(
      'appearance="segmented link"',
      `<ui-item value="a">A</ui-item><ui-item value="b" selected>B</ui-item><ui-item value="c">C</ui-item>`
    )
    const chosen = () => items.map((item) => item.matches(":state(selected)"))
    await userEvent.click(boxOf(items[2]!))
    await expect.poll(chosen).toEqual([false, false, true])
    host.addEventListener("ui-choosing", (event) => event.preventDefault(), { once: true })
    await userEvent.click(boxOf(items[0]!))
    await ElementFixture.settle()
    expect(chosen()).toEqual([false, false, true])
    const plain = await menu(
      'appearance="link"',
      `<ui-item value="a">A</ui-item><ui-item value="b" selected>B</ui-item>`
    )
    await userEvent.click(boxOf(plain.items[0]!))
    await ElementFixture.settle()
    expect(plain.items.map((item) => item.matches(":state(selected)"))).toEqual([false, true])
  })

  it("segmented:  ONE thumb under the items, sliding to each new choice (Apple's segmented control)", async () => {
    const { root, items } = await bar(
      'appearance="segmented link"',
      `<ui-item value="a">A</ui-item><ui-item value="b" selected>Bee</ui-item><ui-item value="c">Cicada</ui-item>`
    )
    /** An item box's left edge, from the track's padding edge. */
    const leftOf = (item: Element) =>
      boxOf(item).getBoundingClientRect().left - root.getBoundingClientRect().left - root.clientLeft
    const thumb = () => getComputedStyle(root, "::before")
    await expect.poll(() => root.classList.contains("thumbed")).toBe(true)
    expect(parseFloat(thumb().left)).toBeCloseTo(leftOf(items[1]!), 0)
    expect(parseFloat(thumb().width)).toBeCloseTo(boxOf(items[1]!).getBoundingClientRect().width, 0)
    expect(thumb().backgroundColor).toBe(colorOf("var(--ui-primary)"))
    // the chosen item drops its own fill (fading out), keeping the on-colour text
    await expect.poll(() => styleOf(items[1]!).backgroundColor).toBe("rgba(0, 0, 0, 0)")
    expect(styleOf(items[1]!).color).toBe(colorOf("var(--ui-primary-on)"))
    // from the second choice on, it slides
    await expect.poll(() => root.classList.contains("moving")).toBe(true)
    expect(thumb().transitionProperty).toContain("left")
    await userEvent.click(boxOf(items[2]!))
    await expect
      .poll(() => parseFloat(root.style.getPropertyValue("--_menu-thumb-x")))
      .toBeCloseTo(leftOf(items[2]!), 0)
    expect(parseFloat(root.style.getPropertyValue("--_menu-thumb-width"))).toBeCloseTo(
      boxOf(items[2]!).getBoundingClientRect().width,
      0
    )
  })

  it("segmented:  an item's text changes colour with the thumb, over its slide, at once when it lands at once", async () => {
    /** How long `item`'s text colour takes to change, in ms. */
    const colourMs = (item: Element) => {
      const style = styleOf(item)
      const durations = style.transitionDuration.split(",").map((each) => parseFloat(each) * 1000)
      const index = style.transitionProperty.split(",").findIndex((each) => each.trim() === "color")
      return index < 0 ? 0 : durations[index % durations.length]
    }
    const options = `<ui-item value="a" selected>A</ui-item><ui-item value="b">Bee</ui-item>`
    const sliding = await bar('appearance="segmented"', options)
    await expect.poll(() => sliding.root.classList.contains("moving")).toBe(true)
    expect(colourMs(sliding.items[1]!)).toBe(200)
    // a thumb that lands at once (`--ui-menu-thumb-duration: 0ms`):  the colour in the same frame
    const landing = await bar('appearance="segmented" style="--ui-menu-thumb-duration: 0ms"', options)
    await expect.poll(() => landing.root.classList.contains("moving")).toBe(true)
    expect(colourMs(landing.items[1]!)).toBe(0)
  })

  it("no thumb on a menu that isn't segmented", async () => {
    const { root } = await bar('appearance="secondary"')
    await ElementFixture.settle()
    expect(root.classList.contains("thumbed")).toBe(false)
    expect(getComputedStyle(root, "::before").content).not.toBe('""')
  })

  it("alignment packs the items at an end of a full-width bar", async () => {
    for (const [alignment, side] of [
      ["left", "left"],
      ["center", "center"],
      ["right", "right"]
    ] as const) {
      const { root, items } = await bar(`align="${alignment}"`)
      const bounds = root.getBoundingClientRect()
      expect(bounds.width).toBe(WIDTH)
      const first = boxOf(items[0]!).getBoundingClientRect()
      const last = boxOf(items.at(-1)!).getBoundingClientRect()
      const before = first.left - bounds.left
      const after = bounds.right - last.right
      if (side === "left") expect(before).toBeLessThan(2)
      if (side === "right") expect(after).toBeLessThan(2)
      if (side === "center") expect(Math.abs(before - after)).toBeLessThan(2)
    }
  })

  it('alignment="fluid" fills the bar;  a segmented group moves as a whole', async () => {
    const fluid = await bar('align="fluid"')
    expect(span(fluid.items)).toBeCloseTo(fluid.root.clientWidth, -0.5)
    const centered = await bar('appearance="segmented" align="center"')
    const bounds = centered.root.getBoundingClientRect()
    const parent = centered.root.getRootNode() as ShadowRoot
    const outer = parent.host.parentElement!.getBoundingClientRect()
    expect(bounds.width).toBeLessThan(WIDTH / 2)
    expect(Math.abs(bounds.left - outer.left - (outer.right - bounds.right))).toBeLessThan(2)
  })

  it("equal, packed:  every item as wide as the widest, the bar hugging them", async () => {
    const { root, items } = await bar("equal", UNEVEN)
    const widths = items.map((item) => boxOf(item).getBoundingClientRect().width)
    const natural = await bar("", UNEVEN)
    const widest = Math.max(...natural.items.map((item) => boxOf(item).getBoundingClientRect().width))
    for (const width of widths) expect(width).toBeCloseTo(widest, -0.5)
    expect(root.getBoundingClientRect().width).toBeLessThan(WIDTH)
  })

  it('equal + alignment="fluid":  an equal share of the bar each', async () => {
    const { root, items } = await bar('equal align="fluid"', UNEVEN)
    const share = root.clientWidth / items.length
    for (const item of items) expect(boxOf(item).getBoundingClientRect().width).toBeCloseTo(share, -0.5)
  })

  it('`items="3"` / `items="equal"` keep their count-based fill', async () => {
    const { root, items } = await bar('items="equal"', UNEVEN)
    expect(root.className).toBe("ui equal width menu equal-width")
    expect(getComputedStyle(root).display).toBe("flex")
    expect(span(items)).toBeCloseTo(root.clientWidth, -0.5)
  })
})

////////////////
// ## Accessibility
////////////////

describe("<ui-menu> accessibility", () => {
  it.each(Object.keys(EXAMPLES))("axe passes on %s", async (path) => {
    const root = await ElementFixture.render(EXAMPLES[path]!)
    await expectAccessible(root)
  })
})

describe("<ui-menu> in a native form (epic debut J166)", () => {
  const SUITS = `<ui-item value="clubs">Clubs</ui-item><ui-item value="hearts">Hearts</ui-item>`

  it("a named segmented menu submits its value, follows a click, and resets to its first value", async () => {
    const form = await ElementFixture.render<HTMLFormElement>(
      `<form><ui-menu aria-label="Suit" appearance="segmented" name="suit" value="clubs">${SUITS}</ui-menu></form>`
    )
    const menu = form.querySelector<DOMElement>("ui-menu")!
    await ElementFixture.settle()
    expect([...form.elements]).toContain(menu)
    expect(new FormData(form).get("suit")).toBe("clubs")

    await userEvent.click(form.querySelectorAll("ui-item")[1]!)
    await ElementFixture.settle()
    expect(new FormData(form).get("suit")).toBe("hearts")

    form.reset()
    await ElementFixture.settle()
    expect(new FormData(form).get("suit")).toBe("clubs")
  })

  it("any other menu submits nothing", async () => {
    const form = await ElementFixture.render<HTMLFormElement>(
      `<form><ui-menu aria-label="Links" name="links">${LINKS}</ui-menu></form>`
    )
    await ElementFixture.settle()
    expect([...new FormData(form).keys()]).toEqual([])
  })
})

describe('<ui-item appearance="circular">', () => {
  it("an icon alone in a circle, as wide as it's tall, its glyph centred;  pressed, the surround round too (epic `editor` T90)", async () => {
    const box = await ElementFixture.render(
      `<ui-menu appearance="segmented link header" style="font-size: 13px">
        <ui-item selected>Run</ui-item>
        <ui-item icon="crosshairs" appearance="circular" label="Inspect" pressed="true"></ui-item>
        <ui-item icon="code" label="Code" pressed="false"></ui-item>
      </ui-menu>`
    )
    await ElementFixture.settle()
    const [, round, plain] = [...box.querySelectorAll<DOMElement>("ui-item")].map((item) =>
      item.shadowRoot!.querySelector<HTMLElement>("[part~=item]")!
    )
    const roundBox = round!.getBoundingClientRect()
    expect(roundBox.width).toBeCloseTo(roundBox.height, 0)
    expect(roundBox.width).toBeCloseTo(24, 0)
    expect(getComputedStyle(round!).borderRadius).toBe("50%")
    const glyph = round!.querySelector("[part~=icon]")!.getBoundingClientRect()
    expect(glyph.left + glyph.width / 2).toBeCloseTo(roundBox.left + roundBox.width / 2, 0)
    // an item without it keeps the menu's corners
    expect(getComputedStyle(plain!).borderRadius).not.toBe("50%")
  })

  it("`pressed`:  its button says `aria-pressed`, never the item's own element;  on, `:state(pressed)` (epic `solid-2-final` P29)", async () => {
    const box = await ElementFixture.render(
      `<ui-menu appearance="segmented link header" aria-label="Tools">
        <ui-item icon="crosshairs" label="Inspect" pressed="true"></ui-item>
        <ui-item icon="code" label="Code" pressed="false"></ui-item>
        <ui-item icon="plus" label="Add"></ui-item>
      </ui-menu>`
    )
    await ElementFixture.settle()
    const items = [...box.querySelectorAll<DOMElement>("ui-item")]
    const boxes = items.map((item) => item.shadowRoot!.querySelector<HTMLElement>("[part~=item]")!)
    expect(boxes.map((button) => button.getAttribute("aria-pressed"))).toEqual(["true", "false", null])
    expect(items.map((item) => item.matches(":state(pressed)"))).toEqual([true, false, false])
    expect(items.some((item) => item.hasAttribute("aria-pressed"))).toBe(false)
    await expectAccessible(box)
  })
})
