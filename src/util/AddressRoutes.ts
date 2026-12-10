import { compilePattern, type AddressParams } from "./addressPattern"
import { LoadOnce } from "./LoadOnce"

/****************
 * ### `AddressRoutes`
 * The ONE core of Spell's client routers (epic `solid-2-final` P32, TLDR 63):  which route an address names, which
 * clicks on a link a router takes over, and what loads ahead as the pointer rests on a link.
 * - Who's on it:
 *   - a running Spell site's pages (the parser's core, `SiteBase`):  its pages matched, its links taken, the code and
 *     the things a page's address names loaded ahead on hover
 *   - the Spell UI site's HTML router (Spell UI's `SiteRouter`):  its links taken
 *   - the editor's own link handlers (its guides, a notebook's tab bar) and its built sites' pages, fetched ahead
 * - Its patterns are the kit's ONE address grammar, `spell/util/addressPattern`, which the page server's router reads
 *   too:  `/films/:film`, `:rest*`, `:section?`.
 * - The editor's page routes stay on Solid Router (`@solidjs/router`), the engine for a Solid app that owns the
 *   browser's history:  a running site never does (it's drawn inside the editor, a `<spell-viewer>` or VS Code, its
 *   address kept by its host), and this folder never imports Solid.
 * - Where an address goes (the browser's history, the editor's URL, nowhere) is each router's own:  its host's.
 * - Browser-safe, no Solid:  imports only its two neighbours.  Taken by file, `spell/util/AddressRoutes`, in no barrel.
 ****************/
export class AddressRoutes<R> {
  /** Each route with its matcher, in the order given. */
  private readonly matchers: { route: R; match: (address: string) => AddressParams | undefined }[]

  /** `routes`, each matched by its pattern, `patternOf(route)`:  `/films/:film`. */
  constructor(routes: readonly R[], patternOf: (route: R) => string) {
    this.matchers = routes.map((route) => ({ route, match: compilePattern(patternOf(route)) }))
  }

  /**
   * The route `address` names, and its parameters:  `/films/4` => the film page's route, `{ film: "4" }`.
   * - The first route that matches wins, as a server's router's first route does.
   * - `undefined` for none;  a parameter whose encoding is bad is no match either.
   */
  match(address: string): { route: R; params: AddressParams } | undefined {
    for (const { route, match } of this.matchers) {
      let params: AddressParams | undefined
      try {
        params = match(address)
      } catch {
        params = undefined
      }
      if (params) return { route, params }
    }
    return undefined
  }

  ////////////////
  // ## Links
  ////////////////

  /**
   * The attribute a running site's frame names its LINK BASE in:  where its own addresses are on the page,
   * `/run/<project>` in the editor's Run, `/preview/<project>` in Preview (`SiteHost.linkBase`;  epic `spell-main`
   * P3, I9).
   */
  static readonly LINK_BASE_ATTRIBUTE = "data-link-base"

  /**
   * The `href` a link to `link` draws, inside `element`:  one of a site's own addresses (`/hardware/systems`) under the
   * link base of the site it's in (`LINK_BASE_ATTRIBUTE`, `/run/<project>/hardware/systems`);  any other link as it is.
   * - So a link opened in a new tab or window, middle- or cmd-clicked, or copied, goes to that page;  before, the bare
   *   address went to the server's own `/hardware/systems`, Spell's home page.
   * - A plain click is still the site's:  it goes there in place (`siteAddressOf()` takes the base off again).
   * - The ONE rule for every Spell UI element's link (`UIComponent.linkTo`) and the site's own navigation.
   * - The base is looked for up from `element`, through shadow roots;  none, the link as it is.
   */
  static siteHref(element: Node | undefined, link: string): string {
    if (!AddressRoutes.isSiteAddress(link)) return link
    const base = AddressRoutes.linkBaseAbove(element)
    return base ? `${base}${link === "/" ? "" : link}` : link
  }

  /**
   * The site's own address an `href` names:  the link base (`siteHref()`) taken off its front, `/run/<project>/films/4`
   * => `/films/4`, `/run/<project>` => `/`;  any other `href` as it is.
   */
  static siteAddressOf(href: string, base: string | undefined): string {
    if (!base || !href.startsWith(base)) return href
    const rest = href.slice(base.length)
    if (rest === "") return "/"
    if (rest.startsWith("/")) return rest
    return /^[?#]/.test(rest) ? `/${rest}` : href
  }

  /** Is `link` one of a site's own addresses, from its root (`/films`), not a link out of it nor a section (`#x`)? */
  private static isSiteAddress(link: string): boolean {
    return link.startsWith("/") && !link.startsWith("//")
  }

  /** The link base of the nearest site frame up from `node`, through shadow roots;  `undefined` for none. */
  private static linkBaseAbove(node: Node | undefined): string | undefined {
    for (let at: Node | null | undefined = node; at; at = at.parentNode ?? (at as Partial<ShadowRoot>).host) {
      const base = (at as Partial<Element>).getAttribute?.(AddressRoutes.LINK_BASE_ATTRIBUTE)
      if (base) return base
    }
    return undefined
  }

  /**
   * The link a click landed on, when a router may take the click over:  the `<a>` and its `href` as written.
   * - `undefined` for a click the browser keeps:
   *   - already handled (`defaultPrevented`), not the main button, or with a modifier key (a new tab, a download)
   *   - on no link, or one with no `href`
   *   - on a link that downloads, or opens in another window (a `target` other than `_self`)
   * - Looks through shadow roots (`composedPath()`):  a site's links are drawn in its views' own.
   * - Whether the address is the router's own is the caller's to say:  `isOwn` in a site, a guide's path ...
   * - STATIC:  pure, reads only the event.
   */
  static linkClicked(event: MouseEvent): ClickedLink | undefined {
    if (event.defaultPrevented || event.button !== 0) return undefined
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return undefined
    const link = event.composedPath().find((node): node is Element => (node as Element).localName === "a")
    const href = link?.getAttribute("href")
    if (!link || !href || link.hasAttribute("download")) return undefined
    const target = link.getAttribute("target")
    if (target && target !== "_self") return undefined
    return { link, href }
  }

  /**
   * A handler for a router's box, on `pointerover` and `focusin`, that calls `start(href)` ahead of a link's use:
   * once the pointer rests on a link in it for the page's hover delay, it takes focus, or it's pressed
   * (`LoadOnce.ahead()`, the ONE load ahead;  none of it under Save-Data but the press).
   * - A link is anything with an address to go to, in a shadow root too:  an `<a href>`, a `<ui-button link>`.
   * - Each link is watched once, from the first time the pointer reaches it;  a focus starts at once.
   * - `start()` is the caller's, e.g. a page's code fetched and the things its address names read:  it MUST NOT
   *   throw.
   * - STATIC:  each handler keeps only the links it watched.
   */
  static aheadOfLinks(start: (href: string) => void): (event: Event) => void {
    const watched = new WeakSet<Element>()
    return (event) => {
      const link = event
        .composedPath()
        .find(
          (node): node is Element =>
            typeof (node as Element).hasAttribute === "function" &&
            ((node as Element).hasAttribute("link") || (node as Element).hasAttribute("href"))
        )
      if (!link || watched.has(link)) return
      watched.add(link)
      const href = link.getAttribute("link") ?? link.getAttribute("href") ?? ""
      LoadOnce.ahead(link, () => start(href))
      // a focus:  `ahead()` listens from now on, and this one already happened
      if (event.type === "focusin" && !LoadOnce.isSavingData()) start(href)
    }
  }
}

/** A link a click landed on, as `AddressRoutes.linkClicked()` finds it. */
export type ClickedLink = {
  /** the `<a>` itself */
  link: Element
  /** its `href` as written, not resolved:  `/films/4`, `#usage`, `https://...` */
  href: string
}
