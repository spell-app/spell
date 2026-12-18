/**
 * `UIT` -- what several component families share:
 * - event details
 * - the CSS contracts every implementation of a component (the element and its native fallback) must honour
 * - vocabulary pieces, and the words more than one family reads (`UIT.ACTIVE`, `UIT.Key`)
 *
 * - Read as `UIT.X`:  element and fallback files `import { E, UI, UIT } from "spell/ui/core"`;
 *   vocabularies and types files, which node imports (`yarn site:data`, `yarn gen:root`),
 *   value-import this file directly, `import * as UIT from "spell/ui/components/components.types"` (`AGENTS.md` "Imports").
 * - PURE DATA, at the bottom of the import graph:
 *   `import type` only, so node loads it and it never pulls in the element layer.
 *   Its small helper classes (`Flags`, `StackClasses`, `ToggleCommands`) read only what's here.
 * - A constant ONE family reads stays in that family's types file;  it moves here once a second family needs it.
 */

import type { E, Themes } from "spell/ui/core"

////////////////
// ## Button
////////////////

/** `detail` of `ui-selected` / `ui-deselected`, from a `toggle` `<ui-button>`. */
export type ButtonToggleDetail = {
  /** new `active` state */
  active: boolean
  /** click / key event that flipped it */
  originalEvent?: Event
}

////////////////
// ## Tooltip
////////////////

/** What the page's shared tooltip shows (`UI.dataTooltips.set()`):  a text, or `{ title, rows?, list?, note? }`. */
export type { TooltipContent, TooltipOptions } from "spell/ui/runtime/runtime.types"

////////////////
// ## Dropdown
////////////////

/** A dropdown's value:  one string, or one per chosen option with `multiple`. */
export type DropdownValue = string | string[]

/** `options` property of `<ui-dropdown>`:  the `MenuOptions` model's option shape. */
export type DropdownOptions = readonly E.MenuOption[]

/** `detail` of `ui-changed`. */
export type DropdownChangeDetail = {
  /** value after the change */
  value: DropdownValue
  /** event of the person's action, when there was one */
  originalEvent?: Event
}

/** `detail` of the cancelable `ui-opening` / `ui-closing`. */
export type DropdownOpenDetail = {
  /** state it's ABOUT to enter */
  open: boolean
  /** event of the person's action, when there was one */
  originalEvent?: Event
}

/** `detail` of `ui-searched`. */
export type DropdownSearchDetail = {
  /** current query */
  query: string
  /** `input` event that changed it */
  originalEvent?: Event
}

/** `detail` of `ui-added` / `ui-removed`:  the one value added or removed. */
export type DropdownItemDetail = {
  /** value added or removed */
  value: string
  /** event of the person's action, when there was one */
  originalEvent?: Event
}

////////////////
// ## Flag
////////////////

/****************
 * ### `Flags`
 * Flag code => Unicode flag emoji:  ONE rule for `<ui-flag>` (`FlagCountry`, after its names) and the `flag` of a
 * menu option (`<ui-dropdown>`, `<ui-select>`), so a flag draws the same everywhere (epic `wwod-spell-ui`, I6).
 * - A two-letter code (ISO 3166-1 alpha-2, any case) => its regional-indicator pair (`fr` => `🇫🇷`);
 *   a code of `SpecialFlags` (`rainbow`, `gb-eng` ...) => its emoji sequence;  anything else => `""`.
 * - Here, not in the `flag` family:  a menu importing that family's files would split a chunk both entries share.
 *   Fomantic's country NAMES (`FLAG_ALIASES`, ~250 of them) stay there, out of `core`:  a menu option takes codes.
 * - STATIC and instance-free:  pure lookups.
 ****************/
export class Flags {
  /** Emoji of flag `code`, in any case;  `""` when it names no flag. */
  static emojiFor(code: string): string {
    const key = code.toLowerCase()
    if (Flags.isSpecial(key)) return SpecialFlags[key]
    if (!TWO_LETTERS.test(key)) return ""
    return String.fromCodePoint(...Array.from(key, (letter) => INDICATOR_A + letter.charCodeAt(0) - LETTER_A))
  }

  /** Is lowercase `code` a flag that isn't a country's, a key of `SpecialFlags`? */
  static isSpecial(code: string): code is SpecialFlag {
    return Object.hasOwn(SpecialFlags, code)
  }
}

/**
 * Flags that aren't a regional-indicator pair, by code:  emoji ZWJ sequences, and the England / Scotland / Wales
 * subdivision flags (tag sequences named by their ISO 3166-2 codes, `gb-eng` ...).
 * - Why data:  the code => emoji rule only covers two-letter codes.
 * - Each one's name is a `<ui-flag>` text, its code in camel case (`gb-eng` => `gbEng`).
 * - NOTE: subdivision flags only render where the emoji font has them (Apple, Google, Samsung, Twemoji);
 *   Windows shows a black flag.
 */
export const SpecialFlags = {
  rainbow: "\u{1F3F3}\u{FE0F}\u{200D}\u{1F308}",
  transgender: "\u{1F3F3}\u{FE0F}\u{200D}\u{26A7}\u{FE0F}",
  pirate: "\u{1F3F4}\u{200D}\u{2620}\u{FE0F}",
  "gb-eng": "\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}",
  "gb-sct": "\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}",
  "gb-wls": "\u{1F3F4}\u{E0067}\u{E0062}\u{E0077}\u{E006C}\u{E0073}\u{E007F}"
} as const

/** Code of a flag in `SpecialFlags`, e.g. `"gb-eng"`. */
export type SpecialFlag = keyof typeof SpecialFlags

/** An ISO 3166-1 alpha-2 code, lowercase. */
const TWO_LETTERS = /^[a-z]{2}$/

/** `U+1F1E6`, REGIONAL INDICATOR SYMBOL LETTER A. */
const INDICATOR_A = 0x1f1e6

/** Char code of `a`. */
const LETTER_A = 0x61

////////////////
// ## Item
////////////////

/** `<ui-item kind>`:  an option, a group header, or a divider. */
export type ItemType = "item" | "header" | "divider"

/**
 * How an OWNER wants its generic `<ui-item>`s rendered, from `ItemOwner.itemContext()`.
 * - The item finds its owner through `PartContext` (the owner's vocabulary `ownsParts` has `item`)
 *   and reads this in a memo, so an owner attribute change
 *   (`<ui-list selection>`, `<ui-menu interactive>`) re-renders every item.
 */
export type ItemContext = {
  /** Role of the item's DOM element (internals), e.g. `listitem`;  `undefined` for none. */
  domElementRole?: string
  /** Role of the item's ROOT, e.g. `menuitem` in a menubar;  `undefined` keeps the native element's. */
  role?: ItemRole
  /** An item without `href` renders a `<button>` (selection list, menubar);  else a `<div>` (unless `link`). */
  interactive: boolean
  /** `aria-current` of a SELECTED item that is a link:  `page` in a navigation menu. */
  current: "page" | "true"
  /**
   * The item OWNS its content parts (`:state(in-item)`):  the Items view.
   * - Default false:  a list's or menu's parts see through the item to the list / menu (`:state(in-list)`).
   * - See `ConditionalOwner`.
   */
  ownsParts?: boolean
  /** Classes of the `image` shorthand's `<img>`;  default `ui avatar image` (a list's avatar). */
  imageClass?: string
  /**
   * Its menu fits its titles to the row (`<ui-menu shrinkable>`):  the item draws its title in a box of its own
   * (`part="title"`), and its title's first letter as its icon when it has none.
   * - Only for the menu's own items:  a sub-menu's are never cut.
   */
  shrinkable?: boolean
  /** The menu shows its items' icons only (`:state(icons-only)`):  each title is its box's tooltip too. */
  iconsOnly?: boolean
  /**
   * Each item is a toggle (`<ui-menu appearance="segmented" choose="many">`):  its button box says `aria-pressed`,
   * never `aria-current`.
   */
  pressed?: boolean
  /**
   * Its items keep a gutter, with a tick there while selected (`<ui-menu ticks>`):  `:state(in-ticks)`.
   * - What's on is the tick, in plain text;  the row under the pointer or keyboard takes the fill.
   */
  ticks?: boolean
  /** Its items keep an icon box before their words, empty for one with no icon (`<ui-menu icon-column>`):  `:state(in-icon-column)`. */
  iconColumn?: boolean
  /**
   * Its items draw no key caps (a `<ui-toolbar>` without `show-keys`):  an action's keys are in its tooltip instead.
   * - Only for the toolbar's own items:  a sub-menu's rows keep theirs.
   */
  hidesShortcuts?: boolean
  /**
   * Where the item sits in its pill (`<ui-toolbar appearance="pills">`):  each run of items between two dividers is
   * one rounded track, and the item draws its piece of it (classes `pill`, `pill-start`, `pill-end`).
   */
  /**
   * Its toolbar has items put away (`<ui-toolbar max-visible>`'s `:state(limited)`):
   * a `closable="when-limited"` item shows its ✕ only then.
   */
  limited?: boolean
  pill?: PillPlace
}

/**
 * Where an item sits in its pill:  `only` is both its start and its end.
 * - `next-start` / `next-only`:  the start of a pill that follows another, the gap between them before it,
 *   whatever splits them (a divider, a spacer, any other element in the row).
 */
export type PillPlace = "start" | "middle" | "end" | "only" | "next-start" | "next-only"

/** Roles an owner may give an item's root. */
export type ItemRole = "menuitem" | "menuitemradio" | "menuitemcheckbox" | "option" | "treeitem" | "tab"

/**
 * What an owner of `<ui-item>`s (`<ui-list>`, `<ui-menu>`, `<ui-items>`) implements on its COMPONENT;
 * the item reaches it through `PartContext.ownerComponent()` and calls `itemContext(item)`, tracked.
 * - The item also adopts the owner's `styles`:  the owner's sheet holds its item rules
 *   (`:host(:state(in-list)) > .item`), next to the static class-grammar ones (`.ui.list > .item`).
 */
export type ItemOwner = {
  /**
   * How `item` (the `<ui-item>`) renders;  tracked, so an owner attribute change re-renders it.
   * - MUST read only tracked values (`@state`, `@controlled`, vocabulary getters, `@derived`, a program's Things):
   *   `UIItem` caches it in a `@derived`, which can't see a Solid signal or memo change.
   */
  itemContext(item: Element): ItemContext
}

/**
 * A ticked row's tick:  its path, on a 16 x 16 box, first in the row (epic `editor` J59:
 * "a ticked menu's row:  the tick first, then the icon, then the title").
 * - `<ui-menu ticks>`'s items, and the rows of a menu's list of every item (`UIMenu`'s overflow menu).
 */
export const TICK_PATH = "M3 8.5 6.5 12 13 4.5"

////////////////
// ## Icon
////////////////

/**
 * Custom property an owner sets on itself to steer a slotted `<ui-icon>`,
 * e.g. `--_ui-icon-owner-margin: 0 0.75em 0 0` on a label root.  See `UIIcon.css`.
 * - Why:  a `display: contents` element takes no box styles from `::slotted()`.
 * - PRIVATE (`--_ui-`):  an internal switch between components, never a theming surface.
 *   See `notes/theming.md` "Owner tokens".
 */
export type IconOwnerToken =
  | "--_ui-icon-owner-display"
  | "--_ui-icon-owner-size"
  | "--_ui-icon-owner-margin"
  | "--_ui-icon-owner-opacity"
  | "--_ui-icon-owner-align"

////////////////
// ## Label
////////////////

/** `detail` of the cancelable `ui-removing`, from a `removable` `<ui-label>`'s delete icon. */
export type LabelRemoveDetail = {
  /** click / key event on the delete icon */
  originalEvent?: Event
}

////////////////
// ## Parts
////////////////

/** `<ui-header level>`:  renders `<h1>` ... `<h6>`, a page header. */
export type HeaderLevel = 1 | 2 | 3 | 4 | 5 | 6

/**
 * Inherited tokens OWNERS set on their root for the generic content parts,
 * which style-query them (`@container style(...)`).  See the "Owner tokens" table in `UIParts.css`.
 * - Switches are PRIVATE (`--_ui-`):  what the owner's attributes decide, never a theming surface.
 * - `--ui-inverted` is the shared remap.
 * - The look tokens (`modalHeaderSize`, `statisticValueSize`) name the owner's private ALIAS of a public token
 *   (`--_ui-modal-header-size: var(--ui-modal-header-size, 1.42857em)`):  the page sets the public one,
 *   the owner's variations write the alias, and parts read only the alias (`notes/theming.md` "Owner tokens").
 * - MUST be declared on EVERY root of the owner, default value included,
 *   so a nested owner never inherits an outer owner's layout.
 * - `inverted` owners also set `color-scheme: dark`;  the token is only for looks the dark scheme doesn't give.
 */
export const PartOwnerTokens = {
  inverted: "--ui-inverted",
  cardLayout: "--_ui-card-layout",
  cardLeading: "--_ui-card-leading",
  itemLayout: "--_ui-item-layout",
  itemState: "--_ui-item-state",
  commentsMinimal: "--_ui-comments-minimal",
  modalBasic: "--_ui-modal-basic",
  modalHeaderSize: "--_ui-modal-header-size",
  messageLayout: "--_ui-message-layout",
  listLayout: "--_ui-list-layout",
  itemMedia: "--_ui-item-media",
  eventLabel: "--_ui-event-label",
  statisticLayout: "--_ui-statistic-layout",
  statisticValueSize: "--_ui-statistic-value-size",
  stepState: "--_ui-step-state",
  stepLayout: "--_ui-step-layout",
  accordionStyle: "--_ui-accordion-style",
  accordionOpen: "--_ui-accordion-open",
  searchResult: "--_ui-search-result",
  headerLayout: "--_ui-header-layout",
  labelLayout: "--_ui-label-layout",
  part: "--_ui-part"
} as const

/**
 * Class a STATIC part carries in place of the `:state(in-<owner>)` its element sets, e.g. `in-card`.
 * - Elements NEVER set it:  it exists for static markup (examples, SSR without scripts);  see `UIParts.css`.
 * - Same text as `OwnerContext.stateName(ownerNoun)`.
 */
export const PART_STATIC_CLASS_PREFIX = "in-"

/**
 * Marks the NATIVE control in a static server render (`spell/ui/static`), for the flattener:
 * the DOM element's `id` and ARIA names belong there,
 * so a `<label for>` naming the DOM element's id labels the control.
 * - Elements NEVER set it in a browser;
 *   `StaticFlattener` moves the DOM element's `id` / `aria-label*` / `aria-describedby` there,
 *   then drops the mark (seo plan, T5).
 */
export const STATIC_CONTROL = "data-ui-control"

/**
 * Marks each component ROOT in a static server render (`spell/ui/static`) with its family's kind (`data-ui="table"`).
 * - The flattener writes it (as `SSR.ROOT_ATTRIBUTE`, which IS this);
 *   a component writes it itself only on what the flattener never sees as a root:
 *   `<ui-table>`'s slotted author table.
 * - PUBLISHED spelling:  component sheets (`:not([data-ui])`) and `native.css` spell it out.
 */
export const STATIC_ROOT = "data-ui"

////////////////
// ## Grid
////////////////

/**
 * Size container a top-level `<ui-grid>` establishes (`container: ui-grid / inline-size`), see `UIGrid.css`.
 * - `stackable`, `doubling`, `reversed` and per-device widths answer to it, not to the viewport
 *   (unless `stack-with="page"`, see "Stacking").
 * - Page CSS may query it too, e.g. `@container ui-grid (width < 768px) { ... }` inside a column.
 */
export const GRID_CONTAINER_NAME = "ui-grid"

////////////////
// ## Stacking
////////////////

/**
 * `stack-with`'s values:  what a stacking layout's breakpoints (`stackable`, `doubling` ...) compare with.
 * - `container`:  the element's OWN width (container queries), the default
 * - `page`:  the screen's width (`@media`), as Fomantic
 * - On `<ui-grid>`, `<ui-cards>`, `<ui-steps>`, `<ui-form>`, `<ui-items>`, `<ui-statistics>`, and on `<ui-root>`,
 *   which sets `STACK_WITH_TOKEN` for everything inside
 */
export const StackWithValues = ["container", "page"] as const

/** One of `StackWithValues`. */
export type StackWith = (typeof StackWithValues)[number]

/**
 * Page-wide token the stacking sheets read when an element has no `stack-with` of its own:
 * `--ui-stack-with: page` on any ancestor (`<ui-root stack-with="page">` sets it).
 * - Inherited, global:  NOT a component token, declared nowhere by default (unset ~== `container`)
 */
export const STACK_WITH_TOKEN = "--ui-stack-with"

/**
 * Prefix of the private class an element's `stack-with` adds before the noun:  `ui stackable stack-with-page grid`.
 * - A class, not a `:state()` of the DOM element:
 *   `:state()` rules left WebKit with stale viewport media queries (`UITable.css`'s `stack-by`, the same mechanism)
 * - From the CANONICAL value, so a translated attribute still works
 */
export const STACK_WITH_CLASS = "stack-with-"

/****************
 * ### `StackClasses`
 * The class `stack-with` adds, shared by every element that has the attribute.
 * - STATIC and instance-free:  a pure lookup.
 ****************/
export class StackClasses {
  /** `stack-with-page` / `stack-with-container` for `value`;  `undefined` when unset (the token decides). */
  static classFor(value: StackWith | undefined): string | undefined {
    return value ? `${STACK_WITH_CLASS}${value}` : undefined
  }
}

////////////////
// ## Space
////////////////

/**
 * The theme's space steps by the words a page writes => their token:
 * `<ui-stack spacing="sm">`, `<ui-space width="lg">`.
 * - `none` is no space at all.
 */
export const SpaceSteps = {
  none: "0",
  "3xs": "var(--ui-space-3xs)",
  "2xs": "var(--ui-space-2xs)",
  xs: "var(--ui-space-xs)",
  sm: "var(--ui-space-s)",
  md: "var(--ui-space-m)",
  lg: "var(--ui-space-l)",
  xl: "var(--ui-space-xl)"
} as const

/** One of the words of `SpaceSteps`. */
export type SpaceStep = keyof typeof SpaceSteps

/**
 * A space as CSS:  a number is pixels (`20` => `20px`), a step its token (`md` => `var(--ui-space-m)`), anything else
 * a CSS length as written (`2em`, `50%`);  `undefined` when unset.
 * - `<ui-stack spacing>` and `<ui-space width>` / `height` read it.
 * - A value that could end the rule (`;`, `{`, `}`) is left out:  it's written into a style sheet.
 */
export function spaceLength(value: string | undefined): string | undefined {
  const text = value?.trim()
  if (!text || /[;{}]/.test(text)) return undefined
  if (/^\d+(\.\d+)?$/.test(text)) return `${text}px`
  return SpaceSteps[text as SpaceStep] ?? text
}

////////////////
// ## Menu appearance
////////////////

/**
 * `appearance` of `<ui-menu>` and `<ui-tabs>` (whose tab list IS a menu):  the menu's LOOK, one word.
 * - Each value emits itself as the class word (`kind: "valueOnly"`),
 *   so `appearance="tabular"` ~== the older boolean `tabular`, which stays as an alias;
 *   `appearance="pointing" secondary` ~== `secondary pointing`.
 * - `segmented` is ours, a segmented control:  a bordered group of joined items,
 *   the selected one filled with the menu's colour (the primary colour by default).
 *   It hugs its items;  `alignment` places it.
 * - NOTE: not `vertical` (an orientation every look combines with) or `basic` (`<ui-tabs appearance="basic">` is the panes')
 */
export const MenuAppearances = ["tabular", "pointing", "secondary", "text", "segmented"] as const

/** One of `MenuAppearances`. */
export type MenuAppearance = (typeof MenuAppearances)[number]

/**
 * `alignment` of `<ui-menu>` and `<ui-tabs>`:  where the items sit along the bar, emitted as `<value> aligned`.
 * - `fluid`:  the items fill the bar (each grows from its own width;  with `equal`, every item the same share)
 * - `left` / `center` / `right`:  the items pack at that end;  the bar itself spans the row,
 *   except a `segmented` one, which IS its items and moves as a whole
 * - Unset:  as before (packed left, the bar as its look makes it)
 */
export const ItemAlignments = ["fluid", "left", "center", "right"] as const

/** One of `ItemAlignments`. */
export type ItemAlignment = (typeof ItemAlignments)[number]

////////////////
// ## Message
////////////////

/** `detail` of the cancelable `ui-closing`, from a `dismissible` `<ui-message>`'s close button. */
export type MessageDismissDetail = {
  /** click / key event on the close button */
  originalEvent?: Event
}

/** `detail` of `ui-chosen`, from a click on an `<ui-icon-browser>` tile. */
export type IconBrowserChosenDetail = {
  /** what draws the icon:  `name` takes it */
  name: string
  /** whether it reached the clipboard;  never with `pick`, which only picks */
  isCopied: boolean
}

////////////////
// ## Breadcrumb
////////////////

/**
 * Inherited tokens a `<ui-breadcrumbs>` sets INLINE on its root,
 * which every `<ui-breadcrumb>` draws as its leading divider.  See "Dividers" in `UIBreadcrumbs.css`.
 * - `text` -- a CSS STRING (`"›"`), from `divider`;  quote and escape it as CSS (`\"`, `\\`, `\A `), not JSON
 * - `icon` -- an `<image>`, `url("data:image/svg+xml,...")` of the `divider-icon` SVG;
 *   painted as a mask in `currentColor`
 * - `layout` -- `icon` while `divider-icon` is set;  removed otherwise.
 *   PRIVATE (`--_ui-`):  a switch the element decides;  static markup sets it by hand
 */
export const BreadcrumbDividerTokens = {
  text: "--ui-breadcrumb-divider",
  icon: "--ui-breadcrumb-divider-icon",
  layout: "--_ui-breadcrumb-divider-layout"
} as const

////////////////
// ## Placeholder
////////////////

/**
 * Custom state every `<ui-placeholder>` MUST carry, always:
 * `UIPlaceholder.css` spaces consecutive placeholders with `:host(:nth-child(n + 2 of :state(placeholder)))`,
 * since a shadow root can't see its host's previous sibling.
 */
export const PLACEHOLDER_HOST_STATE = "placeholder"

////////////////
// ## Input
////////////////

/** `detail` of `ui-input` (every keystroke) and `ui-changed` (commit), from `<ui-input>` / `<ui-textarea>`. */
export type InputChangeDetail = {
  /** value after the change */
  value: string
  /** event of the person's action, when there was one */
  originalEvent?: Event
}

/**
 * Inherited tokens an OWNER sets for the text controls inside it (`UIInput.css`), e.g. `<ui-field>` on its root.
 * - `width` -- the DOM element's inline size (`100%` in a field, `auto` in an inline one)
 * - `weight` -- its value's text weight:  bold in a property showing a value other than its default
 *   (`<ui-property-editor show-defaults>`);  read by inputs, selects, dropdowns and a segmented menu's chosen item
 * - `color` / `background` / `border` -- a field's state, as RESOLVED colours
 *   (declared where the state's remap runs), so a control's own `state` still wins
 */
export const InputOwnerTokens = {
  width: "--_ui-input-owner-width",
  weight: "--_ui-input-owner-weight",
  color: "--_ui-field-state-color",
  background: "--_ui-field-state-background",
  border: "--_ui-field-state-border"
} as const

////////////////
// ## Checkbox
////////////////

/** `detail` of `ui-changed`, from `<ui-checkbox>` / `<ui-radio>`. */
export type CheckboxChangeDetail = {
  /** chosen after the change */
  selected: boolean
  /** what it stands for after the change:  its `value` (default `on`), or once unchosen its `off-value`, if any */
  value: string
  /** event of the person's action, when there was one */
  originalEvent?: Event
}

////////////////
// ## Form
////////////////

/** One field's value as `<ui-form>` reads it (`values`):  the `Validator`'s `E.FieldValue`. */
export type FormFieldValue = E.FieldValue

/** `<ui-form>`'s `values`:  by field name (or id). */
export type FormValues = Record<string, E.FieldValue>

/**
 * One field's rules in `<ui-form rules>`, Fomantic's `fields` shape:
 * - a shorthand string (`"notEmpty"`, `"minLength[6]"`) or a list of them / rule objects
 * - or `{ rules, optional?, depends?, identifier? }`:
 *   - `optional` skips a blank field
 *   - `depends` skips the field while another is blank
 *   - `identifier` names the control when the key doesn't
 * - NOTE: Fomantic's deprecated `empty` means `notEmpty`
 */
export type FormFieldRules =
  | E.ValidationRule
  | readonly E.ValidationRule[]
  | {
      /** the rules, in order */
      rules: readonly E.ValidationRule[]
      /** skip the field while it's blank */
      optional?: boolean
      /** skip the field while the field of this name is blank */
      depends?: string
      /** the control's name or id, when the key isn't */
      identifier?: string
    }

/** `<ui-form>`'s `rules` property. */
export type FormRules = Record<string, FormFieldRules>

/** `detail` of `ui-valid`. */
export type FormValidDetail = {
  /** field name (or id) */
  field: string
  /** the field's value */
  value: E.FieldValue
  /** every field's value */
  values: FormValues
}

/** `detail` of `ui-invalid`. */
export type FormInvalidDetail = FormValidDetail & {
  /** the field's prompts */
  errors: string[]
}

/** `detail` of the cancelable `ui-saving`. */
export type FormSuccessDetail = {
  /** every field's value */
  values: FormValues
  /** event of the person's action, when there was one */
  originalEvent?: Event
}

/** `detail` of `ui-save-failed`. */
export type FormFailureDetail = FormSuccessDetail & {
  /** prompts by field */
  errors: Record<string, string[]>
}

/** One edit `<ui-form apply="on save">` holds:  `target[name] = value`, once saved. */
export type FormChange = {
  /** the property */
  name: string
  /** its new value */
  value: unknown
  /** the thing it's written to:  the form's `value`, one of its things, or a `<ui-repeat>` row's item */
  target: object
}

/** `detail` of `ui-saving` (cancelable:  the edits stay held) and `ui-saved`. */
export type FormSaveDetail = {
  /** the held edits, in the order they were made */
  changes: readonly FormChange[]
  /** the form's `value` */
  value: unknown
}

/** `detail` of `ui-cancelling` (cancelable:  the edits stay held) and `ui-cancelled`. */
export type FormCancelDetail = {
  /** the held edits, dropped */
  changes: readonly FormChange[]
}

/**
 * Custom state every `<ui-field>` carries, always:
 * `<ui-form>` finds a control's field with `control.closest(":state(field)")`,
 * whatever the field's tag is called in a translation.
 */
export const FIELD_HOST_STATE = "field"

////////////////
// ## Table
////////////////

/** Direction of a sorted `<ui-table>` column (`sort-direction`, `aria-sort`). */
export type TableSortDirection = "ascending" | "descending"

/** `detail` of the cancelable `ui-sorting`, from a `sortable` `<ui-table>`'s header. */
export type TableSortDetail = {
  /** column index (0-based, counting `colspan`s) */
  column: number
  /** data mode:  the column's `key`;  slotted:  the header's `sort`, else its `data-key`, if any */
  key?: string
  /** direction it's ABOUT to sort in:  flipped for the sorted column, else `ascending` */
  direction: TableSortDirection
  /** with the table's `sort`:  the sort it's ABOUT to hold, `key` and `direction` together */
  sort?: TableSortValue
  /** click / key event on the header */
  originalEvent?: Event
}

/**
 * A `<ui-table>`'s `sort`:  what its rows are sorted by, a name or a field (a header's `sort`), and which way.
 * - The page's own:  a Spell page's sort (`its "order" is a sort:  completion, newest first`), shown and set by the table.
 */
export type TableSortValue = {
  /** the sort's name, or a field:  the `sort` of the header it shows as sorted */
  by: string
  /** largest first;  left out, smallest first */
  descending?: boolean
}

/**
 * `detail` of `ui-column-resized`, from a `<ui-table resizable-columns>`, as a column's handle is let go, moved with a
 * key or double-clicked:  what to keep, to give the column back its width (its head's `width`, or `min-width`).
 */
export type TableColumnResizeDetail = {
  /** column index (0-based, counting `columns` spans) */
  column: number
  /** the head's `sort`, else its `data-key`, if any */
  key?: string
  /** its width now, in whole px */
  width: number
  /**
   * a `fixed` table's column with no `width` of its own, which shares what's left:  the width is the least it narrows
   * to now (`min-width`), and it still takes its share of any room left over
   */
  flexible: boolean
  /** the pointer, key or double-click event */
  originalEvent?: Event
}

/**
 * A `<ui-table>`'s `search`:  each header's box's text, by the header's `search`, the property it looks in.
 * - The page's own:  a Spell page's search (`its "searches" is a search`), shown and set by the table's boxes.
 * - An empty box is left out.
 */
export type TableSearchValue = {
  /** each box's text, by its header's `search` */
  texts: Readonly<Record<string, string>>
  /**
   * the `search`es whose text is matched on this page, over the rows read, not by the server they're read from:
   * their boxes say so, quietly (a dashed frame, a title);  left out, none is
   */
  onPage?: readonly string[]
}

/** `detail` of the cancelable `ui-searching`, from a `<ui-table>` with a `search`, as a header's box is typed in. */
export type TableSearchDetail = {
  /** the header's `search`:  the property its box looks in */
  key: string
  /** what its box holds now */
  text: string
  /** the search it's ABOUT to hold, every box's text */
  search: TableSearchValue
  /** the box's `input` event */
  originalEvent?: Event
}

/** One column of `<ui-table>`'s data mode (`columnDefs`). */
export type TableColumn = {
  /** property of each row shown in this column */
  key: string
  /** header text;  default `key` */
  header?: string
  /** cell alignment (`left aligned` ...);  default `right` for a `number` column, else the table's */
  textAlign?: "left" | "center" | "right"
  /** `false` opts the column out of sorting;  default sortable when the table is */
  sortable?: boolean
  /** Fomantic width, `1` ... `16` (or `1/4`, `25%`):  `four wide` */
  width?: number | string
  /**
   * What its cells hold:  which editor a cell opens (`editable`), and how typed text is read.
   * - `number`:  its cells and header line up on the right, in tabular figures (`textAlign` may say otherwise).
   * - Left out:  worked out from the rows' values (`TableEditing.typeOf()`), else `text`.
   */
  type?: TableCellType
  /** `choice` and `link`:  what a cell may hold, each with the words it shows;  a `link`'s values are rows. */
  choices?: readonly TableChoice[]
  /**
   * A `link`'s:  the property of each row holding the id of the row it links to, when `key` names a link that's
   * fetched only when read (a Spell link loaded by an id, `its "job" is a job, loaded by job id`).
   * - Its cells show that id, drawn as a link, and sort by it:  drawing or sorting the table never reads `key`,
   *   so it asks for nothing.
   * - Its header's sort key is it too:  a page that sorts its rows itself sorts by the id.
   */
  idKey?: string
  /** `editable` leaves its cells alone:  a worked-out value, an id. */
  readOnly?: boolean
  /**
   * Its cells hold lists of numbers, each drawn as a `<ui-sparkline>`:  `true`, or how to draw them.
   * - Every row's in ONE range by default, so the rows can be compared (epic `ui-chart` Q13).
   */
  sparkline?: boolean | TableSparkline
}

/**
 * How a table column draws its cells as sparklines (`TableColumn.sparkline`):  `<ui-sparkline>`'s own settings.
 * - `range`:  `shared`, the default, one range for every row;  else `<ui-sparkline>`'s (`own`, `zero`, `"0 60"`).
 */
export type TableSparkline = {
  /** `line`, `bars` or `win-loss` */
  kind?: "line" | "bars" | "win-loss"
  /** the points to mark:  `last`, `first`, `highest`, `lowest`, `none` */
  marks?: string
  /** a shaded band, `"20 40"` */
  normalRange?: string
  /** `shared`, `own`, `zero`, or two numbers */
  range?: string
  /** when each cell holds a list of things:  the property holding each one's number */
  key?: string
}

/**
 * What a column's cells hold, for `<ui-table editable>`:  each opens its own editor.
 * - `text`, `number`, `date`:  a field of that kind, filling the cell
 * - `yes-no`:  a tick box, toggled in place (Space, Enter, a click)
 * - `choice`:  one of the column's `choices`
 * - `link`:  another row, one of the column's `choices` (a run's analysis)
 */
export const TableCellTypes = ["text", "number", "date", "yes-no", "choice", "link"] as const
/** One of `TableCellTypes`. */
export type TableCellType = (typeof TableCellTypes)[number]

/** One of a `choice` or `link` column's values, and the words a cell shows for it. */
export type TableChoice = {
  /** what the cell holds:  a word, a number, a linked row */
  value: unknown
  /** what it shows;  default the value as text */
  text?: string
}

/**
 * One change `<ui-table editable>` asks for, in `ui-editing`'s `edits`.
 * - `set`:  `row`'s `key` is now `value`, was `was`
 * - `add`:  a new row, its `values` by column key (typed in the empty last row, or pasted past the end)
 * - `remove`:  `row` goes
 * - `row` is the very object of `rows`:  a page that writes things itself finds its thing by it.
 */
export type TableEdit =
  | { kind: "set"; row: TableRow; key: string; value: unknown; was: unknown }
  | { kind: "add"; values: TableRow }
  | { kind: "remove"; row: TableRow }

/** `detail` of `ui-editing`:  everything one keystroke, paste or click changed, together. */
export type TableEditDetail = {
  /** the changes, in order */
  edits: readonly TableEdit[]
  /** the key, paste or click that made them */
  originalEvent?: Event
}

/** One row of `<ui-table>`'s data mode (`rows`):  values by column key, shown as text. */
export type TableRow = Record<string, unknown>

/**
 * Header attribute that opts one `th` out of a `sortable` table:  `data-sortable="false"`.
 * - Fomantic's `class="disabled"` on a `th` opts out too (and greys it on hover).
 */
export const TABLE_SORT_OPT_OUT = { attribute: "data-sortable", value: "false" } as const

/** Header attribute naming a slotted column for `ui-sorting`'s `key`, e.g. `<th data-key="name">`. */
export const TABLE_SORT_KEY = "data-key"

////////////////
// ## List
////////////////

/** `detail` of `ui-select`, from a `<ui-list>` when one of its interactive items is activated. */
export type ListSelectDetail = {
  /** the item's `value`, else its `text`, else its trimmed text content */
  value: string
  /** the `<ui-item>` */
  item: Element
  /** click (or the click Enter / Space made) on the item's link / button */
  originalEvent?: Event
}

////////////////
// ## Card
////////////////

/**
 * Variations of a `<ui-cards>` group that every card in it takes as its OWN class,
 * when it doesn't set the attribute itself (Fomantic's `.ui.raised.cards > .card`).
 * - Read through `UICards.variationFor()`.
 */
export type CardSharedVariation = "size" | "color" | "background" | "direction" | "appearance" | "inverted"

////////////////
// ## Popup
////////////////

/**
 * What opens a `<ui-popup>` (`open-on`):  Fomantic's names;  `hover` also opens on keyboard focus.
 * - A const object (the `Key` shape), so the element compares `trigger === UIT.PopupTrigger.click`.
 */
export const PopupTrigger = { hover: "hover", focus: "focus", click: "click", manual: "manual" } as const
/** A point in the window, where a `<ui-popup at>` opens. */
export type PopupPoint = {
  /** from the window's left, in pixels */
  x: number
  /** from the window's top, in pixels */
  y: number
}

/** One of `PopupTrigger`'s values, e.g. `"click"`. */
export type PopupTrigger = (typeof PopupTrigger)[keyof typeof PopupTrigger]

/** Every `PopupTrigger`, in Fomantic's order:  the vocabulary's `open-on` values. */
export const PopupTriggers = [PopupTrigger.hover, PopupTrigger.focus, PopupTrigger.click, PopupTrigger.manual] as const

/** `detail` of the cancelable `ui-opening` / `ui-closing`, from a `<ui-popup>`. */
export type PopupOpenDetail = {
  /** state it's ABOUT to enter:  shown or hidden (the shared `visible`) */
  visible: boolean
  /** pointer / focus / click / key event that caused it;  none for a delayed hover or a dismissal request */
  originalEvent?: Event
}

////////////////
// ## Modal
////////////////

/**
 * Why a `<ui-modal>` is closing, in `ui-closing`'s `detail.reason`.
 * - `escape` / `outside` / `close-all` -- as `UI.overlays` asks (`DismissReason`);
 *   `outside` is a click on the `::backdrop`
 * - `close` -- the close icon
 * - `approve` / `deny` -- an approve / deny button (after its own `ui-approving` / `ui-denying`)
 */
export type ModalCloseReason = "escape" | "outside" | "close-all" | "close" | "approve" | "deny"

/** `detail` of the cancelable `ui-opening`, and of `ui-opened` / `ui-closed` (after the transition). */
export type ModalOpenDetail = {
  /** state it's entering / entered:  shown or hidden (the shared `visible`) */
  visible: boolean
  /** event of the person's action, when there was one */
  originalEvent?: Event
}

/** `detail` of the cancelable `ui-closing`. */
export type ModalCloseDetail = {
  /** always `false`:  it's closing */
  visible: false
  /** why it's closing */
  reason: ModalCloseReason
  /** event of the person's action, when there was one */
  originalEvent?: Event
}

/** `detail` of the cancelable `ui-approving` / `ui-denying`. */
export type ModalActionDetail = {
  /** the button (or other element) that was activated, in the light DOM */
  action: Element
  /** event of the person's action, when there was one */
  originalEvent?: Event
}

/**
 * Which activated elements inside a `<ui-modal>` approve or deny it:
 * Fomantic's `.actions` classes, plus the `positive` / `negative` attributes of a `<ui-button>`.
 * - Matched against the light-DOM elements on a click's composed path, innermost first;
 *   the native fallback uses the same selectors.
 */
export const ModalActionSelectors = {
  approve: `.approve, .ok, .positive, [color="positive"], [positive]:not([positive="false"], [positive="no"])`,
  deny: `.deny, .cancel, .negative, [color="negative"], [negative]:not([negative="false"], [negative="no"])`
} as const

/** One of `ModalActionSelectors`:  `approve` or `deny`. */
export type ModalAction = keyof typeof ModalActionSelectors

/**
 * Which element a click inside a `<ui-modal>` or `<ui-toast>` acted through (`ModalActionSelectors`):
 * the dialog's and the toast's ONE walk.
 */
export class ModalActions {
  /** How `element` acts:  `approve`, `deny`, or neither (`undefined`). */
  static of(element: Element): ModalAction | undefined {
    if (element.matches(ModalActionSelectors.approve)) return "approve"
    if (element.matches(ModalActionSelectors.deny)) return "deny"
    return undefined
  }

  /**
   * The light-DOM elements `event` went through inside `host`, innermost first, up to `host` (not included):
   * the elements of `host`'s own tree on its composed path.
   */
  static *lightPath(event: Event, host: Element): Generator<Element> {
    const scope = host.getRootNode()
    for (const target of event.composedPath()) {
      if (target === host) return
      // elements only:  the path ends in shadow roots, the document and the window, which can't `matches()`
      const element = target as Partial<Element>
      if (element.matches && element.getRootNode?.() === scope) yield target as Element
    }
  }
}

////////////////
// ## Select
////////////////

/** A select's value:  one string, or one per chosen option with `multiple`. */
export type SelectValue = string | string[]

/** `options` property of `<ui-select>`:  the `MenuOptions` model's option shape, as the dropdown's. */
export type SelectOptions = readonly E.MenuOption[]

/** `detail` of `ui-changed`, from `<ui-select>`. */
export type SelectChangeDetail = {
  /** value after the change */
  value: SelectValue
  /** event of the person's action, when there was one */
  originalEvent?: Event
}

////////////////
// ## Search
////////////////

/**
 * One result of a `<ui-search>`, Fomantic's result fields;
 * other fields may ride along (`search-fields` can name them).
 */
export type SearchResult = {
  /** shown, and what choosing the result puts in the input */
  title: string
  /** shown under the title */
  description?: string
  /** image URL, shown at the result's end */
  image?: string
  /** `alt` of the image;  default `""` (decorative) */
  alt?: string
  /** shown at the end, in green */
  price?: string
  /** the `category` variation groups a LOCAL source by it */
  category?: string
  /** choosing the result follows it;  the result is a link */
  url?: string
  /** Fomantic's result id:  the page's own, unread here;  it rides along in `ui-select`'s `result` */
  id?: string
  [field: string]: unknown
}

/** A named group of results, Fomantic's category shape (`{ name, results }`). */
export type SearchCategory = {
  /** the category's heading */
  name: string
  /** its results, in order */
  results: readonly SearchResult[]
}

/**
 * What a remote `url` may answer, as Fomantic's API search:
 * - `{ results: SearchResult[] }` -- standard
 * - `{ results: { [key]: SearchCategory } }` or `{ results: SearchCategory[] }` -- category
 * - a bare `SearchResult[]`
 */
export type SearchResponse =
  | readonly SearchResult[]
  | { results?: readonly SearchResult[] | readonly SearchCategory[] | Readonly<Record<string, SearchCategory>> }

/**
 * How a local search matches, Fomantic's `fullTextSearch`:
 * a query at the START of a word always matches (and sorts first);  then
 * - `exact` -- anywhere in the field (default)
 * - `fuzzy` -- its characters in order, gaps allowed (Fomantic's `true`)
 * - `prefix` -- nothing more (Fomantic's `false`)
 * - `some` -- any of its words, anywhere
 * - `all` -- all of its words, anywhere in the fields together
 *
 * A const object (the `Key` shape), so `SearchMatcher` compares `match === UIT.SearchMatch.fuzzy`.
 */
export const SearchMatch = { exact: "exact", fuzzy: "fuzzy", prefix: "prefix", some: "some", all: "all" } as const
/** One of `SearchMatch`'s values, e.g. `"fuzzy"`. */
export type SearchMatch = (typeof SearchMatch)[keyof typeof SearchMatch]

/** Every `SearchMatch`, in Fomantic's order:  the vocabulary's `full-text-search` values. */
export const SearchMatches = [
  SearchMatch.exact,
  SearchMatch.fuzzy,
  SearchMatch.prefix,
  SearchMatch.some,
  SearchMatch.all
] as const

/** `detail` of the cancelable `ui-select`, from `<ui-search>`. */
export type SearchSelectDetail = {
  /** the result chosen */
  result: SearchResult
  /** event of the person's action, when there was one */
  originalEvent?: Event
}

/** `detail` of `ui-searched`:  the query about to run. */
export type SearchQueryDetail = {
  /** the query */
  query: string
  /** event of the person's action, when there was one */
  originalEvent?: Event
}

/** `detail` of `ui-replied`:  what a query found (before `max-results` for a remote one). */
export type SearchResultsDetail = {
  /** the query */
  query: string
  /** what matched */
  results: readonly SearchResult[]
}

/** `detail` of `ui-changed`, from `<ui-search>`:  its text was committed. */
export type SearchChangeDetail = {
  /** the committed text */
  value: string
  /** event of the person's action, when there was one */
  originalEvent?: Event
}

////////////////
// ## Toast
////////////////

/**
 * Why a `<ui-toast>` is closing, in `ui-closing` / `ui-closed`'s `detail.reason`.
 * - `timeout` -- its display time ran out
 * - `close` -- the close icon
 * - `click` -- a click on it (`close-on-click`)
 * - `escape` -- Escape with focus inside it
 * - `approve` / `deny` / `action` -- an action button (after its own `ui-approving` / `ui-denying`)
 * - `dismiss` -- script:  `element.close()`, `UI.toasts.dismiss(id)`
 * - `close-all` -- `UI.overlays.closeAll("toast")`
 */
export type ToastCloseReason =
  | "timeout"
  | "close"
  | "click"
  | "escape"
  | "approve"
  | "deny"
  | "action"
  | "dismiss"
  | "close-all"

/** `detail` of the cancelable `ui-closing`, and of `ui-closed` (without the event). */
export type ToastCloseDetail = {
  /** why it's closing */
  reason: ToastCloseReason
  /** event of the person's action, when there was one */
  originalEvent?: Event
}

/** `detail` of `ui-opened`. */
export type ToastShowDetail = {
  /** ms it stays before closing itself;  `0` for "until closed" */
  displayTime: number
}

/** `detail` of the cancelable `ui-approving` / `ui-denying`, from a `<ui-toast>`. */
export type ToastActionDetail = {
  /** the button (or other element) that was activated, in the light DOM */
  action: Element
  /** event of the person's action, when there was one */
  originalEvent?: Event
}

////////////////
// ## Nag
////////////////

/** Where a `<ui-nag>` remembers its dismissal (`storage`). */
export type NagStorage = "local" | "session" | "cookie"

/**
 * Why a `<ui-nag>` is closing, in `ui-closing` / `ui-closed`'s `detail.reason`.
 * - `close` -- its close icon (the dismissal is stored)
 * - `timeout` -- its display time ran out (nothing stored)
 * - `dismiss` -- script:  `element.close()` (stored)
 */
export type NagCloseReason = "close" | "timeout" | "dismiss"

/** `detail` of the cancelable `ui-closing`, and of `ui-closed` (without the event). */
export type NagCloseDetail = {
  /** why it's closing */
  reason: NagCloseReason
  /** event of the person's action, when there was one */
  originalEvent?: Event
}

////////////////
// ## Sticky
////////////////

/** Which viewport edge a `<ui-sticky>` is stuck to. */
export type StickyEdge = "top" | "bottom"

/** `detail` of `ui-stuck` / `ui-unstuck`. */
export type StickyDetail = {
  /** the edge it stuck to (`ui-stuck`) or left (`ui-unstuck`) */
  edge: StickyEdge
}

////////////////
// ## Embed
////////////////

/** Known video hosts of `<ui-embed source>`. */
export type EmbedSource = "youtube" | "vimeo"

/** `detail` of the cancelable `ui-loading`, from a `<ui-embed>` about to load its frame. */
export type EmbedActivateDetail = {
  /** the frame's `src`, parameters included */
  url: string
  /** event of the person's action, when there was one */
  originalEvent?: Event
}

////////////////
// ## Animation
//
// Fomantic's animation names, as `<ui-transition>` always took them, for:
// - the shared `animation` attribute every element takes (`SharedVocabulary`)
// - `elementSetup.animation`, a family's default
////////////////

/** Fomantic's appear / disappear animations:  run `in` or `out`, as `visible` / `hidden` change. */
export const VisibilityAnimations = [
  "fade",
  "fade up",
  "fade down",
  "fade left",
  "fade right",
  "scale",
  "zoom",
  "drop",
  "browse",
  "browse right",
  "fly",
  "fly up",
  "fly down",
  "fly left",
  "fly right",
  "slide",
  "slide up",
  "slide down",
  "slide left",
  "slide right",
  "swing",
  "swing up",
  "swing down",
  "swing left",
  "swing right",
  "horizontal flip",
  "vertical flip"
] as const

/**
 * Fomantic's attention animations, and `coin` (ours):  run in place, visibility unchanged (`<ui-transition>`'s
 *   `transition()`).
 * - `coin`:  one turn about the upright axis, like a coin spun on a table, then a rest;  `looping`, a "working on it"
 *   mark (Owen, 2026-11-03, epic `epic-engine` I214)
 * - As an element's `animation`, showing and hiding happen at once.
 */
export const AttentionAnimations = ["flash", "shake", "bounce", "tada", "pulse", "jiggle", "glow", "coin"] as const

/** `animation="none"`:  no motion, for the element and everything inside it (`--ui-motion: none`). */
export const NO_ANIMATION = "none"

/** Every value `animation` takes:  Fomantic's names, then `none`. */
export const Animations = [...VisibilityAnimations, ...AttentionAnimations, NO_ANIMATION] as const

/**
 * The sizes of a header or a button, and one more past `massive`:  `poster`, a logo's or a title's
 * (epic `language` P35, I63).
 * - `poster` grows with the window, between a floor and a ceiling:  each family's tokens say them
 *   (`--ui-header-poster-min` ...).
 * - Only where a family draws it:  every other `size` stops at `massive`.
 */
export const PosterSizes = ["mini", "tiny", "small", "medium", "large", "big", "huge", "massive", "poster"] as const

/**
 * The faces the shared `font` takes, any together (`font="bold italic"`;  epic `ui-gaps` P3):  how letters look.
 * - `heavy`:  heavier than `bold`, the theme's `--ui-font-weight-heavy` (900), for a poster's title
 *   (epic `language` P35, I63)
 * - `all-caps` and `title-caps` change its letters' case (Owen, 2026-10-27):
 *   every letter a capital, or each word's first.
 * - `<ui-text>` draws each as its HTML element (`<strong>`, `<em>`, `<code>`, `<mark>`, `<sub>`, `<sup>` ...),
 *   and takes each as a bare attribute too (`<ui-text bold>`;  epic `elemental-spell` P26);
 *   every other element shows the look alone (`reset.css`).
 */
export const FontFaces = [
  "bold",
  "heavy",
  "italic",
  "underline",
  "strikethrough",
  "code",
  "highlight",
  "subscript",
  "superscript",
  "all-caps",
  "title-caps"
] as const

/** One of them. */
export type FontFace = (typeof FontFaces)[number]

/**
 * The families the shared `font` takes, the theme's (epic `elemental-spell` P26):  `font="bold serif"`.
 * - One at a time:  written together, the first of `code`, `headline`, `subhead`, `serif`, `sans-serif`,
 *   `typewriter` wins.
 * - Each is a theme token:  `--ui-font-family-heading`, `-subhead`, `-serif`, `-sans`, `-typewriter`;
 *   `code` is a face, `<code>`'s look.
 */
export const FontFamilies = ["headline", "subhead", "serif", "sans-serif", "typewriter"] as const

/** One of them. */
export type FontFamily = (typeof FontFamilies)[number]

/**
 * Every word the shared `font` takes:  its faces, then its families.
 * - And a size, not a word:  `font="14"` is 14px, `font="10/20"` 10px on 20px lines
 *   (`UIComponent.sharedFontSize`).
 */
export const FontWords = [...FontFaces, ...FontFamilies] as const

/** One of them. */
export type FontWord = (typeof FontWords)[number]

/** One of `Animations`, Fomantic's spelling (`fade up`), or `"none"`. */
export type Animation = (typeof Animations)[number]

/** The animation used when neither the element nor its family names one. */
export const DEFAULT_ANIMATION = "fade" satisfies Animation

/**
 * The custom property `animation="none"` sets, which every element inside inherits:  `--ui-motion: none`.
 * - A page turns all motion off with `<ui-root animation="none">`, or `:root { --ui-motion: none }`.
 */
export const MOTION_PROPERTY = "--ui-motion"

/**
 * Fomantic's animations, added to spell-element's (`E.ElementAnimation`), so a family's `elementSetup.animation` and
 * an element's `animationToRun` are Spell UI's `Animation`.
 */
declare module "spell/element/elements.types" {
  interface ElementAnimations extends Record<Animation, true> {}
}

/**
 * Lookups between Fomantic's animation names (`fade up`) and the runtime's catalogue (`fade-up`, `E.AnimationNames`).
 * - Static:  pure lookups over the tables above.
 */
export class AnimationLookup {
  /** Fomantic's name for `animation` (either spelling), or `undefined` when it isn't one. */
  static fomanticNameFor(animation: string): Animation | undefined {
    const text = animation.trim().replace(/\s+/g, " ")
    if ((Animations as readonly string[]).includes(text)) return text as Animation
    return Animations.find((name) => AnimationLookup.runtimeNameFor(name) === text)
  }

  /** The runtime catalogue's name for Fomantic's:  `fade up` => `fade-up`, `horizontal flip` => `flip-horizontal`. */
  static runtimeNameFor(animation: string): E.AnimationName {
    const special = RUNTIME_ANIMATION_NAMES[animation]
    return (special ?? animation.replace(/ /g, "-")) as E.AnimationName
  }

  /** An attention animation (runs in place, `shake`)? */
  static isAttention(animation: string): boolean {
    return (AttentionAnimations as readonly string[]).includes(animation)
  }

  /**
   * Which runtime keyframes to run for `animation`, in a family whose own sheet animates it
   * (a modal's or a popup's CSS transition).
   * - `undefined`:  leave it to the sheet, for
   *   - `familyAnimation`:  the family's default (its `elementSetup.animation`), the look its sheet draws
   *   - `none`:  at once, since turning motion off stills the sheet's transition too
   *   - an attention animation (`shake`)
   * - Any other:  its runtime name, for `UI.transitions` to run instead of the sheet's.
   */
  static keyframesBeside(animation: Animation, familyAnimation: Animation): E.AnimationName | undefined {
    if (animation === NO_ANIMATION || animation === familyAnimation) return undefined
    return AnimationLookup.isAttention(animation) ? undefined : AnimationLookup.runtimeNameFor(animation)
  }
}

/** Fomantic names whose runtime name isn't the kebab-cased one. */
const RUNTIME_ANIMATION_NAMES: Readonly<Record<string, string>> = {
  "horizontal flip": "flip-horizontal",
  "vertical flip": "flip-vertical",
  slide: "slide-down",
  swing: "swing-down"
}

////////////////
// ## Transition
////////////////

/** `detail` of `ui-opened` / `ui-closed` / `ui-animated`, from a `<ui-transition>` once an animation has run. */
export type TransitionDetail = {
  /** shown now */
  visible: boolean
  /** the animation that ran, Fomantic's name (`fade up`) */
  animation: string
}

/**
 * Invoker commands a `<ui-transition>` answers, `<button commandfor="id" command="--toggle">`:
 * - `--show` / `--close` / `--toggle` -- animate in / out / whichever it isn't
 * - `--transition` -- run its `animation` (an attention one in place)
 */
export const TransitionCommands = {
  show: "--show",
  close: "--close",
  toggle: "--toggle",
  transition: "--transition"
} as const

////////////////
// ## Dimmer
////////////////

/**
 * Why a `<ui-dimmer>` is hiding, in `ui-closing`'s `detail.reason`.
 * - `escape` / `close-all` -- as `UI.overlays` asks (a page dimmer)
 * - `click` -- a click on the dimmer itself, outside its content (`closedby="any"`)
 * - `hover` -- the pointer and focus left a `show-on="hover"` dimmer's target
 */
export type DimmerCloseReason = "escape" | "close-all" | "click" | "hover"

/** `detail` of the cancelable `ui-opening`, and of `ui-opened` / `ui-closed` (after the transition). */
export type DimmerOpenDetail = {
  /** state it's entering / entered:  shown or hidden (the shared `visible`) */
  visible: boolean
  /** event of the person's action, when there was one */
  originalEvent?: Event
}

/** `detail` of the cancelable `ui-closing`. */
export type DimmerCloseDetail = {
  /** always `false`:  it's hiding */
  visible: false
  /** why it's hiding */
  reason: DimmerCloseReason
  /** event of the person's action, when there was one */
  originalEvent?: Event
}

////////////////
// ## Sidebar
////////////////

/**
 * Why a `<ui-sidebar>` is closing, in `ui-closing`'s `detail.reason`.
 * - `escape` / `outside` / `close-all` -- as `UI.overlays` asks;
 *   `outside` is a click on the pusher (or anywhere else outside the sidebar)
 * - `close` -- the `--close` / `--toggle` invoker command
 */
export type SidebarCloseReason = "escape" | "outside" | "close-all" | "close"

/** `detail` of the cancelable `ui-opening`, and of `ui-opened` / `ui-closed` (after the transition). */
export type SidebarOpenDetail = {
  /** state it's entering / entered */
  visible: boolean
  /** event of the person's action, when there was one */
  originalEvent?: Event
}

/** `detail` of the cancelable `ui-closing`. */
export type SidebarCloseDetail = {
  /** always `false`:  it's closing */
  visible: false
  /** why it's closing */
  reason: SidebarCloseReason
  /** event of the person's action, when there was one */
  originalEvent?: Event
}

/****************
 * ### `ToggleCommands`
 * Invoker commands that show, close or toggle an element (`<button commandfor="id" command="--toggle">`),
 * answered by `<ui-modal>`, `<ui-flyout>`, `<ui-sidebar>`, `<ui-dimmer>`, `<ui-popup>`, `<ui-dropdown>`
 * and `<ui-toast>` (`--close` only).
 * - Custom commands, since a custom element gets no built-in ones (`show-modal` only reaches a real `<dialog>`).
 * - All are user actions:  the cancelable `ui-opening` / `ui-closing` first.
 * - The words, `ToggleCommands.show` ... (as `TransitionCommands` / `ShapeCommands` hold theirs), and `action()`,
 *   the shared first step of every family's `onCommand`.
 * - Static:  one set of words per page.
 ****************/
export class ToggleCommands {
  /** `--show`:  open. */
  static readonly show = "--show"

  /** `--close`:  close, reason `close`. */
  static readonly close = "--close"

  /** `--toggle`:  either. */
  static readonly toggle = "--toggle"

  /**
   * What `event` asks of an element that is `open` now:
   * `"show"`, `"close"`, or `undefined` for a command it doesn't know (`--toggle` flips `open`).
   */
  static action(event: Event, open: boolean): "show" | "close" | undefined {
    const { command } = event as Event & { command?: string }
    if (command === ToggleCommands.show || (command === ToggleCommands.toggle && !open)) return "show"
    if (command === ToggleCommands.close || command === ToggleCommands.toggle) return "close"
    return undefined
  }
}

/** Custom state every `<ui-pusher>` carries:  `<ui-pushable>` finds and moves it by this, whatever its tag. */
export const PUSHER_HOST_STATE = "pusher"

/** Custom state every `<ui-sidebar>` carries:  `<ui-pushable>` finds its sidebars by this. */
export const SIDEBAR_HOST_STATE = "sidebar"

/** Custom state every `<ui-pushable>` carries:  a `<ui-sidebar>` finds its pushable by this. */
export const PUSHABLE_HOST_STATE = "pushable"

/**
 * Inherited tokens a `<ui-pushable>` sets INLINE on its root for its `<ui-pusher>`s (`UISidebar.css`),
 * from the visible sidebar:
 * - `transform` -- where the pusher moves (`translate3d(260px, 0, 0)`, `scale(0.75)`), `none` when nothing is open
 * - `origin` -- its `transform-origin` (scale down)
 * - `dimmed` -- `1` while a modal sidebar is open:  the pusher's dimmer shows
 * - `blurring` -- `1` while that sidebar is `blurring`:  the dimmer blurs the pusher
 * - PRIVATE (`--_ui-`):  switches the pushable decides, never a theming surface;
 *   `UISidebar.css` declares their defaults on the pushable box, which the inline values beat
 */
export const PusherTokens = {
  transform: "--_ui-pusher-transform",
  origin: "--_ui-pusher-origin",
  dimmed: "--_ui-pusher-dimmed",
  blurring: "--_ui-pusher-blurring"
} as const

/** What a visible `<ui-sidebar>` asks of its `<ui-pushable>` (`UIPushable.report()`). */
export type SidebarLayout = {
  /** where the pushers move, e.g. `translate3d(260px, 0, 0)`;  `none` for `overlay` */
  transform: string
  /** the pushers' `transform-origin` (`scale down`) */
  origin: string
  /** modal:  the pushers are dimmed and `inert` */
  modal: boolean
  /** the dimmer blurs */
  blurring: boolean
}

/** Fomantic's word widths (`thin sidebar`, `very wide flyout`):  `<ui-sidebar>` / `<ui-flyout>` `width` beside columns. */
export const WordWidths = ["very thin", "thin", "wide", "very wide"] as const

/** One of `WordWidths`. */
export type WordWidth = (typeof WordWidths)[number]

/****************
 * ### `WordWidthClasses`
 * The word a `width` adds before the noun (`ui left thin sidebar`),
 * shared by `<ui-sidebar>`, `<ui-flyout>` and their fallbacks:  `ClassBuilder`'s `width` kind only knows columns.
 ****************/
export class WordWidthClasses {
  /**
   * `width` as one of `WordWidths`, its words joined by spaces or dashes (`very-thin` ~== `very thin`);
   * `undefined` for columns or nothing.
   * - Takes `null`:  a fallback passes `getAttribute()`'s.
   */
  static classFor(width: string | number | null | undefined): WordWidth | undefined {
    const text = typeof width === "string" ? width.trim().replace(WORD_SEPARATORS, " ") : undefined
    return WordWidths.find((word) => word === text)
  }
}

/** Runs of spaces or dashes between a word width's words. */
const WORD_SEPARATORS = /[\s-]+/g

////////////////
// ## Shape
////////////////

/** Each way a `<ui-shape>` flips to its next side (Fomantic's `flip up` ... `flip back`), for `--flip-<way>`. */
export const ShapeFlips = ["up", "down", "left", "right", "over", "back"] as const

/** One of `ShapeFlips`. */
export type ShapeFlip = (typeof ShapeFlips)[number]

/**
 * Invoker commands a `<ui-shape>` answers, `<button commandfor="id" command="--next">`.
 * - `next` / `previous`:  turn to the next / previous side, the `direction` attribute's way
 * - `flip` + a `ShapeFlip`:  turn to the next side THAT way (`--flip-up` ...), Fomantic's `flip up` behaviour
 */
export const ShapeCommands = { next: "--next", previous: "--previous", flip: "--flip-" } as const

/** `detail` of `ui-changed`, from a `<ui-shape>` once it shows another side. */
export type ShapeChangeDetail = {
  /** index of the side now shown */
  activeIndex: number
  /** that side */
  side: Element
  /** how it got there */
  flip: ShapeFlip
}

/** Custom state every `<ui-side>` carries:  `<ui-shape>` finds its sides by this, whatever their tag. */
export const SIDE_HOST_STATE = "side"

////////////////
// ## Accordion
////////////////

/**
 * One panel of a `<ui-accordion>`:  a title child and the child after it,
 * wrapped in one `<details>` in the shadow root.
 * - `AccordionPanels.read()` keeps the same object while the pair is unchanged, so the panel isn't re-rendered.
 */
export type AccordionPanel = {
  /** the `<ui-title>` child */
  title: Element
  /** the element after it, usually a `<ui-content>`;  none when the title is last or another title follows */
  content?: Element
}

/**
 * A `<ui-section>`'s TITLE, as a page writes it:  the `label` attribute, else a `slot="label"` child.
 * - For what reads a page's sections:  the toc, the search outline.
 */
export const SectionTitle = {
  /** Its title's text, whitespace as written;  `undefined` when it has none. */
  textOf(section: Element): string | undefined {
    const said = section.getAttribute("label")
    if (said) return said
    const slotted = [...section.children].find((child) => child.getAttribute("slot") === "label")
    return slotted ? (slotted.textContent ?? undefined) : undefined
  }
} as const

/** `detail` of the cancelable `ui-opening` / `ui-closing`, from a `<ui-section>`. */
export type SectionToggleDetail = {
  /** state the section is ABOUT to enter:  `true` unfolding */
  open: boolean
  /** the `<ui-section>` */
  section: Element
  /** the click / key event on the toggle;  none for a browser-made change (find-in-page) */
  originalEvent?: Event
}

/** `detail` of the cancelable `ui-opening` / `ui-closing`, from a `<ui-accordion>`. */
export type AccordionToggleDetail = {
  /** panel index (0-based) */
  index: number
  /** state the panel is ABOUT to enter */
  open: boolean
  /** the panel's title element */
  title: Element
  /** its content element, if any */
  content?: Element
  /** the click / key event on the title;  none for a browser-made change (find-in-page) */
  originalEvent?: Event
}

////////////////
// ## Tab
////////////////

/** `<ui-tabs activation>`:  the WAI-ARIA APG's two ways a focused tab gets selected. */
export type TabActivation = "automatic" | "manual"

/** `detail` of the cancelable `ui-changed`, from a `<ui-tabs>`. */
export type TabChangeDetail = {
  /** value of the tab about to be selected */
  value: string
  /** that `<ui-tab>` pane */
  tab: Element
  /** click / key event, or the `hashchange` / `popstate` of `history` */
  originalEvent?: Event
}

/** `detail` of `ui-opened`, from a `<ui-tab>` each time it becomes the shown pane. */
export type TabShowDetail = {
  /** the pane's value */
  value: string
  /** the first time it's shown:  fill a lazy pane now */
  first: boolean
}

////////////////
// ## Calendar
////////////////

/** `<ui-calendar type>`:  what it picks, and so the ISO shape of its value. */
export type CalendarType = "date" | "time" | "datetime" | "month" | "year"

/** A view of the picker, coarse to fine;  also the unit a cell stands for. */
export type CalendarMode = "year" | "month" | "day" | "hour" | "minute"

/** `detail` of the cancelable `ui-changed`, from a `<ui-calendar>`. */
export type CalendarChangeDetail = {
  /**
   * the new value, ISO by `type`:  `2026-09-30`, `14:30`, `2026-09-30T14:30`, `2026-09`, `2026`;
   * `""` when cleared
   */
  value: string
  /** the click / key / `change` event */
  originalEvent?: Event
}

/** `detail` of the cancelable `ui-opening` / `ui-closing`, from a popup `<ui-calendar>`. */
export type CalendarOpenDetail = {
  /** the state it's about to take */
  open: boolean
  /** the click / key event;  none for a dismissal from `UI.overlays` */
  originalEvent?: Event
}

////////////////
// ## Keys
////////////////

/**
 * `KeyboardEvent.key` of every key a family handles:  `event.key === UIT.Key.arrowDown`.
 * - ONE set for every family (epic `wwod-spell-ui`, P2), instead of a constant per family per key.
 */
export const Key = {
  arrowUp: "ArrowUp",
  arrowDown: "ArrowDown",
  arrowLeft: "ArrowLeft",
  arrowRight: "ArrowRight",
  home: "Home",
  end: "End",
  pageUp: "PageUp",
  pageDown: "PageDown",
  enter: "Enter",
  space: " ",
  escape: "Escape",
  tab: "Tab",
  backspace: "Backspace",
  delete: "Delete"
} as const
/** One of `Key`'s values, e.g. `"ArrowDown"`. */
export type Key = (typeof Key)[keyof typeof Key]

////////////////
// ## Selectors
////////////////

/** Selector of a disabled custom element (`:state(disabled)`). */
export const DISABLED_STATE = ":state(disabled)"

////////////////
// ## Attributes and their values
////////////////

/** The `ordered` attribute:  a numbered list or feed;  a nested one reads its outer one's. */
export const ORDERED = "ordered"

/** The `close` word:  the close reason of a close icon or command, the close button's part and text key. */
export const CLOSE = "close"

/** A side:  the `left` position word. */
export const LEFT = "left"

/** A side:  the `top` position word. */
export const TOP = "top"

/** A side:  the `bottom` position word. */
export const BOTTOM = "bottom"

/** Transition direction:  showing (`UI.transitions.animate({ direction })`). */
export const IN = "in"

/** Transition direction:  hiding. */
export const OUT = "out"

////////////////
// ## Class and part words
////////////////

/** The `active` state / class word. */
export const ACTIVE = "active"

/** The `disabled` state / class word. */
export const DISABLED = "disabled"

/** The `selected` state / class word. */
export const SELECTED = "selected"

/** The `animating` class word:  a box mid-transition. */
export const ANIMATING = "animating"

/** The `visible` class / state word:  a shown sidebar, tab or transition. */
export const VISIBLE = "visible"

/** The `title` class word:  an accordion's, a section's, a search result's. */
export const TITLE = "title"

/** The `button` class noun:  toasts and `UI.modals` find the button family's tag by it (`<ui-button>`). */
export const BUTTON = "button"

/** The `content` word:  a part, a class, a slot. */
export const CONTENT = "content"

/** The `header` word:  a part, a class, a slot. */
export const HEADER = "header"

/** The `heading` attribute:  the heading shorthand of a card, modal, message ... (its old name `header`). */
export const HEADING = "heading"

/** The `appearance` attribute:  a tag's look, several words at once (epic `ui-gaps` P4;  `basic`, `raised` ...). */
export const APPEARANCE = "appearance"

/** The `description` word:  a part, a class. */
export const DESCRIPTION = "description"

/** The `icon` word:  a part, a class, a slot. */
export const ICON = "icon"

/** Grammar word the element adds itself (not an attribute):  the `icon` class. */
export const ICON_CLASS = "icon"

/** The `image` word:  a part, a class. */
export const IMAGE = "image"

/** The `item` word:  an item's part noun, class and `type`. */
export const ITEM = "item"

/** The `label` word:  a part, a class. */
export const LABEL = "label"

/** The `message` word:  a class, a part. */
export const MESSAGE = "message"

/** The `text` word:  a class, a part, a value (`language="text"`). */
export const TEXT = "text"

/** The `bar` class word (a progress bar, a toast's progress). */
export const BAR = "bar"

/** The `basic` class word. */
export const BASIC = "basic"

/** The `fluid` class word. */
export const FLUID = "fluid"

/** Class words of a close button's icon (`close icon`). */
export const CLOSE_CLASS = "close icon"

/** Class word of a text field's clear button box (`ClearButton`, `UIInput.css`). */
export const CLEAR_CLASS = "clear"

/** Class word of a text field's shortcut keys box (`FieldShortcut`, `UIInput.css`). */
export const SHORTCUT_CLASS = "shortcut"

/** Glyph of a search field's icon:  Font Awesome's magnifying glass. */
export const SEARCH_ICON = "magnifying-glass"

/** Glyph of a close button's icon (Fomantic's `close icon`);  also a text field's clear button's `x`. */
export const CLOSE_ICON = "xmark"

/** Text a native fallback's close button shows instead of `CLOSE_ICON`'s glyph (no icon packs without Solid). */
export const CLOSE_TEXT = "×"

/**
 * Prefix of the colour remap class a coloured box adds without the `ui` word (`ui-red`):
 * an item, a step, a feed event.
 * - Why:  the generic remap (`colors.css`) keys on `.ui.red` or `.ui-red`.
 */
export const COLOR_CLASS_PREFIX = "ui-"

/** Utility class (`utilities.css`, adopted in every root) of a visually hidden announcement. */
export const VISUALLY_HIDDEN = "ui-visually-hidden-force"

////////////////
// ## Form words
////////////////

/** The form states:  tint a form, field or input and show the matching `<ui-message>`s. */
export const FormStates = ["error", "info", "success", "warning"] as const

/** One of `FormStates`. */
export type FormState = (typeof FormStates)[number]

/** The `notEmpty` validation rule a `required` field applies. */
export const REQUIRED_RULE: E.ValidationRule = "notEmpty"

////////////////
// ## Patterns
////////////////

/** Runs of whitespace:  between query words, class words, country names. */
export const WHITESPACE = /\s+/

/** A duration of bare digits, in ms (`duration="300"`). */
export const DIGITS = /^\d+(\.\d+)?$/

////////////////
// ## Form controls:  the attributes and states every control with a value shares (`FormComponent`)
////////////////

/**
 * The form attributes every control with a value declares, ONE shape each:  its vocabulary takes them by name.
 * - `UIT.FormControlAttributes.name` as it is, or `{ ...UIT.FormControlAttributes.required, description: "..." }`
 *   where the control says more.
 * - `readonly` is the same everywhere:  the `readOnly` property, a plain boolean, as the platform's;
 *   its class word `read-only` is what the controls' sheets style.
 */
export const FormControlAttributes = {
  name: { name: "name", group: "name", kind: "string", description: "Form field name." },
  required: {
    name: "required",
    group: "form",
    kind: "boolean",
    description: "Form validation:  a value must be chosen."
  },
  readonly: {
    name: "readonly",
    group: "form",
    kind: "keyOnly",
    property: "readOnly",
    key: "read-only",
    description: "Shows its value but can't be changed;  submitted with the form (unlike `disabled`)."
  },
  placeholder: { name: "placeholder", group: "form", kind: "string", description: "Hint shown while empty." },
  parameter: {
    name: "parameter",
    group: "form",
    kind: "string",
    description:
      'Keep the value in the page\'s address, as this query parameter (`parameter="s"` => `?s=van+gogh`):  ' +
      "each change it settles on is a new history entry, so Back and Forward step through them, " +
      "and a page opened on the address starts with that value.  Other parameters are kept;  an empty value " +
      "takes its own out."
  }
} as const

/** The states every control with a value has (`FormComponent`):  its vocabulary takes them by name, as above. */
export const FormControlStates = {
  readonly: { name: "readonly", description: "`readonly`:  can't be changed." },
  invalid: {
    name: "invalid",
    description: "Fails validation, once a person has interacted (`:user-invalid` semantics)."
  }
} as const

////////////////
// ## Sources:  shared by ui-include, ui-code, ui-markdown (`LoadableComponent`)
////////////////

/**
 * When a `source` is fetched (Astro's islands):
 * - `eager`:  now
 * - `visible`:  once scrolled into view
 * - `idle`:  when the browser is idle, or 2s later at most
 */
export const SourceLoadModes = ["eager", "visible", "idle"] as const

/** One of `SourceLoadModes`. */
export type SourceLoadMode = (typeof SourceLoadModes)[number]

/** Attributes every source element has;  spread first into its vocabulary's `attributes`. */
export const SourceAttributes = [
  {
    name: "source",
    kind: "string",
    description:
      "URL of the file to show, relative to the page;  same origin only (another site's URL shows an error).  " +
      "Changing it loads the new file.  Without it, the element shows its own content."
  },
  {
    name: "load",
    kind: "enum",
    values: SourceLoadModes,
    default: "eager",
    description:
      "When to fetch `source`:  `eager` (at once), `visible` (once scrolled into view) or `idle` (when the browser " +
      "has nothing else to do).  Like Astro's `client:visible` / `client:idle`."
  }
] as const

/** Events every source element dispatches;  spread into its vocabulary's `events`. */
export const SourceEvents = [
  {
    name: "ui-loaded",
    detail: "{ source?: string, content: string }",
    description: "Content arrived:  fetched from `source`, or read from the element's own content."
  },
  {
    name: "ui-changed",
    detail: "{ content: string }",
    description: "The `content` property was set:  the element shows the new text, and is `dirty` until saved."
  },
  {
    name: "ui-saving",
    detail: "{ source?: string, content: string, etag?: string }",
    cancelable: true,
    description:
      "`host.save()` is about to save:  `preventDefault()` to save it yourself (an editor posting elsewhere)."
  },
  {
    name: "ui-saved",
    detail: "{ source?: string, etag?: string }",
    description: "Saved;  `etag` is the file's new version."
  },
  {
    name: "ui-error",
    detail:
      "{ kind: 'load' | 'cross-origin' | 'file-protocol' | 'save' | 'conflict' | 'no-saver' | 'render', source?: string, error: unknown }",
    cancelable: true,
    description:
      "Loading, showing or saving failed;  `kind` says why.  Load and render failures show an error message " +
      "unless cancelled;  save failures keep the content as it is."
  }
] as const

/** Parts every source element has. */
export const SourceParts = [
  { name: "loader", description: "The `<ui-loader>` shown while `source` loads." },
  { name: "error", description: "The `<ui-message>` shown when loading or showing failed." }
] as const

/** States every source element has. */
export const SourceStates = [
  { name: "loading", description: "Fetching `source`." },
  { name: "error", description: "Loading or showing failed:  the error message shows." },
  { name: "saving", description: "`save()` is in progress." },
  { name: "dirty", description: "`content` changed since it was loaded or saved." }
] as const

/**
 * Error messages of a failed load;  `{source}` is the URL as written.
 * - Spread on their own by `<ui-section>` / `<ui-accordion>`, whose `source` body shows them (`LoadableBody`).
 */
export const SourceFailureTexts = [
  { key: "sourceLoadError", text: "Couldn't load {source}.", description: "The fetch failed." },
  {
    key: "sourceCrossOrigin",
    text: "Can't show {source}:  only files from this site can be shown.",
    description: "`source` is on another origin."
  },
  {
    key: "sourceFileProtocol",
    text: "Can't load {source}:  this page was opened from disk.  Open it from a web server to see it.",
    description: "The page is a `file://` page."
  },
  { key: "sourceRenderError", text: "Couldn't show {source}.", description: "The text arrived, but couldn't be shown." }
] as const

/** Texts every source element shows;  `{source}` is the URL as written. */
export const SourceTexts = [
  { key: "sourceLoading", text: "Loading {source}", description: "Accessible name of the loader." },
  ...SourceFailureTexts
] as const

/** `detail` of `ui-loaded`. */
export type SourceLoadDetail = {
  /** `source` as written, or `undefined` for the element's own content */
  source?: string
  /** the text */
  content: string
}

/** `detail` of `ui-changed`. */
export type SourceChangeDetail = {
  /** the new text */
  content: string
}

/** `detail` of the cancelable `ui-saving`. */
export type SourceSaveDetail = {
  /** `source` as written, or `undefined` for the element's own content */
  source?: string
  /** what's about to be saved */
  content: string
  /** version it was edited from */
  etag?: string
}

/** `detail` of `ui-saved`. */
export type SourceSavedDetail = {
  /** `source` as written, or `undefined` for the element's own content */
  source?: string
  /** the file's new version */
  etag?: string
}

/** `detail` of a source element's `ui-error`. */
export type SourceErrorDetail = {
  /** why, see `E.SourceErrorKind` */
  kind: E.SourceErrorKind
  /** `source` as written, or `undefined` for the element's own content */
  source?: string
  /** what was thrown */
  error: unknown
}

////////////////
// ## Source bodies:  shared by ui-section and ui-accordion (`LoadableBody`)
////////////////

/**
 * Attributes of an element whose BODY can come from a file, loaded the first time it opens;
 * spread into its vocabulary's `attributes`:
 * `<ui-section>`, and so every subclass reusing its vocabulary (`<ui-accordion>`).
 */
export const SourceBodyAttributes = [
  {
    name: "source",
    kind: "string",
    description:
      "URL of an HTML file whose `<body>` is the content, fetched the first time it opens (at once when it starts " +
      "open);  same origin only.  Any content already there is a placeholder the file replaces.  " +
      "`load()` fetches it now, `reload()` again."
  },
  {
    name: "selector",
    kind: "string",
    replaces: ["select"],
    description:
      "With `source`:  a CSS selector;  only its first match in the file becomes the content.  Its old name was `select`."
  }
] as const

/** Events of a source body;  spread into the vocabulary's `events`. */
export const SourceBodyEvents = [
  {
    name: "ui-loading",
    detail: "{ source: string }",
    description: "The `source` file is on its way:  the section unfolded for the first time, or `reloadBody()`."
  },
  {
    name: "ui-loaded",
    detail: "{ source: string, content: string }",
    description: "The `source` file arrived and its body is in place (`content` is the file's text)."
  },
  {
    name: "ui-error",
    detail: "{ kind: 'load' | 'cross-origin' | 'file-protocol' | 'render', source: string, error: unknown }",
    cancelable: true,
    description:
      "The `source` file couldn't be loaded or shown;  `kind` says why.  An error line shows in the content " +
      "unless cancelled;  opening it again tries again."
  }
] as const

/** Parts of a source body. */
export const SourceBodyParts = [
  { name: "error", description: "With `source`:  the line saying the file couldn't be loaded." }
] as const

/** States of a source body (`loading` is the element's own:  `<ui-section>` already has one). */
export const SourceBodyStates = [
  { name: "loaded", description: "With `source`:  the file's body is in place." },
  { name: "error", description: "With `source`:  the file couldn't be loaded or shown." }
] as const

////////////////
// ## Theme editor
////////////////

/** The hues a theme editor's colours are picked from:  Spell UI's own, `primary` and `secondary` left out. */
export const ThemeHues = [
  "red",
  "orange",
  "yellow",
  "olive",
  "green",
  "teal",
  "blue",
  "violet",
  "purple",
  "pink",
  "brown",
  "grey",
  "black"
] as const
/** One of `ThemeHues`, e.g. `"pink"`. */
export type ThemeHue = (typeof ThemeHues)[number]

/** The fonts a theme editor offers, each already on people's computers (`ThemeDraft` has their stacks). */
export const ThemeFonts = ["system", "rounded", "serif", "georgia", "humanist", "verdana", "mono"] as const
/** One of `ThemeFonts`, e.g. `"rounded"`. */
export type ThemeFont = (typeof ThemeFonts)[number]

/** How rounded a theme's corners are, least first. */
export const ThemeCorners = ["sharp", "soft", "round", "pill"] as const
/** One of `ThemeCorners`. */
export type ThemeCorner = (typeof ThemeCorners)[number]

/** How far a theme's surfaces lift off the page, least first. */
export const ThemeDepths = ["flat", "soft", "lifted"] as const
/** One of `ThemeDepths`. */
export type ThemeDepth = (typeof ThemeDepths)[number]

/** How much of the page shows through a glass theme's surfaces (fruity's), most first. */
export const ThemeGlasses = ["clear", "frosted", "solid"] as const
/** One of `ThemeGlasses`. */
export type ThemeGlass = (typeof ThemeGlasses)[number]

/**
 * A theme as `<ui-theme-editor>` makes it:  a base theme, and what's changed on it.
 * - Its `value`, its `ui-changed` and `ui-saved` details, and what `SavedTheme` keeps in the browser.
 * - Every choice but `name` and `base` is optional:  left out, the base theme's own stays.
 */
export type ThemeChoices = {
  /** what people call it;  names its file, `themes/<name>.css` */
  name: string
  /** the `UI.themes` name it changes, e.g. `fruity` */
  base: string
  /** the main action colour */
  primary?: ThemeHue
  /** second-choice buttons, quieter highlights */
  secondary?: ThemeHue
  /** tints the page behind everything (and a glass theme's wallpaper) */
  background?: ThemeHue
  /** titles and headings */
  headingFont?: ThemeFont
  /** everything else */
  bodyFont?: ThemeFont
  /** everyday text, in px:  `--ui-font-size` */
  textSize?: number
  /** how rounded buttons, fields and cards are */
  corners?: ThemeCorner
  /** how far surfaces lift */
  depth?: ThemeDepth
  /** a glass theme's see-through:  fruity's only */
  glass?: ThemeGlass
  /** tokens set by hand, by CSS name (`--ui-radius-l`):  each wins over what the choices above set */
  tokens?: Readonly<Record<string, ThemeTokenEdit>>
}

/** A token set by hand in `<ui-theme-editor>`:  one value for both schemes, or one per scheme. */
export type ThemeTokenEdit = { both: string } | { light?: string; dark?: string }

////////////////
// ## Theme names
////////////////

/**
 * The `document` event `UI.themes.apply()` sends once a theme's sheets are on the page:  `CustomEvent<{ name }>`,
 * `name` `undefined` for none.
 * - For what reads a theme's colours off the page and must read them again (the editor's code, `CodeThemes`).
 */
export const THEME_APPLIED_EVENT = "ui-theme-applied"

/**
 * A theme's names, ONE way for every place that shows or remembers one (epic `debut` P17, J94):
 * the theme menu (`<ui-theme-menu>`, `ThemePreference`) and the theme editor (its Start from, `SavedTheme`).
 * - Static and pure:  it reads only the name, and the theme list (`UI.themes`) it's handed.
 */
export class ThemeNames {
  /** A theme's name for people:  `merlot` => `Merlot`, `my-theme` => `My Theme`. */
  static titleOf(name: string): string {
    return name
      .split("-")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ")
  }

  /**
   * A remembered theme `name` as it's called NOW:  its new name when it was renamed (`Themes.RENAMED`,
   * `studio` => `merlot`), else `name` itself.
   * - `themes`:  `UI.themes`, once the runtime has loaded;  the list of renames is its class's.
   */
  static nameNow(themes: Themes, name: string): string {
    return (themes.constructor as typeof Themes).RENAMED[name] ?? name
  }
}

////////////////
// ## Headings and code in a text
////////////////

/** A family's `level` attribute:  the heading levels it may draw, and the one when unset. */
export type HeadingBounds = {
  /** lowest level allowed */
  readonly min: number
  /** highest level allowed */
  readonly max: number
  /** level when unset or not a number */
  readonly fallback: number
}

/** `<ui-header>`'s `level` attribute:  `"1"` ... `"6"`. */
export type HeadingLevelText = "1" | "2" | "3" | "4" | "5" | "6"

/****************
 * ### `HeadingLevels`
 * A `level` attribute as a heading level the element draws:  `<ui-example>`'s, and the docs widgets'
 * (`<ui-docs-api>`, `<ui-docs-tokens>`).
 * - Static:  pure.
 ****************/
export class HeadingLevels {
  /** `value` (an attribute) rounded and clamped to `bounds`;  `bounds.fallback` when unset or not a number. */
  static levelFor(value: unknown, bounds: HeadingBounds): number {
    const level = Math.round(Number(value ?? bounds.fallback))
    return Number.isFinite(level) ? Math.min(bounds.max, Math.max(bounds.min, level)) : bounds.fallback
  }

  /** `level` as `<ui-header>`'s `level` attribute:  `"1"` ... `"6"`, rounded and clamped to a real heading. */
  static attributeFor(level: number): HeadingLevelText {
    // clamped to 1 ... 6 just here, which TypeScript can't follow
    return String(Math.min(6, Math.max(1, Math.round(level)))) as HeadingLevelText
  }
}

/**
 * A backticked span in a description, its content in group 1:
 * `<ui-example>` and `<ui-docs-tokens>` split text on it and draw each odd piece as `<code>`.
 * - `<ui-docs-api>` follows CommonMark's longer fences instead (`InlineCode`):  its texts come from vocabularies.
 */
export const CODE_SPAN = /`([^`]+)`/g

////////////////
// ## Table of contents
////////////////

/**
 * Marks an element in another element's SHADOW root as an entry of the page's "On this page" list (`<ui-toc>`);
 * `entry`'s value is the entry's text.
 * - The list reads light DOM only, except the shadow roots of the tags `TocIndex.addShadowHost()` names
 *   (`<ui-docs-api>`):  there it lists these, in order, under the `<ui-section>` around the host.
 * - The element has an id, so the entry links to `#<id>`;  the page lands there (`HashLanding`), as the browser can't.
 * - `group`:  a GROUP (a tag's header);  the entries after it, to the next group, nest in it.
 */
export const TocMarks = { entry: "data-toc", group: "data-toc-group" } as const

/** `<ui-tree>`'s data items (`appearance="columns"`, `items`):  its own file, named here for the JSX types (`UIT.TreeItemData`). */
export type { TreeItemData } from "spell/ui/components/ui-tree/UITree.types"

////////////////
// ## A pane's state panes (`StatePanes`)
////////////////

/** The slots a pane shows in place of its content while it loads, or once it failed (`E.StatePanes`). */
export const StatePaneSlots = [
  {
    name: "loading",
    description:
      "While `loading`:  shown in place of the content (a skeleton, its own words), the pane's veil gone;  empty, " +
      "the veil as ever."
  },
  {
    name: "error",
    description:
      "While `error`:  shown in place of the content;  empty, the error's words (or \"Couldn't load this.\") and a " +
      "Try again button."
  }
] as const

/** The parts of a pane's state panes (`E.StatePanes`). */
export const StatePaneParts = [
  { name: "loading-pane", description: "The box round the `loading` slot, while it stands in for the content." },
  { name: "error-pane", description: "The box round the `error` slot, or the error message and Try again." }
] as const

/** The event a pane's Try again dispatches (`E.StatePanes`). */
export const StatePaneEvents = [
  {
    name: "ui-retry",
    detail: "{}",
    description: "Try again, in its error pane, was pressed:  read what failed again (Spell's failed reads do)."
  }
] as const
