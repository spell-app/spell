import { chromium, type Browser, type Page } from "playwright"
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test"

import { CodeEditor, EDITOR, SERVING, openAddPanel, ADD_PANEL } from "./runningEditor"

/**
 * Design mode (epic `editor` P37;  Q58, Q59, Q60, Q63):  Solitaire's `Card.spell` open in Design,
 * its toolbar across the top (P52):  the project's views as tabs, the card's drawings and its property editor as pills,
 * the bit picked drawn large on its own under it.
 * - It opens on the drawing the code's cursor is in (Q63 B).
 * - Picking the property editor shows the form, the card small beside it, not the card alone (T116).
 * - A drop on what it draws writes into the right file:  the card's drawing, or its property editor.
 * - Every view of a file is a tab of its own, the one picked remembered for the file (T132).
 * - Its gallery (P38):  the card's samples side by side, made from its choices;  Add Sample, there alone, writes one,
 *   Undo takes it back (T192);  and the sizes, in a menu:  a phone, rotated, a width typed.
 * - A single card's rank takes a number, as it takes a word (I392).
 * - All Cards on a card in Edit opens Design on it (T193);  its fields read with no error, though Design's card is in
 *   no pile (I394).
 * - NOTHING reaches the disk:  every save is answered here, and what it sent is what the next load reads,
 *   so the example can't change.
 * - Needs this checkout's editor running:  `spell server start all`.  Skips itself when it isn't, as in CI.
 * - Headless Playwright, never a real browser window.
 */

/** Solitaire's files a test may write:  the card's, its property editor's and its samples'. */
const WRITTEN = /\/Solitaire\/(Card\.spell|Card\.editor\.spell|Card\.samples\.spell)(\?.*)?$/

/** The samples file Add Sample makes, by its path in the project. */
const SAMPLES = "@spell/examples/Solitaire/Card.samples.spell"

/** What a compile and redraw takes, at most. */
const SETTLE_MS = 2500

/** The button the palette's Button row writes. */
const BUTTON = "<ui-button>Click me</ui-button>"

describe.skipIf(!SERVING)("Design mode", { timeout: 180_000 }, () => {
  let browser: Browser
  let page: Page
  /** What each save sent, by its file's name. */
  const saved = new Map<string, string>()

  /** A Solitaire file's real text, by its name. */
  const text = (name: string) =>
    page.evaluate((file) => {
      // `files`:  a property editors file is never compiled, so it's not among the Spell files
      const { project } = window as unknown as { project: { files: { path: string; contents: string }[] } }
      return project.files.find((each) => each.path.endsWith(`/${file}`))!.contents
    }, name)

  /** The lines under `head` in `name`, to the next line no deeper than it, trimmed. */
  const linesUnder = async (name: string, head: string) => {
    const lines = (await text(name)).split("\n")
    const start = lines.findIndex((line) => line.trim() === head)
    const indent = /^\s*/.exec(lines[start]!)![0].length
    const end = lines.findIndex((line, at) => at > start && line.trim() && /^\s*/.exec(line)![0].length <= indent)
    return lines
      .slice(start + 1, end < 0 ? undefined : end)
      .map((line) => line.trim())
      .filter(Boolean)
  }

  /** What Design shows:  its toolbar's chosen tab, its pills (the chosen one starred), and what its canvas draws. */
  const shown = () =>
    page.evaluate(() => {
      const card = document.querySelector(".DesignView solitaire-card")
      const { Inspector } = window as unknown as { Inspector: { allSelected: { element?: Element }[] } }
      return {
        address: location.pathname,
        tab: document.querySelector(".DesignTab[selected]")?.getAttribute("data-bit"),
        rows: [...document.querySelectorAll(".DesignBit")].map(
          (row) => `${row.textContent}${row.hasAttribute("selected") ? "*" : ""}`
        ),
        direction: card?.getAttribute("direction"),
        fields: document.querySelectorAll(".DesignEditor ui-property").length,
        selected: Inspector.allSelected.at(-1)?.element?.localName,
        isAppHidden: getComputedStyle(document.querySelector(".AppPaneProgram")!).display === "none"
      }
    })

  /** Take back the last change. */
  async function undo(): Promise<void> {
    // off the code, which takes ⌘Z for its own typing:  a closed menu hands the focus back to it
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    // a menu left open keeps the keys:  a click on Design's own toolbar, between its pills and its size, closes it,
    // and leaves the mouse there, off the menus (never on the add bar, whose groups open as the mouse rests:  T162)
    const gap = await page.evaluate(() => {
      const size = document.querySelector(".DesignSizeButton")?.getBoundingClientRect()
      const row = document.querySelector(".DesignBarRow")?.getBoundingClientRect()
      return size && row && { x: size.left - 8, y: row.top + row.height / 2 }
    })
    if (gap) await page.mouse.click(gap.x, gap.y)
    await page.keyboard.press("ControlOrMeta+z")
    await page.waitForTimeout(SETTLE_MS)
  }

  /** Drag the palette's `label` row to (`toX`, `toY`), as a person does. */
  async function dropFromPalette(label: string, toX: number, toY: number): Promise<void> {
    await openAddPanel(page)
    await page.waitForTimeout(800)
    const row = (await page.locator(`${ADD_PANEL} ui-tree-item[label="${label}"]`).first().boundingBox())!
    await page.mouse.move(row.x + 40, row.y + 10)
    await page.mouse.down()
    await page.mouse.move(row.x + 50, row.y + 20, { steps: 3 })
    await page.mouse.move(toX, toY, { steps: 6 })
    await page.waitForTimeout(100)
    await page.mouse.up()
    await page.waitForTimeout(SETTLE_MS)
  }

  /** The middle of what `selector` draws in the canvas, across shadow roots:  its own box, else its first child's. */
  const middleOf = (selector: string) =>
    page.evaluate((wanted) => {
      const canvas = document.querySelector(".DesignCanvas")!
      const find = (root: ParentNode): Element | undefined => {
        const found = root.querySelector(wanted)
        if (found) return found
        for (const element of root.querySelectorAll("*")) {
          const inner = element.shadowRoot && find(element.shadowRoot)
          if (inner) return inner
        }
        return undefined
      }
      const element = find(canvas)!
      const boxes = [element, ...element.children, ...(element.shadowRoot?.children ?? [])].map((each) =>
        each.getBoundingClientRect()
      )
      const box = boxes.find((one) => one.width && one.height)!
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    }, selector)

  /**
   * Pick the toolbar's pill for `bit`.
   * - Its own click, the person's whether it shows as a pill or in its set's dropdown:  beside the code and the
   *   Inspector the app's pane is narrow, and the pills give way to a dropdown.
   */
  async function pick(bit: string): Promise<void> {
    await page.locator(`.DesignBit[data-bit="${bit}"]`).dispatchEvent("click")
    await page.waitForTimeout(SETTLE_MS)
  }

  /** Pick the toolbar's tab for `bit`, a view's (`view:CardImage`) or a page's. */
  async function pickTab(bit: string): Promise<void> {
    await page.locator(`.DesignTab[data-bit="${bit}"]`).dispatchEvent("click")
    await page.waitForTimeout(SETTLE_MS)
  }

  /** Pick `device` from the toolbar's size menu, or type `width` at its foot. */
  async function size(pick: { device: string } | { width: string }): Promise<void> {
    await page.locator(".DesignSizeButton").click()
    await page.waitForTimeout(500)
    if ("device" in pick) await page.locator(`.DesignSizeMenu ui-item[data-size="${pick.device}"]`).click()
    else {
      const field = page.locator(".DesignWidthField input").first()
      await field.fill(pick.width)
      await field.press("Enter")
      await page.keyboard.press("Escape")
    }
    await page.waitForTimeout(1000)
  }

  beforeAll(async () => {
    browser = await chromium.launch()
    const context = await browser.newContext({ viewport: { width: 1440, height: 800 } })
    // making the samples file:  answered here, the project's index with it added, its text kept for the next load
    await context.route(/\/api\/projects\/create\/file/, async (route) => {
      const { contents } = JSON.parse(route.request().postData() ?? "{}") as { contents: string }
      saved.set("Card.samples.spell", contents)
      const index = await page.evaluate((path) => {
        const { project } = window as unknown as { project: { contents: { manifest: Record<string, unknown> } } }
        const copy = JSON.parse(JSON.stringify(project.contents)) as { manifest: Record<string, unknown> }
        const like = JSON.stringify(copy.manifest["@spell/examples/Solitaire/Card.editor.spell"])
        copy.manifest[path] = JSON.parse(
          like.replaceAll("Card.editor.spell", "Card.samples.spell").replaceAll(".editor.spell", ".samples.spell")
        )
        return copy
      }, SAMPLES)
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(index) })
    })
    // the Inspector's All Cards, remembered:  answered here, so the person's own choice stays as it was
    await context.route(/\/api\/prefs\/save/, (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: "{}" })
    )
    await context.route(/\/api\/projects\/file\/|\.(spell)(\?.*)?$/, (route) => {
      const request = route.request()
      if (request.isNavigationRequest()) return route.continue()
      const name = WRITTEN.exec(request.url())?.[1]
      if (request.method() !== "GET") {
        if (name) saved.set(name, request.postData() ?? "")
        return route.fulfill({ status: 200, contentType: "application/json", body: "{}" })
      }
      const kept = name && saved.get(name)
      return kept ? route.fulfill({ contentType: "text/plain", body: kept }) : route.continue()
    })
    // Solitaire's code open, whose cursor Design follows:  a project opens without it (epic `editor` I387)
    await context.addInitScript(() =>
      localStorage.setItem("spellEditor:codeOpen", JSON.stringify(["@spell/examples/Solitaire"]))
    )
    page = await context.newPage()
    await page.goto(`${EDITOR}edit/@spell/examples/Solitaire/Card.spell`, { timeout: 60_000 })
    await page.waitForSelector(".InspectAppButton", { state: "attached", timeout: 60_000 })
    await page.waitForTimeout(6000)
    await page.evaluate(() => {
      const { Inspector } = window as unknown as { Inspector: { isOpen: boolean; toggle(): void; letGo(): void } }
      if (!Inspector.isOpen) Inspector.toggle()
      Inspector.letGo()
    })
    await page.waitForTimeout(500)
  }, 120_000)

  afterAll(async () => {
    await browser?.close()
  })

  test("Design opens on the drawing the code's cursor is in, face down for its back", async () => {
    const code = new CodeEditor(page)
    await code.shown()
    await code.clickLine(await code.lineOf("to draw its back"))
    await page.waitForTimeout(500)
    await page.locator(".ModeTabs ui-item", { hasText: "Design" }).click()
    await page.waitForTimeout(SETTLE_MS)
    // the property editor's pill once its file is read
    await page.waitForFunction(() => document.querySelectorAll(".DesignBit").length === 3, undefined, {
      timeout: 30_000
    })
    const now = await shown()
    expect(now.address).toBe("/design/@spell/examples/Solitaire/Card.spell")
    expect(now.tab).toBe("view:Card")
    expect(now.rows).toEqual(["Front", "Back*", "Property editor"])
    expect(now).toMatchObject({ direction: "down", fields: 0, selected: "solitaire-card", isAppHidden: true })
  })

  test("picking the property editor shows its form, the card small beside it", async () => {
    await pick("editor")
    expect(await shown()).toMatchObject({ fields: 8, selected: "solitaire-card", isAppHidden: true })
    const sizes = await page.evaluate(() => ({
      card: document.querySelector(".DesignView solitaire-card")!.getBoundingClientRect().width,
      form: document.querySelector(".DesignEditor")!.getBoundingClientRect().width
    }))
    expect(sizes.card).toBeLessThan(sizes.form / 2)
  })

  test("picking the front draws the card face up, large", async () => {
    await pick("drawing:to draw its front")
    expect(await shown()).toMatchObject({ direction: "up", fields: 0 })
  })

  test("a drop on the card's front writes into `to draw its front`", async () => {
    const front = await middleOf("solitaire-card-image[part=front]")
    await dropFromPalette("Button", front.x, front.y)
    expect(await linesUnder("Card.spell", "to draw its front")).toContain(BUTTON)
    await undo()
    expect(await linesUnder("Card.spell", "to draw its front")).not.toContain(BUTTON)
  })

  test("a drop on its property editor writes into Card.editor.spell", async () => {
    await pick("editor")
    const field = await middleOf('ui-property[name="rank"]')
    await dropFromPalette("Button", field.x, field.y)
    expect(await text("Card.editor.spell")).toContain(BUTTON)
    await undo()
    expect(await text("Card.editor.spell")).not.toContain(BUTTON)
  })

  test("every view of a file is a tab of its own:  card image, then the card's Back again (T132)", async () => {
    const tabs = await page.evaluate(() =>
      [...document.querySelectorAll(".DesignTab")].map((tab) => tab.getAttribute("data-bit"))
    )
    expect(tabs.slice(0, 2)).toEqual(["view:Card", "view:CardImage"])
    await pick("drawing:to draw its back")
    await pickTab("view:CardImage")
    expect(await shown()).toMatchObject({ tab: "view:CardImage", rows: ["Its drawing*"], isAppHidden: true })
    expect(await page.locator(".DesignView solitaire-card-image").count()).toBe(1)
    await pickTab("view:Card")
    expect(await shown()).toMatchObject({ tab: "view:Card", rows: ["Front", "Back*", "Property editor"] })
  })

  test("a single card's rank takes a number, as it takes a word:  7, drawn as a 7 (I392)", async () => {
    await pick("drawing:to draw its front")
    await page.locator('ui-property[name="rank"] select').first().selectOption("7")
    await page.waitForTimeout(SETTLE_MS)
    const card = await page.evaluate(() => {
      type Drawn = Element & { thing?: object; component?: { thing?: object } }
      const element = document.querySelector(".DesignView solitaire-card") as Drawn | null
      const thing = (element?.thing ?? element?.component?.thing) as { rank?: unknown; name?: string } | undefined
      return { rank: thing?.rank, name: thing?.name }
    })
    expect(card).toEqual({ rank: 7, name: "7 of clubs" })
    await page.locator('ui-property[name="rank"] select').first().selectOption("ace")
    await page.waitForTimeout(SETTLE_MS)
  })

  test("Edit shows the whole app again", async () => {
    await page.locator(".ModeTabs ui-item", { hasText: "Edit" }).first().click()
    await page.waitForTimeout(SETTLE_MS)
    const now = await shown()
    expect(now.address).toBe("/edit/@spell/examples/Solitaire/Card.spell")
    expect(now.rows).toEqual([])
    expect(now.isAppHidden).toBe(false)
  })

  test("All Cards on a card in Edit opens Design on it, the Inspector changing every card there (T193)", async () => {
    const selected = await page.evaluate(() => {
      const cards = [...document.querySelectorAll(".AppPaneProgram solitaire-card")]
      const card = cards.filter((each) => each.getAttribute("direction") === "up").at(-1)!
      ;(window as unknown as { Inspector: { select(element: Element): void } }).Inspector.select(card)
      return { rank: card.getAttribute("rank"), suit: card.getAttribute("suit") }
    })
    await page.waitForTimeout(1000)
    await page.locator(".InspectorScope").nth(1).click()
    await page.waitForTimeout(SETTLE_MS)
    const now = await page.evaluate(() => {
      const card = document.querySelector(".DesignView solitaire-card")
      return {
        address: location.pathname,
        drawn: { rank: card?.getAttribute("rank"), suit: card?.getAttribute("suit") },
        scope: document.querySelector(".InspectorScope[selected]")?.textContent?.trim(),
        // Design's card is a new one, in no pile:  `is on top` reads no, not a throw (I394)
        failed: (() => {
          // every text, attribute and field value, shadow roots too:  the Inspector's fields show theirs inside
          const texts: string[] = []
          const walk = (root: Node) => {
            for (const node of root.childNodes) {
              if (node.nodeType === Node.TEXT_NODE) texts.push(node.textContent ?? "")
              if (node instanceof Element) {
                for (const attribute of node.attributes) texts.push(attribute.value)
                const { value } = node as unknown as { value?: unknown }
                if (typeof value === "string") texts.push(value)
              }
              walk(node)
              if (node instanceof Element && node.shadowRoot) walk(node.shadowRoot)
            }
          }
          walk(document.body)
          return texts.filter((text) => /Cannot read properties/.test(text))
        })()
      }
    })
    expect(now).toEqual({
      address: "/design/@spell/examples/Solitaire/Card.spell",
      drawn: selected,
      scope: "All Cards",
      failed: []
    })
    // This card again, as it was
    await page.locator(".InspectorScope").first().click()
    await page.waitForTimeout(500)
  })

  ////////////////
  // ## P38:  the gallery, and sizes
  ////////////////

  /** The gallery's samples, by name, the chosen one starred. */
  const samples = () =>
    page.evaluate(() =>
      [...document.querySelectorAll(".DesignSample")].map(
        (sample) => `${(sample as HTMLElement).dataset.sample}${sample.classList.contains("chosen") ? "*" : ""}`
      )
    )

  test("the gallery shows the card's samples, made from its choices, each drawn;  Add Sample there alone", async () => {
    await pick("drawing:to draw its front")
    expect(await page.locator(".DesignAddSample").count()).toBe(0)
    await page.locator(".DesignShowing ui-item", { hasText: "Gallery" }).dispatchEvent("click")
    await page.waitForTimeout(SETTLE_MS)
    expect(await samples()).toEqual(["A new card", "direction down", "suit diamonds", "suit hearts", "suit spades"])
    expect(await page.locator(".DesignSample solitaire-card").count()).toBe(5)
    expect(await page.locator(".DesignAddSample").count()).toBe(1)
  })

  test("Add Sample writes the chosen one into Card.samples.spell;  Undo takes it back", async () => {
    await page.locator('.DesignSample[data-sample="suit hearts"] figcaption').dispatchEvent("click")
    await page.waitForTimeout(500)
    await page.locator(".DesignAddSample").dispatchEvent("click")
    await page.waitForTimeout(800)
    const field = page.locator("ui-modal input").first()
    await field.fill("hearts up")
    await field.press("Enter")
    await page.waitForTimeout(SETTLE_MS)
    const written = await text("Card.samples.spell")
    expect(written).toContain("card samples is a thing\n")
    expect(written).toMatch(/\t"hearts up" is a new card whose direction is up and suit is hearts\n/)
    // a saved one:  the gallery shows the saved ones only
    expect(await samples()).toEqual(["hearts up*"])
    // its right-click menu's Delete Sample takes its line out;  Undo puts it back
    const caption = (await page.locator('.DesignSample[data-sample="hearts up"] figcaption').boundingBox())!
    await page.mouse.click(caption.x + caption.width / 2, caption.y + caption.height / 2, { button: "right" })
    await page.waitForTimeout(500)
    await page.locator("ui-popup ui-item", { hasText: "Delete Sample" }).dispatchEvent("click")
    await page.waitForTimeout(SETTLE_MS)
    expect(await text("Card.samples.spell")).not.toContain("hearts up")
    await undo()
    expect(await text("Card.samples.spell")).toContain('"hearts up"')
    await undo()
    expect(await text("Card.samples.spell")).not.toContain("hearts up")
  })

  test("the size menu:  a phone, turned on its side, then a width typed, then Fit again", async () => {
    await size({ device: "phone" })
    const device = () =>
      page.evaluate(() => {
        const element = document.querySelector(".DesignDevice")
        return element && { device: element.getAttribute("device"), orientation: element.getAttribute("orientation") }
      })
    expect(await device()).toEqual({ device: "phone", orientation: "portrait" })
    await page
      .locator(".DesignDevice [part~=rotate]")
      .first()
      .click({ force: true })
      .catch(async () => {
        await page.evaluate(() =>
          (document.querySelector(".DesignDevice")!.shadowRoot!.querySelector("[part~=rotate]") as HTMLElement).click()
        )
      })
    await page.waitForTimeout(1000)
    expect(await device()).toEqual({ device: "phone", orientation: "landscape" })
    await size({ width: "500" })
    expect(await device()).toBeNull()
    expect(await page.evaluate(() => document.querySelector(".DesignWidth")?.getBoundingClientRect().width)).toBe(500)
    expect(await page.locator(".DesignSizeButton").textContent()).toContain("500 px")
    await size({ device: "fit" })
    expect(await page.evaluate(() => !!document.querySelector(".DesignWidth, .DesignDevice"))).toBe(false)
    await page.locator(".DesignShowing ui-item", { hasText: "One" }).dispatchEvent("click")
  })
})
