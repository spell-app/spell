import { Show } from "solid-js"
import { isServer, type JSX } from "@solidjs/web"

import { E, UI, UIT } from "spell/ui/core"
import { popupVocabulary } from "./UIPopup.en"
import statePanesCSS from "spell/ui/elements/StatePanes.css?inline"

import popupCSS from "./UIPopup.css?inline"
import anchoredCSS from "./UIPopup.anchored.css?raw"

/****************
 * ### `UIPopup`
 * The component behind `<ui-popup>`:  a popup anchored to a TARGET.
 * The DOM element is a popover in the top layer, placed by CSS anchor positioning only (`UIPopup.css`),
 * holding `<div class="ui … popup [position]" part="popup">`.
 *
 * - Its target:  the `target` property, else the element `for` names (in the popup's own tree),
 *   else the previous element sibling (Fomantic's `inline` markup:  a popup right after what opens it).
 *
 * - `open-on`:
 *   - `hover` (with `show-delay` / `hide-delay`, and on keyboard focus too)
 *     - keyboard focus only (`UI.focus.isKeyboardFocus()`):  not a click's, nor a menu handing focus back to its
 *       button as it closes (epic `editor` I368)
 *     - a press on the target hides it, and it stays hidden until the pointer leaves the target and comes back
 *   - `focus`
 *   - `click` (toggles)
 *   - `manual` (only `visible`)
 *   - A hovered popup stays open while the pointer is over it (WCAG 1.4.13),
 *     unlike Fomantic's default `hoverable: false`.
 *     `hoverable="false"` gives Fomantic's behaviour back:
 *     it hides as the pointer leaves the target, after `hide-delay`.
 *
 * - Where it shows:  `position`;  one that doesn't fit flips to the other side.
 *   A centred one (`bottom center`) slides along its side first, to stay inside the window (`SHIFTED_FALLBACKS`).
 *
 * - `at`, a point in the window (`{ x, y }`), in place of a target:  a right click's menu.
 *   - It opens with its corner there, staying inside the window (`AT_POINT_FALLBACKS`).
 *   - It takes focus, which goes back when it closes:  its `autofocus` element's, else its first tabbable's.
 *   - The point is a box the popup puts on the page while it's open (`placeAtPoint()`):  anchor positioning needs one.
 *   - Written with `open-on="manual"`, and with `visible` to open:  it has no target to listen to.
 *
 * - Invoker commands (`<button commandfor="id" command="--toggle">`, `UIT.ToggleCommands`)
 *   are a person's actions too:  the popup opens at ITS target, whichever button sent the command.
 *
 * - Shown by the shared `visible` / `hidden` (`UIComponent`, "Shown or hidden"), starting hidden.
 *   - Controlled:  a person's cancelable `ui-opening` / `ui-closing` come first.
 *   - Escape and outside clicks come from `UI.overlays` (kind `popover`;  the target counts as inside).
 *
 * - Its popover mode:  `hint` for hover / focus popups when `UI.browser.supports.popoverHint`
 *   (they don't close an open dropdown's menu), else `manual`.
 *   - Click and manual popups are always `manual`:  `auto`'s light dismiss would skip the cancelable `ui-closing`.
 *   - When the browser dismisses a `hint` popover itself,
 *     the component follows (with a `ui-closing` that can no longer veto).
 *
 * - Accessibility, by `open-on`:
 *   - `hover` / `focus` / `manual`:  the DOM element is `role=tooltip`;  the target is `aria-describedby` it;
 *     `at` is interactive, as `click`
 *   - `click`:  the DOM element is `role=dialog` (non-modal, named by `header` or its `aria-label`);
 *     the target gets `aria-haspopup=dialog`, `aria-expanded`, `aria-controls`
 *   - the ARIA goes on the element that takes focus:  a `delegatesFocus` target's (`<ui-button>`'s) first focusable,
 *     through element reflection (`ariaDescribedByElements`) when that is in another tree.
 *
 * - SIDE EFFECTS on light DOM the popup doesn't own, undone when it unbinds:
 *   - the target's inline `anchor-name` (a per-instance name ADDED to its list) and its ARIA attributes
 *   - the DOM element's `popover`, `id`, and inline `position-anchor` / `position-area` / `position-try-fallbacks`.
 ****************/
export class UIPopup extends E.UIComponent<Vocabulary> {
  @E.proto static vocabulary = popupVocabulary
  @E.protoMerged static elementSetup = {
    styleSheets: { statePanes: statePanesCSS, popup: popupCSS, "popup-anchored": anchoredCSS },
    cssStates: ["fluid"],
    // nothing inside needs focus delegated:  a click on a tooltip's text must not jump to a link in it
    delegatesFocus: false,
    // `loading`:  Fomantic's loader inside the popup
    loading: "its own",
    // `error`:  its error pane in place of its content (`StatePanes`)
    error: "its own",
    visible: "hidden",
    // the sheet's own transition is Fomantic's `scale`:  faded in from 80%
    animation: "scale"
  } satisfies Partial<E.ElementSetup>

  /** Its loading and error panes, in place of its content while it loads or once it failed (`E.StatePanes`). */
  readonly panes = new E.StatePanes({ owner: this, part: (name) => this.partForName(name as never) })

  /** A pane stands in for its content:  `:state(state-pane)`, so its own veil goes (`reset.css`). */
  @E.cssState("state-pane")
  get showsStatePane(): boolean {
    return !!this.panes.showing
  }

  ////////////////
  // ## Shown or hidden
  ////////////////

  /** Pending delayed show / hide. */
  private delayTimer?: E.CancelablePromise<unknown>

  /** This element's `UI.overlays` entry;  `anchor` follows the target. */
  private readonly overlay: E.OverlayEntry = {
    element: this.domElement,
    kind: "popover",
    onDismiss: () => void this.requestVisible(false)
  }

  /** Shown or hidden, as `visible` (`isVisible`):  `ui-opening` / `ui-closing` first. */
  readonly disclosure = new E.Disclosure({
    component: this,
    member: "isVisible",
    detail: (visible, originalEvent): UIT.PopupOpenDetail => ({ visible, originalEvent })
  })

  /** Show or hide, dispatching the cancelable `ui-opening` / `ui-closing` first;  true when applied. */
  requestVisible(visible: boolean, originalEvent?: Event): boolean {
    this.delayTimer?.cancel()
    return this.disclosure.request(visible, originalEvent)
  }

  /** `requestVisible()` after `delay` ms (at once for `0`);  a newer call replaces a pending one. */
  private schedule(visible: boolean, delay: number, originalEvent?: Event) {
    this.delayTimer?.cancel()
    if (delay <= 0) return void this.requestVisible(visible, originalEvent)
    this.delayTimer = E.after(delay / 1000, () => this.requestVisible(visible, originalEvent))
  }

  /**
   * `visible` changed (`UIComponent`'s hook):  show or hide the popover;  resolves once its transition has ended.
   * - Showing waits for a `ui-*` target to be ready:
   *   it renders async, so its box (or `display: contents`) is only known then.
   * - `animation`:
   *   - the family's own (`elementSetup.animation`):  the sheet's transition (`UIPopup.css`)
   *   - another one (the element's own `animation`):  run on the popup box through `UI.transitions`
   *   - `none`:  at once, waiting for no transition (a popup's first draw, hidden)
   */
  protected async onVisibleChange(visible: boolean, animation: UIT.Animation): Promise<void> {
    const box = this.box
    const keyframes = UIT.AnimationLookup.keyframesBeside(animation, this.elementSetup.animation)
    if (visible) {
      const target = this.targetElement as { ready?: Promise<void> } | undefined
      await target?.ready
      if (!this.isVisible || !this.isConnected) return
      this.show()
      // no ring for a mouse's right click:  the arrow keys show it
      if (this.point) E.beforeNextPaint(() => this.firstFocus?.focus(QUIET_FOCUS))
      if (keyframes && box) await UI.transitions.animate({ element: box, name: keyframes, direction: UIT.IN })
      return
    }
    if (keyframes && box) await UI.transitions.animate({ element: box, name: keyframes, direction: UIT.OUT })
    // shown again while the keyframes ran
    if (this.isVisible) return
    this.hide()
    // at once:  no transition to wait for, and asking for one would style the page now, once per popup as a page of
    // them first draws, hidden (`getAnimations()`)
    if (animation === E.NO_ANIMATION) return
    const animations = [...this.domElement.getAnimations(), ...(box?.getAnimations() ?? [])]
    await Promise.allSettled(animations.map((each) => each.finished))
  }
  /**
   * What takes the focus as it opens at a point:  an `autofocus` element inside it, else its first tabbable,
   * as a dialog's focusing steps do (`UI.focus.enter()`).
   * - So a close button before a field doesn't take it from the field (Change This, epic `editor` I133).
   */
  private get firstFocus(): HTMLElement | undefined {
    return this.domElement.querySelector<HTMLElement>("[autofocus]") ?? UI.focus.first(this.domElement)
  }

  /**
   * Shown again when it comes back into the page while `visible`;  hidden, quietly, when it leaves.
   * - Not on the first connect:  `onVisibleChange()` runs once the popup first draws.
   */
  @E.whileConnected
  protected watchPlacement() {
    if (this.isVisible && this.isReady) this.show()
    return () => this.hide()
  }

  /** The popup box in the shadow root (`part="popup"`). */
  private box?: HTMLElement

  /**
   * Show the popover against the target and register with `UI.overlays`.
   * - Anchor:  the target's `anchor-name` when it has a box,
   *   else the implicit anchor of `source` (see `UIPopup.css`).
   * - `source` also makes the target the popover's invoker, so Tab from it continues inside.
   * - A box other keyframes animated out (`hidden` on it) shows again first.
   */
  @E.untracked
  private show() {
    const { domElement } = this
    if (this.box) UI.transitions.reveal(this.box)
    this.placeAtPoint()
    const target = this.targetElement
    // the box at a point is our own block:  nothing to look up, so no style to work out mid-click
    const anchor = target && (target === this.pointBox ? target : UIPopup.anchorBoxFor(target))
    domElement.popover ||= this.popoverMode
    domElement.style.setProperty("position-anchor", anchor === target ? this.anchorName : anchor ? "auto" : "none")
    if (!domElement.matches(":popover-open")) {
      domElement.showPopover(anchor ? ({ source: anchor } as ShowPopoverOptions) : undefined)
    }
    this.overlay.anchor = target
    this.overlay.restoreFocus = this.isInteractive
    UI.overlays.open(this.overlay)
  }

  /** Hide the popover and leave `UI.overlays`. */
  private hide() {
    this.delayTimer?.cancel()
    if (this.domElement.matches(":popover-open")) this.domElement.hidePopover()
    UI.overlays.close(this.overlay)
    this.removePointBox()
  }

  ////////////////
  // ## A point
  ////////////////

  /** `at`, when it's a point. */
  get point(): UIT.PopupPoint | undefined {
    const at = this.at as UIT.PopupPoint | undefined
    return typeof at?.x === "number" && typeof at.y === "number" ? at : undefined
  }

  /** The box at `point`, while it's open:  what it's anchored to. */
  @E.state accessor pointBox: HTMLElement | undefined = undefined

  /**
   * Put the box at `point`, and make it the target, its anchor name on it already:  `bind()` comes a moment later.
   * - In the popup's own tree:  an anchor name reaches only there.
   * - SIDE EFFECT:  no pointing arrow and no gap;  `removePointBox()` undoes it.
   */
  private placeAtPoint() {
    const { point, domElement } = this
    if (!point) return this.removePointBox()
    const root = domElement.getRootNode() as Document | ShadowRoot
    const box = this.pointBox ?? (domElement.ownerDocument.createElement("div") as HTMLElement)
    box.style.cssText = `position:fixed;left:${point.x}px;top:${point.y}px;width:0;height:0`
    box.setAttribute("aria-hidden", "true")
    if (!box.isConnected) ("body" in root ? root.body : root).append(box)
    this.anchorName ||= `--${UI.ids.next(ID_PREFIX)}`
    UIPopup.addAnchorName(box, this.anchorName)
    domElement.style.setProperty(DISTANCE_TOKEN, "0px")
    this.pointBox = box
  }

  /** Take the box away. */
  private removePointBox() {
    if (!this.pointBox) return
    this.pointBox.remove()
    this.pointBox = undefined
    this.domElement.style.removeProperty(DISTANCE_TOKEN)
  }

  /** Told of a new point while it's open:  it moves there. */
  @E.onChange("at", { defer: true })
  protected onPointChanged() {
    if (this.isVisible && this.isConnected) this.placeAtPoint()
  }

  /**
   * The popover's `toggle`:  the browser closed it (a `hint` popover's light dismiss)
   * while the element thinks it's open -- follow, announcing a `ui-closing` that can't veto any more.
   */
  @E.on("toggle")
  protected onToggle(event: Event) {
    if ((event as ToggleEvent).newState !== CLOSED || !this.domElement.isConnected) return
    this.disclosure.adopt(false, event)
  }

  /** An invoker command aimed at the DOM element (`ToggleCommands`). */
  @E.on("command")
  protected onCommand(event: Event) {
    const action = UIT.ToggleCommands.action(event, this.isVisible)
    if (action) this.requestVisible(action === "show", event)
  }

  ////////////////
  // ## The target
  ////////////////

  /**
   * The target:  `target` property, else `for`, else the previous element sibling;  `undefined` when unbound.
   * - Not `target`:  that's the attribute's getter, the property this reads first.
   */
  @E.derived
  get targetElement(): Element | undefined {
    if (!this.isConnected) return undefined
    if (this.pointBox) return this.pointBox
    const property = this.target
    if (UIPopup.isElement(property)) return property
    const id = this.for
    if (id) return (this.domElement.getRootNode() as Document | ShadowRoot).getElementById?.(id) ?? undefined
    return this.domElement.previousElementSibling ?? undefined
  }

  /** What opens it. */
  get trigger(): UIT.PopupTrigger {
    return this.openOn ?? DEFAULT_TRIGGER
  }

  /** A click popup, or one at a point:  a non-modal dialog with interactive content, not a tooltip. */
  get isInteractive(): boolean {
    return this.trigger === UIT.PopupTrigger.click || !!this.point
  }

  /** Element carrying the target's ARIA (see class docs), while bound. */
  @E.state accessor ariaElement: Element | undefined = undefined

  /** Per-instance anchor name, from `UI.ids` on first bind. */
  private anchorName = ""

  /** Ready with a target:  bind it for the trigger;  the cleanup is `bind()`'s undo. */
  @E.onChange("isReady", "targetElement", "trigger")
  protected onTargetChanged(isReady: boolean, target: Element | undefined, trigger: UIT.PopupTrigger) {
    return isReady && target ? this.bind(target, trigger) : undefined
  }

  /**
   * Listen to `target` for `trigger`, add the anchor name and the ARIA;  returns the undo.
   * - SIDE EFFECTS:  see class docs.
   */
  private bind(target: Element, trigger: UIT.PopupTrigger): () => void {
    const { domElement } = this
    this.anchorName ||= `--${UI.ids.next(ID_PREFIX)}`
    const listeners = new AbortController()
    const options = { signal: listeners.signal }
    const isClick = trigger === UIT.PopupTrigger.click
    // `HTMLElement`'s event map:  an SVG target fires the same pointer / focus events
    const events = target as HTMLElement
    if (trigger === UIT.PopupTrigger.hover) {
      events.addEventListener("pointerenter", this.onTargetEnter, options)
      events.addEventListener("pointerleave", this.onTargetLeave, options)
      events.addEventListener("pointerdown", this.onTargetPress, options)
    }
    if (trigger === UIT.PopupTrigger.hover || trigger === UIT.PopupTrigger.focus) {
      events.addEventListener("focusin", this.onTargetFocus, options)
      events.addEventListener("focusout", this.onTargetBlur, options)
    }
    if (isClick) events.addEventListener("click", this.onTargetClick, options)
    UIPopup.addAnchorName(target, this.anchorName)
    UI.ids.ensure(domElement, ID_PREFIX)
    const element = UIPopup.ariaTargetFor(target)
    const unrelate = UIPopup.addAriaRelation({ element, relation: isClick ? CONTROLS : DESCRIBED_BY, domElement })
    if (isClick) element.setAttribute("aria-haspopup", "dialog")
    this.ariaElement = element
    return () => {
      listeners.abort()
      this.delayTimer?.cancel()
      UIPopup.removeAnchorName(target, this.anchorName)
      unrelate()
      if (isClick) {
        element.removeAttribute("aria-haspopup")
        element.removeAttribute("aria-expanded")
      }
      this.ariaElement = undefined
    }
  }

  /**
   * A server render's binding:  the target's ARIA, as `bind()` adds it, without listeners.
   * - SIDE EFFECTS:  gives the DOM element (the render's parsed copy) an id, which its root keeps,
   *   and sets the target's `aria-describedby` / `aria-controls` and `aria-haspopup`.
   * - No `aria-expanded`:  a native invoker reports its popover's state itself.
   */
  private serverBind() {
    const target = this.targetElement
    if (!target) return
    const isInteractive = this.isInteractive
    UI.ids.ensure(this.domElement, ID_PREFIX)
    const element = UIPopup.ariaTargetFor(target)
    UIPopup.addAriaRelation({ element, relation: isInteractive ? CONTROLS : DESCRIBED_BY, domElement: this.domElement })
    if (isInteractive) element.setAttribute("aria-haspopup", "dialog")
  }

  /** A click popup's target says whether it's shown (`aria-expanded`). */
  @E.onChange("ariaElement", "isInteractive", "isVisible")
  protected onExpandedChanged(element: Element | undefined, isInteractive: boolean, isVisible: boolean) {
    if (element && isInteractive) element.setAttribute("aria-expanded", String(isVisible))
  }

  /** Pointer onto the target (`hover`):  show after `show-delay`, else the page's `--ui-hover-delay`. */
  private readonly onTargetEnter = (event: PointerEvent) => {
    this.isPressed = false
    this.schedule(true, this.hoverDelay, event)
  }

  /**
   * The target was pressed since the pointer came onto it (`hover`):  hidden until the pointer leaves.
   * - A click that opens a menu, then closes it, leaves the pointer on the button:  its tip would show again.
   */
  @E.state accessor isPressed = false

  /** A press on the target (`hover`):  hide, and stay hidden while the pointer stays on it. */
  @E.untracked
  private readonly onTargetPress = (event: PointerEvent) => {
    this.isPressed = true
    if (this.isVisible) this.requestVisible(false, event)
    else this.delayTimer?.cancel()
  }

  /**
   * How long the pointer rests before it shows:  its own `show-delay` when written, else the page's preference,
   * the `--ui-hover-delay` token (`styles.en.ts`'s `hoverDelay`), in `ms` or `s`;  else `show-delay`'s default.
   */
  private get hoverDelay(): number {
    if (this.attributes["show-delay"] !== null) return this.showDelay ?? 0
    const seconds = E.cssSecondsFor(this.domElement, HOVER_DELAY_TOKEN)
    return seconds === undefined ? (this.showDelay ?? 0) : seconds * 1000
  }

  /** Pointer off the target (`hover`):  hide after `hide-delay`, unless it reaches the popup first. */
  private readonly onTargetLeave = (event: PointerEvent) => {
    this.isPressed = false
    this.schedule(false, this.hideDelay ?? 0, event)
  }

  /**
   * Focus onto the target:  show at once.
   * - `hover`:  only a focus from the keyboard (`UI.focus.isKeyboardFocus()`), as a person moves there;
   *   never a click's, nor a menu's handing focus back as it closes.
   * - `focus`:  any focus, as it says.
   */
  @E.untracked
  private readonly onTargetFocus = (event: FocusEvent) => {
    const focused = event.composedPath()[0] as Element | undefined
    if (this.trigger === UIT.PopupTrigger.hover && !UI.focus.isKeyboardFocus(focused)) return
    this.schedule(true, 0, event)
  }

  /** Focus off the target (`hover`, `focus`):  hide, unless focus moved into the popup. */
  private readonly onTargetBlur = (event: FocusEvent) => {
    if (UI.focus.containsDeep(this.domElement, event.relatedTarget as Node | null)) return
    this.schedule(false, 0, event)
  }

  /** Click on the target (`click`):  toggle. */
  @E.untracked
  private readonly onTargetClick = (event: MouseEvent) => {
    this.requestVisible(!this.isVisible, event)
  }

  ////////////////
  // ## The popup itself
  ////////////////

  /** Pointer onto the popup:  keep a hovered popup open, unless `hoverable` is off (Fomantic's default). */
  @E.on("pointerenter")
  protected onPopupEnter() {
    if (this.trigger !== UIT.PopupTrigger.hover) return
    if (this.hoverable !== false) this.delayTimer?.cancel()
  }

  /** Pointer off the popup:  hide a hovered popup after `hide-delay`. */
  @E.on("pointerleave")
  protected onPopupLeave(event: PointerEvent) {
    if (this.trigger === UIT.PopupTrigger.hover) this.schedule(false, this.hideDelay ?? 0, event)
  }

  /** Focus off the popup (`focus`):  hide, unless it went back to the target. */
  @E.on("focusout")
  protected onPopupFocusOut(event: FocusEvent) {
    if (this.trigger !== UIT.PopupTrigger.focus) return
    const next = event.relatedTarget as Node | null
    const target = this.targetElement
    if (UI.focus.containsDeep(this.domElement, next) || (target && next && UI.focus.containsDeep(target, next))) return
    this.schedule(false, 0, event)
  }

  ////////////////
  // ## The DOM element's role, name, position and popover
  ////////////////

  /** The DOM element is a dialog for a click popup, else a tooltip. */
  @E.aria("role")
  protected get ariaRole(): string {
    return this.isInteractive ? "dialog" : "tooltip"
  }

  /** A click popup's dialog is named by `header`. */
  @E.aria("label")
  protected get accessibleName(): string | undefined {
    return this.isInteractive ? this.heading : undefined
  }

  /**
   * SIDE EFFECT:  the DOM element's `position-area` follows `position`, and so do the places it tries
   * when that doesn't fit (`position-try-fallbacks`).
   * - A centred one (`bottom center`) slides along its side to stay in the window, its arrow still at the target:
   *   `SHIFTED_FALLBACKS`, and `UIPopup.anchored.css` for the arrow.
   * - Every other position flips, by the sheet's own fallbacks.
   * - One at a point flips, then slides in from the window's edge:  `AT_POINT_FALLBACKS`.
   */
  @E.onChange("position", "point", { writesDOMElement: true })
  protected onPositionChanged(position: string | undefined, point: UIT.PopupPoint | undefined) {
    const area = point ? AT_POINT_POSITION : (position ?? DEFAULT_POSITION)
    const { style } = this.domElement
    style.setProperty("position-area", POSITION_AREAS[area])
    const shifted = point ? AT_POINT_FALLBACKS : SHIFTED_FALLBACKS[area]
    if (shifted) style.setProperty("position-try-fallbacks", shifted)
    else style.removeProperty("position-try-fallbacks")
  }

  /**
   * `popover` mode for the current trigger, see class docs.
   * - `manual` popups too stay `manual`:
   *   the page decides, so several may be open at once (a `hint` closes the other hints).
   */
  private get popoverMode(): PopoverMode {
    const trigger = this.trigger
    const isHintable = trigger === UIT.PopupTrigger.hover || trigger === UIT.PopupTrigger.focus
    return isHintable && UI.browser.supports.popoverHint ? "hint" : "manual"
  }

  /**
   * Once ready, the DOM element's `popover` follows the trigger (`popoverMode`).
   * - Reads `popoverMode` HERE, not as a member of the effect:  it reads `UI.browser`, which exists only once ready.
   */
  @E.onChange("isReady", "trigger")
  protected onPopoverModeChanged(isReady: boolean) {
    if (!isReady) return
    const mode = this.popoverMode
    if (this.domElement.popover !== mode) this.domElement.popover = mode
  }

  /**
   * `popover` of the ROOT in a server render (`spell/ui/static`), where the root replaces the DOM element:
   * hidden until opened, in the HTML.
   * - `auto` for a click popup:  light dismiss and Escape without JS, once something opens it (`popovertarget`).
   * - `manual` for the rest (`hint` isn't everywhere, and an unknown value means `manual`).
   */
  private get serverPopover(): PopoverMode {
    return this.isInteractive ? "auto" : "manual"
  }

  ////////////////
  // ## Classes and states
  ////////////////

  /**
   * The position words before the noun, then Fomantic's `visible` while shown:  `ui top left visible popup`.
   * - After the position:  a phrase rule (`.left-top`) needs its words side by side.
   */
  protected get extraClass(): string | undefined {
    const position = this.point ? `${BASIC_CLASS} ${AT_POINT_POSITION}` : (this.position ?? DEFAULT_POSITION)
    return this.isVisible ? `${position} ${SHOWN_CLASS}` : position
  }

  ////////////////
  // ## Rendering
  ////////////////

  /**
   * Adds the server render's target binding (`serverBind()`) to `UIComponent.onMount()`;
   * the role and name (`@aria`) and the position effect (`writesDOMElement`) write the DOM element there too.
   */
  onMount(): JSX.Element {
    if (isServer) this.serverBind()
    return super.onMount()
  }

  render(): JSX.Element {
    if (isServer) return this.serverMarkup()
    return (
      <div ref={(element) => (this.box = element)} class={this.rootClass} part={this.partForName("popup")}>
        <Show when={this.heading}>
          <div class={UIT.HEADER} part={this.partForName("header")}>
            {this.heading}
          </div>
        </Show>
        <Show when={this.label}>
          <div class={UIT.CONTENT} part={this.partForName("content")}>
            {this.label}
          </div>
        </Show>
        {this.panes.content()}
        {this.panes.draw()}
      </div>
    )
  }

  /**
   * The static markup of a server render (`spell/ui/static`), where the root replaces the DOM element:
   * - a popover itself (`serverPopover`):  hidden until opened, in the HTML
   * - PHRASING content (`<span>`s):  a popup often sits in running text, after a `<dfn>` or a button in a `<p>`,
   *   where its DOM element was valid;  a `<div>` would close the `<p>` when a browser parses the page
   */
  private serverMarkup(): JSX.Element {
    return (
      <span class={this.rootClass} part={this.partForName("popup")} popover={this.serverPopover}>
        <Show when={this.heading}>
          <span class={UIT.HEADER} part={this.partForName("header")}>
            {this.heading}
          </span>
        </Show>
        <Show when={this.label}>
          <span class={UIT.CONTENT} part={this.partForName("content")}>
            {this.label}
          </span>
        </Show>
        <slot />
      </span>
    )
  }

  ////////////////
  // ## Targets
  ////////////////

  /**
   * `value` is an element:  by node type, since a server render (`spell/ui/static`) has no `Element` global.
   * - STATIC:  pure.
   */
  private static isElement(value: unknown): value is Element {
    return typeof value === "object" && value !== null && (value as Node).nodeType === E.NodeType.element
  }

  /**
   * The box to anchor to:  `target`, or -- when it has none (`display: contents`) --
   * the first element of its shadow root, else its first child element.
   * - STATIC:  needs no instance, only the target.
   */
  private static anchorBoxFor(target: Element): Element {
    if (getComputedStyle(target).display !== CONTENTS) return target
    return target.shadowRoot?.firstElementChild ?? target.firstElementChild ?? target
  }

  /**
   * The element that takes focus for `target`:  a `delegatesFocus` DOM element's first focusable, else `target`.
   * - STATIC:  needs no instance, only the target.
   */
  private static ariaTargetFor(target: Element): Element {
    const root = target.shadowRoot
    return (root?.delegatesFocus && UI.focus.first(root)) || target
  }

  ////////////////
  // ## Target markup:  light DOM the popup doesn't own
  ////////////////

  /**
   * Add `name` to `element`'s inline `anchor-name` LIST:
   * several popups can share one target, and the page may name it too.
   * - STATIC:  needs no instance;  every popup bound to one target writes the same list.
   */
  private static addAnchorName(element: Element, name: string) {
    const style = (element as HTMLElement).style
    if (!style) return
    const names = UIPopup.anchorNamesIn(style)
    if (!names.includes(name)) style.setProperty("anchor-name", [...names, name].join(", "))
  }

  /**
   * Remove `name` from `element`'s inline `anchor-name`;  drops the property when none are left.
   * - STATIC:  as `addAnchorName()`.
   */
  private static removeAnchorName(element: Element, name: string) {
    const style = (element as HTMLElement).style
    if (!style) return
    const names = UIPopup.anchorNamesIn(style).filter((each) => each !== name)
    if (names.length) style.setProperty("anchor-name", names.join(", "))
    else style.removeProperty("anchor-name")
  }

  /**
   * Names in `style`'s `anchor-name`.
   * - STATIC:  pure.
   */
  private static anchorNamesIn(style: CSSStyleDeclaration): string[] {
    const value = style.getPropertyValue("anchor-name").trim()
    return value && value !== "none" ? value.split(",").map((name) => name.trim()) : []
  }

  /**
   * Point `element`'s idref `relation` (`aria-describedby`, `aria-controls`) at `domElement` too,
   * ADDED to what's there;  returns the undo.
   * - The attribute's token list when both share a tree,
   *   else element reflection (`ariaDescribedByElements`), since an idref can't cross a shadow boundary.
   * - The undo keeps the way it was added:
   *   by the time it runs the DOM element may be detached (its root is then itself),
   *   which must not switch an attribute token list over to reflection.
   * - STATIC:  needs no instance;  a server render (`serverBind()`) and a live binding (`bind()`) share it.
   */
  private static addAriaRelation({ element, relation, domElement }: AriaRelationProps): () => void {
    const reflected = element as unknown as Record<string, Element[] | null>
    if (element.getRootNode() === domElement.getRootNode()) {
      const id = domElement.id
      const ids = UIPopup.idsIn(element, relation.attribute)
      if (!ids.includes(id)) element.setAttribute(relation.attribute, [...ids, id].join(" "))
      return () => {
        const rest = UIPopup.idsIn(element, relation.attribute).filter((each) => each !== id)
        if (rest.length) element.setAttribute(relation.attribute, rest.join(" "))
        else element.removeAttribute(relation.attribute)
      }
    }
    const elements = reflected[relation.property] ?? []
    if (!elements.includes(domElement)) reflected[relation.property] = [...elements, domElement]
    return () => {
      const rest = (reflected[relation.property] ?? []).filter((each) => each !== domElement)
      // `null`, not `undefined`:  element reflection is a platform property, cleared by `null`
      reflected[relation.property] = rest.length ? rest : null
    }
  }

  /**
   * Ids in `element`'s `attribute`.
   * - STATIC:  pure.
   */
  private static idsIn(element: Element, attribute: string): string[] {
    return (element.getAttribute(attribute) ?? "").split(UIT.WHITESPACE).filter(Boolean)
  }
}

/** The vocabulary's attribute getters, typed (see "Attributes" in `UIComponent`). */
export interface UIPopup extends E.AttributeValues<Vocabulary> {}

/** The vocabulary type, for brevity. */
type Vocabulary = typeof popupVocabulary

/** An idref ARIA relation:  its attribute and its element-reflection property. */
type AriaRelation = {
  /** the idref attribute, e.g. `aria-describedby` */
  attribute: string
  /** its element-reflection property, e.g. `ariaDescribedByElements` (an idref can't cross a shadow boundary) */
  property: string
}

/** `showPopover()` options with `source` (not in every DOM lib yet). */
type ShowPopoverOptions = {
  /** the invoker:  the implicit anchor, and where Tab continues from */
  source?: HTMLElement
}

/**
 * A `popover` value the component sets on its DOM element (or, in a server render, on its root):
 * - `auto`:  light dismiss;  only a server render's click popup
 * - `manual`:  the page (or the component) decides;  click and manual popups
 * - `hint`:  hover / focus popups, where the browser has it (`UI.browser.supports.popoverHint`)
 */
type PopoverMode = "auto" | "manual" | "hint"

/** What `UIPopup.addAriaRelation()` takes. */
type AriaRelationProps = {
  /** the element that takes focus for the target */
  element: Element
  /** which idref relation */
  relation: AriaRelation
  /** the popup's DOM element it points at */
  domElement: Element
}

////////////////
// ## Constants
////////////////

/** Fomantic's default position:  the popup's class words before its noun, `ui top left popup`. */
const DEFAULT_POSITION = "top left"

/** Focus with no ring and no scrolling. */
const QUIET_FOCUS = { preventScroll: true, focusVisible: false } as FocusOptions

/** Where a popup at a point opens:  below it and to its right, until the window's edge flips it. */
const AT_POINT_POSITION = "bottom left"

/**
 * Where a popup at a point goes when it doesn't fit below it and to its right, in turn:
 * flipped to its left, above, or both;  else centred on the point, below it then above, and slid in from the
 * window's edge to stay inside it.
 * - Why:  at phone width a press near the middle had room on NEITHER side for a right-click menu
 *   (a 390px window, a 230px menu, a press at 195px), so the browser took the first place, off the right edge
 *   (epic `language` I161).
 * - `span-all` makes the whole width the room it may use;  its centring (`anchor-center`) slides the popup in.
 */
const AT_POINT_FALLBACKS = "flip-inline, flip-block, flip-block flip-inline, bottom span-all, top span-all"

/** The class word for no pointing arrow. */
const BASIC_CLASS = "basic"

/** The token for the gap between a popup and its target. */
const DISTANCE_TOKEN = "--ui-popup-distance"

/** Fomantic's class word of a shown popup. */
const SHOWN_CLASS = "visible"

/** Fomantic's default trigger. */
const DEFAULT_TRIGGER: UIT.PopupTrigger = UIT.PopupTrigger.hover

/** `UI.ids` prefix. */
const ID_PREFIX = "ui-popup"

/** Tooltips describe their target. */
const DESCRIBED_BY: AriaRelation = { attribute: "aria-describedby", property: "ariaDescribedByElements" }

/** Click popups are controlled by their target. */
const CONTROLS: AriaRelation = { attribute: "aria-controls", property: "ariaControlsElements" }

/** `ToggleEvent.newState` of a popover the browser closed. */
const CLOSED = "closed"

/** `display` of a target with no box of its own. */
const CONTENTS = "contents"

/**
 * `position` => `position-area`:  the popup on that side,
 * its edge lined up with the target's (`span-*` grows away from the named corner), or centred on it.
 */
const POSITION_AREAS: Readonly<Record<string, string>> = {
  "top left": "top span-right",
  "top center": "top center",
  "top right": "top span-left",
  "bottom left": "bottom span-right",
  "bottom center": "bottom center",
  "bottom right": "bottom span-left",
  "left center": "left center",
  "right center": "right center",
  "left top": "left span-bottom",
  "left bottom": "left span-top",
  "right top": "right span-bottom",
  "right bottom": "right span-top"
}

/**
 * Where a centred popup goes when it doesn't fit as it is, in turn:
 * slid along its side to end at the target's right edge, then at its left, then the other side the same three ways.
 * - Why:  a centred popup's flip across is its own position again, so near the window's edge it ran off it
 *   (the editor's theme button, epic `editor` I217).
 * - The arrow stays at the target for each:  `UIPopup.anchored.css`.
 */
const SHIFTED_FALLBACKS: Readonly<Record<string, string>> = {
  "top center": "top span-left, top span-right, bottom center, bottom span-left, bottom span-right",
  "bottom center": "bottom span-left, bottom span-right, top center, top span-left, top span-right"
}

/** The page's hover-delay preference, a token (`styles.en.ts`'s `hoverDelay`). */
const HOVER_DELAY_TOKEN = "--ui-hover-delay"
