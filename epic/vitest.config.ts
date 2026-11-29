import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { defineConfig, type TestProjectConfiguration, type UserConfig } from "vite-plus"
import { playwright } from "vite-plus/test/browser-playwright"

import { browserMode } from "spell/toolchain/browserMode"
import { standardDecorators } from "spell/toolchain/decorators"
import { UNSIGNED_GIT } from "spell/toolchain/unsignedGit"

/**
 * Spell UI's own config, from the `spell-ui` workspace (spell-ui, a child repo of the top `spell` install, epic
 * `epic-engine` P10), by its package entry (`./vite.config.ts`).
 * - HACK: its specifier in a constant, so `tsc` doesn't follow it:  type-checked here, `ui`'s config meets ITS repo's
 *   view of vite's types beside spell-epic's, and comparing the two runs out of stack ("Excessive stack depth
 *   comparing types 'Plugin<any>'").  spell-ui checks that file itself.
 */
const UI_CONFIG = "spell/ui/vite.config.ts"
const { baseConfig } = (await import(UI_CONFIG)) as { baseConfig: () => UserConfig }

/**
 * vitest config for `spell-epic`, a component pack (`spell-pack`):  four projects, over `tests/`.
 * - `integration` -- the slow node tests that run real processes, one file at a time (`INTEGRATION_TESTS`)
 * - `node` -- everything but the elements and those:  the epic code's tests, `pack.test.ts` among them (`spell-pack check`:
 *   `src/components/__pack/` is current), and `tools/**`, the docs tools' own tests
 * - `browser` -- `components/**` and the docs tools' browser tests (`BROWSER_TOOL_TESTS`):  the `<epic-*>` elements, in a REAL browser (Vitest browser mode + Playwright,
 *   chromium, animations off), as Spell UI's are;  `motion`:  the few that test motion itself, animations on.  `baseConfig()`:  Spell UI's plugins (decorators BEFORE Solid), Solid dedupe,
 *   Lightning CSS;  the test helpers come from the kit (`spell/test-helpers/...`)
 * - NOT here:  the window script's and the extension's tests (`tests/window.test.mjs`, `tests/vscode/`), plain
 *   `node --test` (`yarn test:scripts`)
 * - `prefix` / `root`:  for a config that lists these beside others (`epics:node` / `epics:browser`), `root` set to
 *   this folder, since vitest doesn't nest `projects`.  Own run:  no prefix, `root` is this folder.
 */
/** The tests live in tests/, at the same paths as the code in src/. */
const TESTS = resolve(import.meta.dirname, "tests")

/** Every node test file's scratch epic home (`tests/setup/epicHome.ts`). */
const EPIC_HOME_SETUP = resolve(TESTS, "setup/epicHome.ts")

/** Spell UI's test setup (`spell/ui/test-helpers/setup.ts`), by Node's resolver:  wherever the install put spell-ui. */
const UI_SETUP = fileURLToPath(import.meta.resolve("spell/ui/test-helpers/setup.ts"))

/**
 * Test files that test MOTION itself:  the `motion` project's, with animations on;  every other browser test runs with
 * them off (epic `debut` I77).
 * - A project of their own:  a project's files run side by side in ONE page, and reduced motion is the page's setting.
 */
const MOTION_TESTS = [
  // its details fold by height
  "components/epic-item/EpicItem.test.tsx",
  // an item folds away as Owen's ✓ or x closes it (epic `epic-engine` I306)
  "components/epic-section/ItemFold.test.ts"
]

/**
 * INTEGRATION tests:  the slow, timing-sensitive ones, which run real git and node processes (worktrees, merges, whole
 * `epic` commands, the docs tools' link check);  the `integration` project's, ONE FILE AT A TIME (epic `epic-engine`
 * I313;  Owen, 2026-11-16:  "separate out tests that are timing sensitive into integration tests").
 * - `yarn test` (`node`, `browser`, `motion`) leaves them out:  fast, files side by side, no turn needed for it
 * - `yarn test:integration` runs them, in the `test` turn (`epic turns run test -- yarn test:integration`);
 *   `yarn review` and CI run both
 * - measured 2026-11-16, alone in the turn:  these 16 files took ~135s of the node project's ~224s, file by file
 * - a new test that spawns git, `node` or `epic` and takes seconds goes here, not in `node`
 */
const INTEGRATION_TESTS = [
  "command/WorktreeHook.test.ts",
  "command/RepoInit.test.ts",
  "command/MultiRepo.test.ts",
  "cli/EpicProgram.test.ts",
  "cli/commands.test.ts",
  "command/ProtectedBase.test.ts",
  "command/MainMerge.test.ts",
  "command/OneRepo.test.ts",
  "tools/doc-links.test.js",
  // two runs of the docs index tool (`index.js`), a node process each:  2-4 seconds even on an idle machine
  "tools/index.test.js",
  "command/TurnEnd.test.ts",
  "command/MergeCommits.test.ts",
  "command/Turns.test.ts",
  "command/CheckoutServers.test.ts",
  "command/SharedSync.test.ts",
  "command/LeftoverFolders.test.ts",
  "command/SharedMigration.test.ts",
  "command/PullRequest.test.ts"
]

/**
 * The docs tools' tests that need a REAL browser's layout (`tests/tools/`, named `.browser.test.ts`):  the `browser` project's,
 * not `node`'s.  The first:  where a widened table lands (`widenTable.browser.test.ts`, epic `epic-engine` I367).
 */
const BROWSER_TOOL_TESTS = "tools/**/*.browser.test.{ts,tsx}"

export function epicsProjects({
  prefix = "",
  root
}: { prefix?: string; root?: string } = {}): TestProjectConfiguration[] {
  return [
    {
      ...(root && { root }),
      // the kit's files lowered too:  the docs runtime imports `spell/util/persist`, whose `UndoStack` has decorators
      // (epic `prefs-and-undo`);  Vite's own transform leaves them, and node can't run them
      plugins: [standardDecorators()],
      test: {
        name: `${prefix}node`,
        dir: TESTS,
        environment: "node",
        include: ["**/*.test.{js,ts}"],
        exclude: ["**/node_modules/**", "components/**", "vscode/**", BROWSER_TOOL_TESTS, ...INTEGRATION_TESTS],
        // a scratch epic home, its person "Owen":  what the tools write never names whoever runs the tests
        setupFiles: [EPIC_HOME_SETUP],
        // many of its tests run a child process (git, `tsx`, the docs index a command rebuilds, `index.js`), 1-2s each
        // alone:  side by side in a full run, measured 2026-11-29, StagedDemo's reset 5.0s, EpicLifecycle's rename
        // 3.9s, MigrateCommands' 3.3s, reviewRoutes' 2.6s, past Vitest's 5s once the machine is busy (epic
        // `epic-engine` T181);  a test that takes longer than this alone belongs in `integration`
        testTimeout: 15_000,
        // the throwaway repos' commits are never signed:  no password manager asked
        env: UNSIGNED_GIT
      }
    },
    {
      ...(root && { root }),
      plugins: [standardDecorators()],
      test: {
        name: `${prefix}integration`,
        dir: TESTS,
        environment: "node",
        include: INTEGRATION_TESTS,
        setupFiles: [EPIC_HOME_SETUP],
        env: UNSIGNED_GIT,
        // one file at a time:  they spawn real processes, and side by side they slowed each other past their limits
        fileParallelism: false,
        testTimeout: 30_000
      }
    },
    browserProject({ name: `${prefix}browser`, root, animations: "off" }),
    browserProject({ name: `${prefix}motion`, root, animations: "on" })
  ]
}

/**
 * The elements' tests, in a REAL browser:  `browser`, animations off, or `motion`, the tests of motion itself
 * (`MOTION_TESTS`), animations on (the kit's `browserMode()`).
 * - Spell UI's files the page fetches, not imports (its icon packs' SVGs, beside `BuiltInPacks.ts`), and the
 *   hoisted `node_modules`:  in the top `spell` repo, outside this one, which Vite's default allow list covers (the
 *   workspace root it finds above, the top's `package.json` with its `workspaces`;  epic `epic-engine` P10)
 */
function browserProject({
  name,
  root,
  animations
}: {
  name: string
  root: string | undefined
  animations: "off" | "on"
}): TestProjectConfiguration {
  const base = baseConfig()
  return {
    ...base,
    ...(root && { root }),
    // pre-bundled up front too:  a test helper's `vite-plus/test/browser`, found mid-run on a fresh cache, reloaded the
    // page and failed `motion`'s two files with "Vitest failed to find the current suite" (epic `language` I199)
    optimizeDeps: { ...base.optimizeDeps, include: [...(base.optimizeDeps?.include ?? []), "vite-plus/test/browser"] },
    test: {
      name,
      dir: TESTS,
      include: animations === "off" ? ["components/**/*.test.{ts,tsx}", BROWSER_TOOL_TESTS] : MOTION_TESTS,
      exclude: animations === "off" ? ["**/node_modules/**", ...MOTION_TESTS] : [],
      // Spell UI's core first, as a page has it:  its settings for `spell/element` (spell-ui's
      // `test/setup.ts`)
      setupFiles: [UI_SETUP],
      testTimeout: 10_000,
      browser: browserMode(playwright, { animations })
    }
  }
}

export default defineConfig({
  test: {
    projects: epicsProjects()
  }
})
