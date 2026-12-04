import { describe, expect, test } from "vite-plus/test"

import { Alignment } from "spell/test-helpers/Alignment"
import { Fixture } from "spell/test-helpers/Fixture"

/** A pill:  a 20px painted shape, its label inside. */
const pill = (text: string, style = "") =>
  `<span class="pill" style="display: inline-block; height: 20px; padding: 0 8px; background: #ddd; ${style}">${text}</span>`

/** A centred row of `items`, 32px tall, in an element marked `id="row"`. */
const row = (items: string, style = "") =>
  `<div id="row" style="display: flex; align-items: center; gap: 8px; height: 32px; ${style}">${items}</div>`

/** The scan's findings inside the fixture only. */
const scanFixture = () => Alignment.scan({ within: "[data-fixture]" })

describe("Alignment", () => {
  test("a row with one item 2px low fails, naming it and how far", () => {
    Fixture.render(row(pill("one") + pill("two") + pill("three", "position: relative; top: 2px")))
    const findings = scanFixture()
    expect(findings).toHaveLength(1)
    expect(findings[0]).toMatchObject({ item: "span.pill", text: "three", offset: 2 })
    expect(findings[0].message).toMatch(/div#row:  span\.pill "three" is drawn 2\.00px lower than the rest of its row/)
  })

  test("the same row lined up passes", () => {
    Fixture.render(row(pill("one") + pill("two") + pill("three")))
    expect(scanFixture()).toEqual([])
  })

  test("a row marked as meant passes", () => {
    Fixture.render(
      `<div data-align="free: raised badge">${row(pill("one") + pill("two", "position: relative; top: -3px"))}</div>`
    )
    expect(scanFixture()).toEqual([])
  })

  test("an item marked as meant is left out of its row", () => {
    Fixture.render(
      row(
        pill("one") +
          pill("two") +
          pill("badge", "margin-top: -6px").replace("<span", '<span data-align="free: raised"')
      )
    )
    expect(scanFixture()).toEqual([])
  })

  test("a row on a shared text baseline passes", () => {
    Fixture.render(
      `<div style="display: flex; align-items: baseline; gap: 8px"><span style="font-size: 24px">Big</span><span style="font-size: 11px">small</span></div>`
    )
    expect(scanFixture()).toEqual([])
  })

  test("measures what's drawn, not the outer box:  a painted shape off-centre in its box fails", () => {
    // both boxes are 24px and centred;  the second's painted shape sits at its box's bottom
    const offset = `<span style="display: inline-flex; height: 24px; align-items: flex-end">${pill("low", "height: 16px")}</span>`
    Fixture.render(row(pill("one", "height: 16px") + offset))
    const findings = scanFixture()
    expect(findings).toHaveLength(1)
    expect(Math.abs(findings[0].offset)).toBeCloseTo(4, 0)
  })

  test("an icon is measured by its glyph", () => {
    // a 20px icon whose glyph is drawn in the top half of its box
    const icon = `<svg width="20" height="20" viewBox="0 0 20 20"><rect x="0" y="0" width="20" height="8" /></svg>`
    Fixture.render(row(pill("label") + icon))
    const findings = scanFixture()
    expect(findings).toHaveLength(1)
    expect(findings[0].item).toMatch(/^svg/)
    expect(findings[0].offset).toBeCloseTo(-6, 0)
  })

  test("words clamped to two lines are measured to the second line's baseline, not past it", () => {
    // a tile beside a title and a description cut to two lines:  the words' capitals to baseline centred on the tile
    const words =
      `<span style="display: flex; flex-direction: column; font: 13px/18px sans-serif">` +
      `<span>Title</span>` +
      `<span style="display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden">` +
      `${"many words ".repeat(40)}</span></span>`
    Fixture.render(row(pill("T", "height: 40px") + words, "height: 80px; width: 240px"))
    expect(scanFixture()).toEqual([])
  })

  test("looks inside shadow roots and slots", () => {
    const host = Fixture.render(`<div id="host">${pill("slotted", "position: relative; top: 3px")}</div>`)
    host.attachShadow({ mode: "open" }).innerHTML = row(pill("own") + "<slot></slot>")
    const findings = scanFixture()
    expect(findings.map(({ text }) => text)).toEqual(["slotted"])
  })

  describe("columns", () => {
    /** A 20px icon whose glyph is a 12px square, `x` from its box's left. */
    const icon = (x = 4) =>
      `<svg width="20" height="20" viewBox="0 0 20 20"><rect x="${x}" y="4" width="12" height="12" /></svg>`
    /** A 32px square button, its icon centred in it. */
    const button = (glyph = icon()) =>
      `<span class="button" style="display: flex; align-items: center; justify-content: center; width: 32px; height: 32px">${glyph}</span>`
    /**
     * A rail like the editor's add bar:  a painted strip 40px wide, its buttons in a 32px stack inside it, marked `id="rail"`.
     * - `stack`:  how the stack sits;  by default at the rail's left, as the add bar's did
     */
    const rail = (stack = "display: inline-block; width: 32px") =>
      `<div id="rail" style="width: 40px; height: 240px; background: #eee">` +
      `<div class="stack" style="${stack}">${button() + button() + button()}</div></div>`

    test("a rail whose icons sit left of its middle fails, naming the stack and how far", () => {
      Fixture.render(rail())
      const findings = scanFixture()
      expect(findings).toHaveLength(1)
      expect(findings[0]).toMatchObject({ axis: "column", item: "div.stack", offset: -4 })
      expect(findings[0].message).toMatch(/div#rail:  div\.stack is drawn 4\.00px left of its column's middle/)
    })

    test("the same rail with its stack in its middle passes", () => {
      Fixture.render(rail("display: flex; flex-direction: column; align-items: center"))
      expect(scanFixture()).toEqual([])
    })

    test("a centred column with one glyph drawn off its box's middle fails", () => {
      const column = (items: string) =>
        `<div id="column" style="display: flex; flex-direction: column; align-items: center; width: 60px">${items}</div>`
      Fixture.render(column(button() + button(icon(8)) + button()))
      const findings = scanFixture()
      expect(findings).toHaveLength(1)
      expect(findings[0]).toMatchObject({ axis: "column", item: "span.button", offset: 4 })
      expect(findings[0].message).toMatch(/is drawn 4\.00px right of its column's middle/)
    })

    test("a column marked as meant passes", () => {
      Fixture.render(`<div data-align="free: pinned left">${rail()}</div>`)
      expect(scanFixture()).toEqual([])
    })

    test("an unpainted column holding one icon off its box's middle passes:  nobody sees that middle", () => {
      Fixture.render(`<div style="display: inline-grid; place-items: center; width: 32px">${icon(0)}</div>`)
      expect(scanFixture()).toEqual([])
    })

    test("a column left at the start (a list of labels) is not checked", () => {
      Fixture.render(
        `<div style="display: flex; flex-direction: column; width: 300px">${pill("one")}${pill("a longer label")}</div>`
      )
      expect(scanFixture()).toEqual([])
    })
  })

  /** A tree's narrow strip:  an icon over words running down it, in a painted strip 32px wide;  `style` on the icon. */
  const strip = (style = "") =>
    `<div id="strip" style="display: flex; align-items: center; gap: 4px; width: 32px; height: 120px; writing-mode: vertical-rl; background: #ddd">` +
    `<span style="display: inline-block; width: 12px; height: 12px; background: #333; ${style}"></span><span>Words</span></div>`

  test("a flex row written sideways is a column:  its icon and words centred across it pass", () => {
    Fixture.render(strip())
    expect(scanFixture()).toEqual([])
  })

  test("a flex row written sideways is a column:  an item left of its middle fails", () => {
    Fixture.render(strip("margin-right: 8px"))
    const findings = scanFixture()
    expect(findings).toHaveLength(1)
    expect(findings[0].message).toMatch(/span is drawn 4\.00px left of its column's middle/)
  })

  /**
   * What it missed on a project's System pages (epic I19, 2026-12-02):  rows on a baseline or packed at their top, items
   * placed by themselves, table rows, a name over a second line, a pill far taller than its words, day blocks squeezed.
   */
  describe("rows lined up by first lines", () => {
    /** A 16px icon, its glyph the whole box. */
    const icon = (style = "") =>
      `<svg width="16" height="16" viewBox="0 0 16 16" style="flex: none; ${style}"><rect width="16" height="16" /></svg>`
    /** Words in a 13px font, on an 18px line. */
    const words = (text: string, style = "") => `<span style="font: 13px/18px sans-serif; ${style}">${text}</span>`

    test("a tree row on a baseline, its icon and chevron placed by themselves:  its name above them fails", () => {
      // the row is 28px tall:  its icons centred in it, its name on the baseline at its top
      Fixture.render(
        `<div id="row" style="display: flex; align-items: baseline; gap: 4px; height: 28px">` +
          icon("align-self: center") +
          words("Name") +
          icon("align-self: center") +
          `</div>`
      )
      const findings = scanFixture()
      expect(findings.map(({ message }) => message)).toEqual([
        expect.stringMatching(/div#row:  span "Name" is drawn \d\.\d\dpx higher than the rest of its row/)
      ])
    })

    test("the same tree row with its name in the icons' middle passes", () => {
      Fixture.render(
        `<div style="display: flex; align-items: baseline; gap: 4px; height: 28px">` +
          icon("align-self: center") +
          words("Name", "align-self: center") +
          icon("align-self: center") +
          `</div>`
      )
      expect(scanFixture()).toEqual([])
    })

    /** A card's head packed at its top:  a heading and a pill, `pillStyle` on the pill. */
    const head = (pillStyle: string) =>
      `<div id="head" style="display: flex; align-items: flex-start; gap: 8px">` +
      `<span style="font: bold 15px/20px sans-serif">Heading</span>` +
      pill("live", `font: 11px/20px sans-serif; ${pillStyle}`) +
      `</div>`

    test("a head packed at its top:  a pill 3px below its heading's line fails", () => {
      Fixture.render(head("margin-top: 3px"))
      const findings = scanFixture()
      expect(findings).toHaveLength(1)
      expect(findings[0]).toMatchObject({ item: "span.pill" })
      // the heading's words measured by its font's numbers:  within half a pixel
      expect(Math.abs(findings[0].offset - 3)).toBeLessThanOrEqual(0.5)
    })

    test("the same head with its pill on its heading's line passes", () => {
      Fixture.render(head(""))
      expect(scanFixture()).toEqual([])
    })

    test("a row packed at its top with an avatar beside a name and its email passes:  the avatar is put there", () => {
      Fixture.render(
        `<div style="display: flex; align-items: flex-start; gap: 8px">` +
          `<span style="width: 40px; height: 40px; border-radius: 50%; background: #ccc"></span>` +
          `<span style="display: flex; flex-direction: column">${words("A name")}${words("a@b.c")}</span></div>`
      )
      expect(scanFixture()).toEqual([])
    })

    /** A table row of a name and a pill, `cellStyle` on the name's cell. */
    const table = (cellStyle: string) =>
      `<table style="border-collapse: collapse"><tr id="tr">` +
      `<td style="font: 13px/18px sans-serif; ${cellStyle}">A name</td>` +
      `<td>${pill("ready", "font: 11px/20px sans-serif")}</td></tr></table>`

    test("a table row:  a name drawn 3px above the pill in the cell beside it fails", () => {
      Fixture.render(table("padding-bottom: 6px"))
      const findings = scanFixture()
      expect(findings).toHaveLength(1)
      expect(findings[0].line).toMatch(/tr#tr/)
      expect(Math.abs(Math.abs(findings[0].offset) - 3)).toBeLessThanOrEqual(0.5)
    })

    test("the same table row lined up passes", () => {
      Fixture.render(table(""))
      expect(scanFixture()).toEqual([])
    })

    test("a name over its path:  a pill beside it is held to the name's line, not to both lines'", () => {
      const twoLines = `<span style="display: flex; flex-direction: column">${words("A name")}${words("/its/path")}</span>`
      Fixture.render(row(twoLines + pill("ready", "font: 11px/20px sans-serif"), "height: 48px"))
      const findings = scanFixture()
      expect(findings).toHaveLength(1)
      expect(Math.abs(findings[0].offset)).toBeGreaterThan(4)
    })

    test("a centred row of one-line words beside a pill still passes", () => {
      Fixture.render(row(words("A name") + pill("ready", "font: 11px/20px sans-serif")))
      expect(scanFixture()).toEqual([])
    })
  })

  describe("inside painted items", () => {
    /** A rounded pill, `height` px tall, its words in an 11px font. */
    const roundPill = (height: number) =>
      `<span class="status" style="display: inline-flex; align-items: center; height: ${height}px; padding: 0 8px; border-radius: 999px; background: #ddd; font: 11px/14px sans-serif">ready</span>`

    test("a pill more than twice as tall as its words fails, saying how tall", () => {
      Fixture.render(`<div>${roundPill(40)}</div>`)
      const findings = scanFixture()
      expect(findings).toHaveLength(1)
      expect(findings[0]).toMatchObject({ kind: "tall", item: "span.status", offset: 40 })
      expect(findings[0].message).toMatch(/is drawn 40\.00px tall round words on a \d+\.\d\dpx line/)
    })

    test("a pill its words' height passes, and so does a round button as tall as the tall pill", () => {
      Fixture.render(
        `<div>${roundPill(20)}<button style="height: 40px; border-radius: 999px; padding: 0 16px; font: 11px/14px sans-serif">Go</button></div>`
      )
      expect(scanFixture()).toEqual([])
    })

    /** 30 day blocks 8px wide, in a flex row `width` wide. */
    const days = (width: string) =>
      `<div id="days" style="display: flex; gap: 1px; width: ${width}">` +
      `<span class="day" style="width: 8px; height: 12px; background: #4a4"></span>`.repeat(30) +
      `</div>`

    test("30 day blocks squeezed to slivers fail, once for the run", () => {
      Fixture.render(days("70px"))
      const findings = scanFixture()
      expect(findings).toHaveLength(1)
      expect(findings[0]).toMatchObject({ kind: "squeezed", item: "span.day" })
      expect(findings[0].message).toMatch(/and 29 like it are squeezed to 1\.\d+px wide/)
    })

    test("the same day blocks with room for them pass", () => {
      Fixture.render(days("400px"))
      expect(scanFixture()).toEqual([])
    })
  })

  test("report() says each kind of finding once, with a count", () => {
    const lineBox = { x: 0, y: 0, width: 10, height: 10 }
    const finding = {
      axis: "row" as const,
      kind: "off" as const,
      line: "r",
      item: "i",
      text: "a",
      offset: 1,
      message: 'r:  i "a" is drawn 1.00px lower',
      lineBox
    }
    const sameKind = { ...finding, text: "b", message: 'r:  i "b" is drawn 1.00px lower' }
    expect(Alignment.report([finding, sameKind, { ...finding, offset: 2, message: "other" }])).toEqual([
      `${finding.message}  (x2)`,
      "other"
    ])
  })
})
