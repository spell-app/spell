/**
 * ### `ClipCheck`
 * The cut-off check (`Clips`) over many pages:  one headless Chromium, the pages checked in up to `parallel` tabs at
 * once, each result printed in page order as its turn comes, then a total.
 * - `epic pages clips` runs it on the URLs it's given (`check-clips.js`);  a project's own page check runs it on its
 *   page list, with its own `load()` (a page whose record opens from a row, a signal of its own)
 * - a page is opened in a tab of its own (`BrowserPage.newPage()`) and waited for:  by default its packs' tags
 *   defined (`BrowserPage.settle()`), then drawn by signal (`waitDrawn()`)
 * - a page or browser that closes under it is opened again and that page tried once more, not a crash;  a page past
 *   `timeout` seconds is a "timed out" result
 * - NEVER a person's own Chrome:  headless only
 */
import { join } from "node:path"

import { BrowserPage, PACK_TAGS } from "spell/element-tools/BrowserPage"

import { Clips } from "./Clips.js"

export class ClipCheck {
  /**
   * Check each of `pages` (`{ name, url }`, anything else kept for `load()`), printing as it goes:  resolves to the
   * number of cuts found.
   * - `states`:  focus and hover each control too (`Clips.scanPage()`);  default true
   * - `width`, `height`:  the window (1440 x 900);  `dark`:  the dark colour scheme
   * - `parallel`:  tabs at once (4);  `timeout`:  seconds a page may take, all told (240)
   * - `settle`, `budget`:  `waitDrawn()`'s, for the default `load()`
   * - `load(page, spec)`:  open `spec` in `page` and wait for it;  resolves to `{ stuck, cuts }`:  `stuck` when its
   *   reads were still going at the wait's end (said beside its result), `cuts` any finding of its own (a row that
   *   wouldn't open), listed with the cuts
   * - `frames(page)`:  where to look (`Clips.frames()`)
   * - `shots`:  a folder for a screenshot of each page, as checked
   * - `log`:  where lines go (`console.log`)
   */
  static async run(pages, options = {}) {
    const {
      states = true,
      width = 1440,
      height = 900,
      dark = false,
      parallel = 4,
      timeout = 240,
      settle = 1000,
      budget = 60,
      load = (page, spec) => ClipCheck.load(page, spec, { settle, budget }),
      frames = Clips.frames,
      shots,
      log = console.log
    } = options
    const started = Date.now()
    let browser = null
    let launching = null
    // one browser for the whole run, opened again only when it has closed under a page
    const launch = () => {
      if (browser?.isConnected()) return browser
      launching ??= (async () => {
        await browser?.close().catch(() => {})
        browser = await BrowserPage.launch()
        return browser
      })().finally(() => {
        launching = null
      })
      return launching
    }

    /** One page, in a tab of its own:  once more in a fresh tab if it closed under the check. */
    const runPage = async (spec) => {
      const pageStarted = Date.now()
      let cuts
      let stuck = false
      for (let attempt = 1; ; attempt++) {
        let page = null
        try {
          page = await BrowserPage.newPage(await launch(), {
            viewport: { width: +width, height: +height },
            colorScheme: dark ? "dark" : "light"
          })
          const check = async () => {
            const loaded = (await load(page, spec)) ?? {}
            stuck = !!loaded.stuck
            if (shots) await page.screenshot({ path: join(shots, spec.name.replace(/\W+/g, "-") + ".png") })
            const found = await Clips.scanPage(page, { states, frames: frames(page) })
            return [...(loaded.cuts ?? []), ...found]
          }
          cuts = await withTimeout(check(), +timeout * 1000, "(--timeout)")
          break
        } catch (error) {
          if (attempt === 1 && Clips.closed(error)) continue
          cuts = [{ state: "check", path: `(couldn't check it:  ${error.message.split("\n")[0]})`, by: "", cut: {} }]
          break
        } finally {
          await page?.close().catch(() => {})
        }
      }
      return { spec, cuts, stuck, seconds: Math.round((Date.now() - pageStarted) / 1000) }
    }

    await launch()
    const results = new Array(pages.length)
    let next = 0
    let printed = 0
    let total = 0
    const print = () => {
      for (; printed < pages.length && results[printed]; printed++) {
        const { spec, cuts, stuck, seconds } = results[printed]
        total += cuts.length
        log(
          `${cuts.length ? "✗" : "✓"} ${spec.name}${cuts.length ? `:  ${cuts.length} cut` : ""}  (${seconds}s${stuck ? ", reads still going at the wait's end, checked as drawn" : ""})`
        )
        for (const cut of cuts) {
          log(`    ${cut.state}:  ${cut.path}`)
          if (cut.by) log(`      cut ${Clips.format(cut)} by ${cut.by}`)
        }
      }
    }
    await Promise.all(
      Array.from({ length: Math.max(1, Math.min(+parallel, pages.length)) }, async () => {
        while (next < pages.length) {
          const index = next++
          results[index] = await runPage(pages[index])
          print()
        }
      })
    )
    await browser?.close().catch(() => {})
    const seconds = Math.round((Date.now() - started) / 1000)
    log(
      total
        ? `\n${total} clipped across ${pages.length} pages in ${seconds}s`
        : `\nnothing clipped across ${pages.length} pages in ${seconds}s`
    )
    return total
  }

  /**
   * The default `load()`:  `spec.url` opened, its packs' tags defined (`BrowserPage.settle()`), then drawn
   * (`waitDrawn()`);  `{ stuck }` when its reads were still going at the end.
   */
  static async load(page, spec, { settle = 1000, budget = 60 } = {}) {
    await page.goto(spec.url, { waitUntil: "load", timeout: 120_000 })
    await BrowserPage.settle(page, { tags: PACK_TAGS, quiet: 0 })
    return { stuck: !(await ClipCheck.waitDrawn(page, { settle, budget })) }
  }

  /**
   * Waits for a page to be drawn, by signal:  the editor's loading screen gone, then (polled every 250ms) no skeleton
   * or busy box in view and the element count held for `settle` ms.  A page whose reads never finish ends at `budget`
   * seconds and is checked as it stands, rather than waited on for minutes:  false then.
   * - a view's element is `display: contents`, never visible itself, so a skeleton view is shown when anything it
   *   draws is;  in view only:  a table's end row, bars below the fold while more can come, isn't waited for
   */
  static async waitDrawn(page, { settle = 1000, budget = 60 } = {}) {
    const deadline = Date.now() + budget * 1000
    const left = () => Math.max(1000, deadline - Date.now())
    await page
      .waitForFunction(() => document.body && !document.body.innerText.includes("Checking your code"), null, {
        timeout: left()
      })
      .catch(() => {})
    let last = -1
    let steady = 0
    while (Date.now() < deadline) {
      const state = await page.evaluate(() => {
        let count = 0
        let busy = false
        const inView = (el) => {
          const box = el.getBoundingClientRect()
          return box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth
        }
        const shown = (el) => {
          if (el.checkVisibility()) return inView(el)
          if (getComputedStyle(el).display !== "contents") return false
          return [...el.children, ...(el.shadowRoot?.children ?? [])].some(shown)
        }
        const walk = (root) => {
          for (const el of root.querySelectorAll("*")) {
            count++
            if (!busy && (el.localName.includes("skeleton") || el.getAttribute("aria-busy") === "true") && shown(el))
              busy = true
            if (el.shadowRoot) walk(el.shadowRoot)
          }
        }
        walk(document)
        return { count, busy }
      })
      steady = !state.busy && state.count === last ? steady + 1 : 0
      last = state.count
      if (steady >= Math.ceil(settle / 250)) return true
      await page.waitForTimeout(250)
    }
    return false
  }
}

/** `promise`, or a "timed out" error after `ms`. */
function withTimeout(promise, ms, what) {
  let timer
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`timed out after ${Math.round(ms / 1000)}s ${what}`)), ms)
    })
  ]).finally(() => clearTimeout(timer))
}
