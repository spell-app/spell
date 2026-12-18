import {
  For,
  NotReadyError,
  createEffect,
  createMemo,
  createRoot,
  getObserver,
  getOwner,
  onCleanup,
  runWithOwner,
  untrack,
  type Owner
} from "solid-js"

import { PrefStore, guardedDrawing, schemaOf } from "spell/util"
import { MostRecent } from "spell/util/MostRecent"
import { waitUntil } from "spell/util/timing"
import { LoadOnce } from "spell/util/LoadOnce"
import { AddressRoutes } from "spell/util/AddressRoutes"
import {
  filledPattern,
  optionalParamsOf,
  paramsOf,
  queryOf,
  queryParamsOf,
  requiredParamsOf,
  RESERVED_QUERY_PARTS,
  type AddressParams,
  type AddressValue
} from "spell/util/addressPattern"

// its live values guarded:  a write one makes to what it read never runs it again
import { h } from "spell/parser/core/liveValues"
import { core } from "spell/parser/core/core"
import { addressPartOf, sameInAddress, valueFromAddress } from "spell/parser/core/addressParts"
import { isPageSearch } from "spell/parser/core/collection-other"
import type {
  SiteHead,
  SiteHost,
  SiteLinkEntry,
  SiteOverlayEntry,
  SitePageEntry,
  SitePageTitles
} from "spell/parser/core/core.types"
import { followsEditsOf, isElementThunk, type Drawing } from "spell/parser/core/drawing"
import { drawnWithLook, pageWaitingLoader } from "spell/parser/core/waiting"
// Import directly to avoid circular import
import { App } from "./App"
import { Page } from "./Page"
import { PageLayout } from "./PageLayout"
import { Thing } from "./Thing"

/**
 * `SiteBase`:  what a running site DOES, under spell's built-in template `site` (`Site`, compiled from
 * `templates/Site.spell`, extends it):
 * showing the page its address names, and the dialogs and sidebars its pages open (epic `mockup` P2).
 * - Spell can't say this part, so it's written here, by hand:
 *   the template keeps what spell can say, its words in every language (`its current address`).
 * - The site's lines compile to its class's statics (`static pages`, `static dialogs` ...):  this reads them.
 * - An address is matched by the kit's ONE client router core (`spell/util/AddressRoutes`, epic `solid-2-final` P32),
 *   on its ONE address grammar (`spell/util/addressPattern`), the page server router's:
 *   `/films/:film` shows the film page, its `film` the film the address names.
 *   - A parameter that may be left out, `/settings/:section?`:  `/settings` shows the page with its `section` at its
 *     starting value (`startingValues()`), `/settings/billing` with it `"billing"`.
 * - A TEXT parameter the page changes itself (tabs bound to its `section`) writes the page's address, a step in the
 *   history, the page not drawn again;  Back and Forward set it back the same way (`followParams()`, `sameDrawing()`).
 * - What a page keeps in the address's `?...` part, `/data/:collection?{?order,searches}` (epic `data-explorer` P4):
 *   followed as its text parameters are, each at its starting value left out (`addressParts.ts`, `queryValues()`).
 *   - A sort, `?order=-created-at`, changed:  a step in the history;  a search typed, `?name=sky`:  the address
 *     replaced, so Back doesn't step back letter by letter.
 * - The dialog or sidebar open is in the address's hash, `#confirm-order/1042` (`hashOf()`):  opening one writes
 *   it, closing it takes it out, and an address with it opens it (`showPart()`);  a hash naming none is a section.
 *   - A thing kept in no place, holding a record that is, is kept by the record's type and id, `#record/job/1042`,
 *     and made again around it (`heldInAddressOf()`, `heldFromAddress()`;  epic `data-explorer` J30).
 * - `/` with no page of its own shows its first page:  where Run starts.
 * - The page shown, its parameters filled in, then drawn inside the site, with an open dialog or sidebar over it.
 * - A link to one of its pages, rested on, focused or pressed, loads that page ahead (`loadAhead()`):  its code through
 *   the host, and the things its address names from their places, so the page shows sooner once it's clicked.
 * - An address no page has shows the site's NOT FOUND page;  a page that fails to draw or load, its ERROR page:
 *   the program's own when it has one (`- it has a not found page`), else a plain built-in one.
 * - Where the address comes from, and where it goes, is the HOST's (`core.siteHost`):  the editor's Run keeps it in its
 *   own URL, `/run/<project>/films/4`, so back and forward work.  With no host, the site keeps its address itself.
 * - NEVER imports spell or the parser:  it's the core.
 */
export class SiteBase extends App {
  /** Its pages, nested as its lines nest:  `- it has a film page at "/films/:film"`. */
  static pages: SitePageEntry[] = []

  /**
   * Its links out, among its pages in its navigation:  `- it has a link to "https://docs.example.com"`.
   * A page's own are in its entry's `links`.
   */
  static links: SiteLinkEntry[] = []

  /** Its dialogs:  `- it has a settings dialog`. */
  static dialogs: SiteOverlayEntry[] = []

  /** Its sidebars:  `- it has a person sidebar`. */
  static sidebars: SiteOverlayEntry[] = []

  /** Its own not found page, when it lists one:  `- it has a not found page`. */
  static notFoundPage?: SiteOverlayEntry

  /** Its own error page, when it lists one:  `- it has an error page`. */
  static errorPage?: SiteOverlayEntry

  /** Where it lives, when its line says:  `"owen@spell/galaxy"`, `"cloud"`. */
  static livesAt?: string

  /**
   * What every page's head says, unless the page says otherwise (`SiteHead`):  its title, words and picture,
   * in code (epic `solid-2-final` P36).
   * - Spell says them on the site itself, `its page title is "Galaxy Guide"` (`pageTitle`, Q37), which wins over
   *   this;  a page's own are its entry's `head`, its `head` getter, or its own words (`headOf()`).
   */
  static head?: SiteHead

  /**
   * What its pages' browser tabs say before its title, and what goes between (`SitePageTitles`, epic `system-page`
   * J95):  `its page titles show breadcrumbs with separator " • "` => `{ show: "breadcrumbs", separator: " • " }`.
   * - None:  each page's name, then its title, `Film · Galaxy Guide` (`tabTitleOf()`).
   */
  static pageTitles?: SitePageTitles

  /**
   * The class of its MAIN layout, every page's unless its own line picks another, when the program has one:
   * `main layout is a page layout` => `"MainLayout"` (epic `mockup` T39).
   * - None:  its pages are drawn in its built-in frame, the navigation and the page.
   */
  static mainLayout?: string

  /**
   * SIDE EFFECT:  the running program's first site is its site, `core.RUNTIME.site`, until a site starts (`start()`):
   * what `go to the film page` goes through (`core.showSitePart()`).
   */
  constructor(props?: Record<string, unknown>) {
    super(props)
    if (core.RUNTIME && !core.RUNTIME.site) core.RUNTIME.site = this
  }

  ////////////////
  // ## Its pages, by address
  ////////////////

  /**
   * The page `address` names, and its parameters:  `/films/4` => the film page entry, `{ film: "4" }`.
   * - Nested pages count:  a page under a page has its own whole address.
   * - The first one listed wins, as a router's first route does.
   * - `undefined` when no page has it;  a parameter that won't decode is no match either.
   */
  pageFor(address: string): { entry: SitePageEntry; params: AddressParams } | undefined {
    const found = this.routes().match(address)
    return found && { entry: found.route, params: found.params }
  }

  /**
   * The address of page `name`, its parameters filled from `values`:
   * `addressOf("film page", { film: aFilm })` => `/films/4`.
   * - A value may be a thing:  its id is what goes in the address (`idInAddressOf()`).
   * - throws `TypeError` for a page the site doesn't have, or a parameter with no value
   */
  addressOf(name: string, values: Readonly<Record<string, unknown>> = {}): string {
    const entry = this.entryNamed(name)
    if (!entry) throw new TypeError(`SiteBase.addressOf():  ${this.constructor.name} has no page "${name}";  list it`)
    const params: Record<string, AddressValue> = {}
    for (const param of entry.params ?? []) params[param] = idInAddressOf(values[param] ?? values[propertyFor(param)])
    // its `?...` part's, each at its starting value left out, as the page writes them (epic `spell-main` P13)
    const query = queryParamsOf(entry.address).filter(
      (param) => (values[param] ?? values[propertyFor(param)]) !== undefined
    )
    if (query.length) {
      const page = this.pageInstance(entry)
      const starting = page ? this.startingValues(page, entry) : {}
      for (const param of query)
        params[param] = this.queryPart(param, values[param] ?? values[propertyFor(param)], starting, entry)
    }
    return filledPattern(entry.address, params)
  }

  /** Every page, nested ones too, in the order the site lists them. */
  allPages(): SitePageEntry[] {
    const all: SitePageEntry[] = []
    const visit = (entries: SitePageEntry[] | undefined) =>
      entries?.forEach((entry) => {
        all.push(entry)
        visit(entry.pages)
      })
    visit(this.siteClass.pages)
    return all
  }

  /**
   * Its first page with no parameters it can't do without, to show at `/` when no page is there:  `undefined` for
   * none.
   */
  firstPage(): { entry: SitePageEntry; params: AddressParams } | undefined {
    const entry = this.allPages().find((page) => !needsValues(page))
    return entry && { entry, params: {} }
  }

  /** The page entry named `name`, nested ones too:  `undefined` for none. */
  entryNamed(name: string): SitePageEntry | undefined {
    return this.allPages().find((entry) => entry.name === name)
  }

  /** The dialog or sidebar named `name`, and which it is:  `undefined` for none. */
  overlayNamed(name: string): { kind: "dialog" | "sidebar"; entry: SiteOverlayEntry } | undefined {
    const dialog = this.siteClass.dialogs?.find((entry) => entry.name === name)
    if (dialog) return { kind: "dialog", entry: dialog }
    const sidebar = this.siteClass.sidebars?.find((entry) => entry.name === name)
    return sidebar && { kind: "sidebar", entry: sidebar }
  }

  /**
   * What page `entry`'s head says (`SiteHead`), its own over its line's over the site's (epic `solid-2-final` P36):
   * - the site's, then its entry's `head`, then the page's own, each part it gives winning
   *   - the site's:  its `static head`, then its own words, `its page title is "Galaxy Guide"` (Q37)
   *   - the page's:  its `head` getter, then its own words, which may read its things:
   *     `its page title is its film's title`
   * - its title, the tab's:  the page's own or its line's, else its name in the navigation, then the site's title,
   *   `A New Hope · Galaxy Guide`, `Film · Galaxy Guide`;  the pages between too, when the site says
   *   `its page titles show breadcrumbs` (`tabTitleOf()`)
   * - its picture's address, a file of the project's (`core.addressOfFile()`)
   * - Followed as the page's things change (`followHead()`):  a film read after the page shows gives it its title.
   */
  headOf(entry: SitePageEntry, page?: Page): SiteHead {
    const siteHead = { ...this.siteClass.head, ...spokenHeadOf(this) }
    const pageHead = page && { ...headGetterOf(page), ...spokenHeadOf(page) }
    const head: SiteHead = {}
    for (const part of [siteHead, entry.head, pageHead]) {
      for (const key of HEAD_KEYS) {
        const value = part?.[key]
        if (typeof value === "string" && value) head[key] = value
      }
    }
    const title = this.tabTitleOf(entry, siteHead.title, entry.head?.title || pageHead?.title)
    if (title) head.title = title
    if (head.picture) head.picture = core.addressOfFile(head.picture)
    return head
  }

  /**
   * What page `entry`'s browser tab says, its pieces joined by the site's separator (`static pageTitles`, epic
   * `system-page` J95):  `own`, the title the page says of itself, else its name in the navigation, then the site's
   * title `site`, `Film · Galaxy Guide`.
   * - `its page titles show breadcrumbs`:  the pages above it too, the way its breadcrumbs go read backwards,
   *   `A New Hope · Films · Galaxy Guide`;  a page with no name in the navigation by its words (`film page`), as the
   *   breadcrumbs show it
   *   - the site's home page, at `/`, is the site:  its title stands for it, `Galaxy Guide`
   *   - a group's heading isn't a page:  never in it
   * - `its page titles show the page name`, the default:  the page alone;  one with no name in the navigation, the
   *   site's title alone
   * - A piece the same as the one after it is said once:  a home page whose own title is the site's.
   * - `undefined`:  nothing to say, the site's title (if any) stands
   */
  private tabTitleOf(entry: SitePageEntry, site: string | undefined, own: string | undefined): string | undefined {
    const { show, separator = TITLE_SEPARATOR } = this.siteClass.pageTitles ?? {}
    const trail =
      show === "breadcrumbs"
        ? this.pathTo(entry).filter((each) => !(site && plainAddressOf(each) === "/"))
        : [entry].filter((each) => each.title || own)
    const pieces = trail.map((each) => each.title ?? each.name).reverse()
    if (pieces.length && own) pieces[0] = own
    else if (!pieces.length && own) pieces.push(own)
    if (site) pieces.push(site)
    const said = pieces.filter((piece, at) => piece !== pieces[at + 1])
    return said.length ? said.join(separator) : undefined
  }

  ////////////////
  // ## Going to a page
  ////////////////

  /**
   * Show page `name`, or open the dialog or sidebar of that name:
   * what `go to the film page for this film` and `show the settings dialog` compile to (`core.showSitePart()`).
   * - `thing`:  what fills the page's parameter, e.g. the film.
   *   It goes in the parameter whose property is of its type, else the first.
   *   - A thing for a text or number parameter (`its "picked" is text`):  the page gets its id, as its address says,
   *     never the whole thing (`handedFor()`).
   * - `settings`:  what else the page keeps in its address, by the names it says them with,
   *   `{ tab: "cast", order: "-year" }` (`addressWith()`, epic `spell-main` P13).
   * - A page goes through the host, so the browser's address and its back button follow (`navigate()`).
   * - throws `TypeError` for a name that's none of the site's parts
   */
  show(name: string, thing?: unknown, settings?: Readonly<Record<string, unknown>>): void {
    const overlay = this.overlayNamed(name)
    if (overlay) return this.openOverlay(overlay.kind, overlay.entry, thing)
    const entry = this.entryNamed(name)
    if (!entry)
      throw new TypeError(`SiteBase.show():  ${this.constructor.name} has no page or part "${name}";  list it`)
    const param = thing === undefined ? undefined : this.paramFor(entry, thing)
    const known = param ? { [propertyFor(param)]: this.handedFor(entry, param, thing) } : {}
    void this.navigate(this.addressWith(name, thing, settings), known)
  }

  /**
   * What page `entry`'s property for `param` is handed for `thing`, going to it:  `thing` itself, unless the property is
   * text or a number and `thing` a thing -- then its id, what the address says (`idInAddressOf()`), as a reload reads it.
   */
  private handedFor(entry: SitePageEntry, param: string, thing: unknown): unknown {
    const page = this.pageInstance(entry)
    if (!page || typeof thing !== "object" || thing === null) return thing
    const type = schemaOf(page.constructor).typeOf(propertyFor(param))
    if (type !== "text" && type !== "number") return thing
    const id = idInAddressOf(thing)
    if (id === undefined) return undefined
    return type === "number" ? Number(id) : String(id)
  }

  /**
   * The address of page `name`, `thing` in the parameter it fills, and its `settings` in theirs:  what a link to it
   * says.
   * - `settings`:  by the names its address says them with, or the same words otherwise written,
   *   `{ "pane-columns": "*,420px" }` for `pane_columns` (epic `spell-main` P13).
   *   - Each at its starting value left out, as the page leaves it out:  a parameter its path may leave out, at the end
   *     of it, and any of its `?...` part's (`addressOf()`).
   *   - A name the address doesn't have is left out:  the line naming it doesn't compile.
   * - throws `TypeError` for a page the site doesn't have, or a parameter left with no value
   */
  addressWith(name: string, thing?: unknown, settings: Readonly<Record<string, unknown>> = {}): string {
    const entry = this.entryNamed(name)
    const param = entry && thing !== undefined ? this.paramFor(entry, thing) : undefined
    const set = entry ? this.settingsIn(entry, settings) : {}
    return this.addressOf(name, param ? { ...set, [param]: thing } : set)
  }

  /**
   * `settings`, keyed by the property each fills, as `addressOf()` reads them:  `{ "pane-columns": x }` => `{ paneColumns:
   * x }`.
   * - A parameter its path may leave out, at its starting value with none after it given, is left out.
   */
  private settingsIn(entry: SitePageEntry, settings: Readonly<Record<string, unknown>>): Record<string, unknown> {
    const values: Record<string, unknown> = {}
    const names = [...paramsOf(entry.address), ...queryParamsOf(entry.address)]
    for (const [said, value] of Object.entries(settings)) {
      const name = names.find((each) => propertyFor(each) === propertyFor(said))
      if (name !== undefined) values[propertyFor(name)] = value
    }
    const page = this.pageInstance(entry)
    const optional = optionalParamsOf(entry.address)
    if (!page || !optional.length) return values
    const starting = this.startingValues(page, entry)
    for (const param of [...optional].reverse()) {
      const value = values[propertyFor(param)]
      if (value !== undefined && value !== "" && !sameInAddress(value, starting[param])) break
      delete values[propertyFor(param)]
    }
    return values
  }

  /**
   * What a LINK to page `name` says, `thing` in its parameter:
   * what `the address of the film page for this film` compiles to (`core.siteAddressOf()`).
   * - `""` while `thing` is nothing yet, for a page that needs one:  a link followed as the page draws (a person's
   *   home world) has no thing until it's read, and a drawing mustn't fail meanwhile (epic `mockup` P8).
   * - throws `TypeError` for a page the site doesn't have
   */
  linkTo(name: string, thing?: unknown, settings?: Readonly<Record<string, unknown>>): string {
    const entry = this.entryNamed(name)
    if (thing == null && entry && needsValues(entry) && !this.fillsAll(entry, settings)) return ""
    return this.addressWith(name, thing ?? undefined, settings)
  }

  /** Do `settings` give every parameter page `entry`'s address can't do without:  its main thing, named as a setting? */
  private fillsAll(entry: SitePageEntry, settings: Readonly<Record<string, unknown>> = {}): boolean {
    const given = new Set(
      Object.entries(settings)
        .filter(([, value]) => value != null)
        .map(([said]) => propertyFor(said))
    )
    return requiredParamsOf(entry.address).every((param) => given.has(propertyFor(param)))
  }

  /**
   * Go to `address`:  through the host when there is one (the editor's Run puts it in its URL), and shown here at once.
   * - `known`:  a parameter's thing, when the program handed it over:  no need to look it up again.
   * - Resolves once its page is shown (`showAddress()`):  a link's `#section` is landed on then, not on the page left.
   * - NEVER rejects.
   */
  navigate(address: string, known: Record<string, unknown> = {}): Promise<void> {
    core.siteHost?.go(address)
    return this.showAddress(address, known)
  }

  /**
   * Show what `address` names, now:  its page, its parameters filled in, else the not found page.
   * - Each parameter fills the page's property of its name, looked up by its type:  a thing of the program, or one in
   *   the place its type is saved in (`core.savedThingWithId()`).
   * - A lookup that fails shows the error page.
   * - A parameter left out (`/settings/:section?` at `/settings`) sets its property back to its starting value.
   * - The page shown at another address that differs only in its text parameters that may be left out, its tabs'
   *   (Back from `/settings/team` to `/settings/api-keys`):  its properties set, the page not drawn again
   *   (`sameDrawing()`).  One that differs in another (`/racks/b16` after `/racks/d16`) is drawn afresh, as before.
   * - The same address again does nothing, unless it showed no page:  a page made for it since shows
   *   (e.g. added in the editor, epic `mockup` P4).
   * - NEVER throws:  what goes wrong is shown on the page.
   */
  showAddress(address: string, known: Record<string, unknown> = {}): Promise<void> {
    const shown = this.showAddressNow(address, known)
    this.lastShown = shown
    return shown
  }

  /** The last address asked for, once it's shown:  a part named in its hash opens after (`showPart()`). */
  private lastShown: Promise<void> = Promise.resolve()

  /** `showAddress()`'s work. */
  private async showAddressNow(address: string, known: Record<string, unknown>): Promise<void> {
    const showing = this.getState("showing") as Showing | undefined
    if (address === this.currentAddressHere && showing && showing.kind === "page") return
    this.closeOverlay()
    const before = this.currentAddressHere
    this.setProp("currentAddress", address)
    // `/` with no page of its own is the site's first page:  where Run starts
    const found = this.pageFor(address) ?? (address === "/" ? this.firstPage() : undefined)
    if (!found) {
      this.showNow({ kind: "missing", address })
      return
    }
    // a page not compiled yet (`SiteHost.pageNeeded()`):  the host brings it in;  false:  this isn't the place to show it
    const needed = core.siteHost?.pageNeeded?.(found.entry.page)
    if (needed !== undefined && !(await needed)) return
    if (this.currentAddressHere !== address) return
    const page = this.pageInstance(found.entry)
    if (!page) {
      this.showNow({ kind: "waiting", entry: found.entry })
      return
    }
    const starting = this.startingValues(page, found.entry)
    // the page shown, only its text parameters, or its `?...` part, changed:  set, not drawn again
    if (showing?.kind === "page" && showing.page === page && before !== undefined) {
      if (this.sameDrawing(showing, found.params, starting, address)) return
    }
    // each parameter left out at its starting value
    for (const param of optionalParamsOf(found.entry.address)) {
      if (!(param in found.params)) (page as unknown as Record<string, unknown>)[propertyFor(param)] = starting[param]
    }
    this.setQueryValues(page, found.entry, address, starting)
    // its parameters' things are read first:  meanwhile its layout, a spinner in the page's room
    if (Object.keys(found.params).some((param) => !(propertyFor(param) in known)))
      this.showNow({ kind: "loading", page, entry: found.entry })
    try {
      for (const [param, id] of Object.entries(found.params)) {
        const property = propertyFor(param)
        const value = property in known ? known[property] : await this.readFor(found.entry, page, property, id)
        // a newer address came while this one waited:  it wins
        if (this.currentAddressHere !== address) return
        ;(page as unknown as Record<string, unknown>)[property] = value
      }
      this.showNow({ kind: "page", page, entry: found.entry, address })
    } catch (error) {
      if (this.currentAddressHere === address) this.showFailure(found.entry.name, error)
    }
  }

  /**
   * The values page `page`'s parameters that may be left out, and its `?...` part's, have before any address sets them,
   * by parameter:
   * what the page gives them as it's made (`when creating it`), else nothing.  What a parameter left out goes back to.
   * - Read the first time the page is shown, and kept.
   */
  private startingValues(page: Page, entry: SitePageEntry): Record<string, unknown> {
    let values = this.startingByPage.get(page)
    if (!values) {
      values = {}
      for (const param of [...optionalParamsOf(entry.address), ...queryParamsOf(entry.address)])
        values[param] = (page as unknown as Record<string, unknown>)[propertyFor(param)]
      this.startingByPage.set(page, values)
    }
    return values
  }

  /** Each page's starting values, `startingValues()`. */
  private startingByPage = new WeakMap<Page, Record<string, unknown>>()

  /**
   * Show page `showing` at `address`, whose parameters are `params`, in the same drawing, when only its text
   * parameters that may be left out differ:  each set (a parameter left out to its starting value), the drawing kept under the new address
   * (`KeptPages.move()`).  Answers whether it did;  `false`:  `address` is drawn as any other is.
   */
  private sameDrawing(
    showing: Extract<Showing, { kind: "page" }>,
    params: AddressParams,
    starting: Record<string, unknown>,
    address: string
  ): boolean {
    const { page, entry } = showing
    const record = page as unknown as Record<string, unknown>
    const shownAt = this.pageFor(showing.address)?.params ?? {}
    const changed = paramsOf(entry.address).filter((param) => shownAt[param] !== params[param])
    // a tab's:  a text parameter that may be left out;  another (a rack's `:picked`) is drawn afresh, as before
    const tabs = new Set(optionalParamsOf(entry.address))
    if (!changed.every((param) => tabs.has(param) && isTextParam(page, param))) return false
    for (const param of changed) record[propertyFor(param)] = param in params ? params[param] : starting[param]
    this.setQueryValues(page, entry, address, starting)
    this.moveDrawing(showing.address, address)
    this.showNow({ ...showing, address })
    return true
  }

  /** Keep the drawing at address `from` as the drawing at `to`, in each layout:  shown again, not drawn again. */
  private moveDrawing(from: string, to: string): void {
    for (const kept of this.keptPages) kept.move(from, to)
  }

  /** Each layout's last pages drawn, `KeptPages`:  one per layout drawn. */
  private keptPages = new Set<KeptPages>()

  /**
   * Follow the text parameters of page `showing` as the page changes them (tabs bound to its `section`):  each change
   * writes its address, through the host, a step in the history, the page not drawn again.
   * - A parameter at its starting value, with none after it filled, is left out:  `/settings` for its first tab.
   * - What it followed before is let go:  one page followed at a time.
   */
  private followParams(showing: Extract<Showing, { kind: "page" }>): void {
    this.stopFollowing?.()
    this.stopFollowing = undefined
    const { page, entry } = showing
    const params = [
      ...paramsOf(entry.address).filter((param) => isTextParam(page, param)),
      ...queryParamsOf(entry.address)
    ]
    if (!params.length) return
    const record = page as unknown as Record<string, unknown>
    const starting = this.startingValues(page, entry)
    const optional = new Set(optionalParamsOf(entry.address))
    let pending: ReturnType<typeof setTimeout> | undefined
    createRoot((dispose) => {
      this.addressDue = () => this.paramsAddress(page, entry, params, starting, optional)?.address
      this.stopFollowing = () => {
        clearTimeout(pending)
        this.addressDue = undefined
        this.partWaiting = undefined
        dispose()
      }
      createEffect(
        () => params.map((param) => record[propertyFor(param)]),
        () => {
          // written once the event that changed them is over:  a pick that sets a tab and starts its own tab afresh
          // (two listeners, with a microtask checkpoint between them) is ONE step in the history
          clearTimeout(pending)
          pending = setTimeout(() => this.writeParams(page, entry, params, starting, optional))
        }
      )
    })
  }

  /**
   * Write page `page`'s address as its text parameters `params` now are, `followParams()`'s:  through the host, a step
   * in the history, the drawing kept;  nothing when it's its address already, or another page is shown.
   * - The dialog or sidebar open stays in it, its hash after the new address:  a tab changed under a side bar doesn't
   *   take the side bar out of the address (epic `data-explorer` I20).
   *   - One opened while the address was due (the same click set a tab and opened it) goes in with it:  ONE step in
   *     the history (`partWaiting`, `openOverlay()`).
   */
  private writeParams(
    page: Page,
    entry: SitePageEntry,
    params: string[],
    starting: Record<string, unknown>,
    optional: Set<string>
  ): void {
    const waiting = this.partWaiting
    this.partWaiting = undefined
    const open = this.getState<OpenOverlay>("overlay")
    const due = this.paramsAddress(page, entry, params, starting, optional)
    if (!due) {
      // the address stays as it was:  the part opened meanwhile goes in by itself
      if (waiting !== undefined && open?.hash === waiting) core.siteHost?.partOpened?.(waiting)
      return
    }
    const { current, address, searchOnly } = due
    this.moveDrawing(current.address, address)
    this.setProp("currentAddress", address)
    this.showNow({ ...current, address })
    core.siteHost?.go(open ? `${address}#${open.hash}` : address, {
      keepScroll: true,
      ...(searchOnly && !waiting && { replace: true })
    })
  }

  /**
   * The address page `page`'s text parameters `params` name now, when it isn't the one it's shown at
   * (`writeParams()`):  `undefined` when it is, or another page is shown.
   * - `searchOnly`:  only a search typed changed it, so the address is replaced and Back doesn't step back letter by
   *   letter.
   */
  private paramsAddress(
    page: Page,
    entry: SitePageEntry,
    params: string[],
    starting: Record<string, unknown>,
    optional: Set<string>
  ): { current: Extract<Showing, { kind: "page" }>; address: string; searchOnly: boolean } | undefined {
    const record = page as unknown as Record<string, unknown>
    const values = params.map((param) => record[propertyFor(param)])
    const current = this.getState<Showing>("showing")
    // another page shown since, or another site the program's now (a new run)
    if (current?.kind !== "page" || current.page !== page || core.RUNTIME?.site !== this) return undefined
    const shownAt = this.pageFor(current.address)?.params ?? {}
    const query = new Set(queryParamsOf(entry.address))
    const shownQuery = this.queryValues(page, entry, current.address, starting)
    const changed = params.filter((param, at) =>
      query.has(param)
        ? !sameInAddress(shownQuery[param], values[at])
        : (shownAt[param] ?? starting[param] ?? "") !== (values[at] ?? "")
    )
    if (!changed.length) return undefined
    // left out from the end while at its starting value
    const filled: Record<string, unknown> = { ...shownAt }
    params.forEach((param, at) => {
      filled[param] = query.has(param) ? this.queryPart(param, values[at], starting, entry) : values[at]
    })
    const names = paramsOf(entry.address)
    for (let at = names.length - 1; at >= 0; at--) {
      const param = names[at]!
      if (!optional.has(param) || (filled[param] !== starting[param] && filled[param] !== "")) break
      filled[param] = undefined
    }
    let address: string
    try {
      address = filledPattern(entry.address, filled as Record<string, AddressValue>)
    } catch {
      return undefined
    }
    if (address === current.address) return undefined
    const searchOnly = changed.every((param) => query.has(param) && isPageSearch(record[propertyFor(param)]))
    return { current, address, searchOnly }
  }

  /**
   * The values page `page`'s `?...` part names at `address`, by parameter (`addressParts.ts`):
   * `/data?order=-created-at&name=sky` => `{ order: <by created at, newest first>, searches: <name:  sky> }`.
   * - One the address doesn't have:  its starting value.
   * - A search takes every part no other parameter names, but Spell UI's own (`theme`, `scheme`).
   */
  private queryValues(
    page: Page,
    entry: SitePageEntry,
    address: string,
    starting: Record<string, unknown>
  ): Record<string, unknown> {
    const names = queryParamsOf(entry.address)
    if (!names.length) return {}
    const parts = queryOf(address)
    const rest = parts.filter(([key]) => !names.includes(key) && !RESERVED_QUERY_PARTS.includes(key))
    const values: Record<string, unknown> = {}
    for (const name of names) {
      const own = parts.filter(([key]) => key === name).at(-1)?.[1]
      values[name] = valueFromAddress(starting[name], own, rest)
    }
    return values
  }

  /** SIDE EFFECT:  page `page`'s properties its `?...` part names set as `address` says (`queryValues()`). */
  private setQueryValues(page: Page, entry: SitePageEntry, address: string, starting: Record<string, unknown>): void {
    const record = page as unknown as Record<string, unknown>
    for (const [name, value] of Object.entries(this.queryValues(page, entry, address, starting))) {
      const property = propertyFor(name)
      if (!sameInAddress(record[property], value)) record[property] = value
    }
  }

  /**
   * What parameter `name` of the `?...` part writes for `value` (`addressPartOf()`):  nothing at its starting value.
   * - A search's part that another parameter, or Spell UI, names (`theme`, `order`) is left out, said once:  it would
   *   be read back as that one.
   */
  private queryPart(
    name: string,
    value: unknown,
    starting: Record<string, unknown>,
    entry: SitePageEntry
  ): AddressValue {
    if (sameInAddress(value, starting[name])) return undefined
    const part = addressPartOf(value)
    if (!part || typeof part !== "object") return part
    const taken = [...RESERVED_QUERY_PARTS, ...queryParamsOf(entry.address)]
    const kept = Object.entries(part).filter(([key]) => {
      if (!taken.includes(key)) return true
      this.warnOnce(key, `A search of \`${key}\` isn't kept in the address:  \`${key}=\` is another part's`)
      return false
    })
    return Object.fromEntries(kept)
  }

  /** Say `message` on the program's console, once per site for each `subject`. */
  private warnOnce(subject: string, message: string): void {
    if (this.warned.has(subject)) return
    this.warned.add(subject)
    core.console.warn(message)
  }

  /** What `warnOnce()` has said. */
  private warned = new Set<string>()

  /** Lets go of what `followParams()` follows. */
  private stopFollowing?: () => void

  /** The new address the page shown's text parameters name, not written yet (`followParams()`):  `undefined` for none. */
  private addressDue?: () => string | undefined

  /** The hash of the dialog or sidebar opened while the page's new address waited:  written with it (`writeParams()`). */
  private partWaiting?: string

  /**
   * Show what page `showing`'s head says (`headOf()`) through the host (`SiteHost.showHead()`), as it shows, and
   * again each time it changes:  a title that's its film's shows once the film is read.
   * - The title the page says of itself is followed too, for the breadcrumbs' last crumb (`navShownBelow()`),
   *   with a host or without one.
   * - What it followed before is let go:  one page's head followed at a time.
   * - A head that fails to read (a page's words that throw) shows nothing new, and says so on the console;  one whose
   *   words wait on a read shows once it's there, quietly.
   */
  private followHead(showing: Extract<Showing, { kind: "page" }>): void {
    this.stopFollowingHead?.()
    this.stopFollowingHead = undefined
    const host = core.siteHost
    const { entry, page } = showing
    const quiet = <T>(work: () => T): T | undefined => {
      try {
        return work()
      } catch (error) {
        // a read still waiting:  inside a computation, thrown on, so it runs again once it's there (things.ts' `read()`)
        if (error instanceof NotReadyError) {
          if (getObserver()) throw error
          return undefined
        }
        console.error(`${this.constructor.name}:  page "${entry.name}"'s head couldn't be read`, error)
        return undefined
      }
    }
    const read = (): SiteHead | undefined => quiet(() => this.headOf(entry, page))
    // shown at once, as the page shows:  a site written out or streamed reads it then
    let shown = host?.showHead ? untrack(read) : undefined
    if (shown) host?.showHead?.(shown)
    this.setState("ownTitle", { page, title: untrack(() => quiet(() => spokenHeadOf(page).title)) } satisfies OwnTitle)
    runWithOwner(HEAD_OWNER, () =>
      createRoot((dispose) => {
        this.stopFollowingHead = dispose
        // the program's words:  a write they make to what they read never runs them again
        createEffect(
          guardedDrawing(() => quiet(() => spokenHeadOf(page).title)),
          (title) => {
            if (this.getState<OwnTitle>("ownTitle")?.title !== title) this.setState("ownTitle", { page, title })
          }
        )
        if (!host?.showHead) return
        createEffect(guardedDrawing(read), (head) => {
          const now = this.getState<Showing>("showing")
          if (!head || sameHead(head, shown) || now?.kind !== "page" || now.page !== page) return
          shown = head
          host.showHead?.(head)
        })
      })
    )
  }

  /** Lets go of what `followHead()` follows. */
  private stopFollowingHead?: () => void

  /**
   * Show the error page for page `name`, which failed with `error`:  what a page that throws as it draws comes to
   * (`core.drawingFailed()` asks `pageFailed()` first).
   */
  showFailure(name: string, error: unknown): void {
    this.showNow({ kind: "failed", name, error })
  }

  /**
   * Is `thing` the page this site shows?  Then its failure is the site's to show:  the error page, in its place.
   * - Answers whether it took it, so the stand-in isn't drawn as well.
   * - Shown a moment later:  it's asked from inside a drawing, which mustn't change what it draws while it draws.
   */
  pageFailed(thing: unknown, error: unknown): boolean {
    const showing = this.getState<Showing>("showing")
    if (showing?.kind !== "page" || showing.page !== thing) return false
    queueMicrotask(() => {
      if (this.getState<Showing>("showing") === showing) this.showFailure(showing.entry.name, error)
    })
    return true
  }

  ////////////////
  // ## Dialogs and sidebars
  ////////////////

  /**
   * Open dialog or sidebar `entry`, its view's first property set to `thing`, if any.
   * - Its name goes in the address's hash, a step in the history (`SiteHost.partOpened()`, `hashOf()`):
   *   `#confirm-order/1042`.  `fromAddress`:  the hash the address named it by already, so it isn't written again.
   *   - Opened while the page's new address waits to be written (`followParams()`):  written with it, one step
   *     (`writeParams()`;  epic `data-explorer` I20).
   */
  openOverlay(
    kind: "dialog" | "sidebar",
    entry: SiteOverlayEntry,
    thing?: unknown,
    { fromAddress }: { fromAddress?: string } = {}
  ): void {
    const view = this.overlayView(entry)
    if (view) {
      const property = thing === undefined ? undefined : firstPropertyOf(view.constructor, thing)
      if (property) (view as Record<string, unknown>)[property] = thing
    }
    const held = fromAddress === undefined ? heldInAddressOf(thing) : undefined
    const hash =
      fromAddress ??
      (held
        ? `${hashOf(entry.name)}/${held.type}/${encodeURIComponent(String(held.id))}`
        : hashOf(entry.name, idInAddressOf(thing)))
    this.setState("overlay", { kind, entry, view, hash } satisfies OpenOverlay)
    if (fromAddress !== undefined) return
    // the page's new address is still to be written (a tab set in the same click):  the hash goes in with it (I20)
    if (this.addressDue?.() === undefined) {
      core.siteHost?.partOpened?.(hash)
      return
    }
    this.partWaiting = hash
    // a write that never comes (the tab set back before it):  written by itself
    setTimeout(() => {
      if (this.partWaiting !== hash) return
      this.partWaiting = undefined
      if (this.getState<OpenOverlay>("overlay")?.hash === hash) core.siteHost?.partOpened?.(hash)
    }, PART_WAIT)
  }

  /** The view dialog or sidebar `entry` draws, made the first time it opens:  `undefined` for one with none. */
  private overlayView(entry: SiteOverlayEntry): object | undefined {
    const View = entry.view ? core.things.classNamed(entry.view) : undefined
    const view = View ? (this.overlayViews.get(entry.name) ?? new (View as new () => object)()) : undefined
    if (view) this.overlayViews.set(entry.name, view)
    return view
  }

  /**
   * Close dialog or sidebar `name`, if it's the one open:
   * what `close the review dialog` compiles to (`core.closeSitePart()`).
   * - Its hash goes from the address (`SiteHost.partClosed()`).
   * - throws `TypeError` for a name that's none of the site's dialogs or sidebars:  a page isn't closed, it's left
   */
  close(name: string): void {
    if (!this.overlayNamed(name))
      throw new TypeError(`SiteBase.close():  ${this.constructor.name} has no dialog or sidebar "${name}";  list it`)
    if (this.getState<OpenOverlay>("overlay")?.entry.name === name) this.closedByPerson()
  }

  /**
   * Close the open dialog or sidebar, if any, leaving the address as it is:  the address changed already (another
   * page, Back).
   */
  closeOverlay(): void {
    this.setState("overlay", undefined)
  }

  /** Close the open dialog or sidebar as the program or the person closes it:  its hash taken out of the address. */
  private closedByPerson(): void {
    if (!this.getState<OpenOverlay>("overlay")) return
    this.closeOverlay()
    core.siteHost?.partClosed?.()
  }

  /**
   * Open the dialog or sidebar address hash `hash` names, `confirm-order/1042` (`hashOf()`), once the page its address
   * names is shown:  the host asks, as a page is opened at an address with a hash, and on Back and Forward.
   * - Its thing, from the id after its name, looked up as a page's parameter is (`valueFor()`), into its view's first
   *   property of a thing's type.
   *   - A thing kept nowhere, holding one kept in a place (`heldInAddressOf()`):  made again around that one, read by
   *     its type and id, `record/job/1042`, with its collection (`heldFromAddress()`;  epic `data-explorer` J30).
   * - `""`:  none is open;  the one open closes.
   * - Answers whether `hash` names one;  `false`:  it's a `#section` of the page, for the host to land on.
   * - NEVER throws:  a thing that can't be read opens nothing, said on the console.
   */
  async showPart(hash: string): Promise<boolean> {
    // the address the host heard with it is shown first:  showing it closes any dialog open
    await new Promise((resolve) => setTimeout(resolve))
    await this.lastShown
    const [name = "", ...rest] = hash.split("/")
    if (!name) {
      this.closeOverlay()
      return true
    }
    const part = this.partWithHash(name)
    if (!part) return false
    const id = rest.length ? safelyDecoded(rest.join("/")) : undefined
    const open = this.getState<OpenOverlay>("overlay")
    let thing: unknown
    if (id !== undefined) {
      const view = this.overlayView(part.entry)
      const property = view && firstThingPropertyOf(view.constructor)
      try {
        const held = view && property ? await heldFromAddress(view, property, rest) : undefined
        thing = held ?? (view && property ? await valueFor(view, property, id) : id)
      } catch (error) {
        console.warn(`SiteBase:  can't open ${part.entry.name} for "${id}"`, error)
        return true
      }
    }
    if (open?.entry === part.entry && thing === undefined) return true
    this.openOverlay(part.kind, part.entry, thing, { fromAddress: hash })
    return true
  }

  /** The dialog or sidebar whose hash is `name`, `confirm-order`, any case:  `undefined` for none. */
  private partWithHash(name: string): { kind: "dialog" | "sidebar"; entry: SiteOverlayEntry } | undefined {
    const wanted = name.toLowerCase()
    const dialog = this.siteClass.dialogs?.find((entry) => hashOf(entry.name) === wanted)
    if (dialog) return { kind: "dialog", entry: dialog }
    const sidebar = this.siteClass.sidebars?.find((entry) => hashOf(entry.name) === wanted)
    return sidebar && { kind: "sidebar", entry: sidebar }
  }

  ////////////////
  // ## Starting and drawing
  ////////////////

  /**
   * Start the site:  show the page its host's address names (`/` with none), then draw it as the program's page.
   * - SIDE EFFECT:  it's the program's site, `core.RUNTIME.site`, from now on:  the site the run starts, not the first
   *   one made.  A project imported makes its own one-of-a-kind site as it loads, before the importer's, but only the
   *   program run starts its app (the runner's `withoutAppStart()`):  so `go to ...` and a page's address go through
   *   the importer's site, never the imported one's.
   * - SIDE EFFECT:  listens to its host, so the browser's back and forward show their page.
   */
  start(): void {
    if (core.RUNTIME) core.RUNTIME.site = this
    const host = core.siteHost
    void this.showAddress(host?.address(this) ?? this.currentAddressHere ?? "/")
    host?.listen((address) => this.showAddress(address))
    this.wearTheme()
    super.start()
  }

  /**
   * The theme its pages wear:  its own `theme` property, `- its "theme" is "mockup"` (epic `mockup` P8);
   * `undefined`:  the page's.
   */
  get themeName(): string | undefined {
    const theme = (this as unknown as { theme?: unknown }).theme
    return typeof theme === "string" && theme ? theme : undefined
  }

  /**
   * Ask the host for its theme's look, worn by its frame alone (`SiteHost.themeTokens()`):  one of Spell UI's, or the
   * project's own, in its folder.
   * - NEVER throws:  a theme the host can't give leaves the page's, said on the console.
   */
  private wearTheme(): void {
    const name = this.themeName
    const host = core.siteHost
    if (!name || !host?.themeTokens) return
    host.themeTokens(name, core.projectFolder).then(
      (tokens) => this.setState("themeTokens", tokens),
      (error: unknown) => console.warn(`SiteBase:  can't wear theme "${name}";  it wears the page's`, error)
    )
  }

  /**
   * The page it shows, in its page layout, and an open dialog or sidebar over it (epic `mockup` P3, T39).
   * - Its page layout:  Spell UI's `<ui-page-layout>`, its slots drawn by the layout the page is in
   *   (`layoutNameFor()`):  its app menu, page menu, drawer, side bars and footer;  the page in its middle.
   *   - Its drawer holds the site's navigation, `<ui-site-nav>`, its pages the site's, nested as its lines nest them
   *     (`navPages()`), unless the layout draws its drawer itself:  then a `<site-nav>` in what it draws is the
   *     site's navigation, its pages filled in (`fillNav()`), and what's around it the layout's own (a logo above
   *     it, a row of buttons in its `end` slot).
   *   - A slot the page shown draws itself (`to draw its right sidebar`) is the page's while it's shown.
   * - Drawn ONCE per layout, and kept:  going to a page in the same layout redraws only the page, so nothing around
   *   it flashes;  a page in another layout shows that one, and the first is kept, hidden, as it was left.
   * - Each layout keeps its last 3 pages drawn (`KeptPages`, epic `solid-2-final` P13):  Back is instant.
   *   Kept by ADDRESS:  a page at another address (`/racks/b16` after `/racks/d16`) is drawn afresh, so nothing
   *   its views chose at the last one carries over.
   * - A site with no main layout draws every page in its built-in frame:  the navigation and the page.
   *   A page whose line says `, no layout` is drawn alone.
   *   A page whose line says `, filling the window` makes its layout the window's height (`shownFillsWindow`).
   * - Not `<ui-page>`:  that's a whole window's frame and root, and Run draws the site inside the editor's page.
   * - A link on the page to one of its addresses goes there without leaving the page (`followLink()`);  so does a click
   *   on any element with a `link` (a table's row, a card), which follows it as a click on an `<a>` would
   *   (`E.followAsLink()`).  Cmd-, ctrl- or shift-click leaves it to the browser:  a new tab.
   * - What waits on its pages looks as its `loading` says:  `"skeleton"`, `"spinner"` (the default), `"none"`, or
   *   a spinner's words (`core.drawLooking()`).
   */
  draw(): Drawing {
    // how what waits looks on every page:  its own `loading` property, `with loading "skeleton"` (`WaitingLook`)
    return drawnWithLook(
      () => (this as unknown as { loading?: unknown }).loading,
      () => this.drawFrame()
    )
  }

  /**
   * Where the program's own dialogs open (`alert`, `confirm`, `prompt`, `choose`:  core's `dialogFor()`):
   * its frame, once drawn, so they wear its theme, as its pages do;  `undefined` before it's drawn or once it's gone.
   * - Spell UI shows them over the whole page all the same (the top layer):  only the tokens they inherit change.
   */
  get dialogPlace(): Element | undefined {
    return this.frame?.isConnected ? this.frame : undefined
  }

  /** Its frame, as last drawn (`drawFrame()`). */
  private frame?: Element

  /** Its frame:  the page layouts drawn, and an open dialog or sidebar over them -- see `draw()`. */
  private drawFrame(): Drawing {
    return h(
      "div",
      {
        class: "spell-site-frame",
        ref: (element: Element) => (this.frame = element),
        // its theme's tokens, inline:  inherited by every page, dialog and sidebar inside, and nothing outside
        style: () => {
          const tokens = this.getState<string>("themeTokens")
          return tokens ? `${tokens};  ${THEMED_FRAME}` : ""
        },
        "data-theme": () => this.themeName,
        // where its own addresses are on the page:  its links' `href`s carry it (`AddressRoutes.siteHref()`)
        [AddressRoutes.LINK_BASE_ATTRIBUTE]: () => core.siteHost?.linkBase,
        onClick: (event: MouseEvent) => this.followLink(event),
        // a link rested on, focused or pressed:  its page loaded ahead
        onPointerOver: this.aheadOfLinks,
        onFocusIn: this.aheadOfLinks
      },
      h("style", {}, SITE_CSS),
      h(For, { each: () => this.layoutsDrawn, children: (name: string) => this.drawLayout(name) }),
      () => made(this.drawOverlay())
    ) as unknown as Drawing
  }

  ////////////////
  // ## Its page layouts
  ////////////////

  /**
   * The name of the layout the page shown is in:  its page layout's class (`MainLayout`), else `BUILT_IN_FRAME` or
   * `JUST_THE_PAGE`.
   * - A page's own line picks one (`static layout`):  a layout's class, or `false` for `, no layout`;
   *   saying nothing, it's in the site's main layout (`static mainLayout`).
   * - The not found and error pages are in the main layout:  so its navigation is there, to get out.
   * - A layout the program doesn't make (yet):  the built-in frame.
   */
  layoutNameFor(showing: Showing | undefined): string {
    const picked = isAPage(showing) ? (showing.page.constructor as { layout?: string | false }).layout : undefined
    if (picked === false) return JUST_THE_PAGE
    const name = picked ?? this.siteClass.mainLayout
    return name && this.layoutNamed(name) ? name : BUILT_IN_FRAME
  }

  /**
   * The layout the page shown is in:  see `layoutNameFor()`.
   * - Worked out as the page is shown (`showNow()`), never as it's drawn:  finding a layout reads every thing of the
   *   program, and a drawing that read them would draw again each time the page made one.
   */
  get shownLayoutName(): string {
    return this.getState<string>("shownLayout") ?? BUILT_IN_FRAME
  }

  /**
   * Does the page shown fill the window:  its line says `, filling the window` (`static fillsWindow`).
   * Its layout is then exactly the window's height (`<ui-page-layout page-height="fluid">`),
   * and the page's `height="fluid"` boxes share out what's left under its menus.
   */
  get shownFillsWindow(): boolean {
    const showing = this.getState<Showing>("showing")
    return isAPage(showing) && !!(showing.page.constructor as { fillsWindow?: boolean }).fillsWindow
  }

  /** Every layout drawn so far, in the order first shown:  each one's drawing is kept, the one shown visible. */
  get layoutsDrawn(): string[] {
    return this.getState<string[]>("layoutsDrawn") ?? []
  }

  /** The program's page layout of class `name`:  the one its file made (`export const mainLayout = new MainLayout()`). */
  private layoutNamed(name: string): PageLayout | undefined {
    return core.things.all().find((thing) => thing instanceof PageLayout && thing.constructor.name === name) as
      | PageLayout
      | undefined
  }

  /**
   * Show `showing`:  its page, the not found page or the error page.
   * - SIDE EFFECT:  the layout it's in is shown (`shownLayoutName`), and drawn from now on if it isn't already
   *   (`layoutsDrawn`);  a page's text parameters are followed (`followParams()`).
   */
  private showNow(showing: Showing): void {
    const name = this.layoutNameFor(showing)
    if (!this.layoutsDrawn.includes(name)) this.setState("layoutsDrawn", [...this.layoutsDrawn, name])
    this.setState("shownLayout", name)
    const was = this.getState<Showing>("showing")
    this.setState("showing", showing)
    if (showing.kind !== "page") {
      this.stopFollowing?.()
      this.stopFollowing = undefined
      this.stopFollowingHead?.()
      this.stopFollowingHead = undefined
    } else if (was?.kind !== "page" || was.page !== showing.page || was.entry !== showing.entry) {
      this.followParams(showing)
      this.followHead(showing)
    }
  }

  /**
   * Layout `name`, drawn once:  `<ui-page-layout>`, each of its slots drawn by the layout, or the page shown when it
   * draws that slot itself, and the page in its middle while it's the layout shown.
   * - Hidden while another layout is shown, as it was left.
   * - Its drawer's choice of only its icons (`drawer="compact"`), or of none (`drawer="hidden"`), and its side bars
   *   hidden (`right="hidden"`), are remembered for each person, for each site and layout (`regionState()`,
   *   epic `mockup` T55).
   */
  private drawLayout(name: string): unknown {
    const isShown = () => this.shownLayoutName === name
    const kept = new KeptPages(getOwner())
    this.keptPages.add(kept)
    onCleanup(() => this.keptPages.delete(kept))
    const page = () => (isShown() ? this.drawShowingIn(kept) : null)
    if (name === JUST_THE_PAGE)
      return h("div", { class: "spell-site-alone", hidden: () => (isShown() ? undefined : "") }, page)
    const layout = name === BUILT_IN_FRAME ? undefined : this.layoutNamed(name)
    return h(
      "ui-page-layout",
      {
        class: "spell-site",
        "data-layout": name || undefined,
        hidden: () => (isShown() ? undefined : ""),
        // the page shown fills the window, its height shared out:  its line says `, filling the window`
        "page-height": () => (isShown() && this.shownFillsWindow ? "fluid" : undefined),
        drawer: () => this.regionState(name, DRAWER),
        left: () => this.regionState(name, LEFT),
        right: () => this.regionState(name, RIGHT),
        // a listener, not an `on-ui-toggle` attribute:  Solid warns about a function on an attribute
        ref: (element: Element) =>
          element.addEventListener(TOGGLE, (event) => {
            const { region = DRAWER, newState } = (event as CustomEvent<{ region?: string; newState: string }>).detail
            if (LAYOUT_REGIONS.includes(region as LayoutRegion))
              this.rememberState(name, region as LayoutRegion, newState)
          })
      },
      layout?.drawDrawer === PageLayout.prototype.drawDrawer || !layout
        ? this.drawNav()
        : this.drawSlot(layout, "drawDrawer", "drawer", (drawing) => this.fillNavsIn(drawing)),
      layout && this.drawSlot(layout, "drawAppMenu", "menu"),
      layout && this.drawSlot(layout, "drawPageMenu", "page-menu"),
      layout && this.drawSlot(layout, "drawLeftSidebar", "left"),
      layout && this.drawSlot(layout, "drawRightSidebar", "right"),
      layout && this.drawSlot(layout, "drawFooter", "footer"),
      page
    )
  }

  /**
   * Slot `slot` of the layout's region `region`:  the page shown's own drawing of it while it has one, else the
   * layout's;  nothing when neither draws anything, so the region takes no room.
   * - Drawn again only when WHO draws it changes (a memo of that), never on every page change:
   *   so a layout's menu is the same element from page to page.
   * - And when an edit changes the type of who draws it (`followsEditsOf()`):  a part added to the layout's footer
   *   shows at once (epic `editor` P35).
   */
  private drawSlot(layout: PageLayout, slot: LayoutSlot, region: string, drawn?: (drawing: unknown) => void): unknown {
    const drawer = createMemo(() => {
      const showing = this.getState<Showing>("showing")
      const page =
        showing?.kind === "page" && this.shownLayoutName === layout.constructor.name ? showing.page : undefined
      return page && typeof (page as unknown as Record<string, unknown>)[slot] === "function" ? page : layout
    })
    return () => {
      followsEditsOf(drawer())
      const drawing = made((drawer() as unknown as Record<LayoutSlot, () => unknown>)[slot]())
      drawn?.(drawing)
      return drawing == null ? null : h("div", { slot: region, class: "spell-site-slot" }, drawing)
    }
  }

  /** The site's navigation, in a layout's drawer:  its pages, the one shown marked;  picking one goes there. */
  private drawNav(): unknown {
    return h("ui-site-nav", {
      slot: "drawer",
      class: "spell-site-nav",
      appearance: "nav",
      remember: this.constructor.name,
      // functions:  `h()` reads a function on a dashed tag as a live value
      ...this.navValues(),
      // a listener, not an `on-ui-navigating` attribute:  Solid warns about a function on an attribute
      ref: (element: Element) => this.followNav(element)
    })
  }

  /**
   * The live attributes of the site's navigation:  its pages, the one shown, and the pages below it it doesn't list.
   * - JSON text, which the attribute takes:  where Spell UI isn't loaded, a list would be written `[object Object]`.
   */
  private navValues(headings = false): Record<string, () => string | undefined> {
    return {
      pages: () => JSON.stringify(this.navPages({ headings })),
      current: () => this.navCurrent(),
      // the pages it doesn't list, below `current`, for `<ui-site-breadcrumbs>`
      "data-shown": () => JSON.stringify(this.navShownBelow())
    }
  }

  /** Go where `nav` goes:  one of the site's own pages shown here, a link out of the site in a new tab. */
  private followNav(nav: Element): void {
    nav.addEventListener(NAVIGATING, (event) => {
      event.preventDefault()
      const href = AddressRoutes.siteAddressOf(
        (event as CustomEvent<{ href: string }>).detail.href,
        core.siteHost?.linkBase
      )
      // a link out of the site (`- it has a link to ...`):  a new tab, the site left as it is
      if (SiteBase.isOwnAddress(href)) void this.navigate(href)
      else globalThis.open?.(href, "_blank", "noopener")
    })
  }

  /**
   * Each `<ui-site-nav>` a layout's own drawer draws with no `pages` (`<site-nav groups="headings">`):  the site's
   * navigation (`fillNav()`).  A navigation with its own `pages` is left as it is.
   */
  private fillNavsIn(drawing: unknown): void {
    const elements = (Array.isArray(drawing) ? drawing.flat(Infinity) : [drawing]).filter(
      (each): each is Element => typeof Element !== "undefined" && each instanceof Element
    )
    for (const element of elements) {
      const navs = element.localName === SITE_NAV ? [element] : [...element.querySelectorAll(SITE_NAV)]
      for (const nav of navs) if (!nav.hasAttribute("pages")) this.fillNav(nav)
    }
  }

  /**
   * Make `nav`, drawn by a layout, the site's navigation, as `drawNav()` draws it:  its live pages and the one shown,
   * going to a page when one's picked, and kept open as each person leaves it;  its own attributes kept
   * (`groups`, `appearance` ...).
   * - Its effects belong to the drawing of the drawer:  drawn again, they go with it.
   */
  private fillNav(nav: Element): void {
    nav.classList.add("spell-site-nav")
    if (!nav.hasAttribute("appearance")) nav.setAttribute("appearance", "nav")
    if (!nav.hasAttribute("remember")) nav.setAttribute("remember", this.constructor.name)
    for (const [name, value] of Object.entries(this.navValues(nav.getAttribute("groups") === "headings")))
      // the program's getters:  a write one makes to what it read never runs them again
      createEffect(guardedDrawing(value), (text) => {
        if (text === undefined) nav.removeAttribute(name)
        else nav.setAttribute(name, text)
      })
    this.followNav(nav)
  }

  /**
   * Does layout `name`'s drawer show only its icons (`drawer="compact"`)?  Its `<ui-site-nav-button>` switches it.
   * - `regionState()`'s, for the drawer.
   */
  isCompact(name: string): boolean {
    return this.regionState(name, DRAWER) === COMPACT
  }

  /**
   * How layout `name`'s region `region` is left, its attribute on `<ui-page-layout>`:  the drawer `compact` or
   * `hidden`, a side bar `hidden`;  `undefined` while it's all there.  Its buttons switch it (`ui-toggle`).
   * - Remembered for each person, for each site and layout, across pages and visits
   *   (`PrefStore`, `spell-sites:<Site>.<Layout>.drawer`, `.right` ...).
   * - A drawer left compact before there were other states:  `.compact`, `true`.
   */
  regionState(name: string, region: LayoutRegion): string | undefined {
    const set = this.getState<string | null>(`${region}:${name}`)
    if (set !== undefined) return set ?? undefined
    const kept = PrefStore.getAt(this.regionKey(name, region))
    if (typeof kept === "string") return kept
    return region === DRAWER && PrefStore.getAt(this.regionKey(name, OLD_COMPACT_KEY)) === true ? COMPACT : undefined
  }

  /**
   * Remember layout `name`'s region `region` as its `ui-toggle` left it:  `newState`, or nothing while it's all there
   * (`full`, `shown`).
   */
  private rememberState(name: string, region: LayoutRegion, newState: string): void {
    const state = ALL_THERE.includes(newState) ? undefined : newState
    this.setState(`${region}:${name}`, state ?? null)
    PrefStore.setAt(this.regionKey(name, region), state)
    if (region === DRAWER) PrefStore.setAt(this.regionKey(name, OLD_COMPACT_KEY), undefined)
  }

  /** Where it remembers layout `name`'s `region`:  `spell-sites:<Site>.<Layout>.<region>`. */
  private regionKey(name: string, region: string): string {
    return `${SITES_PREFS}:${this.constructor.name}.${name || BUILT_IN_KEY}.${region}`
  }

  /**
   * Its pages as its navigation lists them:  each one's title (its name without one), address and tags, its pages under it.
   * - A page with a parameter (`/films/:film`) isn't listed:  it's reached from a page, with a film to show.
   *   One whose parameters may all be left out (`/settings/:section?`) is, at its address without them.
   * - Its links out (`static links`, a page's `links`) among them, each where its line is.
   * - `headings`:  for a navigation whose groups are headings (`<site-nav groups="headings">`, I35), a group of one
   *   page keeps its heading;  else it's that page alone (`underGroups()`).
   */
  navPages({ headings = false }: { headings?: boolean } = {}): SiteNavPage[] {
    const listed = (pages: SitePageEntry[] | undefined, links: SiteLinkEntry[] | undefined): SiteNavPage[] =>
      SiteBase.underGroups(
        SiteBase.withLinks(pages ?? [], links ?? []),
        (entry) => listed(entry.pages, entry.links),
        headings
      )
    return listed(this.siteClass.pages, this.siteClass.links)
  }

  /** `pages` with `links` among them, each after the first `at` pages, in their lines' order. */
  private static withLinks(pages: SitePageEntry[], links: SiteLinkEntry[]): NavEntry[] {
    if (!links.length) return pages
    const entries: NavEntry[] = []
    pages.forEach((page, at) => {
      entries.push(...links.filter((link) => link.at === at), page)
    })
    entries.push(...links.filter((link) => link.at >= pages.length))
    return entries
  }

  /** Is `href` one of the site's own addresses, from its root (`/films`), not a link out of it? */
  private static isOwnAddress(href: string): boolean {
    return href.startsWith("/") && !href.startsWith("//")
  }

  /**
   * `entries` as navigation rows:  those under a `<group>` together, under its name, a quiet label with no arrow
   *   (`band: "group"`, epic `mockup` T34):  it opens by itself while the page shown is in it, and a click on it goes
   *   to its first page;  the rest as themselves.
   * - A group's row shows the icon its line names (`groupIcon`, epic `mockup` I20).
   * - A group with one listed page (`group "Home"` round the Home page and its dialogs) is that page alone,
   *   whatever its name, with no group's header over it (epic `mockup` I35, C2):  the page's own icon, else the group's.
   * - `listed` reads the rows under a page.
   */
  private static underGroups(
    entries: NavEntry[],
    listed: (entry: SitePageEntry) => SiteNavPage[],
    keepsLoneGroups = false
  ): SiteNavPage[] {
    if (!entries.some((entry) => entry.group)) return SiteBase.navRows(entries, listed)
    const rows: SiteNavPage[] = []
    for (let at = 0; at < entries.length;) {
      const { group, groupIcon } = entries[at]!
      let end = at + 1
      while (end < entries.length && entries[end]!.group === group) end++
      const run = entries.slice(at, end)
      const pages = SiteBase.navRows(run, listed)
      const [only] = pages
      if (!group) rows.push(...pages)
      // a group with no page listed (each `, not in the navigation`):  nothing
      else if (!pages.length) {
        // nothing
      }
      // a group of one listed page, whatever its name:  that page alone, no header (I35, C2);  a heading kept over it
      else if (pages.length === 1 && only && !keepsLoneGroups) {
        rows.push({ ...only, ...(!only.icon && groupIcon && { icon: groupIcon }) })
      } else {
        // a group of links out only never holds the page shown, so never opens by itself:  it starts open
        const linksOnly = run.every((entry) => "link" in entry)
        rows.push({
          title: group,
          id: `group:${group}`,
          band: "group",
          ...(groupIcon && { icon: groupIcon }),
          ...(linksOnly && { open: true }),
          pages
        })
      }
      at = end
    }
    return rows
  }

  /**
   * `entries` as navigation rows, each page with its pages:  one with a parameter isn't listed, nor one whose line
   * says `, not in the navigation` (`unlisted`).
   */
  private static navRows(entries: NavEntry[], listed: (entry: SitePageEntry) => SiteNavPage[]): SiteNavPage[] {
    return entries
      .filter((entry) => "link" in entry || (!needsValues(entry) && !entry.unlisted))
      .map((entry) => {
        // a link out:  its address, picked as any row is (the drawer opens it in a new tab)
        if ("link" in entry) {
          return {
            title: entry.title ?? entry.link,
            href: entry.link,
            id: `link:${entry.link}`,
            ...(entry.icon && { icon: entry.icon })
          }
        }
        const pages = listed(entry)
        const page: SiteNavPage = {
          title: entry.title ?? entry.name,
          href: plainAddressOf(entry),
          id: entry.name,
          ...(entry.icon && { icon: entry.icon }),
          ...(entry.tab && { tab: entry.tab }),
          ...(entry.tags && { tags: entry.tags }),
          // the real page it stands for, which `<ui-site-links>` links to (epic `mockup` T55)
          ...(entry.live && { live: entry.live })
        }
        return pages.length ? { ...page, pages } : page
      })
  }

  /**
   * The address its navigation marks as shown:  the page shown, else the nearest page above it the navigation lists
   * (a film's page marks Films);  `""` for the not found and error pages.
   */
  navCurrent(): string {
    const listed = this.shownPath().filter((entry) => !needsValues(entry) && !entry.unlisted)
    const entry = listed.at(-1)
    return entry ? plainAddressOf(entry) : ""
  }

  /**
   * The titles of the pages shown below `navCurrent()`, which the navigation doesn't list, top first:  a film's page,
   * `["Film"]`, below Films.  `<ui-site-breadcrumbs>` ends its trail with them.
   * - The page shown, last, by the title it says of itself (`its page title is its film's title`):  "A New Hope",
   *   followed as it changes;  its name in the site while that title is read, or when it says none.
   */
  navShownBelow(): string[] {
    const path = this.shownPath()
    let listed = path.length
    while (listed > 0 && (needsValues(path[listed - 1]!) || path[listed - 1]!.unlisted)) listed--
    const titles = path.slice(listed).map((entry) => entry.title ?? entry.name)
    const showing = this.getState<Showing>("showing")
    const own = this.getState<OwnTitle>("ownTitle")
    if (titles.length && own?.title && showing?.kind === "page" && own.page === showing.page)
      titles[titles.length - 1] = own.title
    return titles
  }

  /** The page shown, and the pages above it, from the site's top:  none for the not found and error pages. */
  private shownPath(): SitePageEntry[] {
    const showing = this.getState<Showing>("showing")
    return isAPage(showing) ? this.pathTo(showing.entry) : []
  }

  /** Page `entry`, and the pages above it, from the site's top:  none for a page the site doesn't list. */
  private pathTo(entry: SitePageEntry): SitePageEntry[] {
    const walk = (entries: SitePageEntry[] | undefined, above: SitePageEntry[]): SitePageEntry[] | undefined => {
      for (const each of entries ?? []) {
        // by name:  a page compiled in as it's shown leaves the site with a new list of the same pages
        if (each.name === entry.name) return [...above, each]
        const found = walk(each.pages, [...above, each])
        if (found) return found
      }
      return undefined
    }
    return walk(this.siteClass.pages, []) ?? []
  }

  /**
   * A click on a link to one of its own addresses:  shown here, not loaded as a new page.
   * - An element's `link` comes here too:  it's followed as a click on a hidden `<a>` (`E.followAsLink()`).
   * - A link to download a file, one with its own `target`, or a click with cmd, ctrl or shift is left to the browser.
   * - An address may end in a `#section`:  the part before it picks the page, and the host lands on the section
   *   (`SiteHost.landOn()`) once that page is shown, as the docs site's links do.
   *   - Not before:  the page being left may have a section of the same id (Button's Usage and Examples both have
   *     "State texts"), and the landing would find that one (epic `editor` I293).
   */
  followLink(event: MouseEvent): void {
    // a plain click, on a link of the page's own (`AddressRoutes.linkClicked()`, the ONE test)
    const clicked = AddressRoutes.linkClicked(event)?.href
    // its link drew its address under the host's link base (`/run/<project>/films/4`):  the site's own, `/films/4`
    const href = clicked && AddressRoutes.siteAddressOf(clicked, core.siteHost?.linkBase)
    if (!href || !SiteBase.isOwnAddress(href)) return
    event.preventDefault()
    const [address = "", section] = href.split("#")
    const shown = this.navigate(address)
    if (section) void shown.then(() => core.siteHost?.landOn?.(section))
  }

  /**
   * Load the page at `href`, one of its own addresses, ahead of its showing:  what a link to it rested on, focused or
   * pressed asks for (epic `solid-2-final` P32).
   * - Its code:  the host fetches it, for a page not compiled into the program yet (`SiteHost.loadAhead()`).
   * - The things its address names, `/films/4`'s film:  read from their places now, and handed to the page as it's
   *   shown (`readFor()`), once;  a page's other reads still start as it's drawn.
   *   Only for a page the program has made already:  a page still to come has no types to read by yet.
   * - Never at idle, nor under Save-Data but on a press (`LoadOnce.ahead()`):  a person reaching for the link.
   * - NEVER throws:  a read that fails here is tried again as the page shows.
   */
  loadAhead(link: string): void {
    const href = AddressRoutes.siteAddressOf(link, core.siteHost?.linkBase)
    if (!SiteBase.isOwnAddress(href)) return
    const found = this.pageFor(href.split(/[?#]/)[0] || "/")
    if (!found) return
    core.siteHost?.loadAhead?.(found.entry.page)
    const page = this.pageInstance(found.entry)
    if (!page) return
    for (const [param, id] of Object.entries(found.params))
      this.readAhead(found.entry, page, propertyFor(param), id).catch(() => undefined)
  }

  /** The handler on its frame that loads a link's page ahead (`loadAhead()`):  one per site, each link watched once. */
  private readonly aheadOfLinks = AddressRoutes.aheadOfLinks((href) => this.loadAhead(href))

  /** The reads `loadAhead()` started, by page, property and id:  each taken once, by the page's showing. */
  private readonly readsAhead = new LoadOnce<string, unknown>({ failures: "forgotten" })

  /** The value of `page`'s `property` from `id`, read now or found among those read ahead (`valueFor()`). */
  private readAhead(entry: SitePageEntry, page: Page, property: string, id: string): Promise<unknown> {
    return this.readsAhead.get(readKey(entry, property, id), () => valueFor(page, property, id))
  }

  /**
   * The value `page`'s `property` takes from `id` as the page shows:  the one read ahead, if it was (then forgotten, so
   * the next showing reads again), else read now.
   */
  private async readFor(entry: SitePageEntry, page: Page, property: string, id: string): Promise<unknown> {
    try {
      return await this.readAhead(entry, page, property, id)
    } finally {
      this.readsAhead.forget(readKey(entry, property, id))
    }
  }

  /**
   * What it shows now, in a layout that keeps the last pages it drew (`kept`):  a page drawn before is shown again as it
   * was left, at once;  anything else as `drawShowing()` draws it.
   */
  private drawShowingIn(kept: KeptPages): unknown {
    const showing = this.getState<Showing>("showing")
    if (showing?.kind === "page" && showing.page.draw !== Thing.prototype.draw)
      return kept.drawingOf(showing.page, showing.address)
    return made(this.drawShowing())
  }

  /** What it shows now:  its page (a spinner while its parameters are read), the not found page or the error page. */
  private drawShowing(): unknown {
    const showing = this.getState<Showing>("showing")
    if (!showing) return null
    // a page with nothing to draw yet (a new one, a mockup still to lay out) is an empty page, not a broken one
    if (showing.kind === "page") return showing.page.draw === Thing.prototype.draw ? null : core.drawThing(showing.page)
    if (showing.kind === "missing") return this.drawMissing()
    if (showing.kind === "waiting") return this.drawWaiting(showing.entry)
    if (showing.kind === "loading") return pageWaitingLoader()
    return this.drawFailed(showing.name, showing.error)
  }

  /** A page the site lists that no file declares yet:  its title, and that it's still to make. */
  private drawWaiting(entry: SitePageEntry): unknown {
    return h(
      "div",
      { class: "spell-site-missing" },
      h("h1", null, entry.title ?? entry.name),
      h("p", null, core.message("site-page-waiting"))
    )
  }

  /**
   * The not found page:  the program's own, else a plain one.
   * - It never offers to make the page, even while designing (epic `spell-main` I21):  a page is added in Edit or the
   *   site editor.
   */
  private drawMissing(): unknown {
    const own = this.ownPage(this.siteClass.notFoundPage)
    if (own) return core.drawThing(own)
    return h("div", { class: "spell-site-missing", role: "alert" }, h("h1", null, core.message("site-no-such-page")))
  }

  /** The error page:  the program's own, else a plain one, saying what went wrong only while designing. */
  private drawFailed(name: string, error: unknown): unknown {
    const own = this.ownPage(this.siteClass.errorPage)
    if (own) return core.drawThing(own)
    const why = error instanceof Error ? error.message : String(error)
    return h(
      "div",
      { class: "spell-site-failed", role: "alert" },
      h("h1", null, core.message("site-page-failed")),
      core.siteHost?.designing && h("p", null, core.message("site-page-failed-why", { page: name, why }))
    )
  }

  /** The open dialog (`<ui-modal>`) or sidebar (`<ui-flyout>`), drawing its view;  closing it forgets it. */
  private drawOverlay(): unknown {
    const overlay = this.getState<OpenOverlay>("overlay")
    if (!overlay) return null
    const tag = overlay.kind === "dialog" ? "ui-modal" : "ui-flyout"
    return h(
      tag,
      {
        visible: "",
        // its close icon:  a mockup's dialog or sidebar always has a way out (epic `mockup` P8)
        closable: "",
        heading: overlay.view ? undefined : overlay.entry.name,
        ...(overlay.kind === "sidebar" && { position: "right" }),
        // a listener, not an `on-ui-closed` attribute:  Solid warns about a function on an attribute
        // closed by its x, Escape or a button:  its hash goes;  closed by Back, it's gone already, and nothing more
        ref: (element: Element) =>
          element.addEventListener(CLOSED, () => {
            if (this.getState<OpenOverlay>("overlay") === overlay) this.closedByPerson()
          })
      },
      // in the box's content part, which pads it as a dialog's or a sidebar's body
      overlay.view ? h("ui-content", {}, core.drawThing(overlay.view)) : null
    )
  }

  ////////////////
  // ## Helpers
  ////////////////

  /** Our class, with the statics the site's lines compiled to. */
  private get siteClass(): typeof SiteBase {
    return this.constructor as typeof SiteBase
  }

  /** The address it shows now, as the template's `current address` holds it. */
  private get currentAddressHere(): string | undefined {
    return this.getProp("currentAddress") as string | undefined
  }

  /** Its pages as routes, by their addresses (`AddressRoutes`), made once per site class. */
  private routes(): AddressRoutes<SitePageEntry> {
    let made = ROUTES.get(this.siteClass)
    if (!made) {
      made = new AddressRoutes(this.allPages(), (entry) => entry.address)
      ROUTES.set(this.siteClass, made)
    }
    return made
  }

  /** The program's page `entry` names:  the one its file made (`export const filmPage = new FilmPage()`). */
  private pageInstance(entry: SitePageEntry): Page | undefined {
    return (core.RUNTIME?.pages ?? []).find((page) => page.constructor.name === entry.page) as Page | undefined
  }

  /** The program's own not found or error page, when the site lists one and the program made it. */
  private ownPage(entry: SiteOverlayEntry | undefined): object | undefined {
    if (!entry?.view) return undefined
    return (core.RUNTIME?.pages ?? []).find((page) => page.constructor.name === entry.view)
  }

  /** The parameter of `entry` that `thing` fills:  the one whose property is of its type, else the first. */
  private paramFor(entry: SitePageEntry, thing: unknown): string | undefined {
    const params = entry.params ?? []
    const page = this.pageInstance(entry)
    const schema = page && schemaOf(page.constructor)
    const ofItsType = params.find((param) => {
      const Class = schema && core.things.classNamed(schema.typeOf(propertyFor(param)))
      return Class && thing instanceof Class
    })
    return ofItsType ?? params[0]
  }

  /** The views of its dialogs and sidebars, made the first time each opens, by name. */
  private overlayViews = new Map<string, object>()
}

////////////////
// ## Types and helpers
////////////////

/** One page as `<ui-site-nav pages>` takes it (Spell UI's `SiteNavPage`:  the core never imports Spell UI). */
type SiteNavPage = {
  title: string
  href?: string
  id: string
  icon?: string
  tab?: string
  tags?: string[]
  live?: string
  band?: "group"
  open?: boolean
  pages?: SiteNavPage[]
}

/** A row of its navigation, before it's drawn:  a page, or a link out of the site. */
type NavEntry = SitePageEntry | SiteLinkEntry

/** The store a site keeps what each person chose in:  `spell-sites:<Site>.<Layout>.drawer` ... */
const SITES_PREFS = "spell-sites"

/** The built-in frame's key in it:  a site with no main layout. */
const BUILT_IN_KEY = "frame"

/** The layout name of the site's built-in frame, for a site with no main layout:  the navigation and the page. */
const BUILT_IN_FRAME = ""

/** The layout name of a page drawn alone, whose line says `, no layout`. */
const JUST_THE_PAGE = "-"

/** `<ui-page-layout drawer>`'s word for a drawer that shows only its icons, and `ui-toggle`'s. */
const COMPACT = "compact"

/** The regions of `<ui-page-layout>` that close, each an attribute of it, and `ui-toggle`'s `region`. */
const DRAWER = "drawer"
const LEFT = "left"
const RIGHT = "right"
const LAYOUT_REGIONS = [DRAWER, LEFT, RIGHT] as const
/** A region of `<ui-page-layout>` that closes. */
export type LayoutRegion = (typeof LAYOUT_REGIONS)[number]

/** `ui-toggle`'s words for a region all there:  nothing to remember. */
const ALL_THERE = ["full", "shown"]

/** Where a drawer left compact was remembered before the other states (`regionState()`). */
const OLD_COMPACT_KEY = "compact"

/** What `<ui-page-layout>` sends when its drawer switches between its icons only and all of it. */
const TOGGLE = "ui-toggle"

/** What a dialog (`<ui-modal>`) or sidebar (`<ui-flyout>`) sends once it has closed:  by its x, Escape or a button. */
const CLOSED = "ui-closed"

/** What `<ui-site-nav>` sends when a page is picked:  cancelled, the site shows it itself. */
const NAVIGATING = "ui-navigating"

/** The site navigation's tag:  the one SiteBase draws, or a layout's own drawer does (`fillNavsIn()`). */
const SITE_NAV = "ui-site-nav"

/** A page layout's slot drawings, each a method of the layout, or of a page that draws that slot itself. */
type LayoutSlot = "drawDrawer" | "drawAppMenu" | "drawPageMenu" | "drawLeftSidebar" | "drawRightSidebar" | "drawFooter"

/**
 * How a site fills the box Run gives it:  its page layout the whole height of that box, the layouts not shown hidden.
 * - The regions themselves are `<ui-page-layout>`'s:  a slot's wrapper is only a way into it.
 * - A kept page's wrapper (`KeptPages`, `display: contents`) is what `<ui-page-layout page-height="fluid">`'s
 *   `::slotted(*)` column reaches, and a wrapper with no box takes nothing from it:  the same column is given to the
 *   page inside, so a `height="fluid"` grid on it fills the window again, as before pages were kept.
 */
const SITE_CSS = `
/* the whole height of the box its element is drawn in (Run's):  that element, whatever its tag, a column */
:has(> .spell-site-frame) { display: flex; flex-direction: column; min-height: 100% }
.spell-site-frame { flex: 1 0 auto; display: flex; flex-direction: column }
.spell-site, .spell-site-alone { flex: 1 0 auto }
.spell-site[hidden], .spell-site-alone[hidden] { display: none }
.spell-site-slot, .spell-site-page { display: contents }
/* a kept page's wrapper is no box:  a fluid layout's column for its page (\`::slotted(*)\`) reaches the page,
   from nothing as there, or on a phone from what's in it (\`--_ui-fluid-basis\`, Spell UI's \`UIPageLayout.css\`) */
:state(page-fluid) > .spell-site-page > * {
  flex: 1 1 var(--_ui-fluid-basis, 0); min-block-size: 0; display: flex; flex-direction: column
}
/* a page whose whole drawing waits:  its spinner in the middle of the page's room (core's \`pageWaitingLoader()\`) */
.spell-page-waiting { display: flex; align-items: center; justify-content: center; min-height: 50vh; height: 100% }
`

/****************
 * ### `KeptPages`
 * The last pages a layout drew, kept drawn while another is shown (epic `solid-2-final` P13, TLDR 47):
 * so Back to one of them shows it at once, as it was left, scrolled lists, typing and folds and all.
 * - Kept by the ADDRESS it was shown at:  one page at two addresses (`/racks/d16`, `/racks/b16`) is two drawings,
 *   so what its views chose at one (a rack picked in a list, a search typed) never shows at the other.
 *   - The program makes ONE thing of each page class, its parameters set for each address:  kept by the page alone,
 *     the drawing made at the first address came back at the next, its views' own choices with it.
 *   - The page itself is part of the key:  a run's new page at the same address (a live edit) is drawn afresh.
 * - The last `KEPT_PAGES`, newest first (`MostRecent`):  an older one is let go, its drawing disposed, and with it
 *   every read it held (a place's read is left as its draw goes), so memory stays flat however many pages are seen.
 * - A page not shown is out of the page's elements altogether, not hidden:  a table of contents, a search or a
 *   `#section` finds only the page shown.  Its elements live on across the move (a Spell UI element is kept until
 *   it's disposed), and come back as they were.
 * - Each drawing is a root of its own, owned by the layout's drawing:  the layout drawn again, or the site, lets every
 *   one go with it.
 ****************/
class KeptPages {
  /** what owns each page's root:  the layout's drawing */
  private readonly owner: Owner | null
  /** each page drawn, by the address it was shown at:  the page, its element and what lets it go */
  private readonly drawings = new Map<string, { page: Page; element: unknown; dispose: () => void }>()
  /** the addresses drawn, newest first:  the oldest let go */
  private readonly recent = new MostRecent<string>(KEPT_PAGES, { onDropped: (address) => this.letGo(address) })

  constructor(owner: Owner | null) {
    this.owner = owner
  }

  /**
   * `page`'s drawing at `address`:  the one kept, else drawn now, in a root of its own.
   * - One kept at `address` for another page (a new run's) is let go, and this one drawn.
   * - SIDE EFFECT:  it's the newest now;  the page that pushes out is let go.
   */
  drawingOf(page: Page, address: string): unknown {
    let drawn = this.drawings.get(address)
    if (drawn && drawn.page !== page) {
      this.letGo(address)
      drawn = undefined
    }
    if (!drawn) {
      const make = () =>
        createRoot((dispose) => ({
          page,
          element: untrack(() => made(h("div", { class: "spell-site-page" }, () => core.drawThing(page)))),
          dispose
        }))
      drawn = this.owner ? runWithOwner(this.owner, make) : make()
      this.drawings.set(address, drawn)
    }
    this.recent.use(address)
    return drawn.element
  }

  /**
   * Keep the drawing at address `from` as the one at `to`:  the same page, its text parameters changed, shown again
   * as it is (`SiteBase.sameDrawing()`).  One kept at `to` already is let go.
   */
  move(from: string, to: string): void {
    const drawn = this.drawings.get(from)
    if (!drawn || from === to) return
    this.letGo(to)
    this.recent.forget(to)
    this.recent.forget(from)
    this.drawings.delete(from)
    this.drawings.set(to, drawn)
    this.recent.use(to)
  }

  /** Let the drawing at `address` go:  its root disposed, every read it held left. */
  private letGo(address: string): void {
    this.drawings.get(address)?.dispose()
    this.drawings.delete(address)
  }
}

/**
 * What owns the head a page's shown with (`followHead()`):  never disposed, as a page may be shown from anywhere,
 * even an effect's apply, where a new root with no owner is refused.
 */
const HEAD_OWNER = createRoot(() => getOwner())

/** How many of the last pages a layout keeps drawn:  Back to any of them is instant. */
const KEPT_PAGES = 3

/** What goes between the pieces of a page's tab title, unless its site says (`its page titles show ... with separator`). */
const TITLE_SEPARATOR = " · "

/** What a head says (`SiteHead`), each a text. */
const HEAD_KEYS = ["title", "description", "picture"] as const

/**
 * What `thing`, a site or a page, says of its head in Spell:  `its page title is ...` compiles to its `pageTitle`
 * getter (epic `solid-2-final` Q37);  each it doesn't say, left out.
 */
function spokenHeadOf(thing: object): SiteHead {
  const spoken = thing as { pageTitle?: unknown; pageSummary?: unknown; pagePicture?: unknown }
  const head: SiteHead = {}
  const title = textOf(spoken.pageTitle)
  const description = textOf(spoken.pageSummary)
  const picture = textOf(spoken.pagePicture)
  if (title) head.title = title
  if (description) head.description = description
  if (picture) head.picture = picture
  return head
}

/** A page's `head` getter, written in code (`SiteHead`):  `undefined` for none. */
function headGetterOf(page: Page): SiteHead | undefined {
  const own = (page as unknown as { head?: unknown }).head
  return isRecord(own) ? (own as SiteHead) : undefined
}

/** `value` as a head's text:  a number's too;  `undefined` for nothing or an empty text. */
function textOf(value: unknown): string | undefined {
  if (typeof value === "number") return String(value)
  return typeof value === "string" && value ? value : undefined
}

/** Do heads `a` and `b` say the same? */
function sameHead(a: SiteHead, b: SiteHead | undefined): boolean {
  return !!b && HEAD_KEYS.every((key) => a[key] === b[key])
}

/** Is `value` a plain object, as a page's `head` is? */
function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value)
}

/** What a site shows:  a page, the not found page for an address, or the error page for a page that failed. */
/** The title the page shown says of itself, `its page title is ...` (`followHead()`):  the breadcrumbs' last crumb. */
type OwnTitle = { page: Page; title: string | undefined }

type Showing =
  /** `address`:  the one it's shown at, its parameters' values in it */
  | { kind: "page"; page: Page; entry: SitePageEntry; address: string }
  | { kind: "missing"; address: string }
  | { kind: "waiting"; entry: SitePageEntry }
  /** a page whose address's parameters are still being read:  its layout, and a spinner where it goes */
  | { kind: "loading"; page: Page; entry: SitePageEntry }
  | { kind: "failed"; name: string; error: unknown }

/** Is `showing` a page, shown or with its parameters still being read:  its layout and its place in the site are its own. */
function isAPage(showing: Showing | undefined): showing is Extract<Showing, { kind: "page" | "loading" }> {
  return showing?.kind === "page" || showing?.kind === "loading"
}

/** The dialog or sidebar open over the page, and the view it draws, if it has one. */
/** The dialog or sidebar open:  `hash`, what the address names it by, `confirm-order/1042` (`hashOf()`). */
type OpenOverlay = { kind: "dialog" | "sidebar"; entry: SiteOverlayEntry; view?: object; hash: string }

/**
 * `drawing` made now, if it's `h()`'s thunk:  a live part of the site's drawing that changes to nothing takes its
 * element with it.  Handed back as a thunk, the element stayed on the page when the dialog closed.
 */
function made(drawing: unknown): unknown {
  return isElementThunk(drawing) ? drawing() : drawing
}

/**
 * A themed site's own text and page:  its theme's font, colour and background, read from the tokens it wears.
 * - Inherited text was worked out on the page around it, in the page's theme:  so it's said again here.
 */
const THEMED_FRAME =
  "font-family: var(--ui-font-family);  font-size: var(--ui-font-size);  color: var(--ui-text-color);  " +
  "background-color: var(--ui-background)"

/** Each site class's pages as routes, made once. */
const ROUTES = new WeakMap<Function, AddressRoutes<SitePageEntry>>()

/** A read ahead's key in `readsAhead`:  its page, property and id. */
function readKey(entry: SitePageEntry, property: string, id: string): string {
  return `${entry.page}\n${property}\n${id}`
}

/** Is `param` one of `page`'s TEXT parameters:  its property is text, not a thing (`:film`) or a number? */
function isTextParam(page: object, param: string): boolean {
  return schemaOf(page.constructor).typeOf(propertyFor(param)) === "text"
}

/** Does page `entry`'s address need values to fill:  a parameter it can't leave out, `/films/:film`? */
function needsValues(entry: SitePageEntry): boolean {
  return requiredParamsOf(entry.address).length > 0
}

/** Page `entry`'s address with every parameter that may be left out left out:  `/settings/:section?` => `/settings`. */
function plainAddressOf(entry: SitePageEntry): string {
  return needsValues(entry) ? entry.address : filledPattern(entry.address)
}

/** The property a parameter fills:  `film` => `film`, `person id` / `person_id` => `personId`. */
function propertyFor(param: string): string {
  return param.replace(/[\s_-]+(\p{L})/gu, (_whole, letter: string) => letter.toUpperCase())
}

/**
 * What goes in an address for `value`:  a thing's id, from the place it's kept in when it's saved;
 * anything else as it is.
 * - An id that's a web address, as a web server's often are (`https://swapi.py4e.com/api/films/1/`):
 *   its last part, `1`, so the site's address reads `/films/1`;  `valueFor()` finds the thing again by it.
 */
function idInAddressOf(value: unknown): string | number | undefined {
  if (typeof value === "string" || typeof value === "number") return value
  if (value === undefined || value === null || typeof value === "function") return undefined
  if (typeof value !== "object") return String(value as boolean | bigint | symbol)
  const id = core.savedIdOf(value) ?? (value as { id?: unknown }).id
  if (typeof id !== "string") return typeof id === "number" ? id : undefined
  return WEB_ADDRESS.test(id) ? lastPartOf(id) : id
}

/**
 * What the address keeps of `value`, a thing kept nowhere (no place, so its id is made up each run) that holds a thing
 * kept in a place:  that thing's type, in words with dashes, and its id, `job/1042` (epic `data-explorer` J30).
 * - So a side bar opened for `a new open record with record = row, collection = the collection` opens again from a
 *   copied address, or a reload:  `heldFromAddress()`.
 * - The first of its declared properties holding such a thing;  `undefined` for a thing kept in a place, or one
 *   holding none.
 */
function heldInAddressOf(value: unknown): { type: string; id: string | number } | undefined {
  if (!(value instanceof Thing) || (value.constructor as { savedIn?: unknown }).savedIn) return undefined
  for (const name of declaredOf(value.constructor)) {
    const held = (value as unknown as Record<string, unknown>)[name]
    if (!(held instanceof Thing) || !(held.constructor as { savedIn?: unknown }).savedIn) continue
    const id = idInAddressOf(held)
    if (id === undefined || id === "") continue
    return { type: typeInAddressOf(held.constructor.name), id }
  }
  return undefined
}

/**
 * The thing kept nowhere that `parts` name, the hash's parts after its name, `["job", "1042"]` (`heldInAddressOf()`),
 * made again for `view`'s `property`:  a new one of that property's type, each of its properties that can hold the
 * thing read from its place by that id holding it, and each that holds a collection the collection it's read from.
 * - `undefined`:  the property's type is kept in a place (its things are named by their own id), or `parts` name no
 *   type of the program's, or nothing has that id.
 */
async function heldFromAddress(view: object, property: string, parts: readonly string[]): Promise<object | undefined> {
  if (parts.length < 2) return undefined
  // its class, and the record's, are known once the program has run:  an address opened fresh asks before then (I22)
  const Holder = (await classKnownAs(schemaOf(view.constructor).typeOf(property))) as (new () => object) | undefined
  if (!Holder || (Holder as { savedIn?: unknown }).savedIn) return undefined
  const Held = (await classKnownAs(classInAddress(safelyDecoded(parts[0]!)))) as
    | (Function & { savedIn?: { place?: string } })
    | undefined
  if (!Held?.savedIn) return undefined
  const id = safelyDecoded(parts.slice(1).join("/"))
  const held = (await thingWithId(Held, id)) as object | undefined
  if (!held) return undefined
  const collections = Held.savedIn.place ? await core.collectionsIn(Held.savedIn.place).catch(() => []) : []
  const collection = collections.find((each) => {
    try {
      return core.collectionType(each) === Held
    } catch {
      return false
    }
  })
  const made = new Holder()
  const schema = schemaOf(Holder)
  for (const name of declaredOf(Holder)) {
    const type = schema.typeOf(name)
    const Class = type === THING_TYPE ? Thing : core.things.classNamed(type)
    if (type === COLLECTION_TYPE) (made as Record<string, unknown>)[name] = collection
    else if (Class && held instanceof Class) (made as Record<string, unknown>)[name] = held
  }
  return made
}

/** Every property `Class` declares, its superclasses' first. */
function declaredOf(Class: Function): string[] {
  const declared: string[] = []
  for (let each: ReturnType<typeof schemaOf> | undefined = schemaOf(Class); each; each = each.parent)
    declared.unshift(...each.declared.keys())
  return declared
}

/** A class's name as an address says it:  `WikiPage` => `wiki-page`. */
function typeInAddressOf(className: string): string {
  return className.replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, "$1-$2").toLowerCase()
}

/** The class an address's `wiki-page` names:  `WikiPage`. */
function classInAddress(words: string): string {
  return words
    .split("-")
    .filter(Boolean)
    .map((word) => word[0]!.toUpperCase() + word.slice(1))
    .join("")
}

/** The type a property holding one of a place's collections is declared with:  `its "collection" is a collection`. */
const COLLECTION_TYPE = "collection"

/** The type a property holding any thing is declared with:  `its "record" is a thing`. */
const THING_TYPE = "Thing"

/** An id that's a web address:  `https://...`. */
const WEB_ADDRESS = /^[a-z][a-z0-9+.-]*:\/\//i

/** The last part of web address `id`'s path:  `https://swapi.py4e.com/api/films/1/` => `1`. */
function lastPartOf(id: string): string {
  return new URL(id).pathname.split("/").filter(Boolean).at(-1) ?? id
}

/** Is `id` the thing an address's `part` names:  the same, or a web address whose last part it is? */
function isNamedBy(id: unknown, part: string): boolean {
  if (typeof id !== "string") return false
  return id === part || (WEB_ADDRESS.test(id) && lastPartOf(id) === part)
}

/**
 * The value page `page`'s property `property` takes from `id`, an address's part, by the property's type:
 * - a type of the program's own:  its thing with that id among the program's things, else read from the place it's
 *   saved in;  an id that's a web address matches by its last part (`idInAddressOf()`)
 * - a number:  the number;  anything else:  the text as it is
 * - throws when the type's place says no
 */
async function valueFor(page: object, property: string, id: string): Promise<unknown> {
  const type = schemaOf(page.constructor).typeOf(property)
  if (type === "number") return Number(id)
  const Class = (await classKnownAs(type)) as (Function & { savedIn?: unknown }) | undefined
  if (!Class) return id
  return thingWithId(Class, id)
}

/**
 * The program's class named `type`, waited for (`CLASS_WAIT`) when it isn't known yet:  `undefined` for none.
 * - A class's name is capitalised (`Film`), a built-in type's isn't (`text`):  only a class is waited for.
 * - A type another project declares is known once the runner hands over that project's classes, which it does just
 *   after the program first runs:  a site opened at a film's address asks for the film before then (epic `mockup` P8),
 *   and one opened with a side bar's hash for its thing (epic `data-explorer` I22).
 */
async function classKnownAs(type: string): Promise<Function | undefined> {
  const known = core.things.classNamed(type)
  if (known || !/^[A-Z]/.test(type)) return known
  return waitUntil(() => core.things.classNamed(type), { timeout: CLASS_WAIT })
}

/**
 * `Class`'s thing with id `id`:  among the program's things, else read from the place it's saved in;  an id that's a
 * web address matches by its last part (`idInAddressOf()`).
 * - throws when the type's place says no
 */
async function thingWithId(Class: Function & { savedIn?: unknown }, id: string): Promise<unknown> {
  const known = core.things
    .all()
    .find((thing) => thing instanceof Class && isNamedBy(core.savedIdOf(thing) ?? (thing as { id?: unknown }).id, id))
  if (known || !Class.savedIn) return known
  const byId = await core.savedThingWithId(Class as new () => unknown, id).catch(() => undefined)
  if (byId) return byId
  // an id that's only the last part of a web address:  every one of them read, to find it among them
  const { items } = await core.savedThings(Class as new () => unknown)
  return items.find((thing) => isNamedBy(core.savedIdOf(thing) ?? (thing as { id?: unknown }).id, id))
}

/** How long a dialog or sidebar opened as a page's address is due waits for it to be written, in ms (`openOverlay()`). */
const PART_WAIT = 100

/** How long a parameter's lookup waits for its type's class to be known, in seconds:  see `valueFor()`. */
const CLASS_WAIT = 5

/**
 * The hash a dialog or sidebar is kept in the address by:  its name without its last word, lower case with dashes,
 * then the id of its thing, if any (`idInAddressOf()`), encoded:
 * `confirm order dialog`, `1042` => `confirm-order/1042`;  `settings dialog` => `settings`.
 */
export function hashOf(name: string, id?: string | number): string {
  const words = name.trim().split(/\s+/)
  const named = (words.length > 1 ? words.slice(0, -1) : words).join("-").toLowerCase()
  return id === undefined || id === "" ? named : `${named}/${encodeURIComponent(String(id))}`
}

/** `text` decoded:  as it is when it won't decode. */
function safelyDecoded(text: string): string {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

/** The first property `View` declares whose type is a thing's (a class's, `Film`):  `undefined` for none. */
function firstThingPropertyOf(View: Function): string | undefined {
  const schema = schemaOf(View)
  const declared: string[] = []
  for (let each: typeof schema | undefined = schema; each; each = each.parent) declared.unshift(...each.declared.keys())
  return declared.find((name) => /^[A-Z]/.test(schema.typeOf(name)))
}

/** The first property `View` declares of `thing`'s type, for a dialog or sidebar opened with a thing. */
function firstPropertyOf(View: Function, thing: unknown): string | undefined {
  const schema = schemaOf(View)
  // every prop it declares, its superclasses' first:  not only those made with it (a sidebar's `person` has no value)
  const declared: string[] = []
  for (let each: typeof schema | undefined = schema; each; each = each.parent) declared.unshift(...each.declared.keys())
  return declared.find((name) => {
    const Class = core.things.classNamed(schema.typeOf(name))
    return Class && thing instanceof Class
  })
}

export type { SiteHost }
