/**
 * Types of the page server:  route modules and what they get, its settings, component sets and engine routes.
 * - MUST stay runtime-light:  constants, `import type`, and re-exports of `settings.ts` (node built-ins and `json5`).
 * - Plain `node` loads this file by path (spell-epic's tools):  so its re-exports name `./settings.ts` in full.
 */
import type { SRV, ServedFile, ServerInfo } from "spell/server"
import type { SiteTab } from "spell/server/site/site.types"

/**
 * A ROUTE MODULE:  a file that adds routes to the page server, e.g. goals' buttons, the app's `/api`.
 * - listed in its repo's part of the settings, `"pageServer": { "routes": ["src/tools/detailsRoutes.ts"] }` in its
 *   `package.json`, from its repo's folder (`pageServerSettings()`)
 * - its DEFAULT export is this;  `setup()` runs once, before the server listens
 */
export type RouteModule = {
  /** for logs, e.g. `goals` */
  name: string
  setup: (context: RouteContext) => void | Promise<void>
}

/**
 * What a route module gets.
 * - `router`:  add routes here;  they run BEFORE static files
 * - `guard`:  `guard.writeCheck` on every route that changes something
 * - `live`:  `live.watch(dir)` to reload pages when files under `dir` change
 * - `web`:  the whole server, e.g. `web.files.html.push()` for an html hook
 * - `info`:  pid, port, root, branch ...
 * - `serveWorktrees`:  serve the worktrees in each of folders `dirs` at `/worktrees/<w>/`, the first that has `<w>`
 *   serving it (`PageServer.serveWorktrees()`)
 * - `serveContent`:  serve the epic folder `dir` at `/`, after the checkout's own files,
 *   and under every worktree's address;  live-reload it;  write the `writable` folders in it
 *   (`PageServer.serveContent()`, epic `epic-eject` P12)
 *   - so `/epics/...`, `/guides/...` ... need no link at the checkout's root
 *   - epics' running-epics route module calls it, with the repo's `.epic/config.json5`'s `contentFolder`
 *   - optional:  a server serving the epic folder by itself has none (spell-epic's `EpicServer`),
 *     so call it as `serveContent?.(dir)`
 * - `addPageConfig`:  more fields for every page's `window.SPELL_SERVER` (`PageServer.addPageConfig()`)
 * - `drawings`:  `drawings.add(drawer)` to draw a kind of item ahead, on the server (`SRV.Drawings`):
 *   Spell UI's route module adds Mermaid's and highlight.js's, the app's adds Spell's
 *   - optional:  a server that draws nothing ahead has none (spell-epic's `EpicServer`), so call it `drawings?.add()`
 * - `onListening`:  run `start` once the server listens -- `info.port` is set by then
 *   - e.g. to start a child process that needs the page server's port (`setup()` runs BEFORE it listens)
 * - `onStop`:  run `stop` when the server stops, e.g. to end a child process
 * - `addServerReport`:  one more row in `spell server start all`'s table, for a server the module runs
 *   - optional:  a server with no such table has none (spell-epic's `EpicServer`), so call it `addServerReport?.(...)`
 */
export type RouteContext = {
  root: string
  router: SRV.Router
  guard: SRV.Guard
  live: SRV.LiveReload
  web: SRV.WebServer
  info: ServerInfo
  serveWorktrees: (...dirs: string[]) => void
  serveContent?: (dir: string) => void
  addPageConfig: (add: PageConfig) => void
  drawings?: SRV.Drawings
  onListening: (start: () => unknown) => void
  onStop: (stop: () => unknown) => void
  addServerReport?: (report: ServerReport) => void
}

/**
 * A server a route module runs, as a row of `spell server start all`'s table.
 * - Comes from the module, so the kit names none of them.
 */
export type ReportedServer = {
  /** What people call it. */
  name: string
  /** Where it's reached, or `-`. */
  url: string
  /** What it's for. */
  what: string
  /** `running`, which the table shows as `started` for a page server started just now;  else why not. */
  state: string
}

/** Asked when `spell server start all` draws its table;  `undefined` for no row.  May wait for its server. */
export type ServerReport = () => ReportedServer | undefined | Promise<ReportedServer | undefined>

/** More fields for a page's `window.SPELL_SERVER`, as it's served (`PageServer.addPageConfig()`). */
export type PageConfig = (served: ServedFile) => Record<string, unknown>

/**
 * The page server's settings:  the `"pageServer"` field of a repo's `package.json`, ITS part;
 * or every installed repo's parts merged, as the server reads them (`pageServerSettings()`, epic `repo-split` P16).
 * - in a part, every path is relative to its repo's folder;  merged, relative to the checkout served
 */
export type PageServerSettings = {
  /** route modules, loaded in order */
  routes?: string[]
  /**
   * folders to live-reload (default, when no part names any:  the epic repo areas, `DEFAULT_WATCH`)
   * - one the checkout doesn't have is skipped
   * - the epic repo folders (`epics`, `guides` ...):  the epic folder's, which the server watches whole once
   *   a route module serves it (`PageServer.serveContent()`);  named for a checkout that still links them in
   */
  watch?: string[]
  /**
   * folders whose files and folders `/api/files` may change (`SRV.FileOperations`),
   * and `/api/pages` may write (`PageEditor`);  none by default
   * - the epic repo folders:  each turn's commit of the epic repo makes a mistake undoable
   * - relative to the epic folder once a route module serves one (`PageServer.serveContent()`), else to the root
   *   (a checkout that still links them in:  links into another repo, and still "inside":
   *   paths are resolved, never followed, `SRV.fileInside()`)
   */
  writable?: string[]
  /**
   * URL prefixes answered "not found", though the epic folder still holds them (`PageServer`);
   * none by default
   * - for what moved OUT of the epic repo, which the epic repo keeps for older checkouts:
   *   e.g. `/ui`, Spell UI's old docs, now `/components/ui/` (epic `people-and-orgs`, Q30:  no redirects)
   * - once no checkout needs the folder, it leaves the epic repo, and its entry here
   */
  gone?: string[]
  /**
   * URLs of files every page may load from a CDN, each with the URL this server serves the same file at:
   * every page it serves loads the local copy, so pages load offline (`PageServer.withLocalCopies()`);
   * none by default
   * - e.g. highlight.js from cdnjs, which older pages carry as a plain, blocking `<script>`:
   *   a hanging network (plane wifi asking to pay first) held up the page's own scripts behind it (epic `airplane` P1)
   */
  localCopies?: Record<string, string>
  /**
   * the bundles' folders:  built on demand, never committed (git-ignored);  none by default
   * - the page server builds the stale ones when it starts (`BundleBuild`),
   *   and a request for a file in one waits while that runs
   * - THE list:  `spell/server`'s `Bundle.all()` builds the bundles whose output folders it names
   */
  bundles?: string[]
  /**
   * module scripts added to every HTML page it serves, before `</body>` (`PageServer.withPageScripts()`);
   * none by default
   * - e.g. the app's `spell-language.js`, which colours spell on the docs pages (epic `repo-split` Q23):
   *   the pages' own tooling (spell-epic) imports nothing of the app, the server's settings add it
   * - the server knows nothing of what they are:  the paths come from here
   * - one a drawer `replaces` (`SRV.Drawer`) is left off a page whose items it takes are all drawn ahead:
   *   `spell-language.js`, on a page whose spell the server drew (`SRV.Drawings.fill()`)
   */
  pageScripts?: PageScript[]
  /**
   * the COMPONENT SETS it serves, by id, in the top bar's order (`ComponentSet`, `componentSets()`):
   * each at `/components/<id>/`, its pages' folder with its site bundle laid over it at `_assets/`;  none by default
   * - e.g. spell-ui's part:  `"ui": { "name": "Spell UI", "dir": "docs", "assets": "site/_assets" }`
   *   - read for a folder other than the kit (spell-app's):  a folder beside it (`../ui/docs`) is served at
   *     `/_beside/...` (`folderUrl()`, epic `repo-split` P8)
   * - the server knows nothing of what they are:  the folders come from here (epic `repo-split` P4, Q3)
   */
  componentSets?: Record<string, ComponentSetSetting>
  /**
   * ENGINE ROUTES:  URL prefixes served from a folder of the checkout, under every worktree's address too
   * (`EngineRoute`, `engineRoutes()`);  none by default
   * - e.g. spell-epic's part:  `"/_epic/assets/": "src/tools/_assets"`:  the epic engine's assets
   * - live reload reports a change in one at its route
   */
  engineRoutes?: Record<string, string>
  /**
   * the SITE HEADER's tabs, in its order (`SiteTab`);  none by default:  no tabs
   * - handed to every page it serves, as `SPELL_SERVER.siteTabs`
   * - e.g. `{ "name": "Epic/UI", "path": "/components/epics/", "sets": ["epics"] }`:
   *   a component set's tab, lit on its pages (`litTab()`)
   * - the server knows nothing of what they are:  the header's parts come from here (epic `repo-split` I4)
   * - the epic repo's part (`CONTENT_SETTINGS`):  the tabs describe its areas and the component sets
   *   (epic `repo-split` P16)
   *   - a tab whose home is a component set's address, none of whose `sets` is served, is left out (`PageServer`):
   *     without spell-app, no App/UI tab
   */
  siteTabs?: SiteTab[]
  /**
   * the most the server's caches on disk may take (`SRV.DiskCache`, in `~/.spell/cache`), e.g. `"200MB"`, `"1GB"`;
   * default 200 MB (epic `language` Q41)
   * - past it, a write drops the entries used least recently first
   * - two caches:  the app's compile cache, what the editor's projects compiled to (`/api/compiles`);  and what's drawn
   *   ahead, each drawer's (`SRV.Drawings`)
   * - a later part's wins:  the kit's says `"200MB"`, the epic repo's `page-server.json5` may say otherwise
   */
  cacheLimit?: string | number
  /**
   * the script that puts Spell UI on a page the kit serves with no component set of its own, as such a page loads it:
   * an address under one of the `engineRoutes`, `/_epic/assets/spell-ui.js` (the docs pages' bundle, epic's part)
   * - the Spell Servers page (`ServerKeeper`) and the worktree names page (`HostRoutes`), epic `editor` P49
   * - the kit names no big folder:  the address comes from here;  none, and those pages draw plain HTML
   * - one value, a later part's winning
   */
  uiScript?: string
}

/** One of the page server's `pageScripts`:  a module script added to the pages it serves. */
export type PageScript = {
  /** the script's URL, as a page loads it, e.g. `/element/spell-language.js` */
  src: string
  /**
   * the file it is, e.g. spell-app's `app/dist-element/spell-language.js`:
   * added only while it exists, so a checkout that hasn't built it serves its pages without it (no 404)
   * - none:  always added
   */
  file?: string
  /**
   * URL paths of pages that DON'T get it, by prefix, e.g. `/components/` (the component sets' pages);
   * matched against a worktree's page without its `/worktrees/<w>` (`/worktrees/w/guides/x.html` => `/guides/x.html`)
   */
  skip?: string[]
}

/**
 * One component set, as the settings name it (`"componentSets"`, under its id).
 * - `name`:  what prose calls it, e.g. `Epic UI`
 * - `dir`:  its pages' folder, e.g. spell-ui's `docs`
 * - `assets`:  the site bundle its pages load as `_assets/`
 *   - today Spell UI's site bundle, for every set (`../ui/site/_assets` in the other repos' parts):  it holds `globalThis.SpellUI`
 *     (`SitePacks`) for the component packs a set's pages load, the epics pack, for the comments, on all of them
 *   - the other sets had a build of their own (its `sets/`), from epic `epic-workflow` P10 until epic
 *     `epic-engine` gave Spell UI's pages the packs too
 * - `sitePage`:  for a set whose pages are ONE Spell site, the page in `dir` that shows it, e.g. Spell UI's
 *   `index.html` (epic `editor` P43):  every address under the set with no file of its own and no `.` in its last
 *   part (`/components/ui/button/api`) is answered with it, and the site shows its page there
 *   (`componentSetSitePath()`);  none:  such an address is a 404, as any missing file
 */
export type ComponentSetSetting = {
  readonly name: string
  readonly dir: string
  readonly assets: string
  readonly sitePage?: string
}

/**
 * A COMPONENT SET:  one set of elements' docs pages, in Spell UI's page shape,
 * kept in its package's `docs/` folder beside the elements' code, versioned with its branch
 * (epic `people-and-orgs` P18;  before it, epic `epic-workflow` P10 / P11).
 * - what the settings say of it (`ComponentSetSetting`), and `prefix`:  the address it's served at,
 *   `/components/<id>` (and `/worktrees/<w>/components/<id>` for a worktree's)
 * - every set the same layout:  one flat folder of pages
 *   - an element's page is its tag, `ui-button.html`
 *   - `__parts/`:  the layout and footer every page shares
 *   - `__data/`:  its side column's, search's and API tables' data
 * - served through ONE overlay (`componentSetPath()`):
 *   - `<prefix>/_assets/...`:  the set's site bundle (`assets`), so its pages load `site.js` and `site.css`,
 *     and the site's shell takes `<prefix>/` as its root (the folder above its `_assets/`)
 *   - `<prefix>/...`:  the set's own folder
 * - Its pages' links are written as from their SERVED address (`/components/<id>/<page>.html`),
 *   so they hold at `/worktrees/<w>/components/<id>/` too
 * - The list:  the settings' `"componentSets"`, in the top bar's order (`componentSets()`).
 */
export type ComponentSet = ComponentSetSetting & {
  readonly prefix: string
}

/**
 * An ENGINE ROUTE:  a URL prefix served from a folder of the checkout, the same under every worktree's address
 * (`engineRoutePath()`).
 * - `route`:  the URL prefix, ending `/`, e.g. `/templates/`
 * - `folder`:  the folder it serves, as a URL path from the checkout, ending `/`
 * - The list:  the settings' `"engineRoutes"` (`engineRoutes()`).
 */
export type EngineRoute = readonly [route: string, folder: string]

/**
 * Where the component sets are served (`COMPONENTS_PREFIX`), from `settings.ts`, which plain `node` loads.
 * - `./settings.ts` with its extension:  plain `node` loads this file by path (spell-epic's tools)
 */
export { COMPONENTS_PREFIX } from "./settings.ts"

/**
 * How long a request for a bundle's file waits for the startup build, in ms (`BundleBuild`),
 * before it's answered as it stands (a 404, while the file is still missing).
 * - each build takes a few seconds (2 s for both on an M-series Mac, 2026-10-07);  a cold `tsx` and vite add some
 */
export const BUNDLE_WAIT_MS = 120_000

/**
 * The mark of a page server for a PROJECT ONLY (`spell server local --project-only` sets it;  a background server
 * and its editor inherit it):  for a headless agent that serves a project's spaces and changes no Spell code.
 * - the kit's bundles aren't built (`BundleBuild`):  the docs site's, the epics pack, spell-epic's docs bundle, which
 *   a project's pages never load;  so a new worktree's first start isn't 35s of builds competing with its first page
 *   (epic `spell-main` I17)
 * - its editor is the checkout's BUILT one, built first when missing or stale (`EditorServer`, as
 *   `SPELL_EDITOR_BUILT=1`):  one bundle, not vite's thousands of modules;  `SPELL_EDITOR_BUILT=0` keeps vite
 * - off by default:  every other page server builds and serves as before
 */
export const PROJECT_ONLY_VARIABLE = "SPELL_PROJECT_ONLY"

/** Is this a page server for a project only (`PROJECT_ONLY_VARIABLE`)? */
export const isProjectOnly = (): boolean => process.env[PROJECT_ONLY_VARIABLE] === "1"
