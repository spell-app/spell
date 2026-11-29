import solid from "@solidjs/vite-plugin"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { defineConfig, type TestProjectInlineConfiguration } from "vite-plus"
import { playwright } from "vite-plus/test/browser-playwright"

import { browserMode } from "spell/toolchain/browserMode"
import { standardDecorators } from "spell/toolchain/decorators"
import { packageVersion } from "spell/toolchain/packageVersion"
import { UNSIGNED_GIT } from "spell/toolchain/unsignedGit"

/**
 * The kit's tests:  ONE Vitest config, a project per folder of `src/` (epic `repo-split` P14), its tests in
 * `tests/<folder>/`, at the same paths as the code.
 * - `yarn kit:test` runs them all;  one folder's:  `yarn vp test run --project server`.
 * - No aliases:  the tests import the kit by its package name (`spell/server`),
 *   which Vite finds through the kit's own `exports`.
 * - The browser projects (`util`, `places`, `element`):  a REAL browser, Vitest browser mode + Playwright, chromium,
 *   animations off (`browserMode()`, every repo's).
 *   - `util`'s:  `dom.test.ts` needs shadow roots and a custom element registry, and `decorators.test.ts` proves
 *     `@proto` after esbuild lowers standard decorators.
 *   - `element`'s:  its elements drawn with NO Spell UI on the page, on the stand-in settings of `TestSettings.ts`.
 * - Every other project runs in node:
 *   `util:node` (util's `spell/`, `reactive/` and `node/`, and `time.ts`), `places:node` (the web places),
 *   `server`, `element-tools`, `cli`, `toolchain`, and the glue `tools/`.
 * - `readme`:  every README example, run (`tools/readme-test.ts`);  its tests skip themselves unless
 *   `yarn readme:test` asks for them, since they need every repo cloned.
 * - `standardDecorators()` lowers decorators (Vite 8's own transform doesn't), BEFORE Solid's plugin:
 *   both are `enforce: "pre"`, and the Solid compiler must see decorator-free code.
 */

/** The kit's root. */
const KIT = import.meta.dirname

/**
 * Browsers the `util` and `element` projects run in:  chromium only by default, so `yarn kit:test` stays quick.
 * - `SPELL_KIT_TEST_ALL=1` adds firefox and webkit (epic `solid-2-final` P40):  the new browser features' tests check
 *   the feature where a browser has it, and the fallback where it doesn't (`DOMElement.referTo()`, `ElementRegistry`,
 *   `SiteNavigation`).
 */
const BROWSERS =
  process.env.SPELL_KIT_TEST_ALL === "1" ? (["chromium", "firefox", "webkit"] as const) : (["chromium"] as const)

/** Packages that MUST resolve to one copy:  two Solids can't share owners. */
const SOLID_DEDUPE = ["solid-js", "@solidjs/web"]

/**
 * util's node-only tests:  `src/util/spell/`, `reactive/` and `node/`;
 * and `time.ts`'s, which set the time zone (`process.env.TZ`):  only node lets a test do that.
 */
const UTIL_NODE = ["spell/**/*.test.ts", "reactive/**/*.test.ts", "node/**/*.test.ts", "time.test.ts"]

/** The web places' tests (`spell/places`), in node:  they run against a real local server. */
const PLACES_NODE = [
  "RestPlace.test.ts",
  "AnswerAsItComes.test.ts",
  "PlaceToken.test.ts",
  "SavedAnswers.test.ts",
  "GraphPlace.test.ts",
  "SheetPlace.test.ts",
  "Workbook.test.ts",
  "AtProtoPlace.test.ts",
  "AtProtoSpace.test.ts",
  "StandardSite.test.ts",
  "LexiconSchemas.test.ts",
  "PlaceCopy.test.ts",
  "streamReaders.test.ts",
  // two tabs in headless Chromium, on a server of its own (epic `solid-2-final` P37)
  "localFirst.browser.test.ts"
]

/**
 * The server keeper's record, home and the worktrees' port book, scratch files for the tests (epic `epic-engine` P82,
 * epic `editor` P48):
 * a test's page server never asks the machine's keeper, nor takes a port written down for a real worktree
 */
const NO_KEEPER = {
  // and no test's git commit is signed (`UNSIGNED_GIT`)
  ...UNSIGNED_GIT,
  SPELL_KEEPER_FILE: join(tmpdir(), `spell-tests-${process.pid}`, "server-keeper.json"),
  SPELL_KEEPER_HOME: join(tmpdir(), `spell-tests-${process.pid}`, "keeper"),
  SPELL_PORTS_FILE: join(tmpdir(), `spell-tests-${process.pid}`, "server-ports.json")
}

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [standardDecorators()],
        test: {
          name: "util",
          dir: testsOf("util"),
          include: ["**/*.test.ts"],
          exclude: ["**/node_modules/**", ...UTIL_NODE],
          browser: browserMode(playwright, { browsers: BROWSERS })
        }
      },
      {
        plugins: [standardDecorators(), packageVersion(KIT)],
        test: { name: "util:node", environment: "node", dir: testsOf("util"), include: UTIL_NODE, env: NO_KEEPER }
      },
      {
        plugins: [standardDecorators()],
        // `spell/places/solid`'s test draws with Solid's `h()`, watching its warnings:  one Solid, pre-bundled up front, as the
        // element project's, so nothing found mid-run reloads the page
        resolve: { dedupe: SOLID_DEDUPE },
        optimizeDeps: { include: [...SOLID_DEDUPE, "@solidjs/h", "@solidjs/diagnostics"] },
        test: {
          name: "places",
          dir: testsOf("places"),
          include: ["**/*.test.ts"],
          exclude: ["**/node_modules/**", ...PLACES_NODE],
          browser: browserMode(playwright)
        }
      },
      {
        plugins: [standardDecorators(), packageVersion(KIT)],
        test: { name: "places:node", environment: "node", dir: testsOf("places"), include: PLACES_NODE, env: NO_KEEPER }
      },
      {
        plugins: [standardDecorators(), solid()],
        resolve: { dedupe: SOLID_DEDUPE },
        // pre-bundled up front:  found mid-run on a fresh cache, they'd reload the page, and a test file get a second Solid
        optimizeDeps: { include: SOLID_DEDUPE },
        test: {
          name: "element",
          dir: testsOf("element"),
          include: ["**/*.test.{ts,tsx}"],
          // the stand-in settings, installed before every test file;  then every test fails if Solid warns in it;
          // and the mouse moves off the page after every test, so it hovers nothing the next one draws
          setupFiles: [
            resolve(KIT, "src/test-helpers/TestSettings.ts"),
            resolve(KIT, "src/test-helpers/watchSolid.ts"),
            resolve(KIT, "src/test-helpers/parkPointer.ts")
          ],
          // a guard:  an element bug that halts rendering must fail its test, not hang the run
          testTimeout: 10_000,
          browser: browserMode(playwright, { browsers: BROWSERS })
        }
      },
      nodeProject("server"),
      nodeProject("element-tools"),
      nodeProject("cli"),
      nodeProject("toolchain"),
      nodeProject("tools"),
      // every README example, run:  skipped unless `yarn readme:test` sets SPELL_README_TEST (tools/readme-test.ts)
      nodeProject("readme")
    ]
  }
})

/** The tests of folder `name`:  `tests/<name>/`. */
function testsOf(name: string): string {
  return resolve(KIT, "tests", name)
}

/** A project of node tests:  every `*.test.ts` in `tests/<name>/`. */
function nodeProject(name: string): TestProjectInlineConfiguration {
  return { test: { name, environment: "node", dir: testsOf(name), include: ["**/*.test.ts"], env: NO_KEEPER } }
}
