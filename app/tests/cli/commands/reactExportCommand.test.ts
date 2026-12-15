import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, describe, expect, test } from "vite-plus/test"

/**
 * `spell react export` on the pilot, Spell's own Rest Countries page (epic `back2react` P8):
 * exported twice into a scratch app, with a hand edit between, through the real `spell` command.
 * - The sample profile, plus where the Rest Countries place's reads go.
 * - `--no-checks`:  the scratch app has no checks to run.
 */

/** The kit's `spell` command, run as a person would. */
const SPELL = resolve(dirname(createRequire(import.meta.url).resolve("spell/package.json")), "bin/spell.mjs")

/** The pilot page. */
const PILOT = resolve(import.meta.dirname, "../../../spaces/@spell/examples/PublicServers/RestCountries.spell")

/** The pilot page as written into the app, under its source folder. */
const PAGE = "features/public-servers/pages/RestCountries.tsx"

/** The sample profile, the pilot's place added. */
const PROFILE = `import { SAMPLE_REACT_PROFILE as S } from "spell/parser/parser/writers/SampleReactProfile"
const places = { ...S.data.places, "@spell/examples/PublicServers#rest_countries": { base: "/restcountries" } }
export default { ...S, data: { ...S.data, places } }
`

/** Each `spell` run starts node and loads spell's source:  a few seconds each. */
const TIMEOUT = 120_000

const TOP = mkdtempSync(join(tmpdir(), "react-export-pilot-"))
afterAll(() => rmSync(TOP, { recursive: true, force: true }))
const APP = join(TOP, "app")
const OUT = join(TOP, "out")
const SRC = join(APP, "acme-desk/src")
mkdirSync(SRC, { recursive: true })
writeFileSync(join(TOP, "profile.ts"), PROFILE)

/** `spell react export` of the pilot:  its exit code and what it printed. */
function exportPilot(): { code: number | null; printed: string } {
  const args = [SPELL, "react", "export", PILOT, "--profile", join(TOP, "profile.ts"), "--app", APP, "--out", OUT]
  const run = spawnSync(process.execPath, [...args, "--no-checks"], { encoding: "utf8", timeout: TIMEOUT })
  return { code: run.status, printed: `${run.stdout}${run.stderr}` }
}

describe("spell react export, the pilot twice", () => {
  test(
    "a hand edit between is merged;  a clash is left as conflict markers, reported, and fails",
    () => {
      const first = exportPilot()
      expect(first.printed).toMatch(/written\s+features\/public-servers\/pages\/RestCountries\.tsx/)
      expect(first.code).toBe(0)

      const page = join(SRC, PAGE)
      writeFileSync(page, `// a hand edit\n${readFileSync(page, "utf8")}`)
      const second = exportPilot()
      expect(second.printed).toMatch(/merged\s+features\/public-servers\/pages\/RestCountries\.tsx/)
      expect(second.code).toBe(0)
      expect(readFileSync(page, "utf8")).toMatch(/^\/\/ a hand edit\nimport /)

      // the same line changed by hand, and (through its kept base) by the export
      const base = join(OUT, "bases", PAGE)
      const line = readFileSync(base, "utf8").split("\n")[0]!
      writeFileSync(base, readFileSync(base, "utf8").replace(line, `${line} // the last export's`))
      writeFileSync(page, readFileSync(page, "utf8").replace(line, `${line} // by hand`))
      const third = exportPilot()
      expect(third.printed).toMatch(/clashed\s+features\/public-servers\/pages\/RestCountries\.tsx/)
      expect(third.printed).toContain("1 file(s) clashed with hand edits")
      expect(third.code).toBe(1)
      expect(readFileSync(page, "utf8")).toMatch(/<<<<<<<[\s\S]*\/\/ by hand[\s\S]*=======[\s\S]*>>>>>>>/)
    },
    3 * TIMEOUT
  )
})
