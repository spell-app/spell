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
