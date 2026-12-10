import { describe, expect, it, onTestFinished } from "vite-plus/test"

import { expectAccessible } from "spell/test-helpers/A11y"

import { ElementFixture } from "spell/test-helpers/ElementFixture"
import type { DOMElement } from "spell/element"

import "spell/ui/components/ui-text"
import "spell/ui/components/ui-icon"
import "spell/ui/components/ui-parts"

/** Element-markup rewrites of every example, by path. */
const EXAMPLES = import.meta.glob<string>("/src/components/ui-text/examples/elements/*.html", {
  query: "?raw",
  import: "default",
  eager: true
})

/** Render one `<ui-text>`;  returns it with its root. */
async function text(html: string) {
  const host = await ElementFixture.render<DOMElement>(html)
  const root = host.shadowRoot!.querySelector<HTMLElement>("[part~=text]")!
  return { host, root }
}

////////////////
// ## Rendering
////////////////

describe("<ui-text> classes", () => {
  it.each([
    ["", "ui text"],
    ['size="large"', "ui large text"],
    ['size="medium"', "ui text"],
    ['color="red"', "ui red text"],
    ['state="error"', "ui error text"],
    ['color="red" inverted', "ui red inverted text"],
    ['inverted="no"', "ui text"],
    ['disabled="yes"', "ui disabled text"],
    ['size="huge" color="blue" state="warning" disabled', "ui huge blue warning disabled text"]
  ])("<ui-text %s>", async (attributes, classes) => {
    const { root } = await text(`<ui-text ${attributes}>Words</ui-text>`)
    expect(root.localName).toBe("span")
    expect(root.className).toBe(classes)
    expect(root.querySelector("slot")).not.toBeNull()
  })

  it("follows attribute changes", async () => {
    const { host, root } = await text(`<ui-text color="red">Words</ui-text>`)
    host.setAttribute("color", "green")
    await ElementFixture.tick()
    expect(root.className).toBe("ui green text")
  })
})

describe("<ui-text> states and looks", () => {
  it("sets :state(disabled)", async () => {
    const { host } = await text(`<ui-text disabled>x</ui-text>`)
    expect(host.matches(":state(disabled)")).toBe(true)
    host.removeAttribute("disabled")
    await ElementFixture.tick()
    expect(host.matches(":state(disabled)")).toBe(false)
  })

  it("flows inline:  the element is an inline box round the span, sized against the surrounding text", async () => {
    const { host, root } = await text(`<ui-text size="huge">x</ui-text>`)
    expect(getComputedStyle(host).display).toBe("inline")
    expect(getComputedStyle(root).display).toBe("inline")
    const surrounding = Number.parseFloat(getComputedStyle(host.parentElement!).fontSize)
    expect(Number.parseFloat(getComputedStyle(root).fontSize)).toBeCloseTo(surrounding * 4, 0)
  })

  it("a paragraph is a block round its `<p>`", async () => {
    const { host } = await text(`<ui-text paragraph>x</ui-text>`)
    expect(getComputedStyle(host).display).toBe("block")
  })

  it("`style` opacity fades it:  the element has a box (epic spell-main T4)", async () => {
    const { host } = await text(`<ui-text style="opacity: 0.25">x</ui-text>`)
    expect(getComputedStyle(host).opacity).toBe("0.25")
  })

  it("paints a hue different from uncoloured text", async () => {
    const { root: plain } = await text(`<ui-text>x</ui-text>`)
    const { root: red } = await text(`<ui-text color="red">x</ui-text>`)
    expect(getComputedStyle(red).color).not.toBe(getComputedStyle(plain).color)
  })
})

////////////////
// ## Tokens
////////////////

describe("<ui-text> tokens from outside", () => {
  /** The inner box's opacity. */
  function measure(host: Element): string {
    return getComputedStyle(host.shadowRoot!.querySelector("[part~=text]")!).opacity
  }

  /** The element under test. */
  const MARKUP = `<ui-text disabled>Off</ui-text>`

  it("takes a token set on the element", async () => {
    const host = await ElementFixture.render(
      MARKUP.replace("<ui-text", `<ui-text style="--ui-text-disabled-opacity: 0.25"`)
    )
    expect(measure(host)).toBe("0.25")
  })

  it("takes a token set on an ANCESTOR", async () => {
    const wrapper = await ElementFixture.render(
      `<section style="--ui-text-disabled-opacity: 0.25"><div>${MARKUP}</div></section>`
    )
    expect(measure(wrapper.querySelector("ui-text")!)).toBe("0.25")
  })

  it("takes a token set through `::part(text)`", async () => {
    const wrapper = await ElementFixture.render(
      `<div><style>.themed::part(text) { --ui-text-disabled-opacity: 0.25 }</style>${MARKUP.replace("<ui-text", '<ui-text class="themed"')}</div>`
    )
    expect(measure(wrapper.querySelector("ui-text")!)).toBe("0.25")
  })

  it("takes a token set on `:root`", async () => {
    document.documentElement.style.setProperty("--ui-text-disabled-opacity", "0.25")
    onTestFinished(() => {
      document.documentElement.style.removeProperty("--ui-text-disabled-opacity")
    })
    const host = await ElementFixture.render(MARKUP)
    expect(measure(host)).toBe("0.25")
  })

  it("keeps its defaults when nothing is set", async () => {
    const host = await ElementFixture.render(MARKUP)
    const probe = await ElementFixture.render(`<span style="opacity: var(--ui-disabled-opacity)"></span>`)
    expect(measure(host)).toBe(getComputedStyle(probe).opacity)
  })

  it("variations:  a size reads its ratio token", async () => {
    const host = await ElementFixture.render(
      `<div style="font-size: 16px"><ui-text size="large" style="--ui-text-size-large: 3">Big</ui-text></div>`
    )
    const root = host.querySelector("ui-text")!.shadowRoot!.querySelector("[part~=text]")!
    expect(getComputedStyle(root).fontSize).toBe("48px")
  })
})

////////////////
// ## Accessibility
////////////////

describe("<ui-text> accessibility", () => {
  it.each(Object.keys(EXAMPLES))("axe passes on %s", async (path) => {
    const root = await ElementFixture.render(EXAMPLES[path]!)
    await expectAccessible(root)
  })
})

////////////////
// ## Links and letters
//
// The shared `link` and `font` (epic `ui-gaps` P3).
////////////////

describe("<ui-text> link and font", () => {
  it("draws a real link with `link`, in its `target`, that the keyboard reaches", async () => {
    const { host, root } = await text(`<ui-text link="help.html" target="_blank">the help</ui-text>`)
    expect(root.localName).toBe("a")
    expect([root.getAttribute("href"), root.getAttribute("target")]).toEqual(["help.html", "_blank"])
    expect(root.tabIndex).toBe(0)
    await expectAccessible(host)
  })

  it("draws each `font` word as its HTML element, outermost first", async () => {
    const { root } = await text(`<ui-text font="italic bold highlight">free</ui-text>`)
    expect(root.querySelector("strong > em > mark > slot")).not.toBe(null)
  })

  it("follows a change of `font`", async () => {
    const { host, root } = await text(`<ui-text font="bold">free</ui-text>`)
    host.setAttribute("font", "code")
    await ElementFixture.settle()
    expect([root.querySelector("strong"), root.querySelector("code > slot")]).toEqual([null, expect.anything()])
  })
})

describe("<ui-text> letters as bare attributes", () => {
  it("draws each face written bare, as `font` does:  `<ui-text bold italic>`", async () => {
    const { host, root } = await text(`<ui-text bold italic highlight>free</ui-text>`)
    expect(root.querySelector("strong > em > mark > slot")).not.toBe(null)
    expect(host.matches(":state(font-bold)")).toBe(true)
  })

  it("`font` still says the same, beside the bare ones", async () => {
    const { root } = await text(`<ui-text bold font="italic">free</ui-text>`)
    expect(root.querySelector("strong > em > slot")).not.toBe(null)
  })

  it("draws `code` as inline code, in the theme's code font", async () => {
    const { root } = await text(`<ui-text code>yarn review</ui-text>`)
    const code = root.querySelector("code")!
    expect(getComputedStyle(code).fontFamily).toBe(
      getComputedStyle(document.documentElement).getPropertyValue("--ui-font-family-mono").trim()
    )
  })

  it.each([
    ["headline", "--ui-font-family-heading"],
    ["subhead", "--ui-font-family-subhead"],
    ["serif", "--ui-font-family-serif"],
    ["sans-serif", "--ui-font-family-sans"],
    ["typewriter", "--ui-font-family-typewriter"]
  ])("<ui-text %s> takes the theme's family", async (family, token) => {
    const { root } = await text(`<ui-text ${family}>Words</ui-text>`)
    expect(getComputedStyle(root).fontFamily).toBe(
      getComputedStyle(document.documentElement).getPropertyValue(token).trim()
    )
  })

  it("`all-caps` and `title-caps` change its letters' case, beside a family", async () => {
    const all = await text(`<ui-text all-caps serif>Words</ui-text>`)
    const title = await text(`<ui-text font="title-caps">two words</ui-text>`)
    expect([getComputedStyle(all.root).textTransform, getComputedStyle(title.root).textTransform]).toEqual([
      "uppercase",
      "capitalize"
    ])
  })

  it("one family at a time:  `code` before `serif`, `serif` before `typewriter`", async () => {
    const both = await text(`<ui-text serif typewriter>Words</ui-text>`)
    const code = await text(`<ui-text code font="serif">Words</ui-text>`)
    expect([
      both.host.matches(":state(font-serif)"),
      both.host.matches(":state(font-typewriter)"),
      code.host.matches(":state(font-serif)"),
      !!code.root.querySelector("code")
    ]).toEqual([true, false, false, true])
  })

  it('a size in `font`:  `font="14/28"` is 14px letters on 28px lines', async () => {
    const wrapper = await ElementFixture.render<HTMLElement>(
      `<div><ui-text paragraph font="14/28">Words</ui-text></div>`
    )
    const root = wrapper.querySelector("ui-text")!.shadowRoot!.querySelector<HTMLElement>("[part~=text]")!
    expect([getComputedStyle(root).fontSize, getComputedStyle(root).lineHeight]).toEqual(["14px", "28px"])
  })
})

describe("<ui-text paragraph> and <ui-link>", () => {
  it("`paragraph`:  a `<p>`, a block with the body's line height and a line's space under it", async () => {
    const wrapper = await ElementFixture.render<HTMLElement>(
      `<div><ui-text paragraph>One.</ui-text><ui-text paragraph>Two.</ui-text></div>`
    )
    await ElementFixture.settle()
    const [first, second] = [...wrapper.querySelectorAll("ui-text")].map((host) =>
      host.shadowRoot!.querySelector<HTMLElement>("[part~=text]")!
    )
    expect(first!.localName).toBe("p")
    expect(getComputedStyle(first!).display).toBe("block")
    expect(second!.getBoundingClientRect().top).toBeGreaterThan(first!.getBoundingClientRect().bottom)
    expect(getComputedStyle(second!).marginBlockEnd).toBe("0px")
  })

  it("`paragraph`:  a blank line in its text is a line break, a single line break a space", async () => {
    const one = await text(`<ui-text paragraph>One line\nand more</ui-text>`)
    const two = await text(`<ui-text paragraph>First line\n\n  Second line</ui-text>`)
    const lines = (root: HTMLElement) =>
      Math.round(root.getBoundingClientRect().height / parseFloat(getComputedStyle(root).lineHeight))
    expect([one.host.textContent, lines(one.root), two.host.textContent, lines(two.root)]).toEqual([
      "One line and more",
      1,
      "First line\nSecond line",
      2
    ])
  })

  it("`paragraph` with `link`:  a link inside the paragraph", async () => {
    const { root } = await text(`<ui-text paragraph link="help.html">the help</ui-text>`)
    expect(root.localName).toBe("p")
    expect(root.querySelector("a")!.getAttribute("href")).toBe("help.html")
  })

  it("`disabled` drops the link", async () => {
    const { root } = await text(`<ui-text link="help.html" disabled>the help</ui-text>`)
    expect(root.localName).toBe("span")
  })

  it("`<ui-link>`:  a link of its own, in the text's look", async () => {
    const host = await ElementFixture.render<DOMElement>(`<ui-link link="help.html" font="bold">help</ui-link>`)
    await ElementFixture.settle()
    const root = host.shadowRoot!.querySelector<HTMLElement>("[part~=text]")!
    expect([root.localName, root.className, root.getAttribute("href")]).toEqual(["a", "ui text", "help.html"])
    expect(root.querySelector("strong > slot")).not.toBe(null)
    await expectAccessible(host)
  })

  it("`<ui-link>` holding only an icon, after a name in a header:  a small gap, and never on a line of its own", async () => {
    const box = await ElementFixture.render(
      `<div style="width: 600px"><ui-header>Ann Smithson<ui-link link="https://example.com" aria-label="Elsewhere">` +
        `<ui-icon name="star"></ui-icon></ui-link></ui-header></div>`
    )
    await ElementFixture.settle()
    const link = box.querySelector("ui-link")!
    expect(link.matches(":state(icon-only)")).toBe(true)
    const a = link.shadowRoot!.querySelector("a")!
    const fontSize = parseFloat(getComputedStyle(a).fontSize)
    expect(parseFloat(getComputedStyle(a).marginInlineStart)).toBeCloseTo(0.35 * fontSize, 1)
    // narrower than the name and its icon:  the name breaks at its space, and the icon goes down WITH its word
    const name = link.previousSibling!
    const line = () => {
      const range = document.createRange()
      range.selectNodeContents(name)
      return [...range.getClientRects()]
    }
    ;(box as HTMLElement).style.width = `${a.getBoundingClientRect().right - line()[0]!.left - 4}px`
    const icon = a.getBoundingClientRect()
    const words = line()
    expect(words.length).toBe(2)
    expect(Math.abs(words[1]!.top + words[1]!.height / 2 - (icon.top + icon.height / 2))).toBeLessThan(
      words[1]!.height / 2
    )
  })

  it("`<ui-link>` with words is not icon-only, and keeps no gap", async () => {
    const box = await ElementFixture.render(
      `<div><ui-header>Ann<ui-link link="https://example.com">her page <ui-icon name="star"></ui-icon></ui-link></ui-header></div>`
    )
    await ElementFixture.settle()
    const link = box.querySelector("ui-link")!
    expect(link.matches(":state(icon-only)")).toBe(false)
    expect(getComputedStyle(link.shadowRoot!.querySelector("a")!).marginInlineStart).toBe("0px")
  })

  it("`<ui-link disabled>`:  no longer a link", async () => {
    const host = await ElementFixture.render<DOMElement>(`<ui-link link="help.html" disabled>help</ui-link>`)
    await ElementFixture.settle()
    expect(host.shadowRoot!.querySelector("[part~=text]")!.localName).toBe("span")
  })
})

////////////////
// ## A stand-in, its lines, and its fades (epic spell-main T4)
////////////////

describe("<ui-text> placeholder", () => {
  it("bare:  the text itself, faint at the theme's 0.33", async () => {
    const { host } = await text(`<ui-text placeholder>None</ui-text>`)
    expect([host.matches(":state(placeholder)"), getComputedStyle(host).opacity]).toEqual([true, "0.33"])
  })

  it("from a page's yes or no:  `false` and `no` draw it as data", async () => {
    const { host } = await text(`<ui-text placeholder="no">5</ui-text>`)
    expect([host.matches(":state(placeholder)"), getComputedStyle(host).opacity]).toEqual([false, "1"])
  })

  it("takes the theme's strength, `--ui-text-placeholder-opacity`", async () => {
    const { host } = await text(`<ui-text placeholder style="--ui-text-placeholder-opacity: 0.5">None</ui-text>`)
    expect(getComputedStyle(host).opacity).toBe("0.5")
  })

  it("with a text:  that text, faint, while its own is empty;  its own, as data, once there", async () => {
    const { host, root } = await text(`<ui-text placeholder="Not known"> </ui-text>`)
    const empty = [root.textContent, host.matches(":state(placeholder)"), root.querySelector("slot")]
    host.textContent = "42"
    await ElementFixture.settle()
    const filled = [root.textContent, host.matches(":state(placeholder)"), !!root.querySelector("slot")]
    expect([empty, filled]).toEqual([
      ["Not known", true, null],
      ["", false, true]
    ])
  })
})

describe("<ui-text> wrap and ellipsis", () => {
  it.each([
    ["wrap", "normal", "normal"],
    ['wrap="words"', "normal", "normal"],
    ['wrap="anywhere"', "normal", "anywhere"],
    ['wrap="none"', "nowrap", "normal"]
  ])("<ui-text %s>:  white-space %s, overflow-wrap %s", async (attributes, whiteSpace, overflowWrap) => {
    const { root } = await text(`<ui-text ${attributes}>Words</ui-text>`)
    const style = getComputedStyle(root)
    expect([style.whiteSpace, style.overflowWrap]).toEqual([whiteSpace, overflowWrap])
  })

  it("`wrap=\"words\"` undoes a `nowrap` round it", async () => {
    const wrapper = await ElementFixture.render(`<div style="white-space: nowrap"><ui-text wrap="words">a b</ui-text></div>`)
    const root = wrapper.querySelector("ui-text")!.shadowRoot!.querySelector("[part~=text]")!
    expect(getComputedStyle(root).whiteSpace).toBe("normal")
  })

  it("`ellipsis`:  one line, cut off with … at its parent's width", async () => {
    const wrapper = await ElementFixture.render(
      `<div style="width: 60px"><ui-text ellipsis>A long line of words that never fits</ui-text></div>`
    )
    const host = wrapper.querySelector("ui-text")!
    const style = getComputedStyle(host)
    expect([style.whiteSpace, style.textOverflow, style.overflow]).toEqual(["nowrap", "ellipsis", "hidden"])
    expect(host.getBoundingClientRect().width).toBeLessThanOrEqual(60)
  })

  it("`ellipsis` in a row:  shrinks to the room left", async () => {
    const wrapper = await ElementFixture.render(
      `<div style="display: flex; width: 100px"><span style="flex: none; width: 40px"></span><ui-text ellipsis>A long line of words that never fits</ui-text></div>`
    )
    expect(wrapper.querySelector("ui-text")!.getBoundingClientRect().width).toBeLessThanOrEqual(60)
  })
})

describe("<ui-text> fades:  the stronger wins, never multiplied", () => {
  /** The opacity drawn, the element's times its inner box's. */
  function drawn(host: Element): number {
    const inner = host.shadowRoot!.querySelector("[part~=text]")!
    return Number(getComputedStyle(host).opacity) * Number(getComputedStyle(inner).opacity)
  }

  it.each([
    ['opacity="0.5"', 0.5],
    ['opacity="50%"', 0.5],
    ["disabled", 0.45],
    ['opacity="0.5" disabled', 0.45],
    ['opacity="0.2" disabled', 0.2],
    ["placeholder disabled", 0.33],
    ['placeholder opacity="0.5"', 0.33],
    ['placeholder opacity="0.1"', 0.1]
  ])("<ui-text %s>:  %s", async (attributes, opacity) => {
    const { host } = await text(`<ui-text ${attributes}>x</ui-text>`)
    expect(drawn(host)).toBeCloseTo(opacity, 2)
  })
})
