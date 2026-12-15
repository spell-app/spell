/**
 * The core's method list:  what every core must have, so another target's core can check itself against it.
 * - Written to `core.declarations.json5`, beside this file, by `yarn core:gen:declarations`
 *   (`writeCoreDeclarations.ts`).
 *   - `coreDeclarations.test.ts` fails when that file and the core differ.
 *   - Python's core reads it in a test, to find what it hasn't ported yet
 *     (`tests/py/core/tests/test_core_declarations.py`).
 * - In the format projects write their own declarations in (`<Project>.declarations.json5`),
 *   see `SP.SpellDeclarationsData`, with one key more, `module`:  the core's file that has it.
 * - Read from the core itself, as it runs:  each module's methods object, so nothing is listed by hand.
 *   - Parameters by name, from each function's own source:  `getItemAt(collection, position, startAt)`.
 *   - Its section and description, from the module's source file's syntax tree (`docsIn()`):
 *     what the core reference page shows (`guides/targets/core-reference.html`, epic `python-target` P29).
 * - Left out:
 *   - `deprecated.ts`:  old names, for programs compiled before they changed.  A new core has none.
 *   - members starting with `_`, e.g. `_randomKeyOf()`:  the core's own helpers, which compiled code never calls.
 *   - the decorators only compiled TypeScript imports (`prop`, `derived`, `drawn` ...).
 * - Imports the barrel and each module's methods:  NOT in the barrel itself, so no runtime bundle carries it.
 */
import { readFileSync } from "fs"
import { resolve } from "path"

import { readTypeScript, walk, type SourceNode } from "spell/util/node/typescript"
import { P } from "spell/parser/parser"
import {
  App,
  css,
  h,
  List,
  off,
  on,
  once,
  positionOf,
  core,
  Page,
  Thing,
  TwoSidedView,
  SiteBase,
  Site,
  PageLayout,
  View,
  ViewableList,
  trigger
} from "spell/parser/core"
import { coreMethods } from "./core"
import { isWaitingSteps } from "./core.types"
import { collectionCoreMethods } from "./collection-core"
import { collectionOtherMethods } from "./collection-other"
import { stringMethods } from "./string"
import { dateMethods } from "./dates"
import { uiMethods } from "./ui"
import { mediaMethods } from "./media"
import { fileMethods } from "./files"
import { drawingMethods } from "./drawing"
import { elementsMethods } from "./elements"
import { referencesMethods } from "./references"
import { pathMethods } from "./paths"
import { messageMethods } from "./messages"
import { testMethods } from "./tests"
import { consoleMethods } from "./console"
import { runtimeMethods } from "./runtime"
import { thingsMethods } from "./things"
import { jsonMethods } from "./json"
import { carryMethods } from "./carry"
import { classesMethods } from "./classes"
import { describedMethods } from "./described"
import { sendingMethods, send } from "./sending"
import { actingMethods } from "./acting"
import { waitingMethods } from "./waiting"
import { timerMethods } from "./timers"
import { savedMethods } from "./saved"
import { abilityMethods } from "./abilities"
import { dimensionMethods } from "./dimensions"
import { siteMethods } from "./sites"
import { tourMethods } from "./tours"
import { chartMethods } from "./charts"
import { editorDrivingMethods } from "./editorDriving"
import { browserMethods } from "./browser"
import { asItComesMethods } from "./asItComes"
import { deprecatedMethods } from "./deprecated"

/**
 * Each part of `core`, by the file it's in (under `src/`):
 * every module `SC.Core` is made from, except `deprecated`.
 */
const CORE_MODULES: Record<string, object> = {
  core: coreMethods,
  "collection-core": collectionCoreMethods,
  "collection-other": collectionOtherMethods,
  string: stringMethods,
  dates: dateMethods,
  ui: uiMethods,
  media: mediaMethods,
  files: fileMethods,
  drawing: drawingMethods,
  elements: elementsMethods,
  references: referencesMethods,
  paths: pathMethods,
  messages: messageMethods,
  tests: testMethods,
  console: consoleMethods,
  runtime: runtimeMethods,
  things: thingsMethods,
  json: jsonMethods,
  carry: carryMethods,
  classes: classesMethods,
  described: describedMethods,
  sending: sendingMethods,
  acting: actingMethods,
  waiting: waitingMethods,
  timers: timerMethods,
  saved: savedMethods,
  abilities: abilityMethods,
  dimensions: dimensionMethods,
  sites: siteMethods,
  tours: tourMethods,
  charts: chartMethods,
  editorDriving: editorDrivingMethods,
  browser: browserMethods,
  asItComes: asItComesMethods
}

/**
 * What compiled code imports from `@spell/core` by name, besides `core`, by the file each is in:
 * `import { core, Thing, List, h, trigger } from "@spell/core"`.
 */
const CORE_EXPORTS: Record<string, { value: unknown; module: string }> = {
  Thing: { value: Thing, module: "classes/Thing" },
  List: { value: List, module: "classes/List" },
  App: { value: App, module: "classes/App" },
  View: { value: View, module: "classes/View" },
  Page: { value: Page, module: "classes/Page" },
  TwoSidedView: { value: TwoSidedView, module: "classes/TwoSidedView" },
  SiteBase: { value: SiteBase, module: "classes/SiteBase" },
  Site: { value: Site, module: "classes/Site" },
  PageLayout: { value: PageLayout, module: "classes/PageLayout" },
  ViewableList: { value: ViewableList, module: "classes/ViewableList" },
  h: { value: h, module: "drawing" },
  css: { value: css, module: "elements" },
  positionOf: { value: positionOf, module: "collection-core" },
  on: { value: on, module: "runtime" },
  off: { value: off, module: "runtime" },
  once: { value: once, module: "runtime" },
  trigger: { value: trigger, module: "runtime" },
  send: { value: send, module: "sending" }
}

/** The name compiled code calls the core by:  `core.getItemAt(...)`. */
const SPELL_CORE = "core"

/**
 * The core's method list, as `core.declarations.json5` holds it.
 * - `provides`:  what compiled code imports by name, `core` first.
 * - `statements`:  one per member of `core`, by module, in the order each module lists them;
 *   then one per name in `provides` after `core`.
 * - NEVER throws.
 */
export function coreDeclarations(): CoreDeclarationsData {
  const statements: CoreDeclaration[] = []
  for (const [module, methods] of Object.entries(CORE_MODULES)) {
    for (const [name, value] of Object.entries(methods)) {
      if (name.startsWith("_")) continue
      statements.push(memberDeclaration(name, value, module))
    }
  }
  for (const [name, { value, module }] of Object.entries(CORE_EXPORTS)) {
    statements.push(exportDeclaration(name, value, module))
  }
  return { provides: [SPELL_CORE, ...Object.keys(CORE_EXPORTS)], statements: statements.map(withDocs) }
}

/**
 * Names on the running `core` that the method list must NOT have:
 * the old names `deprecated.ts` keeps, and the core's own `_` helpers.
 * - So a test can check every other name is listed:  a module added to `SC.Core`
 *   but not to `CORE_MODULES` fails it.
 */
export function unlistedCoreNames(): string[] {
  return Object.keys(core).filter((name) => name.startsWith("_") || Object.hasOwn(deprecatedMethods, name))
}

/** One member of `core`:  a method with its parameters, or a property. */
function memberDeclaration(name: string, value: unknown, module: string): CoreDeclaration {
  if (typeof value !== "function") return { property: name, of: SPELL_CORE, module }
  // what waits:  an async function, one that gives back steps, or one the writers always wait for that returns its
  // promise itself
  const waits =
    (value as AnyFunction).constructor.name === "AsyncFunction" ||
    isWaitingSteps(value as AnyFunction) ||
    P.CORE_CALLS_THAT_WAIT.has(name)
  return withParams({ kind: "method", name, of: SPELL_CORE, module, ...(waits && { waits }) }, value as AnyFunction)
}

/** One name compiled code imports:  a class, as a type, or a function. */
function exportDeclaration(name: string, value: unknown, module: string): CoreDeclaration {
  if (isClass(value)) {
    const superType = Object.getPrototypeOf(value) as { name?: string }
    const isProvided = superType.name !== undefined && CORE_EXPORTS[superType.name]?.value === superType
    return { type: name, ...(isProvided && { superType: superType.name }), module }
  }
  return withParams({ kind: "function", name, module }, value as AnyFunction)
}

/** `declaration`, with `method`'s parameters, by name -- when it has any. */
function withParams(declaration: CoreDeclaration, method: AnyFunction): CoreDeclaration {
  const params = paramNamesOf(method)
  return params.length ? { ...declaration, params: params.map((param) => ({ name: param })) } : declaration
}

/** Is `value` a class, rather than a function?  Its source starts `class`. */
function isClass(value: unknown): value is AnyFunction {
  return typeof value === "function" && /^class\b/.test(Function.prototype.toString.call(value))
}

/**
 * The names of `method`'s parameters, from its source:
 * `getItemAt(collection, position, startAt = 1)` => `["collection", "position", "startAt"]`.
 * - A rest parameter keeps its dots, as javascript writes it:  `...things`.
 * - A destructured one has no name:  `options`.
 * - Defaults are dropped, with everything nested in them, e.g. `units = "seconds"`.
 * - Read by the kit's TypeScript reader:  a method's source (`getItemAt(...) { ... }`) parsed as a class member,
 *   anything else (`function`, an arrow) as an expression.
 */
export function paramNamesOf(method: AnyFunction): string[] {
  const source = Function.prototype.toString.call(method)
  const asMember = readTypeScript(FUNCTION_FILE, `class Method { ${source} }`)
  const read = asMember.errors.length ? readTypeScript(FUNCTION_FILE, `(${source})`) : asMember
  let params: SourceNode[] = []
  walk(read.program, (node) => {
    if (!FUNCTION_TYPES.has(node.type)) return true
    params = node.params as SourceNode[]
    return false
  })
  return params.map(paramName)
}

/** One parameter's name:  `startAt = 1` => `startAt`, `...things`, `{ capture }` => `options`. */
function paramName(param: SourceNode): string {
  if (param.type === "AssignmentPattern") return paramName(param.left as SourceNode)
  if (param.type === "RestElement") return `...${paramName(param.argument as SourceNode)}`
  return param.type === "Identifier" ? (param.name as string) : DESTRUCTURED_PARAM
}

/** What a destructured parameter is called, having no name of its own. */
const DESTRUCTURED_PARAM = "options"

/** The nodes that are a function, whose `params` `paramNamesOf()` reads. */
const FUNCTION_TYPES = new Set(["FunctionExpression", "ArrowFunctionExpression", "FunctionDeclaration"])

/** The name the reader is handed for a function's source:  it reads it as javascript. */
const FUNCTION_FILE = "function.js"

/** `declaration`, with the section and description its module's source gives its name -- when it has them. */
function withDocs(declaration: CoreDeclaration): CoreDeclaration {
  const name = declaration.name ?? declaration.property ?? declaration.type ?? ""
  const docs = docsIn(declaration.module).get(name)
  return docs ? { ...declaration, ...docs } : declaration
}

/** Each module's docs, by name, read once. */
const MODULE_DOCS = new Map<string, Map<string, MemberDocs>>()

/**
 * The docs of each name `module`'s source declares, from its file under `src/`:
 * - `description`:  its docstring's lead, up to its first bullet, on one line
 * - `section`:  the `// ## Heading` it's under, e.g. `Events -- the running program's, on RUNTIME`
 * - A name declared twice (an overload, an interface's member, a getter and its setter):
 *   its first docstring under a heading, else its first.
 *   E.g. `core.addAtPosition()`'s, not the custom collection interface's above it.
 * - Its file:  `src/<module>.ts`, or a folder's `src/<module>/index.ts` (`classes`);  none, no docs.
 */
export function docsIn(module: string): Map<string, MemberDocs> {
  let docs = MODULE_DOCS.get(module)
  if (docs) return docs
  docs = new Map()
  MODULE_DOCS.set(module, docs)
  const source = sourceOf(`${module}.ts`) ?? sourceOf(`${module}/index.ts`)
  if (source === undefined) return docs
  const read = readTypeScript(`${module}.ts`, source)
  // last first, so the first before a name is the one it's under
  const sections = read.comments
    .filter((comment) => comment.type === "Line" && isOwnLine(source, comment.start))
    .flatMap((comment) => {
      const title = SECTION_HEADING.exec(comment.value)?.[1]
      return title ? [{ at: comment.start, title: title.trim() }] : []
    })
    .reverse()
  // the outermost node starting at each place:  what a docstring above it documents
  const nodesAt = new Map<number, SourceNode>()
  walk(read.program, (node) => {
    if (!nodesAt.has(node.start)) nodesAt.set(node.start, node)
  })
  for (const comment of read.comments) {
    if (comment.type !== "Block" || !comment.value.startsWith("*")) continue
    const next = nodesAt.get(comment.end + (/^\s*/.exec(source.slice(comment.end))?.[0].length ?? 0))
    const name = next && documentedName(next)
    if (!name) continue
    const section = sections.find(({ at }) => at < comment.start)?.title.replaceAll("`", "")
    const kept = docs.get(name)
    if (kept && (kept.section || !section)) continue
    const description = leadOf(comment.value.slice(1))
    docs.set(name, { ...(section && { section }), ...(description && { description }) })
  }
  return docs
}

/**
 * The name `node` declares, which a docstring right above it documents:
 * a member (`getItemAt(`, `console:`, `get console()`), a function, a class, a constant or a re-export (`export { h }`),
 * past any decorators.
 * - A type's own declaration (an interface, a type alias) names none:  the list holds values, so `List`'s docs are
 *   its class's, never those of the interface of members declared beside it.  Its members still do.
 * - none:  `undefined`
 */
function documentedName(node: SourceNode): string | undefined {
  switch (node.type) {
    case "ExportNamedDeclaration": {
      const declaration = node.declaration as SourceNode | null
      if (declaration) return documentedName(declaration)
      const [first] = node.specifiers as SourceNode[]
      return first && nameOf(first.local as SourceNode)
    }
    case "ExportDefaultDeclaration":
      return documentedName(node.declaration as SourceNode)
    case "VariableDeclaration":
      return nameOf((node.declarations as SourceNode[])[0]?.id as SourceNode | undefined)
    case "Identifier":
      return nameOf(node)
    case "TSInterfaceDeclaration":
    case "TSTypeAliasDeclaration":
      return undefined
    default:
      return nameOf((node.id ?? node.key) as SourceNode | undefined)
  }
}

/** A name node's name:  an identifier, or a string key (`"getItemAt"`). */
function nameOf(node: SourceNode | undefined | null): string | undefined {
  if (node?.type === "Identifier") return node.name as string
  return node?.type === "Literal" && typeof node.value === "string" ? node.value : undefined
}

/** Is the comment at `offset` the first thing on its line? */
function isOwnLine(text: string, offset: number): boolean {
  return /^\s*$/.test(text.slice(text.lastIndexOf("\n", offset - 1) + 1, offset))
}

/** The text of `file`, under `src/`:  `undefined` if there's none. */
function sourceOf(file: string): string | undefined {
  try {
    return readFileSync(resolve(import.meta.dirname, file), "utf8")
  } catch {
    return undefined
  }
}

/** A docstring's lead:  its lines up to the first bullet, blank line, `@tag` or code fence, joined into one. */
function leadOf(docstring: string): string {
  const lines = docstring.split("\n").map((line) => line.replace(/^\s*\*? ?/, "").trimEnd())
  const lead: string[] = []
  for (const line of lines) {
    if (/^\s*(?:-|@|```|$)/.test(line)) {
      if (lead.length) break
      continue
    }
    lead.push(line.trim())
  }
  return lead.join(" ")
}

/** A section heading in a module, the text of its `//` comment:  `// ## Events`. */
const SECTION_HEADING = /^ ## (.+)$/

/** What a name's docs add to its declaration. */
export type MemberDocs = { section?: string; description?: string }

/** Any function or class, whose source we read. */
type AnyFunction = (...args: never[]) => unknown

/**
 * What `core.declarations.json5` holds:  `SP.SpellDeclarationsData`'s shape, without its versions.
 * - The core can't import the language's `SPELL_VERSION`, and no project imports this file.
 */
export type CoreDeclarationsData = {
  /** What compiled code imports from `@spell/core` by name, `core` first. */
  provides: string[]
  /** One per member of `core`, then one per other name in `provides`. */
  statements: CoreDeclaration[]
}

/**
 * One of the core's names, as a project's declarations write one (`SP.SpellDeclaration`).
 * - A method of `core`:  `{ kind: "method", name: "getItemAt", of: "core", params: [...] }`
 * - A property of `core`:  `{ property: "console", of: "core" }`
 * - A class compiled code imports:  `{ type: "App", superType: "Thing" }`
 * - A function compiled code imports:  `{ kind: "function", name: "trigger", params: [...] }`
 */
export type CoreDeclaration = {
  /** a class's name, e.g. `List` */
  type?: string
  /** the class it extends, when compiled code imports that too, e.g. `Thing` */
  superType?: string
  /** a property's name, e.g. `console` */
  property?: string
  /** `method` or `function` */
  kind?: string
  /** does it wait?  compiled spell awaits it where it can */
  waits?: boolean
  /** a method's or function's name, e.g. `getItemAt` */
  name?: string
  /** what it's a member of:  `core` */
  of?: string
  /** its parameters, by name, in order */
  params?: Array<{ name: string }>
  /** the core's file it's in, under `src/` without `.ts`, e.g. `collection-core` */
  module: string
  /** the `// ## Heading` it's under in that file, e.g. `Events -- the running program's, on RUNTIME` */
  section?: string
  /** its docstring's lead, on one line */
  description?: string
}
