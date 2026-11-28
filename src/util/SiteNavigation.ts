import { AddressRoutes } from "./AddressRoutes"

/****************
 * ### `SiteNavigation`
 * A site moving between its own pages without leaving the page:  the client routers' ONE way to own the browser's
 * history (epic `solid-2-final` P40, TLDR 81), beside `AddressRoutes`, which says which route an address names.
 * - On the platform's Navigation API (`navigation`), where the browser has it:  every way of going somewhere comes as
 *   one `navigate` event, which this takes over (`intercept()`) for an address the router shows itself.
 *   - A link clicked, in a shadow root too;  `go()`;  Back and Forward;  a script's `location.assign()`.
 *   - The address changes as the router starts showing it, and the browser's stop button and loading state follow
 *     the router's work.
 *   - Chromium, Firefox 155 and Safari 26.6 all have it (measured with the installed Playwright, 2026-11-27).
 * - Elsewhere, the History API, as the routers did before:  a click on a link (`AddressRoutes.linkClicked()`, the ONE
 *   test), `history.pushState()`, and `popstate` for Back and Forward.
 * - Either way the router gets the same call, `show(url, how)`, and keeps the scroll position of each step in the
 *   history (`how.scrollY` on Back and Forward).
 * - What it leaves to the browser:  another site's address, a download, a link to another window, a form's submit,
 *   a reload, and a move within the page shown (its hash), which the page's own tabs and sections follow.
 * - Who's on it:  the Spell UI site's HTML router (Spell UI's `SiteRouter`).
 *   - A running Spell site never owns the browser's history:  its host keeps its address (`SiteBase`, `core.siteHost`).
 *   - The editor's pages stay on Solid Router, which owns the editor's history.
 * - Browser-safe, no Solid:  imports only `AddressRoutes`.  Taken by file, `spell/util/SiteNavigation`, in no barrel.
 ****************/
export class SiteNavigation {
  /** Is `url` a page this router shows itself?  `false`:  the browser goes there. */
  private readonly isOwn: (url: URL) => boolean

  /** Show `url`'s page:  the router's work, which MUST NOT throw. */
  private readonly show: (url: URL, how: ShowHow) => Promise<void>

  /** The platform's Navigation API, when this navigation is on it. */
  private readonly navigation?: Navigation

  constructor({ isOwn, show, navigation = SiteNavigation.platform() }: SiteNavigationProps) {
    this.isOwn = isOwn
    this.show = show
    this.navigation = navigation ?? undefined
  }

  /** Is it on the Navigation API?  `false`:  on the History API. */
  get isNative(): boolean {
    return !!this.navigation
  }

  ////////////////
  // ## Listening
  ////////////////

  /**
   * Take over every way of going to one of the router's pages, until `stop()`.
   * - SIDE EFFECT:  window and document listeners;  `history.scrollRestoration` set to `"manual"`.
   */
  start(): void {
    if (this.abort) return
    this.abort = new AbortController()
    const { signal } = this.abort
    history.scrollRestoration = "manual"
    if (this.navigation) {
      this.navigation.addEventListener("navigate", (event) => this.onNavigate(event), { signal })
    } else {
      document.addEventListener("click", (event) => this.onClick(event), { signal })
      window.addEventListener("popstate", (event) => this.onPopState(event), { signal })
    }
    window.addEventListener("pagehide", () => this.keepScroll(), { signal })
  }

  /** Stop taking anything over:  the browser goes everywhere itself again. */
  stop(): void {
    this.abort?.abort()
    this.abort = undefined
  }

  /** Stops the listeners `start()` added. */
  private abort?: AbortController

  ////////////////
  // ## Going somewhere
  ////////////////

  /**
   * Go to `href`, as a click on a link to it would:  one of the router's pages is shown, anything else loaded.
   * - `replace`:  in place of the step in the history, not a new one (a redirect).
   * - Resolves once the page is shown, or the browser's own load has started.
   */
  go(href: string, { replace = false }: { replace?: boolean } = {}): Promise<void> {
    const url = new URL(href, location.href)
    if (this.navigation) {
      const going = this.navigation.navigate(url.href, { history: replace ? "replace" : "push" })
      // a navigation cut short (another one, the stop button) is no failure here
      return Promise.resolve(going.finished).then(
        () => undefined,
        () => undefined
      )
    }
    if (!this.isOwn(url)) {
      location.assign(url.href)
      return Promise.resolve()
    }
    this.keepScroll()
    if (replace) history.replaceState({ scrollY: 0 }, "", url.href)
    else history.pushState({ scrollY: 0 }, "", url.href)
    return this.show(url, { kind: replace ? "replace" : "push" })
  }

  /**
   * Load `href` in full, as the browser would with no router:  what a page the router couldn't show falls back to.
   * - Never taken over, though it's one of the router's addresses.
   */
  loadInFull(href: string): void {
    const url = new URL(href, location.href)
    this.loadingInFull = url.href
    location.assign(url.href)
  }

  /** The address `loadInFull()` is loading:  its navigation is the browser's. */
  private loadingInFull?: string

  /** The Navigation API's `navigate`:  taken over for one of the router's pages, else left to the browser. */
  private onNavigate(event: NavigateEvent): void {
    if (!event.canIntercept || event.hashChange || event.downloadRequest !== null || event.formData) return
    if (event.destination.url === this.loadingInFull) return
    const kind = event.navigationType
    if (kind === "reload") return
    const url = new URL(event.destination.url)
    if (!this.isOwn(url)) return
    // the step left keeps its scroll, for Back and Forward to it
    this.keepScroll()
    const { destination } = event
    const scrollY =
      kind === "traverse" ? (this.scrolls.get(destination.key) ?? scrollOf(destination.getState())) : undefined
    event.intercept({
      scroll: "manual",
      focusReset: "manual",
      handler: () => this.show(url, { kind, scrollY })
    })
  }

  /** History API:  a plain left click on a link to one of the router's pages. */
  private onClick(event: MouseEvent): void {
    const clicked = AddressRoutes.linkClicked(event)
    if (!clicked) return
    const url = new URL(clicked.href, location.href)
    if (!this.isOwn(url)) return
    event.preventDefault()
    void this.go(url.href)
  }

  /** History API:  Back or Forward, to one of the router's pages. */
  private onPopState(event: PopStateEvent): void {
    const url = new URL(location.href)
    if (!this.isOwn(url)) return
    void this.show(url, { kind: "traverse", scrollY: scrollOf(event.state) })
  }

  /**
   * Keep the scroll position in the current step of the history, for Back and Forward.
   * - Navigation API:  by the step's key, and in its state too, for after a reload.
   *   Why both:  Safari 26.6 hands a step's state back as `undefined` on Back (measured, 2026-11-27).
   */
  private keepScroll(): void {
    const { navigation } = this
    if (!navigation) {
      history.replaceState({ ...(isRecord(history.state) ? history.state : {}), scrollY }, "")
      return
    }
    const entry = navigation.currentEntry
    if (!entry) return
    this.scrolls.set(entry.key, scrollY)
    const state = entry.getState()
    navigation.updateCurrentEntry({ state: { ...(isRecord(state) ? state : {}), scrollY } })
  }

  /** Navigation API:  each step's scroll position, by its key (`keepScroll()`). */
  private readonly scrolls = new Map<string, number>()

  ////////////////
  // ## Statics
  ////////////////

  /** The page's Navigation API, where the browser has it. */
  static platform(): Navigation | undefined {
    return typeof navigation === "undefined" ? undefined : navigation
  }
}

/** What a `SiteNavigation` takes:  which addresses are the router's own, and how it shows one. */
export type SiteNavigationProps = {
  /** a page the router shows itself:  same site, not the page shown (another hash of it is the page's own) */
  isOwn: (url: URL) => boolean
  /** show `url`'s page;  MUST NOT throw (a page that fails falls back to `loadInFull()`) */
  show: (url: URL, how: ShowHow) => Promise<void>
  /**
   * the Navigation API to take navigations from;  default the page's, where the browser has it
   * - `null`:  the History API, whatever the browser has (its test, a host that owns the Navigation API itself)
   */
  navigation?: Navigation | null
}

/** How a page came to be shown. */
export type ShowHow = {
  /** a new step in the history, one in place of the current, or Back / Forward */
  kind: "push" | "replace" | "traverse"
  /** Back / Forward:  where the page was scrolled to when it was left */
  scrollY?: number
}

/** The scroll position kept in a step's state, `undefined` for none. */
function scrollOf(state: unknown): number | undefined {
  const scrollY = isRecord(state) ? state.scrollY : undefined
  return typeof scrollY === "number" ? scrollY : undefined
}

/** Is `value` an object a step's state may hold? */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}
