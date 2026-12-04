/**
 * How often ONE list is read again, said one step in under its line (`ListPace`):  `check it every 30 seconds`,
 * `it is fresh for 10 minutes`, `it never changes`.
 * - Under a list's line, a thing's, or a list under each thing, the line is that list's alone;  the place's own line
 *   stays every other list's.
 * - Before, such a line one step in set the WHOLE place's pace, quietly:  it no longer does.
 */
import { describe, expect, test } from "vite-plus/test"

import { parseSpellProject } from "spell/parser/spell/test"

/** A project of these lines:  its one file's errors and compiled code. */
function compiled(lines: readonly string[], path = "/A.spell") {
  return parseSpellProject([{ path, contents: `${lines.join("\n")}\n` }]).files[0]!
}

/** The types the place's lines name. */
const TYPES = [
  `a server status is a thing`,
  `\tits "ok" is yes or no`,
  `a revision is a thing`,
  `\tits "file" is a revision file`,
  `a revision file is a thing`,
  `\tits "text" is text`
]

describe("a list's own pace, one step in under its line", () => {
  test("each list's line is its own;  the place's stays the place's", () => {
    const { errors, compiled: code } = compiled([
      `acme is a web server at "https://acme.test"`,
      `\tcheck it every 5 minutes`,
      `\tthe server status lives at "/api/status"`,
      `\t\tcheck it every 30 seconds`,
      `\trevisions live at "/api/revisions"`,
      `\t\tit is fresh for 10 minutes`,
      `\ta revision's file lives at "/api/revisions/{id}/content"`,
      `\t\tit never changes`,
      ...TYPES
    ])
    expect(errors).toEqual([])
    expect(code).toMatch(/^\s*checkedEvery: 300,$/m)
    expect(code).toMatch(/serverStatuses: \{\s*at: "\/api\/status",\s*isOne: true,\s*checkedEvery: 30\s*\}/)
    expect(code).toMatch(/revisions: \{ at: "\/api\/revisions", freshFor: 600 \}/)
    expect(code).toContain(`listsUnderPace: { revisions: { file: { neverChanges: true } } }`)
    // none of them is the place's
    expect(code).not.toMatch(/^\s*(freshFor|neverChanges):/m)
  })

  test("the old trap:  a line under a list no longer sets the whole place's pace", () => {
    const { errors, compiled: code } = compiled([
      `acme is a web server at "https://acme.test"`,
      `\trevisions live at "/api/revisions"`,
      `\t\tcheck it every 7 seconds`,
      ...TYPES.slice(2)
    ])
    expect(errors).toEqual([])
    expect(code).toMatch(/revisions: \{ at: "\/api\/revisions", checkedEvery: 7 \}/)
    expect(code).not.toMatch(/^\s*checkedEvery: 7,?$/m)
  })

  test("`check it once a day at 5am` under a list is the list's too", () => {
    const { errors, compiled: code } = compiled([
      `acme is a web server at "https://acme.test"`,
      `\tcheck it every 5 minutes`,
      `\trevisions live at "/api/revisions"`,
      `\t\tcheck it once a day at 5am`,
      ...TYPES.slice(2)
    ])
    expect(errors).toEqual([])
    expect(code).toMatch(/checkedEvery: 86400,\s*checkedAt: \{ hour: 5, minute: 0 \}/)
    expect(code).toMatch(/^\s*checkedEvery: 300,$/m)
  })

  test("`it never changes` under the place's own line is every list's", () => {
    const { errors, compiled: code } = compiled([
      `acme is a web server at "https://acme.test"`,
      `\tit never changes`,
      `\trevisions live at "/api/revisions"`,
      ...TYPES.slice(2)
    ])
    expect(errors).toEqual([])
    expect(code).toMatch(/^\s*neverChanges: true,?$/m)
  })

  test("the same in Spanish:  `nunca cambia`, `se revisa cada`, `está al día durante`", () => {
    const { errors, compiled: code } = compiled(
      [
        `acme es un servidor web en "https://acme.test"`,
        `\tse revisa cada 5 minutos`,
        `\tel estado del servidor está en "/api/status"`,
        `\t\tse revisa cada 30 segundos`,
        `\tlas revisiones están en "/api/revisions"`,
        `\t\testá al día durante 10 minutos`,
        `\tel archivo de una revisión está en "/api/revisions/{id}/content"`,
        `\t\tnunca cambia`,
        `un estado del servidor es una cosa`,
        `\tsu "ok" es sí o no`,
        `una revisión es una cosa`,
        `\tsu "archivo" es un archivo de revisión`,
        `un archivo de revisión es una cosa`,
        `\tsu "texto" es texto`
      ],
      "/A.es.spell"
    )
    expect(errors).toEqual([])
    expect(code).toMatch(/^\s*checkedEvery: 300,$/m)
    expect(code).toMatch(/isOne: true,\s*checkedEvery: 30/)
    expect(code).toMatch(/freshFor: 600 \}/)
    expect(code).toMatch(/listsUnderPace: \{ revisiones: \{ archivo: \{ neverChanges: true \} \} \}/)
    expect(code).not.toMatch(/^\s*(freshFor|neverChanges):/m)
  })
})
