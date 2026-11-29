/**
 * The examples Book Search and Busca libros, in a real browser:  `if the matches are still arriving` (epic `solid-2-final`
 * P35, Q40).
 * - Each compiled as it ships, run on the page's real `<spell-viewer>` in headless Chromium, its Open Library answered
 *   by the test (`page.route()`), never the network.
 * - A first search shows the loader, never the mark;  a new one keeps the old books, the mark beside them, until the
 *   slow answer lands;  then the mark goes.
 * - Skips itself when `yarn build:element` hasn't run.
 */
import { existsSync } from "fs"
import { resolve } from "path"

import { chromium, type Browser, type Page } from "playwright"
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test"

import { SRV } from "spell/server"
import { compiledFixture } from "spell/app/spaces/test"

/** `yarn build:element`'s output. */
const ELEMENT_DIR = resolve(__dirname, "../../app/dist-element")

/** How long a page may take to show something. */
const WAITING = { timeout: 10_000 }

/** Open Library's answer to a search for `words`:  one book, called that. */
function answerFor(words: string) {
  return {
    numFound: 1,
    docs: [{ key: `/works/${words}`, title: words, author_name: ["Frank Herbert"], first_publish_year: 1965 }]
  }
}

/** Each example, and the words its page shows. */
const EXAMPLES = [
  { name: "@spell/examples/BookSearch", lang: "en", search: "ui-input input" },
  { name: "@spell/examples/BuscaLibros", lang: "es", search: "es-entrada input" }
]

describe.skipIf(!existsSync(resolve(ELEMENT_DIR, "spell-runtime.js")))("still arriving, in a browser", () => {
  const programs = new Map<string, string>()
  let browser: Browser
  let url: string
  let server: { close: () => void }

  beforeAll(async () => {
    const element = SRV.folderRoute("/element/", ELEMENT_DIR)
    const served = await SRV.serveRoutes((path: string) => {
      const text = programs.get(path)
      if (text !== undefined)
        return { text, type: path.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }
      return element(path)
    })
    ;({ url, server } = served)
    browser = await chromium.launch()
  }, 60_000)

  afterAll(async () => {
    await browser?.close()
    server?.close()
  })

  /** A page running `name`, its Open Library answering after `delay()` ms;  its errors are the test's. */
  async function opened(name: string, lang: string, delay: () => number): Promise<{ page: Page; problems: string[] }> {
    const folder = `/${name.replace(/\W/g, "")}`
    programs.set(`${folder}/app/main.spell.js`, compiledFixture(name))
    programs.set(
      `${folder}/index.html`,
      `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><script type="module" src="/element/spell-viewer.js"></script></head><body><spell-viewer src="app/main.spell.js"></spell-viewer></body></html>`
    )
    const page = await browser.newPage()
    const problems: string[] = []
    page.on("pageerror", (error) => problems.push(error.message))
    await page.route("https://openlibrary.org/**", async (route) => {
      const words = new URL(route.request().url()).searchParams.get("q") ?? ""
      await new Promise((done) => setTimeout(done, delay()))
      await route.fulfill({ json: answerFor(words) })
    })
    // no pictures:  the covers server is never asked
    await page.route("https://covers.openlibrary.org/**", (route) => route.abort())
    await page.goto(new URL(`${folder}/index.html`, url).href)
    return { page, problems }
  }

  for (const { name, lang, search } of EXAMPLES) {
    test(`${name}:  a new search keeps the old books, marked as still arriving, until the new ones come`, async () => {
      let wait = 0
      const { page, problems } = await opened(name, lang, () => wait)
      const arriving = page.locator(".arriving")
      const titles = () => page.locator(".book").allTextContents()
      await expect.poll(titles, WAITING).toEqual([expect.stringContaining("dune")])
      // a first load is never still arriving
      expect(await arriving.count()).toBe(0)

      wait = 1_500
      await page.locator(search).first().fill("emma")
      await arriving.waitFor(WAITING)
      expect(await titles()).toEqual([expect.stringContaining("dune")])
      await arriving.waitFor({ state: "detached", ...WAITING })
      expect(await titles()).toEqual([expect.stringContaining("emma")])
      expect(problems).toEqual([])
      await page.close()
    })
  }
})
