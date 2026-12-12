import type { coreMethods } from "./core"
import type { collectionCoreMethods } from "./collection-core"
import type { collectionOtherMethods } from "./collection-other"
import type { stringMethods } from "./string"
import type { dateMethods } from "./dates"
import type { uiMethods } from "./ui"
import type { mediaMethods } from "./media"
import type { fileMethods } from "./files"
import type { drawingMethods } from "./drawing"
import type { elementsMethods } from "./elements"
import type { referencesMethods } from "./references"
import type { pathMethods } from "./paths"
import type { testMethods } from "./tests"
import type { consoleMethods } from "./console"
import type { runtimeMethods } from "./runtime"
import type { thingsMethods } from "./things"
import type { jsonMethods } from "./json"
import type { carryMethods } from "./carry"
import type { classesMethods } from "./classes"
import type { deprecatedMethods } from "./deprecated"
import type { messageMethods } from "./messages"
import type { describedMethods } from "./described"
import type { sendingMethods } from "./sending"
import type { browserMethods } from "./browser"
import type { actingMethods } from "./acting"
import type { waitingMethods } from "./waiting"
import type { timerMethods } from "./timers"
import type { savedMethods } from "./saved"
import type { asItComesMethods } from "./asItComes"
import type { abilityMethods } from "./abilities"
import type { dimensionMethods } from "./dimensions"
import type { siteMethods } from "./sites"
import type { tourMethods } from "./tours"
import type { chartMethods } from "./charts"
import type { editorDrivingMethods } from "./editorDriving"
import type { PropRule } from "spell/util"

// ## Importing core

/**
 * ES module specifier compiled spell imports its runtime from:  `import { core, Thing } from "@spell/core"`.
 * - Every runner -- the app, VS Code's, `<spell-viewer>` -- points it at the copy of the runtime the program runs on,
 *   by rewriting it:  see `linkModule()` in app's `runner/runCompiled.ts`.
 * - No import map.
 */
export const SPELL_CORE_MODULE = "@spell/core"

/**
 * Where compiled TypeScript imports the base class of each view type's element from, as a module name:
 * `import { E, SpellElement } from "@spell/elements"` (epic `drawable-thing` P10, J41).
 * - A name of its own, since core never imports Spell UI:  app's `SpellElement` is behind it.
 * - Resolved in three places:
 *   - a runner points it at the runtime copy, as `SPELL_CORE_MODULE`:  `linkModule()` in app's `runCompiled.ts`
 *   - the type check maps it to app's source:  `typecheck()` in spell's `node/typecheck.ts`
 *   - the headless run (`spell run`, the core contract) maps it to a stand-in:  cli's `runner/hooks.mjs`
 */
export const SPELL_ELEMENTS_MODULE = "@spell/elements"

/**
 * Spell's own classes, from `core/classes`:  what a project's types are made from, e.g. `a card is a thing`.
 * - What a Type Explorer lists as built in -- see `LSP.ScopeExplorer`.
 */
export const SPELL_CLASSES = [
  "Thing",
  "List",
  "App",
  "View",
  "Page",
  "TwoSidedView",
  "Site",
  "PageLayout",
  "ViewableList",
  "Place",
  "Chart",
  "BarChart",
  "LineChart",
  "DotChart",
  "AreaChart"
]

/** Names every compiled project imports from `SPELL_CORE_MODULE`:  `core`, and spell's classes. */
export const SPELL_CORE_NAMES = ["core", ...SPELL_CLASSES]

/**
 * Types built into spell, which every project starts with -- `core.BASE_TYPES`.
 * - Spell's classes, plus javascript's own `Object`, so spell can say `create an object` and `a list of objects`.
 *   NOT a spell class, so a Type Explorer leaves it out.
 * - Here, so the parser can read them WITHOUT importing `core`,
 *   whose code must stay in the runtime's own bundle entry -- see `spellRuntime.ts`.
 */
export const SPELL_BASE_TYPES = ["Object", ...SPELL_CLASSES]

/**
 * Mark on `View.prototype` and `ViewableList.prototype`, the same in every copy of the runtime:
 * so `core.defineElement()` can tell a view class from ANOTHER copy's `View`, which it can't define, and say so.
 * - Only to warn:  a view class is still one that extends this copy's `View` (`instanceof`).
 */
export const VIEW_MARK = Symbol.for("spell-parser:view")

/**
 * The type of the `core` singleton:  every module's methods, together.
 * - Built by accretion:  each module below does `Object.assign(core, { ...methods })` at runtime,
 *   so this is the intersection of every module's methods.
 *   `index.ts` has the side-effect imports, in order.
 * - It's the CORE CONTRACT too:  what another target's core must have (Python's `spell_core`, in `py/`).
 *   - What it must print is pinned by the `cli`'s `contract.test.ts`.
 *   - Except `deprecatedMethods`:  old names, for programs compiled before they changed.
 *     A new core has none.
 *   - Listed by name, for another core to check itself against, in `core.declarations.json5`:
 *     see `coreDeclarations()`.  A module added here goes in its `CORE_MODULES` too.
 */
export type Core = typeof coreMethods &
  typeof collectionCoreMethods &
  typeof collectionOtherMethods &
  typeof stringMethods &
  typeof dateMethods &
  typeof uiMethods &
  typeof mediaMethods &
  typeof fileMethods &
  typeof drawingMethods &
  typeof elementsMethods &
  typeof referencesMethods &
  typeof pathMethods &
  typeof testMethods &
  typeof consoleMethods &
  typeof runtimeMethods &
  typeof thingsMethods &
  typeof jsonMethods &
  typeof carryMethods &
  typeof classesMethods &
  typeof messageMethods &
  typeof savedMethods &
  typeof asItComesMethods &
  typeof describedMethods &
  typeof sendingMethods &
  typeof browserMethods &
  typeof actingMethods &
  typeof waitingMethods &
  typeof timerMethods &
  typeof abilityMethods &
  typeof dimensionMethods &
  typeof siteMethods &
  typeof tourMethods &
  typeof chartMethods &
  typeof editorDrivingMethods &
  typeof deprecatedMethods

// ## Drawing again

/**
 * An edit to one PART of a drawing (`core.drawPart()`), e.g. one example on a page:
 * what `core.drawAgain()` takes, to draw only that part again (epic `notebook` P4).
 * - The app's `LiveEdit` reads it from the compiled code, before and after:
 *   each part is found by its code.
 */
export type PartEdit = {
  /** the type whose drawing holds it, e.g. `ButtonExamples` */
  type: string
  /** the drawing that draws it, e.g. `draw` */
  member: string
  /** its code before:  `() => h("spell-example", ...)` */
  was: string
  /** its code now */
  now: string
  /** does it draw again?  `false`:  only where it's written changed, so it keeps what it drew */
  drawsAgain: boolean
  /**
   * It's KEPT as what's around it draws again (a part moved, epic `notebook` I6):
   * that drawing asks for it with its new code, and gets what it drew, the same elements, to put in its new place.
   */
  kept?: boolean
}

// ## Tests

/**
 * How one test went, as `core.testResults()` keeps it:  the `ActiveTest` it was, once it's ended.
 * - `name`:  its `message`, e.g. `test card setup`
 * - `passed`:  every check passed, and it didn't throw
 * - What runs tests reads them:  `spell test`, and the VS Code runner's Run Tests, which shows each failed check
 *   in the editor, on its line (epic `spanish`, Card Checks and Test Results).
 */
export type TestResult = {
  name: string
  method?: string
  passed: boolean
  checks: TestCheck[]
  output: unknown[]
  threw?: unknown
}

/**
 * One `expect()` in a test:  `its rank should be queen`.
 * - `what`, `expected`:  the spell they were written as, `its rank` and `queen`, as compiled into the call:
 *   so the language server finds the line it's on.  `expected` is `undefined` for `expect x` with no value.
 * - `message`:  what it printed, in the program's language, e.g. `Unexpected: ... should be ... but is actually ...`
 */
export type TestCheck = {
  passed: boolean
  what: string
  expected?: string
  message: string
}

// ## Messages

/**
 * What the core says to the person running a program, in English:  its built-in words, by key (epic `spanish` P12).
 * - `core.message(key, values)` fills one in:  each `{name}` is `values.name`.
 * - A project in another language brings its own, in its words file's `messages`, which the runner hands
 *   `core.useMessages()`:  each from its language pack (spell's `languages/<lang>/messages.ts`).
 *   - English writes none:  these are its words.
 * - ONLY what a person running the program sees.  What a programmer sees stays English:
 *   assertions, thrown errors, a property's type warnings, `draw() failed` on the console.
 *
 * | Key | Where it shows | Placeholders |
 * | --- | --- | --- |
 * | `expect-passed` | a test's ✅ line, `expect` | `what`, `expected` |
 * | `expect-failed` | a test's ❌ line, `expect` | `what`, `expected`, `actual` |
 * | `expect-truthy` | what `expect x` with no value expects | |
 * | `test-step` | a `to test ...` method's ▶️ line, each statement | `step` |
 * | `test-threw` | a test that threw (Python's core:  the javascript core's swallows it) | `test` |
 * | `cant-draw` | the stand-in on the page for a thing whose drawing failed | `type` |
 * | `waiting` | the stand-in on the page for a value that hasn't answered yet | |
 * | `value-failed` | the stand-in on the page for a value that couldn't be read, why in its tooltip | |
 * | `confirm-default` | `confirm` with no Spell UI, e.g. `spell run`:  the question and its answer | `question` |
 * | `dialog-ok`, `dialog-cancel` | a modal's button that just closes it, `<action ok />` (epic `language` T155) | |
 * | `choose-thing`, `choose-things` | `choose`'s question when none is written:  `Choose a card` (epic `language` P66) | `thing`, `things` |
 * | `choose-up-to`, `choose-between` | the same, for a count:  `Choose up to 2 cards` | `most`, `least`, `things` |
 * | `color-names` | `choose a color`'s rows:  Spell UI's 13 colors, red to black, by commas | |
 * | `drop-event` | the event a page sends as a thing is dragged onto a list, e.g. `card-drop` | `thing` |
 * | `dragged-over-event`, `dragged-out-event`, `dropped-event` | the page events a list's element sends as a thing is dragged over it, out, or dropped on it:  `ui-dragged-over` (epic `language` P67) | |
 * | `file-dragged-over-event`, `file-dragged-out-event`, `file-dropped-event`, `folder-dropped-event` | the same, for files and folders dragged in from the desktop:  `ui-file-dropped`, as `<ui-uploader>` names them (P67) | |
 * | `undo`, `redo` | an app's Edit menu with nothing to undo or redo (`App.undoTitle`, `undoing.ts`) | |
 * | `undo-step`, `redo-step` | an app's Edit menu, naming the step:  `Undo Turn Card` | `step` |
 * | `write-refused` | the notice when a place refuses a change | `thing` |
 * | `write-refused-role` | the same, refused as your role can't write:  a guest of a space, or no member (epic `atmosphere` P4) | `thing` |
 * | `write-refused-taken-down` | the same, refused as Spell took it down (epic `atmosphere` P6) | `thing` |
 * | `write-refused-editor` | the same, refused as it takes an editor (`needs`):  making a row, changing a page (epic `atmosphere` P23) | `thing` |
 * | `write-refused-manager` | the same, refused as it takes a manager (`needs`):  making a page, installing an app (epic `atmosphere` P23) | `thing` |
 * | `write-refused-owner` | the same, refused as it's someone else's:  their post (epic `atmosphere` P23) | `thing` |
 * | `write-refused-full` | the same, refused as a sign-up sheet's place is taken:  someone got it first (epic `atmosphere` P27) | `thing` |
 * | `write-refused-not-listed` | the same, refused as a sign-up sheet takes rows only from the people its list names (P27, J101) | `thing` |
 * | `write-refused-used-up` | the same, refused as you've asked for every invitation you have (P31) | `thing` |
 * | `write-retry`, `write-show-me` | that notice's buttons | |
 * | `file-none`, `file-open` | a file a person picks, with none picked yet:  the line, and its button (epic `editor` P41) | |
 * | `file-reopen`, `file-reopen-button` | the same, after a reload, when the browser forgot the page may save to it | `file` |
 * | `file-missing`, `file-find`, `file-save-new` | the same, moved, renamed or deleted | `file` |
 * | `file-changed`, `file-read-again` | the same, changed by someone else, with nothing unsaved here | `file` |
 * | `file-conflict-title`, `file-conflict`, `file-keep-theirs`, `file-keep-yours`, `file-keep-both` | the dialog when a save finds someone else changed it | `file` |
 * | `file-downloaded` | the same, its first download where the browser can't save back to a file | `file` |
 * | `room-out-of-date` | the notice when a room says this page runs an older version of the program (epic `data` T5) | |
 * | `room-reload` | that notice's button | |
 * | `number-sent-as-other-text` | the console's warning for a number field that sent other text (epic `data` T85) | `field`, `value` |
 * | `read-too-soon`, `read-too-soon-seconds`, `read-too-soon-minute`, `read-too-soon-minutes` | what a read refused for being too soon says, a rate limit's (epic `data` I92) | `seconds`, `minutes` |
 * | `write-merged` | the notice when a merge kept your value over someone else's | `thing`, `field`, `theirs` |
 * | `write-lost` | the notice when someone else's change replaced your long text | `thing`, `field`, `mine` |
 * | `write-deleted` | the notice when someone else deleted what you were editing | `thing` |
 * | `stream-away` | the notice when a place that tells of its changes is away, once a break (epic `data` Q130) | `place` |
 * | `write-use-theirs` | that notice's button | |
 * | `write-use-mine` | `write-lost`'s button | |
 * | `write-restore` | `write-deleted`'s button | |
 * | `write-changed-under-draft` | the notice when someone else changed what a draft is a copy of | `thing` |
 * | `guest-person` | what someone with no name is called | `number` |
 * | `sign-in-signed-out` | what shows, with nobody signed in to a place where each person is someone | `place` |
 * | `sign-in-signing` | what shows while they sign in | `place` |
 * | `sign-in-as` | what shows with someone signed in, to an atmosphere account | `place`, `name` |
 * | `sign-in-as-spell` | the same, to a Spell account | `place`, `name` |
 * | `sign-in-menu-as` | a person menu's:  who it is, signed in | `name` |
 * | `sign-in-spell-signed-out` | what shows with nobody signed in to a Spell account, on a place that takes them to be this machine's person | `place` |
 * | `sign-in-cloud-signed-out` | what shows with nobody signed in, on the cloud:  what's changed is kept in this browser until someone is | `place` |
 * | `sign-in-check-email` | what shows while it waits for the emailed link or code | `email` |
 * | `sign-in-email`, `sign-in-code` | the fields for a Spell account's email, and its code | |
 * | `sign-in-email-me` | the button that emails the link and code | |
 * | `sign-in-password` | the field for a Spell account's password (epic `atmosphere` T64) | |
 * | `sign-in-password-set`, `sign-in-password-change` | the button that opens setting a password, by whether they have one | |
 * | `sign-in-password-current`, `sign-in-password-new` | that form's fields | |
 * | `sign-in-password-save`, `sign-in-password-cancel` | that form's buttons | |
 * | `sign-in-password-saved` | what shows once a password is saved | |
 * | `sign-in-ended` | what shows once a sign-in has run out | `place` |
 * | `sign-in-failed` | what shows when signing in didn't work | `why` |
 * | `sign-in-abuse` | where to report abuse, the host's abuse contact, on a Spell account's bar (epic `atmosphere` P6) | `contact` |
 * | `sign-in-who` | the field for who they are | |
 * | `sign-in`, `sign-out` | its buttons | |
 * | `sign-in-bluesky`, `sign-in-link-bluesky` | a Spell account's buttons that sign in with, or link, a Bluesky account (epic `atmosphere` P19) | |
 * | `sign-in-linked` | what shows beside a Spell account linked to a Bluesky account | `handle` |
 * | `sign-in-not-linked`, `sign-in-taken-down`, `sign-in-linked-elsewhere` | why coming back from Bluesky didn't sign in | |
 * | `camera-missing` | the notice when `use the camera "..."` names one the device doesn't have (epic `solid-2-final` P35, Q42) | `name` |
 * | `microphone-missing` | the same, for `set the microphone to "..."` | `name` |
 *
 * - Python's `spell_core` has the same table (`messages.py`):  both read `messages.expected.json5` in their tests.
 */
export const CORE_MESSAGES = {
  "expect-passed": "As expected {what} is {expected}",
  "expect-failed": "Unexpected: {what} should be {expected} but is actually {actual}",
  "expect-truthy": "truthy",
  "test-step": "▶️ Executing   {step}",
  "test-threw": "Error in test {test}:",
  "cant-draw": "⚠ {type} can't draw",
  waiting: "…",
  "value-failed": "⚠",
  "confirm-default": "{question} (yes)",
  "dialog-ok": "OK",
  "dialog-cancel": "Cancel",
  "choose-thing": "Choose {thing}",
  "choose-things": "Choose {things}",
  "choose-up-to": "Choose up to {most} {things}",
  "choose-between": "Choose {least} to {most} {things}",
  "color-names": "Red, Orange, Yellow, Olive, Green, Teal, Blue, Violet, Purple, Pink, Brown, Grey, Black",
  "drop-event": "{thing}-drop",
  "dragged-over-event": "ui-dragged-over",
  "dragged-out-event": "ui-dragged-out",
  "dropped-event": "ui-dropped",
  "file-dragged-over-event": "ui-file-dragged-over",
  "file-dragged-out-event": "ui-file-dragged-out",
  "file-dropped-event": "ui-file-dropped",
  "folder-dropped-event": "ui-folder-dropped",
  undo: "Undo",
  "undo-step": "Undo {step}",
  redo: "Redo",
  "redo-step": "Redo {step}",
  "write-refused": "Couldn't save your change to {thing}",
  "write-refused-role": "Couldn't save your change to {thing}:  your role can't write here",
  "write-refused-taken-down": "Couldn't save your change to {thing}:  Spell took it down",
  "write-refused-editor": "Couldn't save your change to {thing}:  it takes an editor of this space",
  "write-refused-manager": "Couldn't save your change to {thing}:  it takes a manager of this space",
  "write-refused-owner": "Couldn't save your change to {thing}:  it's someone else's, and only they change it",
  "write-refused-full": "Couldn't save your change to {thing}:  someone got the last place first",
  "write-refused-not-listed": "Couldn't save your change to {thing}:  only the people its list names sign up here",
  "write-refused-used-up": "Couldn't save your change to {thing}:  you've asked for every invitation you have",
  language: "en",
  "duration-ago": "{time} ago",
  "duration-from-now": "in {time}",
  "write-retry": "Retry",
  "room-out-of-date": "This page is out of date.  What you've changed is kept:  reload to go on.",
  "room-reload": "Reload",
  "number-sent-as-other-text":
    '{field} is a number, but its place sent "{value}", which reads as nothing;  if that\'s how it says it has none, say so:  `is a number or "{value}"`',
  "page-previous": "Previous",
  "page-next": "Next",
  "page-number": "Page {page}",
  "page-number-of": "Page {page} of {pages}",
  "page-showing": "Showing {first}-{last} of {count}",
  "page-showing-more": "Showing {first}-{last} of {count}+",
  "page-size": "Rows per page",
  "read-failed": "Can't read this right now:  {why}",
  "read-too-soon": "The server asks to wait:  try again in a little while",
  "read-too-soon-seconds": "The server asks to wait:  it'll be tried again in {seconds} seconds",
  "read-too-soon-minute": "The server asks to wait:  it'll be tried again in a minute",
  "read-too-soon-minutes": "The server asks to wait:  it'll be tried again in {minutes} minutes",
  "saved-added": "Add",
  "saved-removed": "Remove",
  "saved-changed": "Edit",
  "write-show-me": "Show me",
  "write-merged": "{thing}'s {field} also changed elsewhere.  Yours was kept;  theirs was:  {theirs}",
  "write-lost": "Someone else changed {thing}'s {field} at the same time, and theirs stands.  Yours was:  {mine}",
  "write-deleted": "Someone else deleted {thing} while you were changing it.",
  "stream-away":
    "Lost touch with {place} for now.\nWhat you see may be out of date.\nIt catches up by itself once it's back.",
  "write-use-theirs": "Use theirs",
  "write-use-mine": "Use mine",
  "write-restore": "Restore",
  "write-changed-under-draft":
    "Someone else changed {thing} while you were editing it.  What you're editing doesn't show that yet.",
  "guest-person": "Guest {number}",
  "sign-in-signed-out":
    "You aren't signed in to {place}, so you can read it, and what you change waits here until you do.",
  "sign-in-signing": "Signing in to {place}…",
  "sign-in-as": "Signed in to {place} as {name}, with an atmosphere account.",
  "sign-in-ended":
    "Your sign-in to {place} has ended:  they last two weeks at most.  Sign in again, and what you changed goes through.",
  "sign-in-failed": "That didn't sign you in:  {why}",
  "sign-in-abuse": "To report abuse on Spell:  {contact}",
  "sign-in-who": "Your handle, e.g. alice.bsky.social",
  "sign-in-as-spell": "Signed in to {place} with your Spell account, {name}.",
  "sign-in-menu-as": "Signed in as {name}",
  "sign-in-spell-signed-out":
    "You aren't signed in to {place} with a Spell account:  until you are, it takes you to be this computer's person.",
  "sign-in-cloud-signed-out":
    "{place} is kept in this browser only, until you sign in with a Spell account:  then it's saved in the cloud, on every device you sign in on.",
  "sign-in-check-email":
    "Check your email:  {email} has a link and a code.  Open the link on any device, or type the code here.",
  "sign-in-email": "Your email, e.g. ana@example.com",
  "sign-in-email-me": "Email me a link instead",
  "sign-in-password": "Your password",
  "sign-in-password-set": "Set a password",
  "sign-in-password-change": "Change password",
  "sign-in-password-current": "Your current password",
  "sign-in-password-new": "A new password, at least 8 characters",
  "sign-in-password-save": "Save password",
  "sign-in-password-cancel": "Cancel",
  "sign-in-password-saved": "Your password is saved.",
  "sign-in-code": "The six-digit code",
  "sign-in": "Sign in",
  "sign-out": "Sign out",
  "sign-in-bluesky": "Sign in with Bluesky",
  "sign-in-link-bluesky": "Link a Bluesky account",
  "sign-in-linked": "You can sign in with Bluesky too, as {handle}.",
  "sign-in-not-linked":
    "That Bluesky account isn't linked to a Spell account here.  Spell is by invite only:  ask for an invite, sign in by email, then link it.",
  "sign-in-taken-down": "The Spell account that Bluesky account is linked to was taken down by Spell.",
  "sign-in-linked-elsewhere": "That Bluesky account is linked to another Spell account already.",
  "site-no-such-page": "No such page",
  "site-page-waiting": "This page hasn't been made yet.",
  "site-create-page": "Would you like to create one?",
  "site-create-it": "Create it",
  "site-page-failed": "Sorry, this page couldn't be shown.",
  "site-page-failed-why": "{page} failed:  {why}",
  "table-edit": "Edit Table",
  "file-none": "Open a file to work on.",
  "file-open": "Open a file",
  "file-reopen": "Reopen {file} to save to it.",
  "file-reopen-button": "Reopen",
  "file-missing":
    "Can't find {file}. It may have been moved, renamed or deleted. Your changes are safe on this device.",
  "file-find": "Find it",
  "file-save-new": "Save as new file",
  "file-changed": "{file} changed. Read it again?",
  "file-read-again": "Read it again",
  "file-conflict-title": "{file} changed",
  "file-conflict":
    "Someone changed {file} after you opened it. Which version do you want to keep?\nKeep theirs: open their version. Your changes are kept on this device, not lost.\nKeep yours: save your version over theirs.\nKeep both: save your version as a new file.",
  "file-keep-theirs": "Keep theirs",
  "file-keep-yours": "Keep yours",
  "file-keep-both": "Keep both",
  "file-downloaded":
    "{file} is in your Downloads folder. This browser can't save back to the file you opened, so each save downloads a new copy.",
  "camera-missing": 'There\'s no camera called "{name}" here.\nShowing the first camera instead.',
  "microphone-missing": 'There\'s no microphone called "{name}" here.\nUsing the first microphone instead.'
}

/** One of the core's messages, e.g. `expect-failed` -- see `CORE_MESSAGES`. */
export type CoreMessageKey = keyof typeof CORE_MESSAGES

/** Every one of the core's messages, in one language:  what a language pack holds (`SP.Language.messages`). */
export type CoreMessages = Record<CoreMessageKey, string>

// ## Properties

/**
 * What a compiled property setter checks a new value against -- warns, NEVER rejects.
 * - e.g. `set title(value) { this.setProp('title', value, { type: 'text' }) }`
 * - see `core.checkProp()`
 */
export type PropCheck = {
  /** type name, e.g. `text`, `choice`, `Card` -- see `core.isOfType()` */
  type?: string
  /**
   * legal values, e.g. `Card.Suits` -- or a function returning them, read when a value is set,
   * e.g. `() => Deck.Suits`:  a value kind's list is on ANOTHER class, which may be defined after ours
   */
  oneOf?: readonly unknown[] | (() => readonly unknown[])
  /** what its value must be, beyond its type, e.g. `[{ type: "empty" }]` -- see `PropRule` (epic `property-editor` P9) */
  rules?: readonly PropRule[]
  /** it may hold the address of a thing of `type`, until something follows it -- see `core.linked()` */
  link?: boolean
  /** it may be nothing:  `yes, no or nothing`, `one of a, b or nothing` -- so nothing is none of `oneOf`'s, quietly */
  orNothing?: boolean
}

// ## Modules

/**
 * Wrap a module's methods object, returning it as is:  marks it as part of `core`.
 * - Module method bodies call sibling methods through the imported `core` singleton, NOT `this`.
 * - NOTE: this intentionally does NOT try to type `this` as `Core` (e.g. via `ThisType<Core>`):
 *   `Core` is itself assembled from `typeof <module>Methods` for every module,
 *   so a signature here that mentions `Core` would make every module's methods type circularly depend on itself.
 */
export function defineCoreModule<T extends object>(methods: T): T {
  return methods
}

/**
 * SIDE EFFECT:  marks `method`, one of `core`'s that gives back steps (`core.steps()`), as one that waits:
 * the core's declarations say so (`coreDeclarations()`), as they do of an `async` one.
 */
export function waitsAsSteps<F extends Function>(method: F): F {
  Object.defineProperty(method, WAITS_AS_STEPS, { value: true })
  return method
}

/** Does `method` give back steps that wait (`waitsAsSteps()`)? */
export function isWaitingSteps(method: Function): boolean {
  return (method as unknown as Record<symbol, unknown>)[WAITS_AS_STEPS] === true
}

/** Marks a method `waitsAsSteps()`. */
const WAITS_AS_STEPS = Symbol("waits as steps")

// ## Sites

/**
 * One page of a site, as the site's class lists it:  what its line compiled to (epic `mockup` P1).
 * - e.g. `- it has a film page at "/films/:film", named "Film"` =>
 *   `{ name: "film page", page: "FilmPage", address: "/films/:film", title: "Film", params: ["film"] }`
 */
export type SitePageEntry = {
  /** the page's words, as the line names it:  `film page` */
  name: string
  /** the page's class:  `FilmPage` */
  page: string
  /** where it is, from the site's root:  `/films/:film`, its parameters `:name` */
  address: string
  /** what the site calls it, in its navigation, if the line names it:  `Film` */
  title?: string
  /** the icon before its title in its navigation, one of Spell UI's, if the line names it:  `film` */
  icon?: string
  /** what its tab says in `<ui-site-tabs>`, if the line names it, else its title:  `Usage` */
  tab?: string
  /** what the line files it under, to group and search a site's pages by:  `["Forms", "Inputs"]` */
  tags?: string[]
  /** its address's parameters, each one of the page's own properties:  `["film"]` */
  params?: string[]
  /** the real page it stands for, on the live site, if the line says */
  live?: string
  /** the `<group>` it's under, at the site's top level:  its navigation's heading */
  group?: string
  /** the icon its `<group>`'s line names, before the group's name in its navigation (epic `mockup` I20):  `microchip` */
  groupIcon?: string
  /**
   * its line says `, not in the navigation`:  the navigation doesn't list it, nor the pages under it;  it's reached by
   * its address and the links to it
   */
  unlisted?: boolean
  /** the pages under it, as the lines under its line list them */
  pages?: SitePageEntry[]
  /** the links out of the site under it, among those pages (`SiteLinkEntry`) */
  links?: SiteLinkEntry[]
  /**
   * what the page's head says, when its line says (`SiteHead`):  its title, words and picture for a link shared
   * elsewhere
   */
  head?: SiteHead
}

/**
 * What a site's page tells the world in its head (epic `solid-2-final` P36):  its tab's title, the words a search or
 * a shared link shows, the picture a shared link shows.
 * - Spell says it on a site or a page (epic `solid-2-final` Q37):  `its page title is "Galaxy Guide"`,
 *   `its page summary is ...`, `its page picture is ...`, compiled to its `pageTitle`, `pageSummary` and
 *   `pagePicture`.
 * - In code too:  a site's class sets `static head`, a page's entry its `head`, a page its `head` getter.
 * - Each part optional:  a page's own wins over its line's, its line's over the site's (`SiteBase.headOf()`).
 */
export type SiteHead = {
  /** the tab's title, and a shared link's:  `A New Hope` */
  title?: string
  /** a line or two for a search or a shared link:  `The fourth film, from 1977` */
  description?: string
  /** a picture for a shared link:  a file of the project (`snapshots/a-new-hope.jpg`) or an address of its own */
  picture?: string
}

/**
 * What a site's pages' browser tabs say (epic `system-page` J95):  what its `its page titles show ...` line compiled to.
 * - e.g. `its page titles show breadcrumbs with separator " • "` => `{ show: "breadcrumbs", separator: " • " }`:
 *   a film's page's tab says `A New Hope • Films • Galaxy Guide`
 * - e.g. `its page titles show the page name` => `{ show: "page name" }`:  `A New Hope · Galaxy Guide`, as with none
 */
export type SitePageTitles = {
  /** `breadcrumbs`:  the page, then the pages above it, then the site;  `page name`, the default:  the page, then the site */
  show?: "breadcrumbs" | "page name"
  /** what goes between the pieces:  `" · "` when the line doesn't say */
  separator?: string
}

/**
 * One link out of a site, in its navigation among its pages:  what its line compiled to.
 * - e.g. `- it has a link to "https://docs.example.com", named "Help", icon "book"`, after two pages =>
 *   `{ link: "https://docs.example.com", title: "Help", icon: "book", at: 2 }`
 */
export type SiteLinkEntry = {
  /** where it goes, outside the site:  `https://docs.example.com` */
  link: string
  /** what the navigation calls it, if the line names it;  else its address */
  title?: string
  /** the icon before its title in the navigation, one of Spell UI's, if the line names it:  `book` */
  icon?: string
  /** the `<group>` it's under, at the site's top level:  its navigation's heading */
  group?: string
  /** the icon its `<group>`'s line names */
  groupIcon?: string
  /** its place among the pages beside it:  after the first `at` of them */
  at: number
}

/**
 * One dialog, sidebar, not found page or error page of a site:  named once, with no address of its own.
 * - e.g. `- it has a settings dialog` => `{ name: "settings dialog", view: "SettingsDialog" }`
 */
export type SiteOverlayEntry = {
  /** its words, as the line names it:  `settings dialog` */
  name: string
  /** the view it draws, when one of its name is declared:  `SettingsDialog` */
  view?: string
}

/**
 * Where a running site's address lives:  what the program's host hands `core.siteHost` (epic `mockup` P2).
 * - The editor's Run:  its own URL, `/run/<project>/films/4`, so the browser's back and forward work.
 * - None:  the site keeps its address itself, starting at `/`.
 */
/**
 * A running site, as its host sees it:  its pages, and what opens the dialog or sidebar an address's hash names
 * (`SiteBase.showPart()`:  `false` when it names none, a `#section` to land on).
 */
export type SiteParts = { allPages(): SitePageEntry[]; showPart?(hash: string): Promise<boolean> }

export type SiteHost = {
  /**
   * Where the site's own addresses are on the page, its links' base:  `/run/<project>` in the editor's Run,
   * `/preview/<project>` in Preview;  none, its links are its bare addresses (a `<spell-viewer>`).
   * - Its links draw their `href` under it (`AddressRoutes.siteHref()`), so a new tab, a middle-click or a copied link
   *   goes to that page;  a plain click takes it off again and goes there in place (epic `spell-main` I9).
   */
  readonly linkBase?: string
  /**
   * The address to show now, from the site's root:  `/films/4`;  its `?...` part too, when it has one
   *   (`/data/measurements?order=-created-at`, epic `data-explorer` P4).
   * - `site`:  the site asking, as it starts, for a host whose own address may name a page another way (the run page's
   *   `/run/<project>/home.spell`, a page by its FILE):  its pages say which address that is.
   */
  address(site?: SiteParts): string
  /**
   * Go to `address`, as the site does when a page goes to another:  the host's own address follows.
   * - `address` may have a `?...` part:  the host's address keeps it.
   * - And a `#...` part:  the dialog or sidebar open, `#record/job/1042`, which stays open as a page's tab changes
   *   under it (`SiteBase.writeParams()`, epic `data-explorer` I20);  the host's address keeps it too.
   * - `keepScroll`:  the same page, its text parameter changed on it (its tabs):  where it's scrolled to stays.
   * - `replace`:  no step in the history, the address replaced:  a search typed, letter by letter.
   */
  go(address: string, how?: { keepScroll?: boolean; replace?: boolean }): void
  /**
   * A dialog or sidebar opened:  `hash`, `confirm-order/1042`, goes in the host's address, a step in the history
   * (`SiteBase.openOverlay()`).
   */
  partOpened?(hash: string): void
  /** The dialog or sidebar open closed, by the person or the program:  its hash goes from the host's address. */
  partClosed?(): void
  /**
   * Page class `className` is about to show:  a host that compiles pages one at a time brings it in now.
   * - Answers whether the site should show it:  `false` where another page is shown instead (a page open in Edit).
   * - None, or `undefined`:  the program has it already.
   */
  pageNeeded?(className: string): Promise<boolean> | boolean | undefined
  /**
   * Page class `className` is likely to show soon (a link to it rested on, focused or pressed:
   * `SiteBase.loadAhead()`):  a host that compiles pages one at a time fetches its code now, and runs nothing.
   * - None:  the program has every page already.
   * - NEVER throws:  a fetch that fails is tried again by `pageNeeded()`.
   */
  loadAhead?(className: string): void
  /**
   * Scroll to the section `id` of the page being shown, once it's drawn:  a link's `#section`.
   * - Asked once the page is shown (`SiteBase.followLink()`), so the section is looked for on it, not the page left.
   */
  landOn?(id: string): void
  /**
   * Call `showAddress` whenever the host's address changes by itself:  back, forward, typed in.
   * - What it returns resolves once that page is shown:  the host lands on the address's `#section` then, or opens
   *   the dialog or sidebar it names (`SiteParts.showPart()`).
   */
  listen(showAddress: (address: string) => Promise<void> | void): void
  /**
   * Make a page at `address`, which the site has none for:  only while the program is being designed.
   * - So its not found page offers it, and shows what went wrong on its error page;  a visitor sees neither.
   */
  createPage?(address: string): void
  /**
   * Theme `name`'s look, for the site alone, not the page around it:  CSS declarations its frame wears inline
   * (`--ui-*` tokens:  colours, fonts, line widths, corners), so every page, dialog and sidebar inside inherits them.
   * - What a site's `- its "theme" is "mockup"` asks for (epic `mockup` P8).
   * - `projectFolder`:  where the running program's files are (`core.projectFolder`), for a theme of its own,
   *   `<name>.theme.json5` there or in a project it imports;  none:  Spell UI's themes only.
   * - None:  the site wears the page's theme.
   * - Rejects on a theme the host doesn't have.
   */
  themeTokens?(name: string, projectFolder?: string): Promise<string>
  /**
   * Show `icon` as the browser tab's icon while the program runs (epic `editor` P50):  what an app's
   * `its icon is "rocket"` asks for, a site's too (`App.icon`, asked by `core.mountApp()`, again as it changes).
   * - `undefined`:  the host's own icon back, as the app stops or says none.
   * - Asked of every run's host, a program with no site too:  `core.siteHost` is the run's host.
   * - None:  the tab is left alone (`<spell-viewer>`, VS Code).
   * - NEVER throws:  an icon it can't show leaves the tab as it was.
   */
  showIcon?(icon: TabIcon | undefined): void
  /**
   * Show `head`, what the page now shown says of itself (`SiteHead`), in the page's head:  its title, its words and
   * picture for a shared link (epic `solid-2-final` P36).
   * - Asked as each page shows, with the site's, its line's and its own put together (`SiteBase.headOf()`).
   * - None:  the page's head is left alone (the editor's Run, VS Code).
   * - NEVER throws.
   */
  showHead?(head: SiteHead): void
}

/**
 * What a running app asks its host to show as its tab's icon (`SiteHost.showIcon()`):  ONE of
 * - `name`:  an icon's name (`rocket`), as `<icon "rocket" />` names one, drawn in `color`
 *   (one of Spell UI's, `green`, or any CSS colour;  none:  its own)
 * - `address`:  a picture's address, a file of the project already found (`core.addressOfFile()`)
 */
export type TabIcon = { name: string; color?: string; address?: never } | { address: string; name?: never }
