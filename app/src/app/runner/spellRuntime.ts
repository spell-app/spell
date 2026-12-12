/**
 * Entry of `spell-runtime.js`:  what spell programs run on, in every runner's bundle.
 * - The bundles:
 *   - `<spell-viewer>`'s (`yarn build:element`)
 *   - the VS Code runner's (`yarn build:runner`)
 *   - the web app's (`yarn build`)
 * - A runner loads it to run programs on.
 *   `<spell-viewer>` loads its OWN copy per element (see `loadRuntime()`),
 *   so each has its own `core`:  its own `RUNTIME`, console, event listeners and mount point.
 * - It IS a program's `@spell/core`:
 *   compiled spell's `import ... from "@spell/core"` is pointed at this module's URL -- see `runApp()`.
 *   It exports what compiled spell imports:
 *   - `core`, `Thing`, `List`, `App`, `View`, `ViewableList`, `Page`, `TwoSidedView`, `Site` (and its base), `PageLayout`
 *   - `Place`, and `Chart` and its kinds (`BarChart` ...), what a chart type extends
 *   - Solid's `h()`, which it draws with
 *   - the helpers it calls by name:  `on()`, `trigger()`, `positionOf()` ...
 *   - the `css` tag a view template's style sheet is written with
 * - It's a program's `@spell/elements` too, for compiled TypeScript's element classes (epic `drawable-thing` P10):
 *   `SpellElement`, and Spell UI's `E` as they use it -- see `spellElements.ts`.
 * - Programs draw with Solid, on the page's Spell UI:  `<ui-form>`, `<ui-button>` ... by their own tags.
 * - A view draws as its own Spell UI element, e.g. `<solitaire-card>`:  see `SpellElement`.
 * - MUST be the only module in a bundle that imports `core`'s code,
 *   so it's all HERE, not in a shared chunk -- see `element.build.test.ts`, `parser/build.test.ts`.
 */
import {
  core,
  Thing,
  List,
  App,
  View,
  ViewableList,
  Page,
  Place,
  Chart,
  BarChart,
  LineChart,
  DotChart,
  AreaChart,
  TwoSidedView,
  SiteBase,
  Site,
  PageLayout,
  h,
  css,
  on,
  off,
  once,
  trigger,
  positionOf,
  position,
  spellPosition,
  endPosition,
  withSpellPositions,
  type TestResult
} from "spell/parser/core"
import type { SiteHost } from "spell/parser/core/core.types"
import {
  runCompiled,
  runLine as runLineOn,
  runPageChunk as runPageChunkOn,
  appIsMounted,
  linkModule,
  unmountApp,
  type RunCompiledOptions
} from "./runCompiled"
import { installSpellElements } from "./SpellElement"
import { E as UIElements, SpellElement } from "./spellElements"

// a view's element, e.g. `<solitaire-card>`:  Spell UI's, which core can't make itself
installSpellElements(core)

/**
 * Spell UI's `E`, as compiled TypeScript's element classes use it as they run (epic `drawable-thing` P10):
 * its two decorators, `@E.proto static vocabulary = ...` and `@E.protoMerged static elementSetup = ...`.
 * - Not the whole of `E`:  re-exporting Spell UI's namespace puts copies of its files in this bundle (`build.test.ts`).
 * - Its types are the whole `E`'s, for the type check:  see `spellElements.ts`.
 */
const E = { proto: UIElements.proto, protoMerged: UIElements.protoMerged }

// What compiled spell imports, e.g. `import { core, Thing, List, App, h } from "@spell/core"`.
// - `View`, `ViewableList`, `Page`, `TwoSidedView`, `PageLayout`:  what a view template extends (epic `drawable-thing`,
//   `mockup` T39).
// - The helpers it calls by name, e.g. `trigger("card-click", ...)`, `positionOf(...)` (epic `output-targets`, P19).
// - `h`:  what compiled spell draws with (P20), Solid's own.
//   The PAGE's one copy, taken through `spell-solid-shared.js` as core's drawing takes it,
//   never one of its own (`element.build.test.ts`).
// - `css`:  the tag a view template's `<css>` block compiles to (epic `drawable-thing` P10).
// - `E`, `SpellElement`:  what compiled TypeScript's element classes build on, imported as `@spell/elements` (P10).
//   Spell UI's core comes from `spell-solid-shared.js`, as `SpellElement`'s does:  never a copy of its own.
export {
  core,
  Thing,
  List,
  App,
  View,
  ViewableList,
  Page,
  Place,
  Chart,
  BarChart,
  LineChart,
  DotChart,
  AreaChart,
  TwoSidedView,
  SiteBase,
  Site,
  PageLayout,
  h,
  css,
  on,
  off,
  once,
  trigger,
  positionOf,
  position,
  spellPosition,
  endPosition,
  withSpellPositions,
  appIsMounted,
  unmountApp,
  E,
  SpellElement
}

/**
 * Run `compiled` spell javascript in this copy, drawing any app into `appRoot` -- see `runCompiled()`.
 * - Afresh, unless `keepThings`:  then the last run's things carry over, e.g. the game in progress.
 * - No `appRoot`:  wherever it last drew -- else `#spell-app-root`, see `core.appElement()`.
 * - `coreUrl` MUST be this copy's own URL, so the program's `@spell/core` is this `core`.
 * - Answers the error message if it threw, else `undefined`.
 */
export function runApp(
  compiled: string,
  { appRoot, layout, siteHost, programVersion, ...options }: RunAppOptions
): Promise<string | undefined> {
  core._programVersion = programVersion
  if (appRoot) core.appRoot = appRoot
  core.appLayout = !!layout
  core.siteHost = siteHost
  core.projectFolder = options.projectId ? `/spaces/${encodeURI(options.projectId)}` : undefined
  return runCompiled(compiled, options)
}

/**
 * Run one page's chunk of a built site on the program running in this copy, its page made as it's first shown
 * (epic `solid-2-final` P13) -- see `runCompiled.ts`'s `runPageChunk()`.
 * - `coreUrl` MUST be this copy's own URL, as for `runApp()`.
 */
export function runPageChunk(chunk: string, options: { coreUrl: string; name: string }): Promise<void> {
  return runPageChunkOn(chunk, options)
}

/**
 * Run a line of compiled Spell on the program running in this copy, its things kept, as the browser's console does
 * (the editor's Spell Console, epic `editor` P32) -- see `runCompiled.ts`'s `runLine()`.
 * - It reads by name what compiled Spell imports from `@spell/core`:  this module's exports.
 * - Answers its value;  throws what it throws.
 */
export function runLine(javascript: string): Promise<unknown> {
  return runLineOn(javascript, PROGRAM_NAMES)
}

/** What compiled Spell imports from `@spell/core` by name, for a line run on its own (`runLine()`). */
const PROGRAM_NAMES: Record<string, unknown> = {
  core,
  Thing,
  List,
  App,
  View,
  ViewableList,
  Page,
  Place,
  Chart,
  BarChart,
  LineChart,
  DotChart,
  AreaChart,
  TwoSidedView,
  SiteBase,
  Site,
  PageLayout,
  h,
  css,
  on,
  off,
  once,
  trigger,
  positionOf,
  position,
  spellPosition,
  endPosition,
  withSpellPositions
}

/**
 * Run `compiled`'s tests in this copy, as `spell test` does:
 * answers how each went, and the error message if it threw.
 * - It loads the program afresh, which runs the tests it runs itself;  then each other `to test ...` it exports.
 * - Headless while it loads:  starting its app does nothing, nor does adding its styles, so the page shows nothing of it.
 *   - Its view templates' tags aren't defined either:  the page's `<solitaire-card>`s stay the app's copy's.
 *   - Put back as they were after.
 * - MUST be a copy of its own, never the one an app runs in (the VS Code runner's Run Tests):
 *   loading afresh takes down that copy's app, and clears its things and console.
 * - Remembers nothing, whatever `options.projectId` says:  a test mustn't change what a person's runs remember.
 * - NEVER throws:  a test that throws fails.
 */
export async function testApp(compiled: string, options: RunCompiledOptions): Promise<TestRun> {
  const { start } = App.prototype
  const { installStyles, elementDefiner, appRoot } = core
  App.prototype.start = function start() {}
  core.installStyles = () => {}
  core.elementDefiner = undefined
  core.appRoot = document.createElement("div")
  try {
    const problem = await runCompiled(compiled, { ...options, projectId: undefined, keepThings: false, runTests: true })
    // a view class tells the definer a microtask after it's declared:  let that pass, with none, first
    await new Promise((resolve) => setTimeout(resolve))
    return { problem, results: core.testResults() }
  } finally {
    App.prototype.start = start
    Object.assign(core, { installStyles, elementDefiner, appRoot })
  }
}

/** How a project's tests went, as `testApp()` answers it. */
export type TestRun = {
  /** The error message, if loading it threw:  then only the tests it ran before that are in `results`. */
  problem?: string
  /** Each test that ran, in the order they ended. */
  results: TestResult[]
}

/** Options for `runApp()`. */
export type RunAppOptions = RunCompiledOptions & {
  /** Where the app draws -- see `core.appRoot`. */
  appRoot?: HTMLElement
  /** Is the app's page laid out in markup, e.g. inside its `<spell-viewer>`?  Then its `to draw` isn't drawn. */
  layout?: boolean
  /**
   * Where a site's address lives (epic `mockup` P2):  the editor's URL, in its Run (`RunSite`).
   * - None:  the site keeps its address itself, starting at `/`.
   */
  siteHost?: SiteHost
  /**
   * A mark of this program, for a page that fetched it:  a room asks a page left open across a new one to reload (epic `data` T5).
   * - Left out, as in an editor:  nobody's asked to.
   */
  programVersion?: string
}

/**
 * Import compiled spell `compiled` as a module on this copy of the runtime, known to compiled spell as `coreUrl`:
 * what the editor runs its own Spell with (`layoutSpell.ts`).
 * - Not a program's run:  nothing's mounted, and it stays until the page goes.
 * - SIDE EFFECT:  resets this copy's runtime first, so its app is the copy's running app (`core.RUNTIME.app`):
 *   an action in any of its views is found up the chain, as a card finds its game's (epic `editor` P29).
 *   So it's imported once per copy.
 * - throws if it doesn't load
 */
export async function importCompiled(compiled: string, coreUrl: string): Promise<Record<string, unknown>> {
  core.resetRuntime()
  const url = URL.createObjectURL(new Blob([linkModule(compiled, coreUrl)], { type: "text/javascript" }))
  // an app in it never starts by itself:  whoever imports it draws what it holds
  core.isCarryingOver = true
  try {
    return (await import(/* @vite-ignore */ url)) as Record<string, unknown>
  } finally {
    core.isCarryingOver = false
    URL.revokeObjectURL(url)
  }
}
