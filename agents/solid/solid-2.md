# Solid 2 -- rules for agents

Read this BEFORE writing or reviewing Solid code, JSX, `core` rendering, `spell/util` reactivity (trackers),
or anything touching Spell UI (`spell/ui`).
- Distilled from two guides in the epic repo (`spell.epics`):
  `guides/solid/solid-2.html` (the why) and `guides/solid/cheatsheet.html` (the API).
  - `solid-2.html` below is that guide.
- It lives in the kit, `agents/solid/`, and ships in the npm `spell` package, so any project on Solid 2 can read it
  (epic `repo-split` P31;  the epic repo's `guides/solid/` until then).
  - Spell's own state and choices are their own sections, "Status" and "Spell's decisions":  another project
    reads the rest.

## Status

- The app is ON Solid 2 (migration built 2026-10-02, branch `solid-migration`):  the editor app, `<spell-viewer>`,
  `<spell-editor>` and the VS Code runner draw with Solid on Spell UI (`spell/ui`);  spell state is trackers;
  `easy-state` is GONE.
  - How it's built now, and why:  `guides/solid-migration.html`.  The record (phases, decisions, log):
    `epics/solid-migration/`.
  - Compiled spell draws with Solid too, in both targets (epic `output-targets` P10-P12, on `main` since
    2026-10-10):
    - javascript calls Solid's own `h()` (`@solidjs/h`, imported from `@spell/core`;  P20) and
      `core.drawThing()`.  `core.element()`, what it called before P20, is gone (P22).
    - TypeScript (`ts/solid`, a `.compiled.tsx`) is real JSX, with `<Show>` / `<For>` and `@drawn draw()`
    - how, and why:  `guides/targets/targets.html`, "Drawing with Solid"
  - React is GONE from `app`, `core` and `util`:  no React kits, no `view()`, no `@vitejs/plugin-react`.
    Only the `spell` CLI keeps it, for its terminal screens (Ink).
  - Items still marked (planned) below wait on an open todo:  they are NOT in code.
- Target Solid 2.0 FINAL, `2.0.4` (2026-11-26, epic `solid-2-final` P21;  rc.21 from 2026-11-09, epic `epic-engine`
  P67), every package pinned EXACTLY:

  ```text
  solid-js, @solidjs/web, @solidjs/signals                 2.0.4
  @solidjs/h, @solidjs/compiler, @solidjs/babel-plugin     2.0.3
  @solidjs/vite-plugin                                     3.0.1
  @solidjs/router                                          2.0.1
  @solidjs/start-devtools  (an optional peer)              1.0.1
  seroval, seroval-plugins           yarn's pick (solid-js asks ^1.8.0:  1.8.2)
  ```

  - every repo is on them:  ONE copy at the kit's root, pinned in the root `resolutions`;
    upgrade them all together (one Solid per page)
  - what changed from rc.13 to 2.0, and bit us, is in the rules below, marked with its release where that still helps
  - 2.0.4 against rc.21, measured:  every experiment the same, every test the same, but for Spell's shadow-root events
    (`ShadowEvents`, which reads Solid's delegation:  `registerDelegatedContainer()` returns nothing now)
- Solid's own docs for agents ship IN `solid-js` since rc.16:  trust them first.
  They're in its folder, `node_modules/solid-js/`:
  - the 2.0 primer:  `skills/solid-2.0/`
  - the cheatsheet, as a skill:  `skills/solid-2.0-cheatsheet/`
  - every dev diagnostic code, and how to fix it:  `skills/reactivity-diagnostics/`
  - the same codes as data, each with its fix and docs link:  `diagnostics.json`
  - docs.solidjs.com is the 2.0 reference;  a dev console message links its code's page there
- Re-verified on 2.0.4:  every experiment read as on rc.21 (as rc.13 had as on rc.11:  `solid-2.html`, "rc.11 vs rc.13").
  - rc.13 moved `createErrorBoundary`, `createLoadingBoundary`, `createRevealOrder`, `sharedConfig` and `$DEVCOMP`
    out of `solid-js` into `solid-js/internal`.  NEVER import from `solid-js/internal`:  use `<Errored>` /
    `<Loading>` / `<Reveal>` (callable as functions, `children` as a getter -- see `UIComponent.mount()` in Spell UI).
  - A Solid upgrade:  run the kit's `guides/solid/experiments/*` on old and new (`SOLID_NODE_MODULES=<dir>` picks the
    Solid) and diff.
- NEVER model Solid 2 on React OR on Solid 1:  both priors produce wrong code here.

## The model in six bullets

- Components run ONCE.  No re-render, no diff.  Each dynamic JSX expression is its own tracking scope.
- Props are lazy getters:  pass VALUES, read `props.x` where used, NEVER destructure props.
- Writes are STAGED:  a read right after a write returns the OLD value until the microtask or `flush()`.  No `batch()`.
- Async is a value:  a memo may return a Promise;  `<Loading>` covers the first load only.
- A write feeding pending async is HELD, with every other write in the same batch.  That replaces transitions.
  - `isPending(fn)` = "is a change on the way?"  `latest(fn)` = "what is it?"
- An uncaught error in any computation HALTS the scheduler for the whole page (`REACTIVITY_HALTED`).

```tsx
;<Counter value={count()} /> // pass the value, not the accessor

function Counter(props: { value: number }) {
  return <div>{props.value}</div> // read where used;  `({ value })` would freeze it
}

setCount(1)
count() // still the old value
flush()
count() // 1
```

## Spell's decisions

- Spell's VALUES are NOT in Solid signals:  spell needs read-after-write, Solid 2 can't give it (measured,
  `solid-2.html` §2).  Each value has a TRACKER, and each tracker holds a Solid signal with no value in it
  (epic `solid-2-final` P25, option B).
- **Trackers** -- BUILT (P11;  on Solid signals since `solid-2-final` P25), ONE reactive engine for spell and
  Spell UI (since `solid-2-final` P26):  `spell/util/reactive` (`src/util/reactive/`:  `trackers.ts`, `Tracker`, `Derived`, `Reaction`, `Schema`,
  `extend.ts`, `decorators.ts`;  moved from `src/util/spell/` by `output-targets` P10, Q20;  "spell cells" until P25).
  `Observable` and `@thing` stay in `spell/util/spell`.  Prototypes kept in `solid/experiments/`
  (`spell-cells.core.ts`, `spell-cells.ts`, `decorators.ts`), pinned by `util`'s `reactive/trackers.test.ts`, `app`'s
  `trackersOnSolid.browser.test.tsx`, and the timing tests (core's `trackerTiming.test.ts`, the app's
  `trackerTiming.browser.test.tsx`):
  - no lodash and no Solid in it (a test pins it), so any package can import it, file by file
  - Spell UI's reactive members (`Reactive.ts`) are trackers too (epic `solid-2-final` P26):  a component's
    `@derived` sees a program's Thing change, and a program's `@derived` a component's member.  `spell/element` hands
    the trackers its Solid as it loads (`useSolid()`), so a page with only Spell UI on it has them
  - each instance keeps its values in a `Map` record, the ONLY truth (the one copy of each value), read and written
    synchronously:  a read right after a write sees it, in a drawing too
  - each tracker holds a value-less Solid signal, made on its first read inside a Solid computation
    (`equals: false`, `ownedWrite: true`, as Spell UI's `Notifier`):  `track()` reads it, `changed()` sets it.
    Solid follows it natively:  NO bridge, no `enableExternalSource`, so a Solid computation that reads no tracker
    pays nothing
  - plain readers (`observe()`, a derived value, `sourcesReadBy()`) keep the trackers' own list of readers
  - a derived value keeps the push-pull cutoff, and tells its Solid readers through a signal of its own after its
    microtask check, only if its value moved (`Derived.tell()`)
  - the HOST hands its Solid in, once:  `useSolid({ createSignal, getObserver, flush, action })` in `spell/util`
    (`app`'s `src/app/solid/trackersOnSolid.ts`, imported by the editor, the runner, `<spell-viewer>`, `<spell-editor>`
    and `memoOf()`;  the CLI runner's `runProject.ts`) -- `util` / `core` never import Solid, so `spell-runtime.js`
    holds none
  - ONE trackers context per page, on `globalThis` (`Symbol.for("spell:trackers")`, shape version 4):  `spell/util`
    (the kit's) and every `spell-runtime.js` copy share the "who's reading" slot, the pending checks, the page's Solid
    and the guard's state, so every runtime's trackers use the page's one Solid
  - THE GUARD (engine-b.md's "lean + refuse"):  Solid 2 runs a computation again when it writes a signal it read,
    so a drawing writing `count + 1` would run forever
    - lean:  a guarded drawing reads the signals of what it read only once it's done (`guardedDrawing()`), so its
      own writes never wake it;  its code runs once, as with the bridge.  Wrapped where program code is drawn:
      core's `h()` (every live value, `spell/parser/core/liveValues`, which the core's own classes draw with too),
      `drawThing()` / `@drawn`, the editor's `memoOf()`, a view element's attributes (`SpellElement`)
    - refuse:  any computation's SECOND write to one tracker before things settle (a microtask, `flushTrackers()`)
      is skipped, with a dev warning naming the property;  checked BEFORE `noteSetting()` / `noteItems()`, so undo,
      places and `when it changes` never hear a write that didn't happen.  It stops two drawings feeding each other
      (which the bridge looped on)
    - a list's own changes never follow what they read to work out the next items (`List.writeItems()`):
      a computation filling a NEW list as it runs (`core.map()`) would wake itself, and make another list, forever
      - nor do core's helpers that add to or remove from one, reading where the change goes (`placingChange()`:
        `append()`, `addBefore()` ...):  the Deck's `the shorthand of each card`, read by a bare memo, froze the
        editor's Inspector that way (epic `editor` I393)
    - an UNWRAPPED computation that writes what it read (the TypeScript target's JSX, plain Solid code reading
      program getters) runs twice, the backstop skipping the second write
      - but not for what only IT has read in Solid (a tracker's `soleReader`):  its write there doesn't write the
        signal, so it runs once.  A worked-out property making a NEW list each run and checking it as it fills it
        (`if places does not include spot`) froze a page that way:  a new list each time, never a second write
    - a Solid reader that first read a value mid-action, as it was (`heldBefore()`), is told again as the action ends
    - the compiler warns as a drawing changes a property:  "A drawing shows things, it doesn't change them" (the
      `drawing-writes` warning;  0 of the 157 example, guide and test files say one)
  - compiled output keeps its `getProp` / `setProp` accessor pairs;  derived getters may call `derive()`
  - NESTED JSON a program's thing holds is reactive (epic `solid-2-final` P28, TLDR 6):  a plain object or array a
    prop holds reads through a proxy on trackers (`Nested.ts`, `spell/util/reactive`), so `rows[3].done = true` tells
    only what read row 3's `done`
    - one proxy per raw object, made on the prop's first read (`getProp()`):  `===` holds, the same proxy every read;
      a nested object gets its own as it's read
    - the record keeps the RAW JSON:  a write unwraps a proxy (`rawOf()`), so `structuredClone()`, places and JSON
      see plain data
    - a write in place tells its owner, the thing and prop holding it (core's `noteNestedSetting()`):  undo keeps
      each key's value before, a place writes the field whole, `when it changes` hears the prop
    - only for a class that says so (`nestedIsReactiveIn()`):  core's `Thing` and `List`.  Any other reactive class
      (the editor's store, Spell UI's members) keeps its values as they are:  changed in place, they tell nobody
    - never wrapped:  a frozen object, a class instance (a Thing, a `List`, a `Date`, a `Map`), what Spell's own
      code marks raw (`markRaw()`:  a place's rows, reactive field by field already)
    - spell's `List`s are Things, never proxied:  they copy on write, as before
    - its cost, measured (the epic's `research/nested-scripts/`):  a loop over 10,000 rows' fields takes about 1 ms
      through proxies, against under 0.1 ms plain;  changing one row tells one reader, not 10,000
  - plain code follows trackers with `observe(fn)`.  (`view()`, the React bridge, is gone with React.)
- **Spell's actions run inside Solid's** (epic `solid-2-final` P27, TLDR 4 and 5):  an action that waits compiles to
  STEPS, a generator with a `yield` for each wait (`core.steps()`;  `Steps`, in `spell/util/reactive`).
  - Where a person's action enters the program (core's `ActionQueue`), its steps run inside Solid's `action()` from
    their first wait on (`Steps.held()`):  the screen shows what it changes together, when it ends.
    Measured on 2.0.4, with the trackers:  the program read 1, 1, 1;  the screen went `000` straight to `111`.
  - What it changes before its first wait shows at once:  the Solid action starts when that wait answers,
    because a Solid action takes in every write of the moment it starts in.
  - Asking the person something (a dialog, `show "you won"`) ends the Solid action first (`showNow()`), and the next
    starts when the answer comes:  a dialog is never held behind the action that waits for it, and an action
    waiting for good holds nothing open.  A program started afresh lets every held action go (`Steps.releaseAll()`).
  - A `pause` does the same (`core.pauseFor()`, epic `solid-2-final` J100):  the screen shows what the action
    changed before it, so Solitaire's deal shows card by card.  Only a wait for data (a place, a fetch) stays held.
  - Solid's dev build warns `SILENT_HOLD` of an action that held the screen 200 ms with nothing showing it:  each held
    action sets a guess, `actionRunning()` (`createOptimistic`), true until it ends, which a page can show as busy.
  - The program reads its own writes at once all the way:  each value's record, not Solid, is the truth.
  - A Solid reader re-run mid-action for another reason (a theme change) reads what the action changed as it was
    (`heldBefore()`):  `dark 100`, never a half-dealt `dark 110`.
  - `yield`, never `await`, inside an action's steps:  code after an `await` runs outside Solid's transaction
    (Solid's own docs), so its writes would show at once.
  - `flush()` inside an action throws `FLUSH_IN_ACTION`:  `core.flush()` / `flushTrackers()` leave Solid alone during a
    held run's turn.
  - Calling an action inside an owned scope throws `ACTION_CALLED_IN_OWNED_SCOPE`:  the held run starts a microtask
    later, outside any.
  - Not while a debugging build steps through an action (`core._stepper.isStepping`):  each line's change shows.
- **A page reveals in order** (epic `solid-2-final` P33):  a Spell page's drawing is inside `<Reveal>`, so its
  sections appear top-down as their places answer.
  - Measured on 2.0.4:  a `<Reveal>`'s slots are the `<Loading>`s made directly inside it;
    an `<Errored>` between them, or a `<Loading>` around them, hides the ones inside from it.
  - So core's reads put their `<Loading>` outside their `<Errored>`.
  - A move inside a held action glides once the screen shows it:  app's `Glides` waits while `isScreenHeld()`.
- **Updates only on differences**, at three levels:
  - `setProp` ignores `===` writes:  nobody is notified
  - a memoized derived value bumps its version only when its value really changes (clean / check / dirty push-pull),
    so readers of an unchanged derived value don't re-run
  - Solid's DOM bindings skip equal text / attribute writes, except input `value` / `checked`:
    they're written again whenever their binding re-runs (SEE "Form inputs" below)
- Derived properties:  plain getter by default;  `this.derive(name, fn)` ONLY when the parser proves it pure AND
  worth it (loops, list aggregates).  Memoizing a cheap getter is ~2x SLOWER.  `derive()` is BUILT;  the parser's
  pure / worth-it analysis is (planned, epic page T6):  today every compiled JAVASCRIPT derived property is a plain
  getter, while compiled TypeScript puts `@derived` on a getter that loops (`output-targets` J22:  a stand-in for
  "worth it", not proven pure).
- **Keys in creation order:**  `keys()` lists own props in first-set order.
  - an overwrite keeps the position;  a delete (or setting `undefined`) removes the key;  re-setting appends it
  - the record MUST be a `Map`:  a plain object hoists integer-like keys (`"2"`, `"10"`) to the front
  - `keys()` tracks a per-instance `keys` tracker, changed only when the key SET changes
- **Property types** live in a per-class schema (`schemaOf(Class)`, `Class.schema`):
  - declared by the parser (explicit specifier, or the default literal's type) -- declared types win.  Compiled:
    `static { this.declareProp('suit', { oneOf: Card.Suits }) }` in the class, `Card.declareProp(...)` outside it;
    `Thing` / `List` check a declared prop on the PROGRAM's console (`core.checkProp()`), as before
  - undeclared props:  observed per class, WIDENED on mismatch (`number | text`) with a dev warning, never thrown
  - `nothing` never counts;  Thing-typed props compare with `instanceof`, not by class name
- **Accessors for Things, a `Proxy` only for class-less data** (nested plain objects, JSON a program holds).
  Both BUILT:  the Proxy since epic `solid-2-final` P28 ("NESTED JSON" above).  Why not a Proxy for Things too:
  - a Proxy that takes EVERY prop and wraps FIRST (P2) fixes the hazards:  `create()` and registration see the proxy,
    field initializers become defaults, `#private` is simply banned in Thing subclasses
  - what's left is cost, on every access:  ~2.5x reads and method calls, ~3.5x derived reads, ~6x construction
  - its wins (`Object.keys` / JSON see the record, plain `thing.foo = x` for ad-hoc props) are cheap with accessors:
    `keys()`, `toJSON()`, a DevTools formatter, `setProp`
  - revisit only if arbitrary ad-hoc props on Things become first-class spell syntax
- **Decorators for hand-written classes AND compiled TypeScript** (the editor's `EditorStore`, `core`'s
  `SpellConsole`;  open to `SP.*`;  `ts/solid`'s `.compiled.tsx`, which is built before it runs).  Compiled
  JAVASCRIPT can't use them (`blob:` URL, no transpile):  it writes the lowered form, `getProp` / `setProp` pairs and
  `declareProp()`, so both spellings MUST build the same runtime shape.  `Thing` / `List` / `App` themselves keep
  `getProp` / `setProp`.  All from `spell/util/reactive` (`decorators.ts`), re-exported by `@spell/core`:
  - `@prop({ type, default }) accessor x!: T` -- schema from decorator ARGS via `Symbol.metadata` (polyfilled in
    `spell/util`'s `Schema.ts`);  an initializer runs AFTER `create()`, so defaults go in the args (`default`, or
    `{ init: () => [] }` for objects).  BUILT;  used by the editor (`EditorStore`), `SpellConsole`, and compiled
    TypeScript (`@prop({ oneOf: RANKS }) accessor rank!: Rank`).
    SEE WWOD §13 › "State initializes LAZILY, in its getter, never in the constructor"
  - `@state` -- a value that isn't a prop:  its initializer is the starting value, and it warns when `create()` set it
    first.  BUILT (P10)
  - `@derived get y()` -- memoized with the equality cutoff;  only for pure, worth-it getters (compiled TypeScript:  a
    getter that loops).  `@state` and `@derived` take `{ equals }`, as Spell UI's do.  BUILT
  - `@drawn draw()` -- the drawing in its own error boundary (`core`'s `drawing.ts`, not `util`'s:  it shares
    `core.drawThing()`'s boundary).  BUILT (P12)
  - `@thing` on the class -- runs `create()` after the most-derived class's field initializers.  BUILT:
    `src/util/spell/spellDecorators.ts` (`import { thing } from "spell/util"`);  `Thing` / `List` skip their own
    `create()` call when a `@thing` class is in the chain (`runsCreate()`), so it runs exactly once, also for compiled
    classes extending a `@thing` class.  Pinned:  `spell-parser/tests/core/classes/construction.test.ts`
  - plain fields are NOT spell state:  not reactive, not keys, and clobbered by a base-constructor `create()` without
    `@thing`
  - decorated classes read / call / write as fast as hand-lowered accessors;  construction is ~6x slower (fine for
    few-instance classes;  don't decorate fields on a base every spell Thing inherits)
  - where a decorator goes on its line:  SEE WWOD §12 › "A decorator starts its line"
- The editor store is a decorated class (`EditorStore` in `app`'s `editor.ts`, BUILT):  `editor.x = y` call sites
  didn't change.  Solid 2 has NO mutable store.
- `core.flush()` / `flushTrackers()` (`spell/util`) = run pending derived checks, then the host's Solid `flush()`.  BUILT.
  - spell state:  tests and imperative code call `core.flush()`, NEVER Solid's bare `flush()`, which skips the
    derived checks
  - plain Solid signals and stores:  Solid's `flush()`
- `memoOf(read)` (`app`'s `spell-app/app/solid`;  `tracked()` until epic `solid-2-final` P25) = a Solid memo over a
  read of spell state (boxed, `equals: false`, guarded).  A plain read in JSX is reactive too (each tracker's signal);
  `memoOf()` shares one read among readers.  Re-reads on Solid's schedule:  never mid-write, so program code is safe
  to run in it (`deferred` is gone).
- Compiled JAVASCRIPT imports ONLY `@spell/core`, never Solid:  `h` included, which core exports (the page's one
  `@solidjs/h`).  It draws with `h()` directly (BUILT, `output-targets` P20, `core`'s `drawing.ts`;  before it,
  `core.element()`, gone since P22):
  - `h()` returns a THUNK:  `draw()` returns it as is, and the error boundary makes it (`madeOnce()`), once, inside its
    memo, so a throw while it's made shows the stand-in (`<Errored>`'s fallback).  Only `h()`'s own thunks:  any other function stays a live
    value.  Nested `h()` calls are made by their parent.
  - the parser emits a FUNCTION for every value that can change (`() => this.shortSuit`, an `ASTJSXLiveValue`)
  - the WRITER writes the page's spellings:  `class`, `for`, `colspan`;  on a tag with a dash, a live value or an
    object as `"prop:value"`
  - a dotted tag (`<UI.Form>`) is a compile error:  Spell UI's elements go by their own tags
  - each drawn thing in its own ERROR BOUNDARY, `drawInBoundary()`:
    `<Errored>` + a memo running `draw()`, the stand-in its fallback.
    - a throw:  one console line, a cancelable `ui-error`, a stand-in;  the rest keeps drawing
    - `drawThing()` for javascript, `@drawn` for TypeScript:  ONE boundary
    - `<Errored>` builds its fallback ONCE per showing since rc.15, so the stand-in is made once
      (`drawing.test.ts` pins it).
    - rc.13 rebuilt it on any change under it:
      the drawing's own `try/catch` for that is gone (epic `solid-17`).
  - `draw()` runs in a memo:  again only for what IT read, redrawing that thing alone
  - `drawItems()` is `<For>` by identity;  `mountApp()` is `render()` in a root of its own (`runWithOwner(null)`), left
    on the element as `spellRoot`
  - (planned) mapping spell's custom-event spelling to the exact `ui-*` event name
- Compiled TYPESCRIPT (`ts/solid`) imports `solid-js` (`Show`, `For`) and `@spell/core` (`prop`, `derived`, `drawn`,
  `on`, `trigger` ...) and is real JSX:  `buildTsx()` lowers its decorators (esbuild), then runs Solid's compiler.  It
  writes only the page's spellings (`class`, `colspan`, `prop:` on a `<ui-*>` tag):  Solid 2's JSX types take no
  others.  The runners can't run it yet;  the core contract does.
- One Solid per page, shared with Spell UI (whose `UI` runtime is already one per page, on `globalThis`):
  - within a bundle:  Solid + Spell UI live in the shared files, NEVER `spell-runtime.js`.  Each `<spell-viewer>`
    keeps its OWN `core`, all share ONE Solid, handed to the trackers once by the host (`useSolid()`, `app`'s
    `trackersOnSolid.ts`)
  - `spell-runtime.js` gets Solid, `@solidjs/web` and `@solidjs/h` from `spell-solid.js` (`sharedFiles()`), which
    also holds Spell UI's element core since `<spell-viewer>` became a Spell UI component;  it never loads
    `spell-ui.js` (`app`'s build tests pin both)
  - `spell run` and the core contract run Solid's BROWSER builds under node, on a linkedom page (`cli`'s
    `hooks.mjs`), the trackers handed its Solid there too (`runProject.ts`)
  - across our bundles:  element / runner / editor builds import ONE shared Solid (and `ui`), not a Solid each:  SEE
    `app/AGENTS.md` "Overview".  Any other Solid / `ui` specifier (`solid-js/store`, `spell/ui/runtime`) is a
    build ERROR:  add it to `WHAT_BUILDS_SHARE` (`vite.shared.ts`) AND to what `vite.solid.config.ts` exports
  - on host pages with their own Solid / Spell UI:  an import-map variant of `<spell-viewer>` (bare specifiers)
    (planned, epic page T5:  not shipped -- such a page gets a second Solid today)
  - two copies on one page FAIL SILENTLY:  the fork's `register()` swaps `existing.Component` across copies
  - `spell-solid.js` re-exports `solid-js` and `@solidjs/web` with `export *`:  a name BOTH export by different paths
    is dropped, silently (2.0.4's `heldRead`, and `<spell-viewer>` stopped loading);  the entry names it
    (`vite.solid.config.ts`), and `element.build.test.ts` fails on any name a build imports that the shared file lacks
- NEVER put Things (class instances) in a Solid store:  stores wrap them in proxies, `===` breaks.

```ts
// hand-written and compiled TypeScript:  decorators;  compiled javascript emits the lowered equivalent
@thing
class Card extends Thing {
  @prop({ type: "text", default: "hearts" }) accessor suit!: string
  @prop({ init: () => [] }) accessor notes!: string[]

  @derived get isRed() {
    return this.suit === "hearts" || this.suit === "diamonds"
  }
}

class Todos extends Thing {
  // memoized:  pure (reads only trackers) AND worth it (iterates a list)
  get incomplete() {
    return this.derive("incomplete", function () {
      let count = 0
      for (const task of this.tasks) if (!task.done) count++
      return count
    })
  }
}

card.keys() // ["suit", "rank", "nickname"]
card.suit = "diamonds" // overwrite:  same position;  readers of keys() don't re-run
card.deleteProp("rank") // ["suit", "nickname"]
card.setProp("score", "high") // after numbers:  observed type widens to "number | text", dev warning

// compiled javascript's JSX:  Solid's own h(), a function for everything that can change
h(
  "div",
  { class: () => "card " + this.color, onClick: (event) => this.play() },
  () => this.shortRank + " ",
  () => core.drawThing(this.pile)
)
```

```tsx
// compiled TypeScript (ts/solid):  real JSX, Solid's shapes, the error boundary as a decorator
@drawn
draw() {
  return (
    <Show when={this.isFaceDown} fallback={<div class={"card " + this.color}>{this.shortRank}</div>}>
      <div class="card back" />
    </Show>
  )
}
```

## Rules when writing Solid code

- Writes:
  - NEVER write a signal / store in a component body, memo, effect compute or `createRoot` body -- dev throws
    `REACTIVE_WRITE_IN_OWNED_SCOPE`.  `untrack` does NOT exempt it.
  - write from event handlers, `onSettled`, effect APPLY functions, or `action`s
  - cleanups may write too (rc.16):  an `onCleanup` / `onSettled` cleanup is teardown, not the computation
  - `{ ownedWrite: true }` only for a signal that is internal state by design
- Reads:
  - read reactive values in JSX, a memo or an effect compute -- a component body or `<For>` / `<Show>` callback body
    is an owner, NOT a tracking scope (`STRICT_READ_UNTRACKED`)
  - NEVER wrap a read in `untrack()` to quiet `STRICT_READ_UNTRACKED` (Solid's own advice, 2.0.4):
    the value still never updates, and the warning was the only sign.  Move the read to where it's used:
    JSX, a memo, an effect's compute, the event handler, or an accessor handed to a hook (`useThing(() => props.id)`)
    - `untrack()` is for a one-time snapshot someone DECIDED never follows its source, never for a value that may
      come from async
  - need the value now in imperative code or a test?  `flush()` first (`core.flush()` for spell state).  NEVER
    `flush()` inside an `action`, an effect apply or `onSettled`.
- Effects:
  - `createEffect(compute, apply)` -- two functions, always
  - the apply's RETURN VALUE IS ITS CLEANUP:  use braces, NEVER an expression body that returns a value (halts the page)
  - the apply runs (after the last cleanup) EVERY time the compute re-runs, even when it returned an equal value:
    effects never compare (documented in rc.17)
    - to skip an unchanged value, read a memo in the compute:  its `equals` (default `===`) stops the re-run
    - `const isActive = createMemo(() => status() === "active")`, then `createEffect(isActive, ...)`
  - NEVER create a memo, effect or root in the apply (or its cleanup) with no owner:
    rc.17's dev build THROWS `PRIMITIVE_IN_EFFECT_CALLBACK`.  It's easy to do without seeing it:
    - a custom element's `connectedCallback()`, when Solid inserts the element from an effect:
      the browser runs the callback right there
    - a detached `createRoot()` in code an effect's apply calls
    - a CONDITIONAL prop (`layout={isWide() ? a : b}`):  the compiler makes it a memo on its first read,
      so reading it first inside an apply throws
    - the fixes:
      - a detached root:  `E.Reactive.ownRoot(fn)`, from `spell/element`.
        It's `createRoot` under a module owner that's never disposed:  safe anywhere, and no context reaches in.
      - work that should live with the component:
        `const owner = getOwner()` in the body, then `runWithOwner(owner, () => ...)` in the apply
  - a cleanup that throws no longer stops the rest (rc.17):
    every cleanup runs, then `dispose()` (or `flush()`, inside a flush) rethrows the FIRST error
  - many React `useEffect`s should be a memo or an event handler instead
  - component setup + teardown:  `onSettled(() => { ...; return cleanup })`, not `onMount`
- Memos:  eager by default;  create them inside a component / owner, NEVER at module scope (unowned memos recompute
  forever).  `lazy: true` autodisposes when unobserved.
  - a component's field memo (`readonly step = createMemo(...)`) runs as the component is built, and again as what it
    read changes, read or not, before the first render too:  one that reads Spell UI's runtime (its texts, `UI.i18n`)
    waits for `isReady` (`<epic-page>`'s `labelText()`;  on 2.0.4 one ran before the runtime loaded, and the page failed)
- Stores:  draft setters only.  A direct `store.x = 1` is IGNORED:
  dev warns `STORE_WRITE_OUTSIDE_SETTER` once per store and key (rc.17), production says nothing.
  - a derived store needs no seed (rc.16):  `createStore(fn)`, `createProjection(fn)`
    - its `fn` returns the whole value:  sync, a promise, or an async iterable
  - a seed, when you give one, is a COMPLETE `T` (rc.16):
    its type is `NoFn<T>`, was `Partial<T>`
    a `{}` seed on a derive that returns its value is a type error -- drop it;
    a derive that fills an empty draft needs `{} as T`
- Errors:  wrap app roots in an error boundary (`<Errored>`);  it heals itself when the data recovers.  The app
  wraps it:  SEE WWOD §17 › "`<ErrorBoundary>` around every region that can fail alone".
  - NOTE: an error thrown by a `createEffect` COMPUTE is NOT caught by an enclosing `<Errored>`:  it goes to the
    console, and the fallback never shows (measured, P6:  `app`'s `ASTViewer` / `MatchViewer`).  Read the value in
    JSX (a render expression) where a throw must show the fallback, or give the effect an `{ effect, error }`
    bundle.
    - Not re-measured since:  no release note from rc.14 to 2.0.4 says this changed.
      Solid's own docs still name the two ways:  `<Errored>`, or the effect's `error` option.
  - an uncaught error still halts the page;
    since rc.17 the dev `REACTIVITY_HALTED` message names where it escaped (`in <App> › <Composer> › effect`)
- Lists:  `<For each>` keys by identity (item = value, index = accessor);  `keyed={false}` by position (item =
  accessor);  `keyed={(t) => t.id}` by key.  `<Repeat count>` for windowing.  No `.map()` in JSX.
- Context:  the context IS the provider.  No default => a missing provider throws.
  - `undefined` counts as "not provided":  as a default, or from a provider
  - for a context that may be empty, use `null`:  `createContext<T | null>(null)`
- Dynamic components:  `dynamic(() => source())`, created once outside JSX.
  - `dynamicComponent` is in `solid-js` since rc.15;  `@solidjs/web` re-exports it, and keeps `dynamic`
- Optimistic values (`createOptimistic`, `createOptimisticStore`), since 2.0.4:  a guess NEVER becomes the real value.
  - it always goes back when its action settles;  the real value comes from the source the action refreshes
  - an optimistic write outside an action does nothing
  - Spell writes none today (grepped, 2026-11-26):  its held actions write plain trackers, which stay what the action
    wrote when it ends, worked, failed or canceled
- New since rc.13, for when you need them:
  - `createDeferred(fn)` (rc.16):  an async memo that may lag, never lead;
    after its first answer, readers keep the old one until the new one lands, and `isPending` reports it
  - `lazyModule()` (rc.15):  `lazy()` for a module that isn't a component, preloaded and hydrated by module id
  - `onHydrationEnd(callback)` (rc.15):  public again, `@experimental`, for tests and markers
- More, as house style with this repo's examples (read once with `untrack`, `onCleanup`, load states, `<Show keyed>`,
  `useContext` needs an owner, the `ClassBuilder` exception):  WWOD §17, `agents/wwod/solid.md`.

```tsx
createEffect(
  () => count(),
  (value) => {
    list.push(value) // braces:  `(value) => list.push(value)` would return a number as the "cleanup"
  }
)

onSettled(() => {
  const id = setInterval(tick, 1000)
  return () => clearInterval(id)
})

setStore((draft) => {
  draft.user.name = "B"
})

const rows = (
  <For each={items()} keyed={(item) => item.id}>
    {(item) => <Row item={item()} />}
  </For>
)

const app = (
  // the context IS the provider
  <Todos value={createTodos()}>
    <TodoList />
  </Todos>
)

const Active = dynamic(() => (editing() ? Editor : Viewer))
```

## DOM and Spell UI elements

- `class`, not `className`;  array / object form, NEVER built class strings.  No `classList`.
- Attributes are HTML:  lowercase built-in names, boolean = presence.
  - The 1.x forms are COMPILE ERRORS since rc.17, on native elements and dashed tags alike:
    `on:`, `oncapture:`, `attr:`, `bool:`, `use:`, `classList`.  The message names the 2.0 replacement.
- On a tag with a dash, Solid sets a plain prop with `setAttribute(name, value)`, the value as it is.
  - On OUR elements that's enough:  a function or object reaches the element as itself (`options={[...]}`),
    through `spell/element`'s `RichAttributes`;  text stays an attribute.
  - On anyone else's, the browser turns it into text:  rich data there is `prop:options={...}`.
  - a valueless `prop:active` is `prop:active={true}` (rc.17;  before, it was dropped)
- Solid clones a dashed tag's template with `document.importNode()`:
  a DEFINED custom element is upgraded BEFORE Solid sets its props, an undefined one isn't.
  - `<ui-root>` defines every Spell UI tag up front (epic `solid-17` P7), so ours are always defined:
    PENDING (`:state(pending)`) until their family loads, then `:state(ready)` once drawn.
  - "Its family has loaded" is `E.DOMElement.isAttached(tag)` / `whenAttached(tag)`, NEVER `:defined`.
- Events:
  - `onClick` etc. are camelCase, delegated per render root.  The binding is NOT reactive:  put the choice inside
    the handler.
  - ONLY `on` + an UPPERCASE letter is an event (rc.14).
    Lowercase `onclick={fn}` is a plain attribute:  dev warns `LOWERCASE_EVENT_ATTRIBUTE`
  - `onChange` is the native change event -- use `onInput` per keystroke
  - the event's name is the rest, LOWERCASED:  `onUIChange` listens for `uichange`, NOT `ui-change`
    - so on OUR elements (`ui-*`, `epic-*` ...), write the event's own name after `on-`:  `on-ui-change={f}`
      - our elements take it in their own `setAttribute()` (`spell/element`'s `RichAttributes`, epic `solid-17`)
      - data the same way, a plain prop:  `options={[...]}` arrives as the array itself;  no `prop:`
      - Solid's dev build warns `LOWERCASE_EVENT_ATTRIBUTE` once per such name:  harmless, but the editor's console
        must stay clean (Owen, 2026-11-14, epic `editor` I98), so the editor's code, and the Spell UI elements
        it draws, listen with a ref instead:  the app's `ref={on("ui-changed", f)}`, a component's
        `ref={(menu) => menu.addEventListener("ui-choosing", ...)}`
    - any other element's hyphenated event:  a ref directive (below)
  - native options (capture, passive):  a ref directive too
- Form inputs:  `value={x()}` writes the input only when its binding re-runs,
  and a change to ANY other dynamic attribute in the same template re-runs it.
  - so typed text can be overwritten:  dev warns `UNCOMMITTED_INPUT_OVERWRITTEN` (rc.17)
  - keep typing in a draft signal (`onInput`), commit on `onChange` / submit
  - a handler that rejects input writes the accepted value back, as an unchanged signal won't revert the DOM:
    `e.currentTarget.value = next`, NOT `equals: false`
  - uncontrolled:  `defaultValue` / `defaultChecked`
- Refs are callbacks or directive factories, composable as arrays.  No `.current`, no `forwardRef`.  Ref callbacks
  are unowned -- create effects in the factory, not the callback.
  - Since 2.0.4 a ref callback that makes an effect, a memo or an `onCleanup` THROWS in dev:  make it in the factory
    that returns the ref (the component body), and return nothing from the callback.
- `render(() => <App />, el)` returns `dispose`.  A ShadowRoot works as the container.
- `<Portal>` defaults to `document.body`:  inside a shadow root ALWAYS pass `mount`.
- JSX types for `<ui-*>`:  Spell UI's, exact, generated from its vocabularies:
  `import type {} from "spell/ui/jsx"` once in the program.
  - A tag of your own:  augment `"@solidjs/web/types/jsx.js"`, NOT `"@solidjs/web"` (which only re-exports `JSX`).
- Spell UI controllers keep their state in REACTIVE MEMBERS, not bare signals
  (the element framework's `Reactive.ts`, `spell/element`;  P14):  a record per instance, a TRACKER per member, and
  `@derived` as the trackers' `Derived` (one engine with spell's since epic `solid-2-final` P26).
  So `this.x = v;  this.x` is fresh with no `flush()`;  Solid listeners re-run on each tracker's signal, staged as usual.
  - a member's write tells Solid at once, inside a render too;  the trackers' guard skips a computation's second
    write to one member before things settle
  - a Solid listener of a `@derived` hears of a change a microtask later (its check):  tests and imperative code
    flush with `flushTrackers()` (`E.flushTrackers()`), never Solid's bare `flush()`
  - `E.Cell`, a Solid signal in a box, is gone (P26):  an `@E.state` member instead
  Rules:  `ui/AGENTS.md` "Solid authoring".
- Spell UI specifics (its events:  SEE `ui/AGENTS.md` "UI rules"):
  - never write a bare string attribute in JSX (`<ui-toast icon>` requests `true.js`):  write `icon=""`
  - glyphs must be emitted by the build
  - many hosts are `display: contents`

```tsx
const on = (type: string, handler: (event: Event) => void, options?: AddEventListenerOptions) => (el: Element) =>
  el.addEventListener(type, handler, options)

const row = <li class={["todo", props.class, { done: done(), error: !!error() }]} />

const picker = (
  <ui-dropdown
    value={selected()}
    options={projects()}
    on-ui-change={(event: CustomEvent<{ value: string }>) => setSelected(event.detail.value)}
  />
)

const modal = (
  <Portal mount={shadowRoot}>
    <Modal />
  </Portal>
)
```

## Hyperscript (`@solidjs/h`, what compiled javascript draws with)

- Nothing is reactive unless it's a FUNCTION.
- `h()` returns a thunk:  `render(() => h(App), el)`.  Fragments are arrays.
  - its type is `HyperElement`, the thunk alone (rc.17):  it was a union with `ExpandableNode[]`
  - so a cast to `JSX.Element` needs `as unknown as JSX.Element`
- A function on a lowercase `onclick` is wrapped in a getter, like any attribute (rc.14):
  only `onXxx` and `ref` are exempt.
  - core's `h()` (compiled javascript's) hands an `on-*` function on a dashed tag to the element by a ref instead
    (`withElementListeners()`):  the element still gets it through `setAttribute()`, and Solid logs no
    `LOWERCASE_EVENT_ATTRIBUTE`
- ARITY TRAP:  on a COMPONENT, a zero-arg function prop becomes a getter.  Handlers MUST take a parameter:
  `onPick: e => go()`, never `onPick: () => go()`.  Element `on*` props and `ref` are exempt.
- It imports `@solidjs/web` by bare specifier:  keep it inside bundled code, never in blob-loaded compiled spell.
  `spell-runtime.js` gets it from `spell-solid.js` (`sharedFiles()`), which re-exports `h`.

```ts
h("div", { id: () => props.id, class: "row" }, () => first() + " " + last(), h(Child, { name: () => name() }))

h(Picker, { onPick: (event: Event) => go() }) // callback:  takes a parameter
h(Picker, { onPick: () => go() }) // WRONG:  becomes a getter, passes go()'s result
```

## Testing

- `flush()` after any write or event, before asserting (`core.flush()` for spell state).
  `await resolve(() => x())` for async.
- Under Node, `@solidjs/web` resolves to the SERVER build (no DOM `render`):  component tests need the
  `browser` + `development` conditions plus jsdom or vitest browser mode.  An SSR test project needs its own `solid()`.
  - `@solidjs/vite-plugin` next.51 no longer sets Vitest's `environment: "jsdom"`:  a project that needs jsdom says so
  - it appends `export const $$moduleUrl` to every module it transforms for SSR, Vitest's node projects too:
    a test listing a module's exports sees it
  - `app` runs both, a node project and a browser one (Vitest browser mode, chromium through Playwright):  SEE
    `app/AGENTS.md` "Overview".
  - `app`'s component tests `render()` from `@solidjs/web` into a fixture and `await uiReady` for the `<ui-*>` tags.
    `@solidjs/testing-library@next` (1.0.0-beta.3) exists but isn't installed.
- Solid's warnings fail a test:  `SolidDiagnostics` (`spell/test-helpers/SolidDiagnostics`, on Solid's
  `@solidjs/diagnostics`, a dev dependency;  epic `solid-2-final` P22).
  - the element, Spell UI and app browser projects watch EVERY test (`spell/test-helpers/watchSolid.ts` in their
    `setupFiles`):  a warning fails it with its code, where, Solid's fix and its docs page
  - a test that warns on purpose says so:  `SolidDiagnostics.allowInThisTest("LOWERCASE_EVENT_ATTRIBUTE")`
  - one mistake in steps that may warn of others:  `await SolidDiagnostics.expectNone(steps, { only: [code] })`
  - re-run budgets:  `await SolidDiagnostics.expectRerunBudget(steps, max)` (a `<ui-input>` keystroke, a Solitaire move)
  - never read `OBSERVE.diagnostics` in a test yourself
- Reactive semantics this repo depends on are pinned as vitest cases:  `util`'s `reactive/trackers.test.ts` and
  `decorators.test.ts` (trackers, no Solid), `app`'s `solid/trackersOnSolid.browser.test.tsx` (Solid's client build:
  staging, holds, trackers' signals), the timing tests (`trackerTiming`, core's and the app's:  what programs see,
  step by step, and engine-b's ten loop checks;  `spell/test-helpers/InOrder` plays clicks and answers in a set order), `core`'s `drawing.test.ts` and `app`'s `src/runner/runner.browser.test.tsx` (compiled
  spell drawing:  live values, the error boundary, `<For>` keeping nodes).  The `solid/experiments/*` scripts stay, to
  re-measure.

```tsx
fireEvent.click(button)
flush()
expect(button.textContent).toBe("Clicks: 1")
```

## Renames and removals (1.x -> 2.0)

- `Suspense` -> `Loading`;  `ErrorBoundary` -> `Errored`;  `SuspenseList` -> `Reveal`;  `Index` -> `<For keyed={false}>`
- `mergeProps` / `splitProps` -> `merge` / `omit`;  `unwrap` -> `snapshot`;  `getListener` -> `getObserver`
- `onMount` -> `onSettled`;  `createSelector` -> `createProjection`;  `<Dynamic>` -> `dynamic()`
- `createResource` -> async `createMemo` + `<Loading>`;  `startTransition` -> automatic holds + `isPending`
- `batch`, `createComputed`, `on()`, `produce`, `createMutable`, `from` / `observable` -> gone
- Imports:  `solid-js/web` -> `@solidjs/web`;  `solid-js/store` -> `solid-js`;  `solid-js/h` -> `@solidjs/h`;
  `vite-plugin-solid` -> `@solidjs/vite-plugin`;  router = `@solidjs/router@next`, `createRouter({ routes })`

## Router (`@solidjs/router@next`)

- `2.0.1`, the release for Solid 2.0, pinned exactly (was `2.0.0-next.44` on rc.19 to rc.21, next.41 on rc.15 and
  later, next.35 on rc.13).
  Config objects, no `<Route>` / `<A>` components.
- Since next.35:
  - params are DECODED, per segment (next.40):
    never decode them again (spell-app's `/edit/*address` stopped doing so in epic `solid-17`)
  - `action` is renamed `formAction` (the old name is an alias)
  - preloading a link's route on hover is opt-in (next.38)
- `createRouter({ routes })` once, at module scope:  the instance IS the provider;  its render-prop child is the root
  layout, which stays mounted.
- It ships Solid JSX SOURCE (`dist/*.jsx`):  the bundler's Solid plugin must compile it out of `node_modules`.
- Links are plain `<a>`, taken by delegation from the WHOLE page:  `explicitLinks: true` limits it to `<a link>`.
- `useNavigate()` works only under the router:  code outside components gets it handed over by the root layout.
  A bare `history.pushState()` changes the URL, not the page.
- How the app does each of these:  SEE `app/AGENTS.md` "Overview" (Routing).
- A route whose `path` is an ARRAY stays mounted across those URLs:  read `props.params` in an effect's compute.
- Tests:  `createRouter({ routes, history: memoryHistory("/url") })` per test.

## When something breaks

- A dev diagnostic code:  read `node_modules/solid-js/skills/reactivity-diagnostics/SKILL.md` (Solid's own repair
  guide;  hoisted to the kit's root `node_modules`).
  - the same codes as data:  `solid-js`'s `diagnostics.json`;  and in `cheatsheet.html`
  - the dev console message links the code's page on docs.solidjs.com
- "Why did this re-run?" in the running editor:  its dev server answers at `/__solid/diagnostics`
  (the Solid plugin's `diagnostics`, `vite dev` only;  epic `solid-2-final` P22), once the editor's page is open.
  - `curl -X POST <editor>/__solid/diagnostics -d '{"method":"begin"}'`, do the thing in the page, then
    `{"method":"whyDidRun","params":{"name":"<scope>"}}`, `{"method":"costs"}`, `{"method":"end"}`
  - how an agent works with it:  `node_modules/@solidjs/diagnostics/skills/agent-loops/SKILL.md`
- `PRIMITIVE_IN_EFFECT_CALLBACK` thrown from a `connectedCallback()` or a prop read:
  SEE "Effects" above (rc.17).
- Nothing updates after an error:  the scheduler halted -- find the first thrown error, not the last symptom.
- A value reads stale right after a write:  that's staging -- use a tracker, or `flush()` in tests.
- A write is invisible even after `flush()`:  it's entangled with a held async write in the same batch.
- A reader of a derived value didn't update in a test:  derived checks run on a microtask -- `core.flush()`.
