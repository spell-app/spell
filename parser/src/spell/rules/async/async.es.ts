/**
 * The `async` rules in Spanish (epic `spanish`):
 * each rule's syntax and its tests, registered on Spanish's own `async` parser.
 * - The rule CLASSES are their own files, beside this one, shared with every language.
 * - Registered in the same order as `async.en.ts`:  a tie between two rules goes to the first.
 * - Its tests compile to the same javascript as English's:  the same program, said in Spanish.
 */
import { SpellParser } from "spell/parser/spell/SpellParser"
import { Negatable } from "spell/parser/spell/rules/expressions"

import { AtTheSameTime } from "./AtTheSameTime"
import { Await } from "./Await"
import { CheckProcess } from "./CheckProcess"
import { EveryTimer } from "./EveryTimer"
import { Meanwhile } from "./Meanwhile"
import { Pause } from "./Pause"
import { StartProcess } from "./StartProcess"
import { StopProcess } from "./StopProcess"
import { WithoutWaiting } from "./WithoutWaiting"

/** Spanish's `async` rules. */
export const asyncEs = new SpellParser({ module: "async" })

asyncEs.addRule(Await, {
  syntax: "esperar a? (:|,)? {expression}?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        ["esperar", "await undefined"],
        ["esperar 1", "await 1"],
        ["esperar a 1", "await 1"],
        ["poner el result a esperar 1", "export const result = await 1"],
        ["esperar 2 es 1", "await (2 === 1)"],
        ["si esperar 2 es 1 entonces imprimir 1", "if (await 2 === 1) core.console.log(1)"]
      ]
    },
    {
      compileAs: "block",
      tests: [
        {
          input: ["para do something", "\tesperar 1"],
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
          input: ["para do something", "\tsi (1) esperar 1"],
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

asyncEs.addRule(Pause, {
  syntax: "pausar (por|durante)? {duration:expression} {unit:unit_words}?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`pausar 2 segundos`, 'await core.pauseFor(2, "seconds")'],
        [`pausar por 1 segundo`, 'await core.pauseFor(1, "seconds")'],
        [`pausar 500 mseg`, 'await core.pauseFor(500, "msec")'],
        [`pausar durante 500 milisegundos`, 'await core.pauseFor(500, "msec")'],
        [`pausar 10 tics`, 'await core.pauseFor(10, "ticks")'],
        [`pausar 1 minuto 30 segundos`, 'await core.pauseFor(90, "seconds")'],
        [`pausar (10 + 10) seg`, 'await core.pauseFor(10 + 10, "seconds")']
      ]
    }
  ]
})

// steps a thing runs every so often while the program runs, in its type's outline (epic `language` T159)
// cada cuánto, luego (si quiere) cuándo para, luego un nombre:  `cada 2 segundos mientras ..., llamado "sondeo"`
asyncEs.addRule(EveryTimer, {
  syntax:
    "cada {interval:measure_literal} (hasta {until:expression}|{times:number} veces)? (mientras {goesOn:expression})?" +
    " (,? (llamado|llamada) {called:text})? (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ['cada 2 segundos, llamado "sondeo"', "\timprimir 1"],
          js: ['core.every(2, () => core.console.log(1), { name: "sondeo" })']
        },
        {
          input: ["cada 2 segundos mientras 1 < 2", "\timprimir 1"],
          js: "core.every(2, () => core.console.log(1), { while: () => 1 < 2 })"
        }
      ]
    }
  ]
})
asyncEs.addRule(EveryTimer, {
  syntax:
    "cada {unit:unit_words} (hasta {until:expression}|{times:number} veces)? (mientras {goesOn:expression})?" +
    " (,? (llamado|llamada) {called:text})? (:|,)? {statement_body}?"
})

asyncEs.addRule(AtTheSameTime, {
  syntax: "al mismo tiempo (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["para do something", "\tal mismo tiempo:", "\t\timprimir 1", "\t\timprimir 2"],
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

asyncEs.addRule(Meanwhile, {
  syntax: "mientras tanto (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["para do something", "\tmientras tanto imprimir 1"],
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

// `exclusivo`, and its negated forms, for `start_process`:  `iniciar animación no exclusiva dealing`
asyncEs.addRule(WithoutWaiting, { syntax: "{call:statement} sin esperar" })

asyncEs.addRule(Negatable.specialize({ ruleName: "exclusive_or_not" }), {
  syntax: "(exclusivo|exclusiva|(negated:no exclusivo|no exclusiva|no-exclusivo|no-exclusiva))"
})

asyncEs.addRule(StartProcess, {
  syntax: "iniciar (el|la)? (animación|animacion|proceso) {operator:exclusive_or_not}? {name:constant}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`iniciar proceso dealing`, 'core.startProcess("dealing")'],
        [`iniciar animación dealing`, 'core.startProcess("dealing")'],
        [`iniciar la animacion dealing`, 'core.startProcess("dealing")'],
        [`iniciar animación no exclusiva dealing`, 'core.startProcess("dealing")'],
        [`iniciar proceso no-exclusivo dealing`, 'core.startProcess("dealing")'],
        [
          `iniciar proceso exclusivo dealing`,
          ['if (core.processIsRunning("dealing")) return', 'core.startProcess("dealing", "EXCLUSIVE")']
        ]
      ]
    }
  ]
})

asyncEs.addRule(StopProcess, {
  syntax: "(detener|parar|terminar|finalizar|cancelar) (el|la)? (animación|animacion|proceso) {name:constant}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`detener animación dealing`, 'core.stopProcess("dealing")'],
        [`detener el proceso dealing`, 'core.stopProcess("dealing")'],
        [`parar proceso dealing`, 'core.stopProcess("dealing")'],
        [`terminar proceso dealing`, 'core.stopProcess("dealing")'],
        [`finalizar proceso dealing`, 'core.stopProcess("dealing")'],
        [`cancelar proceso dealing`, 'core.stopProcess("dealing")']
      ]
    }
  ]
})

asyncEs.addRule(CheckProcess, {
  syntax:
    "(el|la)? (animación|animacion|proceso) {name:constant} {operator:is_or_is_not} (corriendo|activo|activa|en marcha)",
  tests: [
    {
      compileAs: "expression",
      tests: [
        [`animación dealing está corriendo`, 'core.processIsRunning("dealing")'],
        [`la animación dealing no está corriendo`, '!core.processIsRunning("dealing")'],
        [`proceso dealing no esta activo`, '!core.processIsRunning("dealing")'],
        [`el proceso dealing está en marcha`, 'core.processIsRunning("dealing")']
      ]
    }
  ]
})
