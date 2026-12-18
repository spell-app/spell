/**
 * The English vocabulary of `<ui-cell>`:  every name the tag uses.
 * - Its tag, attributes (each with its kind and allowed values), slots, parts and states.
 *   The shape is `E.ComponentVocabulary` (`spell/ui/vocabulary`).
 * - A cell of a `<ui-row>` in a `<ui-table>` (epic `ui-gaps` P7):  a table with no native `<table>`,
 *   for a drawing, which holds no native HTML.
 * - Its look is the table's, from its class words (`celled`, `striped`, `padding` ...):  no look of its own.
 */

import type { E } from "spell/ui/core"

/****************
 * ### `cellVocabulary`
 * The names of `<ui-cell>`, one cell of a table row:  its content, or a header.
 ****************/
export const cellVocabulary = {
  tag: "ui-cell",
  icon: "square outline",
  topics: ["tables", "collections"],
  aka: ["table cell", "td", "th", "header cell"],
  noun: "cell",
  partOfSpeech: "structure",
  description: "A cell holds one value of a table row;  a header cell names its column or row.",
  attributes: [
    {
      name: "header",
      group: "content",
      kind: "boolean",
      description:
        "A header cell:  in a `header` row it names its column;  in a body row, its row (the first cell, say)."
    },
    {
      name: "sort",
      group: "behaviour",
      kind: "string",
      description:
        "A header cell of a table with a `sort`:  the sort name or field its column asks for, `completion`, " +
        "`name`.  With no `sort`, its column doesn't sort."
    },
    {
      name: "search",
      group: "behaviour",
      kind: "string",
      description:
        "A header cell of a table with a `search`:  the property its column's box looks in, `title`.  The box, in the " +
        "table's search row under the headings, holds the table's text for it, and typing in it asks for the next " +
        "search (`ui-searching`)."
    },
    {
      name: "columns",
      group: "layout",
      kind: "number",
      description: "How many columns it covers;  default 1."
    },
    {
      name: "rows",
      group: "layout",
      kind: "number",
      description:
        "How many of its item's rows it covers, its own and those under it;  default 1.  Only in an item of several " +
        "rows (a row of rows, as a Spell list's table draws an item with a second `<row>`):  never into the next item."
    },
    {
      name: "align",
      group: "layout",
      kind: "textAlign",
      values: "alignments",
      description: "Aligns its text:  `left`, `center`, `right` or `justified`."
    },
    {
      name: "vertical-align",
      group: "layout",
      kind: "verticalAlign",
      values: "verticalAlignments",
      description:
        "Aligns its content to the `top`, `middle` or `bottom` of the row, over the table's `vertical-align`;  its box " +
        "always fills the row.  A cell covering several rows (`rows`):  `top` unless it says, whatever the table says."
    }
  ],
  events: [],
  slots: [
    { name: "", description: "The cell's content:  text, or any element." },
    {
      name: "head",
      description:
        "In a list's table (a Spell `<for ... as=\"table\">`):  drawn once, in its column's head, in place of the " +
        "cell's name;  a select-all tick box.  A head holding a control doesn't sort."
    }
  ],
  parts: [
    {
      name: "resize-handle",
      description:
        "A header cell of a `<ui-table resizable-columns>`:  the handle on its right edge that resizes its column, " +
        "a thin line as it's hovered, dragged or focused."
    }
  ],
  states: [
    { name: "header", description: "Set while it's a header cell (`header`)." },
    { name: "in-table", description: "Set while it's in a `<ui-table>`." },
    {
      name: "resizable",
      description: "Set while it draws its column's resize handle (a header cell of a `<ui-table resizable-columns>`)."
    },
    { name: "resizing", description: "Set while its column's handle is dragged." }
  ],
  texts: [
    {
      key: "resize-column",
      text: "Resize {head}",
      description: "The resize handle's name, read out (never shown):  its column's heading, `{head}`."
    }
  ]
} as const satisfies E.ComponentVocabulary
