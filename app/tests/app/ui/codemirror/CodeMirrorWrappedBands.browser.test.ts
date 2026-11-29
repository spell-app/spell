import { afterEach, describe, expect, test } from "vite-plus/test"
import { EditorState } from "@codemirror/state"
import { EditorView } from "@codemirror/view"

import { CodeMirrorBubbly } from "spell/app/app/ui/codemirror/CodeMirrorBubbly"
import { CodeMirrorSetup } from "spell/app/app/ui/codemirror/CodeMirrorSetup"

import "spell/app/app/components/spell-code/bubbly.css"

/**
 * A head too long for its row wraps with its band, where the editor wraps its lines (a notebook's example code;
 * epic `language` T109):  a band on each row, each the height and place of one band, each starting where the first does.
 * - The code pane doesn't wrap:  its band is one box, running on past the edge, as before.
 */
describe("a long head's band, wrapped", () => {
  let view: EditorView | undefined

  afterEach(() => {
    view?.dom.parentElement?.remove()
    view?.destroy()
    view = undefined
  })

  /** An editor 360px wide holding `text` drawn bubbly, its lines wrapped or not. */
  async function bubblyEditorOf(text: string, wraps: boolean): Promise<EditorView> {
    const host = document.body.appendChild(document.createElement("div"))
    host.style.cssText = "width: 360px; height: 400px"
    const state = EditorState.create({
      doc: text,
      extensions: [
        CodeMirrorSetup.extensions(),
        CodeMirrorBubbly.extension(() => undefined),
        wraps ? EditorView.lineWrapping : []
      ]
    })
    view = new EditorView({ parent: host, state })
    for (let frame = 0; frame < 4; frame++) await new Promise((done) => requestAnimationFrame(done))
    return view
  }

  /** The rows of the band whose words start `words`, each its left, top and height from its line's. */
  function bandRows(view: EditorView, words: string): Array<{ left: number; top: number; height: number }> {
    const band = [...view.contentDOM.querySelectorAll<HTMLElement>(".cmb-band")].find((each) =>
      each.textContent!.startsWith(words)
    )!
    const line = band.closest(".cm-line")!.getBoundingClientRect()
    return [...band.getClientRects()].map((row) => ({
      left: Math.round(row.left - line.left),
      top: Math.round(row.top - line.top),
      height: Math.round(row.height)
    }))
  }

  const text = [
    'a "card" is a thing',
    '\tits "rank" is one of ace, two, three, four, five, six, seven, eight, nine, ten, jack, queen or king',
    '\tto "flip it over and show its face to everyone at the table"',
    "\t\tsay its rank",
    ""
  ].join("\n")

  test("each row a band of its own, at the head's indent, a line apart", async () => {
    const view = await bubblyEditorOf(text, true)
    for (const words of ["its", "to"]) {
      const rows = bandRows(view, words)
      expect(rows.length, words).toBeGreaterThan(1)
      const [first] = rows
      for (const [index, row] of rows.entries())
        expect(row, `${words}, row ${index}`).toEqual({ ...first, top: first!.top + index * 25 })
    }
  })

  test("a one-row band stands where the code pane's does", async () => {
    const short = 'a "card" is a thing\n\tits "rank" is a number\n'
    const wrapped = bandRows(await bubblyEditorOf(short, true), "its")
    view?.dom.parentElement?.remove()
    view?.destroy()
    expect(wrapped).toEqual(bandRows(await bubblyEditorOf(short, false), "its"))
  })

  test("the code pane doesn't wrap:  one band, past the edge", async () => {
    const rows = bandRows(await bubblyEditorOf(text, false), "its")
    expect(rows).toHaveLength(1)
  })
})
