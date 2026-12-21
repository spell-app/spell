/**
 * The `UI` rules in English:  each rule's syntax and its tests, registered on the `UI` module's parser.
 * - The rule CLASSES are their own files, beside this one:  what a rule does, whatever the language.
 * - Registered in TIE-BREAK order, the order `index.ts` once listed them:  a tie between two rules goes to the first.
 * - Another language registers the same classes with its own syntax, in `UI.<lang>.ts` (epic `spanish`).
 */
import { P } from "spell/parser/parser"
import {
  EDITOR_ANATOMY_LOOKS,
  EDITOR_MODES,
  EDITOR_NEW_KINDS,
  EDITOR_PANELS,
  EDITOR_STEPS
} from "spell/parser/spell/EditorWords"
import { Wording } from "spell/parser/spell/rules/expressions"

import { UI } from "./UI.parser"
import { Alert } from "./Alert"
import { AnswerWord } from "./AnswerWord"
import { Confirm } from "./Confirm"
import { CSSStyles } from "./CSSStyles"
import { UIDefaults } from "./UIDefaults"
import { EndPrintGroup } from "./EndPrintGroup"
import { Notify, NOTIFY_KINDS, TOAST_COLORS, TOAST_POSITIONS, TOAST_PROGRESS } from "./Notify"
import { Print } from "./Print"
import { ScrollToTop } from "./ScrollToTop"
import { OpenPrinting } from "./OpenPrinting"
import { ShowDatesAs } from "./ShowDatesAs"
import { ShowDrawn, ShowDrawnWith } from "./ShowDrawn"
import { TheResult } from "./TheResult"
import { WithoutClosing } from "./WithoutClosing"
import { PlaySound, MEDIA_PLACES } from "./PlaySound"
import { StopSound } from "./StopSound"
import { LoadSound } from "./LoadSound"
import { DefineMedia } from "./DefineMedia"
import { MediaCall } from "./MediaCall"
import { MediaIs } from "./MediaIs"
import { MediaLength } from "./MediaLength"
import { MediaNamed } from "./MediaNamed"
import { MediaNameWords } from "./MediaNameWords"
import { MediaSpeed } from "./MediaSpeed"
import { MediaTime } from "./MediaTime"
import { MediaVolume } from "./MediaVolume"
import { StopAllMedia } from "./StopAllMedia"
import { StartTour } from "./StartTour"
import { StopTour } from "./StopTour"
import { ShowTourStep } from "./ShowTourStep"
import { MoveTourStep } from "./MoveTourStep"
import { AgentChatText } from "./AgentChatText"
import { DriveEditor } from "./DriveEditor"
import { Prompt } from "./Prompt"
import { Choose, ChooseSeveral } from "./Choose"
import { colorWordsSyntax, MEDIA_KINDS, TEXT_SIZES } from "./UI.shared"
import { Warn } from "./Warn"

////////////////
// ## Word rules:  each language's words for one thing, and what each form means (`Wording`)
////////////////

// Which kind of message, for `print`:  `print warning "Yo!"` means `warning`
UI.addRule(
  Wording.specialize({ ruleName: "print_kind", meanings: ["info", "warning", "error", "group", "collapsed_group"] }),
  {
    syntax: "((info:info)|(warning:warning)|(error:error)|(group:group)|(collapsed_group:collapsed group))"
  }
)

// A toast's kind, for `notify`:  `notify success "Saved!"` means `success`
UI.addRule(Wording.specialize({ ruleName: "notify_kind", meanings: NOTIFY_KINDS }), {
  syntax: "((info:info)|(success:success)|(warning:warning)|(error:error))"
})

// A toast's colour, for `notify ... in red`:  each meaning Spell UI's hue name
UI.addRule(Wording.specialize({ ruleName: "toast_color", meanings: TOAST_COLORS }), {
  syntax: colorWordsSyntax("en")
})

// Where a toast goes, for `notify ... at the top left`:  each meaning Spell UI's `position`, `_` for its space
UI.addRule(Wording.specialize({ ruleName: "toast_position", meanings: TOAST_POSITIONS }), {
  syntax:
    "((top_left:at the top left)|(top_center:at the top center|at the top centre|at the top)" +
    "|(top_right:at the top right)|(centered:in the center|in the centre|in the middle)" +
    "|(bottom_left:at the bottom left)|(bottom_center:at the bottom center|at the bottom centre|at the bottom)" +
    "|(bottom_right:at the bottom right))"
})

// A toast's progress bar, for `notify ... with a progress bar at the top`:  where it goes, `_up` when it fills up
UI.addRule(Wording.specialize({ ruleName: "toast_progress", meanings: TOAST_PROGRESS }), {
  syntax:
    "((top_up:with a progress bar filling up at the top)" +
    "|(bottom_up:with a progress bar filling up|with a progress bar filling up at the bottom)" +
    "|(top:with a progress bar at the top)|(bottom:with a progress bar|with a progress bar at the bottom))"
})

// A dialog's text size, for `alert ... in big text`:  each meaning Spell UI's size word
UI.addRule(Wording.specialize({ ruleName: "text_size", meanings: TEXT_SIZES }), {
  syntax: "((small:small)|(big:big)|(huge:huge))"
})

////////////////
// ## Statements
////////////////

UI.addRule(Print, {
  syntax: "print {operator:print_kind}? [expressions:{expression} ,]",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`print "Yo!"`, `core.console.log("Yo!")`],
        [`print warning "Yo!"`, `core.console.warn("Yo!")`],
        [`print error "Yo!"`, `core.console.error("Yo!")`],
        [`print group "Yo!"`, `core.console.group("Yo!")`],
        [`print collapsed group "Yo!"`, `core.console.groupCollapsed("Yo!")`]
      ]
    }
  ]
})

// How the program shows its dates (HyperTalk's short, long and abbreviated)
UI.addRule(
  Wording.specialize({
    ruleName: "shown_dates",
    meanings: [
      "short",
      "long",
      "abbreviated",
      "date_and_time",
      "numeric_date_and_time",
      "short_numeric_date_and_time",
      "timestamp",
      "plain",
      "reader"
    ]
  }),
  {
    // `datetimes` is `dates and times`, in each (epic `spell-main` P15, Q12)
    syntax:
      "((short:short dates)|(long:long dates)|(abbreviated:(abbreviated|abbrev|abbr) dates)|(date_and_time:(dates and times|datetimes))|(numeric_date_and_time:numeric (dates and times|datetimes))|(short_numeric_date_and_time:short numeric (dates and times|datetimes))|(timestamp:timestamps)|(plain:plain dates)|(reader:the reader's))"
  }
)
UI.addRule(ShowDatesAs, {
  syntax: "dates are shown as {style:shown_dates}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        ["dates are shown as short dates", 'core.showDatesAs("short")'],
        ["dates are shown as dates and times", 'core.showDatesAs("date and time")'],
        ["dates are shown as datetimes", 'core.showDatesAs("date and time")'],
        ["dates are shown as numeric dates and times", 'core.showDatesAs("numeric date and time")'],
        ["dates are shown as numeric datetimes", 'core.showDatesAs("numeric date and time")'],
        ["dates are shown as short numeric datetimes", 'core.showDatesAs("short numeric date and time")'],
        ["dates are shown as short numeric dates and times", 'core.showDatesAs("short numeric date and time")'],
        ["dates are shown as the reader's", 'core.showDatesAs("reader")']
      ]
    }
  ]
})

UI.addRule(ScrollToTop, {
  syntax: "scroll to the top",
  tests: [{ compileAs: "statement", tests: [["scroll to the top", "core.scrollToTop()"]] }]
})

UI.addRule(ShowDrawn, {
  syntax: "(show|(hide:hide)) {name:text}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`show "you won"`, `await core.showDrawn("you won")`],
        [`hide "you won"`, `core.hideDrawn("you won")`]
      ]
    }
  ]
})

UI.addRule(ShowDrawnWith, {
  syntax: "show {name:text} with {thing:expression}",
  tests: [
    {
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        ;(scope as P.RootScope).variables.add("card")
      },
      tests: [[`show "edit card" with card`, [`const it = card`, `await core.showDrawn("edit card", it)`]]]
    }
  ]
})

UI.addRule(WithoutClosing, {
  syntax: "{call:statement} without closing",
  tests: [{ compileAs: "statement", tests: [[`print 1 without closing`, ["core.keepOpen()", "core.console.log(1)"]]] }]
})

UI.addRule(WithoutClosing, {
  syntax: "{call:statement} without closing the modal",
  tests: [
    {
      compileAs: "statement",
      tests: [[`print 1 without closing the modal`, ["core.keepOpen()", "core.console.log(1)"]]]
    }
  ]
})

UI.addRule(TheResult, {
  syntax: "the result",
  tests: [
    {
      compileAs: "expression",
      tests: [
        [`the result`, `core.result()`],
        [`the result is ok`, `(core.resultIs("ok"))`],
        [`the result is not cancel`, `(!core.resultIs("cancel"))`],
        [`the result is "Save the Thing"`, `(core.resultIs("Save the Thing"))`],
        [`the result is discard`, `(core.resultIs("discard"))`]
      ]
    }
  ]
})

UI.addRule(AnswerWord, {
  roles: { match: "written value" },
  tests: [{ compileAs: "expression", tests: [[`the result is not discard`, `(!core.resultIs("discard"))`]] }]
})

UI.addRule(OpenPrinting, {
  syntax: "open printing",
  tests: [{ compileAs: "statement", tests: [["open printing", "core.openPrinting()"]] }]
})

////////////////
// ## Sounds and videos (epic `data` T145;  named, played many ways, and asked about, epic `language` P65)
////////////////

// What a program plays:  `sound`, and `video`, the same as `movie`
UI.addRule(Wording.specialize({ ruleName: "media_kind", meanings: MEDIA_KINDS }), {
  syntax: "((sound:sound)|(video:video|movie))"
})
// ... and several:  `stop all sounds`
UI.addRule(Wording.specialize({ ruleName: "media_kinds", meanings: MEDIA_KINDS }), {
  syntax: "((sound:sounds)|(video:videos|movies))"
})
// How fast, in words:  `at half speed`
UI.addRule(Wording.specialize({ ruleName: "media_speed_word", meanings: ["half", "normal", "double"] }), {
  syntax: "((half:half speed)|(normal:normal speed)|(double:double speed|twice the speed))"
})
// Starting again each time it ends:  `over and over`
UI.addRule(Wording.specialize({ ruleName: "media_loop", meanings: ["loop"] }), {
  syntax: "((loop:over and over|looping))"
})
// Where a video plays:  `in a new window`, `full screen`
UI.addRule(Wording.specialize({ ruleName: "media_place", meanings: MEDIA_PLACES }), {
  syntax: "((window:in a new window)|(full_screen:full screen|in full screen))"
})

// a name without quotes, one the program gave:  its own `parse()` reads it
UI.addRule(MediaNameWords, { syntax: "{identifier}" })

UI.addRule(MediaNamed, {
  syntax: "{kind:media_kind} {name:text}",
  tests: [
    {
      compileAs: "expression",
      tests: [
        [`sound "card slide"`, `core.mediaNamed("card slide", "sound")`],
        [`movie "intro"`, `core.mediaNamed("intro", "video")`]
      ]
    }
  ]
})
UI.addRule(MediaNamed, {
  syntax: "the {name:text} {kind:media_kind}",
  tests: [{ compileAs: "expression", tests: [[`the "intro" video`, `core.mediaNamed("intro", "video")`]] }]
})
UI.addRule(MediaNamed, { syntax: "the {name:media_name_words} {kind:media_kind}" })
UI.addRule(MediaNamed, { syntax: "{kind:media_kind} {name:media_name_words}" })

UI.addRule(MediaTime, {
  syntax: "{number} : {number}",
  tests: [{ tests: [["1:05", 65]] }]
})
UI.addRule(MediaSpeed, {
  syntax: "at ({speed:number} x|{word:media_speed_word})",
  tests: [
    {
      tests: [
        ["at 1.5x", 1.5],
        ["at half speed", 0.5],
        ["at twice the speed", 2]
      ]
    }
  ]
})
UI.addRule(MediaVolume, { syntax: "((at {volume:measure_literal} volume)|(quiet:quietly)|(muted:muted))" })

// a page's or an app's sound or video, by its name:  `sound "card slide" is at "sounds/slide.mp3"`
UI.addRule(DefineMedia, {
  roles: { band: "property", property: "declaration" },
  syntax: "{type:subject_implied} {kind:media_kind} {property:quoted_member} is at {path:text}"
})
// ... the other way round, `its "card slide" is a sound at "..."`:  `outline_specifier_media`, the `classes` module's

UI.addRule(PlaySound, {
  syntax:
    "play {sound:expression} {speed:media_speed}? (from {from:media_time})? {volume:media_volume}?" +
    " {loop:media_loop}? {place:media_place}? (wait:and wait)?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`play "cry.ogg"`, `core.play("cry.ogg")`],
        [`play sound "card slide"`, `core.play(core.mediaNamed("card slide", "sound"))`],
        {
          input: `play the "intro" video at 1.5x from 0:30 in a new window`,
          js: [
            `core.play(core.mediaNamed("intro", "video"), {`,
            `  speed: 1.5,`,
            `  from: 30,`,
            `  where: "window"`,
            `})`
          ]
        },
        [`play "ding" at 50% volume and wait`, `await core.play("ding", { volume: 0.5 })`],
        [`play "theme" quietly over and over`, `core.play("theme", { volume: 0.3, loop: true })`],
        [`play "intro" muted full screen`, `core.play("intro", { muted: true, where: "full screen" })`]
      ]
    }
  ]
})

// `stop "polling"`:  a repeat called that, too (epic `solid-2-final` P35, Q42)
UI.addRule(StopSound, {
  syntax: "stop {sound:expression}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`stop "cry.ogg"`, `core.stop("cry.ogg")`],
        [`stop "polling"`, `core.stop("polling")`]
      ]
    }
  ]
})

UI.addRule(StopAllMedia, {
  syntax: "stop all {kind:media_kinds}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`stop all sounds`, `core.stopAll("sound")`],
        [`stop all movies`, `core.stopAll("video")`]
      ]
    }
  ]
})

// a page's tour, Spell UI's `<ui-tour>` (epic `editor` P40)
// at a given step too (epic `editor` T128):  `start tour "first game" at step 3`
UI.addRule(StartTour, {
  syntax: "start tour {name:text} (at step {step:expression})?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`start tour "first game"`, `core.startTour("first game")`],
        [`start tour "first game" at step 3`, `core.startTour("first game", 3)`],
        [`start tour "first game" at step "drag"`, `core.startTour("first game", "drag")`]
      ]
    }
  ]
})
UI.addRule(StartTour, {
  syntax: "start the {name:text} tour (at step {step:expression})?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`start the "first game" tour`, `core.startTour("first game")`],
        [`start the "first game" tour at step 3`, `core.startTour("first game", 3)`]
      ]
    }
  ]
})

UI.addRule(StopTour, {
  syntax: "stop the? tour",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`stop tour`, `core.stopTour()`],
        [`stop the tour`, `core.stopTour()`]
      ]
    }
  ]
})

UI.addRule(ShowTourStep, {
  syntax: "show (the? tour)? step {step:expression}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`show step 3`, `core.showTourStep(3)`],
        [`show tour step 3`, `core.showTourStep(3)`],
        [`show the tour step 3`, `core.showTourStep(3)`],
        [`show step "drag"`, `core.showTourStep("drag")`]
      ]
    }
  ]
})

UI.addRule(MoveTourStep, {
  syntax: "(go to|show) the (next:next) step (of the tour)?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`go to the next step`, `core.nextTourStep()`],
        [`show the next step`, `core.nextTourStep()`],
        [`show the next step of the tour`, `core.nextTourStep()`],
        [`go to the next step of the tour`, `core.nextTourStep()`]
      ]
    }
  ]
})
UI.addRule(MoveTourStep, {
  syntax: "go back a step",
  tests: [{ compileAs: "statement", tests: [[`go back a step`, `core.previousTourStep()`]] }]
})

////////////////
// ## The words that drive the Spell editor (epic `language` P71):  `SP.EDITOR_COMMANDS`, `DriveEditor`
////////////////

// the editor's modes:  `switch the editor to edit mode`
UI.addRule(Wording.specialize({ ruleName: "editor_mode", meanings: [...EDITOR_MODES] }), {
  syntax: "((edit:edit mode)|(run:run mode)|(site:site mode)|(design:the design tab))"
})
// what `show`, `hide` and `toggle` show and hide:  "editor" in each, but the Inspector's own Code card's
UI.addRule(Wording.specialize({ ruleName: "editor_panel", meanings: [...EDITOR_PANELS] }), {
  syntax:
    "((inspector:editor inspector)|(code:editor code panel)|(compiled:editor compiled panel)|(program:editor program panel)" +
    "|(console:editor console)|(viewTree:editor view tree)|(viewReference:editor view reference)" +
    "|(properties:editor properties panel)|(inspectorCode:inspector code panel)|(views:editor views panel)" +
    "|(addPalette:editor add palette)|(lineNumbers:editor line numbers)|(anatomy:editor anatomy)" +
    "|(keyboardShortcuts:editor keyboard shortcuts)|(help:editor help)|(toursMenu:editor tours menu))"
})
UI.addRule(Wording.specialize({ ruleName: "editor_anatomy_look", meanings: [...EDITOR_ANATOMY_LOOKS] }), {
  syntax: "((views:views)|(named:named)|(outlines:outlines))"
})
UI.addRule(Wording.specialize({ ruleName: "editor_new_kind", meanings: [...EDITOR_NEW_KINDS] }), {
  syntax: "((file:file)|(app:app)|(project:project))"
})
UI.addRule(Wording.specialize({ ruleName: "editor_step", meanings: [...EDITOR_STEPS] }), {
  syntax: "((over:over)|(into:into)|(out:out))"
})
UI.addRule(AgentChatText, { syntax: "{identifier}" })

// modes
UI.addRule(DriveEditor.specialize({ command: "switchTo", args: ["mode"] }), {
  syntax: "switch the? editor to {mode:editor_mode}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`switch the editor to edit mode`, `core.driveEditor("switchTo", "edit")`],
        [`switch editor to run mode`, `core.driveEditor("switchTo", "run")`],
        [`switch the editor to site mode`, `core.driveEditor("switchTo", "site")`],
        [`switch the editor to the design tab`, `core.driveEditor("switchTo", "design")`]
      ]
    }
  ]
})
UI.addRule(DriveEditor.specialize({ command: "switchBack" }), {
  syntax: "switch the? editor back",
  tests: [{ compileAs: "statement", tests: [[`switch the editor back`, `core.driveEditor("switchBack")`]] }]
})

// inspecting and Anatomy
UI.addRule(DriveEditor.specialize({ command: "startInspecting" }), {
  syntax: "start inspecting",
  tests: [{ compileAs: "statement", tests: [[`start inspecting`, `core.driveEditor("startInspecting")`]] }]
})
UI.addRule(DriveEditor.specialize({ command: "stopInspecting" }), {
  syntax: "stop inspecting",
  tests: [{ compileAs: "statement", tests: [[`stop inspecting`, `core.driveEditor("stopInspecting")`]] }]
})
UI.addRule(DriveEditor.specialize({ command: "inspect", args: ["things"] }), {
  syntax: "inspect [things:{thing:expression} (,|and)]"
})
UI.addRule(DriveEditor.specialize({ command: "showInCode", args: ["thing"] }), {
  syntax: "show {thing:expression} in the code editor"
})
UI.addRule(DriveEditor.specialize({ command: "showInAnatomy", args: ["thing"] }), {
  syntax: "show {thing:expression} in the editor anatomy"
})
UI.addRule(DriveEditor.specialize({ command: "showAnatomyAs", args: ["look"] }), {
  syntax: "show the? editor anatomy as {look:editor_anatomy_look}",
  tests: [
    {
      compileAs: "statement",
      tests: [[`show the editor anatomy as outlines`, `core.driveEditor("showAnatomyAs", "outlines")`]]
    }
  ]
})

// panels, dialogs and menus:  `show` and `hide` never toggle;  `toggle` does
UI.addRule(DriveEditor.specialize({ command: "show", args: ["panel"] }), {
  syntax: "show the? {panel:editor_panel}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`show the editor inspector`, `core.driveEditor("show", "inspector")`],
        [`show editor anatomy`, `core.driveEditor("show", "anatomy")`],
        [`show the inspector code panel`, `core.driveEditor("show", "inspectorCode")`],
        [`show the editor keyboard shortcuts`, `core.driveEditor("show", "keyboardShortcuts")`],
        [`show the editor tours menu`, `core.driveEditor("show", "toursMenu")`]
      ]
    }
  ]
})
UI.addRule(DriveEditor.specialize({ command: "hide", args: ["panel"] }), {
  syntax: "hide the? {panel:editor_panel}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`hide the editor code panel`, `core.driveEditor("hide", "code")`],
        [`hide the editor help`, `core.driveEditor("hide", "help")`]
      ]
    }
  ]
})
UI.addRule(DriveEditor.specialize({ command: "toggle", args: ["panel"] }), {
  syntax: "toggle the? {panel:editor_panel}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`toggle the editor console`, `core.driveEditor("toggle", "console")`],
        [`toggle the editor line numbers`, `core.driveEditor("toggle", "lineNumbers")`]
      ]
    }
  ]
})
UI.addRule(DriveEditor.specialize({ command: "pinAddPalette" }), {
  syntax: "pin the? editor add palette",
  tests: [{ compileAs: "statement", tests: [[`pin the editor add palette`, `core.driveEditor("pinAddPalette")`]] }]
})
UI.addRule(DriveEditor.specialize({ command: "unpinAddPalette" }), {
  syntax: "unpin the? editor add palette",
  tests: [{ compileAs: "statement", tests: [[`unpin the editor add palette`, `core.driveEditor("unpinAddPalette")`]] }]
})
UI.addRule(DriveEditor.specialize({ command: "softWrap", fixed: [true] }), {
  syntax: "turn on the? editor soft wrap",
  tests: [{ compileAs: "statement", tests: [[`turn on the editor soft wrap`, `core.driveEditor("softWrap", true)`]] }]
})
UI.addRule(DriveEditor.specialize({ command: "softWrap", fixed: [false] }), {
  syntax: "turn off the? editor soft wrap",
  tests: [{ compileAs: "statement", tests: [[`turn off the editor soft wrap`, `core.driveEditor("softWrap", false)`]] }]
})

// files
UI.addRule(DriveEditor.specialize({ command: "open", args: ["file", "line"] }), {
  syntax: "open {file:text} ((at|to) line {line:expression})?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`open "Card.spell"`, `core.driveEditor("open", "Card.spell")`],
        [`open "Card.spell" at line 12`, `core.driveEditor("open", "Card.spell", 12)`],
        [`open "Card.spell" to line 12`, `core.driveEditor("open", "Card.spell", 12)`]
      ]
    }
  ]
})
UI.addRule(DriveEditor.specialize({ command: "find", args: ["words"] }), {
  syntax: "find {words:text} in the code",
  tests: [{ compileAs: "statement", tests: [[`find "pile" in the code`, `core.driveEditor("find", "pile")`]] }]
})
UI.addRule(DriveEditor.specialize({ command: "find", args: ["words", "file"] }), {
  syntax: "find {words:text} in file {file:text}",
  tests: [
    {
      compileAs: "statement",
      tests: [[`find "pile" in file "Card.spell"`, `core.driveEditor("find", "pile", "Card.spell")`]]
    }
  ]
})
UI.addRule(DriveEditor.specialize({ command: "saveDraft" }), {
  syntax: "save the? editor draft",
  tests: [{ compileAs: "statement", tests: [[`save the editor draft`, `core.driveEditor("saveDraft")`]] }]
})
UI.addRule(DriveEditor.specialize({ command: "discardDraft" }), {
  syntax: "discard the? editor draft",
  tests: [{ compileAs: "statement", tests: [[`discard the editor draft`, `core.driveEditor("discardDraft")`]] }]
})
UI.addRule(DriveEditor.specialize({ command: "makeNew", args: ["kind"] }), {
  syntax: "make a new {kind:editor_new_kind}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`make a new file`, `core.driveEditor("makeNew", "file")`],
        [`make a new project`, `core.driveEditor("makeNew", "project")`]
      ]
    }
  ]
})
UI.addRule(DriveEditor.specialize({ command: "makePropertyEditor", args: ["type"] }), {
  syntax: "make a property editor for {type:known_type}"
})
UI.addRule(DriveEditor.specialize({ command: "makePropertyEditor", args: ["thing"] }), {
  syntax: "make a property editor for {thing:expression}"
})

// running and debugging
UI.addRule(DriveEditor.specialize({ command: "restartApp" }), {
  syntax: "restart the app",
  tests: [{ compileAs: "statement", tests: [[`restart the app`, `core.driveEditor("restartApp")`]] }]
})
UI.addRule(DriveEditor.specialize({ command: "resetApp" }), {
  syntax: "reset the app",
  tests: [{ compileAs: "statement", tests: [[`reset the app`, `core.driveEditor("resetApp")`]] }]
})
UI.addRule(DriveEditor.specialize({ command: "runTests" }), {
  syntax: "run the project tests",
  tests: [{ compileAs: "statement", tests: [[`run the project tests`, `core.driveEditor("runTests")`]] }]
})
UI.addRule(DriveEditor.specialize({ command: "clearConsole" }), {
  syntax: "clear the? editor console",
  tests: [{ compileAs: "statement", tests: [[`clear the editor console`, `core.driveEditor("clearConsole")`]] }]
})
UI.addRule(DriveEditor.specialize({ command: "startDebugging" }), {
  syntax: "start debugging",
  tests: [{ compileAs: "statement", tests: [[`start debugging`, `core.driveEditor("startDebugging")`]] }]
})
UI.addRule(DriveEditor.specialize({ command: "stopDebugging" }), {
  syntax: "stop debugging",
  tests: [{ compileAs: "statement", tests: [[`stop debugging`, `core.driveEditor("stopDebugging")`]] }]
})
UI.addRule(DriveEditor.specialize({ command: "addBreakpoint", args: ["line", "file"] }), {
  syntax: "add a breakpoint at line {line:expression} of {file:text}",
  tests: [
    {
      compileAs: "statement",
      tests: [[`add a breakpoint at line 12 of "Card.spell"`, `core.driveEditor("addBreakpoint", 12, "Card.spell")`]]
    }
  ]
})
UI.addRule(DriveEditor.specialize({ command: "step", args: ["way"] }), {
  syntax: "step {way:editor_step} in the debugger",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`step over in the debugger`, `core.driveEditor("step", "over")`],
        [`step into in the debugger`, `core.driveEditor("step", "into")`],
        [`step out in the debugger`, `core.driveEditor("step", "out")`]
      ]
    }
  ]
})
UI.addRule(DriveEditor.specialize({ command: "continueDebugging" }), {
  syntax: "continue in the debugger",
  tests: [{ compileAs: "statement", tests: [[`continue in the debugger`, `core.driveEditor("continueDebugging")`]] }]
})

// help and tours
UI.addRule(DriveEditor.specialize({ command: "explainLines", args: ["from", "to", "file"] }), {
  syntax: "explain lines {from:expression} to {to:expression} of {file:text}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [
          `explain lines 3 to 8 of "Card.spell"`,
          ["core.driveEditor(", '  "explainLines",', "  3,", "  8,", '  "Card.spell"', ")"],
          'core.driveEditor("explainLines", 3, 8, "Card.spell")'
        ]
      ]
    }
  ]
})
UI.addRule(DriveEditor.specialize({ command: "explainThing", args: ["thing"] }), {
  syntax: "explain {thing:expression}"
})
UI.addRule(DriveEditor.specialize({ command: "goHome" }), {
  syntax: "go to the? editor home",
  tests: [{ compileAs: "statement", tests: [[`go to the editor home`, `core.driveEditor("goHome")`]] }]
})
UI.addRule(DriveEditor.specialize({ command: "showProjectSettings" }), {
  syntax: "show the? editor project settings",
  tests: [
    { compileAs: "statement", tests: [[`show the editor project settings`, `core.driveEditor("showProjectSettings")`]] }
  ]
})
UI.addRule(DriveEditor.specialize({ command: "showProjectVersions" }), {
  syntax: "show the? editor project versions",
  tests: [
    { compileAs: "statement", tests: [[`show the editor project versions`, `core.driveEditor("showProjectVersions")`]] }
  ]
})
UI.addRule(DriveEditor.specialize({ command: "chatWithAgent", args: ["text"] }), {
  syntax: "chat with the? agent about {text:agent_chat_text}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`chat with the agent about how scoring works`, `core.driveEditor("chatWithAgent", "how scoring works")`],
        [`chat with agent about Card's suit, please?`, `core.driveEditor("chatWithAgent", "Card's suit, please?")`]
      ]
    }
  ]
})
UI.addRule(DriveEditor.specialize({ command: "startEditorTour", args: ["name"] }), {
  syntax: "start the? editor {name:text} tour",
  tests: [
    {
      compileAs: "statement",
      tests: [[`start the editor "design" tour`, `core.driveEditor("startEditorTour", "design")`]]
    }
  ]
})

UI.addRule(MediaCall.specialize({ methodName: "pause" }), {
  syntax: "pause {media:media_named}",
  tests: [{ compileAs: "statement", tests: [[`pause video "intro"`, `core.pause(core.mediaNamed("intro", "video"))`]] }]
})
UI.addRule(MediaCall.specialize({ methodName: "resume" }), {
  syntax: "resume {media:media_named}",
  tests: [
    { compileAs: "statement", tests: [[`resume video "intro"`, `core.resume(core.mediaNamed("intro", "video"))`]] }
  ]
})

UI.addRule(MediaIs, {
  roles: { match: "question" },
  syntax: "{media:media_named} {operator:is_or_is_not} ((playing:playing)|(done:done|finished))",
  tests: [
    {
      compileAs: "expression",
      tests: [
        [`the "intro" video is playing`, `core.isPlaying(core.mediaNamed("intro", "video"))`],
        [`sound "card slide" is not done`, `!core.isDone(core.mediaNamed("card slide", "sound"))`]
      ]
    }
  ]
})

UI.addRule(MediaLength, {
  syntax: "the (length|duration) of {media:media_named}",
  tests: [
    {
      compileAs: "expression",
      tests: [[`the length of the "intro" video`, `core.mediaLength(core.mediaNamed("intro", "video"))`]]
    }
  ]
})

UI.addRule(LoadSound, {
  syntax: "(load|preload) {sound:expression}",
  tests: [{ compileAs: "statement", tests: [[`load "cry.ogg"`, `core.loadSound("cry.ogg")`]] }]
})

UI.addRule(EndPrintGroup, {
  syntax: "end print group",
  tests: [
    {
      compileAs: "statement",
      tests: [[`end print group"`, `core.console.groupEnd()`]]
    }
  ]
})

UI.addRule(Notify, {
  syntax:
    "notify {kind:notify_kind}? {message:expression} (titled {title:expression})?" +
    " (in (inverted:inverted)? {color:toast_color})? {position:toast_position}?" +
    " ((for ({time:measure_literal}|{time:expression} {unit:unit_words}))|(untilClicked:until clicked))? {progress:toast_progress}?" +
    " (sideBySide:side by side)? (keepRunning:without pausing)? (with {okButton:text})? (wait:and wait)?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`notify "Yo!"`, `core.notify("Yo!")`],
        [`notify "Yo!" with "gotcha"`, `core.notify("Yo!", { button: "gotcha" })`],
        [`notify success "Saved!"`, `core.notify("Saved!", { class: "success" })`],
        [`notify "Hey look!" titled "Better?"`, `core.notify("Hey look!", { title: "Better?" })`],
        [`notify "Colourful" in inverted red`, `core.notify("Colourful", { class: "inverted red" })`],
        [`notify error "Oops" in black`, `core.notify("Oops", { class: "error black" })`],
        [`notify "Here!" at the top left`, `core.notify("Here!", { position: "top left" })`],
        [`notify "Here!" in the center`, `core.notify("Here!", { position: "centered" })`],
        [`notify "Bye" for 5 seconds`, `core.notify("Bye", { time: 5, units: "seconds" })`],
        [`notify "Bye" for 5 seconds and wait`, `await core.notify("Bye", { time: 5, units: "seconds" })`],
        [`notify "Stay" until clicked`, `core.notify("Stay", { time: 0 })`],
        [`notify "Look" with a progress bar`, `core.notify("Look", { showProgress: "bottom" })`],
        {
          input: `notify "Look" titled "LOOK" with a progress bar filling up at the top`,
          js: [`core.notify("Look", {`, `  title: "LOOK",`, `  showProgress: "top",`, `  progressUp: true`, `})`]
        },
        [
          `notify "Next" at the top left side by side`,
          `core.notify("Next", { position: "top left", horizontal: true })`
        ],
        [
          `notify "Busy" with a progress bar at the top without pausing`,
          `core.notify("Busy", { showProgress: "top", pauseOnHover: false })`
        ],
        {
          input: `notify "Got it?" for 5 seconds with "Yes"`,
          js: [`core.notify("Got it?", {`, `  time: 5,`, `  units: "seconds",`, `  button: "Yes"`, `})`]
        }
      ]
    }
  ]
})

UI.addRule(Alert, {
  syntax: "alert {message:expression} (titled {title:expression})? (in {size:text_size} text)? (with {okButton:text})?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`alert "Yo!"`, `await core.alert("Yo!")`],
        [`alert "Yo!" with "yep"`, `await core.alert("Yo!", "yep")`],
        [`alert "You won!" titled "Solitaire"`, `await core.alert("You won!", { title: "Solitaire" })`],
        [`alert "You won!" in big text`, `await core.alert("You won!", { size: "big" })`],
        [`alert "Tiny" in small text`, `await core.alert("Tiny", { size: "small" })`],
        {
          input: `alert "You won!" titled "Solitaire" in huge text with "New game"`,
          js: [
            `await core.alert("You won!", {`,
            `  title: "Solitaire",`,
            `  size: "huge",`,
            `  okText: "New game"`,
            `})`
          ]
        },
        [`alert "You **won**!" in big text`, `await core.alert("You **won**!", { size: "big" })`]
      ]
    }
  ]
})

UI.addRule(Warn, {
  syntax: "warn {message:expression} (titled {title:expression})? (in {size:text_size} text)? (with {okButton:text})?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`warn "Yo!"`, 'await core.warn("Yo!")'],
        [`warn "Yo!" with "yep"`, 'await core.warn("Yo!", "yep")'],
        [`warn "Careful!" titled "Deleting"`, 'await core.warn("Careful!", { title: "Deleting" })'],
        [`warn "Careful!" in big text with "OK"`, 'await core.warn("Careful!", { size: "big", okText: "OK" })']
      ]
    }
  ]
})

UI.addRule(Confirm, {
  syntax:
    "confirm {message:expression} (titled {title:expression})? (in {size:text_size} text)?" +
    " (with {okButton:text} ((and|or) {cancelButton:text})?)?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`confirm "Yo!"`, `await core.confirm("Yo!")`],
        [`confirm "Yo!" with "yep"`, `await core.confirm("Yo!", "yep")`],
        [`confirm "Yo!" with "yep" and "nope"`, `await core.confirm("Yo!", "yep", "nope")`],
        [`confirm "Deal again?" titled "Solitaire"`, `await core.confirm("Deal again?", { title: "Solitaire" })`],
        {
          input: `confirm "Deal again?" titled "Solitaire" in big text with "Deal" or "Not now"`,
          js: [
            `await core.confirm("Deal again?", {`,
            `  title: "Solitaire",`,
            `  size: "big",`,
            `  okText: "Deal",`,
            `  cancelText: "Not now"`,
            `})`
          ]
        }
      ]
    }
  ]
})

UI.addRule(Prompt, {
  syntax: "prompt {message:expression} (with {defaultValue:expression})?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`prompt "Name for the new baby?"`, `const it = await core.prompt("Name for the new baby?")`],
        [`prompt "File name:" with "Untitled"`, `const it = await core.prompt("File name:", "Untitled")`]
      ]
    }
  ]
})

// `choose`'s clauses after what it picks from:  the question, and how many rows show before the list scrolls
const CHOOSE_CLAUSES = "(with prompt {message:expression})? (,? showing {shown:number} at a time)?"

/** `choose`'s tests:  a card is a thing with a suit;  `deck` is a list of cards, and `levels` a list. */
export function setupChoose(): Pick<P.RuleTestBlock, "compileAs" | "beforeEach"> {
  return {
    compileAs: "statement",
    beforeEach(scope: P.Scope) {
      scope.compile(
        ["a card is a thing", "a card has a suit as one of clubs, diamonds, hearts, spades"].join("\n"),
        "block"
      )
      const { variables } = scope as P.RootScope
      variables.add({ name: "deck", datatype: "list of cards" })
      variables.add("levels")
    }
  }
}

UI.addRule(Choose, {
  syntax: `choose (article:a|an) ({type:known_type}|{arg:singular_identifier}) (from|of) {list:expression} ${CHOOSE_CLAUSES}`,
  tests: [
    {
      ...setupChoose(),
      tests: [
        ["choose a card from deck", 'const it = await core.choose(deck, { thing: "a card" })'],
        [
          'choose a card from deck with prompt "Which card?"',
          'const it = await core.choose(deck, { thing: "a card", prompt: "Which card?" })'
        ],
        [
          "choose a card from deck, showing 10 at a time",
          'const it = await core.choose(deck, { thing: "a card", shown: 10 })'
        ],
        ["choose a level from levels", 'const it = await core.choose(levels, { thing: "a level" })']
      ]
    }
  ]
})

UI.addRule(Choose, {
  syntax: `choose (one:one) of {list:expression} ${CHOOSE_CLAUSES}`,
  tests: [
    {
      ...setupChoose(),
      tests: [
        [
          'choose one of ["easy", "medium", "hard"]',
          'const it = await core.choose(["easy", "medium", "hard"], { thing: "one" })'
        ],
        [
          'choose one of levels with prompt "How hard?"',
          'const it = await core.choose(levels, { thing: "one", prompt: "How hard?" })'
        ]
      ]
    }
  ]
})

UI.addRule(Choose, {
  syntax: `choose (article:a|an) {type:known_type} ${CHOOSE_CLAUSES}`,
  tests: [
    {
      ...setupChoose(),
      tests: [
        ["choose a card suit", 'const it = await core.choose(Card.Suits, { thing: "a card suit" })'],
        [
          'choose a card suit with prompt "Trumps?"',
          'const it = await core.choose(Card.Suits, { thing: "a card suit", prompt: "Trumps?" })'
        ]
      ]
    }
  ]
})

UI.addRule(Choose, {
  syntax: `choose (article:a|an) (color:color|colour) ${CHOOSE_CLAUSES}`,
  tests: [
    {
      compileAs: "statement",
      tests: [
        ["choose a color", 'const it = await core.chooseColor({ thing: "a color" })'],
        [
          'choose a color with prompt "Your color?"',
          'const it = await core.chooseColor({ thing: "a color", prompt: "Your color?" })'
        ]
      ]
    }
  ]
})

UI.addRule(ChooseSeveral, {
  syntax:
    "choose ((many:many)|up to {most:number}|between {least:number} and {most:number})?" +
    ` ({type:plural_type}|{arg:plural_identifier}) (from|of) {list:expression} ${CHOOSE_CLAUSES}`,
  tests: [
    {
      ...setupChoose(),
      tests: [
        ["choose cards from deck", 'const it = await core.choose(deck, { things: "cards" })'],
        ["choose many cards from deck", 'const it = await core.choose(deck, { things: "cards" })'],
        ["choose up to 2 cards from deck", 'const it = await core.choose(deck, { things: "cards", most: 2 })'],
        {
          input: "choose between 2 and 4 cards from deck",
          js: [`const it = await core.choose(deck, {`, `  things: "cards",`, `  least: 2,`, `  most: 4`, `})`]
        },
        ["choose levels from levels", 'const it = await core.choose(levels, { things: "levels" })']
      ]
    }
  ]
})

UI.addRule(CSSStyles, {
  tests: [
    {
      title: "correctly matches css",
      tests: [
        [`""`, `core.installStyles(undefined, \`""\`)`],
        // a backtick in a comment, or `${`, mustn't end the template it's written in
        ['"/* `a` ${b} */"', 'core.installStyles(undefined, `"/* \\`a\\` \\${b} */"`)'],
        [`".Card {\\n\\theight:30px;\\n}\\n"`, `core.installStyles(undefined, \`".Card {\\n\\theight:30px;\\n}\\n"\`)`]
      ]
    }
  ]
})

UI.addRule(UIDefaults, {
  tests: [
    {
      title: "An app's widget defaults:  a sample tag per widget, each attribute a default",
      compileAs: "statement",
      tests: [
        [
          [
            "<ui-defaults>",
            '\t<ui-button appearance="pill"/>',
            '\t<ui-segment appearance="raised" padded/>',
            "</ui-defaults>"
          ],
          'core.useDefaults("", {\n  "ui-button": { appearance: "pill" },\n  "ui-segment": { appearance: "raised", padded: true }\n})'
        ]
      ]
    }
  ]
})
