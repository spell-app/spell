import { For, Match, Show, Switch, untrack } from "solid-js"
import { isServer, type JSX } from "@solidjs/web"

import { E, UI, UIT } from "spell/ui/core"
import { menuVocabulary } from "./UIMenu.en"
import { SegmentedThumb } from "./SegmentedThumb"
import { TitleFit, type FitAnswer, type FitRow } from "./TitleFit"

import menuCSS from "./UIMenu.css?inline"

/**
 * Same item context, field by field:  items don't re-render for an equal one (`ownItemContext`'s `equals`).
 * - Above the class:  `@derived({ equals })` reads it while the class is defined.
 */
function isSameContext(a: UIT.ItemContext, b: UIT.ItemContext): boolean {
  return (
    a.domElementRole === b.domElementRole &&
    a.role === b.role &&
    a.interactive === b.interactive &&
    a.current === b.current &&
    a.shrinkable === b.shrinkable &&
    a.iconsOnly === b.iconsOnly &&
    a.pressed === b.pressed &&
    a.ticks === b.ticks &&
    a.iconColumn === b.iconColumn
  )
}

/**
 * Same overflow rows, row by row and field by field:  the overflow menu doesn't redraw for an equal list.
 * - Above the class:  `@state({ equals })` reads it while the class is defined.
 */
function isSameFolded(a: readonly FoldedItem[], b: readonly FoldedItem[]): boolean {
  return (
    a.length === b.length &&
    a.every((row, index) => {
      const other = b[index]!
      return (Object.keys(row) as (keyof FoldedItem)[]).every((key) => row[key] === other[key])
    })
  )
}

/****************
 * ### `UIMenu`
 * The component behind `<ui-menu>`:  a menu of generic `<ui-item>`s, in one of three shapes
 * (`UIMenu.css` has the markup of each).
 *
 * - DEFAULT, a navigation landmark:  `<nav class="ui ... menu" part="menu" aria-label>` around the slot.
 *   - Items with a `link` are links, the selected one `aria-current="page"`;
 *     `appearance="link"` and `pagination` menus make every other item a `<button>`.
 *   - The DOM element's `aria-label` names the landmark (two navs on a page need distinct names).
 *
 * - `interactive`, an application MENUBAR (WAI-ARIA APG):  `<div role="menubar" aria-orientation>`.
 *   - Items are `role="menuitem"` (their DOM elements `role="none"`),
 *     with ONE Tab stop, and arrow keys, Home and End between them.
 *   - That's a roving tabindex (`UI.focus.roving`) over the items' BOXES (`UIItem.focusTarget`),
 *     never their DOM elements:
 *     a focusable DOM element without a visible role breaks the menubar's required-children pattern.
 *   - Disabled items are skipped.
 *
 * - SUB-MENU:  a `<ui-menu>` owned by a menu (`PartContext`:  directly, or inside an item)
 *   draws `<div class="[position] menu" part="menu">`, Fomantic's `.right.menu` or a vertical menu's `.item > .menu`,
 *   and hands its items the TOP menu's `ItemContext`.
 *
 * - FLY-OUT:  the menu a `<ui-submenu>` row opens beside itself (`isAFlyout`, set by the row):
 *   `<div role="menu" aria-orientation="vertical">`, its items `menuitem`s with the menubar's roving focus,
 *   and no frame of its own (the fly-out's box is its frame, as a popup is).
 *
 * - It owns its items (`ItemOwner`):  they draw themselves as `itemContext()` says,
 *   and adopt this component's `elementSetup.styleSheets` (the item rules live in `UIMenu.css`).
 *   Items ASK for their context, which is also how the menu learns its items' DOM elements (the roving set),
 *   after they upgrade in any order.
 *
 * - Events:  `ui-select` (`{ value, item, originalEvent }`) when a link or button item is activated
 *   (a click, or Enter or Space on it);  only the TOP menu sends it.
 *   - A menu never moves `selected` itself, EXCEPT a `segmented` one (a single-choice control):
 *     it selects the activated item and unselects the rest, unless a listener cancels the `ui-select`.
 *   - `segmented choose="many"`:  each item a toggle, turned on and off by itself (`aria-pressed`), then
 *     `ui-changed` (`{ values }`, the items on);  one always stays on (`toggle()`).
 *
 * - A top-level `segmented` menu draws ONE sliding thumb under its items (`SegmentedThumb`),
 *   moved to each new choice as Apple's segmented control slides.
 *
 * - `shrinkable`:  it fits its items' titles to its row (`TitleFit`, epic `ui-gaps` P13):
 *   whole, then cut with `…`, then icons only, then every item folded into ONE overflow button,
 *   `<button part="overflow">` first in its box, whose menu (`<div role="menu" popover part="overflow-menu">`)
 *   holds a row per item;  picking a row clicks the real item, so `selected` and the page's listeners work as ever.
 *   - Too many rows for the window's height, they lay out in columns, top to bottom, then across (`fitColumns()`;
 *     epic `editor` T84:  "Files menu should go multi-column when it is long").
 *   - A `segmented` one has two stages:  whole, else a dropdown, its button showing the chosen item.
 *   - Its items draw their titles in a box of their own while it is (`ItemContext.shrinkable`).
 ****************/
export class UIMenu extends E.UIComponent<typeof menuVocabulary> implements UIT.ItemOwner {
  @E.proto static vocabulary = menuVocabulary
  // `Partial`:  `<ui-toolbar>` extends the menu, stating other keys
  @E.protoMerged static elementSetup: Partial<E.ElementSetup> = {
    styleSheets: { menu: menuCSS },
    // a sub-menu is a part of its menu:  an item's header looks past it to the menu
    isAPart: true,
    // a native form sees a segmented menu's `value` (`FormData`, `form.elements`);  any other menu sends nothing
    isAFormControl: true,
    // nothing to delegate to:  the items are the focus targets
    delegatesFocus: false
  }

  /** Once it has drawn (`isReady`):  re-apply the roving tabindexes, over the items it drew. */
  @E.onChange("isReady")
  protected onReadyToRove(isReady: boolean) {
    if (isReady) this.queueRefresh()
  }

  ////////////////
  // ## The menu tree
  ////////////////

  /**
   * Owning menu, when this is a sub-menu.
   * - A `segmented` menu is never one:  a single-choice control keeps its own look and thumb,
   *   even inside another menu (Owen:  the editor's Run | Edit | Debug, in its top bar).
   */
  readonly context = new E.PartContext({
    domElement: this.domElement,
    noun: this.vocabulary.noun,
    barrier: (element) => this.isSegmented || E.PartContext.isBarrier(element)
  })

  /** `appearance` holds `word` (`segmented`, `link` ...):  it takes several at once. */
  hasLook(word: string): boolean {
    return String(this.appearance ?? "")
      .split(" ")
      .includes(word)
  }

  /** A segmented control (`appearance` holds `segmented`):  it moves `selected` itself, and draws a thumb. */
  get isSegmented(): boolean {
    return this.hasLook(SEGMENTED)
  }

  /** A segmented menu of toggles (`choose="many"`):  no thumb, each item pressed in while selected. */
  get choosesMany(): boolean {
    return this.isSegmented && this.choose === MANY
  }

  /** Its items run top to bottom (`direction="vertical"`):  `:state(vertical)`. */
  @E.cssState("vertical")
  get isVertical(): boolean {
    return this.direction === VERTICAL
  }

  /**
   * It's what a popup holds, a right click's menu, or a `<ui-submenu>`'s fly-out:  `:state(in-popup)`.
   * - The popup (or the fly-out's box) is its frame, so it draws none of its own (no border, fill, shadow or blur)
   *   and no line between items.
   */
  @E.cssState("in-popup")
  get isInPopup(): boolean {
    return this.isAFlyout || (this.isConnected && !!this.domElement.closest(POPUP_TAG))
  }

  /**
   * It's the menu a `<ui-submenu>` row opens beside itself:
   * `role="menu"`, its items `menuitem`s, one Tab stop and arrow keys between them, no frame of its own.
   * - Set by the row (`UISubmenu`):  on the menu it draws round its items, or on the one its `menu` names.
   *   Never an attribute:  a menu is a fly-out because a row shows it as one.
   */
  @E.state accessor isAFlyout = false

  /** The owning menu's component, when this is a sub-menu:  only menus own `menu` parts. */
  get parentMenu(): UIMenu | undefined {
    return this.context.ownerComponent<UIMenu>()
  }

  /** Top menu of a sub-menu tree. */
  get topMenu(): UIMenu {
    return this.parentMenu?.topMenu ?? this
  }

  /** A sub-menu's classes:  `[position] menu`, no `ui`;  `capsule` when it's one (`appearance`). */
  private get subMenuClasses(): string {
    return [this.position, this.hasLook("capsule") && "capsule", this.vocabulary.noun].filter(Boolean).join(" ")
  }

  ////////////////
  // ## Items
  ////////////////

  /** Item DOM elements that asked THIS (top) menu for their context:  the roving candidates. */
  private readonly itemsThatAsked = new WeakSet<Element>()

  /**
   * What this menu's items render as (only the top menu's is read), from its attributes.
   * - The same object while an equal one is computed (`isSameContext()`):  items don't re-render for it.
   */
  @E.derived({ equals: isSameContext })
  get ownItemContext(): UIT.ItemContext {
    const isInteractive = this.interactive || this.isAFlyout
    const isTabs = this.isTabs
    return {
      domElementRole: isInteractive || isTabs ? "none" : undefined,
      role: isTabs ? "tab" : isInteractive ? (this.ticks ? "menuitemcheckbox" : "menuitem") : undefined,
      // a form's segmented control (`name`) chooses with a click, as a toggle row does
      interactive: isInteractive || this.hasLook(LINK_LOOK) || this.pagination || this.choosesMany || this.isAFormValue,
      current: "page",
      pressed: (this.choosesMany || this.ticks) && !isInteractive,
      ticks: this.ticks,
      iconColumn: this.iconColumn,
      shrinkable: this.isShrinking,
      iconsOnly: this.isIconsOnly
    }
  }

  /** What a sub-menu's items render as:  the menu's context, but never fitted (only the row's own items are). */
  @E.derived({ equals: isSameContext })
  get nestedItemContext(): UIT.ItemContext {
    return { ...this.ownItemContext, shrinkable: false, iconsOnly: false }
  }

  /**
   * `ItemOwner`:  what `item` renders as -- the TOP menu's published context.  Tracked.
   * - SIDE EFFECT:  records the item for the roving set,
   *   and re-applies the roving tabindexes once the item has (re-)rendered its box.
   */
  itemContext(item: Element): UIT.ItemContext {
    // half-tracked on purpose:  the item follows the top menu's context, never which menu is on top;
    // `@E.untracked` would untrack the whole method
    // oxlint-disable-next-line spell-ui/no-untrack -- half-tracked on purpose (above)
    const top = untrack(() => this.topMenu)
    top.itemsThatAsked.add(item)
    top.queueRefresh()
    return item.parentElement === top.domElement ? top.ownItemContext : top.nestedItemContext
  }

  /**
   * A click inside the menu:  `ui-select` when it activated a link / button item
   * (Enter / Space on one click it too).
   * - Only the top menu dispatches;  a sub-menu's clicks bubble to it.
   */
  @E.on("click")
  protected onClick(event: MouseEvent) {
    if (this.parentMenu) return
    const item = UIMenu.activatedItem(event)
    if (!item || item.matches(UIT.DISABLED_STATE)) return
    // a fly-out's items are its own menu's to choose, and a click that opens a fly-out chooses nothing
    if (!this.itemsThatAsked.has(item) || UIMenu.componentOf(item)?.opensAMenuOn?.(event)) return
    const isChosen = this.send("ui-choosing", { value: UIMenu.valueOf(item), item, originalEvent: event })
    if (!isChosen || !this.isSegmented) return
    if (this.choosesMany) this.toggle(item as ChoosableItem)
    else {
      this.chooseOnly(item)
      if (this.isAFormValue) this.chooseValue(UIMenu.valueOf(item))
    }
  }

  ////////////////
  // ## As a form's control
  ////////////////

  /**
   * `:state(form-value)`:  a `segmented` menu choosing one, with a `name`:  `<ui-form>` reads its `value` and writes
   * it back, as a select's (`FormFields`), so a property editor draws its `buttons` kind with one (epic `debut` P31).
   */
  @E.cssState("form-value")
  get isAFormValue(): boolean {
    return this.isSegmented && !this.choosesMany && !!this.attributes.name
  }

  /** Now a form value:  a `<ui-form>` around it binds it (`ui-form-value`). */
  @E.onChange("isAFormValue", "isReady", { defer: true })
  protected onFormValueChanged(isAFormValue: boolean, isReady: boolean) {
    if (isAFormValue && isReady) E.afterSolidUpdate(() => this.send("ui-form-value", {}))
  }

  /**
   * What a native form submits:  the chosen item's `value` while it's a form value, else nothing.
   * - `null`:  the platform's "submit nothing".
   */
  @E.onChange("isAFormValue", "valueText")
  protected onSubmissionChanged(isAFormValue: boolean, value: string | undefined) {
    this.domElement.internals.setFormValue(isAFormValue && value != null ? value : null)
  }

  /** The value it started with:  a form's reset chooses it again. */
  private readonly startingValue = this.attributes.value ?? undefined

  /** DOM API `formResetCallback()`:  back to the value it started with. */
  override onFormReset() {
    if (this.isAFormValue && this.startingValue !== undefined) this.value = this.startingValue
  }

  /** A person chose the item of `value`:  its `value` follows, then `ui-changed` with `{ value }`. */
  private chooseValue(value: string) {
    this.value = value
    this.send("ui-changed", { value })
  }

  /** `value` set (by the page, or a form's binding):  select its item, once the items have asked for their context. */
  @E.onChange("valueText", "isReady")
  protected onValueChanged(value: string | undefined, isReady: boolean) {
    if (isReady && value != null && this.isSegmented && !this.choosesMany) E.afterSolidUpdate(() => this.showValue())
  }

  /** Select the item of `value`, if it has asked for its context yet. */
  @E.untracked
  private showValue() {
    const value = this.valueText
    if (value == null) return
    const item = this.ownedItems().find((each) => UIMenu.valueOf(each) === value)
    if (item && !item.selected) this.chooseOnly(item)
  }

  /** `value`'s text, raw. */
  get valueText(): string | undefined {
    return this.attributes.value ?? undefined
  }

  /** An item's `value`, else its text. */
  protected static valueOf(item: Element): string {
    return UIMenu.componentOf(item)?.value ?? item.textContent?.trim() ?? ""
  }

  /** An item DOM element's component, as the menu reads it. */
  private static componentOf(item: Element): ItemComponent | undefined {
    return (item as E.DOMElement).component as ItemComponent | undefined
  }

  /**
   * A segmented menu's choice:  `item` becomes the selected item, every other item of this menu tree drops it
   * (the `active` alias too).
   * - Only items that asked THIS menu for their context:  a nested component's items stay alone.
   */
  private chooseOnly(item: Element) {
    for (const element of this.ownedItems()) {
      if (element !== item) element.removeAttribute(UIT.ACTIVE)
      element.selected = element === item
    }
  }

  /**
   * A toggle menu's press (`choose="many"`):  `item` turns on, or off;  then `ui-changed` with the items on.
   * - One stays on:  turning off the only one on turns on the next that can be (shown, not disabled),
   *   to its right or below, round to the first (Owen:  "the stuck value is \"squirting over\" to the next one").
   */
  private toggle(item: ChoosableItem) {
    const items = this.ownedItems().filter((each) => !each.hidden && !each.matches(UIT.DISABLED_STATE))
    // the property, fresh right after a write (its `:state(selected)` follows a moment later)
    const isOn = (each: ChoosableItem) => !!each.selected
    if (!isOn(item)) item.selected = true
    else {
      if (!items.some((each) => each !== item && isOn(each))) {
        const index = items.indexOf(item)
        const next = [...items.slice(index + 1), ...items.slice(0, Math.max(0, index))][0]
        if (!next) return
        next.selected = true
      }
      item.removeAttribute(UIT.ACTIVE)
      item.selected = false
    }
    this.send("ui-changed", {
      values: this.ownedItems()
        .filter(isOn)
        .map((each) => UIMenu.valueOf(each))
    })
  }

  /**
   * Every element of its light DOM, in page order, a `<slot>` standing for what's assigned to it:
   * the menu a `<ui-submenu>` draws round its items holds only its `<slot>`.
   */
  @E.untracked
  private lightElements(): HTMLElement[] {
    const elements: HTMLElement[] = []
    const add = (parent: Element) => {
      for (const child of parent.children) {
        const isSlot = child.localName === "slot"
        const shown = isSlot ? (child as HTMLSlotElement).assignedElements({ flatten: true }) : [child]
        for (const element of shown) {
          elements.push(element as HTMLElement)
          add(element)
        }
      }
    }
    add(this.domElement)
    return elements
  }

  /** Item DOM elements that asked THIS menu for their context, in page order. */
  @E.untracked
  private ownedItems(): ChoosableItem[] {
    return (this.lightElements() as ChoosableItem[]).filter((each) => this.itemsThatAsked.has(each))
  }

  ////////////////
  // ## The sliding thumb
  ////////////////

  /** The top menu's box (its `nav`, or the menubar), while rendered:  a segmented menu's track. */
  protected box: HTMLElement | undefined

  /** A segmented menu's sliding thumb, while drawn. */
  private thumb: SegmentedThumb | undefined

  /** A top-level `segmented` menu, rendered:  it draws a sliding thumb. */
  get hasThumb(): boolean {
    return !this.parentMenu && this.isSegmented && !this.choosesMany && this.isReady
  }

  /** SIDE EFFECT:  the thumb, drawn on the menu's box while `hasThumb`;  its cleanup takes it down. */
  @E.onChange("hasThumb", "interactive")
  protected onThumbChanged(hasThumb: boolean) {
    const box = this.box
    if (!hasThumb || !box) return
    const thumb = new SegmentedThumb({
      track: box,
      chosenBox: () => this.chosenBox(),
      onPlaced: () => this.onThumbPlaced()
    })
    this.thumb = thumb
    const stop = thumb.start()
    return () => {
      stop()
      this.thumb = undefined
    }
  }

  /** The thumb just moved:  for a subclass whose box scrolls, as the thumb is in what it scrolls (`<ui-toolbar>`). */
  protected onThumbPlaced() {}

  /**
   * An item's `selected` (or `active`) changed, items came and went, showed or hid, or their words changed:
   * the thumb moves to the chosen one, and a `shrinkable` menu fits again.
   */
  @E.watches({
    attributes: true,
    subtree: true,
    childList: true,
    characterData: true,
    attributeFilter: [UIT.SELECTED, UIT.ACTIVE, "hidden"]
  })
  protected onChoiceChanged() {
    this.thumb?.update()
    this.titleFit?.update()
    this.readFolded()
    this.onItemsChanged()
  }

  /** Its items, or which of them is chosen or shown, may have changed:  for a subclass that follows them. */
  protected onItemsChanged() {}

  /** The chosen item's box (in its own shadow root), among the items this menu owns. */
  @E.untracked
  private chosenBox(): HTMLElement | undefined {
    for (const element of this.lightElements()) {
      if (!this.itemsThatAsked.has(element) || element.hidden || !element.matches(SELECTED_STATE)) continue
      return element.shadowRoot?.querySelector<HTMLElement>(ITEM_BOX) ?? undefined
    }
    return undefined
  }

  ////////////////
  // ## Fitting titles (`shrinkable`)
  ////////////////

  /** A segmented row scrolls before it's a dropdown:  a menu's never does (`UIToolbar`). */
  protected get scrollsFirst(): boolean {
    return false
  }

  /** A segmented row that scrolls first is never a dropdown, however narrow:  a menu's never is (`UIToolbar`). */
  protected get scrollsOnly(): boolean {
    return false
  }

  /** It fits its titles to its row:  `shrinkable`, a top-level menu whose items run sideways. */
  get isShrinking(): boolean {
    return this.shrinkable && !this.parentMenu && !this.isVertical
  }

  /** The stage `TitleFit` found:  `whole`, the widest a title may be (cut), `icons` or `overflow`. */
  @E.state accessor fitAnswer: FitAnswer = WHOLE

  /** The titles are gone, the icons only:  `:state(icons-only)`. */
  @E.cssState("icons-only")
  get isIconsOnly(): boolean {
    return this.isShrinking && this.fitAnswer === ICONS
  }

  /** Every item folded into the overflow button:  `:state(overflow)`. */
  @E.cssState("overflow")
  get isFolded(): boolean {
    return this.isShrinking && this.fitAnswer === OVERFLOW && !this.isSegmented
  }

  /** A `segmented` one shows as a dropdown, its overflow button showing the chosen item:  `:state(dropdown)`. */
  @E.cssState("dropdown")
  get isDropdown(): boolean {
    return this.isShrinking && this.fitAnswer === OVERFLOW && this.isSegmented
  }

  /** Shrinking, and drawn:  `TitleFit` runs. */
  get canFit(): boolean {
    return this.isShrinking && this.isReady
  }

  /** The fitting, while it runs. */
  private titleFit: TitleFit | undefined

  /** SIDE EFFECT:  fits the titles while `canFit`, on the box drawn now;  its cleanup shows them whole again. */
  @E.onChange("canFit", "interactive", "appearance")
  protected onFitChanged(canFit: boolean) {
    const box = this.box
    if (!canFit || !box) return
    const fit = new TitleFit({
      box,
      domElement: this.domElement,
      children: () => this.fitChildren(),
      isSegmented: () => this.isSegmented,
      scrollsFirst: () => this.scrollsFirst,
      scrollsOnly: () => this.scrollsOnly,
      holdBack: () => this.fitHoldBack,
      onAnswer: (answer) => this.onFitAnswer(answer)
    })
    this.titleFit = fit
    const stop = fit.start()
    return () => {
      stop()
      this.titleFit = undefined
      this.fitAnswer = WHOLE
    }
  }

  /**
   * Room a smaller stage frees that the whole look takes back:  none here (`TitleFit`'s `holdBack`);
   * a toolbar's list button (`<ui-toolbar>`).
   */
  protected get fitHoldBack(): number {
    return 0
  }

  /** Fit a `shrinkable` menu's titles again, soon:  a subclass changed which items show (`<ui-toolbar max-visible>`). */
  protected refitTitles() {
    this.titleFit?.update()
  }

  /** A new stage:  the thumb follows its choice's box, the overflow menu closes once it's gone. */
  private onFitAnswer(answer: FitAnswer) {
    this.fitAnswer = answer
    this.thumb?.update()
    this.readFolded()
    if (answer !== OVERFLOW) this.overflowMenu.close()
  }

  /**
   * What `TitleFit` fits:  the box's own items with words (each its box and title box), and everything else in
   * the row (another button, a sub-menu, an item with only an icon);  never a hidden one
   * (epic `editor` I188:  a project's 59 files, 57 put away, counted 58 gaps, and the 2 tabs left became a dropdown).
   */
  @E.untracked
  private fitChildren(): { rows: FitRow[]; others: Element[] } {
    const rows: FitRow[] = []
    const others: Element[] = []
    for (const element of this.rowElements()) {
      // a hidden item (a toolbar's `max-visible` puts the rest away) takes no room, and no gap
      if ((element as HTMLElement).hidden) continue
      const item = this.fittedItem(element)
      if (item) rows.push({ box: item.focusTarget!, title: item.titleBox! })
      else others.push(element)
    }
    return { rows, others }
  }

  /** The elements in the box's default slot:  its row. */
  @E.untracked
  protected rowElements(): Element[] {
    return this.box?.querySelector<HTMLSlotElement>(DEFAULT_SLOT)?.assignedElements() ?? []
  }

  /** `element`'s component, when it's an item this menu fits:  its own, drawn with a title box, not hidden. */
  private fittedItem(element: Element): ItemComponent | undefined {
    if ((element as HTMLElement).hidden) return undefined
    const item = this.itemOf(element)
    return item?.titleBox ? item : undefined
  }

  /** `element`'s component, when it's one of this menu's own items, drawn;  hidden or not. */
  protected itemOf(element: Element): ItemComponent | undefined {
    if (!this.itemsThatAsked.has(element)) return undefined
    const item = (element as E.DOMElement).component as ItemComponent | undefined
    return item?.kind === UIT.ITEM && item.focusTarget ? item : undefined
  }

  /** `element` is hidden only to keep the row short, so its overflow menu still lists it. */
  protected isPutAway(_element: Element): boolean {
    return false
  }

  ////////////////
  // ## The overflow button and its menu
  ////////////////

  /** It draws the overflow menu:  `shrinkable`;  a toolbar's `max-visible` too. */
  protected get hasOverflowMenu(): boolean {
    return this.isShrinking
  }

  /** The items the overflow menu holds, a row each, read from the page's items (`readFolded()`). */
  @E.state({ equals: isSameFolded }) accessor folded: readonly FoldedItem[] = []

  /** The chosen item, among them:  what a segmented one's dropdown shows. */
  get chosen(): FoldedItem | undefined {
    return this.folded.find((row) => row.isSelected)
  }

  /** Some item inside has a count:  a dot on the overflow button (epic `epic-engine` Q37). */
  get hasFoldedBadge(): boolean {
    return this.folded.some((row) => row.hasBadge)
  }

  /** Read the overflow menu's rows from the fitted items, now. */
  @E.untracked
  private readFolded() {
    if (!this.hasOverflowMenu) {
      this.folded = []
      return
    }
    const rows: FoldedItem[] = []
    for (const element of this.rowElements()) {
      if ((element as HTMLElement).hidden && !this.isPutAway(element)) continue
      const item = this.itemOf(element)
      // shrinkable:  an item with no words stays in the row, so it isn't a row here
      if (!item || (this.isShrinking && !item.titleBox)) continue
      const text = item.titleText ?? ""
      rows.push({
        element,
        text,
        icon: item.icon || undefined,
        letter: item.firstLetter,
        isSelected: !!item.isSelected,
        isDisabled: !!item.isDisabled,
        hasBadge: !!item.hasBadge
      })
    }
    this.folded = rows
  }

  /**
   * The overflow menu:  its own open state (the menu sends no open or close events), a popover hung from its button,
   * and its `UI.overlays` entry while open:  Escape or a click outside closes it, focus back on its button for Escape.
   */
  readonly overflowMenu = new E.PopoverPanel({
    component: this,
    restoreFocus: false,
    onDismiss: (reason) => this.closeOverflow(reason === "escape")
  })

  /** The overflow menu is open. */
  get isOverflowOpen(): boolean {
    return this.overflowMenu.isOpen
  }

  /** The overflow button, while drawn. */
  private overflowButton: HTMLButtonElement | undefined

  /** What the overflow menu hangs from, and hands focus back to. */
  protected get overflowOpener(): HTMLButtonElement | undefined {
    return this.overflowButton
  }

  /** The overflow menu's box, while drawn. */
  private overflowPanel: HTMLElement | undefined

  /** The overflow menu's `id`:  its button's `aria-controls`. */
  @E.lazy
  get overflowMenuId(): string {
    return UI.ids.next(this.vocabulary.tag)
  }

  /** The overflow button's name and tooltip, and its menu's:  "More". */
  get moreText(): string {
    return this.translationForKey("more")
  }

  /** The `…` on the overflow button. */
  readonly moreGlyph = new E.IconGlyph({ owner: this, name: () => (this.isShrinking ? MORE_ICON : undefined) })

  /** A segmented one's dropdown:  its caret, and the chosen item's icon. */
  readonly caretGlyph = new E.IconGlyph({
    owner: this,
    name: () => (this.isShrinking && this.isSegmented ? CARET_ICON : undefined)
  })
  readonly chosenGlyph = new E.IconGlyph({
    owner: this,
    name: () => (this.isShrinking && this.isSegmented ? this.chosen?.icon : undefined)
  })

  /**
   * SIDE EFFECT:  the overflow menu shows in the top layer while open, with its `UI.overlays` entry
   * (`PopoverPanel.follow()`), its chosen row (else its first) focused;  the cleanup hides it.
   */
  @E.onChange("isOverflowOpen", "isConnected")
  protected onOverflowOpenChanged(isOpen: boolean, isConnected: boolean) {
    const hide = this.overflowMenu.follow(this.overflowPanel, isOpen && isConnected)
    if (hide)
      E.afterSolidUpdate(() => {
        this.fitColumns()
        this.focusRow(
          Math.max(
            0,
            this.folded.findIndex((row) => row.isSelected)
          )
        )
      })
    return hide
  }

  /**
   * Lay the overflow menu's rows out in columns when they're too many for the window's height:
   * top to bottom, then across, as few columns as fit, the columns as even as can be (`data-columns`, `UIMenu.css`).
   * - The room is the window's, above or below its button, whichever is more, as the menu can open either way.
   * - Few enough to fit:  one column, as ever.
   */
  private fitColumns() {
    const panel = this.overflowPanel
    if (!panel) return
    delete panel.dataset.columns
    panel.style.removeProperty(ROWS_PER_COLUMN)
    const rows = panel.querySelectorAll<HTMLElement>(ROWS)
    const opener = this.overflowOpener?.getBoundingClientRect()
    const room =
      (opener ? Math.max(window.innerHeight - opener.bottom, opener.top) : window.innerHeight) - OVERFLOW_MENU_ROOM
    const perColumn = () => Math.max(1, Math.floor(room / (rows[0]?.getBoundingClientRect().height || room)))
    if (rows.length <= perColumn()) return
    // in columns its rows are tighter (`UIMenu.css`):  measured again in that look
    panel.dataset.columns = ""
    const columns = Math.ceil(rows.length / perColumn())
    panel.dataset.columns = String(columns)
    panel.style.setProperty(ROWS_PER_COLUMN, String(Math.ceil(rows.length / columns)))
  }

  /** Open the overflow menu, its rows read fresh. */
  @E.untracked
  openOverflow() {
    this.readFolded()
    this.overflowMenu.open()
  }

  /** Close the overflow menu;  `refocus`:  focus goes back to its button (Escape, Tab, a pick). */
  @E.untracked
  closeOverflow(refocus = false) {
    this.overflowMenu.close()
    if (refocus) this.overflowOpener?.focus()
  }

  /** Focus row `index` of the overflow menu, as it opens. */
  private focusRow(index: number) {
    this.overflowPanel?.querySelectorAll<HTMLElement>(ROWS)[index]?.focus()
  }

  /** The overflow button's keys:  ↓ opens it, as Enter and Space do (a click). */
  @E.untracked
  protected readonly onOverflowButtonKey = (event: KeyboardEvent) => {
    if (event.key !== UIT.Key.arrowDown) return
    event.preventDefault()
    this.openOverflow()
  }

  /**
   * The overflow menu's keys:  ↑ ↓ Home End move, wrapping, past disabled rows (`UI.focus.arrowKey()`);
   * Escape closes it, focus back on its button;  Tab closes it.
   */
  @E.untracked
  private readonly onOverflowMenuKey = (event: KeyboardEvent) => {
    const container = event.currentTarget as HTMLElement
    if (UI.focus.arrowKey(event, { container, items: ROWS, orientation: "vertical", tabindex: "left alone" })) return
    if (event.key === UIT.Key.escape) {
      event.preventDefault()
      this.closeOverflow(true)
    } else if (event.key === UIT.Key.tab) this.closeOverflow(true)
  }

  /** A row was picked:  the menu closes, focus goes back to its button, and the real item is clicked. */
  @E.untracked
  private pickFolded(row: FoldedItem) {
    if (row.isDisabled) return
    this.closeOverflow(true)
    const item = (row.element as E.DOMElement).component as ItemComponent | undefined
    item?.focusTarget?.click()
  }

  /** The overflow button, first in the box:  it shows only once the items fold into it (`UIMenu.css`). */
  private overflowButtonBox(): JSX.Element {
    return (
      <Show when={this.isShrinking && !isServer}>
        <button
          ref={(element: HTMLButtonElement) => (this.overflowButton = element)}
          type="button"
          class={OVERFLOW_ITEM_CLASS}
          part={this.partForName("overflow")}
          style={this.overflowMenu.anchorStyle}
          role={this.interactive ? "menuitem" : undefined}
          aria-haspopup="menu"
          aria-expanded={this.overflowMenu.ariaExpanded}
          aria-controls={this.overflowMenuId}
          aria-label={this.isSegmented ? undefined : this.moreText}
          title={this.isSegmented ? this.chosen?.text : this.moreText}
          onClick={() => (this.isOverflowOpen ? this.closeOverflow() : this.openOverflow())}
          onKeyDown={this.onOverflowButtonKey}
        >
          <Show when={this.isSegmented} fallback={this.moreFace()}>
            {this.dropdownFace()}
          </Show>
        </button>
      </Show>
    )
  }

  /** The overflow button's `…` (or the `overflow` slot's own), and a dot while an item inside has a count. */
  private moreFace(): JSX.Element {
    return (
      <>
        <span class={UIT.ICON}>
          <slot name={this.slotForName("overflow")}>{this.moreGlyph.svg}</slot>
        </span>
        <Show when={this.hasFoldedBadge}>
          <span class={DOT} aria-hidden="true" />
        </Show>
      </>
    )
  }

  /** A segmented one's dropdown:  the chosen item's icon and title, and a caret. */
  private dropdownFace(): JSX.Element {
    return (
      <>
        <Show when={this.chosenGlyph.svg}>
          <span class={UIT.ICON}>{this.chosenGlyph.svg}</span>
        </Show>
        <span class={TITLE}>{this.chosen?.text}</span>
        <span class={CARET}>{this.caretGlyph.svg}</span>
      </>
    )
  }

  /** The overflow menu:  a popover in the top layer, hanging from its button, a row per folded item. */
  private overflowMenuBox(): JSX.Element {
    return (
      <Show when={this.hasOverflowMenu && !isServer}>
        <div
          ref={(element: HTMLElement) => (this.overflowPanel = element)}
          id={this.overflowMenuId}
          class={OVERFLOW_MENU_CLASS}
          part={this.partForName("overflow-menu")}
          role="menu"
          popover="manual"
          style={this.overflowMenu.panelStyle}
          aria-label={this.moreText}
          onKeyDown={this.onOverflowMenuKey}
        >
          {/* by its item:  a read of the rows makes new objects, and one row's change keeps the others' buttons */}
          <For each={this.folded} keyed={(row) => row.element}>
            {(row) => this.foldedRow(row)}
          </For>
        </div>
      </Show>
    )
  }

  /**
   * One row of the overflow menu:  a tick's gutter, the item's icon (its `icon`, a copy of what's in its `icon` slot, else its first
   * letter), its title and a copy of its counts;  the chosen one a `menuitemradio`, ticked.
   * - The tick first, as every ticked menu's (`<ui-menu ticks>`;  epic `editor` I243):
   *   every row keeps its gutter, so the icons line up.
   */
  private foldedRow(row: () => FoldedItem): JSX.Element {
    const copies = (name: "icon" | "badge") => {
      const item = (row().element as E.DOMElement).component as ItemComponent | undefined
      return (item?.slotted?.(name) ?? []).map((element) => {
        const copy = element.cloneNode(true) as Element
        copy.removeAttribute("slot")
        return copy
      })
    }
    const glyph = new E.IconGlyph({ owner: this, name: () => row().icon })
    const icon = () => {
      if (row().icon) return glyph.svg
      const copied = copies("icon")
      return copied.length ? copied : <span class={LETTER}>{row().letter}</span>
    }
    const badges = () => {
      const copied = copies("badge")
      return copied.length ? <span class={BADGE}>{copied}</span> : undefined
    }
    return (
      <button
        type="button"
        class={[ROW, { [SELECTED_CLASS]: row().isSelected, [DISABLED_CLASS]: row().isDisabled }]}
        role={row().isSelected ? "menuitemradio" : "menuitem"}
        aria-checked={row().isSelected ? "true" : undefined}
        aria-disabled={row().isDisabled ? "true" : undefined}
        tabindex="-1"
        onClick={() => this.pickFolded(row())}
      >
        <span class={TICK} aria-hidden="true">
          <svg viewBox="0 0 16 16">
            <path d={UIT.TICK_PATH} />
          </svg>
        </span>
        <span class={UIT.ICON} aria-hidden="true">
          {icon()}
        </span>
        <span class={TITLE}>{row().text}</span>
        {badges()}
      </button>
    )
  }

  ////////////////
  // ## The menubar
  ////////////////

  /** Top-level and `interactive`?  `:state(interactive)`;  not `isMenubar`, which also waits for `isReady`. */
  @E.cssState("interactive")
  get isInteractiveMenubar(): boolean {
    return !this.parentMenu && this.interactive
  }

  /** Top-level `tabs`:  a `role=tablist` of `role=tab`s, one Tab stop, arrow keys between them;  not while `interactive`. */
  get isTabs(): boolean {
    return !this.parentMenu && !!this.tabs && !this.interactive
  }

  /** Keys move between its items:  a live menubar, tabs or fly-out, once rendered. */
  get isRoving(): boolean {
    return this.isMenubar || ((this.isTabs || this.isFlyoutMenu) && this.isReady)
  }

  /** A top-level fly-out:  a sub-menu nested in one is still its parent's. */
  private get isFlyoutMenu(): boolean {
    return this.isAFlyout && !this.parentMenu
  }

  /** The menubar is live:  top-level, `interactive`, rendered. */
  get isMenubar(): boolean {
    return !this.parentMenu && this.interactive && this.isReady
  }

  /** The menubar's arrow-key axis:  `vertical` menus (and fly-outs) go up and down. */
  private get orientation(): E.RovingOrientation {
    return this.isVertical || this.isFlyoutMenu ? "vertical" : "horizontal"
  }

  /**
   * Focus its first item that can be chosen (shown, not disabled), as a fly-out opens by keyboard;
   * true when one took focus.
   */
  @E.untracked
  focusFirstItem(): boolean {
    const box = this.menuItems().find((each) => !(each.getRootNode() as ShadowRoot).host?.matches(UIT.DISABLED_STATE))
    box?.focus()
    return !!box && box.matches(":focus")
  }

  /**
   * Focus its chosen item (`selected`), shown and not disabled, as a fly-out opens by keyboard;
   * true when one took focus, false when none is chosen.
   */
  @E.untracked
  focusChosenItem(): boolean {
    const box = this.menuItems().find((each) => {
      const host = (each.getRootNode() as ShadowRoot).host
      return host?.matches(SELECTED_STATE) && !host.matches(UIT.DISABLED_STATE)
    })
    box?.focus()
    return !!box && box.matches(":focus")
  }

  /** Live roving tabindex while `interactive`. */
  private rovingTabindex: E.RovingTabindex | undefined

  /** The menubar root, while rendered. */
  private bar: HTMLElement | undefined

  /** SIDE EFFECT:  a roving tabindex over the item DOM elements while this is a menubar;  returns its stop. */
  @E.onChange("isRoving", "orientation")
  protected onMenubarChanged(isRoving: boolean, orientation: E.RovingOrientation) {
    if (!isRoving) return
    E.afterSolidUpdate(() => this.startRoving(orientation))
    return () => this.stopRoving()
  }

  /** Start the roving tabindex on the menubar root, the selected item (or the first) as the tab stop. */
  private startRoving(orientation: E.RovingOrientation) {
    this.stopRoving()
    const bar = this.bar
    if (!bar || !this.domElement.isConnected) return
    const boxes = this.menuItems()
    const selected = boxes.findIndex((box) => (box.getRootNode() as ShadowRoot).host?.matches(SELECTED_STATE))
    this.rovingTabindex = UI.focus.roving({
      container: bar,
      items: () => this.menuItems(),
      orientation,
      activeIndex: Math.max(0, selected)
    })
  }

  /** Stop roving;  the item boxes lose the `tabindex`es it set. */
  private stopRoving() {
    if (!this.rovingTabindex) return
    this.rovingTabindex.detach()
    this.rovingTabindex = undefined
    for (const box of this.menuItems()) box.removeAttribute("tabindex")
  }

  /**
   * Re-apply the roving `tabindex`es once after Solid's update, however often asked,
   * after the item set may have changed (restarting before any focus);  a `shrinkable` menu fits again.
   */
  private readonly rovingRefresh = new E.Queued({ when: E.afterSolidUpdate, run: () => this.refreshRoving() })

  /** Queue `refreshRoving()`. */
  private queueRefresh() {
    this.rovingRefresh.ask()
  }

  /** The item set may have changed:  fit a `shrinkable` menu again, and re-apply the roving `tabindex`es. */
  private refreshRoving() {
    this.titleFit?.update()
    // items that asked since `value` was set:  select its item now
    if (this.isAFormValue) this.showValue()
    if (!this.rovingTabindex) return
    if (this.domElement.matches(":focus-within")) this.rovingTabindex.refresh()
    else this.startRoving(this.orientation)
  }

  /**
   * The roving set, in document order:  the item BOXES (`UIItem.focusTarget`) of items owned by this menu tree,
   * `type="item"`, not hidden.  Untracked:  called from handlers and effect cleanups.
   */
  @E.untracked
  private menuItems(): HTMLElement[] {
    const boxes: HTMLElement[] = []
    for (const element of this.lightElements()) {
      if (!this.itemsThatAsked.has(element) || element.hidden) continue
      const item = (element as E.DOMElement).component as ItemComponent | undefined
      const box = item?.focusTarget
      if (box && item.kind === UIT.ITEM) boxes.push(box)
    }
    return boxes
  }

  ////////////////
  // ## Rendering
  ////////////////

  /**
   * The root for this shape:  sub-menu, menubar or landmark;  the DOM element's `aria-label` names the last two.
   * - `shrinkable`:  the overflow button first in the box, and its menu after it (outside a menubar, whose children
   *   must all be its items).
   */
  render(): JSX.Element {
    return (
      <>
        {this.menuBox()}
        {this.overflowMenuBox()}
      </>
    )
  }

  /**
   * What the page checker's alignment scan reads (`Alignment`, `data-align`):  a `labeled` menu's items are left alone.
   * - Its items line up by their boxes and their words;  each icon's own shape sets how tall it's drawn
   *   (a video camera is taller than a gamepad), so their drawn middles differ by a pixel or two, as meant (I458).
   */
  private get alignmentNote(): string | undefined {
    return this.labeled ? LABELED_ALIGNMENT : undefined
  }

  /** The name of its landmark or menubar:  its `aria-label`, else its `label`. */
  protected get landmarkLabel(): string | undefined {
    return this.attributes["aria-label"] ?? this.sharedLabel ?? undefined
  }

  /** The menu's box, for its shape. */
  private menuBox(): JSX.Element {
    return (
      <Switch>
        <Match when={this.parentMenu}>
          <div class={this.subMenuClasses} part={this.partForName("menu")}>
            <slot />
          </div>
        </Match>
        <Match when={this.isAFlyout}>
          <div
            ref={(element: HTMLElement) => {
              this.bar = element
              this.box = element
            }}
            class={this.rootClass}
            part={this.partForName("menu")}
            role="menu"
            aria-orientation="vertical"
            aria-label={this.landmarkLabel}
          >
            <slot />
          </div>
        </Match>
        <Match when={this.interactive}>
          <div
            ref={(element: HTMLElement) => {
              this.bar = element
              this.box = element
            }}
            class={this.rootClass}
            part={this.partForName("menu")}
            role="menubar"
            aria-orientation={this.isVertical ? "vertical" : undefined}
            aria-label={this.landmarkLabel}
            data-align={this.alignmentNote}
          >
            {this.overflowButtonBox()}
            {this.boxContent()}
          </div>
        </Match>
        <Match when={true}>
          <nav
            ref={(element: HTMLElement) => {
              this.bar = element
              this.box = element
            }}
            class={this.rootClass}
            part={this.partForName("menu")}
            role={this.isTabs ? "tablist" : undefined}
            aria-label={this.landmarkLabel}
            data-align={this.alignmentNote}
          >
            {this.overflowButtonBox()}
            {this.boxContent()}
          </nav>
        </Match>
      </Switch>
    )
  }

  /**
   * What a top-level menu's box holds after its overflow button:  its items, through one `<slot>`.
   * - `<ui-app-menu>`'s is its three sections instead (`UIAppMenu`), each a box of its own around a slot.
   */
  protected boxContent(): JSX.Element {
    return <slot />
  }

  ////////////////
  // ## Statics
  ////////////////

  /**
   * The item DOM element whose link / button root the event went through, if any.
   * - STATIC:  needs no instance, only the event's path.
   * - `instanceof` is safe here:  a click handler, which the static render (`spell/ui/static`) never runs.
   */
  private static activatedItem(event: Event): Element | undefined {
    for (const target of event.composedPath()) {
      if (!(target instanceof HTMLElement)) continue
      if ((target.localName === "a" || target.localName === "button") && target.part.contains(UIT.ITEM)) {
        const root = target.getRootNode()
        return root instanceof ShadowRoot ? root.host : undefined
      }
    }
    return undefined
  }
}
/** The vocabulary's attribute getters, typed (see "Attributes" in `UIComponent`). */
export interface UIMenu extends E.AttributeValues<typeof menuVocabulary> {}

////////////////
// ## Constants
////////////////

/** The tag whose box a menu inside it takes as its frame:  `isInPopup`. */
const POPUP_TAG = "ui-popup"

/** Selector of a selected item DOM element:  the menubar's first tab stop. */
const SELECTED_STATE = ":state(selected)"

/** Selector of an item's box in its shadow root:  what a segmented menu's thumb covers. */
const ITEM_BOX = `.${UIT.ITEM}`

/** The `appearance` of a single-choice menu:  it moves `selected` itself. */
const SEGMENTED: UIT.MenuAppearance = "segmented"
/** `choose` of a menu of toggles. */
const MANY = "many"

/** The `appearance` word that makes every item interactive, with the link hover. */
const LINK_LOOK = "link"

/** The `direction` of a menu whose items run top to bottom. */
const VERTICAL = "vertical"

/** `TitleFit`'s stages the menu tells apart. */
const WHOLE = "whole"
const ICONS = "icons"
const OVERFLOW = "overflow"

/** The box's default slot:  its row. */
const DEFAULT_SLOT = ":scope > slot:not([name])"

/** `data-align` of a `labeled` menu's box:  why its items' drawn middles may differ (`alignmentNote`). */
const LABELED_ALIGNMENT = "free: labeled items line up by their words;  each icon's shape sets its height"
/** Icons of the overflow button:  `…`, and a segmented one's dropdown caret. */
const MORE_ICON = "ellipsis horizontal"
const CARET_ICON = "caret down"

/** Class words of the overflow button (drawn as an item), its menu and their pieces (`UIMenu.css`, "Shrinkable"). */
const OVERFLOW_ITEM_CLASS = `${UIT.ITEM} overflow`
const OVERFLOW_MENU_CLASS = "overflow-menu"
const ROW = "row"
const TITLE = "title"
const BADGE = "badge"
const LETTER = "letter"
const CARET = "caret"
const DOT = "dot"
const SELECTED_CLASS = "selected"
const TICK = "tick"
const DISABLED_CLASS = "disabled"

/** Selector of the overflow menu's rows, in its box. */
const ROWS = `:scope > .${ROW}`
/** The overflow menu's rows in each column, while it has columns (`fitColumns()`). */
const ROWS_PER_COLUMN = "--_ui-menu-overflow-rows"
/** Room the overflow menu keeps round its rows, top and bottom:  its margin, padding and border, and some to spare. */
const OVERFLOW_MENU_ROOM = 24

////////////////
// ## Item types
////////////////

/** What the menu reads from an item's component (`UIItem`, not imported:  another family). */
export type ItemComponent = {
  /** `kind` (its vocabulary getter):  `item`, `header` or `divider`;  only `item`s join the roving set */
  readonly kind?: string
  /** `value` (its vocabulary getter):  what `ui-select` reports for the item (default its text) */
  readonly value?: string
  /** the item's box that takes focus (its link or button), once rendered */
  focusTarget?: HTMLElement
  /** its title box, in a `shrinkable` menu */
  readonly titleBox?: HTMLElement
  /** its title, as a person reads it */
  readonly titleText?: string
  /** its `icon` attribute */
  readonly icon?: string
  /** selected (or `active`) */
  readonly isSelected?: boolean
  /** disabled */
  readonly isDisabled?: boolean
  /** something in its `badge` slot */
  readonly hasBadge?: boolean
  /** its title's first letter:  what stands for it with no icon */
  readonly firstLetter?: string
  /** its light-DOM children in slot `name` */
  slotted?(name: "icon" | "badge"): Element[]
  /**
   * `event`, a click on it, opens a menu of its own (`<ui-submenu>`), so it chooses nothing:
   * anywhere on its row, or only its chevron end (`<ui-submenu split>`)
   */
  opensAMenuOn?(event: Event): boolean
}

/** One row of a `shrinkable` menu's overflow menu:  a fitted item, as read when it was (`readFolded()`). */
type FoldedItem = {
  /** the item's DOM element:  what a pick clicks */
  readonly element: Element
  /** its title */
  readonly text: string
  /** its `icon` attribute */
  readonly icon: string | undefined
  /** its title's first letter:  its icon when it has none */
  readonly letter: string | undefined
  /** selected:  ticked */
  readonly isSelected: boolean
  /** disabled:  can't be picked */
  readonly isDisabled: boolean
  /** has a count */
  readonly hasBadge: boolean
}

/** What the menu writes on an item's DOM element it chooses (`UIItem`'s reflected `selected`). */
type ChoosableItem = HTMLElement & {
  /** the item's `selected` property */
  selected?: boolean
}
