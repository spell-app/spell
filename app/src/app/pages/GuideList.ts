import { $fetch, readJSON5 } from "spell/util"
import { appTexts } from "spell/app/app/ui/AppTexts"

/**
 * The guides that ship with Spell, as the app reads them (epic `epic-engine` P79):  their list and one guide's body,
 * from the installed package, through the app's server (`/api/guides/`, `appRoutes.ts`).
 * - No Solid:  the Guides page (`<GuidesPage>`) and the home page's guides (`<HomeGuides>`) both read it.
 */

/** Who a guide is for. */
export type Audience = "makers" | "programmers"

/** One shipped guide, as `guides.json5` lists it (`ShippedGuides`, spell-epic's `epic guides index`). */
export type ShippedGuide = { path: string; title: string; description: string; audience: Audience; topic: string }

/**
 * One topic of the Guides page, in the list's order (`topics.json5`, epic `docs` P4):  the overview's groups.
 * - `section`:  where the overview says what the topic holds, `guides/overview/overview.html#data`
 */
export type GuideTopic = { name: string; section?: string }

/** A Start here entry:  a guide, or a chapter of one (`anchor`). */
export type StartHere = { order: number; path: string; title: string; anchor?: string }

/**
 * `guides.json5`.
 * - `topics`:  missing from a list written before epic `docs` P4;  then the topics sort by name
 */
export type GuideList = { topics?: GuideTopic[]; guides: ShippedGuide[]; startHere: StartHere[] }

/** The shipped guides' list;  throws `$fetch()`'s error when the package has none. */
export async function readGuideList(): Promise<GuideList> {
  const text = await $fetch<string>({ url: `${GUIDES_API}/guides.json5`, cache: "no-cache" })
  return (await readJSON5(text, "guides.json5")) as GuideList
}

/**
 * One guide as the app shows it (`readGuideBody()`):  its page's `<main>`, and what the page needs around it.
 * - `classes`:  the classes of the page's `<body>`, of the column around its `<main>` and of `<main>` itself
 *   (`spell-overview`, `spell-doc`, `spell-doc-main`):  the app draws a box for each, so the guide's own sheet
 *   finds what it styles
 * - `styles`:  the guide's OWN stylesheets, the ones beside it (`overview.css`), at their file's address;
 *   never the docs site's shared `spell-doc.css`:  the app draws a guide in its own theme
 * - `scripts`:  the guide's own module scripts beside it (`card-dialogs.js`), at their file's address;
 *   the app imports each, and calls its `attach(root)` export with the guide's box (`<GuideBody>`)
 */
export type GuideBody = {
  /** the page's `<title>` */
  title: string
  /** its `<main>`'s markup, its relative addresses made its files' (`addressesFrom()`) */
  html: string
  /** the classes of its `<body>`, its column and its `<main>` */
  classes: { page: string; column: string; main: string }
  /** its own stylesheets' addresses */
  styles: string[]
  /** its own module scripts' addresses */
  scripts: string[]
}

/**
 * Guide `path`'s body (`guides/data/data.html`):  its `<main>`, less what only the epic pages' site draws
 * (the breadcrumb, the page head's sticky wrapper, scripts);  throws `$fetch()`'s error when it isn't there.
 * - Every RELATIVE address in it (`pictures/address.light.svg`, `things.html`) is made its file's,
 *   under the app server's guides (`/api/guides/overview/pictures/address.light.svg`):
 *   read against the app's own address, `/guides/overview/`, it would reach the app's pages instead
 * - Root addresses (`/guides/data/data.html`, `/README.md`) stay as written:  a link to a guide opens here
 */
export async function readGuideBody(path: string): Promise<GuideBody> {
  const inGuides = path.replace(/^guides\//, "")
  const text = await $fetch<string>({ url: `${GUIDES_API}/${inGuides}`, cache: "no-cache" })
  const page = new DOMParser().parseFromString(text, "text/html")
  const main = page.querySelector("main") ?? page.body
  const column = main.parentElement !== page.body ? main.parentElement : undefined
  const besideIt = (selector: string, attribute: string) =>
    [...page.querySelectorAll(selector)]
      .map((element) => element.getAttribute(attribute) ?? "")
      .filter(isRelative)
      .map((address) => fileAddressFor(inGuides, address))
  const styles = besideIt('link[rel~="stylesheet"]', "href")
  const scripts = besideIt('script[type="module"]', "src")
  for (const away of main.querySelectorAll(LEFT_OUT)) away.remove()
  // the title stays, out of the site's sticky head
  for (const sticky of main.querySelectorAll("ui-sticky.spell-h1")) sticky.replaceWith(...sticky.querySelectorAll("h1"))
  addressesFrom(main, inGuides)
  const classes = {
    page: page.body.className,
    column: column?.className ?? "",
    main: main === page.body ? "" : main.className
  }
  return { title: page.title || path, html: main.innerHTML, classes, styles, scripts }
}

/**
 * Every relative address in `element`'s tree, written in the guide at `path` (inside the guides,
 * `overview/overview.html`), made its file's under the app server's guides (`fileAddressFor()`).
 * - the attributes that hold one:  `URL_ATTRIBUTES`, `<ui-card link>` and `<ui-include source>` among them
 * - SIDE EFFECT:  rewrites `element`'s tree in place
 */
export function addressesFrom(element: Element, path: string): void {
  for (const node of element.querySelectorAll("*"))
    for (const name of URL_ATTRIBUTES) {
      const address = node.getAttribute(name)
      if (address !== null && isRelative(address)) node.setAttribute(name, fileAddressFor(path, address))
    }
}

/**
 * `address`, written in the guide at `path` (`overview/overview.html`), as its file's address:
 * `things.html` => `/api/guides/overview/things.html`;  one that climbs out of the guides, its root path.
 */
export function fileAddressFor(path: string, address: string): string {
  const url = new URL(address, `${BASE}/guides/${path}`)
  const file = url.pathname.startsWith("/guides/") ? GUIDES_API + url.pathname.slice("/guides".length) : url.pathname
  return file + url.search + url.hash
}

/**
 * A link to a page under the guides, as that page's path (`guides/data/data.html`) and anchor;
 * else `undefined`.
 * - by its docs-site address (`/guides/data/data.html#views`) or its file's (`/api/guides/data/data.html`)
 */
export function guideLinkFor(href: string): { path: string; anchor?: string } | undefined {
  const found = GUIDE_LINK.exec(href)
  return found ? { path: `guides/${found[1]}`, anchor: found[2] || undefined } : undefined
}

/** Whether `address` is relative to its page:  not empty, a `#hash`, a root path (`/x`) or a scheme (`https:`). */
function isRelative(address: string): boolean {
  return !!address && !/^(?:[a-z][\w+.-]*:|\/|#)/i.test(address)
}

/** Where the app's server answers for the shipped guides (`appRoutes.ts`' `GUIDES_API`). */
const GUIDES_API = "/api/guides"

/** A made-up origin to read addresses against:  only the path of the result is kept. */
const BASE = "https://guide.invalid"

/** The attributes a guide writes an address in. */
const URL_ATTRIBUTES = ["src", "href", "link", "source", "poster"] as const

/** A link to a page under the guides, by its docs-site address or its file's:  the path inside them, the anchor. */
const GUIDE_LINK = /^\/(?:api\/)?guides\/([^#?]+\.html)(?:#(.*))?$/

/** What only the epic pages' site draws:  left out of a guide shown in the app. */
const LEFT_OUT = "ui-breadcrumbs.spell-crumbs, script, spell-site-header"

/** A Start here entry's line:  its guide's description, or, for a chapter, which guide it's in. */
export function startHereLine(list: GuideList, entry: StartHere): string {
  const guide = list.guides.find((each) => each.path === entry.path)
  if (!guide) return ""
  return entry.anchor ? appTexts.text("guidesChapterOf", { guide: guide.title }) : guide.description
}
