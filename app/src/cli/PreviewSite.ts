import { spawn } from "child_process"
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "fs"
import { dirname, join, resolve } from "path"

import { SRV } from "spell/server"
import environment from "spell/app/spaces/server/node/environment"
import * as projectUtils from "spell/app/spaces/server/node/projects/project-utils"
import { ProjectDrafts } from "spell/app/spaces/server/node/projects/ProjectDrafts"
import { SP } from "spell/parser/spell"
import { CLI } from "spell/app/cli"

/**
 * The editor's STATIC build, the public preview (epic `debut` P9):  the editor as plain files, which any web host
 * serves, with no server behind it.
 * - `build()` writes it into `folder` (`app/dist-static/`):
 *   1. the editor, built by Vite in its static mode (`vp build --mode static`):
 *      the page reads `isStaticBuild`, hides what needs a server, and answers its files from the build (`StaticFiles`, in the app)
 *   2. the projects it shows, the examples and the guides (`PREVIEW_GROUPS`):
 *      whatever's there as it builds, compiled first (`spell compile --stale`)
 *   3. what the page server would have answered for them, as files:
 *      - each group's list:  `api/projects/list/<group>.json`;  every other group's, empty
 *      - each project's index:  `api/projects/index/<project>.json`
 *      - its files and what spell built of them:  `spaces/<project>/<file>`, as the page server's URLs have them
 *      - the projects they import too, e.g. a library
 *   4. every unknown page sent to the editor's page, for the hosts that read these:
 *      - `404.html`, a copy of `index.html` (GitHub Pages)
 *      - `_redirects`, the editor's routes to `index.html`, `/run/` among them;  `/preview/` to Preview's page,
 *        `preview.html` (Netlify, Cloudflare Pages)
 * - `serve()` shows it as a host would:  the files as they are, Preview's page for `/preview/...`, the editor's page
 *   for every other page.
 * - NOT the editor's Preview, though both say "preview":  this is the whole editor, read-only, on a plain web host;
 *   the editor's Preview (`/preview/<project>`, Run › Preview) is one project's app alone, which this build serves too.
 * - `buildViewer()` writes `<spell-viewer>` ALONE, run mode only, and a few projects, into a site of your own
 *   (spell.app's page, epic `repo-split` P25):  no lists, and no editor unless asked (`<spell-editor static>`).
 * - Builds only:  no deploy yet (epic `debut` Q6).
 * - Node only;  a part of `spell app preview` (`previewCommand.ts`).
 */
export class PreviewSite {
  /** where the build goes */
  readonly folder: string

  constructor(folder: string = STATIC_FOLDER) {
    this.folder = folder
  }

  ////////////////
  // ## Building
  ////////////////

  /**
   * Build the editor into `folder`, then the projects it shows -- see the class.
   * - SIDE EFFECT:  `folder` is emptied first;  the projects are compiled where they're out of date.
   * - Returns what it wrote:  the projects, by group.
   * - throws `CLI.CliError` if Vite's build fails, with what it said
   */
  async build(session: CLI.CliSession): Promise<PreviewContents> {
    await this.buildEditor()
    const groups = await this.groupsToShow()
    const projectIds = Object.values(groups).flat()
    if (projectIds.length) await CLI.compileCommand(session, projectIds, { stale: true })
    for (const [group, ids] of Object.entries(groups)) await this.writeGroup(group, ids)
    for (const group of this.groupsNotShown(groups)) this.writeJSON(SP.SpellUrls.LIST + group, [])
    const written = new Set<string>()
    for (const projectId of projectIds) await this.writeProject(projectId, written)
    this.writeFallbacks()
    return { groups, imported: [...written].filter((projectId) => !projectIds.includes(projectId)) }
  }

  /**
   * Write `<spell-viewer>` and projects `projectIds` into `folder`, for a page there to run them,
   * with no editor and no server:  `<spell-viewer project="@spell/examples/Solitaire">`.
   * 1. the element, built (`yarn build:element`), then copied to `<folder>/element/`,
   *    where its page loads it from:  `<script type="module" src="/element/spell-viewer.js">`
   *    - but not what it never loads (`VIEWER_LEAVES_OUT`):  source maps, the editor and CodeMirror
   *    - `withEditor`:  `<spell-editor>` and CodeMirror too (`EDITOR_LEAVES_OUT`), for `<spell-editor static>`,
   *      loaded from `/element/spell-editor.js`
   * 2. each project, compiled where it's out of date:  its files and build at `<folder>/spaces/<project>/`,
   *    where the viewer reads them, as `build()` writes them;  and the projects it imports
   *    - `withEditor`:  its index too, `api/projects/index/<project>.json`, which the editor opens it from
   * - The page server's paths, from the site's root:  so the site is a domain's own (`https://spell.app`).
   * - SIDE EFFECT:  replaces `element/` and each project's folder;  the rest of `folder` is the site's own, untouched.
   * - `build: false`:  the element's last build as it is, not built again (`spell site write --no-build`)
   * - Returns the projects written, imported ones too.
   * - throws `CLI.CliError` if the element's build fails, with what it said
   */
  async buildViewer(
    session: CLI.CliSession,
    projectIds: string[],
    { withEditor = false, build = true }: { withEditor?: boolean; build?: boolean } = {}
  ): Promise<string[]> {
    if (build || !existsSync(join(ELEMENT_FOLDER, "spell-viewer.js"))) await this.runYarn(["build:element"])
    const element = join(this.folder, VIEWER_FOLDER)
    rmSync(element, { recursive: true, force: true })
    const leavesOut = withEditor ? EDITOR_LEAVES_OUT : VIEWER_LEAVES_OUT
    copyFiles(ELEMENT_FOLDER, element, (path) => !leavesOut.some((pattern) => pattern.test(path)))
    rmSync(join(this.folder, SP.SpellUrls.INDEX), { recursive: true, force: true })
    await CLI.compileCommand(session, projectIds, { stale: true })
    const written = new Set<string>()
    for (const projectId of projectIds) await this.writeProject(projectId, written, { withIndex: withEditor })
    return [...written]
  }

  /** Vite's build of the editor, in its static mode, into `folder`. */
  private async buildEditor(): Promise<void> {
    rmSync(this.folder, { recursive: true, force: true })
    await this.runYarn(["vp", "build", "--mode", STATIC_MODE, "--outDir", this.folder, "--emptyOutDir"])
    this.fixStaticLinks()
  }

  /**
   * Run `yarn <args>` in the app's build folder, quietly.
   * - throws `CLI.CliError` if it fails, with the end of what it said
   */
  private runYarn(args: string[]): Promise<void> {
    return new Promise((done, fail) => {
      const child = spawn("yarn", args, { cwd: APP_FOLDER, stdio: ["ignore", "pipe", "pipe"] })
      let output = ""
      for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => (output += String(chunk)))
      child.once("error", (error) => fail(new CLI.CliError(`couldn't run yarn:  ${error.message}`)))
      child.once("exit", (code) => {
        if (code === 0) done()
        else fail(new CLI.CliError(`\`yarn ${args.join(" ")}\` failed (exit ${code}):\n${output.slice(-4000)}`))
      })
    })
  }

  /**
   * The editor page's links into the app's `static/` folder (Lato, the icon), which Vite leaves as they
   * are:  copied in, and linked from the site's root, so every page of the editor finds them.
   */
  private fixStaticLinks(): void {
    for (const name of STATIC_ASSETS) {
      cpSync(join(APP_FOLDER, "static", name), join(this.folder, "static", name), { recursive: true })
    }
    const page = join(this.folder, PAGE)
    writeFileSync(page, readFileSync(page, "utf8").replaceAll(`"../static/`, `"/static/`))
  }

  /** The projects of each group in `PREVIEW_GROUPS` that's there, by group:  `[]` for one that has none yet. */
  private async groupsToShow(): Promise<Record<string, string[]>> {
    const groups: Record<string, string[]> = {}
    for (const group of PREVIEW_GROUPS) {
      groups[group] = (await projectUtils.getProjectList(group)).map(({ path }) => path)
    }
    return groups
  }

  /**
   * Every other group spell knows, e.g. `owen@spell`:  each listed empty, so the editor reads none there,
   * without a 404 in the browser's console.
   */
  private groupsNotShown(groups: Record<string, string[]>): string[] {
    return Object.keys(SP.SpellSetup.projectRoots).filter((group) => !(group in groups))
  }

  /** Group `group`'s list, as `GET /api/projects/list/<group>` answers it. */
  private async writeGroup(group: string, projectIds: string[]): Promise<void> {
    const list = projectIds.length ? await projectUtils.getProjectList(group) : []
    this.writeJSON(SP.SpellUrls.LIST + group, list)
  }

  /**
   * Project `projectId`'s index, its files and what spell built of them;  then each project it imports, once.
   * - Its index as the page server answers it, without writing its project file (`saving: "if it has one"`):
   *   unless `withIndex` is `false`, for `<spell-viewer>` alone, which never reads it.
   * - Its folder's files, then its build folder's over them:  their URLs sit side by side (`/spaces/<project>/`).
   * - SIDE EFFECT:  what was in its folder before is gone.
   */
  private async writeProject(
    projectId: string,
    written: Set<string>,
    { withIndex = true }: { withIndex?: boolean } = {}
  ): Promise<void> {
    if (written.has(projectId)) return
    written.add(projectId)
    const index = await projectUtils.getIndex(projectId, { saving: "if it has one" })
    if (withIndex) this.writeJSON(SP.SpellUrls.INDEX + projectId, index)

    const source = SP.SpellLocation.getProjectLocation(projectId).serverPath
    const target = join(this.folder, SP.SpellUrls.SPACES, projectId)
    rmSync(target, { recursive: true, force: true })
    copyFiles(source, target)
    const built = projectUtils.buildFolderFor(source)
    if (built !== source && existsSync(built)) copyFiles(built, target)

    for (const { path } of index.imports) {
      if (SP.SpellLocation.isAddress(path)) {
        await this.writeProject(SP.SpellUrls.split(path).projectId, written, { withIndex })
      }
    }
  }

  /** `value` as JSON, where the static build reads API URL `url`:  `<url>.json` (`StaticFiles`, in the app). */
  private writeJSON(url: string, value: unknown): void {
    const file = join(this.folder, `${url}${BUILT_DATA_SUFFIX}`)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`)
  }

  /** Every unknown page to the editor's page, for the hosts that read these files -- see the class. */
  private writeFallbacks(): void {
    copyFileSync(join(this.folder, PAGE), join(this.folder, "404.html"))
    const rules = [
      ...(existsSync(join(this.folder, PREVIEW_PAGE)) ? [`${PREVIEW_ROUTE}  /${PREVIEW_PAGE}  200`] : []),
      ...EDITOR_ROUTES.map((route) => `${route}  /${PAGE}  200`)
    ]
    writeFileSync(join(this.folder, "_redirects"), `${rules.join("\n")}\n`)
  }

  ////////////////
  // ## Serving
  ////////////////

  /**
   * Serve `folder` as a host would, on loopback:  its files as they are;  `/preview/...`, Preview's page;  any other
   * page, the editor's page.
   * - A file's path (under `FILE_PREFIXES`:  `/api/`, `/spaces/` ...), not there:  a 404, as a host answers it --
   *   the editor reads a list the build has none of as empty.
   *   - The editor's own pages hold file names too (`/edit/@spell/examples/x/x.spell`):  so by where, not by a dot.
   * - `port`:  default `PREVIEW_PORT`, else any free one.
   * - Resolves its URL and server, listening.
   * - throws `CLI.CliError` if there's no build:  `spell app preview build` first
   */
  async serve({ port = PREVIEW_PORT }: { port?: number } = {}): Promise<{ url: string; server: SRV.WebServer }> {
    if (!existsSync(join(this.folder, PAGE))) {
      throw new CLI.CliError(`no static build in ${this.folder} -- \`spell app preview build\` first`)
    }
    const server = new SRV.WebServer({ mounts: [{ prefix: "/", dir: this.folder }] })
    server.fallback.get("*", async (request, reply, next) => {
      if (FILE_PREFIXES.some((prefix) => request.path.startsWith(prefix))) return next()
      const preview = request.path.startsWith(PREVIEW_ROUTE.slice(0, -1)) && existsSync(join(this.folder, PREVIEW_PAGE))
      await reply.type("text/html; charset=utf-8").sendFile(join(this.folder, preview ? PREVIEW_PAGE : PAGE))
    })
    const { url } = await server.listen({ port })
    return { url: `${url}/`, server }
  }
}

/** What `PreviewSite.build()` wrote:  each group's projects, and the projects they import from elsewhere. */
export type PreviewContents = {
  /** the projects of each group shown, by group */
  groups: Record<string, string[]>
  /** projects from other groups they import, e.g. a library's */
  imported: string[]
}

/** The groups the static build shows:  the examples and the guides, whatever's in them as it builds. */
export const PREVIEW_GROUPS = ["@spell/examples", "@spell/guides"]

/** The app's build folder:  Vite's root. */
const APP_FOLDER = resolve(environment.repoDir, "app")

/** Where the static build goes:  `app/dist-static/` (git-ignored). */
export const STATIC_FOLDER = join(APP_FOLDER, "dist-static")

/** `<spell-viewer>`'s build, `yarn build:element`'s. */
const ELEMENT_FOLDER = join(APP_FOLDER, "dist-element")

/** Where `buildViewer()` puts it in a site:  `/element/`, where the page server serves it too. */
const VIEWER_FOLDER = "element"

/**
 * What `buildViewer({ withEditor })` leaves out of the element's build, by path in it:  what the page never loads.
 * - source maps
 * - NOT `<spell-code>` (`spell-code.js`):  a site's page shows its own Spell with it, in the bubbly look
 *   (spell.app's sample, epic `repo-split` P25);  its parser chunk loads only when one is on the page
 */
const EDITOR_LEAVES_OUT = [/\.map$/]

/**
 * What `buildViewer()` leaves out with no editor:  `EDITOR_LEAVES_OUT`, and `<spell-editor>`, CodeMirror among it --
 * `<spell-viewer>` loads it only for one inside it.
 */
const VIEWER_LEAVES_OUT = [...EDITOR_LEAVES_OUT, /^\/spell-editor[-.]/]

/** Vite's mode for the static build:  the app's `STATIC_MODE` (`spell/app/app/static/staticBuild`), copied. */
const STATIC_MODE = "static"

/** End of the files written for the API's lists and indexes:  the app's `BUILT_DATA_SUFFIX` (`StaticFiles`). */
const BUILT_DATA_SUFFIX = ".json"

/** The editor's page, at the build's root. */
const PAGE = "index.html"

/** Preview's page, at the build's root:  the editor's `/preview/<project>` (spaces' `editorPageFor()`). */
const PREVIEW_PAGE = "preview.html"

/** Preview's route, for `_redirects`, first:  its page, `PREVIEW_PAGE`. */
const PREVIEW_ROUTE = "/preview/*"

/** The editor's routes, for `_redirects`:  the app's `ROUTES` (`routes.tsx`). */
const EDITOR_ROUTES = ["/edit/*", "/design/*", "/run/*"]

/** Where the build's files are:  a path under one of these, not there, is a 404, never the editor's page. */
const FILE_PREFIXES = ["/api/", "/spaces/", "/assets/", "/static/"]

/** Folders of the app's `static/` the editor links:  its page's sheets and fonts, and Spell's icon. */
const STATIC_ASSETS = ["lato", "favicon"]

/** `spell app preview serve`'s port, unless told one:  beside the page server's 4747. */
export const PREVIEW_PORT = 4848

/**
 * Copy folder `from`'s files into `to`, recursively, but no hidden ones (`.DS_Store`, `.git`),
 * and never a project's private folders, its drafts and versions (`ProjectDrafts`, epic `editor` P24).
 * - `keep`:  which others to copy, by path in `from` (`/spell-viewer.js`);  default all
 */
function copyFiles(from: string, to: string, keep: (path: string) => boolean = () => true): void {
  mkdirSync(to, { recursive: true })
  for (const name of readdirSync(from)) {
    if (name.startsWith(".") || ProjectDrafts.isPrivatePath(name)) continue
    cpSync(join(from, name), join(to, name), {
      recursive: true,
      filter: (path) => {
        const inside = path.slice(from.length)
        return !/\/\./.test(inside) && keep(inside)
      }
    })
  }
}
