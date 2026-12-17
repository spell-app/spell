/// <reference types="node" />

import { beforeAll, describe, expect, it } from "vite-plus/test"

import { StaticRender } from "spell/ui/static"
import { UIItem } from "spell/ui/components/ui-item/UIItem"
import { UIDropdown } from "spell/ui/components/ui-dropdown/UIDropdown"

/**
 * `<ui-dropdown>` in a static server render (`spell/ui/static`):  the combobox, the menu CLOSED but its rows rendered
 * from the `<ui-item>` children (their text is in the page), and the value as hidden inputs.
 */
describe("<ui-dropdown> static render", () => {
  beforeAll(() => {
    StaticRender.define(UIDropdown, UIItem)
  })

  it("renders every row in a closed popover menu, the chosen one active, the items dropped", () => {
    const html = StaticRender.fragment(
      `<ui-dropdown selection placeholder="Gender" value="f">` +
        `<ui-item value="m">Male</ui-item><ui-item value="f">Female</ui-item></ui-dropdown>`
    )
    expect(html).toMatch(/^<div [^>]*class="ui selection dropdown"/)
    expect(html).toMatch(/<button [^>]*role="combobox"[^>]*aria-expanded="false"/)
    expect(html).toMatch(/<span [^>]*class="text"[^>]*>Female<\/span>/)
    const menu = html.match(/<div [^>]*role="listbox"[^>]*>/)?.[0] ?? ""
    expect(menu).toContain(`popover="manual"`)
    const rows = html.match(/<div [^>]*role="option"[^>]*>.*?<\/div>/g)!
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatch(/aria-selected="false"[^>]*><span class="text">Male<\/span>/)
    expect(rows[1]).toMatch(/class="item active"[^>]*aria-selected="true"[^>]*><span class="text">Female/)
    expect(html).not.toContain("<ui-")
    expect(html).not.toContain("<slot")
  })

  it("renders headers and dividers in place", () => {
    const html = StaticRender.fragment(
      `<ui-dropdown label="File"><ui-item kind="header">Recent</ui-item><ui-item>New</ui-item>` +
        `<ui-item kind="divider"></ui-item><ui-item>Quit</ui-item></ui-dropdown>`
    )
    expect(html).toMatch(
      /<div class="header" role="presentation">Recent<\/div><div [^>]*role="option"[^>]*>.*New.*<\/div><hr class="divider"/
    )
  })

  it("draws its groups, named by their headings, and its footer into the closed menu", () => {
    const html = StaticRender.fragment(
      `<ui-dropdown selection columns="2" placeholder="Produce">` +
        `<ui-item-group><ui-item-header>Fruits</ui-item-header><ui-item>Apple</ui-item></ui-item-group>` +
        `<ui-item-group><ui-item-header>Vegetables</ui-item-header><ui-item>Carrot</ui-item></ui-item-group>` +
        `<b slot="footer">Add produce</b></ui-dropdown>`
    )
    expect(html).toMatch(/^<div [^>]*class="ui selection two column dropdown/)
    const groups = html.match(/<div class="group" role="group" aria-labelledby="([^"]+)">/g)!
    expect(groups).toHaveLength(2)
    for (const [index, heading] of ["Fruits", "Vegetables"].entries()) {
      const id = groups[index]!.match(/aria-labelledby="([^"]+)"/)![1]
      expect(html).toContain(`<div id="${id}" class="header" role="presentation">${heading}</div>`)
    }
    expect(html).toMatch(/Fruits<\/div><div [^>]*role="option"[^>]*>.*Apple/)
    expect(html).toMatch(/<div class="listbox" [^>]*role="listbox"[^>]*>.*<\/div><div class="footer">.*Add produce/)
    expect(html.indexOf("Add produce")).toBeGreaterThan(html.indexOf("Carrot"))
    expect(html).not.toContain("<ui-")
  })

  it("submits its value without JS:  one hidden input per value, the host's id on the combobox", () => {
    const html = StaticRender.fragment(
      `<ui-dropdown id="skills" multiple selection name="skills" value="css,html">` +
        `<ui-item value="css">CSS</ui-item><ui-item value="html">HTML</ui-item><ui-item value="js">JS</ui-item>` +
        `</ui-dropdown>`
    )
    expect(html.match(/<input [^>]*type="hidden"[^>]*>/g)).toEqual([
      `<input type="hidden" name="skills" value="css">`,
      `<input type="hidden" name="skills" value="html">`
    ])
    expect(html).toMatch(/<span class="ui label" part="label">CSS/)
    expect(html).toMatch(/<button [^>]*id="skills"/)
    expect(html.match(/^<div [^>]*>/)?.[0]).not.toContain(` id=`)
    expect(html).not.toContain("data-ui-control")
  })

  it("renders an open dropdown's menu as a plain (non-popover) menu under its active root", () => {
    const html = StaticRender.fragment(`<ui-dropdown open label="Menu"><ui-item>One</ui-item></ui-dropdown>`)
    expect(html).toMatch(/^<div [^>]*class="ui active dropdown"/)
    expect(html.match(/<div [^>]*role="listbox"[^>]*>/)?.[0]).not.toContain("popover")
  })

  it("projects a rich item's markup into its row, text beside its elements too", () => {
    // the unowned item renders a `<span>` on a server, the stand-in DOM element the row's slot receives (seo plan, I20)
    const html = StaticRender.fragment(
      `<ui-dropdown label="Pick"><ui-item value="a"><b>Bold</b> one</ui-item></ui-dropdown>`
    )
    expect(html).toMatch(
      /<div [^>]*role="option"[^>]*><span [^>]*data-ui="item"[^>]*><b [^>]*>Bold<\/b> one<\/span><\/div>/
    )
  })
})
