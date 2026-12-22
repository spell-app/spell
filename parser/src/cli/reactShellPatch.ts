import { sectionKeyOf, slugOf } from "spell/parser/parser/writers/ReactRoutes"

/****************
 * ### `ReactShellPatch`
 * The edits a new page needs in the app's SHELL -- its route constants, router, side menu and breadcrumbs --
 * made to copies of those files, so `spell react export` can print them as a patch:  they're never written into the app.
 * - Each edit copies the app's own newest line of its kind, so it reads as the app's:
 *   - routes:  the page's path, under its section's key in the routes object (`ROUTES.explore.jsonPlaceholder`)
 *   - router:  the last `lazy(() => import(...))` line, and the last route line, each with the page put in
 *   - side menu:  in its section, after its last item (an object with a title and a route);  a section it doesn't have yet, after its last one, copied
 *     from it;  the page's title, route and icon put in (`ShellPage.section`)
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
    const feature = new RegExp(`\\n([ \\t]*)${page.sectionKey}\\s*:\\s*\\{`).exec(body)
    if (feature) {
      const featureOpen = open + feature.index + feature[0].length - 1
      const featureClose = matchingBrace(text, featureOpen)
      const inner = `${feature[1]}${indent}`
      const fixed = withCommaBefore(text, featureClose)
      return insertBeforeLineOf(fixed, featureClose + fixed.length - text.length, `${inner}${entry}${comma}\n`)
    }
    const lines = `${indent}${page.sectionKey}: {\n${indent}${indent}${entry}${comma}\n${indent}}${comma}\n`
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
    // an object's (`{ path: ROUTES.work.tickets, element: page(<Tickets />) }`) or a `<Route>`'s
    // (`<Route path={ROUTES.work.tickets} element={<Tickets />} />`), on one line
    const route = lastLine(text, new RegExp(`path(?::\\s*|=\\{)${this.routesObject}\\.([\\w.]+)[^\\n]*<(\\w+)`))
    if (!route) return this.noted(text, file, "no route line to copy", page)
    const [, ref, component] = route.match
    const line = route.line
      .replace(`${this.routesObject}.${ref}`, page.routerPath(this.routesObject))
      .replace(new RegExp(`<${component}\\b`), `<${page.name}`)
    return insertAfterLine(text, route.end, line)
  }

  /**
   * `text` (the side menu) with an item for `page`, copied from the app's last item that goes to a route:
   * - in the section titled `page.section.title`, after its last item;  the menu's first item's section, when it's
   *   the only one or names none
   * - a section the menu doesn't have yet:  a copy of its last section, after it, holding only the page
   * - the item's icon:  `page.section.icon`, added to the icons' import (`iconsFrom`) when it isn't there;
   *   else the copied item's
   */
  nav(text: string, page: ShellPage, file = "nav", iconsFrom = "lucide-react"): string {
    // an item says its title (`{ title: "Tickets", ..., path: ROUTES.work.tickets }`):  a button's handler going to a
    // route (`onClick={() => go(ROUTES.settings.root)}`) isn't one
    const itemPattern = new RegExp(
      `\\{(?=[^{}\\n]*\\btitle\\s*:)[^{}\\n]*${this.routesObject}\\.[\\w.]+[^{}\\n]*\\}`,
      "g"
    )
    const items = [...text.matchAll(itemPattern)]
    const last = items.at(-1)
    if (!last) return this.noted(text, file, "no menu item to copy", page)
    const { title, icon } = page.section
    // a copy of `copied`, the page's title, route and icon put in
    const itemFrom = (copied: string) => {
      const item = copied
        .replace(/(title:\s*)(["'])[^"']*\2/, `$1$2${page.title}$2`)
        .replace(new RegExp(`${this.routesObject}\\.[\\w.]+`), page.routeRef(this.routesObject))
      return icon ? item.replace(/(icon:\s*)\w+/, `$1${icon}`) : item
    }
    const item = itemFrom(last[0])
    const sections = sectionsIn(text)
    const section = sections.find((it) => it.title === title)
    let edited: string
    if (section) {
      const inSection = items.filter((it) => it.index > section.start && it.index < section.end).at(-1)
      if (!inSection) return this.noted(text, file, `no item in its section, ${title}, to copy`, page)
      const end = inSection.index + inSection[0].length
      // copied from its section's last item
      edited = `${text.slice(0, end)}, ${itemFrom(inSection[0])}${text.slice(end)}`
    } else if (sections.length) {
      const lastSection = sections.at(-1)!
      const copied = text.slice(lastSection.start, lastSection.end + 1)
      const itemsAt = /items\s*:\s*\[/.exec(copied)
      if (!itemsAt) return this.noted(text, file, "no section's items to copy", page)
      const open = itemsAt.index + itemsAt[0].length - 1
      const close = matchingBrace(copied, open, "[", "]")
      const newSection =
        copied.slice(0, open + 1).replace(/((?:title|label):\s*)(["'])[^"']*\2/, `$1$2${title}$2`) +
        item +
        copied.slice(close)
      const indent = /([ \t]*)$/.exec(text.slice(0, lastSection.start))![1]
      // after the last section, in the menu's comma style:  `},` => `},\n  {new},`;  `}` => `},\n  {new}`
      const hasComma = text[lastSection.end + 1] === ","
      const at = lastSection.end + 1 + (hasComma ? 1 : 0)
      const [before, after] = hasComma ? ["", ","] : [",", ""]
      edited = `${text.slice(0, at)}${before}\n${indent}${newSection}${after}${text.slice(at)}`
    } else {
      const end = last.index + last[0].length
      edited = `${text.slice(0, end)}, ${item}${text.slice(end)}`
    }
    return icon ? withIconImported(edited, icon, iconsFrom) : edited
  }

  /** `text` (the breadcrumb table) with `page`'s trail, copied from the app's last `["/path", "A > B"]` line. */
  breadcrumbs(text: string, page: ShellPage, file = "breadcrumbs"): string {
    const crumb = lastLine(text, /^\s*\[\s*(["'])(\/[^"']*)\1\s*,\s*(["'])([^"']*)\3\s*\],?\s*$/)
    if (!crumb) return this.noted(text, file, "no breadcrumb line to copy", page)
    const [, quote, path, , trail] = crumb.match
    const separator = /\s*[>›/]\s*/.exec(trail!)?.[0] ?? " > "
    const line = crumb.line
      .replace(`${quote}${path}${quote}`, `${quote}${page.route}${quote}`)
      .replace(trail!, [page.section.title, page.title].join(separator))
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
    /**
     * The side menu's section it goes in:  `{ title: "Explore", icon: "ListTodo" }`;
     * the profile's `shell.section`, else its feature's title (`Public Servers`).
     */
    readonly section: { title: string; icon?: string | undefined },
    /**
     * Its address after its route, when it takes values:  `/:picked/:tab?` (`ReactExport.routes`).  The routes object
     * keeps its fixed start, and its router line adds this.
     */
    readonly params = ""
  ) {}

  /** Its section's key in the routes object:  `explore`. */
  get sectionKey(): string {
    return sectionKeyOf(this.section.title)
  }

  /** Its own key, under its section's:  `jsonPlaceholder`. */
  get pageKey(): string {
    return this.name.charAt(0).toLowerCase() + this.name.slice(1)
  }

  /** Its address:  `/explore/jsonplaceholder`. */
  get route(): string {
    return `/${slugOf(this.section.title)}/${slugOf(this.title)}`
  }

  /** Its route, as code reads it:  `ROUTES.explore.jsonPlaceholder`. */
  routeRef(object: string): string {
    return `${object}.${this.sectionKey}.${this.pageKey}`
  }

  /** The path its router line matches:  its route, then its values, `` `${ROUTES.work.ticket}/:picked` ``. */
  routerPath(object: string): string {
    return this.params ? `\`\${${this.routeRef(object)}}${this.params}\`` : this.routeRef(object)
  }
}

////////////////
// ## Text helpers
////////////////

/** The index of the brace (`close`) closing the one at `open`;  `-1` when it never closes.  Skips strings. */
function matchingBrace(text: string, open: number, opening = "{", closing = "}"): number {
  let depth = 0
  let quote: string | undefined
  for (let index = open; index < text.length; index++) {
    const char = text[index]!
    if (quote) {
      if (char === "\\") index++
      else if (char === quote) quote = undefined
    } else if (char === '"' || char === "'" || char === "`") quote = char
    else if (char === opening) depth++
    else if (char === closing && --depth === 0) return index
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

/**
 * The side menu's sections in `text`:  each `{ title: "...", items: [...] }`, its title and where its braces are.
 * - A section is a brace block with a `title` and an `items` list, at any depth.
 */
function sectionsIn(text: string): Array<{ title: string; start: number; end: number }> {
  const sections: Array<{ title: string; start: number; end: number }> = []
  // its title said as `title:` or `label:`
  for (const found of text.matchAll(/\{\s*(?:title|label)\s*:\s*(["'])([^"']*)\1\s*,\s*items\s*:/g)) {
    const end = matchingBrace(text, found.index)
    if (end > 0) sections.push({ title: found[2]!, start: found.index, end })
  }
  return sections
}

/** `text` with `icon` in its import from `from`, kept in order, when it isn't there yet;  a new import when there's none. */
function withIconImported(text: string, icon: string, from: string): string {
  const imported = new RegExp(
    `import\\s*\\{([^}]*)\\}\\s*from\\s*(["'])${from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\2`
  ).exec(text)
  if (!imported) {
    const quote = /from\s*'/.test(text) ? "'" : '"'
    const semi = /from\s*["'][^"']*["'];/.test(text) ? ";" : ""
    return `import { ${icon} } from ${quote}${from}${quote}${semi}\n${text}`
  }
  const names = imported[1]!
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean)
  if (names.includes(icon)) return text
  const values = names.filter((name) => !name.startsWith("type "))
  const types = names.filter((name) => name.startsWith("type "))
  const list = [...[...values, icon].sort(), ...types].join(", ")
  const start = imported.index + imported[0].indexOf("{")
  const end = imported.index + imported[0].indexOf("}") + 1
  return `${text.slice(0, start)}{ ${list} }${text.slice(end)}`
}
