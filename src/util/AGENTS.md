# AGENTS.md

This file provides guidance to AI coding agents (Claude Code, Codex, and others)
when working with code in the kit's `src/util/` (`spell/util`).

**READ the kit's [AGENTS.md](../../AGENTS.md) and [WWOD](../../agents/wwod/WWOD.md) FIRST:**
the kit's layout, and the house style every repo shares.
Only what's local is below;  a section named like a WWOD rule extends it.

## Overview

- `src/util/` (`spell/util`, from the kit and every other repo):
  the small GENERIC helpers more than one package uses.
  - `decorators.ts`:
    - `@proto`:  the standard-decorator for class defaults
    - `@protoMerged`:  for a settings object whose keys merge down the class chain
    - `@lazy`:  a getter made on first read, then kept
    - `@once`:  a method run once, its result kept (e.g. a loader's promise)
    - `forget(object, "name")`:  drops what either of those two kept, for a `reset()`
    - `@resets("name")`, on an accessor:  each write to it drops that kept value too
      - e.g. `@E.resets("load") static accessor url`
  - `class.ts` -- `hasOwnProp` ...
  - `string.ts` -- case conversion, `numberToWord`, `suggest`;
    and the small text helpers every repo wrote by hand (epic `coherence` I4):
    - `slug(text, { as, fallback })`:  an id's slug (accents and apostrophes dropped), or GitHub's heading anchor
      (`as: "github"`, accented letters kept)
    - `withoutAccents(text, { keep })`, `escapeRegExp()`, `escapeHTML()`, `dedent()`, `indented(text, indent)`
  - `number.ts` -- `clamp()`, and `kb()`:  a size in KB, of 1024 bytes
  - `hash.ts` -- `textHash()`, `stableHash()`:  a hash of text, or of any JSON value its keys in any order, the same in a
    page and in node, synchronous (epic `solid-2-final` P15:  what names a drawing on the page server and in a page);
    by file, in no barrel of Spell UI's
  - `LoadOnce.ts` -- a load per key, every caller the same promise, with a choice of what a failure does;
    `LoadOnce.abortable()` ends one caller's wait (Spell UI's and the places', moved down by epic `data`, J12)
  - `MostRecent.ts` -- the most recent N things used, newest first, the oldest let go with a callback
    (epic `solid-2-final` P10):  the editor's last projects kept whole;  the last pages drawn (P13)
  - `time.ts` -- LOCAL dates and times (epic `coherence` I5):  `localDate()`, `clockTime()`, `compactTime()`,
    `localTime()` / `localMinutes()` with the offset, `localMidnight()`
    - never `toISOString().slice(0, 10)` for a day:  that's the UTC date, tomorrow in California from 5pm
  - `color.ts` -- colour maths (epic `coherence` I13):  OKLCH <-> sRGB, fitting into sRGB (`clipped()`,
    `toGamut()`), luminance, contrast;  one shape each (`Rgb`, `Oklch`), hex in and out
  - `timing.ts` -- when to run something (epic `coherence` P19, from `spell/element`, which re-exports it):
    `afterSolidUpdate()`, `beforeNextPaint()`, `soon()` (`soonEvenHidden()`:  never held back in a hidden tab),
    `letBrowserIn()`, `after()`, `every()`, `whenIdle()` (the ONE idle wait, epic `solid-2-final` P13);
    and waiting:  `waitUntil()`, `within()`
  - `HeldMap.ts` -- a `Map` that can let go of a value:  held weakly then, found again while something else holds it
    (epic `data` P59:  the places' rows and the things read from them)
  - `polling.ts` -- `pollWhileVisible()`, on `every()`:  the ONE way to poll;  a page shown again looks only if its
    time came while it was hidden (epic `data` P59).  Taken by file, in no barrel
    - and `watchServerFiles()`, the ONE watch of every page, which refreshes:
      - when the page server says a file changed (`spell-server:changed`)
      - when the page shows, and on a poll
      - held off while the server is down
      - who:  spell-epic's `ServerLink.watch()` wraps it;  the editor's open file
  - `addressPattern.ts` -- the ONE grammar for an address with parameters (`/films/:film`, `:rest*`, `:section?`):
    `compilePattern()` matches one, `filledPattern()` writes one;  the server's router and a running Spell site
    both match with it (epic `mockup` P2).  Taken by file, in no barrel
  - `AddressRoutes.ts` -- the ONE core of the client routers (epic `solid-2-final` P32):  a route for an address
    (`match()`, on `addressPattern`), the clicks on a link a router takes over (`linkClicked()`), and a link's load ahead
    on hover (`aheadOfLinks()`, on `LoadOnce.ahead()`);  a running site's pages, the Spell UI site's router and the
    editor's link handlers use it.  Taken by file, in no barrel
    - and the ONE rule for a site link's `href` (`siteHref()`, epic `spell-main` I9):  a site's own address under its
      host's link base (`SiteHost.linkBase`, the frame's `data-link-base`):  `/run/<project>/hardware/systems` in the
      editor's Run, `/preview/<project>/...` in Preview, so a new tab or a copied link goes there;  a click takes the
      base off again (`siteAddressOf()`).  Every Spell UI element's link (`UIComponent.linkTo`) and the site nav use it
  - `SiteNavigation.ts` -- the ONE way a client router owns the browser's history (epic `solid-2-final` P40):  the
    Navigation API's `navigate` taken over (`intercept()`) where the browser has it, the History API elsewhere;
    `go()`, Back and Forward, each step's scroll kept, `loadInFull()`.  The Spell UI site's router is on it.
    Taken by file, in no barrel
  - `PerfTracks.ts` -- Spell's tracks in Chrome's Performance panel (epic `solid-2-final` P39):  each place read and
    write sent (`Places`), each person's action (`Actions`), a span of its own in a "Spell" group, in a dev build;
    the host hands in Solid's `enablePerformanceTracks()` (`takeSolidTracks()`), so Solid's tracks sit beside them.
    Taken by file, in no barrel
  - `ReconnectingSocket.ts` -- a websocket that comes back (epic `data` P8):  Spell UI's `ThemePreference`, `LiveRoomPlace` and `AtProtoPlace` are on it.
    Taken by file, in no barrel.  NOT `spell/server`'s `liveClient`, sent to pages as one function's text, which can import nothing
    - Its base, `Reconnecting`, is ANY connection that comes back, from an opener it's handed (epic `data` P63):
      the places' change streams (`spell/places/streamReaders`) and the Python page's socket are on it, waiting by
      `backoffFor()`:  ONE backoff, no other copy
  - `retrying.ts` -- `retryAfter()`, `backoffFor()`:  how long to wait before asking a server again.
    Taken by file, in no barrel
  - `thisMachine.ts` -- `isThisMachine(host, { exact })`:  the ONE check that a host is this machine's (`127.x`,
    `localhost`, `*.localhost`, `[::1]`;  `exact`:  only `127.0.0.1`, `localhost`, `[::1]`).  Taken by file, in no barrel
  - `Api.ts` -- requests with URL templates, combined abort signals, a newer one replacing an older (`UI.api`, and the
    places';  moved down from Spell UI by epic `data` P4);  on `fetching.ts`, `fetchOk()` and what `Api` throws.
    Taken by file, `spell/util/Api`, in no barrel
  - `string.ts`, `number.ts`, `time.ts`, `color.ts` and `timing.ts` import nothing, so plain `node` loads them too,
    with their extension (`spell/util/time.ts`)
  - `measures/` -- numbers with units (epic `language` P23, P24):  `Dimension` converts a measure and writes it for
    people, from the table compiled from Spell's `dimensions.spell` (`dimensions.generated.ts`, the parser's
    `yarn core:gen:templates`);  `MeasureSystem`, how the reader measures, metric or US:  their choice
    (`spell-site:units`), else their region's;  `CalendarSettings`, how they read dates (epic `language` P63):  their
    region, first day of the week (`spell-site:week-start`), clock (`spell-site:clock`) and weekend.  Taken by file, in
    no barrel:  the core and `<ui-dimension>` use them
  - `SparkValues.ts` -- the numbers a sparkline draws (epic `ui-chart` P3):  read from text (`"12 18 - 22"`, a word
    that's no number a gap) or a list, their range (own, from zero, or given;  shared across a table column), their
    facts (first, last, highest, lowest, wins), and their plain-text twin in blocks (`▁▂▃▅▇`).  Imports nothing;
    taken by file, in no barrel:  `<ui-sparkline>`, `<ui-table>`'s sparkline columns, and Spell's words to come
  - `dom.ts` -- shadow-aware traversal, `NodeType`, `byDocumentOrder`, `isBrowser`, `nextFrame`,
    `cssSecondsFor()` (a CSS time property in seconds, the hover delay's reading),
    `copyText()` (the clipboard, with the fallback VS Code's side bar needs)
  - `util.types.ts` -- `Constructor`, `AbstractClass`, `Prettify`
  - `platform.ts` -- which device the page is on, `phone`, `tablet` or `desktop` (epic `mockup` T53):
    `PLATFORM_QUERIES`, the ONE place that decides it, three media queries;  `currentPlatform()`, `isOnPlatform()`,
    `onPlatformChange()`, `platformsIn()` (the shared `on-platform`'s list), and `canCaptureScreen()`.  Taken by file, in no barrel:
    `spell/element`'s `UIComponent` and Spell UI's `UI.browser.platform` use it, and `reset.css` repeats its queries
- It sits UNDER every other package, and imports NONE of them.
  - `spell-ui` is published, and bundles what it imports from here (its `.d.ts` files inline it).
  - So nothing spell-specific may land here.
- What does NOT belong:
  - anything spell-specific
  - anything needing a dependency Spell UI doesn't already have (`pluralize`, CommonJS `lodash` ...):
    it goes in `spell/`, never beside the generic files
  - anything only ONE package uses:
    - Spell UI's `core.ts` re-exports its `spell/ui/util` wholesale, which imports every GENERIC file here
    - so each lands in Spell UI's `core` bundle (`yarn measure`), used or not
  - when in doubt, leave it in the package
- Commands:  the kit's, at its root (`yarn kit:review`, `kit:ts`, `kit:lint`, `kit:format`, `kit:test`).
  - Its tests alone:  `yarn vp test run --project util --project util:node`, at the kit's root.
  - The tests:  a real browser (chromium) for the generic files;  node for `spell/`, `reactive/` and `node/`.
- Barrel only, as WWOD §4 › "The barrel, from another sub-system" says, with ONE exception here:
  [ui's util barrel](../../ui/src/util/index.ts) imports the generic files one by one
  (`spell/util/class` ...).
  - Why:  so spell's utilities never reach `ui`'s bundles or published declarations.
  - Spell UI keeps its own util barrel (`spell/ui/util`) for package-specific helpers.

## Node-only helpers (`node/`)

- Generic helpers that need node:  imported by deep path, NEVER through a barrel, so no browser code pulls them in.
- [json5.ts](node/json5.ts):  JSON5 written with its comments kept, by editing the text in place (`Json5Editor`).
  - `json5Edited()`, `keepingComments()`, `readJSON5File()`
  - `spell/util/node/json5`.
  - The kit's node program checks it (`tsconfig.node.json`), not the browser-safe one.
  - Moved here from the assembler (epic `repo-split` P1):  util is the bottom of the stack,
    and ui's tools, app, brand, spaces, spell-epic and the server's `DataFile` use it.
  - Its tests run in node (the kit's `vitest.config.ts`, project `util:node`).
- [timing.ts](node/timing.ts):  `waitUntilSync(read, { timeout, every })`, `waitUntil()`'s BLOCKING twin (epic `coherence` P27).
  - On `Atomics.wait()`, which throws on a browser page's main thread:  so here, never beside `waitUntil()` in
    `timing.ts`, which the browser bundles hold.
  - For code that must stay synchronous:  `FileLock.run()`, `CheckoutServers`' stop;  everything else `await`s `waitUntil()`.
  - `spell/util/node/timing`;  plain `node` loads it too, as `spell/util/node/timing.ts`.
- [findUp.ts](node/findUp.ts):  `findUp(from, marker or test)`, the nearest folder at or above `from` that holds
  `marker` (a path from it) or that the test says yes to;  `undefined` up to the disk's root (epic `coherence` P29).
  - The ONE walk up the folders:  a checkout, the kit, a package, an install, a project, a tool in `node_modules`.
  - `spell/util/node/findUp`;  plain `node` loads it too:  it imports nothing of ours (the toolchain, the hooks).
- [typescript.ts](node/typescript.ts):  the ONE reader of our JavaScript and TypeScript (epic `coherence` P26),
  on oxc's parser, the one Vite+ ships.
  - `readTypeScript(file, text)`:  its tree, its comments, its imports (oxc's own list), and `docstringOf(node)`;
    `walk(node, visit)` over any node
  - `spell/util/node/typescript`;  plain `node` loads it too, as `spell/util/node/typescript.ts` (`epic pages fuss`,
    the pack build):  it imports nothing of ours
  - OFFSETS only, never line numbers:  util sits under the parser, whose `P.positionForOffset()` turns one into a line
  - Its users:  the catalog's "Our TypeScript, read" ([catalog.md](../../agents/coherence/catalog.md)).
  - Its tests run in node too:  a `//` in JSX text, a regex and a template string are no comment.

## Spell's utilities (`spell/`)

- Spell's own utilities, flattened into the `spell/util` barrel LAST:
  - lodash and string helpers
  - `Observable` / `Derivative` / `Loadable`, `Task` / `TaskList`
  - `$fetch`, `Logger`, `assert` / `die`
  - `safelyCall()` / `safelyCallAll()`, `makeErrorWrapper()`, `setDebugGlobal()` ([safely.ts](spell/safely.ts)):
    WWOD §5's and §19's helpers, written when coherence found WWOD naming them and no repo having them (its I2)
  - DOM helpers
- The bottom of the spell chain:  every spell-family package may import it, and it imports nothing above it.
  - Formerly the package `spell-util`.
  - A sub-folder, not loose files:
    - its `string.ts` and `DOM.ts` would clash with the generic ones a folder up (macOS is case-insensitive)
    - and nothing in `ui` may import it
  - Its dependencies (lodash, pluralize ...) are the kit's own, in its root `package.json`.
    - Spell UI bundles none of them:  `yarn measure` and `yarn smoke` (declarations) prove it.
- Files in `spell/` import the generic helpers by deep path (`spell/util/class`).
  - NEVER the `spell/util` barrel:  it re-exports this folder, so that's a cycle.
- NOTE: [ResponseErrors.ts](spell/ResponseErrors.ts) is deliberately NOT in [the folder's barrel](spell/index.ts):
  its header says why.
- Spell's layer of reactivity:  `Observable`, and [spellDecorators.ts](spell/spellDecorators.ts) (`@thing`).
  - The engine under it is `reactive/` (below).
- Tests:
  - they live in the kit's [tests/util/](../../tests/util/), at the same paths as the code (`tests/util/spell/...`)
  - the generic ones run in a real browser (project `util`)
  - `spell/**`, `reactive/**` and `node/**` run in node (project `util:node`)
  - the kit's `vitest.config.ts` makes those two projects

## The reactive engine (`reactive/`)

- `spell/util/reactive`:  the ONE reactive engine every reactive class shares (epic `output-targets` P10, Q20).
  - Flattened into the `spell/util` barrel too.
  - TRACKERS:  `trackers.ts` (the page-wide context, tracking, `flushTrackers()`), `Tracker`, `Derived`, `Reaction`
  - the records, [extend.ts](reactive/extend.ts):
    - `getProp` / `setProp`, `getState` / `setState`, `derive()`
    - `typedJSON()`:  an object's props, its class's name first, `"$type"` (what a spell object's JSON says)
  - `Schema`:  per-class prop types
  - the decorators, [decorators.ts](reactive/decorators.ts):  `@prop`, `@state`, `@derived`
    - `{ equals }` on the last two
    - the same names and options as Spell UI's `Reactive.ts`
  - `whileOnlyShowing()`, in `trackers.ts`:  a read that follows a value without needing it, an element mirroring its thing.
  - Solid, in `trackers.ts` (epic `solid-2-final` P25):
    - `useSolid()`:  the page's Solid, handed in once by the host (the app, a runner, `<spell-viewer>`):
      util never imports Solid.  Each tracker then keeps a value-less Solid signal, which Solid follows natively.
    - the guard:  `guardedDrawing()` (a drawing never wakes itself) and `refusesWrite()` (a computation's second write
      to one tracker before things settle is skipped)
  - `observe()`, in `Reaction.ts`:  a plain function re-run as what it read changes
  - Nested JSON, in `Nested.ts` (epic `solid-2-final` P28):  a plain object or array a reactive class's prop holds,
    read through a proxy on trackers;  only for a class that says so (`nestedIsReactiveIn()`:  core's `Thing`)
    - `markRaw()` keeps a value plain;  `rawOf()` is what's behind a proxy;  `onNestedWrite()` tells the owner
  - `Steps`, in `Steps.ts` (epic `solid-2-final` P27):  a function that waits, as a generator, each wait a `yield`;
    a promise to everyone else.  `Steps.held()` runs steps inside the page's Solid `action()` (handed in by
    `useSolid()`), so their writes reach the screen together when they end;  core's actions are steps
    - while a held run runs, a Solid reader running for another reason reads what it changed as it was
      (`heldBefore()`, `trackers.ts`):  one check of `null` in `getProp()` / `getState()` otherwise
    - `isScreenHeld()`, in `trackers.ts`:  is a held run holding the screen now?  For code that measures the page,
      e.g. app's `Glides` waiting to see where a moved card lands (epic `solid-2-final` P33)
- GENERIC, like the files beside `index.ts`:  no lodash, no Solid, nothing spell-specific.
  - So `spell/element` imports it file by file (`trackers`, `Tracker`, `Derived`):  Spell UI's reactive members are
    trackers since epic `solid-2-final` P26, one engine with spell's.
- Its files import each other as peers.
  - Spell's utilities (`spell/`) import it as `spell/util/reactive`, never through the barrel.
- It's Solid work:  READ [the Solid 2 rules](../../agents/solid/solid-2.md) IN FULL first.

## Kept values (`persist/`)

- `spell/util/persist`:  what an app keeps for people (epic `prefs-and-undo`):
  preferences across visits, and the history they undo and redo.
  - Flattened into the `spell/util` barrel too.
  - [PrefStore](persist/PrefStore.ts):  one app's preferences.
    - every key `<store>:<key>`, e.g. `spell-site:scheme`
    - values as text people can read, e.g. `dark` ([values.ts](persist/values.ts))
  - `PrefPlace`:  where a store keeps them.
    - quick:  the browser's storage (`StoragePlace`), or memory (`MemoryStorage`)
    - waited on (`WaitedOnPlace`):
      - `DatabasePlace`:  the browser's IndexedDB, one database for the site, `spell-prefs`
      - `ServerPlace`:  the page server's `/api/prefs`, which spell-app's spaces answer, in the person's space
      - the protocol's types:  [persist.types.ts](persist/persist.types.ts)
  - [ColorScheme](persist/ColorScheme.ts):  the light / dark choice, on `PrefStore` (epic `coherence` P12, C16).
    - ONE key for every Spell site (`spell-site:scheme`), its old keys moved over once
    - shown as `ui-light` / `ui-dark` on `<html>` and inline `color-scheme`;  follows the OS and other tabs
    - ONE dark-mode query, `DARK_QUERY`, in [persist.types.ts](persist/persist.types.ts):
      the kit's site header, Spell UI's `ThemePreference` and runtime, and the editor's code colours read it
  - [UndoStack](persist/UndoStack.ts):  undo and redo, with transactions and folding.
    - a transaction:  one step for everything an action does, waits included
    - its records say how to undo themselves, so it knows nothing of what's kept
    - On the reactive engine (`spell/util/reactive`), for its live titles:  the folder's one import from outside it.
- GENERIC, like the files beside `index.ts`:  nothing spell-specific,
  except `ColorScheme`'s key and classes:  the one choice every Spell site shares, kept by both the kit and Spell UI.
  - The pref store imports nothing from outside the folder.
  - NOT in Spell UI's util barrel:  in its `core` bundle it cost every page 1.9 kB (`yarn measure`, 2026-10-24).
    Spell UI's files that keep preferences import `spell/util/persist/PrefStore` (or `ColorScheme`) by file.
- Its files import each other as peers.
- Its tests run in a real browser (project `util`):  they use the browser's own storage.
- Every key a plain script also reads (a page's inline `<head>` script, the live-reload client) is written
  byte for byte as before:  a store's name is the key's part before its first colon.

## Where data lives:  not here

- `spell/places`, a folder of the kit's own since epic `data` P39:  [its AGENTS.md](../places/AGENTS.md).
  - It sits on util:  nothing here imports it.

## Decorators

As WWOD §12, plus:

- The kit's Vitest config uses the `standardDecorators()` plugin, so `decorators.test.ts` runs lowered decorators.
- Every other package that compiles this source (`ui`'s build, its docs site, `spell`) already runs that plugin.

## Types / Exports

As WWOD §8.
The barrel has no self-namespace:  helpers are imported by name.

## Imports

As WWOD §4:  `spell/util/...`, this folder's files too;  same-folder peers `./peer`.
Files in THIS folder import each other as direct peers (`./class`).
