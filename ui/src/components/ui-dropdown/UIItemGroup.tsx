import type { JSX } from "@solidjs/web"

import { E } from "spell/ui/core"
import { itemGroupVocabulary } from "./UIItemGroup.en"

/****************
 * ### `UIItemGroup`
 * The component behind `<ui-item-group>`:  a group of a dropdown's choices.
 * - Data, as `<ui-item>` is in a dropdown:  `SlottedItems` reads it, and the dropdown draws its menu's group
 *   (a column with `columns`).  It draws only its content, which a dropdown keeps hidden.
 ****************/
export class UIItemGroup extends E.UIComponent<typeof itemGroupVocabulary> {
  @E.proto static vocabulary = itemGroupVocabulary

  render(): JSX.Element {
    return <slot />
  }
}

/** The vocabulary's attribute getters, typed (see "Attributes" in `UIComponent`). */
export interface UIItemGroup extends E.AttributeValues<typeof itemGroupVocabulary> {}
