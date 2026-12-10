import { describe, expect, it } from "vite-plus/test"

import { ElementFixture } from "spell/test-helpers/ElementFixture"
import type { DOMElement } from "spell/element"

import "spell/ui/components/ui-segment"
import "spell/ui/components/ui-stack"
import "spell/ui/components/ui-modal"
import "spell/ui/components/ui-label"
import "spell/ui/components/ui-icon"
import "spell/ui/components/ui-card"
import "spell/ui/components/ui-breadcrumbs"
import "spell/ui/components/ui-loader"
import "spell/ui/components/ui-reveal"
import "spell/ui/components/ui-shape"
import "spell/ui/components/ui-image"
import "spell/ui/components/ui-statistic"
import "spell/ui/components/ui-step"
import "spell/ui/components/ui-feed"
import "spell/ui/components/ui-comment"
import "spell/ui/components/ui-form"

/****************
 * The shared `opacity` (epic `spell-main` T4):  every tag fades, on its own box, or on its shadow root's top box where
 * it has none;  against its own fade (`disabled`, `loading`), the stronger wins, never the two multiplied
 * (`reset.css`).
 ****************/

/** Render `html`;  returns the element. */
async function render(html: string): Promise<DOMElement> {
  const host = await ElementFixture.render<DOMElement>(html)
  await ElementFixture.settle()
  return host
}

/**
 * The fade drawn on the element:  its own opacity (none where it has no box, `display: contents`) times its shadow
 * root's first top box's.
 */
function drawn(host: Element): number {
  const top = [...host.shadowRoot!.children].find((child) => !["slot", "style", "link"].includes(child.localName))
  const style = getComputedStyle(host)
  const own = style.display === "contents" ? 1 : Number(style.opacity)
  return own * (top ? Number(getComputedStyle(top).opacity) : 1)
}

describe("the shared `opacity`", () => {
  it.each([
    ["a box of its own", `<ui-stack opacity="0.5">x</ui-stack>`, 0.5],
    ["a percentage", `<ui-stack opacity="25%">x</ui-stack>`, 0.25],
    ["no box of its own:  on its top box", `<ui-modal visible opacity="0.5">x</ui-modal>`, 0.5],
    ["anything else:  nothing", `<ui-stack opacity="faint">x</ui-stack>`, 1]
  ])("%s", async (_, html, opacity) => {
    expect(drawn(await render(html))).toBeCloseTo(opacity, 2)
  })

  it.each([
    ["disabled, weaker opacity:  the disabled fade", `<ui-segment opacity="0.8" disabled>x</ui-segment>`, 0.45],
    ["disabled, stronger opacity:  the opacity", `<ui-segment opacity="0.2" disabled>x</ui-segment>`, 0.2],
    ["loading, a box of its own", `<ui-stack opacity="0.5" loading>x</ui-stack>`, 0.45],
    ["disabled alone", `<ui-segment disabled>x</ui-segment>`, 0.45]
  ])("the stronger fade wins:  %s", async (_, html, opacity) => {
    expect(drawn(await render(html))).toBeCloseTo(opacity, 2)
  })

  it.each([
    ["a label", `<ui-label style="opacity: 0.25">New</ui-label>`],
    ["an icon", `<ui-icon name="check" style="opacity: 0.25"></ui-icon>`],
    ["a card", `<ui-card heading="A" style="opacity: 0.25"></ui-card>`],
    ["a card in a group", `<ui-cards><ui-card heading="A" style="opacity: 0.25"></ui-card></ui-cards>`, "ui-card"],
    ["a segment", `<ui-segment style="opacity: 0.25">x</ui-segment>`],
    ["a segment in a group", `<ui-segments><ui-segment style="opacity: 0.25">x</ui-segment></ui-segments>`, "ui-segment"],
    ["a group of segments", `<ui-segments style="opacity: 0.25"><ui-segment>x</ui-segment></ui-segments>`],
    ["a breadcrumb", `<ui-breadcrumbs style="opacity: 0.25"><ui-breadcrumb>A</ui-breadcrumb></ui-breadcrumbs>`],
    ["a loader", `<ui-loader visible inline style="opacity: 0.25"></ui-loader>`],
    ["a reveal", `<ui-reveal style="opacity: 0.25"><span slot="visible">A</span><span slot="hidden">B</span></ui-reveal>`],
    ["a shape", `<ui-shape style="opacity: 0.25"><ui-side>A</ui-side></ui-shape>`],
    ["a group of labels", `<ui-labels style="opacity: 0.25"><ui-label>A</ui-label></ui-labels>`],
    ["a group of icons", `<ui-icons style="opacity: 0.25"><ui-icon name="check"></ui-icon></ui-icons>`],
    ["a group of images", `<ui-images style="opacity: 0.25"><ui-image src="a.png"></ui-image></ui-images>`],
    ["a statistic", `<ui-statistic value="1" style="opacity: 0.25"></ui-statistic>`],
    ["a statistic in a group", `<ui-statistics><ui-statistic value="1" style="opacity: 0.25"></ui-statistic></ui-statistics>`, "ui-statistic"],
    ["a step", `<ui-steps><ui-step title="A" style="opacity: 0.25"></ui-step></ui-steps>`, "ui-step"],
    ["a feed", `<ui-feed style="opacity: 0.25"><ui-event>A</ui-event></ui-feed>`],
    ["an event", `<ui-feed><ui-event style="opacity: 0.25">A</ui-event></ui-feed>`, "ui-event"],
    ["a list of comments", `<ui-comments style="opacity: 0.25"><ui-comment>A</ui-comment></ui-comments>`],
    ["a comment", `<ui-comments><ui-comment style="opacity: 0.25">A</ui-comment></ui-comments>`, "ui-comment"],
    ["a field", `<ui-field style="opacity: 0.25"><input></ui-field>`],
    ["a field in a row", `<ui-fields><ui-field width="4" style="opacity: 0.25"><input></ui-field></ui-fields>`, "ui-field"],
    ["a row of fields", `<ui-fields style="opacity: 0.25"><ui-field><input></ui-field></ui-fields>`]
  ])("`style` opacity fades a tag that draws a box of its own now:  %s", async (_, html, inside?: string) => {
    const host = await render(html)
    expect(drawn(inside ? host.querySelector(inside)! : host)).toBe(0.25)
  })

  it("`style` opacity fades a breadcrumb's section, divider and all:  its element's box", async () => {
    const group = await render(`<ui-breadcrumbs><ui-breadcrumb style="opacity: 0.25">A</ui-breadcrumb></ui-breadcrumbs>`)
    const section = group.querySelector("ui-breadcrumb")!
    expect([getComputedStyle(section).display, getComputedStyle(section).opacity]).toEqual(["block", "0.25"])
  })
})
