import { For, Show } from "solid-js"
import { isServer, type JSX } from "@solidjs/web"

import { drawAllIn, drawMoreIn } from "spell/element/drawnWindow"

import { E, UI, UIT } from "spell/ui/core"
import { F } from "spell/ui/forms"
import { dropdownVocabulary } from "./UIDropdown.en"
import { DropdownFallback } from "./UIDropdown.fallback"
import { SlottedItems, type MenuGroup } from "./SlottedItems"

import buttonCSS from "spell/ui/components/ui-button/UIButton.css?inline"
import dropdownCSS from "./UIDropdown.css?inline"

/****************
 * ### `UIDropdown`
 * The component behind `<ui-dropdown>`:  a combobox and its listbox, to choose one value or several.
 *
 * - Its shadow DOM:  a `<button>` combobox (with `search`, an `<input>`),
 *   and an anchor-positioned popover menu.
 *
 * - Its options (`MenuOptions`):
 *   the slotted `<ui-item>`s (`SlottedItems`), then the `options` property, then additions.
 *   `@derived` members work out the visible list on each key
 *   (leaving out chosen ones, filtering, adding the addition).
 *
 * - `value` and `open` are controlled (`@controlled`):  the events go first, and a handler may cancel or override.
 * - Invoker commands (`<button commandfor="id" command="--toggle">`, `ToggleCommands`) open and close the menu,
 *   as a person's action;  a disabled or read-only dropdown ignores them.
 * - The menu's rows render only while it's open (`<For>`, keyed by option);
 *   `aria-activedescendant` points at the highlighted row.
 * - `<ui-item-group>`s (`SlottedItems.groups`):  each a named group of rows (`role="group"`) under its heading,
 *   a column with `columns`;  a group with no row left (a search) is left out, heading too.
 *   - Up and Down still step through every row in order;  Left and Right (not in `search`) go to the same row of the
 *     column beside, else its last.
 * - The `footer` slot:  under the rows, across the menu.  Tab moves into it;  a click there closes the menu,
 *   choosing nothing.
 * - Escape and outside clicks come from `UI.overlays`.
 * - A form control:  `multiple` submits one `FormData` entry per value;  `required` => `valueMissing`.
 *   Named by `label`, else by the DOM element's `<label for>` / `aria-label` (`ControlLabels`).
 * - An option's `flag` draws through `UIT.Flags`, the rule `<ui-flag>` draws with.
 *   Fomantic's country names (`france`) are `<ui-flag>`'s alone, so a flag that isn't a code shows as its text.
 *
 * - In a static server render (`spell/ui/static`):
 *   - the menu is closed, with its rows rendered (their text is in the page), in their groups, and its footer
 *   - the `<ui-item>`s are dropped
 *   - the value goes in hidden inputs, so a static form submits it
 *   - choosing needs script
 ****************/
export class UIDropdown extends F.FormComponent<typeof dropdownVocabulary> {
  /**
   * Rows PageUp / PageDown move.
   * - `@proto`:  a subclass or an instance may set its own.
   */
  declare pageSize: number

  /**
   * How long type-ahead keeps what was typed, in ms:  a key after a longer pause starts a new search.
   * - `@proto`:  a subclass or an instance may set its own (a test, a shorter one).
   */
  declare typeAheadDelay: number

  @E.proto static vocabulary = dropdownVocabulary
  @E.protoMerged static elementSetup = {
    styleSheets: { button: buttonCSS, dropdown: dropdownCSS },
    cssStates: ["fluid"],
    Fallback: DropdownFallback,
    // `loading`:  a spinner in place of its dropdown icon
    loading: "its own"
  } satisfies Partial<E.ElementSetup>

  /** Default:  10 rows. */
  @E.proto static pageSize = 10

  /** Default:  500 ms. */
  @E.proto static typeAheadDelay = 500

  ////////////////
  // ## Options
  ////////////////

  /** Options from slotted `<ui-item>`s. */
  readonly items = new SlottedItems(this.domElement)

  /** Which slots have light-DOM children (`icon`, `trigger`, `header`, `footer`). */
  readonly slots = new E.SlotContent(this.domElement)

  /** Values added with `allow-additions`, as options. */
  @E.state accessor addedOptions: readonly E.MenuOption[] = []

  /** `options` property, validated to an array. */
  get propertyOptions(): UIT.DropdownOptions {
    const options = this.options
    return Array.isArray(options) ? (options as UIT.DropdownOptions) : []
  }

  /** Every option:  slotted, then `options`, then additions;  the same list while equal. */
  @E.derived({ equals: E.isSameList })
  get allOptions(): readonly E.MenuOption[] {
    return [...this.items.entries.filter(UIDropdown.isOption), ...this.propertyOptions, ...this.addedOptions]
  }

  /** Option by value, for texts of chosen values. */
  @E.derived
  get optionsByValue(): ReadonlyMap<string, E.MenuOption> {
    return new Map(this.allOptions.map((option) => [option.value, option]))
  }

  /** Search-key cache shared by every `MenuOptions` this element derives. */
  private readonly keys = new WeakMap() as NonNullable<F.MenuOptionsProps["keys"]>

  ////////////////
  // ## Value
  ////////////////

  /** `value`:  set by the page, or chosen;  starts from the `selected` items (so it's below `items`). */
  @E.controlled("value")
  accessor value = this.items.selectedValue(!!this.multiple)

  /** The page's value to restore on a form reset (`undefined`:  back to the `selected` items). */
  private readonly initialValue = this.isControlledByPage("value") ? this.value : undefined

  /** Chosen values, always as an array;  the same list while equal. */
  @E.derived({ equals: E.isSameList })
  get chosenValues(): readonly string[] {
    return SlottedItems.valuesIn(this.value, !!this.multiple)
  }

  /** Chosen values as a set, for row state. */
  @E.derived
  get chosenValueSet(): ReadonlySet<string> {
    return new Set(this.chosenValues)
  }

  /** Text of `value`:  its option's, else `text` (single), else the value itself. */
  private textFor(value: string): string {
    return this.optionsByValue.get(value)?.text ?? (this.multiple ? undefined : this.label) ?? value
  }

  /** Room for another value (`max-selections`)? */
  private get hasRoomForMore(): boolean {
    const max = this.maxSelections
    return !this.multiple || max === undefined || this.chosenValues.length < max
  }

  /** Choose `option` (or add the addition), as the person did with `originalEvent`. */
  @E.untracked
  select(option: E.MenuOption, originalEvent?: Event) {
    if (option.disabled || this.readonly) return
    const values = this.chosenValues
    const isAddition = "addition" in option
    if (this.multiple) {
      if (!this.hasRoomForMore) return
      const next = [...values, option.value]
      this.commit(next, originalEvent, () => this.send("ui-added", { value: option.value, originalEvent }))
      this.query = ""
      this.highlighted.index = 0
    } else {
      this.commit([option.value], originalEvent, () => {
        if (isAddition) this.send("ui-added", { value: option.value, originalEvent })
      })
      this.requestOpen(false, originalEvent)
    }
    if (isAddition) this.addedOptions = [...this.addedOptions, { value: option.value, text: option.text }]
  }

  /** Remove one chosen value (multiple). */
  @E.untracked
  remove(value: string, originalEvent?: Event) {
    if (this.readonly || this.isDisabled) return
    const next = this.chosenValues.filter((item) => item !== value)
    this.commit(next, originalEvent, () => this.send("ui-removed", { value, originalEvent }))
  }

  /**
   * Change the value to `next` through `requestChange()`:  `announce()` (ui-added / ui-removed) and `ui-changed` first.
   * - Returns true when applied.
   */
  private commit(next: readonly string[], originalEvent: Event | undefined, announce?: () => void): boolean {
    const value = this.multiple ? [...next] : (next[0] ?? "")
    return this.requestChange("value", value, () => {
      announce?.()
      this.send("ui-changed", { value, originalEvent })
      return true
    })
  }

  ////////////////
  // ## The form
  ////////////////

  get formValue(): E.FieldValue {
    const values = this.chosenValues
    return this.multiple ? values : (values[0] ?? null)
  }

  /** Back to the starting value;  clears the query. */
  onFormReset() {
    this.value = this.initialValue
    this.query = ""
  }

  protected get validationLabel(): string | undefined {
    return this.accessibleName
  }

  protected get validationAnchor(): HTMLElement | undefined {
    return this.combobox
  }

  ////////////////
  // ## Search
  ////////////////

  /** Search query. */
  @E.state accessor query = ""

  /** The effective query:  only with `search`. */
  get effectiveQuery(): string {
    return this.search ? this.query : ""
  }

  /** Type-ahead buffer:  what was typed since the last pause. */
  private typedSoFar = ""

  /** Clears `typedSoFar` after `typeAheadDelay`. */
  private typeAheadTimer?: E.CancelablePromise<unknown>

  /** Type-ahead:  extend the buffer, highlight the next match (opening first if needed). */
  @E.untracked
  private typeAhead(key: string, event: KeyboardEvent) {
    this.typeAheadTimer?.cancel()
    this.typedSoFar += key
    drawAllIn(this.domElement)
    this.typeAheadTimer = E.after(this.typeAheadDelay / 1000, () => (this.typedSoFar = ""))
    if (!this.isOpen) this.requestOpen(true, event)
    const options = this.visibleOptions
    const index = options.selectionForKey(this.typedSoFar, this.highlighted.index)
    if (index >= 0) this.highlighted.index = index
  }

  ////////////////
  // ## The menu rows
  ////////////////

  /** Options offered now:  minus chosen (multiple), filtered, plus the addition. */
  @E.derived
  get visibleOptions(): F.MenuOptions {
    const query = this.effectiveQuery
    return new F.MenuOptions({ options: this.allOptions, keys: this.keys })
      .excludeSelected(this.multiple ? this.chosenValues : [])
      .filter(query, { minCharacters: this.minCharacters ?? 0 })
      .withAdditions(query, { allowAdditions: this.allowAdditions && this.hasRoomForMore })
  }

  /** The options `visibleOptions` offers now, as a set:  which of a group's rows show. */
  @E.derived
  get shownOptions(): ReadonlySet<E.MenuOption> {
    return new Set<E.MenuOption>(this.visibleOptions.options)
  }

  /** A group's rows now:  its separators unless searching, and its options offered now. */
  private rowsOf(group: MenuGroup): readonly E.MenuEntry[] {
    const shown = this.shownOptions
    const isSearching = !!this.effectiveQuery
    return group.entries.filter((entry) => ("type" in entry ? !isSearching : shown.has(entry)))
  }

  /** Options offered now that no slotted item gives (`options`, the addition):  drawn around a menu's groups. */
  @E.derived({ equals: E.isSameList })
  get ungroupedRows(): readonly (E.MenuOption | E.MenuAddition)[] {
    const slotted = new Set<E.MenuEntry>(this.items.entries)
    return this.visibleOptions.options.filter((option) => !slotted.has(option))
  }

  /** The addition of a menu with groups, above them, as it's first to Down. */
  @E.derived({ equals: E.isSameList })
  get rowsAboveGroups(): readonly E.MenuAddition[] {
    return this.ungroupedRows.filter((row): row is E.MenuAddition => "addition" in row)
  }

  /** The `options` property's options of a menu with groups, below them, as they're last to Down. */
  @E.derived({ equals: E.isSameList })
  get rowsBelowGroups(): readonly E.MenuOption[] {
    return this.ungroupedRows.filter((row) => !("addition" in row))
  }

  /** The columns of a `columns` dropdown with groups:  each group's options offered now, groups with none left out. */
  @E.derived
  get columnOptions(): readonly (readonly E.MenuOption[])[] {
    if (!this.columns) return []
    const shown = this.shownOptions
    return this.items.groups
      .map((group) => group.entries.filter((entry): entry is E.MenuOption => shown.has(entry as E.MenuOption)))
      .filter((options) => options.length > 0)
  }

  /**
   * Left / Right:  highlight the same row of the column `step` beside the highlighted option's, else that column's
   * last enabled option above it, else its first below.
   */
  @E.untracked
  private moveAcross(step: 1 | -1) {
    const option = this.highlightedOption
    const columns = this.columnOptions
    const column = option ? columns.findIndex((options) => options.includes(option)) : -1
    const next = columns[column + step]
    if (column < 0 || !next) return
    const row = Math.min(columns[column]!.indexOf(option!), next.length - 1)
    const target = [...next.slice(0, row + 1).reverse(), ...next.slice(row + 1)].find((choice) => !choice.disabled)
    if (target) this.highlighted.highlight(target)
  }

  /** Menu rows:  separators in place unless searching, else the visible options;  the same list while equal. */
  @E.derived({ equals: E.isSameList })
  get menuRows(): readonly (E.MenuEntry | E.MenuAddition)[] {
    const visible = this.visibleOptions
    const entries = this.items.entries
    if (this.effectiveQuery || !entries.some((entry) => "type" in entry)) return visible.options
    const shown = new Set<E.MenuOption>(visible.options)
    const rows: (E.MenuEntry | E.MenuAddition)[] = entries.filter((entry) => "type" in entry || shown.has(entry))
    const slotted = new Set<E.MenuEntry>(entries)
    for (const option of visible.options) if (!slotted.has(option)) rows.push(option)
    return rows
  }

  /**
   * The highlighted row of `visibleOptions.options`.
   * - Fomantic's `selected` class marks it;  its `active` is the CHOSEN option.
   */
  readonly highlighted = new F.HighlightedOption(() => this.visibleOptions.options)

  /** Highlighted option. */
  get highlightedOption(): E.MenuOption | undefined {
    return this.highlighted.option as E.MenuOption | undefined
  }

  /**
   * Open:  keep the highlighted row in view.
   * - Only as it opens, or as another value's highlighted:  rows drawn as the person scrolls (`drawMoreNearEnd()`)
   *   read the items again, and mustn't scroll the menu back up to the highlight, which hasn't moved.
   */
  @E.onChange("isOpen", "highlightedOption")
  protected onHighlightChanged(isOpen: boolean, option: E.MenuOption | undefined) {
    const shown = this.highlightShown
    this.highlightShown = isOpen ? option : undefined
    // `menu`:  rendered, so `idFor()` has the menu's id to build on
    if (!isOpen || !option || !this.menu || option.value === shown?.value) return
    this.domElement.renderRoot.getElementById(this.idFor(option))?.scrollIntoView({ block: "nearest" })
  }

  /** The highlighted option the open menu last showed:  `onHighlightChanged()`. */
  private highlightShown: E.MenuOption | undefined

  /** Stable DOM id of `option`'s row, made on first ask. */
  private idFor(option: E.MenuOption): string {
    let id = this.optionIds.get(option)
    if (!id) this.optionIds.set(option, (id = `${this.ids.menu}-${++UIDropdown.optionCounter}`))
    return id
  }

  /** Stable DOM id per option. */
  private readonly optionIds = new WeakMap<E.MenuOption, string>()

  ////////////////
  // ## Open
  ////////////////

  /** `open`:  set by the page, or opened and closed by a person;  `:state(open)`. */
  @E.cssState("open")
  @E.controlled("open")
  accessor isOpen = false

  /**
   * The menu, a popover panel on `isOpen`:  `ui-opening` / `ui-closing`, the overlay entry, the anchor.
   * - Never opens while disabled or readonly.
   * - Opening highlights the chosen option, else the first enabled one;  closing clears the query.
   */
  readonly popover = new E.PopoverPanel({
    component: this,
    member: "isOpen",
    restoreFocus: false,
    canChange: (open) => !open || !(this.isDisabled || this.readonly),
    onChange: (open) => this.onOpenedOrClosed(open)
  })

  /** Open or close as a person would (`popover.request()`);  true when it changed. */
  requestOpen(open: boolean, originalEvent?: Event): boolean {
    return this.popover.request(open, originalEvent)
  }

  /** Opened:  highlight the chosen option, else the first enabled one;  closed:  clear the query. */
  @E.untracked
  private onOpenedOrClosed(open: boolean) {
    if (!open) {
      this.query = ""
      // closed from its footer (Escape, a click there):  focus back on the combobox, not on a hidden button
      if (this.footer?.matches(":focus-within")) this.combobox?.focus({ preventScroll: true })
      return
    }
    const options = this.visibleOptions
    const chosen = options.options.findIndex((option) => this.chosenValueSet.has(option.value))
    if (chosen >= 0) this.highlighted.index = chosen
    else this.highlighted.moveTo("first")
  }

  /**
   * The menu shows while open AND connected, once rendered (`PopoverPanel.follow()`).
   * - `isConnected`:  `keepAlive` keeps an open dropdown's state when it's removed,
   *   but the page must not keep its overlay entry (Escape / outside clicks) for an element that isn't there;
   *   reconnecting re-registers.
   * - `isReady`:  the menu renders only then;  an element opened before shows it as it arrives.
   */
  @E.onChange("isOpen", "isConnected", "isReady")
  protected onOpenChanged(isOpen: boolean, isConnected: boolean, isReady: boolean) {
    return this.popover.follow(this.menu, isOpen && isConnected && isReady)
  }

  /** Its rows changed while open:  more drawn if its end is in reach (`drawMoreNearEnd()`), once they're laid out. */
  @E.onChange("isOpen", "menuRows")
  protected onRowsChanged(isOpen: boolean) {
    if (!isOpen || isServer) return
    return E.beforeNextPaint(() => this.drawMoreNearEnd())
  }

  /**
   * The open menu's end within a screen of its view:  the next lot of a long `<for>` of items drawn.
   * - The items are in its hidden slot, so their end never comes near the view, and only the first lot would ever
   *   be drawn;  the menu shows them, so it asks, as it scrolls (`onMenuScroll`) and as its rows change.
   * - A lot at a time, as a long list grows:  nothing past what's scrolled to.  A search draws them all (`onInput`).
   */
  private drawMoreNearEnd() {
    const menu = this.menu
    if (!menu || !this.isOpen) return
    if (menu.scrollHeight - menu.scrollTop - menu.clientHeight <= menu.clientHeight) drawMoreIn(this.domElement)
  }

  /** The menu scrolled:  more drawn near its end. */
  private readonly onMenuScroll = () => this.drawMoreNearEnd()

  ////////////////
  // ## Name and classes
  ////////////////

  /**
   * Name of the combobox and its listbox:
   * `label`, else what names the DOM element (`labels`:  `<label for>`, `aria-label` ...).
   */
  private get accessibleName(): string | undefined {
    return this.fallbackName || this.labels.accessibleName
  }

  protected classValue(name: E.AttributeName<typeof dropdownVocabulary>): unknown {
    if (name === "open") return this.isOpen
    return super.classValue(name)
  }

  ////////////////
  // ## Rendering
  ////////////////

  /** Ids, from `UI.ids` once rendering. */
  private ids = { menu: "", text: "" }

  /** The combobox:  the trigger button, or the search input. */
  private combobox?: HTMLElement

  /** The listbox popover. */
  private menu?: HTMLElement

  /** The menu's footer, while the `footer` slot has content. */
  private footer?: HTMLElement

  render(): JSX.Element {
    this.ids = { menu: UI.ids.next(ID_PREFIX), text: UI.ids.next(ID_PREFIX) }
    return (
      <div
        class={this.rootClass}
        style={this.popover.anchorStyle}
        onMouseDown={this.onRootMouseDown}
        onClick={this.onRootClick}
      >
        <Show when={this.multiple}>
          <For each={this.chosenValues}>{(value) => this.chip(value)}</For>
        </Show>
        <Show when={this.search} fallback={this.trigger()}>
          {this.searchInput()}
          <Show when={this.multiple}>
            <span class={SIZER} aria-hidden="true">
              {this.query}
            </span>
          </Show>
        </Show>
        <Show when={this.labeled && this.icon}>{this.labeledIcon()}</Show>
        <span
          id={this.ids.text}
          class={[UIT.TEXT, { [DEFAULT]: this.placeholderIsShowing, [FILTERED]: !!this.effectiveQuery }]}
          part={this.partForName("text")}
        >
          <slot name={this.slotForName("trigger")}>{this.displayText}</slot>
        </span>
        <Show when={this.clearable && this.chosenValues.length && !this.readonly}>
          <button
            type="button"
            class={CLEAR_ICON}
            part={this.partForName("clear")}
            aria-label={this.translationForKey("clear")}
            onClick={this.onClear}
          />
        </Show>
        <span class={CARET_ICON} part={this.partForName("icon")}>
          <Show when={this.slots.hasContent(this.slotForName("icon"))}>
            <slot name={this.slotForName("icon")} />
          </Show>
        </span>
        {this.listbox()}
        {isServer ? this.staticValues() : <slot hidden />}
      </div>
    )
  }

  /** Name for the combobox and listbox when nothing else names it:  `placeholder`, else `label`, else `name`. */
  private get fallbackName(): string {
    return this.placeholder ?? this.label ?? this.name ?? ""
  }

  /** Text shown in `.text`:  chosen text (single), else `label` (a menu's fixed label), else the placeholder. */
  private get displayText(): string {
    const [first] = this.chosenValues
    if (first !== undefined && !this.multiple) return this.textFor(first)
    return this.label ?? this.placeholder ?? ""
  }

  /** Showing the placeholder (grey `default` text)? */
  private get placeholderIsShowing(): boolean {
    return !this.chosenValues.length && this.label === undefined
  }

  /** `direction` holds `left`:  the menu extends leftward (`.left.menu`). */
  private get opensLeft(): boolean {
    return String(this.direction ?? "")
      .split(E.WHITESPACE)
      .includes(UIT.LEFT)
  }

  /** `appearance="simple"`:  opens on hover / focus, with no script and no popover. */
  private get isSimple(): boolean {
    return String(this.appearance ?? "")
      .split(E.WHITESPACE)
      .includes(SIMPLE)
  }

  /** Combobox role and ARIA, shared by the trigger and the search input;  the static render's control mark. */
  private get comboboxAttributes() {
    const highlighted = this.highlightedOption
    return {
      role: "combobox",
      "aria-expanded": this.popover.ariaExpanded,
      "aria-controls": this.ids.menu,
      "aria-haspopup": "listbox",
      "aria-activedescendant": this.isOpen && highlighted ? this.idFor(highlighted) : undefined,
      "aria-label": this.accessibleName,
      "aria-describedby": this.ids.text,
      "aria-busy": this.loading ? "true" : undefined,
      "aria-readonly": this.readonly ? "true" : undefined,
      "aria-required": this.required ? "true" : undefined,
      "aria-invalid": this.validation.valid ? undefined : "true",
      [UIT.STATIC_CONTROL]: isServer ? "" : undefined
    } as const
  }

  /** The covering `<button>` combobox. */
  private trigger(): JSX.Element {
    return (
      <button
        ref={(element) => (this.combobox = element)}
        type="button"
        class={TRIGGER}
        part={this.partForName("trigger")}
        disabled={this.isDisabled}
        {...this.comboboxAttributes}
        onClick={this.onTriggerClick}
        onKeyDown={this.onKeyDown}
        onBlur={this.onBlur}
      />
    )
  }

  /** The search `<input>` combobox. */
  private searchInput(): JSX.Element {
    return (
      <input
        ref={(element) => (this.combobox = element)}
        class={SEARCH}
        part={this.partForName("search")}
        autocomplete="off"
        aria-autocomplete="list"
        disabled={this.isDisabled}
        readonly={this.readonly}
        value={this.query}
        {...this.comboboxAttributes}
        onInput={this.onInput}
        onClick={this.onTriggerClick}
        onKeyDown={this.onKeyDown}
        onBlur={this.onBlur}
      />
    )
  }

  /** A chosen value's label, with its delete button (multiple). */
  private chip(value: string): JSX.Element {
    return (
      <span class={CHIP} part={this.partForName("label")}>
        {this.textFor(value)}
        <Show when={!this.readonly && !this.isDisabled}>
          <button
            type="button"
            class={DELETE_ICON}
            tabindex="-1"
            aria-label={this.translationForKey("removeValue", { value: this.textFor(value) })}
            onClick={(event) => this.remove(value, event)}
          />
        </Show>
      </span>
    )
  }

  /** The icon block of a `labeled` (icon) dropdown button. */
  private labeledIcon(): JSX.Element {
    return this.iconBox(this.icon)
  }

  /** An icon box drawing `name`:  once loaded in a browser, at once on a server. */
  private iconBox(name: string | undefined): JSX.Element {
    if (isServer) return <span class={UIT.ICON}>{new E.IconGlyph({ owner: this, name: () => name }).svg}</span>
    return <span class={UIT.ICON} ref={(element) => void UIDropdown.fillIcon(element, name)} />
  }

  /**
   * Server render only:  the value as hidden inputs (one per value), so a static form submits it without JS.
   * - Why not the combobox:  a `<button>` submits nothing, and a search input holds the query.
   */
  private staticValues(): JSX.Element {
    return (
      <Show when={this.name}>
        {(name) => (
          <For each={this.chosenValues}>
            {(value) => <input type="hidden" name={name()} value={value} disabled={this.isDisabled} />}
          </For>
        )}
      </Show>
    )
  }

  /** Has the `footer` slot content?  Then the menu holds its listbox and the footer, side by side in the tree. */
  private get hasFooter(): boolean {
    return this.slots.hasContent(this.slotForName("footer"))
  }

  /** The listbox's role and names:  on the menu, else (with a footer) on the box of rows inside it. */
  private get listboxAttributes() {
    return {
      id: this.ids.menu,
      role: "listbox",
      "aria-label": this.accessibleName,
      "aria-multiselectable": this.multiple ? "true" : undefined
    } as const
  }

  /**
   * The menu popover:  the listbox itself;  with a footer, the listbox (`.listbox`) and the footer under it, as a
   * listbox may hold only options and groups (axe `aria-required-children`).
   */
  private listbox(): JSX.Element {
    return (
      <div
        ref={(element) => (this.menu = element)}
        class={[MENU, { [UIT.LEFT]: this.opensLeft }]}
        style={this.popover.panelStyle}
        {...(this.hasFooter ? {} : this.listboxAttributes)}
        // a server render can't show a popover:  an open menu is a plain one, shown by the root's `active`
        popover={this.isSimple || (isServer && this.isOpen) ? undefined : "manual"}
        part={this.partForName("menu")}
        onMouseDown={UIDropdown.preventDefault}
        onScroll={this.onMenuScroll}
      >
        <slot name={this.slotForName("header")} />
        <Show when={this.hasFooter} fallback={this.rows()}>
          <div class={LISTBOX} {...this.listboxAttributes}>
            {this.rows()}
          </div>
          <div
            ref={(element) => (this.footer = element)}
            class={FOOTER}
            onClick={this.onFooterClick}
            onFocusOut={this.onBlur}
          >
            <slot name={this.slotForName("footer")} />
          </div>
        </Show>
      </div>
    )
  }

  /** The menu's rows, in their groups when it has `<ui-item-group>`s. */
  private rows(): JSX.Element {
    return (
      // a server render's rows:  the text is in the page, the menu stays closed
      <Show when={this.isOpen || this.isSimple || isServer}>
        <Show when={this.items.groups.length} fallback={<For each={this.menuRows}>{(row) => this.row(row)}</For>}>
          <For each={this.rowsAboveGroups}>{(row) => this.row(row)}</For>
          <For each={this.items.groups}>{(group) => this.group(group)}</For>
          <Show when={this.rowsBelowGroups.length}>
            <div class={GROUP} role="presentation">
              <For each={this.rowsBelowGroups}>{(row) => this.row(row)}</For>
            </div>
          </Show>
        </Show>
        <Show when={!this.visibleOptions.length}>
          {/* an option (disabled) rather than a bare div:  a listbox must own options (axe `aria-required-children`) */}
          <div class={UIT.MESSAGE} role="option" aria-disabled="true" aria-selected="false">
            {this.noResultsText ?? this.translationForKey("noResults")}
          </div>
        </Show>
      </Show>
    )
  }

  /**
   * One group of rows (`<ui-item-group>`), under its heading:  a named group (`role="group"`), a column with
   * `columns`;  left out while it has no option to offer (a search).
   */
  private group(group: MenuGroup): JSX.Element {
    const headerId = UI.ids.next(ID_PREFIX)
    const isHeaded = group.header !== undefined
    return (
      <Show when={this.rowsOf(group).some(UIDropdown.isOption)}>
        <div class={GROUP} role={isHeaded ? "group" : "presentation"} aria-labelledby={isHeaded ? headerId : undefined}>
          <Show when={isHeaded}>
            <div id={headerId} class={UIT.HEADER} role="presentation">
              {group.header}
            </div>
          </Show>
          <For each={this.rowsOf(group)}>{(row) => this.row(row)}</For>
        </div>
      </Show>
    )
  }

  /** One menu row. */
  private row(row: E.MenuEntry | E.MenuAddition): JSX.Element {
    if ("type" in row) return this.separator(row)
    if ("addition" in row) return this.addition(row)
    const option = row
    const slot = this.items.slots.get(option)
    return (
      <div
        id={this.idFor(option)}
        class={[
          UIT.ITEM,
          {
            [UIT.ACTIVE]: this.chosenValueSet.has(option.value),
            [UIT.SELECTED]: this.highlightedOption === option,
            [UIT.DISABLED]: !!option.disabled
          }
        ]}
        role="option"
        part={this.partForName("item")}
        aria-selected={this.chosenValueSet.has(option.value) ? "true" : "false"}
        aria-disabled={option.disabled ? "true" : undefined}
        onPointerMove={() => this.highlighted.highlight(option)}
        onClick={(event) => this.select(option, event)}
      >
        <Show when={slot} fallback={this.optionContent(option)}>
          <slot name={slot} />
        </Show>
      </div>
    )
  }

  /** Icon / image / flag, text with `<mark>`ed matches, description. */
  private optionContent(option: E.MenuOption): JSX.Element {
    return (
      <>
        <Show when={typeof option.icon === "string"}>{this.iconBox(option.icon as string)}</Show>
        <Show when={typeof option.image === "string"}>
          <img class={AVATAR_IMAGE} src={option.image as string} alt="" />
        </Show>
        <Show when={typeof option.flag === "string"}>
          <span class={FLAG}>{UIT.Flags.emojiFor(option.flag as string) || (option.flag as string)}</span>
        </Show>
        <Show when={option.description}>
          <span class={UIT.DESCRIPTION}>{option.description}</span>
        </Show>
        <span class={UIT.TEXT}>{this.markedText(option)}</span>
      </>
    )
  }

  /** `option.text` with the query's matches in `<mark>`. */
  private markedText(option: E.MenuOption): JSX.Element {
    const query = this.effectiveQuery
    if (!query) return option.text
    return E.markedPieces(option.text, this.visibleOptions.highlights(option, query)).map((piece) =>
      piece.isMarked ? <mark>{piece.text}</mark> : piece.text
    )
  }

  /** The "Add …" row of `allow-additions`. */
  private addition(option: E.MenuAddition): JSX.Element {
    const template = this.additionText ?? this.translationForKey("addItem")
    const [before = "", after = ""] = template.split(VALUE_PLACEHOLDER)
    return (
      <div
        id={this.idFor(option)}
        class={[UIT.ITEM, ADDITION, { [UIT.SELECTED]: this.highlightedOption === option }]}
        role="option"
        part={this.partForName("item")}
        aria-selected="false"
        onPointerMove={() => this.highlighted.highlight(option)}
        onClick={(event) => this.select(option, event)}
      >
        {before}
        <b>{option.text}</b>
        {after}
      </div>
    )
  }

  /** Header or divider row (`divider dashed`:  a dashed one). */
  private separator(entry: E.MenuSeparator): JSX.Element {
    return entry.type === DIVIDER ? (
      <hr class={[DIVIDER, { [DASHED]: entry.appearance === DASHED }]} role="presentation" />
    ) : (
      <div class={UIT.HEADER} role="presentation">
        {entry.text}
      </div>
    )
  }

  ////////////////
  // ## Handlers
  ////////////////

  /**
   * An invoker command aimed at the DOM element (`ToggleCommands`):
   * a person's action, ignored when disabled or read-only.
   * - Opening focuses the combobox, as opening it by keyboard leaves it (the keys need it).
   */
  @E.on("command")
  protected onCommand(event: Event) {
    if (this.isDisabled || this.readonly) return
    const action = UIT.ToggleCommands.action(event, this.isOpen)
    if (action === "show") {
      this.combobox?.focus({ preventScroll: true })
      this.requestOpen(true, event)
    } else if (action === "close") this.requestOpen(false, event)
  }

  /** Trigger / input click:  toggle (the input only opens). */
  @E.untracked
  private readonly onTriggerClick = (event: MouseEvent) => {
    // Safari doesn't focus a <button> on a mouse click, and the keys (arrows, Enter, Escape) need focus here
    // (`detail` is 0 for a keyboard or scripted click, which has the focus it needs, or none to give)
    if (event.detail > 0) this.combobox?.focus({ preventScroll: true })
    if (this.search && this.isOpen) return
    this.requestOpen(!this.isOpen, event)
  }

  /**
   * An open menu's chosen text can be selected (to copy):  the press lands on the text, not the covering trigger
   * (`UIDropdown.css`), and keeps the combobox's blur from closing the menu (`pressingText`).
   */
  private pressingText = false
  private readonly onRootMouseDown = (event: MouseEvent) => {
    const target = event.composedPath()[0] as Element | undefined
    this.pressingText =
      this.isOpen && !this.search && !this.multiple && !!target?.closest?.(".text") && !this.menu?.contains(target)
    // the click follows the press at once;  one that ends outside the box never reaches `onRootClick`
    if (this.pressingText) void E.after(1, () => (this.pressingText = false))
  }

  /** Click on the root outside the combobox (caret, text of a search dropdown):  focus + toggle. */
  @E.untracked
  private readonly onRootClick = (event: MouseEvent) => {
    const target = event.composedPath()[0]
    if (this.pressingText) {
      // the open menu's text, the trigger out of the way:  a click closes it, a drag that selected text keeps it
      this.pressingText = false
      if (this.isOpen && window.getSelection()?.isCollapsed !== false) this.requestOpen(false, event)
      else this.combobox?.focus({ preventScroll: true })
      return
    }
    if (!this.search || target === this.combobox || this.menu?.contains(target as Node)) return
    if (this.footer && event.composedPath().includes(this.footer)) return
    if ((target as Element).closest?.("button")) return
    this.combobox?.focus()
    this.requestOpen(!this.isOpen, event)
  }

  /** A click in the footer:  its own action has run;  the menu closes, choosing nothing. */
  @E.untracked
  private readonly onFooterClick = (event: MouseEvent) => {
    this.requestOpen(false, event)
  }

  /**
   * Tab into the footer:  its first tabbable element focused;  true when there was one.
   * - Its content is slotted, after the menu in the page's order:  so Tab would close the menu first.
   */
  private focusFooter(): boolean {
    const target = this.footer && UI.focus.first(this.footer)
    target?.focus({ preventScroll: true })
    return !!target
  }

  /** Clear button. */
  private readonly onClear = (event: MouseEvent) => {
    event.stopPropagation()
    this.commit([], event)
  }

  /**
   * Search typing:  filter, open, highlight the first match, `ui-searched`.
   * - First every item drawn (`drawAllIn()`):  a long `<for>` of items draws only its first lot till asked,
   *   and the search must find the ones past it too.  Type-ahead does the same.
   */
  private readonly onInput = (event: InputEvent) => {
    const query = (event.currentTarget as HTMLInputElement).value
    this.query = query
    if (query) drawAllIn(this.domElement)
    this.requestOpen(true, event)
    this.highlighted.index = 0
    this.send("ui-searched", { query, originalEvent: event })
  }

  /**
   * Leaving the combobox closes the menu, unless focus stays inside,
   * or moves to (or is lost by a press on) one of this dropdown's invoker buttons.
   * - That button's `command` decides,
   *   so `--toggle` closes an open menu instead of closing it here and reopening it.
   */
  private readonly onBlur = (event: FocusEvent) => {
    const next = event.relatedTarget as Node | null
    if (this.pressingText) return
    if (next && (this.domElement.contains(next) || this.domElement.renderRoot.contains(next))) return
    const id = this.domElement.id
    if (id && (next as Element | null)?.closest?.(`[commandfor="${CSS.escape(id)}"]`)) return
    if (this.isReady && UI.overlays.pressedInvokerOf(this.domElement)) return
    this.requestOpen(false, event)
  }

  /** Combobox keyboard pattern (APG), plus type-ahead and Backspace-removes-last. */
  @E.untracked
  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (this.isDisabled || event.defaultPrevented) return
    const isOpen = this.isOpen
    const { key } = event
    switch (key) {
      case UIT.Key.arrowDown:
      case UIT.Key.arrowUp:
        event.preventDefault()
        if (!isOpen) this.requestOpen(true, event)
        else this.highlighted.move(key === UIT.Key.arrowDown ? 1 : -1)
        return
      case UIT.Key.home:
      case UIT.Key.end:
        if (!isOpen) return
        event.preventDefault()
        this.highlighted.moveTo(key === UIT.Key.home ? "first" : "last")
        return
      case UIT.Key.pageDown:
      case UIT.Key.pageUp:
        if (!isOpen) return
        event.preventDefault()
        this.highlighted.move(key === UIT.Key.pageDown ? this.pageSize : -this.pageSize)
        return
      case UIT.Key.enter: {
        if (!isOpen) {
          if (this.search) this.requestOpen(true, event)
          return
        }
        event.preventDefault()
        const visible = this.visibleOptions
        const option = this.highlightedOption ?? visible.addition
        if (option) this.select(option, event)
        return
      }
      case UIT.Key.space: {
        if (this.search || !isOpen) return
        event.preventDefault()
        const option = this.highlightedOption
        if (option) this.select(option, event)
        return
      }
      case UIT.Key.arrowLeft:
      case UIT.Key.arrowRight:
        // a search's text cursor moves;  only a `columns` dropdown with groups has columns to move across
        if (!isOpen || this.search || !this.columnOptions.length) return
        event.preventDefault()
        this.moveAcross(key === UIT.Key.arrowRight ? 1 : -1)
        return
      case UIT.Key.tab:
        if (isOpen && !event.shiftKey && this.focusFooter()) {
          event.preventDefault()
          return
        }
        if (isOpen) this.requestOpen(false, event)
        return
      case UIT.Key.backspace: {
        const values = this.chosenValues
        if (this.search && this.multiple && !this.query && values.length) {
          this.remove(values.at(-1)!, event)
        }
        return
      }
    }
    if (!this.search && key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault()
      this.typeAhead(key, event)
    }
  }

  ////////////////
  // ## Statics
  ////////////////

  /**
   * Counter behind option ids.
   * - STATIC:  page-wide, so two dropdowns never share an id.
   */
  private static optionCounter = 0

  /**
   * Is `entry` an option (not a separator)?
   * - STATIC:  pure, a `filter()` predicate.
   */
  private static isOption(entry: E.MenuEntry): entry is E.MenuOption {
    return !("type" in entry)
  }

  /**
   * `preventDefault()`:  menu presses must not take focus from the combobox.
   * - STATIC:  one handler for every instance.
   */
  private static preventDefault(event: Event) {
    event.preventDefault()
  }

  /**
   * Draw icon `name` from the packs `element` sees (its `<ui-root icons>`, else `UI.icons`) into it, once loaded.
   * - Plain DOM, no signal:  rows are many and their icons never change.
   * - NEVER rejects (fire-and-forget), as `IconGlyph` does:
   *   a runtime chunk or icon that won't load draws no icon, not a page error.
   * - STATIC:  needs no instance, only the element.
   */
  private static async fillIcon(element: HTMLElement, name: string | undefined) {
    if (!name) return
    try {
      const icons = E.IconGlyph.packsFor(element, (await UI.load()).icons)
      const template = icons.peek(name) ?? (await icons.get(name))
      if (template) element.replaceChildren(E.IconGlyph.draw(template))
    } catch {
      // no icon
    }
  }
}

/**
 * The vocabulary's attribute getters, typed (see "Attributes" in `UIComponent`).
 * - Minus `value`:  the `@controlled` member of that name wins over its getter, and holds a `string[]` too.
 */
export interface UIDropdown extends Omit<E.AttributeValues<typeof dropdownVocabulary>, "value"> {}

////////////////
// ## Constants
////////////////

/** `UI.ids` prefix. */
const ID_PREFIX = "ui-dropdown"

/** Placeholder in the `addItem` text. */
const VALUE_PLACEHOLDER = "{value}"

/**
 * Class words of the markup contract (`UIDropdown.css`) -- grammar, not attributes, so not in the vocabulary.
 * - NOTE: `active` === chosen, `selected` === highlighted:  Fomantic's meanings.
 */
const DEFAULT = "default"

/** Class word of the text while a search filters. */
const FILTERED = "filtered"

/** Class word of the listbox. */
const MENU = "menu"

/** Class word of a group of rows (`<ui-item-group>`). */
const GROUP = "group"

/** Class word of the box of rows in a menu with a footer:  the listbox. */
const LISTBOX = "listbox"

/** Class word of the menu's footer (the `footer` slot). */
const FOOTER = "footer"

/** Class word of the "Add …" row. */
const ADDITION = "addition"

/** Class words of a divider row;  also `<ui-item kind="divider">`. */
const DIVIDER = "divider"
/** A divider row's dashed look (`appearance="dashed"`), and its class word. */
const DASHED = "dashed"

/** Class word of the covering trigger button. */
const TRIGGER = "trigger"

/** Class word of the search input. */
const SEARCH = "search"

/** Class word of the hidden span that sizes a `multiple` search input to its query. */
const SIZER = "sizer"

/** The `appearance` word of a dropdown that opens on hover, with no popover. */
const SIMPLE = "simple"

/** Class words of the clear button. */
const CLEAR_ICON = "remove icon"

/** Class words of the caret. */
const CARET_ICON = "dropdown icon"

/** Class words of a chosen value's label (`multiple`). */
const CHIP = "ui label"

/** Class words of a chip's delete button. */
const DELETE_ICON = "delete icon"

/** Class words of an option's `image`. */
const AVATAR_IMAGE = "ui avatar image"

/** Class word of an option's `flag`. */
const FLAG = "flag"
