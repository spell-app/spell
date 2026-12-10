import { afterEach, describe, expect, test } from "vite-plus/test"

import { modalHomeOf } from "spell/epic/tools/_assets/spell-doc-helpers.js"

/**
 * Where the comment pane goes for a block (`modalHomeOf()`), in a real browser, where `:modal` and the top layer are.
 * - Owen, 2026-11-28 (epic `epic-engine` I508):  "The code sample popups have a bullhorn but it doesn't do anything
 *   ... The bullhorn did bring up something -- but it was not in the modal."  The pane went into `main`, under the
 *   modal `<ui-modal>`, and everything outside a modal is inert.
 */

/** A dialog in a shadow root, showing its light-DOM children through a slot, as `<ui-modal>` does. */
class ShadowModal extends HTMLElement {
  constructor() {
    super()
    const dialog = document.createElement("dialog")
    dialog.append(document.createElement("slot"))
    this.attachShadow({ mode: "open" }).append(dialog)
  }
  get dialog() {
    return this.shadowRoot!.querySelector("dialog")!
  }
}
customElements.define("test-shadow-modal", ShadowModal)

afterEach(() => document.body.replaceChildren())

/** A `<main>` holding `html`, put on the page. */
function mainOf(html: string) {
  const main = document.createElement("main")
  main.innerHTML = html
  document.body.append(main)
  return main
}

describe("modalHomeOf()", () => {
  test("a block in no dialog:  the fallback", () => {
    const main = mainOf(`<p id="block">words</p>`)
    expect(modalHomeOf(main.querySelector("#block"), main)).toBe(main)
  })

  test("no block:  the fallback", () => {
    const main = mainOf("")
    expect(modalHomeOf(undefined, main)).toBe(main)
  })

  test("a block in a light-DOM dialog shown modal:  the dialog", () => {
    const main = mainOf(`<dialog><div><pre id="block">code</pre></div></dialog>`)
    const dialog = main.querySelector("dialog")!
    dialog.showModal()
    expect(modalHomeOf(main.querySelector("#block"), main)).toBe(dialog)
  })

  test("a dialog open but not modal:  the fallback", () => {
    const main = mainOf(`<dialog><pre id="block">code</pre></dialog>`)
    main.querySelector("dialog")!.show()
    expect(modalHomeOf(main.querySelector("#block"), main)).toBe(main)
  })

  test("a block slotted into a shadow root's modal dialog:  the slotted element holding it", () => {
    const main = mainOf(
      `<test-shadow-modal><section id="content"><pre id="block">code</pre></section></test-shadow-modal>`
    )
    const modal = main.querySelector<ShadowModal>("test-shadow-modal")!
    expect(modalHomeOf(main.querySelector("#block"), main)).toBe(main)
    modal.dialog.showModal()
    const home = modalHomeOf(main.querySelector("#block"), main)
    expect(home).toBe(main.querySelector("#content"))

    // what's put there takes the focus, which nothing outside the modal can
    const field = document.createElement("textarea")
    home.append(field)
    field.focus()
    expect(document.activeElement).toBe(field)
    const outside = document.createElement("textarea")
    main.append(outside)
    outside.focus()
    expect(document.activeElement).not.toBe(outside)
  })
})
