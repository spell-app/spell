import { spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { describe, expect, it, vi } from "vite-plus/test"

import { PACKAGE, docLinksRun } from "spell/epic/tools/pages.js"

// The rules themselves (what links, which target, what `--check` finds) are tested where they live:
// `tests/assembler/src/Linker.test.ts`.  These run the command line, under `tsx` as the tools do (`docLinksRun()`).

/** Run `src/tools/doc-links.js args` from spell-epic's root (`PACKAGE`), as the tools do. */
function cli(...args) {
  const { command, args: commandArgs, env } = docLinksRun(args)
  return spawnSync(command, commandArgs, { cwd: PACKAGE, encoding: "utf8", env })
}

/** A page with `body`, written to a fresh temp folder:  its path. */
function tempPage(body) {
  const file = join(mkdtempSync(join(tmpdir(), "doc-links-")), "page.html")
  writeFileSync(file, `<!doctype html><html><head><title>t</title></head><body>${body}</body></html>\n`)
  return file
}

// each test drives git and the doc-links command in real child processes:  up to 3s alone, several times that under a full run's
// load (both browser projects and every node file side by side), well over vitest's 5s default (epic `epic-engine` T84)
vi.setConfig({ testTimeout: 30_000 })

describe("command line", () => {
  it("--check prints a line per page and its problems, and exits 1 on any", () => {
    const good = tempPage('<a href="https://x.dev" target="x">x</a>')
    const bad = tempPage('<a href="https://x.dev">x</a>')
    const run = cli("--check", good, bad)
    expect(run.status).toBe(1)
    expect(run.stdout).toBe(
      "page.html:  1 destinations, 0 problems\npage.html:  0 destinations, 1 problems\n    no target:  https://x.dev\n"
    )
    expect(cli("--check", good).status).toBe(0)
  })

  it("links a page in place and says what it did", () => {
    const page = tempPage('<a href="https://x.dev">x</a> <code>zz/x.ts</code> <code>a, b/c.ts</code>')
    const run = cli(page)
    expect(run.status).toBe(0)
    expect(run.stdout).toBe("page.html:  linked 0 code spans, 2 unresolved path-like\n    a, b/c.ts\n    zz/x.ts\n")
    expect(readFileSync(page, "utf8")).toContain('<a href="https://x.dev" target="ext-x-dev">x</a>')
  })

  it("--root checks links inside another checkout (a copy of the pages, say)", () => {
    const page = tempPage('<a href="x.txt" target="src-x-txt">x</a>')
    const root = join(page, "..")
    writeFileSync(join(root, "x.txt"), "x\n")
    expect(cli("--check", page).stdout).toContain("outside repo:  x.txt")
    const run = cli("--check", "--root", root, page)
    expect(run.stdout).toBe("page.html:  1 destinations, 0 problems\n")
    expect(run.status).toBe(0)
  })

  it("links from the kit's root when run in the `epic/` folder, as AGENTS.md says (epic `repo-split` I46)", () => {
    // Without EPIC_CHECKOUT, ROOT is the `epic/` folder:  its pages' root paths (`/epic/src/...`) must still resolve
    // - a page with no links into the epic repo, which CI has none of
    const env = { ...process.env }
    delete env.EPIC_CHECKOUT
    const run = spawnSync(
      process.execPath,
      ["--import", "spell/toolchain/tsx", "src/tools/doc-links.js", "--check", "guides/background-agents.html"],
      { cwd: PACKAGE, encoding: "utf8", env: { ...env, TSX_TSCONFIG_PATH: join(PACKAGE, "tsconfig.json") } }
    )
    expect(run.stdout).toMatch(/^background-agents\.html: {2}\d+ destinations, 0 problems\n$/)
    expect(run.status).toBe(0)
  })

  it("knows the epic plugin's guides at their address, /guides/ (epic `epic-engine` I402)", () => {
    const {
      command,
      args,
      env: base
    } = docLinksRun([
      "--check",
      "guides/airplane.html",
      "guides/background-agents.html",
      "guides/plan-docs/plan-docs.html"
    ])
    // the real ones, which the tests' setup turns off;  and the kit's root, as from `epic/`
    const env = { ...process.env, ...base }
    delete env.SPELL_EPIC_PLUGIN_GUIDES
    delete env.EPIC_CHECKOUT
    const run = spawnSync(command, args, { cwd: PACKAGE, encoding: "utf8", env })
    expect(run.stdout).not.toContain("missing:")
    expect(run.status, run.stdout).toBe(0)
  })

  it("prints usage and exits 1 with no pages", () => {
    const run = cli("--check")
    expect(run.status).toBe(1)
    expect(run.stderr).toContain("usage")
  })
})
