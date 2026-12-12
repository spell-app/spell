import type { ReactProfile } from "./ReactProfile"

/****************
 * ### `ReactExportFiles`
 * The files of a React export the writer (`ReactWriter`) doesn't write itself, and where each file sits in the app:
 * what `spell react export` adds to `ReactExport.files` before it writes them.
 * - Each page's test, in the house shape (`pageTest()`):  every data hook of the feature's `api.ts` mocked,
 *   the page drawn inside a router.
 * - Where a file is, as the app imports it (`moduleFor()`):  through the profile's aliases, `@/services/api`.
 * - Pure:  text in, text out;  formatting is the command's (the profile's quotes, semicolons and width).
 * - A LEAF beside the writer:  imports only the profile's type.
 ****************/
export class ReactExportFiles {
  constructor(
    /** The app's profile. */
    readonly profile: ReactProfile,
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
   * `page`'s test, in the house shape, from `files` (the export's):
   * - every hook the feature's `api.ts` exports, mocked:  a query loading, a mutation a function that does nothing
   * - the page drawn inside a `MemoryRouter`, and checked that it draws
   * - no `api.ts` (a page that reads nothing):  no mocks, the same test
   * - NOTE:  React Testing Library, react-router-dom and Vitest are assumed, as the house's tests use them;
   *   a profile field naming them is P4's to add, if an app differs
   */
  pageTest(page: ExportedPage, files: Map<string, string>): string {
    const testPath = this.testPathFor(page)
    const apiPath = this.filled(this.profile.app.api.file)
    const hooks = hooksIn(files.get(apiPath) ?? "")
    const pageModule = relativeModule(testPath, page.path)
    const imported = this.profile.app.page.export === "default function" ? page.name : `{ ${page.name} }`
    const lines = [
      `import { render } from "@testing-library/react"`,
      `import { MemoryRouter } from "react-router-dom"`,
      `import { describe, expect, it${hooks.length ? ", vi" : ""} } from "vitest"`,
      "",
      `import ${imported} from "${pageModule}"`,
      ""
    ]
    if (hooks.length) {
      lines.push(
        "// every data hook of the feature, mocked:  each read still loading, each write doing nothing",
        "const hooks = vi.hoisted(() => ({",
        ...hooks.map(
          (hook) =>
            `  ${hook}: vi.fn(() => ${/Mutation$/.test(hook) ? "[vi.fn(), { isLoading: false }]" : "({ data: undefined, isLoading: true })"}),`
        ),
        "}))",
        `vi.mock("${relativeModule(testPath, apiPath)}", () => hooks)`,
        ""
      )
    }
    lines.push(
      `describe("${page.name}", () => {`,
      `  it("draws while its data loads", () => {`,
      `    const { container } = render(<MemoryRouter><${page.name} /></MemoryRouter>)`,
      "    expect(container.firstChild).not.toBeNull()",
      "  })",
      "})",
      ""
    )
    return lines.join("\n")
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

/** A page the export wrote. */
export type ExportedPage = {
  /** Its component's name:  `JsonPlaceholder`. */
  name: string
  /** Its file, under the app's source folder:  `features/public-servers/pages/JsonPlaceholder.tsx`. */
  path: string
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
