/**
 * The words that drive the Spell editor (epic `language` P71):  ONE list of what they ask it to do,
 * read by the Spell rules that write them, by the editor that does them, and by its menus.
 * - `switch the editor to edit mode` compiles to `core.driveEditor("switchTo", "edit")`;
 *   the editor does `switchTo`'s work (`EditorDriver`, in the app folder).
 * - `when entering edit mode` compiles to `core.whenEditor("entering", ..., "edit")`;
 *   the editor sends `entering` as it goes into Edit.
 * - The editor's menus run the same commands, by `EDITOR_MENU_COMMANDS`:  View › Switch to Edit Mode
 *   is `switchTo("edit")`, as the Spell line is.
 * - Who may use them (Owen, epic `editor` Q7):
 *   - the editor's own Spell, any of them
 *   - an app's own Spell, only those that SHOW things (`shows`), only just after a click or a key press in it
 *   - outside the editor (a published app), they do nothing, quietly
 * - Plain data:  no grammar, so the editor reads it without loading any.
 */
export const EDITOR_COMMANDS = {
  // modes
  /** `switch the editor to edit mode`:  the mode, `EditorModeName` */
  switchTo: { shows: true },
  /** `switch the editor back`:  to the mode it was in before */
  switchBack: { shows: true },

  // inspecting and Anatomy
  /** `start inspecting`:  the crosshair on */
  startInspecting: { shows: true },
  /** `stop inspecting`:  the crosshair off, and what's inspected let go */
  stopInspecting: { shows: true },
  /** `inspect the stock`, `inspect the stock and the discards`:  the things */
  inspect: { shows: true },
  /** `show the stock in the code editor`:  where the thing is drawn */
  showInCode: { shows: true },
  /** `show the stock in the editor anatomy`:  its layers alone */
  showInAnatomy: { shows: true },
  /** `show the editor anatomy as outlines`:  the look, `EditorAnatomyLook` */
  showAnatomyAs: { shows: true },

  // panels, dialogs and menus:  `EditorPanelName`
  /** `show the editor inspector`:  never hides it */
  show: { shows: true },
  /** `hide the editor inspector`:  never shows it */
  hide: { shows: true },
  /** `toggle the editor inspector`:  shows it when hidden, hides it when showing */
  toggle: { shows: true },
  /** `pin the editor add palette`:  it stays open */
  pinAddPalette: { shows: false },
  /** `unpin the editor add palette` */
  unpinAddPalette: { shows: false },
  /** `turn on the editor soft wrap`, `turn off ...`:  `true` or `false` */
  softWrap: { shows: false },

  // files
  /** `open "Card.spell"`, `open "Card.spell" at line 12`:  the file's name, then its line, from 1 */
  open: { shows: true },
  /** `find "pile" in the code`, `find "pile" in file "Card.spell"`:  the words, then the file's name */
  find: { shows: true },
  /** `save the editor draft` */
  saveDraft: { shows: false },
  /** `discard the editor draft` */
  discardDraft: { shows: false },
  /** `make a new file`, `make a new app`, `make a new project`:  `EditorNewKind` */
  makeNew: { shows: false },
  /** `make a property editor for Card`:  a type's name, or a thing */
  makePropertyEditor: { shows: false },

  // running and debugging
  /** `restart the app` */
  restartApp: { shows: false },
  /** `reset the app` */
  resetApp: { shows: false },
  /** `run the project tests` */
  runTests: { shows: false },
  /** `clear the editor console` */
  clearConsole: { shows: false },
  /** `start debugging` */
  startDebugging: { shows: false },
  /** `stop debugging` */
  stopDebugging: { shows: false },
  /** `add a breakpoint at line 12 of "Card.spell"`:  the line, from 1, then the file's name */
  addBreakpoint: { shows: false },
  /** `step over in the debugger`, `step into ...`, `step out ...`:  `EditorStep` */
  step: { shows: false },
  /** `continue in the debugger` */
  continueDebugging: { shows: false },

  // help and tours
  /** `explain lines 3 to 8 of "Card.spell"`:  the first line and the last, from 1, then the file's name */
  explainLines: { shows: false },
  /** `explain the stock`:  the code that draws the thing */
  explainThing: { shows: false },
  /** `go to the editor home`:  leaves the project */
  goHome: { shows: false },
  /** `show the editor project settings` */
  showProjectSettings: { shows: true },
  /** `show the editor project versions` */
  showProjectVersions: { shows: true },
  /** `chat with the agent about how scoring works`:  the rest of the line, as text */
  chatWithAgent: { shows: false },
  /** `start the editor "design" tour`:  the tour's name */
  startEditorTour: { shows: true }
} as const satisfies Record<string, EditorCommandSpec>

/** What the list says of a command. */
export type EditorCommandSpec = {
  /** It only SHOWS something:  an app's own Spell may use it, just after a click or a key press in the app. */
  shows: boolean
}

/**
 * Who asks the editor, as `core.driveEditor()` tells its driver:  so the driver decides who may.
 * - The core keeps a copy of this shape (`editorDriving.ts`):  it never imports the language.
 */
export type EditorCaller = {
  /** the editor's own Spell */
  editor: boolean
  /** just after a click or a key press in the app */
  gesture: boolean
}

/** One of the editor's commands:  `switchTo`. */
export type EditorCommandName = keyof typeof EDITOR_COMMANDS

/** The editor's modes, as `switch the editor to ...` and `when entering ...` name them. */
export const EDITOR_MODES = ["edit", "run", "site", "design"] as const

/** One of `EDITOR_MODES`. */
export type EditorModeName = (typeof EDITOR_MODES)[number]

/**
 * What `show`, `hide` and `toggle` show and hide:  the editor's panels, its Inspector's cards, its dialogs and menus.
 * - Each sends `showing` or `hiding` as it shows or hides, whoever asked:  a menu's toggle too.
 */
export const EDITOR_PANELS = [
  "inspector",
  "code",
  "compiled",
  "program",
  "console",
  "viewTree",
  "viewReference",
  "properties",
  "inspectorCode",
  "views",
  "addPalette",
  "lineNumbers",
  "anatomy",
  "keyboardShortcuts",
  "help",
  "toursMenu"
] as const

/** One of `EDITOR_PANELS`. */
export type EditorPanelName = (typeof EDITOR_PANELS)[number]

/** Anatomy's looks:  `show the editor anatomy as outlines`. */
export const EDITOR_ANATOMY_LOOKS = ["views", "named", "outlines"] as const

/** What `make a new ...` makes. */
export const EDITOR_NEW_KINDS = ["file", "app", "project"] as const

/** The debugger's steps:  `step over in the debugger`. */
export const EDITOR_STEPS = ["over", "into", "out"] as const

/**
 * What the editor sends, for `when` and `after` to hear (`core.whenEditor()`), each with what it's about:
 * - `entering`, `exiting`:  a mode, `EditorModeName`
 * - `inspecting`:  the thing inspected;  `inspectingStarts`, `inspectingStops`:  the crosshair
 * - `showing`, `hiding`:  a panel, `EditorPanelName`
 * - `opening`:  a file's name, `Card.spell`
 * - `compiling`, `restarting`:  the app, once it's done
 * - `pausing`:  the debugger, at a breakpoint
 */
export const EDITOR_EVENTS = [
  "entering",
  "exiting",
  "inspecting",
  "inspectingStarts",
  "inspectingStops",
  "showing",
  "hiding",
  "opening",
  "compiling",
  "restarting",
  "pausing"
] as const

/** One of `EDITOR_EVENTS`. */
export type EditorEventName = (typeof EDITOR_EVENTS)[number]

/**
 * The editor's menu rows that run a command of the list, by the row's action's words in the editor's own Spell
 * (`SpellEditor.spell`), and what each runs:  so a menu and a Spell line do the same thing (Owen, epic `editor` Q8).
 * - A row titled for showing still toggles, as a menu's row does:  View › Inspector is `toggle("inspector")`.
 */
export const EDITOR_MENU_COMMANDS = {
  "switch to run mode": ["switchTo", "run"],
  "switch to edit mode": ["switchTo", "edit"],
  "switch to site mode": ["switchTo", "site"],
  "show inspector": ["toggle", "inspector"],
  "show code": ["toggle", "code"],
  "show compiled code": ["toggle", "compiled"],
  "show anatomy": ["toggle", "anatomy"],
  "show program panel": ["toggle", "program"],
  "show line numbers": ["toggle", "lineNumbers"],
  "start inspecting": ["startInspecting"],
  "stop inspecting": ["stopInspecting"],
  restart: ["restartApp"],
  "reset to saved": ["resetApp"],
  "clear console": ["clearConsole"],
  home: ["goHome"],
  "project settings": ["showProjectSettings"],
  versions: ["showProjectVersions"],
  "delete draft": ["discardDraft"],
  "new spell file": ["makeNew", "file"]
} as const satisfies Record<string, readonly [EditorCommandName, ...string[]]>
