import type { JSX } from "@solidjs/web"

import { E } from "spell/ui/core"
import { itemHeaderVocabulary } from "./UIItemHeader.en"

/****************
 * ### `UIItemHeader`
 * The component behind `<ui-item-header>`:  the heading of a dropdown's `<ui-item-group>`, never picked.
 * - Data, as `<ui-item>` is in a dropdown:  `SlottedItems` reads its text, and the dropdown draws it at the top of
 *   its group.  It draws only its content, which a dropdown keeps hidden.
 ****************/
export class UIItemHeader extends E.UIComponent<typeof itemHeaderVocabulary> {
  @E.proto static vocabulary = itemHeaderVocabulary

  render(): JSX.Element {
    return <slot />
  }
}

/** The vocabulary's attribute getters, typed (see "Attributes" in `UIComponent`). */
export interface UIItemHeader extends E.AttributeValues<typeof itemHeaderVocabulary> {}
