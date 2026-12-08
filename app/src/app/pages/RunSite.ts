import { SP } from "spell/parser/spell"
import type { SiteHost, SiteParts, TabIcon } from "spell/parser/core/core.types"
import { pathOfAddress } from "spell/util/addressPattern"
import { editor, type RunningSitePage } from "spell/app/app/editor"
import { SiteThemes } from "spell/app/app/runner/SiteThemes"
import { RunSiteHost } from "spell/app/app/run/RunSiteHost"
import type { TabIcons } from "spell/app/app/run/TabIcons"
import { navigate } from "./navigation"
import { SiteWrites } from "./SiteWrites"

/****************
 * ### `RunSite`
 * Where a running SITE's address lives in the editor's Run (epic `mockup` P2):  the editor's own URL.
 * - Every page the site routes is named by its ADDRESS, the part after the project, never by its file (`urlFor()`):
 *   `/run/@spell/examples/StarWarsSite/films/4` shows the site's `/films/4`;  `/run/owen@spell/dashboard/hardware/systems`
 *   its `/hardware/systems`, whichever file declares it;  `/run/owen@spell/dashboard`, its `/`
 *   (`SP.SpellUrls.withoutPage()`).
 *   - A page file's URL, `/run/owen@spell/dashboard/home.spell` (typed, linked, or a Run started before the site ran),
 *     still shows its page:  the URL then turns to the page's address, in place (`followUrl()`;  it was the other way
 *     round, epic `mockup` I15).
 *   - A file holding no page the site routes (the site file) leaves the page shown as it is, and the URL turns to it.
 * - A page going to another changes the URL (`go()`), so the browser's back and forward work;
 *   the route hears every change of the URL, and tells the site (`heard()`, from `followRoute()`).
 * - The dialog or sidebar open is in the URL's hash, as on Preview's page (`RunSiteHost.pushPart()`):  a URL with it,
 *   and Back and Forward to one, open it (`openHash()`).
 * - The running app's icon on the browser tab, while it runs, the editor's hat again when it stops (`showIcon()`,
 *   epic `editor` P50):  a site's or any app's, as every run's host is this one.
 * - While designing, a site's not found page offers to make the page:
 *   `createPage()`, one step of the editor's history.
 * - The core's `SiteHost`, handed to each run (`editor.executeCompiledApp()`):  no Solid, as `editor.ts` uses it.
 * - ONE for the page, `runSite`.
 ****************/
export class RunSite implements SiteHost {
  /** The site's address the URL names now:  `/` for none. */
  private here = "/"

  /** A file the URL named before any site of its project ran:  its page's address is looked up when one does. */
  private hereFile?: string

  /** What the running site does when the URL changes by itself:  the last run's, replaced by each run. */
  private showAddress?: (address: string) => void

  /**
   * The address to show now, from the site's root:  `/films/4`.
   * - A site starting asks it:  a file the URL named is looked up now, and the URL names the page its own way
   *   (`followUrl()`).
   */
  address(site?: SiteParts): string {
    if (site) this.site = site
    if (this.hereFile && editor.isRunningSite) {
      this.here = this.addressOfFile(this.hereFile) ?? this.here
      this.hereFile = undefined
    }
    this.followUrl()
    return this.here
  }

  /**
   * Go to `address`, as a page of the site does:  the URL follows, a step the back button takes back.
   * - Its `?...` part too (epic `data-explorer` P4);  `replace`:  no step, the URL replaced (a search typed).
   * - Its `#...` part, the dialog or sidebar open (epic `data-explorer` I20), goes in the URL, not in `here`:  the
   *   route hears the address without it.
   */
  go(address: string, { replace = false }: { keepScroll?: boolean; replace?: boolean } = {}): void {
    if (address === this.here) return
    this.here = address.replace(/#.*$/s, "")
    this.hereFile = undefined
    const url = this.urlFor(address)
    if (url) navigate(url, { replace })
  }

  /**
   * Its links' base (`SiteHost.linkBase`):  the project's Run URL, `/run/<project>`, so a link's `href` is the editor's
   * real address of that page (`urlFor()`'s rule) and a new tab, a middle-click or a copied link opens it there;
   * before, the bare `/hardware/systems` went to Spell's home page (epic `spell-main` I9).
   * - `undefined` with no project.
   */
  get linkBase(): string | undefined {
    const { project } = editor
    return project ? RunSite.runUrlFor(project.path, "/") : undefined
  }

  /**
   * The editor's Run URL of the running site's `address`:  the project's, then the address, never a file's.
   * - `/` => `/run/owen@spell/dashboard`;  `/hardware/systems` => `/run/owen@spell/dashboard/hardware/systems`.
   * - Its `?...` part kept:  `/data?order=-created-at` => `/run/<project>/data?order=-created-at`.
   * - `undefined` with no project.
   */
  urlFor(address: string): string | undefined {
    const { project } = editor
    if (!project) return undefined
    const path = pathOfAddress(address)
    return `${RunSite.runUrlFor(project.path, path)}${address.slice(path.length)}`
  }

  /**
   * The running site's address of the page file `path` holds:  the first page it declares, with no value to fill.
   * - `undefined` for a file holding none, e.g. the site file, or when no site of the project runs.
   * - Preview's rule (`RunSiteHost.addressOfFilesPage()`), the file's pages known from the editor's project.
   */
  addressOfFile(path: string): string | undefined {
    const file = editor.project?.getFile(path)
    if (!file) return undefined
    return RunSiteHost.addressOfFilesPage(editor.sitePages(), (each) => RunSite.fileHolding(each) === file)
  }

  /**
   * The file of `project` (default:  the editor's) declaring the site's `page`, other than the site file:
   * - a page alone in its file (`"Home" is a page`), by its class
   * - else the file declaring it by its name (`Systems is a page`, whose class is `System`)
   * - The ONE lookup of a site page's file:  a page file's Run URL (`addressOfFile()`), Run's Edit and the notebook
   *   (`editor.pageFileAt()`;  epic `mockup` I16).
   */
  static fileHolding(page: RunningSitePage, project = editor.project): SP.AnySpellFile | undefined {
    const file = project?.fileForPage(page.page) ?? SiteWrites.declaringFile(page.name, project)
    return file && file !== SiteWrites.siteFile(project) ? file : undefined
  }

  /**
   * Make the URL name the page shown the way `urlFor()` does, by its address, replacing it in the history:
   * a page file's URL (`/run/owen@spell/dashboard/home.spell` => `/run/owen@spell/dashboard`), or the site file's.
   * - Once the route is done with the URL it heard, so a change of URL isn't made inside it.
   * - Only in Run, with the project's site running.
   */
  private followUrl(): void {
    queueMicrotask(() => {
      if (editor.projectPage !== "runner" || !editor.isRunningSite || this.hereFile) return
      const url = this.urlFor(pathOfAddress(this.here))
      const { pathname, search, hash } = globalThis.location
      if (!url || url === pathname || url === safelyDecoded(pathname)) return
      navigate(`${url}${search}${hash}`, { replace: true })
    })
  }

  /**
   * Page class `className` is about to show:  compile it in, the first time (epic `notebook` P10, Q11).
   * - `false` in Edit with a page open:  the open page shows, not the site's.
   */
  pageNeeded(className: string): Promise<boolean> | boolean | undefined {
    return editor.pageNeeded(className)
  }

  /**
   * Scroll to section `id` of the page being shown, once it's drawn:  as Preview's page and `<spell-viewer>` land
   * (`RunSiteHost.landOnSection()`), looked for in the site's frame, and the editor's pane around it scrolled.
   * - NEVER throws:  a section that never comes is left alone.
   */
  landOn = (id: string): void => RunSiteHost.landOnSection(document.querySelector(SITE_FRAME) ?? document, id)

  /**
   * Call `showAddress` whenever the URL changes by itself:  each run hands over its site's.
   * - And open the dialog or sidebar its hash names, now and on Back and Forward (`openHash()`).
   * - Back and Forward to the same page with another `?...` part (a sort clicked):  the route's address is the same,
   *   so it's heard here (`hearSearch()`).
   */
  listen(showAddress: (address: string) => void): void {
    this.showAddress = showAddress
    if (!this.hearsHash)
      globalThis.addEventListener?.("popstate", () => {
        this.hearSearch()
        this.openHash()
      })
    this.hearsHash = true
    this.openHash()
  }

  /** The URL's `?...` part, after Back or Forward:  the page shown takes it, in Run (epic `data-explorer` P4). */
  private hearSearch(): void {
    const search = globalThis.location?.search
    if (editor.projectPage !== "runner" || search === undefined) return
    const path = pathOfAddress(this.here)
    if (`${path}${search}` !== this.here) this.heard(`${path}${search}`)
  }

  /** The running site, once it asked for its address:  what opens the dialog or sidebar a hash names. */
  private site?: SiteParts

  /** Whether the window's Back and Forward are listened to, for the hash:  once for the page. */
  private hearsHash = false

  /** A dialog or sidebar opened:  its hash in the URL, a step in the history (`RunSiteHost.pushPart()`). */
  partOpened(hash: string): void {
    RunSiteHost.pushPart(hash)
  }

  /** The dialog or sidebar open closed:  its hash out of the URL (`RunSiteHost.dropPart()`). */
  partClosed(): void {
    RunSiteHost.dropPart()
  }

  /** Open the dialog or sidebar the URL's hash names, in Run;  with none, the one open closes. */
  private openHash(): void {
    const hash = globalThis.location?.hash
    if (editor.projectPage !== "runner" || hash === undefined) return
    void this.site?.showPart?.(hash.slice(1))
  }

  /**
   * The URL now names `address` (back, forward, typed in):  the running site shows it.
   * - `file`:  the file the URL names instead, `/run/owen@spell/dashboard/home.spell`:  the address of the page it
   *   holds;  a file holding none (the site file) leaves the page shown as it is.
   *   - Before the project's site runs, it's looked up when the site asks (`address()`).
   * - The same address as now shows nothing new:  it's the URL following the site's own `go()`.
   */
  heard(address: string, file?: string): void {
    // a file of a project whose site isn't running yet, e.g. one just picked
    if (file && !(editor.isRunningSite && editor.project?.getFile(file))) {
      this.hereFile = file
      this.here = "/"
      return
    }
    this.hereFile = undefined
    const next = file ? (this.addressOfFile(file) ?? this.here) : address
    this.followUrl()
    if (next === this.here) return
    this.here = next
    this.showAddress?.(next)
  }

  /**
   * Make a page at `address`, which the site has none for:  declared beside the site and listed in it, as one step
   * of the editor's history (`SiteWrites.addPage()`).
   * - The running site takes the new page as it runs (epic `mockup` J15, A), and shows it, at the same address.
   * - A run that can't take it (`editor.restartNeededBecause`, e.g. an import changed too) starts afresh instead.
   * - NEVER throws:  a project with no site file, or one whose site can't be written to, is said in a notice.
   */
  createPage = (address: string): void => {
    SiteWrites.addPage(address, undefined, () => {
      if (editor.restartNeededBecause)
        return void editor.restartApp().catch((error: unknown) => editor.showError(error))
      this.showAddress?.(this.here)
    })
  }

  /**
   * Theme `name`'s look for the running site alone (epic `mockup` P8):  its tokens as one block of declarations, worn
   * inline by the site's frame, so the editor around it keeps its own theme (`SiteThemes.tokens()`).
   * - The project's own, `<name>.theme.json5` in `projectFolder` or a project it imports, else one of Spell UI's.
   *   - The project's own are then offered in the editor's theme menu, first (I36, `EditorTheme.offerProjectThemes()`).
   * - Rejects on a theme in neither.
   */
  themeTokens = async (name: string, projectFolder?: string): Promise<string> => {
    const tokens = await SiteThemes.tokens(name, projectFolder)
    if (projectFolder) {
      const { EditorTheme } = await import("spell/app/app/solid/EditorTheme")
      void EditorTheme.offerProjectThemes(projectFolder)
    }
    return tokens
  }

  /** The running app's icon on the browser tab;  `undefined`, the editor's own (`TabIcons`). */
  showIcon = (icon: TabIcon | undefined): void => {
    // a dynamic `import()`:  `TabIcons` draws with Spell UI's icons, and `editor.ts` stays free of Spell UI
    import("spell/app/app/run/TabIcons").then(
      ({ TabIcons }) => (this.tabIcons ??= new TabIcons(document)).show(icon),
      (error: unknown) => console.warn("RunSite:  can't show the app's icon on the tab", error)
    )
  }

  /** What shows the running app's icon on the tab:  made the first time one asks. */
  private tabIcons?: TabIcons

  /** The editor's Run URL of a site's `address`, in project `projectPath`:  `/run/<project>/films/4`. */
  static runUrlFor(projectPath: string, address: string): string {
    const base = new SP.SpellLocation(projectPath).runnerUrl
    return address === "/" ? base : `${base}${address}`
  }

  /**
   * The site's address a Run URL names:  the part after its project, `/run/@spell/examples/StarWarsSite/films/4` =>
   * `/films/4`;  a project's or a file's address names none, `/`.
   * - `tail`:  the route's address, decoded by the router, which says where the project ends.
   * - `pathname`:  the URL as it is, still encoded:  the site's address is taken from it, so an id with a `/` in it
   *   (`https://swapi.py4e.com/api/films/1/`, encoded in its one part) stays one part.
   * - NEVER throws:  an address no group holds names none.
   */
  static siteAddressIn(tail: string, pathname: string): string {
    try {
      if (SP.SpellUrls.withoutPage(tail, { run: true }) === tail) return "/"
      const { projectId, rest } = SP.SpellUrls.split(tail)
      const project = new SP.SpellLocation(projectId).runnerUrl
      // the URL as it is, when it's the route's:  the router may tell of a route before the URL shows it
      const isTheRoute = pathname.startsWith(project) && safelyDecoded(pathname) === `/run/${tail}`
      const raw = isTheRoute ? pathname.slice(project.length) : `/${SP.SpellUrls.encodeAddress(rest)}`
      return raw.length > 1 ? raw : "/"
    } catch {
      return "/"
    }
  }
}

/** Where the running site draws, in the editor's page:  a link's section is looked for there. */
const SITE_FRAME = ".spell-site-frame"

/** `path` decoded:  as it is when it won't decode. */
function safelyDecoded(path: string): string {
  try {
    return decodeURIComponent(path)
  } catch {
    return path
  }
}

/** The one `RunSite` for the page. */
export const runSite = new RunSite()
