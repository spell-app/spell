/**
 * A tab the editor's Preview opened:  the run page showing the app alone, none of Spell's bars round it
 * (epic `editor` I327;  Owen:  "show the app in 'build' mode in a new tab so we can see things without the spell
 * editor chrome, e.g. to test and look at the routing").
 * - The editor opens the run page's address with `?preview` (`PREVIEW_QUERY`, `editor.preview()`).
 * - The run page, as it starts, takes `?preview` off the address and notes it in the TAB's session storage
 *   (`isPreviewTab()`):  so the address shows only the site's own, `/run/<project>/films/4`, as it moves about, and
 *   a reload of the tab is a preview still.
 * - Per tab:  the same address opened in another tab, or typed, is the run page with its bars.
 * - NEVER imports anything:  the run page's entry calls it before the site reads its address.
 */

/** The query the editor's Preview opens the run page with. */
export const PREVIEW_QUERY = "preview"

/** The session storage key a preview tab is noted under. */
const PREVIEW_KEY = "spell:run-preview"

/**
 * Is this tab a preview?  Opened with `?preview`, or reloaded after it was.
 * - SIDE EFFECTS:  takes `?preview` off the address (`history.replaceState()`, the site's own query and hash kept as
 *   they are), and notes the tab in its session storage.
 * - NEVER throws:  without session storage (a private window's), a reload shows the bars again.
 */
export function isPreviewTab(): boolean {
  const { pathname, search, hash } = location
  const parts = search.slice(1).split("&")
  const others = parts.filter((part) => part !== PREVIEW_QUERY && !part.startsWith(`${PREVIEW_QUERY}=`))
  if (others.length < parts.length) {
    const query = others.filter(Boolean).join("&")
    history.replaceState(history.state, "", `${pathname}${query ? `?${query}` : ""}${hash}`)
    try {
      sessionStorage.setItem(PREVIEW_KEY, "yes")
    } catch {
      // no session storage:  a preview until the tab reloads
    }
    return true
  }
  try {
    return sessionStorage.getItem(PREVIEW_KEY) === "yes"
  } catch {
    return false
  }
}

/** `url`, a run page's address (`/run/<project>/films/4?order=-name#record/1`), opened as a preview:  `?preview` added. */
export function previewUrlFor(url: string): string {
  const hashAt = url.indexOf("#")
  const [path, hash] = hashAt < 0 ? [url, ""] : [url.slice(0, hashAt), url.slice(hashAt)]
  return `${path}${path.includes("?") ? "&" : "?"}${PREVIEW_QUERY}${hash}`
}
