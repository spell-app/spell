import type { JSX } from "@solidjs/web"

import { E } from "spell/ui/core"

import { swapBadgeVocabulary } from "./SwapBadge.en"

/****************
 * ### `SwapBadge`
 * The component behind `<swap-badge>`:  a box around its content, its version first.
 * - The run page's swap test (`elementSwap.test.ts`) changes `VERSION`, and checks the badge on the page draws the new
 *   one without the page reloading.
 ****************/
export class SwapBadge extends E.UIComponent<typeof swapBadgeVocabulary> {
  @E.proto static vocabulary = swapBadgeVocabulary

  render(): JSX.Element {
    return (
      <div class={this.rootClass} part={this.partForName("base")}>
        <b class="version">{VERSION}</b> <slot />
      </div>
    )
  }
}

/** What it draws first:  the swap test changes it. */
const VERSION = "version 1"

/** The vocabulary's attribute getters, typed (see "Attributes" in `UIComponent`). */
export interface SwapBadge extends E.AttributeValues<typeof swapBadgeVocabulary> {}
