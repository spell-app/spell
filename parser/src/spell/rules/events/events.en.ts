/**
 * The `events` rules in English:  each rule's syntax and its tests, registered on the `events` module's parser.
 * - The rule CLASSES are their own files, beside this one:  what a rule does, whatever the language.
 * - Registered in TIE-BREAK order, the order `index.ts` once listed them:  a tie between two rules goes to the first.
 * - Another language registers the same classes with its own syntax, in `events.<lang>.ts` (epic `spanish`).
 */
import { P } from "spell/parser/parser"

import { Synonyms, Wording } from "spell/parser/spell/rules/expressions"
import { Priority } from "spell/parser/spell/rules/rules.types"

import { events } from "./events.parser"
import { DeclareEvent } from "./DeclareEvent"
import { EventWords } from "./EventWords"
import { ChangedProperty } from "./ChangedProperty"
import { On } from "./On"
import { WhenSomeoneElseChanges, WhenThingChanges } from "./WhenChanges"
import { MEDIA_EVENTS, WhenMedia } from "./WhenMedia"
import { Trigger } from "./Trigger"
import { Send } from "./Send"
import { EventPart } from "./EventPart"
import { PassEvent } from "./PassEvent"
import { CancelEvent } from "./CancelEvent"
import { InputState } from "./InputState"
import { WhileHandler } from "./WhileHandler"
import { LiveValue } from "./LiveValue"
import { LiveEvent } from "./LiveEvent"
import { WhenIdle } from "./WhenIdle"
import { WhenEditor } from "./WhenEditor"
import { BrowserAction } from "./BrowserAction"
import { RecordFromMicrophone } from "./RecordFromMicrophone"
import { FileUploadHandler, UPLOAD_MOMENTS, WhenUploading } from "./Uploading"

/** `on`, preferred for a property's change:  `on its score change` names the property, not event `its-score-change`. */
const ON_CHANGE = On.specialize({ priority: Priority.preferred })

// a word that may link two words of an event's name -- `on` is a plain word in English already (`card click on table`)
events.addRule(Synonyms.specialize({ ruleName: "event_name_link" }), { syntax: "on" })

events.addRule(EventWords)

events.addRule(Trigger, {
  syntax: "(trigger|fire) event? {eventName:keyword} (with {props:object_literal_properties})?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        //
        { input: `trigger card-click`, js: 'trigger("card-click")' },
        {
          input: `fire event card-click with card = 1`,
          js: 'trigger("card-click", { card: 1 })'
        }
      ]
    }
  ]
})

// `fire event card click with card = it`:  an event's name of several words -- see `event_words`
events.addRule(Trigger, {
  syntax: "(trigger|fire) event? {eventName:event_words} (with {props:object_literal_properties})?",
  tests: [
    { compileAs: "statement", tests: [["fire event card click with card = 1", 'trigger("card-click", { card: 1 })']] }
  ]
})

// `send flipped with side = up`:  to a thing, up its chain until a handler takes it (epic `elemental-spell` P9)
events.addRule(Send, {
  syntax: "send event? {eventName:keyword} (to {target:expression})? (with {props:object_literal_properties})?",
  tests: [
    {
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("card")
      },
      tests: [
        ["send start", 'send(undefined, "start")'],
        ["send flipped to the card with side = 1", 'send(card, "flipped", { side: 1 })'],
        ["send closing", 'if ((await send(undefined, "closing")).canceled) return']
      ]
    }
  ]
})
events.addRule(Send, {
  syntax: "send event? {eventName:event_words} (to {target:expression})? (with {props:object_literal_properties})?",
  tests: [
    {
      compileAs: "statement",
      tests: [["send card picked with card = 1", 'send(undefined, "card-picked", { card: 1 })']]
    }
  ]
})

// a handler's own words:  `pass event`, `cancel event`, `sender`, `target`, `the original target` (Q26, Q27, C25)
events.addRule(PassEvent, { syntax: "pass (event|{eventName:keyword}|{eventName:event_words})" })
events.addRule(CancelEvent, { syntax: "cancel (event|{eventName:keyword}|{eventName:event_words})" })
events.addRule(EventPart.specialize({ reads: "originalTarget" }), { syntax: "the original target" })
events.addRule(EventPart.specialize({ reads: "sender" }), { syntax: "the? sender" })
events.addRule(EventPart.specialize({ reads: "target" }), { syntax: "the? target" })

// the mouse and the keys, readable anywhere (Q31, Q32):  `the shift key is down` is `core.input.shiftKey`
for (const [words, reads] of [
  ["meta", "metaKey"],
  ["shift", "shiftKey"],
  ["option", "optionKey"],
  ["alt", "optionKey"],
  ["control", "controlKey"]
] as const) {
  events.addRule(InputState.specialize({ reads }), { syntax: `the ${words} key {operator:is_or_is_not} down` })
}
events.addRule(InputState.specialize({ reads: "mouseStillDown" }), {
  syntax: "the mouse {operator:is_or_is_not} still down"
})
events.addRule(InputState.specialize({ reads: "button" }), {
  syntax: "the (mouse|button|left button) {operator:is_or_is_not} down",
  tests: [
    {
      compileAs: "expression",
      tests: [
        ["the mouse is down", "core.input.button"],
        ["the mouse isn't down", "!core.input.button"]
      ]
    }
  ]
})
events.addRule(InputState.specialize({ reads: "rightButton" }), {
  syntax: "the right button {operator:is_or_is_not} down"
})
events.addRule(InputState.specialize({ reads: "centerButton" }), {
  syntax: "the (center|middle) button {operator:is_or_is_not} down"
})
for (const [words, key] of [
  ["space", " "],
  ["enter", "enter"],
  ["return", "enter"],
  ["escape", "escape"],
  ["tab", "tab"],
  ["backspace", "backspace"],
  ["delete", "delete"],
  ["up arrow", "arrowup"],
  ["down arrow", "arrowdown"],
  ["left arrow", "arrowleft"],
  ["right arrow", "arrowright"]
] as const) {
  events.addRule(InputState.specialize({ reads: "isKeyDown", key }), {
    syntax: `the? ${words} (key)? {operator:is_or_is_not} down`
  })
}
events.addRule(InputState.specialize({ reads: "thingUnderMouse", datatype: "thing" }), {
  syntax: "the thing under the mouse"
})
events.addRule(InputState.specialize({ reads: "focusedThing", datatype: "thing" }), {
  syntax: "the focused thing",
  tests: [{ compileAs: "expression", tests: [["the focused thing", "core.input.focusedThing"]] }]
})
events.addRule(InputState.specialize({ reads: "selectedText", datatype: "text" }), {
  syntax: "the selected text",
  tests: [{ compileAs: "expression", tests: [["the selected text", "core.input.selectedText"]] }]
})

////////////////
// ## The browser's live values (epic `solid-2-final` P35, Q41)
////////////////

// the mouse's place, in the program's own pixels:  `the mouse x`, `the mouse location`
for (const [words, reads] of [
  ["x", "mouseX"],
  ["y", "mouseY"]
] as const) {
  events.addRule(LiveValue.specialize({ of: "input", reads, datatype: "number", word: `mouse ${words}` }), {
    syntax: `the mouse ${words}`,
    tests: [{ compileAs: "expression", tests: [[`the mouse ${words}`, `core.input.${reads}`]] }]
  })
}
events.addRule(LiveValue.specialize({ of: "input", reads: "mouseLocation", datatype: "", word: "mouse location" }), {
  syntax: "the mouse location",
  tests: [{ compileAs: "expression", tests: [["the mouse location", "core.input.mouseLocation"]] }]
})

// the window:  its size, without the browser's own bars
for (const [words, reads] of [
  ["width", "width"],
  ["height", "height"]
] as const) {
  events.addRule(LiveValue.specialize({ of: "screen", reads, datatype: "number", word: `window ${words}` }), {
    syntax: `the window ${words}`,
    tests: [
      {
        compileAs: "expression",
        tests: [
          [`the window ${words}`, `core.screen.${reads}`],
          [`the window ${words} < 600`, `(core.screen.${reads} < 600)`]
        ]
      }
    ]
  })
}
for (const size of ["small", "medium", "large"]) {
  events.addRule(LiveValue.specialize({ of: "screen", reads: "isSize", arg: size }), {
    syntax: `the screen {operator:is_or_is_not} ${size}`,
    tests: [
      {
        compileAs: "expression",
        tests: [
          [`the screen is ${size}`, `core.screen.isSize("${size}")`],
          [`the screen isn't ${size}`, `!core.screen.isSize("${size}")`]
        ]
      }
    ]
  })
}
for (const [words, reads] of [
  ["dark mode", "darkMode"],
  ["light mode", "lightMode"],
  ["reduce motion", "reduceMotion"]
] as const) {
  events.addRule(LiveValue.specialize({ of: "screen", reads, word: words }), {
    syntax: `${words} {operator:is_or_is_not} on`,
    tests: [
      {
        compileAs: "expression",
        tests: [
          [`${words} is on`, `core.screen.${reads}`],
          [`${words} is not on`, `!core.screen.${reads}`]
        ]
      }
    ]
  })
}
events.addRule(LiveValue.specialize({ of: "screen", reads: "tabHidden" }), {
  syntax: "the browser tab {operator:is_or_is_not} hidden",
  tests: [{ compileAs: "expression", tests: [["the browser tab is hidden", "core.screen.tabHidden"]] }]
})
events.addRule(LiveValue.specialize({ of: "screen", reads: "scrolledDown" }), {
  syntax: "the window {operator:is_or_is_not} scrolled down",
  tests: [{ compileAs: "expression", tests: [["the window is scrolled down", "core.screen.scrolledDown"]] }]
})
// how far it's scrolled, in pixels (Q42):  `the window scroll`, 0 at the top;  `the scroll position` the same
events.addRule(LiveValue.specialize({ of: "screen", reads: "scrollY", datatype: "number", word: "window scroll" }), {
  syntax: "the window scroll",
  tests: [{ compileAs: "expression", tests: [["the window scroll", "core.screen.scrollY"]] }]
})
events.addRule(LiveValue.specialize({ of: "screen", reads: "scrollX", datatype: "number", word: "window scroll x" }), {
  syntax: "the window scroll x",
  tests: [{ compileAs: "expression", tests: [["the window scroll x", "core.screen.scrollX"]] }]
})
events.addRule(LiveValue.specialize({ of: "screen", reads: "scrollY", datatype: "number", word: "scroll position" }), {
  syntax: "the scroll position",
  tests: [{ compileAs: "expression", tests: [["the scroll position > 100", "(core.screen.scrollY > 100)"]] }]
})
events.addRule(LiveValue.specialize({ of: "screen", reads: "fullScreen" }), {
  syntax: "the app {operator:is_or_is_not} (in)? full screen",
  tests: [{ compileAs: "expression", tests: [["the app is full screen", "core.screen.fullScreen"]] }]
})
// a thing's drawing, as big as it is on the page now
for (const [words, reads] of [
  ["width", "visibleWidthOf"],
  ["height", "visibleHeightOf"]
] as const) {
  events.addRule(
    LiveValue.specialize({ of: "screen", reads, about: "it", datatype: "number", word: `visible ${words}` }),
    {
      syntax: `its visible ${words}`,
      tests: [{ compileAs: "expression", tests: [[`its visible ${words}`, `core.screen.${reads}(this)`]] }]
    }
  )
  events.addRule(LiveValue.specialize({ of: "screen", reads, about: "thing", datatype: "number" }), {
    syntax: `the visible ${words} of {thing:operand}`,
    tests: [
      {
        compileAs: "expression",
        beforeEach(scope: P.Scope) {
          scope.variables?.add("card")
        },
        tests: [[`the visible ${words} of card`, `core.screen.${reads}(card)`]]
      }
    ]
  })
}

// the device
events.addRule(LiveValue.specialize({ of: "device", reads: "online" }), {
  syntax: "the device {operator:is_or_is_not} online",
  tests: [{ compileAs: "expression", tests: [["the device is online", "core.device.online"]] }]
})
events.addRule(LiveValue.specialize({ of: "device", reads: "offline" }), {
  syntax: "the device {operator:is_or_is_not} offline",
  tests: [
    {
      compileAs: "expression",
      tests: [
        ["the device is offline", "core.device.offline"],
        ["the device isn't offline", "!core.device.offline"]
      ]
    }
  ]
})
for (const kind of ["phone", "tablet", "computer"]) {
  events.addRule(LiveValue.specialize({ of: "device", reads: "isKind", arg: kind }), {
    syntax: `the device {operator:is_or_is_not_a} ${kind}`,
    tests: [{ compileAs: "expression", tests: [[`the device is a ${kind}`, `core.device.isKind("${kind}")`]] }]
  })
}
events.addRule(LiveValue.specialize({ of: "device", reads: "location", datatype: "", word: "current location" }), {
  syntax: "the current location",
  tests: [{ compileAs: "expression", tests: [["the current location", "core.device.location"]] }]
})
events.addRule(
  LiveValue.specialize({ of: "device", reads: "batteryLevel", datatype: "number", word: "battery level" }),
  {
    syntax: "the battery level",
    tests: [{ compileAs: "expression", tests: [["the battery level", "core.device.batteryLevel"]] }]
  }
)
events.addRule(LiveValue.specialize({ of: "device", reads: "networkSlow" }), {
  syntax: "the network {operator:is_or_is_not} slow",
  tests: [{ compileAs: "expression", tests: [["the network is slow", "core.device.networkSlow"]] }]
})
// the current location's parts (Q42):  the property form's words, the program's own `current location` winning
for (const part of ["latitude", "longitude", "accuracy"]) {
  events.addRule(
    LiveValue.specialize({ of: "device", reads: part, datatype: "number", yieldsTo: "current location" }),
    {
      syntax: `the ${part} of the current location`,
      tests: [{ compileAs: "expression", tests: [[`the ${part} of the current location`, `core.device.${part}`]] }]
    }
  )
}
events.addRule(LiveValue.specialize({ of: "device", reads: "batteryCharging", yieldsTo: "battery" }), {
  syntax: "the battery {operator:is_or_is_not} charging",
  tests: [
    {
      compileAs: "expression",
      tests: [
        ["the battery is charging", "core.device.batteryCharging"],
        ["the battery isn't charging", "!core.device.batteryCharging"]
      ]
    }
  ]
})

// the microphone (Q42):  how loud it is now, 0 to 100
events.addRule(
  LiveValue.specialize({ of: "microphone", reads: "level", datatype: "number", word: "microphone level" }),
  {
    syntax: "the microphone level",
    tests: [{ compileAs: "expression", tests: [["the microphone level", "core.microphone.level"]] }]
  }
)

// what happens:  the tab hidden, a thing's drawing coming on screen, the person away
events.addRule(LiveEvent.specialize({ event: "browser-tab-hidden" }), {
  syntax: "when the browser tab is hidden (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["when the browser tab is hidden", "\tprint 1"],
          js: ['on("browser-tab-hidden", () => core.console.log(1))']
        }
      ]
    }
  ]
})
events.addRule(LiveEvent.specialize({ event: "browser-tab-shown" }), {
  syntax: "when the browser tab is shown (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["when the browser tab is shown", "\tprint 1"],
          js: ['on("browser-tab-shown", () => core.console.log(1))']
        }
      ]
    }
  ]
})
events.addRule(LiveEvent.specialize({ event: "comes-on-screen" }), {
  syntax: "when it comes on screen (:|,)? {statement_body}?"
})
events.addRule(LiveEvent.specialize({ event: "goes-off-screen" }), {
  syntax: "when it goes off screen (:|,)? {statement_body}?"
})
events.addRule(WhenIdle, {
  syntax: "when the app is idle for {interval:measure_literal} (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["when the app is idle for 5 minutes", "\tprint 1"],
          js: ["core.whenIdle(300, () => core.console.log(1))"]
        }
      ]
    }
  ]
})

// the Spell editor's events, for a tour or an app (epic `language` P71):  the command's words as "-ing"
events.addRule(WhenEditor.specialize({ event: "entering", about: "mode" }), {
  syntax: "(when|after) entering {mode:editor_mode} (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["when entering edit mode", "\tprint 1"],
          js: 'core.whenEditor("entering", () => core.console.log(1), "edit")'
        }
      ]
    }
  ]
})
events.addRule(WhenEditor.specialize({ event: "exiting", about: "mode" }), {
  syntax: "(when|after) exiting {mode:editor_mode} (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["after exiting the design tab", "\tprint 1"],
          js: 'core.whenEditor("exiting", () => core.console.log(1), "design")'
        }
      ]
    }
  ]
})
events.addRule(WhenEditor.specialize({ event: "inspectingStarts" }), {
  syntax: "(when|after) inspecting starts (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["when inspecting starts", "\tprint 1"],
          js: 'core.whenEditor("inspectingStarts", () => core.console.log(1))'
        }
      ]
    }
  ]
})
events.addRule(WhenEditor.specialize({ event: "inspectingStops" }), {
  syntax: "(when|after) inspecting stops (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["when inspecting stops", "\tprint 1"],
          js: 'core.whenEditor("inspectingStops", () => core.console.log(1))'
        }
      ]
    }
  ]
})
events.addRule(WhenEditor.specialize({ event: "inspecting", about: "thing" }), {
  syntax: "(when|after) inspecting {thing:expression} (:|,)? {statement_body}?"
})
events.addRule(WhenEditor.specialize({ event: "showing", about: "panel" }), {
  syntax: "(when|after) showing the? {panel:editor_panel} (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["when showing the editor inspector", "\tprint 1"],
          js: 'core.whenEditor("showing", () => core.console.log(1), "inspector")'
        }
      ]
    }
  ]
})
events.addRule(WhenEditor.specialize({ event: "hiding", about: "panel" }), {
  syntax: "(when|after) hiding the? {panel:editor_panel} (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["after hiding the editor keyboard shortcuts", "\tprint 1"],
          js: 'core.whenEditor("hiding", () => core.console.log(1), "keyboardShortcuts")'
        }
      ]
    }
  ]
})
events.addRule(WhenEditor.specialize({ event: "opening", about: "file" }), {
  syntax: "(when|after) opening {file:text} (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ['when opening "Card.spell"', "\tprint 1"],
          js: 'core.whenEditor("opening", () => core.console.log(1), "Card.spell")'
        }
      ]
    }
  ]
})
events.addRule(WhenEditor.specialize({ event: "compiling" }), {
  syntax: "(when|after) compiling the app (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["after compiling the app", "\tprint 1"],
          js: 'core.whenEditor("compiling", () => core.console.log(1))'
        }
      ]
    }
  ]
})
events.addRule(WhenEditor.specialize({ event: "restarting" }), {
  syntax: "(when|after) restarting the app (:|,)? {statement_body}?"
})
events.addRule(WhenEditor.specialize({ event: "pausing" }), {
  syntax: "(when|after) pausing at a breakpoint (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["when pausing at a breakpoint", "\tprint 1"],
          js: 'core.whenEditor("pausing", () => core.console.log(1))'
        }
      ]
    }
  ]
})

// what the browser does for the program
events.addRule(BrowserAction.specialize({ of: "screen", method: "goFullScreen" }), {
  syntax: "go full screen",
  tests: [{ compileAs: "statement", tests: [["go full screen", "core.screen.goFullScreen()"]] }]
})
events.addRule(BrowserAction.specialize({ of: "screen", method: "exitFullScreen" }), {
  syntax: "exit full screen",
  tests: [{ compileAs: "statement", tests: [["exit full screen", "core.screen.exitFullScreen()"]] }]
})
events.addRule(BrowserAction.specialize({ method: "copyToClipboard" }), {
  syntax: "copy {value:expression} to the clipboard",
  tests: [{ compileAs: "statement", tests: [['copy "hi" to the clipboard', 'core.copyToClipboard("hi")']] }]
})
events.addRule(BrowserAction.specialize({ method: "saveAsFile" }), {
  syntax: "save {value:expression} as a file named {title:expression}",
  tests: [
    {
      compileAs: "statement",
      tests: [['save "a,b" as a file named "parts.csv"', 'core.saveAsFile("a,b", "parts.csv")']]
    }
  ]
})
events.addRule(BrowserAction.specialize({ method: "share" }), {
  syntax: "share {value:expression} titled {title:expression}",
  tests: [
    {
      compileAs: "statement",
      tests: [['share "https://spell.app" titled "Spell"', 'core.share("https://spell.app", "Spell")']]
    }
  ]
})
events.addRule(BrowserAction.specialize({ method: "share" }), {
  syntax: "share {value:expression}",
  tests: [{ compileAs: "statement", tests: [['share "https://spell.app"', 'core.share("https://spell.app")']] }]
})
events.addRule(BrowserAction.specialize({ method: "sendSystemNotification" }), {
  syntax: "send a system notification {value:expression}",
  tests: [
    {
      compileAs: "statement",
      tests: [['send a system notification "Timer done"', 'core.sendSystemNotification("Timer done")']]
    }
  ]
})

// the camera and the microphone (Q42):  which to use, the camera's picture in a window, recording
for (const facing of ["front", "back"]) {
  events.addRule(
    BrowserAction.specialize({ of: "camera", method: "use", arg: facing, priority: Priority.overridable }),
    {
      syntax: `use the ${facing} camera`,
      tests: [{ compileAs: "statement", tests: [[`use the ${facing} camera`, `core.camera.use("${facing}")`]] }]
    }
  )
}
events.addRule(BrowserAction.specialize({ of: "camera", method: "useNamed", priority: Priority.overridable }), {
  syntax: "use the camera {value:expression}",
  tests: [{ compileAs: "statement", tests: [['use the camera "FaceTime HD"', 'core.camera.useNamed("FaceTime HD")']] }]
})
events.addRule(BrowserAction.specialize({ of: "camera", method: "show" }), {
  syntax: "show the camera",
  tests: [{ compileAs: "statement", tests: [["show the camera", "core.camera.show()"]] }]
})
events.addRule(
  BrowserAction.specialize({
    of: "microphone",
    method: "useNamed",
    priority: Priority.specific,
    yieldsTo: "microphone"
  }),
  {
    syntax: "set the microphone to {value:expression}",
    tests: [
      { compileAs: "statement", tests: [['set the microphone to "AirPods"', 'core.microphone.useNamed("AirPods")']] }
    ]
  }
)
events.addRule(RecordFromMicrophone, {
  syntax: "record from the microphone for {interval:measure_literal}",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["to record a clip", "\trecord from the microphone for 5 seconds", "\tplay it"],
          js: [
            "export function recordAClip() {",
            '  return core.asAction({ undoneAs: "Record a Clip" }, function* () {',
            "    const it = yield core.recordFromMicrophone(5)",
            "    core.play(it)",
            "  })",
            "}"
          ],
          ts: [
            "export function recordAClip() {",
            '  return core.asAction({ undoneAs: "Record a Clip" }, function* () {',
            "    const it = (yield* core.waitFor(core.recordFromMicrophone(5)))",
            "    core.play(it)",
            "  })",
            "}"
          ]
        }
      ]
    }
  ]
})
events.addRule(BrowserAction.specialize({ of: "microphone", method: "stopRecording" }), {
  syntax: "stop recording",
  tests: [{ compileAs: "statement", tests: [["stop recording", "core.microphone.stopRecording()"]] }]
})

events.addRule(On, {
  roles: { band: "action" },
  syntax: "on event? {eventName:keyword} {props:with_props_arg}? (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.types?.add("card")
      },
      tests: [
        //
        { title: "No statements", input: `on card-click`, js: 'on("card-click")' },
        {
          title: "Inline statement",
          input: `on event card-click: print 1`,
          js: 'on("card-click", () => core.console.log(1))'
        },
        {
          title: "Nested block",
          input: [`on event card-click with a card:`, `\tprint the name of the card`],
          js: ['on("card-click", (event) => {', "  const { card } = event", "  core.console.log(card.name)", "})"],
          ts: 'on<{ card: Card }>("card-click", ({ card }) => core.console.log(card.name))'
        },
        {
          title: "Show error if nested block and inline statement",
          input: [`on event card-click with a card: print 1`, `\tprint the name of the card`],
          js: [
            'on("card-click", (event) => {',
            "  const { card } = event",
            "  core.console.log(card.name)",
            "})",
            "/* PARSE ERROR: Got both inline statement and nested block */"
          ],
          ts: [
            'on<{ card: Card }>("card-click", ({ card }) => core.console.log(card.name))',
            "/* PARSE ERROR: Got both inline statement and nested block */"
          ]
        }
      ]
    }
  ]
})

// `on card click with a card`:  an event's name of several words, the same event as `card-click` -- see `event_words`
events.addRule(On, {
  syntax: "on event? {eventName:event_words} {props:with_props_arg}? (:|,)? {statement_body}?",
  tests: [
    { compileAs: "block", tests: [["on card click", 'on("card-click")']] },
    {
      title: "in a template's outline:  each of its things' handler, `it` the thing (epic `elemental-spell` P5)",
      compileAs: "block",
      tests: [
        {
          input: [
            "a card is a thing where:",
            "\t- it has a rank as a number",
            "\t- on mouse down:",
            "\t\tprint its rank",
            "\t- on card click with a card:",
            "\t\tprint the rank of the card"
          ],
          js: [
            "export class Card extends Thing {",
            "  // - it has a rank as a number",
            '  static { this.declareProp("rank", { type: "number" }) }',
            '  get rank() { return this.getProp("rank") }',
            '  set rank(value) { this.setProp("rank", value) }',
            "",
            "  onMouseDown(event) {",
            "    core.console.log(this.rank)",
            "  }",
            "",
            "  onCardClick(event) {",
            "    const { card } = event",
            "    core.console.log(card.rank)",
            "  }",
            "}"
          ],
          ts: [
            "export class Card extends Thing {",
            "  // - it has a rank as a number",
            '  @prop({ type: "number" })',
            "  accessor rank!: number",
            "",
            "  onMouseDown(event: MouseDownEvent) {",
            "    core.console.log(this.rank)",
            "  }",
            "",
            "  onCardClick(event: { card?: Card }) {",
            "    const { card } = event",
            "    core.console.log(card.rank)",
            "  }",
            "}"
          ]
        }
      ]
    },
    {
      title: "a finger held still on a view, `on long press` (epic `language` T154)",
      compileAs: "block",
      tests: [
        {
          input: ["a card is a view where:", "\t- on long press", "\t\tprint 1"],
          js: [
            "export class Card extends View {",
            '  static elementTag = core.defineElement(this, "test_events")',
            "",
            "  onLongPress(event) {",
            "    core.console.log(1)",
            "  }",
            "}"
          ],
          ts: [
            "export class Card extends View {",
            '  static elementTag = core.defineElement(this, "test_events")',
            "",
            "  onLongPress(event: LongPressEvent) {",
            "    core.console.log(1)",
            "  }",
            "}",
            "",
            "/**",
            " * `<test-events-card>`:  a card, drawn in its own element, e.g. by `draw the card`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its card's properties;  its methods call its card's.",
            " * - What every view's element does, e.g. drawing its card, is `SpellElement`'s.",
            " */",
            "export class CardElement extends SpellElement<Card> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-events-card", "card", [])',
            "",
            "  onLongPress(event: LongPressEvent) {",
            "    return this.currentThing?.onLongPress(event)",
            "  }",
            "}",
            "core.useElement(Card, CardElement)"
          ]
        },
        {
          title: "`on long-press`, the event's own name, hyphenated (epic `editor` T157):  the same handler",
          input: ["a card is a view where:", "\t- on long-press", "\t\tprint the long date"],
          js: [
            "export class Card extends View {",
            '  static elementTag = core.defineElement(this, "test_events")',
            "",
            "  onLongPress(event) {",
            "    core.console.log(core.longDate(core.now()))",
            "  }",
            "}"
          ],
          ts: [
            "export class Card extends View {",
            '  static elementTag = core.defineElement(this, "test_events")',
            "",
            "  onLongPress(event: LongPressEvent) {",
            "    core.console.log(core.longDate(core.now()))",
            "  }",
            "}",
            "",
            "/**",
            " * `<test-events-card>`:  a card, drawn in its own element, e.g. by `draw the card`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its card's properties;  its methods call its card's.",
            " * - What every view's element does, e.g. drawing its card, is `SpellElement`'s.",
            " */",
            "export class CardElement extends SpellElement<Card> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-events-card", "card", [])',
            "",
            "  onLongPress(event: LongPressEvent) {",
            "    return this.currentThing?.onLongPress(event)",
            "  }",
            "}",
            "core.useElement(Card, CardElement)"
          ]
        }
      ]
    }
  ]
})

// A passive `when`, about the thing itself (epic `debut` P27, Q47):  `when clicked` is `on click` -- see `On`
events.addRule(
  Wording.specialize({
    ruleName: "passive_event",
    meanings: ["click", "double_click", "right_click", "drag", "drag_cancelled"]
  }),
  {
    syntax:
      "((click:clicked)|(double_click:double clicked)|(right_click:right clicked)|(drag:dragged)|(drag_cancelled:drag is cancelled|the drag is cancelled|drag cancelled))"
  }
)
events.addRule(On, {
  syntax: "when {passive:passive_event} (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: [
            "a card is a view where:",
            "\t- when double clicked print 1",
            "\t- when the drag is cancelled print 2"
          ],
          js: [
            "export class Card extends View {",
            '  static elementTag = core.defineElement(this, "test_events")',
            "",
            "  onDoubleClick(event) {",
            "    return core.console.log(1)",
            "  }",
            "",
            "  onDragCancelled(event) {",
            "    return core.console.log(2)",
            "  }",
            "}"
          ],
          ts: [
            "export class Card extends View {",
            '  static elementTag = core.defineElement(this, "test_events")',
            "",
            "  onDoubleClick(event: DoubleClickEvent) {",
            "    return core.console.log(1)",
            "  }",
            "",
            "  onDragCancelled(event: DragCancelledEvent) {",
            "    return core.console.log(2)",
            "  }",
            "}",
            "",
            "/**",
            " * `<test-events-card>`:  a card, drawn in its own element, e.g. by `draw the card`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its card's properties;  its methods call its card's.",
            " * - What every view's element does, e.g. drawing its card, is `SpellElement`'s.",
            " */",
            "export class CardElement extends SpellElement<Card> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-events-card", "card", [])',
            "",
            "  onDoubleClick(event: DoubleClickEvent) {",
            "    return this.currentThing?.onDoubleClick(event)",
            "  }",
            "",
            "  onDragCancelled(event: DragCancelledEvent) {",
            "    return this.currentThing?.onDragCancelled(event)",
            "  }",
            "}",
            "core.useElement(Card, CardElement)"
          ]
        }
      ]
    }
  ]
})

// a property's change (epic `debut` P30, Q47):  `- when its score changes:` is `- on score change:`, the event
// `score-change` -- before `when {eventName:event_words}`, which would read `score-changes`
events.addRule(ChangedProperty)
events.addRule(ON_CHANGE, {
  syntax:
    "(when|on) (its|the)? {changed:changed_property} (changes|change|changed|has changed|is changed) (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: [
            "a game is a thing where:",
            '\t- its "high score" is a number',
            '\t- its "hint" is text',
            "\t- when its high score changes:",
            '\t\tset its hint to "Best yet!"',
            "\t- on hint change print its hint"
          ],
          js: [
            "export class Game extends Thing {",
            '  // - its "high score" is a number',
            '  static { this.declareProp("highScore", { type: "number" }) }',
            '  get highScore() { return this.getProp("highScore") }',
            '  set highScore(value) { this.setProp("highScore", value) }',
            "",
            '  // - its "hint" is text',
            '  static { this.declareProp("hint", { type: "text" }) }',
            '  get hint() { return this.getProp("hint") }',
            '  set hint(value) { this.setProp("hint", value) }',
            "",
            "  onHighScoreChange(event) {",
            '    this.hint = "Best yet!"',
            "  }",
            "",
            "  onHintChange(event) {",
            "    return core.console.log(this.hint)",
            "  }",
            "}"
          ],
          ts: [
            "export class Game extends Thing {",
            '  // - its "high score" is a number',
            '  @prop({ type: "number" })',
            "  accessor highScore!: number",
            "",
            '  // - its "hint" is text',
            '  @prop({ type: "text" })',
            "  accessor hint!: string",
            "",
            "  onHighScoreChange(event: HighScoreChangeEvent) {",
            '    this.hint = "Best yet!"',
            "  }",
            "",
            "  onHintChange(event: HintChangeEvent) {",
            "    return core.console.log(this.hint)",
            "  }",
            "}"
          ]
        }
      ]
    }
  ]
})

// a saved thing changing (epic `data` P13):  above an event of the same words, which nobody would send
events.addRule(WhenThingChanges, {
  syntax: "when (a|an) {type:known_type} changes (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.types?.add("recipe")
      },
      tests: [
        {
          input: ["when a recipe changes:", "\tprint the title of the recipe"],
          js: [
            'on("a-recipe-change", (event) => {',
            "  const { recipe } = event",
            "  core.console.log(recipe.title)",
            "})"
          ],
          ts: 'on<{ recipe: Recipe }>("a-recipe-change", ({ recipe }) => core.console.log(recipe.title))'
        }
      ]
    }
  ]
})
events.addRule(WhenSomeoneElseChanges, { syntax: "when someone else changes it (:|,)? {statement_body}?" })

// a sound or video ending, starting or pausing (epic `language` P65):  above an event of the same words
events.addRule(Wording.specialize({ ruleName: "media_event", meanings: MEDIA_EVENTS }), {
  syntax: "((ends:ends|finishes|is done)|(starts:starts playing|starts)|(pauses:pauses|is paused))"
})
events.addRule(WhenMedia, {
  syntax: "when {media:media_named} {happened:media_event} (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: [`when the "intro" video ends`, "\tprint 1"],
          js: ['on("intro-video-ends", () => core.console.log(1))']
        },
        [`when sound "Card Slide" starts playing`, 'on("card-slide-sound-starts")']
      ]
    }
  ]
})

// a view's `<ui-uploader>` (epic `language` P67, r32;  OK'd in epic `from-console` Q14):  before it posts, while, and
// after each file;  `cancel uploading` is `cancel_event`'s.  Above an event of the same words (`Priority.specific`)
events.addRule(WhenUploading, {
  syntax: "when uploading (:|,)? {statement_body}?",
  tests: [{ compileAs: "block", tests: [["when uploading", 'on("uploading")']] }]
})
events.addRule(Wording.specialize({ ruleName: "upload_moment", meanings: UPLOAD_MOMENTS }), {
  syntax: "((uploaded:is uploaded)|(fails_to_upload:fails to upload|is not uploaded))"
})
events.addRule(FileUploadHandler, {
  roles: { band: "action", moment: "declaration" },
  syntax: "when (a|an|the)? file {moment:upload_moment} (:|,)? {statement_body}?"
})
events.addRule(WhileHandler.specialize({ handler: "while_uploading" }), {
  syntax: "while uploading (:|,)? {statement_body}?"
})

// `when flipped:`, the same as `on flipped:` (Q42:  `on` or `when`, either, for an event);
// `when creating a deck` (and `when created`) stays the creation hook, which wins on the same words (`priority`)
events.addRule(On, { syntax: "when {eventName:keyword} {props:with_props_arg}? (:|,)? {statement_body}?" })
events.addRule(On, { syntax: "when {eventName:event_words} {props:with_props_arg}? (:|,)? {statement_body}?" })

// `- while the mouse is down:`:  steps that hold while it's pressed on the thing, put back after (Q51, Q52 A)
events.addRule(WhileHandler.specialize({ handler: "while_mouse_down" }), {
  syntax: "while the mouse is down (on it)? (:|,)? {statement_body}?"
})
events.addRule(WhileHandler.specialize({ handler: "while_mouse_over" }), {
  syntax: "while the mouse is over it (:|,)? {statement_body}?"
})

// an event a template's things send, and what comes with it (epic `elemental-spell` P5):
// `- it sends "flipped" with a side as a direction`, or `a card sends "flipped"` -- see `DeclareEvent`
events.addRule(DeclareEvent, {
  syntax: "{type:subject_it} sends {event:text} {props:with_props_arg}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["a card is a thing where:", '\t- it sends "flipped" with side as text and a card'],
          js: [
            "export class Card extends Thing {}",
            '// - it sends "flipped" with side as text and a card',
            'core.describeEvent(Card, "flipped", { params: { side: "text", card: "Card" } })'
          ]
        },
        {
          input: ["a card is a thing where:", '\t- it sends "card flipped"'],
          js: [
            "export class Card extends Thing {}",
            '// - it sends "card flipped"',
            'core.describeEvent(Card, "card-flipped", {})'
          ]
        }
      ]
    }
  ]
})
events.addRule(DeclareEvent, { syntax: "{type:subject_implied} sends {event:text} {props:with_props_arg}?" })
events.addRule(DeclareEvent, {
  syntax: "(a|an) {type} sends {event:text} {props:with_props_arg}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["a card is a thing", 'a card sends "flipped" with side as text'],
          js: [
            "export class Card extends Thing {}",
            '// a card sends "flipped" with side as text',
            'core.describeEvent(Card, "flipped", { params: { side: "text" } })'
          ]
        }
      ]
    }
  ]
})
