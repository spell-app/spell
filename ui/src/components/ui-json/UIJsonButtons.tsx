import { Show } from "solid-js"
import type { JSX } from "@solidjs/web"

import { E } from "spell/ui/core"
import { Invoker } from "spell/ui/components/ui-button/Invoker"
import { UIJson } from "./UIJson"
import { jsonButtonsVocabulary } from "./UIJsonButtons.en"

import buttonsCSS from "./UIJsonButtons.css?inline"

/****************
 * ### `UIJsonButtons`
 * The component behind `<ui-json-buttons>`:  a JSON viewer's Copy button, drawn where it's written, for
 * the `<ui-json>` it names (epic `spell-main` T9).
 *
 * - So a panel can put it in its top right:  `<ui-json-buttons for="meta" slot="actions">` beside
 *   `<ui-json id="meta">`;  in Spell, `<json-buttons for="meta" in="actions" />`.
 * - Its viewer:  the one `for` names, in its own tree (`Invoker.resolve()`, as a button's `commandfor`);
 *   without `for`, the element just after it.
 *   - Looked for once connected, and again before the next paint (the viewer may be added just after it);
 *     none then:  no buttons, `display: none`, and one console warning.
 * - The button is the viewer's own (`UIJson.buttons()`):  its `copy()`, its texts and its Copied tick, live.  Its inner button is part `button`.
 * - While it's bound, the viewer's own floating Copy isn't drawn (`externalButtons`):  no attribute, Copy never twice.
 ****************/
export class UIJsonButtons extends E.UIComponent<typeof jsonButtonsVocabulary> {
  @E.proto static vocabulary = jsonButtonsVocabulary
  @E.protoMerged static elementSetup = { styleSheets: { jsonButtons: buttonsCSS } } satisfies Partial<E.ElementSetup>

  /** The viewer whose buttons these are, once found and drawn. */
  @E.state accessor viewer: UIJson | undefined = undefined

  /** While bound, the viewer draws no Copy of its own. */
  @E.onChange("viewer")
  protected onViewerChanged(viewer: UIJson | undefined) {
    if (!viewer) return
    viewer.externalButtons++
    return () => void viewer.externalButtons--
  }

  /** Always `:state(json-buttons)`:  its sheet's host rules match it, never a viewer's. */
  @E.cssState("json-buttons")
  get isJsonButtons(): boolean {
    return true
  }

  /** `:state(bound)` once it has its viewer:  it shows. */
  @E.cssState("bound")
  get isBound(): boolean {
    return !!this.viewer
  }

  /**
   * Connected, or `for` changed:  find the viewer, now or before the next paint (it may be added just after this).
   * - Its cleanup cancels a look still to come, and drops a late answer.
   */
  @E.onChange("isConnected", "for")
  protected onForChanged(isConnected: boolean, id: string | undefined) {
    if (!isConnected) return
    let isCurrent = true
    const look = (isLast: boolean): boolean => {
      const found = this.viewerElement(id)
      if (found || isLast) void this.bind(found, id, () => isCurrent)
      return !!found
    }
    const cancel = look(false) ? undefined : E.beforeNextPaint(() => look(true))
    return () => {
      isCurrent = false
      cancel?.()
    }
  }

  /** Keep `found`'s component, once it has drawn, as `viewer`;  none, or not a `<ui-json>`:  one console warning. */
  private async bind(found: E.DOMElement | undefined, id: string | undefined, isCurrent: () => boolean) {
    const component = found ? (await found.ready, found.component) : undefined
    if (!isCurrent()) return
    this.viewer = component instanceof UIJson ? component : undefined
    if (this.viewer) return
    const which = id ? `no <ui-json> with id "${id}"` : "no <ui-json> just after it"
    console.warn(`<${this.domElement.localName}>:  ${which}, so no buttons`)
  }

  /** The element `id` names in its own tree, else the next element;  `undefined` when it isn't a Spell UI element. */
  private viewerElement(id: string | undefined): E.DOMElement | undefined {
    const element = id ? Invoker.resolve(this.domElement, id) : this.domElement.nextElementSibling
    return element && "ready" in element ? (element as E.DOMElement) : undefined
  }

  render(): JSX.Element {
    return (
      <Show when={this.viewer}>
        {(viewer) => (
          <div class="ui json-buttons tools" part={this.partForName("buttons")}>
            {viewer().buttons(`button: ${this.partForName("button")}`)}
          </div>
        )}
      </Show>
    )
  }
}

/** The vocabulary's attribute getters, typed (see "Attributes" in `UIComponent`). */
export interface UIJsonButtons extends E.AttributeValues<typeof jsonButtonsVocabulary> {}
