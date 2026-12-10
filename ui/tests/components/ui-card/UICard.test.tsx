import { describe, expect, it } from "vite-plus/test"
import { userEvent } from "vite-plus/test/browser"
import { Keys } from "spell/ui/test-helpers/Keys"

import { expectAccessible } from "spell/test-helpers/A11y"

import { ElementFixture } from "spell/test-helpers/ElementFixture"
import { Viewport } from "spell/test-helpers/Viewport"
import type { DOMElement } from "spell/element"

import "spell/ui/components/ui-card"
import "spell/ui/components/ui-icon"
import "spell/ui/components/ui-button"

/** Element-markup rewrites of every example, by path. */
const EXAMPLES = import.meta.glob<string>("/src/components/ui-card/examples/elements/*.html", {
  query: "?raw",
  import: "default",
  eager: true
})

/** A small landscape picture. */
const PHOTO = `data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2230%22 height=%2220%22/%3E`

/** Render `html`;  returns the first element. */
async function render(html: string): Promise<DOMElement> {
  const host = await ElementFixture.render<DOMElement>(html)
  await ElementFixture.settle(host.parentElement!)
  return host
}

/** A card's (or group's) root in its shadow root. */
function rootOf(host: Element): HTMLElement {
  return host.shadowRoot!.querySelector<HTMLElement>("[part~=card], [part~=group]")!
}

describe("<ui-card background>", () => {
  /** A tinted card's background, as painted. */
  const fill = (host: Element) => getComputedStyle(rootOf(host)).backgroundColor

  it("fills the card with a light tint of the colour, a different one per hue", async () => {
    const red = await render(`<ui-card background="red" heading="Red"></ui-card>`)
    const blue = await render(`<ui-card background="blue" heading="Blue"></ui-card>`)
    expect(rootOf(red).classList.contains("tinted")).toBe(true)
    expect(fill(red)).not.toBe(fill(blue))
    expect(fill(red)).toMatch(/^oklch\(0\.9 /)
  })

  it("stays light with dark text on a dark page", async () => {
    const card = await render(
      `<div style="color-scheme: dark"><ui-card background="teal" heading="Teal"></ui-card></div>`
    )
    const host = card.querySelector("ui-card")!
    expect(getComputedStyle(rootOf(host)).colorScheme).toBe("light")
    expect(fill(host)).toMatch(/^oklch\(0\.9 /)
  })

  it("takes its group's", async () => {
    const group = await render(`<ui-cards background="olive"><ui-card heading="One"></ui-card></ui-cards>`)
    const card = group.querySelector("ui-card")!
    await ElementFixture.settle(group)
    expect(rootOf(card).classList.contains("tinted")).toBe(true)
    expect(fill(card)).toMatch(/^oklch\(0\.9 /)
  })

  it("draws no tint without one, and no colour word from it", async () => {
    const plain = await render(`<ui-card heading="Plain"></ui-card>`)
    const tinted = await render(`<ui-card background="red" heading="Red"></ui-card>`)
    expect(rootOf(plain).classList.contains("tinted")).toBe(false)
    expect(rootOf(tinted).classList.contains("red")).toBe(false)
  })
})

/** The root of a part element (`<ui-header>` ...). */
function partRoot(host: Element): HTMLElement {
  return host.shadowRoot!.firstElementChild as HTMLElement
}

/** A shadow shorthand block by part name. */
function shorthand(host: Element, part: string): HTMLElement | null {
  return host.shadowRoot!.querySelector<HTMLElement>(`[part~=${part}]`)
}

/** Computed style. */
function style(element: Element, pseudo?: string): CSSStyleDeclaration {
  return getComputedStyle(element, pseudo)
}

/** The `<ui-card>` children of a group. */
function cardsOf(group: Element): DOMElement[] {
  return [...group.querySelectorAll<DOMElement>(":scope > ui-card")]
}

////////////////
// ## Classes and markup
////////////////

describe("<ui-card> classes and markup", () => {
  it.each([
    ["", "ui card"],
    ['size="small"', "ui small card"],
    ['size="medium"', "ui card"],
    ['color="red"', "ui red card"],
    ['appearance="raised"', "ui raised card"],
    ["", "ui card"],
    // the old names (epic ui-gaps P4), and the new
    ['direction="horizontal" fluid', "ui horizontal fluid card"],
    ['appearance="link basic" align="center"', "ui centered link basic card"],
    ["inverted disabled loading", "ui disabled inverted loading card"]
  ])("<ui-card %s>", async (attributes, classes) => {
    const host = await render(`<ui-card ${attributes}></ui-card>`)
    expect(rootOf(host).className).toBe(classes)
  })

  it("renders an <article> around its slot;  a link with `link`", async () => {
    const host = await render(`<ui-card><ui-content>Hi</ui-content></ui-card>`)
    expect(rootOf(host).localName).toBe("article")
    expect(rootOf(host).querySelector("slot")).not.toBeNull()
    host.setAttribute("link", "#profile")
    host.setAttribute("target", "_blank")
    await ElementFixture.tick()
    const link = rootOf(host)
    expect(link.localName).toBe("a")
    expect(link.getAttribute("href")).toBe("#profile")
    expect(link.getAttribute("target")).toBe("_blank")
    expect(link.className).toBe("ui card")
  })

  it("`link` makes it a link;  written bare, it's the old look (epic ui-gaps P4)", async () => {
    const linked = await render(`<ui-card link="#profile"></ui-card>`)
    expect([rootOf(linked).localName, rootOf(linked).getAttribute("href")]).toEqual(["a", "#profile"])
    const looks = await render(`<ui-card link></ui-card>`)
    expect([rootOf(looks).localName, rootOf(looks).className]).toEqual(["article", "ui link card"])
  })

  it("takes its group's looks together with its own", async () => {
    const group = await render(`<ui-cards appearance="raised"><ui-card appearance="basic"></ui-card></ui-cards>`)
    await ElementFixture.settle()
    expect(rootOf(group.querySelector("ui-card")!).className).toBe("ui basic raised card")
  })

  it("drops a disabled link card's href;  aria-disabled, :state(disabled)", async () => {
    const host = await render(`<ui-card link="#x" disabled heading="Off"></ui-card>`)
    expect(rootOf(host).hasAttribute("href")).toBe(false)
    expect(rootOf(host).getAttribute("aria-disabled")).toBe("true")
    expect(host.internals.ariaDisabled).toBe("true")
    expect(host.matches(":state(disabled)")).toBe(true)
    expect(style(rootOf(host)).pointerEvents).toBe("none")
  })

  it("announces loading:  aria-busy, a status, a spinner", async () => {
    const host = await render(`<ui-card loading heading="Busy"></ui-card>`)
    expect(host.internals.ariaBusy).toBe("true")
    expect(host.shadowRoot!.querySelector("[role=status]")!.textContent).toBe("Loading…")
    expect(style(rootOf(host), "::after").animationName).toBe("ui-card-spin")
    host.removeAttribute("loading")
    await ElementFixture.tick()
    expect(host.internals.ariaBusy).toBeNull()
    expect(host.shadowRoot!.querySelector("[role=status]")).toBeNull()
  })
})

////////////////
// ## Shorthands
////////////////

describe("<ui-card> shorthands", () => {
  it("renders image, content block (header, meta, description) and extra as static parts, in order", async () => {
    const host = await render(
      `<ui-card image="${PHOTO}" alt="Kristy" heading="Kristy" meta="Joined in 2013" description="Art director" extra="22 Friends"><ui-button>Add</ui-button></ui-card>`
    )
    const root = rootOf(host)
    const order = [...root.children].map((child) => child.getAttribute("part") ?? child.localName)
    expect(order).toEqual(["image", "content", "slot", "extra"])
    expect(shorthand(host, "image")!.querySelector("img")!.alt).toBe("Kristy")
    expect(shorthand(host, "content")!.className).toBe("content in-card")
    expect(shorthand(host, "header")!.className).toBe("header in-card")
    expect(shorthand(host, "header")!.textContent).toBe("Kristy")
    expect(shorthand(host, "meta")!.textContent).toBe("Joined in 2013")
    expect(shorthand(host, "description")!.textContent).toBe("Art director")
    expect(shorthand(host, "extra")!.className).toBe("extra in-card")
    // `UIParts.css` styles the static shorthand parts:  a bold heading-size header, a rule above the extra content
    expect(style(shorthand(host, "header")!).fontWeight).toBe("700")
    expect(style(shorthand(host, "extra")!).borderTopWidth).toBe("1px")
    expect(style(shorthand(host, "content")!).borderTopWidth).toBe("1px")
  })

  it("defaults the image's alt to empty (decorative)", async () => {
    const host = await render(`<ui-card image="${PHOTO}"></ui-card>`)
    expect(shorthand(host, "image")!.querySelector("img")!.getAttribute("alt")).toBe("")
    expect(style(shorthand(host, "image")!).borderTopLeftRadius).not.toBe("0px")
  })

  it("styles a shorthand header like a slotted <ui-header>", async () => {
    const host = await render(
      `<ui-card heading="Shorthand"></ui-card><ui-card><ui-content><ui-header>Slotted</ui-header></ui-content></ui-card>`
    )
    const slotted = host.parentElement!.querySelectorAll("ui-card")[1]!.querySelector("ui-header")!
    expect(slotted.matches(":state(in-card)")).toBe(true)
    const [a, b] = [shorthand(host, "header")!, partRoot(slotted)]
    for (const property of ["fontSize", "fontWeight", "color", "fontFamily"] as const)
      expect(style(a)[property], property).toBe(style(b!)[property])
  })

  it("yields each shorthand to a slotted part of its noun, also added later", async () => {
    const host = await render(
      `<ui-card image="${PHOTO}" heading="Short" meta="Meta"><ui-content><ui-meta>Slotted meta</ui-meta></ui-content></ui-card>`
    )
    expect(shorthand(host, "header")).not.toBeNull()
    expect(shorthand(host, "meta")).toBeNull()
    const content = host.querySelector("ui-content")!
    content.insertAdjacentHTML("afterbegin", `<ui-header>Slotted</ui-header>`)
    await expect.poll(() => shorthand(host, "header")).toBeNull()
    expect(shorthand(host, "content")).toBeNull()
    host.insertAdjacentHTML("afterbegin", `<img src="${PHOTO}" alt="Photo">`)
    await expect.poll(() => shorthand(host, "image")).toBeNull()
    const image = host.querySelector("img")!
    expect(style(image).display).toBe("block")
    expect(image.getBoundingClientRect().width).toBe(rootOf(host).getBoundingClientRect().width)
  })
})

////////////////
// ## Content parts
////////////////

describe("<ui-card> content parts", () => {
  it("gives its parts card context", async () => {
    const host = await render(
      `<ui-card><ui-content><ui-header>H</ui-header><ui-meta>M</ui-meta><ui-description>D</ui-description>` +
        `</ui-content><ui-extra>E</ui-extra></ui-card>`
    )
    for (const tag of ["ui-content", "ui-header", "ui-meta", "ui-description", "ui-extra"])
      expect(host.querySelector(tag)!.matches(":state(in-card)"), tag).toBe(true)
    // the first content block has no rule above it;  the extra content does
    expect(style(partRoot(host.querySelector("ui-content")!)).borderTopWidth).toBe("0px")
    expect(style(partRoot(host.querySelector("ui-extra")!)).borderTopWidth).toBe("1px")
    expect(style(partRoot(host.querySelector("ui-content")!)).paddingTop).toBe("16px")
  })

  it("draws the rule above a slotted content that follows a shorthand block", async () => {
    const host = await render(`<ui-card heading="A"><ui-content>B</ui-content></ui-card>`)
    expect(style(shorthand(host, "content")!).borderTopWidth).toBe("0px")
    expect(style(partRoot(host.querySelector("ui-content")!)).borderTopWidth).toBe("1px")
    const imaged = await render(`<ui-card image="${PHOTO}"><ui-content>B</ui-content></ui-card>`)
    expect(style(partRoot(imaged.querySelector("ui-content")!)).borderTopWidth).toBe("1px")
    // ... but not in a horizontal card, whose contents have none
    const horizontal = await render(`<ui-card direction="horizontal" heading="A"><ui-content>B</ui-content></ui-card>`)
    expect(style(partRoot(horizontal.querySelector("ui-content")!)).borderTopWidth).toBe("0px")
  })

  it("aligns content (`text-align`)", async () => {
    const host = await render(`<ui-card><ui-content align="center">Centred</ui-content></ui-card>`)
    const [centred] = host.querySelectorAll("ui-content")
    expect(partRoot(centred!).className).toBe("center aligned content center-aligned")
    expect(style(partRoot(centred!)).textAlign).toBe("center")
  })

  it("keeps a header inside a nested segment standalone (a barrier)", async () => {
    await import("spell/ui/components/ui-segment")
    const host = await render(`<ui-card><ui-segment><ui-header>Alone</ui-header></ui-segment></ui-card>`)
    await ElementFixture.settle(host)
    expect(host.querySelector("ui-header")!.matches(":state(in-card)")).toBe(false)
  })
})

////////////////
// ## Variations
////////////////

describe("<ui-card> variations", () => {
  it("draws a coloured bottom line from the colour remap", async () => {
    const plain = await render(`<ui-card heading="Plain"></ui-card>`)
    const red = await render(`<ui-card color="red" heading="Red"></ui-card>`)
    expect(style(rootOf(red)).boxShadow).not.toBe(style(rootOf(plain)).boxShadow)
    expect(style(rootOf(plain)).boxShadow).toContain("rgba(0, 0, 0, 0) 0px 2px 0px 0px")
  })

  it("inverts:  the dark scheme and `--ui-inverted` for its parts", async () => {
    const host = await render(`<ui-card inverted><ui-content><ui-header>H</ui-header></ui-content></ui-card>`)
    expect(style(rootOf(host)).colorScheme).toBe("dark")
    const header = partRoot(host.querySelector("ui-header")!)
    expect(style(header).getPropertyValue("--ui-inverted").trim()).toBe("1")
    const plain = await render(`<ui-card><ui-content><ui-header>H</ui-header></ui-content></ui-card>`)
    expect(
      style(partRoot(plain.querySelector("ui-header")!))
        .getPropertyValue("--ui-inverted")
        .trim()
    ).toBe("0")
    expect(style(header).color).not.toBe(style(partRoot(plain.querySelector("ui-header")!)).color)
  })

  it("lays out a horizontal card:  image beside the content, `--_ui-card-layout`", async () => {
    const host = await render(
      `<ui-card direction="horizontal"><img src="${PHOTO}" alt="Photo"><ui-content><ui-header>Side</ui-header></ui-content></ui-card>`
    )
    const image = host.querySelector("img")!
    const content = partRoot(host.querySelector("ui-content")!)
    expect(style(rootOf(host)).flexDirection).toBe("row")
    expect(image.getBoundingClientRect().width).toBe(150)
    expect(content.getBoundingClientRect().left).toBeGreaterThanOrEqual(image.getBoundingClientRect().right - 1)
    expect(style(content).getPropertyValue("--_ui-card-layout").trim()).toBe("horizontal")
    expect(style(content).borderTopWidth).toBe("0px")
  })

  it("is fluid and centered", async () => {
    const wrapper = await ElementFixture.render(
      `<div style="width: 600px"><ui-card fluid></ui-card><ui-card align="center"></ui-card></div>`
    )
    const [fluid, centered] = [...wrapper.querySelectorAll("ui-card")].map(rootOf)
    expect(fluid!.getBoundingClientRect().width).toBe(600)
    expect(centered!.getBoundingClientRect().width).toBe(290)
    expect(centered!.getBoundingClientRect().left - wrapper.getBoundingClientRect().left).toBe(155)
  })

  it("rises on hover when `link`, or as a link card", async () => {
    const host = await render(`<ui-card link heading="Hover me"></ui-card>`)
    expect(style(rootOf(host)).transform).toBe("none")
    await userEvent.hover(rootOf(host))
    await expect.poll(() => style(rootOf(host)).transform).toBe("matrix(1, 0, 0, 1, 0, -3)")
    await userEvent.unhover(rootOf(host))
  })

  it("a link card's hover ring takes `--ui-card-hover-border-color`", async () => {
    const red = "rgb(255, 0, 0)"
    const host = await render(
      `<ui-card link heading="Hover me" style="--ui-card-hover-border-color: ${red}"></ui-card>`
    )
    expect(style(rootOf(host)).boxShadow).not.toContain(`${red} 0px 0px 0px 1px`)
    await userEvent.hover(rootOf(host))
    await expect.poll(() => style(rootOf(host)).boxShadow).toContain(`${red} 0px 0px 0px 1px`)
    await userEvent.unhover(rootOf(host))
  })

  it("`--ui-card-shadow: none` drops the drop shadow only:  the ring stays", async () => {
    const red = "rgb(255, 0, 0)"
    const ring = `${red} 0px 0px 0px 1px`
    const onHost = await render(
      `<ui-card heading="Flat" style="--ui-card-shadow: none; --ui-card-border-color: ${red}"></ui-card>`
    )
    expect(style(rootOf(onHost)).boxShadow).toContain(ring)
    expect(style(rootOf(onHost)).boxShadow).not.toContain("3px")
    const above = await ElementFixture.render(
      `<div style="--ui-card-shadow: none; --ui-card-border-color: ${red}"><ui-card heading="Flat"></ui-card></div>`
    )
    expect(style(rootOf(above.querySelector("ui-card")!)).boxShadow).toContain(ring)
    const noRing = await render(`<ui-card heading="Bare" style="--ui-card-border-shadow: none"></ui-card>`)
    expect(style(rootOf(noRing)).boxShadow).toContain("3px")
  })

  it("`dashed`:  a dashed outline in the border colour instead of the ring, no drop shadow", async () => {
    const red = "rgb(255, 0, 0)"
    const host = await render(
      `<ui-card appearance="dashed" heading="Placeholder" style="--ui-card-border-color: ${red}"></ui-card>`
    )
    expect(rootOf(host).className).toBe("ui dashed card")
    const root = style(rootOf(host))
    expect([root.outlineStyle, root.outlineColor, root.outlineWidth]).toEqual(["dashed", red, "1px"])
    expect(root.boxShadow).not.toContain(red)
    expect(root.boxShadow).not.toContain("3px")
    const plain = await render(`<ui-card heading="Plain"></ui-card>`)
    expect(style(rootOf(plain)).outlineStyle).toBe("none")
    const raised = await render(`<ui-card appearance="dashed raised" heading="Raised"></ui-card>`)
    expect(style(rootOf(raised)).boxShadow).not.toBe(root.boxShadow)
  })

  it("takes its public tokens from the DOM element, an ancestor or `::part(card)`", async () => {
    const onHost = await render(`<ui-card style="--ui-card-radius: 20px" heading="Host"></ui-card>`)
    expect(style(rootOf(onHost)).borderTopLeftRadius).toBe("20px")
    const wrapper = await ElementFixture.render(
      `<div style="--ui-cards-spacing: 3em"><ui-cards><ui-card heading="A"></ui-card></ui-cards></div>`
    )
    const group = wrapper.querySelector("ui-cards")!
    expect(style(rootOf(group)).marginLeft).toBe("-24px")
    const themed = await ElementFixture.render(
      `<div><style>.themed::part(card) { --ui-card-width: 200px }</style><ui-card class="themed"></ui-card></div>`
    )
    expect(rootOf(themed.querySelector("ui-card")!).getBoundingClientRect().width).toBe(200)
  })

  it("owner tokens:  a part look token set on the card, above it or on the part reaches the header", async () => {
    const red = "rgb(255, 0, 0)"
    const card = `<ui-card><ui-content><ui-header>Title</ui-header></ui-content></ui-card>`
    const onCard = await render(card.replace("<ui-card>", `<ui-card style="--ui-card-header-color: ${red}">`))
    expect(style(partRoot(onCard.querySelector("ui-header")!)).color).toBe(red)
    const above = await ElementFixture.render(`<section style="--ui-card-header-color: ${red}">${card}</section>`)
    expect(style(partRoot(above.querySelector("ui-header")!)).color).toBe(red)
    const onPart = await render(card.replace("<ui-header>", `<ui-header style="--ui-card-header-color: ${red}">`))
    expect(style(partRoot(onPart.querySelector("ui-header")!)).color).toBe(red)
    const plain = await render(card)
    expect(style(partRoot(plain.querySelector("ui-header")!)).color).not.toBe(red)
  })

  it("scales with `size`, never twice for its content", async () => {
    const host = await render(`<ui-card size="large"><ui-content><ui-header>Large</ui-header></ui-content></ui-card>`)
    expect(style(rootOf(host)).fontSize).toBe("18px")
    const slot = rootOf(host).querySelector("slot")!
    expect(style(slot).getPropertyValue("--ui-scale").trim()).toBe("")
  })
})

////////////////
// ## <ui-cards>
////////////////

describe("<ui-cards>", () => {
  const THREE = `<ui-card heading="A"></ui-card><ui-card heading="B"></ui-card><ui-card heading="C"></ui-card>`

  it("renders a list of listitem cards with :state(in-cards)", async () => {
    const group = await render(`<ui-cards>${THREE}</ui-cards>`)
    const root = rootOf(group)
    expect(root.className).toBe("ui cards")
    expect(root.getAttribute("role")).toBe("list")
    expect(group.matches(":state(cards)")).toBe(true)
    expect(style(group).display).toBe("block")
    for (const card of cardsOf(group)) {
      expect(card.internals.role).toBe("listitem")
      expect(card.matches(":state(in-cards)")).toBe(true)
    }
    const standalone = await render(`<ui-card heading="Alone"></ui-card>`)
    expect(standalone.internals.role).toBeNull()
  })

  it("lays cards out in a wrapping row with Fomantic's spacing", async () => {
    const wrapper = await ElementFixture.render(`<div style="width: 1000px"><ui-cards>${THREE}</ui-cards></div>`)
    const cards = cardsOf(wrapper.querySelector("ui-cards")!).map(rootOf)
    const [a, b] = cards.map((card) => card.getBoundingClientRect())
    expect(a!.width).toBe(290)
    expect(a!.top).toBe(b!.top)
    expect(b!.left - a!.right).toBe(16)
    expect(style(cards[0]!).marginTop).toBe("14px")
  })

  it("hands its variations to its cards;  a card's own value wins", async () => {
    const group = await render(
      `<ui-cards appearance="raised" color="blue" size="small"><ui-card></ui-card><ui-card color="red"></ui-card></ui-cards>`
    )
    const [first, second] = cardsOf(group).map(rootOf)
    expect(first!.className).toBe("ui small blue raised card")
    expect(second!.className).toBe("ui small red raised card")
    group.setAttribute("inverted", "")
    group.removeAttribute("appearance")
    await ElementFixture.tick()
    expect(rootOf(cardsOf(group)[0]!).className).toBe("ui small blue inverted card")
    expect(style(rootOf(cardsOf(group)[0]!)).colorScheme).toBe("dark")
  })

  it("sizes cards by `columns`", async () => {
    const wrapper = await ElementFixture.render(
      `<div style="width: 1000px"><ui-cards columns="3">${THREE}</ui-cards></div>`
    )
    const group = wrapper.querySelector("ui-cards")!
    expect(rootOf(group).className).toBe("ui three cards")
    const widths = cardsOf(group).map((card) => rootOf(card).getBoundingClientRect())
    // (1000 + 2 * 16) / 3 - 2 * 16:  the group's negative margins take up the outer spacing
    for (const box of widths) expect(box.width).toBeCloseTo((1000 + 32) / 3 - 32, 0)
    expect(widths[0]!.top).toBe(widths[2]!.top)
  })

  it('`layout="mosaic"` packs cards of different heights into columns, each card whole', async () => {
    const tall = `<ui-card heading="Tall" description="${"A long description that wraps onto many lines. ".repeat(6)}"></ui-card>`
    const wrapper = await ElementFixture.render(
      `<div style="width: 1000px"><ui-cards layout="mosaic" columns="3">${tall}${THREE}</ui-cards></div>`
    )
    const group = wrapper.querySelector("ui-cards")!
    expect(rootOf(group).className).toBe("ui mosaic three cards")
    const boxes = cardsOf(group).map((card) => rootOf(card).getBoundingClientRect())
    // the tall card fills column one;  the short ones go down the next two
    expect(boxes[0]!.height).toBeGreaterThan(boxes[1]!.height * 1.5)
    const lefts = new Set(boxes.map((box) => Math.round(box.left)))
    expect(lefts.size).toBe(3)
    for (const box of boxes) expect(box.width).toBeCloseTo(boxes[0]!.width, 0)
    // the card's DOM element is the column's box now (epic spell-main T4):  it never splits
    expect(style(cardsOf(group)[0]!).breakInside).toBe("avoid")
  })

  it("a mosaic never pulls what follows it up over its last row", async () => {
    const tall = `<ui-card heading="Tall" description="${"A long description that wraps onto many lines. ".repeat(6)}"></ui-card>`
    const wrapper = await ElementFixture.render(
      `<div style="width: 1000px"><ui-cards layout="mosaic" columns="3">${tall}${THREE}</ui-cards><p style="margin: 0">After</p></div>`
    )
    const group = wrapper.querySelector("ui-cards")!
    const lastRow = Math.max(...cardsOf(group).map((card) => rootOf(card).getBoundingClientRect().bottom))
    expect(wrapper.querySelector("p")!.getBoundingClientRect().top).toBeGreaterThanOrEqual(lastRow)
  })

  it("doubles and stacks by its OWN width (container queries)", async () => {
    const four = `${THREE}<ui-card heading="D"></ui-card>`
    const wrapper = await ElementFixture.render(
      `<div style="width: 1200px"><div style="width: 600px"><ui-cards columns="4" doubling>${four}</ui-cards></div>` +
        `<div style="width: 600px"><ui-cards columns="4" stackable>${four}</ui-cards></div></div>`
    )
    const [doubling, stackable] = [...wrapper.querySelectorAll("ui-cards")]
    const doubled = cardsOf(doubling!).map((card) => rootOf(card).getBoundingClientRect())
    // two to a row
    expect(doubled[0]!.top).toBe(doubled[1]!.top)
    expect(doubled[2]!.top).toBeGreaterThan(doubled[1]!.top)
    const stacked = cardsOf(stackable!).map((card) => rootOf(card).getBoundingClientRect())
    expect(stacked[1]!.top).toBeGreaterThan(stacked[0]!.top)
    expect(stacked[0]!.width).toBeCloseTo(600, 0)
  })

  it('`stack-with="page"` doubles and stacks by the SCREEN;  the token too, and the attribute beats it', async () => {
    const four = `${THREE}<ui-card heading="D"></ui-card>`
    const wrapper = await ElementFixture.render(
      `<div style="width: 600px"><ui-cards columns="4" stackable stack-with="page">${four}</ui-cards>` +
        `<div style="--ui-stack-with: page"><ui-cards columns="4" stackable>${four}</ui-cards>` +
        `<ui-cards columns="4" stackable stack-with="container">${four}</ui-cards></div></div>`
    )
    const [own, token, container] = [...wrapper.querySelectorAll("ui-cards")]
    expect(rootOf(own!).className).toBe("ui stackable four stack-with-page cards")
    await Viewport.resize(1200)
    await expect.poll(() => [oneRow(own!), oneRow(token!), oneRow(container!)]).toEqual([true, true, false])
    await Viewport.resize(500)
    await expect.poll(() => [oneRow(own!), oneRow(token!)]).toEqual([false, false])

    /** Whether the first two cards of `group` sit in one row. */
    function oneRow(group: Element) {
      const [a, b] = cardsOf(group).map((card) => rootOf(card).getBoundingClientRect())
      return a!.top === b!.top
    }
  })

  it("centres its rows", async () => {
    const wrapper = await ElementFixture.render(
      `<div style="width: 1000px"><ui-cards align="center"><ui-card></ui-card></ui-cards></div>`
    )
    const card = rootOf(cardsOf(wrapper.querySelector("ui-cards")!)[0]!).getBoundingClientRect()
    expect(card.left - wrapper.getBoundingClientRect().left).toBeCloseTo((1000 - 290) / 2, 0)
  })

  it("lets a card leave its group:  no role, no group classes", async () => {
    const group = await render(`<ui-cards appearance="raised"><ui-card heading="Moving"></ui-card></ui-cards>`)
    const card = cardsOf(group)[0]!
    group.after(card)
    await ElementFixture.tick()
    await ElementFixture.tick()
    expect(card.matches(":state(in-cards)")).toBe(false)
    expect(card.internals.role).toBeNull()
    expect(rootOf(card).className).toBe("ui card")
  })
})

////////////////
// ## Keyboard
////////////////

describe("<ui-card> keyboard", () => {
  it("is one Tab stop as a link card, followed with Enter", async () => {
    const wrapper = await ElementFixture.render(
      `<div><button>Before</button><ui-card link="#kristy" heading="Kristy" description="Art director"></ui-card><ui-card heading="Plain"></ui-card><button>After</button></div>`
    )
    const [before, after] = wrapper.querySelectorAll("button")
    const card = wrapper.querySelector("ui-card")!
    before!.focus()
    await Keys.tab()
    expect(card.shadowRoot!.activeElement).toBe(rootOf(card))
    expect(style(rootOf(card)).outlineStyle).toBe("solid")
    let followed = ""
    rootOf(card).addEventListener("click", (event) => {
      followed = (event.currentTarget as HTMLAnchorElement).hash
      event.preventDefault()
    })
    await userEvent.keyboard("{Enter}")
    expect(followed).toBe("#kristy")
    // a plain card is no stop
    await Keys.tab()
    expect(document.activeElement).toBe(after)
  })
})

////////////////
// ## Clicks
////////////////

describe("<ui-card> takes a click anywhere", () => {
  it("Solid's onClick:  anywhere on it is the card's, a button or link inside never, and its look says so", async () => {
    const { render: mount } = await import("@solidjs/web")
    const { default: h } = await import("@solidjs/h")
    const box = document.createElement("div")
    document.body.append(box)
    let clicks = 0
    let pressed = 0
    const onCard = (_event: Event) => clicks++
    const onButton = (_event: Event) => pressed++
    const dispose = mount(
      () =>
        h("ui-card", { onClick: onCard }, [
          h("span", { id: "words" }, "Words"),
          h("ui-button", { id: "b", onClick: onButton }, "Go"),
          h("a", { id: "a", href: "#inner" }, "In")
        ]) as unknown as Element,
      box
    )
    await ElementFixture.settle(box)
    const card = box.querySelector("ui-card")!
    await userEvent.click(box.querySelector("#words")!)
    expect(clicks).toBe(1)
    await userEvent.click(box.querySelector("#b")!)
    expect([clicks, pressed]).toEqual([1, 1])
    await userEvent.click(box.querySelector("#a")!)
    expect(clicks).toBe(1)
    expect(rootOf(card).className).toContain("link")
    dispose()
    box.remove()
    location.hash = ""
  })

  it("a handler added with addEventListener only hears the card's own", async () => {
    const card = await render(`<ui-card><ui-content>Words</ui-content><button id="b">Go</button></ui-card>`)
    let heard = 0
    const listener = () => heard++
    card.addEventListener("click", listener)
    await ElementFixture.settle()
    await userEvent.click(card.querySelector("ui-content")!)
    await userEvent.click(card.querySelector("#b")!)
    expect(heard).toBe(1)
    card.removeEventListener("click", listener)
    await userEvent.click(card.querySelector("ui-content")!)
    expect(heard).toBe(1)
  })

  it("shows the pointer over all of it, and rises", async () => {
    const card = await render(`<ui-card heading="Hover me"></ui-card>`)
    card.addEventListener("click", () => undefined)
    await ElementFixture.settle()
    await userEvent.hover(rootOf(card))
    await expect.poll(() => style(rootOf(card)).cursor).toBe("pointer")
    await expect.poll(() => style(rootOf(card)).transform).toBe("matrix(1, 0, 0, 1, 0, -3)")
    await userEvent.unhover(rootOf(card))
  })

  it("is one Tab stop, and Enter clicks it;  a plain card is none", async () => {
    const wrapper = await ElementFixture.render(
      `<div><button>Before</button><ui-card heading="Kristy"></ui-card><button>After</button></div>`
    )
    const card = wrapper.querySelector("ui-card")!
    const before = wrapper.querySelector("button")!
    await ElementFixture.settle(wrapper)
    expect(rootOf(card).hasAttribute("tabindex")).toBe(false)
    let pressed = 0
    card.addEventListener("click", () => pressed++)
    await ElementFixture.settle(wrapper)
    expect(rootOf(card).getAttribute("tabindex")).toBe("0")
    expect(rootOf(card).getAttribute("role")).toBe("link")
    before.focus()
    await Keys.tab()
    expect(card.shadowRoot!.activeElement).toBe(rootOf(card))
    expect(style(rootOf(card)).outlineStyle).toBe("solid")
    await userEvent.keyboard("{Enter}")
    expect(pressed).toBe(1)
    await Keys.tab()
    expect(document.activeElement).toBe(wrapper.querySelectorAll("button")[1])
  })

  it("Enter on a button inside is the button's", async () => {
    const card = await render(`<ui-card><button id="b">Go</button></ui-card>`)
    let heard = 0
    card.addEventListener("click", () => heard++)
    card.querySelector<HTMLButtonElement>("#b")!.focus()
    await userEvent.keyboard("{Enter}")
    expect(heard).toBe(0)
  })

  it("selecting its text doesn't open it", async () => {
    const card = await render(`<ui-card><ui-content><p id="words">Some words to select</p></ui-content></ui-card>`)
    let heard = 0
    card.addEventListener("click", () => heard++)
    getSelection()!.selectAllChildren(card.querySelector("#words")!)
    card.querySelector<HTMLElement>("#words")!.click()
    expect(heard).toBe(0)
    getSelection()!.removeAllRanges()
    card.querySelector<HTMLElement>("#words")!.click()
    expect(heard).toBe(1)
  })

  it("a link card follows from anywhere;  a control inside doesn't make it follow", async () => {
    const card = await render(`<ui-card link="#card"><ui-content id="words">Words</ui-content><input id="i"></ui-card>`)
    const prevented = (target: HTMLElement) => {
      let was: boolean | undefined
      card.parentElement!.addEventListener(
        "click",
        (event) => {
          was = event.defaultPrevented
          event.preventDefault()
        },
        { once: true }
      )
      target.click()
      return was
    }
    expect(prevented(card.querySelector<HTMLElement>("#words")!)).toBe(false)
    expect(prevented(card.querySelector<HTMLElement>("#i")!)).toBe(true)
  })

  it("a nested link in a link card keeps its own click:  nothing prevents it", async () => {
    const card = await render(`<ui-card link="#card"><a id="a" href="#inner">In</a></ui-card>`)
    let prevented: boolean | undefined
    card.parentElement!.addEventListener(
      "click",
      (event) => {
        prevented = event.defaultPrevented
        event.preventDefault()
      },
      { once: true }
    )
    card.querySelector<HTMLElement>("#a")!.click()
    expect(prevented).toBe(false)
  })

  it("keeps what's inside to its rounded corners", async () => {
    const card = await render(`<ui-card image="${PHOTO}" heading="Poster"></ui-card>`)
    expect(style(rootOf(card)).overflow).toBe("clip")
  })
})

////////////////
// ## Accessibility
////////////////

describe("<ui-card> accessibility", () => {
  it.each(Object.keys(EXAMPLES))("axe passes on %s", async (path) => {
    const root = await ElementFixture.render(EXAMPLES[path]!)
    await ElementFixture.settle(root)
    await expectAccessible(root)
  })
})
