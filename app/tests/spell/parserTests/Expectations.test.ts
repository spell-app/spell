import { describe, test, expect } from "vite-plus/test"

import { parseSpellProject } from "spell/parser/spell/test"
import { loadFixtureProject } from "spell/app/spaces/test"

/**
 * `expectedAfter()` on a whole frozen project:  quick enough to ask on every keystroke.
 * - What it expects, rule by rule:  spell-parser's own `Expectations.test.ts`.
 */
describe("expectedAfter()", () => {
  test("quick enough for every keystroke, on every line of Solitaire", () => {
    const project = parseSpellProject(loadFixtureProject("@spell/examples/Solitaire"))
    let calls = 0
    // its own CPU time, never the clock's:  on a busy machine the clock counts the time it waits for a core too
    const start = process.cpuUsage()
    for (const file of project.files) {
      for (const line of file.contents.split("\n")) {
        const words = line.trim().split(/\s+/).filter(Boolean)
        for (let count = 1; count <= words.length; count++) {
          file.scope.parser!.expectedAfter(words.slice(0, count).join(" "), "statement", file.scope)
          calls++
        }
      }
    }
    const { user, system } = process.cpuUsage(start)
    const average = (user + system) / 1000 / calls
    // ~0.2 msec each when written, ~0.6 alone today;  WITHOUT `Expectations.memoized()` it was ~9 msec, and over a
    // second at worst:  5 still catches that, and leaves room for the whole suite's load (2.3 msec under it, epic
    // `language` J176) and a shared CI runner's
    expect(average).toBeLessThan(5)
    // the AVERAGE is the guard:  the whole loop takes ~1s here but over 5s on a busy CI runner
  }, 30_000)
})
