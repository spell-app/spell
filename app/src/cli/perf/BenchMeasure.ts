import { BENCH_HALVES, BENCH_PAGES, type BenchHalf, type PerfProfileName, type PerfServers } from "./perf.types"
import { PerfBrowser, median } from "./PerfBrowser"

/**
 * The LIST BENCHMARK (epic `solid-2-final` P39, TLDR 75):  the same list as Spell views and as plain Solid components,
 * timed the same way, before Spell claims anything about speed.
 * - The Spell half:  `@spell/test/list-bench` on Preview's page (`/preview/`), each row a view, drawn with Spell UI.
 * - The plain Solid half:  `bench/list-bench-solid.html`, each row a component, plain DOM.
 * - Lit's half waits on Owen:  Lit would be a new dependency.
 * - Each press, timed from the click to the frame that shows it (`pressAndTime()`), to the frame:  ~16 ms steps
 *   - `make`:  1,000 rows added, until the rows drawn stop changing for a frame
 *   - `change`:  every 10th row's label changed, until the 10th row says so
 *   - `clear`:  every row gone
 * - NOTE: the two don't draw the same amount.  A Spell list draws only the rows on screen (74 at 1600 x 1000), as
 *   people scroll;  the plain Solid list draws all 1,000.  `drawnRows` says how many each drew.
 * - `BENCH_ROUNDS` rounds in one page each, after a round to warm up;  the medians.
 * - Desktop only:  the numbers compare the two halves, not the devices.
 */
export class BenchMeasure {
  /** Both halves, under `profile`. */
  static async measure(profile: PerfProfileName, servers: PerfServers): Promise<BenchResult> {
    const halves = {} as BenchResult["halves"]
    for (const half of BENCH_HALVES) halves[half] = await BenchMeasure.half(half, profile, servers)
    return { profile, rows: BENCH_ROWS, rounds: BENCH_ROUNDS, halves }
  }

  /** One half's medians;  never throws:  a half that fails says why. */
  static async half(half: BenchHalf, profile: PerfProfileName, servers: PerfServers): Promise<BenchHalfResult> {
    const browser = await PerfBrowser.open(BENCH_PAGES[half], profile, servers)
    try {
      await browser.load({ quietMs: 1000 })
      const rounds: Record<BenchStep, number>[] = []
      let drawnRows = 0
      for (let round = 0; round <= BENCH_ROUNDS; round++) {
        const timed = {} as Record<BenchStep, number>
        for (const step of BENCH_STEPS) {
          const { ms, rows } = await browser.page.evaluate(pressAndTime, { step })
          timed[step] = ms
          if (step === "make") drawnRows = rows
        }
        // the first round warms up:  the code each press runs, compiled
        if (round > 0) rounds.push(timed)
      }
      const medians = {} as Record<BenchStep, number>
      for (const step of BENCH_STEPS) medians[step] = median(rounds.map((timed) => timed[step]))!
      return { medians, drawnRows, rounds, errors: browser.errors.slice(0, 10) }
    } catch (error) {
      return { error: String(error).slice(0, 300), errors: browser.errors.slice(0, 10) }
    } finally {
      await browser.close()
    }
  }
}

/** The presses timed, in order. */
export const BENCH_STEPS = ["make", "change", "clear"] as const

/** One of `BENCH_STEPS`. */
export type BenchStep = (typeof BENCH_STEPS)[number]

/** How many rows "Make" adds. */
const BENCH_ROWS = 1000

/** How many rounds are timed, after the one that warms up. */
const BENCH_ROUNDS = 5

/** What `BenchMeasure.measure()` found. */
export type BenchResult = {
  profile: PerfProfileName
  rows: number
  rounds: number
  halves: Record<BenchHalf, BenchHalfResult>
}

/** One half's:  each press's median ms, how many rows it drew, and every round's;  `error`, why it couldn't. */
export type BenchHalfResult = {
  medians?: Record<BenchStep, number>
  drawnRows?: number
  rounds?: Record<BenchStep, number>[]
  error?: string
  errors: string[]
}

/**
 * In the page:  press `step`'s button, and time it to the frame that shows what it did;  with the rows drawn then.
 * - The rows are the children of the element that holds them:  the Spell table's own element, or `.bench-rows`.
 * - MUST stay self-contained:  Playwright sends its source.
 */
async function pressAndTime({ step }: { step: string }): Promise<{ ms: number; rows: number }> {
  const find = (root: Document | ShadowRoot, selector: string): Element | null => {
    const it = root.querySelector(selector)
    if (it) return it
    for (const each of root.querySelectorAll("*")) {
      const found = each.shadowRoot && find(each.shadowRoot, selector)
      if (found) return found
    }
    return null
  }
  const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve))
  const holder = find(document, ".bench-rows, list-bench-table")
  const button = find(document, `.bench-${step}`) as HTMLElement | null
  if (!holder || !button) throw new Error(`pressAndTime():  no rows or no ${step} button on the page`)
  const textOf = (row: Element | undefined) => `${row?.shadowRoot?.textContent ?? ""}${row?.textContent ?? ""}`
  let last = -1
  const isDone =
    step === "make"
      ? () => {
          const count = holder.children.length
          const isSteady = count > 0 && count === last
          last = count
          return isSteady
        }
      : step === "change"
        ? () => textOf(holder.children[9]).includes("!!!")
        : () => holder.children.length === 0
  const started = performance.now()
  button.click()
  const limit = started + 30_000
  let shownAt = started
  for (;;) {
    const at = await frame()
    if (isDone()) break
    shownAt = at
    if (performance.now() > limit) {
      throw new Error(`pressAndTime():  ${step} didn't show in 30s:  ${holder.children.length} rows`)
    }
  }
  // make:  the first of the steady frames
  const ms = (step === "make" ? shownAt : performance.now()) - started
  return { ms: Math.round(Math.max(0, ms) * 10) / 10, rows: holder.children.length }
}
