import { createServer, type Server } from "node:http"
import { fileURLToPath } from "node:url"
import { build } from "esbuild"
import { chromium, type Browser, type BrowserContext, type Page } from "playwright"
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vite-plus/test"

import { SRV } from "spell/server"
import { RecipeBox, restHandler } from "spell/server/test/recipeServers"
import { sourceNames } from "spell/toolchain/sourceNames"

import type { PageBox } from "./localFirstPage"

/**
 * Local-first sync for a plain Solid app (`spell/places/solid`, epic `solid-2-final` P37), in headless Chromium:
 * two tabs of one origin, edited offline, back online, merged, and a conflict listed.
 * - The page is `localFirstPage.ts`, bundled here with esbuild;  the server answers it and a recipe box that checks
 *   versions (`If-Match`), on one origin, so both tabs share this device's storage and locks.
 * - Each test has its own box and its own browser context:  nothing kept from the last.
 */

/** The page's script, bundled once. */
let script = ""
let browser: Browser
/** This test's box, server and tabs. */
let box: RecipeBox
let server: Server | undefined
let origin = ""
let context: BrowserContext | undefined

/** The page:  only its script. */
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>Recipes</title></head>
<body><script type="module" src="/page.js"></script></body></html>`

beforeAll(async () => {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL("./localFirstPage.ts", import.meta.url))],
    bundle: true,
    format: "esm",
    platform: "browser",
    write: false,
    plugins: [sourceNames()]
  })
  script = outputFiles[0]!.text
  browser = await chromium.launch()
}, 120_000)

afterAll(async () => {
  await browser?.close()
})

afterEach(async () => {
  await context?.close()
  context = undefined
  await new Promise<void>((done) => {
    server?.closeAllConnections()
    server?.close(() => done())
  })
  server = undefined
})

/** A box on a server of its own, and a browser context for its tabs. */
async function served(): Promise<void> {
  box = new RecipeBox()
  const recipes = restHandler(box, { versions: "field" })
  server = createServer(
    SRV.toListener((request, reply, next) => {
      if (request.path === "/") return void reply.type("html").send(PAGE)
      if (request.path === "/page.js") return void reply.type("js").send(script)
      return recipes(request, reply, next)
    })
  )
  origin = `http://127.0.0.1:${await SRV.listenPreferred(server)}`
  context = await browser.newContext()
}

/** A new tab, its recipes shown. */
async function tab(): Promise<Page> {
  const page = await context!.newPage()
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  await page.goto(`${origin}/`)
  await page.waitForSelector("#recipes li", { timeout: 10_000 }).catch(() => {
    throw new Error(`the page never showed its recipes:  ${errors.join(";  ") || "no error"}`)
  })
  return page
}

/** What `page` shows:  its recipes, how many are waiting, and what needs a person. */
function shown(page: Page) {
  return page.evaluate(() => ({
    recipes: [...document.querySelectorAll("#recipes li")].map((li) => li.textContent),
    waiting: document.querySelector("#waiting")?.textContent,
    problems: [...document.querySelectorAll("#problems li")].map((li) => li.textContent)
  }))
}

/** Run `act` on `page`'s box. */
function onPage<T>(page: Page, act: (box: PageBox) => T): Promise<T> {
  return page.evaluate(`(${act.toString()})(window.box)`) as Promise<T>
}

/** Wait for `check` of what `page` shows to hold. */
async function until(page: Page, check: (now: Awaited<ReturnType<typeof shown>>) => boolean): Promise<void> {
  for (let tries = 0; tries < 100; tries++) {
    if (check(await shown(page))) return
    await new Promise((done) => setTimeout(done, 100))
  }
  throw new Error(`it never came:  ${JSON.stringify(await shown(page))}`)
}

describe("local-first sync for a plain Solid app, in two tabs", () => {
  test("edited offline in both tabs, then merged when back online;  a clash is listed in the tab that lost it", async () => {
    await served()
    const [one, two] = [await tab(), await tab()]
    expect((await shown(one)).recipes[0]).toBe("Tomato soup for 4")

    await context!.setOffline(true)
    await onPage(one, (box) => box.recipes.set("r-1", "title", "Stew"))
    await onPage(two, (box) => box.recipes.set("r-1", "servings", 8))
    // someone else, meanwhile, on the server:  the same field as tab one's
    box.change("r-1", { name: "Broth" })
    await until(one, ({ recipes, waiting }) => recipes[0] === "Stew for 4" && waiting === "1 waiting to save")
    await until(two, ({ recipes, waiting }) => recipes[0] === "Tomato soup for 8" && waiting === "1 waiting to save")
    expect(box.recipes.get("r-1")).toMatchObject({ name: "Broth", servings: 4 })

    await context!.setOffline(false)
    await until(one, ({ waiting, problems }) => waiting === "0 waiting to save" && problems.length === 1)
    await until(two, ({ waiting }) => waiting === "0 waiting to save")
    // each field merged against what it was:  mine wins tab one's clash, tab two's servings stand
    expect(box.recipes.get("r-1")).toMatchObject({ name: "Stew", servings: 8 })
    expect((await shown(one)).problems).toEqual(["merged"])
    expect((await shown(two)).problems).toEqual([])
    expect(
      await onPage(one, (box) => {
        const [problem] = box.problems()
        return problem?.kind === "merged" && { mine: problem.conflict.mine, theirs: problem.conflict.theirs }
      })
    ).toEqual({ mine: "Stew", theirs: "Broth" })

    // Use Theirs takes it up:  sent as a change, and off the list
    await onPage(one, (box) => {
      const [problem] = box.problems()
      if (problem?.kind === "merged") problem.useTheirs()
    })
    await until(one, ({ waiting, problems }) => waiting === "0 waiting to save" && problems.length === 0)
    expect(box.recipes.get("r-1")).toMatchObject({ name: "Broth", servings: 8 })
  }, 60_000)

  test("a change made offline in a tab that's closed is sent by the next tab to open", async () => {
    await served()
    const one = await tab()
    await context!.setOffline(true)
    const id = await onPage(one, (box) => box.recipes.add({ title: "Pie", servings: 6 }))
    await until(one, ({ recipes }) => recipes.includes("Pie for 6"))
    await one.close()
    expect([...box.recipes.values()].some(({ name }) => name === "Pie")).toBe(false)

    await context!.setOffline(false)
    const two = await tab()
    // the web server makes its own ids:  it's sent once, under the one it made
    const pies = () => [...box.recipes.values()].filter(({ name }) => name === "Pie")
    await until(two, ({ waiting }) => waiting === "0 waiting to save" && pies().length > 0)
    expect(pies()).toMatchObject([{ servings: 6 }])
    expect(pies()[0]!.id).not.toBe(id)
  }, 60_000)
})
