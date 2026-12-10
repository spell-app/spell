/**
 * The English vocabulary of `<swap-badge>`:  every name the tag uses.  Schema:  `E.ComponentVocabulary`.
 * - Pure data:  `import type` only.
 */

import type { E } from "spell/ui/core"

/****************
 * ### `swapBadgeVocabulary`
 * A badge around its content, for the run page's swap test:  the test changes what it draws before the content.
 ****************/
export const swapBadgeVocabulary = {
  tag: "swap-badge",
  topics: ["containers", "display"],
  aka: [],
  noun: "badge",
  ui: false,
  description: "A badge around its content, which the run page's swap test redraws.",
  attributes: [],
  events: [],
  slots: [{ name: "", description: "The content." }],
  parts: [{ name: "base", description: "The box around the content." }],
  states: [],
  texts: []
} as const satisfies E.ComponentVocabulary
