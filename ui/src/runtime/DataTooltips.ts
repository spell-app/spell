import { after, cssSecondsFor, flatParentFor, TopLayerTip, type CancelablePromise } from "spell/ui/util"

import type { Browser } from "./Browser"
import type { Focus } from "./Focus"
import type { TooltipContent, TooltipOptions } from "./runtime.types"

/****************
 * ### `DataTooltips`
 * Shows `data-tooltip` in the browser's top layer once the runtime has loaded, so no parent frame can cut it off.
 * - The markup stays as it was:  `<button data-tooltip="Add users" data-position="bottom left" data-inverted>`.
 * - `native.css` draws it with `::before` and `::after`, which can't enter the top layer.
 *   So `start()` marks the root (`STAND_DOWN`), those rules stand down, and ONE shared bubble shows instead.
 *   - In a shadow root too:  the mark sets `--ui-tooltip-css-display: none`, which inherits into it.
 *   - A page with no script, or a browser with no popovers or anchor positioning, keeps the CSS tooltip.
 *   - `data-variation="visible"` also stays CSS:  it's always showing, and there's one bubble.
 * - Rich content too, which the CSS tooltip never had:  a title, label / value rows, a list with icons, a note.
 *   - From a script:  `UI.dataTooltips.set(element, () => ({ title, rows, list, note }), { position: "pointer" })`.
 *     A function is asked each time the tip shows, so hundreds of elements with tips cost nothing till one is hovered.
 *   - In markup:  `data-tooltip-template="<id>"` names a `<template>`, whose content is copied in each time it shows;
 *     looked for in the target's own tree, then the page.  It wins over a `data-tooltip` beside it.
 *   - A tip set from a script wins over both attributes.
 * - Hoverable (`data-tooltip-hoverable`, `options.hoverable`;  rich content is unless told not to):  the pointer can
 *   move into the bubble, and select and copy its text.
 *   - Leaving the target (or the bubble), it waits `LINGER_SECONDS` before it goes, so the pointer can get there.
 *   - While text in it is selected, it stays, until a press somewhere else or Escape.
 *   - A plain tip isn't:  a toolbar's tips hide at once, so the next button's isn't covered.
 * - `data-position="pointer"` (or `options.position`):  10px right of the pointer, level with the target's top, so the
 *   rows below stay free to hover;  left of it when there's no room;  below the target on keyboard focus.
 *   A scroll that moves its target hides it.
 * - The bubble and a box over the target live at the end of `<body>`:
 *   an anchor name only reaches its own tree, and a target may be in a shadow root.
 * - A target with no box of its own (`display: contents`, a `<ui-item>`) shows it at its drawn boxes (`boxOf()`).
 * - A target partly cut off by a box around it (`overflow: hidden`, a text cut short with a `…`) shows it at the part
 *   that shows (`visiblePartOf()`).
 * - It takes the target's `--ui-tooltip-*` values as they resolve there, so a theme around the target still shows.
 * - While it shows, the target's `aria-describedby` names the bubble, so a screen reader reads it.
 * - When it shows:
 *   - the pointer on a target:  after `--ui-tooltip-delay`, 1.5s, as long as the browser's own `title` tooltip waits
 *     (`styles.en.ts`'s `tooltipDelay`);  a page without the token, `--ui-hover-delay`
 *   - on to another target while one is showing:  after `--ui-tooltip-next-delay`, at once by default;  a page can
 *     have a sweep down a list wait, so it doesn't flash a tip per row
 *   - keyboard focus:  at once (`Focus.isKeyboardFocus()`:  Tab or an arrow key moving it there);
 *     NOT a click's focus, nor a menu handing focus back to its button as it closes, Escape or not (epic `editor` I368)
 *   - Escape hides it, until the pointer or the focus comes back
 *   - a press on a target hides it, and it stays hidden until the pointer leaves that target and comes back:
 *     a click that opens a menu, then closes it, leaves the pointer on the button, and the tip would show again
 *   - a target redrawn under the pointer while its tip waits is found again under the pointer
 * - ONE tooltip at a time:  while the pointer is on a target, no `title` under the pointer shows the browser's own
 *   (`hideTitlesOn()`), whether the page wrote it, a component drew it in its shadow root, or a box around has one.
 *   - The innermost element under the pointer gets an empty `title`, which hides every one around it;
 *     its own is put back as the pointer leaves the target.
 *   - Owen, 2026-11-24 (epic `editor` T164):  the add bar's star showed ours and the browser's, the same words.
 * - In the runtime, not `core`:  it's page-wide, and it only ever runs once the runtime's chunk has loaded.
 * - Plain DOM:  no Solid.  Listens on the document, for the life of the page.
 * - Pairs with `TopLayerTip`, a component's own tip:  this is for a tip anywhere on a page, by attribute or script.
 ****************/
export class DataTooltips {
  /** Feature flags:  what says whether it can run at all. */
  private readonly browser: Browser
  /** Says whether a focus came from the keyboard. */
  private readonly focus: Focus

  /** Tips set from a script (`set()`), by element. */
  private readonly tips = new WeakMap<Element, ScriptTip>()
  /** The shared bubble;  made when one first shows. */
  private bubble: HTMLElement | undefined
  /** The box over the target that the bubble's anchored to;  made with it. */
  private box: HTMLElement | undefined
  /** The target the bubble's showing. */
  private shown: Element | undefined
  /** The shown target's own `aria-describedby`, put back as it stops showing. */
  private describedBy: string | null = null
  /** The innermost element the pointer was last over (`onPointerMove()`). */
  private pointedAt: EventTarget | undefined
  /** Where the pointer last was, in the window. */
  private pointer: { x: number; y: number } | undefined
  /** The target under the pointer. */
  private hovered: Element | undefined
  /** The target holding keyboard focus. */
  private focused: Element | undefined
  /** The target last pressed:  hidden while the pointer stays on it. */
  private pressed: Element | undefined
  /** A hover waiting out its delay. */
  private pending: CancelablePromise<void> | undefined
  /** The target `pending` will show. */
  private pendingFor: Element | undefined
  /** The pointer's in the bubble. */
  private isInBubble = false
  /** A press started in the bubble (selecting its text):  it stays till the press ends. */
  private isPressingInBubble = false
  /** When a hoverable tip began to wait, the pointer gone from its target and the bubble. */
  private lingerFrom: number | undefined
  /** Ends that wait. */
  private lingering: CancelablePromise<void> | undefined
  /** Escape, a press elsewhere, a scroll:  a hoverable tip goes at once, not lingering. */
  private isDismissed = false
  /** The elements given an empty `title` while the pointer's on a target, each with its own (or none), to put back. */
  private readonly hiddenTitles = new Map<Element, string | null>()
  /** Follows the shown target's attributes:  a changed tooltip shows as it changes. */
  private observer: MutationObserver | undefined

  constructor({ browser, focus }: { browser: Browser; focus: Focus }) {
    this.browser = browser
    this.focus = focus
  }

  /**
   * Start listening, and have the CSS tooltip stand down.
   * - Does nothing without popovers and anchor positioning, or on a server.
   * - NEVER throws.
   */
  start(): void {
    const { popover, anchorPositioning } = this.browser.supports
    if (!popover || !anchorPositioning) return
    document.documentElement.setAttribute(STAND_DOWN, "")
    document.addEventListener("pointerover", this.onPointerOver, true)
    document.addEventListener("pointermove", this.onPointerMove, { capture: true, passive: true })
    document.addEventListener("pointerout", this.onPointerOut, true)
    document.addEventListener("pointerdown", this.onPointerDown, { capture: true, passive: true })
    document.addEventListener("pointerup", this.onPointerUp, { capture: true, passive: true })
    document.addEventListener("focusin", this.onFocusIn, true)
    document.addEventListener("focusout", this.onFocusOut, true)
    document.addEventListener("keydown", this.onKeyDown, true)
    window.addEventListener("scroll", this.onScroll, { capture: true, passive: true })
    window.addEventListener("resize", this.follow, { passive: true })
  }

  /**
   * Give `element` a tip from a script:  a text, rich content, or a function giving either, asked each time it shows.
   * - `undefined` takes the tip away;  so does a function giving `undefined`, while it does.
   * - `options.position`:  a `data-position` value, or `"pointer"`;  default `"top center"`, or the element's own.
   * - `options.hoverable`:  whether the pointer can move into it;  default:  rich content is, a text isn't.
   * - Wins over the element's `data-tooltip` and `data-tooltip-template`.
   */
  set(
    element: Element,
    content: TooltipContent | (() => TooltipContent | undefined) | undefined,
    options: TooltipOptions = {}
  ): void {
    if (content === undefined) this.tips.delete(element)
    else this.tips.set(element, { content, options })
    if (element === this.shown) this.onTargetChanged()
  }

  ////////////////
  // ## What should show
  ////////////////

  private readonly onPointerOver = (event: Event) => {
    const path = event.composedPath()
    const { clientX: x, clientY: y } = event as PointerEvent
    this.pointer = { x, y }
    this.pointedAt = path[0]
    this.isInBubble = !!this.bubble && path.includes(this.bubble)
    const hovered = this.targetIn(path)
    if (hovered !== this.hovered) this.putTitlesBack()
    if (hovered !== this.pressed) this.pressed = undefined
    this.hovered = hovered
    if (hovered) this.hideTitlesOn(path)
    this.update()
  }

  /**
   * Give the innermost HTML element on `path` an empty `title`, so the browser shows no tooltip of its own beside ours.
   * - The browser shows the `title` of the innermost element under the pointer that has one, across shadow roots:
   *   an icon button's inner `<button>`, the target, or a row around it (the add bar's star, in a row whose `title`
   *   says what the part is).
   * - An empty one is a `title` too:  the browser stops there, and shows nothing.
   * - Only that one element changes:  a `title` around it can be what a component draws (I469:  an `<epic-item>`'s
   *   title is its `title`, and its line went blank while the pointer was on one of its buttons).
   *   - Never a custom element itself, whose own `title` may be what it draws:  there, the browser may still show one.
   * - Its own is kept, and put back as the pointer leaves the target (`putTitlesBack()`).
   */
  private hideTitlesOn(path: EventTarget[]) {
    // An SVG drawing's `title` attribute is no tooltip, nor a `<slot>`'s in every browser:  the box around them is
    const innermost = path.find(
      (node) => (node as Element).namespaceURI === HTML_NAMESPACE && (node as Element).localName !== "slot"
    ) as Element | undefined
    if (!innermost || innermost.localName.includes("-") || this.hiddenTitles.has(innermost)) return
    this.hiddenTitles.set(innermost, innermost.getAttribute("title"))
    innermost.setAttribute("title", "")
  }

  /** Put back each `title` `hideTitlesOn()` emptied, unless the page has written one since. */
  private putTitlesBack() {
    for (const [element, title] of this.hiddenTitles) {
      if (element.getAttribute("title") !== "") continue
      if (title == null) element.removeAttribute("title")
      else element.setAttribute("title", title)
    }
    this.hiddenTitles.clear()
  }

  /**
   * The pointer moved:  where it is, for a tip placed by the pointer and a target found again.
   * - Onto another element with no `pointerover` saying so:  Chromium sometimes sends none, on an epic page's sticky
   *   header (headless Chromium, 2026-11-19;  `:hover` moved, the boundary events didn't).
   * - Only when the innermost element under it changed:  a move inside one element costs a comparison.
   */
  private readonly onPointerMove = (event: Event) => {
    const { clientX: x, clientY: y } = event as PointerEvent
    this.pointer = { x, y }
    if (event.composedPath()[0] === this.pointedAt) return
    this.onPointerOver(event)
  }

  /** The pointer left the window:  no `pointerover` comes to say so. */
  private readonly onPointerOut = (event: Event) => {
    if ((event as PointerEvent).relatedTarget) return
    this.pointedAt = undefined
    this.hovered = this.pressed = undefined
    this.isInBubble = false
    this.putTitlesBack()
    this.update()
  }

  /**
   * A press on a target:  hide its tooltip until the pointer leaves it (`onPointerOver()`).
   * - Its keyboard focus is over too:  a press is the pointer's.
   * - A press in the bubble (selecting its text) keeps it;  a press anywhere else ends a hoverable one at once.
   */
  private readonly onPointerDown = (event: Event) => {
    const path = event.composedPath()
    if (this.bubble && path.includes(this.bubble)) {
      this.isPressingInBubble = true
      return
    }
    this.isDismissed = true
    this.pressed = this.targetIn(path)
    this.focused = undefined
    this.update()
  }

  /** A press in the bubble ended:  it stays if the pointer's still in it, or some of its text is selected. */
  private readonly onPointerUp = () => {
    if (!this.isPressingInBubble) return
    this.isPressingInBubble = false
    this.update()
  }

  /**
   * Only keyboard focus (`Focus.isKeyboardFocus()`):  a click on a button doesn't pin its tooltip open,
   * and a menu handing focus back to its button as it closes doesn't pop it up.
   */
  private readonly onFocusIn = (event: Event) => {
    const path = event.composedPath()
    const isFromKeyboard = this.focus.isKeyboardFocus(path[0] as Element | undefined)
    this.focused = isFromKeyboard ? this.targetIn(path) : undefined
    this.update()
  }

  private readonly onFocusOut = () => {
    this.focused = undefined
    this.update()
  }

  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !(this.shown || this.pending)) return
    this.hovered = this.focused = undefined
    this.isDismissed = true
    this.update()
  }

  /** Show what should show, or hide:  the one place that decides. */
  private update() {
    const wanted = this.focused ?? (this.hovered === this.pressed ? undefined : this.hovered)
    if (wanted && wanted === this.shown) {
      this.lingerFrom = undefined
      this.cancelPending()
      return
    }
    const wasShowing = !!this.shown
    // what shows stays a moment if it's hoverable, so the pointer can move into it
    if (this.shown && !this.keepsShowing()) this.hide()
    if (!wanted) return this.cancelPending()
    if (wanted === this.pendingFor) return
    this.cancelPending()
    const delay = this.focused ? 0 : wasShowing ? nextDelayOf(wanted) : delayOf(wanted)
    if (!delay) return this.show(wanted)
    this.pendingFor = wanted
    this.pending = after(delay, () => {
      this.pending = this.pendingFor = undefined
      // redrawn while it waited:  the target under the pointer now, if any
      const target = wanted.isConnected ? wanted : this.targetUnderPointer()
      if (!target) return
      if (this.hovered === wanted) this.hovered = target
      this.show(target)
    })
  }

  /**
   * Whether the shown tip stays, though its target no longer wants it:  it's hoverable, and the pointer is in it,
   * pressing in it, has text in it selected, or left less than `LINGER_SECONDS` ago.
   */
  private keepsShowing(): boolean {
    if (this.isDismissed || !this.bubble?.hasAttribute(HOVERABLE_MARK)) return false
    if (this.isInBubble || this.isPressingInBubble || this.hasSelectionInBubble()) {
      this.lingerFrom = undefined
      return true
    }
    const now = performance.now()
    this.lingerFrom ??= now
    const left = LINGER_SECONDS - (now - this.lingerFrom) / 1000
    if (left <= 0) return false
    this.lingering?.cancel()
    this.lingering = after(left, () => {
      this.lingering = undefined
      this.update()
    })
    return true
  }

  private hasSelectionInBubble(): boolean {
    const selection = getSelection()
    return !!this.bubble && !!selection && !selection.isCollapsed && this.bubble.contains(selection.anchorNode)
  }

  private cancelPending() {
    this.pending?.cancel()
    this.pending = this.pendingFor = undefined
  }

  ////////////////
  // ## Targets
  ////////////////

  /**
   * The innermost element on `path` with a tooltip the bubble should show, across shadow roots.
   * - `data-variation="visible"` stops the search:  it's showing already, in CSS.
   */
  private targetIn(path: readonly EventTarget[]): Element | undefined {
    for (const node of path) {
      if (!(node as Element).getAttribute) continue
      const element = node as Element
      if (this.tips.has(element) || element.hasAttribute(TEMPLATE_ATTRIBUTE)) return element
      if (!element.getAttribute(TEXT_ATTRIBUTE)) continue
      return element.getAttribute("data-variation")?.split(" ").includes("visible") ? undefined : element
    }
    return undefined
  }

  /** The target under the pointer, across shadow roots, if any:  one redrawn while its tip waited is found again. */
  private targetUnderPointer(): Element | undefined {
    if (!this.pointer) return undefined
    const { x, y } = this.pointer
    let at = document.elementFromPoint(x, y)
    while (at?.shadowRoot) {
      const inner = at.shadowRoot.elementFromPoint(x, y)
      if (!inner || inner === at) break
      at = inner
    }
    const path: Element[] = []
    for (let node: Element | null | undefined = at; node; node = flatParentFor(node)) path.push(node)
    return this.targetIn(path)
  }

  /** What `target` shows:  its script tip, else its template, else its text;  `undefined`:  nothing, for now. */
  private contentOf(target: Element): Shown | undefined {
    const tip = this.tips.get(target)
    if (tip) {
      const content = typeof tip.content === "function" ? tip.content() : tip.content
      if (!content) return undefined
      const isRich = typeof content !== "string"
      return { content, isRich, isHoverable: tip.options.hoverable ?? (isRich || isHoverableByAttribute(target)) }
    }
    const template = templateFor(target)
    if (template) return { content: template, isRich: true, isHoverable: true }
    const text = target.getAttribute(TEXT_ATTRIBUTE)
    if (!text) return undefined
    return { content: text, isRich: false, isHoverable: isHoverableByAttribute(target) }
  }

  ////////////////
  // ## The bubble
  ////////////////

  private show(target: Element) {
    this.describe(undefined)
    this.shown = target
    this.isDismissed = false
    this.lingerFrom = undefined
    const bubble = this.ensureBubble()
    this.fill(target, bubble)
    if (!this.shown) return
    this.place(target)
    TopLayerTip.setShown(bubble, true)
    this.pointAt(target, bubble)
    this.describe(target)
    this.observer ??= new MutationObserver(() => this.onTargetChanged())
    this.observer.disconnect()
    this.observer.observe(target, { attributes: true, attributeFilter: [...COPIED_ATTRIBUTES, ...CONTENT_ATTRIBUTES] })
  }

  private hide() {
    this.describe(undefined)
    this.shown = undefined
    this.lingerFrom = undefined
    this.lingering?.cancel()
    this.lingering = undefined
    this.isInBubble = false
    this.observer?.disconnect()
    if (this.bubble) TopLayerTip.setShown(this.bubble, false)
  }

  /** Have `target`'s `aria-describedby` name the bubble while it shows;  `undefined`:  put the shown one's back. */
  private describe(target: Element | undefined) {
    const { shown } = this
    if (!target) {
      if (!shown?.getAttribute(DESCRIBED_BY)?.split(" ").includes(BUBBLE_ID)) return
      if (this.describedBy === null) shown.removeAttribute(DESCRIBED_BY)
      else shown.setAttribute(DESCRIBED_BY, this.describedBy)
      return
    }
    this.describedBy = target.getAttribute(DESCRIBED_BY)
    target.setAttribute(DESCRIBED_BY, this.describedBy ? `${this.describedBy} ${BUBBLE_ID}` : BUBBLE_ID)
  }

  /** Make the bubble and its box, and put them back if the page took them away (`<body>` replaced). */
  private ensureBubble(): HTMLElement {
    const bubble = (this.bubble ??= makeElement(BUBBLE_CLASS))
    const box = (this.box ??= makeElement(BOX_CLASS))
    bubble.id = BUBBLE_ID
    bubble.setAttribute("role", "tooltip")
    box.setAttribute("aria-hidden", "true")
    if (!box.isConnected) document.body.append(box)
    if (!bubble.isConnected) document.body.append(bubble)
    return bubble
  }

  /** Copy what `target` says onto the bubble:  its content, its position and variations, its resolved colours. */
  private fill(target: Element, bubble: HTMLElement) {
    const shown = this.contentOf(target)
    if (!shown) return this.hide()
    const { content } = shown
    if (typeof content === "string") bubble.textContent = content
    else if (content instanceof HTMLTemplateElement) bubble.replaceChildren(content.content.cloneNode(true))
    else bubble.replaceChildren(...drawRich(content))
    bubble.toggleAttribute(RICH_MARK, shown.isRich)
    bubble.toggleAttribute(HOVERABLE_MARK, shown.isHoverable)
    for (const name of COPIED_ATTRIBUTES) {
      const value = target.getAttribute(name)
      if (value === null) bubble.removeAttribute(name)
      else bubble.setAttribute(name, value)
    }
    const position = this.tips.get(target)?.options.position
    if (position) bubble.setAttribute(POSITION_ATTRIBUTE, position)
    const style = getComputedStyle(target)
    for (const token of COPIED_TOKENS) {
      const value = style.getPropertyValue(token)
      if (value) bubble.style.setProperty(token, value)
      else bubble.style.removeProperty(token)
    }
  }

  /** Put the box over `target`:  the browser's own anchor positioning does the rest, flips included. */
  private place(target: Element) {
    const { left, top, width, height } = boxOf(target)
    this.box!.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px`
  }

  /** Point the bubble at `target`:  its arrow at a side, or by the pointer (`data-position="pointer"`). */
  private pointAt(target: Element, bubble: HTMLElement) {
    if (bubble.getAttribute(POSITION_ATTRIBUTE) === POINTER) this.placeByPointer(target, bubble)
    else this.pointArrow(target, bubble)
  }

  /**
   * Put the bubble by the pointer:  10px right of it, level with the target's top, so the rows below stay free to
   * hover;  left of it when there's no room on the right;  kept inside the window.
   * - Shown by keyboard focus, or the pointer off the target:  below it, its left edge on the target's;  above, when
   *   there's no room below.
   * - Measured on its layout box, as `pointArrow()`.
   */
  private placeByPointer(target: Element, bubble: HTMLElement) {
    const at = boxOf(target)
    const { offsetWidth: width, offsetHeight: height } = bubble
    const { innerWidth, innerHeight } = window
    const { pointer } = this
    const byPointer = !this.focused && pointer && pointer.x >= at.left && pointer.x <= at.right ? pointer : undefined
    let left: number, top: number
    if (byPointer) {
      const right = byPointer.x + POINTER_GAP
      left = right + width <= innerWidth - EDGE_GAP ? right : Math.max(EDGE_GAP, byPointer.x - POINTER_GAP - width)
      top = Math.max(EDGE_GAP, Math.min(at.top, innerHeight - height - EDGE_GAP))
    } else {
      left = Math.max(EDGE_GAP, Math.min(at.left, innerWidth - width - EDGE_GAP))
      const below = at.bottom + FOCUS_GAP
      top = below + height > innerHeight - EDGE_GAP ? Math.max(EDGE_GAP, at.top - height - FOCUS_GAP) : below
    }
    bubble.removeAttribute(SIDE_ATTRIBUTE)
    bubble.style.left = `${left}px`
    bubble.style.top = `${top}px`
  }

  /**
   * Say which side of the target the bubble ended up on, and where along it the arrow goes.
   * - Measured:  a flip is the browser's, and nothing else says it happened.
   * - The arrow points at the middle of what the bubble and the target share.
   * - Measured on its layout box, so the scale it grows in from doesn't move the arrow.
   */
  private pointArrow(target: Element, bubble: HTMLElement) {
    bubble.style.removeProperty("left")
    bubble.style.removeProperty("top")
    // its layout box, not as drawn:  it grows in from 80% as it shows, which would put the arrow off the target
    const tip = new DOMRect(bubble.offsetLeft, bubble.offsetTop, bubble.offsetWidth, bubble.offsetHeight)
    const box = boxOf(target)
    const side =
      tip.bottom <= box.top + 1
        ? "top"
        : tip.top >= box.bottom - 1
          ? "bottom"
          : tip.right <= box.left + 1
            ? "left"
            : "right"
    const isAcross = side === "top" || side === "bottom"
    const [start, end, tipStart, length] = isAcross
      ? [Math.max(tip.left, box.left), Math.min(tip.right, box.right), tip.left, tip.width]
      : [Math.max(tip.top, box.top), Math.min(tip.bottom, box.bottom), tip.top, tip.height]
    const along = Math.min(Math.max((start + end) / 2 - tipStart, ARROW_INSET), length - ARROW_INSET)
    bubble.setAttribute(SIDE_ATTRIBUTE, side)
    bubble.style.setProperty(ARROW_TOKEN, `${along}px`)
  }

  /**
   * A scroll:  a tip at a side of its target follows it;  one placed by the pointer goes, if the scroll moved its
   * target, until the pointer leaves the target and comes back (as a press).
   * - Only a scroll that moves it:  another pane's scrolling leaves it.
   */
  private readonly onScroll = (event: Event) => {
    const { shown, bubble } = this
    if (!shown || !bubble) return
    if (bubble.getAttribute(POSITION_ATTRIBUTE) !== POINTER) return this.follow()
    if (!holds(event.target as Node, shown)) return
    this.pressed = this.hovered
    this.focused = undefined
    this.isDismissed = true
    this.update()
  }

  /** The shown target moved with a scroll or a resize, or has gone. */
  private readonly follow = () => {
    const { shown, bubble } = this
    if (!shown || !bubble) return
    if (!shown.isConnected) {
      this.hovered = this.focused = undefined
      this.isDismissed = true
      return this.update()
    }
    this.place(shown)
    this.pointAt(shown, bubble)
  }

  private onTargetChanged() {
    const { shown, bubble } = this
    if (!shown || !bubble) return
    this.fill(shown, bubble)
    if (this.shown) this.pointAt(shown, bubble)
  }
}

/** A tip set from a script (`DataTooltips.set()`). */
type ScriptTip = {
  content: TooltipContent | (() => TooltipContent | undefined)
  options: TooltipOptions
}

/** What a target shows, as `contentOf()` found it. */
type Shown = {
  /** a text, rich content, or a template to copy */
  content: TooltipContent | HTMLTemplateElement
  /** drawn wrapping, up to `36em` wide */
  isRich: boolean
  /** the pointer can move into it */
  isHoverable: boolean
}

/** On the root once the service runs:  `native.css`'s `::before` and `::after` tooltip stands down. */
const STAND_DOWN = "data-ui-top-layer-tooltips"
/** The attribute that makes a tooltip. */
const TEXT_ATTRIBUTE = "data-tooltip"
/** The attribute naming a `<template>` for rich content. */
const TEMPLATE_ATTRIBUTE = "data-tooltip-template"
/** The attribute that makes a plain tip hoverable. */
const HOVERABLE_ATTRIBUTE = "data-tooltip-hoverable"
/** What the bubble shows, by attribute:  a change shows as it changes. */
const CONTENT_ATTRIBUTES = [TEXT_ATTRIBUTE, TEMPLATE_ATTRIBUTE, HOVERABLE_ATTRIBUTE]
/** Where it shows. */
const POSITION_ATTRIBUTE = "data-position"
/** `data-position`'s value for a tip placed by the pointer. */
const POINTER = "pointer"
/** An HTML element's namespace:  the elements whose `title` the browser shows. */
const HTML_NAMESPACE = "http://www.w3.org/1999/xhtml"
/** What the bubble's look reads, copied from its target. */
const COPIED_ATTRIBUTES = [POSITION_ATTRIBUTE, "data-inverted", "data-variation"]
/** What a target's theme says, resolved on the target:  a shadow root's target has none, so the bubble's own apply. */
const COPIED_TOKENS = [
  "--ui-tooltip-background",
  "--ui-tooltip-color",
  "--ui-tooltip-edge",
  "--ui-tooltip-label-background",
  "--ui-font-size",
  "--ui-font-family"
]
/** The shared bubble's class (`native.css`). */
const BUBBLE_CLASS = "ui-tooltip-bubble"
/** The shared bubble's id:  what a shown target's `aria-describedby` names. */
const BUBBLE_ID = "ui-tooltip-bubble"
/** On the bubble while it shows rich content (`native.css`):  it wraps. */
const RICH_MARK = "data-rich"
/** On the bubble while it's hoverable (`native.css`):  it takes the pointer, its text selectable. */
const HOVERABLE_MARK = "data-hoverable"
/** The class of the box over the target (`native.css`). */
const BOX_CLASS = "ui-tooltip-target"
/** Which side of the target the bubble's on, for its arrow (`native.css`). */
const SIDE_ATTRIBUTE = "data-side"
/** Where along that side the arrow goes (`native.css`). */
const ARROW_TOKEN = "--ui-tooltip-arrow-at"
/** The nearest an arrow comes to the bubble's corner, so it stays on the straight edge. */
const ARROW_INSET = 12
/** `aria-describedby`. */
const DESCRIBED_BY = "aria-describedby"
/** How long a hoverable tip waits, once the pointer leaves its target or it, before it goes:  time to move in. */
const LINGER_SECONDS = 0.25
/** A tip placed by the pointer:  how far right (or left) of it, in px. */
const POINTER_GAP = 10
/** A tip placed by the pointer, shown by keyboard focus:  how far below (or above) the target, in px. */
const FOCUS_GAP = 6
/** A tip placed by the pointer:  the least it keeps clear of the window's edge, in px. */
const EDGE_GAP = 8

/** Whether `target` says its plain tip is hoverable. */
function isHoverableByAttribute(target: Element): boolean {
  return target.hasAttribute(HOVERABLE_ATTRIBUTE)
}

/** The `<template>` `target`'s `data-tooltip-template` names:  in its own tree first, then the page. */
function templateFor(target: Element): HTMLTemplateElement | undefined {
  const id = target.getAttribute(TEMPLATE_ATTRIBUTE)
  if (!id) return undefined
  const root = target.getRootNode() as Document | ShadowRoot
  const found = root.getElementById?.(id) ?? document.getElementById(id)
  return found instanceof HTMLTemplateElement ? found : undefined
}

/**
 * Rich content's elements (`native.css` draws them):  `.title`, `<dl class="rows">`, `<ul class="list">`, `.note`.
 * - Every string set as text:  content from data can't inject markup.
 */
function drawRich(content: Exclude<TooltipContent, string>): Node[] {
  const nodes: Node[] = [textElement("div", "title", content.title)]
  if (content.rows?.length) {
    const rows = document.createElement("dl")
    rows.className = "rows"
    for (const [label, value, tone] of content.rows) {
      rows.append(textElement("dt", "", label), textElement("dd", tone ?? "", value))
    }
    nodes.push(rows)
  }
  if (content.list?.length) {
    const list = document.createElement("ul")
    list.className = "list"
    for (const item of content.list) {
      const line = document.createElement("li")
      // the icon in a box of its own (`<ui-icon>` is `display: contents`), so it takes the first column
      const iconBox = document.createElement("span")
      iconBox.className = "icon"
      if (item.icon) {
        const icon = document.createElement("ui-icon")
        icon.setAttribute("name", item.icon)
        iconBox.append(icon)
      }
      line.append(iconBox, textElement("span", "text", item.text))
      if (item.detail) line.append(textElement("span", "detail", item.detail))
      list.append(line)
    }
    nodes.push(list)
  }
  if (content.note) nodes.push(textElement("div", "note", content.note))
  return nodes
}

/** A new `tag` holding `text`, as text. */
function textElement(tag: string, className: string, text: string): HTMLElement {
  const element = document.createElement(tag)
  if (className) element.className = className
  element.textContent = text
  return element
}

/** Whether `node` holds `inside`, across shadow roots. */
function holds(node: Node, inside: Node): boolean {
  for (let at: Node | null = inside; at; at = at.parentNode ?? (at as ShadowRoot).host ?? null) {
    if (at === node) return true
  }
  return false
}

/**
 * Where `target` is drawn, in the window:  the part of it that shows (`visiblePartOf()`).
 * - A target with no box of its own (`display: contents`:  a `<ui-item>`) is where its shadow root's boxes are,
 *   else its children's, all together.
 */
function boxOf(target: Element): DOMRect {
  const own = target.getBoundingClientRect()
  if (own.width || own.height || getComputedStyle(target).display !== CONTENTS) return visiblePartOf(target, own)
  const parts = [...(target.shadowRoot?.children ?? []), ...target.children]
    .map((part) => part.getBoundingClientRect())
    .filter((rect) => rect.width || rect.height)
  if (!parts.length) return own
  const left = Math.min(...parts.map((rect) => rect.left))
  const top = Math.min(...parts.map((rect) => rect.top))
  const right = Math.max(...parts.map((rect) => rect.right))
  const bottom = Math.max(...parts.map((rect) => rect.bottom))
  return new DOMRect(left, top, right - left, bottom - top)
}

/**
 * The part of `box`, `target`'s, that the boxes around it don't cut off, across shadow roots:
 * e.g. a description cut short with a `…` (the editor's code, epic `codemirror` T20), whose text runs on unseen.
 * - Only boxes that clip (`overflow` other than `visible`), each way on its own.
 * - Nothing of it shows:  `box` as it is.
 */
function visiblePartOf(target: Element, box: DOMRect): DOMRect {
  let { left, top, right, bottom } = box
  for (let around = flatParentFor(target); around; around = flatParentFor(around)) {
    const { overflowX, overflowY } = getComputedStyle(around)
    if (overflowX === VISIBLE && overflowY === VISIBLE) continue
    const clip = around.getBoundingClientRect()
    if (overflowX !== VISIBLE) {
      left = Math.max(left, clip.left)
      right = Math.min(right, clip.right)
    }
    if (overflowY !== VISIBLE) {
      top = Math.max(top, clip.top)
      bottom = Math.min(bottom, clip.bottom)
    }
  }
  if (right <= left || bottom <= top) return box
  return new DOMRect(left, top, right - left, bottom - top)
}

/** `overflow` of a box that cuts nothing off. */
const VISIBLE = "visible"

/** `display` of a target with no box of its own. */
const CONTENTS = "contents"

/** A new element, by class. */
function makeElement(className: string): HTMLElement {
  const element = document.createElement("div")
  element.className = className
  return element
}

/** How long a hover on `target` waits, in seconds:  `--ui-tooltip-delay`, else `--ui-hover-delay`:  `1500ms`, `2s`. */
function delayOf(target: Element): number {
  return cssSecondsFor(target, "--ui-tooltip-delay", "--ui-hover-delay") ?? 0
}

/** How long moving on to `target` waits while another tip shows, in seconds:  `--ui-tooltip-next-delay`, else none. */
function nextDelayOf(target: Element): number {
  return cssSecondsFor(target, "--ui-tooltip-next-delay") ?? 0
}
