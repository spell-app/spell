/**
 * Every name `<ui-item-header>` uses:  the heading of a `<ui-item-group>` (`UIItemGroup.en.ts`).
 * Schema:  `E.ComponentVocabulary` (`spell/ui/vocabulary`).
 * - Data, as `<ui-item>` is in a dropdown:  the dropdown reads its text (`SlottedItems`) and draws it in its menu.
 */

import type { E } from "spell/ui/core"

/****************
 * ### `<ui-item-header>`
 * The heading of a dropdown's group of choices:  never picked.
 ****************/
export const itemHeaderVocabulary = {
  tag: "ui-item-header",
  icon: "heading",
  topics: ["menus", "selection"],
  aka: ["group heading", "group label", "menu heading"],
  noun: "item header",
  partOfSpeech: "structure",
  ui: false,
  description: "The heading of a dropdown's `<ui-item-group>`:  never picked.",
  attributes: [],
  events: [],
  slots: [{ name: "", description: "The heading's words." }],
  parts: [],
  states: [],
  texts: []
} as const satisfies E.ComponentVocabulary
