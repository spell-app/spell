import { camelCase } from "spell/util"

/****************
 * ### `ReactShellPatch`
 * The edits a new page needs in the app's SHELL -- its route constants, router, side menu and breadcrumbs --
 * made to copies of those files, so `spell react export` can print them as a patch:  they're never written into the app.
 * - Each edit copies the app's own newest line of its kind, so it reads as the app's:
 *   - routes:  the page's path, under its feature's key in the routes object (`ROUTES.publicServers.jsonPlaceholder`)
 *   - router:  the last `lazy(() => import(...))` line, and the last route line, each with the page put in
 *   - side menu:  the last item that goes to a route, the page's title and route put in
 *   - breadcrumbs:  the last `["/path", "Trail > Name"]` line, the page's path and trail put in
 * - What it can't place (no line of that kind) it says in `notes`, for a person to add by hand.
 * - Text only:  no node, no disk;  `reactExport.ts` reads the files and diffs them (`Git.diff()`).
 ****************/
export class ReactShellPatch {
  /** What couldn't be placed, a line each:  `src/app/Router.tsx:  no route line to copy;  add JsonPlaceholder's by hand`. */
  readonly notes: string[] = []

  constructor(
    /** The name of the app's routes object:  `ROUTES`. */
    readonly routesObject: string
  ) {}

  /** `text` (the routes file) with `page`'s path in the routes object, under its feature's key. */
  routes(text: string, page: ShellPage, file = "routes"): string {
    const start = text.search(new RegExp(`\\b${this.routesObject}\\s*(?::[^=]*)?=\\s*\\{`))
    if (start < 0) return this.noted(text, file, `no \`${this.routesObject} = {\``, page)
    const open = text.indexOf("{", start)
    const close = matchingBrace(text, open)
    if (close < 0) return this.noted(text, file, `\`${this.routesObject}\` never closes`, page)
    const body = text.slice(open, close)
    const indent = /\n([ \t]+)\S/.exec(body)?.[1] ?? "  "
    const comma = /,\s*$/.test(text.slice(open + 1, close)) ? "," : ""
    const entry = `${page.pageKey}: "${page.route}"`
    const feature = new RegExp(`\\n([ \\t]*)${page.featureKey}\\s*:\\s*\\{`).exec(body)
    if (feature) {
      const featureOpen = open + feature.index + feature[0].length - 1
      const featureClose = matchingBrace(text, featureOpen)
      const inner = `${feature[1]}${indent}`
      const fixed = withCommaBefore(text, featureClose)
      return insertBeforeLineOf(fixed, featureClose + fixed.length - text.length, `${inner}${entry}${comma}\n`)
    }
    const lines = `${indent}${page.featureKey}: {\n${indent}${indent}${entry}${comma}\n${indent}}${comma}\n`
    const fixed = withCommaBefore(text, close)
    return insertBeforeLineOf(fixed, close + fixed.length - text.length, lines)
  }

  /** `text` (the router) with `page` loaded lazily and routed, each line copied from the app's last one. */
  router(text: string, page: ShellPage, file = "router"): string {
    if (text.includes(`"${page.module}"`) || text.includes(`'${page.module}'`)) return text
    const lazy = lastLine(text, /^\s*const (\w+) = lazy\(\(\) => import\((["'])([^"']+)\2\)\);?\s*$/)
    if (lazy) {
      const [, name, quote, module] = lazy.match
      const line = lazy.line
        .replace(`const ${name} =`, `const ${page.name} =`)
        .replace(`${quote}${module}${quote}`, `${quote}${page.module}${quote}`)
      text = insertAfterLine(text, lazy.end, line)
    } else this.notes.push(`${file}:  no lazy import to copy;  import ${page.name} by hand`)
    const route = lastLine(text, new RegExp(`path:\\s*${this.routesObject}\\.([\\w.]+)[^\\n]*<(\\w+)`))
    if (!route) return this.noted(text, file, "no route line to copy", page)
    const [, ref, component] = route.match
    const line = route.line
      .replace(`${this.routesObject}.${ref}`, page.routeRef(this.routesObject))
      .replace(new RegExp(`<${component}\\b`), `<${page.name}`)
    return insertAfterLine(text, route.end, line)
  }

  /** `text` (the side menu) with an item for `page`, copied from the app's last item that goes to a route. */
  nav(text: string, page: ShellPage, file = "nav"): string {
    const items = [...text.matchAll(new RegExp(`\\{[^{}\\n]*${this.routesObject}\\.[\\w.]+[^{}\\n]*\\}`, "g"))]
    const last = items.at(-1)
    if (!last) return this.noted(text, file, "no menu item to copy", page)
    const item = last[0]
      .replace(/(title:\s*)(["'])[^"']*\2/, `$1$2${page.title}$2`)
      .replace(new RegExp(`${this.routesObject}\\.[\\w.]+`), page.routeRef(this.routesObject))
    const end = last.index + last[0].length
    return `${text.slice(0, end)}, ${item}${text.slice(end)}`
  }

  /** `text` (the breadcrumb table) with `page`'s trail, copied from the app's last `["/path", "A > B"]` line. */
  breadcrumbs(text: string, page: ShellPage, file = "breadcrumbs"): string {
    const crumb = lastLine(text, /^\s*\[\s*(["'])(\/[^"']*)\1\s*,\s*(["'])([^"']*)\3\s*\],?\s*$/)
    if (!crumb) return this.noted(text, file, "no breadcrumb line to copy", page)
    const [, quote, path, , trail] = crumb.match
    const separator = /\s*[>›/]\s*/.exec(trail!)?.[0] ?? " > "
    const line = crumb.line
      .replace(`${quote}${path}${quote}`, `${quote}${page.route}${quote}`)
      .replace(trail!, [page.featureTitle, page.title].join(separator))
    return insertAfterLine(text, crumb.end, line)
  }

  /** Note that `page` can't be placed in `file`, and why;  `text` unchanged. */
  private noted(text: string, file: string, why: string, page: ShellPage): string {
    this.notes.push(`${file}:  ${why};  add ${page.name}'s by hand`)
    return text
  }
}

/** A page the shell needs to know about, with every name it goes by there. */
export class ShellPage {
  constructor(
    /** Its component:  `JsonPlaceholder`. */
    readonly name: string,
    /** Its module, as the app imports it:  `@features/public-servers/pages/JsonPlaceholder`. */
    readonly module: string,
    /** Its title, as the menu and breadcrumbs show it:  `JSONPlaceholder`. */
    readonly title: string,
    /** Its feature folder:  `public-servers`. */
    readonly feature: string,
    /** Its feature's title:  `Public Servers`. */
    readonly featureTitle: string
  ) {}

  /** Its feature's key in the routes object:  `publicServers`. */
  get featureKey(): string {
    return camelCase(this.feature)
  }

  /** Its own key, under its feature's:  `jsonPlaceholder`. */
  get pageKey(): string {
    return this.name.charAt(0).toLowerCase() + this.name.slice(1)
  }

  /** Its address:  `/public-servers/jsonplaceholder`. */
  get route(): string {
    return `/${this.feature}/${this.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")}`
  }

  /** Its route, as code reads it:  `ROUTES.publicServers.jsonPlaceholder`. */
  routeRef(object: string): string {
    return `${object}.${this.featureKey}.${this.pageKey}`
  }
}

////////////////
// ## Text helpers
////////////////

/** The index of the brace closing the one at `open`;  `-1` when it never closes.  Skips strings. */
function matchingBrace(text: string, open: number): number {
  let depth = 0
  let quote: string | undefined
  for (let index = open; index < text.length; index++) {
    const char = text[index]!
    if (quote) {
      if (char === "\\") index++
      else if (char === quote) quote = undefined
    } else if (char === '"' || char === "'" || char === "`") quote = char
    else if (char === "{") depth++
    else if (char === "}" && --depth === 0) return index
  }
  return -1
}

/** The last line of `text` matching `pattern`:  the line, its match, and the index of its end. */
function lastLine(text: string, pattern: RegExp): { line: string; match: RegExpExecArray; end: number } | undefined {
  let found: { line: string; match: RegExpExecArray; end: number } | undefined
  let start = 0
  for (const line of text.split("\n")) {
    const match = pattern.exec(line)
    if (match) found = { line, match, end: start + line.length }
    start += line.length + 1
  }
  return found
}

/** `text` with `line` on a line of its own after the line ending at `end`. */
function insertAfterLine(text: string, end: number, line: string): string {
  return `${text.slice(0, end)}\n${line}${text.slice(end)}`
}

/** `text` with `lines` (each ending in a newline) inserted at the start of the line `index` is on. */
function insertBeforeLineOf(text: string, index: number, lines: string): string {
  const lineStart = text.lastIndexOf("\n", index - 1) + 1
  return `${text.slice(0, lineStart)}${lines}${text.slice(lineStart)}`
}

/** `text` with a comma after the last entry before `close`, when it has none (and isn't `{`). */
function withCommaBefore(text: string, close: number): string {
  const before = text.slice(0, close).replace(/\s*$/, "")
  if (before.endsWith(",") || before.endsWith("{")) return text
  return `${before},${text.slice(before.length)}`
}
