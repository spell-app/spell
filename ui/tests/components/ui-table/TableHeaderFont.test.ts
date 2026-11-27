import { describe, expect, test } from "vite-plus/test"

import { TableHeaderFont } from "spell/ui/components/ui-table/TableHeaderFont"

describe("TableHeaderFont.tokensOf()", () => {
  test("the shared font's words, as the header cells' custom properties", () => {
    expect(TableHeaderFont.tokensOf("typewriter all-caps 11")).toEqual({
      "--_table-header-font-family": "var(--ui-font-family-typewriter)",
      "--_table-header-text-transform": "uppercase",
      "--_table-header-font-size": "11px"
    })
    expect(TableHeaderFont.tokensOf("bold italic underline 12/16")).toEqual({
      "--_table-header-font-weight": "var(--ui-font-weight-bold)",
      "--_table-header-font-style": "italic",
      "--_table-header-text-decoration": "underline 0.06em",
      "--_table-header-font-size": "12px",
      "--_table-header-line-height": "16px"
    })
  })

  test("one family at a time, as the shared font's:  code first, then headline ... typewriter", () => {
    expect(TableHeaderFont.tokensOf("typewriter code")["--_table-header-font-family"]).toBe(
      "var(--ui-font-family-mono)"
    )
    expect(TableHeaderFont.tokensOf("serif headline")["--_table-header-font-family"]).toBe(
      "var(--ui-font-family-heading)"
    )
  })

  test("no words, none;  every one it sets is in TOKENS", () => {
    expect(TableHeaderFont.tokensOf(undefined)).toEqual({})
    const all = TableHeaderFont.tokensOf("heavy italic serif title-caps strikethrough 10/14")
    for (const name of Object.keys(all)) expect(TableHeaderFont.TOKENS).toContain(name)
  })
})
