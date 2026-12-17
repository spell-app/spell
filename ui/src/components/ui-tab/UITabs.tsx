import { For, Show, type Accessor } from "solid-js"
import { isServer, type JSX } from "@solidjs/web"

import { E, UI, UIT } from "spell/ui/core"
import { tabsVocabulary } from "./UITabs.en"
import { tabVocabulary } from "./UITab.en"
import { UITab } from "./UITab"
import { BASIC, MENU, type TabOwner, type TabPaneState } from "./UITab.types"
// The menu family's, beside its sheets (below):  the tab list draws a segmented menu's thumb,
// and scrolls sideways as a toolbar's row does
import { SegmentedThumb } from "spell/ui/components/ui-menu/SegmentedThumb"
import { ScrollingRow, START, END } from "spell/ui/components/ui-menu/ScrollingRow"

import menuCSS from "spell/ui/components/ui-menu/UIMenu.css?inline"
import scrollingRowCSS from "spell/ui/components/ui-menu/ScrollingRow.css?inline"
import tabCSS from "./UITab.css?inline"

/****************
 * ### `UITabs`
 * The component behind `<ui-tabs>`:  a tab set (WAI-ARIA APG tabs) over `<ui-tab>` panes,
 * Fomantic's tab MENU plus its `.ui.tab` panes, as one element:
 *
 *     <div class="ui … tabs [scrolling-row]" part="tabs">            (`scrolling-row` while its tabs overflow)
 *       <button class="scroll start" part="scroll-start" aria-label title>‹</button>   (shown only then)
 *       <div class="ui … menu" part="menu" role="tablist" aria-label aria-orientation>
 *         <button type="button" class="[active] [disabled] item" part="tab" role="tab" aria-selected>label</button>
 *       </div>
 *       <button class="scroll end" part="scroll-end" aria-label title>›</button>
 *       <slot></slot>                                   (the panes;  before the menu when `attach-to="bottom"`)
 *     </div>
 *
 * - The tab list is drawn from the panes' `label` / `icon` in THIS shadow root,
 *   styled by `UIMenu.css` (adopted as is:  the static `.ui.menu .item` rules).
 *   So the look words are the menu's, one class grammar, no second copy of the menu sheet:
 *   `appearance` (its old names the booleans `tabular`, `pointing secondary`, `text`),
 *   `direction`, `inverted`, `align`, `equal`, sizes, colours.
 * - The owner of the panes (`ownsParts:  tab`, `TabOwner`):  each asks `paneState()` whether it shows,
 *   which edge it joins, and how it looks.
 * - Selection:  `value` is controlled.
 *   - A click (or, `automatic`, an arrow key) dispatches the cancelable `ui-changing` first.
 *   - Without a `value`:  the first `selected` pane, else the first enabled one;
 *     a `value` that names no pane falls back the same way.
 * - A row of tabs too wide for its box scrolls sideways, with a `‹` / `›` key at each end (`:state(overflowing)`):
 *   the menu family's `ScrollingRow`, as `<ui-toolbar>`'s row does.
 *   - Only while they overflow:  a row that scrolls clips what reaches past its box (a pointing tab's arrow,
 *     a focus ring), so a row that fits doesn't scroll.
 *   - The chosen tab is scrolled into view as it's drawn, and smoothly whenever another is chosen.
 * - A chosen pane with nothing in it (tabs that only choose, a program drawing the page beside them):
 *   the set is only a bar (`:state(bar-only)`), with room under it before what follows (`--ui-tabs-bar-gap`).
 * - Keyboard (APG):  ONE Tab stop, the selected tab (`UI.focus.roving`);
 *   ArrowLeft / ArrowRight (ArrowUp / ArrowDown when vertical), Home, End;  disabled tabs are skipped.
 *   - `activation="manual"`:  the arrows move focus only, Enter / Space select;
 *     focus coming back to the list lands on the selected tab.
 * - ARIA:
 *   - each tab `aria-controls` its pane
 *     (element reflection:  the pane is light DOM, a tree this shadow root may point into)
 *   - the pane is a `tabpanel` named by its label (it can't point back into this shadow root)
 * - The swap:  a View Transition (`document.startViewTransition`) when `UI.browser.supports.viewTransitions`
 *   and the person doesn't prefer reduced motion, else instant.
 *   - The tab list follows the selection at once;  the panes swap inside the transition (`displayedValue`).
 * - `parameter` / `history`:  the selected value kept in the page's address, a query parameter or the hash
 *   (`AddressParameter`;  see the vocabulary).
 * - SIDE EFFECTS:
 *   with either, each selection pushes a history entry, and it follows its window's Back / Forward while connected
 *   (its document's window, so a tab set in an iframe follows its own frame).
 ****************/
export class UITabs extends E.UIComponent<typeof tabsVocabulary> implements TabOwner {
  @E.proto static vocabulary = tabsVocabulary
  @E.protoMerged static elementSetup = {
    styleSheets: { menu: menuCSS, scrollingRow: scrollingRowCSS, tab: tabCSS },
    // a native form sees named tabs' `value` (`FormData`, `form.elements`);  unnamed ones send nothing
    isAFormControl: true,
    // the tabs are the focus targets;  a click on a pane must not jump to one
    delegatesFocus: false
  } satisfies Partial<E.ElementSetup>

  /** Builds the tab list's classes:  this vocabulary's words, Fomantic's noun `menu`. */
  @E.proto static menuClassBuilder = new E.ClassBuilder({ ...tabsVocabulary, noun: MENU })
  declare menuClassBuilder: E.ClassBuilder

  ////////////////
  // ## The panes
  ////////////////

  /** Pane DOM elements among the children (upgraded or not);  every write notifies (a re-read of the children). */
  @E.state({ equals: false }) accessor panes: readonly E.DOMElement[] = this.readPanes()

  /**
   * Upgraded panes, in order:  the tabs.
   * - `@derived`:  a filter, read by the tab list, every pane and the selection.
   */
  @E.derived({ equals: E.isSameList })
  get tabs(): readonly E.DOMElement[] {
    return this.panes.filter((pane) => pane.component instanceof UITab)
  }

  /** Each tab's value:  its `value`, else its index. */
  @E.derived
  get values(): string[] {
    return this.tabs.map((pane, index) => UITabs.componentOf(pane).value ?? String(index))
  }

  /** Read the panes again (a slot change, or a pane that upgraded late). */
  private refreshPanes() {
    this.panes = this.readPanes()
  }

  /**
   * `refreshPanes()` once after Solid's update, however often asked:
   * it writes a member, so never from the tracked scope that asked.
   */
  private readonly paneRefresh = new E.Queued({ when: E.afterSolidUpdate, run: () => this.refreshPanes() })

  /** Queue `refreshPanes()`. */
  private queueRefresh() {
    // a server render reads every pane before it renders, and writes nothing after
    if (!isServer) this.paneRefresh.ask()
  }

  /** The pane children, in order, upgraded or not. */
  private readPanes(): E.DOMElement[] {
    return [...this.domElement.children].filter(UITabs.isPane) as E.DOMElement[]
  }

  ////////////////
  // ## TabOwner
  ////////////////

  /**
   * `TabOwner`:  how `pane` shows.  Tracked.
   * - SIDE EFFECT:  a pane not among the tabs yet (it upgraded after the last read) queues a re-read.
   */
  paneState(pane: Element): TabPaneState {
    const index = this.tabs.indexOf(pane as E.DOMElement)
    if (index < 0) this.queueRefresh()
    const edge = this.menuEdge
    return {
      selected: index >= 0 && this.values[index] === this.displayedValue,
      attached: edge ? (edge === UIT.TOP ? UIT.BOTTOM : UIT.TOP) : undefined,
      basic: this.hasLook(BASIC),
      inverted: this.inverted
    }
  }

  /** `TabOwner`:  `pane`'s value.  Untracked. */
  @E.untracked
  valueFor(pane: Element): string {
    return this.values[this.tabs.indexOf(pane as E.DOMElement)] ?? ""
  }

  ////////////////
  // ## The selection
  ////////////////

  /** `value`:  the DOM element's `value` property when set, else kept here;  `selectedValue` is the one in effect. */
  @E.controlled("value") accessor value: string | undefined = undefined

  /** The selected value (see class docs):  `value` when it names a tab, else the first `selected` or enabled one. */
  @E.derived
  get selectedValue(): string | undefined {
    const values = this.values
    const value = this.value
    if (value !== undefined && values.includes(value)) return value
    const tabs = this.tabs.map(UITabs.componentOf)
    const chosen = tabs.findIndex((tab) => tab.isMarkedSelected && !tab.disabled)
    const first = chosen >= 0 ? chosen : tabs.findIndex((tab) => !tab.disabled)
    return first >= 0 ? values[first] : undefined
  }

  /** Index of the selected tab, or -1. */
  @E.derived
  get selectedIndex(): number {
    return this.values.indexOf(this.selectedValue ?? NO_VALUE)
  }

  /**
   * Select `pane` as a person would:
   * the cancelable `ui-changing` first, then `value` (and, with `history`, a new history entry).
   * - True when applied;  false for a disabled or already selected pane, or a veto.
   */
  @E.untracked
  select(pane: Element, originalEvent?: Event): boolean {
    const tab = (pane as E.DOMElement).component
    if (!(tab instanceof UITab) || tab.disabled) return false
    const value = this.valueFor(pane)
    if (value === this.selectedValue) return false
    const detail: UIT.TabChangeDetail = { value, tab: pane, originalEvent }
    const applied = this.requestChange("value", value, () => this.send("ui-changing", detail))
    // Then the -ed half, once the pane is selected (epic elemental-spell P9)
    if (applied) this.send("ui-changed", detail)
    if (applied) this.address.record(this.addressPlace)
    return applied
  }

  ////////////////
  // ## The pane on screen
  ////////////////

  /** The value a View Transition's swap has let onto the screen (its callback writes it);  see `displayedValue`. */
  @E.state private accessor swappedValue: string | undefined = undefined

  /** What `displayedValue` last answered:  the pane on screen when the selection changes. */
  private onScreen: string | undefined = undefined

  /**
   * Value of the pane ON SCREEN:  `selectedValue`, except while a View Transition swaps to it.
   * - Another pane was showing, and the swap can be animated (`canTransition`):  that pane stays,
   *   until the transition's callback lets the selected one through (`swappedValue`, written by `show()`).
   * - Worked out here, in the same read as the selection, not copied into a member by the selection's effect:
   *   a copy would show each pane one frame against the stale value (Solid's `EFFECT_RELAY_TEAR`).
   * - SIDE EFFECT:  remembers its answer (`onScreen`), the pane a later change swaps away from.
   */
  @E.derived
  get displayedValue(): string | undefined {
    const selected = this.selectedValue
    const swapped = this.swappedValue
    const before = this.onScreen
    const isHeld = before !== undefined && before !== selected && swapped !== selected && this.canTransition
    return (this.onScreen = isHeld ? before : selected)
  }

  /**
   * `:state(form-value)`:  tabs with a `name`:  a `<ui-form>` around them reads the selected `value` and writes it
   * back, as a select's (`FormFields`), so a program knows which pane is chosen.
   */
  @E.cssState("form-value")
  get isAFormValue(): boolean {
    return !!this.attributes.name
  }

  /** Now a form value:  a `<ui-form>` around it binds it (`ui-form-value`). */
  @E.onChange("isAFormValue", "isReady", { defer: true })
  protected onFormValueChanged(isAFormValue: boolean, isReady: boolean) {
    if (isAFormValue && isReady) E.afterSolidUpdate(() => this.send("ui-form-value", {}))
  }

  /** What a native form submits:  the selected pane's `value` while it's a form value, else nothing (`null`). */
  @E.onChange("isAFormValue", "selectedValue")
  protected onSubmissionChanged(isAFormValue: boolean, value: string | undefined) {
    this.domElement.internals.setFormValue(isAFormValue && value != null ? value : null)
  }

  /** The selection changed:  swap the panes. */
  @E.onChange("selectedValue")
  protected onSelectedValueChanged(value: string | undefined) {
    this.show(value)
    this.recordChoice()
  }

  /** The page chose a pane (a form, a program):  a step in the address too, as a person's choice is. */
  @E.untracked
  private recordChoice() {
    this.address.record(this.addressPlace)
  }

  /**
   * Put the pane for `value` on screen, when `displayedValue` held the one before it:  inside a View Transition.
   * - Shown at once (no transition:  reduced motion, no browser support, nothing showing before):
   *   `displayedValue` is `value` already, and there's nothing to do.
   * - Runs in an effect's APPLY function.
   * - The transition's callback runs later, outside any owner,
   *   and flushes so the new panes are in the DOM when it returns.
   */
  @E.untracked
  private show(value: string | undefined) {
    if (this.displayedValue === value) return
    const transition = this.domElement.ownerDocument.startViewTransition(() => {
      this.swappedValue = value
      E.flushTrackers()
    })
    // a newer swap skips this one, which rejects `ready`:  expected, not an error
    transition.ready.catch(() => undefined)
  }

  /** Animate the swap (see `show()`)?  Untracked. */
  @E.untracked
  private get canTransition(): boolean {
    const { domElement } = this
    if (!this.isReady || !domElement.isConnected || domElement.ownerDocument.visibilityState !== UIT.VISIBLE)
      return false
    return UI.browser.supports.viewTransitions && !UI.browser.isReducedMotion
  }

  ////////////////
  // ## The tab list
  ////////////////

  /** In a column (`direction="vertical"`):  `:state(vertical)`. */
  @E.cssState("vertical")
  get isVertical(): boolean {
    return this.direction === VERTICAL
  }

  /** `appearance` holds `word` (`segmented`, `basic` ...):  it takes several at once. */
  hasLook(word: string): boolean {
    return String(this.appearance ?? "")
      .split(" ")
      .includes(word)
  }

  /** The tab list's look:  `appearance` without the panes' `basic`. */
  private get menuAppearance(): string | undefined {
    const words = String(this.appearance ?? "")
      .split(" ")
      .filter((word) => word && word !== BASIC)
    return words.join(" ") || undefined
  }

  /** The tab list's edge:  `top` / `bottom` when `attach-to` says;  never while vertical. */
  get menuEdge(): MenuEdge | undefined {
    const { attachTo } = this
    if (!attachTo || this.isVertical) return undefined
    return attachTo === UIT.BOTTOM ? UIT.BOTTOM : UIT.TOP
  }

  /** Where the tabs sit (`align`);  none while vertical, whose tabs fill their column. */
  get menuAlignment() {
    return this.isVertical ? undefined : this.align
  }

  /** Tab list classes:  the look words with the noun `menu`. */
  @E.derived
  get menuClasses(): string {
    return this.menuClassBuilder.build({
      size: this.size,
      color: this.color,
      appearance: this.menuAppearance,
      inverted: this.inverted,
      direction: this.direction,
      fluid: this.fluid,
      padding: this.padding,
      equal: this.equal,
      align: this.menuAlignment,
      "attach-to": this.menuEdge
    })
  }

  protected classValue(name: E.AttributeName<typeof tabsVocabulary>): unknown {
    if (name === "attach-to") return this.menuEdge
    if (name === "align") return this.menuAlignment
    return super.classValue(name)
  }

  /** The tab list, while rendered. */
  private bar: HTMLElement | undefined

  /**
   * The tab list rendered:  keep it, and hear its keys in the CAPTURE phase --
   * before the roving tabindex's own listener moves focus
   * (and before Solid's delegated handlers, which run at the root).
   */
  private attachBar(bar: HTMLElement) {
    this.bar = bar
    bar.addEventListener("keydown", this.onKeyDown, { capture: true })
  }

  /** The tab buttons, in order. */
  private buttons(): HTMLElement[] {
    return this.bar ? [...this.bar.querySelectorAll<HTMLElement>(TAB_SELECTOR)] : []
  }

  /**
   * The chosen pane has nothing to show:  the set is only its bar of tabs,
   * with room under it before what follows (`:state(bar-only)`).
   */
  @E.cssState("bar-only")
  get isBarOnly(): boolean {
    const pane = this.tabs[this.values.indexOf(this.displayedValue ?? NO_VALUE)]
    return !!pane && !UITabs.componentOf(pane).hasContent
  }

  ////////////////
  // ## Scrolling sideways
  ////////////////

  /** The tab list as a row that scrolls sideways, with a `‹` / `›` key at each end;  never while vertical. */
  readonly scrolling = new ScrollingRow({ owner: this })

  /** The tabs don't all fit in their row:  it scrolls. */
  @E.cssState("overflowing")
  get isOverflowing(): boolean {
    return this.scrolling.isOverflowing
  }

  /** SIDE EFFECT:  follows the tab list's scroll and sizes while it's a row, drawn and connected;  the cleanup stops. */
  @E.onChange("isReady", "isConnected", "isVertical")
  protected onScrollingChanged(isReady: boolean, isConnected: boolean, isVertical: boolean) {
    const bar = this.bar
    if (!isReady || !isConnected || isVertical || !bar) return
    return this.scrolling.follow(bar)
  }

  /** The chosen tab has been brought into view once:  later choices scroll to theirs smoothly. */
  private hasShownChosenTab = false

  /**
   * The chosen tab in view, once drawn:  at once the first time, smoothly after.
   * - Only once the row overflows:  until it's measured, it doesn't scroll, and a first draw can choose its tab
   *   before then (epic `solid-2-final` P26).
   * - On a phone the chosen tab of a long row was out of sight (design pass, epic `data` P41).
   */
  @E.onChange("selectedIndex", "isReady", "isConnected", "isOverflowing")
  protected onChosenTabToView(index: number, isReady: boolean, isConnected: boolean, isOverflowing: boolean) {
    if (!isReady || !isConnected || !isOverflowing || index < 0) return
    const smoothly = this.hasShownChosenTab
    this.hasShownChosenTab = true
    // once the tab has redrawn as chosen, and been laid out
    E.afterSolidUpdate(() => {
      E.beforeNextPaint(() => {
        const tab = this.buttons()[index]
        if (tab && !this.isVertical) this.scrolling.bringIntoView(tab, { smoothly })
      })
    })
  }

  ////////////////
  // ## The sliding thumb
  ////////////////

  /** The tab list's sliding thumb, while drawn. */
  private thumb: SegmentedThumb | undefined

  /** A `segmented` tab list, rendered and connected:  it draws a sliding thumb, as `<ui-menu>` does. */
  get hasThumb(): boolean {
    return this.hasLook(SEGMENTED) && this.isReady && this.isConnected
  }

  /** SIDE EFFECT:  the thumb, drawn on the tab list while `hasThumb`;  its cleanup takes it down. */
  @E.onChange("hasThumb")
  protected onThumbChanged(hasThumb: boolean) {
    const bar = this.bar
    if (!hasThumb || !bar) return
    const thumb = new SegmentedThumb({
      track: bar,
      chosenBox: () => this.buttons()[this.selectedIndex],
      // the thumb is in what the tab list scrolls:  its keys measured again once it moved (epic `mockup` I39)
      onPlaced: () => this.scrolling.measure()
    })
    this.thumb = thumb
    const stop = thumb.start()
    return () => {
      stop()
      this.thumb = undefined
    }
  }

  /** Another tab chosen, or the tabs changed:  the thumb slides to the chosen one. */
  @E.onChange("selectedIndex", "tabs", { defer: true })
  protected onChosenTabChanged() {
    this.thumb?.update()
  }

  ////////////////
  // ## The roving tabindex
  ////////////////

  /** Live roving tabindex over the tabs. */
  private rovingTabindex: E.RovingTabindex | undefined

  /** The key that is moving the roving focus right now (`automatic` selects on it). */
  private focusMovingKey: KeyboardEvent | undefined

  /**
   * The roving tabindex, (re)started once rendered and connected,
   * and whenever `vertical`, the tabs or the selected index change
   * (`tabs` keeps its identity while the same DOM elements are in it).
   */
  @E.onChange("isReady", "isConnected", "isVertical", "tabs", "selectedIndex")
  protected onRovingChanged(isReady: boolean, isConnected: boolean) {
    if (!isReady || !isConnected) return
    E.afterSolidUpdate(() => this.startRoving())
    return () => this.stopRoving()
  }

  /** (Re)start the roving tabindex on the tab list, the selected tab as the Tab stop. */
  @E.untracked
  private startRoving() {
    this.stopRoving()
    const bar = this.bar
    if (!bar || !this.domElement.isConnected) return
    this.rovingTabindex = UI.focus.roving({
      container: bar,
      items: () => this.buttons(),
      orientation: this.isVertical ? "vertical" : "horizontal",
      activeIndex: Math.max(0, this.selectedIndex),
      onChange: (_item, index) => this.onRovingChange(index)
    })
  }

  /** Stop roving (the tabs keep their `tabindex`es until the next start). */
  private stopRoving() {
    this.rovingTabindex?.detach()
    this.rovingTabindex = undefined
  }

  /**
   * A key on the tab list:  remember it, so the roving move it causes can select.
   * - NOTE: never cleared on a microtask:
   *   a browser-dispatched event runs a microtask checkpoint between its listeners,
   *   so it would be gone before the roving tabindex's listener runs.
   *   `onRovingChange()` checks the event is still being dispatched instead.
   */
  private readonly onKeyDown = (event: KeyboardEvent) => {
    this.focusMovingKey = event
  }

  /** The roving focus moved to tab `index`:  select it when a key moved it and activation is `automatic`. */
  @E.untracked
  private onRovingChange(index: number) {
    const key = this.focusMovingKey
    // a click's focus also moves the roving stop:  only a key still being dispatched counts
    if (!key || key.eventPhase === Event.NONE || this.activation === "manual") return
    const pane = this.tabs[index]
    if (pane) this.select(pane, key)
  }

  /** Focus left the tab list:  the Tab stop goes back to the selected tab (`manual` may have moved it). */
  @E.untracked
  private readonly onFocusOut = (event: FocusEvent) => {
    // `relatedTarget`:  `null` when focus left the page
    const next = event.relatedTarget as Node | null
    if (next && this.bar?.contains(next)) return
    const roving = this.rovingTabindex
    if (roving && roving.activeIndex !== this.selectedIndex) this.startRoving()
  }

  ////////////////
  // ## History
  ////////////////

  /**
   * The selected pane kept in the page's address (`AddressParameter`):
   * - `parameter="section"`:  as a query parameter, `?section=second`
   * - `history`:  as the hash, `#second`
   * - Each pane a person selects is a new history entry;  Back, Forward and a page opened on the address
   *   select the pane it names, as a person would (`ui-changing`, `ui-changed`).
   */
  readonly address = new E.AddressParameter({
    domElement: this.domElement,
    read: () => this.selectedValue,
    show: (value, event) => this.selectFromAddress(value, event)
  })

  /** Where the address keeps the selected pane:  `parameter`'s query parameter, else the hash with `history`. */
  get addressPlace(): E.AddressPlace | undefined {
    const parameter = this.parameter?.trim()
    if (parameter) return { parameter }
    return this.history ? { hash: true } : undefined
  }

  /** Follow the address while it keeps the pane, once rendered and connected. */
  @E.onChange("parameter", "history", "isReady", "isConnected")
  protected onAddressChanged(_parameter: unknown, _history: unknown, isReady: boolean, isConnected: boolean) {
    return isReady && isConnected ? this.address.follow(this.addressPlace) : undefined
  }

  /**
   * Select the pane `value` names, from the address;  a value naming no pane changes nothing.
   * - Its panes not here yet (a program draws them after the tabs):  it waits for them (`paneFromAddress`).
   */
  @E.untracked
  private selectFromAddress(value: string | undefined, event?: Event) {
    const pane = this.tabs[this.values.indexOf(value ?? NO_VALUE)]
    this.paneFromAddress = pane || this.tabs.length ? undefined : value
    if (pane) this.select(pane, event)
  }

  /** The pane the address named before its panes came:  selected once they do. */
  private paneFromAddress: string | undefined

  /** The panes came:  select the one the address named, if it's waiting. */
  @E.onChange("tabs", { defer: true })
  protected onPanesForAddress() {
    const value = this.paneFromAddress
    if (value === undefined) return
    this.paneFromAddress = undefined
    this.selectFromAddress(value)
  }

  ////////////////
  // ## Rendering
  ////////////////

  render(): JSX.Element {
    const menu = (
      <div
        ref={(element: HTMLElement) => this.attachBar(element)}
        class={this.menuClasses}
        part={this.partForName("menu")}
        role="tablist"
        aria-label={this.attributes["aria-label"] ?? undefined}
        aria-orientation={this.isVertical ? "vertical" : undefined}
        onFocusOut={this.onFocusOut}
      >
        <For each={this.tabs}>{(pane, index) => this.tab(pane, index)}</For>
      </div>
    )
    const row = [this.scrolling.key(START), menu, this.scrolling.key(END)]
    const panes = <slot onSlotChange={() => this.refreshPanes()} />
    return (
      <div class={[this.rootClass, { [SCROLLING_ROW]: this.isOverflowing }]} part={this.partForName("tabs")}>
        {this.menuEdge === UIT.BOTTOM ? [panes, ...row] : [...row, panes]}
      </div>
    )
  }

  /**
   * One tab:  a `<button role="tab">` in the menu's item grammar, controlling `pane`.
   * - `aria-controls`:  element reflection in a browser;  in a server render (`spell/ui/static`), the pane's id.
   * - SIDE EFFECT in a server render:
   *   gives the pane (the render's parsed copy) an id if it has none, which the static output keeps.
   */
  private tab(pane: E.DOMElement, index: Accessor<number>): JSX.Element {
    const tab = UITabs.componentOf(pane)
    const isSelected = () => index() === this.selectedIndex
    const glyph = new E.IconGlyph({ owner: this, name: () => tab.icon })
    const words = () => tab.label ?? this.values[index()]
    // an icon and no words:  an icon-only item, its icon centred with no gap after it (`UIMenu.css`, epic `spell-main` I34)
    const iconOnly = () => Boolean(glyph.svg) && !words()
    return (
      <button
        ref={(button: HTMLButtonElement) => (button.ariaControlsElements = [pane])}
        type="button"
        role="tab"
        class={[isSelected() && UIT.ACTIVE, tab.disabled && UIT.DISABLED, iconOnly() && UIT.ICON, UIT.ITEM]
          .filter(Boolean)
          .join(" ")}
        part={this.partForName("tab")}
        aria-selected={isSelected() ? "true" : "false"}
        aria-disabled={tab.disabled ? "true" : undefined}
        aria-controls={isServer ? UI.ids.ensure(pane, PANE_ID) : undefined}
        onClick={(event: MouseEvent) => this.select(pane, event)}
      >
        <Show when={glyph.svg}>
          {(svg) => (
            <i class={UIT.ICON} part={this.partForName("icon")}>
              {svg()}
            </i>
          )}
        </Show>
        {words()}
      </button>
    )
  }

  ////////////////
  // ## Helpers
  ////////////////

  // Static:  pure, passed around as values (`filter`, `map`).

  /** A pane child:  an element DEFINED with the pane's noun (`<ui-tab>`, or its translated tag). */
  private static isPane(this: void, element: Element): boolean {
    return E.UIComponent.registry.definitions.get(element.localName)?.vocabulary.noun === tabVocabulary.noun
  }

  /** The `UITab` component of an (upgraded) pane. */
  private static componentOf(this: void, pane: E.DOMElement): UITab {
    return pane.component as UITab
  }
}

/** The vocabulary's attribute getters, typed (see "Attributes" in `UIComponent`). */
export interface UITabs extends E.AttributeValues<typeof tabsVocabulary> {}

/** Where the tab list sits when `attached`. */
type MenuEdge = typeof UIT.TOP | typeof UIT.BOTTOM

/** The tab buttons in the tab list. */
const TAB_SELECTOR = ":scope > [role=tab]"

/** The `appearance` of a tab list drawn as a segmented control:  it has a sliding thumb. */
const SEGMENTED: UIT.MenuAppearance = "segmented"

/** The `direction` of tabs stacked in a column. */
const VERTICAL = "vertical"

/** Class word of a row that scrolls sideways (`ScrollingRow.css`):  the tab set's, while its tabs overflow. */
const SCROLLING_ROW = "scrolling-row"

/** A value no pane has. */
const NO_VALUE = "\u0000"

/** Prefix of the id a server render gives a pane, for its tab's `aria-controls`. */
const PANE_ID = "ui-tab"
