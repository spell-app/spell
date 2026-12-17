/**
 * Every name `<ui-item-group>` uses:  one group of a `<ui-dropdown>`'s items (`UIDropdown.en.ts`).
 * Schema:  `E.ComponentVocabulary` (`spell/ui/vocabulary`).
 * - Data, as `<ui-item>` is in a dropdown:  the dropdown reads it (`SlottedItems`) and draws it in its menu.
 */

import type { E } from "spell/ui/core"

/****************
 * ### `<ui-item-group>`
 * A group of a dropdown's choices, under its `<ui-item-header>`:  a column of a dropdown with `columns`,
 * else a headed block in its one list.
 ****************/
export const itemGroupVocabulary = {
  tag: "ui-item-group",
  icon: "columns",
  topics: ["menus", "selection"],
  aka: ["option group", "optgroup", "menu section", "menu column"],
  noun: "item group",
  partOfSpeech: "structure",
  ui: false,
  description:
    "A group of a dropdown's choices, under its `<ui-item-header>`:  a column when the dropdown has `columns`, " +
    "else a headed block in its list.",
  attributes: [],
  events: [],
  slots: [{ name: "", description: "Its `<ui-item-header>`, then its `<ui-item>`s." }],
  parts: [],
  states: [],
  texts: []
} as const satisfies E.ComponentVocabulary
