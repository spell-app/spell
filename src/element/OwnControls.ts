/****************
 * ### `OwnControls`
 * Did a click land on a control inside an element -- a button, a link, a field -- rather than on the element itself?
 * - A click on a control inside is that control's:
 *   a linked element doesn't follow its `link` (`UIComponent`), a folding title doesn't fold,
 *   a toast that closes on a click stays open (Spell UI's `<ui-section>`, `<ui-accordion>`, `<ui-toast>`),
 *   a drawing's row or cell doesn't run its `onClick` (spell-parser's `core.pressed()`, epic `data-explorer` I21).
 * - A click an element inside acted on is that element's too:  its `link` followed, or its `onClick` run
 *   (`handledBy()`), so a linked row around it neither follows its own nor runs its own:  a later row of a table's
 *   item, with a link of its own, inside the item that carries its first row's.
 * - ONE list of what counts as a control, and ONE walk:  the click's path, innermost first.
 * - Plain DOM, no Solid:  it reads only the event.
 * - STATIC and instance-free on purpose:  a question about one event, nothing to keep.
 ****************/
export class OwnControls {
  /**
   * Note that `element` acted on `event`:  followed its `link`, ran its `onClick`.  The first to act keeps it.
   * - SIDE EFFECT:  remembered while the event is (weakly).
   */
  static handledBy(event: Event, element: Element): void {
    if (!handlers.has(event)) handlers.set(event, element)
  }

  /** Did an element other than `element` act on `event` already (`handledBy()`):  one inside it, as clicks bubble? */
  static isHandledInside(event: Event, element: Element): boolean {
    const handler = handlers.get(event)
    return handler !== undefined && handler !== element
  }

  /**
   * Did `event` land on a control, inside `upTo` and before `before`?
   * - `upTo`:  the element whose controls count;  the walk stops there (default:  the whole path).
   * - `before`:  a selector the walk stops at, saying no:  a title's own toggle (`summary`, its fold button).
   * - `focusable`:  `false`, an element that's only focusable (`tabindex`) isn't a control:  a grid's cells are.
   * - `ownShadow`:  `false`, what `upTo` draws in its own shadow root doesn't count:  `upTo` IS that control (a
   *   `<ui-button>`'s `<button>`).
   * - Climbs `composedPath()`, so a control in a shadow root, or slotted in, counts.
   */
  static isClicked(event: Event, { upTo, before, focusable = true, ownShadow = true }: OwnControlsWalk = {}): boolean {
    const own = ownShadow ? undefined : upTo?.shadowRoot
    const controls = focusable ? CONTROLS : ACTING
    for (const target of event.composedPath()) {
      if (target === upTo) return false
      // elements only:  the path ends in shadow roots, the document and the window, which can't `matches()`
      const element = target as Partial<Element>
      if (!element.matches) continue
      if (own && element.getRootNode?.() === own) continue
      if (before && element.matches(before)) return false
      if (element.matches(controls)) return true
    }
    return false
  }
}

/** The element that acted on each event first (`OwnControls.handledBy()`). */
const handlers = new WeakMap<Event, Element>()

/** Where `OwnControls.isClicked()` walks. */
export type OwnControlsWalk = {
  /** the element whose controls count:  the walk stops there */
  upTo?: Element
  /** a selector the walk stops at, saying no:  the element's own toggle */
  before?: string
  /** whether an element that's only focusable (`tabindex`) is a control:  default yes */
  focusable?: boolean
  /** whether what `upTo` draws in its own shadow root counts:  default yes */
  ownShadow?: boolean
}

/**
 * What a click acts on:  links, buttons, fields and labels, `<details>`, anything editable, and anything that says it's a
 * button or a link.
 */
const ACTING =
  "a, button, input, select, textarea, label, details, summary, [contenteditable], [role=button], [role=link]"

/** What counts as a control of its own:  what a click acts on, and anything focusable. */
const CONTROLS = `${ACTING}, [tabindex]`
