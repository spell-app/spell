import { readFileSync } from "node:fs"
import { resolve } from "node:path"

import { describe, expect, test } from "vite-plus/test"

import { VALUE_HELPERS } from "spell/parser/parser/writers/ReactValues"
import { WRITTEN_BY_THE_WRITER, type NotPortedList } from "spell/parser/parser/writers/ReactWriter"

/**
 * React's not-ported list against the core's method list, `core.declarations.json5`, as Python's test checks Python's
 * (`tests/py/core/tests/test_core_declarations.py`):  nothing the core has is missed.
 * - Each name is written by the React writer (`VALUE_HELPERS`, `WRITTEN_BY_THE_WRITER`),
 *   or on `reactNotPortedYet.json5`, with why.
 * - A name the core gains fails here until it's written, or listed.
 */

/** The core's method list:  see `coreDeclarations.ts`. */
const DECLARATIONS = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "../../../src/core/core.declarations.json5"), "utf8")
) as { statements: Array<{ name?: string; property?: string; type?: string }> }

/** The name a statement declares:  a member's, a class's or a function's. */
const nameOf = (statement: { name?: string; property?: string; type?: string }) =>
  statement.name ?? statement.property ?? statement.type!

/** React's not-ported list:  plain JSON, as Python's is. */
const NOT_PORTED = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "../../../src/parser/writers/reactNotPortedYet.json5"), "utf8")
) as NotPortedList

/** What the React writer writes. */
const WRITTEN = new Set<string>([...Object.keys(VALUE_HELPERS), ...WRITTEN_BY_THE_WRITER])

/** What it doesn't yet, by name. */
const NOT_PORTED_YET = new Set(NOT_PORTED.groups.flatMap((group) => group.names))

describe("reactNotPortedYet.json5", () => {
  test("every name of the core is written by the React writer, or listed as not yet", () => {
    const missing = DECLARATIONS.statements
      .map(nameOf)
      .filter((name) => !WRITTEN.has(name) && !NOT_PORTED_YET.has(name))
    expect(missing, "write them, or add them to reactNotPortedYet.json5").toEqual([])
  })

  test("nothing listed is written already, or gone from the core", () => {
    const names = new Set(DECLARATIONS.statements.map(nameOf))
    expect(
      [...NOT_PORTED_YET].filter((name) => WRITTEN.has(name)),
      "take them off the list"
    ).toEqual([])
    expect(
      [...NOT_PORTED_YET].filter((name) => !names.has(name)),
      "gone from the core:  take them off"
    ).toEqual([])
  })

  test("every group says why", () => {
    for (const group of NOT_PORTED.groups) expect(group.why).toMatch(/\S/)
  })
})
