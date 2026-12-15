import { describe, expect, test } from "vite-plus/test"

import { defineReactProfile, type ReactProfile } from "spell/parser/parser/writers/ReactProfile"
import { SAMPLE_REACT_PROFILE } from "spell/parser/parser/writers/SampleReactProfile"

/**
 * `ReactProfile`:  a type a profile kept outside Spell is checked against.
 * - `@ts-expect-error` lines are the checks:  `yarn ts` fails when a wrong profile stops being an error.
 */
describe("defineReactProfile()", () => {
  test("gives its profile back as it is", () => {
    expect(defineReactProfile(SAMPLE_REACT_PROFILE)).toBe(SAMPLE_REACT_PROFILE)
  })

  test("a profile with a field Spell doesn't know, or a wrong value, is a type error", () => {
    const profile: ReactProfile = SAMPLE_REACT_PROFILE
    // @ts-expect-error -- `export` is "default function" or "named function"
    const badExport: ReactProfile = { ...profile, app: { ...profile.app, page: { ...profile.app.page, export: "class" } } }
    // @ts-expect-error -- no `colour` in a profile
    const unknownField: ReactProfile = { ...profile, colour: "blue" }
    // @ts-expect-error -- `data.idType` is "number" or "string"
    const badIdType: ReactProfile = { ...profile, data: { ...profile.data, idType: "uuid" } }
    // @ts-expect-error -- a profile with no `layout`
    defineReactProfile({ ...profile, layout: undefined })
    expect([badExport, unknownField, badIdType]).toHaveLength(3)
  })
})
