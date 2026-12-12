import { describe, expect, it } from "vite-plus/test"

import { Fixture } from "spell/test-helpers/Fixture"
import type { DOMElement } from "spell/element"
import type { UIRoot } from "spell/ui/components/ui-root"

import "spell/ui/components/ui-root"

/**
 * `<es-minigrafico>`:  `<ui-sparkline>` in Spanish, its family loaded by the root, as a page loads it.
 * - Its own file:  a page that imports the sparkline's family first draws its texts before the root turns Spanish.
 */
describe("<es-minigrafico>", () => {
  it("speaks Spanish:  its tag, its attributes, what a screen reader hears and its tips", async () => {
    const root = Fixture.render<DOMElement>(
      `<ui-root lang="es"><es-minigrafico valores="1 4 - 2" etiqueta="Visitas"></es-minigrafico></ui-root>`
    )
    await root.ready
    await (root.component as UIRoot).settled
    const host = root.querySelector<DOMElement>("es-minigrafico")!
    await host.ready
    const spoken = () => host.shadowRoot!.querySelector("[role=figure]")!.getAttribute("aria-label")
    await expect.poll(spoken).toBe("Visitas:  4 valores, primero 1, último 2.  Mayor 4, menor 1.  Faltan 1.")
    const tips = [...host.shadowRoot!.querySelectorAll(".hit")].map((hit) => hit.getAttribute("aria-label"))
    expect(tips).toEqual(["1 de 4:  1", "2 de 4:  4", "3 de 4:  falta", "4 de 4:  2"])
  })
})
