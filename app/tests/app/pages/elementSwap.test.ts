import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { chromium, type Browser } from "playwright"
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test"

import { EDITOR, KIT, SERVING } from "./runningEditor"

/**
 * Preview's page (`/preview/`, was the run page) swaps a rebuilt element in place:  a project's own element (its component pack) changed on disk is
 * rebuilt by the page server, and the page running it takes the new code with no reload (`PackHotSwap`, on Preview's
 * page since a project's own elements became its component pack).
 * - On `@spell/test/element-swap`, whose app draws one `<swap-badge>`, the one family of its `swap` pack.
 * - `?packs=built`:  the built pack's script, rebuilt by the page server's watch (`spell compile --pack`), as every page
 *   but Spell's own dev server loads it;  without it, the dev server's Vite takes the change instead.
 * - The badge's source is put back as the test ends, however it ends.
 * - Needs this checkout's editor running:  `spell server start all`.
 *   Skips itself when it isn't, as in CI, where nothing serves the editor.
 */

/** The project it runs. */
const PROJECT = "@spell/test/element-swap"

/** The badge's source, which the test changes. */
const BADGE_SOURCE = path.join(KIT, "app/spaces", PROJECT, "components/swap-badge/SwapBadge.tsx")

/** What the badge draws first, and after its change. */
const BEFORE = "version 1"
const AFTER = "version 2"

describe.skipIf(!SERVING)("Preview's page swaps a rebuilt element", { timeout: 180_000 }, () => {
  let browser: Browser
  const source = readFileSync(BADGE_SOURCE, "utf8")

  beforeAll(async () => {
    browser = await chromium.launch()
  })
  afterAll(async () => {
    writeFileSync(BADGE_SOURCE, source)
    await browser?.close()
  })

  test("the same element, drawn the new way, the page not reloaded", async () => {
    expect(source).toContain(`"${BEFORE}"`)
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    const problems: string[] = []
    page.on("pageerror", (error) => problems.push(error.message))
    await page.goto(`${EDITOR}preview/${PROJECT}?packs=built`, { timeout: 60_000 })
    const version = () =>
      page.evaluate(() => document.querySelector("swap-badge")?.shadowRoot?.querySelector(".version")?.textContent)
    await page.waitForFunction(
      () => !!document.querySelector("swap-badge")?.shadowRoot?.querySelector(".version"),
      undefined,
      { timeout: 60_000 }
    )
    expect(await version()).toBe(BEFORE)
    // marked:  a reload, or a new element, loses the marks
    await page.evaluate(() => {
      Object.assign(window, { notReloaded: true })
      Object.assign(document.querySelector("swap-badge")!, { marked: true })
    })

    try {
      writeFileSync(BADGE_SOURCE, source.replace(`"${BEFORE}"`, `"${AFTER}"`))
      await page.waitForFunction(
        (after) => document.querySelector("swap-badge")?.shadowRoot?.querySelector(".version")?.textContent === after,
        AFTER,
        { timeout: 60_000, polling: 200 }
      )
    } finally {
      writeFileSync(BADGE_SOURCE, source)
    }
    expect(await version()).toBe(AFTER)
    expect(await page.evaluate(() => (document.querySelector("swap-badge") as { marked?: boolean }).marked)).toBe(true)
    expect(await page.evaluate(() => (window as { notReloaded?: boolean }).notReloaded)).toBe(true)
    expect(problems).toEqual([])
    await page.close()
  })
})
