/**
 * The examples Live Values and Valores vivos, in a real browser:  the browser's live values (epic `solid-2-final` P35,
 * Q41).
 * - Each compiled as it ships, run on the page's real `<spell-viewer>` in headless Chromium.
 * - The window resized, the mouse moved, dark mode turned on, the network dropped and the clock moved on:
 *   each line follows by itself, with no timer or listener of the program's own.
 * - Round 2 (Q42):  the window scrolled, and the camera shown in its window, from Chromium's made-up camera.
 * - Skips itself when `yarn build:element` hasn't run;  each example's compile is checked either way.
 */
import { existsSync } from "fs"
import { resolve } from "path"

import { chromium, type Browser } from "playwright"
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test"

import { SRV } from "spell/server"
import { compiledFixture } from "spell/app/spaces/test"

/** `yarn build:element`'s output. */
const ELEMENT_DIR = resolve(__dirname, "../../app/dist-element")

/** How long a page may take to show something. */
const WAITING = { timeout: 10_000 }

/** Each example, and what its lines say in its language. */
const EXAMPLES = [
  {
    name: "@spell/examples/LiveValues",
    lang: "en",
    dark: "dark mode",
    offline: "offline",
    camera: "Look Through the Camera"
  },
  {
    name: "@spell/examples/ValoresVivos",
    lang: "es",
    dark: "modo oscuro",
    offline: "no tiene conexión",
    camera: "Mirar por la cámara"
  }
] as const

describe("the live values examples compile", () => {
  for (const { name } of EXAMPLES) {
    test(name, () => {
      const code = compiledFixture(name)
      expect(code).not.toContain("PARSE ERROR")
      expect(code).toContain("core.screen.width")
      expect(code).toContain("core.screen.darkMode")
      expect(code).toContain("core.input.mouseX")
      expect(code).toContain("core.device.offline")
      expect(code).toContain("core.screen.scrollY")
      expect(code).toContain("core.camera.show()")
      expect(code).toContain("yield core.recordFromMicrophone(3)")
    })
  }
})

describe.skipIf(!existsSync(resolve(ELEMENT_DIR, "spell-runtime.js")))("live values, in a browser", () => {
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
    // a made-up camera and microphone, allowed without asking:  `show the camera`
    browser = await chromium.launch({
      args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"]
    })
  }, 60_000)

  afterAll(async () => {
    await browser?.close()
    server?.close()
  })

  for (const { name, lang, dark, offline, camera } of EXAMPLES) {
    test(`${name}:  each line follows the browser by itself`, async () => {
      const folder = `/${name.replace(/\W/g, "")}`
      programs.set(`${folder}/app/main.spell.js`, compiledFixture(name))
      programs.set(
        `${folder}/index.html`,
        `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><script type="module" src="/element/spell-viewer.js"></script></head><body style="margin:0;min-height:3000px"><spell-viewer src="app/main.spell.js"></spell-viewer></body></html>`
      )
      const context = await browser.newContext({ viewport: { width: 1000, height: 700 }, colorScheme: "light" })
      const page = await context.newPage()
      await page.clock.install()
      const problems: string[] = []
      page.on("pageerror", (error) => problems.push(error.message))
      await page.goto(new URL(`${folder}/index.html`, url).href)
      const line = (kind: string) => page.locator(`.${kind}`).first()

      await expect.poll(() => line("window").textContent(), WAITING).toContain("1000")
      await page.setViewportSize({ width: 500, height: 600 })
      await expect.poll(() => line("window").textContent(), WAITING).toContain("500")

      await page.emulateMedia({ colorScheme: "dark" })
      await expect.poll(() => line("mode").textContent(), WAITING).toContain(dark)

      await page.mouse.move(120, 80)
      await expect.poll(() => line("mouse").textContent(), WAITING).toMatch(/\d+, \d+/)
      const mouseAt = await line("mouse").textContent()
      await page.mouse.move(220, 180)
      await expect.poll(() => line("mouse").textContent(), WAITING).not.toBe(mouseAt)

      const clockAt = await line("clock").textContent()
      await page.clock.runFor(2_000)
      await expect.poll(() => line("clock").textContent(), WAITING).not.toBe(clockAt)

      await context.setOffline(true)
      await expect.poll(() => line("online").textContent(), WAITING).toContain(offline)

      await page.evaluate(() => window.scrollTo(0, 120))
      await expect.poll(() => line("scroll").textContent(), WAITING).toContain("120")

      await page.getByRole("button", { name: camera }).click()
      const showing = () =>
        page.evaluate(() => {
          const video = document.querySelector("spell-viewer")?.shadowRoot?.querySelector("ui-modal video")
          return !!(video as HTMLVideoElement | null)?.srcObject
        })
      await expect.poll(showing, WAITING).toBe(true)

      expect(problems).toEqual([])
      await context.close()
    })
  }
})
