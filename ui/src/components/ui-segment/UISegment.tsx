import { Show } from "solid-js"
import type { JSX } from "@solidjs/web"

import { E, UIT } from "spell/ui/core"
import { segmentVocabulary } from "./UISegment.en"
import statePanesCSS from "spell/ui/elements/StatePanes.css?inline"

import segmentCSS from "./UISegment.css?inline"
import heightsCSS from "spell/ui/elements/SharedHeights.css?inline"

/****************
 * ### `UISegment`
 * The component behind `<ui-segment>`:  a box that groups related content on a page.
 *
 * - Its shadow DOM is one box, `<div class="ui … segment" part="segment">`, around a slot for the content.
 *
 * - As an OWNER, it declares `--ui-inverted` on its box, `0` included,
 *   so the parts inside a plain segment nested in an inverted one don't inherit the outer segment's `1`
 *   (`UIParts.css`, "Owner tokens").
 *   - Inline only when `inverted` (`1`):  the sheet declares the `0`,
 *     or `1` for a member of an `<ui-segments inverted>`, which an inline `0` would beat.
 *   - `inverted` itself (`color-scheme: dark`) comes from `UISegment.css`.
 *
 * - `:state(piled)` (`appearance="piled"`):  the element becomes the stacking context the rotated sheets sit behind.
 * - `scrolling`:  the box is a keyboard stop (`tabindex=0`), as every scrollable region must be.
 * - `resizable`:  the shared one (`MoveAndResize`), on its inner box (`resizeBox`), as when its element had no box;
 *   bare, its height (`elementSetup.resizable`), as its own keyOnly `resizable` was once.
 * - `loading`:  `aria-busy` (through `internals`) and a visually hidden `role=status` "Loading…".
 * - `disabled`:  unusable, the base class's way (`elementSetup.disabled`):
 *   faded, its content inert, `aria-disabled`.
 ****************/
export class UISegment extends E.UIComponent<typeof segmentVocabulary> {
  @E.proto static vocabulary = segmentVocabulary
  @E.protoMerged static elementSetup = {
    styleSheets: { statePanes: statePanesCSS, heights: heightsCSS, segment: segmentCSS },
    cssStates: ["inverted"],
    // `loading`:  Fomantic's veil
    loading: "its own",
    // `error`:  its error pane in place of its content (`StatePanes`)
    error: "its own",
    // a bare `resizable` drags its height
    resizable: "vertically"
  } satisfies Partial<E.ElementSetup>

  /** Its loading and error panes, in place of its content while it loads or once it failed (`E.StatePanes`). */
  readonly panes = new E.StatePanes({ owner: this, part: (name) => this.partForName(name as never) })

  /** A pane stands in for its content:  `:state(state-pane)`, so its own veil goes (`reset.css`). */
  @E.cssState("state-pane")
  get showsStatePane(): boolean {
    return !!this.panes.showing
  }

  ////////////////
  // ## States
  ////////////////

  /** `appearance="piled"`:  `:state(piled)`, the element the stacking context its rotated sheets sit behind. */
  @E.cssState("piled")
  get isPiled(): boolean {
    return String(this.appearance ?? "")
      .split(UIT.WHITESPACE)
      .includes(PILED)
  }

  /** Loading (`loading`):  `:state(loading)` and `aria-busy`. */
  @E.cssState("loading")
  @E.aria("busy")
  get isLoading(): boolean {
    return !!this.loading
  }

  /**
   * The box `resizable` resizes:  its inner box, the segment, which its element wraps (epic `spell-main` T4);
   * a scrolling segment's cap gives way to it (`:state(resizable-height)`, `UISegment.css`).
   */
  protected override resizeBox(drawsNoBox: boolean): HTMLElement {
    return this.domElement.shadowRoot?.querySelector<HTMLElement>("[part~=segment]") ?? super.resizeBox(drawsNoBox)
  }

  ////////////////
  // ## Rendering
  ////////////////

  render(): JSX.Element {
    return (
      <div
        class={this.rootClass}
        part={this.partForName("segment")}
        tabindex={this.scrolling ? 0 : undefined}
        style={this.inverted ? { [UIT.PartOwnerTokens.inverted]: INVERTED } : undefined}
      >
        {this.panes.content()}
        {this.panes.draw()}
        <Show when={this.loading}>
          <span class={UIT.VISUALLY_HIDDEN} role="status">
            {this.translationForKey("loading")}
          </span>
        </Show>
      </div>
    )
  }
}

/** The vocabulary's attribute getters, typed (see "Attributes" in `UIComponent`). */
export interface UISegment extends E.AttributeValues<typeof segmentVocabulary> {}

/** `UIT.PartOwnerTokens.inverted` of an `inverted` segment, inline:  its parts take the dark scheme. */
const INVERTED = "1"

/** The `piled` look word of `appearance`. */
const PILED = "piled"
