import { describe, expect, it } from "vite-plus/test"

import { E } from "spell/ui/core"
import type { DOMFormControl } from "spell/ui/elements"
import { ElementFixture } from "spell/test-helpers/ElementFixture"

import "spell/ui/components/ui-input"
import "spell/ui/components/ui-checkbox"

/**
 * A form control's `<label>`s (`DOMFormControl.labels`), and a page's `<label for>` reaching its inner control
 * (epic `solid-2-final` P40):  through the platform's Reference Target where the browser has it (Chromium), the
 * control's own help elsewhere (`ControlLabels`, `activateControl()`).
 * - `yarn test:all` runs it in Firefox and Safari too, where only the second half applies.
 */

/** A control's DOM element with its value. */
type Control = DOMFormControl & { value: string; selected: boolean }

/** The shadow root's reference target:  `undefined` where the browser has none. */
function referenceTargetOf(control: Element): string | null | undefined {
  return (control.shadowRoot as ShadowRoot & { referenceTarget?: string | null }).referenceTarget
}

describe("<ui-input>, <ui-textarea>, <ui-checkbox> and a page's <label for>", () => {
  it.each(["ui-input", "ui-textarea"])("<%s>:  a click on the label focuses the native control", async (tag) => {
    const container = await ElementFixture.render<HTMLDivElement>(
      `<div><label for="name">Name</label><${tag} id="name"></${tag}></div>`
    )
    const control = container.querySelector<Control>(tag)!
    const native = control.shadowRoot!.querySelector("input, textarea")!
    const label = container.querySelector("label")!
    expect(referenceTargetOf(control)).toBe(E.DOMElement.hasReferenceTarget ? native.id : undefined)
    // the name, both ways:  natively, and as the control's own `aria-label`
    await expect.poll(() => native.getAttribute("aria-label")).toBe("Name")
    label.click()
    await expect.poll(() => control.shadowRoot!.activeElement).toBe(native)
    expect([...control.labels]).toEqual([label])
  })

  it("<ui-checkbox>:  a click on the label ticks it once", async () => {
    const container = await ElementFixture.render<HTMLDivElement>(
      `<div><label for="agree">I agree</label><ui-checkbox id="agree"></ui-checkbox></div>`
    )
    const checkbox = container.querySelector<Control>("ui-checkbox")!
    const input = checkbox.shadowRoot!.querySelector("input")!
    expect(referenceTargetOf(checkbox)).toBe(E.DOMElement.hasReferenceTarget ? input.id : undefined)
    const changes: unknown[] = []
    checkbox.addEventListener("ui-changed", (event) => changes.push((event as CustomEvent).detail))
    container.querySelector("label")!.click()
    await expect.poll(() => input.checked).toBe(true)
    await ElementFixture.tick()
    expect(changes).toHaveLength(1)
    expect(checkbox.selected).toBe(true)
  })

  it("lists a wrapping label and a <label for>, in document order", async () => {
    const container = await ElementFixture.render<HTMLDivElement>(
      `<div><label for="both">Second</label><label>First <ui-input id="both"></ui-input></label></div>`
    )
    const control = container.querySelector<Control>("ui-input")!
    const [forLabel, wrapping] = container.querySelectorAll("label")
    expect([...control.labels]).toEqual([forLabel, wrapping])
  })
})
