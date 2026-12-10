import { spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

import { chromium } from "playwright"
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test"

// Import directly:  the barrel leaves the site writer out, as only its command loads it
import { SiteWriter } from "spell/app/cli/SiteWriter"

/** Where the written site says it will be. */
const ORIGIN = "https://heads.example.com"

/**
 * How long the real `spell site write` may take, ms:  it compiles and writes every page of the site, a process of its own.
 * - The hook that runs it waits as long:  a hook takes Vitest's 10s, not the describe's `timeout`, which only tests take.
 */
const WRITE_MS = 240_000

/** The kit's `spell`. */
const SPELL = resolve(createRequire(import.meta.url).resolve("spell/package.json"), "../bin/spell.mjs")

/** `<spell-viewer>`'s last build, which `--no-build` takes. */
const VIEWER_BUILD = resolve(import.meta.dirname, "../../app/dist-element/spell-viewer.js")

/**
 * `spell site write`, end to end, on a frozen test site, `@spell/test/page-heads` (epic `solid-2-final` P36, Q37):
 * each page written out with the head its Spell words say, and the site, running, putting them on the browser's tab.
 * - The real command, as its own process, `--no-build`:  it takes `<spell-viewer>`'s last build.
 *   With none (CI), the test skips itself.
 * - Then served as a host would (`SiteWriter.serve()`), and opened in headless Chromium.
 */
describe.runIf(existsSync(VIEWER_BUILD))("spell site write", { timeout: 300_000 }, () => {
  let folder: string

  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "spell-page-heads-"))
    const args = ["site", "write", "@spell/test/page-heads", "--out", folder, "--origin", ORIGIN, "--no-build"]
    const { status, stdout, stderr } = spawnSync(process.execPath, [SPELL, ...args, "--no-pictures"], {
      encoding: "utf8",
      timeout: WRITE_MS
    })
    if (status !== 0) throw new Error(`spell site write failed:\n${stdout}\n${stderr}`)
  }, WRITE_MS)

  afterAll(() => rmSync(folder, { recursive: true, force: true }))

  test("each page's head says what its Spell words say:  the page's own, over the site's", () => {
    const home = headOf(readFileSync(join(folder, "index.html"), "utf8"))
    expect(home).toContain("<title data-spell-head>Welcome · Head Site</title>")
    expect(home).toContain('name="description" content="Two pages, each saying what its head shows"')
    expect(home).toContain(`property="og:image" content="${ORIGIN}/spaces/@spell/test/page-heads/pictures/site.png"`)
    // no title of its own:  its name in the navigation, then the site's
    const about = headOf(readFileSync(join(folder, "about", "index.html"), "utf8"))
    expect(about).toContain("<title data-spell-head>About · Head Site</title>")
    expect(about).toContain('name="description" content="Who made it, and why"')
  })

  test("the site, running, puts its page's title on the browser's tab", async () => {
    const { url, server } = await new SiteWriter({ folder, projectId: "@spell/test/page-heads" }).serve({ port: 0 })
    const browser = await chromium.launch()
    try {
      const page = await browser.newPage()
      await page.goto(`${url}about`)
      await page.waitForFunction(() => document.title === "About · Head Site")
      // to the home page, by the site's own navigation:  the tab follows
      await page.getByRole("link", { name: "Home" }).first().click()
      await page.waitForFunction(() => document.title === "Welcome · Head Site")
    } finally {
      await browser.close()
      server.server.close()
    }
  })
})

////////////////
// ## Helpers
////////////////

/** A written page's `<head>`. */
function headOf(html: string): string {
  return html.slice(0, html.indexOf("</head>"))
}
