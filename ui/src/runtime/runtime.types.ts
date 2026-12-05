/**
 * Shared types, constants and small error classes for `spell/ui/runtime`.
 * - The BOTTOM of the runtime's import graph:  every service imports it, it imports none of them.
 * - Runtime-light:  `import type` only (plus `package.json`'s `version`, a string, and util's `fetching`, which imports
 *   nothing), so the eager half (`load.ts`:  the `UI` accessor + `loadUI`, in every page's `core.js`) stays tiny and the
 *   service classes stay in the lazily loaded chunk.
 */

import type { Temporal } from "temporal-polyfill"

// The ONE package's version (epic `repo-split` P20):  `spell`'s own `package.json`.  Bundlers keep `version` alone.
import { version } from "spell/package.json"
import type { UIRuntime } from "./UIRuntime"

////////////////
// ## Runtime
////////////////

/**
 * Key the ONE runtime instance lives under on `globalThis`.
 * - `Symbol.for()` so two copies of `spell-ui` on one page (duplicate bundles, micro-frontends)
 *   find each other's runtime rather than fighting over shortcuts, overlays and scroll lock.
 */
export const RUNTIME_KEY = Symbol.for("spell-ui:runtime")

/**
 * Version of this runtime build:  `spell-ui`'s `package.json` `version`, inlined by the bundler.
 * - Compared when a second bundle finds an existing runtime, so mismatches warn in dev.
 * - Read from `package.json` rather than a `define` (`__PACKAGE_VERSION__` is SPELL's version in `app`'s build):
 *   every bundle that compiles `ui`'s source -- the lib, vitest, the site, `docs`, `brand`, `app` -- gets the right
 *   one with no config of its own.
 */
export const RUNTIME_VERSION = version

/** `globalThis` as seen by the runtime:  may hold the shared instance. */
export type RuntimeGlobal = typeof globalThis & {
  /** the shared runtime, once any bundle has created it */
  [RUNTIME_KEY]?: UIRuntime
}

/** Returned by every `register()` / `trap()` / `attach()` style call:  undoes it.  Safe to call twice. */
export type Disposer = () => void

/**
 * `@layer` order of the whole package, as `layers.css` declares it.
 * - Repeated at the top of any sheet the runtime builds itself, so a runtime sheet that happens to load
 *   before `layers.css` can't establish a different order.
 */
export const LAYER_ORDER = "@layer ui.reset, ui.tokens, ui.base, ui.components, ui.utilities, ui.theme, ui.app;"

/**
 * `display` values the services test an element's computed style for (`Focus`, `Transitions`, `Visibility`).
 * - `none`:  no box, and none inside;  `contents`:  no box of its own, but its children render.
 */
export const CssDisplay = { none: "none", contents: "contents" } as const
/** One of `CssDisplay`'s values, e.g. `"contents"`. */
export type CssDisplay = (typeof CssDisplay)[keyof typeof CssDisplay]

////////////////
// ## Browser
////////////////

/**
 * Feature flags from `UI.browser.supports`.
 * - Every flag is `false` outside a browser (SSR), so callers never need a separate environment check.
 * - Call sites branch on THESE, NEVER on user-agent checks -- see `AGENTS.md` "Platform".
 */
export type BrowserSupports = {
  /** CSS anchor positioning (`anchor-name`, `position-area`) */
  anchorPositioning: boolean
  /** `popover` attribute + `showPopover()` */
  popover: boolean
  /** `popover="hint"` -- tooltips that don't close `auto` popovers */
  popoverHint: boolean
  /** invoker commands:  `<button commandfor command>`, set from script as `commandForElement` */
  invokers: boolean
  /** `<dialog closedby="any">` -- light dismiss handled by the browser */
  dialogClosedBy: boolean
  /** `CloseWatcher` -- Escape AND Android back button close the top overlay */
  closeWatcher: boolean
  /** customizable `<select>` (`appearance: base-select`) */
  baseSelect: boolean
  /** `@container style(--x: 1)` */
  styleContainerQueries: boolean
  /** `@starting-style` */
  startingStyle: boolean
  /** `ElementInternals.states` -> `:state()` selectors */
  customStates: boolean
  /** `document.startViewTransition()` */
  viewTransitions: boolean
  /** native `Temporal` (else the polyfill plugs in -- see `I18n`) */
  temporal: boolean
  /** `interpolate-size: allow-keywords` -- animate to `height: auto` */
  interpolateSize: boolean
  /** `container-type: anchored` + `@container anchored(...)` -- style a positioned box by the fallback it landed on */
  anchoredQueries: boolean
  /** `field-sizing: content` -- a textarea that grows with its text by itself (`<ui-textarea grow>`;  else it measures) */
  fieldSizing: boolean
  /**
   * `navigator.mediaDevices.getDisplayMedia()` -- a picture of a screen, a window or a tab, the person picking it.
   * Desktop browsers only:  no iOS or Android browser has it.
   */
  screenCapture: boolean
}

////////////////
// ## Keyboard
////////////////

/**
 * Called when a registered chord is pressed.
 * - Return `false` to say "not mine after all":  dispatch continues to the next matching registration,
 *   and the event is NOT `preventDefault()`ed.
 */
export type KeyHandler = (event: KeyboardEvent) => void | boolean

/** Options for `Keyboard.register()`. */
export type KeyRegistrationOptions = {
  /** only fire when the event's composed path includes this element (e.g. the component's DOM element) */
  target?: EventTarget
  /** `preventDefault()` a handled event;  default `true` */
  preventDefault?: boolean
  /** `stopPropagation()` a handled event;  default `false` */
  stopPropagation?: boolean
  /** fire whatever scope is on top of the stack, e.g. an app-wide command palette shortcut */
  global?: boolean
  /** fire even when focus is in an `<input>` / `<textarea>` / contenteditable without a modifier */
  inEditable?: boolean
  /**
   * Sits over another registration of its chord ON PURPOSE:  its handler passes on (`false`) what isn't its own,
   * so the one under it gets that.
   * - e.g. a running program's ⌘Z over the editor's:  the program's history while it has the focus, else the editor's.
   * - So the keyboard doesn't warn that the chord is registered twice.
   */
  layered?: boolean
}

/** Scope at the bottom of `Keyboard`'s stack:  page-level shortcuts, active when no overlay is open. */
export const PAGE_SCOPE = "page"

////////////////
// ## Overlays
////////////////

/**
 * What kind of top-layer thing an overlay entry is;  sets defaults for the entry's other options.
 * - A union, not a set:  nothing lists or validates them.
 */
export type OverlayKind = "modal" | "flyout" | "popover" | "toast" | "dimmer" | "sidebar"

/**
 * Why `Overlays` asked an entry to dismiss itself.
 * - `escape`:  Escape key or `CloseWatcher` close request (Android back button)
 * - `outside`:  click that both started and ended outside the overlay
 * - `close-all`:  `Overlays.closeAll()`
 * - NOTE: kebab-case, not English words:  pages read them, as `ui-closing`'s `detail.reason` (`UIT.ModalCloseReason`).
 */
export type DismissReason = "escape" | "outside" | "close-all"

/**
 * An overlay registered with `Overlays.open()`.
 * - The component owns the entry object and passes the SAME object to `close()`.
 * - Defaults by `kind`:
 *   - `closeOnEscape`:  `true` except `toast`
 *   - `closeOnOutsideClick`:  `true` except `toast` (`<ui-modal>` sets its own, see `notes/runtime.md`)
 *   - `modal` (scroll lock + keyboard scope):  `true` for `modal` / `flyout` / `dimmer`
 */
export type OverlayEntry = {
  /** the element;  anything in its composed subtree counts as "inside" */
  element: Element
  /** sets defaults, see above */
  kind: OverlayKind
  /**
   * named pool:  only the topmost entry of each pool is checked for outside clicks.
   * - default `"default"`;  toasts use `"toast"` so a toast never steals a modal's outside click
   */
  pool?: string
  /** Escape / close request dismisses this entry when it's the topmost Escape-handling entry */
  closeOnEscape?: boolean
  /** a click outside dismisses this entry when it's the topmost entry in its pool */
  closeOnOutsideClick?: boolean
  /** lock page scroll while open (reference counted) */
  modal?: boolean
  /** restore focus to what had it before `open()`;  default `true` */
  restoreFocus?: boolean
  /** also counts as inside, e.g. the button that toggles a dropdown, so clicking it doesn't dismiss-then-reopen */
  anchor?: Element
  /**
   * Asked to dismiss.  The entry decides:  usually fire a cancelable `ui-closing`, then `Overlays.close(entry)`.
   * - NOTE: `Overlays` never closes an entry by itself;  it only asks.
   */
  onDismiss: (reason: DismissReason) => void | Promise<void>
}

/** Class on `<html>` while any `modal` overlay is open;  `Overlays` registers the rule that uses it. */
export const SCROLL_LOCK_CLASS = "ui-scroll-locked"

/**
 * Minimal `CloseWatcher` shape.
 * - Declared here because TypeScript's DOM lib doesn't ship it yet.
 */
export type CloseWatcherLike = EventTarget & {
  /** stop watching;  no further events */
  destroy(): void
}

/** `CloseWatcher` constructor, read off `globalThis` only when `UI.browser.supports.closeWatcher`. */
export type CloseWatcherConstructor = new (options?: { signal?: AbortSignal }) => CloseWatcherLike

////////////////
// ## Focus
////////////////

/** Which arrow keys move a `RovingTabindex`. */
export type RovingOrientation = "horizontal" | "vertical" | "both"

/** Options for `RovingTabindex.attach()`. */
export type RovingOptions = {
  /** default `"vertical"` */
  orientation?: RovingOrientation
  /** ArrowDown on the last item moves to the first;  default `true` */
  wrap?: boolean
  /** starting item, default the one with `tabindex="0"` or `aria-selected="true"`, else the first */
  activeIndex?: number
  /** called when arrows / Home / End / focus move the active item */
  onChange?: (item: HTMLElement, index: number) => void
  /** whose the items' `tabindex`es are;  default `"roving"`, the group's (`RovingTabindexMode`) */
  tabindex?: RovingTabindexMode
}

/**
 * Whose a roving group's `tabindex`es are:
 * - `"roving"`:  the group's, ONE tab stop that follows the arrows (menus, tabs)
 * - `"left alone"`:  the caller's;  the arrows only move focus (an accordion's titles, each a tab stop;
 *   a component that draws its own tab stop)
 */
export type RovingTabindexMode = "roving" | "left alone"

/** Items for a `RovingTabindex`:  a selector under the container, or a function for slotted / computed items. */
export type RovingItems = string | (() => HTMLElement[])

/** Anything `Focus.focusables()` can search. */
export type FocusRoot = Element | ShadowRoot | Document

////////////////
// ## Styles
////////////////

/** CSS source for `Styles.register()`:  text (built with `replaceSync`) or an already-built sheet. */
export type StyleSource = string | CSSStyleSheet

/** Options for `Styles.register()`. */
export type StyleRegisterOptions = {
  /** also push onto `document.adoptedStyleSheets` (once), e.g. `native.css`, `layers.css` */
  page?: boolean
  /**
   * `page` sheet that `ui.css` already carries (the foundation, typography, native):  left off the page when the
   * page links `ui.css` (`--ui-page-sheet: linked`), which would only double it.  Component page sheets
   * (`table`, `scroll-lock`) aren't in `ui.css` and always go on.
   */
  linked?: boolean
  /**
   * also adopt into EVERY component shadow root (after utilities, before the app stylesheet), now and as roots
   * appear:  themes, whose class-grammar overrides (`.ui.button`) must reach the markup inside components
   */
  shadow?: boolean
  /**
   * `page` sheet NO shadow root adopts, not even one that takes the page sheets (`adoptPageSheetsInto()`):
   * the token sheets' page parts, whose `@property` and `:root` rules do nothing inside a shadow root
   * (epic `solid-2-final` P3)
   */
  pageOnly?: boolean
}

/** `id` of the ONE app stylesheet components adopt -- see `notes/runtime.md`. */
export const APP_STYLESHEET_ID = "ui-app-stylesheet"

/**
 * The foundation sheets a shadow root takes only when its family uses them, by what they hold
 * (epic `solid-2-final` P4):  every root takes the rest (layers, reset).
 * - `colors`, `sizes`:  the colour and size remaps and utilities (`colors.shared.css`, `sizes.shared.css`)
 * - `utilities`:  `utilities.css`
 * - `animations`:  `animations.css`, also adopted into a root the first time `UI.transitions` animates a box in it
 * - Which families use which:  `RootSheets` (Spell UI's element core), from the vocabulary and `UIRoot.sheets.ts`.
 * - Their names in `UI.styles`.
 */
export const OPTIONAL_SHEETS = {
  colors: "colors-shared",
  sizes: "sizes-shared",
  utilities: "utilities",
  animations: "animations"
} as const

/** One of `OPTIONAL_SHEETS`' names. */
export type OptionalSheetName = (typeof OPTIONAL_SHEETS)[keyof typeof OPTIONAL_SHEETS]

/**
 * Name of the utilities sheet (`utilities.css`), adopted into a shadow root AFTER its component sheets.
 * - `Styles`' default `setUtilities()` list;  `UIRuntime` registers the sheet under it.
 */
export const UTILITIES_SHEET = OPTIONAL_SHEETS.utilities

/** Name of the animations sheet (`animations.css`) in `UI.styles`. */
export const ANIMATIONS_SHEET = OPTIONAL_SHEETS.animations

////////////////
// ## Transitions
////////////////

/**
 * The keyframe catalogue, ported from Fomantic's `transition` module.
 * - `animations.css` MUST provide keyframes for each, selected by `data-ui-animation`,
 *   e.g. `[data-ui-animation="fade-up in"]` -- see `Transitions`.
 * - Fomantic's multi-word names are kebab-cased so the attribute stays two tokens:
 *   `"fade up"` -> `fade-up`, `"horizontal flip"` -> `flip-horizontal`.
 * - NOTE: kebab-case, not English words:  pages and `animations.css` read them (`data-ui-animation`).
 */
export const AnimationNames = [
  // ### Appear / disappear -- run `in` or `out`
  "fade",
  "fade-up",
  "fade-down",
  "fade-left",
  "fade-right",
  "scale",
  "zoom",
  "drop",
  "browse",
  "browse-right",
  "fly",
  "fly-up",
  "fly-down",
  "fly-left",
  "fly-right",
  "slide-up",
  "slide-down",
  "slide-left",
  "slide-right",
  "swing-up",
  "swing-down",
  "swing-left",
  "swing-right",
  "flip-horizontal",
  "flip-vertical",
  // ### Attention -- run `static`, visibility unchanged
  "flash",
  "shake",
  "bounce",
  "tada",
  "pulse",
  "jiggle",
  "glow",
  "coin"
] as const

/** One name from the keyframe catalogue, see `AnimationNames`. */
export type AnimationName = (typeof AnimationNames)[number]

/**
 * Which way an animation runs:  the second word of `data-ui-animation`, so its spelling is published.
 * - `in`:  un-hides the element first
 * - `out`:  hides it (`hidden`, and `display: none` if CSS overrides `[hidden]`) once finished
 * - `static`:  attention animations (`shake`, `pulse` ...);  visibility unchanged
 * - A union, not a set:  nothing lists or validates them.
 */
export type AnimationDirection = "in" | "out" | "static"

/** Options for `Transitions.animate()`;  unset values come from `animations.css` tokens. */
export type AnimateOptions = {
  /** e.g. `200` (ms) or `"0.3s"`;  set as `--ui-animation-duration` on the element */
  duration?: number | string
  /** any CSS easing;  set as `--ui-animation-easing` on the element */
  easing?: string
}

////////////////
// ## I18n
////////////////

/**
 * English strings for the runtime and components -- the fallback pack every lookup ends at.
 * - `{name}` placeholders are filled by `I18n.t(key, params)`.
 * - Component-specific strings live in each component's vocabulary file;  these are the shared ones.
 */
export const EN_STRINGS = {
  close: "Close",
  cancel: "Cancel",
  ok: "OK",
  noResults: "No results found.",
  addItem: "Add {value}",
  loading: "Loading…",
  today: "Today",
  clear: "Clear",
  removeValue: "Remove {value}",
  selectAll: "Select all",
  more: "More",
  less: "Less",
  required: "Required",
  invalid: "Invalid value",
  failed: "Couldn't load this.",
  retry: "Try again"
} as const

/** A shared string key, or any string a component pack adds. */
export type I18nKey = keyof typeof EN_STRINGS | (string & {})

/** A locale's strings:  key -> text with optional `{name}` placeholders. */
export type StringPack = Partial<Record<I18nKey, string>>

/** Values for `{name}` placeholders in `I18n.t()`. */
export type I18nParams = Record<string, string | number>

/** How long `I18n.weekdays()` / `months()` names are:  `Intl`'s `weekday` / `month` styles, e.g. `"short"` ~== `Mon`. */
export type NameStyle = NonNullable<Intl.DateTimeFormatOptions["weekday"]>

/**
 * The `Temporal` namespace, as `UI.i18n.temporal` hands it out:  the browser's own, or `temporal-polyfill`'s.
 * - Typed by the polyfill (`temporal-spec`):  TypeScript's DOM lib has no Temporal yet.
 */
export type TemporalAPI = typeof Temporal

/** Package `I18n.loadTemporal()` falls back to;  named in `TemporalPolyfill`'s load error. */
export const TEMPORAL_POLYFILL = "temporal-polyfill"

////////////////
// ## Toasts / Modals
////////////////

/**
 * Options for `UI.toasts.show()`, Fomantic's `$.toast({...})` settings;  the toast component defines the rendering.
 * - Text is always set as TEXT, never parsed as HTML (Fomantic's `preserveHTML: false`).
 */
export type ToastOptions = {
  /** body text */
  message?: string
  /**
   * read the message as Markdown (headings, bold, lists, links), sanitized:  a `<ui-markdown sanitized>` in its body
   * - only a message with Markdown in it:  plain text is drawn exactly as without it (epic `language` P64)
   */
  markdown?: boolean
  /** bold first line */
  title?: string
  /** consequence word:  `"info"`, `"success"`, `"warning"`, `"error"`, `"neutral"` (default) */
  type?: string
  /**
   * Fomantic's `class`:  class words for the toast, e.g. `"success"`, `"inverted blue"`;  a consequence word
   * becomes `type`, a hue `color`, `inverted` stays a word
   * - every word is also kept on the `<ui-toast>` DOM element's `class`, so a page can theme this toast alone:
   *   `UI.toast({ class: "ready" })` + `ui-toast.ready { --ui-toast-background: ... }`
   */
  class?: string
  /** ms before auto-dismiss (default `3000`);  `0` keeps it until dismissed;  `"auto"` ~== reading time */
  displayTime?: number | "auto"
  /** e.g. `"bottom right"` (default), `"top right"`, `"bottom center"`, `"centered"` */
  position?: string
  /** explicit id, e.g. to replace an existing toast */
  id?: string
  /** icon:  `true` (default) for the type's own, an icon name, or `false` for none */
  showIcon?: boolean | string
  /** a progress bar counting the display time down, at the `"top"` or `"bottom"` */
  showProgress?: "top" | "bottom" | false
  /** the progress bar fills up instead of emptying */
  progressUp?: boolean
  /** pause the countdown while the pointer is over it;  default `true` (focus inside always pauses) */
  pauseOnHover?: boolean
  /** a close icon */
  closeIcon?: boolean
  /** a click anywhere on it closes it;  default `true`, off with a close icon or actions */
  closeOnClick?: boolean
  /** fixed width (Fomantic's 350px);  default `true` */
  compact?: boolean
  /** buttons below (or beside) the message */
  actions?: readonly ToastAction[]
  /** layout words of the actions:  `basic`, `left`, `attached`, `vertical`, `top`, `bottom` */
  classActions?: string
  /** new toasts go on top of the stack instead of below */
  newestOnTop?: boolean
  /** toasts at this position line up side by side */
  horizontal?: boolean
}

/** One button of `ToastOptions.actions`. */
export type ToastAction = {
  /** button text */
  text?: string
  /** icon name */
  icon?: string
  /**
   * class words, e.g. `"green"`, `"positive"`:  `.positive` / `.approve` / `.ok` approve, `.negative` / `.deny` /
   * `.cancel` deny
   */
  class?: string
  /** clicked;  return `false` to keep the toast open */
  click?: (event: MouseEvent) => void | boolean
}

/** What `UI.toasts.show()` returns. */
export type ToastHandle = {
  /** pass to `UI.toasts.dismiss()` */
  id: string
  /** resolves when the toast is gone */
  closed: Promise<void>
  /** the `<ui-toast>` element, when the provider renders one */
  element?: HTMLElement
}

/** What the toast component registers as `Toasts.provider`. */
export type ToastProvider = {
  /** render a toast */
  show(options: ToastOptions): ToastHandle
  /** remove a toast early */
  dismiss(id: string): void
}

/** Options for `UI.modals.confirm/alert/prompt/choose()`. */
export type ModalOptions = {
  /** header text */
  title?: string
  /** body text */
  message: string
  /**
   * the message's text size, Spell UI's size words:  `small`, `big`, `huge` ...;  default `medium`
   * - the message only:  the title and the buttons keep theirs
   */
  size?: string
  /**
   * read the message as Markdown (headings, bold, lists, links), sanitized:  `<ui-markdown sanitized>`
   * - only a message with Markdown in it:  plain text is drawn exactly as without it
   * - `alert()`, `confirm()` and `prompt()` (its message above its input, in its label)
   */
  markdown?: boolean
  /** approve button text;  default `I18n` `ok` */
  okText?: string
  /** deny button text;  default `I18n` `cancel` */
  cancelText?: string
  /** approve button's `color`;  default `primary`, e.g. `negative` for a step that throws something away */
  okColor?: string
  /** `prompt()` only:  initial input value */
  value?: string
  /** `prompt()` only:  the input's `type`, e.g. `"number"`;  default `"text"` */
  inputType?: string
  /**
   * `prompt()` only:  more attributes for its input (`min`, `max`, `step`, `placeholder` ...)
   * - `true` sets an empty attribute;  `false`, `null` and `undefined` leave it off
   * - OK (and Enter) won't close the dialog while the input is invalid, e.g. below its `min`
   */
  inputAttributes?: Record<string, string | number | boolean | null | undefined>
  /**
   * a close ✕ in its corner, which answers as Cancel and Escape do;  default on (Owen, epic `mockup` P24:
   * "by default ALL dialogs should have the close x");  `false` for a dialog that must be answered
   */
  closable?: boolean
  /**
   * the element the dialog is put in, so it wears the theme there:  a site's frame, which wears the site's theme
   * while the page around it wears another;  default `<body>` (and `<body>` when it isn't in the page)
   * - it still shows over the whole page (the top layer):  only the tokens it inherits change
   */
  within?: Element
}

/**
 * Options for `UI.modals.choose()`:  a dialog's, and its rows (epic `language` P66).
 * - Up to 20 rows:  a button each.  More:  a list that scrolls, with a search box above it.
 */
export type ChooseModalOptions = ModalOptions & {
  /** what's picked from, one row each */
  rows: readonly ChoiceRow[]
  /** pick several:  each row turns on and off, and OK picks them;  else a row picks itself, and the dialog closes */
  several?: boolean
  /** several:  the fewest that may be picked;  default 1 */
  least?: number
  /** several:  the most that may be picked;  default every row */
  most?: number
  /** how many rows show before the rows scroll;  default every button, or 10 of a list */
  shown?: number
}

/** One row of `UI.modals.choose()`. */
export type ChoiceRow = {
  /** its words */
  title: string
  /** a color to draw as a chip before them, Spell UI's hue name (`red`) or any CSS color */
  color?: string
}

/** What the modal component registers as `Modals.provider`. */
export type ModalProvider = {
  /** resolves `true` on approve, `false` on deny / dismiss */
  confirm(options: ModalOptions): Promise<boolean>
  /** resolves when acknowledged */
  alert(options: ModalOptions): Promise<void>
  /** resolves with the entered text, or `undefined` on deny / dismiss */
  prompt(options: ModalOptions): Promise<string | undefined>
  /** resolves with the positions of the rows picked, or `undefined` on deny / dismiss */
  choose(options: ChooseModalOptions): Promise<number[] | undefined>
}

////////////////
// ## Fetching
////////////////

// Moved down so a place can use them too (epic `data` P4):  by file, so `Api` itself stays in the lazy chunk.
export {
  ApiError,
  answerOf,
  fetchOk,
  fetchText,
  type ApiErrorCause,
  type ApiMethod,
  type ApiRequest,
  type ApiResponseType,
  type ApiUrlData,
  type FetchFailure
} from "spell/util/fetching"

////////////////
// ## Sources
////////////////

/** Text `UI.sources.load()` fetched. */
export type SourceText = {
  /** absolute URL it came from */
  url: string
  /** the body */
  text: string
  /** the response's `ETag`:  the version a save must match (`If-Match`) */
  etag?: string
  /** the response's `Content-Type`, e.g. `text/markdown` */
  type?: string
}

/** Options for `UI.sources.load()`. */
export type SourceLoadOptions = {
  /** skip the cache:  fetch again, and cache the new answer */
  fresh?: boolean
  /** caller's abort signal;  aborting rejects with an `AbortError` and drops the cache entry */
  signal?: AbortSignal
}

/** What `UI.sources.save()` hands its saver. */
export type SourceSaveRequest = {
  /** absolute, same-origin URL of the file */
  url: string
  /** the whole new text -- or, with `fragment`, the new markup of that one element */
  text: string
  /** version the text was edited from (`SourceText.etag`);  a saver sends it as `If-Match` */
  etag?: string
  /** `id` of the ONE element of an HTML page to replace, e.g. `<ui-include selector="#intro">` saving its part */
  fragment?: string
}

/** What a saver resolves with. */
export type SourceSaveResult = {
  /** the saved file's new version */
  etag?: string
}

/**
 * Writes text back to where it came from;  `UI.sources.saver`.
 * - `ui` ships none:  it can't know the server.  The page server's lives in `spell/server` (`SPELL_SERVER.saveFile`),
 *   registered by the docs runtime.
 * - MUST throw on failure:  a `SourceError` (`conflict` for a 409 / 412, `save` otherwise), or -- from code that
 *   can't import it (a page's classic script) -- any object with a `kind` of `SourceErrorKind`, a `message` and
 *   maybe a `status`.
 */
export type SourceSaver = (request: SourceSaveRequest) => Promise<SourceSaveResult>

/** What `UI.sources.saveInline()` hands its inline saver. */
export type InlineSaveRequest = {
  /** the DOM element whose own text it is, e.g. a `<ui-markdown>` holding a `<script type="text/markdown">` */
  element: Element
  /** its text as the page has it now, dedented (`LoadableComponent.inlineTextOf()`):  how it's found in the file */
  before: string
  /** its new text, dedented */
  text: string
}

/**
 * Writes an element's own text back into the page's file;  `UI.sources.inlineSaver`.
 * - `ui` ships none, as `SourceSaver`:  the docs pages' is `spell-ui-sources.js` (spell-epic's), on the page server.
 * - MUST throw on failure, as `SourceSaver`:  `conflict` when the text isn't in the file as `before` says.
 */
export type InlineSourceSaver = (request: InlineSaveRequest) => Promise<SourceSaveResult>

/**
 * Why loading or saving a source failed, as `SourceError.kind` and `ui-error`'s `detail.kind`.
 * - `load`:  the fetch failed or answered non-2xx
 * - `cross-origin`:  the URL is on another origin, so it was never fetched
 * - `file-protocol`:  the page is a `file://` page, which can't fetch its neighbours
 * - `save`:  the saver failed
 * - `conflict`:  the file changed since it was loaded (`If-Match` failed);  reload, then save again
 * - `no-saver`:  nothing registered `UI.sources.saver`
 * - `render`:  the text arrived but the element couldn't show it (bad markdown, unknown language ...)
 * - NOTE: kebab-case, not English words:  pages read them (`ui-error`'s `detail.kind`, a saver's thrown `{ kind }`),
 *   and the docs publish this spelling (AGENTS.md "Functions & types";  epic `wwod-spell-ui`, P3)
 */
export const SourceErrorKinds = [
  "load",
  "cross-origin",
  "file-protocol",
  "save",
  "conflict",
  "no-saver",
  "render"
] as const
/** One of `SourceErrorKinds`. */
export type SourceErrorKind = (typeof SourceErrorKinds)[number]

/** `cause` of a `SourceError`. */
export type SourceErrorCause = {
  /** why, see `SourceErrorKind` */
  kind: SourceErrorKind
  /** HTTP status, when a response said no */
  status?: number
  /** what failed underneath:  a network error, a saver's own throw, a language's failed `load()` */
  error?: unknown
}

/**
 * Thrown by `UI.sources` (and savers) when a source can't be loaded or saved;  `cause.kind` says why.
 * - `new SourceError("Sources.load():  <problem>;  <fix>", { cause: { kind, status, error } })`
 */
export class SourceError extends Error {
  declare cause: SourceErrorCause | undefined

  /** why, see `SourceErrorKind` */
  get kind() {
    return this.cause?.kind
  }

  /** HTTP status, when a response said no */
  get status() {
    return this.cause?.status
  }

  /**
   * `error`'s kind when it's a `SourceError` that has one, else `otherwise`:  the `ui-error` `detail.kind` of
   * whatever a load, render or save threw.
   */
  static kindFor(error: unknown, otherwise: SourceErrorKind): SourceErrorKind {
    return (error instanceof SourceError && error.kind) || otherwise
  }

  /** Is `value` a `SourceErrorKind`?  For one that arrives as data (a saver's thrown `{ kind }`). */
  static isKind(value: unknown): value is SourceErrorKind {
    return SourceErrorKinds.includes(value as SourceErrorKind)
  }
}
SourceError.prototype.name = "SourceError"

////////////////
// ## Code languages
////////////////

/** Event on `document` after `UI.code.register()`:  a `<ui-code>` waiting for that language highlights again. */
export const CODE_LANGUAGES_EVENT = "ui-languages-changed"

/**
 * A highlight.js language definition:  `(hljs) => Language` (highlight.js's own "language function").
 * - Typed loosely so `spell/ui/runtime` needn't import highlight.js's types:  `ui-code` hands it to `hljs.registerLanguage`.
 */
export type CodeGrammar = (hljs: any) => object

/** One coloured stretch of code from a `CodeHighlight` function;  offsets into the code, `kind` a highlight.js class. */
export type CodeSpan = {
  /** first character */
  start: number
  /** one past the last */
  end: number
  /** highlight.js scope, e.g. `keyword`, `string`, `title.function`:  coloured as `.hljs-<kind>` */
  kind: string
}

/** A highlighter of our own (not highlight.js):  the coloured stretches of `code`, in order, not overlapping. */
export type CodeHighlight = (code: string) => CodeSpan[] | Promise<CodeSpan[]>

/**
 * A whole drawing of some code, in place of its coloured lines:  spell's bubbly look.
 * - `html`:  the drawing, its text escaped;  `<ui-code>` shows it as it is, no `.line` per line
 * - `styles`:  the sheet its classes need, put in `<ui-code>`'s shadow root beside it
 */
export type CodeDrawing = {
  /** the drawing, as HTML */
  html: string
  /** the CSS its classes need */
  styles?: string
}

/** A drawer of our own:  `code` drawn whole (`CodeDrawing`). */
export type CodeDraw = (code: string) => CodeDrawing | Promise<CodeDrawing>

/**
 * A language `UI.code.register()` adds, one of:
 * - `grammar`:  a highlight.js language;  joins auto-detection when `detect`
 * - `highlight`:  a function of our own, e.g. spell's parser
 * - `load(variant)`:  either of the above, fetched on first use;  `variant` is what follows the `/` in
 *   `language="spell/es"` (`undefined` for plain `spell`)
 * - and, with `highlight`, a `draw` of its own:  the code drawn whole (spell's bubbly look), which `<ui-code>` shows
 *   instead of the coloured lines, unless it numbers or wraps its lines (`line-numbers`, `wrap`)
 */
export type CodeLanguage = {
  /** a highlight.js language definition */
  grammar?: CodeGrammar
  /** a highlighter of our own */
  highlight?: CodeHighlight
  /** a drawer of our own, shown instead of the coloured lines */
  draw?: CodeDraw
  /** fetch the `grammar` or `highlight` on first use;  `variant` follows the `/` in the name */
  load?: (variant: string | undefined) => Promise<Omit<CodeLanguage, "load">>
  /** other names for it, e.g. `["sp"]` */
  aliases?: readonly string[]
  /** take part in auto-detection (`grammar` only);  default `false` */
  detect?: boolean
}

/** A `CodeLanguage` as `UI.code` keeps it:  with its canonical (lowercase) `name`. */
export type RegisteredCodeLanguage = CodeLanguage & {
  /** lowercase, as registered */
  name: string
}

////////////////
// ## Visibility
////////////////

/**
 * Where an element is against the screen (the viewport, or `context`), as Fomantic's visibility `calculations`.
 * - "Screen top" is the viewport top plus `offset`.
 */
export type VisibilityCalculations = {
  /** its top is above the screen top */
  topPassed: boolean
  /** its bottom is above the screen top:  scrolled past */
  bottomPassed: boolean
  /** its top is on screen (below the screen top, above the screen bottom) */
  topVisible: boolean
  /** its bottom is on screen */
  bottomVisible: boolean
  /** it spans the screen top:  top passed, bottom not */
  passing: boolean
  /** some of it is on screen */
  onScreen: boolean
  /** none of it is on screen */
  offScreen: boolean
  /** px of it above the screen top while `passing`, else `0` */
  pixelsPassed: number
  /** share (0 ... 1) of it above the screen top while `passing`, else `0` */
  percentagePassed: number
  /** which way the page moved since the last check */
  direction: VisibilityDirection
}

/** A visibility callback;  gets the calculations of the check that fired it. */
export type VisibilityCallback = (calculations: VisibilityCalculations) => void

/**
 * Callbacks for `UI.observeVisibility()`, Fomantic's names.
 * - Forward ones fire when their condition turns true;  `...Reverse` ones when it turns false again.
 */
export type VisibilityCallbacks = {
  /** some of it came on screen (`onScreen`) */
  onOnScreen?: VisibilityCallback
  /** all of it left the screen (`offScreen`) */
  onOffScreen?: VisibilityCallback
  /** its top came on screen (`topVisible`) */
  onTopVisible?: VisibilityCallback
  /** its bottom came on screen (`bottomVisible`) */
  onBottomVisible?: VisibilityCallback
  /** its top went above the screen top (`topPassed`) */
  onTopPassed?: VisibilityCallback
  /** its bottom went above the screen top:  scrolled past (`bottomPassed`) */
  onBottomPassed?: VisibilityCallback
  /** it began to span the screen top (`passing`) */
  onPassing?: VisibilityCallback
  /** its top left the screen again */
  onTopVisibleReverse?: VisibilityCallback
  /** its bottom left the screen again */
  onBottomVisibleReverse?: VisibilityCallback
  /** its top came back below the screen top */
  onTopPassedReverse?: VisibilityCallback
  /** its bottom came back below the screen top */
  onBottomPassedReverse?: VisibilityCallback
  /** it stopped spanning the screen top */
  onPassingReverse?: VisibilityCallback
  /** every check */
  onUpdate?: VisibilityCallback
}

/** Callbacks plus options for `UI.observeVisibility()`. */
export type VisibilityOptions = VisibilityCallbacks & {
  /** each callback fires at most once, ever;  default `true` (Fomantic's) */
  once?: boolean
  /** a callback fires on EVERY check while its condition holds, not only when it turns true;  default `false` */
  continuous?: boolean
  /** px below the viewport top that count as the screen top (a fixed header);  default `0` */
  offset?: number
  /** scroll container to measure against;  default the viewport */
  context?: Element
}

/** Options for `UI.visibility.lazyImage()`, Fomantic's `type: 'image'`. */
export type LazyImageOptions = {
  /** animation once loaded;  default `fade`;  `false` for none */
  transition?: AnimationName | false
  /** its ms;  default `1000` */
  duration?: number
  /** px below the viewport top that count as the screen top */
  offset?: number
  /** scroll container;  default the viewport */
  context?: Element
  /** the image has its `src` */
  onLoad?: (image: HTMLImageElement) => void
}

/** Which way the page moved between two visibility checks (`VisibilityCalculations.direction`), Fomantic's words. */
export const VisibilityDirection = { up: "up", down: "down", static: "static" } as const
/** One of `VisibilityDirection`'s values, e.g. `"down"`. */
export type VisibilityDirection = (typeof VisibilityDirection)[keyof typeof VisibilityDirection]

////////////////
// ## Icons
////////////////

/** How `UI.icons.use()` adds a pack. */
export type IconPackOptions = {
  /** extra prefix for `prefix:name`;  the pack's `id` always works too */
  prefix?: string
  /**
   * Folder the pack's SVG paths resolve against, e.g. a CDN;  default:  the folder `pack.js` loaded from.
   * - Relative to the page.
   */
  base?: string
  /** drop every pack added before this one, including the default */
  only?: boolean
}

/** Where an icon name leads:  `UI.icons.resolve()`. */
export type ResolvedIcon = {
  /** id of the pack that answered */
  pack: string
  /** the name as asked, normalized, without a prefix */
  name: string
  /** index key, e.g. `solid/address-book` */
  key: string
  /** absolute URL of the SVG */
  url: string
  /** viewBox width */
  width: number
  /** viewBox height */
  height: number
}

/** One icon of a pack, as `IconPack.icons()` lists it (the docs icon browser). */
export type IconPackIcon = Omit<ResolvedIcon, "name"> & {
  /** every name that reaches this icon;  empty if all were taken */
  names: string[]
}

/**
 * What a tooltip shows (`UI.dataTooltips.set()`):  a text, or rich content.
 * - Rich:  `title` first, in the bubble's strong colour;  `rows`, label / value pills, the labels one width so the
 *   values line up, a third word giving the value a tone;  `list`, lines of an icon, a text and a quiet detail;
 *   `note`, a quiet last line.
 * - Text only, never HTML:  every string is set as text, so content from data can't inject markup.
 */
export type TooltipContent =
  | string
  | {
      title: string
      rows?: TooltipRow[]
      list?: TooltipListItem[]
      note?: string
    }

/** A rich tooltip's label / value row, its value's tone third. */
export type TooltipRow = [label: string, value: string, tone?: TooltipTone]

/** The tone of a rich tooltip row's value. */
export type TooltipTone = "negative" | "warning" | "positive"

/** A line of a rich tooltip's list. */
export type TooltipListItem = { icon?: string; text: string; detail?: string }

/** Options of `UI.dataTooltips.set()`. */
export type TooltipOptions = {
  /** Where it shows:  a `data-position` value, or `"pointer"`;  default `"top center"`. */
  position?: string
  /** Whether the pointer can move into it, to select and copy its text;  default:  rich content is, text isn't. */
  hoverable?: boolean
}
