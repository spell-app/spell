import type { OutputProfile } from "./OutputProfile"

/****************
 * ### `ReactExportFiles`
 * The files of a React export the writer (`ReactWriter`) doesn't write itself, and where each file sits in the app:
 * what `spell react export` adds to `ReactExport.files` before it writes them.
 * - Each page's test, in the house shape (`pageTest()`):  every data hook of the feature's `api.ts` mocked, and each
 *   of the app's own it reuses, the page
 *   drawn inside a router, and what a person does with it checked, from what the writer saw (`ComponentFacts`).
 * - Where a file is, as the app imports it (`moduleFor()`):  through the profile's aliases, `@/services/api`.
 * - Pure:  text in, text out;  formatting is the command's (the profile's quotes, semicolons and width).
 * - A LEAF beside the writer:  imports only the profile's type.
 ****************/
export class ReactExportFiles {
  constructor(
    /** The app's profile. */
    readonly profile: OutputProfile,
    /** The feature folder the export writes into:  `public-servers`. */
    readonly feature: string
  ) {}

  /** The pages among `files` (paths under the app's source folder), each its component's name and its path. */
  pagesIn(files: Map<string, string>): ExportedPage[] {
    const pattern = this.pathPattern(this.profile.app.page.file, "Page")
    const pages: ExportedPage[] = []
    for (const path of files.keys()) {
      const name = pattern.exec(path)?.groups?.Page
      if (name) pages.push({ name, path })
    }
    return pages
  }

  /** Where `page`'s test goes:  the profile's `app.test.file`, filled in. */
  testPathFor(page: ExportedPage): string {
    return this.filled(this.profile.app.test.file, { Page: page.name })
  }

  /**
   * `page`'s test, in the house shape, from `files` (the export's) and `facts` (what the writer saw it draw and do):
   * - every hook the feature's `api.ts` exports, mocked:  each read answering two made-up things of its type
   *   (from `types.ts`), each write a function to check it was called
   * - every data hook of the app's own that the export's files import (a reused endpoint's), mocked from its module:
   *   answering nothing, as its things' type is the app's
   * - it draws while its data loads
   * - it shows what it reads:  some text of the first thing of each list it draws
   * - what a person does (J22):  a tick sends the change, a button sends its write (after filling in the page's text
   *   boxes), an item's button with that item's id
   * - the page drawn inside a `MemoryRouter`
   * - NOTE:  React Testing Library (with user-event), react-router-dom and Vitest are assumed, as the house's tests
   *   use them;  a profile field naming them is P4's to add, if an app differs
   */
  pageTest(
    page: ExportedPage,
    files: Map<string, string>,
    facts: ReadonlyMap<string, ComponentFacts> = new Map()
  ): string {
    const testPath = this.testPathFor(page)
    const apiPath = this.filled(this.profile.app.api.file)
    const api = files.get(apiPath) ?? ""
    const own = hooksIn(api)
    // the app's own data hooks the export reuses (the profile's `data.reuse`), by the module each comes from
    const reused = reusedHooksIn(files, own)
    const hooks = [...own, ...[...reused.values()].flat()]
    const reads = readsIn(api)
    const types = typesIn(files.get(this.filled(this.profile.app.api.types)) ?? "")
    const pageModule = relativeModule(testPath, page.path)
    const imported = this.profile.app.page.export === "default function" ? page.name : `{ ${page.name} }`
    const seen = this.factsOf(page.name, facts)
    const rowsOf = (type: string) => constantName(plural(type))
    // the reads it mocks, each answering things of its type
    const answers = hooks.flatMap((hook) => {
      const read = reads.get(hook)
      return read && types.has(read.type) ? [{ hook, ...read }] : []
    })
    const answered = new Set(answers.map((it) => it.type))
    const writes = hooks.filter((hook) => /Mutation$/.test(hook))
    const lists = new Map(answers.filter((it) => it.list).map((it) => [it.type, it]))
    const shows = seen.shows.filter((type) => lists.has(type))
    const does = seen.does.filter(
      (act) => act.kind === "fill" || (writes.includes(act.write) && (!act.type || answered.has(act.type)))
    )
    const fills = does.filter((act) => act.kind === "fill")
    const acts = does.filter((act) => act.kind !== "fill")
    const stubs = this.stubsFor(page, files)
    const usesVi = hooks.length > 0 || stubs.length > 0
    const { environment, saysEnvironment } = this.profile.app.test
    const lines = [
      ...(saysEnvironment ? [`// @vitest-environment ${environment}`] : []),
      `import { render${shows.length || acts.length ? ", screen" : ""} } from "@testing-library/react"`,
      ...(acts.length ? [`import userEvent from "@testing-library/user-event"`] : []),
      `import { MemoryRouter } from "react-router-dom"`,
      `import { ${usesVi ? "beforeEach, " : ""}describe, expect, it${usesVi ? ", vi" : ""} } from "vitest"`,
      "",
      `import ${imported} from "${pageModule}"`,
      ""
    ]
    if (answered.size) {
      lines.push("// what the reads answer:  two made-up things of each type")
      for (const type of answered)
        lines.push(`const ${rowsOf(type)} = [${[1, 2].map((n) => sampleOf(type, n, types)).join(", ")}]`)
      lines.push("")
    }
    if (writes.length) {
      lines.push(
        "// each write, as its hook hands it out",
        "const writes = {",
        ...writes.map((hook) => `  ${hook}: vi.fn(() => ({ unwrap: () => Promise.resolve({}) })),`),
        "}",
        ""
      )
    }
    if (hooks.length) {
      lines.push(
        own.length || !reused.size
          ? "// every data hook of the feature, mocked"
          : "// every data hook the page reads through, mocked",
        "const hooks = vi.hoisted(() => ({",
        ...hooks.map((hook) => `  ${hook}: vi.fn(),`),
        "}))",
        ...(own.length ? [`vi.mock("${relativeModule(testPath, apiPath)}", () => hooks)`] : []),
        ...[...reused.keys()].map((module) => `vi.mock("${module}", () => hooks)`),
        "",
        "/** Every read answered, every write ready. */",
        "function answered() {",
        ...hooks.map((hook) => {
          const answer = answers.find((it) => it.hook === hook)
          if (/Mutation$/.test(hook)) return `  hooks.${hook}.mockReturnValue([writes.${hook}, { isLoading: false }])`
          if (/^useLazy/.test(hook))
            return `  hooks.${hook}.mockReturnValue([vi.fn(() => ({ unwrap: () => Promise.resolve(undefined) })), {}])`
          const data = answer ? `${rowsOf(answer.type)}${answer.list ? "" : "[0]"}` : "undefined"
          return `  hooks.${hook}.mockReturnValue({ data: ${data}, isLoading: false, error: undefined })`
        }),
        "}",
        ""
      )
    }
    lines.push("function draw() {", `  return render(<MemoryRouter><${page.name} /></MemoryRouter>)`, "}", "")
    if (shows.length)
      lines.push(
        "/** Is some text of `thing` on the page? */",
        "function shown(thing: object) {",
        `  return Object.values(thing).some((value) => typeof value === "string" && screen.queryAllByText(value).length > 0)`,
        "}",
        ""
      )
    lines.push(`describe("${page.name}", () => {`)
    if (usesVi)
      lines.push(
        "  beforeEach(() => {",
        ...(hooks.length ? ["    vi.clearAllMocks()", "    answered()"] : []),
        ...stubs.map(([global, stub]) => `    vi.stubGlobal(${JSON.stringify(global)}, ${stub})`),
        "  })",
        ""
      )
    const queries = hooks.filter((hook) => /Query$/.test(hook) && !/^useLazy/.test(hook))
    lines.push(
      `  it("draws while its data loads", () => {`,
      ...queries.map((hook) => `    hooks.${hook}.mockReturnValue({ data: undefined, isLoading: true })`),
      "    const { container } = draw()",
      "    expect(container.firstChild).not.toBeNull()",
      "  })"
    )
    for (const type of shows)
      lines.push(
        "",
        `  it("shows the ${wordsOf(plural(type)).join(" ").toLowerCase()} it reads", () => {`,
        "    draw()",
        `    expect(shown(${rowsOf(type)}[0]!)).toBe(true)`,
        "  })"
      )
    for (const act of acts) {
      const rows = act.type ? rowsOf(act.type) : undefined
      const thing = act.type && wordsOf(act.type).join(" ").toLowerCase()
      lines.push("")
      if (act.kind === "tick") {
        lines.push(
          `  it("sends a tick of a ${thing}", async () => {`,
          "    const user = userEvent.setup()",
          "    draw()",
          `    await user.click(screen.getByRole("checkbox", { name: ${rows}[0]!.${act.nameField} }))`,
          `    expect(writes.${act.write}).toHaveBeenCalledWith(`,
          `      expect.objectContaining({ id: ${rows}[0]!.id, ${act.field}: !${rows}[0]!.${act.field} }),`,
          "    )",
          "  })"
        )
        continue
      }
      const name = JSON.stringify(act.name)
      lines.push(
        `  it("sends ${act.name.replace(/["\\]/g, "")}${thing ? ` for a ${thing}` : ""}", async () => {`,
        "    const user = userEvent.setup()",
        "    draw()",
        ...(act.type
          ? []
          : fills.map(
              (fill) =>
                `    await user.type(screen.getByRole("textbox", { name: ${JSON.stringify(fill.name)} }), "Something new")`
            )),
        `    await user.click(screen.getAllByRole("button", { name: ${name} })[0]!)`,
        act.withId && rows
          ? `    expect(writes.${act.write}).toHaveBeenCalledWith(${rows}[0]!.id)`
          : `    expect(writes.${act.write}).toHaveBeenCalled()`,
        "  })"
      )
    }
    lines.push("})", "")
    return lines.join("\n")
  }

  /**
   * What `page`'s test stubs (`ComponentMap.testStubs`):  each global a component of the app's needs that the test's
   * DOM lacks, when the page, or a component of the feature, draws it (`<ResizablePanelGroup`).
   */
  protected stubsFor(page: ExportedPage, files: Map<string, string>): Array<[string, string]> {
    const components = this.filled(this.profile.app.component.file, { View: "" }).replace(/[^/]*$/, "")
    const drawn = [...files]
      .filter(([path]) => path === page.path || path.startsWith(components))
      .map(([, code]) => code)
      .join("\n")
    const stubs = new Map<string, string>()
    for (const map of Object.values({ ...this.profile.ui, ...this.profile.views }))
      if ("component" in map && map.testStubs && new RegExp(`<${map.name ?? map.component}\\b`).test(drawn))
        for (const [global, stub] of Object.entries(map.testStubs)) stubs.set(global, stub)
    return [...stubs]
  }

  /** The facts of page `name` and of every component it draws, in turn:  what they show, and what a person does. */
  protected factsOf(name: string, facts: ReadonlyMap<string, ComponentFacts>): { shows: string[]; does: PersonDoes[] } {
    const shows = new Set<string>()
    const does: PersonDoes[] = []
    const visited = new Set<string>()
    const visit = (component: string) => {
      if (visited.has(component)) return
      visited.add(component)
      const own = facts.get(component)
      if (!own) return
      for (const type of own.shows) shows.add(type)
      does.push(...own.does)
      for (const used of own.uses) visit(used)
    }
    visit(name)
    return { shows: [...shows], does }
  }

  /**
   * `path` (under the app's source folder) as the app imports it, through its aliases:
   * `features/public-servers/pages/JsonPlaceholder.tsx` => `@features/public-servers/pages/JsonPlaceholder`.
   * - the alias whose folder is the longest start of `path` wins;  `index` files are their folder
   * - `undefined` when no alias reaches it
   */
  moduleFor(path: string): string | undefined {
    const bare = path.replace(/\.tsx?$/, "").replace(/\/index$/, "")
    let best: [alias: string, folder: string] | undefined
    for (const [alias, folder] of Object.entries(this.profile.app.aliases)) {
      if (bare.startsWith(folder) && (!best || folder.length > best[1].length)) best = [alias, folder]
    }
    return best && best[0] + bare.slice(best[1].length)
  }

  /** `pattern` (`features/{feature}/pages/{Page}.tsx`) with the feature and `values` filled in. */
  filled(pattern: string, values: Record<string, string> = {}): string {
    return pattern.replace(/\{(\w+)\}/g, (all, key: string) =>
      key === "feature" ? this.feature : (values[key] ?? all)
    )
  }

  /** `pattern` as a regex matching its paths, `{<group>}` captured as `group`, the feature filled in. */
  private pathPattern(pattern: string, group: string): RegExp {
    const escaped = this.filled(pattern)
      .replace(/[.*+?^$()|[\]\\]/g, "\\$&")
      .replace(`{${group}}`, `(?<${group}>[^/]+)`)
    return new RegExp(`^${escaped}$`)
  }
}

/**
 * What a component draws, and what a person does with it, as the writer saw (`ReactExport.facts`):  for the page's test.
 * - `uses`:  the components it draws, by name
 * - `shows`:  the things it draws from a list, by type:  `Todo`
 * - `does`:  what a person does with its controls
 */
export type ComponentFacts = { uses: string[]; shows: string[]; does: PersonDoes[] }

/**
 * Something a person does with a page, for its test:
 * - `tick`:  a checkbox in an item, named by a field of its thing (`title`), its write sending `field` changed
 * - `click`:  a button, named `name`, its write;  in an item of `type`, sent with its id when `withId`
 * - `fill`:  a text box on the page, named `name`, filled in before a click on the page
 */
export type PersonDoes =
  | { kind: "tick"; type: string; nameField: string; field: string; write: string; withId: boolean }
  | { kind: "click"; name: string; type?: string; write: string; withId: boolean }
  | { kind: "fill"; name: string; type?: undefined }

/** A page the export wrote. */
export type ExportedPage = {
  /** Its component's name:  `JsonPlaceholder`. */
  name: string
  /** Its file, under the app's source folder:  `features/public-servers/pages/JsonPlaceholder.tsx`. */
  path: string
}

/** Each read hook of an `api.ts`, its things' type and whether it's a list:  `useGetTodosQuery` => `Todo`, a list. */
export function readsIn(api: string): Map<string, { type: string; list: boolean }> {
  const reads = new Map<string, { type: string; list: boolean }>()
  for (const [, name, type, list] of api.matchAll(/(\w+): builder\.query<(\w+)(\[\])?,/g))
    reads.set(`use${name!.charAt(0).toUpperCase()}${name!.slice(1)}Query`, { type: type!, list: !!list })
  return reads
}

/** Each type a `types.ts` declares, its fields in order:  each its name, type, and whether it may be left out. */
export function typesIn(types: string): Map<string, Array<{ name: string; type: string; optional: boolean }>> {
  const found = new Map<string, Array<{ name: string; type: string; optional: boolean }>>()
  for (const [, name, body] of types.matchAll(/export type (\w+) = \{([^}]*)\}/g)) {
    const fields = [...body!.matchAll(/^\s*("[^"]+"|[\w$]+)(\?)?: ([^;\n]+);?$/gm)].map(
      ([, field, optional, type]) => ({
        name: field!,
        type: type!.trim(),
        optional: !!optional
      })
    )
    found.set(name!, fields)
  }
  return found
}

/**
 * A made-up thing of `type`, the `n`th, as a test's data:  `{ id: 1, title: "Todo title 1", completed: true }`.
 * - a number its `n`, text its type's and field's words and `n`, yes or no `true` for the first
 * - a list empty;  one of `types` made up too;  a field that may be left out, and anything else, left out
 */
function sampleOf(
  type: string,
  n: number,
  types: Map<string, Array<{ name: string; type: string; optional: boolean }>>,
  depth = 0
): string {
  const values = (types.get(type) ?? []).flatMap(({ name, type: fieldType, optional }) => {
    if (optional) return []
    const words = `${wordsOf(type).join(" ")} ${wordsOf(name.replace(/"/g, "")).join(" ").toLowerCase()} ${n}`
    const value =
      fieldType === "number"
        ? String(n)
        : fieldType === "string"
          ? JSON.stringify(words)
          : fieldType === "boolean"
            ? String(n === 1)
            : /^"[^"]*"/.test(fieldType)
              ? /^"[^"]*"/.exec(fieldType)![0]
              : fieldType.endsWith("[]")
                ? "[]"
                : types.has(fieldType) && depth < 2
                  ? sampleOf(fieldType, n, types, depth + 1)
                  : undefined
    return value === undefined ? [] : [`${name}: ${value}`]
  })
  return `{ ${values.join(", ")} }`
}

/** `name`, more than one:  `Todos`, `Companies`. */
function plural(name: string): string {
  if (/[^aeiou]y$/i.test(name)) return `${name.slice(0, -1)}ies`
  if (/(?:s|x|z|ch|sh)$/i.test(name)) return `${name}es`
  return `${name}s`
}

/** A name as a constant's:  `PostComments` => `POST_COMMENTS`. */
function constantName(name: string): string {
  return wordsOf(name)
    .map((word) => word.toUpperCase())
    .join("_")
}

/**
 * The app's own data hooks `files` (the export's) import, by the module each comes from:
 * `{ "@/services/api": ["useOpenTicketsQuery"] }`;  never one of the feature's own (`own`).
 */
function reusedHooksIn(files: Map<string, string>, own: string[]): Map<string, string[]> {
  const reused = new Map<string, string[]>()
  for (const [path, code] of files) {
    if (!/\.tsx$/.test(path) || /\.test\.tsx$/.test(path)) continue
    for (const [, names, module] of code.matchAll(/^import \{([^}]*)\} from ["']([^"']+)["']/gm)) {
      if (module!.startsWith(".")) continue
      for (const name of names!.split(",").map((it) => it.trim())) {
        if (!/^use\w+(?:Query|Mutation)$/.test(name) || own.includes(name)) continue
        const known = reused.get(module!) ?? []
        if (!known.includes(name)) reused.set(module!, [...known, name])
      }
    }
  }
  return reused
}

/** The hooks an `api.ts` exports (`export const { useGetTodosQuery, ... } = ...`), in order. */
export function hooksIn(api: string): string[] {
  const hooks: string[] = []
  for (const [, names] of api.matchAll(/export const \{([^}]*)\}\s*=/g)) {
    for (const name of names!.split(",")) {
      const hook = name.trim()
      if (/^use\w+$/.test(hook)) hooks.push(hook)
    }
  }
  return hooks
}

/**
 * The module `to` is, imported from the file `from`, both under the same folder:  `../api`.
 * - REFACTOR:  `ReactWriter` has its own copy (private);  it could import this one.
 */
export function relativeModule(from: string, to: string): string {
  const fromParts = from.split("/").slice(0, -1)
  const toParts = to.replace(/\.tsx?$/, "").split("/")
  let shared = 0
  while (shared < fromParts.length && fromParts[shared] === toParts[shared]) shared++
  const up = fromParts.length - shared
  const rest = toParts.slice(shared).join("/")
  return up ? `${"../".repeat(up)}${rest}` : `./${rest}`
}

/** `name`'s words, split where its capitals start a word:  `PublicServers` => `Public`, `Servers`;  `JSONData` => `JSON`, `Data`. */
export function wordsOf(name: string): string[] {
  return name.match(/\p{Lu}+(?!\p{Ll})|\p{Lu}?\p{Ll}+|\d+/gu) ?? []
}

/**
 * The feature folder a project's export goes in:  its name's words, in kebab case.
 * - `PublicServers` => `public-servers`;  `my project` => `my-project`
 * - The editor's React tab and `spell react export` both name it so.
 */
export function featureFolderFor(projectName: string): string {
  return wordsOf(projectName)
    .map((word) => word.toLowerCase())
    .join("-")
}
