import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, describe, expect, test } from "vite-plus/test"

/**
 * `spell react export` on the pilot, Spell's own Rest Countries page (epic `back2react` P8):
 * exported again and again into a scratch app, with a hand edit, a clash and its settling between, through the real
 * `spell` command;  then into an app that ships no Spell UI.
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
const PROFILE = `import { SAMPLE_OUTPUT_PROFILE as S } from "spell/parser/parser/writers/SampleOutputProfile"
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
  const args = [SPELL, "react", "export", PILOT, "--output-profile", join(TOP, "profile.ts"), "--app", APP, "--out", OUT]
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
      const conflict = readFileSync(page, "utf8")
      expect(conflict).toMatch(/<<<<<<<[\s\S]*\/\/ by hand[\s\S]*=======[\s\S]*>>>>>>>/)

      // the clash isn't settled:  its base stays, and the same export says the same clash, the file as it was
      const lastExport = readFileSync(base, "utf8")
      expect(lastExport).toContain(`${line} // the last export's`)
      const fourth = exportPilot()
      expect(fourth.printed).toMatch(/clashed\s+features\/public-servers\/pages\/RestCountries\.tsx/)
      expect(fourth.code).toBe(1)
      expect(readFileSync(page, "utf8")).toBe(conflict)
      expect(readFileSync(base, "utf8")).toBe(lastExport)

      // settled by hand in the app's file, the hand's line kept:  the next export merges, and is the base
      const settled = conflict.replace(/<<<<<<<[^\n]*\n([\s\S]*?)=======\n[\s\S]*?>>>>>>>[^\n]*\n/, "$1")
      expect(settled).toContain(`${line} // by hand`)
      writeFileSync(page, settled)
      const fifth = exportPilot()
      expect(fifth.printed).toMatch(/merged\s+features\/public-servers\/pages\/RestCountries\.tsx/)
      expect(fifth.code).toBe(0)
      expect(readFileSync(page, "utf8")).toBe(settled)
      expect(readFileSync(base, "utf8")).toContain(`${line}\n`)
    },
    5 * TIMEOUT
  )
})

describe("spell react export, into an app that ships no Spell UI (`spellUi: false`)", () => {
  test(
    "a Spell UI tag the profile names no component for stops the export, naming it and its page;  nothing is written",
    () => {
      const strict = join(TOP, "strict")
      mkdirSync(join(strict, "app/acme-desk/src"), { recursive: true })
      writeFileSync(join(strict, "profile.ts"), PROFILE.replace("{ ...S,", "{ ...S, spellUi: false,"))
      const args = [SPELL, "react", "export", PILOT, "--output-profile", join(strict, "profile.ts")]
      const run = spawnSync(
        process.execPath,
        [...args, "--app", join(strict, "app"), "--out", join(strict, "out"), "--no-checks"],
        { encoding: "utf8", timeout: TIMEOUT }
      )
      const printed = `${run.stdout}${run.stderr}`
      expect(run.status).not.toBe(0)
      expect(printed).toContain("The React export can't write these yet:")
      expect(printed).toContain(
        `- the tag <ui-select>, in page 'RestCountriesPage', in "<select name="language" aria-label="Names in">":  ` +
          "the profile names no component of the app's for it (`ui`), and the app ships no Spell UI (`spellUi: false`)"
      )
      // the sample profile's own wrapper, `ui.tree`:  the profile's to fix
      expect(printed).toContain("- the profile's ui.tree, Spell UI's <ui-tree> through a wrapper:")
      expect(readdirSync(join(strict, "app/acme-desk/src"))).toEqual([])
      expect(existsSync(join(strict, "out", "bases"))).toBe(false)
    },
    TIMEOUT
  )
})
