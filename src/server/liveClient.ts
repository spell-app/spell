/**
 * The browser side of a `WebServer` with live reload:  runs in every page it serves, from `/api/server/live.js`.
 * - MUST stay self-contained:  it's served as `(${liveClient})()`, so it can't use imports or module helpers
 *   - the helpers it calls (`forVsCode()`, `liveAction()`, `servedPath()`, `worktreeHref()`, `reloadGate()`) are
 *     served beside it
 *     (`liveClientScript()`), so tests can call them too
 */
// types only:  erased, so the served function stays self-contained
import type { SiteTab } from "spell/server/site/site.types"

/**
 * What a served page knows about its server:  `window.SPELL_SERVER`, injected before `</head>`.
 * - `token`:  this run's write token (see `Guard`)
 * - `events`:  URL path of the live-reload websocket (`LiveReload.events`)
 * - `run`:  the server run that served the page (`LiveReload.run`):
 *   a socket that says `hello` from another run means the server restarted;  the page takes the new run's token,
 *   and reloads only when code it runs changed (epic `epic-engine` I293)
 * - `file`:  URL path of the FILE served, e.g. `/guides/solid/index.html` for `/guides/solid/`
 * - `etag`:  the file's `ETag` when served, for `If-Match` on edits
 * - `source`:  the served file's absolute path on disk, e.g. `/Users/x/spell-app.epics/guides/solid/index.html`
 *   - what the site header's "open in VS Code" opens (`SiteHeader.sourceFile`)
 *   - `root` + `file` isn't always it (epic `epic-engine` I42):
 *     an epic folder's page (`file` is from the epic folder), a worktree's on the main checkout's server,
 *     spell-epic's server's `/r/<repo>/...`
 * - `root`:  absolute folder served
 * - `branch` / `worktree`:  of that checkout, when known
 * - `editPage`, `saveFile`, `readPage`, `takeScroll`:  added by `liveClient()`
 *   - `readPage()`:  the page's file as served NOW (`PageSource`):  the docs runtime's baseline for in-place updates
 *   - `takeScroll()`:  the scroll position a live reload saved, once
 *     - the docs runtime restores it itself, after its folds and definitions settle;
 *       else the client does, on `load`
 * - `reload()`, `reloadNow()`:  added by `liveClient()`:  reload, keeping the scroll, the new page held behind the old one
 *   until it's ready (`holdReveal()`)
 *   - `reload()`:  QUIETLY (epic `epic-engine` I172):  at once, held and cross-faded, unless the reader is typing in a
 *     field;  then once the field loses the focus (or the page goes out of sight);  for a page whose own hot
 *     reload failed half way (Spell UI's `PackHotSwap`)
 *   - `reloadNow()`:  now, whatever the reader is doing
 * - `reveal(settle?)`, `revealAfter(ready)`:  added by `holdReveal()`:  a live reload's new page waits behind the old
 *   one until it's ready
 *   - `reveal()`:  it's ready:  show it (a short cross-fade) once every `revealAfter()` promise has settled and its
 *     `<ui-root>`s are ready;  `settle()` runs just before.  The docs runtime calls it once it has landed, else the
 *     client on `load`
 *   - `revealAfter(ready)`:  wait for `ready` too (Spell UI's site:  its layout mounted);  call it before `load`
 * - `etag` follows the page:  an in-place update (`PageChange`) moves it to the new version's
 * - `staleReport`:  URL path the page tells of a stale generated file at (the page server's `STALE_API`);
 *   `reportStale(cause)`, added by `liveClient()` when it's there:  Spell UI's `<ui-root>` calls it on a stale catalog
 *   (`StaleCatalogError`), ONCE a page, with the write token;  the server rebuilds it in a worktree (epic
 *   `epic-engine` P54), and live reload brings the page back
 */
export type ServerConfig = {
  port: number
  token: string
  events: string
  run?: string
  file: string
  source?: string
  etag?: string
  root?: string
  branch?: string
  worktree?: string
  /**
   * the folder holding this page's worktree, served at `/worktrees/<w>/` on the main checkout's server,
   * else the first such folder (`PageServer.serveWorktrees()`)
   */
  worktrees?: string
  /**
   * that folder as a URL path from the server's root, e.g. `/.claude/worktrees/`
   * - live reload reports a worktree's changes under it (`servedPath()`;  epic `epic-eject` P7)
   */
  worktreesPath?: string
  edit?: string
  staleReport?: string
  /**
   * the site header's tabs, in order:  the page server's settings' `"siteTabs"` (`SiteHeader.tabs`);
   * none:  the header shows none
   */
  siteTabs?: SiteTab[]
  /**
   * airplane mode is on:  Owen works with no Claude, everything waits for `/airplane land`
   * (epics' `AirplaneMode`, told by its route module)
   */
  airplane?: boolean
  /**
   * the name the person at this machine's keyboard goes by on the epics;  absent when nobody said and git has none
   * (epics' `EpicHome.person()`, told by its route module)
   */
  person?: string
  /**
   * the server keeps the person's preferences at `/api/prefs` (`ServerPlace`'s protocol):  spell-app's spaces answer
   * it, and say so through their route module;  absent:  nothing answers there (spell-epic's own server, a demo
   * check's), so a page keeps them in the browser (Spell UI's `ThemePreference.keptIn`)
   */
  prefs?: boolean
  /**
   * this page's own file is in the page server's writable folders (`"writable"`):  its page editor may save it, so
   * the docs runtime lets its text be edited in place (epic `epic-engine` P60)
   */
  writable?: boolean
  /**
   * the live channel is open:  set by `liveClient()` as its socket opens and closes
   * - a page that falls back on a slow poll polls only while it isn't (`isLiveChannelOpen()`)
   */
  connected?: boolean
  /**
   * send event `event`, with JSON `data`, to the server on the live channel:  set by `liveClient()` as its socket opens
   * (epic `data` P60);  `false` when it isn't open, and nothing went
   * - the server hands it to whoever hears that event (`LiveReload.hear()`):  the places' watches, `place-watch`
   * - each opening, a reconnect too, fires `spell-server:live-open` on `window`:  what a page asked of the last socket is
   *   gone with it, so it asks again
   */
  sendLive?: (event: string, data: unknown) => boolean
  editPage?: (edit: PageEdit) => Promise<PageEditResult>
  readElement?: (read: ElementRead) => Promise<ElementReadResult>
  saveFile?: (save: FileSave) => Promise<PageEditResult>
  readPage?: () => Promise<PageSource>
  takeScroll?: () => number | undefined
  reload?: () => void
  reloadNow?: () => void
  reveal?: (settle?: () => void) => void
  revealAfter?: (ready: Promise<unknown>) => void
  reportStale?: (cause?: StaleReport) => void
}

/**
 * What a page tells the page server of a stale generated file (`SPELL_SERVER.reportStale()`):  the stale catalog's
 * `cause`, as Spell UI's `<ui-root>` has it (`StaleCatalogCause`, the kit's element), when it has one.
 * - `tag`:  the tag whose family found it, e.g. `ui-menu`
 * - `missing`:  the attributes it lacks, e.g. `["choose"]`
 */
export type StaleReport = { tag?: string; missing?: string[] }

/** The page's file as served now:  its HTML (with what the server injects) and `ETag`. */
export type PageSource = { html: string; etag?: string }

/**
 * `detail` of `spell-server:reloading`, the event `liveClient()` fires on `window` when the page's OWN file changed.
 * - `html` / `etag`:  the new version, as served:  sent by the server with the change (`LiveReload`), else fetched
 *   (`readPage()`)
 * - `own`:  it's the version the page's own save just wrote (`saveFile()` / `editPage()` with `shown`):
 *   the page shows it already, so a patcher only takes it as its new baseline
 * - `reload()`:  reload, keeping the scroll position:  for a page that took the change, then can't patch after all
 * - the event is cancelable:
 *   `preventDefault()` takes it, and the page updates itself (the kit's `PagePatch`, run by spell-epic's docs runtime
 *   and Spell UI's site)
 * - nobody took it:  the client reloads, unless it's `own`
 */
export type PageChange = { path: string; html: string; etag?: string; own?: boolean; reload: () => void }

/**
 * `detail` of `spell-server:changed`, the event `liveClient()` fires on `window` when ANOTHER file changed:
 * not the page's own, not a stylesheet, not a script (`liveAction()`).  Nothing reloads:  the page decides.
 * - `path`:  its URL path, each segment URI-encoded, e.g. `/epics/x/parts/q2.html`
 * - e.g. a body the page loaded from a file (`<ui-section source>`):  the docs runtime re-fetches it in place
 *   (`spell-doc-runtime.js` `wireSourceBodies()`:  a split epic page's parts)
 */
export type FileChange = { path: string }

/**
 * `detail` of `spell-server:scripts-reloading`, the CANCELABLE event `liveClient()` fires on `window` before a hot reload:
 * the scripts the page loaded that changed (`liveAction()`), once they've been quiet half a second.
 * - `paths`:  their URL paths, as `FileChange`'s
 * - a page that runs the new code of EVERY one itself calls `preventDefault()`:  no reload
 *   - e.g. a rebuilt component pack, swapped in place (Spell UI's `PackHotSwap`, epic `epic-engine` I116)
 * - after the server restarted, its scripts whose contents changed are offered the same way (`LIVE_VERSIONS`)
 */
export type ScriptsChange = { paths: string[] }

/**
 * One save of a whole file (`PUT /api/pages`), or of one element of a page (`fragment`:  its `id`, `PATCH`).
 * - `path`:  URL path of the file, e.g. `/guides/notes.md`
 * - `etag`:  the version it was edited from (the `ETag` it was fetched with);  REQUIRED by the server
 * - `shown`:  the page shows this version already (a notebook's cell, saved as it's typed in):
 *   its change comes back marked `own` (`PageChange`), and isn't patched in again
 * - what `<ui-include>` / `<ui-code>` / `<ui-markdown>` save through (`UI.sources.saver`, set by the docs runtime)
 */
export type FileSave = { path: string; text: string; etag?: string; fragment?: string; shown?: boolean }

/**
 * One edit of the page's own file, through `PATCH /api/pages`.
 * - `id`:  the element to replace
 * - `html`:  its new markup
 * - `inner`:  replace its content only
 * - `parent`:  a tag name:  replace `#id`'s nearest such ancestor instead (a section, through its heading)
 * - `etag`:  the version edited (default:  the page's, as loaded)
 * - `shown`:  the page shows the edit already:  as `FileSave`'s
 */
export type PageEdit = { id: string; html: string; inner?: boolean; parent?: string; etag?: string; shown?: boolean }

/** What an edit answered:  `ok`, or the status and error;  `etag` is the file's new one. */
export type PageEditResult = { ok: boolean; status: number; etag?: string; error?: string }

/**
 * One element of the page's own file, read as it is on disk now (`GET /api/pages?id=`), for an edit of it.
 * - `id`:  the element;  none:  the WHOLE file (a block with no element with an id around it, epic `epic-engine`
 *   T86), written back with `saveFile()`
 * - `parent`:  a tag name:  `#id`'s nearest such ancestor instead (a section, through its heading)
 */
export type ElementRead = { id?: string; parent?: string }

/** What a read answered:  the element's markup, byte for byte, and the file's version (`ETag`) to edit it from. */
export type ElementReadResult = { ok: boolean; status: number; html?: string; etag?: string; error?: string }

/**
 * Start live reload in this page, and add `SPELL_SERVER.editPage()` and `readElement()`.
 * - the page's own file changed:
 *   offers the new version to the page (`spell-server:reloading`, `PageChange`):  as the server sent it with the
 *   change, else fetched
 *   - a page that takes it updates itself in place, else it reloads
 *   - the version the page's own save wrote (its `ETag`, `shown`) is `own`:  never reloaded for
 * - a stylesheet the page uses (linked, or `@import`ed by one it links) changed:  swapped in place, no reload
 * - a script the page loaded, or one beside it, changed (`liveAction()`):  HOT RELOAD, so the page runs the new code
 *   - e.g. a merge rebuilt `spell-ui.js` and its lazy chunks, or `epics.pack.js`
 *   - first OFFERED to the page (`spell-server:scripts-reloading`, `ScriptsChange`):  a page that runs every changed script's
 *     new code itself takes it, and doesn't reload (a rebuilt component pack swapped in place, epic `epic-engine` I116)
 *   - which scripts:  its `<script src>` tags, and every script it fetched (`performance`'s resource entries:
 *     a lazy chunk, the pack `<ui-components source>` imported, an experiment's bundle)
 *   - half a second after the last change (a build writes many files), through `reloadGate()`
 *   - QUIETLY (epic `epic-engine` I172;  Owen, 2026-10-29, of the pill before it:  "why do we have this?"):
 *     the reload is held behind the old frame until the new page is ready, then cross-faded in (`holdReveal()`),
 *     its scroll and folds kept, so the reader sees the page change and nothing else
 *     - except while the reader TYPES in a field (`typing()`):  it waits until the field loses the focus,
 *       or the page goes out of sight
 *     - it replaced I116's "Updated:  reload" pill, which held new code back until the page was out of sight
 *   - any other `.js` (a repo tool) is none of the page's business
 * - the server restarted (its socket says `hello` from another `run`;  every merge into main does it):
 *   NO reload by itself (epic `epic-engine` I293;  Owen:  "can we avoid reloading the epic pages when that happens?")
 *   - the page takes the new run's write token and `run` (`LIVE_VERSIONS` answers them)
 *   - and asks what each script it runs holds now (`LIVE_VERSIONS`), against what they held when it loaded them:
 *     the ones that changed go the way of a changed script (above);  none:  nothing happens
 *   - the live client's own code changed, or the page can't tell:  it reloads for new code (below)
 * - a reload for NEW CODE (a changed script nobody swapped in, the server's new live client) waits until the reader is
 *   away (`reloadForCode()`, I293):  the page out of sight, or a minute with no key, click, scroll or typing, and no
 *   field focused;  never in the middle of a review
 * - any other file changed:  says so (`spell-server:changed`, `FileChange`), and does nothing else
 *   - a page that loads it (a body from a file) re-fetches it
 * - the server going away and coming back (its socket closing, then opening again):  `spell-server:down`, then
 *   `spell-server:up`, plain events on `window` (epic `epic-engine` I294)
 *   - a page's polls hold off meanwhile (spell-epic's `ServerLink.watch()`), and look again once it's back,
 *     so a restart leaves no row of failed requests on the console
 * - keeps its place across a reload:  the scroll position (`sessionStorage`, when it works);
 *   the docs runtime keeps its folds and comment drafts itself (`localStorage`)
 * - in a frame (VS Code's "Review" and "Details" views, spell-epic's `vscode/src/DocView.ts`):
 *   - posts its place to the parent:  on every load and hash change, and on `spell-doc:scrolled-to`
 *     (the docs runtime moved the address with `history.replaceState()`, which fires no `hashchange`)
 *   - runs `history.go()` when the parent posts `{ spell: "history", go: -1 | 1 }`
 *   - runs an edit key when the parent posts `{ spell: "edit", command, text? }` (`edit()`)
 *   - hands VS Code its keys (`forwardKey()`):  Cmd + Shift + P, Cmd + P, Cmd + B ... work from inside the page
 *   - hands VS Code its right-clicks (`forwardMenu()`):  the view's menu shows (Copy, Paste, Back, Reload, Inspect ...)
 *   - routes link clicks (`followInFrame()`):  a frame can't open the tabs docs links ask for
 *   - `{ spell: "go", hash }` from the parent is the docs runtime's (`spell-doc-runtime.js` `wireAnchors()`)
 *   - why here:  the view's frame is cross-origin, so the view can't read or move its history itself
 * - in a same-origin frame of a live page (the brand index's thumbnails, the Compare view's panes):
 *   opens no connection, and takes changes from the parent (`__spellLiveChange`),
 *   which hands each one down before acting on it
 * - on a worktree's page (`/worktrees/<w>/...`):  lays each root link under its address as it's followed
 *   (`layUnderWorktree()`, `worktreeHref()`;  epic `epic-engine` P46)
 * - runs once per page
 */
export function liveClient(scrollKey: string): void {
  const holder = window as unknown as LiveWindow
  const config = holder.SPELL_SERVER
  if (!config || holder.__spellLive) return
  holder.__spellLive = true
  // the scroll position a live reload left, until restored (`takeScroll()`, or `load`)
  let savedScroll: number | undefined
  // updates of the page's file, one at a time and in order
  let updating = Promise.resolve()
  // the last edit key the page handled itself (`editKey()`), and when:  VS Code's same command right after is a repeat
  let lastKey = { command: "", at: 0 }
  // the page asked the extension for the clipboard (Cmd / Ctrl + V), and its answer hasn't come yet
  let pastePending = false
  // the find bar (Cmd / Ctrl + F), once opened (`openFind()`)
  let findBar: HTMLDivElement | undefined
  // the find bar's last search:  its text, the matches, and which one is shown (`findNext()`)
  let findState: { text: string; matches: { node: Text; offset: number }[]; at: number } = {
    text: "",
    matches: [],
    at: -1
  }
  // how long the docs runtime takes to unfold and land on an id before a hidden match is selected, in ms
  const FIND_REVEAL_MS = 400
  // the find bar's highlight, `::highlight(spell-find)`
  const FIND_HIGHLIGHT = "spell-find"
  // the match shown:  a highlight while the find bar is open, the selection once it closes (`showMatch()`)
  let findShown: Range | undefined
  // `::highlight(spell-find)`'s look, adopted by the document and by each shadow root a match is in
  let findSheet: CSSStyleSheet | undefined
  // how soon after the page's own edit key VS Code's same command counts as that key again, in ms
  const EDIT_REPEAT_MS = 300
  // how long a hot reload waits for quiet after the last script changed, in ms:  a build writes many files
  const RELOAD_QUIET_MS = 500
  // every script the page fetched, as served paths (`servedPath()`):  `performance` drops entries past its buffer
  // - and, once `scriptsLoaded()` first runs, its script tags'
  const fetched = new Set<string>()
  // the page's script tags are in `fetched` (`scriptsLoaded()`)
  let taggedRead = false
  // the same scripts, as the URL paths they were fetched at:  what `LIVE_VERSIONS` is asked of
  const fetchedUrls = new Set<string>()
  // the scripts changed since the last hot reload, as served paths:  offered to the page first (`hotReload()`)
  const changedScripts = new Set<string>()
  // the `ETag`s the page's own saves got back, of versions it shows already (`shown`):  their changes are `own`
  const ownEtags = new Set<string>()
  // what each script the page runs held, by its URL path, as the server last said (`LIVE_VERSIONS`;  I293):
  // after a restart, the page reloads only when one of them changed
  const codeVersions = new Map<string, string>()
  // a `rememberVersions()` call waiting for the page's fetches to go quiet
  let versionsTimer: ReturnType<typeof setTimeout> | undefined
  // how long the page's fetches must be quiet before it asks what its scripts hold, in ms
  const VERSIONS_QUIET_MS = 2000
  // how many paths one `LIVE_VERSIONS` call asks about:  its address must stay short
  const VERSIONS_BATCH = 40
  // a restart being taken (`adoptRestart()`):  the next waits for it
  let adopting = Promise.resolve()
  // new code is waiting to be reloaded for, once the reader is away (`reloadForCode()`)
  let codeStale = false
  // the last time the reader did anything (a key, a click, a scroll, typing), for `reloadForCode()`
  let lastActivity = Date.now()
  // when `reloadForCode()` looks again
  let idleTimer: ReturnType<typeof setTimeout> | undefined
  // how long the reader must be idle before a reload for new code, in ms
  const IDLE_MS = 60_000
  // a reload waits for the reader to leave the field they type in (`reloadQuietly()`)
  let stale = false
  // the reader typed or changed something in the focused field since it got the focus (`typing()`)
  let edited = false
  const gate = reloadGate({ wait: RELOAD_QUIET_MS, typing, reload: hotReload })

  restoreScroll()
  watchFetches()
  // a worktree's page:  its root links open the worktree's files (`worktreeHref()`), however they're followed
  // (a click, a middle click, the keyboard);  before `followInFrame()` reads the link
  for (const type of ["pointerdown", "click", "auxclick"]) addEventListener(type, layUnderWorktree, true)
  // a field's text counts as typed once it changes after the field got the focus (`input` crosses shadow roots)
  addEventListener("focusin", () => (edited = false), true)
  addEventListener("input", () => (edited = true), true)
  addEventListener(
    "focusout",
    () => {
      gate.settle()
      // after the focus lands:  moved on to another field, that one isn't typed in yet
      if (stale) setTimeout(() => stale && !typing() && reload())
    },
    true
  )
  document.addEventListener("visibilitychange", () => {
    if ((stale || codeStale) && document.visibilityState === "hidden") reload()
  })
  for (const type of ["keydown", "pointerdown", "wheel", "input", "scroll"])
    addEventListener(type, () => (lastActivity = Date.now()), { capture: true, passive: true })
  config.takeScroll = () => {
    const y = savedScroll
    savedScroll = undefined
    return y
  }
  config.readPage = readPage
  config.reload = reloadQuietly
  config.reloadNow = reload
  // in a frame (VS Code's side-bar views):  say where we are, and step back / forward when the frame's parent asks
  if (window.parent !== window) {
    reportPlace()
    addEventListener("pageshow", reportPlace)
    addEventListener("hashchange", reportPlace)
    addEventListener("spell-doc:scrolled-to", reportPlace)
    addEventListener("message", (event) => {
      const data = event.data as { spell?: string; go?: number; command?: string; text?: string; image?: string } | null
      if (event.source !== window.parent) return
      if (data?.spell === "history" && (data.go === -1 || data.go === 1)) history.go(data.go)
      // the frame's parent asking whether a page is here, once the frame has loaded (spell-epic's side bar views,
      // epic `epic-engine` I309):  a page that doesn't answer is the browser's error page
      if (data?.spell === "where") reportPlace()
      if (data?.spell === "edit" && typeof data.command === "string" && !isRepeat(data.command))
        edit(data.command, data.text, data.image)
    })
    addEventListener("keydown", editKey, true)
    // a same-origin frame of a live page (the brand index's thumbnails) has no VS Code above it
    if (!liveParent()) {
      // capture:  a handler that only stops the key's propagation mustn't keep it from VS Code (epic `epic-engine` I297)
      addEventListener("keydown", forwardKey, true)
      addEventListener("contextmenu", forwardMenu)
    }
    addEventListener("click", followInFrame, true)
  }
  holder.__spellLiveChange = onChange
  // in a same-origin frame of a live page, the parent hands changes down:  no connection of our own
  if (!liveParent()) connect()

  let etag = config.etag
  config.editPage = async ({ id, html, inner, parent, etag: version = etag, shown }) => {
    const url = `${config.edit ?? "/api/pages"}?path=${encodeURIComponent(config.file)}`
    const answer = await fetch(url, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        "x-server-token": config.token,
        ...(version && { "if-match": version })
      },
      body: JSON.stringify({ id, html, inner, parent })
    })
    const body = (await answer.json().catch(() => ({}))) as { etag?: string; error?: string }
    if (answer.ok) etag = body.etag
    if (answer.ok && shown && body.etag) ownEtags.add(body.etag)
    return { ok: answer.ok, status: answer.status, etag: body.etag, error: body.error }
  }

  config.readElement = async ({ id, parent }) => {
    const query = new URLSearchParams({ path: config.file, ...(id && { id }), ...(parent && { parent }) })
    const answer = await fetch(`${config.edit ?? "/api/pages"}?${query}`, { cache: "no-store" })
    const body = (await answer.json().catch(() => ({}))) as { html?: string; etag?: string; error?: string }
    const ok = answer.ok && typeof body.html === "string"
    return { ok, status: answer.status, html: body.html, etag: body.etag, error: body.error }
  }

  // a stale generated file:  told once a page, and nothing waits for the answer (best effort, NEVER throws)
  const staleReport = config.staleReport
  let isStaleReported = false
  if (staleReport)
    config.reportStale = (cause) => {
      if (isStaleReported) return
      isStaleReported = true
      void fetch(staleReport, {
        method: "POST",
        headers: { "content-type": "application/json", "x-server-token": config.token },
        body: JSON.stringify({ path: location.pathname, tag: cause?.tag, missing: cause?.missing })
      }).catch(() => {})
    }

  config.saveFile = async ({ path, text, etag: version, fragment, shown }) => {
    const url = `${config.edit ?? "/api/pages"}?path=${encodeURIComponent(path)}`
    const answer = await fetch(url, {
      method: fragment ? "PATCH" : "PUT",
      headers: {
        "content-type": fragment ? "application/json" : "text/plain; charset=utf-8",
        "x-server-token": config.token,
        ...(version && { "if-match": version })
      },
      body: fragment ? JSON.stringify({ id: fragment, html: text }) : text
    })
    const body = (await answer.json().catch(() => ({}))) as { etag?: string; error?: string }
    if (answer.ok && path === config.file) etag = body.etag
    if (answer.ok && shown && body.etag && path === config.file) ownEtags.add(body.etag)
    return { ok: answer.ok, status: answer.status, etag: body.etag, error: body.error }
  }

  /**
   * A file changed:  hand it to our same-origin frames first (a reload here drops them anyway), then act on it.
   * - `page`:  the page at `path` as served, when the server sent it with the change
   */
  function onChange(path: string, page?: PageSource) {
    for (const frame of document.querySelectorAll("iframe")) {
      try {
        ;(frame.contentWindow as LiveWindow | null)?.__spellLiveChange?.(path, page)
      } catch {
        // cross-origin:  it has its own connection
      }
    }
    const address = servedPath(location.pathname, location.href, config!.worktreesPath)
    // the scripts only when it's a script that changed:  a burst of other changes walks nothing (epic `solid-2-final`
    // P1:  every change in the kit made the editor scan ~400 scripts, 62% of its load on a phone)
    const action = liveAction(path, { file: config!.file, scripts: scriptsLoaded, address })
    if (action === "page") updating = updating.then(() => updatePage(page)).catch(reloadQuietly)
    else if (action === "style") swapStyles(path)
    else if (action === "script") {
      changedScripts.add(path)
      gate.request()
    } else if (action === "file")
      dispatchEvent(new CustomEvent("spell-server:changed", { detail: { path } satisfies FileChange }))
  }

  /**
   * Open the live-reload websocket (`config.events`), and act on each change it reports.
   * - a websocket, not an `EventSource`:  an event stream holds one of Chrome's 6 connections per host for good,
   *   and every VS Code window shares them
   *   - with 6 docs pages open anywhere, every other page's requests waited forever (`webSocket.ts`)
   *   - websockets don't count toward those 6
   * - closed (the server restarted or stopped):  tries again, as `EventSource` did
   *   - 0.5s after an open socket closes
   *   - `wait` ms after each try that failed, doubling up to 10s
   */
  /** The socket closed and hasn't opened again:  the server is down (`spell-server:down` / `spell-server:up`). */
  let serverDown = false

  function connect(wait = 1000) {
    const url = new URL(config!.events, location.href)
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:"
    const socket = new WebSocket(url)
    let opened = false
    socket.addEventListener("open", () => {
      opened = true
      config!.connected = true
      // what the page sends on it (epic `data` P60):  only while it's open;  each opening said, so a page sends again
      config!.sendLive = (event, data) => {
        if (socket.readyState !== WebSocket.OPEN) return false
        socket.send(JSON.stringify({ event, data }))
        return true
      }
      dispatchEvent(new Event("spell-server:live-open"))
      // back after a restart:  the page's polls and requests may go on (`ServerLink.watch()`)
      if (serverDown) dispatchEvent(new Event("spell-server:up"))
      serverDown = false
    })
    socket.addEventListener("message", (message: MessageEvent<string>) => {
      const { event, data } = JSON.parse(message.data) as {
        event: string
        data: { path?: string; run?: string; html?: string; etag?: string }
      }
      if (event === "change" && data.path)
        onChange(data.path, typeof data.html === "string" ? { html: data.html, etag: data.etag } : undefined)
      // a rebuild after an update holds what a page loads (`BUNDLES_WAITING_EVENT`, a literal:  this function is served
      // as it is):  a page held by it says so
      if (event === "bundles-waiting") rebuildNotice(data as { build?: string; waiting?: boolean })
      // a route module's own event (`LiveReload.send()`):  handed on as `spell-server:<event>` on `window`,
      // its data the detail, for the page's own code to follow, e.g. a person's pref saved (`PREF_SAVED_EVENT`,
      // spell/util's persist types)
      else if (event !== "change" && event !== "hello")
        dispatchEvent(new CustomEvent(`spell-server:${event}`, { detail: data }))
      // the server's run, as it opens:  the first time, the page notes what its scripts hold (`rememberVersions()`);
      // another run than the one that served the page:  it restarted, maybe on new code (`adoptRestart()`)
      if (event === "hello" && config!.run && data.run && data.run !== config!.run) {
        const run = data.run
        adopting = adopting.then(() => adoptRestart(run)).catch(() => reloadForCode())
      } else if (event === "hello") rememberVersions()
    })
    socket.addEventListener("close", () => {
      config!.connected = false
      config!.sendLive = () => false
      // the server went away (a restart:  every merge into main does it):  the page's polls wait for it, rather than
      // failing every few seconds on the console (`ServerLink.watch()`, epic `epic-engine` I294)
      if (opened && !serverDown) dispatchEvent(new Event("spell-server:down"))
      if (opened) serverDown = true
      const retry = opened ? 500 : wait
      setTimeout(() => connect(Math.min(retry * 2, 10_000)), retry)
    })
  }

  /** The rebuilds holding what pages load now, by the build's id (`rebuildNotice()`). */
  const rebuilding = new Set<string>()
  /** The box saying so, while it shows. */
  let rebuildBox: HTMLDivElement | undefined
  /** What looks again whether the page is still held, while a rebuild runs. */
  let rebuildTimer: ReturnType<typeof setInterval> | undefined
  /** How often the page looks again, while a rebuild runs, in ms:  the box shows no sooner, so a quick one never flashes it. */
  const REBUILD_LOOK_MS = 500

  /**
   * A rebuild after an update holds what pages load, or ended (`BUNDLES_WAITING_EVENT`;  epic `editor` T178):
   * while one runs and this page is still held by it, a small box at the top says
   * "Spell was just updated.  Getting this page ready…";  it goes once the page is ready or every rebuild has ended.
   * - held:  its scripts haven't all loaded (`document.readyState`), or a Spell UI element still waits for its code
   *   (`:state(pending)`)
   * - a page the page server serves, only:  the editor joins the channel too (`joinLiveChannel()`, no token), and its
   *   own dev server builds what it loads
   * - plain DOM, as the find bar is:  what's being rebuilt may be the very code that draws Spell UI's elements
   * - outside `main`'s patching:  a live update never touches it (`data-spell-added`)
   */
  function rebuildNotice({ build, waiting }: { build?: string; waiting?: boolean }) {
    if (!build || !config!.token) return
    if (waiting) rebuilding.add(build)
    else rebuilding.delete(build)
    clearInterval(rebuildTimer)
    rebuildTimer = undefined
    if (!rebuilding.size) return showRebuild(false)
    rebuildTimer = setInterval(() => showRebuild(isHeld()), REBUILD_LOOK_MS)
  }

  /** Is the page still waiting on code it loads:  its scripts, or a Spell UI element's? */
  function isHeld(): boolean {
    if (document.readyState !== "complete") return true
    try {
      return !!document.querySelector(":state(pending)")
    } catch {
      // a browser that can't ask:  only its scripts
      return false
    }
  }

  /** Show the rebuild's box, or take it away. */
  function showRebuild(isShown: boolean) {
    if (!isShown) {
      rebuildBox?.remove()
      rebuildBox = undefined
      return
    }
    if (rebuildBox || !document.body) return
    rebuildBox = document.createElement("div")
    rebuildBox.dataset.spellAdded = ""
    rebuildBox.setAttribute("role", "status")
    rebuildBox.style.cssText =
      "position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647;max-width:calc(100% - 32px);" +
      "padding:8px 16px;border-radius:8px;background:Canvas;color:CanvasText;box-shadow:0 2px 10px rgb(0 0 0 / 25%);" +
      "font:14px/1.4 system-ui,sans-serif;white-space:pre-line;text-align:center"
    rebuildBox.textContent = "Spell was just updated.\nGetting this page ready…\nIt shows up by itself in a moment."
    document.body.append(rebuildBox)
  }

  /**
   * Is this page in a same-origin frame whose page runs live reload?  Then the parent hands us its changes.
   * - why:  one connection per page is enough
   *   - before live reload moved to websockets, every connection took one of Chrome's 6 per host:
   *     a page framing 6 served pages (the brand index's thumbnails) used them all
   * - a cross-origin parent (VS Code's view) throws or has no `frameElement`:  we keep our own connection
   */
  function liveParent(): boolean {
    try {
      return !!window.frameElement && !!(window.parent as LiveWindow).__spellLive
    } catch {
      return false
    }
  }
  /**
   * The scripts changed:  offer them to the page first (`spell-server:scripts-reloading`, `ScriptsChange`);
   * a page that takes them ALL (`preventDefault()`) runs the new code itself, else it reloads for it once the reader
   * is away (`reloadForCode()`).
   * - either way, what they hold now is asked again (`rememberVersions()`)
   */
  function hotReload() {
    const paths = [...changedScripts]
    changedScripts.clear()
    if (!paths.length) return
    for (const path of codeVersions.keys()) if (paths.includes(servedFrom(path))) codeVersions.delete(path)
    rememberVersions()
    const offer = new CustomEvent("spell-server:scripts-reloading", {
      cancelable: true,
      detail: { paths } satisfies ScriptsChange
    })
    if (dispatchEvent(offer)) reloadForCode()
  }

  /**
   * The server restarted (a socket's `hello` from run `run`):  take the new run, and reload only for code that changed
   * (epic `epic-engine` I293;  Owen:  "can we avoid reloading the epic pages when that happens?").
   * - the new write token and run:  from the same answer (`LIVE_VERSIONS`)
   * - each script the page runs:  what it holds now (`LIVE_VERSIONS`), against what it held (`codeVersions`)
   *   - changed:  a changed script (`hotReload()`:  swapped in, or a reload for new code)
   *   - the live client itself changed, or nothing to compare against:  a reload for new code (`reloadForCode()`)
   * - throws when the page or the server can't be read:  the caller reloads for new code
   */
  async function adoptRestart(run: string) {
    const server = config as ServerConfig
    const known = [...codeVersions.keys()]
    const now = await askVersions(known)
    if (!now?.token) return reloadForCode()
    server.token = now.token
    server.run = now.run ?? run
    if (!known.length) return reloadForCode()
    const changed = known.filter((path) => now.versions[path] !== codeVersions.get(path))
    if (!changed.length) return
    if (changed.includes(liveScriptPath())) return reloadForCode()
    for (const path of changed) changedScripts.add(servedFrom(path))
    gate.request()
  }

  /**
   * Note what each script the page runs holds now (`codeVersions`), once its fetches have gone quiet:
   * the ones not noted yet, and the live client itself.
   * - NEVER throws:  a failed ask notes nothing (a restart then reloads for new code, as before I293)
   */
  function rememberVersions() {
    clearTimeout(versionsTimer)
    versionsTimer = setTimeout(() => {
      // the server down:  not asked now;  its next `hello` asks again (I294)
      if (serverDown) return
      const fresh = [liveScriptPath(), ...scriptUrls()].filter((path) => !codeVersions.has(path))
      void askVersions(fresh).then((now) => {
        for (const [path, version] of Object.entries(now?.versions ?? {})) if (version) codeVersions.set(path, version)
      })
    }, VERSIONS_QUIET_MS)
  }

  /**
   * What each of `paths` (URL paths) holds now, as the server says (`LIVE_VERSIONS`):  a hash, or `null` for none;
   * and the server's run and write token now.
   * - asked a few at a time, so no address grows too long;  once at least, for the run and token
   * - `undefined`:  the server couldn't be asked
   * - NEVER throws
   */
  async function askVersions(paths: string[]): Promise<LiveVersions | undefined> {
    const all: LiveVersions = { versions: {} }
    const at = new URL("versions", new URL(config!.events, location.href))
    try {
      for (let start = 0; start === 0 || start < paths.length; start += VERSIONS_BATCH) {
        const url = new URL(at)
        for (const path of paths.slice(start, start + VERSIONS_BATCH)) url.searchParams.append("path", path)
        const answer = await fetch(url, { cache: "no-store" })
        if (!answer.ok) return undefined
        const { versions, run, token } = (await answer.json()) as LiveVersions
        Object.assign(all.versions, versions)
        all.run ??= run
        all.token ??= token
      }
    } catch {
      return undefined
    }
    return all
  }

  /** where the live client itself is served:  beside its websocket (`LIVE_SCRIPT`) */
  function liveScriptPath(): string {
    return new URL("live.js", new URL(config!.events, location.href)).pathname
  }

  /** URL path `path`, as the server reports its changes (`servedPath()`) */
  function servedFrom(path: string): string {
    return servedPath(path, location.href, config!.worktreesPath) ?? path
  }

  /**
   * Reload for new code once the reader is away (epic `epic-engine` I293):  the page out of sight, or `IDLE_MS` with
   * no key, click, scroll or typing (`lastActivity`) and no field focused;  never in the middle of a review.
   * - then `reload()`:  quietly, held and cross-faded (I164, I172), the box being typed in brought back (I291)
   */
  function reloadForCode() {
    codeStale = true
    clearTimeout(idleTimer)
    if (document.visibilityState === "hidden") return reload()
    const quiet = Date.now() - lastActivity
    if (quiet >= IDLE_MS && !inField()) return reload()
    idleTimer = setTimeout(reloadForCode, Math.max(1000, IDLE_MS - quiet))
  }

  /**
   * Reload for new code, quietly (epic `epic-engine` I172):  at once, held behind the old frame and cross-faded in
   * (`reload()`), unless the reader is typing in a field (`typing()`);  then once it loses the focus, or the page
   * goes out of sight.
   * - it replaced I116's "Updated:  reload" pill, which waited for the page to go out of sight
   */
  function reloadQuietly() {
    if (document.visibilityState === "hidden" || !typing()) return reload()
    stale = true
  }

  /**
   * Reload, keeping the scroll position (and the address's `#id`), the new page held behind the old one until it has
   * drawn and landed, then cross-faded in (`holdReveal()`;  epic `epic-engine` I164).
   * - a REPLACE navigation to the page itself, not `location.reload()`:  Chromium (VS Code's view, Chrome) runs a
   *   cross-document view transition for that, never for a reload
   *   - to the address without its `#id`, else it would only scroll there;  the new page puts it back
   * - no view transitions (another browser):  `location.reload()`, as before
   * - storage blocked:  reload at the top, with no hold
   * - the server down (its socket closed, `serverDown`):  waits for it to come back (`spell-server:up`) first
   *   - why (epic `epic-engine` I309;  Owen:  "This is happening a lot, several times an hour"):  a page that
   *     reloaded while main's server restarted drew the browser's error page, which has no live client, so nothing
   *     ever brought it back:  VS Code's side bar sat grey
   */
  function reload() {
    if (!serverDown) return reloadSelf()
    if (reloadWaiting) return
    reloadWaiting = true
    addEventListener("spell-server:up", () => reloadSelf(), { once: true })
  }

  /** A reload is waiting for the server to come back:  one, however many are asked for meanwhile. */
  let reloadWaiting = false

  /** `reload()`'s navigation, the server up or not. */
  function reloadSelf() {
    try {
      sessionStorage.setItem(
        scrollKey,
        JSON.stringify({ path: location.pathname, y: scrollY, hash: location.hash, hold: true } satisfies KeptPlace)
      )
    } catch {
      return location.reload()
    }
    if ("onpagereveal" in window) location.replace(location.pathname + location.search)
    else location.reload()
  }

  /**
   * The page's file changed:  offer the new version to the page (`spell-server:reloading`);  reload unless taken.
   * - `pushed`:  the version the server sent with the change;  none:  fetched
   * - the version the page's own save wrote (`ownEtags`) is `own`:  offered, never reloaded for
   * - taken (or `own`):  `etag` (and `SPELL_SERVER.etag`) move to the new version, so the next edit isn't refused as
   *   stale
   */
  async function updatePage(pushed?: PageSource) {
    const server = config as ServerConfig
    const page = pushed ?? (await readPage())
    const own = !!page.etag && ownEtags.delete(page.etag)
    // the reload, if the page can't take the change (or a patch fails):  quietly, never while the reader types (I172)
    const detail: PageChange = { path: server.file, html: page.html, etag: page.etag, own, reload: reloadQuietly }
    const change = new CustomEvent("spell-server:reloading", { cancelable: true, detail })
    if (dispatchEvent(change) && !own) return reloadQuietly()
    etag = page.etag
    server.etag = page.etag
  }

  /** The page as served now, by its own URL (so a worktree's page too), never from a cache. */
  async function readPage(): Promise<PageSource> {
    const answer = await fetch(location.pathname + location.search, { cache: "no-store" })
    if (!answer.ok) throw new Error(`${answer.status} reading the page`)
    return { html: await answer.text(), etag: answer.headers.get("etag") ?? undefined }
  }

  /**
   * Stylesheet `path` changed:  re-link every `<link rel="stylesheet">` that uses it, with a cache-buster.
   * - the new link goes in beside the old one, which goes once the new one has loaded:  no unstyled flash
   * - "uses":  links it, or `@import`s it (at any depth, when the sheet can be read)
   */
  function swapStyles(path: string) {
    for (const link of document.querySelectorAll<HTMLLinkElement>('link[rel~="stylesheet"][href]')) {
      if (!usesSheet(link.sheet, link.href, path)) continue
      const fresh = link.cloneNode() as HTMLLinkElement
      const url = new URL(link.href)
      url.searchParams.set("spell-live", String(Date.now()))
      fresh.href = url.href
      fresh.addEventListener("load", () => link.remove(), { once: true })
      fresh.addEventListener("error", () => link.remove(), { once: true })
      link.after(fresh)
    }
  }

  /** Does stylesheet `sheet` (at `href`) come from `path`, or `@import` it? */
  function usesSheet(sheet: CSSStyleSheet | null, href: string | null, path: string): boolean {
    if (href && servedPath(href, location.href, config!.worktreesPath) === path) return true
    try {
      for (const rule of Array.from(sheet?.cssRules ?? []))
        if (rule instanceof CSSImportRule && usesSheet(rule.styleSheet, rule.styleSheet?.href ?? rule.href, path))
          return true
    } catch {
      // another origin's sheet:  its rules can't be read
    }
    return false
  }

  /**
   * The scripts this page loaded from this server, as served paths (`servedPath()`):
   * its `<script src>` and `<link rel="modulepreload">` tags, and every script it fetched since (`watchFetches()`).
   * - KEPT, not searched for on every change:  the tags are read once, on the first call;
   *   every script fetched after is added as it's fetched (`watchFetches()`, whose resource entries include the tags')
   */
  function scriptsLoaded(): Set<string> {
    if (taggedRead) return fetched
    taggedRead = true
    const tags = 'script[src], link[rel="modulepreload"][href]'
    for (const tag of document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>(tags)) {
      const url = tag instanceof HTMLScriptElement ? tag.src : tag.href
      const path = servedPath(url, location.href, config!.worktreesPath)
      if (path) fetched.add(path)
    }
    return fetched
  }

  /**
   * The scripts this page runs from this server, as the URL paths it fetched them at (`LIVE_VERSIONS` takes these):
   * as `scriptsLoaded()`, before `servedPath()`;  never the server's own (`/api/`).
   */
  function scriptUrls(): string[] {
    const found = new Set(fetchedUrls)
    const tags = 'script[src], link[rel="modulepreload"][href]'
    for (const tag of document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>(tags)) {
      const url = new URL(tag instanceof HTMLScriptElement ? tag.src : tag.href, location.href)
      if (url.origin === location.origin) found.add(url.pathname)
    }
    return [...found].filter((path) => !path.startsWith("/api/"))
  }

  /**
   * Keep every script the page fetches, as served paths, in `fetched`:
   * `performance`'s resource entries, the ones already there and each one after (a lazy chunk, an imported pack).
   * - a bigger entry buffer first:  an epic page fetches hundreds of files,
   *   and past the buffer's 250 the browser keeps no more entries
   */
  function watchFetches() {
    const keep = (entries: PerformanceEntryList) => {
      let isNew = false
      for (const entry of entries) {
        const path = /\.m?js([?#]|$)/.test(entry.name)
          ? servedPath(entry.name, location.href, config!.worktreesPath)
          : undefined
        if (!path) continue
        fetched.add(path)
        const url = new URL(entry.name, location.href).pathname
        if (fetchedUrls.has(url)) continue
        fetchedUrls.add(url)
        isNew = true
      }
      // a script fetched since the page last noted what its scripts hold:  note it too
      if (isNew && codeVersions.size) rememberVersions()
    }
    try {
      performance.setResourceTimingBufferSize(5000)
      keep(performance.getEntriesByType("resource"))
      new PerformanceObserver((list) => keep(list.getEntries())).observe({ type: "resource", buffered: true })
    } catch {
      // no resource timing:  the script tags alone
    }
  }

  /**
   * Is the reader typing in a field?  Then a reload waits (`reloadGate()`, `reloadQuietly()`).
   * - the focused element, through shadow roots (`ui-textarea`'s own textarea):
   *   a text input, a textarea, rich text (contenteditable)
   * - and its text typed or changed since it got the focus (`edited`):  a field merely clicked into doesn't hold it
   */
  function typing(): boolean {
    if (!edited) return false
    const focused = focusedElement()
    if (!(focused instanceof HTMLElement)) return false
    if (focused.isContentEditable || focused instanceof HTMLTextAreaElement) return true
    const notText = /^(button|checkbox|radio|range|reset|submit|color|file|image|hidden)$/
    return focused instanceof HTMLInputElement && !notText.test(focused.type)
  }

  /**
   * Is a field focused, typed in or not?  Then a reload for new code waits (`reloadForCode()`).
   * - the focused element, through shadow roots:  a text input, a textarea, rich text (contenteditable)
   */
  function inField(): boolean {
    const focused = focusedElement()
    if (!(focused instanceof HTMLElement)) return false
    if (focused.isContentEditable || focused instanceof HTMLTextAreaElement) return true
    const notText = /^(button|checkbox|radio|range|reset|submit|color|file|image|hidden)$/
    return focused instanceof HTMLInputElement && !notText.test(focused.type)
  }

  /**
   * Tell the frame's parent this page's URL, and whether back / forward lead anywhere:
   * `{ spell: "place", url, title, canGoBack, canGoForward }`.
   * - the Navigation API when there is one (Chromium:  VS Code, Chrome);  else a guess from `history.length`
   */
  function reportPlace() {
    const nav = (window as unknown as { navigation?: { canGoBack: boolean; canGoForward: boolean } }).navigation
    const place = {
      spell: "place",
      url: location.href,
      title: document.title,
      canGoBack: nav ? nav.canGoBack : history.length > 1,
      canGoForward: nav ? nav.canGoForward : false
    }
    window.parent.postMessage(place, "*")
  }

  /**
   * A link about to be followed, on a worktree's page:  its root path laid under the worktree (`worktreeHref()`).
   * - in place, on the link, as it is pressed:  so a click, a middle click, "open in new tab" and the keyboard all
   *   follow the new address;  a hover still shows main's until then
   */
  function layUnderWorktree(event: Event) {
    const link = event.composedPath().find((node) => node instanceof HTMLAnchorElement && node.hasAttribute("href")) as
      | HTMLAnchorElement
      | undefined
    if (!link) return
    const href = link.getAttribute("href")!
    const under = worktreeHref(href, location.pathname)
    if (under !== href) link.setAttribute("href", under)
  }

  /**
   * A link clicked in the frame:  send it where it should go.
   * - the frame may not open tabs:  docs links all name a `target`, and the view's sandbox blocks popups
   * - a page on this server (`.html`, or a site page like `/components/ui/`):  here, in the frame, so back / forward work
   * - a source reference that isn't a page (`target="src-..."`, as `doc-links.js` names them):
   *   `{ spell: "open", url, kind: "file" }` to the parent, which opens it in VS Code (a folder:  in the Explorer)
   * - another site, or a link marked `data-spell-open="browser"` (the header's App):
   *   `{ spell: "open", url, kind: "external" }`, opened in the browser
   * - a link marked `data-spell-open="tab"` (the epics home's Epic Documentation card):
   *   `{ spell: "open", url, kind: "tab" }`, shown in the side bar tab its page belongs to (spell-epic's `docViewFor()`),
   *   which comes forward;  outside VS Code it's a plain link
   * - left alone:  a modified click, a download, a `javascript:` / `mailto:` link, a same-page `#id` link
   */
  function followInFrame(event: MouseEvent) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return
    // the path, not `target`:  a link inside a shadow root (the site header) is retargeted to its host
    const link = event.composedPath().find((node) => node instanceof HTMLAnchorElement && node.hasAttribute("href")) as
      | HTMLAnchorElement
      | undefined
    if (!link || link.hasAttribute("download") || !/^https?:$/.test(link.protocol)) return
    const url = new URL(link.href)
    const samePage =
      url.origin === location.origin && url.pathname === location.pathname && url.search === location.search
    if (samePage && url.hash) return
    event.preventDefault()
    if (url.origin !== location.origin || link.dataset.spellOpen === "browser")
      return window.parent.postMessage({ spell: "open", url: url.href, kind: "external" }, "*")
    if (link.dataset.spellOpen === "tab")
      return window.parent.postMessage({ spell: "open", url: url.href, kind: "tab" }, "*")
    // a source reference (`doc-links.js` names its targets `src-<path>`) that isn't a page:  the editor
    if (!/\.html?$/.test(url.pathname) && link.target.startsWith("src-"))
      return window.parent.postMessage({ spell: "open", url: url.href, kind: "file" }, "*")
    location.assign(url.href)
  }

  /**
   * An edit key, sent in by VS Code's docs view (spell-epic's `vscode/src/DocView.ts` `edit()`):
   * `{ spell: "edit", command, text? }`.
   * - copy / cut:  the selection (a field's, else the page's) goes back to the view, which puts it on the clipboard
   *   - cut then deletes it here
   * - paste:  `text` (the clipboard, read by the view), typed in where the caret is (the field's own undo keeps it)
   * - selectAll, undo, redo:  `document.execCommand()`, on the focused field or the page
   * - why:  VS Code takes Cmd / Ctrl + C, X, V, A, Z as its own keys before a page in a frame sees them,
   *   so copy, paste and select all did nothing in the side bar (epic `windows-and-review` I2)
   */
  function edit(command: string, text?: string, image?: string) {
    if (command === "paste") {
      if (image) void pasteImage(image).catch((error) => console.error("spell-server:  paste", error))
      else if (text) document.execCommand("insertText", false, text)
      return
    }
    if (command === "copy" || command === "cut") {
      window.parent.postMessage({ spell: "clipboard", text: selectedText() }, "*")
      if (command === "cut") document.execCommand("delete")
      return
    }
    if (["selectAll", "undo", "redo"].includes(command)) document.execCommand(command)
  }

  /**
   * The edit keys, handled by the page itself while it's framed (VS Code's side-bar views):
   * Cmd / Ctrl + A, C, X, V, Z (Shift + Z, or Ctrl + Y:  redo).
   * - why:  `edit()` alone hangs on VS Code turning its Edit commands into `document.execCommand()`
   *   on the view's wrapper (`DocView.ts`), which is VS Code's own behaviour, not a promise:
   *   it stopped reaching the page more than once (epic `windows-and-review` I2, then epic `airplane`, 2026-10-10).
   *   - The page sees its keys FIRST, so it acts on them,
   *     and `preventDefault()` keeps VS Code from doing it again (`edit()` drops a repeat anyway).
   * - select all, undo, redo:  here, as `edit()` does them
   * - copy, cut:  the selection to the view (`{ spell: "clipboard" }`), which the extension puts on the clipboard
   * - paste:  asks the extension for the clipboard (`{ spell: "edit", command: "paste" }`, which the view passes on);
   *   it answers with `edit("paste", text)`
   * - nothing selected to copy or cut:  left alone
   * - Shift with any of them but Z and G:  left alone, for VS Code (`forwardKey()`):
   *   Cmd + Shift + F searches every file, + Shift + X shows the extensions, + Shift + V previews markdown ...
   */
  function editKey(event: KeyboardEvent) {
    if (!(event.metaKey || event.ctrlKey) || event.altKey || event.defaultPrevented) return
    const key = event.key.toLowerCase()
    if (event.shiftKey && key !== "z" && key !== "g") return
    // find:  VS Code's side-bar views have no find bar of their own, so the page brings one (`openFind()`)
    if (key === "f" || key === "g") {
      event.preventDefault()
      if (key === "f" || !findBar) openFind()
      else findNext(event.shiftKey)
      return
    }
    const command =
      key === "a"
        ? "selectAll"
        : key === "c"
          ? "copy"
          : key === "x"
            ? "cut"
            : key === "v"
              ? "paste"
              : key === "z"
                ? event.shiftKey
                  ? "redo"
                  : "undo"
                : key === "y" && event.ctrlKey
                  ? "redo"
                  : undefined
    if (!command) return
    if ((command === "copy" || command === "cut") && !selectedText()) return
    event.preventDefault()
    if (command === "paste") {
      // it comes back as the extension's `edit` message:  that one is the page's own, never a repeat
      pastePending = true
      window.parent.postMessage({ spell: "edit", command: "paste" }, "*")
      return
    }
    lastKey = { command, at: Date.now() }
    edit(command)
  }

  /**
   * An image the extension read off the clipboard (`edit("paste")`, a `data:` URL), pasted as the browser would:
   * a `paste` event carrying it as a file, on the focused element.
   * - why:  in VS Code's side bar the page takes Cmd / Ctrl + V itself (`editKey()`), and may not read the clipboard;
   *   VS Code's own clipboard is text only, so the extension reads the image (`DocView.ts` `clipboardImage()`):
   *   e.g. a test run's failure screenshot (epic `epic-engine` I75)
   */
  async function pasteImage(url: string) {
    const blob = await (await fetch(url)).blob()
    const data = new DataTransfer()
    data.items.add(new File([blob], `pasted.${blob.type.slice(6) || "png"}`, { type: blob.type || "image/png" }))
    // the field itself, through shadow roots, and `composed`:  sent to the outermost host, a note box's own listener
    // (inside `<epic-review>`'s shadow root) never heard it (epic `epic-engine` I272)
    const target = focusedElement() ?? document.body
    target.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true, composed: true })
    )
  }

  /**
   * A key for VS Code, pressed in the page while it's in VS Code's side-bar view (`forVsCode()` says which):
   * sent to the view's wrapper, `{ spell: "key", key, code, keyCode, shiftKey, altKey, ctrlKey, metaKey, repeat }`,
   * which presses it again where VS Code listens (`DocView.ts` `html()`), so its keybindings run:
   * Cmd + Shift + P the command palette, Cmd + P quick open, Cmd + Shift + O go to symbol, Cmd + B the side bar ...
   * - why:  VS Code hears keys on the view's own page only, and this page is a frame inside it, from another origin:
   *   its keys never reach that page, so VS Code never saw them (epic `airplane`, 2026-10-10)
   * - sent once every handler has had the key:  one the page took stays the page's
   *   (`preventDefault()`:  Cmd + K jump, Cmd + I comment, a `UI.keyboard` shortcut)
   * - heard in the CAPTURE phase, so a handler that only stops the key's propagation (`stopPropagation()`, no
   *   `preventDefault()`) doesn't eat it:  the page caught a key only if it prevented it
   *   (epic `epic-engine` I297;  Owen:  "if the epic page catches a key, do that, otherwise pass the key to the main
   *   VSCode window")
   */
  function forwardKey(event: KeyboardEvent) {
    const apple = /Mac|iPhone|iPad/.test(navigator.userAgent)
    if (!forVsCode(event, { apple, field: fieldKind(event) })) return
    const { key, code, keyCode, shiftKey, altKey, ctrlKey, metaKey, repeat } = event
    setTimeout(() => {
      if (event.defaultPrevented) return
      const press = { spell: "key", key, code, keyCode, shiftKey, altKey, ctrlKey, metaKey, repeat }
      window.parent.postMessage(press, "*")
    })
  }

  /**
   * A right-click in the page while it's in VS Code's side-bar view:
   * sent to the view's wrapper as `{ spell: "menu", x, y, field, selection }`.
   * - The wrapper right-clicks again at the same place, where VS Code listens (`DocView.ts` `html()`),
   *   so VS Code shows the view's menu:  Cut, Copy, Paste, Select All, Back, Forward, Reload, Open in Browser, Inspect
   * - `field`:  in a text field (the menu offers Cut and Paste)
   * - `selection`:  something is selected (Cut, Copy)
   * - sent once every handler has had the click:
   *   one the page took (`preventDefault()`:  its own menu) stays the page's
   * - why:  VS Code hears right-clicks on the view's own page only (`pre/index.html`, its `contextmenu` listener),
   *   and this page is a frame inside it, from another origin.
   *   Right-click showed nothing (epic `airplane`, 2026-10-10).
   */
  function forwardMenu(event: MouseEvent) {
    const { clientX: x, clientY: y } = event
    const field = !!fieldKind(event)
    setTimeout(() => {
      if (event.defaultPrevented) return
      window.parent.postMessage({ spell: "menu", x, y, field, selection: !!selectedText() }, "*")
    })
  }

  /**
   * What kind of field a key or click went to.
   * - `"rich"`:  contenteditable
   * - `"text"`:  a text input, a textarea, a select
   * - `undefined`:  none -- the page itself, a button, a checkbox ...
   * - through shadow roots:  `ui-textarea`'s own textarea
   */
  function fieldKind(event: Event): KeyPlace["field"] {
    const target = event.composedPath()[0]
    if (!(target instanceof HTMLElement)) return undefined
    if (target.isContentEditable) return "rich"
    if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return "text"
    const notText = /^(button|checkbox|radio|range|reset|submit|color|file|image)$/
    return target instanceof HTMLInputElement && !notText.test(target.type) ? "text" : undefined
  }

  /**
   * The page's FIND BAR, while framed (Cmd / Ctrl + F):  VS Code's side-bar views have none.
   * - Owen, 2026-10-10:  "Find with command-F doesn't work in the sidebar"
   * - a small box at the top right, with "3 of 12" and a close button (×;  Owen, 2026-10-13)
   *   - each keystroke finds from the top
   *   - Enter or Cmd-G:  the next;  with Shift, the one before (wrapping)
   *   - Escape or × closes it
   *   - not found:  the box turns red
   * - its own search (`findMatches()`), not `window.find()`:
   *   that one also matched the box's own text,
   *   and never looked inside the elements' shadow roots, where an epic page draws its titles
   * - a match inside something folded (most of an epic page starts folded):
   *   revealed through its nearest id, as a link to it would be, then selected
   *   - `location.hash`:  the docs runtime unfolds what hides it and lands there
   * - text not loaded yet (a split epic page's body, until it's opened) isn't found
   * - outside `main`'s patching:  a live update never touches it (`data-spell-added`)
   */
  function openFind() {
    if (!findBar) {
      findBar = document.createElement("div")
      findBar.dataset.spellAdded = ""
      findBar.setAttribute("role", "search")
      findBar.style.cssText =
        "position:fixed;top:8px;right:12px;z-index:2147483647;display:flex;gap:6px;align-items:center;" +
        "padding:6px 8px;border-radius:8px;background:Canvas;color:CanvasText;box-shadow:0 2px 10px rgb(0 0 0 / 25%);" +
        "font:13px system-ui,sans-serif"
      const input = document.createElement("input")
      // plain text, not "search":  its own clear (×) beside the close button read as two of the same
      input.placeholder = "Find in page"
      input.setAttribute("aria-label", "Find in page")
      input.style.cssText = "width:16em;padding:3px 6px;border:1px solid GrayText;border-radius:5px;font:inherit"
      input.addEventListener("input", () => findNext(false, true))
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault()
          findNext(event.shiftKey)
        }
        if (event.key === "Escape") closeFind()
      })
      const count = document.createElement("span")
      count.style.cssText = "min-width:5em;color:GrayText;font-variant-numeric:tabular-nums"
      const close = document.createElement("button")
      close.type = "button"
      close.textContent = "×"
      close.title = "Close (Escape)"
      close.setAttribute("aria-label", "Close find")
      close.style.cssText =
        "width:22px;height:22px;padding:0;border:none;border-radius:4px;background:none;color:GrayText;" +
        "font:18px/1 system-ui,sans-serif;cursor:pointer"
      close.addEventListener("click", closeFind)
      findBar.append(input, count, close)
      document.body.append(findBar)
    }
    findBar.hidden = false
    const input = findBar.querySelector("input")!
    input.focus()
    input.select()
  }

  /**
   * Find the find bar's text again:  the next match, or the one before (`back`).
   * - `fresh`:  from the top of the page (the text just changed)
   * - the selection moves to the match, so focus goes back to the box for the next keystroke
   *   (`showMatch()` too, for a match it selects later)
   */
  function findNext(back = false, fresh = false) {
    const input = findBar?.querySelector("input")
    const count = findBar?.querySelector("span")
    if (!input || !count) return
    const text = input.value.trim().toLowerCase()
    if (fresh || text !== findState.text) findState = { text, matches: findMatches(text), at: -1 }
    const { matches } = findState
    if (matches.length) {
      findState.at = (findState.at + (back ? -1 : 1) + matches.length) % matches.length
      if (fresh) findState.at = 0
      showMatch(matches[findState.at]!, text.length)
    }
    const missed = !!text && !matches.length
    input.style.borderColor = missed ? "#c62828" : "GrayText"
    input.style.background = missed ? "#ffebee" : ""
    count.textContent = !text ? "" : matches.length ? `${findState.at + 1} of ${matches.length}` : "none"
    input.focus()
  }

  /**
   * Where `text` (lower case) is on the page:  each text node and offset, in page order, through open shadow roots;
   * never inside the find bar, a script or a style.
   */
  function findMatches(text: string): { node: Text; offset: number }[] {
    const matches: { node: Text; offset: number }[] = []
    if (!text) return matches
    // REJECT skips an element's whole subtree:  the find bar, scripts, styles
    const filter = (node: Node) =>
      node instanceof Element && (node === findBar || node.matches("script, style, template"))
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT
    const walk = (root: Node) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, filter)
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node instanceof Element) {
          if (node.shadowRoot) walk(node.shadowRoot)
          continue
        }
        const data = (node as Text).data.toLowerCase()
        for (let at = data.indexOf(text); at >= 0; at = data.indexOf(text, at + text.length))
          matches.push({ node: node as Text, offset: at })
      }
    }
    walk(document.body)
    return matches
  }

  /**
   * Show a match and bring it into view.
   * - hidden (folded):  first land on its nearest id, as a link to that id would,
   *   so the docs runtime unfolds what hides it
   * - HIGHLIGHTED (`CSS.highlights`, `highlight()`), not selected, while the bar is open
   *   - why:  selecting it moved the page's caret out of the box, and each keystroke after the first went nowhere
   *     (Owen, 2026-10-13:  "every keystroke exits the input")
   *   - closing the bar selects it (`closeFind()`)
   */
  function showMatch(match: { node: Text; offset: number }, length: number) {
    const select = () => {
      const range = document.createRange()
      range.setStart(match.node, match.offset)
      range.setEnd(match.node, match.offset + length)
      findShown = range
      highlight(range)
      match.node.parentElement?.scrollIntoView({ block: "center" })
    }
    const element = match.node.parentElement
    if (!element || element.checkVisibility({ visibilityProperty: true })) return select()
    const anchor = idAround(element)
    if (anchor && location.hash !== `#${anchor}`) location.hash = anchor
    // the runtime unfolds and lands over a few frames:  select once it has
    setTimeout(select, FIND_REVEAL_MS)
  }

  /** The id of `element` or its nearest ancestor that has one, through shadow roots to their hosts. */
  function idAround(element: Element): string | undefined {
    for (let node: Node | null = element; node;) {
      if (node instanceof Element && node.id && node !== findBar) return node.id
      node = node.parentNode ?? (node instanceof ShadowRoot ? node.host : null)
      if (node instanceof ShadowRoot) node = node.host
    }
    return undefined
  }

  /** Close the find bar, leaving the last match selected. */
  function closeFind() {
    if (findBar) findBar.hidden = true
    CSS.highlights?.delete(FIND_HIGHLIGHT)
    if (!findShown?.startContainer.isConnected) return
    const selection = getSelection()
    selection?.removeAllRanges()
    selection?.addRange(findShown)
  }

  /**
   * Mark `range` as the find bar's match:  a yellow highlight, the page's caret left alone.
   * - `::highlight()` is styled per tree, so the sheet goes into the match's shadow root too (an epic page's titles)
   * - no Highlight API:  selected instead, as before
   */
  function highlight(range: Range) {
    if (!CSS.highlights) {
      const selection = getSelection()
      selection?.removeAllRanges()
      selection?.addRange(range)
      return
    }
    if (!findSheet) {
      findSheet = new CSSStyleSheet()
      findSheet.replaceSync(`::highlight(${FIND_HIGHLIGHT}) { background: #ffd54f; color: #000; }`)
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, findSheet]
    }
    const root = range.startContainer.getRootNode()
    if (root instanceof ShadowRoot && !root.adoptedStyleSheets.includes(findSheet))
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, findSheet]
    CSS.highlights.set(FIND_HIGHLIGHT, new Highlight(range))
  }

  /**
   * Is VS Code's `edit` message for `command` the page's own key again (`editKey()` just did it)?
   * Then it's dropped:  once is what was meant.
   * - a paste:  the first one after the page asked is its answer;  another one right after it is the repeat
   */
  function isRepeat(command: string): boolean {
    const now = Date.now()
    if (command === "paste") {
      if (pastePending) {
        pastePending = false
        lastKey = { command, at: now }
        return false
      }
    }
    return command === lastKey.command && now - lastKey.at < EDIT_REPEAT_MS
  }

  /** What's selected:  in the focused field (through shadow roots:  `ui-textarea`'s own), else on the page. */
  function selectedText(): string {
    const focused = focusedElement()
    if (focused instanceof HTMLTextAreaElement || focused instanceof HTMLInputElement) {
      const { selectionStart: start, selectionEnd: end, value } = focused
      if (start !== null && end !== null && end > start) return value.slice(start, end)
    }
    return getSelection()?.toString() ?? ""
  }

  /**
   * Scroll back to where the last live reload left this page, on `load`, then show it (`reveal()`).
   * - unless the page took the position first, with `takeScroll()`:
   *   the docs runtime restores it once its sections have drawn, and reveals the page itself
   */
  function restoreScroll() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(scrollKey) ?? "null") as KeptPlace | null
      sessionStorage.removeItem(scrollKey)
      if (saved?.path !== location.pathname) return
      savedScroll = saved.y
      addEventListener(
        "load",
        () => {
          // taken:  the page lands, and says when it has (`reveal()`)
          if (savedScroll === undefined) return
          const y = savedScroll
          savedScroll = undefined
          scrollTo(0, y)
          // shown once drawn (`holdReveal()`), at the place again:  a page laid out as it draws moves meanwhile
          config!.reveal?.(() => {
            if (Math.abs(scrollY - y) >= 1) scrollTo(0, y)
          })
        },
        { once: true }
      )
    } catch {
      // storage blocked
    }
  }
}

/**
 * The element that has the focus, through shadow roots:  `<ui-textarea>`'s own textarea, not the host around it.
 * - `undefined` when nothing has it
 */
function focusedElement(): Element | undefined {
  let focused = document.activeElement
  while (focused?.shadowRoot?.activeElement) focused = focused.shadowRoot.activeElement
  return focused ?? undefined
}

/**
 * Is `press` a key VS Code should handle, pressed in a page in VS Code's side-bar view (`liveClient()` `forwardKey()`)?
 * - `apple`:  Cmd is the command key;  else Ctrl
 * - `field`:  the key went to a field, `"text"` or `"rich"` (contenteditable);  `undefined`:  to the page
 * - yes:  F1 to F19, with or without modifiers;  and Cmd or Ctrl with any other key, except:
 *   - a modifier on its own
 *   - the page's own edit keys (`editKey()`):  Cmd / Ctrl + A C X V Y F, and + Z and + G with or without Shift
 *   - a key that moves or edits where it is:  arrows, Home, End, Page Up / Down, Backspace, Delete, Enter, Escape,
 *     Space (Cmd + Enter sends a note)
 *   - in a field, on a Mac:  Ctrl without Cmd (Ctrl + A, E, K ... move the caret there)
 *   - in rich text:  + B, I, U
 * - Alt with Cmd / Ctrl is VS Code's too (Cmd + Alt + B, the secondary side bar):  the page's edit keys never take Alt
 * - MUST stay self-contained:  `liveClientScript()` serves it beside `liveClient()`
 */
export function forVsCode(press: KeyPress, { apple, field }: KeyPlace): boolean {
  if (press.isComposing) return false
  if (/^F([1-9]|1[0-9])$/.test(press.key)) return true
  if (!(press.metaKey || press.ctrlKey)) return false
  if (/^(Meta|Control|Shift|Alt|AltGraph|CapsLock|Fn)$/.test(press.key)) return false
  if (/^(Arrow\w+|Home|End|PageUp|PageDown|Backspace|Delete|Enter|Escape| )$/.test(press.key)) return false
  const letter = press.key.toLowerCase()
  if (!press.altKey && (/^[zg]$/.test(letter) || (!press.shiftKey && /^[acxvyf]$/.test(letter)))) return false
  if (!field) return true
  if (apple && !press.metaKey) return false
  return !(field === "rich" && /^[biu]$/.test(letter))
}

/** A key pressed, as `forVsCode()` reads it:  a `KeyboardEvent`'s fields. */
export type KeyPress = Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey"> & {
  isComposing?: boolean
}

/** Where a key was pressed, for `forVsCode()`:  on a Mac or not, and in which kind of field, if any. */
export type KeyPlace = { apple: boolean; field?: "text" | "rich" }

/**
 * What a changed file means to a page (`liveClient()` `onChange()`):
 * - `"page"`:  the page's own file (`file`), or the file at its own address (`address`, a folder's as its
 *   `index.html`)
 *   - why the address:  a component set's page is reported where it's served (`/components/ui/ui-button.html`),
 *     while its `file` is its path in the checkout (`/ui/docs/ui-button.html`;  epic `epic-engine` P40)
 * - `"style"`:  a stylesheet:  swapped in place, if the page uses it
 * - `"script"`:  a script the page loaded (`scripts`), or one in the same folder as one it loaded
 *   (a rebuilt bundle's lazy chunks get new names):  HOT RELOAD
 *   - never for the server's own scripts, under `/api/` (the live client)
 * - `"ignore"`:  any other script (a repo tool)
 * - `"file"`:  anything else:  the page decides (`spell-server:changed`)
 * - `path` and `scripts` are served paths (`servedPath()`)
 * - `scripts` may be a function:  called only when `path` is a script, so any other change walks no script list
 * - MUST stay self-contained:  `liveClientScript()` serves it beside `liveClient()`
 */
export function liveAction(
  path: string,
  { file, scripts, address }: { file: string; scripts: Iterable<string> | (() => Iterable<string>); address?: string }
): LiveAction {
  if (path === file || (address && path === (address.endsWith("/") ? `${address}index.html` : address))) return "page"
  if (/\.css$/.test(path)) return "style"
  if (!/\.m?js$/.test(path)) return "file"
  for (const script of typeof scripts === "function" ? scripts() : scripts) {
    if (script.startsWith("/api/")) continue
    if (path.startsWith(script.slice(0, script.lastIndexOf("/") + 1))) return "script"
  }
  return "ignore"
}

/** What `liveAction()` says a page does with a changed file. */
export type LiveAction = "page" | "style" | "script" | "ignore" | "file"

/**
 * URL `url`, fetched by a page at `base`, as the server reports its changes;  `undefined` for another origin's.
 * - the path, without query or hash
 * - a worktree's file through the main server's `/worktrees/<w>/...`:
 *   `<worktreesPath><w>/...`, its path from the main checkout
 *   - as `LiveReload` reports it, and as `SPELL_SERVER.file` names a worktree's page
 *   - `worktreesPath`:  the worktrees' folder as that path, as the server tells the page (epic `epic-eject` P7)
 *     - that's `SPELL_SERVER.worktreesPath`,
 *       from the repo's `.epic/config.json5` through `PageServer.serveWorktrees()`
 *   - none told (a server serving no worktrees, or one from before P7):
 *     `/.claude/worktrees/`, their default place
 * - MUST stay self-contained:  `liveClientScript()` serves it beside `liveClient()`
 */
export function servedPath(url: string, base: string, worktreesPath = "/.claude/worktrees/"): string | undefined {
  const at = new URL(url, base)
  if (at.origin !== new URL(base).origin) return undefined
  return at.pathname.replace(/^\/worktrees\//, worktreesPath)
}

/**
 * Root path `href` (`/spell-ui/x.ts`), on a page at `pagePath` (`location.pathname`), as that page means it:
 * the checkout serving the page (epic `epic-engine` P46, Owen's Q6:  "a branch's review should show the branch").
 * - a page under a worktree's address (`/worktrees/<w>/...`):  `href` under it, `/worktrees/<w>/spell-ui/x.ts`,
 *   so the branch's code opens, and a file only the branch has
 * - left as it is:  any other page;  anything but a root path (`x.html`, `https:`, `#t3`, `//host`);  the server's
 *   own routes, the same on every checkout (`/api/...`, `/_epic/...`, `/_brand/...`);  one under a worktree already
 * - the ONE rule:  the site header's tabs follow it too (`SiteHeader.href()`)
 * - MUST stay self-contained:  `liveClientScript()` serves it beside `liveClient()`
 */
export function worktreeHref(href: string, pagePath: string): string {
  const worktree = /^\/worktrees\/[^/]+(?=\/)/.exec(pagePath)?.[0]
  if (!worktree || !href.startsWith("/") || href.startsWith("//")) return href
  if (/^\/(?:api\/|_|worktrees\/)/.test(href)) return href
  return `${worktree}${href}`
}

/**
 * What `LIVE_VERSIONS` answers:  what each script asked of holds now, a hash, or `null` for none;
 * and the server's run (`LiveReload.run`) and write token, for a page from an earlier run (epic `epic-engine` I293).
 */
export type LiveVersions = { versions: Record<string, string | null>; run?: string; token?: string }

/**
 * One hot reload for many changes:  `request()` reloads `wait` ms after the LAST request.
 * - `typing()` by then:  the reload waits until `settle()` (focus left a field), then `wait` ms more for quiet,
 *   and asks again
 * - MUST stay self-contained:  `liveClientScript()` serves it beside `liveClient()`
 */
export function reloadGate({ wait, typing, reload }: ReloadGateProps): ReloadGate {
  let timer: ReturnType<typeof setTimeout> | undefined
  let held = false
  const fire = () => {
    timer = undefined
    if (typing()) {
      held = true
      return
    }
    held = false
    reload()
  }
  const later = () => {
    clearTimeout(timer)
    timer = setTimeout(fire, wait)
  }
  return {
    request: later,
    settle: () => {
      if (held) later()
    }
  }
}

/**
 * `reloadGate()` props.
 * - `wait`:  ms of quiet before it reloads
 * - `typing()`:  is the reader typing in a field now?
 * - `reload()`:  reload the page
 */
export type ReloadGateProps = {
  wait: number
  typing: () => boolean
  reload: () => void
}

/** What `reloadGate()` returns:  `request()` a reload;  `settle()` when focus leaves a field. */
export type ReloadGate = { request: () => void; settle: () => void }

/**
 * What `liveClient()` keeps on `window`.
 * - `SPELL_SERVER`:  injected by the server (`ServerConfig`)
 * - `__spellLive`:  the client has run (once per page)
 * - `__spellLiveChange`:  hand this page a changed file's path:  how a parent passes changes to its same-origin frames
 */
type LiveWindow = Window & {
  SPELL_SERVER?: ServerConfig
  __spellLive?: boolean
  __spellLiveChange?: (path: string, page?: PageSource) => void
}

/**
 * A live reload's NEW page, held behind the old one until it has drawn and landed, then cross-faded in
 * (epic `epic-engine` I164;  Owen, 2026-10-29:  "Page still redraws awkwardly sometimes.  Can you use a page
 * transition to redraw without visual flash?").
 * - Measured before, on an epic page:  a reload showed a white frame, then ~150ms of the bare background (the
 *   elements not drawn yet), then the page at its top, then the page where the reader was.
 * - Runs INLINE in every served page's `<head>` (`holdRevealScript()`, `WebServer`'s injected tags), before
 *   anything draws:  the live client itself comes later, deferred.
 * - Every page opts in to cross-document view transitions (`@view-transition { navigation: auto }`), so the live
 *   client's `reload()` (a replace navigation to the page itself) runs one;  any other navigation skips it
 *   (`pageswap`):  links open as they always did
 * - NOT in a frame (VS Code's side bar):  no view transition there (epic `epic-engine` I231;  Owen, 2026-11-08:  the side
 *   bar's page came back after an auto-refresh zoomed way in, about twice its size, until reloaded by hand)
 *   - the new page is drawn unseen instead, at its place again, then faded in:  the old page can't be held behind it
 * - the new page, after such a reload (`KeptPlace.hold`, for this path):
 *   - its address's `#id` is put back, before any runtime reads it
 *   - its view transition's animations wait at their start:  the old frame stays up, the new page draws behind it
 *   - `SPELL_SERVER.reveal()` lets them run, `FADE_MS`, no slide, once what the page asked to wait for
 *     (`revealAfter()`) has settled and its `<ui-root>`s are ready:  the docs runtime calls it once it has landed and
 *     wears its theme, the live client on `load` for any other page (`restoreScroll()`);  at the latest after `HOLD_MS`
 *   - measured on Spell UI's site:  `load` came before its layout was even mounted, so the site waits for that too
 *   - less motion asked for (`prefers-reduced-motion`):  no fade, the new page just shows when it's ready
 * - MUST stay self-contained, as `liveClient()`:  served as text
 * - NEVER throws:  without view transitions or storage, a reload is a plain reload
 */
export function holdReveal(scrollKey: string): void {
  // how long the new page may stay hidden behind the old one at most, in ms:  a page that never says it's ready
  const HOLD_MS = 2500
  // how long the cross-fade takes, in ms:  short, so it reads as a swap, not motion
  const FADE_MS = 150
  const config = (window as unknown as LiveWindow).SPELL_SERVER
  if (!config) return
  try {
    if (window.parent === window) {
      const style = document.createElement("style")
      style.textContent = "@view-transition { navigation: auto; }"
      ;(document.head ?? document.documentElement).append(style)
    }
  } catch {
    return
  }
  const kept = (): KeptPlace | null => {
    try {
      return JSON.parse(sessionStorage.getItem(scrollKey) ?? "null") as KeptPlace | null
    } catch {
      return null
    }
  }
  // only the live client's own reload cross-fades:  a link, a form, back and forward stay as they were
  addEventListener("pageswap", (event) => {
    const transition = (event as Event & { viewTransition?: ViewTransition | null }).viewTransition
    const place = kept()
    if (transition && !(place?.hold && place.path === location.pathname)) transition.skipTransition()
  })
  // what the page said to wait for (`revealAfter()`), whether it's asked to show, whether it has
  const waits: Promise<unknown>[] = []
  let isAsked = false
  let isShown = false
  let held: ViewTransition | undefined
  // in a frame:  the new page is hidden, to fade in by itself (no view transition there)
  let isFading = false
  config.revealAfter = (ready) => {
    waits.push(Promise.resolve(ready).catch(() => undefined))
  }
  config.reveal = (settle) => {
    if (isAsked) return
    isAsked = true
    void Promise.all(waits)
      .then(rootsDrawn)
      .then(() => {
        settle?.()
        show()
      })
  }
  const place = kept()
  if (!place?.hold || place.path !== location.pathname) return
  if (place.hash && !location.hash) history.replaceState(history.state, "", place.hash)
  if (window.parent !== window) {
    isFading = true
    document.documentElement.style.opacity = "0"
    setTimeout(show, HOLD_MS)
    return
  }
  addEventListener(
    "pagereveal",
    (event) => {
      const transition = (event as Event & { viewTransition?: ViewTransition | null }).viewTransition
      if (!transition) return
      held = transition
      transition.ready.then(
        () => {
          for (const animation of fades()) {
            animation.effect?.updateTiming({ duration: FADE_MS })
            if (!isShown) animation.pause()
          }
        },
        () => undefined
      )
      setTimeout(show, HOLD_MS)
    },
    { once: true }
  )

  /** Let the held transition run:  the cross-fade, or with less motion asked for, straight to the new page. */
  function show() {
    if (isShown) return
    isShown = true
    if (isFading) return fadeIn()
    if (!held) return
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return held.skipTransition()
    for (const animation of fades()) animation.play()
  }

  /** A page drawn hidden in a frame, shown:  faded in, or with less motion asked for, at once. */
  function fadeIn() {
    const { style } = document.documentElement
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return style.removeProperty("opacity")
    style.transition = `opacity ${FADE_MS}ms`
    requestAnimationFrame(() => {
      style.removeProperty("opacity")
      setTimeout(() => style.removeProperty("transition"), FADE_MS * 2)
    })
  }

  /** The view transition's animations:  its old and new snapshots, and their group. */
  function fades(): Animation[] {
    return document.getAnimations().filter((animation) => {
      const effect = animation.effect as KeyframeEffect | null
      return !!effect?.pseudoElement?.startsWith("::view-transition")
    })
  }

  /**
   * Resolves once every `<ui-root>` on the page is ready (`:state(ready)`:  its elements drawn), two frames later;
   * polled each frame, since its `ui-ready` may have gone by
   */
  function rootsDrawn(): Promise<void> {
    const isWaiting = (root: Element) => {
      try {
        return !root.matches(":state(ready)")
      } catch {
        return false
      }
    }
    return new Promise((done) => {
      const look = () => {
        if (isShown || !Array.from(document.querySelectorAll("ui-root")).some(isWaiting))
          requestAnimationFrame(() => requestAnimationFrame(() => done()))
        else requestAnimationFrame(look)
      }
      look()
    })
  }
}

/** `holdReveal()` as inline script text, for every served page's `<head>` (`WebServer`). */
export function holdRevealScript(): string {
  // the shim:  as `liveClientScript()`'s
  return `var __name = (fn) => fn;(${holdReveal.toString()})(${JSON.stringify(SCROLL_KEY)})`
}

/**
 * Where a live reload leaves the page, in `sessionStorage` (`SCROLL_KEY`), for the new page to pick up:
 * - `path`:  the page's path, so another page never takes it
 * - `y`:  the scroll
 * - `hash`:  the address's `#id`, which the reload leaves off (`reload()`)
 * - `hold`:  the new page waits behind the old one until it's ready (`holdReveal()`)
 */
type KeptPlace = { path: string; y: number; hash?: string; hold?: boolean }

/**
 * `sessionStorage` key for the place a live reload keeps (`KeptPlace`).
 * - NOT util's `PrefStore`:  `liveClient()` is sent to the page as text, so it imports nothing
 */
const SCROLL_KEY = "spell-server:scroll"

/**
 * `liveClient` as a classic script, for `/api/server/live.js`:  the helpers it calls first
 * (`forVsCode()`, `liveAction()`, `servedPath()`, `worktreeHref()`, `reloadGate()`, `focusedElement()`).
 * - HACK: `__name` is a no-op shim:  tsx / esbuild's `keepNames` wraps nested functions in `__name(fn, "fn")`,
 *   a helper that lives in the MODULE, not in the stringified function
 */
export function liveClientScript(): string {
  return [
    "// spell server:  live reload and page edits (spell/src/server/liveClient.ts)",
    "var __name = (fn) => fn;",
    forVsCode.toString(),
    liveAction.toString(),
    servedPath.toString(),
    worktreeHref.toString(),
    reloadGate.toString(),
    focusedElement.toString(),
    `(${liveClient.toString()})(${JSON.stringify(SCROLL_KEY)})`,
    ""
  ].join("\n")
}

////////////////
// ## The live channel's addresses, and joining it from a page the server didn't serve
////////////////

/**
 * The page server's own calls, under `/api/` like every call (epic `people-and-orgs`, P16).
 * - `GET /api/server`:  the page server's `ServerInfo` (which checkout, branch and port)
 *   - what the openers ask
 *   - `PageServer` answers it;  a plain `WebServer` doesn't
 * - `/api/server/live` (`LIVE_EVENTS`) and `/api/server/live.js` (`LIVE_SCRIPT`):  live reload, on any live `WebServer`
 * - `/api/server/versions` (`LIVE_VERSIONS`):  what a page's scripts hold now, on any live `WebServer`
 * - Here, beside the live client, not in `WebServer.ts`:  a page's own code joins the channel by them
 *   (`joinLiveChannel()`), and must not load the server's node code to do it.
 */
export const SERVER_API = "/api/server"

/** Where a live page opens its live-reload websocket (`LiveReload.events`). */
export const LIVE_EVENTS = `${SERVER_API}/live`

/** Where a live page loads its live client from (`liveClientScript()`). */
export const LIVE_SCRIPT = `${SERVER_API}/live.js`

/**
 * The live channel's event saying a rebuild after an update holds what pages load, or has ended
 * (`BundleBuild`;  epic `editor` T178):  `{ build, waiting }`, `build` the checkout being rebuilt.
 * - a standing event (`LiveReload.keep()`):  a page that connects while one waits hears it too
 * - the live client shows a box while its page is held (`rebuildNotice()`);  it writes the name as a literal
 */
export const BUNDLES_WAITING_EVENT = "bundles-waiting"

/**
 * Where a live page asks what its scripts hold now (`WebServer.versionsOf()`),
 * and the server's run and write token (`LiveVersions`):
 * `GET /api/server/versions?path=/a.js&path=/b.js` => `{ versions: { "/a.js": "<sha1>", "/b.js": null }, run, token }`.
 * - after the server restarts, a page takes the new token,
 *   and reloads only when one of ITS scripts changed (epic `epic-engine` I293)
 * - the token as every page it serves carries it:  a page of another origin can't read the answer,
 *   and the host check turns away every other host
 */
export const LIVE_VERSIONS = `${SERVER_API}/versions`

/**
 * Join the page server's live channel from a page it didn't serve, which reaches its `/api` through a proxy:
 * the editor, served by vite.
 * - Then the page hears `spell-server:changed`, `spell-server:down` and `spell-server:up` as a served page does,
 *   so it can watch files with `watchServerFiles()` (spell/util's polling) rather than ask every few seconds.
 * - How:  it sets `window.SPELL_SERVER` itself, and loads the live client (`LIVE_SCRIPT`), both through the proxy.
 *   - no write token:  the page saves through its own routes, never the live client's
 *   - no `run`:  a restart of the page server never reloads it (epic `epic-engine` I329:  the editor outlives one)
 * - The page's code stays its own:
 *   every changed script it loaded is taken (`spell-server:scripts-reloading`, `preventDefault()`),
 *   so the live client never reloads it for new code;  its own dev server does that.
 * - Not in a frame:  the live client would hand a frame's keys and right-clicks to VS Code.
 * - Returns whether it joined;  a page already on the channel (a served page) counts.
 * - SIDE EFFECT:  adds a `<script>` to the page's `<head>`, and a listener on `window`.
 */
export function joinLiveChannel(): boolean {
  const holder = window as unknown as LiveWindow
  if (holder.SPELL_SERVER || holder.__spellLive) return true
  if (window.parent !== window) return false
  holder.SPELL_SERVER = { port: Number(location.port) || 0, token: "", events: LIVE_EVENTS, file: "" }
  addEventListener("spell-server:scripts-reloading", (event) => event.preventDefault())
  const script = document.createElement("script")
  script.src = LIVE_SCRIPT
  document.head.append(script)
  return true
}

/** Is the page's live channel open now (`ServerConfig.connected`)?  `false` with no live client on the page. */
export function isLiveChannelOpen(): boolean {
  return !!(window as unknown as LiveWindow).SPELL_SERVER?.connected
}
