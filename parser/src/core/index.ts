/**
 * `core` barrel -- core runtime library that compiled `spell` JS calls into (`core.foo(...)`).
 * - Compiled spell modules `import` what they use, e.g. `import { core, Thing, h } from "@spell/core"`:
 *   no globals.  See `SPELL_CORE_MODULE`.
 * - `core` is ONE object (constructed in `core.ts`), assembled by ACCRETION:
 *   each sibling module here does `Object.assign(core, <module>Methods)`
 *   as a top-level side effect when its file first loads -- see `defineCoreModule()` in `core.types.ts`.
 *   - The modules:  `collection-core`, `collection-other`, `deprecated`, `paths`, `string`, `dates`, `messages`, `tests`,
 *     `console`, `runtime`, `things`, `json`, `carry`, `ui`, `media`, `files`, `drawing`, `elements`, `references`, `described`, `acting`, `waiting`,
 *     `timers`, `asItComes`, `abilities`, `dimensions`, `sending`, `sites`, `tours`, `charts`, `editorDriving`, `browser`, `stepping` (its `_stepper`, outside the core contract),
 *     plus `core` itself.
 * - NOTE: most of those modules are imported here ONLY for that side effect (bare `import "./x"`, no named import):
 *   importing this barrel (or anything that transitively imports `spell/parser/core`) is what triggers the assembly.
 * - `Core` (the assembled TYPE) is exported separately as a `type`-only export, so it costs nothing at runtime.
 * - NOTE: `SC` ~== `spell/parser/core`, this sub-system's self-namespace.
 * - NOTE: `classes/` (`Thing`, `List`, ...) is flattened in via `export * from "./classes"`,
 *   rather than getting its own namespace.
 */
export * as SC from "./"

import { assert } from "./assert"
import { core } from "./core"
import "./collection-core"
import "./collection-other"
import "./deprecated"
import "./paths"
import "./string"
import "./dates"
import { SpellEvent, Eventful } from "./SpellEvent"
import "./messages"
import "./tests"
import "./console"
import { on, off, once, trigger } from "./runtime"
import "./things"
import "./json"
import "./carry"
import "./ui"
import "./media"
import "./files"
import "./drawing"
import "./elements"
import "./references"
import "./described"
import "./acting"
import "./waiting"
import "./timers"
import "./saved"
// a place's answer drawn as it comes (epic `solid-2-final` P35, Q39)
import "./asItComes"
import "./abilities"
import "./dimensions"
import "./sites"
import "./tours"
// a chart, drawn by Spell UI's `<ui-chart>` (epic `ui-chart` P2)
import "./charts"
import "./editorDriving"
// the screen, the clock, the device;  copying, sharing, system notifications (epic `solid-2-final` P35)
import "./browser"
// a debugging build's steps, `core._stepper`:  outside the core contract
import "./stepping"
import { send } from "./sending"

export { core, assert, SpellEvent, Eventful }
export type { SentEvent } from "./sending"
export type { Stepper, DebugFrame, StepMode, StepperListener } from "./stepping"
// Events, imported by name:  `trigger("card-click", { card: this })`.
// Compiled JavaScript and TypeScript both say it so, since epic `output-targets` P19;
// `core.trigger(...)`, which javascript compiled before then says, is the same function.
export { on, off, once, trigger, send }
// Helpers compiled and hand-written code import by name, e.g. `positionOf(Card.Ranks, this.rank)`.
// `itemOf`:  its old name, for TypeScript compiled before epic `output-targets` P16 -- see `deprecated.ts`.
export { positionOf } from "./collection-core"
// spell code counting from 1, compiled:  its positions turned into indexes as it runs, `deck.getItem(position(n))`
export { position, spellPosition, endPosition, withSpellPositions } from "./positions"
export { itemOf } from "./deprecated"
// The decorators compiled TypeScript (`ts/solid`) writes, e.g. `@prop({ oneOf: RANKS }) accessor rank!: Rank`:
// `spell/util`'s shared reactive ones, spell's `@thing`, and `@drawn` (`drawing.ts`).
// Compiled JavaScript has none.
export { prop, state, derived, thing } from "spell/util"
export { drawn } from "./drawing"
// The tag a view type's `<css>` block compiles to:  its style sheet, as text (epic `drawable-thing` P10).
export { elementTagFor, css, type ElementDefiner, type ElementApi } from "./elements"
// A program's state as JSON by id, for a page that mirrors it (epic `python-target` P17):  see `state.ts`.
export { StateWriter, StateMirror, ID_KEY } from "./state"
// Things saved by id, each an entry of its own, loaded back as the same objects (epic `people-and-orgs` P2):  see `saving.ts`.
export {
  Saver,
  Loader,
  REF_KEY,
  VERSION_KEY,
  versionOf,
  upgradeEntry,
  parseRef,
  refText,
  type Saved,
  type SavedRef,
  type SaverOptions,
  type LoaderOptions
} from "./saving"
// A saved entry checked against its class, and the JSON Schema VS Code checks it with (P5):  see `checking.ts`.
export { checkEntry, jsonSchemaFor, type EntryProblem, type CheckOptions } from "./checking"
export { kindOf, type Kind } from "./kinds"
// A type as a Lexicon, AT Protocol's schema language, and one read back as Spell (epic `atmosphere` P10):  see `lexicon.ts`.
export {
  lexiconFor,
  nsidFor,
  spellTypeFor,
  DECIMAL_NOTE,
  type LexiconDocument,
  type LexiconField,
  type LexiconObject,
  type LexiconRecord,
  type SpellTypeFromLexicon
} from "./lexicon"
export type { ThingsToSearch } from "./references"
// A program's actions on a page (epic `elemental-spell` P10):  a menu's items, a key pressed -- see `acting.ts`.
export type { MenuItem, ContextMenuItem, ActionRun, ActionWay, ShortcutKey } from "./acting"
export type { ContextMenuElement } from "./drawing"
// What `notify` takes after its message:  its toast's title, kind, colour, place, time ... -- see `ui.ts`.
export type { NotifyOptions } from "./ui"
// A sound or video, and what `play` takes after it -- see `media.ts`.
export type { SpellMedia, MediaKind, PlayOptions } from "./media"
// A page drawing a program that runs elsewhere, e.g. in Python (P19):  see `page.ts`.
export {
  startPage,
  connectPage,
  sendCall,
  sendTrigger,
  frameSummary,
  logFrame,
  logError,
  ERROR_KEY,
  type StartedPage,
  type PageMessage,
  type PageSpec
} from "./page"
// What compiled JavaScript draws with:  Solid's own `h()`, the copy core draws with (epic `output-targets` P20).
// - e.g. `import { core, Thing, h } from "@spell/core"`, then `h("span", { class: "suit" }, () => this.shortSuit)`
// - see `drawing.ts`
export { h } from "./drawing"
export {
  SPELL_CORE_MODULE,
  SPELL_ELEMENTS_MODULE,
  SPELL_CORE_NAMES,
  type Core,
  type PropCheck,
  type TestResult,
  type TestCheck
} from "./core.types"
export * from "./classes"
