import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, test } from "vite-plus/test"

import { SITE_PAGE_FIELDS, SitePageFields, type SitePageLayout } from "spell/app/app/pages/SitePageFields"

/** Each field's name, in the file's order. */
const names = (layout: SitePageLayout) => layout.fields.map(({ name }) => name)

/**
 * The site editor's pane's fields, read from the editor's own `SitePage.editor.spell` (epic `system-page` P6, Q19).
 */
describe("SitePageFields", () => {
  /** The editor's own files, as they're written. */
  const own = (name: string) =>
    readFileSync(path.join(import.meta.dirname, "../../../spaces/@spell/editor/spell-editor", name), "utf8")

  test("the editor's own file:  every field the pane writes, state split off for the header", () => {
    const layout = SitePageFields.of(own("SitePage.editor.spell"))!
    expect(names(layout)).toEqual(["name", "title", "address", "parameters", "live", "state"])
    expect(layout.leftOut).toEqual([])
    const header = SitePageFields.markupOf(layout, ["state"])
    expect(header).toMatch(/^<ui-property name="state" label="State" as="select"/)
    expect(header).not.toContain("options=")
    expect(layout.values).toEqual({ state: ["old", "new", "mocked", "built"] })
    const form = SitePageFields.markupOf(layout, ["name", "title", "address", "live", "parameters"])
    expect(form).not.toContain('name="state"')
    expect(form.split("\n<ui-property").length).toBe(5)
    expect(form).toContain(
      'description="The page\'s name as people see it:  on links to it, on its browser tab, and on its card here."'
    )
  })

  test("its Spanish copy:  the same fields, by the editor's Spanish name", () => {
    const layout = SitePageFields.of(own("SitePage.editor.es.spell"), SitePageFields.editorNameFor("es"))!
    expect(names(layout)).toEqual(["name", "title", "address", "parameters", "live", "state"])
    expect(SitePageFields.markupOf(layout, ["title"])).toContain('label="Título"')
  })

  test("a field the editor can't write is left out, and said", () => {
    const layout = SitePageFields.of(
      '<property-editor "site page">\n\t<ui-property name="title" label="Title" />\n\t<ui-property name="colour" />\n</property-editor>\n'
    )!
    expect(names(layout)).toEqual(["title"])
    expect(layout.leftOut).toEqual(["colour"])
    expect(SitePageFields.markupOf(layout, ["state"])).toBe("")
  })

  test("a field over several lines, or with an end tag", () => {
    const layout = SitePageFields.of(
      [
        '<property-editor "site page">',
        '\t<ui-property name="name"',
        '\t\tdescription="What Spell calls it." />',
        '\t<ui-property name="live" label="Live"></ui-property>',
        "</property-editor>"
      ].join("\n")
    )!
    expect(names(layout)).toEqual(["name", "live"])
    expect(SitePageFields.markupOf(layout, ["name"])).toContain('description="What Spell calls it." />')
  })

  test("missing or broken:  nothing, so the pane draws its form as before", () => {
    expect(SitePageFields.of(undefined)).toBeUndefined()
    expect(SitePageFields.of("# nothing here\n")).toBeUndefined()
    expect(SitePageFields.of('<property-editor "card">\n\t<ui-property name="title" />\n</property-editor>\n')).toBe(
      undefined
    )
    expect(
      SitePageFields.of('<property-editor "site page">\n\t<ui-property name="colour" />\n</property-editor>\n')
    ).toBeUndefined()
  })

  test("the pane's form:  the file's fields, State in the header;  a dialog only its name", () => {
    const layout = SitePageFields.of(own("SitePage.editor.spell"))
    const page = SitePageFields.formFor(layout, "page")
    expect(page.byLabel).toBe(false)
    expect(page.names).toEqual(["name", "title", "address", "parameters", "live", "state"])
    expect(page.markup).not.toContain('name="state"')
    expect(page.stateMarkup).toMatch(/^<ui-property inline name="state" label="State" as="select"/)
    const dialog = SitePageFields.formFor(layout, "dialog")
    expect(dialog.names).toEqual(["name"])
    expect(dialog.stateMarkup).toBe("")
  })

  test("the file missing or broken:  the form as before it, a page's six fields by their labels", () => {
    for (const broken of [undefined, SitePageFields.of("# nothing here\n")]) {
      expect(SitePageFields.formFor(broken, "page")).toEqual({
        names: [...SITE_PAGE_FIELDS],
        byLabel: true,
        markup: "",
        stateMarkup: ""
      })
      expect(SitePageFields.formFor(broken, "sidebar").names).toEqual(["name"])
    }
  })

  test("one column at the pane's usual 320px;  two from 440px on", () => {
    expect(SitePageFields.columnsFor(0)).toBe(1)
    expect(SitePageFields.columnsFor(292)).toBe(1)
    expect(SitePageFields.columnsFor(439.5)).toBe(1)
    expect(SitePageFields.columnsFor(440)).toBe(2)
    expect(SitePageFields.columnsFor(800)).toBe(2)
  })
})
