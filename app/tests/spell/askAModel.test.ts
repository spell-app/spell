/**
 * The examples Ask a Model and Pregunta al modelo, in a real browser:  a model's reply, as it comes (epic `solid-2-final`
 * P35, Q43).
 * - Each compiled as it ships, run on the page's real `<spell-viewer>` in headless Chromium.
 * - Its model is the places' fake (`ModelServer`), in Anthropic's shape:  the page's question, read through the page
 *   server's address for it, is passed there by the test (`page.route()`), never to Anthropic.
 * - Nothing's asked as the question is typed;  leaving the field or pressing Enter asks, once.
 * - Skips itself when `yarn build:element` hasn't run.
 */
import { existsSync } from "fs"
import { resolve } from "path"

import { chromium, type Browser, type Page } from "playwright"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test"

import { SRV } from "spell/server"
import { ModelServer } from "spell/server/test/modelServer"
import { compiledFixture } from "spell/app/spaces/test"

/** `yarn build:element`'s output. */
const ELEMENT_DIR = resolve(__dirname, "../../app/dist-element")

/** How long a page may take to show something. */
const WAITING = { timeout: 10_000 }

/** Each example, and the words its page shows. */
const EXAMPLES = [
  { name: "@spell/examples/AskAModel", lang: "en", question: "ui-input input", thinking: "Thinking…" },
  { name: "@spell/examples/PreguntaAlModelo", lang: "es", question: "es-entrada input", thinking: "Pensando…" }
]

describe.skipIf(!existsSync(resolve(ELEMENT_DIR, "spell-runtime.js")))("a model's reply, in a browser", () => {
  const programs = new Map<string, string>()
  let browser: Browser
  let url: string
  let server: { close: () => void }
  let model: ModelServer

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

  beforeEach(async () => {
    model = await new ModelServer().start()
  })

  afterEach(async () => {
    await model.close()
  })

  /** A page running `name`, its model's questions passed to the fake;  its errors are the test's. */
  async function opened(name: string, lang: string): Promise<{ page: Page; problems: string[] }> {
    const folder = `/${name.replace(/\W/g, "")}`
    programs.set(`${folder}/app/main.spell.js`, compiledFixture(name))
    programs.set(
      `${folder}/index.html`,
      `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><script type="module" src="/element/spell-viewer.js"></script></head><body><spell-viewer src="app/main.spell.js"></spell-viewer></body></html>`
    )
    const page = await browser.newPage()
    const problems: string[] = []
    page.on("pageerror", (error) => problems.push(error.message))
    // the page server's address for the model:  passed on to the fake, as the page server passes it to Anthropic
    await page.route("**/api/places/projects/**", async (route) => {
      const response = await route.fetch({ url: `${model.url}/anthropic` })
      await route.fulfill({ response })
    })
    await page.goto(new URL(`${folder}/index.html`, url).href)
    return { page, problems }
  }

  for (const { name, lang, question, thinking } of EXAMPLES) {
    test(`${name}:  asked once the question's field is left, its reply shown as it comes`, async () => {
      const { page, problems } = await opened(name, lang)
      const field = page.locator(question).first()
      await field.waitFor(WAITING)
      await field.fill("What's the capital of France?")
      await page.waitForTimeout(300)
      // typed, not yet left:  nothing asked
      expect(model.asks).toHaveLength(0)

      await field.press("Enter")
      await page.getByText(thinking).waitFor(WAITING)
      await model.answering()
      expect(model.asks).toHaveLength(1)
      expect(model.asks[0]!.body).toMatchObject({
        model: "claude-sonnet-5-5",
        max_tokens: 2000,
        stream: true,
        messages: [{ role: "user", content: "What's the capital of France?" }]
      })
      expect(model.asks[0]!.headers["anthropic-version"]).toBe("2023-06-01")
      model.say("The capital of France")
      model.say(" is Paris.")
      model.finish()
      await page.getByText("The capital of France is Paris.").waitFor(WAITING)
      await page.getByText(thinking).waitFor({ state: "detached", ...WAITING })
      expect(problems).toEqual([])
      await page.close()
    })
  }
})
