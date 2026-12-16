import { For, Show } from "solid-js"
import type { JSX } from "@solidjs/web"

import { E } from "spell/ui/core"
import { JSON_CHANGED } from "./JsonChild"
import { jsonVocabulary } from "./UIJson.en"

import jsonCSS from "./UIJson.css?inline"
import buttonsCSS from "./UIJsonButtons.css?inline"
import heightsCSS from "spell/ui/elements/SharedHeights.css?inline"

/****************
 * ### `DOMJsonElement`
 * The DOM element of `<ui-json>`:  the source element's script API, plus `value`, `item`, `copy()` and `setQuotes()`.
 ****************/
export class DOMJsonElement extends E.DOMLoadableElement<UIJson> {
  /** A `value` set before the component existed, wrapped:  the component takes it as it's made. */
  declare private pendingValue?: GivenJson

  /**
   * The data:  the `value` set, as it was given;  else the text, parsed.
   * - `undefined` while `source` loads, or when the text is empty or isn't JSON.
   * - Before the component exists:  the `value` set early, else its own text, parsed.
   */
  get value(): unknown {
    if (this.component) return this.component.value
    if (this.pendingValue) return this.pendingValue.value
    return UIJson.parsedFrom(E.LoadableComponent.inlineTextOf(this)).value
  }

  /**
   * Show `value`, any JSON value, AS IT IS:  the very object, no JSON round trip, so a big one costs nothing.
   * - Not an edit:  NOT `dirty`, and no `ui-changed`;  `content` stays as it was.
   * - An edit in the outline, or `save()`, writes it into `content` as JSON;  a new `content` or `source` replaces it.
   * - Before the component exists:  kept, and shown once it does.
   */
  set value(value: unknown) {
    if (this.component) this.component.given = { value }
    else this.pendingValue = { value }
  }

  /** As `DOMLoadableElement`'s. */
  override get content(): string {
    return super.content
  }

  /** As `DOMLoadableElement`'s:  and it replaces a `value` set before. */
  override set content(text: string) {
    this.pendingValue = undefined
    super.content = text
  }

  /** The `value` set before the component existed, once;  `undefined` when none was. */
  takePendingValue(): GivenJson | undefined {
    const pending = this.pendingValue
    this.pendingValue = undefined
    return pending
  }

  /**
   * A thing to show:  its `data`, else the thing itself, becomes `value`.
   * - So it draws a tree's pick with no page code:  `<ui-tree>` hands its `detail` element the picked row as `item`.
   * - An element without `data` (a `<ui-tree-item>`):  nothing to show.
   */
  get item(): unknown {
    return this.shownItem
  }

  set item(item: unknown) {
    this.shownItem = item
    const data = (item as { data?: unknown } | null | undefined)?.data
    this.value = data !== undefined ? data : item instanceof Element ? undefined : item
  }

  /** The last `item`:  declared, never a field, as a family DOM class has none (`DOMElement`, "Defined early"). */
  declare private shownItem: unknown

  /**
   * Copy the data to the clipboard, as JSON with 2-space indents;  true once it's there.
   * - NEVER throws
   */
  @E.untracked
  copy(): Promise<boolean> {
    return this.component?.copy() ?? Promise.resolve(false)
  }

  /** Quotes round keys or not:  the `quotes` attribute. */
  @E.untracked
  setQuotes(on: boolean) {
    this.component?.setQuotes(on)
  }
}

/****************
 * ### `<ui-json>`
 * The component behind `<ui-json>`:  JSON data held in a page, drawn as an indented outline whose objects and arrays
 * open and close (epic `elemental-spell` P31).
 *
 * - Where it comes from is `LoadableComponent`'s:  `source` through `UI.sources`, else its own text.
 *   So `load`, `reload()`, `loaded`, `save()` and `ui-error` are the same as `<ui-code>`'s.
 * - Or `value`, set by script:  the object itself is shown, with no JSON round trip (`given`).
 *   - Each value as its JSON shows it (`shownOf()`):  one with its own `toJSON()`, what that gives --
 *     a Spell thing, its whole record;  a date, its text.
 * - What it adds:  `value`, the data, and `ui-changed` when its text changes it.
 * - Text that isn't JSON:  `value` is `undefined`, one console warning, `ui-error` (`render`), `:state(error)`.
 * - An element that takes JSON reads a `<ui-json>` child through `JsonChild`;  that element's sheet hides it.
 *   `hidden` hides any other.
 *
 * The outline:
 * - Two spaces per level, monospace, coloured by the theme's code tokens (`--ui-code-attr`, `--ui-code-string` ...).
 * - A header (part `header`;  `no-header` hides it), of mini `<ui-button>`s with no ring:
 *   Copy, and a toggle for the quotes round keys (`quotes`).
 *   - A `<ui-json-buttons for>` draws the same two somewhere else, such as a panel's actions (`buttons()`).
 * - Each object and array has a toggle in the gutter just before its own indent:
 *   a real `<button aria-expanded>` (part `toggle`) holding a chevron;  Alt-click opens or closes its branch.
 *   - Closed, it's one line:  `[ 1, 2, 3, ... ]`, `{ "a": 1, ... }`, cut to the characters that fit (`columns`).
 *   - `depth` levels start open (`1`:  the top alone).
 *   - Its key, or its closed line, opens it too, as its toggle does (`opener()`);  its key closes it again.
 *     Its key is a Tab stop, which Enter or Space opens and closes.
 *   - A click on a member shown in a closed line (a key, a `{ ... }`, a value) opens every level down to it,
 *     then scrolls to it and lights it (`openTo()`):  "show me that".  A leaf shown so navigates from its own line.
 *   - A closed object's members aren't drawn:  387 of them cost one line until it's opened.
 * - A click on any other key or value sends `ui-navigating` (`{ path, key, value, part }`;  cancelable):
 *   the page decides what it means.
 *   - So what has members opens and closes, and the rest navigates:  ONE meaning per click.
 * - `editable`:  double-click a key or a value to edit it in a control that fits it (`editorKindFor()`).
 *   The data goes through `content`, so it's `dirty` until saved, and `ui-changed` is sent.
 ****************/
export class UIJson extends E.LoadableComponent<typeof jsonVocabulary> {
  @E.proto static vocabulary = jsonVocabulary
  @E.protoMerged static elementSetup = {
    styleSheets: { heights: heightsCSS, jsonButtons: buttonsCSS, json: jsonCSS },
    DOMElement: DOMJsonElement,
    delegatesFocus: false
  } satisfies Partial<E.ElementSetup>

  ////////////////
  // ## The data
  ////////////////

  /**
   * The text, parsed.
   * - `@derived`:  parses JSON.
   */
  @E.derived
  get parsed(): ParsedJson {
    return UIJson.parsedFrom(this.textToShow)
  }

  /**
   * The `value` set by script, as it was given (wrapped, so `undefined` is a value too);  `undefined`:  none, the
   * text's data is shown.
   * - Set through the DOM element's `value`;  a new `content` or `source` clears it.
   */
  @E.state accessor given: GivenJson | undefined = (this.domElement as DOMJsonElement).takePendingValue()

  /**
   * What's shown:  the `value` attribute's data (`value={its file}`), else the `value` a script set, else the text,
   * parsed;  a thing as its JSON shows it (`shownOf()`), Spell's `$type` and every key it holds, as it was sent.
   */
  get shown(): ParsedJson {
    // read by its key:  the component's own `value` is the data shown
    const attribute = E.Reactive.attributeValue(this, "value")
    if (attribute !== undefined) return { value: shownOf(attribute) }
    const { given } = this
    return given ? { value: shownOf(given.value) } : this.parsed
  }

  /** The data;  `undefined` while `source` loads, or when the text is empty or isn't JSON. */
  get value(): unknown {
    return this.shown.value
  }

  /** Did loading fail, or isn't its text JSON?  `:state(error)`. */
  @E.cssState("error")
  override get hasError(): boolean {
    return super.hasError || !!this.shown.error
  }

  /**
   * As the base's, but text that isn't JSON says why, in the parser's words.
   * - Read from `shown`, not the base's `loadError`:  the first load step clears that after the first parse.
   */
  override get errorText(): string | undefined {
    const { error } = this.shown
    if (!error) return super.errorText
    return this.translationForKey("jsonInvalid", { message: error instanceof Error ? error.message : plainText(error) })
  }

  /** As `LoadableComponent`'s:  and it replaces a `value` given, which an edit or a save writes through here. */
  override get content(): string {
    return super.content
  }

  override set content(text: string) {
    this.given = undefined
    super.content = text
  }

  /** A new `source` replaces a `value` given. */
  @E.onChange("source", { defer: true })
  protected onSourceReplacesGiven() {
    this.given = undefined
  }

  /** As `LoadableComponent`'s;  a `value` given is written into `content` first, as JSON, and stays as it is. */
  @E.untracked
  override save(text?: string): Promise<boolean> {
    const { given } = this
    if (text !== undefined || !given) return super.save(text)
    this.content = JSON.stringify(given.value, null, 2) ?? ""
    this.given = given
    return super.save()
  }

  /** Has `onShownChanged()` run once?  What's there when it first draws is no change. */
  private hasStarted = false

  /** The next new data is an edit made here:  what's open stays open. */
  private keepsToggles = false

  /**
   * The data changed:  new data opens by `depth` again;  the error when its text isn't JSON.
   * - `ui-changed` when its TEXT changed it:  a load, an edit, `content`;  never a `value` given.
   * - `JSON_CHANGED` either way:  a parent that reads it (a diagram) follows it.
   */
  @E.onChange("shown")
  protected onShownChanged({ value, error }: ParsedJson) {
    const isFirst = !this.hasStarted
    this.hasStarted = true
    if (error) this.onLoadError(error, "render")
    else if (this.loadStatus === E.SourceStatus.error) this.loadStatus = E.SourceStatus.loaded
    if (isFirst) return
    if (this.keepsToggles) this.keepsToggles = false
    else this.toggled = new Map()
    this.domElement.dispatchEvent(new Event(JSON_CHANGED, { bubbles: true }))
    if (!this.given) this.send("ui-changed", { value, content: this.content })
  }

  /** As `LoadableComponent`'s, and warns:  a `<ui-json>` is often unseen, a diagram's data or `hidden`. */
  protected override onLoadError(error: unknown, kind?: E.SourceErrorKind) {
    E.Warnings.warn(`<${this.domElement.localName}>`, `can't read its data`, error)
    super.onLoadError(error, kind)
  }

  /** Not the base's `ui-changed`, which says only the text:  `onParsedChanged()` says the data too. */
  protected override sendSourceEvent(name: E.SourceEventName, detail: object): boolean {
    return name === E.SourceEvent.change ? true : super.sendSourceEvent(name, detail)
  }

  ////////////////
  // ## Opening and closing
  ////////////////

  /** The open state of the objects and arrays a person toggled, by path;  the rest follow `depth`. */
  @E.state accessor toggled: ReadonlyMap<string, boolean> = new Map()

  /** How many levels start open. */
  get openDepth(): number {
    const depth = Number(this.depth ?? 1)
    return Number.isFinite(depth) ? depth : 1
  }

  /** Is the object or array at `path`, `level` deep, open? */
  isOpen(path: string, level: number): boolean {
    return this.toggled.get(path) ?? level < this.openDepth
  }

  /** Open or close the object or array at `path`;  `branch`:  everything inside it too. */
  @E.untracked
  toggle(path: string, value: unknown, level: number, branch = false) {
    const open = !this.isOpen(path, level)
    const toggled = new Map(this.toggled)
    toggled.set(path, open)
    if (branch) {
      const walk = (item: unknown, at: string) => {
        for (const [key, child] of entriesOf(item)) {
          if (!isContainer(child)) continue
          const childPath = at + SEP + key
          toggled.set(childPath, open)
          walk(child, childPath)
        }
      }
      walk(value, path)
    }
    this.toggled = toggled
  }

  ////////////////
  // ## Copy and quotes
  ////////////////

  /** Copy's job:  the JSON to the clipboard, then a check for a moment. */
  readonly clipboard = new E.ClipboardCopy()

  /**
   * Copy the data, as JSON with 2-space indents, to the clipboard;  `ui-copied`.
   * - Always real JSON, whatever `quotes` says.
   * - NEVER throws
   */
  @E.untracked
  async copy(): Promise<boolean> {
    const content = JSON.stringify(this.value, null, 2) ?? ""
    const isCopied = await this.clipboard.copy(content)
    if (isCopied) this.send("ui-copied", { content })
    return isCopied
  }

  /** Quotes round keys or not:  the `quotes` attribute (`quotes="no"` when off). */
  @E.untracked
  setQuotes(on: boolean) {
    if (on) this.domElement.removeAttribute("quotes")
    else this.domElement.setAttribute("quotes", "no")
  }

  ////////////////
  // ## Drawing
  ////////////////

  protected renderContent(): JSX.Element {
    return (
      <div class="ui json" part={this.partForName("viewer")} ref={(div: HTMLElement) => (this.box = div)}>
        <Show when={!this.noHeader && this.value !== undefined}>{this.header()}</Show>
        <span class="probe" aria-hidden="true">
          0000000000
        </span>
        <div class="body">{this.tree()}</div>
      </div>
    )
  }

  /** The outline's box, measured for `columns`. */
  private box: HTMLElement | undefined

  /** How many characters fit on a line;  `undefined` until measured. */
  @E.state accessor columns: number | undefined = undefined

  /** Keep `columns` in step with the element's width:  a closed line's preview is cut to it. */
  @E.whileConnected
  protected watchWidth() {
    if (typeof ResizeObserver === "undefined") return
    const measure = () => {
      const probe = this.box?.querySelector<HTMLElement>(".probe")
      if (!this.box || !probe) return
      const characterWidth = probe.getBoundingClientRect().width / 10
      const width = this.box.getBoundingClientRect().width
      if (!characterWidth || !width) return
      const columns = Math.floor(width / characterWidth)
      if (columns !== this.columns) this.columns = columns
    }
    const observer = new ResizeObserver(measure)
    E.afterSolidUpdate(() => {
      if (this.box) observer.observe(this.box)
      measure()
    })
    return () => observer.disconnect()
  }

  /** The header:  its two buttons, above the data. */
  private header(): JSX.Element {
    return (
      <div class="header tools" part={this.partForName("header")}>
        {this.buttons(`button: ${this.partForName("header-button")}`)}
      </div>
    )
  }

  /**
   * Copy and the quotes toggle:  mini basic `<ui-button>`s, as big as an example's code button.
   * - Drawn by its header, and by a `<ui-json-buttons>` that names it, in its own place:  the same two, live
   *   (the Copied tick, the quotes toggle lit while on), in this viewer's language.
   *   `UIJsonButtons.css` styles them, in either.
   * - The sheet takes their ring off:  a background only on hover, a fill while the quotes toggle is pressed.
   * - The quotes toggle is a `toggle`, so its inner button says `aria-pressed`;  `selected` follows `quotes`.
   * - `exportParts`:  each one's inner button as the drawer's part (`header-button` here), so a page can size them.
   */
  buttons(exportParts: string): JSX.Element {
    const copyLabel = () => this.translationForKey(this.clipboard.isCopied ? "jsonCopied" : "jsonCopy")
    return (
      <>
        <ui-button
          class="tool copy"
          exportparts={exportParts}
          size="mini"
          appearance="basic"
          icon={this.clipboard.isCopied ? COPIED_ICON : COPY_ICON}
          aria-label={copyLabel()}
          title={copyLabel()}
          onClick={() => void this.copy()}
        />
        <ui-button
          class="tool quotes"
          exportparts={exportParts}
          size="mini"
          appearance="basic"
          toggle=""
          icon={QUOTES_ICON}
          selected={this.quotes ? "" : undefined}
          aria-label={this.translationForKey("jsonQuotes")}
          title={this.translationForKey(this.quotes ? "jsonQuotesOff" : "jsonQuotesOn")}
          onClick={() => this.setQuotes(!this.quotes)}
        />
      </>
    )
  }

  /** The whole outline, rebuilt only when the data changes. */
  private tree(): JSX.Element {
    const { value } = this.shown
    if (value === undefined) {
      return this.isLoading || this.hasError ? undefined : (
        <div class="empty">{this.translationForKey("jsonEmpty")}</div>
      )
    }
    return this.entry(undefined, value, "", [], 0, true)
  }

  /**
   * One value:  a line;  an object or array, its line, then (open) its members and its closing line.
   * - As its JSON shows it (`shownOf()`):  a thing, its whole record;  a date, its text.
   */
  private entry(key: Key, given: unknown, path: string, at: Path, level: number, isLast: boolean): JSX.Element {
    const value = shownOf(given)
    const comma = isLast ? undefined : <span class="punct">,</span>
    if (!isContainer(value)) {
      return (
        <div class="row" part={this.partForName("row")} style={`--level: ${level}`} ref={this.rowRef(path)}>
          {this.keyOf(key, value, path, at)}
          {this.scalar(value, key, path, at)}
          {comma}
        </div>
      )
    }
    const isArray = Array.isArray(value)
    const entries = entriesOf(value)
    if (!entries.length) {
      return (
        <div class="row" part={this.partForName("row")} style={`--level: ${level}`} ref={this.rowRef(path)}>
          {this.keyOf(key, value, path, at)}
          {this.link(<span class="punct">{isArray ? "[]" : "{}"}</span>, "value", key, value, at)}
          {comma}
        </div>
      )
    }
    const open = () => this.isOpen(path, level)
    const opens: Opens = { isOpen: open, toggle: (branch) => this.toggle(path, value, level, branch) }
    const name = key === undefined ? this.translationForKey("jsonTop") : String(key)
    const toggleLabel = () => this.translationForKey(open() ? "jsonClose" : "jsonOpen", { key: name })
    const lastKey = entries[entries.length - 1]![0]
    return (
      <>
        <div class="row container" part={this.partForName("row")} style={`--level: ${level}`} ref={this.rowRef(path)}>
          <button
            type="button"
            class={{ toggle: true, open: open() }}
            part={this.partForName("toggle")}
            aria-expanded={open() ? "true" : "false"}
            aria-label={toggleLabel()}
            title={`${toggleLabel()}  (${this.translationForKey("jsonAllInside")})`}
            onClick={(event: MouseEvent) => this.toggle(path, value, level, event.altKey)}
          >
            <ui-icon name={open() ? "chevron-down" : "chevron-right"} />
          </button>
          {this.keyOf(key, value, path, at, opens)}
          <Show when={open()} fallback={this.closed(value, comma, level, key, at, opens)}>
            <span class="punct">{isArray ? "[" : "{"}</span>
          </Show>
        </div>
        <Show when={open()}>
          <For each={entries}>
            {([childKey, child]) => {
              const memberKey = isArray ? Number(childKey) : childKey
              return this.entry(
                memberKey,
                child,
                path + SEP + childKey,
                [...at, memberKey],
                level + 1,
                childKey === lastKey
              )
            }}
          </For>
          <div class="row" part={this.partForName("row")} style={`--level: ${level}`} ref={this.rowRef(path + END)}>
            <span class="punct">{isArray ? "]" : "}"}</span>
            {comma}
          </div>
        </Show>
      </>
    )
  }

  /**
   * A closed object or array, on one line:  `{ "a": 1, "b": { "c": 2 }, ... }`.
   * - A click on the line opens it (Alt:  everything inside).
   * - A click on a member shown in it (`"b"`, its `{ "c": 2 }`, the `2` inside) opens every level down to that member,
   *   then shows it (`openTo()`):  each member is a `.member` span, which knows its path.
   * - Still one Tab stop, the line's key:  the members are for the mouse.
   */
  private closed(value: object, comma: JSX.Element, level: number, key: Key, at: Path, opens: Opens): JSX.Element {
    // what's left of the line:  the gutter (3), the indent, `"key": `, the comma
    const used = 3 + level * 2 + (typeof key === "string" ? JSON.stringify(key).length + 2 : 0) + 1
    const budget = this.columns === undefined ? PREVIEW_CHARS : Math.max(PREVIEW_MIN, this.columns - used)
    const members: Path[] = []
    const draw = (piece: PreviewPiece): JSX.Element => {
      if (isToken(piece)) return <span class={piece[0]}>{piece[1]}</span>
      members.push(piece.at)
      return (
        <span class="member" data-member={members.length - 1}>
          {piece.pieces.map(draw)}
        </span>
      )
    }
    const onClick = (event: MouseEvent) => {
      // read now:  an `editable` outline acts a moment later, when the event's path is gone
      const member = (event.composedPath()[0] as Element | undefined)?.closest?.<HTMLElement>(".member")
      const memberAt = member ? members[Number(member.dataset.member)] : undefined
      this.clicked(event, () => (memberAt ? this.openTo([...at, ...memberAt]) : opens.toggle(event.altKey)))
    }
    return (
      <>
        <span class="preview opens" part={this.partForName("preview")} onClick={onClick}>
          {previewPieces(value, budget, !!this.quotes).map(draw)}
        </span>
        {comma}
      </>
    )
  }

  /** Each row by its path (a closing row's:  its path, `END`), to show it after `openTo()`. */
  private readonly rows = new Map<string, HTMLElement>()

  /** A row's `ref`:  keeps it in `rows`. */
  private rowRef(path: string) {
    return (row: HTMLElement) => void this.rows.set(path, row)
  }

  /**
   * Open every closed object and array from the top down to the member at `at`, then show it:
   * - scrolled into view;  an object or array it opened, as much of it as fits
   * - lit for a moment (`.found`)
   * - focused:  an object's or array's key (an array member's:  its toggle);  a leaf, its parent's
   * - A leaf opens nothing of its own:  a click on its line then sends `ui-navigating`, as ever.
   */
  @E.untracked
  private openTo(at: Path) {
    const target = valueAt(this.value, at)
    const opened = entriesOf(target).length ? at : at.slice(0, -1)
    const toggled = new Map(this.toggled)
    for (let depth = 0; depth <= opened.length; depth++) toggled.set(pathOf(opened.slice(0, depth)), true)
    this.toggled = toggled
    E.afterSolidUpdate(() => E.beforeNextPaint(() => this.reveal(at, opened)))
  }

  /** `openTo()`'s last step:  scroll to the member at `at` and light it;  focus `opened`'s key. */
  private reveal(at: Path, opened: Path) {
    const rowFor = (path: string) => {
      const row = this.rows.get(path)
      return row?.isConnected ? row : undefined
    }
    const row = rowFor(pathOf(at))
    if (!row) return
    const openedRow = rowFor(pathOf(opened))
    const opener = openedRow?.querySelector<HTMLElement>(":scope > .key.opens")
    ;(opener ?? openedRow?.querySelector<HTMLElement>(":scope > .toggle"))?.focus({ preventScroll: true })
    // its end first, then its start:  the start wins when the whole of it doesn't fit
    if (opened === at) rowFor(pathOf(at) + END)?.scrollIntoView({ block: "nearest" })
    row.scrollIntoView({ block: "nearest" })
    row.classList.remove("found")
    void row.offsetWidth // a second `openTo()` restarts the light
    row.classList.add("found")
    row.addEventListener("animationend", () => row.classList.remove("found"), { once: true })
  }

  /**
   * `"key": `, for an object's member;  nothing for an array's or the top's.
   * - `opens`:  an object or array with members, which its key opens and closes (`opener()`);
   *   any other key is a `link()`.
   */
  private keyOf(key: Key, value: unknown, path: string, at: Path, opens?: Opens): JSX.Element {
    if (typeof key !== "string") return undefined
    const text = keyText(key, !!this.quotes)
    const shown = opens
      ? this.opener(
          <span class="key" aria-expanded={opens.isOpen() ? "true" : "false"}>
            {text}
          </span>,
          opens
        )
      : this.link(<span class="key">{text}</span>, "key", key, value, at)
    return (
      <>
        {this.editableAs(shown, { id: path + EDIT_SEP + "key", part: "key", at, kind: "text", value: key })}
        <span class="punct">: </span>
      </>
    )
  }

  /** A scalar:  `"text"`, `12`, `true`, `null`. */
  private scalar(value: unknown, key: Key, path: string, at: Path): JSX.Element {
    const shown = this.link(<span class={scalarKind(value)}>{scalarText(value)}</span>, "value", key, value, at)
    const edit = (): JsonEdit => ({
      id: path + EDIT_SEP + "value",
      part: "value",
      at,
      kind: this.editorKindFor(key, value),
      value
    })
    return this.editableAs(shown, edit)
  }

  /** `shown` as a link:  a click sends `ui-navigating`. */
  private link(shown: JSX.Element, part: JsonPart, key: Key, value: unknown, at: Path): HTMLElement {
    const span = shown as HTMLElement
    span.classList.add("link")
    span.addEventListener("click", (event) =>
      this.clicked(event, () => this.send("ui-navigating", { path: at, key, value, part }))
    )
    return span
  }

  /**
   * `shown`, an object's or array's key, opening and closing it as its toggle does (Alt:  everything inside).
   * - It sends no `ui-navigating`.
   * - A Tab stop too (`role="button"`, `aria-expanded`):  Enter or Space does the same.
   */
  private opener(shown: JSX.Element, opens: Opens): HTMLElement {
    const span = shown as HTMLElement
    span.classList.add("opens")
    span.tabIndex = 0
    span.setAttribute("role", "button")
    span.addEventListener("click", (event) => this.clicked(event, () => opens.toggle(event.altKey)))
    span.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return
      event.preventDefault()
      opens.toggle(event.altKey)
    })
    return span
  }

  ////////////////
  // ## Editing
  ////////////////

  /** The key or value being edited:  its path, `EDIT_SEP`, `key` or `value`. */
  @E.state accessor editing: string | undefined = undefined

  /**
   * The control `editable` shows for a value:  what `editors` names for its key, else what its type picks.
   * - a string:  `text`;  an ISO date or date and time:  `date` / `datetime`
   * - a number:  `number`;  `true` / `false`:  `boolean`;  `null`:  `json`
   */
  editorKindFor(key: Key, value: unknown): JsonEditorKind {
    const named = typeof key === "string" ? this.editorsByKey[key] : undefined
    if (Array.isArray(named)) return named.map(String)
    if (typeof named === "string" && (JSON_EDITOR_KINDS as readonly string[]).includes(named)) {
      return named as JsonEditorKind
    }
    if (typeof value === "number") return "number"
    if (typeof value === "boolean") return "boolean"
    if (typeof value !== "string") return "json"
    if (ISO_DATE.test(value)) return "date"
    if (ISO_DATE_TIME.test(value)) return "datetime"
    return "text"
  }

  /** `editors`, the property, as an object;  `{}` without one. */
  private get editorsByKey(): Readonly<Record<string, unknown>> {
    const editors: unknown = this.editors
    return isContainer(editors) && !Array.isArray(editors) ? (editors as Record<string, unknown>) : {}
  }

  /** `span`, which an `editable` outline swaps for a control on a double-click. */
  private editableAs(span: HTMLElement, _edit: JsonEdit | (() => JsonEdit)): JSX.Element {
    const edit = typeof _edit === "function" ? _edit : () => _edit
    span.addEventListener("dblclick", (event) => {
      if (!this.editable) return
      event.preventDefault()
      this.pendingClick?.cancel()
      window.getSelection()?.removeAllRanges()
      void loadEditors().catch((error: unknown) =>
        E.Warnings.warn(`<${this.domElement.localName}>`, "can't load its editors", error)
      )
      this.editing = edit().id
    })
    return (
      <Show when={this.editing === edit().id} fallback={span}>
        {this.editor(edit())}
      </Show>
    )
  }

  /** The control for `edit`:  a Spell UI input that fits the value. */
  private editor(edit: JsonEdit): JSX.Element {
    const label = this.translationForKey(edit.part === "key" ? "jsonEditKey" : "jsonEditValue")
    const part = this.partForName("editor")
    const ref = (host: HTMLElement) => this.watchEditor(host, edit)
    const { kind } = edit
    if (Array.isArray(kind)) {
      const options = kind.map((choice) => ({ value: choice, text: choice }))
      return (
        <ui-select
          class="edit"
          part={part}
          aria-label={label}
          options={options}
          value={plainText(edit.value)}
          ref={ref}
        />
      )
    }
    if (kind === "boolean") {
      return <ui-checkbox class="edit" part={part} aria-label={label} selected={edit.value === true} ref={ref} />
    }
    const shown = shownForEditing(edit)
    return (
      <ui-input
        class="edit"
        part={part}
        aria-label={label}
        type={INPUT_TYPES[kind]}
        step={kind === "number" ? "any" : kind === "datetime" ? "1" : undefined}
        value={shown}
        spellcheck={false}
        style={`--edit-chars: ${editChars(shown)}`}
        ref={ref}
      />
    )
  }

  /**
   * Follow an editor:  Enter or leaving it keeps the edit, Escape drops it.
   * - A checkbox or a pick list keeps a change at once
   *   (`ui-changed`, which a translated tag sends under its own name:  the editors are always `ui-*` tags).
   * - Focuses it once its family has drawn it.
   */
  private watchEditor(host: EditorHost, edit: JsonEdit) {
    const keep = () => this.commitEdit(edit, valueFromEditor(host, edit))
    host.addEventListener("keydown", (event) => {
      if (event.key === "Enter") keep()
      else if (event.key === "Escape") this.editing = undefined
      else return
      event.preventDefault()
      event.stopPropagation()
    })
    // a text field grows with its text as it's typed
    host.addEventListener("input", () =>
      host.style.setProperty("--edit-chars", String(editChars(plainText(host.value))))
    )
    host.addEventListener("focusout", (event) => {
      const next = event.relatedTarget as Node | null
      if (next && (next === host || host.contains(next))) return
      keep()
    })
    // a controlled change is sent before the element takes it:  its detail holds the new value
    const keepChosen = (event: Event) => {
      const { selected, value } = (event as CustomEvent<{ selected?: boolean; value?: unknown }>).detail
      this.commitEdit(edit, edit.kind === "boolean" ? !!selected : plainText(value))
    }
    if (Array.isArray(edit.kind) || edit.kind === "boolean") host.addEventListener("ui-changed", keepChosen)
    // once drawn, and its value shown:  focus it, its text selected to type over
    E.afterSolidUpdate(() => {
      void Promise.resolve(host.ready).then(() =>
        E.beforeNextPaint(() => {
          host.focus()
          host.shadowRoot?.querySelector<HTMLInputElement>("input:not([type=checkbox])")?.select()
        })
      )
    })
  }

  /** Keep an edit:  a key renamed, or a value replaced;  `NO_CHANGE` just ends it. */
  @E.untracked
  private commitEdit(edit: JsonEdit, next: unknown) {
    if (this.editing !== edit.id) return
    this.editing = undefined
    if (next === NO_CHANGE) return
    const current = this.value
    const { at } = edit
    let changed: unknown
    if (edit.part === "value") {
      if (Object.is(next, valueAt(current, at))) return
      changed = setAt(current, at, next)
    } else {
      const oldKey = at[at.length - 1] as string
      const newKey = String(next)
      const parent = valueAt(current, at.slice(0, -1)) as Record<string, unknown>
      if (!newKey || newKey === oldKey || Object.hasOwn(parent, newKey)) return
      changed = renameAt(current, at, newKey)
      // what was open under the old key stays open under the new one
      const from = pathOf(at)
      const to = pathOf([...at.slice(0, -1), newKey])
      const toggled = new Map<string, boolean>()
      for (const [path, open] of this.toggled) {
        toggled.set(path === from || path.startsWith(from + SEP) ? to + path.slice(from.length) : path, open)
      }
      this.toggled = toggled
    }
    this.keepsToggles = true
    this.content = JSON.stringify(changed, null, 2) ?? ""
  }

  ////////////////
  // ## Clicks
  ////////////////

  /** A click waiting to see if it's the start of a double-click (`editable`). */
  private pendingClick: E.CancelablePromise<unknown> | undefined

  /**
   * A key, value or closed line was clicked:  `act()` (send `ui-navigating`, or open it),
   * unless it's part of a double-click, an edit or a selection.
   * - `editable`:  it waits a moment, so a double-click's first click does nothing.
   */
  @E.untracked
  private clicked(event: MouseEvent, act: () => void) {
    if (event.detail > 1 || this.editing || hasTextSelected()) return
    this.pendingClick?.cancel()
    if (!this.editable) return act()
    this.pendingClick = E.after(DOUBLE_CLICK_SECONDS, act)
    this.pendingClick.catch(() => {})
  }

  ////////////////
  // ## Helpers
  ////////////////

  /**
   * `text` as data:  its `value`, or its `error` when it isn't JSON;  neither for empty text.
   * - NEVER throws.
   */
  static parsedFrom(text: string): ParsedJson {
    if (!text.trim()) return {}
    try {
      return { value: JSON.parse(text) }
    } catch (error) {
      return { error }
    }
  }
}

/** The vocabulary's attribute getters, typed (see "Attributes" in `UIComponent`). */
export interface UIJson extends E.AttributeValues<typeof jsonVocabulary> {}

/** A `value` set by script, as it was given:  wrapped, so `undefined` is a value too. */
export type GivenJson = {
  /** The data, the very object set. */
  value: unknown
}

/** A `<ui-json>`'s text, parsed. */
export type ParsedJson = {
  /** The data. */
  value?: unknown
  /** Why the text isn't JSON:  `JSON.parse()`'s `SyntaxError`. */
  error?: unknown
}

/** `ui-navigating`'s detail:  the member clicked, by its path from the top (`[]`:  the top value itself). */
export type JsonNavigateDetail = {
  /** the keys from the top value down to the member */
  path: Path
  /** its key (an array member's:  its index);  the top value's:  `undefined` */
  key: Key
  /** its value, as it is (an empty object or array too:  one with members opens instead) */
  value: unknown
  /** what was clicked */
  part: JsonPart
}

/** The controls `editable` shows:  `editors` names one per key (`UIJson.editorKindFor()`). */
export const JSON_EDITOR_KINDS = ["text", "number", "date", "datetime", "boolean", "json"] as const

/** A control `editable` shows:  one of `JSON_EDITOR_KINDS`, or a pick list of these choices. */
export type JsonEditorKind = (typeof JSON_EDITOR_KINDS)[number] | string[]

/** A key's or value's place in the data. */
type Key = string | number | undefined
type Path = (string | number)[]
type JsonPart = "key" | "value"

/** A piece of text in a closed preview:  its class (`key`, `string` ...) and text. */
type Token = readonly [string, string]

/** A member shown in a closed preview:  its path, and its pieces. */
type PreviewMember = {
  /** the keys from the closed line's value down to it */
  at: Path
  /** its key (an object's member), `: `, then its value:  an object or array, with its own members */
  pieces: PreviewPiece[]
}

/** A piece of a closed preview:  text, or a member. */
type PreviewPiece = Token | PreviewMember

/** An object or array with members:  whether it's open, and opening or closing it (`branch`:  everything inside). */
type Opens = {
  isOpen: () => boolean
  toggle: (branch: boolean) => void
}

/** A key or value being edited. */
type JsonEdit = {
  /** its path's string, `EDIT_SEP`, its part */
  id: string
  part: JsonPart
  at: Path
  kind: JsonEditorKind
  /** the key, or the value, before the edit */
  value: unknown
}

/** An editor's element:  a `<ui-input>`, `<ui-select>` or `<ui-checkbox>`. */
type EditorHost = HTMLElement & { value?: unknown; selected?: boolean; ready?: Promise<void> }

/** Copy's icons:  outline, as an example's code button is a line drawing;  the check at the same weight. */
const COPY_ICON = "clipboard outline"
const COPIED_ICON = "check circle outline"
/** The quotes toggle's icon:  an opening quote mark. */
const QUOTES_ICON = "quote-left"
/** How many characters a closed object or array shows at least;  and before it's measured. */
const PREVIEW_MIN = 24
const PREVIEW_CHARS = 90
/** How long a string runs in a closed object or array before it's cut. */
const PREVIEW_STRING = 32
/** Joins a path's keys:  no JSON key holds it in practice, and a collision only shares an open state. */
const SEP = "\u0001"
/** Ends a closing row's path, in `rows`. */
const END = "\u0003"
/** Joins a path and its part in an edit's id. */
const EDIT_SEP = "\u0002"
/** How long a click on an `editable` outline waits for a second one, in seconds. */
const DOUBLE_CLICK_SECONDS = 0.3
/** An edit that changes nothing. */
const NO_CHANGE = Symbol("no change")
/** An ISO date, `2026-11-18`. */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
/** An ISO date and time, `2026-11-18T10:00`, with seconds, fractions and a zone if it likes. */
const ISO_DATE_TIME = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?)(\.\d+)?(Z|[+-]\d{2}:\d{2})?$/
/** The `<ui-input>` type for each kind of text editor. */
const INPUT_TYPES = {
  text: "text",
  number: "number",
  date: "date",
  datetime: "datetime-local",
  boolean: "text",
  json: "text"
} as const satisfies Record<Exclude<JsonEditorKind, string[]>, string>

/** The editors' families, loaded the first time something is edited:  most outlines are only read. */
function loadEditors(): Promise<unknown> {
  return Promise.all([
    import("spell/ui/components/ui-input"),
    import("spell/ui/components/ui-select"),
    import("spell/ui/components/ui-checkbox")
  ])
}

/** How many characters wide a text field is for `text`:  one spare, at least 4;  its sheet caps it at the line. */
function editChars(text: string): number {
  return Math.max(4, text.length + 1)
}

/** What an editor starts with. */
function shownForEditing({ part, kind, value }: JsonEdit): string {
  if (kind === "datetime") return ISO_DATE_TIME.exec(plainText(value))?.[1] ?? ""
  if (kind === "json" && part === "value") return scalarText(value)
  return plainText(value)
}

/** What an editor holds now, as the new key or value;  `NO_CHANGE` for nothing usable. */
function valueFromEditor(host: EditorHost, { part, kind, value }: JsonEdit): unknown {
  if (kind === "boolean") return !!host.selected
  const text = plainText(host.value)
  if (part === "key") return keyFromText(text)
  if (Array.isArray(kind) || kind === "text") return text
  if (kind === "json") return readLoose(text)
  if (!text) return NO_CHANGE
  if (kind === "number") return Number.isFinite(Number(text)) ? Number(text) : NO_CHANGE
  if (kind === "datetime") {
    // keep the old value's form:  seconds, and its zone
    const [, wall = "", , zone = ""] = ISO_DATE_TIME.exec(plainText(value)) ?? []
    const hasSeconds = wall.length > 16
    const next = hasSeconds && text.length === 16 ? text + ":00" : hasSeconds ? text.slice(0, 19) : text.slice(0, 16)
    return next + zone
  }
  return text
}

/**
 * Text typed as a key, as the key it means;  `NO_CHANGE` when that leaves nothing.
 * - Read as JSON when it is a JSON string (`"name"` is `name`), else the text itself, trimmed.
 */
function keyFromText(text: string): unknown {
  const read = readLoose(text.trim())
  const key = typeof read === "string" ? read : text.trim()
  return key || NO_CHANGE
}

/** A key or scalar as plain text:  a string as it is, `""` for nothing, anything else as JSON. */
function plainText(value: unknown): string {
  if (typeof value === "string") return value
  if (value === null || value === undefined) return ""
  return JSON.stringify(value) ?? ""
}

/** Is text selected on the page?  A click that ends a selection isn't a click on what it's over. */
function hasTextSelected(): boolean {
  const selection = window.getSelection()
  return !!selection && !selection.isCollapsed && !!selection.toString()
}

function isContainer(value: unknown): value is object {
  return typeof value === "object" && value !== null
}

/**
 * A value as its JSON shows it:  what its own `toJSON()` gives, when it has one, as `JSON.stringify()` reads it;
 * else the value itself.
 * - So an object that keeps its data out of its own fields shows all of it, as Copy writes it:
 *   a Spell thing, its whole record (`$type` and every property), not just the fields it holds itself;
 *   a date, its text.
 * - Tracked as that `toJSON()` is:  a thing's shown again when a property changes.
 */
function shownOf(value: unknown): unknown {
  if (!isContainer(value) || Array.isArray(value)) return value
  const toJSON = (value as { toJSON?: unknown }).toJSON
  return typeof toJSON === "function" ? toJSON.call(value) : value
}

/** An object's or array's members, as `[key, value]`, as its JSON shows them (`shownOf()`);  anything else has none. */
function entriesOf(given: unknown): [string, unknown][] {
  const value = shownOf(given)
  if (!isContainer(value)) return []
  if (Array.isArray(value)) return value.map((item, index) => [String(index), item])
  return Object.entries(value)
}

/** A scalar's class:  `string`, `number`, `boolean`, `null`. */
function scalarKind(value: unknown): string {
  if (typeof value === "string") return "string"
  if (typeof value === "number") return "number"
  if (typeof value === "boolean") return "boolean"
  return "null"
}

function scalarText(value: unknown): string {
  return value === undefined ? "null" : (JSON.stringify(value) ?? "")
}

/** A key as shown:  `"type"`;  without quotes, `type` (JSON5:  a key that isn't a name keeps them). */
function keyText(key: string, quotes: boolean): string {
  return quotes || !/^[A-Za-z_$][\w$]*$/.test(key) ? JSON.stringify(key) : key
}

/** A path's string, as `toggled` keys it. */
function pathOf(at: Path): string {
  return at.map((key) => SEP + key).join("")
}

/** Text typed into a `json` editor:  JSON if it reads as JSON, else the text itself. */
function readLoose(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

function valueAt(value: unknown, at: Path): unknown {
  let item = value
  for (const key of at) {
    const shown = shownOf(item)
    item = isContainer(shown) ? (shown as Record<string | number, unknown>)[key] : undefined
  }
  return shownOf(item)
}

/** `value` with the member at `at` replaced:  copies along the path, the rest shared. */
function setAt(given: unknown, at: Path, next: unknown): unknown {
  if (!at.length) return next
  const value = shownOf(given)
  const [key, ...rest] = at
  const child = setAt((value as Record<string | number, unknown>)[key!], rest, next)
  if (Array.isArray(value)) return value.map((item, index) => (index === key ? child : item))
  return { ...(value as object), [key!]: child }
}

/** `value` with the key at `at` renamed, in its place. */
function renameAt(value: unknown, at: Path, newKey: string): unknown {
  const parentPath = at.slice(0, -1)
  const oldKey = at[at.length - 1]
  const parent = valueAt(value, parentPath) as Record<string, unknown>
  const renamed = Object.fromEntries(Object.entries(parent).map(([key, item]) => [key === oldKey ? newKey : key, item]))
  return setAt(value, parentPath, renamed)
}

function isToken(piece: PreviewPiece): piece is Token {
  return Array.isArray(piece)
}

/**
 * A closed object or array as pieces:  `[ 1, 2, 3, ... ]`, `{ "a": 1, "b": { "c": 2 }, ... }`.
 * - Each member shown is a `PreviewMember`, with its path below `value`;  the rest is text (`Token`).
 * - Nested values closed too, two levels down;  past that `{ ... }` / `[ ... ]`.
 * - Cut once it's about `budget` long;  the first member stays however long, and the CSS ellipsis cuts it.
 */
function previewPieces(value: object, budget: number, quotes: boolean): PreviewPiece[] {
  const top: PreviewPiece[] = []
  // `...` and the closing bracket must fit too
  let left = budget - 4
  const push = (pieces: PreviewPiece[], kind: string, text: string) => {
    pieces.push([kind, text])
    left -= text.length
  }
  const walk = (item: object, nest: number, at: Path, pieces: PreviewPiece[]) => {
    const isArray = Array.isArray(item)
    const entries = entriesOf(item)
    const [open, close] = isArray ? ["[", "]"] : ["{", "}"]
    if (!entries.length) return push(pieces, "punct", open + close)
    if (nest >= 2) return push(pieces, "punct", `${open} ... ${close}`)
    push(pieces, "punct", open + " ")
    for (let index = 0; index < entries.length; index++) {
      // a member that runs past the line is taken back, `...` in its place
      const mark = pieces.length
      const leftAtMark = left
      if (index) push(pieces, "punct", ", ")
      const [key, given] = entries[index]!
      const child = shownOf(given)
      const member: PreviewMember = { at: [...at, isArray ? index : key], pieces: [] }
      pieces.push(member)
      if (!isArray) {
        push(member.pieces, "key", keyText(key, quotes))
        push(member.pieces, "punct", ": ")
      }
      if (isContainer(child)) walk(child, nest + 1, member.at, member.pieces)
      else {
        let text = scalarText(child)
        if (typeof child === "string" && text.length > PREVIEW_STRING) text = text.slice(0, PREVIEW_STRING - 2) + '…"'
        push(member.pieces, scalarKind(child), text)
      }
      if (left < 0 && index) {
        pieces.length = mark
        left = leftAtMark
        return push(pieces, "punct", `, ... ${close}`)
      }
    }
    push(pieces, "punct", " " + close)
  }
  walk(value, 0, [], top)
  return top
}
