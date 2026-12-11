/**
 * The English vocabulary of `<ui-json-buttons>`:  every name the tag uses.
 * - The shape is `E.ComponentVocabulary` (`spell/ui/vocabulary`).
 * - Its buttons' names and tooltips are the viewer's own texts (`jsonCopy`, `jsonQuotes` ... in `UIJson.en.ts`):
 *   the same two buttons, drawn somewhere else.
 */

import type { E } from "spell/ui/core"

/****************
 * ### `jsonButtonsVocabulary`
 * The names of `<ui-json-buttons>`, a JSON viewer's Copy and quotes buttons, drawn where it's written (a panel's
 * actions, `in="actions"`) for the `<ui-json>` it names:  `<div class="tools" part="buttons">` holding the two.
 ****************/
export const jsonButtonsVocabulary = {
  tag: "ui-json-buttons",
  icon: "clipboard outline",
  topics: ["data display", "buttons"],
  aka: ["json toolbar", "copy json button", "json header buttons"],
  skeleton: "inline 4 x 2",
  noun: "JSON buttons",
  partOfSpeech: "action",
  description:
    "JSON buttons are a JSON viewer's Copy and quotes buttons, drawn where they're written, such as a panel's " +
    'top right (`in="actions"`), for the viewer `for` names.  Give that viewer `no-header`, or they show twice.',
  attributes: [
    {
      name: "for",
      group: "behaviour",
      kind: "string",
      property: "htmlFor",
      description:
        "Id of the `<ui-json>` whose buttons these are, in its own tree.  Default:  the viewer just after it.  " +
        "No viewer there:  no buttons, and a console warning."
    }
  ],
  events: [],
  slots: [],
  parts: [
    { name: "buttons", description: "The box round the two buttons." },
    {
      name: "button",
      description:
        "Copy and the quotes button:  each one's inner button (`<ui-button>`'s `button` part), so a page can size them."
    }
  ],
  states: [
    { name: "json-buttons", description: "Marks the host, so its sheet sets its display." },
    { name: "bound", description: "It found its viewer, and shows its buttons." }
  ],
  texts: []
} as const satisfies E.ComponentVocabulary
