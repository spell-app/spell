/**
 * Check P10's page header and section tools on scratch copies of epic pages, in a real browser:  the
 * review line, the step label (the state in it), the Phases section's `open/all` badge (against the items and phases in
 * the doc), the state filter (a chip hides its items and says how many), and the phases' plan changes (Owen,
 * 2026-10-11:  "lose the "Plan changes" surround"):  no box above the phases nor in a phase, each changed phase's pen
 * while it isn't done, and the first one's `<epic-update>` blocks after its Goal, each `Update: <summary>` with its
 * date on the title row's right.
 * Usage (from the repo root):
 *   node src/demo/check-header-epics.mjs [--doc <name>]... [--bundle <spell-ui.js>] [outDir]
 * - `--bundle`:  that file served as the pages' `spell-ui.js`, a bundle built elsewhere (a runtime not yet in
 *   `_assets/`), as the other demo checks take it
 * - the docs:  `review-review` (plan changes) and `epic-components` (items in every state) unless named
 *   - each a SCRATCH COPY of `epics/<name>/` (its skeleton and parts, never its inbox), in
 *     `src/demo/shots/header/epics/<name>/` (git-ignored), as deep as a real one, so its links need no change
 * - the server:  a page server of its OWN (`DemoServer`:  spell-epic's `EpicServer` on a free port, no pid file),
 *   serving `src/demo/shots/header/`;  it wakes nobody;  stopped at the end.
 *   Send isn't pressed here:  `check-review-epics.mjs` checks those
 * - fails (exit 1) on a page error, a wrong count, a filter that doesn't hide, a missing box, a header control or
 *   chip running past the window, or a glyph off its box's centre by more than 1px;  at 280px and 900px, light and dark
 * - screenshots (outDir, default `src/demo/shots/p10/`):  `<doc>-<width>-<scheme>-top.png` (the header),
 *   `-phases.png`, `-filtered.png`
 * - re-runs itself under `tsx` (the page server is TypeScript)
 */
import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, "../..")

if (!process.env.CHECK_HEADER_UNDER_TSX) {
  const run = spawnSync(
    process.execPath,
    ["--import", "spell/toolchain/tsx", fileURLToPath(import.meta.url), ...process.argv.slice(2)],
    {
      stdio: "inherit",
      cwd: ROOT,
      env: {
        ...process.env,
        CHECK_HEADER_UNDER_TSX: "1",
        TSX_TSCONFIG_PATH: join(ROOT, "tsconfig.json")
      }
    }
  )
  process.exit(run.status ?? 1)
}

const { BrowserPage } = await import("spell/element-tools/BrowserPage")
const { DemoServer } = await import("./DemoServer.ts")
const { bundleRoutes, logInto } = await import("./demoPages.mjs")
const { EpicConfig } = await import("spell/epic/config/EpicConfig.ts")

const args = process.argv.slice(2)
const docs = args.flatMap((arg, index) => (args[index - 1] === "--doc" ? [arg] : []))
if (!docs.length) docs.push("review-review", "epic-components")
const bundle = args.includes("--bundle") ? resolve(args[args.indexOf("--bundle") + 1]) : undefined
const out =
  args.find((arg, index) => !arg.startsWith("--") && !["--doc", "--bundle"].includes(args[index - 1])) ??
  join(HERE, "shots/p10")
mkdirSync(out, { recursive: true })
const problems = []
const summary = {}

const CONTENT = join(HERE, "shots/header")
for (const doc of docs) copyDoc(doc)
const server = await DemoServer.start({ content: CONTENT, port: 47_900 + Math.floor(Math.random() * 90) })
const browser = await BrowserPage.launch()
try {
  for (const doc of docs) await check(doc)
} catch (error) {
  problems.push(`threw:  ${error.stack ?? error}`)
} finally {
  await browser.close()
  await server.stop()
}
console.log(JSON.stringify(summary, null, 2))
if (problems.length) {
  console.error(problems.map((problem) => `- ${problem}`).join("\n"))
  process.exit(1)
}

////////////////
// ## One doc
////////////////

/** Every width and scheme of `doc`. */
async function check(doc) {
  const url = `${server.base}/epics/${doc}/${doc}.plan.html`
  for (const scheme of ["light", "dark"]) {
    for (const width of [280, 900]) {
      const logs = []
      const page = await BrowserPage.newPage(browser, {
        viewport: { width, height: 1000 },
        colorScheme: scheme,
        context: { deviceScaleFactor: 2 },
        // a failed load is reported by `response` below, with its URL:  the review routes refuse a preview copy's path
        ignore: /^Failed to load resource/,
        onProblem: logInto(logs),
        routes: bundleRoutes(bundle)
      })
      page.on("response", (response) => {
        if (response.status() >= 400 && !response.url().includes("/api/epics/review/"))
          logs.push(`${response.status()}:  ${response.url()}`)
      })
      const where = `${doc} ${width}px ${scheme}`
      await page.goto(url)
      await page.waitForFunction(
        () => document.querySelector("epic-page")?.shadowRoot?.querySelector(".review-line"),
        null,
        {
          timeout: 15_000
        }
      )
      await page.waitForTimeout(800)
      const name = (what) => join(out, `${doc}-${width}-${scheme}-${what}.png`)
      await page.screenshot({ path: name("top") })

      // the header and the counts
      const facts = await page.evaluate(readFacts, width)
      summary[where] = facts.summary
      for (const problem of facts.problems) problems.push(`${where}:  ${problem}`)

      // the Phases section, open:  no Plan changes box above the phases, nor in one (Owen, 2026-10-11)
      await page.evaluate(() => document.querySelector("#phases").setAttribute("open", ""))
      await page.waitForTimeout(600)
      const marks = await page.evaluate(() => {
        const found = []
        if (document.querySelector("#phases").shadowRoot.querySelector('[part~="changes"]'))
          found.push("a Plan changes box above the phases")
        // folded, its title counts its NEW updates (`to-see`, less the ones 3 days old since;  epic `epic-engine`
        // I168), while it isn't done;  an older page's `changes` until the tool's next write
        const DAY = 24 * 60 * 60 * 1000
        const fresh = (token) => {
          const at = Date.parse(token.split("@")[1] ?? "")
          return !Number.isFinite(at) || Date.now() - at <= 3 * DAY
        }
        for (const phase of document.querySelectorAll("#phases > epic-phase")) {
          const toSee = phase.getAttribute("to-see")
          const count =
            toSee === null
              ? Number(phase.getAttribute("changes") ?? 0)
              : toSee.split(/\s+/).filter(Boolean).filter(fresh).length
          const want = phase.getAttribute("status") === "done" ? "" : count ? String(count) : ""
          const mark = phase.shadowRoot.querySelector('[part~="changed"]')?.textContent ?? ""
          if (mark !== want) found.push(`#${phase.id}'s pen says "${mark}", wanted "${want}"`)
        }
        const first = document.querySelector(
          "#phases > epic-phase[to-see]:not([status='done']), #phases > epic-phase[changes]:not([status='done'])"
        )
        return { found, first: first?.id ?? null }
      })
      for (const problem of marks.found) problems.push(`${where}:  ${problem}`)
      // the first changed phase still to do, open:  its `<epic-update>` blocks, each its own, its date in the window
      if (marks.first) {
        await page.evaluate((id) => document.getElementById(id).setAttribute("open", ""), marks.first)
        await page.waitForFunction(
          (id) => document.getElementById(id).querySelector(":scope > epic-update")?.shadowRoot?.querySelector("time"),
          marks.first,
          { timeout: 10_000 }
        )
        await page.waitForTimeout(300)
        const drawn = await page.evaluate((id) => {
          const phase = document.getElementById(id)
          const updates = Array.from(phase.querySelectorAll(":scope > epic-update"))
          return {
            box: Boolean(phase.shadowRoot.querySelector('[part~="changes"], .changes')),
            count: phase.getAttribute("changes"),
            updates: updates.map((update) => {
              const title = update.shadowRoot.querySelector('[part~="title"]')
              const time = update.shadowRoot.querySelector('[part~="time"]')
              const titleBox = title.getBoundingClientRect()
              const timeBox = time?.getBoundingClientRect()
              return {
                title: title.textContent,
                after: update.previousElementSibling?.getAttribute("name") ?? update.previousElementSibling?.localName,
                right: timeBox?.right ?? 0,
                onFirstLine: timeBox ? Math.abs(timeBox.top - titleBox.top) < 6 : false
              }
            })
          }
        }, marks.first)
        if (drawn.box) problems.push(`${where}:  #${marks.first} draws a Plan changes box`)
        // an older page's `changes` counts them all;  `to-see` lists only the new ones, some maybe in its fields
        if (drawn.count !== null && String(drawn.updates.length) !== drawn.count)
          problems.push(`${where}:  #${marks.first} counts ${drawn.count}, holds ${drawn.updates.length} updates`)
        for (const [index, update] of drawn.updates.entries()) {
          const which = `#${marks.first}'s update ${index + 1}`
          if (!/^Update(: .+)?$/.test(update.title)) problems.push(`${where}:  ${which} is titled "${update.title}"`)
          if (index === 0 && !["goal", "epic-reply", "requests", "changes", "symptom"].includes(update.after))
            problems.push(`${where}:  ${which} comes after ${update.after}, not the phase's description`)
          if (!update.onFirstLine) problems.push(`${where}:  ${which}'s date isn't on its title's first line`)
          if (update.right > width + 0.5) problems.push(`${where}:  ${which}'s date runs past the window`)
        }
        summary[where].updates = drawn.updates.map((update) => update.title)
        await page.locator(`#${marks.first} > epic-update`).first().scrollIntoViewIfNeeded()
      } else await page.locator("#phases").scrollIntoViewIfNeeded()
      summary[where].changed = marks.first
      await page.screenshot({ path: name("phases") })
      await page.evaluate(() => document.querySelector("#phases").removeAttribute("open"))

      // a filter:  the first item section with two states or more;  its first chip hides that state's items
      const filtered = await page.evaluate(async () => {
        // its chips:  its `<epic-state-filter>`'s buttons (epic `epic-engine` P3)
        const chipsOf = (it) =>
          it.shadowRoot?.querySelector('[part~="filter"] epic-state-filter')?.shadowRoot?.querySelectorAll("button[data-color]") ?? []
        const section = Array.from(document.querySelectorAll("epic-section")).find((it) => chipsOf(it).length >= 2)
        if (!section) return null
        section.setAttribute("open", "")
        const chip = chipsOf(section)[0]
        const state = chip.dataset.state
        chip.click()
        await new Promise((done) => setTimeout(done, 300))
        const items = Array.from(section.querySelectorAll(":scope > epic-item"))
        const hidden = items.filter((item) => getComputedStyle(item).display === "none")
        // the line under it:  its `<epic-hidden-note>`'s button
        const note = section.shadowRoot.querySelector('[part~="hidden-note"]')?.shadowRoot?.textContent.trim() ?? ""
        return { id: section.id, state, hidden: hidden.length, note }
      })
      if (filtered) {
        if (!filtered.hidden || filtered.note !== `${filtered.hidden} hidden · show all`)
          problems.push(`${where}:  #${filtered.id}'s ${filtered.state} chip:  ${JSON.stringify(filtered)}`)
        await page.locator(`#${filtered.id}`).scrollIntoViewIfNeeded()
        await page.screenshot({ path: name("filtered") })
        // shown again for the next run:  the choice is remembered per page
        await page.evaluate(
          (id) =>
            document.getElementById(id).shadowRoot.querySelector('[part~="hidden-note"]').shadowRoot.querySelector("button").click(),
          filtered.id
        )
      }
      summary[where].filtered = filtered
      if (logs.length) problems.push(...logs.map((log) => `${where}:  ${log}`))
      await page.close()
    }
  }
}

/** In the page:  the header's controls and every section's badge, checked;  what it found. */
function readFacts(width) {
  const found = []
  const page = document.querySelector("epic-page")
  const root = page.shadowRoot
  const line = root.querySelector(".review-line")
  const epic = page.getAttribute("epic")
  if (!line.textContent.includes(`/epic review ${epic}`)) found.push(`the review line reads "${line.textContent}"`)
  // every round control of the header (Send's plane, epic `epic-engine` P20;  git), and every chip, in the
  // window and its glyph centred
  const boxes = [
    ...(root.querySelector("epic-send-buttons")?.shadowRoot?.querySelectorAll("button") ?? []),
    ...root.querySelectorAll("button.git"),
    ...Array.from(document.querySelectorAll("epic-section"), (section) =>
      Array.from(section.shadowRoot?.querySelectorAll("button.toggle") ?? []).concat(
        Array.from(section.shadowRoot?.querySelector('[part~="filter"] epic-state-filter')?.shadowRoot?.querySelectorAll("button") ?? [])
      )
    ).flat()
  ]
  for (const box of boxes) {
    const outer = box.getBoundingClientRect()
    if (!outer.width) continue
    if (outer.right > width + 0.5) found.push(`${box.className} runs past the window`)
    const glyph = (box.querySelector("svg:not(.ring)") ?? box.querySelector("ui-icon")?.shadowRoot?.querySelector("svg"))
      ?.getBoundingClientRect()
    if (!glyph) continue
    const dx = Math.abs(outer.left + outer.width / 2 - (glyph.left + glyph.width / 2))
    const dy = Math.abs(outer.top + outer.height / 2 - (glyph.top + glyph.height / 2))
    if (dx > 1 || dy > 1) found.push(`${box.className}'s glyph off centre by ${dx.toFixed(1)}, ${dy.toFixed(1)}`)
  }
  // each section's badge:  open / all of its items (or phases), as counted here
  const badges = {}
  for (const section of document.querySelectorAll("epic-page > epic-section")) {
    const counted = section.querySelectorAll(":scope > epic-item, :scope > epic-phase")
    const open = Array.from(counted).filter(
      (it) => !["done", "decided", "canceled"].includes(it.getAttribute("status"))
    ).length
    // only the Phases section shows its count:  an item section's chips say the numbers (Owen, 2026-10-10)
    const want = counted.length && section.getAttribute("kind") === "phases" ? `${open}/${counted.length}` : null
    const badge = section.shadowRoot.querySelector("ui-section").getAttribute("badge")
    badges[section.id] = badge
    if (badge !== want) found.push(`#${section.id}'s badge ${badge}, wanted ${want}`)
  }
  return {
    problems: found,
    summary: {
      // the step label (the state in it, since the state mark went:  `airplane`)
      step: root.querySelector(".status ui-label:last-of-type")?.textContent.trim() ?? null,
      badges
    }
  }
}

/** Copy epic page `doc` (and its parts) into the epic folder, as they are;  never its inbox, agents or details. */
function copyDoc(doc) {
  const from = join(EpicConfig.contentOf(ROOT), "epics", doc)
  const skeleton = join(from, `${doc}.plan.html`)
  if (!existsSync(skeleton)) {
    console.error(`check-header-epics:  no ${skeleton}`)
    process.exit(2)
  }
  const folder = join(CONTENT, "epics", doc)
  rmSync(folder, { recursive: true, force: true })
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, `${doc}.plan.html`), readFileSync(skeleton))
  const parts = join(from, "parts")
  if (!existsSync(parts)) return
  mkdirSync(join(folder, "parts"))
  for (const name of readdirSync(parts)) writeFileSync(join(folder, "parts", name), readFileSync(join(parts, name)))
}
