/****************
 * ### `ElementRegistry`
 * The custom element registry this copy of `spell/element` defines its tags in:
 * the page's own (`customElements`) unless a host hands it another.
 * - Why:  two Spell programs, or two versions of Spell, on one page.
 *   Each copy defines `<ui-button>` and its programs' tags in a registry of its own, and draws them in shadow roots
 *   made with it (`attachShadow({ customElementRegistry })`), so their definitions never meet.
 * - The platform's scoped custom element registries (`new CustomElementRegistry()`), where the browser has them
 *   (`ElementRegistry.hasScoped`:  Chromium 153 and Safari 26.6 do, Firefox 155 doesn't;  measured 2026-11-27).
 *   - Elsewhere `scoped()` hands back the page's registry:  a second definition of a tag is the first one, as before.
 * - Every place the element base defines or looks up a tag goes through `current`:
 *   `UIComponent.define()`, `DOMElement.defineEarly()`, `isAttached()`, `whenAttached()`;
 *   and each of our elements' shadow roots takes its element's registry (`shadowInitFor()`).
 *   - Still the page's registry:  hot reload (`HotDefinitions`, development only), and `RichAttributes`' check of
 *     whether a tag is defined at all.
 * - NOTE: what Solid's JSX draws is cloned through the page's registry (`document.importNode()`):
 *   inside a scoped shadow root, only markup parsed there (`innerHTML`, a page's own light DOM) upgrades from the
 *   scoped registry.  A Spell copy whose components draw other tags in JSX needs a Solid that clones with the root's
 *   registry (pinned in its test).
 * - STATIC and instance-free on purpose:  one current registry per copy of this module, which is what "a copy of
 *   Spell" means.
 * - Imports nothing:  `DOMElement` and `UIComponent` read it while they define tags.
 ****************/
export class ElementRegistry {
  /**
   * Does this browser have scoped custom element registries:  a registry of its own for a shadow root?
   * - `false` in node:  no registry at all.
   */
  static readonly hasScoped: boolean = ElementRegistry.scopedWorks()

  /**
   * Where this copy defines its tags, and finds them:  the page's own by default.
   * - Set it (or `use()` it) BEFORE this copy's families define their tags:  a tag stays in the registry it was
   *   defined in.
   * - `undefined` in node, which has no registry (a server render defines nothing).
   */
  static current: CustomElementRegistry | undefined = typeof customElements === "undefined" ? undefined : customElements

  /**
   * A new registry of its own, for a program or a Spell copy to define its tags in:  a scoped registry where the
   * browser has them, else the page's own (`hasScoped`).
   * - A shadow root made with it upgrades only the tags defined in it:  `ElementRegistry.attachShadow()`.
   * - throws `TypeError` in node, which has no registry
   */
  static scoped(): CustomElementRegistry {
    if (ElementRegistry.hasScoped) return new CustomElementRegistry()
    if (typeof customElements === "undefined") {
      throw new TypeError("ElementRegistry.scoped():  no custom element registry here;  call it in a browser")
    }
    return customElements
  }

  /**
   * Run `define` with `registry` current:  every tag it defines goes there (`UIComponent.define()`).
   * - Puts the one before back after, even when `define` throws.
   * - A family that waits for the page's runtime defines its tag later, in the registry current as it called
   *   `define()` (`UIComponent.define()` keeps it).
   */
  static use<T>(registry: CustomElementRegistry, define: () => T): T {
    const before = ElementRegistry.current
    ElementRegistry.current = registry
    try {
      return define()
    } finally {
      ElementRegistry.current = before
    }
  }

  /**
   * Give `host` a shadow root whose elements are `registry`'s:  where a program or a Spell copy draws.
   * - `registry` the page's own (no scoped registries here):  a plain open shadow root.
   * - throws as `attachShadow()` does:  a host that has one already
   */
  static attachShadow(host: Element, registry: CustomElementRegistry, init: Partial<ShadowRootInit> = {}): ShadowRoot {
    return host.attachShadow(ElementRegistry.withRegistry({ mode: "open", ...init }, registry))
  }

  /**
   * `init` for the shadow root of `element`, one of OUR elements:  with `element`'s own registry, when that's a
   * scoped one (`DOMElement.renderRoot`).
   * - Why:  a shadow root takes the page's registry unless told otherwise, so a `<ui-button>` drawn inside a scoped
   *   copy's `<ui-card>` would never upgrade (measured, Chromium 153 and Safari 26.6).
   */
  static shadowInitFor(element: Element, init: ShadowRootInit): ShadowRootInit {
    const registry = ElementRegistry.hasScoped ? element.customElementRegistry : null
    return registry ? ElementRegistry.withRegistry(init, registry) : init
  }

  /** `init` with `registry`, unless it's the page's own:  a shadow root takes that one by itself. */
  private static withRegistry(init: ShadowRootInit, registry: CustomElementRegistry): ShadowRootInit {
    const isScoped = ElementRegistry.hasScoped && registry !== customElements
    return isScoped ? { ...init, customElementRegistry: registry } : init
  }

  /**
   * Can this browser make a registry of its own, and give a shadow root one?
   * - Firefox 155 has the `CustomElementRegistry` class, but `new` throws "Illegal constructor".
   */
  private static scopedWorks(): boolean {
    if (typeof CustomElementRegistry === "undefined" || typeof document === "undefined") return false
    try {
      new CustomElementRegistry()
      return "initialize" in CustomElementRegistry.prototype
    } catch {
      return false
    }
  }
}
