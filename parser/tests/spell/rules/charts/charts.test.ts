import { describe, expect, test } from "vite-plus/test"
import { describeWarnings, unitTestModuleRules } from "spell/parser/spell/test"
import { spellParser } from "spell/parser/spell"
import { core } from "spell/parser/core"

describe("testing spell module charts", () => {
  unitTestModuleRules(spellParser, "charts", core.resetRuntime)

  describe("warnings", () => {
    /** Warnings in `lines`, parsed as a block in a fresh scope. */
    const warningsIn = (lines: string[], scopeName: string) =>
      describeWarnings(spellParser.getScope(scopeName).parse(lines.join("\n"), "block"))

    test("a negative carried along a list:  `not` is its own item's (epic `ui-chart` P2)", () => {
      const lines = [
        "a sales report is a chart",
        "\ta line with the total of amount for each month",
        "\t\tit is not dashed, smooth"
      ]
      expect(warningsIn(lines, "chart-negative-carried")).toEqual([
        '3:2 "is not dashed" says "not" for itself only, so "smooth" is still on.  To make that clear, write "smooth" first, then "is not dashed"'
      ])
    })
  })
})
