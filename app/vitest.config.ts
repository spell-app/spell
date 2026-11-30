import { configDefaults, defineConfig, type TestProjectConfiguration } from "vite-plus"
import { playwright } from "vite-plus/test/browser-playwright"

import { browserMode } from "spell/toolchain/browserMode"
import { standardDecorators } from "spell/toolchain/decorators"
import { packageVersion } from "spell/toolchain/packageVersion"
import { UNSIGNED_GIT } from "spell/toolchain/unsignedGit"
import { appConfig } from "./app/vite.shared.ts"

/**
 * The app's tests that need a real browser, and Solid's CLIENT build:
 * `*.browser.test.ts(x)`, anywhere in its tests (`<spell-viewer>`, `<spell-editor>` too).
 */
const BROWSER_TESTS = ["**/*.browser.test.{ts,tsx}"]

/**
 * The app's browser tests that move the REAL mouse (Playwright's `userEvent.hover()`, `click()`):  `app:pointer`'s,
 * ONE FILE AT A TIME, from `APP_TESTS`.
 * - `app:browser` runs its files side by side, an iframe each, stacked in ONE page that has one pointer:  each real
 *   pointer action first scrolls the page to its own iframe, so two at once move each other's target, and Playwright
 *   tries again until its time runs out (a tab's hover, 17s, beside a full run;  epic `epic-engine` T181).
 * - Events a test sends itself (`element.click()`, `dispatchEvent()`) and the keyboard (each iframe has its own
 *   focus in chromium) need no project of their own.
 * - A new test that moves the real mouse:  its file goes here.
 */
const POINTER_TESTS = [
  "runner/runner.browser.test.tsx",
  "solid/InputEditor.browser.test.tsx",
  "ui/codemirror/CodeMirrorDescription.browser.test.ts",
  "ui/codemirror/CodeMirrorTyping.browser.test.ts"
]
/** What every browser test file loads first:  Spell UI's core, Solid's warnings watched, spell's grammar. */
const BROWSER_SETUP = ["spell/ui/test-helpers/setup.ts", "spell/test-helpers/watchSolid.ts", "tests/grammar.ts"]

/**
 * How long a test in `spaces`, `lsp` or `spell` may take:  many parse or compile a whole project (Solitaire).
 * - About 3s each on their own, past Vitest's 5s beside a full run on a busy machine (epic `solid-2-final` I1).
 */
const WHOLE_PROJECT_TIMEOUT = 20_000

/** The app's tests, at the same paths as its code (`src/app/`). */
const APP_TESTS = "tests/app"

/**
 * The app's integration tests, which open the running editor in headless Playwright:  the folder, from `APP_TESTS`,
 * less its plain unit tests, which need no editor and stay in `app:node`.
 * - The usual `yarn test` leaves these out:  they take about 15 minutes;  `yarn test:integration` runs them.
 */
const INTEGRATION_TESTS = ["pages/!(PageStories|RunSite|SiteBoard|SiteEdits|SitePageFields|testProject).test.ts"]

/** Every language loaded, before each node test file:  `tests/allLanguages.ts`. */
const ALL_LANGUAGES = "tests/allLanguages.ts"

/**
 * spell-app's Vitest config:  one project per folder of `src/`,
 * each over its tests in `tests/<folder>/`, at the same paths as the code.
 * - `yarn vp test run --project spaces` runs one;  the app's are `app:node`, `app:integration`, `app:browser`
 *   and `app:pointer`.
 * - `standardDecorators()` lowers standard decorators (spell's, which most of them load):
 *   vite 8's own transform (oxc) doesn't.
 * - The app's four each have their OWN `appConfig()` (decorator lowering, the Solid plugin, Lightning CSS),
 *   not this file's plugins (`extends: false`):
 *   - `app:node`:  every app test but `BROWSER_TESTS` and `INTEGRATION_TESTS`.
 *     - `solid-js` is its SERVER build there:  `renderToString`, writes NOT staged (`solid.test.tsx` pins it).
 *     - It SAYS `environment: "node"`:
 *       the Solid plugin reads it from the config it's created in to pick the server build
 *       (without it, the client build).
 *   - `app:integration`:  `INTEGRATION_TESTS`, ONE FILE AT A TIME.
 *     - They all drive this checkout's one running editor, so they get in each other's way:
 *       `fullEditor` breaks the editor bar's file on purpose, which every open editor then shows,
 *       and many browsers at once are too much for one dev server.
 *     - No editor running:  in CI they skip themselves;  anywhere else they fail, saying to start it (`runningEditor.ts`).
 *   - `app:browser`:  `BROWSER_TESTS`, in chromium (Vitest browser mode + Playwright):
 *     Solid's client build, so staged writes, effects and `flush()` behave as in the app.
 *   - `app:pointer`:  `POINTER_TESTS`, the browser tests that move the real mouse, the same way but ONE FILE AT A TIME.
 * - `spell`:  spell-parser's language on the frozen test projects (`spaces/@spell/test/`), in `tests/spell/`, at the
 *   same paths their tests had in spell-parser (epic `spanish` P18):  the projects' snapshots, `tsc` and pyright on them,
 *   whole-project parsing.
 *   - No folder of `src/` of its own:  it tests spell-parser's `spell`, by package, on this repo's projects.
 * - `vscode`:  the VS Code extension's plain-node parts (`vscode/src/`), in `tests/vscode/`;
 *   the extension is its own yarn project;  these parts need no stand-in `vscode`.
 * - `vscode:elements`:  the extension's elements help (`vscode/tests/`), by ITS config, `vscode/vitest.config.ts`:
 *   it needs a stand-in `vscode` module.
 * - Python's tests (spaces' web server, `tests/spaces/server/py/`) are pytest's:  `yarn test` runs them after.
 */
export default defineConfig({
  plugins: [standardDecorators(), packageVersion(import.meta.dirname)],
  test: {
    // fails a run that adds a folder to your real space, naming it;
    // builds the browser bundle again first when it's stale, for the tests that run a program in a browser
    globalSetup: ["tests/realSpaceCheck.ts", "tests/browserBundleCheck.ts"],
    // every language loaded, for the node projects:  a browser loads Spanish on first use (epic `solid-2-final` P11)
    setupFiles: [ALL_LANGUAGES],
    // no test's git commit is signed
    env: UNSIGNED_GIT,
    projects: [
      {
        extends: true,
        test: { name: "spaces", dir: "tests/spaces", environment: "node", testTimeout: WHOLE_PROJECT_TIMEOUT }
      },
      { extends: true, test: { name: "lsp", dir: "tests/lsp", testTimeout: WHOLE_PROJECT_TIMEOUT } },
      ...appProjects(),
      { extends: true, test: { name: "cli", dir: "tests/cli" } },
      { extends: true, test: { name: "spell", dir: "tests/spell", testTimeout: WHOLE_PROJECT_TIMEOUT } },
      { extends: true, test: { name: "vscode", dir: "tests/vscode", environment: "node" } },
      // the extension's elements help:  its own config, for a stand-in `vscode`
      "vscode/vitest.config.ts"
    ]
  }
})

/** The app's four projects, `app:node`, `app:integration`, `app:browser` and `app:pointer` (above). */
function appProjects(): TestProjectConfiguration[] {
  return [
    {
      ...appConfig(),
      extends: false,
      test: {
        name: "app:node",
        dir: APP_TESTS,
        environment: "node",
        exclude: [...configDefaults.exclude, ...BROWSER_TESTS, ...INTEGRATION_TESTS],
        setupFiles: [ALL_LANGUAGES],
        env: UNSIGNED_GIT
      }
    },
    {
      ...appConfig(),
      extends: false,
      test: {
        name: "app:integration",
        dir: APP_TESTS,
        environment: "node",
        include: INTEGRATION_TESTS,
        fileParallelism: false,
        setupFiles: [ALL_LANGUAGES],
        env: UNSIGNED_GIT
      }
    },
    {
      ...browserConfig(),
      extends: false,
      test: {
        name: "app:browser",
        dir: APP_TESTS,
        include: BROWSER_TESTS,
        exclude: [...configDefaults.exclude, ...POINTER_TESTS],
        // Spell UI's core first, as a page has it:  its settings for `spell/element`;  then spell's grammar
        setupFiles: BROWSER_SETUP,
        // chromium, animations off (the kit's `browserMode()`, every repo's)
        browser: browserMode(playwright)
      }
    },
    {
      ...browserConfig(),
      extends: false,
      test: {
        name: "app:pointer",
        dir: APP_TESTS,
        include: POINTER_TESTS,
        setupFiles: BROWSER_SETUP,
        // one file at a time:  they share the page's one pointer (`POINTER_TESTS`)
        fileParallelism: false,
        browser: browserMode(playwright)
      }
    }
  ]
}

/**
 * `appConfig()` for the `app:browser` project, with Solid pre-bundled up front.
 * - Without it, the first run on a fresh cache finds them mid-run, re-optimizes and RELOADS:
 *   a test file then imports a second Solid.
 */
function browserConfig() {
  return {
    ...appConfig(),
    optimizeDeps: {
      // crawl the tests' imports up front:  `spell/app/app/editor` pulls in more (`marked`, lodash ...)
      // - `spellRuntime.ts` too:  tests import it by URL (`editor.loadRuntime()`), which the crawl can't follow, so
      //   ITS deps (`lodash/cloneDeep` ...) were found mid-run on a fresh cache (C6)
      entries: [...BROWSER_TESTS.map((glob) => `${APP_TESTS}/${glob}`), "src/app/runner/spellRuntime.ts"],
      include: ["solid-js", "@solidjs/web", "@solidjs/h"]
    }
  }
}
