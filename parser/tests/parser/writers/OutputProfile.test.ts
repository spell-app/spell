import { describe, expect, test } from "vite-plus/test"

import { defineOutputProfile, type OutputProfile } from "spell/parser/parser/writers/OutputProfile"
import { SAMPLE_OUTPUT_PROFILE } from "spell/parser/parser/writers/SampleOutputProfile"

/**
 * `OutputProfile`:  a type a profile kept outside Spell is checked against.
 * - `@ts-expect-error` lines are the checks:  `yarn ts` fails when a wrong profile stops being an error.
 */
describe("defineOutputProfile()", () => {
  test("gives its profile back as it is", () => {
    expect(defineOutputProfile(SAMPLE_OUTPUT_PROFILE)).toBe(SAMPLE_OUTPUT_PROFILE)
  })

  test("a profile with a field Spell doesn't know, or a wrong value, is a type error", () => {
    const profile: OutputProfile = SAMPLE_OUTPUT_PROFILE
    // @ts-expect-error -- `export` is "default function" or "named function"
    const badExport: OutputProfile = { ...profile, app: { ...profile.app, page: { ...profile.app.page, export: "class" } } }
    // @ts-expect-error -- no `colour` in a profile
    const unknownField: OutputProfile = { ...profile, colour: "blue" }
    // @ts-expect-error -- `data.idType` is "number" or "string"
    const badIdType: OutputProfile = { ...profile, data: { ...profile.data, idType: "uuid" } }
    // @ts-expect-error -- a profile with no `layout`
    defineOutputProfile({ ...profile, layout: undefined })
    expect([badExport, unknownField, badIdType]).toHaveLength(3)
  })
})
