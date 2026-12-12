/**
 * The English vocabulary of `<ui-sparkline>`:  every name the tag uses.
 * - Its tag, attributes (each with its kind and allowed values), events, parts, states and texts.
 *   The shape is `E.ComponentVocabulary` (`spell/ui/vocabulary`).
 * - The word "sparkline" stays (epic `ui-chart` Q14), explained in plain words where a newcomer meets it:
 *   its `description`, its `aka`, and the spoken label's own name, "Tiny line chart".
 */

import type { E } from "spell/ui/core"

/****************
 * ### `sparklineVocabulary`
 * The names of `<ui-sparkline>`, a tiny chart the size of a word, in a sentence or a table cell.
 ****************/
export const sparklineVocabulary = {
  tag: "ui-sparkline",
  icon: "chart line",
  snippet: '<ui-sparkline values="12 18 15 22 30 26 41" label="Weekly visits"></ui-sparkline>',
  topics: ["data display", "images", "tables", "text"],
  aka: [
    "sparkline",
    "tiny line chart",
    "word-sized chart",
    "inline chart",
    "trend line",
    "microchart",
    "bar sparkline",
    "win loss chart",
    "data word"
  ],
  skeleton: "inline 5 x 1",
  noun: "sparkline",
  partOfSpeech: "thing",
  description:
    "A sparkline is a tiny chart the size of a word:  a line (or bars) showing how a list of numbers goes up and " +
    "down, in a sentence or a table cell.  It takes the text's colour;  its last value is marked, and can mark the " +
    "highest and lowest, and shade a normal range.",
  attributes: [
    {
      name: "values",
      group: "content",
      kind: "string",
      reflect: false,
      description:
        'The numbers, split by spaces or commas (`"12 18 15 22"`);  a word that isn\'t a number (`-`) is a gap.  ' +
        "As a PROPERTY:  a list of numbers, or of things with `key` naming the number in each.  Set it again to " +
        "draw again."
    },
    {
      name: "key",
      group: "content",
      kind: "string",
      description:
        "When `values` is a list of things:  the property of each holding its number (`visits`), so one sparkline " +
        "draws one number taken from each thing."
    },
    {
      name: "kind",
      group: "appearance",
      kind: "enum",
      values: ["line", "bars", "win-loss"],
      default: "line",
      description:
        "`line`, the default;  `bars`, one bar per value;  `win-loss`, a bar up for each value above zero and down " +
        "for each below, all the same height."
    },
    {
      name: "marks",
      group: "appearance",
      kind: "string",
      default: "last",
      description:
        "The points to mark, split by spaces or commas:  `last` (a dot, and the number beside it), `first`, " +
        "`highest`, `lowest` (every point that ties), or `none`.  Default `last`.  On bars, the marked bars change " +
        "colour instead."
    },
    {
      name: "normal-range",
      group: "appearance",
      kind: "string",
      description: 'A shaded band from one number to another (`"20 40"`), so values above or below it stand out.'
    },
    {
      name: "range",
      group: "layout",
      kind: "string",
      description:
        'How tall "high" is:  `own`, its lowest to its highest (a line\'s default);  `bars`, from a little under ' +
        "its lowest to its highest (bars' default, from zero when a value is zero or below);  `zero`, from zero " +
        '(win and loss\'s default);  or two numbers (`"0 60"`), which several sparklines share so they can be compared.  A table ' +
        "column of sparklines shares one by itself."
    },
    {
      name: "width",
      group: "layout",
      kind: "number",
      description: "Its width, in `em` (the text's size).  Left out:  half an `em` a value, from 3 to 8 `em`."
    },
    {
      name: "height",
      group: "layout",
      kind: "number",
      default: 1,
      description: "Its height, in `em`:  `1`, the default, is the height of the text around it."
    },
    {
      name: "label",
      group: "name",
      kind: "string",
      description:
        'What the numbers are (`Weekly visits`):  a screen reader hears it with the real values ("Weekly visits:  ' +
        '12 values, first 12, last 49.  Highest 52, lowest 12.").  Left out:  "Tiny line chart".'
    }
  ],
  events: [
    {
      name: "ui-hovered",
      detail: "{ index: number, value: number | undefined, originalEvent?: Event }",
      description:
        "The pointer, or the arrow keys, reached a point:  `index` is its place in `values`, `value` its number " +
        "(none for a gap)."
    }
  ],
  slots: [],
  parts: [
    { name: "sparkline", description: "The box round the drawing and its number." },
    { name: "drawing", description: "The `<svg>`:  the line or bars, the marks and the shaded range." },
    { name: "value", description: "The last value's number, beside the drawing (`marks` with `last`)." }
  ],
  states: [{ name: "empty", description: "There are no values to draw yet." }],
  texts: [
    {
      key: "sparklineName",
      text: "Tiny line chart",
      description: "What it's called, read out when it has no `label`."
    },
    {
      key: "sparklineSays",
      text: "{label}:  {count} values, first {first}, last {last}.  Highest {highest}, lowest {lowest}.",
      description: "What a screen reader hears:  how many values, the first and last, the highest and lowest."
    },
    {
      key: "sparklineSaysResults",
      text: "{label}:  {count} results, {wins} above zero and {losses} below.",
      description: "What a screen reader hears of a `win-loss` sparkline."
    },
    {
      key: "sparklineMissing",
      text: "{missing} missing.",
      description: "After what it hears, when some values are missing."
    },
    { key: "sparklineEmpty", text: "{label}:  no values yet.", description: "What it hears with no values." },
    {
      key: "sparklinePoint",
      text: "{place} of {count}:  {value}",
      description: "A point's tip, and what a screen reader hears on it:  its place in the list, and its value."
    },
    {
      key: "sparklineGap",
      text: "{place} of {count}:  missing",
      description: "A missing value's tip."
    }
  ]
} as const satisfies E.ComponentVocabulary
