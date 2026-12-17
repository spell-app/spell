import { describe, expect, onTestFinished, test, vi } from "vite-plus/test"

import { ElementFixture } from "spell/test-helpers/ElementFixture"
import type { DOMJsonElement } from "spell/ui/components/ui-json"

import "spell/ui/components/ui-json"

/** Render markup holding a `<ui-json-buttons>` and the viewer it names, settled;  its first `<ui-json>` too. */
async function render(html: string) {
  const root = await ElementFixture.render<HTMLElement>(`<div>${html}</div>`)
  await ElementFixture.settle()
  const buttons = root.querySelector<HTMLElement>("ui-json-buttons")!
  const viewer = root.querySelector<DOMJsonElement>("ui-json")!
  return { buttons, viewer }
}

/** Its Copy button, once drawn. */
async function tools(buttons: HTMLElement) {
  await vi.waitFor(() => expect(buttons.shadowRoot!.querySelectorAll("ui-button.tool")).toHaveLength(1))
  return { copy: buttons.shadowRoot!.querySelector<HTMLElement>("ui-button.copy")! }
}

/** A `<ui-button>`'s inner button. */
function inner(button: HTMLElement): HTMLButtonElement {
  return button.shadowRoot!.querySelector("button")!
}

/** Watch console warnings, for this test. */
function watchWarnings() {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
  onTestFinished(() => warn.mockRestore())
  return warn
}

describe("<ui-json-buttons>", () => {
  test("draws the viewer `for` names its Copy button;  Copy copies its JSON and shows the tick", async () => {
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue()
    onTestFinished(() => writeText.mockRestore())
    const { buttons, viewer } = await render(
      `<ui-json-buttons for="meta"></ui-json-buttons><ui-json id="meta">{ "name": "a" }</ui-json>`
    )
    const { copy } = await tools(buttons)
    expect(getComputedStyle(buttons).display).toBe("inline-flex")
    // the viewer draws no Copy of its own while a `<ui-json-buttons>` has it
    expect(viewer.shadowRoot!.querySelector("[part~=floating]")).toBeNull()
    expect(copy.getAttribute("exportparts")).toBe("button: button")

    const copied = vi.fn()
    viewer.addEventListener("ui-copied", (event) => copied((event as CustomEvent).detail.content))
    copy.click()
    await vi.waitFor(() => expect(copied).toHaveBeenCalled())
    expect(JSON.parse(copied.mock.calls[0]![0])).toEqual({ name: "a" })
    await vi.waitFor(() => expect(inner(copy).getAttribute("aria-label")).toBe("Copied"))
  })

  test("without `for`:  the viewer just after it", async () => {
    const { buttons, viewer } = await render(
      `<ui-json-buttons></ui-json-buttons><ui-json>{ "name": "a" }</ui-json>`
    )
    const { copy } = await tools(buttons)
    const copied = vi.fn()
    viewer.addEventListener("ui-copied", copied)
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue()
    onTestFinished(() => writeText.mockRestore())
    copy.click()
    await vi.waitFor(() => expect(copied).toHaveBeenCalled())
  })

  test("no viewer by that id:  no buttons, nothing shown, one console warning", async () => {
    const warn = watchWarnings()
    const { buttons } = await render(
      `<ui-json-buttons for="missing"></ui-json-buttons><ui-json id="meta">{ "name": "a" }</ui-json>`
    )
    await vi.waitFor(() => expect(warn).toHaveBeenCalledWith(expect.stringContaining('no <ui-json> with id "missing"')))
    expect(warn).toHaveBeenCalledTimes(1)
    expect(buttons.shadowRoot!.querySelector("ui-button")).toBeNull()
    expect(getComputedStyle(buttons).display).toBe("none")
  })

  test("without `for`, and no viewer after it:  no buttons, and a console warning", async () => {
    const warn = watchWarnings()
    const { buttons } = await render(`<ui-json-buttons></ui-json-buttons><span>not a viewer</span>`)
    await vi.waitFor(() => expect(warn).toHaveBeenCalledWith(expect.stringContaining("no <ui-json> just after it")))
    expect(buttons.shadowRoot!.querySelector("ui-button")).toBeNull()
  })

  test("a viewer added just after it, in the same frame, is found", async () => {
    const root = await ElementFixture.render<HTMLElement>(`<div><ui-json-buttons for="late"></ui-json-buttons></div>`)
    root.insertAdjacentHTML("beforeend", `<ui-json id="late">{ "a": 1 }</ui-json>`)
    await ElementFixture.settle()
    await tools(root.querySelector<HTMLElement>("ui-json-buttons")!)
  })
})
