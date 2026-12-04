import { Show } from "solid-js"
import { isServer, type JSX } from "@solidjs/web"

import { E, UIT } from "spell/ui/core"
import { formVocabulary } from "./UIForm.en"
import statePanesCSS from "spell/ui/elements/StatePanes.css?inline"
import { FormBinding } from "./FormBinding"
import { FormFields } from "./FormFields"
import type { DOMFieldElement } from "./UIField"
import { ERROR, FIELD_SELECTOR, FormStateFlags, type Field } from "./UIForm.types"

import formCSS from "./UIForm.css?inline"

/****************
 * ### `DOMFormElement`
 * The DOM element of `<ui-form>`, as `HTMLFormElement` is `<form>`'s:
 * it adds the form's script API (`validate()`, `isValid()`, `reset()`, `clear()`, `values`, `nativeForm`),
 * each handed to the component.
 *
 * - Before the component exists, it answers as an empty form:  valid, no values, no native form.
 * - `DOMElement` checks its members against the attributes' property names;  none of these is one.
 * - Above the component:  its `elementSetup` reads this class while the component is defined.
 ****************/
export class DOMFormElement extends E.DOMElement<UIForm> {
  /** Validate every field, show prompts and states;  true when valid. */
  validate(): boolean {
    return this.component?.validateFields() ?? true
  }

  /** The same verdict as `validate()`, showing nothing. */
  isValid(): boolean {
    return this.component?.isValid() ?? true
  }

  /** The native form's reset (controls back to their starting values), then prompts cleared. */
  reset() {
    this.component?.reset()
  }

  /** Every control emptied (text `""`, checkboxes unchosen), then prompts cleared. */
  clear() {
    this.component?.clear()
  }

  /**
   * `apply="on save"`:  the held edits land in the bound `value`, after every field validates.
   * - `ui-applying` (cancelable), then `ui-applied`.
   * - True when they landed.
   */
  save(): boolean {
    return this.component?.save() ?? false
  }

  /**
   * `apply="on save"`:  drop the held edits.
   * - `ui-cancelling` (cancelable), then `ui-cancelled`.
   * - True when dropped.
   */
  cancel(): boolean {
    return this.component?.cancel() ?? false
  }

  /** Every field's value, by name (Fomantic's `get values`). */
  get values(): UIT.FormValues {
    return this.component?.values ?? {}
  }

  /** The `<form>` it works with, if any. */
  @E.untracked
  get nativeForm(): HTMLFormElement | undefined {
    return this.component?.nativeForm
  }
}

/****************
 * ### `UIForm`
 * The component behind `<ui-form>`:  a form's look and its VALIDATION, over a NATIVE form.
 * - Its look:  `<div class="ui … form" part="form"><slot></slot></div>`.
 *
 * - Why not a form of its own:
 *   a form-associated control belongs to the nearest `<form>` ANCESTOR in its own tree.
 *   - So a `<form>` in this shadow root would never own the slotted controls.
 *   - And a custom element can't BE a form.
 *   - So `<ui-form>` works with a light-DOM `<form>`:  one slotted INSIDE it (`<ui-form><form>…`, preferred),
 *     else the one AROUND it (`<form><ui-form>…`).
 *   - It never creates or moves one:  frameworks own that DOM.
 *   - Without any, it still validates (`validate()`, `validate="on leave | immediately"`), but nothing submits.
 *
 * - SIDE EFFECT:  sets `noValidate` on that form while connected (restored after),
 *   so the browser's bubbles don't pre-empt Fomantic's prompts;
 *   constraint validation still counts (see `FormFields.errors()`).
 *
 * - Submit (in the capture phase, on the form):  every field validates.
 *   - Invalid:  the prompts, the `error` state, `ui-save-failed`, and focus on the first invalid field (`error-focus`);
 *     plus `preventDefault()` and `stopImmediatePropagation()`,
 *     so the page's own submit handlers never see an invalid form, as natively.
 *   - Valid:  the cancelable `ui-saving` (cancelled => no native submission).
 *
 * - Prompts:  each field's first control's `<ui-field>` (`:state(field)`) gets `showErrors()`.
 *   - Failing controls get `aria-invalid="true"` (removed when they pass).
 *   - A field that shows an error validates again as it changes, whatever `validate` says.
 *   - `validate`, when fields validate:
 *     - `on save` (the default):  on submit and `save()`
 *     - `on leave`:  also as the cursor leaves a field
 *     - `immediately`:  also as one changes
 *   - Each field's rules:  the form's `rules` for it, plus its `<ui-field rules>`.
 *
 * - `ui-valid` / `ui-invalid` fire per field validated.
 * - The script API (`values`, `validate()`, `isValid()`, `reset()`, `clear()`) is the DOM element's, `DOMFormElement`.
 *
 * - `prevent-leaving`:  a `beforeunload` guard while the values differ from those at connect, reset or success.
 *
 * - `value`:  the form is BOUND to that object (`FormBinding`).
 *   - each named control shows its property, and writes it back as the person changes it
 *   - a control inside a `<ui-repeat>` row binds to that row's item instead
 *   - live both ways, for anything Solid follows (signals, reactive members, spell's objects)
 *   - after a reset or a clear, the object takes the controls' values
 *   - a LIST of things binds each control to all of them:  the value they agree on, else blank and `mixed`
 *   - each field writes when its `<ui-field apply>` says:  `immediately`, `delayed` after a pause, or `on leave`
 *   - `apply="on leave"`:  every field without an `apply` of its own writes `on leave`:
 *     as the cursor leaves it, or Enter is pressed in it
 *   - a value that fails validation is never written
 *   - `apply="on save"`:  edits are held (`:state(changed)`) until `save()`, and `cancel()` drops them
 *   - without it, nothing is bound:  the form works as it always has
 * - `debug`:  below the content, a captioned box whose `<pre part="debug">` shows, redrawn as they change:
 *   - the bound `value` as JSON (its `toJSON()` counts)
 *   - else `values`
 *   - Why the box and caption:  bare JSON under a form reads as page text, and gets missed.
 *
 * - Static server render (`spell/ui/static`):  a `<form>` slotted inside it MERGES into the root,
 *   which becomes `<form class="ui … form">` with the author's attributes (`mergedForm`).
 *   - That's Fomantic's own markup, so the form's rules reach its fields and messages,
 *     and the page still submits natively.
 *   - A form around it stays as it is.
 ****************/
export class UIForm extends E.UIComponent<typeof formVocabulary> {
  @E.proto static vocabulary = formVocabulary
  // `Partial`:  the property (`UIProperty`) and the editor (`UIPropertyEditor`) extend it
  @E.protoMerged static elementSetup: Partial<E.ElementSetup> = {
    styleSheets: { statePanes: statePanesCSS, form: formCSS },
    DOMElement: DOMFormElement,
    delegatesFocus: false,
    // `disabled`:  unusable, the default;  the root also says `inert` itself, for the static render
    // `loading`:  Fomantic's veil, its content inert
    loading: "its own",
    // `error`:  its error pane in place of its content (`StatePanes`)
    error: "its own"
  } satisfies Partial<E.ElementSetup>

  /** Its loading and error panes, in place of its content while it loads or once it failed (`E.StatePanes`). */
  readonly panes = new E.StatePanes({ owner: this, part: (name) => this.partForName(name as never) })

  /** A pane stands in for its content:  `:state(state-pane)`, so its own veil goes (`reset.css`). */
  @E.cssState("state-pane")
  get showsStatePane(): boolean {
    return !!this.panes.showing
  }

  /** Controls, values, labels, errors. */
  readonly fields = new FormFields({ domElement: this.domElement, form: () => this.nativeForm })

  /** The controls bound to `value`. */
  private readonly binding = new FormBinding({
    domElement: this.domElement,
    fields: this.fields,
    form: {
      isHolding: () => this.apply === ON_SAVE,
      fieldApply: () => (this.apply === ON_LEAVE ? { mode: ON_LEAVE } : undefined),
      canWrite: (control) => this.passes(control),
      onHeldChange: () => {
        this.hasHeldChanges = this.binding.hasHeld
        this.onHeldChanged()
      },
      writesItself: (target, name, value) => this.writesItself(target, name, value),
      onWrite: (write) => this.onWritten(write)
    }
  })

  /** Fields showing an error now. */
  private readonly fieldsShowingErrors = new Set<string>()

  /** Values at connect / reset / success, for `prevent-leaving`. */
  private savedValues = ""

  /** Validation deferred to after the controls settle, by field. */
  private readonly fieldsAwaitingCheck = new Set<string>()

  /**
   * Server render only:  attributes of the author's `<form>` merged into the root, `undefined` when there's none.
   * - SIDE EFFECT:  unwraps that form in the DOM element's light DOM, so its children fill the root's slot.
   */
  private readonly mergedForm = isServer ? UIForm.unwrapForm(this.domElement) : undefined

  ////////////////
  // ## State and classes
  ////////////////

  /** The last submit / `validate()` failed:  `error` shows. */
  @E.state accessor lastCheckFailed = false

  /** `error` after a failed submit, else the attribute. */
  private get shownState(): UIT.FormState | undefined {
    return this.lastCheckFailed ? ERROR : this.state
  }

  /** `:state(error)`, `:state(info)` ...:  the state shown. */
  protected cssStates() {
    return FormStateFlags.of(this.shownState)
  }

  /** `:state(fluid)`:  in a `<ui-stack>`'s row, it takes the room left (`UIStack.css`;  epic `language` P35). */
  @E.cssState("fluid")
  get isFluid(): boolean {
    return !!this.fluid
  }

  /** `:state(changed)`:  `apply="on save"` holds edits, not saved yet. */
  @E.cssState("changed")
  @E.state
  accessor hasHeldChanges = false

  /** Always `:state(root)`. */
  @E.cssState("root")
  get isRoot(): boolean {
    return true
  }

  protected classValue(name: E.AttributeName<typeof formVocabulary>): unknown {
    if (name === "state") return this.shownState
    return super.classValue(name)
  }

  /** `stack-with`'s class (`UIT.StackClasses`):  sets the switch its rows stack by. */
  protected get extraClass(): string | undefined {
    return UIT.StackClasses.classFor(this.stackWith)
  }

  ////////////////
  // ## Rendering
  ////////////////

  render(): JSX.Element {
    if (this.mergedForm) return this.formRoot(this.mergedForm)
    return (
      <div
        class={this.rootClass}
        part={this.partForName("form")}
        inert={this.disabled || this.loading}
        aria-busy={this.loading ? "true" : undefined}
      >
        {this.panes.content()}
        {this.panes.draw()}
        {this.debugBox()}
      </div>
    )
  }

  /** `debug`'s box:  the bound object (or `values`) as JSON, below the content;  a subclass draws it too. */
  protected debugBox(): JSX.Element {
    return (
      <Show when={this.debug}>
        <figure class="debug">
          <figcaption>{this.debugCaption}</figcaption>
          <pre part={this.partForName("debug")}>{this.debugText}</pre>
        </figure>
      </Show>
    )
  }

  /** Server render:  the root as the author's `<form>`, its attributes kept, its class after ours. */
  private formRoot(attributes: Record<string, string>): JSX.Element {
    const { class: authorClass, ...rest } = attributes
    return (
      <form
        {...rest}
        class={[this.rootClass, authorClass]}
        part={this.partForName("form")}
        inert={this.disabled || this.loading}
        aria-busy={this.loading ? "true" : undefined}
      >
        <slot />
      </form>
    )
  }

  ////////////////
  // ## The native form
  ////////////////

  /** The native form it works with (`findForm()`). */
  @E.state accessor nativeForm: HTMLFormElement | undefined = undefined

  /** The DOM element holds `value` as the scope its controls bind to (`FormBinding.hold()`). */
  onMount() {
    FormBinding.hold(this.domElement, () => this.value)
    return super.onMount()
  }

  /**
   * While connected:  find the native form (and again as the subtree changes),
   * and listen for the page leaving;  returns their undo.
   * - Its own `MutationObserver`, not `@watches`:  it watches only while connected.
   */
  @E.whileConnected
  protected watchForm() {
    // oxlint-disable-next-line spell-ui/no-mutation-observer -- only while connected:  `@E.watches` lasts the element's whole life
    const observer = new MutationObserver(() => this.onContentChanged())
    observer.observe(this.domElement, { childList: true, subtree: true })
    this.findForm()
    window.addEventListener("beforeunload", this.onBeforeUnload)
    E.afterSolidUpdate(() => this.saveValues())
    return () => {
      this.nativeForm = undefined
      observer.disconnect()
      window.removeEventListener("beforeunload", this.onBeforeUnload)
    }
  }

  /** A `ui-*` element inside became a form value once drawn (a segmented `<ui-menu name>`):  bind it. */
  @E.on("ui-form-value")
  protected onFormValueReady() {
    this.onContentChanged()
  }

  /** Controls came or went:  find the native form again, bind what's new, redraw `debug`. */
  @E.untracked
  private onContentChanged() {
    this.findForm()
    if (this.isBound) this.binding.update()
    this.changeCount++
  }

  /** The native form:  one inside, else the one around. */
  @E.untracked
  private findForm() {
    const form = this.domElement.querySelector("form") ?? this.domElement.parentElement?.closest("form") ?? undefined
    if (form !== this.nativeForm) this.nativeForm = form
  }

  /** A native form to work with:  `noValidate` on, its submit and reset listened to;  all undone when it goes. */
  @E.onChange("nativeForm")
  protected onNativeFormChanged(form: HTMLFormElement | undefined) {
    if (!form) return undefined
    const noValidate = form.noValidate
    form.noValidate = true
    form.addEventListener("submit", this.onSubmit, { capture: true })
    form.addEventListener("reset", this.onReset)
    return () => {
      form.noValidate = noValidate
      form.removeEventListener("submit", this.onSubmit, { capture: true })
      form.removeEventListener("reset", this.onReset)
    }
  }

  ////////////////
  // ## The bound object (`value`) and `debug`
  ////////////////

  /** Bound:  `value` is an object to show and edit. */
  get isBound(): boolean {
    return FormBinding.isObject(this.value)
  }

  /** Bind the controls while bound and connected;  let go of them when either ends. */
  @E.onChange("isBound", "isConnected")
  protected onBindingChanged(isBound: boolean, connected: boolean) {
    if (!isBound || !connected || isServer) return undefined
    this.binding.update()
    return () => this.binding.stop()
  }

  /** Bumped a microtask after every change, and as controls come and go:  `debug` redraws. */
  @E.state private accessor changeCount = 0

  /** `debug`'s caption:  what the JSON is, the bound object or the form's `values`. */
  private get debugCaption(): string {
    return this.translationForKey(this.isBound ? "formDebugBound" : "formDebugValues")
  }

  /**
   * What `debug` shows:  the bound `value` as JSON (an object's own `toJSON()` counts), else `values`.
   * - Tracked:  the JSON reads every property it shows, so a reactive object redraws it as it changes.
   * - `changeCount` covers the rest (a plain object, `values` read from the DOM).
   */
  private get debugText(): string {
    const { value } = this
    const shown = this.changeCount >= 0 && FormBinding.isObject(value) ? value : this.values
    try {
      return JSON.stringify(shown, null, 2)
    } catch (error) {
      return String(error)
    }
  }

  ////////////////
  // ## Script API (the DOM element's:  `DOMFormElement`)
  ////////////////

  /** Validate every field, show the results;  true when all pass. */
  validateFields(): boolean {
    return !Object.keys(this.validateAll()).length
  }

  /** Validate and show every field, set the failed state;  errors by field. */
  private validateAll(): Record<string, string[]> {
    const errors = this.check("show")
    this.lastCheckFailed = !!Object.keys(errors).length
    return errors
  }

  /** Would every field pass?  Shows nothing. */
  isValid(): boolean {
    return !Object.keys(this.check("silently")).length
  }

  /** The native reset, then prompts and states cleared. */
  @E.untracked
  reset() {
    const form = this.nativeForm
    if (form) form.reset()
    else {
      for (const control of this.fields.controls()) UIForm.resetControl(control)
      E.afterSolidUpdate(() => this.binding.writeAll())
    }
    this.clearErrors()
  }

  /** Every control emptied, prompts and states cleared;  a bound object takes the empty values. */
  clear() {
    for (const control of this.fields.controls()) UIForm.clearControl(control)
    this.clearErrors()
    E.afterSolidUpdate(() => this.binding.writeAll())
  }

  /** Every field's value, by name;  read from the DOM, untracked. */
  get values(): UIT.FormValues {
    return this.fields.values()
  }

  /** Validate, then land the held edits (`DOMFormElement.save()`). */
  @E.untracked
  save(): boolean {
    this.binding.flushWaiting()
    if (!this.validateFields()) return false
    const detail: UIT.FormSaveDetail = { changes: this.binding.changes, value: this.value }
    if (!this.send("ui-applying", detail)) return false
    this.binding.saveHeld()
    this.send("ui-applied", detail)
    this.onSucceeded()
    E.afterSolidUpdate(() => this.saveValues())
    return true
  }

  /** Drop the held edits (`DOMFormElement.cancel()`). */
  @E.untracked
  cancel(): boolean {
    const detail: UIT.FormCancelDetail = { changes: this.binding.changes }
    if (!this.send("ui-cancelling", detail)) return false
    this.binding.dropHeld()
    this.clearErrors()
    this.send("ui-cancelled", detail)
    return true
  }

  ////////////////
  // ## Validating
  ////////////////

  /**
   * Validate every field;  errors by field.
   * - `"show"`:  prompts, `aria-invalid` and per-field events too.
   *   The caller focuses the first invalid field.
   * - `"silently"`:  the verdict alone.
   */
  private check(mode: CheckMode): Record<string, string[]> {
    const fields = this.fields.fields()
    const values = this.fields.values(fields)
    const labels = this.fields.labels(fields)
    const rules = this.rulesFor(fields)
    const errors: Record<string, string[]> = {}
    for (const field of fields) {
      const messages = this.fields.errors({ field, rules, values, labels })
      if (messages.length) errors[field.identifier] = messages
      if (mode === "show") this.show({ field, messages, values })
    }
    return errors
  }

  /** Validate ONE field now and show it. */
  private checkField(identifier: string) {
    const fields = this.fields.fields()
    const field = fields.find((candidate) => candidate.identifier === identifier)
    if (!field) return
    const values = this.fields.values(fields)
    const labels = this.fields.labels(fields)
    const messages = this.fields.errors({ field, rules: this.rulesFor([field]), values, labels })
    this.show({ field, messages, values })
    if (!this.fieldsShowingErrors.size && this.lastCheckFailed) this.lastCheckFailed = false
  }

  /** Would `control`'s field pass now?  Shows nothing:  the binding writes only a value that passes. */
  @E.untracked
  private passes(control: Element): boolean {
    const field = this.fields.fields().find((candidate) => candidate.controls.includes(control))
    if (!field) return true
    const fields = this.fields.fields()
    const values = this.fields.values(fields)
    const labels = this.fields.labels(fields)
    return !this.fields.errors({ field, rules: this.rulesFor([field]), values, labels }).length
  }

  /**
   * The rules for `fields`:  the form's `rules`, plus each field's `<ui-field rules>` (after the form's own for it).
   * - A field's rules are its first control's `<ui-field>`'s.
   */
  private rulesFor(fields: readonly Field[]): UIT.FormRules | undefined {
    const formRules = this.formRules
    let rules: UIT.FormRules | undefined = formRules
    for (const { identifier, controls } of fields) {
      const field = UIForm.fieldElementFor(controls)
      const own = [field?.rules, field?.schemaRules].flatMap((rules) =>
        rules ? (Array.isArray(rules) ? rules : [rules]) : []
      )
      if (!own.length) continue
      const ownList = own as E.ValidationRule[]
      const theirs = formRules?.[identifier]
      rules = { ...rules, [identifier]: UIForm.joinRules(theirs, ownList) }
    }
    return rules
  }

  /**
   * A form's rules for a field, then a field's own after them.
   * - STATIC:  pure.
   */
  private static joinRules(theirs: UIT.FormFieldRules | undefined, own: E.ValidationRule[]): UIT.FormFieldRules {
    if (theirs === undefined) return own
    if (typeof theirs === "object" && !Array.isArray(theirs) && "rules" in theirs) {
      return { ...theirs, rules: [...theirs.rules, ...own] }
    }
    return [...(Array.isArray(theirs) ? theirs : [theirs as E.ValidationRule]), ...own]
  }

  /** Show `messages` for a field (or clear it), and dispatch `ui-valid` / `ui-invalid`. */
  private show({ field: { identifier, controls }, messages, values }: ShownField) {
    UIForm.fieldElementFor(controls)?.showErrors?.(messages)
    for (const control of controls) {
      if (messages.length) control.setAttribute("aria-invalid", "true")
      else if (control.getAttribute("aria-invalid") === "true") control.removeAttribute("aria-invalid")
    }
    if (messages.length) this.fieldsShowingErrors.add(identifier)
    else this.fieldsShowingErrors.delete(identifier)
    this.onFieldChecked({ identifier, controls }, messages)
    const value = values[identifier]
    if (messages.length) {
      const detail: UIT.FormInvalidDetail = { field: identifier, value, errors: messages, values }
      this.send("ui-invalid", detail)
    } else {
      const detail: UIT.FormValidDetail = { field: identifier, value, values }
      this.send("ui-valid", detail)
    }
  }

  /** A field was validated and shown:  for a subclass (the property editor tells the field's group);  nothing here. */
  protected onFieldChecked(_field: Field, _messages: readonly string[]) {}

  /** Held edits came or went (`hasHeldChanges`):  for a subclass;  nothing here. */
  protected onHeldChanged() {}

  /** The controls whose edits are held (`apply="on save"`). */
  protected get heldControls(): readonly Element[] {
    return this.binding.heldControls
  }

  /** A submit or a save passed validation:  for a subclass (the property editor tells its groups);  nothing here. */
  protected onSucceeded() {}

  /**
   * Write `value` to `target` itself, in place of the plain set:  for a subclass (the property editor's `writer`).
   * - `true` when it did;  here, never.
   */
  protected writesItself(_target: object, _name: string, _value: unknown): boolean {
    return false
  }

  /** A control's value was written to its things:  for a subclass (`ui-changed`, "on change" rules);  nothing here. */
  protected onWritten(_write: { control: Element; name: string; value: unknown; things: readonly object[] }) {}

  /** Forget every prompt, `aria-invalid` and the failed state. */
  private clearErrors() {
    for (const identifier of this.fieldsShowingErrors) {
      const field = this.fields.field(identifier)
      if (!field) continue
      UIForm.fieldElementFor(field.controls)?.showErrors?.([])
      for (const control of field.controls) control.removeAttribute("aria-invalid")
    }
    this.fieldsShowingErrors.clear()
    this.lastCheckFailed = false
    E.afterSolidUpdate(() => this.saveValues())
  }

  /** The `rules` property, as an object;  fresh, so a `validate()` right after `el.rules = …` sees the new rules. */
  private get formRules(): UIT.FormRules | undefined {
    const { rules } = this
    return rules && typeof rules === "object" && !Array.isArray(rules) ? (rules as UIT.FormRules) : undefined
  }

  /** Validate `identifier` once the controls have settled (their value and validity land on a microtask). */
  private checkFieldSoon(identifier: string) {
    if (this.fieldsAwaitingCheck.has(identifier)) return
    this.fieldsAwaitingCheck.add(identifier)
    E.soon(() => {
      this.fieldsAwaitingCheck.delete(identifier)
      this.checkField(identifier)
    })
  }

  /** Remember the values now. */
  private saveValues() {
    this.savedValues = JSON.stringify(this.values)
  }

  ////////////////
  // ## Handlers
  ////////////////

  /** Submit:  validate everything first, see the class doc. */
  @E.untracked
  private readonly onSubmit = (event: Event) => {
    this.binding.flushWaiting()
    const errors = this.validateAll()
    if (Object.keys(errors).length) {
      event.preventDefault()
      event.stopImmediatePropagation()
      const detail: UIT.FormFailureDetail = { values: this.values, errors, originalEvent: event }
      this.send("ui-save-failed", detail)
      if (this.errorFocus) this.focusFirst(Object.keys(errors))
      return
    }
    const detail: UIT.FormSuccessDetail = { values: this.values, originalEvent: event }
    if (!this.send("ui-saving", detail)) event.preventDefault()
    else {
      this.saveValues()
      this.onSucceeded()
    }
  }

  /** Native reset:  prompts go once the controls have reset, and a bound object takes their values. */
  private readonly onReset = () => {
    E.afterSolidUpdate(() => {
      this.clearErrors()
      this.binding.writeAll()
    })
  }

  /**
   * A control changed (a light-DOM control's native `change` / `input`, an element's `ui-changed`):
   * - write it back to `value` and redraw `debug`, both a microtask later
   * - validate it for `validate="immediately"`, or while it shows an error
   */
  @E.on("change")
  @E.on("input")
  @E.on("ui-changed")
  protected onControlChanged(event: Event) {
    this.binding.onChange(event)
    E.afterSolidUpdate(() => this.changeCount++)
    const identifier = this.identifierFor(event)
    if (!identifier) return
    if (this.fieldsShowingErrors.has(identifier) || this.validate === IMMEDIATELY) this.checkFieldSoon(identifier)
  }

  /**
   * A control lost focus:
   * - write it back if its field writes `on leave`
   * - validate it for `validate="on leave"`
   */
  @E.on("focusout")
  protected onFocusOut(event: FocusEvent) {
    this.binding.onLeave(event)
    if (this.validate !== ON_LEAVE) return
    const identifier = this.identifierFor(event)
    if (identifier) this.checkFieldSoon(identifier)
  }

  /** Enter in a control:  write it back if its field writes `on leave`, as leaving it would. */
  @E.on("keydown")
  protected onKeyDown(event: KeyboardEvent) {
    this.binding.onEnter(event)
  }

  /** `prevent-leaving`:  ask while the values changed. */
  @E.untracked
  private readonly onBeforeUnload = (event: BeforeUnloadEvent) => {
    if (!this.preventLeaving) return
    if (JSON.stringify(this.values) === this.savedValues) return
    event.preventDefault()
  }

  /**
   * Field identifier of the control an event came from:  the first control at or above its `target`.
   * - `target` is already retargeted to the form's tree:  typing into a `<ui-input>` gives the `<ui-input>`.
   */
  private identifierFor(event: Event): string | undefined {
    const fields = this.fields.fields()
    for (let node = event.target as Element | null; node && node !== this.domElement; node = node.parentElement) {
      const field = fields.find((candidate) => candidate.controls.includes(node!))
      if (field) return field.identifier
    }
    return undefined
  }

  /** Focus the first control of the first of `identifiers`, in document order. */
  private focusFirst(identifiers: readonly string[]) {
    const field = this.fields.fields().find((candidate) => identifiers.includes(candidate.identifier))
    ;(field?.controls[0] as HTMLElement | undefined)?.focus()
  }

  /**
   * Server render:  unwrap the author's `<form>`, when it is the DOM element's only element child
   * (its children take its place).
   * - Returns its attributes, else `undefined`.
   * - STATIC:  it runs from a field initializer, before the instance is ready, and needs only the DOM element.
   */
  private static unwrapForm(domElement: Element): Record<string, string> | undefined {
    const [form, ...others] = domElement.children
    if (!form || others.length || form.localName !== "form") return undefined
    const attributes = Object.fromEntries([...form.attributes].map(({ name, value }) => [name, value]))
    form.replaceWith(...form.childNodes)
    return attributes
  }

  /**
   * The `<ui-field>` of a field's first control, if any:  where its prompt shows.
   * - STATIC:  pure, reads only the controls.
   */
  private static fieldElementFor(
    controls: readonly Element[]
  ): (DOMFieldElement & { rules?: unknown; schemaRules?: unknown }) | undefined {
    return (controls[0]?.closest(FIELD_SELECTOR) as DOMFieldElement | null) ?? undefined
  }

  /**
   * Put a control back to its starting value (no native form to reset it).
   * - STATIC:  works on the control alone, no instance state.
   */
  private static resetControl(control: Element) {
    if (control instanceof HTMLInputElement) {
      if (control.type === "checkbox" || control.type === "radio") control.checked = control.defaultChecked
      else control.value = control.defaultValue
    } else if (control instanceof HTMLTextAreaElement) control.value = control.defaultValue
    else if (control instanceof HTMLSelectElement) {
      for (const option of control.options) option.selected = option.defaultSelected
    } else (control as { component?: { formReset?(): void } }).component?.formReset?.()
  }

  /**
   * Empty a control.
   * - STATIC:  works on the control alone, no instance state.
   */
  private static clearControl(control: Element) {
    if (control instanceof HTMLInputElement) {
      if (control.type === "checkbox" || control.type === "radio") control.checked = false
      else control.value = ""
    } else if (control instanceof HTMLTextAreaElement) control.value = ""
    else if (control instanceof HTMLSelectElement) control.selectedIndex = -1
    else if ((control as { checkable?: string }).checkable)
      (control as unknown as { selected: boolean }).selected = false
    else {
      const element = control as unknown as { value: unknown }
      element.value = Array.isArray(element.value) ? [] : ""
    }
  }
}

/** The vocabulary's attribute getters, typed (see "Attributes" in `UIComponent`). */
export interface UIForm extends E.AttributeValues<typeof formVocabulary> {}

/** `apply` / `validate` words the form acts on. */
const ON_SAVE = "on save"
const ON_LEAVE = "on leave"
const IMMEDIATELY = "immediately"

/** How `UIForm.check()` reports:  `"show"` prompts, states and events, or `"silently"` the verdict alone. */
type CheckMode = "show" | "silently"

/** What `UIForm.show()` shows:  one field's prompts. */
type ShownField = {
  /** The field checked. */
  field: Field
  /** Its prompts;  `[]` clears it. */
  messages: string[]
  /** Every field's value, for the events' `detail`. */
  values: UIT.FormValues
}
