/**
 * `spell react export`'s work (epic `back2react` P5), once the app's `reactExportCommand` has found and parsed the
 * project:  a page, or every page of a project, written into a React app as its developers would write it.
 * - In order (`exportToReact()`):
 *   1. load the app's profile, a `.ts` file, with `tsx`
 *   2. read Spell UI's element list (the app's pinned version's, else Spell's own) and the app's own endpoints
 *   3. write the files (`ReactWriter.exportProject()`), stopping on anything it can't write;
 *      add each page's test (`ReactExportFiles`);  format each as the profile says (`SRV.formatCode()`)
 *   4. write each into the app, merged with its hand edits from the last export (`SRV.KeptBaseWriter`), the bases
 *      kept in the export folder, outside the app
 *   5. the shell edits (routes, router, side menu, breadcrumbs) made to copies in the export folder, and printed
 *      as a patch (`ReactShellPatch`, `SRV.Git.diff()`):  never written into the app
 *   6. the app's checks, the commands the profile names, each in the app's checkout (`CLI.runChild()`)
 * - Exits 1 when a file clashes or a check fails;  a file it can't write throws before anything is written.
 * - Its position:  node, in the parser folder's `cli`;  the writer itself (`spell/parser/parser/writers/...`) knows no
 *   disk.  NEVER imports the app folder:  `ReactExportSource` is what the app hands over.
 */
import { createHash } from "node:crypto"
import { existsSync, globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { basename, dirname, join, relative, resolve } from "node:path"

import type { Plugin } from "esbuild"

import { CLI } from "spell/cli"
import { SRV } from "spell/server"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import type { ReactEndpoint } from "spell/parser/parser/writers/ReactData"
import { ReactElements } from "spell/parser/parser/writers/ReactElements"
import type { ReactVersion } from "spell/parser/parser/writers/ReactWrappers"
import {
  ReactExportFiles,
  featureFolderFor,
  wordsOf,
  type ExportedPage
} from "spell/parser/parser/writers/ReactExportFiles"
import type { ReactChecks, OutputProfile } from "spell/parser/parser/writers/OutputProfile"
import { ReactWriter } from "spell/parser/parser/writers/ReactWriter"
import type { ReactExportOptions } from "spell/parser/cli"
import { ReactShellPatch, ShellPage } from "./reactShellPatch"

/** Where Spell's own element list is, in the kit:  for an app whose pinned Spell UI ships none. */
const SPELL_ELEMENTS = "ui/docs/__data/custom-elements.json"

/** The checks, in the order they run, by their name in the profile's `checks`. */
/** A file the checks take:  code, never a style sheet. */
const CODE_FILE = /\.[cm]?[jt]sx?$/

const CHECKS = ["typecheck", "lint", "test", "build"] as const satisfies Array<keyof ReactChecks>

/** What the app hands over:  the project, parsed. */
export type ReactExportSource = {
  /** The project's name:  `PublicServers`;  its feature folder is this in kebab case, unless `--feature`. */
  projectName: string
  /**
   * Its files, in its project file's order, with their trees:  each one's path in the project, `/JSONPlaceholder.spell`.
   * - `imported`:  a file of a project it imports compiled, its whole path:  read for its things and places
   *   (a page's reads of another project's place), never written as a page or a view.
   */
  files: Array<{ path: string; part: P.ASTNode | undefined; imported?: boolean }>
  /** Its scope, parsed. */
  scope: P.Scope
  /** One page's file, when only it is exported:  `/JSONPlaceholder.spell`. */
  page?: string | undefined
}

/** What `exportToReact()` can be handed instead of the real thing, for tests. */
export type ReactExportSettings = {
  /** Print a line:  default to standard output (the app's command line silences `console`). */
  print?: (line: string) => void
  /** Run a check's command in `cwd`, resolving to its exit code:  default `CLI.runChild()`. */
  runCheck?: (command: string, args: string[], cwd: string) => Promise<number>
  /** The profile, already loaded:  default `options.outputProfile`, loaded with `tsx`. */
  profile?: OutputProfile
}

/** What an export did:  see `exportToReact()`. */
export type ReactExportResult = {
  /** Its exit code. */
  code: number
  /** Each file's write, by its path under the app's source folder. */
  written: SRV.KeptBaseReport[]
  /** The shell patch, `""` when no shell file changes. */
  patch: string
  /** Each check run, and how it ended. */
  checks: Array<{ name: string; code: number }>
}

/** `spell react export`:  see the file's docstring;  resolves to its exit code. */
export async function reactExport(source: ReactExportSource, options: ReactExportOptions): Promise<number> {
  return (await exportToReact(source, options)).code
}

/**
 * Export `source` into the app `options` names:  see the file's docstring.
 * - throws a `CLI.CliError` for a missing profile or app folder;  a `P.ParserError` naming what it can't write
 */
export async function exportToReact(
  source: ReactExportSource,
  options: ReactExportOptions,
  { print = printLine, runCheck = defaultRunCheck, profile: givenProfile }: ReactExportSettings = {}
): Promise<ReactExportResult> {
  const app = resolve(options.app ?? process.cwd())
  const profile = givenProfile ?? (await loadProfile(options.outputProfile))
  const src = join(app, profile.app.src)
  if (!existsSync(src)) throw new CLI.CliError(`no folder ${profile.app.src} in ${app}:  pass the app's folder, --app`)
  const checkout = checkoutOf(src, app)
  const out = resolve(options.out ?? defaultOut(app))
  const feature = options.feature ?? featureFolderFor(source.projectName)
  const layout = new ReactExportFiles(profile, feature)

  // 1. write the files, stopping on anything it can't;  the react target loaded reads Spell UI's tags in Spanish too
  await SP.loadTarget("react")
  const elements = elementsFor(checkout)
  const endpoints = endpointsIn(src, profile, layout)
  const exported = ReactWriter.exportProject({
    parts: partsFor(source),
    known: source.files.map((file) => file.part),
    imported: source.files.filter((file) => file.imported).map((file) => file.part),
    scope: source.scope,
    profile,
    feature,
    elements,
    endpoints,
    react: reactVersionOf(checkout),
    section: wordsOf(source.projectName).join(" ")
  })
  for (const warning of exported.warnings) print(`note:  ${warning}`)
  const files = new Map(exported.check())
  const pages = layout.pagesIn(files)
  for (const page of pages) files.set(layout.testPathFor(page), layout.pageTest(page, files, exported.facts))

  // 2. formatted, then merged into the app's files
  const writer = new SRV.KeptBaseWriter({ target: src, basesFolder: join(out, "bases") })
  const format = formatOptions(profile)
  print(
    `Exporting ${source.page ? `${source.page.slice(1)} of ${source.projectName}` : source.projectName} into ${shown(src)}:`
  )
  for (const [path, text] of files) {
    const { action } = writer.write(path, await SRV.formatCode(path, text, format))
    if (action !== "unchanged") print(`  ${action.padEnd(9)} ${path}`)
  }
  const clashed = writer.report.filter((done) => done.action === "clashed")
  const deleted = writer.report.filter((done) => done.action === "deleted")
  if (clashed.length) print(`${clashed.length} file(s) clashed with hand edits:  resolve the conflict markers in each`)
  if (deleted.length) print(`${deleted.length} file(s) the app deleted stay deleted`)
  const tagTypes = exported.tagTypes.filter((tag) => !profile.data.api.tagTypes?.includes(tag))
  if (tagTypes.length) print(`api.ts adds tag types the app's API object lacks:  ${tagTypes.join(", ")}`)

  // 3. the shell edits, printed as a patch
  const patch = shellPatch({ src, app, out, profile, layout, pages, source, print, routes: exported.routes })
  if (exported.setup.length) {
    print("Spell UI's setup, for the app to add once:")
    for (const line of exported.setup) print(`  ${line}`)
  }

  // 4. the app's checks
  const checks: ReactExportResult["checks"] = []
  if (options.checks !== false) {
    // Only code goes to the checks:  a linter given the wrappers' style sheet warns it has no settings for it
    const written = writer.report
      .filter((done) => done.action !== "deleted" && CODE_FILE.test(done.path))
      .map((done) => join(src, done.path))
    const tests = pages.map((page) => join(src, layout.testPathFor(page)))
    for (const name of CHECKS) {
      const command = profile.checks?.[name]
      if (!command) continue
      const filesFor = (name === "test" ? tests : written).map((file) => relative(checkout, file))
      const [program, ...args] = command
        .split(/\s+/)
        .filter(Boolean)
        .flatMap((word) => (word === "{files}" ? filesFor : [word]))
      print(`check ${name}:  ${[program, ...args].join(" ")}`)
      checks.push({ name, code: await runCheck(program!, args, checkout) })
    }
    const failed = checks.filter((check) => check.code !== 0)
    print(
      failed.length
        ? `checks failed:  ${failed.map((check) => check.name).join(", ")}`
        : checks.length
          ? `checks passed:  ${checks.map((check) => check.name).join(", ")}`
          : "no checks:  the profile names none"
    )
  }
  const failed = clashed.length > 0 || checks.some((check) => check.code !== 0)
  return { code: failed ? CLI.EXIT.ERRORS : CLI.EXIT.OK, written: writer.report, patch, checks }
}

////////////////
// ## What it reads
////////////////

/**
 * The profile at `file`:  its default export.
 * - It's TypeScript, kept in the app's folder:  bundled with esbuild (what `tsx` runs on) into one module, then loaded,
 *   so its own imports work wherever it is;  `spell/...` (its `defineOutputProfile()`) is this kit's source.
 * - throws a `CLI.CliError` with no file, or one with no profile as its default export;  esbuild's error when it won't build
 */
export async function loadProfile(file: string | undefined): Promise<OutputProfile> {
  if (!file) throw new CLI.CliError("which profile?  --output-profile <file>, the app's output profile")
  const path = resolve(file)
  if (!existsSync(path)) throw new CLI.CliError(`no profile at ${path}`)
  const { build } = await import("esbuild")
  const { sourceFileFor } = await import("spell/toolchain/sourceNames")
  const kitNames: Plugin = {
    name: "kit-names",
    setup(builder) {
      builder.onResolve({ filter: /^spell(\/|$)/ }, ({ path: name }) => {
        const found = sourceFileFor(name, import.meta.filename)
        return found ? { path: found } : undefined
      })
    }
  }
  const bundled = await build({
    entryPoints: [path],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    packages: "external",
    plugins: [kitNames],
    logLevel: "silent"
  })
  const code = bundled.outputFiles[0]!.text
  const loaded = (await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`)) as {
    default?: unknown
  }
  const profile = loaded.default
  if (!profile || typeof profile !== "object" || !("app" in profile)) {
    throw new CLI.CliError(`${file} has no profile as its default export:  export default defineOutputProfile({ ... })`)
  }
  return profile as OutputProfile
}

/**
 * The parts to write:  every file's, a project's it imports too (`ReactWriter` writes none of its types it isn't
 * handed one of the project's own types needing);  or, for one page, its own file's and those of the files it needs.
 * - A file is needed when it declares a type a needed file names (`todo`, in the page) or draws by its tag
 *   (`<queue-panel>`, a view of the project's), and holds no page itself:
 *   so the page's place, its things and the views it draws come along, and the project's other pages don't.
 * - throws a `CLI.CliError` when the page isn't one of the project's files
 */
export function partsFor(source: ReactExportSource): Array<P.ASTNode | undefined> {
  // the whole project:  every file, those of the projects it imports too, for their places and things
  if (!source.page) return source.files.map((file) => file.part)
  const page = source.files.find((file) => file.path === source.page)
  if (!page) throw new CLI.CliError(`${source.page} isn't a file of ${source.projectName}`)
  const drawn = new Set(source.files.flatMap((file) => tagsIn(file.part)))
  // a page type other pages are built on (`Queue Screen is a ticket browser page`) is no page of its own
  const builtOn = new Set(source.files.flatMap((file) => typesIn(file.part).map((type) => type.superType?.name ?? "")))
  // a file of a project it imports is never a page's:  a thing named `... page` there (`a faq page`) is data
  const others = source.files.filter(
    (file) => file !== page && (file.imported || !holdsAPage(file.part, drawn, builtOn))
  )
  const needed = [page]
  const named = namesIn(page.part)
  const tags = new Set(tagsIn(page.part))
  const isNamed = (type: P.ASTClassDeclaration) =>
    named.has(type.type.name) || ReactWriter.tagsFor(type).some((tag) => tags.has(tag))
  for (let added = true; added;) {
    added = false
    for (const file of others) {
      if (needed.includes(file) || !typesIn(file.part).some(isNamed)) continue
      needed.push(file)
      for (const name of namesIn(file.part)) named.add(name)
      for (const tag of tagsIn(file.part)) tags.add(tag)
      added = true
    }
  }
  return source.files.filter((file) => needed.includes(file)).map((file) => file.part)
}

/** Every tag `part`'s drawings draw, as Spell read it:  `my-app-queue-panel` for `<queue-panel>`, a view's. */
function tagsIn(part: P.ASTNode | undefined): string[] {
  const tags: string[] = []
  P.forEachNode(part, (node) => {
    if (node instanceof P.ASTJSXElement) tags.push(node.tagName)
  })
  return tags
}

/**
 * Does `part` declare a page (a `Page`, or a type named `... page`, as `ReactWriter` reads one)?
 * - Never a type named so that a drawing draws by its tag (`drawn`, every tag the project draws):  a view.
 * - Nor a page type other pages are built on (`builtOn`, every type a type of the project is built on):  its pages
 *   hold its members, and it is no page of its own.
 */
function holdsAPage(
  part: P.ASTNode | undefined,
  drawn: ReadonlySet<string>,
  builtOn: ReadonlySet<string> = new Set()
): boolean {
  return typesIn(part).some(
    (node) =>
      !builtOn.has(node.type.name) &&
      (node.superType?.name === "Page" ||
        (/Page$/.test(node.type.name) && !ReactWriter.tagsFor(node).some((tag) => drawn.has(tag))))
  )
}

/** The types `part` declares. */
function typesIn(part: P.ASTNode | undefined): P.ASTClassDeclaration[] {
  const types: P.ASTClassDeclaration[] = []
  P.forEachNode(part, (node) => {
    if (node instanceof P.ASTClassDeclaration) types.push(node)
  })
  return types
}

/**
 * Every name `part` says:  each node's fields ending in `name`, and each text it holds,
 * as a list's item type is (`a list of cards`:  `"Card"`).
 */
function namesIn(part: P.ASTNode | undefined): Set<string> {
  const names = new Set<string>()
  P.forEachNode(part, (node) => {
    const fields = node as unknown as Record<string, unknown>
    for (const key in fields) {
      const value = fields[key]
      if (typeof value === "string" && (/name$/i.test(key) || key === "value")) names.add(value)
    }
  })
  return names
}

/**
 * Which React the app runs, from its `package.json`'s `react` version:  `19` from 19 on, else `18`;
 * - The profile's `spellUi.react` wins over it;  `undefined` when the app names none (18, then).
 */
export function reactVersionOf(checkout: string): ReactVersion | undefined {
  const file = join(checkout, "package.json")
  if (!existsSync(file)) return undefined
  const manifest = JSON.parse(readFileSync(file, "utf8")) as Record<string, Record<string, string> | undefined>
  const range = manifest.dependencies?.react ?? manifest.devDependencies?.react ?? manifest.peerDependencies?.react
  const major = Number(range?.match(/\d+/)?.[0])
  return Number.isNaN(major) ? undefined : major >= 19 ? 19 : 18
}

/**
 * Spell UI's elements, as the app has them:  its pinned `spell-ui`'s list (its `package.json`'s `"customElements"`),
 * else Spell's own, which the writer warns may differ;  `undefined` when there's neither.
 */
export function elementsFor(checkout: string): ReactElements | undefined {
  const pinned = join(checkout, "node_modules", "spell-ui", "package.json")
  if (existsSync(pinned)) {
    const manifest = (JSON.parse(readFileSync(pinned, "utf8")) as { customElements?: string }).customElements
    const file = manifest && join(dirname(pinned), manifest)
    if (file && existsSync(file)) return ReactElements.fromManifest(JSON.parse(readFileSync(file, "utf8")), "app")
  }
  const spells = join(CLI.KIT_ROOT, SPELL_ELEMENTS)
  return existsSync(spells) ? ReactElements.fromManifest(JSON.parse(readFileSync(spells, "utf8")), "spell") : undefined
}

/**
 * The app's own endpoints, from the files the profile's `data.reuse` names (globs, under the app's source folder):
 * each `name: builder.query<...>({ query: ... })`, its method and path read off its `query`.
 * - A light scan of the text, not a type check:  a path built in code it can't read is skipped;  a parameter worked out
 *   in the path (`${encodeURIComponent(id)}`) is read as one (`{id}`).
 * - The feature's own `api.ts` is left out:  it's what this export writes.
 */
export function endpointsIn(src: string, profile: OutputProfile, layout: ReactExportFiles): ReactEndpoint[] {
  const own = layout.filled(profile.app.api.file)
  const endpoints: ReactEndpoint[] = []
  for (const pattern of profile.data.reuse ?? []) {
    for (const path of globSync(pattern, { cwd: src })) {
      const from = layout.moduleFor(path)
      if (path === own || !from) continue
      endpoints.push(...endpointsInText(readFileSync(join(src, path), "utf8"), from))
    }
  }
  return endpoints
}

/** The endpoints `text` (an RTK Query API file, imported as `from`) declares:  see `endpointsIn()`. */
export function endpointsInText(text: string, from: string): ReactEndpoint[] {
  const endpoints: ReactEndpoint[] = []
  const starts = [...text.matchAll(/(\w+)\s*:\s*builder\.(query|mutation)\b/g)]
  starts.forEach((start, index) => {
    const [, name, kind] = start
    const block = text.slice(start.index, starts[index + 1]?.index ?? text.length)
    const path = /query\s*:\s*\([^)]*\)\s*=>\s*(?:\(\s*\{[^}]*?url\s*:\s*)?(["'`])([^"'`]*)\1/.exec(block)?.[2]
    if (path === undefined) return
    const method = (/method\s*:\s*["'](\w+)["']/.exec(block)?.[1]?.toUpperCase() ??
      (kind === "query" ? "GET" : "POST")) as ReactEndpoint["method"]
    // each value sent under the server's name, handed under another (`params: { owner_id: ownerId }`)
    const sent = /params\s*:\s*\{([^}]*)\}/.exec(block)?.[1] ?? ""
    const params = Object.fromEntries(
      [...sent.matchAll(/(\w+)\s*:\s*([A-Za-z_$][\w$]*)\s*(?=[,}\n]|$)/g)]
        .filter(([, key, value]) => key !== value && !/^(?:true|false|null|undefined)$/.test(value!))
        .map(([, key, value]) => [key!, value!])
    )
    endpoints.push({
      method,
      // a parameter, said plainly or worked out (`${id}`, `${encodeURIComponent(id)}`):  `{id}`
      path: path.replace(/\$\{([^}]*)\}/g, (_whole, said: string) => `{${/(\w+)\W*$/.exec(said)?.[1] ?? "param"}}`),
      hook: `use${name!.charAt(0).toUpperCase()}${name!.slice(1)}${kind === "query" ? "Query" : "Mutation"}`,
      from,
      ...(Object.keys(params).length && { params })
    })
  })
  return endpoints
}

/** The profile's code style, as the formatter takes it. */
function formatOptions(profile: OutputProfile): SRV.FormatOptions {
  const { quotes, semicolons, width, trailingComma } = profile.app.format
  return {
    singleQuote: quotes === "single",
    semi: semicolons,
    printWidth: width,
    ...(trailingComma && { trailingComma })
  }
}

/** The folder the app's `package.json` is in:  `src`'s nearest, up to `app`;  `app` itself when there's none. */
function checkoutOf(src: string, app: string): string {
  for (let folder = src; folder.startsWith(app); folder = dirname(folder)) {
    if (existsSync(join(folder, "package.json"))) return folder
    if (folder === app) break
  }
  return app
}

/** The export folder for the app at `app`, when `--out` isn't given:  one per checkout, outside it. */
function defaultOut(app: string): string {
  const hash = createHash("sha256").update(app).digest("hex").slice(0, 8)
  return join(homedir(), ".spell", "react-exports", `${basename(app)}-${hash}`)
}

/** `line` on standard output. */
function printLine(line: string): void {
  process.stdout.write(`${line}\n`)
}

/** Run `command` in `cwd`, its output on this terminal. */
function defaultRunCheck(command: string, args: string[], cwd: string): Promise<number> {
  return CLI.runChild(command, args, { cwd })
}

////////////////
// ## The shell patch
////////////////

/**
 * The shell's edits for each page the app's router doesn't load yet, made to copies in `<out>/shell/`, printed and
 * saved as `<out>/shell.patch`, its paths from `app` (`git apply` there):  the patch, `""` when nothing changes.
 */
function shellPatch({
  src,
  app,
  out,
  profile,
  layout,
  pages,
  source,
  print,
  routes
}: {
  src: string
  app: string
  out: string
  profile: OutputProfile
  layout: ReactExportFiles
  pages: ExportedPage[]
  source: ReactExportSource
  print: (line: string) => void
  routes: ReadonlyMap<string, string>
}): string {
  const { shell } = profile
  const edits = new ReactShellPatch(shell.routes.object)
  const shellFiles = [
    { path: shell.routes.file, edit: edits.routes.bind(edits) },
    { path: shell.router.file, edit: edits.router.bind(edits) },
    {
      path: shell.nav.file,
      edit: (text: string, page: ShellPage, file: string) => edits.nav(text, page, file, profile.iconsFrom)
    },
    { path: shell.breadcrumbs.file, edit: edits.breadcrumbs.bind(edits) }
  ]
  const router = readIfThere(join(src, shell.router.file))
  const shellPages = pages
    .map((page) => shellPageFor(page, layout, source, profile, routes.get(page.name)))
    .filter((page) => !router.includes(page.module))
  const folder = join(out, "shell")
  rmSync(folder, { recursive: true, force: true })
  for (const { path, edit } of shellFiles) {
    const before = readIfThere(join(src, path))
    const after = shellPages.reduce((text, page) => edit(text, page, join(profile.app.src, path)), before)
    for (const [side, text] of [
      ["before", before],
      ["after", after]
    ] as const) {
      const copy = join(folder, side, profile.app.src, path)
      mkdirSync(dirname(copy), { recursive: true })
      writeFileSync(copy, text)
    }
  }
  const diff = existsSync(folder) ? SRV.Git.diff("before", "after", { cwd: folder }) : { text: "", changed: false }
  const patch = diff.text.replace(/(^|\s)a\/before\//gm, "$1a/").replace(/(^|\s)b\/after\//gm, "$1b/")
  const patchFile = join(out, "shell.patch")
  if (patch) {
    writeFileSync(patchFile, patch)
    print(`The app's shell needs these edits;  apply them yourself (git apply ${patchFile}, in ${app}):`)
    print(patch.trimEnd())
  } else rmSync(patchFile, { force: true })
  for (const note of edits.notes) print(`shell:  ${note}`)
  return patch
}

/**
 * `page` as the shell knows it:  its module, its title (its Spell file's name, when it's the same word and isn't
 * kebab-case), and its section (the profile's `shell.section`, else its feature's).
 */
function shellPageFor(
  page: ExportedPage,
  layout: ReactExportFiles,
  source: ReactExportSource,
  profile: OutputProfile,
  params = ""
): ShellPage {
  const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "")
  const fileName = source.files
    .map((file) => basename(file.path).replace(/\..*$/, ""))
    .find((name) => plain(name) === plain(page.name))
  const module = layout.moduleFor(page.path) ?? page.path.replace(/\.tsx?$/, "")
  const section = profile.shell.section ?? { title: wordsOf(source.projectName).join(" ") }
  // a file named in words of its own (`JSONPlaceholder`), not a kebab-case one (`systems-screen`)
  const title = fileName && /[A-Z]/.test(fileName) ? fileName : wordsOf(page.name).join(" ")
  return new ShellPage(page.name, module, title, section, params)
}

/** `path` as the person reads it:  from the current folder when it's inside it, else whole. */
function shown(path: string): string {
  const inside = relative(process.cwd(), path)
  return inside && !inside.startsWith("..") ? inside : path
}

/** `file`'s text, `""` when there's none. */
function readIfThere(file: string): string {
  return existsSync(file) ? readFileSync(file, "utf8") : ""
}
