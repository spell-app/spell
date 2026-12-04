/**
 * A list's own pace in a place's description (`checkEvery`, `freshFor`, `neverChanges` on a collection, written by a
 * person):  `spell place ingest` writes it in the list's type, under its `it is loaded from` line, so the file reads it
 * back the same.
 */
import { describe, expect, it } from "vite-plus/test"

import { SP } from "spell/parser/spell"
import { spellPartsFor, spellTextOf } from "spell/parser/spell/ingest/PlaceSpell"
import type { CollectionDescription, PlaceDescription } from "spell/parser/spell/ingest/ingest.types"
import { parseSpellProject } from "spell/parser/spell/test"

// the language loads first:  `PlaceSpell` reads its rules as it loads
void SP

/** A web server checked every 5 minutes whose one list, `jobs`, says `own`. */
function placeWith(own: Partial<CollectionDescription>): PlaceDescription {
  return {
    about: { name: "acme", kind: "web server", address: "https://acme.test", checkEvery: 300 },
    canDo: {},
    collections: {
      jobs: {
        type: "job",
        at: "/api/jobs",
        rowsSeen: 0,
        paging: "none",
        fields: { name: { words: "name", type: "text" } },
        ...own
      }
    },
    notes: [],
    spell: []
  } as unknown as PlaceDescription
}

/** `text`'s compiled code, which has no errors. */
function compiledOf(text: string): string {
  const { files } = parseSpellProject([{ path: "/Acme.api.spell", contents: text }])
  expect(files[0]!.errors).toEqual([])
  return files[0]!.compiled
}

describe("spellPartsFor(), a list's own pace", () => {
  it("writes `check it every` and `it is fresh for` under the type's `it is loaded from` line:  the list's alone", () => {
    const text = spellTextOf(spellPartsFor(placeWith({ checkEvery: 30, freshFor: 600 })))
    expect(text).toContain(`\tcheck it every 5 minutes\n`)
    expect(text).toContain(
      [`\tit is loaded from "/api/jobs"`, `\tcheck it every 30 seconds`, `\tit is fresh for 10 minutes`].join("\n")
    )
    const code = compiledOf(text)
    expect(code).toMatch(/^\s*checkedEvery: 300,$/m)
    expect(code).toMatch(/jobs: \{\s*at: "\/api\/jobs",\s*checkedEvery: 30,\s*freshFor: 600\s*\}/)
  })

  it("writes `it never changes`, alone", () => {
    const text = spellTextOf(spellPartsFor(placeWith({ neverChanges: true, checkEvery: 30 })))
    expect(text).toContain([`\tit is loaded from "/api/jobs"`, `\tit never changes`].join("\n"))
    expect(text).not.toContain("every 30 seconds")
    expect(compiledOf(text)).toMatch(/jobs: \{\s*at: "\/api\/jobs",\s*neverChanges: true\s*\}/)
  })

  it("a list with none writes none", () => {
    const text = spellTextOf(spellPartsFor(placeWith({})))
    expect(text).not.toMatch(/^\tit is loaded from .*\n\t(check it|it is fresh|it never)/m)
  })
})
