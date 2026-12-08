/**
 * What the editor passes on to the PAGE server, by path prefix:  ONE list for both ways the editor is served.
 * - in a checkout, vite's dev server proxies them (`pageServerProxy()`, in the app's build folder's `vite.shared.ts`)
 * - in an npm install of `spell`, the built editor's own small server does (`EditorServer`'s `serveBuilt()`;
 *   epic `repo-split` P26)
 * - NEVER imports anything:  vite's configs load it.
 */

/**
 * The prefixes, first match wins:  `/api/places` before `/api`.
 * - `/api/places`:  every project data folder, the page server's write token added (`TOKEN_PREFIXES`)
 * - `/api/rooms`:  a space's live rooms, websockets, the token added too:  a page in the editor joins one as this
 *   machine's person, with no sign-in, as it writes a data folder (epic `mockup` T48, Checkers)
 * - `/api`:  the app's API, and its websockets (live rooms, live reload)
 * - `/spaces`:  a project's files, by their URL (`/spaces/<project>/<file>`, `SP.SpellUrls`)
 * - `/element`:  `<spell-viewer>` / `<spell-editor>`'s bundles, for the demo pages
 * - `/components`:  Spell UI's component pages and their images, which a notebook links and shows
 *   (`@spell/guides/SpellUI/Avatar/Usage.spell`, epic `notebook` P10)
 * - `/epics`, `/_epic`:  the epic pages and their engine's files:  the theme editor previews one
 *   (`<ThemeEditorPage>`, epic `debut` P24)
 */
export const PAGE_SERVER_PREFIXES = [
  "/api/places",
  "/api/rooms",
  "/api",
  "/spaces",
  "/element",
  "/components",
  "/epics",
  "/_epic"
] as const

/** The prefixes whose requests carry the page server's write token (`SERVER_TOKEN_HEADER`). */
export const TOKEN_PREFIXES: readonly string[] = ["/api/places", "/api/rooms"]

/** The prefixes whose websockets are passed on too. */
export const WEBSOCKET_PREFIXES: readonly string[] = ["/api/rooms", "/api"]

/** The header the page server's guard reads its write token from (`SRV.Guard`). */
export const SERVER_TOKEN_HEADER = "x-server-token"

/**
 * Which of the editor's pages a browser opening `url` gets (epic `spell-main` P3:  one address, one page):
 * - `index.html`, the editor, for every `/run/<project>...` address, however it's opened:  a new tab, a typed address,
 *   a bookmark, a reload, Back, a duplicated tab, a private window.  Run is the editor's, menus and all.
 * - `preview.html`, Preview, for `/preview/<project>[/<site address>]`:  the project's app alone, nothing of Spell
 *   round it (the editor's Run › Preview opens it;  the project card's "Update picture" runs it).
 * - an org's or an org group's address alone (epic `editor` P47, Q99), as `folders` say (spaces' `orgGroupFolders()`):
 *   - `/@acme/org-spell`:  `preview.html` when the group holds its own page, a project named `home`, which Preview
 *     runs, the address kept;  else `index.html`, whose `<GroupPage>` shows the group
 *   - `/run/@acme/org-spell`:  the editor, as every `/run/` address
 *   - `/@acme`, an org alone:  `index.html`, the org's page;  nothing runs at an org's address
 * - `url`:  the path, and its query if any;  the query never changes the page (`?editor`, from before, is ignored:
 *   the editor takes it off its address).
 * - An old Preview link, `/run/...?preview`, is sent on to `/preview/...` first (`previewRedirectFor()`).
 * - The built editor's server (`EditorServer.builtServer()`) and the dev server (`previewPageInDev()`, the app's
 *   `vite.config.ts`) both ask it, so they send the same page for an address.
 * - REJECTED:  a per-tab note of "this tab was the editor" in session storage (epic `editor` I364, I327,
 *   `system-page` I39):  every way of loading a `/run/` address without that tab's note got a slim-bar run page.
 */
export function editorPageFor(url: string, folders: GroupFolders = NO_GROUPS): EditorPage {
  const queryAt = url.indexOf("?")
  const pathname = queryAt < 0 ? url : url.slice(0, queryAt)
  if (PREVIEW_ADDRESS.test(pathname)) return "preview.html"
  const address = ORG_ADDRESS.exec(pathname)
  if (address?.[2] && folders.hasOwnPage(safelyDecoded(address[1]!))) return "preview.html"
  return "index.html"
}

/**
 * Where an old Preview link is sent:  `/run/<project>/films?preview` => `/preview/<project>/films`, the site's own
 * query kept, `preview` taken out;  `undefined` for any other address.
 * - Preview's links were `/run/...?preview` before it had its own address (epic `editor` I327).
 */
export function previewRedirectFor(url: string): string | undefined {
  const queryAt = url.indexOf("?")
  if (queryAt < 0) return undefined
  const pathname = url.slice(0, queryAt)
  if (!RUN_ADDRESS.test(pathname)) return undefined
  const parts = url.slice(queryAt + 1).split("&")
  const others = parts.filter((part) => part !== PREVIEW_QUERY && !part.startsWith(`${PREVIEW_QUERY}=`))
  if (others.length === parts.length) return undefined
  const query = others.filter(Boolean).join("&")
  return `${PREVIEW_PREFIX}${pathname.slice(RUN_PREFIX.length)}${query ? `?${query}` : ""}`
}

/** Preview's address prefix:  `/preview/<project>/<site address>`. */
export const PREVIEW_PREFIX = "/preview/"

/** Run's address prefix, the editor's. */
const RUN_PREFIX = "/run/"

/** The query an old Preview link carries:  `/run/...?preview`. */
const PREVIEW_QUERY = "preview"

/** What `editorPageFor()` asks of an org group's address on disk:  spaces' `OrgGroupFolders`. */
export type GroupFolders = {
  /** is it an org's group, a folder of projects */
  isGroup: (group: string) => boolean
  /** does it hold its own page, a project named `home` */
  hasOwnPage: (group: string) => boolean
}

/** No org groups at all:  `editorPageFor()`'s default. */
const NO_GROUPS: GroupFolders = { isGroup: () => false, hasOwnPage: () => false }

/** An org's address alone, `/@acme`, or an org group's, `/@acme/org-spell`:  a slash after it or not. */
const ORG_ADDRESS = /^\/(@[^/]+(\/[^/]+)?)\/?$/

/** `part` decoded;  as it is, when it won't decode. */
function safelyDecoded(part: string): string {
  try {
    return decodeURIComponent(part)
  } catch {
    return part
  }
}

/** One of the editor's pages, a file at its build's root. */
export type EditorPage = "index.html" | "preview.html"

/** A Run address:  `/run/`, then a project's. */
const RUN_ADDRESS = /^\/run\/[^/]/

/** A Preview address:  `/preview/`, then a project's. */
const PREVIEW_ADDRESS = /^\/preview\/[^/]/
