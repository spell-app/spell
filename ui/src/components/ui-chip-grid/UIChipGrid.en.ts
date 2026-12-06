/**
 * Every name `<ui-chip-grid>` uses:  tag, attributes (kind + allowed values), slots;  no events, parts or states.
 * Schema:  `E.ComponentVocabulary` (`spell/ui/vocabulary`).
 * - No class attributes and no box of its own:  it lines up the chips inside it, through CSS variables they read
 *   (`UIChipGrid.css`'s header lists them).
 * - `chip-group` is NOT one of its attributes:  it goes on a chip, or an element around one, inside the grid, which
 *   reads it there (`UIChipGrid`).
 */

import type { E } from "spell/ui/core"

/****************
 * ### `<ui-chip-grid>`
 * A wrapper with no box of its own that lines up the parts of the chips inside it (a label's text and detail, a
 * project's chip's name and version) in even columns, down every row:  `<slot>` alone in its shadow root.
 ****************/
export const chipGridVocabulary = {
  tag: "ui-chip-grid",
  icon: "table-columns",
  snippet:
    '<ui-chip-grid parts="text detail">\n  <ui-label detail="0.8.16">spell</ui-label><br>\n  <ui-label detail="2.0.0">solid-js</ui-label>\n</ui-chip-grid>',
  topics: ["layout", "lists", "text"],
  aka: ["aligned chips", "pill grid", "badge columns", "tag columns", "aligned labels", "equal width chips"],
  noun: "chip grid",
  partOfSpeech: "structure",
  description:
    "A chip grid lines up the parts of the chips inside it in even columns, each as wide as its widest text.",
  attributes: [
    {
      name: "parts",
      group: "content",
      kind: "string",
      description:
        'The parts of each chip to line up, by their `part` names, in the chip\'s own order:  `parts="text detail"`.  ' +
        "The first is column 1, read by the chip as `--ui-chip-grid-col-1`, and so on."
    },
    {
      name: "texts",
      group: "content",
      kind: "json",
      reflect: false,
      description:
        "The texts to measure, by part:  `{ device: [...], port: [...] }`;  by group:  `{ left: { device, port }, " +
        "right: { ... } }`.  For a list that draws its rows a few at a time.  Without it, the chips drawn are measured."
    },
    {
      name: "max",
      group: "layout",
      kind: "string",
      description:
        'Each column\'s cap, by part:  `max="device 220px, port 110px"`.  A longer text ends in an ellipsis.  Sets ' +
        "`--ui-chip-grid-col-<n>-max`."
    },
    {
      name: "narrow",
      group: "layout",
      kind: "string",
      description:
        "Hide a part while there's little room:  `narrow=\"port 760px\"` hides each chip's `port` while the box around " +
        "the grid is under 760px wide.  Sets `--ui-chip-grid-col-<n>-display` to `none`."
    }
  ],
  events: [],
  slots: [{ name: "", description: "The rows, with the chips to line up anywhere inside them." }],
  parts: [],
  states: [],
  texts: []
} as const satisfies E.ComponentVocabulary
