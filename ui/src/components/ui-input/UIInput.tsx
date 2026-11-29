import { Show } from "solid-js"
import type { JSX } from "@solidjs/web"

import { E, UIT } from "spell/ui/core"
import { F } from "spell/ui/forms"
import { inputVocabulary } from "./UIInput.en"
import { InputFallback } from "./UIInput.fallback"
import { TextControl } from "./TextControl"
import { LABEL_CLASSES, type CommonAttributes, type LabelPlace, type Vocabulary } from "./UIInput.types"

import labelCSS from "spell/ui/components/ui-label/UILabel.css?inline"
import inputCSS from "./UIInput.css?inline"

/****************
 * ### `DOMInputElement`
 * The `<ui-input>` in the page:  a native input's members its component answers.
 * - `showPicker()`:  opens the inner native input's picker, as `HTMLInputElement.showPicker()` does.
 * - `files`:  a `file` input's files.
 * - Above the component:  its `elementSetup` reads this class while the component is defined.
 ****************/
export class DOMInputElement extends F.DOMFormControl<UIInput> {
  /** A `file` input's chosen files, in the order picked;  empty for any other type. */
  get files(): readonly File[] {
    return this.component?.files ?? []
  }

  /**
   * Open its picker, as a native input's `showPicker()`:  a `file` input's dialog, a `date`'s calendar ...
   * - The browser opens it only from a person's click or key, as natively.
   * - throws as the native one does:  `NotAllowedError` without that click, `InvalidStateError` while disabled
   */
  showPicker(): void {
    this.component?.showPicker()
  }
}

/****************
 * ### `UIInput`
 * The component behind `<ui-input>`:  a one-line text field.
 *
 * - Its shadow DOM:  `<div class="ui … input" part="input">` around a native `<input part="control">`,
 *   with the optional joined label, action buttons and icon box, in the order `UIInput.css` documents.
 * - A form control (see `TextControl`):  its value, native constraints + `rules`, reset, a disabled fieldset.
 * - `type` passes through to the native input.
 *   `file` submits the chosen `File`s (one `FormData` entry each), and script can't set its value, as natively;
 *   `folder` makes it pick whole folders.
 * - `showPicker()` opens the native input's picker from script (`DOMInputElement`):
 *   `<ui-uploader>` opens its file dialog that way.
 *   `percent` is ours (epic `language` P34):  a number field for a part of a whole, see `isPercent`.
 * - `clearable` (on by default for `type="search"`):  an `x` at its end while it has text (`F.ClearButton`);
 *   a click empties it as typing would (`ui-typed`, then `ui-changed`), and puts the focus back in it.
 * - `type="search"`:  its icon at its start, a magnifying glass unless it names one,
 *   as every search field's (Owen, 2026-11-24, epic `editor` T169);  the clear `x` and a `shortcut`'s keys at its end.
 * - `shortcut="mod+F"`:  those keys focus it while it shows on screen (`F.FieldShortcut`),
 *   drawn at its end with `<ui-keys>` while it's empty (the clear `x` takes their place once there's text).
 * - Enter submits the form, as in a native field ("implicit submission"):
 *   it clicks the form's first submit button, else calls `requestSubmit()`.
 *   The native input can't do it itself:  inside a shadow root, it belongs to no form.
 ****************/
export class UIInput extends TextControl<Vocabulary> {
  @E.proto static vocabulary = inputVocabulary
  @E.protoMerged static elementSetup = {
    styleSheets: { label: labelCSS, input: inputCSS },
    Fallback: InputFallback,
    DOMElement: DOMInputElement,
    // `loading`:  a spinner in place of its icon
    loading: "its own"
  } satisfies Partial<E.ElementSetup>

  /** Which slots have light-DOM children (`label`, `action`, `icon`). */
  readonly slots = new E.SlotContent(this.domElement)

  ////////////////
  // ## The label
  ////////////////

  /** Where the joined label goes, if there is one:  a percent's `%` at its end, unless it says otherwise. */
  get labelPlace(): LabelPlace | undefined {
    const { labeled } = this
    if (labeled === "corner" || labeled === "left corner") return "corner"
    if (!labeled && !this.label && !this.slots.hasContent(this.slotForName("label"))) {
      return this.isPercent ? "end" : undefined
    }
    return labeled === "right" ? "end" : "start"
  }

  /** The glyph of a corner label (its `label` is an icon name). */
  readonly cornerGlyph = new E.IconGlyph({
    owner: this,
    name: () => (this.labelPlace === "corner" ? this.label : undefined)
  })

  ////////////////
  // ## The action
  ////////////////

  /** Where the action slot goes, if anything is in it. */
  get actionPlace(): "start" | "end" | undefined {
    const { action } = this
    if (!action && !this.slots.hasContent(this.slotForName("action"))) return undefined
    return action === "left" ? "start" : "end"
  }

  ////////////////
  // ## The icon
  ////////////////

  /** The icon it shows:  its `icon`, else a search field's magnifying glass. */
  get iconName(): string | undefined {
    return this.icon || (this.type === "search" ? UIT.SEARCH_ICON : undefined)
  }

  /** Where its icon goes:  its `icon-position`;  a search field's always at its start, as every search field's. */
  get iconSide(): string | undefined {
    return this.type === "search" ? UIT.LEFT : this.iconPosition
  }

  /** Shows the icon box:  an icon, or the spinner. */
  get hasIconBox(): boolean {
    return !!this.iconName || this.slots.hasContent(this.slotForName("icon")) || !!this.loading
  }

  /** The glyph of its icon (`iconName`). */
  readonly iconGlyph = new E.IconGlyph({ owner: this, name: () => this.iconName })

  ////////////////
  // ## Clearing
  ////////////////

  /** Does it offer a clear button?  `clearable`, written;  else only `type="search"`. */
  get isClearable(): boolean {
    const written = this.attributes.clearable
    if (written == null) return this.type === "search"
    return E.Converters.boolean(written)
  }

  /** Shows the clear button:  clearable, with text, and someone could change it. */
  get showsClear(): boolean {
    return (
      this.isClearable && this.value !== "" && !this.isFileInput && !this.isDisabled && !this.readonly && !this.loading
    )
  }

  /**
   * Empty the field as someone typing would:  `ui-typed`, then `ui-changed`;  then focus it.
   * - A `ui-typed` handler that sets `value` again wins, as when typing (`requestChange()`).
   */
  @E.untracked
  clear(originalEvent?: Event) {
    if (this.value === "") return
    const applied = this.requestChange("value", "", () => this.send("ui-typed" as never, { value: "", originalEvent }))
    if (!applied) E.afterSolidUpdate(() => this.syncControl())
    this.send("ui-changed" as never, { value: this.value, originalEvent })
    this.focus()
  }

  /** The clear button's click. */
  private readonly onClear = (event: MouseEvent) => this.clear(event)

  ////////////////
  // ## Shortcut
  ////////////////

  /** Shows its `shortcut`'s keys:  while it's empty, and could take them. */
  get showsShortcut(): boolean {
    return !!this.shortcut && this.value === "" && !this.isFileInput && !this.isDisabled
  }

  /** Its `shortcut` focuses it, while it shows:  listening only while it has one and is in the page. */
  @E.onChange("isConnected", "shortcut")
  protected onShortcutChanged(isConnected: boolean, shortcut: string | undefined) {
    if (isConnected && shortcut) return F.FieldShortcut.listen(this)
  }

  /** Its `shortcut` was pressed:  focus it, its text selected to type over. */
  @E.untracked
  focusFromShortcut() {
    this.control?.focus()
    this.control?.select()
  }

  ////////////////
  // ## Percent
  ////////////////

  /**
   * `type="percent"`:  a number field for a part of a whole, kept as its fraction (epic `language` P34).
   * - Its value is the fraction, `0.18`, as Spell keeps a percent;  the field shows and takes `18`, a `%` label at its end.
   * - `min`, `max` and `step` are in what it shows:  `min="0" step="1"`.
   * - The native control is a `number` one.
   */
  get isPercent(): boolean {
    return this.type === "percent"
  }

  /** A percent shows its fraction times 100:  `0.18` => `18`. */
  protected shownFor(value: string): string {
    if (!this.isPercent || value === "" || Number.isNaN(Number(value))) return value
    return String(Number((Number(value) * 100).toFixed(10)))
  }

  /** A percent's fraction, from what it shows:  `18` => `0.18`. */
  protected valueFor(shown: string): string {
    if (!this.isPercent || shown === "" || Number.isNaN(Number(shown))) return shown
    return String(Number((Number(shown) / 100).toFixed(12)))
  }

  ////////////////
  // ## Files
  ////////////////

  /** `type="file"`? */
  get isFileInput(): boolean {
    return this.type === "file"
  }

  /** Files chosen in a `file` input. */
  @E.state accessor files: readonly File[] = []

  /**
   * Open the native input's picker (`DOMInputElement.showPicker()`).
   * - A browser with no `showPicker()` gets a click on the input instead, which opens a file dialog.
   * - throws as the native one does
   */
  @E.untracked
  showPicker() {
    const control = this.control as HTMLInputElement | undefined
    if (!control) return
    if (typeof control.showPicker === "function") control.showPicker()
    else control.click()
  }

  /** `folder`:  the native input picks folders (the browser's `webkitdirectory`). */
  protected get folderMode(): Record<string, unknown> {
    return this.isFileInput && this.folder ? { webkitdirectory: "" } : {}
  }

  /** A file input's value set to `""` (by script) forgets its files, as a native one does:  so they can be picked again. */
  @E.onChange("value")
  protected onFileValueCleared() {
    if (this.isFileInput && this.value === "") this.forgetFiles()
  }

  /** Forget the chosen files, in the native input too, which only script can empty. */
  @E.untracked
  private forgetFiles() {
    if (this.control?.value) this.control.value = ""
    if (this.files.length) this.files = []
  }

  /** Files submit themselves:  one entry per file. */
  protected formSubmission(value: E.FieldValue, name: string | undefined): string | File | FormData | null {
    if (!this.isFileInput) return super.formSubmission(value, name)
    const files = this.files
    if (!name || !files.length) return null
    const data = new FormData()
    for (const file of files) data.append(name, file)
    return data
  }

  /** Also clears a file input's chosen files, which only script can. */
  onFormReset() {
    super.onFormReset()
    this.forgetFiles()
  }

  /**
   * `change`:  a file input's value and files arrive here too.
   * - A `ui-changed` handler that empties it (`value = ""`, to pick the same file again) forgets them at once:
   *   the value is back where it started before any effect runs, so `onFileValueCleared()` never sees it change.
   */
  private readonly onFileOrChange = (event: Event) => {
    if (!this.isFileInput) return this.onChange(event)
    const control = event.currentTarget as HTMLInputElement
    this.files = [...(control.files ?? [])]
    this.requestChange("value", control.value, () => true)
    this.onChange(event)
    if (this.value === "") this.forgetFiles()
  }

  ////////////////
  // ## Classes and constraints
  ////////////////

  protected classValue(name: E.AttributeName<Vocabulary>): unknown {
    // a percent's own `%` is a right label
    if (name === "labeled")
      return this.labelPlace ? this.labeled || (this.labelPlace === "end" ? "right" : true) : false
    if (name === "action") return this.actionPlace ? this.action || true : false
    if (name === "icon-position") return this.hasIconBox ? this.iconSide : undefined
    return super.classValue(name)
  }

  protected get extraClass(): string | undefined {
    const extra = [this.hasIconBox && this.iconSide !== UIT.LEFT ? UIT.ICON : "", this.isFileInput ? "file" : ""]
    return extra.filter(Boolean).join(" ") || undefined
  }

  protected get constraints(): Record<string, unknown> {
    return {
      required: this.required,
      pattern: this.pattern,
      min: this.min,
      max: this.max,
      step: this.step,
      minlength: this.minlength,
      maxlength: this.maxlength,
      multiple: this.multiple,
      accept: this.accept
    }
  }

  ////////////////
  // ## Rendering
  ////////////////

  render(): JSX.Element {
    return (
      <div class={this.rootClass} part={this.partForName("input")}>
        <Show when={this.labelPlace === "start"}>{this.labelBox()}</Show>
        <Show when={this.actionPlace === "start"}>
          <slot name={this.slotForName("action")} />
        </Show>
        <input
          ref={(element) => this.drawnControl(element)}
          part={this.partForName("control")}
          type={this.isPercent ? "number" : (this.type ?? "text")}
          placeholder={this.placeholder}
          autocomplete={this.autocomplete as never}
          inputmode={this.inputmode}
          disabled={this.isDisabled}
          readonly={this.readonly}
          aria-busy={this.loading ? "true" : undefined}
          aria-keyshortcuts={F.FieldShortcut.ariaFor(this.shortcut)}
          {...this.constraints}
          {...this.folderMode}
          {...this.controlAria}
          {...this.staticControl}
          onInput={this.onInput}
          onChange={this.onFileOrChange}
          onFocus={this.onFocus}
          onBlur={this.onBlur}
          onKeyDown={this.onKeyDown}
        />
        {F.ClearButton.draw({
          shows: () => this.showsClear,
          label: () => this.translationForKey("inputClear"),
          part: this.partForName("clear"),
          onClear: this.onClear
        })}
        {F.FieldShortcut.draw({
          shows: () => this.showsShortcut,
          shortcut: () => this.shortcut,
          part: this.partForName("shortcut")
        })}
        <Show when={this.hasIconBox}>
          <span class={UIT.ICON} part={this.partForName("icon")}>
            <slot name={this.slotForName("icon")}>{this.iconGlyph.svg}</slot>
          </span>
        </Show>
        <Show when={this.labelPlace === "end"}>{this.labelBox()}</Show>
        <Show when={this.labelPlace === "corner"}>
          <span
            class={this.labeled === "left corner" ? E.ClassBuilder.withPhrases(LEFT_CORNER_LABEL) : CORNER_LABEL}
            part={this.partForName("label")}
            aria-hidden="true"
          >
            <span class={UIT.ICON}>
              <slot name={this.slotForName("label")}>{this.cornerGlyph.svg}</slot>
            </span>
          </span>
        </Show>
        <Show when={this.actionPlace === "end"}>
          <slot name={this.slotForName("action")} />
        </Show>
      </div>
    )
  }

  /** The joined label box, around the `label` slot / shorthand. */
  private labelBox(): JSX.Element {
    return (
      <span class={LABEL_CLASSES} part={this.partForName("label")}>
        <slot name={this.slotForName("label")}>{this.label ?? (this.isPercent ? PERCENT_SIGN : undefined)}</slot>
      </span>
    )
  }

  ////////////////
  // ## Submitting
  ////////////////

  /** Enter submits the form, as a native field would. */
  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== UIT.Key.enter || event.isComposing || event.defaultPrevented) return
    const form = this.domElement.form
    if (!form) return
    event.preventDefault()
    this.isTouched = true
    const submitter = [...form.elements].find(UIInput.isSubmitter) as HTMLElement | undefined
    if (submitter) submitter.click()
    else form.requestSubmit()
  }

  /**
   * A form's default button:
   * a native submit button, or a `<ui-button type="submit">` (form-associated, so in `form.elements`).
   * - STATIC:  pure, a `find()` predicate.
   * - `instanceof` is safe here:  a key handler, which the static render never reaches.
   */
  private static isSubmitter(element: Element): boolean {
    if (element instanceof HTMLButtonElement || element instanceof HTMLInputElement) {
      return element.type === "submit" && !element.disabled
    }
    return element.getAttribute("type") === "submit" && !element.matches(":disabled")
  }
}
/** The vocabulary getters, typed;  `TextControl` types the shared ones, and owns `value`. */
export interface UIInput extends Omit<E.AttributeValues<Vocabulary>, keyof CommonAttributes | "value"> {}

/** A percent's label, when it names none (`isPercent`). */
const PERCENT_SIGN = "%"

/** Class words of a `labeled="corner"` label (`UIInput.css`). */
const CORNER_LABEL = "ui corner label"

/** Class words of a `labeled="left corner"` label. */
const LEFT_CORNER_LABEL = "ui left corner label"
