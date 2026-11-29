import { describe, expect, onTestFinished, test } from "vite-plus/test"

import { followAsLink } from "spell/element"

/** What a click on a link looked like to the page, as a site's frame sees it. */
type SeenClick = { href: string | null; target: string | null; composed: boolean; button: number; inside: boolean }

/** A host on the page (`shadow`:  with an open shadow root of its own), removed after the test. */
function host({ shadow }: { shadow: boolean }): HTMLElement {
  const element = document.createElement("div")
  element.style.display = "contents"
  if (shadow) element.attachShadow({ mode: "open" }).innerHTML = "<span>row</span>"
  document.body.append(element)
  onTestFinished(() => element.remove())
  return element
}

/** Follow `href` (in `target`) from `from`;  the clicks the document saw, each stopped there, as a site stops one. */
function clicksSeen(from: HTMLElement, href: string, target?: string): SeenClick[] {
  const seen: SeenClick[] = []
  const listener = (event: MouseEvent) => {
    const link = event.composedPath().find((node) => (node as Element).localName === "a") as HTMLAnchorElement
    seen.push({
      href: link?.getAttribute("href") ?? null,
      target: link?.getAttribute("target") ?? null,
      composed: event.composed,
      button: event.button,
      inside: event.composedPath().includes(from)
    })
    event.preventDefault()
  }
  document.addEventListener("click", listener)
  onTestFinished(() => document.removeEventListener("click", listener))
  followAsLink(from, href, target)
  return seen
}

describe("followAsLink()", () => {
  test("a click on a hidden `<a>` in its shadow root reaches the page, through the host;  then the copy goes", () => {
    const element = host({ shadow: true })
    expect(clicksSeen(element, "/racks/b16")).toEqual([
      { href: "/racks/b16", target: null, composed: true, button: 0, inside: true }
    ])
    expect(element.shadowRoot!.querySelector("a")).toBeNull()
  })

  test("a host without a shadow root holds the copy itself", () => {
    const element = host({ shadow: false })
    expect(clicksSeen(element, "/racks/b16")).toEqual([
      { href: "/racks/b16", target: null, composed: true, button: 0, inside: true }
    ])
    expect(element.querySelector("a")).toBeNull()
  })

  test("its `target` goes on the copy, for the browser to open;  `_self` is no target", () => {
    const element = host({ shadow: true })
    const targets = [clicksSeen(element, "/a", "_blank")[0]!.target, clicksSeen(element, "/b", "_self")[0]!.target]
    expect(targets).toEqual(["_blank", null])
  })
})
