import type { JSX } from "@solidjs/web"

import { E } from "spell/ui/core"
import { fieldsVocabulary } from "./UIFields.en"
import { FormStateFlags } from "./UIForm.types"

import formCSS from "./UIForm.css?inline"

/****************
 * ### `UIFields`
 * The component behind `<ui-fields>`:
 * a row (or a `grouped` stack) of fields, `<div class="… fields" part="fields"><slot></slot></div>`.
 *
 * - The DOM element is `display: contents`;  the root is the flex row,
 *   and hands each `<ui-field>` its share of the width (`widths`), the gutter and its state
 *   as inherited tokens (`UIForm.css`).
 * - `disabled`:  unusable, the base class's way (`elementSetup.disabled`):
 *   the root `inert`, `aria-disabled`.
 *   - The root also says `inert` itself, for the static render:  the base class's reaches only a browser.
 ****************/
export class UIFields extends E.UIComponent<typeof fieldsVocabulary> {
  @E.proto static vocabulary = fieldsVocabulary
  @E.protoMerged static elementSetup = {
    styleSheets: { form: formCSS },
    delegatesFocus: false
  } satisfies Partial<E.ElementSetup>

  /** `:state(error)`, `:state(info)` ...:  its `state`. */
  protected cssStates() {
    return FormStateFlags.of(this.state)
  }

  /** Always `:state(fields)`:  its DOM element's box, a whole row of a grid (`UIForm.css`). */
  @E.cssState("fields")
  get isFields(): boolean {
    return true
  }

  render(): JSX.Element {
    return (
      <div class={this.rootClass} part={this.partForName("fields")} inert={this.disabled}>
        <slot />
      </div>
    )
  }
}

/** The vocabulary getters, typed (`UIComponent`'s doc). */
export interface UIFields extends E.AttributeValues<typeof fieldsVocabulary> {}
