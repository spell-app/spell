import { UI as SpellUI, type ModalOptions } from "spell/ui"
import { uiReady } from "spell/app/app/solid/loadUI"
import type {
  AlertModalProps,
  ChoicesModalProps,
  ChooserModalProps,
  ConfirmModalProps,
  PromptModalProps
} from "spell/app/app/solid/modals"

import { openChoices } from "./Choices"
import { openChooser } from "./Chooser"

/**
 * The app's dialogs, behind `editor.alert()` / `confirm()` / `prompt()` / `promptForNumber()` / `choose()` /
 * `askWithChoices()`:  `spell-ui`'s `UI.modals` for the first four, `<Chooser>` for `choose()`,
 * `<Choices>` for `askWithChoices()`.
 * - Each builds its own `<ui-modal>` in `<body>` and removes it once hidden:  no `editor.modals` stack, no root
 *   component to mount.  Several at once stack in the top layer, newest on top.
 * - Each waits for `uiReady` first:  `UI.modals` throws until `<ui-modal>` has registered its provider.
 * - `editor` reaches these through a DYNAMIC `import()`, so `editor.ts` stays free of Solid and `spell-ui`.
 * - Props map onto `UI.modals`' options:  `header` => `title`, `ok` / `cancel` => `okText` / `cancelText`, `danger` => `okColor: "negative"`,
 *   `defaultValue` => `value`.
 * - Every dialog has a close ✕ in its corner, which cancels (`closable`, on unless a caller says `false`).
 */

////////////////
// ## Dialogs
////////////////

/** One OK button;  always resolves `undefined`. */
export async function alert(props: string | AlertModalProps): Promise<undefined> {
  const options = modalOptions(props)
  await uiReady
  await SpellUI.modals.alert(options)
  return undefined
}

/** Resolves `true` for OK, `false` for Cancel or Escape. */
export async function confirm(props: string | ConfirmModalProps): Promise<boolean> {
  const options = modalOptions(props)
  await uiReady
  return SpellUI.modals.confirm(options)
}

/**
 * One input field;  resolves its text on OK, `undefined` on Cancel / Escape or when it's empty.
 * - `type` / `inputProps` go to its input;  OK waits while the input is invalid (e.g. below `min`).
 */
export async function prompt(props: string | PromptModalProps): Promise<string | undefined> {
  const field = asProps(props)
  const options = {
    ...modalOptions(field),
    value: field.defaultValue,
    inputType: field.type,
    inputAttributes: field.inputProps
  }
  await uiReady
  const value = await SpellUI.modals.prompt(options)
  return value || undefined
}

/**
 * As `prompt()`, with `type: "number"` and `step: 1` unless given.
 * - Resolves the TEXT, e.g. `"42"`, as its signature always said.
 *   NOTE: the React form resolved a NUMBER once the user had typed (`parseFloat`), against that signature.
 */
export function promptForNumber(props: string | PromptModalProps): Promise<string | undefined> {
  const field = asProps(props)
  return prompt({ type: "number", ...field, inputProps: { step: 1, ...field.inputProps } })
}

/** Resolves the chosen value (an array with `multiple`), or `undefined` on Cancel -- see `<Chooser>`. */
export function choose(props: ChooserModalProps): Promise<unknown> {
  return openChooser(props)
}

/** Resolves the chosen answer's `value`, or `undefined` on Escape -- see `<Choices>`. */
export function askWithChoices<Value extends string>(props: ChoicesModalProps<Value>): Promise<Value | undefined> {
  return openChoices(props)
}

////////////////
// ## Helpers
////////////////

/** A bare `message` string as props. */
function asProps<P extends AlertModalProps>(props: string | P): P {
  return (typeof props === "string" ? { message: props } : props) as P
}

/** Our props as `UI.modals`' options. */
function modalOptions(props: string | ConfirmModalProps): ModalOptions {
  const { message, header, ok, cancel, danger, closable } = asProps<ConfirmModalProps>(props)
  return {
    message,
    title: header,
    okText: ok,
    cancelText: cancel,
    okColor: danger ? "negative" : undefined,
    closable
  }
}
