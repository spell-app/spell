import type { JSX } from "@solidjs/web"
import { describe, expect, test } from "vite-plus/test"

import { DOMElement, UIComponent, type ComponentVocabulary, type DOMElementClass } from "spell/element"
import { ElementFixture } from "spell/test-helpers/ElementFixture"

/**
 * `DOMElement.referTo()` (epic `solid-2-final` P40):  a page's `<label for>` reaching an element inside the shadow root,
 * through the platform's Reference Target where the browser has it.
 * - Run in every browser (`SPELL_KIT_TEST_ALL=1`):  Chromium has it;  Firefox and Safari don't yet, and the element
 *   stays as it was, the label naming the element itself.
 */

/** How many test tags were made:  every test defines its own. */
let tagCount = 0

/** A form control drawing one `<input>`, which it points the page's references at. */
class RefersToInput extends UIComponent<any> {
  render(): JSX.Element {
    return <input ref={(input) => this.domElement.referTo(input)} />
  }
}

/** A new form-control tag on `RefersToInput`, defined. */
function definedTag(): { tag: string; Class: DOMElementClass } {
  const tag = `x-refers-${++tagCount}`
  const Class = class extends RefersToInput {}
  const vocabulary: ComponentVocabulary = {
    tag,
    noun: tag,
    attributes: [],
    events: [],
    slots: [],
    parts: [],
    states: [],
    texts: []
  }
  Object.defineProperty(Class.prototype, "vocabulary", { value: vocabulary })
  const elementSetup = Object.setPrototypeOf({ isAFormControl: true }, RefersToInput.prototype.elementSetup)
  Object.defineProperty(Class.prototype, "elementSetup", { value: elementSetup })
  return { tag, Class: UIComponent.define.call(Class as never) as DOMElementClass }
}

describe("DOMElement.referTo()", () => {
  test("says whether the browser has Reference Target", () => {
    expect(DOMElement.hasReferenceTarget).toBe("referenceTarget" in ShadowRoot.prototype)
  })

  test.runIf(DOMElement.hasReferenceTarget)("points a page's <label for> at the inner input", async () => {
    const { tag } = definedTag()
    const container = await ElementFixture.render<HTMLDivElement>(
      `<div><label for="email">Email</label><${tag} id="email"></${tag}></div>`
    )
    const host = container.querySelector(tag)!
    const input = host.shadowRoot!.querySelector("input")!
    // the input got an id of its own, which the shadow root names
    expect(input.id).toBe("control")
    expect((host.shadowRoot as ShadowRoot & { referenceTarget: string }).referenceTarget).toBe("control")
    // a click on the label reaches the input itself, natively
    container.querySelector("label")!.click()
    expect(host.shadowRoot!.activeElement).toBe(input)
    // the label still answers the element, as a script sees it
    expect(container.querySelector("label")!.control).toBe(host)
  })

  test.skipIf(DOMElement.hasReferenceTarget)("does nothing where the browser lacks it", async () => {
    const { tag } = definedTag()
    const container = await ElementFixture.render<HTMLDivElement>(
      `<div><label for="email">Email</label><${tag} id="email"></${tag}></div>`
    )
    const host = container.querySelector(tag)!
    const input = host.shadowRoot!.querySelector("input")!
    expect(input.id).toBe("")
    expect("referenceTarget" in host.shadowRoot!).toBe(false)
    // the label names the element itself, as before
    expect(container.querySelector("label")!.control).toBe(host)
  })
})
