/**
 * The `async` rules in English:  each rule's syntax and its tests, registered on the `async` module's parser.
 * - The rule CLASSES are their own files, beside this one:  what a rule does, whatever the language.
 * - Registered in TIE-BREAK order, the order `index.ts` once listed them:  a tie between two rules goes to the first.
 * - Another language registers the same classes with its own syntax, in `async.<lang>.ts` (epic `spanish`).
 */
import { Negatable } from "spell/parser/spell/rules/expressions"

import { _async } from "./async.parser"
import { AtTheSameTime } from "./AtTheSameTime"
import { Await } from "./Await"
import { CheckProcess } from "./CheckProcess"
import { EveryTimer } from "./EveryTimer"
import { Meanwhile } from "./Meanwhile"
import { Pause } from "./Pause"
import { StartProcess } from "./StartProcess"
import { StopProcess } from "./StopProcess"
import { WithoutWaiting } from "./WithoutWaiting"

_async.addRule(Await, {
  syntax: "(await|wait for) (:|,)? {expression}?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        ["await", "await undefined"],
        ["wait for 1", "await 1"],
        ["set the result to wait for 1", "export const result = await 1"],
        ["wait for 2 is 1", "await (2 === 1)"],
        ["if wait for 2 is 1 then print 1", "if (await 2 === 1) core.console.log(1)"]
      ]
    },
    {
      compileAs: "block",
      tests: [
        {
          input: ["to do something", "\twait for 1"],
          js: [
            "export function doSomething() {",
            '  return core.asAction({ undoneAs: "Do Something" }, function* () {',
            "    yield 1",
            "  })",
            "}"
          ],
          ts: [
            "export function doSomething() {",
            '  return core.asAction({ undoneAs: "Do Something" }, function* () {',
            "    yield* core.waitFor(1)",
            "  })",
            "}"
          ]
        },
        {
          input: ["to do something", "\tif (1) wait for 1"],
          js: [
            "export function doSomething() {",
            '  return core.asAction({ undoneAs: "Do Something" }, function* () {',
            "    if (1) yield 1",
            "  })",
            "}"
          ],
          ts: [
            "export function doSomething() {",
            '  return core.asAction({ undoneAs: "Do Something" }, function* () {',
            "    if (1) yield* core.waitFor(1)",
            "  })",
            "}"
          ]
        }
      ]
    }
  ]
})

_async.addRule(Pause, {
  syntax: "pause for {duration:expression} {unit:unit_words}?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`pause for 2 seconds`, 'await core.pauseFor(2, "seconds")'],
        [`pause for 1 second`, 'await core.pauseFor(1, "seconds")'],
        [`pause for 500 msec`, 'await core.pauseFor(500, "msec")'],
        [`pause for 300 ms`, 'await core.pauseFor(300, "msec")'],
        [`pause for 10 ticks`, 'await core.pauseFor(10, "ticks")'],
        [`pause for 1 minute 30 seconds`, 'await core.pauseFor(90, "seconds")'],
        [`pause for 2 hours`, 'await core.pauseFor(2, "hours")'],
        [`pause for (10 + 10) sec`, 'await core.pauseFor(10 + 10, "seconds")']
      ]
    }
  ]
})

// steps a thing runs every so often while the program runs, in its type's outline (epic `language` T159)
// how often, then (if it likes) when it stops, then a name:  `every 2 seconds while the game is running, called "polling"`
_async.addRule(EveryTimer, {
  syntax:
    "every {interval:measure_literal} (until {until:expression}|{times:number} times)? (while {goesOn:expression})?" +
    " (,? called {called:text})? (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["every 2 seconds", "\tprint 1"],
          js: ["core.every(2, () => core.console.log(1))"]
        },
        {
          input: ['every 2 seconds, called "polling"', "\tprint 1"],
          js: ['core.every(2, () => core.console.log(1), { name: "polling" })']
        },
        {
          input: ["every 2 seconds while 1 < 2", "\tprint 1"],
          js: "core.every(2, () => core.console.log(1), { while: () => 1 < 2 })"
        }
      ]
    }
  ]
})
_async.addRule(EveryTimer, {
  syntax:
    "every {unit:unit_words} (until {until:expression}|{times:number} times)? (while {goesOn:expression})?" +
    " (,? called {called:text})? (:|,)? {statement_body}?"
})

_async.addRule(AtTheSameTime, {
  syntax: "at the same time (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["to do something", "\tat the same time:", "\t\tprint 1", "\t\tprint 2"],
          js: [
            "export function doSomething() {",
            '  return core.asAction({ undoneAs: "Do Something" }, () => {',
            "    core.together(() => core.console.log(1), () => core.console.log(2))",
            "  })",
            "}"
          ]
        }
      ]
    }
  ]
})

_async.addRule(Meanwhile, {
  syntax: "meanwhile (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["to do something", "\tmeanwhile print 1"],
          js: [
            "export function doSomething() {",
            '  return core.asAction({ undoneAs: "Do Something" }, () => {',
            "    core.meanwhile(() => core.console.log(1))",
            "  })",
            "}"
          ]
        }
      ]
    }
  ]
})

_async.addRule(WithoutWaiting, { syntax: "{call:statement} without waiting" })

// `exclusive`, and its negated forms, for `start_process`:  `start non-exclusive animation dealing`
_async.addRule(Negatable.specialize({ ruleName: "exclusive_or_not" }), {
  syntax: "(exclusive|(negated:non-exclusive|nonexclusive))"
})

_async.addRule(StartProcess, {
  syntax: "start {operator:exclusive_or_not}? (animation|process) {name:constant}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`start process dealing`, 'core.startProcess("dealing")'],
        [`start animation dealing`, 'core.startProcess("dealing")'],
        [`start non-exclusive animation dealing`, 'core.startProcess("dealing")'],
        [`start nonexclusive process dealing`, 'core.startProcess("dealing")'],
        [
          `start exclusive process dealing`,
          ['if (core.processIsRunning("dealing")) return', 'core.startProcess("dealing", "EXCLUSIVE")']
        ]
      ]
    }
  ]
})

_async.addRule(StopProcess, {
  syntax: "(stop|end|finish|cancel) (animation|process) {name:constant}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`stop animation dealing`, 'core.stopProcess("dealing")'],
        [`stop process dealing`, 'core.stopProcess("dealing")'],
        [`end process dealing`, 'core.stopProcess("dealing")'],
        [`finish process dealing`, 'core.stopProcess("dealing")'],
        [`cancel process dealing`, 'core.stopProcess("dealing")']
      ]
    }
  ]
})

_async.addRule(CheckProcess, {
  syntax: "(animation|process) {name:constant} {operator:is_or_is_not} (running|active)",
  tests: [
    {
      compileAs: "expression",
      tests: [
        [`animation dealing is running`, 'core.processIsRunning("dealing")'],
        [`animation dealing isn't running`, '!core.processIsRunning("dealing")'],
        [`process dealing is not active`, '!core.processIsRunning("dealing")']
      ]
    }
  ]
})
