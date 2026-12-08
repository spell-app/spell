/**
 * A tab showing the editor stays the editor when it's loaded again (epic `editor` I364).
 * - Why:  the editor's Run is at `/run/<project>`, the run page's address too.
 *   Opened straight, that address is the run page (`editorPageFor()`), so every reload of the editor in Run landed
 *   there:  vite's own reloads as code changed, the editor reloading as Spell restarted, the browser's Reload.
 * - How:
 *   - as the editor's page goes, it notes its address in the TAB's session storage (`EDITOR_AT_KEY`)
 *     - and as the tab goes out of sight, and as the browser freezes it:  a tab the browser throws away to save
 *       memory (Chrome's Memory Saver), or whose page crashed, is loaded again with no `pagehide`, so in Run it
 *       came back as the run page, its slim bar and an Edit that reloads (epic `system-page` I39)
 *   - the run page, opened at that same address in that tab, asks for the editor instead, before it draws anything:
 *     the same address with `?editor` (`EDITOR_QUERY`;  `run.html`'s first script)
 *   - the editor's server sends the editor for an address with `?editor`, and the editor takes it off the address as
 *     it starts (`keepEditorOnReload()`)
 * - Per tab:  a `/run/` link opened in another tab, or typed, is still the run page.
 * - NEVER imports anything:  `index.tsx` calls it before the router reads the address.
 */

/** The session storage key the editor's address is noted under as its page goes;  `run.html` reads it too. */
export const EDITOR_AT_KEY = "spell:editor-at"

/** The query asking the editor's server for the editor at a `/run/` address;  `editorPageFor()` reads it too. */
export const EDITOR_QUERY = "editor"

/** Set by `leaveEditor()`:  the page goes on purpose to whatever the server sends, so nothing is noted. */
let isLeaving = false

/**
 * As the editor starts:  take `?editor` off the address, forget the note, and note the address again as the page goes,
 * goes out of sight or freezes.
 * - SIDE EFFECTS:  `history.replaceState()`;  listens to `pagehide`, `freeze`, `visibilitychange` and `pageshow`.
 * - NEVER throws:  without session storage (a private window's), a reload in Run is the run page, as before.
 */
export function keepEditorOnReload(): void {
  const url = new URL(location.href)
  if (url.searchParams.has(EDITOR_QUERY)) {
    url.searchParams.delete(EDITOR_QUERY)
    history.replaceState(history.state, "", url.pathname + url.search + url.hash)
  }
  forget()
  addEventListener("pagehide", note)
  // a tab the browser throws away never gets `pagehide`:  noted as it goes out of sight, or freezes
  document.addEventListener("freeze", note)
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && note())
  // back from the browser's back-forward cache:  the editor again, so the note is stale
  addEventListener("pageshow", (event) => event.persisted && forget())
}

/**
 * The editor loads its address again ON PURPOSE to get whatever page the server sends for it:
 * a group that holds its own page (`GroupPage`'s `showsOwnPage()`).
 */
export function leaveEditor(): void {
  isLeaving = true
  forget()
}

/** Note the editor's address now, for a reload of this tab;  not once it's leaving on purpose.  NEVER throws. */
function note(): void {
  if (isLeaving) return
  try {
    sessionStorage.setItem(EDITOR_AT_KEY, location.pathname)
  } catch {
    // no session storage:  a reload in Run is the run page
  }
}

/** Forget the note:  only a page going, hidden or frozen leaves one.  NEVER throws. */
function forget(): void {
  try {
    sessionStorage.removeItem(EDITOR_AT_KEY)
  } catch {
    // no session storage:  nothing noted
  }
}
