/**
 * Tests of `BlockAnchors.js`:  which elements are a page's major blocks, their anchors, and finding a block again
 * after its page changed.  On linkedom, as the runtime runs it on the live page.
 */
import { parseHTML } from "linkedom"
import { describe, expect, test } from "vite-plus/test"

import {
  anchorOf,
  blocksIn,
  excerptOf,
  findBlock,
  kindOf,
  offsetIn,
  pageHeadIn,
  quoteIn,
  targetOf,
  textOf
} from "spell/epic/tools/BlockAnchors.js"

/** A guide:  a list before any section, a section with two tables, an aside and a code block, a nested section. */
const PAGE = `<main class="spell-doc-main">
  <ui-sticky class="spell-h1"><header class="spell-page-head"><h1>Page</h1><ul><li>crumb</li></ul></header></ui-sticky>
  <ul><li>before any section</li></ul>
  <ui-section id="memory" label="2. Memory">
    <p>Text.</p>
    <ui-table><table><tr><td>Name</td><td>Size</td></tr></table></ui-table>
    <ui-table id="sizes"><table><tr><td>Kind</td></tr></table></ui-table>
    <ui-table><table><tr><td>Third</td></tr></table></ui-table>
    <ui-accordion class="spell-aside"><ui-title>Why</ui-title><ui-content><ui-table><table></table></ui-table></ui-content></ui-accordion>
    <ui-accordion class="spell-code"><ui-title>Code</ui-title><ui-content><pre><code>x</code></pre></ui-content></ui-accordion>
    <spell-notes for="memory"><spell-note><ul><li>a note's list</li></ul></spell-note></spell-notes>
    <ui-section id="deep" label="2.1 Deep"><ui-message>Careful</ui-message></ui-section>
  </ui-section>
</main>`

/** `PAGE`'s main, parsed. */
function mainOf(html = PAGE) {
  return parseHTML(`<!doctype html><html><body>${html}</body></html>`).document.querySelector("main")!
}

describe("blocksIn()", () => {
  test("the OUTERMOST blocks only:  not a table in an aside, code in its accordion, the header's or a note's list", () => {
    const main = mainOf()
    expect(blocksIn(main).map((block: Element) => `${kindOf(block)} ${anchorOf(block, main)}`)).toEqual([
      "list page#list-1",
      "section memory",
      "table memory#table-1",
      "table sizes",
      "table memory#table-3",
      "aside memory#aside-1",
      "code memory#code-1",
      "section deep",
      "message deep#message-1"
    ])
  })
})

describe("excerptOf()", () => {
  test("a section's title;  else the block's text, white space squashed", () => {
    const main = mainOf()
    expect(excerptOf(main.querySelector("#memory"))).toBe("2. Memory")
    expect(excerptOf(main.querySelector("ui-table"))).toBe("Name Size")
  })
})

describe("findBlock()", () => {
  test("by id, by position, and the page header for the page", () => {
    const main = mainOf()
    expect(findBlock(main, { anchor: "sizes" })).toMatchObject({ block: { id: "sizes" }, exact: true })
    const third = findBlock(main, { anchor: "memory#table-3", excerpt: "Third" })
    expect([excerptOf(third.block), third.exact]).toEqual(["Third", true])
    expect(findBlock(main, { anchor: "page" }).block.localName).toBe("ui-sticky")
  })

  test("a block that MOVED is found by its excerpt;  one whose text changed by its place;  else its section", () => {
    const moved = mainOf(
      PAGE.replace("<p>Text.</p>", "<p>Text.</p><ui-table><table><tr><td>New</td></tr></table></ui-table>")
    )
    const found = findBlock(moved, { anchor: "memory#table-1", excerpt: "Name Size" })
    expect([anchorOf(found.block, moved), found.exact]).toEqual(["memory#table-2", false])
    const changed = findBlock(mainOf(), { anchor: "memory#table-1", excerpt: "Name Size Unit" })
    expect([excerptOf(changed.block), changed.exact]).toEqual(["Name Size", false])
    const gone = findBlock(mainOf(), { anchor: "memory#steps-1", excerpt: "x" })
    expect([gone.block.id, gone.exact]).toEqual(["memory", false])
    expect(findBlock(mainOf(), { anchor: "nowhere" })).toEqual({ block: null, exact: false })
  })

  test("a dialog's block showing something else is NOT the comment's:  its content was swapped (I508)", () => {
    // one dialog, its content swapped for each example it shows ("Show me");  each example's code is `page#table-1`
    const main =
      mainOf(`<main><ui-sticky class="spell-h1"><header class="spell-page-head"><h1>Page</h1></header></ui-sticky>
      <dialog><ui-table><table><tr><td>Example two</td></tr></table></ui-table></dialog></main>`)
    const showing = findBlock(main, { anchor: "page#table-1", excerpt: "Example two" })
    expect([excerptOf(showing.block), showing.exact]).toEqual(["Example two", true])
    expect(findBlock(main, { anchor: "page#table-1", excerpt: "Example one" })).toEqual({ block: null, exact: false })
  })
})

describe("blocksIn() on an epic page", () => {
  test("the Overview, items, a phase's fields, the summary, Overview prose;  never the log or a status card", () => {
    const main = mainOf(`<main><epic-page>
      <epic-overview id="overview"><epic-summary>Lets Owen work.</epic-summary>
        <epic-section id="o1" title="What works"><p>One.</p><p>Two.</p></epic-section></epic-overview>
      <epic-section id="questions"><epic-item id="q3" title="Which file?"><p>Body <ul><li>x</li></ul></p>
        <epic-status slot="status"><p>Underway</p></epic-status></epic-item></epic-section>
      <epic-section id="phases"><epic-phase id="p3" title="Notes"><epic-field name="symptom">No way.</epic-field>
        <epic-field name="goal"><ul><li>a</li></ul></epic-field></epic-phase></epic-section>
      <epic-section id="log"><epic-event>P3 done</epic-event></epic-section>
    </epic-page></main>`)
    // the Overview as a whole (epic `epic-engine` I55), and the blocks inside it, each its own
    expect(blocksIn(main).map((block: Element) => `${kindOf(block)} ${anchorOf(block, main)}`)).toEqual([
      "overview overview",
      "summary overview#summary-1",
      "prose o1#prose-1",
      "prose o1#prose-2",
      "item q3",
      "field p3#field-1",
      "field p3#field-2"
    ])
    expect(excerptOf(main.querySelector("#q3"))).toBe("Which file?")
    // the Overview's:  none, it has its id
    expect(excerptOf(main.querySelector("#overview"))).toBe("")
  })

  test("updates (`<epic-update at>`):  their own blocks, in a phase, an item or an Overview part;  never a bare label", () => {
    const main = mainOf(`<main><epic-page>
      <epic-overview id="overview"><epic-section id="o1" title="What works"><p>One.</p>
        <epic-update at="2026-10-11 09:00" summary="One changed"><p>Why <ul><li>x</li></ul></p></epic-update>
        </epic-section></epic-overview>
      <epic-section id="questions"><epic-item id="q3"><span slot="title">Which? <epic-update phase="1"></epic-update></span>
        <p>Body</p><epic-update at="2026-10-11 09:05" summary="Body changed"><p>Because.</p></epic-update></epic-item>
      </epic-section>
      <epic-section id="phases"><epic-phase id="p3" title="Notes"><epic-field name="goal">Win.</epic-field>
        <epic-update at="2026-10-11 10:00" summary="Split"><p>Split it.</p></epic-update></epic-phase></epic-section>
    </epic-page></main>`)
    expect(blocksIn(main).map((block: Element) => `${kindOf(block)} ${anchorOf(block, main)}`)).toEqual([
      "overview overview",
      "prose o1#prose-1",
      "update o1#update-1",
      "item q3",
      "update q3#update-1",
      "field p3#field-1",
      "update p3#update-1"
    ])
    const split = main.querySelector("#p3 > epic-update")!
    expect(excerptOf(split)).toBe("Split it.")
    expect(findBlock(main, { anchor: "p3#update-1", excerpt: "Split it." })).toEqual({ block: split, exact: true })
  })
})

describe("offsetIn() and quoteIn()", () => {
  test("a quote found again by its offset, where the block says it twice;  added content never counts", () => {
    const main = mainOf(`<main><ui-section id="s"><p>the inbox file,  then
      <b>the inbox</b> file again</p><div data-spell-added>the inbox file</div></ui-section></main>`)
    const paragraph = main.querySelector("p")!
    const bold = main.querySelector("b")!.firstChild!
    const offset = offsetIn(paragraph, bold, 0)
    expect(offset).toBe(21)
    const second = quoteIn(paragraph, "the inbox  file", offset)!
    expect([second.start[0], second.start[1], second.end[0].textContent, second.end[1]]).toEqual([
      bold,
      0,
      " file again",
      5
    ])
    expect(quoteIn(paragraph, "the inbox file", 0)!.start).toEqual([paragraph.firstChild, 0])
    expect(quoteIn(paragraph, "not there", 0)).toBeNull()
    expect(textOf(main.querySelector("ui-section"))).toBe("the inbox file, then the inbox file again")
  })

  // epic `epic-engine` T107:  a quote running out of a `<code>` had no space there, and was never found
  test("a quote across inline elements, as a selection gives it:  no space where an element ends", () => {
    const main = mainOf(
      `<main><ul><li><b><code>&lt;ui-input&gt;</code>'s <code>action</code></b>: an attribute</li></ul></main>`
    )
    const item = main.querySelector("li")!
    const [first, second] = Array.from(main.querySelectorAll("code"), (code) => code.firstChild!)
    const found = quoteIn(item, "<ui-input>'s action", 0)!
    expect([found.start[0], found.start[1], found.end[0], found.end[1]]).toEqual([first, 0, second, 6])
    // a real space after an element stays a space:  never "inputs" from "input s"
    expect(quoteIn(item, "<ui-input>'saction", 0)).toBeNull()
  })
})

describe("targetOf()", () => {
  test("the id a link lands on:  the block's or its section's;  none for the page", () => {
    expect([targetOf("sizes"), targetOf("memory#table-2"), targetOf("page#list-1"), targetOf("page")]).toEqual([
      "sizes",
      "memory",
      "",
      ""
    ])
  })
})

// epic `epic-engine` P2 (T3):  Epic UI's pages, in Spell UI's page shape, take comments too
describe("a component set's page (Epic UI's, in Spell UI's page shape)", () => {
  /** An Epic UI page's `main`:  its masthead, then its body's article of sections, a table and live examples. */
  const SITE = `<main id="main" class="site-main">
    <ui-segment appearance="vertical" class="site-masthead"><ui-container>
      <ui-menu class="site-page-links"><ui-item link="x">Code</ui-item></ui-menu>
      <ui-header level="1" class="site-title">&lt;epic-item&gt;<ui-header>One item</ui-header></ui-header>
    </ui-container></ui-segment>
    <ui-container class="site-body"><article class="site-article">
      <p class="lede">What it is.</p>
      <ui-section id="1-example" label="1. Example">
        <ul><li>Click a line.</li></ul>
        <epic-item id="q21" title="A question"><p>Body.</p></epic-item>
      </ui-section>
      <ui-section id="4-attributes" label="4. Attributes">
        <ui-table><table><tr><td>open</td></tr></table></ui-table>
      </ui-section>
    </article></ui-container>
  </main>`

  test("its masthead is the page header (the page's comments), never content;  its sections, lists, tables and examples are blocks", () => {
    const main = mainOf(SITE)
    const head = pageHeadIn(main)
    expect(head?.classList.contains("site-masthead")).toBe(true)
    expect(findBlock(main, { anchor: "page" }).block).toBe(head)
    expect(blocksIn(main).map((block) => anchorOf(block, main))).toEqual([
      "1-example",
      "1-example#list-1",
      "q21",
      "4-attributes",
      "4-attributes#table-1"
    ])
  })
})
