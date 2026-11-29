import type { JSX } from "@solidjs/web"
import { describe, expect, test } from "vite-plus/test"

import { DOMElement, ElementRegistry, UIComponent, type ComponentVocabulary } from "spell/element"
import { ElementFixture } from "spell/test-helpers/ElementFixture"
import { Fixture } from "spell/test-helpers/Fixture"

/**
 * `ElementRegistry` (epic `solid-2-final` P40):  two copies of Spell, or two programs, on one page, each defining the
 * same tag in a registry of its own, through the platform's scoped custom element registries.
 * - Run in every browser (`SPELL_KIT_TEST_ALL=1`):  Chromium and Safari have them;  Firefox doesn't yet, and a second
 *   definition of a tag is the first one, as before.
 */

/** How many test tags were made:  every test defines its own. */
let tagCount = 0

/** A component class showing `text`, for tag `tag`, NOT defined yet. */
function componentShowing(tag: string, text: string) {
  const Class = class extends UIComponent<any> {
    render(): JSX.Element {
      return <span part="text">{text}</span>
    }
  }
  const vocabulary: ComponentVocabulary = {
    tag,
    noun: tag,
    attributes: [],
    events: [],
    slots: [],
    parts: [{ name: "text", description: "What it shows." }],
    states: [],
    texts: []
  }
  Object.defineProperty(Class.prototype, "vocabulary", { value: vocabulary })
  return Class as unknown as typeof UIComponent<any>
}

/** Define `Class` in `registry` (`ElementRegistry.use()`). */
function defineIn(registry: CustomElementRegistry, Class: typeof UIComponent<any>) {
  return ElementRegistry.use(registry, () => UIComponent.define.call(Class as never))
}

/** What a test element shows. */
function shown(element: Element | null | undefined) {
  return element?.shadowRoot?.querySelector("[part=text]")?.textContent
}

describe("ElementRegistry", () => {
  test("says whether the browser has scoped registries", () => {
    let works = true
    try {
      new CustomElementRegistry()
    } catch {
      works = false
    }
    expect(ElementRegistry.hasScoped).toBe(works)
    expect(ElementRegistry.current).toBe(customElements)
  })

  test("use() puts the registry before back, even when its define throws", () => {
    const registry = ElementRegistry.scoped()
    expect(() =>
      ElementRegistry.use(registry, () => {
        expect(ElementRegistry.current).toBe(registry)
        throw new Error("boom")
      })
    ).toThrow("boom")
    expect(ElementRegistry.current).toBe(customElements)
  })

  test.runIf(ElementRegistry.hasScoped)("keeps two definitions of one tag apart, each drawn in its own", async () => {
    const tag = `x-registry-${++tagCount}`
    const scoped = ElementRegistry.scoped()
    expect(scoped).not.toBe(customElements)
    defineIn(customElements, componentShowing(tag, "the page's"))
    defineIn(scoped, componentShowing(tag, "the other copy's"))
    const container = Fixture.render(`<div><${tag}></${tag}><section></section></div>`)
    const area = ElementRegistry.attachShadow(container.querySelector("section")!, scoped)
    area.innerHTML = `<${tag}></${tag}>`
    const [pages, others] = [container.querySelector(tag), area.querySelector(tag)]
    await ElementFixture.settle()
    expect(shown(pages)).toBe("the page's")
    expect(shown(others)).toBe("the other copy's")
    expect(pages!.constructor).not.toBe(others!.constructor)
    expect(DOMElement.isAttached(tag)).toBe(true)
  })

  test.runIf(ElementRegistry.hasScoped)("gives a scoped copy's elements shadow roots of its registry", async () => {
    const outerTag = `x-registry-outer-${++tagCount}`
    const innerTag = `x-registry-inner-${tagCount}`
    const scoped = ElementRegistry.scoped()
    defineIn(scoped, componentShowing(innerTag, "inner, scoped"))
    defineIn(scoped, componentShowing(outerTag, "outer"))
    const area = ElementRegistry.attachShadow(Fixture.render(`<div></div>`), scoped)
    area.innerHTML = `<${outerTag}></${outerTag}>`
    await ElementFixture.settle()
    const outer = area.querySelector(outerTag)!
    expect(shown(outer)).toBe("outer")
    // its shadow root takes its registry, so markup put in it upgrades to tags only the scoped copy defines
    expect(outer.shadowRoot!.customElementRegistry).toBe(scoped)
    outer.shadowRoot!.innerHTML = `<${innerTag}></${innerTag}>`
    await expect.poll(() => shown(outer.shadowRoot!.querySelector(innerTag))).toBe("inner, scoped")
    expect(customElements.get(innerTag)).toBeUndefined()
  })

  test.runIf(ElementRegistry.hasScoped)("NOTE:  Solid's templates clone through the page's registry", () => {
    // what a scoped copy's JSX draws inside its shadow roots is NOT upgraded by its registry (Solid's
    // `document.importNode()`):  pinned here, so a Solid that passes the registry shows up (`ElementRegistry`)
    const tag = `x-registry-template-${++tagCount}`
    const scoped = ElementRegistry.scoped()
    defineIn(scoped, componentShowing(tag, "scoped"))
    const area = ElementRegistry.attachShadow(Fixture.render(`<div></div>`), scoped)
    const template = document.createElement("template")
    template.innerHTML = `<${tag}></${tag}>`
    const cloned = document.importNode(template.content, true).firstChild as Element
    area.append(cloned)
    expect(cloned.constructor).toBe(HTMLElement)
  })

  test.skipIf(ElementRegistry.hasScoped)("hands back the page's registry where the browser lacks them", async () => {
    const tag = `x-registry-${++tagCount}`
    const registry = ElementRegistry.scoped()
    expect(registry).toBe(customElements)
    defineIn(registry, componentShowing(tag, "first"))
    // the second definition of the tag is the first one, as before
    defineIn(ElementRegistry.scoped(), componentShowing(tag, "second"))
    const host = Fixture.render(`<div></div>`)
    const area = ElementRegistry.attachShadow(host, registry)
    area.innerHTML = `<${tag}></${tag}>`
    await ElementFixture.settle()
    expect(shown(area.querySelector(tag))).toBe("first")
  })
})
