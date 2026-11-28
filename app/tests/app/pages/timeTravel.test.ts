import { chromium, type Browser, type BrowserContext, type Page } from "playwright"
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test"

import { CodeEditor, EDITOR, SERVING } from "./runningEditor"

/**
 * Time travel (epic `solid-2-final` P37), on Solitaire in the running editor:
 * the debugger's back, forward and slider scrub the game along what it did since debugging began.
 * - Every click is a real mouse's;  the slider's moves are its keys.
 * - NOTHING reaches the disk:  every save is answered here, so the built-in examples can't change.
 * - Needs this checkout's editor running:  `spell server start all`.
 *   Skips itself when it isn't, as in CI, where nothing serves the editor.
 * - Headless Playwright, never a real browser window.
 */

/** `SHOTS=<folder>` keeps a picture of the scrubbed game. */
const SHOTS = process.env.SHOTS

/** What a compile and redraw takes, at most. */
const SETTLE_MS = 4000

/** The page's debug globals, what's used of them. */
type DebugGlobals = {
  debugging: {
    isOn: boolean
    history?: { position: number; timeline: unknown[] }
    /** The debugging build it runs:  private, read here only to know it was made. */
    build?: { code: string }
    start(): void
    stop(): void
  }
}

describe.skipIf(!SERVING)("time travel in the debugger", { timeout: 240_000 }, () => {
  let browser: Browser
  let context: BrowserContext
  let page: Page
  const errors: string[] = []
  const consoleLines: string[] = []

  /** How many cards each pile shows. */
  const piles = () =>
    page.evaluate(() => ({
      stock: document.querySelectorAll(".AppPaneBody solitaire-stock-pile solitaire-card").length,
      discard: document.querySelectorAll(".AppPaneBody solitaire-discard-pile solitaire-card").length
    }))

  /** Where it is on the history:  `[position, steps]`. */
  const where = () =>
    page.evaluate(() => {
      const { history } = (window as unknown as DebugGlobals).debugging
      return history ? [history.position, history.timeline.length] : undefined
    })

  /** What the time travel row says. */
  const says = () => page.locator(".DebuggerTimeTravelSays").innerText()

  /** Turn the stock's next card over, as a person clicks it, and wait for the move to settle. */
  const turnOver = async () => {
    const before = await piles()
    await page.locator(".AppPaneBody solitaire-stock-pile solitaire-card").last().click({ force: true })
    await page.waitForFunction(
      (count) => document.querySelectorAll(".AppPaneBody solitaire-discard-pile solitaire-card").length > count,
      before.discard,
      { timeout: 10_000 }
    )
    await page.waitForTimeout(800)
  }

  beforeAll(async () => {
    browser = await chromium.launch()
    context = await browser.newContext({ viewport: { width: 1920, height: 1000 } })
    await context.route(/\/api\/projects\/file\/|\.(spell)(\?.*)?$/, (route) =>
      route.request().method() === "GET"
        ? route.continue()
        : route.fulfill({ status: 200, contentType: "application/json", body: "{}" })
    )
    page = await context.newPage()
    page.on("pageerror", (error) => errors.push(error.message))
    page.on("console", (message) => {
      if (message.type() === "warning" || message.type() === "error") consoleLines.push(message.text())
    })
    await page.goto(`${EDITOR}edit/@spell/examples/Solitaire`, { timeout: 60_000 })
    await new CodeEditor(page).shown()
    await page.waitForSelector(".AppPaneBody solitaire-card", { timeout: 60_000 })
    await page.waitForTimeout(SETTLE_MS)
    await page.evaluate(() => (window as unknown as DebugGlobals).debugging.start())
    await page.waitForFunction(() => (window as unknown as DebugGlobals).debugging.isOn)
    await page.waitForTimeout(SETTLE_MS)
  }, 120_000)

  afterAll(async () => {
    await page?.evaluate(() => (window as unknown as DebugGlobals).debugging.stop()).catch(() => undefined)
    await browser?.close()
  })

  test("with nothing done yet, there's nothing to travel:  no row under the bar", async () => {
    expect(await page.locator(".Debugger").count()).toBe(1)
    // the debugging build was written, on the page's own parse:  the worker compiles the shipped one
    expect(await page.evaluate(() => !!(window as unknown as DebugGlobals).debugging.build?.code)).toBe(true)
    expect(await where()).toEqual([0, 0])
    expect(await page.locator(".DebuggerTimeTravel").count()).toBe(0)
  })

  test("three moves:  the row shows, at the newest of three steps", async () => {
    for (let move = 0; move < 3; move++) await turnOver()
    expect(await where()).toEqual([3, 3])
    expect(await page.locator(".DebuggerTimeTravel").count()).toBe(1)
    expect(await says()).toMatch(/^Step 3 of 3:/)
  })

  test("Back twice puts two cards back on the stock;  Forward brings one back to the discard pile", async () => {
    const newest = await piles()
    const back = page.locator(".DebuggerTimeTravel ui-button[icon='step backward']")
    await back.click()
    await back.click()
    await page.waitForTimeout(500)
    expect(await piles()).toEqual({ stock: newest.stock + 2, discard: newest.discard - 2 })
    expect(await where()).toEqual([1, 3])
    expect(await says()).toMatch(/^Step 1 of 3:/)

    await page.locator(".DebuggerTimeTravel ui-button[icon='step forward']").click()
    await page.waitForTimeout(500)
    expect(await piles()).toEqual({ stock: newest.stock + 1, discard: newest.discard - 1 })
    expect(await where()).toEqual([2, 3])
  })

  test("the slider goes to the start and back to the newest:  every card where it was", async () => {
    await page.locator(".DebuggerTimeTravel ui-button[icon='step forward']").click()
    await page.waitForTimeout(500)
    const newest = await piles()
    const thumb = page.locator(".DebuggerTimeTravel ui-slider [role='slider']").first()
    await thumb.focus()
    await page.keyboard.press("Home")
    await page.waitForTimeout(500)
    expect(await where()).toEqual([0, 3])
    expect(await piles()).toEqual({ stock: newest.stock + 3, discard: newest.discard - 3 })
    expect(await says()).toMatch(/^Start/)
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/time-travel-start.png` })

    await page.keyboard.press("End")
    await page.waitForTimeout(500)
    expect(await where()).toEqual([3, 3])
    expect(await piles()).toEqual(newest)
  })

  test("a move made partway back drops the steps after it", async () => {
    await page.locator(".DebuggerTimeTravel ui-button[icon='step backward']").click()
    await page.waitForTimeout(500)
    await turnOver()
    expect(await where()).toEqual([3, 3])
    expect(errors).toEqual([])
    expect(consoleLines.filter((line) => /solid|reactiv|debug/i.test(line))).toEqual([])
  })
})
