import { Steps, type PrefPlace, type PrefPlaceName } from "spell/util"
import { DEPLOYMENT_ROUTE } from "spell/places/places.types"
import { Tracker } from "spell/util/reactive"

import { core } from "./core"
import { ActionQueue } from "./ActionQueue"
import { Eventful, SpellEvent, handlerOf, type EventCallback } from "./SpellEvent"
import { defineCoreModule } from "./core.types"
import { RememberedValues } from "./remembered"
import { UndoHistory } from "./undoing"

/**
 * Class backing `core.RUNTIME`:  a live per-project state bag (see `SpellRuntimeState`),
 * and eventful too:  a program's events are ITS runtime's, so they end with it.
 * - Reach them through `on()` / `trigger()` (below), which find the CURRENT runtime.
 * - Programs compiled before those still call `core.RUNTIME.on(...)` / `.trigger(...)` -- the same lists.
 */
export class SpellRuntime extends Eventful() {
  /** What this run remembers for the next (`remembered.ts`):  `undefined` until `core.remember()`. */
  remembered?: RememberedValues
  /** This run's undo history (`undoing.ts`):  what its undoable actions changed, to undo and redo. */
  readonly history = new UndoHistory()
  /** This run's actions, one at a time (`ActionQueue`):  what a person starts. */
  readonly actions = new ActionQueue()
  /** The program's app, once one is made:  the last stop up an event's chain (`send()`, `sending.ts`). */
  app?: object
  /** The program's site, once one is made:  what `go to the film page` goes through (`sites.ts`). */
  site?: object
  /** The program's pages, in the order they were made (`Page`'s constructor):  each hears what `trigger()` sends. */
  readonly pages: object[] = []
  /**
   * Finds a place's key by its name (`it is authenticated with the secret "GITHUB_TOKEN"`), for a run on a server side:
   * a test, or a runner in node, hands in the environment's.
   * - A page never sets it:  nothing in a browser holds a key, so a place that needs one refuses there (`WebPlace`).
   */
  keyFrom?: (name: string) => string | undefined
  /**
   * The deployment of each place picked for this run, by the place's name (epic `data` P49, Q49, Q53):
   * a runner reads the project's file's `places` and `SPELL_DEPLOYMENT`, so the program's Spell names none.
   * - A place in it goes to that address, with that key, read only or not;  any other, as its line says.
   */
  deployments?: Readonly<Record<string, PlaceDeployment>>
  /**
   * The name of the deployment picked for this run (`dev`, `prod`, `offline`):  what `the deployment` reads
   * (`core.deployment()`).  A runner in node sets it, as it picks (`""`:  none);  a page asks its page server, once a
   * run per project, the first time something reads it (`deploymentsAsked`).
   */
  deployment?: string
  /** What a page's page server said of each project's deployment, by project, and what's still on its way. */
  readonly deploymentsAsked = new Map<string, { name: string; arrived: Tracker }>()
  /** What stops each of this run's timers, `every second` (`timers.ts`, epic `language` T159):  each takes itself out. */
  readonly timers = new Set<() => void>()
  /**
   * What this run keeps alive that the page's registries hold only weakly, by a key of their own (`heldByRun()`):
   * its classes by name, its view tags' classes by tag.
   * - So a program no longer run anywhere, and nothing else uses, can be freed (epic `solid-2-final` I24).
   * - A key held again (a live edit's new class of the same name) replaces the last:  an edit keeps no old class.
   */
  readonly held = new Map<string, object>()

  /** SIDE EFFECT:  every timer of this run stops:  the program has ended, or is starting again. */
  stopTimers(): void {
    for (const stop of [...this.timers]) stop()
    this.timers.clear()
  }
}

/** One deployment of a place, as the project's file lists it:  its address, its key's name, read only or not. */
export type PlaceDeployment = {
  /** Its address, a path prefix and all. */
  at: string
  /** The NAME of its key, when it isn't the place's own. */
  key?: string
  /** Where its token is made, when it isn't the place's own. */
  tokenFrom?: string
  /** It takes no writes. */
  readOnly?: boolean
  /**
   * The folder of its saved answers, under the project's folder unless it starts `/` or `~`:  what a read answers
   * with when its server can't be reached (`spell place verify --fixtures` saves them).
   * - Only a page server's reads, and verify's:  a page reads it through the page server.
   */
  fixtures?: string
  /**
   * It reads only from its saved answers, never its server:  `true` for every read, or the paths under its address
   * that do, `["/api/reports"]`, each with what's under it.
   */
  offline?: boolean | string[]
}

/**
 * Call `callback` each time the running program triggers `eventType` -- `on card-click with a card: ...`.
 * - `Payload`:  what the event brings, e.g. `on<{ card: Card }>("card-click", ({ card }) => card.play())`.
 *   Types only:  nothing checks it.
 * - `eventType` is case-insensitive.
 * - On the CURRENT `core.RUNTIME`, found as it's called:
 *   a new one is made each time a program starts, so a listener ends with its run.
 * - throws if no program is running (`resetRuntime()` not called yet).
 */
export function on<Payload extends object = object>(eventType: string, callback: EventCallback<Payload>): void {
  runtimeFor("on").on(eventType, callback)
}

/** Stop calling `callback` for `eventType` -- see `on()`.  Nothing running:  nothing to stop. */
export function off<Payload extends object = object>(eventType: string, callback: EventCallback<Payload>): void {
  core.RUNTIME?.off(eventType, callback)
}

/** Call `callback` the NEXT time the running program triggers `eventType`, then forget it -- see `on()`. */
export function once<Payload extends object = object>(eventType: string, callback: EventCallback<Payload>): void {
  runtimeFor("once").once(eventType, callback)
}

/**
 * Trigger `event` in the running program, for everyone to hear:
 * `trigger card-click with the card` => `trigger("card-click", { card: this })`.
 * - `props` are copied onto the event, so a listener reads `event.card`.
 * - Who hears it, in order:
 *   - the program's app and pages, each by its own handler, `on fizz` (`onFizz()`;  epic `language` T78):
 *     one of a kind, so a page can listen for itself, with no line at a file's top
 *   - the program's own listeners, `on fizz:` at a file's top, in the order they were added
 * - Returns what each returned, in that order.
 * - Nothing running:  nobody hears it, `[]`.  NEVER throws:  `core.console` triggers its lines before then.
 */
export function trigger(event: SpellEvent | string, props?: object): unknown[] {
  const runtime = core.RUNTIME
  if (!runtime) return []
  const spellEvent = typeof event === "string" ? new SpellEvent(event) : event
  if (props) Object.assign(spellEvent, props)
  return [...ownHandlersHear(runtime, spellEvent), ...runtime.trigger(spellEvent)]
}

/** `event` to each of `runtime`'s app and pages that handles it itself:  what each handler returned. */
function ownHandlersHear(runtime: SpellRuntime, event: SpellEvent): unknown[] {
  const results: unknown[] = []
  for (const thing of new Set([runtime.app, ...runtime.pages])) {
    const handler = thing && handlerOf(thing, event.type)
    if (!handler) continue
    try {
      results.push(handler.call(thing, event))
    } catch (error) {
      // one failing handler mustn't stop the others, as a listener's doesn't (`SpellEvent.trigger()`)
      console.warn(`trigger ${event.type}:  ${thing!.constructor?.name}'s handler failed`, error)
    }
  }
  return results
}

/** `core.RUNTIME`, for `on()` / `once()` -- throws, naming `method`, if no program is running. */
function runtimeFor(method: string): SpellRuntimeState {
  if (!core.RUNTIME) {
    throw new TypeError(`${method}():  no program is running;  call core.resetRuntime() first`)
  }
  return core.RUNTIME
}

/** `core.RUNTIME`: the `SpellRuntime` instance, used as a dynamic keyed state bag. */
export type SpellRuntimeState = SpellRuntime & { [key: string]: unknown }

/** Per-process running flags: `"!"` means "running exclusively", a number is a running count. */
export type ProcessFlags = Record<string, number | "!" | undefined>

export const runtimeMethods = defineCoreModule({
  /** Set to `true` to show debug messages for `core.RUNTIME` actions. */
  DEBUG_RUNTIME: false, // !isNode,
  /** Set to `true` to show debug messages for process start/stop actions. */
  DEBUG_PROCESSES: false, // !isNode,

  ////////////////
  // ## Events -- the running program's, on `RUNTIME`
  ////////////////

  /** `core.on(...)`:  compiled JavaScript's spelling of `on()` -- see `on()`. */
  on,
  /** `core.off(...)` -- see `off()`. */
  off,
  /** `core.once(...)` -- see `once()`. */
  once,
  /** `core.trigger(...)` -- see `trigger()`. */
  trigger,

  ////////////////
  // ## The deployment
  ////////////////

  /**
   * The name of the deployment this run picked for its places, as text:  what `the deployment` compiles to (ingest I47).
   * - `project`:  the address of the project whose file says it, which the compiler hands in;  none for a project
   *   with no address (a test's).
   * - In node (`spell run`, a test):  what the runner picked (`SpellRuntime.deployment`), `""` for none.
   * - In a page:  its page server's pick for `project` (`SPELL_DEPLOYMENT`, else production's), asked once a run, the
   *   first time something reads it:  `""` until it answers, then the name, and what read it reads again.
   *   A page server that can't say leaves it `""`.
   * - The same on every page of the run.
   */
  deployment(project?: string): string {
    const runtime = core.RUNTIME
    if (runtime?.deployment !== undefined) return runtime.deployment
    if (!runtime || !project || typeof document === "undefined" || typeof fetch !== "function") return ""
    let asked = runtime.deploymentsAsked.get(project)
    if (!asked) {
      const found = { name: "", arrived: new Tracker() }
      runtime.deploymentsAsked.set(project, (asked = found))
      const address = `${DEPLOYMENT_ROUTE}/${project.split("/").map(encodeURIComponent).join("/")}`
      void fetch(address, { headers: { accept: "application/json" } })
        .then((answer) => (answer.ok ? (answer.json() as Promise<{ deployment?: unknown }>) : undefined))
        .then((said) => {
          if (typeof said?.deployment !== "string" || !said.deployment) return
          found.name = said.deployment
          found.arrived.changed()
        })
        .catch(() => undefined)
    }
    asked.arrived.track()
    return asked.name
  },

  ////////////////
  // ## Runtime State
  ////////////////

  /**
   * Global runtime state root.
   * - Typed as always set:  every runner calls `resetRuntime()` before a program runs,
   *   so compiled spell reads it bare, e.g. `core.RUNTIME.trigger(...)`.
   *   - The runners:  `runCompiled()`, the `cli`'s `runProject.ts`, tests.
   * - NOTE:  `undefined` until then, or after `clearRuntime()`:  `getRuntimeState()` / `clearRuntimeState()` check.
   */
  RUNTIME: undefined as unknown as SpellRuntimeState,

  /**
   * Reset `core.RUNTIME`, e.g. when a project starts or a test is run.
   * Returns the new runtime.
   * - The new one's undo history is empty, and it remembers nothing until `core.remember()`.
   * - SIDE EFFECT:  forgets the last run's things too -- see `core.things`;
   *   and what the step debugger holds of it (`core._stepper`, `stepping.ts`).
   * - SIDE EFFECT:  the last run's timers stop (`every second`, `timers.ts`).
   * - SIDE EFFECT:  its held actions let go (`Steps.releaseAll()`):  one that never ends holds nothing for good.
   */
  resetRuntime(): SpellRuntimeState {
    if (core.DEBUG_RUNTIME) console.info("Resetting core.RUNTIME")
    core.RUNTIME?.stopTimers()
    Steps.releaseAll()
    core.things.clear()
    // an action the step debugger holds belongs to the last run:  it never goes on into this one
    const { _stepper: stepper } = core as { _stepper?: { forgetHeld(): void } }
    stepper?.forgetHeld()
    core.RUNTIME = new SpellRuntime() as SpellRuntimeState
    return core.RUNTIME
  },

  /**
   * Remember the running program's `remembered` props from run to run (epic `prefs-and-undo` P8),
   * under `name`, its project's id.
   * - e.g. `await core.remember("@owen/solitaire")`:  its app's `theme` is kept at `@owen/solitaire:theme`
   * - Reads what the last run kept, so call it after `resetRuntime()`, before the program starts.
   * - `place`:  where they're kept;  the browser's storage unless the host says otherwise
   *   (`ServerPlace.shared`, the page server's)
   * - `tabPlace`:  where the ones kept for each tab are (`remembered: "tab"`);  the tab's storage unless it says
   *   otherwise (a test's)
   * - What it keeps, and under what keys:  `remembered.ts`.
   * - throws if no program is running, or `name` can't name a store (one with a colon)
   */
  async remember(name: string, place?: PrefPlaceName | PrefPlace, tabPlace?: PrefPlaceName | PrefPlace): Promise<void> {
    const runtime = runtimeFor("core.remember")
    runtime.remembered = await RememberedValues.open(name, place, tabPlace)
  },

  /**
   * Clear `core.RUNTIME`:  unset again, as before the first `resetRuntime()` -- see `RUNTIME`.
   * - SIDE EFFECT:  its timers stop (`every second`, `timers.ts`):  the program has ended.
   *   Its held actions let go (`Steps.releaseAll()`).
   */
  clearRuntime(): void {
    if (core.DEBUG_RUNTIME) console.info("Clearing core.RUNTIME")
    core.RUNTIME?.stopTimers()
    Steps.releaseAll()
    core.RUNTIME = undefined as unknown as SpellRuntimeState
  },

  /**
   * Return `name`d section of state in our `RUNTIME` environment:
   *  - if `RUNTIME[name]` is already set up, returns that.
   *  - if not, runs `initializer()` to set the value and returns that.
   * If RUNTIME is not set up, warns and runs `initializer` each time.
   */
  getRuntimeState<T>(name: string, initializer: () => T): T {
    if (!core.RUNTIME) {
      if (core.DEBUG_RUNTIME) console.warn(`core.getRuntimeState(${name}): core.RUNTIME is not set up!`)
      return initializer()
    }
    const runtime = core.RUNTIME
    if (!(name in runtime)) {
      runtime[name] = initializer()
      if (core.DEBUG_RUNTIME) console.info(`core.getRuntimeState(${name}): reset state to `, runtime[name])
    }
    return runtime[name] as T
  },

  /**
   * Reset (clear) `name`d state in our `RUNTIME`.
   * Warns if RUNTIME is not set up.
   */

  clearRuntimeState(name: string): void {
    if (!core.RUNTIME) {
      if (core.DEBUG_RUNTIME) console.warn(`core.clearRuntimeState(${name}): core.RUNTIME is not set up!`)
    } else {
      delete core.RUNTIME[name]
    }
  },

  ////////////////
  // ## Process Management
  ////////////////

  /**
   * Initialize and return process flags for the current `core.RUNTIME`.
   * If `RUNTIME` is not set up, warns and returns a new object each time.
   */
  getProcessFlags(): ProcessFlags {
    function initializer(): ProcessFlags {
      return {}
    }
    return core.getRuntimeState("processFlags", initializer)
  },

  /**
   * Start a conceptual process by `name`.
   * - Compiles from spell `start process X` / `start animation X` (see `rules/async/StartProcess.ts`).
   * - `exclusively`:  pass `'EXCLUSIVE'` to flag it exclusive.
   *   - It always (re)flags the process:
   *     so an exclusive caller MUST check `processIsRunning()` first, to guard against re-entry.
   *   - Compiled `start exclusive process X` does this for you.
   * - Non-exclusive calls instead bump a running count.
   */
  startProcess(name: string, exclusively?: "EXCLUSIVE"): void {
    const flags = core.getProcessFlags()
    const wasRunning = flags[name]
    if (exclusively) flags[name] = "!"
    // NOTE: `flags[name]++ || 1` in the original always reassigns the PRE-increment value,
    // so the increment's side effect is immediately overwritten -- this is the equivalent.
    else flags[name] = Number(flags[name]) || 1
    if (core.DEBUG_PROCESSES)
      console.warn("startProcess", { name, wasRunning, isRunning: flags[name], flags: { ...flags } })
  },

  /**
   * Is a given process running?
   * - Compiles from spell `X is running` / `X isn't running` (see `check_process`, `rules/async/CheckProcess.ts`);
   *   the `isn't` form wraps this in a `NotExpression` rather than negating here.
   * TODO: second `exclusively` parameter so we can tell if it's running exclusively?
   */
  processIsRunning(name: string): boolean {
    const flags = core.getProcessFlags()
    const isRunning = flags[name] === "!" || (typeof flags[name] === "number" && (flags[name] as number) > 0)
    if (core.DEBUG_PROCESSES) console.warn("processIsRunning", { name, isRunning, flags: { ...flags } })
    return isRunning
  },

  /**
   * Stop a given process.
   * - Compiles from spell `stop`/`end`/`finish`/`cancel` `process`/`animation` `X` (see `rules/async/StopProcess.ts`).
   * - If process was not started exclusively, this decrements its counter instead of clearing it.
   * - Returns `true` if process is still running (non-exclusive counter still `> 0`).
   */
  stopProcess(name: string): boolean {
    const flags = core.getProcessFlags()
    const wasRunning = !!flags[name]
    if (wasRunning) {
      if (flags[name] === "!") delete flags[name]
      // BUGFIX: was `flag[name]` (undefined global) instead of `flags[name]`, which threw a ReferenceError.
      else if (typeof flags[name] === "number" && (flags[name] as number) > 0) flags[name] = (flags[name] as number) - 1
    }
    if (core.DEBUG_PROCESSES)
      console.warn("stopProcess", { name, wasRunning, isRunning: flags[name], flags: { ...flags } })
    return !!flags[name]
  }
})
Object.assign(core, runtimeMethods)
