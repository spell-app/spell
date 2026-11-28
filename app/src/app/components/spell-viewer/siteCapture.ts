import type { SiteHead, SitePageEntry } from "spell/parser/core/core.types"

/**
 * A `<spell-viewer>`'s site, drawn in a headless page, written down as markup a page paints before any script
 * (epic `solid-2-final` P36):  what `SiteOnServer` sends into its headless page, one page of a site at a time.
 * - The viewer and every element inside it keep their shadow roots, written as declarative
 *   `<template shadowrootmode="open">`s:  P16's server-drawn shadow roots, which each element draws again in place of
 *   as it starts (`UIComponent`, "Server-drawn shadow roots").
 * - A shadow root's ADOPTED sheets, which markup can't hold, become `<link>`s first in it, to files of their text
 *   (`sheets`), one per sheet, the same address wherever it's adopted;  the document's own adopted sheets too, for its
 *   head (`pageSheets`).
 * - Each sheet's text as it was made (`SheetTexts`:  Spell UI's, the runner's), else read back from its rules, which lose a
 *   shorthand of `var()`s (`border: var(--x)` reads as empty longhands).
 * - An element's custom states, which a page can't set before a script runs, go in the attribute its linked sheets
 *   select beside `:state()` (`data-ui-states`, Spell UI's `UIComponent.SERVER_STATES`):  each sheet says so.
 * - The program's own elements (a view's) are drawn as stand-ins, `<spell-drawn-view data-spell-tag="...">`, their
 *   sheets selecting them by that tag:  defined on the page, one would start by itself as its code loaded, with no
 *   thing of its own, beside the program's.  Spell UI's and the app's own elements keep their tags.
 * - Its sheets' addresses on the headless page's own origin are made the site's own (`/element/ui/x.woff2`).
 * - Plain DOM, and NOTHING outside each function:  Playwright sends the function's text into the page
 *   (`page.evaluate()`), so it may call only what's defined inside it.
 * - The page is left as it was:  the links and states it writes for the markup are taken out again.
 */

/** What `captureSite()` writes down. */
export type CapturedSite = {
  /** the viewer, its shadow roots declarative, its sheets linked:  `<spell-viewer ...><template ...>...</spell-viewer>` */
  viewer: string
  /** each sheet's text, by the file name its links name (`<hash>.css`) */
  sheets: Record<string, string>
  /** the files of the document's own adopted sheets, in order, for the page's head */
  pageSheets: string[]
  /** the site's pages, from the running site (`DOMSpellViewerElement.site`):  `[]` with none */
  pages: SitePageEntry[]
  /** what the page shown says of itself, as the site told its host (`SiteHead`) */
  head?: SiteHead
  /** the document's title then */
  title: string
  /** every link the drawing holds, made whole (`a[href]`, in every shadow root):  the next pages to write */
  links: string[]
}

/**
 * Write down the `<spell-viewer>` on the page -- see the module.
 * - `sheetsHref`:  where the sheet files will be, as the links name them:  `/__sheets/`
 * - throws when the page has no `<spell-viewer>`
 */
export function captureSite({ sheetsHref }: { sheetsHref: string }): CapturedSite {
  const STATES = "data-ui-states"
  // the elements that start over a server's drawing themselves:  Spell UI's, and the app's own
  const OWN_TAG = /^(ui|spell)-/
  const STAND_IN = "spell-drawn-view"
  const STAND_IN_TAG = "data-spell-tag"
  const STATE = /:state\(([\w-]+)\)/g
  const viewer = document.querySelector("spell-viewer") as
    | (HTMLElement & { site?: { pages: SitePageEntry[]; head?: SiteHead } })
    | null
  if (!viewer) throw new TypeError("captureSite():  the page has no <spell-viewer>")

  // what each sheet was made from (`SheetTexts`, its key written out:  nothing is imported here)
  const sheetTexts = (globalThis as { [key: symbol]: WeakMap<CSSStyleSheet, string> | undefined })[
    Symbol.for("spell:sheet-texts")
  ]
  const sheets: Record<string, string> = {}
  const fileOf = new Map<CSSStyleSheet, string>()
  const stateNames = new Set<string>()
  /** a sheet's file:  its text kept, each `:state(x)` matching the states' attribute too */
  const fileFor = (sheet: CSSStyleSheet): string => {
    let file = fileOf.get(sheet)
    if (file) return file
    // as it was made, when we know:  its rules read back lose a shorthand of `var()`s
    let css = sheetTexts?.get(sheet) ?? ""
    if (!css)
      try {
        css = [...sheet.cssRules].map((rule) => rule.cssText).join("\n")
      } catch {
        // a sheet from elsewhere we may not read:  left out
      }
    // its addresses from this page's own origin, so the sheet works wherever the drawing is served
    css = css.split(location.origin + "/").join("/")
    css = css.replace(STATE, (state, name: string) => {
      stateNames.add(name)
      return `:is(${state}, [${STATES}~="${name}"])`
    })
    // FNV-1a, enough to tell sheets apart
    let hash = 0x811c9dc5
    for (let index = 0; index < css.length; index++) hash = Math.imul(hash ^ css.charCodeAt(index), 0x01000193)
    file = `${(hash >>> 0).toString(16).padStart(8, "0")}-${css.length.toString(36)}.css`
    sheets[file] = css
    fileOf.set(sheet, file)
    return file
  }

  //////
  // every shadow root, the viewer's first
  const roots: ShadowRoot[] = []
  const visit = (node: ParentNode) => {
    for (const element of node.querySelectorAll("*")) {
      const root = element.shadowRoot
      if (root) {
        roots.push(root)
        visit(root)
      }
    }
  }
  if (viewer.shadowRoot) {
    roots.push(viewer.shadowRoot)
    visit(viewer.shadowRoot)
  }
  visit(viewer)

  //////
  // a mark for each root's adopted sheets, first in it, written out as its links below:  a real `<link>` would load
  const MARK = "spell-sheet-links"
  const added: Element[] = []
  for (const root of roots) {
    const files = [...root.adoptedStyleSheets].map(fileFor)
    if (!files.length) continue
    const mark = document.createElement(MARK)
    mark.setAttribute("files", files.join(" "))
    root.prepend(mark)
    added.push(mark)
  }
  const pageSheets = [...document.adoptedStyleSheets].map(fileFor)

  //////
  // each custom element's states, as the attribute its sheets select;  taken out again below
  const marked: Element[] = []
  const custom = [viewer, ...roots.flatMap((root) => [...root.querySelectorAll("*")])].filter((element) =>
    element.localName.includes("-")
  )
  for (const element of custom) {
    const states = [...stateNames].filter((name) => {
      try {
        return element.matches(`:state(${name})`)
      } catch {
        return false
      }
    })
    if (!states.length || element.hasAttribute(STATES)) continue
    element.setAttribute(STATES, states.join(" "))
    marked.push(element)
  }

  //////
  // the markup, then the page as it was;  each mark its links
  let inner: string
  try {
    inner = viewer.getHTML({ shadowRoots: roots })
  } finally {
    for (const link of added) link.remove()
    for (const element of marked) element.removeAttribute(STATES)
  }
  inner = inner.replace(new RegExp(`<${MARK} files="([^"]*)"></${MARK}>`, "g"), (_mark, files: string) =>
    files
      .split(" ")
      .map((file) => `<link rel="stylesheet" href="${sheetsHref}${file}">`)
      .join("")
  )
  // the program's own elements (a view's, `<galaxy-guide-film-card>`) drawn as stand-ins:  defined on the page, one
  // would start as it loaded, with no thing of its own;  their sheets select the stand-in by the tag it was
  const programTags = new Set(
    custom
      .map((element) => element.localName)
      .filter((tag) => tag !== "spell-viewer" && !OWN_TAG.test(tag) && !!customElements.get(tag))
  )
  for (const tag of programTags) {
    inner = inner
      .replace(new RegExp(`<${tag}(?=[\\s>/])`, "g"), `<${STAND_IN} ${STAND_IN_TAG}="${tag}"`)
      .replace(new RegExp(`</${tag}>`, "g"), `</${STAND_IN}>`)
    const selector = new RegExp(`(^|[\\s,>+~(}])${tag}(?=[\\s,.:#\\[>+~){])`, "g")
    for (const file of Object.keys(sheets))
      sheets[file] = sheets[file]!.replace(selector, (_tag, before: string) => `${before}[${STAND_IN_TAG}="${tag}"]`)
  }
  const shell = viewer.cloneNode(false) as HTMLElement
  const open = shell.outerHTML.slice(0, shell.outerHTML.lastIndexOf("</"))

  const links = new Set<string>()
  for (const root of [document, ...roots])
    for (const anchor of root.querySelectorAll("a[href]")) {
      const href = (anchor as HTMLAnchorElement).href
      if (href) links.add(href)
    }
  const site = viewer.site
  return {
    viewer: `${open}${inner}</spell-viewer>`,
    sheets,
    pageSheets,
    pages: site?.pages ?? [],
    head: site?.head,
    title: document.title,
    links: [...links]
  }
}

/**
 * Resolves once the `<spell-viewer>` on the page has drawn its program and nothing in it has changed for `quietMs`:
 * `"quiet"`;  `"timed out"` after `maxMs`, however it is.
 * - `drawn`:  wait first for the program to have drawn something (`.SpellAppApp` holding an element).
 * - What changes:  any node or attribute, in the viewer or any shadow root inside it (watched as each one appears).
 * - Plain DOM, nothing outside the function (above).
 */
export function whenSiteSettles({
  quietMs,
  maxMs
}: {
  quietMs: number
  maxMs: number
}): Promise<"quiet" | "timed out"> {
  return new Promise((resolve) => {
    const start = performance.now()
    let last = performance.now()
    const watched = new WeakSet<Node>()
    // oxlint-disable-next-line spell-ui/no-mutation-observer -- runs inside a headless page, sent as text:  no `E` there
    const observer = new MutationObserver(() => {
      last = performance.now()
      watchAll()
    })
    const watch = (node: Node) => {
      if (watched.has(node)) return
      watched.add(node)
      observer.observe(node, { childList: true, subtree: true, attributes: true, characterData: true })
    }
    const watchAll = () => {
      const viewer = document.querySelector("spell-viewer")
      if (!viewer) return
      watch(viewer)
      const visit = (node: ParentNode) => {
        for (const element of node.querySelectorAll("*")) {
          if (!element.shadowRoot) continue
          watch(element.shadowRoot)
          visit(element.shadowRoot)
        }
      }
      if (viewer.shadowRoot) {
        watch(viewer.shadowRoot)
        visit(viewer.shadowRoot)
      }
    }
    const isDrawn = () => !!document.querySelector("spell-viewer")?.shadowRoot?.querySelector(".SpellAppApp *")
    const look = () => {
      const now = performance.now()
      if (now - start > maxMs) {
        observer.disconnect()
        return resolve("timed out")
      }
      watchAll()
      if (isDrawn() && now - last >= quietMs) {
        observer.disconnect()
        return resolve("quiet")
      }
      // oxlint-disable-next-line spell-ui/no-raw-timer -- runs inside a headless page, sent as text:  no `E` there
      setTimeout(look, 50)
    }
    look()
  })
}
