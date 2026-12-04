/*! Derived from `@solidjs/element` and `component-register`:  MIT licence, (c) Ryan Carniato. */
import { createEffect, getOwner, onCleanup, untrack } from "solid-js"

import { NodeType } from "spell/util/dom"
import type { E } from "spell/element"

// Import directly:  this file loads before the barrel's values are there (it holds only types for `E`)
import { Reactive } from "./Reactive"
import { ElementRegistry } from "./ElementRegistry"
import { RichAttributes } from "./RichAttributes"
import { SpellSolid } from "./SpellSolid"
// Import directly:  this file loads before the barrel's values are there (it holds only types for `E`)
import { StaleCatalogError } from "./elements.types"

/**
 * `HTMLElement`, or a stand-in outside a browser, so modules that define DOM elements can be IMPORTED during SSR
 * (the classes are never constructed there).
 * - Module-level, not a static:  the `extends` clause below reads it while the class is being defined.
 */
const HTMLElementOrShim = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement

/****************
 * ### `DOMElement`
 * The base class of every Spell UI DOM element:  the `<ui-button>` in the page, with its attributes,
 * properties and events.
 * As the platform's `<a>` is an `HTMLAnchorElement`, a `<ui-button>` is a `DOMElement`.
 *
 * - Its COMPONENT (a `UIComponent` subclass, `UIButton`) holds the state and draws the shadow DOM:
 *   `domElement.component` points at it, `component.domElement` back here.
 *   The component is built the first time the element connects, and lives across moves, until `dispose()`d.
 * - An element Solid draws is disposed with its drawing:  once the drawing that made it is let go AND the element is
 *   off the page (see "Disposed with its drawing").
 *
 * - This class is the browser's side of a custom element.
 *   Names marked "DOM API" are the browser's, from `HTMLElement` and the custom-element spec, not ours:
 *   - DOM API:  `connectedCallback()` (added to a page)
 *   - DOM API:  `disconnectedCallback()` (removed)
 *   - DOM API:  `connectedMoveCallback()` (moved within the page by `moveBefore()`:  no disconnect, no connect)
 *   - DOM API:  `attributeChangedCallback()` (an attribute changed)
 *   - DOM API:  `static observedAttributes`
 *   - DOM API:  `attachInternals()`, kept as `internals` (custom states, ARIA defaults, forms)
 *   - DOM API:  `attachShadow()`, the shadow root the component draws into (`renderRoot`)
 *   - DOM API:  `static formAssociated` and the four form callbacks, on form controls
 *   - DOM API:  `shadowRoot.referenceTarget`, where the browser has it:
 *     a page's `<label for>` reaching an element inside (`referTo()`)
 * - Ours:
 *   - `attributeValues`:  each attribute's normalized value, from its text or a property write
 *   - a property per attribute (`button.size = "large"`), and writing it back to the attribute ("reflection")
 *   - properties a page set before the tag was defined, kept ("the upgrade step")
 *   - the `ready` promise, custom states, the link to the component, swallowing clicks while disabled
 *   - the nearest root's defaults for the attributes it doesn't set (see "Root defaults")
 * - Each tag gets its OWN subclass, made by `UIComponent.define()` (`DOMElement.subclassForTag()`):
 *   its `tagSetup` says which attributes it has and how to build its component (see "The tag", at the end).
 *
 * - A family adds its own script API in a subclass, `DOM<Name>Element` (`DOMNagElement`):
 *   `elementSetup.DOMElement` names it.
 *   - It names its component's class too, `extends E.DOMElement<UINag>`:  so `this.component` is a `UINag`,
 *     and its script API calls it with no cast (`this.component?.close() ?? false`).
 *   - `C` is a type only:
 *     nothing checks at run time that the component really is one (`elementSetup.DOMElement` pairs them).
 * - NOTE: a member named like a property an attribute gets is refused when the tag is defined
 *   (one error naming each clash):  never add one a vocabulary attribute could be called.
 * - Knows its component only by type:  `UIComponent` imports this file, never the other way round.
 * - Began as solid-element's element class, with its fixes 2, 4, 5, 6 and 9 (numbered in its old `UPSTREAM.md`):
 *   folded in by epic `spell-element`, P2.
 ****************/
export class DOMElement<C extends E.UIComponent<any> = E.UIComponent<any>> extends HTMLElementOrShim {
  ////////////////
  // ## The element
  ////////////////

  /** This element's component;  `undefined` until it first connects, and again once it broke. */
  component?: C

  /** DOM API:  `attachInternals()`, attached in the constructor:  custom states, ARIA defaults, forms. */
  readonly internals: ElementInternals

  /**
   * Each attribute's value, converted (`size: "large"`, `disabled: true`), by its canonical camelCase key.
   * - Up to date at once, whether the attribute or the property was written:
   *   the component's getters (`this.size`) read it.
   * - The attribute's raw TEXT is not kept here:  it stays on the attribute (DOM API `getAttribute()`).
   */
  readonly attributeValues: Record<string, unknown> = {}

  /** Resolves once the first render is done with its styles adopted (or failed). */
  readonly ready: Promise<void>

  /** What the custom-element callbacks share:  see `ConnectedState`. */
  private readonly connectedState: ConnectedState

  constructor() {
    super()
    const connectedState: ConnectedState = (this.connectedState = {
      isMounted: false,
      releaseCallbacks: [],
      propertyChangedCallbacks: [],
      resolveReady: () => undefined
    })
    this.ready = new Promise((resolve) => (connectedState.resolveReady = resolve))
    this.internals = this.attachInternals()
    this.followDrawing()
    const definition = this.tagSetup?.elementDefinition
    if (definition) {
      for (const attribute of definition.attributes) {
        this.attributeValues[attribute.key] = definition.startingValue(attribute)
      }
      if (this.visibleAttribute) this.attributeValues[VISIBLE] = this.isVisibleInMarkup
      this.captureUpgradeValues(definition)
      // its tag grew since the platform defined it:  hear the attributes it doesn't ("A tag that grows")
      if (DOMElement.unobserved(this.constructor as DOMElementClass).length) DOMElement.watchAttributes(this, "replay")
    } else {
      // a tag defined early, its family not loaded yet:  pending until `attach()` ("Defined early")
      EARLY.get(this.constructor as DOMElementClass)?.pending.add(this)
      if (DOMElement.isPending(this)) {
        this.setState(PENDING, true)
        DOMElement.pendingMade?.(this.localName)
      }
    }
    // capture on the DOM element itself, so a disabled element swallows clicks before page listeners on it run
    this.addEventListener("click", (event) => this.swallowClickWhileDisabled(event), { capture: true })
    DOMElement.hotReloadHooks?.created(this)
  }

  ////////////////
  // ## Connection
  ////////////////

  /**
   * DOM API:  the element was added to a page.
   * - First time (or after `dispose()`):
   *   - re-apply properties set before the upgrade (a real write, so it reflects)
   *   - re-apply the functions and objects the page-wide patch held for it (`RichAttributes`)
   *   - read the markup's attributes for the family's script API (`<ui-code content="...">`)
   *   - build and render the component
   *   - hand it what the browser reported before it existed
   * - Every time:
   *   - the nearest root's defaults, and follow them while connected ("Root defaults")
   *   - the component's `onConnect()`
   * - NEVER writes default values to attributes:  a bare element grows no attributes, as a native one doesn't.
   */
  connectedCallback() {
    // pending:  nothing to settle or build until its family loads, and `attach()` connects it again
    if (DOMElement.isPending(this)) return
    this.settleVisible()
    this.restoreUpgradeValues()
    RichAttributes.replay(this, this.tagSetup?.elementDefinition)
    this.followRootDefaults()
    const { connectedState } = this
    if (!connectedState.isMounted) {
      connectedState.isMounted = true
      RichAttributes.readScriptApiAttributes(this, DOMElement, this.tagSetup?.elementDefinition)
      // a bare subclass defined without `subclassForTag()` (a test's stand-in) has no component
      this.tagSetup?.mountComponent(this)
      this.handOverEarlyFormState()
    }
    this.component?.onConnect()
  }

  /**
   * DOM API:  the element was removed from its page.
   * - The component stays, ready for the next connect:
   *   moving an element (re-parenting, sorting a list) keeps its state.
   * - Only `dispose()` ends it.
   */
  disconnectedCallback() {
    this.stopFollowingRootDefaults()
    this.component?.onDisconnect()
    // its drawing was let go while it was still on the page:  off it now, it's gone for good
    if (this.connectedState.drawingIsGone) this.goneForGood()
  }

  /**
   * DOM API:  the element was moved within its page by `moveBefore()`, where the browser has it.
   * - Defining it is what makes the browser call it INSTEAD of `disconnectedCallback()` and `connectedCallback()`:
   *   nothing the element set up while connected (overlays, observers, listeners) is torn down and set up again.
   * - What a move can change is looked at again:
   *   - the nearest root's defaults:  it may be under another root now ("Root defaults")
   *   - the component's `onMove()`
   * - A plain `insertBefore()` / `append()` of a connected element still disconnects and connects it:
   *   only `moveBefore()` moves.
   */
  connectedMoveCallback() {
    if (DOMElement.isPending(this)) return
    this.stopFollowingRootDefaults()
    this.followRootDefaults()
    this.component?.onMove()
  }

  /**
   * Release the component and everything it holds (release callbacks, newest first);  idempotent.
   * - The elements in its shadow root go with it, drawn or made from HTML (a `<ui-markdown>`'s `<ui-code>`):
   *   they're its own ("Disposed with its drawing").
   * - A later connect builds a new component.
   */
  dispose() {
    const { connectedState } = this
    if (!connectedState.isMounted) return
    connectedState.isMounted = false
    this.stopFollowingRootDefaults()
    connectedState.propertyChangedCallbacks.length = 0
    const own = this.shadowRoot ? DOMElement.elementsIn(this.shadowRoot) : []
    let callback
    while ((callback = connectedState.releaseCallbacks.pop())) callback(this)
    for (const element of own) if (!element.isConnected) element.dispose()
  }

  ////////////////
  // ## Disposed with its drawing
  //
  // An element lives until `dispose()`:  so moving it, or a page kept drawn while another is shown (`KeptPages`),
  // keeps its state.
  // An element Solid draws (a component's JSX, a program's drawing) is disposed by itself once it's gone for good
  // (epic `solid-2-final` I34):
  // - the drawing that made it is let go (the Solid owner it was made under is disposed:  a `<For>` row taken out,
  //   a `<Show>` branch left, a kept page let go, its host element disposed)
  // - AND it's off the page:  at once if it already is, else when it's next taken off
  // Without it, every element a drawing ever made stayed in memory:  its shadow root held by Solid's event delegation,
  // its component by the page-wide owner of every element's root (`Reactive.ownRoot()`).
  // - An element in a shadow root goes with its host's `dispose()`, drawn or not (HTML a component parsed).
  // - Any other element made outside any drawing (`document.createElement()` in a handler, parsed HTML) lives until
  //   `dispose()`, as before.
  // - Moved with `moveBefore()`, or re-parented within one task, it's never off the page:  nothing changes.
  ////////////////

  /**
   * Note the Solid owner the element is made under, so it's disposed with that drawing ("Disposed with its drawing").
   * - NEVER throws:  an owner that takes no cleanups (inside `createTrackedEffect()`) leaves the element to `dispose()`.
   */
  private followDrawing() {
    if (!getOwner()) return
    try {
      onCleanup(() => this.drawingEnded())
    } catch {
      // a scope that refuses cleanups:  the element lives until `dispose()`
    }
  }

  /** The DOM elements in `root`'s tree (not in theirs:  each one's own `dispose()` sees to those). */
  private static elementsIn(root: ShadowRoot): DOMElement[] {
    return [...root.querySelectorAll("*")].filter((element): element is DOMElement => element instanceof DOMElement)
  }

  /** The drawing that made it was let go:  disposed now if it's off the page, else when it's next taken off. */
  private drawingEnded() {
    this.connectedState.drawingIsGone = true
    if (!this.isConnected) this.goneForGood()
  }

  /** Off the page, its drawing let go:  disposed, and no longer waiting for its family if it's pending. */
  private goneForGood() {
    EARLY.get(this.constructor as DOMElementClass)?.pending.delete(this)
    this.dispose()
  }

  /** Run `callback` when the element is released (`dispose()`), newest first. */
  addReleaseCallback(callback: (domElement: DOMElement) => void) {
    this.connectedState.releaseCallbacks.push(callback)
  }

  ////////////////
  // ## Attributes and properties
  ////////////////

  /**
   * DOM API:  attribute `name` changed to `text` (`null`:  removed).
   * - Converts and stores it;  never writes it back (`primary="yes"` stays `"yes"`).
   * - Ignored while the element writes the attribute itself (reflection).
   * - Ignored too for an attribute whose property a page set before the upgrade:
   *   that value wins over the attributes the browser replays during it.
   */
  attributeChangedCallback(name: string, _old: string | null, text: string | null) {
    const definition = this.tagSetup?.elementDefinition
    const { connectedState } = this
    if (connectedState.reflecting === name) return
    const visibleAttribute = this.visibleAttribute
    const attribute = definition?.attributeNamed(name)
    // a vocabulary's own `hidden` (none ships one) keeps its meaning
    if (visibleAttribute && name === "hidden" && !attribute) return this.onHiddenAttributeChanged(text)
    if (!attribute || connectedState.upgradeValues?.has(attribute.property)) return
    if (attribute === visibleAttribute) return this.onVisibleAttributeChanged(text)
    this.setValue(attribute, definition.convert(attribute, text), "attribute")
    this.markOwnValue(attribute, text !== null)
  }

  /**
   * DOM API, widened:  sets an attribute, or what a function or object given to one stands for.
   * - A function or object (`on-ui-changed={f}`, `tree={tree}`):  a listener or a property (`RichAttributes`)
   * - Text for the family's script API (`content` on `<ui-code>`):  the property too
   * - Other text:  the attribute, as ever
   * - Why:  Solid sets a JSX prop it doesn't know this way, the value as it is,
   *   so our JSX needs no `prop:`.
   */
  override setAttribute(name: string, value: unknown) {
    const definition = this.tagSetup?.elementDefinition
    if (RichAttributes.isRich(value) || RichAttributes.isScriptApi(this, name, DOMElement, definition)) {
      return RichAttributes.apply(this, name, value, definition)
    }
    super.setAttribute(name, value as string)
  }

  /** DOM API, widened:  also drops what a rich value of `name` added (its listener, or its property). */
  override removeAttribute(name: string) {
    RichAttributes.clear(this, name, this.tagSetup?.elementDefinition)
    super.removeAttribute(name)
  }

  /** Call `callback` on every attribute value change, equal or not, until `dispose()`. */
  addPropertyChangedCallback(callback: PropertyChangedCallback) {
    this.connectedState.propertyChangedCallbacks.push(callback)
  }

  /**
   * Attribute `name`'s value, by its canonical name, whatever a translation calls it:
   * `valueNamed("selected")` of a Spanish `<es-casilla>`, whose property is `seleccionado`.
   * - For code that works on any tag, in any language:  `<ui-form>` reading a checkbox.
   * - throws a `TypeError` for a name the tag has no attribute by
   */
  valueNamed(name: string): unknown {
    return this.attributeValues[this.tagSetup.elementDefinition.attribute(name).key]
  }

  /**
   * SIDE EFFECT:  set attribute `name`'s value by its canonical name, as writing its property does
   * (`setValueNamed("selected", true)`) -- see `valueNamed()`.
   * - throws a `TypeError` for a name the tag has no attribute by
   */
  setValueNamed(name: string, value: unknown): void {
    const { elementDefinition } = this.tagSetup
    const attribute = elementDefinition.attribute(name)
    this.setValue(attribute, elementDefinition.convert(attribute, value), "property")
    this.markOwnValue(attribute, value != null)
  }

  /**
   * Store `value` for `attribute`, write it back to the attribute when it came from a property,
   * then call the change callbacks.
   * - Callbacks run on every write, equal or not:  setting the same value again is still a decision.
   */
  private setValue(attribute: E.ResolvedAttribute, value: unknown, source: ValueSource) {
    // `el.visible = x` writes `hidden` instead ("Shown or hidden")
    if (source === "property" && attribute === this.visibleAttribute) return this.writeVisible(value === true)
    if (source === "property" && attribute.reflect) this.reflectAttribute(attribute, value)
    this.storeValue(attribute, value, source)
  }

  /** Store `value` for `attribute` (no reflection), then call the change callbacks. */
  private storeValue(attribute: E.ResolvedAttribute, value: unknown, source: ValueSource) {
    const old = this.attributeValues[attribute.key]
    this.attributeValues[attribute.key] = value
    DOMElement.hotReloadHooks?.valueSet(this, attribute.key, source)
    for (const callback of this.connectedState.propertyChangedCallbacks.slice()) {
      callback(attribute.key, value, old, source)
    }
  }

  /** Write `value` to `attribute`'s attribute;  nothing when the text is already there. */
  private reflectAttribute(attribute: E.ResolvedAttribute, value: unknown) {
    this.writeAttribute(attribute.attribute, this.tagSetup.elementDefinition.attributeText(attribute, value))
  }

  /**
   * Write attribute `name` as `text` (`null`:  remove it), unheard by `attributeChangedCallback()`;
   * nothing when the text is already there.
   * - Synchronous:  the browser calls `attributeChangedCallback()` inside `setAttribute()`, which `reflecting` ignores.
   */
  private writeAttribute(name: string, text: string | null) {
    if (this.getAttribute(name) === text) return
    const { connectedState } = this
    const outer = connectedState.reflecting
    connectedState.reflecting = name
    try {
      if (text === null) this.removeAttribute(name)
      else this.setAttribute(name, text)
    } finally {
      connectedState.reflecting = outer
    }
  }

  ////////////////
  // ## Shown or hidden
  //
  // `visible` and the platform's `hidden` are ONE fact with two names, opposites (epic `spell-element`, P12):
  // - `el.visible` is always `!el.hidden`;  writing either one, as an attribute or a property, sets the fact
  // - the `hidden` attribute is where it's kept:  the browser, CSS and a page before its scripts load all read it
  // - the `visible` attribute is written back only if the page wrote one,
  //   so a page that only uses `hidden` never sees a `visible` attribute appear
  // - markup, everything written before the first connect:  `hidden` wins over `visible`;
  //   neither written:  the family decides (`elementSetup.visible`), and one that starts hidden writes `hidden`
  // - after that, the latest write wins
  // - the fact is kept in `attributeValues.visible` too, so the component reads it as any attribute (`isVisible`)
  //   and hears of each change;  it animates the change (`UIComponent`, "Shown or hidden")
  ////////////////

  /**
   * The shared `visible` attribute, resolved;  `undefined` on a tag without it
   * (a vocabulary that declares its own `visible`, or a bare test class).
   */
  private get visibleAttribute(): E.ResolvedAttribute | undefined {
    const definition = this.tagSetup?.elementDefinition
    return definition?.takesShared(VISIBLE) ? definition.attribute(VISIBLE) : undefined
  }

  /** What the markup says right now:  `ElementDefinition.visibleInMarkup()`. */
  private get isVisibleInMarkup(): boolean {
    return this.tagSetup.elementDefinition.visibleInMarkup((name) => this.getAttribute(name), this.tagSetup.visible)
  }

  /**
   * First connect:  settle what the markup says, and write it out.
   * - `hidden` when hidden and not written yet (`<ui-modal>`, `<ui-message visible="false">`);
   * - `visible="false"` where the page wrote a `visible` that `hidden` overruled (`<ui-message hidden visible>`).
   */
  private settleVisible() {
    const { connectedState } = this
    const attribute = this.visibleAttribute
    if (connectedState.isVisibleSettled || !attribute) return
    connectedState.isVisibleSettled = true
    this.writeVisible(this.isVisibleInMarkup, "attribute")
  }

  /**
   * Show or hide:  write `hidden` (and `visible`, where the page wrote one), then store the fact.
   * - `source`:  where the change came from;  a property write (`el.visible = false`) settles the markup first.
   * - A hidden element stays as the page hid it:  `hidden="until-found"` is kept.
   */
  private writeVisible(visible: boolean, source: ValueSource = "property") {
    const { connectedState } = this
    const attribute = this.visibleAttribute!
    connectedState.isVisibleSettled = true
    if (visible) this.writeAttribute("hidden", null)
    else if (!this.hasAttribute("hidden")) this.writeAttribute("hidden", "")
    // the page's own `visible`, rewritten only when it disagrees (`visible="yes"` stays as written)
    const text = this.getAttribute(attribute.attribute)
    const says = text !== null && this.tagSetup.elementDefinition.convert(attribute, text) === true
    if (text !== null && says !== visible) this.writeAttribute(attribute.attribute, visible ? "" : "false")
    this.storeValue(attribute, visible, source)
  }

  /** `hidden` was written by the page:  before the first connect, re-read the markup;  after it, the latest write wins. */
  private onHiddenAttributeChanged(text: string | null) {
    if (!this.connectedState.isVisibleSettled)
      return this.storeValue(this.visibleAttribute!, this.isVisibleInMarkup, "attribute")
    this.writeVisible(text === null, "attribute")
  }

  /**
   * `visible` was written by the page:  before the first connect, re-read the markup;  after it, the latest write wins.
   * - Removed:  neither name is written any more, unless `hidden` is,
   *   so the family decides again (`<ui-modal visible>` losing `visible` hides).
   */
  private onVisibleAttributeChanged(text: string | null) {
    const attribute = this.visibleAttribute!
    if (!this.connectedState.isVisibleSettled) return this.storeValue(attribute, this.isVisibleInMarkup, "attribute")
    if (text === null) return this.writeVisible(this.isVisibleInMarkup, "attribute")
    this.writeVisible(this.tagSetup.elementDefinition.convert(attribute, text) === true, "attribute")
  }

  ////////////////
  // ## The upgrade step
  //
  // A page (or a framework) may set `el.options = [...]` before the tag is defined, or before its family loads:
  // the value lands as an OWN property of the plain element,
  // which would hide the class's getter / setter forever.
  ////////////////

  /**
   * Constructor step:  take own properties set before the upgrade, and store their values at once.
   * - An attribute's property:  its value stored now, and set again at the first connect.
   * - Any other property the family's DOM element class has a setter for (`<ui-json>`'s `value`):
   *   set again, through that setter, at the first connect.
   */
  private captureUpgradeValues(definition: E.ElementDefinition) {
    const self = this as unknown as Record<string, unknown>
    for (const attribute of definition.attributes) {
      if (!Object.hasOwn(this, attribute.property)) continue
      const value = self[attribute.property]
      delete self[attribute.property]
      ;(this.connectedState.upgradeValues ??= new Map()).set(attribute.property, value)
      if (value != null) (this.connectedState.ownValues ??= new Set()).add(attribute.key)
      this.attributeValues[attribute.key] = definition.convert(attribute, value)
    }
    for (const property of Object.keys(this)) {
      if (!DOMElement.hasSetterFor(this, property)) continue
      const value = self[property]
      delete self[property]
      ;(this.connectedState.upgradeValues ??= new Map()).set(property, value)
    }
  }

  /** Does a class between `element`'s own and `HTMLElement` give `property` a setter? */
  private static hasSetterFor(element: HTMLElement, property: string): boolean {
    for (let proto = Object.getPrototypeOf(element); proto && proto !== HTMLElement.prototype;) {
      if (Object.getOwnPropertyDescriptor(proto, property)?.set) return true
      proto = Object.getPrototypeOf(proto)
    }
    return false
  }

  /** First-connect step:  set the captured values again, through the real setters (so they reflect). */
  private restoreUpgradeValues() {
    const values = this.connectedState.upgradeValues
    if (!values) return
    this.connectedState.upgradeValues = undefined
    for (const [property, value] of values) (this as unknown as Record<string, unknown>)[property] = value
  }

  ////////////////
  // ## Root defaults
  //
  // A root can say what an attribute is for every element of a tag inside it, unless the element says
  // (`<ui-root defaults>`:  every `<ui-button>` a pill;  epic `language` P28):
  // - the element's OWN value always wins:  its attribute, or a property set in code
  // - else the nearest root's default:  converted and checked as its attribute's text would be, stored in
  //   `attributeValues` with source `"default"`, so the component reads and redraws it as any attribute
  // - never written to the attribute:  the markup stays what the page wrote
  // - live:  while connected, the element follows the roots' settings (a Solid effect in a root of its own),
  //   and a removed attribute or a property set back to `undefined` falls back to the default
  // - `visible` never takes one:  shown or hidden is the page's to say
  // - the settings that find them are the component set's (`SpellSolidSettings.defaults`):
  //   this file can't import Spell UI, whose `RootSettings` keeps them
  ////////////////

  /**
   * Note whether the element now sets `attribute` itself;  when it stopped, take the root's default again.
   * - `isOwn`:  its attribute is written, or a property set it to something but `undefined` / `null`.
   */
  private markOwnValue(attribute: E.ResolvedAttribute, isOwn: boolean) {
    const { connectedState } = this
    if (isOwn) {
      ;(connectedState.ownValues ??= new Set()).add(attribute.key)
      connectedState.defaultedValues?.delete(attribute.key)
      return
    }
    if (!connectedState.ownValues?.delete(attribute.key) || !this.isConnected) return
    const defaults = DOMElement.defaultSettings
    if (defaults) this.applyRootDefaults(untrack(() => defaults.for(this, this.tagSetup.elementDefinition)))
  }

  /**
   * Connect step:  take the nearest root's defaults now, then follow them until the element disconnects.
   * - Now, untracked:  so the first render already draws them, and an effect that inserted the element tracks nothing.
   * - Then a Solid effect of its own (`Reactive.ownRoot()`):  safe in a `connectedCallback()` Solid's insertion runs.
   */
  private followRootDefaults() {
    const defaults = DOMElement.defaultSettings
    const { connectedState } = this
    const definition = this.tagSetup?.elementDefinition
    if (!defaults || !definition || connectedState.stopDefaults) return
    this.applyRootDefaults(untrack(() => defaults.for(this, definition)))
    connectedState.stopDefaults = Reactive.ownRoot((dispose) => {
      createEffect(
        () => defaults.for(this, definition),
        (found) => {
          this.applyRootDefaults(found)
        }
      )
      return dispose
    })
  }

  /** Stop following the roots' defaults (disconnected, or released);  the values stay as they are. */
  private stopFollowingRootDefaults() {
    const { connectedState } = this
    connectedState.stopDefaults?.()
    connectedState.stopDefaults = undefined
  }

  /**
   * Store each default the element doesn't set itself;  one no root gives any more goes back to its starting value.
   * - Nothing is stored, and nobody told, where the value is already that.
   */
  private applyRootDefaults(found: readonly E.AttributeDefault[]) {
    const { connectedState } = this
    const definition = this.tagSetup.elementDefinition
    const visibleAttribute = this.visibleAttribute
    const own = connectedState.ownValues
    const given = new Map<string, E.ResolvedAttribute>()
    for (const { attribute, value } of found) {
      if (own?.has(attribute.key) || attribute === visibleAttribute) continue
      given.set(attribute.key, attribute)
      this.storeIfChanged(attribute, definition.convert(attribute, value))
    }
    for (const [key, attribute] of connectedState.defaultedValues ?? []) {
      if (given.has(key) || own?.has(key)) continue
      this.storeIfChanged(attribute, definition.startingValue(attribute))
    }
    connectedState.defaultedValues = given.size ? given : undefined
  }

  /** Store a default's `value` for `attribute` (source `"default"`), unless it's already there. */
  private storeIfChanged(attribute: E.ResolvedAttribute, value: unknown) {
    if (Object.is(this.attributeValues[attribute.key], value)) return
    this.storeValue(attribute, value, "default")
  }

  /** The component set's defaults (`SpellSolidSettings.defaults`);  `undefined` when it has none, or none are installed. */
  private static get defaultSettings(): E.DefaultSettings | undefined {
    return SpellSolid.isInstalled ? SpellSolid.settings.defaults : undefined
  }

  ////////////////
  // ## Shadow root
  ////////////////

  /**
   * Where the component draws:  the shadow root, made on first use with the tag's `shadowRootInit`.
   * - A shadow root the server drew (a declarative `<template shadowrootmode>`) is used as is:
   *   what it holds is the element's `serverDrawing`, until its first render takes it.
   */
  get renderRoot(): ShadowRoot {
    const { connectedState } = this
    if (connectedState.root) return connectedState.root
    const existing = this.shadowRoot ?? this.internals.shadowRoot
    if (existing) {
      connectedState.serverDrawing = DOMElement.serverDrawingIn(existing)
      return (connectedState.root = existing)
    }
    // its shadow root's elements come from its own registry:  a scoped one's tags draw inside it (`ElementRegistry`)
    const init = ElementRegistry.shadowInitFor(this, this.tagSetup.shadowRootInit)
    return (connectedState.root = this.attachShadow(init))
  }

  /**
   * Make what the page says of this element reach `target`, an element in its shadow root:
   * a `<label for>` naming the element labels `target`, an `aria-describedby` describes it, a click on the label
   * reaches it ...
   * - A form control's inner `<input>`:  `<label for="email">` + `<ui-input id="email">` names the `<input>` itself,
   *   and a click on the label focuses it, or ticks a checkbox's.
   * - The platform's Reference Target (DOM API `shadowRoot.referenceTarget`), where the browser has it
   *   (`DOMElement.hasReferenceTarget`;  Chromium, from 2026).
   *   - Elsewhere it does nothing:  the component names its inner control itself
   *     (Spell UI's `ControlLabels` hands it the label's text as `aria-label`), as before.
   * - `target` is given an id when it has none (`control`);  `undefined` lets go.
   * - Call it as the target is drawn, from its `ref`:  the reference follows the element drawn last.
   * - NEVER throws.
   */
  referTo(target: Element | undefined): void {
    if (!DOMElement.hasReferenceTarget) return
    const root = this.renderRoot as ShadowRootWithReference
    if (!target) {
      root.referenceTarget = null
      return
    }
    if (!target.id) target.id = REFERENCE_ID
    root.referenceTarget = target.id
  }

  /**
   * Does this browser have Reference Target (`referTo()`):  a page's `<label for>` and ARIA references reaching an
   * element inside a shadow root?
   * - Chromium 153 does;  Firefox 155 and Safari 26.6 don't yet (measured with the installed Playwright, 2026-11-27).
   * - `false` in node, with no `ShadowRoot`:  a server render.
   */
  static readonly hasReferenceTarget: boolean =
    typeof ShadowRoot !== "undefined" && "referenceTarget" in ShadowRoot.prototype

  /**
   * What the server drew in the shadow root, before the first render took it;  `undefined` when it drew nothing.
   * - The first render draws again in its place (`takeServerDrawing()`), in the same task:
   *   nothing flashes, nothing moves.
   * - Its sheets (`<link rel="stylesheet">`, `<style>`) stay until the element's own are in (`markReady()`),
   *   so it stays styled meanwhile.
   */
  get serverDrawing(): ServerDrawing | undefined {
    return this.renderRoot && this.connectedState.serverDrawing
  }

  /**
   * Take what the server drew out of the shadow root, so a render can draw in its place;  returns it.
   * - Its sheets stay (see `serverDrawing`);  so does a node whose place the render takes:  focus moves to the
   *   new node in the same place (`ServerDrawing.focusPath`).
   * - Idempotent:  `undefined` the second time, or when the server drew nothing.
   */
  takeServerDrawing(): ServerDrawing | undefined {
    const drawing = this.serverDrawing
    if (!drawing || drawing.isTaken) return undefined
    drawing.isTaken = true
    drawing.focusPath = DOMElement.focusPathIn(this.renderRoot)
    for (const node of drawing.nodes) node.remove()
    return drawing
  }

  /**
   * Move the focus back where it was in the server's drawing:  to the element at the same place in the new one.
   * - After a render drew in place of the server's (`takeServerDrawing()`).
   */
  restoreServerFocus() {
    const path = this.connectedState.serverDrawing?.focusPath
    if (!path) return
    let element: Element | undefined
    let children: readonly Element[] = DOMElement.drawnChildren(this.renderRoot)
    for (const index of path) {
      element = children[index]
      if (!element) return
      children = [...element.children]
    }
    ;(element as HTMLElement | undefined)?.focus?.({ preventScroll: true })
  }

  /** Drop the server's sheets:  the element's own are in.  Once. */
  private dropServerSheets() {
    const drawing = this.connectedState.serverDrawing
    if (!drawing) return
    this.connectedState.serverDrawing = undefined
    for (const sheet of drawing.sheets) sheet.remove()
  }

  /** What the server drew in `root`;  `undefined` for an empty root. */
  private static serverDrawingIn(root: ShadowRoot): ServerDrawing | undefined {
    if (!root.childNodes.length) return undefined
    const sheets: Element[] = []
    const nodes: ChildNode[] = []
    for (const node of root.childNodes) {
      if (DOMElement.isSheet(node)) sheets.push(node as Element)
      else nodes.push(node)
    }
    return { nodes, sheets, isTaken: false }
  }

  /** A `<link rel="stylesheet">` or `<style>`. */
  private static isSheet(node: Node): boolean {
    if (node.nodeType !== NodeType.element) return false
    const element = node as Element
    return (
      element.localName === "style" ||
      (element.localName === "link" && /\bstylesheet\b/i.test(element.getAttribute("rel") ?? ""))
    )
  }

  /** The drawn elements of `root`, in order:  its sheets left out, so a path means the same in both drawings. */
  private static drawnChildren(root: ShadowRoot): Element[] {
    return [...root.children].filter((child) => !DOMElement.isSheet(child))
  }

  /** Where the focus is in `root`, as each element's index among its parent's elements;  `undefined`:  not there. */
  private static focusPathIn(root: ShadowRoot): number[] | undefined {
    let element = root.activeElement
    if (!element) return undefined
    const path: number[] = []
    for (; element.parentNode !== root; element = element.parentElement!) {
      if (!element.parentElement) return undefined
      path.unshift([...element.parentElement.children].indexOf(element))
    }
    path.unshift(DOMElement.drawnChildren(root).indexOf(element))
    return path
  }

  ////////////////
  // ## Forms
  //
  // The browser calls these on a tag defined with DOM API `static formAssociated = true`
  // (`elementSetup.isAFormControl`);  on any other tag, never.
  ////////////////

  /** DOM API:  the element's form owner changed (`null`:  none).  Calls the component's `onFormAssociated()`. */
  formAssociatedCallback(form: HTMLFormElement | null) {
    if (this.component) this.component.onFormAssociated(form)
    else (this.connectedState.earlyForm ??= {}).form = form
  }

  /**
   * DOM API:  a `<fieldset disabled>` around the element started or stopped disabling it.
   * Calls the component's `onFormDisabled()`.
   */
  formDisabledCallback(disabled: boolean) {
    if (this.component) this.component.onFormDisabled(disabled)
    else (this.connectedState.earlyForm ??= {}).disabled = disabled
  }

  /** DOM API:  the form was reset.  Calls the component's `onFormReset()`. */
  formResetCallback() {
    this.component?.onFormReset()
  }

  /**
   * DOM API:  the browser restored a value (back / forward, autofill;  `mode`:  `"restore"` / `"autocomplete"`).
   * Calls the component's `onFormStateRestore()`.
   */
  formStateRestoreCallback(state: File | string | FormData | null, mode: string) {
    this.component?.onFormStateRestore(state, mode)
  }

  /**
   * After the component was built:  hand it what the browser reported before it existed.
   * - Why:  the browser calls DOM API `formAssociatedCallback()` as the element is INSERTED,
   *   before `connectedCallback()` builds the component.
   */
  private handOverEarlyFormState() {
    const early = this.connectedState.earlyForm
    const { component } = this
    if (!early || !component) return
    this.connectedState.earlyForm = undefined
    if (early.form !== undefined) component.onFormAssociated(early.form)
    if (early.disabled !== undefined) component.onFormDisabled(early.disabled)
  }

  ////////////////
  // ## States
  ////////////////

  /** Add or remove custom state `name` (DOM API `:state(name)`). */
  setState(name: string, on: boolean) {
    if (on) this.internals.states.add(name)
    else this.internals.states.delete(name)
  }

  /**
   * Resolve `ready`, and show `:state(ready)`:  called by the component once it has rendered with styles,
   * or by the error path.
   * - Not on a tag whose vocabulary has a `ready` state of its own:  `<ui-root>`'s means everything inside is ready.
   */
  markReady() {
    const states = this.tagSetup?.elementDefinition.vocabulary.states
    if (!states?.some(({ name }) => name === READY)) this.setState(READY, true)
    this.dropServerSheets()
    this.connectedState.resolveReady()
  }

  ////////////////
  // ## Events
  ////////////////

  /** Swallow clicks while the component says the element is disabled. */
  private swallowClickWhileDisabled(event: MouseEvent) {
    if (!this.component?.isDisabled) return
    event.preventDefault()
    event.stopImmediatePropagation()
  }

  ////////////////
  // ## The tag
  //
  // Each tag's OWN subclass carries a `tagSetup` (made by `subclassForTag()`, swapped in place by hot reload).
  ////////////////

  /**
   * What this tag's class carries (`TagSetup`):
   * its definition, shadow root options, whether it's a form control, how to build its component.
   * - Set on each tag's own class by `subclassForTag()`;  `undefined` on `DOMElement` and the family bases.
   */
  declare static tagSetup: TagSetup

  /** This element's class's `tagSetup`. */
  private get tagSetup(): TagSetup {
    return (this.constructor as DOMElementClass).tagSetup
  }

  /** DOM API:  the attributes the browser reports changes of (`attributeChangedCallback()`), read once at definition. */
  static get observedAttributes(): string[] {
    const definition = this.tagSetup?.elementDefinition
    return definition ? DOMElement.observedAttributesFor(definition) : []
  }

  /**
   * The attributes a tag of `definition` observes:
   * each of its attributes, and the platform's `hidden` where it's `visible` turned round ("Shown or hidden").
   */
  static observedAttributesFor(definition: E.ElementDefinition): string[] {
    const names = definition.attributes.map(({ attribute }) => attribute)
    return definition.takesShared(VISIBLE) && !names.includes("hidden") ? [...names, "hidden"] : names
  }

  /**
   * Make the class for one tag:
   * a subclass of `Base` carrying `tag`, a property per attribute and DOM API `static formAssociated`.
   * - Not defined yet:  `UIComponent.define()` does that.
   * - Throws a `TypeError` naming EVERY attribute property that would hide a member of the element
   *   (epic `spell-element`, Q6).
   */
  static subclassForTag(Base: AnyDOMElementClass, tag: TagSetup): DOMElementClass {
    const name = className(tag.elementDefinition.tag)
    const Class = { [name]: class extends Base {} }[name] as unknown as DOMElementClass
    Class.tagSetup = tag
    Object.defineProperty(Class, "formAssociated", { value: tag.isAFormControl })
    DOMElement.defineProperties(Class)
    return Class
  }

  /**
   * Put a getter / setter per attribute on `Class.prototype`, from `Class.tagSetup`.
   * - Reading one gives the converted value;  writing one converts, stores, and writes the attribute back.
   * - On the PROTOTYPE, so `"size" in button` is true before the element connects (frameworks check it).
   * - Throws first, changing nothing, when any would hide a member of the element by accident.
   * - A property the vocabulary NAMES itself (`property: "inputMode"`, even one its attribute name camelCased,
   *   `property: "title"`) takes over the member on purpose:  `<ui-input>`'s `inputMode` mirrors the browser's own,
   *   and a view's `title` is its own (`viewAttributeFor()`).
   */
  static defineProperties(Class: DOMElementClass) {
    const { elementDefinition } = Class.tagSetup
    const prototype = Class.prototype
    const clashes = elementDefinition.attributes
      .filter(({ spec, key, property }) => property === key && spec.property !== property)
      .map(({ property }) => property)
      .filter((property) => property in prototype || INSTANCE_FIELDS.includes(property))
    if (clashes.length) {
      throw new TypeError(
        `<${elementDefinition.tag}>:  ${clashes.map((property) => JSON.stringify(property)).join(", ")} ` +
          `would hide the element's own member${clashes.length === 1 ? "" : "s"};  ` +
          `rename the attribute's property in its vocabulary (\`property: "..."\`)`
      )
    }
    for (const attribute of elementDefinition.attributes) {
      Object.defineProperty(prototype, attribute.property, {
        get(this: DOMElement) {
          return this.attributeValues[attribute.key]
        },
        set(this: DOMElement, value: unknown) {
          this.setValue(attribute, this.tagSetup.elementDefinition.convert(attribute, value), "property")
          this.markOwnValue(attribute, value != null)
        },
        enumerable: true,
        configurable: true
      })
    }
  }

  /** Remove the properties `defineProperties()` put on `Class.prototype` (hot reload, before it puts new ones). */
  static removeProperties(Class: DOMElementClass) {
    for (const { property } of Class.tagSetup.elementDefinition.attributes) {
      delete (Class.prototype as unknown as Record<string, unknown>)[property]
    }
  }

  ////////////////
  // ## Defined early
  //
  // A root (`<ui-root>`) defines every tag it knows BEFORE that tag's family loads (epic `solid-17`, P7):
  // - so each such element is one of ours from the start:  its own `setAttribute()` keeps a function or object
  //   given to it (`RichAttributes`), with no page-wide patch
  // - it's PENDING meanwhile:  `:state(pending)`, no component, its values held
  // - when its family loads, `UIComponent.define()` ATTACHES it instead of defining it (`attach()`):
  //   the family's DOM element class is spliced in, and every pending element is set up as an upgrade would
  // - "its family has loaded" is `isAttached()` / `whenAttached()` / `notAttached`, never `:defined`
  // - NOTE: a family DOM class (`DOMNagElement`) has NO instance fields of its own, only `declare`d ones (lazy getters
  //   for a default):  an element made before its family loads never runs a field definition.  Spell UI's catalog
  //   test checks every tag.
  ////////////////

  /**
   * Define `tag` now, before its family loads:  a pending element until `attach()` (see "Defined early").
   * - `early`:  what the platform fixes as the tag is defined, so it must be right before the family exists:
   *   the attributes it observes, and whether it's a form control (from the root's catalog).
   * - Nothing when `tag` is defined already;  returns the class otherwise.
   */
  static defineEarly(tag: string, early: EarlyTag): DOMElementClass | undefined {
    const registry = ElementRegistry.current!
    if (registry.get(tag)) return undefined
    const name = className(tag)
    const Class = { [name]: class extends DOMElement {} }[name] as unknown as DOMElementClass
    let resolve = () => {}
    const attached = new Promise<void>((done) => (resolve = done))
    EARLY.set(Class, { ...early, tag, pending: new Set(), isAttached: false, attached, resolve })
    Object.defineProperty(Class, "formAssociated", { value: early.isAFormControl })
    Object.defineProperty(Class, "observedAttributes", { value: [...early.attributes] })
    registry.define(tag, Class)
    return Class
  }

  /**
   * Told of every element made while its tag is pending (defined early, its family not loaded):  its tag.
   * - So a page can load a family the FIRST time one of its elements is made, anywhere:  in the page, in another
   *   element's shadow root, or by a script (`document.createElement()`), which no root's scan of its content sees.
   * - Spell UI's `RootLoader.loadOnFirstUse()` sets it, on the docs pages (epic `solid-2-final` P7);
   *   none elsewhere, so it's one property read per pending element.
   * - Called from the element's constructor:  it MUST NOT touch the element, only start a load.
   */
  static pendingMade?: (tag: string) => void

  /** Is `Class` a tag defined early whose family hasn't loaded? */
  static isEarly(Class: CustomElementConstructor | undefined): Class is DOMElementClass {
    const early = Class && EARLY.get(Class as DOMElementClass)
    return !!early && !early.isAttached
  }

  /**
   * Its family has loaded:  `Class`, defined early, becomes `Base`'s with `tag`'s setup, and every pending element
   * of it is set up as an upgrade would (its attributes read, properties set early taken, connected again).
   * - `UIComponent.define()` calls it, for a tag already defined early.
   * - throws a `StaleCatalogError` (a `TypeError`) when the root's catalog no longer matches the family (form
   *   control, observed attributes):  the platform fixed those when the tag was defined, so its catalog must be
   *   regenerated
   */
  static attach(Class: DOMElementClass, Base: AnyDOMElementClass, tag: TagSetup) {
    const early = EARLY.get(Class)!
    const missing = DOMElement.observedAttributesFor(tag.elementDefinition).filter(
      (attribute) => !early.attributes.includes(attribute)
    )
    const isFormControlWrong = tag.isAFormControl !== early.isAFormControl
    if (isFormControlWrong || missing.length) {
      throw new StaleCatalogError(
        `<${early.tag}>:  its root's catalog is stale (${missing.length ? `no ${missing.join(", ")}` : "form control"});  ` +
          "regenerate it (Spell UI's `yarn gen:root`, a pack's `spell-pack build`)",
        { cause: { tag: early.tag, missing, isFormControlWrong } }
      )
    }
    if (Base !== DOMElement) {
      Object.setPrototypeOf(Class, Base)
      Object.setPrototypeOf(Class.prototype, Base.prototype)
    }
    Class.tagSetup = tag
    DOMElement.defineProperties(Class)
    early.isAttached = true
    for (const element of early.pending) element.attachPending()
    early.pending.clear()
    early.resolve()
  }

  /** Is `element` pending:  its tag defined early, its family not loaded yet? */
  static isPending(element: Element): boolean {
    return DOMElement.isEarly(element.constructor as CustomElementConstructor)
  }

  /** Has `tag`'s family loaded:  defined, and not early only? */
  static isAttached(tag: string): boolean {
    const Class = ElementRegistry.current?.get(tag)
    return !!Class && !DOMElement.isEarly(Class)
  }

  /** Resolves once `tag`'s family has loaded:  `customElements.whenDefined()`, waiting out an early definition. */
  static async whenAttached(tag: string): Promise<void> {
    const Class = await ElementRegistry.current!.whenDefined(tag)
    await EARLY.get(Class as DOMElementClass)?.attached
  }

  /** CSS selector for elements whose family hasn't loaded:  not defined at all, or defined early and pending. */
  static readonly notAttached = ":is(:not(:defined), :state(pending))"

  /** `attach()`'s step for one pending element:  what its constructor and the upgrade would have done. */
  private attachPending() {
    const definition = this.tagSetup.elementDefinition
    for (const attribute of definition.attributes) {
      this.attributeValues[attribute.key] = definition.startingValue(attribute)
    }
    if (this.visibleAttribute) this.attributeValues[VISIBLE] = this.isVisibleInMarkup
    this.captureUpgradeValues(definition)
    for (const name of DOMElement.observedAttributesFor(definition)) {
      const text = this.getAttribute(name)
      if (text !== null) this.attributeChangedCallback(name, null, text)
    }
    this.setState(PENDING, false)
    if (this.isConnected) this.connectedCallback()
  }

  ////////////////
  // ## A tag that grows
  //
  // The platform reads a tag's observed attributes ONCE, as it defines it.
  // A tag whose definition later gains attributes (hot reload, `HotDefinitions`;  a program edited as it runs, the
  // app's `SpellElement`) hears the new ones through a `MutationObserver` on each element instead.
  ////////////////

  /**
   * SIDE EFFECT:  `Class` takes `next`, a definition with MORE attributes, in place:  its live `elements` keep
   * everything they had, and gain the new attributes.
   * - The new attributes' properties go on `Class.prototype` (`defineProperties()`).
   * - Each element's value of a new attribute:  converted from its attribute, if it has one, else the starting value.
   * - Each element hears the new attributes (`watchAttributes()`), as one made from now on does.
   * - NEVER re-renders:  the elements' components stay as they are, and read the new values through their element.
   * - `elements`:  every element of `Class` still in memory, connected or not.
   * - throws a `TypeError`, changing nothing, when `next` drops an attribute `Class` has,
   *   or when a new attribute's property would hide a member of the element (as a first definition would)
   */
  static addAttributes(Class: DOMElementClass, next: TagSetup, elements: Iterable<DOMElement>) {
    const previous = Class.tagSetup.elementDefinition
    const keys = new Set(next.elementDefinition.attributes.map(({ key }) => key))
    const dropped = previous.attributes.filter(({ key }) => !keys.has(key)).map(({ attribute }) => attribute)
    if (dropped.length) {
      throw new TypeError(`DOMElement.addAttributes():  <${previous.tag}> would lose ${dropped.join(", ")};  only add`)
    }
    // dry run on a stand-in:  a clash throws BEFORE anything changed
    const Probe = class extends (Object.getPrototypeOf(Class) as AnyDOMElementClass) {} as unknown as DOMElementClass
    Probe.tagSetup = next
    DOMElement.defineProperties(Probe)
    DOMElement.observedByPlatform(Class)
    DOMElement.removeProperties(Class)
    Class.tagSetup = next
    DOMElement.defineProperties(Class)
    const added = next.elementDefinition.attributes.filter(
      ({ key }) => !previous.attributes.some((it) => it.key === key)
    )
    for (const element of elements) {
      for (const attribute of added) {
        const text = element.getAttribute(attribute.attribute)
        element.attributeValues[attribute.key] =
          text === null
            ? next.elementDefinition.startingValue(attribute)
            : next.elementDefinition.convert(attribute, text)
      }
      DOMElement.watchAttributes(element)
    }
  }

  /**
   * The attributes the platform observes for `Class`:  fixed when it was defined.
   * - Recorded the first time a tag grows, before its definition changes:
   *   `observedAttributes` reads the CURRENT definition, not what the platform took.
   */
  static observedByPlatform(Class: DOMElementClass): string[] {
    let names = PLATFORM_OBSERVED.get(Class)
    if (!names) PLATFORM_OBSERVED.set(Class, (names = [...Class.observedAttributes]))
    return names
  }

  /** The attributes `Class`'s current definition observes and the platform doesn't (`watchAttributes()`). */
  static unobserved(Class: DOMElementClass): string[] {
    const platform = PLATFORM_OBSERVED.get(Class)
    if (!platform || !Class.tagSetup) return []
    return DOMElement.observedAttributesFor(Class.tagSetup.elementDefinition).filter((name) => !platform.includes(name))
  }

  /**
   * Hear the attributes `domElement`'s tag observes now and the platform doesn't (its tag grew), as
   * DOM API `attributeChangedCallback()` would:  a `MutationObserver` on the element calls it.
   * - after the platform's reports:  a mutation observer's callback runs in a microtask
   * - `replay`:  report the ones it has already too (an element made after the tag grew, its markup's attributes)
   * - none left:  stops listening
   */
  static watchAttributes(domElement: DOMElement, replay?: "replay") {
    const names = DOMElement.unobserved(domElement.constructor as DOMElementClass)
    ATTRIBUTE_WATCHERS.get(domElement)?.disconnect()
    ATTRIBUTE_WATCHERS.delete(domElement)
    if (!names.length) return
    const watcher = new MutationObserver((records) => {
      for (const { attributeName, oldValue } of records) {
        if (attributeName)
          domElement.attributeChangedCallback(attributeName, oldValue, domElement.getAttribute(attributeName))
      }
    })
    watcher.observe(domElement, { attributes: true, attributeFilter: names, attributeOldValue: true })
    ATTRIBUTE_WATCHERS.set(domElement, watcher)
    if (!replay) return
    queueMicrotask(() => {
      for (const name of names) {
        const text = domElement.getAttribute(name)
        if (text !== null) domElement.attributeChangedCallback(name, null, text)
      }
    })
  }

  ////////////////
  // ## Hot reload
  ////////////////

  /**
   * What every DOM element tells hot reload (`HotDefinitions` installs it):  that it was made, and where each
   * attribute value came from.
   * - In `yarn dev`, and on a page that swaps in a rebuilt component pack (Spell UI's `PackHotSwap`, epic
   *   `epic-engine` I116);  none on any other page, so each call is one property read.
   * - Until I116 every call was under `import.meta.hot`, so a build dropped them:  a page's elements were never
   *   tracked, and a swapped pack's elements never re-rendered.
   */
  static hotReloadHooks?: DOMElementHotHooks
}

/** Readable class name for devtools:  `ui-button` => `UiButton`. */
function className(tag: string): string {
  return tag.replace(/(^|-)(\w)/g, (_match, _dash, char: string) => char.toUpperCase()).replace(/\W/g, "")
}

/**
 * `DOMElement`'s own instance fields:  an attribute property of one of these names would be hidden by it.
 * - `in prototype` can't see them (they're made per instance):  keep this list in step with the class.
 */
const INSTANCE_FIELDS: readonly string[] = ["internals", "attributeValues", "component", "ready", "connectedState"]

/** The shared `visible` attribute's canonical name and key (`SharedVocabulary`). */
const VISIBLE = "visible"

/** The state of an element defined early whose family hasn't loaded ("Defined early"). */
const PENDING = "pending"

/** The state of an element ready to go:  rendered with its styles (`markReady()`). */
const READY = "ready"

/** Each class defined early (`defineEarly()`), and its state until its family loads. */
const EARLY = new WeakMap<DOMElementClass, EarlyState>()

/** The attributes the platform observes, per tag class, as it defined it (`observedByPlatform()`). */
const PLATFORM_OBSERVED = new WeakMap<DOMElementClass, string[]>()

/** The id `referTo()` gives a target with none:  ids are the shadow root's own, so one name serves every element. */
const REFERENCE_ID = "control"

/**
 * A shadow root with the platform's Reference Target (`referTo()`):  TypeScript's DOM types don't have it yet.
 * - `null`:  none;  page references stop at the element itself.
 */
type ShadowRootWithReference = ShadowRoot & { referenceTarget: string | null }

/** Each element's watcher of the attributes the platform doesn't observe (`watchAttributes()`). */
const ATTRIBUTE_WATCHERS = new WeakMap<DOMElement, MutationObserver>()

////////////////
// ## Types
////////////////

/** The class `subclassForTag()` makes for one tag. */
export type DOMElementClass = AnyDOMElementClass & { new (): DOMElement }

/**
 * `DOMElement`, or a family's subclass of it (`DOMNagElement`):
 * the class a tag's own DOM element class is made from (`elementSetup.DOMElement`, `subclassForTag()`'s `Base`).
 * - Why not plain `typeof DOMElement`:  every family's subclass fits this type, and not that one.
 *   - `DOMElement<C>` names its component class.
 *   - `typeof DOMElement` means "a class that works for ANY `C`":
 *     `DOMNagElement` works only for `UINag`, so TypeScript refuses it there.
 *   - This type says "for SOME component class".
 */
export type AnyDOMElementClass = typeof DOMElement<E.UIComponent<any>>

/** What one tag's class carries:  `subclassForTag()`'s input (hot reload swaps it in place). */
export type TagSetup = {
  /** the tag's definition:  its attributes, their names and how they convert */
  elementDefinition: E.ElementDefinition
  /** options for its shadow root (DOM API `attachShadow()`):  always open;  focus delegation and slot assignment vary */
  shadowRootInit: ShadowRootInit
  /** DOM API `static formAssociated`:  read once, at definition */
  isAFormControl: boolean
  /** what it shows when the page writes neither `visible` nor `hidden`:  `elementSetup.visible` */
  visible: E.StartsVisible
  /** build and render the component;  called on the element's first connect (and again after `dispose()`) */
  mountComponent: (domElement: DOMElement) => void
}

/** What `defineEarly()` needs of a tag before its family loads:  what the platform fixes as it's defined. */
export type EarlyTag = {
  /** every attribute it observes:  its vocabulary's, the shared ones, and `hidden` */
  readonly attributes: readonly string[]
  /** DOM API `static formAssociated`:  is it a form control? */
  readonly isAFormControl: boolean
}

/** A class defined early:  its `EarlyTag`, and its pending elements until `attach()`. */
type EarlyState = EarlyTag & {
  /** the tag */
  readonly tag: string
  /** its elements made before its family loaded:  set up by `attach()` */
  readonly pending: Set<DOMElement>
  /** its family has loaded */
  isAttached: boolean
  /** resolves when it does (`whenAttached()`) */
  readonly attached: Promise<void>
  /** resolves `attached` */
  readonly resolve: () => void
}

/** A change callback (`addPropertyChangedCallback()`):  key, new value, old value, where it came from. */
export type PropertyChangedCallback = (key: string, value: unknown, old: unknown, source: ValueSource) => void

/**
 * Where an attribute value came from:  its attribute's text, a property write,
 * or the nearest root's default ("Root defaults").
 */
export type ValueSource = "attribute" | "property" | "default"

/** Hot reload's hooks into every DOM element:  `HotDefinitions` installs them, in development only. */
export type DOMElementHotHooks = {
  /** a DOM element was made */
  created(domElement: DOMElement): void
  /** an attribute value was written */
  valueSet(domElement: DOMElement, key: string, source: ValueSource): void
}

/**
 * What `DOMElement`'s custom-element callbacks share, kept in ONE private field, `connectedState`:
 * one name an attribute property could clash with, not one per member below.
 */
/**
 * What the server drew in an element's shadow root (`DOMElement.serverDrawing`), until the first render takes it.
 */
export type ServerDrawing = {
  /** what it drew, its sheets left out */
  nodes: ChildNode[]
  /** its `<link rel="stylesheet">`s and `<style>`s:  they style the root until the element's own sheets are in */
  sheets: Element[]
  /** a render has drawn in its place (`takeServerDrawing()`) */
  isTaken: boolean
  /** where the focus was in it then, by element index (`restoreServerFocus()`);  `undefined`:  not in it */
  focusPath?: number[]
}

type ConnectedState = {
  /** the component has been built (and not disposed since) */
  isMounted: boolean
  /** `addReleaseCallback()`'s */
  releaseCallbacks: ((domElement: DOMElement) => void)[]
  /** `addPropertyChangedCallback()`'s */
  propertyChangedCallbacks: PropertyChangedCallback[]
  /** resolves `ready` */
  resolveReady: () => void
  /** the attribute being written back right now, whose `attributeChangedCallback()` is ignored */
  reflecting?: string
  /** properties set before the upgrade, by property name, until the first connect */
  upgradeValues?: Map<string, unknown>
  /** the markup's `visible` / `hidden` has been settled ("Shown or hidden"):  the latest write wins from now on */
  isVisibleSettled?: boolean
  /** the shadow root, once made */
  root?: ShadowRoot
  /** what the server drew in the shadow root, until the element's own sheets are in (`DOMElement.serverDrawing`) */
  serverDrawing?: ServerDrawing
  /** form state the browser reported before the component existed */
  earlyForm?: { form?: HTMLFormElement | null; disabled?: boolean }
  /** the attributes the element sets itself (its attribute, or a property), by key:  no root's default reaches them */
  ownValues?: Set<string>
  /** the attributes holding a root's default right now, by key */
  defaultedValues?: Map<string, E.ResolvedAttribute>
  /** stops following the roots' defaults ("Root defaults");  set while connected */
  stopDefaults?: () => void
  /** the Solid drawing that made it was let go:  it's disposed when it's off the page ("Disposed with its drawing") */
  drawingIsGone?: boolean
}
