import { describe, expect, it, onTestFinished } from "vite-plus/test"

import { expectAccessible } from "spell/test-helpers/A11y"

import { ElementFixture } from "spell/test-helpers/ElementFixture"
import type { DOMElement } from "spell/element"

import "spell/ui/components/ui-image"

/** Element-markup rewrites of every example, by path. */
const EXAMPLES = import.meta.glob<string>("/src/components/ui-image/examples/elements/*.html", {
  query: "?raw",
  import: "default",
  eager: true
})

/** A 2x1 image. */
const SRC =
  "data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22200%22 height=%22100%22%3E%3C/svg%3E"

/** Render one `<ui-image>`;  returns it with its root. */
async function image(html: string) {
  const host = await ElementFixture.render<DOMElement>(html)
  const root = host.shadowRoot!.querySelector<HTMLElement>("[part~=image]")!
  return { host, root }
}

////////////////
// ## Classes
////////////////

describe("<ui-image> classes", () => {
  it.each([
    ["", "ui image"],
    ['size="small"', "ui small image"],
    ['size="medium"', "ui image"],
    ["avatar", "ui avatar image"],
    ['appearance="bordered rounded"', "ui bordered rounded image"],
    ['align="center" fluid', "ui centered fluid image"],
    ["inline disabled", "ui disabled inline image"],
    ['floated="right"', "ui right floated image right-floated"],
    ['spacing="md"', "ui spaced image"],
    ['spacing="left"', "ui left spaced image left-spaced"],
    ['vertical-align="middle"', "ui middle aligned image middle-aligned"],
    ['background="yellow"', "ui yellow background image"],
    [
      'size="tiny" appearance="circular" floated="left" vertical-align="top"',
      "ui tiny left floated circular top aligned image left-floated top-aligned"
    ]
  ])("<ui-image %s>", async (attributes, classes) => {
    const { root } = await image(`<ui-image src="${SRC}" alt="x" ${attributes}></ui-image>`)
    expect(root.localName).toBe("img")
    expect(root.className).toBe(classes)
  })
})

////////////////
// ## Background
////////////////

describe("<ui-image background>", () => {
  it("draws the hue's light tint behind the picture, with room round it", async () => {
    const { root } = await image(`<ui-image src="${SRC}" alt="" background="yellow"></ui-image>`)
    const style = getComputedStyle(root)
    expect([style.backgroundColor === "rgba(0, 0, 0, 0)", Number.parseFloat(style.paddingTop) > 0]).toEqual([
      false,
      true
    ])
  })

  it("with `circular`, a disc behind the whole picture:  never cropped", async () => {
    const { root } = await image(`<ui-image src="${SRC}" alt="" appearance="circular" background="yellow"></ui-image>`)
    const style = getComputedStyle(root)
    expect([style.borderTopLeftRadius, style.backgroundImage.startsWith("radial-gradient")]).toEqual(["0px", true])
  })
})

////////////////
// ## Image
////////////////

describe("<ui-image> image", () => {
  it("passes src, alt, width, height and loading through to the <img>", async () => {
    const { root } = await image(
      `<ui-image src="${SRC}" alt="A field" width="200" height="100" loading="lazy"></ui-image>`
    )
    const img = root as HTMLImageElement
    expect(img).toMatchObject({ src: SRC, alt: "A field", loading: "lazy" })
    expect(img.getAttribute("width")).toBe("200")
    expect(img.getAttribute("height")).toBe("100")
  })

  it('marks `alt=""` decorative, and leaves a missing alt missing', async () => {
    const { root: decorative } = await image(`<ui-image src="${SRC}" alt=""></ui-image>`)
    expect(decorative.getAttribute("alt")).toBe("")
    expect(decorative.matches(":is([alt=''])")).toBe(true)
    const { root: missing } = await image(`<ui-image src="${SRC}"></ui-image>`)
    expect(missing.hasAttribute("alt")).toBe(false)
  })

  it("follows `alt` and `src`", async () => {
    const { host, root } = await image(`<ui-image src="${SRC}" alt="One"></ui-image>`)
    host.setAttribute("alt", "Two")
    host.setAttribute("src", "data:,")
    await ElementFixture.tick()
    expect(root.getAttribute("alt")).toBe("Two")
    expect(root.getAttribute("src")).toBe("data:,")
  })

  it("wraps the <img> in a link with href:  classes on the link, the image named by alt", async () => {
    const { root } = await image(`<ui-image link="#photo" size="small" src="${SRC}" alt="Profile"></ui-image>`)
    expect(root).toMatchObject({ localName: "a", className: "ui small image" })
    expect(root.getAttribute("href")).toBe("#photo")
    const img = root.querySelector("img")!
    expect(img.getAttribute("part")).toBe("img")
    expect(img.hasAttribute("class")).toBe(false)
    expect(img.alt).toBe("Profile")
  })

  it("opens its link in the shared `target`", async () => {
    const { root } = await image(`<ui-image link="#photo" target="_blank" src="${SRC}" alt="Profile"></ui-image>`)
    expect(root.getAttribute("target")).toBe("_blank")
  })

  it("drops a disabled link's href, with aria-disabled and :state(disabled)", async () => {
    const { host, root } = await image(`<ui-image link="#x" disabled src="${SRC}" alt="X"></ui-image>`)
    expect(root.hasAttribute("href")).toBe(false)
    expect(root.getAttribute("aria-disabled")).toBe("true")
    expect(host.matches(":state(disabled)")).toBe(true)
  })

  it("has a box of its own round the root, the image box, sized by `size`", async () => {
    const { host, root } = await image(`<ui-image size="small" src="${SRC}" alt="x"></ui-image>`)
    expect(getComputedStyle(host).display).toBe("inline") // a box of its own (epic spell-main T4)
    expect(root.getBoundingClientRect().width).toBeCloseTo(150, 0)
  })

  it("hides with the global hidden attribute", async () => {
    const { root } = await image(`<ui-image hidden src="${SRC}" alt="x"></ui-image>`)
    expect(root.getBoundingClientRect().width).toBe(0)
  })
})

////////////////
// ## `<ui-images>`
////////////////

describe("<ui-image aspect-ratio crop>", () => {
  /** Render `attributes` on a 2x1 picture 120px wide;  its box's size and fit. */
  async function shaped(attributes: string) {
    const { host } = await image(`<ui-image src="${SRC}" ${attributes}></ui-image>`)
    const box = host.shadowRoot!.querySelector<HTMLElement>("[part~=image]")!
    box.style.width = "120px"
    const img = host.shadowRoot!.querySelector("img")!
    const { width, height } = box.getBoundingClientRect()
    const style = getComputedStyle(img)
    return [Math.round(width), Math.round(height), style.objectFit, style.objectPosition]
  }

  it("`aspect-ratio`:  its shape, the whole picture inside it", async () => {
    expect(await shaped(`aspect-ratio="2:3"`)).toEqual([120, 180, "contain", "50% 50%"])
    expect(await shaped(`aspect-ratio="1"`)).toEqual([120, 120, "contain", "50% 50%"])
  })

  it("`crop`:  it fills its shape, keeping the middle, or the part it names (`true`, as a script writes it, too)", async () => {
    expect(await shaped(`aspect-ratio="2/3" crop`)).toEqual([120, 180, "cover", "50% 50%"])
    expect(await shaped(`aspect-ratio="16:9" crop="top"`)).toEqual([120, 68, "cover", "50% 0%"])
    expect(await shaped(`aspect-ratio="1" crop="true"`)).toEqual([120, 120, "cover", "50% 50%"])
  })

  it("`crop`'s class words, as Fomantic writes a variation", async () => {
    expect((await image(`<ui-image src="${SRC}" crop="top left"></ui-image>`)).root.className).toBe(
      "ui top left cropped image left-cropped top-left top-left-cropped"
    )
  })

  it("with `link`:  the link takes the shape, its picture fills it", async () => {
    const { host } = await image(`<ui-image src="${SRC}" link="#a" aspect-ratio="1" crop></ui-image>`)
    host.shadowRoot!.querySelector<HTMLElement>("a")!.style.width = "100px"
    const img = host.shadowRoot!.querySelector("img")!
    const { width, height } = img.getBoundingClientRect()
    expect([Math.round(width), Math.round(height), getComputedStyle(img).objectFit]).toEqual([100, 100, "cover"])
  })

  it("neither:  no shape of its own, so its `width` / `height` still reserve its space", async () => {
    const { host, root } = await image(`<ui-image src="${SRC}" width="200" height="100"></ui-image>`)
    expect([host.matches(":state(shaped)"), root.className, root.getAttribute("style")]).toEqual([
      false,
      "ui image",
      null
    ])
  })
})

describe("<ui-images>", () => {
  it.each([
    ["", "ui images"],
    ['size="tiny"', "ui tiny images"],
    ['avatar appearance="circular"', "ui avatar circular images"],
    ['vertical-align="bottom"', "ui bottom aligned images bottom-aligned"]
  ])("<ui-images %s>", async (attributes, classes) => {
    const group = await ElementFixture.render<DOMElement>(`<ui-images ${attributes}></ui-images>`)
    const root = group.shadowRoot!.querySelector("[part~=group]")!
    expect(root.className).toBe(classes)
    expect(root.querySelector("slot")).not.toBeNull()
  })

  it("hands its size to the images in it", async () => {
    const group = await ElementFixture.render<DOMElement>(
      `<ui-images size="tiny"><ui-image src="${SRC}" alt="a"></ui-image><ui-image src="${SRC}" alt="b"></ui-image></ui-images>`
    )
    for (const image of group.querySelectorAll("ui-image")) {
      expect(image.shadowRoot!.querySelector("img")!.getBoundingClientRect().width).toBeCloseTo(80, 0)
    }
  })

  it("sizes a plain <img> slotted into it", async () => {
    const group = await ElementFixture.render<DOMElement>(
      `<ui-images size="tiny"><img src="${SRC}" alt="a"></ui-images>`
    )
    expect(group.querySelector("img")!.getBoundingClientRect().width).toBeCloseTo(80, 0)
  })
})

////////////////
// ## Tokens from outside
////////////////

describe("<ui-image> tokens from outside", () => {
  /** The inner image's top-left radius. */
  function radius(host: Element): string {
    return getComputedStyle(host.shadowRoot!.querySelector("[part~=image]")!).borderTopLeftRadius
  }

  /** A rounded image. */
  const ROUNDED = `<ui-image appearance="rounded" src="${SRC}" alt=""></ui-image>`

  it("takes a token set on the element", async () => {
    const { host } = await image(
      `<ui-image appearance="rounded" src="${SRC}" alt="" style="--ui-image-rounded-radius: 20px"></ui-image>`
    )
    expect(radius(host)).toBe("20px")
  })

  it("takes a token set on an ANCESTOR", async () => {
    const wrapper = await ElementFixture.render(
      `<section style="--ui-image-rounded-radius: 20px"><div>${ROUNDED}</div></section>`
    )
    expect(radius(wrapper.querySelector("ui-image")!)).toBe("20px")
  })

  it("takes a token set through `::part(image)`", async () => {
    const wrapper = await ElementFixture.render(
      `<div><style>.themed::part(image) { --ui-image-rounded-radius: 20px }</style>${ROUNDED.replace("<ui-image", '<ui-image class="themed"')}</div>`
    )
    expect(radius(wrapper.querySelector("ui-image")!)).toBe("20px")
  })

  it("takes a token set on `:root`", async () => {
    document.documentElement.style.setProperty("--ui-image-rounded-radius", "20px")
    onTestFinished(() => {
      document.documentElement.style.removeProperty("--ui-image-rounded-radius")
    })
    const { host } = await image(ROUNDED)
    expect(radius(host)).toBe("20px")
  })

  it("keeps its defaults when nothing is set", async () => {
    const { host } = await image(ROUNDED)
    const probe = await ElementFixture.render(`<span style="border-top-left-radius: var(--ui-radius)"></span>`)
    expect(radius(host)).toBe(getComputedStyle(probe).borderTopLeftRadius)
  })

  it("variations:  a size reads its own width token", async () => {
    const { root } = await image(
      `<ui-image size="small" src="${SRC}" alt="" style="--ui-image-width-small: 100px"></ui-image>`
    )
    expect(root.getBoundingClientRect().width).toBe(100)
  })

  it("reaches the members of a group, set on the group", async () => {
    const group = await ElementFixture.render<DOMElement>(
      `<ui-images appearance="rounded" style="--ui-image-rounded-radius: 20px"><ui-image src="${SRC}" alt="a"></ui-image><ui-image src="${SRC}" alt="b"></ui-image></ui-images>`
    )
    for (const member of group.querySelectorAll("ui-image")) expect(radius(member)).toBe("20px")
  })
})

////////////////
// ## Accessibility
////////////////

describe("<ui-image> accessibility", () => {
  it.each(Object.keys(EXAMPLES))("axe passes on %s", async (path) => {
    const root = await ElementFixture.render(EXAMPLES[path]!)
    await expectAccessible(root)
  })
})

////////////////
// ## `link`, and its old name `href`
//
// Owen's request r1 (epic `ui-gaps` P3):  `href` became `link`, still read under its old name.
////////////////

describe("<ui-image> link", () => {
  it.each(["link"])("%s draws a real link", async (name) => {
    const element = await ElementFixture.render(
      `<ui-image NAME="#there" src="${SRC}" alt="There"></ui-image>`.replace("NAME", name)
    )
    expect(element.shadowRoot!.querySelector("a")?.getAttribute("href")).toBe("#there")
  })
})

////////////////
// ## Figure
////////////////

/** A 120 x 80 picture, as a data URL. */
const PICTURE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="teal"/></svg>')}`

describe("<ui-image caption>", () => {
  it("is a figure:  the picture, then its caption under it, no wider than the picture", async () => {
    const host = await ElementFixture.render<DOMElement>(
      `<ui-image src="${PICTURE}" width="120" height="80" alt="" caption="A quiet street at dawn, long before anyone is up"></ui-image>`
    )
    await ElementFixture.settle()
    const figure = host.shadowRoot!.querySelector<HTMLElement>("[part~=figure]")!
    const caption = figure.querySelector<HTMLElement>("[part~=caption]")!
    const image = figure.querySelector<HTMLImageElement>("img")!
    expect([figure.localName, caption.localName]).toEqual(["figure", "figcaption"])
    expect(caption.textContent).toBe("A quiet street at dawn, long before anyone is up")
    expect(caption.getBoundingClientRect().top).toBeGreaterThanOrEqual(image.getBoundingClientRect().bottom - 1)
    expect(caption.getBoundingClientRect().width).toBeLessThanOrEqual(image.getBoundingClientRect().width + 1)
  })

  it("stays a plain image without one", async () => {
    const host = await ElementFixture.render<DOMElement>(`<ui-image src="x.png" alt=""></ui-image>`)
    await ElementFixture.settle()
    expect(host.shadowRoot!.querySelector("figure")).toBeNull()
  })
})
