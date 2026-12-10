import { afterEach, describe, expect, test, vi } from "vite-plus/test"

import { AddressRoutes } from "spell/util/AddressRoutes"
import { LoadOnce } from "spell/util/LoadOnce"

afterEach(() => {
  vi.restoreAllMocks()
  document.body.replaceChildren()
})

describe("AddressRoutes.match()", () => {
  const routes = new AddressRoutes(
    [
      { name: "films", address: "/films" },
      { name: "film", address: "/films/:film" },
      { name: "settings", address: "/settings/:section?" },
      { name: "files", address: "/files/:path*" }
    ],
    (route) => route.address
  )

  test("the first route whose pattern matches, with its parameters", () => {
    expect(routes.match("/films")).toEqual({ route: { name: "films", address: "/films" }, params: {} })
    expect(routes.match("/films/4")?.route.name).toBe("film")
    expect(routes.match("/films/4")?.params).toEqual({ film: "4" })
    expect(routes.match("/settings")?.params).toEqual({})
    expect(routes.match("/settings/billing")?.params).toEqual({ section: "billing" })
    expect(routes.match("/files/a/b c")?.params).toEqual({ path: "a/b c" })
  })

  test("none matching, or a parameter that won't decode, is `undefined`", () => {
    expect(routes.match("/people")).toBeUndefined()
    expect(routes.match("/films/%E0%A4%A")).toBeUndefined()
  })
})

describe("AddressRoutes.linkClicked()", () => {
  /** A click on `element`, inside a link `<a href>` (with `attributes`), in the page;  what `linkClicked()` says. */
  function clickIn(attributes: Record<string, string>, init: MouseEventInit = {}) {
    const link = document.createElement("a")
    for (const [name, value] of Object.entries(attributes)) link.setAttribute(name, value)
    const inside = document.createElement("span")
    link.append(inside)
    document.body.append(link)
    let found: ReturnType<typeof AddressRoutes.linkClicked>
    document.body.addEventListener(
      "click",
      (event) => {
        found = AddressRoutes.linkClicked(event)
        event.preventDefault()
      },
      { once: true }
    )
    inside.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true, button: 0, ...init }))
    return { found: found!, link }
  }

  test("a plain left click on a link:  the link, its `href` as written", () => {
    const { found, link } = clickIn({ href: "#films-4" })
    expect(found).toEqual({ link, href: "#films-4" })
    expect(clickIn({ href: "#x", target: "_self" }).found?.href).toBe("#x")
  })

  test("a click the browser keeps:  a modifier, another button, a download, another window, no address", () => {
    expect(clickIn({ href: "#x" }, { metaKey: true }).found).toBeUndefined()
    expect(clickIn({ href: "#x" }, { ctrlKey: true }).found).toBeUndefined()
    expect(clickIn({ href: "#x" }, { shiftKey: true }).found).toBeUndefined()
    expect(clickIn({ href: "#x" }, { altKey: true }).found).toBeUndefined()
    expect(clickIn({ href: "#x" }, { button: 1 }).found).toBeUndefined()
    expect(clickIn({ href: "#x", download: "" }).found).toBeUndefined()
    expect(clickIn({ href: "#x", target: "_blank" }).found).toBeUndefined()
    expect(clickIn({}).found).toBeUndefined()
  })

  test("looks through a shadow root", () => {
    const host = document.createElement("div")
    const shadow = host.attachShadow({ mode: "open" })
    const link = document.createElement("a")
    link.setAttribute("href", "#films")
    shadow.append(link)
    document.body.append(host)
    let found: ReturnType<typeof AddressRoutes.linkClicked>
    host.addEventListener("click", (event) => {
      found = AddressRoutes.linkClicked(event)
      event.preventDefault()
    })
    link.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true, button: 0 }))
    expect(found!).toEqual({ link, href: "#films" })
  })
})

describe("AddressRoutes.aheadOfLinks()", () => {
  /** A box listening with `aheadOfLinks(start)`, holding a link (`<a href>` or `<x-button link>`), its hover delay 20ms. */
  function box(start: (href: string) => void, { attribute = "href", tag = "a" } = {}) {
    const root = document.createElement("div")
    root.style.setProperty("--ui-hover-delay", "20ms")
    const onLinks = AddressRoutes.aheadOfLinks(start)
    root.addEventListener("pointerover", onLinks)
    root.addEventListener("focusin", onLinks)
    const link = document.createElement(tag)
    link.setAttribute(attribute, "/films/4")
    link.tabIndex = 0
    root.append(link)
    document.body.append(root)
    return link
  }

  test("starts once the pointer has rested on a link for the hover delay, with its address", async () => {
    const start = vi.fn()
    const link = box(start)
    link.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, composed: true }))
    link.dispatchEvent(new PointerEvent("pointerenter"))
    expect(start).not.toHaveBeenCalled()
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(start).toHaveBeenCalledExactlyOnceWith("/films/4")
  })

  test("a `link` attribute counts;  a focus starts at once", () => {
    const start = vi.fn()
    const link = box(start, { attribute: "link", tag: "x-button" })
    link.focus()
    expect(start).toHaveBeenCalledExactlyOnceWith("/films/4")
  })

  test("under Save-Data, a focus waits for the press", () => {
    vi.spyOn(LoadOnce, "isSavingData").mockReturnValue(true)
    const start = vi.fn()
    const link = box(start)
    link.focus()
    expect(start).not.toHaveBeenCalled()
    link.dispatchEvent(new PointerEvent("pointerdown"))
    expect(start).toHaveBeenCalledOnce()
  })
})

describe("AddressRoutes.siteHref() and siteAddressOf():  a site's links carry its host's base (epic `spell-main` I9)", () => {
  /** A site frame with link base `base`, a view's shadow root inside it, and an element in that shadow root. */
  const insideSite = (base: string): Element => {
    const frame = document.createElement("div")
    frame.setAttribute(AddressRoutes.LINK_BASE_ATTRIBUTE, base)
    const view = document.createElement("div")
    frame.append(view)
    const inside = document.createElement("span")
    view.attachShadow({ mode: "open" }).append(inside)
    document.body.append(frame)
    return inside
  }

  test("a site's own address, under the base of the site it's in, through shadow roots", () => {
    const inside = insideSite("/run/@acme/console")
    expect(AddressRoutes.siteHref(inside, "/hardware/systems")).toBe("/run/@acme/console/hardware/systems")
    expect(AddressRoutes.siteHref(inside, "/data?order=-name#record/1")).toBe(
      "/run/@acme/console/data?order=-name#record/1"
    )
    expect(AddressRoutes.siteHref(inside, "/")).toBe("/run/@acme/console")
    expect(AddressRoutes.siteHref(insideSite("/preview/@acme/console"), "/films/2")).toBe(
      "/preview/@acme/console/films/2"
    )
  })

  test("any other link as it is:  out of the site, a section, or no site round it", () => {
    const inside = insideSite("/run/@acme/console")
    expect(AddressRoutes.siteHref(inside, "https://example.com/x")).toBe("https://example.com/x")
    expect(AddressRoutes.siteHref(inside, "//example.com/x")).toBe("//example.com/x")
    expect(AddressRoutes.siteHref(inside, "#usage")).toBe("#usage")
    expect(AddressRoutes.siteHref(document.createElement("span"), "/films")).toBe("/films")
    expect(AddressRoutes.siteHref(undefined, "/films")).toBe("/films")
  })

  test("the base taken off again for a click:  the site's own address", () => {
    const base = "/run/@acme/console"
    expect(AddressRoutes.siteAddressOf(`${base}/hardware/systems`, base)).toBe("/hardware/systems")
    expect(AddressRoutes.siteAddressOf(base, base)).toBe("/")
    expect(AddressRoutes.siteAddressOf(`${base}?order=-name`, base)).toBe("/?order=-name")
    expect(AddressRoutes.siteAddressOf("/hardware/systems", base)).toBe("/hardware/systems")
    expect(AddressRoutes.siteAddressOf(`${base}-two/x`, base)).toBe(`${base}-two/x`)
    expect(AddressRoutes.siteAddressOf("/films", undefined)).toBe("/films")
  })
})
