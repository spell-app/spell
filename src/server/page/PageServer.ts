import { existsSync, readdirSync, realpathSync, statSync, unwatchFile, watchFile, type Stats } from "node:fs"
import { dirname, join, relative, resolve, sep } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

import { escapeRegExp } from "spell/util/string"
import { SRV, type Handler, type ServedFile, type ServerInfo } from "spell/server"
import { LOADED_CODE_VARIABLE } from "spell/server/LoadedCode"
import type { SiteTab } from "spell/server/site/site.types"
import { KeeperList } from "spell/server/keeper/KeeperList"
import {
  BundleBuild,
  COMPONENTS_PREFIX,
  PageEditor,
  besideFolders,
  componentSets,
  engineRoutes,
  folderUrl,
  isBeside,
  kitRootOf,
  pageServerSettings,
  serverProcesses,
  strayPageServers,
  type ComponentSet,
  type EngineRoute,
  type PageConfig,
  type PageScript,
  type PageServerSettings,
  type RouteContext,
  type RouteModule,
  type ServerProcess,
  type ServerReport
} from "spell/server/page"

/**
 * The org repos whose worktrees main's page server at `root` reaches by name (`PageServer.namedWorktrees()`):  each
 * main checkout the server keeper keeps that isn't this kit, and each one whose spaces the editor shows.  NEVER throws
 */
function orgReposKnown(root: string): string[] {
  const kit = SRV.checkoutOf(root)?.main ?? root
  const repos = new Set<string>()
  try {
    for (const { checkout } of new KeeperList().checkouts) repos.add(SRV.checkoutOf(checkout)?.main ?? checkout)
    for (const { dir } of SRV.servedSpaces(SRV.moreSpacesInFile())) {
      const main = SRV.checkoutOf(dir)?.main
      if (main) repos.add(main)
    }
  } catch (ignored) {
    console.error("page server:  couldn't read which org repos to reach by name", ignored)
  }
  repos.delete(kit)
  return [...repos].filter((repo) => !SRV.RealPath.same(repo, kit))
}

/**
 * The spaces folder of an org repo's checkout:  the checkout itself when it holds an org's folder (`@acme/`), else its
 * `spaces/` when that does;  `undefined`:  neither (the app's `orgRepoSpaces()`, read the same way)
 */
export function orgSpacesOf(checkout: string): string | undefined {
  if (SRV.orgsIn(checkout).length) return resolve(checkout)
  const spaces = join(checkout, "spaces")
  return SRV.orgsIn(spaces).length ? resolve(spaces) : undefined
}

/** How often a page server speaking HTTPS looks at its certificate's file, ms (`watchCertificate()`). */
const CERTIFICATE_LOOK_MS = 5_000

/** The mark on every script tag the page server adds to a page (`withPageScripts()`). */
export const PAGE_SCRIPT_ATTRIBUTE = "data-spell-page-script"

/**
 * THE page server:  one per checkout (the main one, and each worktree), serving the whole repo on one port.
 * - docs, epic pages, saga pages, Spell UI's docs site and (once `app` is in) the editor, all live-reloading
 * - pages and files are plain URLs;  every CALL is under `/api/`, one prefix per package that answers it:
 *   - `/api/server` -> `ServerInfo` (which checkout, branch and port:  what the openers ask);
 *     `/api/server/live` and `/api/server/live.js`, live reload (`SRV.WebServer`)
 *   - `/api/files` -> `SRV.FileOperations`:  files and folders saved, made, moved, copied and deleted
 *   - `/api/pages` -> `PageEditor`:  a page's source, saving it, saving one section
 *   - both write only inside the settings' `"writable"` folders (the epic repo ones):
 *     the epic folder's, once it's served (`serveContent()`)
 *   - the rest come from route modules:
 *     - epics':  `/api/epics/...` and `/api/docs/...`
 *     - spaces':  `/api/projects/...` and `/api/spaces/...`
 * - `/` -> the home page (`pages/index.html`)
 * - `/<x>` -> the checkout's file `<x>`, else the epic folder's (epic `epic-eject` P12)
 *   - once a route module says where that folder is (`serveContent()`):  epics', from the repo's `.epic/config.json5`
 *   - so `/epics/...`, `/guides/...`, `/pages/...`, `/sagas/...`, `/brand/...` need no link at the checkout's root
 *   - the checkout first:  a page of the epic folder may load the checkout's files (`../packages/<x>/...`)
 *   - the same under `/worktrees/<w>/`, after the worktree's own files
 * - `/components/<set>/` -> the component sets' docs:  the settings' `"componentSets"` (`componentSets`)
 *   - each its pages' folder, with its site bundle laid over it at `_assets/` (`componentSetPath()`)
 *   - live-reloading like every page;  the same at `/worktrees/<w>/components/<set>/`
 * - `/worktrees/<w>/...` -> worktree `<w>`'s checkout, with the same URLs inside (dot files still refused)
 *   - once a route module says where the worktrees are (`serveWorktrees()`):
 *     epics' running epics, in the main checkout;  the server itself knows no worktree folder
 *   - from several folders at once, the first that has `<w>` serving it:
 *     the worktrees beside the repo, and those left in the old `.claude/worktrees` (epic `epic-eject` J28)
 * - what pages are told (`window.SPELL_SERVER`):  the checkout, its branch, the edit API, the site header's tabs
 *   (the settings' `"siteTabs"`) ... and what route modules add (`addPageConfig()`), e.g. epics' airplane mode
 * - route modules (`RouteModule`) from the settings (`"routes"`) add the rest, e.g. the running epics, the app's `/api`
 * - the settings:  every installed repo's `"pageServer"` part, merged (`pageServerSettings()`, epic `repo-split` P16)
 * - the bundles there (`"bundles"`) are built once it listens, if stale or a file short (`BundleBuild`):
 *   they're never committed
 * - the page scripts there (`"pageScripts"`) go on every page, before `</body>` (`withPageScripts()`)
 * - the local copies there (`"localCopies"`) stand in for the CDN files pages load (`withLocalCopies()`)
 * - what's `"gone"` there answers "not found", though the epic folder still holds it
 * - the ENGINE ROUTES there (`"engineRoutes"`):  URL prefixes served from a folder of the checkout
 *   (`engineRoutePath()`, epic `epic-eject` P7), e.g. `/_epic/assets/...`, from the epic engine through a link
 *   - under every worktree's address too (`/worktrees/<w>/templates/...`):  ONE copy, this checkout's
 * - NO redirects for old URLs (epic `people-and-orgs`, Q30):  an old address answers "not found"
 * - The server knows nothing of what the sets, routes, scripts and tabs are:  they come from the settings
 *   (epic `repo-split` P4).
 * - CACHING (epic `solid-2-final` P2):  a worktree's server says "never store" (`caching: "never"`), so development
 *   never sees a stale file;  the main checkout's `"normal"`:  pages and files checked each time by their `ETag`
 *   ("not modified"), the bundles' hashed names (`builtNames()`) kept a year
 * - port:  `DEFAULT_PORT` (4747) for the main checkout, and ONLY that:  taken, it fails to start
 *   (epic `epic-engine` I332:  a restart that found an orphan on 4747 started on 59931, and the side bar lost it);
 *   a WORKTREE's server never asks for it (`portFor()`):
 *   it's the main checkout's, which the side bar and every opener expect (epic `epic-engine` I276)
 *   - a worktree's takes the port written down for it instead, the same at every start (`SRV.PortBook`, epic
 *     `epic-engine` P82):  a link to it stays good across restarts
 * - the MAIN checkout's is the SERVER KEEPER's to start, stop and restart, when one runs (`SRV.KeeperLink`, epic
 *   `epic-engine` P82):  `ensure()`, `stop()` and `restart()` ask it;  `ensureHere()` and `stopHere()` are what it runs
 *   - the real one goes in `<root>/.spell-server.json`, where `spell server start` and the openers find it
 * - its root:  the kit, from any folder of it (`pageServerRoot()`, epic `repo-split` P16)
 * - Run it with `spell server` (`page/cli.ts`), never by hand.
 */
export class PageServer {
  /** the checkout served */
  readonly root: string

  /** the web server underneath */
  readonly web: SRV.WebServer

  /** `<root>/.spell-server.json`;  a project's spaces' own (`SRV.PidFile.forPageServer()`) */
  readonly pidFile: SRV.PidFile

  /** what `/api/server` answers;  `port` is set by `start()` */
  readonly info: ServerInfo

  /** the component sets it serves, from the settings as it starts (`componentSets()`) */
  readonly componentSets: readonly ComponentSet[]

  /** the engine routes it serves, from the settings as it starts (`engineRoutes()`) */
  readonly engineRoutes: readonly EngineRoute[]

  /**
   * the site header's tabs every page is told (`SPELL_SERVER.siteTabs`), from the settings as it starts
   * - but a tab whose home is a component set's address (`/components/...`), none of whose `sets` it serves:
   *   without spell-app, no App/UI tab;  the Brand tab, whose home is the epic repo's, stays
   */
  readonly siteTabs?: readonly SiteTab[]

  /** the bundles' build (`BundleBuild`):  `start()` begins it once it listens, `stop()` ends it */
  readonly bundles: BundleBuild

  /** its own lines in its log (`SPELL_DEBUG` name `server`):  where it listens, a route module that failed */
  readonly log = new SRV.ServerLog({ prefix: "page server", name: "server" })

  /** run once listening, from route modules */
  private listenings: (() => unknown)[] = []

  /**
   * the route modules that failed to load, each its path and error message (epic `epic-engine` I515)
   * - while any is here, an `/api` call nothing answers is a 503 naming them (`answerFailedRoutes()`), not a bare 404
   */
  readonly failedRoutes: { path: string; error: string }[] = []

  /** run on `stop()`, from route modules */
  private stops: (() => unknown)[] = []

  /** What route modules said to ask for `spell server start all`'s table. */
  private reports: ServerReport[] = []

  /** more fields for every page's `window.SPELL_SERVER`, from route modules (`addPageConfig()`) */
  private pageConfigs: PageConfig[] = []

  /** the folders `/worktrees/<w>/` serves, in order, once `serveWorktrees()` has said;  none before */
  private worktrees: string[] = []

  /** which names are a build's hashed ones (`builtNames()`):  in this checkout, and in each worktree it serves */
  private readonly hashed: { own: RegExp; worktrees: RegExp }

  /** the epic folder served after the checkout, once `serveContent()` has said;  none before */
  private content?: string

  /** whether the epic folder is mounted under every worktree's address yet (`mountContentInWorktrees()`) */
  private contentInWorktrees = false

  /**
   * each worktree's bundles' build, by its folder:  begun at its first request through a component set's address
   * (`worktreeBuildFor()`), then watching its sources, as this checkout's own do
   */
  private worktreeBuilds = new Map<string, BundleBuild>()

  /** what `/api/files` and `/api/pages` write through:  told the epic folder by `serveContent()` */
  private writes: SRV.FileOperations

  /** the module scripts every page gets (`"pageScripts"`, `withPageScripts()`), from the settings as it starts */
  private readonly pageScripts: PageScript[]

  /** CDN URLs pages load, each with its local copy's URL (`"localCopies"`, `withLocalCopies()`) */
  private readonly localCopies: Record<string, string>

  /**
   * what pages show drawn ahead (`SRV.Drawings`, epic `solid-2-final` P15):  route modules add their drawers
   * (`RouteContext.drawings`);  each page filled in as it's served, the rest asked for at `SRV.Drawings.API`
   * - its cache under the settings' `cacheLimit`, as the compile cache's
   * - `SPELL_DRAWINGS=0` in its environment:  route modules get no `drawings`, so nothing is drawn ahead
   */
  readonly drawings: SRV.Drawings

  /**
   * - `certificate`:  HTTPS and HTTP/2 too, on the same port (`certificateFor()`);  plain HTTP stays for the tools
   */
  constructor({ root, token, certificate }: { root: string; token?: string; certificate?: SRV.CertificateFiles }) {
    this.root = resolve(root)
    // its spaces' own record (`--spaces`, `SPELL_SPACES_DIR`)
    this.pidFile = SRV.PidFile.forPageServer(this.root)
    this.info = {
      pid: process.pid,
      port: 0,
      root: this.root,
      started: new Date().toISOString(),
      ...checkoutInfo(this.root),
      ...(this.pidFile.spaces && { spaces: this.pidFile.spaces })
    }
    const settings = this.settings()
    const { writable, pageScripts = [], siteTabs, localCopies = {}, gone = [], cacheLimit } = settings
    this.drawings = new SRV.Drawings({
      ...(cacheLimit !== undefined && { limit: SRV.sizeInBytes(cacheLimit) }),
      log: new SRV.ServerLog({ prefix: "drawings" })
    })
    this.pageScripts = pageScripts
    this.localCopies = localCopies
    this.componentSets = componentSets(settings)
    this.engineRoutes = engineRoutes(settings)
    const served = new Set(this.componentSets.map((set) => set.prefix.slice(COMPONENTS_PREFIX.length + 1)))
    // a tab whose home is a component set none of whose sets is served goes:  without spell-app, no App/UI
    const unserved = (tab: SiteTab) =>
      tab.path.startsWith(`${COMPONENTS_PREFIX}/`) && !tab.sets?.some((set) => served.has(set))
    this.siteTabs = siteTabs?.filter((tab) => !unserved(tab))
    // a request waiting on it tells the open pages, through live reload (epic `editor` T178)
    this.bundles = new BundleBuild({ root: this.root, live: () => this.web.live })
    this.hashed = builtNames(this.root)
    this.web = new SRV.WebServer({
      root: this.root,
      token,
      certificate,
      live: true,
      caching: this.info.worktree ? "never" : "normal",
      mounts: [{ prefix: "/", dir: this.root, hashed: this.hashed.own }],
      html: [
        (page) => this.withLocalCopies(page),
        // before the page scripts:  a page whose drawings are all in needs none of the scripts that draw them
        (page, served) => this.drawings.fillServed(page, served),
        (page, served) => this.withPageScripts(page, served),
        (page, served) => this.withWorktreeLoads(page, served)
      ],
      configure: (served) => ({
        root: this.root,
        branch: this.info.branch,
        worktree: this.info.worktree,
        // a worktree's page served from here (`/worktrees/<w>/`):  ITS branch and name, for the header's badge;
        // and its worktrees' folder, with its URL path:  live reload reports its changes under it (`SRV.servedPath()`)
        ...this.worktreesConfig(served),
        // an epic folder's page:  its path there, what the page editor saves and live reload reports
        ...this.contentFileConfig(served.file),
        edit: PageEditor.PREFIX,
        // its own file in the writable folders:  the docs runtime edits its text in place (epic `epic-engine` P60)
        writable: this.writes.canWrite(served.file),
        // a stale generated file, as a page finds it (`reportStale()`):  rebuilt in a worktree (epic `epic-engine` P54)
        staleReport: STALE_API,
        etag: SRV.StaticHandler.etagOf(statSync(served.file)),
        // the site header's tabs:  what the settings name (`"siteTabs"`)
        ...(this.siteTabs && { siteTabs: this.siteTabs }),
        // what it draws ahead, and where a page asks for the rest (`SRV.Drawings`)
        ...(this.drawings.pageConfig() && { drawings: this.drawings.pageConfig() }),
        // e.g. Owen is offline, no Claude:  pages say "queued for when you land" (epics' airplane mode)
        ...Object.assign({}, ...this.pageConfigs.map((add) => add(served)))
      })
    })
    // the settings' folders OUTSIDE the checkout (`../ui/docs`, in the repo beside it):  each mounted on its
    // own at `/_beside/<folder>/` (`folderUrl()`), so the overlays below can lead there (epic `repo-split` P8)
    for (const folder of besideFolders(settings))
      this.web.files.mount({ prefix: folderUrl(folder), dir: join(this.root, folder) })
    this.web.files.overlays.push(
      (path) => componentSetPath(path, this.componentSets),
      (path) => engineRoutePath(path, this.engineRoutes),
      // last:  a Spell site's address, which has no file of its own
      (path) => componentSetSitePath(path, this.componentSets)
    )
    // main's:  each worktree by its name, `<worktree>.localhost:4747` (epic `editor` P49)
    if (!this.info.worktree && !this.pidFile.spaces) this.routeNames(settings)
    const router = this.web.router
    // every request but the keeper's look at `/api/server` counts as use:  a worktree's idle stop (epic `epic-engine` P82)
    router.use(this.noteRequest)
    // a request for a bundle's missing file waits while the bundles build (`start()`)
    router.use(this.bundles.wait)
    // and a worktree's, at its component sets' addresses:  built by that worktree, as the request first comes (r35)
    router.use(this.waitForWorktreeBundles)
    router.get("/", (_request, reply) => reply.redirect(DOCS_HOME))
    // what moved out of the epic folder, which still holds it for older checkouts:  no redirect (Q30)
    // - unless the checkout has its own folder there, which wins as every checkout file does:  the kit's `ui/`
    //   (epic `repo-split` P20) where the epic folder still holds Spell UI's old docs, `ui/`
    for (const path of gone.filter((each) => !existsSync(join(this.root, each))))
      router.use(path, (_request, reply) => reply.status(404).send(`${path}/ moved out of the epic repo`))
    // a component set's address without its slash:  with it, so its pages' relative links resolve
    // - the router takes a trailing `/` as optional, so the address WITH it passes on
    for (const set of this.componentSets)
      router.get(set.prefix, (request, reply, next) =>
        request.path.endsWith("/") ? next() : reply.redirect(`${set.prefix}/`)
      )
    router.get(SERVER_API, (_request, reply) => reply.noStore().json(this.liveInfo()))
    router.post(STALE_API, this.web.guard.writeCheck, SRV.parseBodies(), this.onStaleReport)
    router.get(SERVER_REPORTS_API, this.onReportsAsked)
    // drawings asked for by a page:  its own origin only, no token (a page from an earlier run asks too)
    router.use(SRV.Drawings.API, this.web.guard.originCheck, this.drawings.router())
    // NOTE: no body parsing here:  each route parses its own (the app's `/api` is JSON5), and the proxy streams.

    // `/api/pages` and `/api/files`:  saving, making, moving and deleting files, only inside the `"writable"` folders
    this.writes = new SRV.FileOperations({ root: this.root, writable })
    new PageEditor({ root: this.root, files: this.writes }).route(router, this.web.guard)
    this.writes.route(router, this.web.guard)
  }

  /**
   * Start watching, load the route modules, listen, build the stale bundles in the background, write the pid file,
   * then run route modules' `onListening`s.
   * - the builds only once it listens (epic `epic-engine` I362):
   *   begun first, they took the processor from the start, and its starter gave up
   * - `port`:  its port (default `DEFAULT_PORT`);  0:  any free one
   *   - a worktree asking for `DEFAULT_PORT` gets any free one instead (`portFor()`)
   *   - throws when it's taken, BEFORE loading anything:  never another port (epic `epic-engine` I332), and a
   *     second server started at once leaves the editor's vite to the first
   * - `routes`:  load route modules and build the bundles (default `true`;  tests turn it off)
   * - `pidFile`:  write `.spell-server.json` (default `true`)
   */
  async start({ port = DEFAULT_PORT, routes = true, pidFile = true }: StartOptions = {}): Promise<this> {
    const wanted = portFor(this.root, port, this.pidFile.spaces)
    if (wanted && !(await SRV.isFree(wanted)))
      throw new Error(
        `page server:  port ${wanted} is taken, and ${this.root}'s server runs only there:  ` +
          `spell server stop, then start;  else see what holds it:  lsof -nP -iTCP:${wanted} -sTCP:LISTEN`
      )
    const settings = this.settings()
    for (const dir of settings.watch ?? DEFAULT_WATCH) this.web.live!.watch(join(this.root, dir), { ignore: UNWATCHED })
    // the component sets' pages, parts and data, and their site bundle (rebuilt by `yarn site:dev`),
    // as their pages load them:  `/components/ui/_assets/site.js`, so a rebuilt bundle reloads them
    for (const set of this.componentSets) {
      this.web.live!.watch(join(this.root, set.dir), { servedAt: set.prefix })
      this.web.live!.watch(join(this.root, set.assets), { servedAt: `${set.prefix}/${SET_ASSETS}` })
    }
    // the engine routes' files at their routes too, so a page loading `/_epic/...` hot-reloads them
    for (const [route, folder] of Object.entries(settings.engineRoutes ?? {}))
      this.web.live!.watch(join(this.root, folder), { servedAt: route.endsWith("/") ? route : `${route}/` })
    if (routes) for (const path of settings.routes ?? []) await this.loadRoutes(path)
    if (this.failedRoutes.length) this.answerFailedRoutes()
    const { port: actual } = await this.web.listen({ port: wanted, fallback: false })
    this.info.port = actual
    if (routes) this.bundles.start().watch()
    if (this.web.secureUrl) {
      this.info.https = this.web.secureUrl
      this.watchCertificate()
    }
    if (pidFile) {
      this.pidFile.write(this.info)
      // for a program this machine's person runs against it:  a Python program's places (epic `data` P40)
      this.pidFile.writeToken(this.web.guard.token)
    }
    for (const start of this.listenings)
      await Promise.resolve(start()).catch((error: unknown) => {
        this.log.error("a route module's onListening failed:", error)
      })
    return this
  }

  /**
   * SIDE EFFECT:  each worktree reached by name through this server (`SRV.HostRoutes`, epic `editor` P49):
   * `<worktree>.localhost:<port>` its page server, `<worktree>--app.localhost:<port>` its editor, started on the first
   * request;  their requests, and their websockets, before anything of this server's own
   */
  private routeNames(settings: PageServerSettings): void {
    const names = new SRV.HostRoutes({
      worktrees: () => PageServer.namedWorktrees(this.root),
      start: (worktree) => PageServer.startByName(worktree, this.root),
      ...(settings.uiScript && { uiScript: settings.uiScript }),
      mainServes: (path) => this.engineRoutes.some(([route]) => path.startsWith(route))
    })
    this.web.guard.allowHosts(SRV.HostRoutes.isNamedHost)
    this.web.firstRoutes.use(names.handle)
    this.web.upgrade(names.claimsUpgrade, names.upgrade, { first: true })
  }

  /**
   * The worktrees reached by name through main checkout `root`'s page server, from git's records
   * (`SRV.worktreesOf()`):
   * - its own
   * - then each org repo's that holds an org's projects (`orgSpacesOf()`), each served by a page server of this kit
   *   for its own spaces, its records here (epic `editor` P49, Q101):  the org repos the server keeper keeps
   *   (`KeeperList`) and those whose spaces the editor shows (`SRV.moreSpacesInFile()`)
   * - NEVER throws
   */
  static namedWorktrees(
    root: string,
    { orgRepos = orgReposKnown(root) }: { orgRepos?: string[] } = {}
  ): SRV.NamedCheckout[] {
    const main = SRV.checkoutOf(root)?.main ?? root
    const own = SRV.worktreesOf(main).map(([worktree, checkout]) => ({ worktree, checkout }))
    const orgs = orgRepos.flatMap((repo) =>
      SRV.worktreesOf(repo).flatMap(([worktree, checkout]) => {
        const spaces = orgSpacesOf(checkout)
        return spaces ? [{ worktree, checkout, records: resolve(root), spaces }] : []
      })
    )
    return [...own, ...orgs]
  }

  /**
   * Start a worktree's page server, as a request by name asks:  Spell's through the server keeper, else here;  an org
   * repo's, a page server of this kit (`root`) for its spaces, here
   */
  static async startByName(worktree: SRV.NamedCheckout, root: string): Promise<unknown> {
    if (worktree.spaces) return PageServer.ensureHere(root, DEFAULT_PORT, worktree.spaces)
    const { checkout } = worktree
    const kept = await new SRV.KeeperLink().ask("start", { checkout, server: "page server" })
    return kept ?? PageServer.ensure(checkout)
  }

  /**
   * What `/api/server` answers, its STATUS CALL:  `info` (when it `started` ...), plus how it stands now
   * - `lastRequest`, when it last answered a request, and `pages`, how many pages hold its live socket open:  the
   *   server keeper's idle stop (epic `epic-engine` P82)
   * - `building`, the bundles it's building now, and `editor`, its editor's address while it answers:  what the Spell
   *   Servers page says of it (epic `editor` P49), from the keeper's look
   */
  liveInfo(): ServerInfo {
    const building = this.buildingNow()
    const editor = SRV.editorAddressOf(this.root, this.pidFile.spaces)
    return {
      ...this.info,
      lastRequest: new Date(this.lastRequest).toISOString(),
      pages: this.web.live?.clientCount ?? 0,
      ...(building.length && { building }),
      ...(editor && { editor })
    }
  }

  /** the bundles being built now, found once a build starts and kept until it ends:  a hash of each one's sources */
  private buildingNow(): string[] {
    if (!this.bundles.isBuilding) {
      this.building = undefined
      return []
    }
    this.building ??= SRV.Bundle.all(this.root)
      .filter((bundle) => !bundle.spec.committed && (bundle.isIncomplete || bundle.isStale))
      .map((bundle) => bundle.name)
    return this.building
  }

  /** the build's stale bundles, while it runs (`buildingNow()`) */
  private building?: string[]

  /** when the server last answered a request but `/api/server`, ms;  its start, before any */
  private lastRequest = Date.now()

  /** middleware:  note the time of every request but `/api/server` (`liveInfo()`) */
  private noteRequest: Handler = (request, _reply, next) => {
    if (request.path !== SERVER_API) this.lastRequest = Date.now()
    next()
  }

  /**
   * The certificate a page server listens with for HTTPS and HTTP/2, when this machine has one it trusts
   * (`SRV.LocalCertificate.forPageServer()`, made and trusted by `spell server certificate`);
   * else why not, in a line for its log.
   * - makes NOTHING and asks for nothing:  a server started from a skill has no terminal, and every page keeps working
   *   on plain HTTP until the person runs `spell server certificate`
   * - none in tests and CI (`VITEST`, `CI`), nor with `SPELL_HTTPS=0`:  `env`, default `process.env`
   * - NEVER throws
   */
  static certificateFor(
    certificate = SRV.LocalCertificate.forPageServer(),
    env: Record<string, string | undefined> = process.env
  ): { tls?: SRV.CertificateFiles; why?: string } {
    if (env.VITEST || env.CI || env.SPELL_HTTPS === "0") return {}
    const state = certificate.state
    if (state === "ready") {
      const tls = certificate.tls
      return tls ? { tls } : { why: PLAIN_HTTP_WHY.missing }
    }
    return { why: PLAIN_HTTP_WHY[state] }
  }

  /**
   * SIDE EFFECT:  the certificate's file watched while it speaks HTTPS;  made again (a new worktree's names), the
   * new one taken in place, with no restart (`SRV.WebServer.useCertificate()`, epic `editor` P49)
   * - its HTTPS turned off (the files gone) is the server keeper's to restart for
   */
  private watchCertificate(): void {
    const file = SRV.LocalCertificate.forPageServer().certificate
    const onChange = (now: Stats, before: Stats) => {
      if (now.mtimeMs === before.mtimeMs) return
      const { tls } = PageServer.certificateFor()
      if (tls && this.web.useCertificate(tls)) this.log.info("took the certificate made again, with no restart")
    }
    watchFile(file, { interval: CERTIFICATE_LOOK_MS }, onChange)
    this.stops.push(() => unwatchFile(file, onChange))
  }

  /** stop:  the bundles' build, route modules' stops, the pid file (if ours), the server */
  async stop(): Promise<void> {
    this.bundles.stop()
    await this.drawings.stop()
    for (const build of this.worktreeBuilds.values()) build.stop()
    for (const stop of this.stops) await Promise.resolve(stop()).catch(() => {})
    this.pidFile.removeIfOurs()
    await this.web.close()
  }

  /**
   * The page server of the checkout at `root`, started in the background if it isn't running.
   * - returns its info, `base` URL, and whether it was `launched` just now
   * - runs `page/cli.ts serve` under `tsx`, whatever the caller's folder,
   *   with the kit's node settings (`tsconfig.node.json`, `TSX_TSCONFIG_PATH`);  the route modules it loads
   *   (each repo's) import by package name, as everything does
   * - its output goes to `<root>/.spell-server.log`, in colour unless `NO_COLOR` is set (`SRV.ServerLog`)
   * - a project's spaces (`--spaces`, `SPELL_SPACES_DIR`):  its own record, token and
   *   log (`SRV.PidFile.forPageServer()`), any free port for `DEFAULT_PORT` (`portFor()`), and the server told them
   * - what `spell server start`, the goals tools and the openers call
   * - throws a `TypeError` when `root` isn't a kit's root:  the page server starts from the kit's root only
   *   (`kitRootOf()`, epic `repo-split` P16)
   * - the main checkout's:  on `DEFAULT_PORT`, only (`PidFile.ensure()`'s `port`, epic `epic-engine` I332):  this
   *   checkout's server elsewhere, or one the pid file lost, is restarted onto it;  throws while something else holds it
   */
  static async ensure(_root: string, port = DEFAULT_PORT): Promise<SRV.RunningServer & { launched: boolean }> {
    const root = kitRootOf(_root)
    // the MAIN checkout's:  the server keeper's to start, when one runs (epic `epic-engine` P82, `SRV.KeeperLink`)
    const kept = await PageServer.askKeeper("start", root, port)
    if (kept) return kept
    return PageServer.ensureHere(root, port)
  }

  /**
   * `ensure()` in this process, never asking the server keeper:  what the keeper itself runs.
   * - a WORKTREE's:  on the port written down for it (`SRV.PortBook`, epic `epic-engine` P82), the same at every
   *   start, and its editor on its own (`SPELL_EDITOR_PORT`)
   * - `spaces`:  the spaces it serves (default `SPELL_SPACES_DIR`):  an org repo's worktree's, reached by name
   */
  static async ensureHere(
    _root: string,
    port = DEFAULT_PORT,
    spaces: string | undefined = process.env.SPELL_SPACES_DIR
  ): Promise<SRV.RunningServer & { launched: boolean }> {
    const root = kitRootOf(_root)
    // never with another checkout's packages (epic `epic-engine` I502):  said here, not only in the server's own log
    PageServer.refuseMixedCode(root)
    // its code:  the server's folder, and the whole `src/` each route module is in;  a server older than them restarts
    // (I5 of `skillz`).  The whole `src/`, not the route's folder (epic `epic-engine` I219):  a route imports far
    // beyond its own folder, and a merge that changed only `epic/src/tool/ReviewInbox.ts` left the server refusing
    // the new `hold` mark
    const routes = (pageServerSettings(root).routes ?? []).map((path) => codeFolderOf(join(root, path)))
    // the kit's OWN code, never the caller's (epic `epic-engine` I287):  a worktree's code restarting main's server
    // ran its Router over main's route modules, and every `/api` answered 500 "handler is not a function"
    const code = PageServer.codeFor(root)
    // the spaces it serves name its record:  the new server is told them too
    const pidFile = SRV.PidFile.forPageServer(root, spaces)
    const booked = await PageServer.bookedPorts(root, port, pidFile.spaces)
    return pidFile.ensure({
      command: [
        process.execPath,
        "--import",
        "spell/toolchain/tsx",
        // notes the code it loads, so only a change to THAT restarts it (epic `epic-engine` I309)
        ...(code.hook ? ["--import", code.hook] : []),
        code.cli,
        "serve",
        "--root",
        resolve(root),
        "--port",
        String(booked?.port ?? port),
        ...(pidFile.spaces ? ["--spaces", pidFile.spaces] : [])
      ],
      // its log in colour (`SRV.ServerLog`), read in a terminal (`tail -f`, `less -R`);  never with `NO_COLOR`
      // its hook's record:  its own, beside its pid file, named by its spaces as that is
      env: {
        TSX_TSCONFIG_PATH: code.tsconfig,
        [LOADED_CODE_VARIABLE]: pidFile.codeFile,
        ...(booked && { [EDITOR_PORT_VARIABLE]: String(booked.editor) }),
        ...(process.env.NO_COLOR ? {} : { FORCE_COLOR: "1" })
      },
      sources: [code.source, ...new Set(routes)],
      port: booked?.port ?? (portFor(root, port, pidFile.spaces) || undefined)
    })
  }

  /**
   * The ports written down for worktree `root`'s page server and editor (`SRV.PortBook`), when it's asked for the
   * usual port (`portFor()` gives it none);  else `undefined`:  the main checkout's, a port given by hand
   * - a page server for `spaces` in a WORKTREE of a project (an org repo's):  that worktree's, so it's reached by
   *   name at the same port every time (epic `editor` P49);  a project's main checkout's:  any free port, as before
   */
  static async bookedPorts(
    _root: string,
    port: number,
    spaces?: string
  ): Promise<{ port: number; editor: number } | undefined> {
    const project = spaces === undefined ? undefined : SRV.checkoutOf(spaces)
    if (spaces !== undefined && !project?.worktree) return undefined
    const root = project?.root ?? _root
    if (port !== DEFAULT_PORT || (!project && portFor(root, port, spaces) !== 0)) return undefined
    const book = new SRV.PortBook()
    const isNew = book.portsOf(root)["page server"] === undefined
    const booked = { port: await book.portFor(root), editor: await book.portFor(root, "editor") }
    // a worktree new to the book:  the certificate made again for its two names, so it opens by name over HTTPS too
    if (isNew) SRV.LocalCertificate.forPageServer().addMoreNames()
    return booked
  }

  /**
   * Restart the page server of the checkout at `root`, on its code now:  stopped, its editor's vite kept up for the
   * next one (`PidFile.stop()`'s `restart`), then started;  the server keeper's to do for a MAIN checkout, when one runs
   * (epic `epic-engine` P82).
   */
  static async restart(_root: string): Promise<SRV.RunningServer & { launched: boolean }> {
    const root = kitRootOf(_root)
    const kept = await PageServer.askKeeper("restart", root)
    if (kept) return kept
    await PageServer.stopHere(root, { restart: true })
    return PageServer.ensureHere(root)
  }

  /**
   * Ask the server keeper to `action` the page server of `root`, when `root` is a MAIN checkout on the usual port
   * and a keeper runs (`SRV.KeeperLink`);  its answer, else `undefined`:  the caller does it itself
   * - the keeper's own process never asks itself (`KeeperLink.running()`)
   */
  static async askKeeper(
    action: SRV.KeeperAction,
    root: string,
    port = DEFAULT_PORT
  ): Promise<(SRV.RunningServer & { launched: boolean }) | undefined> {
    if (port !== DEFAULT_PORT || portFor(root, port, SRV.PidFile.forPageServer(root).spaces) !== DEFAULT_PORT) return
    const answer = await new SRV.KeeperLink().ask<SRV.RunningServer & { launched: boolean }>(action, {
      checkout: root
    })
    return answer
  }

  /**
   * Stop the page server of the checkout at `root`;  whether one was stopped.
   * - the pid file's, and this checkout's server holding its port when the file names another (epic `epic-engine`
   *   I332):  so `spell server stop` frees 4747 for the next start
   * - `restart`:  another starts right after;  the editor's vite stays up for it (`PidFile.stop()`, I329)
   */
  static async stop(
    _root: string,
    { port = DEFAULT_PORT, restart = false }: { port?: number; restart?: boolean } = {}
  ): Promise<boolean> {
    const root = kitRootOf(_root)
    // the MAIN checkout's:  the server keeper's (epic `epic-engine` P82);  a plain stop it leaves stopped until a start
    const kept = await PageServer.askKeeper(restart ? "restart" : "stop", root, port)
    if (kept) return true
    return PageServer.stopHere(root, { port, restart })
  }

  /** `stop()` in this process, never asking the server keeper:  what the keeper itself runs. */
  static async stopHere(
    _root: string,
    { port = DEFAULT_PORT, restart = false }: { port?: number; restart?: boolean } = {}
  ): Promise<boolean> {
    const root = kitRootOf(_root)
    const pidFile = SRV.PidFile.forPageServer(root)
    const booked = await PageServer.bookedPorts(root, port, pidFile.spaces)
    return pidFile.stop({ restart, port: booked?.port ?? (portFor(root, port, pidFile.spaces) || undefined) })
  }

  /**
   * End the STRAY page servers of the kit at `root`, beside `running`, the one that serves it now:  its own page
   * servers of no use to anyone, which nothing else finds once they stop answering (`strayPageServers()`, epic
   * `epic-engine` I503);  returns them.
   * - none while a start holds the pid file's start lock:  the server it's bringing up isn't on its port yet
   * - `SIGTERM`, then `SIGKILL` after 10s (`SRV.endProcess()`), all at once
   * - what the server keeper runs, after each look keeps main's page server up
   * - `processes`:  a test's;  else this machine's (`serverProcesses()`)
   * - NEVER throws
   */
  static async endStrays(
    root: string,
    running: { pid: number; port: number },
    { processes = serverProcesses }: { processes?: () => ServerProcess[] } = {}
  ): Promise<ServerProcess[]> {
    try {
      const lock = new SRV.FileLock(SRV.PidFile.forPageServer(root).startLock).holder()
      const starting = lock !== undefined && (lock.pid === 0 || SRV.isProcessAlive(lock.pid))
      const strays = strayPageServers(processes(), { root, running: running.pid, port: running.port, starting })
      await Promise.all(strays.map((stray) => SRV.endProcess(stray.pid, STRAY_STOP_MS)))
      return strays
    } catch (error) {
      console.error("page server:  couldn't look for stray page servers", error)
      return []
    }
  }

  /**
   * The page server code the kit at `root` runs:  its OWN `src/server/page/cli.ts`, once it's installed
   * (`node_modules/tsx`), else this code's (epic `epic-engine` I287).
   * - so a worktree's tools starting or restarting main's server run main's code, and main's a worktree's
   * - `cli`:  the command line;  `source`:  its `src/server/`, whose changes restart it;  `tsconfig`:  its node settings
   * - `hook`:  its `LoadedCode` hook, loaded first (I309);  none in a kit from before it, which then restarts by
   *   the folders rule
   * - this code's:  a kit not installed yet, or one with no page server of its own (an npm install's)
   */
  static codeFor(root: string): { cli: string; source: string; tsconfig: string; hook?: string } {
    const own = {
      cli: join(root, "src/server/page/cli.ts"),
      source: join(root, "src/server"),
      hook: existsSync(join(root, "src/server/loadedCodeHook.ts"))
        ? join(root, "src/server/loadedCodeHook.ts")
        : undefined,
      tsconfig: join(root, "tsconfig.node.json")
    }
    if (existsSync(own.cli) && existsSync(join(root, "node_modules/tsx"))) return own
    return { cli: CLI, source: SOURCE, tsconfig: TSCONFIG, hook: HOOK }
  }

  /**
   * The other kit's page server that should serve `root`, when it isn't this code:  `root`'s own `cli.ts`, else
   * `undefined` (epic `epic-engine` I287).
   * - `page/cli.ts serve` refuses to run with one, naming both
   */
  static foreignCodeFor(root: string): string | undefined {
    const { cli } = PageServer.codeFor(root)
    const real = (path: string) => (existsSync(path) ? realpathSync(path) : path)
    return real(cli) === real(CLI) ? undefined : cli
  }

  /**
   * Refuse to serve the kit at `root` with another checkout's code (epic `epic-engine` I502):  throws `SRV.HttpError`
   * saying to run `yarn install` there.
   * - another checkout's code:  `root`'s installed packages are another checkout's (`node_modules/spell` leads
   *   elsewhere, as when its `node_modules` is a link to them), or `code`, the kit this program's code is in, isn't
   *   `root` while `root` has packages of its own
   *   - node follows the links, so the page server, the editor and every route module would run that checkout's
   *     files:  the editor's stray check then stopped THAT checkout's live editor
   * - `code`:  default none, only the packages are looked at:  `ensureHere()`, run by a caller of any checkout;
   *   `page/cli.ts serve` passes its own kit (`CODE_KIT`)
   * - not a kit's source checkout (an npm install's project), or one not installed yet (served by the caller's code on
   *   purpose, `codeFor()`):  fine
   */
  static refuseMixedCode(root: string, code?: string): void {
    if (!existsSync(join(root, "src/server/page/cli.ts"))) return
    const installed = join(root, "node_modules/spell")
    if (!existsSync(installed)) return
    const real = (path: string) => (existsSync(path) ? realpathSync(path) : resolve(path))
    const other = [installed, code].find((kit) => kit !== undefined && real(kit) !== real(root))
    if (other === undefined) return
    throw new SRV.HttpError(
      409,
      `Spell can't show pages from this copy of Spell, ${root}.\n` +
        `This copy has no packages of its own:  its node_modules folder points to another copy, ${real(other)}.\n` +
        `If it started now, it would use the other copy's code, and could close the editor you have open in that copy.\n` +
        `To fix it, type  yarn install  in a terminal in ${root}.  That gives this copy its own packages.\n` +
        `When it finishes, type  spell server start  again.`
    )
  }

  /**
   * Serve every worktree in each of folders `dirs` at `/worktrees/<w>/`, with the same URLs inside (dot files
   * refused);  returns `this`.
   * - so the main checkout's server shows a running epic's pages
   * - called by epics' running-epics route module, in the main checkout:
   *   the worktrees' folders are set in the repo's `.epic/config.json5`,
   *   which this package can't read (it imports no other package)
   * - several folders (epic `epic-eject` J28):  the place new worktrees go first, then the old places still holding
   *   some;  a `<w>` in two is served from the first
   *   - one mount per folder at the same prefix, laid over each other (`SRV.StaticHandler`)
   *   - called again:  the new folders join the end;  a folder already served is skipped
   * - a page served from one gets ITS branch and worktree name (the header's badge)
   * - every page gets a folder (`SPELL_SERVER.worktrees`):  its own worktree's, else the first
   * - `/api/server` gets the first (`ServerInfo.worktrees`) and all of them (`ServerInfo.worktreesFolders`)
   */
  serveWorktrees(...dirs: string[]): this {
    for (const dir of dirs.map((each) => resolve(each))) {
      if (this.worktrees.includes(dir)) continue
      this.worktrees.push(dir)
      this.web.files.mount({ prefix: WORKTREES_PREFIX, dir, hashed: this.hashed.worktrees })
    }
    // a worktree's page edited in place saves in that worktree (epic `epic-engine` T132)
    this.writes.worktrees = [...this.worktrees]
    this.info.worktrees = this.worktrees[0]
    this.info.worktreesFolders = [...this.worktrees]
    this.mountContentInWorktrees()
    return this
  }

  /**
   * Serve the epic folder `dir` at `/`, after the checkout's own files;  returns `this`
   * (epic `epic-eject` P12).
   * - so `/epics/x/x.plan.html` is `<dir>/epics/x/x.plan.html`, with no `epics` link at the checkout's root
   *   - the checkout FIRST:  a path it has is its own (a content page may load `../packages/<x>/...`)
   * - called by epics' running-epics route module, in every checkout:
   *   the folder is the repo's `.epic/config.json5`'s `contentFolder`, which this package can't read
   * - under every worktree's address too, `/worktrees/<w>/...`, after that worktree's own files
   *   (`Mount.skip`), once the worktrees are served (`serveWorktrees()`), in either order
   * - live reload watches it whole (but `UNWATCHED`), reporting each change at `/<path>`,
   *   and at `/worktrees/<w>/<path>`'s served path for every worktree (`contentAddresses()`)
   * - a page from it is told its path there (`SPELL_SERVER.file`, `/epics/x/x.plan.html`):
   *   what the page editor saves and live reload reports
   * - `/api/files` and `/api/pages` write in it:  the `"writable"` folders are its folders (`SRV.FileOperations.content`)
   * - `/api/server` reports it (`ServerInfo.contentFolder`)
   * - called again with the same folder:  nothing;  with another:  throws a `TypeError` (one epic folder a server)
   * - works with old links at the checkout's root, or none:  a linked folder is the checkout's, the same files
   */
  serveContent(dir: string): this {
    const content = resolve(dir)
    if (this.content === content) return this
    if (this.content)
      throw new TypeError(`PageServer.serveContent():  already serving ${this.content};  one epic folder a server`)
    this.content = content
    this.web.files.mount({ prefix: "/", dir: content })
    this.mountContentInWorktrees()
    this.writes.content = content
    this.info.contentFolder = content
    this.web.live!.watch(content, { ignore: UNWATCHED, servedAt: () => this.contentAddresses() })
    return this
  }

  /** the epic folder under every worktree's address, once both are known:  after the worktrees' own files */
  private mountContentInWorktrees(): void {
    if (!this.content || !this.worktrees.length || this.contentInWorktrees) return
    this.web.files.mount({ prefix: WORKTREES_PREFIX, dir: this.content, skip: 1 })
    this.contentInWorktrees = true
  }

  /**
   * The URL folders an epic folder's change is reported at, as the live client reads them (`SRV.servedPath()`):
   * `/`, and each worktree's, `<worktreesPath><w>/`, once worktrees are served
   * - read at each change:  a worktree made since is reported too
   */
  private contentAddresses(): string[] {
    const worktrees = this.worktrees.flatMap((folder) =>
      subfolders(folder).map((name) => `${urlPathOf(this.root, folder)}${encodeURIComponent(name)}/`)
    )
    return ["/", ...worktrees]
  }

  /** An epic folder's page's `SPELL_SERVER.file`:  its path from the epic folder;  `{}` for any other file. */
  private contentFileConfig(file: string): { file?: string } {
    if (!this.content || !SRV.pathInside(this.content, file)) return {}
    return { file: `/${relative(this.content, file).split(sep).map(encodeURIComponent).join("/")}` }
  }

  /**
   * What `served`'s page's `window.SPELL_SERVER` says of the worktrees;  `{}` before `serveWorktrees()`.
   * - `worktrees`:  the folder holding the page's worktree, else the first served;  `worktreesPath`:  its URL path
   * - in a worktree:  its `branch` and `worktree` name too (`worktreeOf()`)
   *   - an epic folder's page at `/worktrees/<w>/...`:  worktree `<w>`'s, as its address says
   */
  private worktreesConfig({
    file,
    path
  }: ServedFile): Partial<Record<"branch" | "worktree" | "worktrees" | "worktreesPath", string>> {
    if (!this.worktrees.length) return {}
    const name = this.content && SRV.pathInside(this.content, file) ? WORKTREE_ADDRESS.exec(path)?.[1] : undefined
    const at = name ? this.worktrees.map((each) => join(each, name)).find((each) => existsSync(each)) : file
    const folder = (at && this.worktrees.find((each) => SRV.pathInside(each, at))) ?? this.worktrees[0]!
    return { ...(at && worktreeOf(at, folder)), worktrees: folder, worktreesPath: urlPathOf(this.root, folder) }
  }

  /**
   * `page` with each CDN URL the settings give a local copy of (`"localCopies"`) pointing at that copy instead:
   * pages load offline.
   */
  withLocalCopies(page: string): string {
    return withLocalCopies(page, this.localCopies)
  }

  /**
   * `page` with the settings' page scripts (`"pageScripts"`) before its `</body>` (at its end without one):
   * each one whose file exists, unless `served`'s path is under one of its `skip` prefixes.
   * - The settings are read as the server starts;  the files at each page, so a build that lands meanwhile counts.
   * - The server knows nothing of what they are (the app's `spell-language.js`):  the paths come from the settings.
   * - a script a drawer replaces (`SRV.Drawer.replaces`) is left out of a page whose items that drawer takes are all
   *   filled in (`SRV.Drawings.fill()`):  spell's `spell-language.js`, on a page whose spell is drawn already
   * - each tag is marked `data-spell-page-script`:  the docs runtime patches a page in place only when every script
   *   on it is one it knows, and without the mark this one made every epic page reload on every edit (2026-10-25)
   */
  withPageScripts(page: string, served: ServedFile): string {
    const path = served.path.replace(WORKTREE_ADDRESS, "/")
    const filled = this.drawings.filledFor(served)
    const replaced = filled ? this.drawings.replacedScripts(filled) : new Set<string>()
    const tags = this.pageScripts
      .filter(
        ({ src, file, skip }) =>
          !replaced.has(src) &&
          !skip?.some((prefix) => path.startsWith(prefix)) &&
          (!file || existsSync(join(this.root, file)))
      )
      // marked, so a page patching itself in place knows the server added it (`PAGE_SCRIPT_ATTRIBUTE`)
      .map(({ src }) => `<script type="module" src="${src}" ${PAGE_SCRIPT_ATTRIBUTE}></script>\n`)
      .join("")
    if (!tags) return page
    const end = page.search(/<\/body>/i)
    return end < 0 ? page + tags : page.slice(0, end) + tags + page.slice(end)
  }

  /**
   * `page` as served from a worktree's address (`/worktrees/<w>/...`):  its root-path LOADS of a component set's address
   * (`<script src="/components/ui/_assets/site.js">`) under the worktree's address too (`withWorktreeLoads()`).
   * - so the page loads the worktree's site bundle, not this checkout's:  a tag new in the worktree is defined there
   *   (epic `epic-engine` r35:  `<ui-zoom>` on ui-zoom.html, whose head said `/components/ui/_assets/`)
   * - a page anywhere else:  as it is
   */
  withWorktreeLoads(page: string, served: ServedFile): string {
    const address = WORKTREE_ADDRESS.exec(served.path)?.[0]
    if (!address || !this.componentSets.length) return page
    return withWorktreeLoads(
      page,
      address.slice(0, -1),
      this.componentSets.map((set) => set.prefix)
    )
  }

  /**
   * The router handler:  a request at a worktree's component set address waits while that worktree's bundles build
   * (`worktreeBuildFor()`), at most `BUNDLE_WAIT_MS`.
   * - its pages too, not only a missing bundle file:  a page would otherwise load the worktree's OLD bundle
   */
  private waitForWorktreeBundles: Handler = async (request, _reply, next) => {
    if (request.method !== "GET" && request.method !== "HEAD") return next()
    const build = this.worktreeBuildFor(request.path)
    const match = build && WORKTREE_ADDRESS.exec(request.path)
    const inside = match ? request.path.slice(match[0].length - 1) : ""
    if (build && this.componentSets.some((set) => inside.startsWith(`${set.prefix}/`))) {
      build.repairIfMissing(inside)
      await build.untilBuilt()
    }
    next()
  }

  /**
   * The bundles' build of the worktree whose address URL path `path` is in (`/worktrees/<w>/...`);  else `undefined`.
   * - begun at the FIRST request at its address, a page of any kind (an epic page too, epic `epic-engine` P54;
   *   a component set's page before):  `spell bundle --stale`, with the WORKTREE's own `spell`, then watching its
   *   sources (`BundleBuild.watch()`)
   *   - a worktree's bundles are never committed, and only its own server built them before
   *   - its committed generated files (`SRV.BundleSpec.committed`:  the root catalog, the epics pack, spell-epic's
   *     docs bundle) are rebuilt there too, from its sources
   * - SIDE EFFECT:  live reload watches the worktree's sets and their bundle at its address from then on
   * - `lookOnly`:  the one begun already, if any;  begins none
   * - NEVER throws:  a worktree whose settings won't read builds nothing
   */
  worktreeBuildFor(path: string, { lookOnly = false }: { lookOnly?: boolean } = {}): BundleBuild | undefined {
    const match = WORKTREE_ADDRESS.exec(path)
    const name = match?.[1]
    if (!match || !name || name === "." || name === "..") return undefined
    const root = this.worktrees.map((each) => join(each, name)).find((each) => existsSync(join(each, "package.json")))
    if (!root) return undefined
    let build = this.worktreeBuilds.get(root)
    if (build || lookOnly) return build
    try {
      build = new BundleBuild({ root, live: () => this.web.live })
    } catch (error) {
      this.bundles.log.error(`can't read worktree ${name}'s settings:`, error)
      return undefined
    }
    this.worktreeBuilds.set(root, build)
    for (const set of build.sets) {
      const at = `${WORKTREES_PREFIX}${name}${set.prefix}`
      if (!isBeside(set.dir)) this.web.live?.watch(join(root, set.dir), { servedAt: at })
      if (!isBeside(set.assets)) this.web.live?.watch(join(root, set.assets), { servedAt: `${at}/${SET_ASSETS}` })
    }
    build.log.debug(`worktree ${name}`)
    return build.start().watch()
  }

  /**
   * The router handler for `POST STALE_API`:  a page found a stale generated file (`SPELL_SERVER.reportStale()`,
   * Spell UI's `<ui-root>` on a `StaleCatalogError`;  epic `epic-engine` P54).
   * - its checkout's bundles are checked again (`spell bundle --stale`):  the worktree's whose address the page is at,
   *   else this checkout's
   *   - ONE run however many pages ask:  while one runs, one more once it ends (`BundleBuild.checkAgain()`)
   *   - in a worktree it rebuilds the stale ones, and live reload brings the pages back;  this checkout, if it's the
   *     main one, writes nothing, and logs what to run
   * - answers `{ checking }`:  whether a checkout was found to check
   */
  private onStaleReport: Handler = (request, reply) => {
    const { path, tag, missing } = (request.body ?? {}) as { path?: unknown; tag?: unknown; missing?: unknown }
    const at = typeof path === "string" ? path : ""
    const isWorktree = WORKTREE_ADDRESS.test(at)
    const isNew = isWorktree && !this.worktreeBuildFor(at, { lookOnly: true })
    const build = isWorktree ? this.worktreeBuildFor(at) : this.bundles
    const what =
      typeof tag === "string" ? `<${tag}>${Array.isArray(missing) ? ` (no ${missing.join(", ")})` : ""}` : "a page"
    this.bundles.log.info(`${at || "a page"} found its catalog stale, at ${what}:  checking again`)
    // a build begun just now checks them anyway
    if (build && !isNew) build.checkAgain()
    reply.json({ checking: build !== undefined })
  }

  /** Add `add`'s fields to every page's `window.SPELL_SERVER`, from a route module;  returns `this`. */
  addPageConfig(add: PageConfig): this {
    this.pageConfigs.push(add)
    return this
  }

  /** its settings:  every installed repo's `"pageServer"` part, merged (`pageServerSettings()`) */
  settings(): PageServerSettings {
    return pageServerSettings(this.root)
  }

  /** import route module `path` (relative to the root) and run its `setup()`;  a failure is logged, not fatal */
  private async loadRoutes(path: string): Promise<void> {
    try {
      const module = (await import(pathToFileURL(join(this.root, path)).href)) as { default: RouteModule }
      await module.default.setup(this.routeContext())
    } catch (error) {
      this.log.error(`route module ${path} failed to load:`, error)
      this.failedRoutes.push({ path, error: error instanceof Error ? error.message : String(error) })
    }
  }

  /**
   * SIDE EFFECT:  every `/api` call no route answers gets a 503 naming the route modules that failed to load, and why
   * (epic `epic-engine` I515)
   * - added after every route module's routes, so it answers only what they left
   * - why:  a bare 404 for each call left the editor at "Loading editor...", saying nothing
   */
  private answerFailedRoutes(): void {
    const failed = this.failedRoutes.map(({ path, error }) => `${path}:  ${error}`).join(";  ")
    const error = `route modules failed to load (see .spell-server.log):  ${failed}`
    this.web.router.use("/api", (_request, reply) => reply.status(503).json({ error }))
  }

  /**
   * What a route module's `setup()` gets:  this server's router, guard, live reload ..., and its hooks.
   * - tests set a route module up by hand with it, on a server started with `routes: false`
   */
  routeContext(): RouteContext {
    return {
      root: this.root,
      router: this.web.router,
      guard: this.web.guard,
      live: this.web.live!,
      web: this.web,
      info: this.info,
      serveWorktrees: (...dirs) => void this.serveWorktrees(...dirs),
      serveContent: (dir) => void this.serveContent(dir),
      addPageConfig: (add) => void this.addPageConfig(add),
      // `SPELL_DRAWINGS=0`:  none, so every page draws as it did before (a before / after measure)
      ...(process.env.SPELL_DRAWINGS !== "0" && { drawings: this.drawings }),
      onListening: (start) => this.listenings.push(start),
      onStop: (stop) => this.stops.push(stop),
      addServerReport: (report) => this.reports.push(report)
    }
  }

  /**
   * The router handler for `GET SERVER_REPORTS_API`:  the servers route modules run, for `spell server start all`.
   * - A report that fails is left out:  a table row is never worth an error.
   */
  private onReportsAsked = async (_request: SRV.Request, reply: SRV.Reply): Promise<void> => {
    const asked = this.reports.map((report) =>
      Promise.resolve()
        .then(report)
        .catch(() => undefined)
    )
    reply.noStore().json((await Promise.all(asked)).filter(Boolean))
  }
}

/**
 * Folder `dir` as a URL path from `root`, ending `/`:  `/.claude/worktrees/` for `<root>/.claude/worktrees`.
 * - outside `root` (worktrees beside the repo):  its `../` path, as `LiveReload` reports a file there
 */
export function urlPathOf(root: string, dir: string): string {
  const inside = relative(root, dir).split(sep).map(encodeURIComponent).join("/")
  return `/${inside}${inside ? "/" : ""}`
}

/**
 * The code folder holding route module `file`:  the nearest `src/` above it (`<kit>/epic/src`), else its own folder.
 */
function codeFolderOf(file: string): string {
  const parts = file.split(sep)
  const src = parts.lastIndexOf("src")
  return src > 0 ? parts.slice(0, src + 1).join(sep) : dirname(file)
}

/** How long a stray page server has to end by itself before `SIGKILL`, ms (`PageServer.endStrays()`). */
const STRAY_STOP_MS = 10_000

/** `page/cli.ts`:  `spell server`. */
const CLI = fileURLToPath(new URL("./cli.ts", import.meta.url))

/** The kit this code is in:  its root, above `src/server/page/` (`refuseMixedCode()`). */
export const CODE_KIT = fileURLToPath(new URL("../../..", import.meta.url))

/** The server's folder, `src/server/`:  the code a page server runs. */
const SOURCE = fileURLToPath(new URL("..", import.meta.url))

/** `LoadedCode`'s hook, loaded first in a background server (epic `epic-engine` I309). */
const HOOK = fileURLToPath(new URL("../loadedCodeHook.ts", import.meta.url))

/** The kit's node settings (`tsconfig.node.json`), which `tsx` runs a background server under. */
const TSCONFIG = fileURLToPath(new URL("../../../tsconfig.node.json", import.meta.url))

/** Where worktrees are served, once a route module says where they are (`serveWorktrees()`). */
const WORKTREES_PREFIX = "/worktrees/"

/** A worktree's address, `/worktrees/<w>/...`:  `[1]` is `<w>`. */
const WORKTREE_ADDRESS = /^\/worktrees\/([^/]+)\//

/** Why a page server speaks plain HTTP only, by its certificate's state:  a line in its log. */
const PLAIN_HTTP_WHY: Record<Exclude<SRV.CertificateState, "ready">, string> = {
  "no-mkcert": "plain HTTP only:  HTTPS needs mkcert (brew install mkcert), then spell server certificate",
  missing: "plain HTTP only:  for HTTPS, run spell server certificate",
  uncovered: "plain HTTP only:  its certificate is out of date;  run spell server certificate",
  expired: "plain HTTP only:  its certificate is out of date;  run spell server certificate",
  untrusted: "plain HTTP only:  this computer doesn't trust its certificate yet;  run spell server certificate"
}

/** Port the page server asks for first:  `SPELL_SERVER_PORT`, else 4747 (the goals server's old port). */
export const DEFAULT_PORT = Number(process.env.SPELL_SERVER_PORT) || 4747

/** The variable that tells the editor (spell-app's `EditorServer`) its port:  a worktree's, from `SRV.PortBook`. */
const EDITOR_PORT_VARIABLE = "SPELL_EDITOR_PORT"

/**
 * The port the page server of checkout `root` asks for, when `wanted` is asked:  `wanted`, but never
 * `DEFAULT_PORT` in a worktree, nor for a project's `spaces` (0:  any free one).
 * - `DEFAULT_PORT` is the MAIN checkout's:  the Review side bar, `spell server url` and the openers expect main's
 *   pages there, and a worktree's are served under main's `/worktrees/<w>/` too
 * - before (epic `epic-engine` I276):  every checkout asked for it first, so a worktree's server started while main's
 *   was down took it, and kept it:  the side bar showed that worktree's pages, its `⎇ language` chip in the header
 * - a project's page server on the kit (`spaces`, not the kit's own):  4747 is Spell's
 * - another port asked for by hand (`--port 5000`) is kept, in a worktree too
 */
export function portFor(root: string, wanted: number, spaces?: string): number {
  if (wanted !== DEFAULT_PORT) return wanted
  if (spaces !== undefined) return 0
  const checkout = SRV.checkoutOf(root)
  return checkout?.worktree && checkout.root === resolve(root) ? 0 : wanted
}

/** The page server's own call:  its `ServerInfo` (`SRV.SERVER_API`). */
const SERVER_API = SRV.SERVER_API

/** Where a page tells of a stale generated file (`SPELL_SERVER.reportStale()`, `onStaleReport()`). */
const STALE_API = `${SERVER_API}/stale`

/** The servers route modules run, for `spell server start all`'s table (`ReportedServer`). */
export const SERVER_REPORTS_API = `${SERVER_API}/reports`

/**
 * `PageServer.start()` options.
 * - `port`:  wanted
 * - `routes`:  load route modules
 * - `pidFile`:  write the pid file
 */
export type StartOptions = { port?: number; routes?: boolean; pidFile?: boolean }

/**
 * Branch and worktree name of the worktree `file` is in, when it's in worktrees' folder `worktrees`;  else `{}`.
 * - cached per worktree:  every page served asks
 */
function worktreeOf(file: string, worktrees: string): { branch?: string; worktree?: string } {
  const inside = SRV.pathInside(worktrees, file)
  if (!inside) return {}
  const name = inside.split("/")[0]!
  const folder = join(worktrees, name)
  let found = WORKTREES.get(folder)
  // its name is its folder's, in the worktrees' folder
  if (!found) WORKTREES.set(folder, (found = { ...checkoutInfo(folder), worktree: name }))
  return found
}

/** The folders right inside `dir`, by name, but dot folders;  none when it can't be read. */
function subfolders(dir: string): string[] {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
      .map((entry) => entry.name)
  } catch {
    return []
  }
}

/** `worktreeOf()`'s cache, by worktree folder:  two worktrees folders may each hold a `<w>`. */
const WORKTREES = new Map<string, { branch?: string; worktree?: string }>()

/**
 * Folder of a component set's address served from its site bundle (`ComponentSet.assets`, `componentSetPath()`).
 * - exported for spell-epic's `EpicServer`, which serves the sets too
 */
export const SET_ASSETS = "_assets"

/** The home page's URL. */
export const DOCS_HOME = "/pages/index.html"

/**
 * Paths in the watched folders that live reload never reports:
 * a guide's `scripts/` and `experiments/` (their sources, their own tools' output).
 * - except an experiment's built bundle, `*.bundle.js`, which its guide loads:
 *   a rebuild hot-reloads the guide (the live client's `liveAction()`, epic `epic-workflow` P24)
 * - exported for spell-epic's `EpicServer`, which watches an epic folder too
 */
export const UNWATCHED = /(^|\/)scripts\/|(^|\/)experiments\/(?!(.*\/)?[^/]+\.bundle\.js$)/

/**
 * Folders the page server live-reloads when no settings part names any:  the docs areas.
 * - each relative to the checkout;  one it doesn't have is skipped
 * - the epic folder's (`epics` ...) are the epic folder's once it's served, which is watched whole
 *   (`serveContent()`):  named here for a checkout that still links them in
 */
const DEFAULT_WATCH = ["epics", "guides", "pages", "brand"]

/**
 * The URL path a component set's address serves, of the component sets `sets` (epic `people-and-orgs` P18);
 * else `undefined`.
 * - `/components/<set>/_assets/<x>` -> the set's site bundle (`assets`)
 *   - today Spell UI's site bundle, for every set (epic `epic-engine`)
 *   - the bundle then takes `/components/<set>/` as its site's root (the folder above its `_assets/`)
 * - `/components/<set>/<x>` -> its pages' folder (`dir`):  the set's pages, `__parts/` and `__data/`
 * - the same under `/worktrees/<w>/` (that worktree's set and bundle)
 *   - EXCEPT a folder outside the checkout (`../ui/docs`, `isBeside()`):  the MAIN checkout's, served at
 *     `/_beside/...` (`folderUrl()`), from a worktree's address too;  a worktree of every repo is epic `repo-split` P9's
 * - a `StaticHandler` overlay:  served only when the file is there, else the path as asked (a 404)
 */
export function componentSetPath(path: string, sets: readonly ComponentSet[]): string | undefined {
  const match = /^((?:\/worktrees\/[^/]+)?)(\/[^/]+\/[^/]+)(\/.*)$/.exec(path)
  const set = match && sets.find((each) => each.prefix === match[2])
  if (!match || !set) return undefined
  const [, base = "", , rest = "/"] = match
  const assets = rest.startsWith(`/${SET_ASSETS}/`)
  const folder = assets ? set.assets : set.dir
  return `${isBeside(folder) ? "" : base}${folderUrl(folder)}${assets ? rest.slice(SET_ASSETS.length + 1) : rest}`
}

/**
 * The URL path of the page that shows a component set's Spell site, for one of its site's addresses
 * (`ComponentSet.sitePage`, epic `editor` P43):  `/components/ui/button/api` => `/ui/docs/index.html`;  else
 * `undefined`.
 * - only for a path with no `.` in its last part, and not in the set's bundle (`_assets/`), data (`__data/`) or
 *   page parts:  a missing picture is still a 404
 * - a `StaticHandler` overlay, after `componentSetPath()`:  a real file or folder at the address wins
 * - the same under `/worktrees/<w>/`, as `componentSetPath()`
 */
export function componentSetSitePath(path: string, sets: readonly ComponentSet[]): string | undefined {
  const match = /^((?:\/worktrees\/[^/]+)?)(\/[^/]+\/[^/]+)(\/.*)$/.exec(path)
  const set = match && sets.find((each) => each.prefix === match[2])
  if (!match || !set?.sitePage) return undefined
  const [, base = "", , rest = "/"] = match
  if (/\/_|\.[^/]*$/.test(rest)) return undefined
  return `${isBeside(set.dir) ? "" : base}${folderUrl(set.dir)}/${set.sitePage}`
}

/**
 * `page` with each CDN URL of `copies` (the settings' `"localCopies"`:  CDN URL => local URL) pointing at its local
 * copy instead, so it loads offline.
 * - for every page server:  this one's `withLocalCopies()`, spell-epic's `EpicServer`
 */
export function withLocalCopies(page: string, copies: Record<string, string>): string {
  return Object.entries(copies).reduce((html, [cdn, local]) => html.replaceAll(cdn, local), page)
}

/**
 * `page` (served at worktree address `address`, `/worktrees/<w>`) with its root-path LOADS of component set
 * addresses `prefixes` (`/components/ui`) under that address:  `src="/components/ui/_assets/site.js"` =>
 * `src="/worktrees/<w>/components/ui/_assets/site.js"`.
 * - loads only:  `src`, `source`, `poster`, and a `<link>`'s `href`;  a link (`<a href>`) the live client lays under the
 *   address as it's clicked (`worktreeHref()`)
 * - never inside `<script>` or `<style>`:  a docs example's markup stays as written
 * - a relative load (`_assets/site.js`) needs none of this:  it resolves under the address already
 */
export function withWorktreeLoads(page: string, address: string, prefixes: readonly string[]): string {
  if (!prefixes.length) return page
  const sets = prefixes.map((prefix) => escapeRegExp(prefix)).join("|")
  const load = new RegExp(`(\\s(?:src|source|poster)=")(${sets})(?=/)`, "g")
  const linkHref = new RegExp(`(\\shref=")(${sets})(?=/)`, "g")
  const under = (_whole: string, start: string, prefix: string) => `${start}${address}${prefix}`
  const tags = (part: string) =>
    part.replace(START_TAG, (tag: string, name: string) => {
      const loaded = tag.replace(load, under)
      return name.toLowerCase() === "link" ? loaded.replace(linkHref, under) : loaded
    })
  const out: string[] = []
  let last = 0
  for (const body of page.matchAll(SCRIPT_OR_STYLE_BODY)) {
    out.push(tags(page.slice(last, body.index)), body[0])
    last = body.index + body[0].length
  }
  out.push(tags(page.slice(last)))
  return out.join("")
}

/** A start tag:  `[1]` its name;  attribute values may hold `>`. */
const START_TAG = /<([a-zA-Z][\w-]*)(?:[^>"]|"[^"]*")*>/g

/** A `<script>` or `<style>` element's BODY (its start tag is a tag like any other, its text never touched). */
const SCRIPT_OR_STYLE_BODY = /(?<=<(?:script|style)\b(?:[^>"]|"[^"]*")*>)[\s\S]*?(?=<\/(?:script|style)\s*>)/gi

/**
 * The URL path an ENGINE ROUTE of `routes` serves from in this checkout;  else `undefined`.
 * - e.g. `/_epic/assets/<x>` => `/engine/assets/<x>`, for the route `["/_epic/assets/", "/engine/assets/"]`
 * - from a worktree's address too (`/worktrees/<w>/templates/<x>`):  ONE copy, this checkout's
 *   - a worktree's pages' `../templates/` leads there
 * - the routes:  the settings' `"engineRoutes"` (`engineRoutes()`);  e.g. the epic engine's, at the routes its own
 *   server serves it at too (epic `epic-eject` P7)
 * - a `StaticHandler` overlay:  served only when the file is there
 */
export function engineRoutePath(path: string, routes: readonly EngineRoute[]): string | undefined {
  const route = routes.find(([prefix]) => path.startsWith(prefix))
  if (route) return `${route[1]}${path.slice(route[0].length)}`
  const inWorktree = /^\/worktrees\/[^/]+(\/.*)$/.exec(path)?.[1]
  return inWorktree && engineRoutePath(inWorktree, routes)
}

/**
 * Branch and worktree name of the checkout at `root`, when git knows.
 * - `worktree`:  when `root` is a worktree's own folder (`SRV.checkoutOf()`)
 */
function checkoutInfo(root: string): { branch?: string; worktree?: string } {
  const branch = SRV.Git.out(["rev-parse", "--abbrev-ref", "HEAD"], root)
  const found = SRV.checkoutOf(root)
  const worktree = found?.root === resolve(root) ? found.worktree : undefined
  return { ...(branch && { branch }), ...(worktree && { worktree }) }
}

/** A `Mount.hashed` that takes no name. */
const NO_NAMES = /(?!)/

/**
 * The hashed names of the bundles the checkout at `root` builds and never commits (`SRV.Bundle.specs()`:  Spell UI's
 * site bundle, `ui/site/_assets/`), as `Mount.hashed`:  for the checkout's own mount (`own`), and for every worktree's
 * at `/worktrees/<w>/` (`worktrees`).
 * - NEVER a committed bundle's (the docs bundle, the epics pack):  their names carry no hash, so a year would be stale
 * - NEVER throws:  settings that won't read have none
 */
function builtNames(root: string): { own: RegExp; worktrees: RegExp } {
  let folders: string[] = []
  try {
    folders = SRV.Bundle.all(root)
      .filter((bundle) => !bundle.spec.committed)
      .map((bundle) => relative(root, bundle.outputDir).split(sep).join("/"))
      .filter((folder) => folder && !folder.startsWith(".."))
  } catch {
    // no bundles to mark:  everything is checked each time
  }
  if (!folders.length) return { own: NO_NAMES, worktrees: NO_NAMES }
  return { own: SRV.hashedIn(...folders), worktrees: SRV.hashedIn(...folders.map((folder) => `*/${folder}`)) }
}
