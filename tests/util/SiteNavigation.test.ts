import { afterEach, describe, expect, test } from "vite-plus/test"

import { SiteNavigation, type ShowHow } from "spell/util/SiteNavigation"
import { Fixture } from "spell/test-helpers/Fixture"

/**
 * `SiteNavigation` (epic `solid-2-final` P40):  a site's pages moved through on the Navigation API where the browser
 * has it, on the History API elsewhere (and when asked:  `navigation: null`).
 * - Every browser the kit's tests run in has the Navigation API (Chromium, Firefox 155, Safari 26.6):  the History API
 *   half is tested by asking for it.
 * - Its addresses stay under the test page's own folder, which the router calls its own:  a page it shows never
 *   leaves the test's document.
 */

/** The test page's address, put back after each test. */
const START = location.href

/** The router's pages:  under `/__site-navigation/`. */
const SITE = "/__site-navigation/"

/** The navigation each test made, stopped after it. */
let made: SiteNavigation | undefined

afterEach(() => {
  made?.stop()
  made = undefined
  history.replaceState(null, "", START)
})

/** A navigation whose own pages are the site's, recording each page it's asked to show. */
function siteNavigation(navigation?: Navigation | null) {
  const shown: { path: string; how: ShowHow }[] = []
  // the page it shows, as a router keeps it:  the test page's, until it shows one of its own
  let page = location.pathname
  made = new SiteNavigation({
    isOwn: (url) => url.origin === location.origin && url.pathname.startsWith(SITE) && url.pathname !== page,
    show: async (url, how) => {
      shown.push({ path: url.pathname, how })
      page = url.pathname
    },
    ...(navigation === undefined ? {} : { navigation })
  })
  made.start()
  return { navigation: made, shown }
}

/** A link to `href`, on the page. */
function linkTo(href: string): HTMLAnchorElement {
  return Fixture.render(`<p><a href="${href}">go</a></p>`).querySelector("a")!
}

// the History API's first:  in Firefox 155 a step's state, after the Navigation API's traversals in the same document,
// came back without its scroll on Back (the test's own document only:  alone, it keeps it)
describe("SiteNavigation, on the History API", () => {
  test("takes over a plain click on a link to one of its pages, and Back to it", async () => {
    const { navigation, shown } = siteNavigation(null)
    expect(navigation.isNative).toBe(false)
    linkTo(`${SITE}a`).click()
    expect(location.pathname).toBe(`${SITE}a`)
    await navigation.go(`${SITE}b`)
    const back = new Promise((resolve) => addEventListener("popstate", resolve, { once: true }))
    history.back()
    await back
    await expect.poll(() => shown.length).toBe(3)
    expect(shown.map(({ path, how }) => `${how.kind} ${path}`)).toEqual([
      `push ${SITE}a`,
      `push ${SITE}b`,
      `traverse ${SITE}a`
    ])
    expect(shown[2]!.how.scrollY).toBe(scrollY)
  })

  test("leaves a click the browser keeps alone:  another site, a modifier key", () => {
    const { shown } = siteNavigation(null)
    const kept: boolean[] = []
    // after its own listener, on the window:  record what it did, then keep the test page where it is
    const onClick = (event: Event) => {
      kept.push(!event.defaultPrevented)
      event.preventDefault()
    }
    addEventListener("click", onClick)
    try {
      linkTo("https://example.com/").click()
      linkTo(`${SITE}a`).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, metaKey: true }))
    } finally {
      removeEventListener("click", onClick)
    }
    expect(kept).toEqual([true, true])
    expect(shown).toEqual([])
  })
})

describe("SiteNavigation, on the Navigation API", () => {
  test.runIf(!!SiteNavigation.platform())("takes over a link to one of its pages, and Back to it", async () => {
    const { navigation, shown } = siteNavigation()
    expect(navigation.isNative).toBe(true)
    linkTo(`${SITE}a`).click()
    await expect.poll(() => shown.map(({ path }) => path)).toEqual([`${SITE}a`])
    expect(shown[0]!.how.kind).toBe("push")
    expect(location.pathname).toBe(`${SITE}a`)
    await navigation.go(`${SITE}b`)
    expect(location.pathname).toBe(`${SITE}b`)
    await window.navigation.back().finished
    expect(location.pathname).toBe(`${SITE}a`)
    expect(shown.map(({ path, how }) => `${how.kind} ${path}`)).toEqual([
      `push ${SITE}a`,
      `push ${SITE}b`,
      `traverse ${SITE}a`
    ])
    // the step went back to kept its scroll
    expect(shown[2]!.how.scrollY).toBe(scrollY)
  })

  test.runIf(!!SiteNavigation.platform())("replaces the current step when asked", async () => {
    const { navigation, shown } = siteNavigation()
    const steps = window.navigation.entries().length
    await navigation.go(`${SITE}c`, { replace: true })
    expect(shown).toEqual([{ path: `${SITE}c`, how: { kind: "replace", scrollY: undefined } }])
    expect(window.navigation.entries().length).toBe(steps)
  })

  test.runIf(!!SiteNavigation.platform())("leaves a move within the page to the browser", async () => {
    const { shown } = siteNavigation()
    await window.navigation.navigate("#somewhere").finished
    expect(location.hash).toBe("#somewhere")
    expect(shown).toEqual([])
  })
})
