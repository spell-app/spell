# AGENTS.md

This file guides AI coding agents (Claude Code, Codex, and others) working in this folder:
the core, `spell/parser/core` (its `src/core/`).

**READ the parser folder's [AGENTS.md](../../AGENTS.md) and [WWOD](../../agents/wwod/WWOD.md) FIRST:**
the folder's layout, and the house style every folder shares.
Only what's local is below;  a section named like a WWOD rule extends it.

## Overview

- The runtime compiled spell runs on, `spell/parser/core` (`SC`):
  - the core classes, collections, `Thing` registry
  - console, assertions
  - `core.scopes.js`
  - Compiled programs link against a bundled copy of it, `spell-runtime.js`, NOT this source directly.
- Its Python twin is `spell_core`, what spell compiled to Python imports ("The Python core", below).
- [core.scopes.js](core.scopes.js) is GENERATED:  the built-in types' docs, for pages with no parser.
  - Built from spell's table of built-in types, `BUILT_IN_TYPE_TABLE` ([builtinTypes.ts](../spell/builtinTypes.ts)).
  - By `yarn lsp:scopes --builtins`, in the app folder.
  - NEVER edit it by hand:  edit the table, run that.
- [core.declarations.json5](core.declarations.json5) is GENERATED too:
  the core's method list, what another target's core must have (Python's `spell_core`, say).
  - Read from the running core by [`coreDeclarations()`](coreDeclarations.ts).
  - Each name's `section` and `description` come from the lead of its docstring, in the module's source.
    - They're what [the core reference page](../../../spell.epics/guides/targets/core-reference.html) shows
      (epic `python-target` P29).
    - A name with no docstring fails `coreDeclarations.test.ts`.
  - Written by `yarn core:gen:declarations` ([writeCoreDeclarations.ts](writeCoreDeclarations.ts)).
  - [coreDeclarations.test.ts](../../tests/core/coreDeclarations.test.ts) fails until you run it,
    after adding, renaming or removing anything on `core`.
  - Python's [test_core_declarations.py](../../tests/py/core/tests/test_core_declarations.py) checks `spell_core`
    against it:  a new name fails there too,
    until it's ported or listed in py's [not_ported_yet.json5](../py/core/not_ported_yet.json5).
  - So does the React writer's `reactNotPortedYet.test.ts`:  a new name fails until it's written as plain TypeScript
    (`ReactValues`), or listed in [reactNotPortedYet.json5](../parser/writers/reactNotPortedYet.json5).
- [templates/](templates/) holds spell's built-in TEMPLATES, written in spell, e.g. [TwoSidedView.spell](templates/TwoSidedView.spell)
  and its Spanish twin (epic `elemental-spell` Q71).
  - Compiled ONCE by `yarn core:gen:templates`:  each one's class is GENERATED, [classes/TwoSidedView.ts](classes/TwoSidedView.ts)
    and Python's `spell_core/two_sided_view.py`.  NEVER edit those:  edit the template, run that.
  - Its words for the parser:  spell's `loadBuiltInTemplates()`, from the declarations the same run writes.
  - The generator is spell's ([builtInTemplateFiles.ts](../spell/node/builtInTemplateFiles.ts)):  core never imports
    spell, the templates are data here.
- Dates are [dates.ts](dates.ts)'s (epic `language` P63):  a date's parts and names, the time zone, two digits, how
  long ago, working with dates;  and [string.ts](string.ts)'s formats (`short date` ...).
  - Names in the PROGRAM's language (`core.message("language")`);  formats in the PERSON's region, first day of the
    week and clock:  the kit's `CalendarSettings` (`spell/util/measures/CalendarSettings`), their choice else their
    region's.  `Intl` does every word.
  - A duration is a number of seconds there:  the compiler converts a measure in another unit first.
- [dimensions/](dimensions/) holds spell's built-in DIMENSIONS, kinds of measure and their units, written in spell:
  [dimensions.spell](dimensions/dimensions.spell) and its Spanish twin (epic `language` P23).
  - Compiled by the same `yarn core:gen:templates` into the kit's `spell/util/measures/dimensions.generated.ts`
    (what [dimensions.ts](dimensions.ts), Spell UI and the compiler read) and Python's `spell_core/dimensions_generated.py`.
    NEVER edit those:  edit the source, run that.
- Sounds and videos are [media.ts](media.ts)'s (epic `data` T145, epic `language` P65):  one player per sound or video,
  a named one found by its name (`core.mediaNamed()`), played with its speed, start, volume and looping, a video where
  it's drawn or in a window (Spell UI's `ui-modal`, by its tag), each named one sending its events by `trigger()`.
- Random numbers come from the core's own generator, [`ParkMiller`](ParkMiller.ts), NEVER `Math.random()`:
  - `core.seedRandom(n)` makes everything random after it repeat;  unseeded, each run differs.
  - `core.shuffled()` is lodash's shuffle, step for step.
  - Python's core deals the same from the same seed:
    both read [seededRandom.expected.json5](../../tests/core/seededRandom.expected.json5) in their tests.
- Positions count from where a project's lists start:  1, spell's own, or 0 (the project file's `"listsStartAt": 0`).
  - The helpers that convert:  [positions.ts](positions.ts), used by `List` and the collection helpers.
  - Negative positions count from the end either way:  `-1` is the last item.
- The console sends a DUMP (a thing, a spell list ...) through `core.console.printDump()`:
  the page's console by default, stderr under `spell run`.
- An action that waits runs as STEPS (epic `solid-2-final` P27):  compiled spell writes it as a generator, each wait a
  `yield`, `dealTheCards() { return core.steps(this, function* dealTheCards() { ... yield core.pauseFor(20, "msec") ... }) }`.
  - `Steps` is the kit's (`spell/util/reactive/Steps`):  it starts at once, as `async` would, and is a promise to
    whatever waits for it;  `yield` of other steps runs them as part of these.
  - A person's action is HELD where the queue runs it (`ActionQueue`), and the opening's steps where `core.holdWhile()`
    runs them:  from its first wait on it runs inside the page's Solid `action()`, so what it changes reaches the
    screen together when it ends, never a half-loaded board.
    - What it changes before its first wait shows at once:  clear the box, close the menu (TLDR 5).
    - A `pause` lets the screen catch up (`core.pauseFor()` calls `showNow()`, epic `solid-2-final` J100):
      Solitaire's deal shows card by card.  A wait for data (a place, a fetch, a promise) stays held.
    - The program reads its own changes at once all the way:  the record is the truth (epic `solid-2-final` P25).
    - A Solid reader that runs again mid-action for another reason (a theme change) reads what the action changed as
      it was (`heldBefore()`, in the trackers), so it shows no half-dealt board either.
    - Undo, places and `when it changes` hear every write as it happens, as before (`noteSetting()`).
  - Canceling is exact:  `core.cancelActions()` ends its steps at the wait they're in, their `finally` blocks running,
    and throws nothing into them later.
  - What isn't an action keeps `async`:  a drawing's read, a test;  a library's code (`ts/lib`) too.
  - A waiting getter's value (`core.waitedValue()`) is steps of its own, never an action's:  `core.waitedSteps()` goes
    on after each wait under the value's computation, so a read of a place started after a wait is held by it, and
    its pages keep coming as they're drawn (an `async` function's rest runs under none:  the read was let go at its
    first page).  A function inside it that waits stays `async`.  Python's actions stay `async` (`steps` and `waitFor` aren't ported).
  - Compiled TypeScript waits with `yield* core.waitFor(x)`, its answer typed.
  - A program compiled before P27 still runs:  its actions hand back promises, which run as before, only not held.
- The step debugger's runtime half is [stepping.ts](stepping.ts) (epic `editor` P33):  `core._stepper`, ONE `Stepper`
  per runtime copy, what a debugging build's lines ask (`P.DebugSteps`) and the editor drives.
  - It holds a line by making its action wait:  breakpoints by file and line, Continue, Step Over / Into / Out,
    and each frame's thing, inputs, values so far and callers.
  - A debugging build's actions are steps too, its lines' holds `yield frame$.held()`:  the same shape as the running
    build, but for its step lines.  While a frame is open (`isStepping`) a person's action isn't held, so each line's
    change shows as it's stepped;  Stop is the queue's exact cancel.
  - The `_` keeps it out of the core contract:  only the editor's runtime steps, so Python's core has none.
  - `resetRuntime()` forgets what it held of the last run.
- Depends only on `spell/util`.
  NEVER import `spell/parser/spell` / `spell/parser/parser`, or anything above.
- Drawing code here is Solid work:  READ [the Solid 2 rules](../../../agents/solid/solid-2.md) IN FULL first.
  - That's [drawing.ts](drawing.ts):
    - drawing a thing or a list's items:  `drawThing()`, `drawItems()`
    - the `@drawn` decorator, and the error boundary it shares with `drawThing()`
    - mounting an app, `mountApp()`
    - the `h` it exports
  - Compiled javascript draws with Solid's own `h()`, imported from `@spell/core`.
    - Since epic `output-targets` P20.
    - `h()` returns a thunk:  the error boundary makes it, once, and a throw while it's made shows the stand-in.
    - `core.element()`, what it called before, is gone (epic `output-targets` P22):
      every committed example is recompiled, and a program compiled before P20 no longer draws.
  - Every live value and every drawing is GUARDED (epic `solid-2-final` P25):  a write it makes to what it read never
    runs it again (`guardedDrawing()`, `spell/util/reactive`).
    - The core's own classes and templates draw with [liveValues.ts](liveValues.ts)'s `h`, Solid's own with each live
      value guarded:  it imports nothing of the core's, so a class needs no `drawing.ts`;  `drawing.ts`'s `h` is on it.
    - A memo or effect here that runs a program's code (an if-chain's conditions, a part, a waited value) is guarded too.
    - A drawing's SECOND write to one property before things settle is skipped, with a dev warning:  `Thing.setProp()`,
      `List.setProp()` and `List.writeItems()` ask (`refusesPropWrite()`, `refusesStateWrite()`) BEFORE `noteSetting()`
      / `noteItems()`, so undo, places and `when it changes` never hear it.
    - A change to a list never follows what it reads to place itself:  `List`'s own changes (`List.writeItems()`), and
      the collection helpers that add or remove (`placingChange()`, in [collection-core.ts](collection-core.ts)).
      Else a computation filling a NEW list would wake itself with each item, a new list each time, forever
      (epic `editor` I393).
- A PAGE's sections appear top-down as their reads answer (epic `solid-2-final` P33, TLDR 68):
  its drawing is inside Solid's `<Reveal>` (`Page.revealsInOrder`, `drawInBoundary()`).
  - Each read written in the page's drawing is a slot:  `core.drawRead()` and `core.whileWaiting()` put their
    `<Loading>` OUTSIDE their `<Errored>`, as an error boundary between them hides it from the `<Reveal>`.
  - A thing the page draws has a boundary of its own, so what waits inside it shows on its own.
  - Programs write nothing new:  no Spell words for it.
- Things that MOVE slide (epic `solid-2-final` P33, TLDR 67):  `List.writeItems()` tells the page first,
  `core.beforeMove`, while their elements are where they were;  app's `Glides` slides them.
  - Told:  what arrives from another list of its family, and the items of any list put in another order
    (a sort, a shuffle;  up to 200 items).
  - A move inside an action that holds the screen glides once it's drawn, as the action ends or pauses.
  - None when the person asked for less motion.
- A long list draws what fits, and more as you scroll (`drawnInWindow()`, epic `data` T76).
  Every long list comes there:
  - every loop in a drawing (`core.drawEach()`)
  - `draw each ...` (`drawItems()`)
  - a read of a place (`drawRead()`)
  - It's the kit's, [spell/element/drawnWindow](../../../src/element/drawnWindow.ts), since an epic moved it,
    so Spell UI's `<ui-tree>` draws its columns with it too;  this folder's until then.
  - Each call spreads in `SPELL_WINDOW` ([ui.ts](ui.ts)):
    a tracker says how many are drawn, and `scroll to the top` keeps a list coming back at the top.
  - Up to 24 items it's a plain drawing, no different;  past that, 24 at a time, as the end of the list comes near the view.
  - Past 300 items, only the items within a few screens of the view stay drawn, the rest taken down as they scroll away
    and drawn again as they come back (epic `solid-2-final` P17):  never the one with the focus, nor one whose form was
    typed into.
  - What it drew last took no room (items still reading, or drawing nothing):  it waits a second before more,
    so a list of the Met's artworks, read one by one, isn't read all at once (epic `mockup` T42).
  - Find and printing draw the rest first, up to 5,000.  Going back to the same list draws as many, and scrolls where it was.
  - A read of a place that only draws:  `core.savedThings(Recipe, {}, "as drawn")`, its later pages read as they're needed.
    - A property holding one, drawn:  `core.drawnValue(this, "rows", () => this.rows)`, its getter told how
      (`core.waitedValue(this, "rows", (how) => core.waitedSteps(this, function* () {...}))`);  read anywhere else, whole.
    - Sorted by a sort a page holds (`core.savedThingsSortedBy()`):  held by what draws it after the wait for the places
      too, so its pages keep coming;  a sort its place can't do sorts the rows read so far (`readAsDrawn()`).
      - One its place does only the other way round, for the first so many:  read that way from the end of its list
        and turned round, where the list counts its things and pages by offset (`readFromEnd()`).
- A view's own element, e.g. `<solitaire-card>`:
  - [elements.ts](elements.ts) names its tag.
  - The page makes the element, through `core.elementDefiner`:
    app's [SpellElement.tsx](../../../app/src/app/runner/SpellElement.tsx) sets it.
  - Compiled TypeScript hands the page its own element class too (epic `drawable-thing` P10):
    `core.useElement(Card, CardElement)`, which the page builds the tag on.
    - It imports that class's base as `@spell/elements` (`SPELL_ELEMENTS_MODULE`), not from core.
  - Core never imports Spell UI.
- A thing's REFERENCE names one thing of the program in text, its type then its name or place
  (epic `drawable-thing` P18):
  - by its name:  `Tableau#T1`
  - by its place:  `Tableau#1`, the first tableau made
  - A name finds a sub-type's thing too:  `Pile#T1` is the tableau T1.
  - A thing with no name goes by the id the program CHOSE for it (`hasChosenId()`), after every name:
    `"T1" is a new tableau` is `new Tableau({ id: "T1" })`, found as `Tableau#T1` (Owen, 2026-11-12).
    A made-up id never counts.
  - A member's id is its words joined by `-`, each as written (language T147):
    `"discard pile" is a new discard pile` is `{ id: "discard-pile" }`, and `<discard-pile "discard pile"/>` draws it
    as `id="discard-pile"`;  `discard pile` still finds it (`thingNamed()`).
  - An app's id is its own name, lower kebab case:  `solitaire`, Spanish `solitario` (`APP_ID_PROP`, language T147).
    It counts as chosen, as a member's does;  what it remembers stays under the setting's name alone (`theme`).
  - A thing made at run time with no name keeps a made-up id, `card-k3x9q2mf` (`newThingId()`);
    an id the program sets, or loaded data has, always wins:  old saved data with made-up ids still loads.
  - A place counts the type's own things, in the order they were made.
  - Where they show up:
    - a view element's attribute:  `pile="Tableau#T1"`
    - spell's words for one thing:  `tableau T1`, `the first tableau`
  - [references.ts](references.ts) reads and writes them:
    - `thingForReference()`
    - `thingNamed()`
    - `thingAtPlace()`
    - `referenceFor()`
  - They search the running program's things, or what the caller hands `searchThings()` instead
    (epic `people-and-orgs` P9, Q44).
    - So a library's code finds `Person#owen` under `spell/parser/core/model` too,
      in the people store's people and orgs.

## Who may value-import it

- ONLY the app's runner entry, [spellRuntime.ts](../../../app/src/app/runner/spellRuntime.ts),
  may value-import `spell/parser/core`, in every bundle.
  - Anything else -- the app, the parser, the language --
    puts it in a shared chunk, or loads a second copy.
  - Programs run on the runtime bundle built from it, `spell-runtime.js`, NEVER the page's own `core`.
    Each runner loads its own copy, so apps on a page don't share one.
  - Everyone else reads only:
    - its types:  `import type` from `spell/parser/core/core.types`
    - or the runtime's own API, e.g. `runtimeConsole()`
  - Pinned by two of app's tests:
    - [element.build.test.ts](../../../app/tests/app/runner/element.build.test.ts)
    - [build.test.ts](../../../app/tests/app/build.test.ts)
- The ONE other entry:  `spell/parser/core/model` ([model.ts](model.ts), epic `people-and-orgs` P3).
  - The core with no drawing, so no Solid, and no running program's list of things.
    - References by name are in it all the same, searching what `searchThings()` was given (P9).
  - What a compiled LIBRARY imports, e.g. `people.lib.ts` (the `ts/lib` target).
    - By its name, `spell/parser/core/model`, through the kit's `exports`.
  - So the server and the app may value-import it, through a library:
    its things are plain data, belonging to no program, so a copy of its own is fine.
  - Code it loads NEVER imports the barrel, and asks `programThings()` for the running program's things,
    never `core.things` itself.
- It runs in a shadow root, so NEVER `document`:
  - `core.appRoot` is where an app mounts
  - `core.domRoot()` is where to look elements up, and add styles

## Membership and guards

- An EXCLUSIVE list class roots a FAMILY:  it and its sub-classes, e.g. `Pile` and its `Tableau`.
  - Compiled from `a card belongs to one pile`, as `Pile.exclusive = true`.
- An item is in at most ONE list of a family (epic page D7, D8 of precedence-and-types):
  - adding it takes it out of the list that held it, and adding one a list holds moves it
  - removing it leaves it with no owner
  - `Pile.ownerOf(card)` is who holds it, TRACKED with a tracker per item
    - ONE `WeakMap` per family, by its root class (`ListFamily`, [List.ts](classes/List.ts))
    - compiled spell's `the pile of a card` is a getter calling it
  - only objects can be owned:  a number or text is just held
- EVERY change to a list's `items` MUST go through `List.writeItems()`:
  - the list's own mutators all do:
    - `add`, `addAtPosition`
    - `setItem`, `removeItem`
    - `clear`, and the `items` setter
  - a new mutator that writes `setState("items", ...)` itself bypasses the owners
- Collection helpers' results are SCRATCH, and own nothing:  or filtering a pile would steal its cards.
  - Made by `List.asScratch()`, `core.newScratch()`.
  - The helpers:
    - `map()`, `filter()`, `sortedBy()`
    - ranges
    - `a copy of`, `merge ... into a new pile`
  - Build a new helper's result with `newThingLike()` / `newScratch()`.
    - Never with `new constructor()`.
- Guards (epic page Q23 - Q25):  `canTake(item)` / `canGiveUp(item)`, yes by default.
  - Compiled spell overrides them, e.g. in `Tableau`:
    - `a tableau can take a card if: ...`
    - compiles to `canTake(card) {...}`
  - ONLY a move asks:  `core.move(item, list)` => `list.moveHere(item)`.
    - The list of its family holding it gives it up, then `list` takes it;  else nothing changes.
    - Returns whether it moved.
  - Dealing and gathering cards back never ask:
    - `add`, `remove`
    - `clear`
  - `core.canTake()` / `canGiveUp()` ask without moving.
  - A plain array has no guards.
- Tests:
  - [List.test.ts](../../tests/core/classes/List.test.ts)
  - end to end, spell's [membership.test.ts](../../tests/spell/parserTests/membership.test.ts)

## Tests at run time

- Each `to test ...` compiles to a function the program exports, which runs `core.test()`.
  - Each check in it (`... should be ...`) calls `core.expect()` with the spell it was written as:

    ```js
    export function testCardSetup() {
      return core.test("test card setup", function testCardSetup() {
        // ...
        core.expect(it.rank, "its rank", "queen", "queen")
      })
    }
    ```
- How each test went is in `core.testResults()`, kept per run (`core.RUNTIME`), in [tests.ts](tests.ts):
  - its checks, each with the spell it was written as (`TestCheck`):
    so the language server finds a failed one's line with no line numbers in the compiled code
  - a test that throws fails, and says so on the console (`test-threw`), as Python's core does
- `core.runTests(program, filter)` runs each exported test the program didn't run itself as it loaded:
  `spell test` and the VS Code runner's Run Tests both call it.

## JSON

- Every spell object's JSON says its class first, `"$type"`, then its props.
  - `{ "$type": "Card", "rank": "ace" }`
  - a list's adds its items, under `"$items"`, its `ITEMS_KEY`:
    - `{ "$type": "Pile", "name": "stock", "$items": [...] }`
  - written by `spell/util`'s `typedJSON()`
  - Neither key is ever a prop:  what the Thing Explorer lists (`keys()`) doesn't have them.
- `core.fromJSON()` ([json.ts](json.ts)) reads it back, each object as its class.
  - It finds a class by name, `core.things.classNamed()`.
  - That knows a class once one of its things is made,
    or once a runner hands it the program's modules (`addClasses()`).
  - A list's items are SET (`writeItems()`), so a pile owns its cards.
  - An unknown `"$type"`:  a plain object.
- `core.carryOver()` ([carry.ts](carry.ts)) does the same for a recompile:
  the game in progress stays when the program changes (epic `drawable-thing` P16).
  - The last run's things come over as the new program's classes.
  - Object to object, not through JSON text, so each thing keeps its identity.
  - The runner asks for it on every recompile but Restart:  `runCompiled()`'s `keepThings`.
  - While the new program loads (`isCarryingOver`, P17):
    - its start is skipped:  its top-level test calls, and starting its app
      - compiled as `if (!core.isCarryingOver) game.start()`
    - `pause for ...` never ends:
      what the rest of its top level sets going, e.g. a new deal, stops there
  - `carryProblems()` says first which things can't come over:
    then the runner starts afresh instead.
- An edit taken while the program runs, for an app on the page (epic `editor`, Edit Without Redraw):
  nothing is carried, as nothing is new.
  - The runner loads the edited program with its top-level code left out, each variable the running one's
    (`core.keptTopLevel()`, `loadOverRunning()`;  app's `LiveEdit`).
  - `takeNewClasses()`:  each old class empties, and sits on the new one, so every thing reads the new code,
    still the same object;  a family of exclusive lists keeps who holds what (`carryListFamily()`).
  - `drawAgain()`:  only the types that changed draw again, each thing they hold keeping its element.
    - A view's tag named by its id (`<column "C1" />`) keeps its element too, and what's in it:
      core's `h()` hands back the one the page has (epic `editor` I182).
    - A drawing made of PARTS (`drawPart()`, what a notebook's example compiles to):  only the parts that changed draw
      again, each found by its code (epic `notebook` P4).
      - A part holds parts:  a section around its examples (epic `notebook` I6).
      - What draws again keeps every part of it still written, wherever it's gone:
        it hands back what it drew, the same elements, and Solid puts them in their new place.
        So a moved example or section keeps its code pane, its typing and its folded state.
    - What only moved in its file (a line typed above it) draws nothing:  the runner gives its elements their new
      places (`SourceMarks.movePlaces()`).
- A program's STATE, for a page that mirrors it ([state.ts](state.ts), epic `python-target` P17).
  - The same JSON, each thing and list with an `"$id"` after its `"$type"`.
  - `StateWriter.stateOf()` writes a thing whole the first time, then `{ "$id": "3" }` alone:
    a card in two places is one card.
  - Each writer keeps the ids it gave:  one writer per page.
  - `StateMirror.read()` reads each state INTO the things it read before, by id:  the same objects, changed.
  - `fromJSON()` reads through a new mirror, so JSON with ids keeps each thing as one.
  - Python's twin is `spell_core.state`:
    both write [stateById.expected.json5](../../tests/core/stateById.expected.json5), and read it.
- SAVING things by id ([saving.ts](saving.ts), epic `people-and-orgs` P2):  what lasts, as opposed to a page's state.
  - `new Saver().save(thing)`:  the thing as an entry, by key, `"Person#owen"`.
    - Every thing it reaches is written INSIDE what holds it (decision Q42):
      - whole the first time, then a reference, `{ "$ref": "Card#ace" }`:  so a card in two piles is one card
      - a reference from another entry says which entry it's in, `"$in": "Game#g"`
      - its `id` only when it's held twice
    - A kind saved in its own file gets an entry of its own instead, and what holds it a reference to that.
      - `a person is saved in its own file` compiles to `static savedInFile = true`.
      - `a dated-event is saved inline` (`savedInline`) says the default.
    - A property's plain list is its items, a JSON array.
  - `new Loader({ entryFor }).load(key)`:  each entry made once, however many references name it.
    - A thing written whole inside one is found by its key (`index()`).
  - The keys are `refOf`'s.
    - The people store's carry each person's org, its `placeOf`:  `Person#matt@spell`.
  - VERSIONS (P6):  a type's version is the highest its steps name, 1 with none (`versionOf()`):
    - `a person version 2 renames name to names` => `Person.v2RenamesName = "names"`
    - `a person version 3 drops nickname` => `Person.v3DropsNickname = true`
    - `to upgrade (a person) to version 4: ...` => `Person.prototype.upgradeToVersion4()`
    - The saver writes `"$version"` past 1, after `"$type"`.
    - The loader brings an older entry up step by step (`upgradeEntry()`):
      each version's renames and drops, then its upgrade method on the made thing.
    - A newer file than its type reads as it is.
  - Python's twin is `spell_core.saving`:
    both write [savedById.expected.json5](../../tests/core/savedById.expected.json5), and read it.
- A PLACE's rows as things ([places.ts](places.ts), epic `data` P2, J11):  `PlaceThings`, ONE thing per type and id.
  - Reached by file, `spell/parser/core/places`, so a program with no places pays nothing.
  - A new id is made by the `Loader`'s entry reading, which stays synchronous.
  - A known id is changed in place, the way `StateMirror.read()` does it:  so what draws it redraws, and undo is kept.
    NEVER `Loader.load()`:  it forgets the undo history, and hands a known thing back unchanged.
  - All of it `whileReading()` (`core.ts`):  what it changes joins no undo step and goes to no program elsewhere,
    so a refresh never comes back as a write.
  - Places themselves are `spell/places`, which knows nothing of things.
  - Handed `places`, what's done to those things goes back (epic `data` P3):
    - Every write is heard at `noteSetting()` and `noteItems()` (`onPlaceWrite()`), the two points undo hears,
      never `whileReading()`.  A thing with no place costs a lookup;  a program with no places, one check.
    - Each becomes a pending change (`PendingChanges`), shown at once.
      A list's change is a write of that field, the whole list;  on a place that takes `edits`, a room, only the items
      that changed (epic `data` P8).
    - An action's changes are one group, sent when it ends:  through `core.runAction()`, or `declareAction()`.
      Cancelling (`core.cancelActions()`) drops them, and they go back.
    - Undo's put-back is a write like any other:  before it's sent it drops the change, after it reverses it.
    - A refused write raises one notice, through `core.notify`'s `actions`:  Retry, or Show me.
    - A write merged over someone else's raises one too (`Places.onConflict()`), holding what was lost:  Use theirs.
    - On a room, which it follows as its things are made:  your long text replaced raises one (Use mine), and someone
      deleting what you're changing raises one (Restore).
    - `created` and `modified`, Spell's own times on what's saved (epic `data` T57):  `savedIn.times` says which a type keeps.
      - `saveNew()` stamps both;  a change stamps `modified` as it goes out (`Places.timesStampedOn()`, for a place that can hold it).
      - Never a clash, never an undo step, never told as a change.  A row from before them stays with none, and sorts last.
    - A field that links to things is written as their addresses (`addressOfLinked()`), and a followed list's change writes
      them back (`rememberLinkedList()`, epic `data` T74).
    - `draftOf()`:  a copy that takes changes and sends nothing, until `save()`;  it's kept on this device.
      - `save()` is one undo step, `Edit`, or joins the undoable action it's in (I100);
        inside one that can't be undone, a step of its own all the same (epic `language` I88).
      - A draft with nothing changed in it ends when the real thing changes:  so after Undo, Edit shows what's back.
    - `saveNew()`:  a thing made here, under its browser-made `Thing.id`;  a place that makes ids renames it.
    - `startEdit()`, for a side bar:  a plain set per keystroke, held;  `commit()` makes one undo step and sends it (J4), in the
      history it's handed, the program's by default;  `cancel()` puts it back (epic `data` P9).
    - `describeValue()` is what `Places.originOf()` asks about a thing.
    - A sample going in or out (`spell/places/SamplePlace`), through `Places.onSwapped()`:
      the program's undo steps go, as when saved state loads, and a `PlaceEdit`'s step or a draft from before does nothing,
      so nothing done to a sample reaches the real place.
    - `rowsMadeFrom()`:  a sample's records from what a class declares.
      By file, `spell/parser/core/placeSamples`:  what a built app loads never imports it.
- WHAT COMPILED SPELL CALLS, for a type saved in a place ([saved.ts](saved.ts), epic `data` P11):  `core.place()`, `core.savedThings()`,
  `core.saveThing()`, `core.removeSaved()`, `core.draftOf()`, `core.inOneGo()`, `core.drawRead()` ...
  - In the barrel, with `places.ts`;  `spell/places` itself is a chunk loaded when a program first names a place,
    so a program with no place pays for `places.ts` and this, and no more.
    That folder knows nothing of `core`, so ONE chunk serves every runtime copy on a page (`loadRuntime()` makes `import.meta.url` true for a copy).
  - [placeCollections.ts](placeCollections.ts):  a place's collections as a page lists them (epic `data-explorer` P2),
    `core.collectionsIn()`, and a read of the one it picked, `core.collectionType()`.
    - Made from what's there:  the place's lines, the classes saved in it, their declared properties
      (`declaredPropertiesOf()`, the ONE walk the table's columns use too).
    - What a place filters, searches and sorts by itself is asked of it as a read asks (`Place.takes()`, else
      `describe()`):  the page and the read never disagree.  Nothing is asked of its server.
  - [placeKinds.ts](placeKinds.ts):  what's behind each kind of place spell knows, from what its lines say.
    - A PROGRAM'S OWN CSV FILE (epic `language` T65):  `task sheet is a sheet at "tasks.csv"`, a file's name alone.
      - The compiler turns it into the page server's address, `<project>/__data/tasks.csv` (`CreatePlace.csvAddressFor()`).
      - This makes a `RemotePlace` that takes writes, its id column `id` unless a line names another, sent with each request.
    - A PROGRAM'S OWN JSON FILE (epic `mockup` P21):  `recipe file is a json file at "recipes.json"`, the same way.
      - The compiler turns it into `<project>/__data/recipes.json` (`CreatePlace.jsonAddressFor()`);  the page server
        answers it with the kit's `FilePlace`, written whole as plain JSON.
    - A PROJECT DATA FOLDER (epic `atmosphere` P1):  a data folder in spaces, on the page server.
      - The compiler turns its address into the page server's (`CreatePlace.folderAddressFor()`):
        `at "owen@spell/recipes"`, `"recipes"` and `personal "recipes"`.
      - This makes a `RemotePlace` that says what that server does (`spaceFolderCapabilities()`).
      - Who may write it is its address's (P4):
        a space's own folder its members, a program's own data each row's owner.
      - A space's own folder is read direct (P5):  the place gets its read address, `spaceReadAddressFor()`'s.
        Its lists come straight from the files, with a credential for the whole space;  only its writes go through Spell.
      - `- keep a copy on each device` keeps each list it read whole on this device, each person's apart, and reads
        only what changed after (`RemotePlace`'s `deviceCopy`, epic `atmosphere` T51):  the built-in Feed's.
      - Its sign-in is a Spell account's, by email (`SpellSignIn`, epic `atmosphere` P3),
        its bar drawn by [signInBar.ts](signInBar.ts):
        - until someone signs in, its bar says it takes them to be this machine's person (`identifiesBy: "this machine"`)
        - email and password in a real form a password manager fills, and to email a link and a code instead
          (epic `atmosphere` T64);  signed in, setting or changing the password
        - signed out, it also says where to report abuse:  the server's abuse contact (`sign-in-abuse`, epic `atmosphere` P6)
    - A SPACE'S LIVE ROOM (epic `atmosphere` P36):  `team chat is a room at "events_team@rs/messages"`, a Spell address.
      - The compiler turns it into the page server's room of that space's collection (`CreatePlace.roomAddressFor()`):
        `/api/rooms/spaces/events_team@rs/messages`.
      - This makes a `LiveRoomPlace` signed in by a Spell account, `SpellSignIn`, as a data folder is.
      - A room at `"@rs/__thread"` is the thread the page's address picks (epic `atmosphere` P37, the kit's
        `roomForPage()`), and a data folder at `"@rs/__threads"` marks that one `current`:  the built-in Chat's list.
        This browser's last thread per org is kept under `spell-last-threads`.
    - THE CLOUD (epic `atmosphere` P8):  `family cookbook is saved in the cloud`.
      - It compiles to kind `the cloud`, at `personal "family-cookbook"`'s address.
      - A remote place that takes nobody to be this machine's person:
        `cloudCapabilities()`, `identifiesBy: "a sign-in"`.
      - Signed out, what's changed is kept in this browser, and the bar says so (`sign-in-cloud-signed-out`);
        signed in, it goes up.
      - Its sign-in is followed as the program starts;  its bar shows once the program first reads or writes it
        (epic `language` T67).
    - A place's `checkedAtMostEvery` raises `check it every` to it.
    - A refused write's notice says why, by the refusal's `whyNot`:
      - their role can't write (`role`, P4):  `write-refused-role`;  naming the role it takes (its `needs`, P23):
        `write-refused-editor`, `write-refused-manager`
      - it's someone else's (`owner`, P23):  `write-refused-owner`
      - Spell took it down (`taken down`, P6):  `write-refused-taken-down`
      - a sign-up sheet's last place is taken (`full`, P27):  `write-refused-full`;  its list doesn't name you
        (`not listed`):  `write-refused-not-listed`
    - A SIGN-UP SHEET's lines (epic `atmosphere` P27, J101), `sheet`:  its space keeps them, told as the place opens
      (`setSheet`), for a manager.
    - ONE sign-in bar for each sign-in:  two places on one server (a sign-up sheet and its published sheet) share one,
      and show one bar (`showSignIn()`).
    - A kind a library adds is a class on [Place](classes/Place.ts), with its own `makePlace()`.
  - One `SavedRead` per type and query:  its things are ONE scratch list, and a `changes` tracker is what a memo follows:  so a new answer,
    a write or a heal runs it again.  Each computation reading one holds it until it's disposed, and a read from an action until its answer;
    the last one letting go aborts its request.  It still hears rows, so its list stays true.
    - A link followed (`core.linked()`) whose read was given up on that way, and is held again by its answer
      (the same page drawn again a moment later):  `follow()` asks again for whoever holds it now.
      Only with nobody holding it does the wait end in an `AbortError`.
      [links.test.ts](../../tests/core/links.test.ts) pins it.
  - Its rows are their IDS, a Solid store of plain strings, each row's thing looked up by id as it's drawn
    (`SavedRead.drawRow()`, epic `data` P59, J314):  so a row keeps its element, focus and typed text, and no thing is
    ever wrapped in a store's proxy.  A read that only draws (`"as drawn"`) fills its list only when something reads its items.
  - HOW LONG IT'S HELD (epic `data` P59):
    - Nothing holding it, it's let go after its place's hold (5 minutes, `deviceLimits()`;  its line's
      `hold what it read for ... after nothing uses it`), and each thing only it held with it (`PlaceThings.letGo()`, held
      weakly:  a thing something still holds stays the one).  Never what's read on startup, a thing with a change waiting
      to go out, or one with a draft open.
    - Back before then:  the same list, what it had showing, its place asked again;  within `it is fresh for ...`, not asked.
    - ONE LIST'S OWN PACE (`ProgramPlaces.paceOf()`):  `check it every`, `it is fresh for` and `it never changes` one
      step in under a list's line are that list's, before its place's;  a list under a thing finds its own by its
      address (`notePaceUnder()`, from `core.linked()`).  `it never changes`:  never polled, always fresh.
    - A long list that only draws keeps this device's `mostRowsKept` rows' things, as pages:  a page nothing draws, farthest
      from what is, is let go, its ids kept, and read again as a row of it is drawn (`keepWithinLimit()`, `readAgain()`).
    - Told changes are taken once a frame, merged (`ProgramPlaces.applyChanges()`):  past `MOST_CHANGES_WAITING` different
      things, they're dropped, and each read of those types asks again.
  - Its later pages come from ONE `pagesOf()` (`spell/places`, epic `data` P57):  each asked only once the one before has
    come, every page counted against the place's ceiling, and the walk stopped (the page in flight aborted) when it
    leaves.
  - While a drawing holds it, it follows a place that announces changes;  once none does, it stops following (epic
    `data` I150).  What an action read, or a link followed, follows for as long as the page is open.
  - It NEVER reads ahead:  a page reads only what it draws, as it draws it.
    - But for a link a person reaches for (epic `solid-2-final` P32):  a link to one of a site's pages, rested on,
      focused or pressed, reads the things its address names (`/films/4`'s film), which the page takes as it shows
      (`SiteBase.loadAhead()`, on the kit's `AddressRoutes.aheadOfLinks()`);  never at idle, nor the page's other reads.
    - Lists asked for in the same moment still go in one request, where the place can take several (`PlaceBatch`).
    - The one way in, opt in, a line a collection:  `tags are read on startup` (`ReadOnStartup`) compiles to
      `readOnStartup: ["Tag"]` on the place's line;  `ProgramPlaces.readOnStartup()` reads its first page as
      the program starts, its class by name, and holds it for as long as the program runs.
    - Epic `data` P12's first reads went (Owen, 2026-11-23:  "We shouldn't be proactively reading data like this, that is
      going to kill startup time"):  every list any draw could reach, asked as the place was first read, so a site's
      first page asked for every other screen's lists too.
  - What the compiler gathered (`P.ReadGathering`, epic `data` P12), and the running page's half:
    - `select`, on a type's `savedIn`:  the fields anything reads, only for a place that can leave the rest out.
      - Asked of the place WITH its id (`selectionFor()`):  a place that can't leave fields out (a web server) is read
        whole, once.  Asked of the compiled list alone, a library's `select: []` passed, every field was hidden after
        it came, and the first one read asked the whole list again:  every list read twice.
    - A left-out field read anyway (`PropInfo.whenUnset`, which costs only a read that finds nothing set):  every read of
      that type asks once more, for all of it, and whoever read the field sees it appear, by its tracker.
      - A LIST field is never unset:  `PlaceThings` makes it, empty, as it keeps the thing, so its read would find it
        set and never ask.  Its getter asks instead (`onGet()`).
    - A drawn view's element reads every property, to mirror them as attributes:  `whileOnlyShowing()`, so that isn't needing them.
    - A type a program removes is read whole:  undo writes the whole row back.
  - What `belongs to` a saved owner is kept INSIDE the owner's row, in its list of them:  `HELD_BY`, `core.ownerOfSaved()`.
    - So is a thing of a type saved in no place, which has nowhere else to be:  a saved checklist's tasks are in its
      row's `$items`, whole, and a change to one rewrites them (epic `language` T66;  they went as references to
      nothing, and came back empty after a reload).
  - What changed, told to the program (epic `data` P13):  `PlaceThings.noteChanged()`, each thing once in a moment, with its fields.
    - `a-recipe-change`, `when a recipe changes:`:  to the thing, up its chain (`core.send()`), for anyone's change, this page's too.
    - `someone-else-change`, `- when someone else changes it:`:  only when it wasn't this page.
      Heard from a place that says (`PlaceEvent.isMine`, `PlaceRowsChange.isElsewhere`), or found by asking again:  a poll, `reload the recipes`.
    - Only what really differs:  a row read again, or an answer to my own write, is no change;
      nor is what a read asking for what it first left out brings.
    - Nobody takes `someone-else-change`, and a draft of that thing is open:  a plain notice.  A form on the thing itself shows the change by itself.
    - A place with no announcements is asked again as often as its line says:  `pollWhileVisible()`.
      One that pushes (a room, a folder our server watches for the page) is followed, never asked again (epic `data` I149, P60).
    - A web server that tells of its changes is followed too:  `it announces changes at "..."` (epic `data` P63).
      While its stream is away, one notice says so, once a break (`stream-away`, `noticeWhileAway()`);
      nothing is said when it's back.
  - Who's here (epic `data` P13):  `core.currentPerson()`, `core.peopleHere()`, from the first place that has people.
    - Plain data, one object per page:  so `everyone here` is one list for the program's life, and two windows of one person are two.
    - With no sign-in, who someone says they are:  `personOnThisPage()`.
    - A place where each person is someone (`Place.signIn`) is made as the program starts:
      an atmosphere account (epic `data` P16), the cloud (epic `atmosphere` P8).
      - Whoever's signed in is `core.currentPerson()`, the same object, its `name` and `id` read through a tracker, so what shows them follows.
      - Its bar shows only once the program first reads or writes the place (`startSignIn()`, epic `language` T67):
        a program that picks among places (Task List) shows none for a place it hasn't picked.
      - [signInBar.ts](signInBar.ts), `showSignIn()`:  who's signed in, and the way in and out, with no line of the program's;  and when it's ended, that it has.
        - A program with a toolbar of its own draws it there:  `{the sign in menu}`, `signInMenu()` (epic `atmosphere` T56),
          a button naming who it is and a drop-down with the way in and out;  it takes the program's first sign-in, and a
          bar already up goes.
- CHECKING a saved entry against its class ([checking.ts](checking.ts), epic `people-and-orgs` P5, Q43):
  - `checkEntry(entry, { classNamed })`:  each property declared, of its kind.
    - A thing written whole inside is checked too.
    - Returns the problems, `[{ property: "name", message: "name is text, not a number" }]`.
  - `jsonSchemaFor(Class)`:  the same, as JSON Schema, for VS Code only:  made, never committed.
    - `spell compile` writes a library's into its build folder:
      one file a class, e.g. `Person.schema.json`, in a schemas folder.
    - The code:  cli's `writeSchemas()`.
  - Both read a property's kind through ONE function, `kindOf()`, so they can't disagree.
    - It's in [kinds.ts](kinds.ts), which imports only `spell/util`:  the lazy sample rows (`placeSamples.ts`) read it
      too, and through the checker they pulled `core` into the chunk every runtime copy shares (from-console I37).
  - In `spell/parser/core/model` too:  the people store checks with it.
- A type as a LEXICON, AT Protocol's schema language ([lexicon.ts](lexicon.ts), epic `atmosphere` P10):
  - `lexiconFor(Class, { id })`:  its records' shape for other apps, by the same `kindOf()`.
    - `spell compile` writes a library's beside its JSON Schema, `Person.lexicon.json` (cli's `writeSchemas()`).
  - Its name:
    - `Class.publishedAs`, from `- it is published as "..."`
    - else `nsidFor(address, type)`:  `space.spell.owen.recipes.recipe`
  - Where the two differ:
    - a decimal is a string, its description saying so (`DECIMAL_NOTE`)
    - a field's words are its description
    - `must not be empty` is `required`
    - letters are graphemes
  - `spellTypeFor(lexicon)`:  another app's Lexicon as Spell source, the declaration a person would write
    (`spell space lexicon read`).
    Its lines come from the ONE writer of a schema's field as Spell, [schemaWords.ts](schemaWords.ts) (epic `data` P49),
    which `spell place ingest` writes an OpenAPI description's fields with too:  a leaf, importing nothing.
    What Spell can't hold yet is left out, and said.
  - `a new date` is this moment (`new Date()`):  a status's `created at`.
- A PAGE drawing a program that runs elsewhere, e.g. in Python ([page.ts](page.ts), P19):
  - `startPage()`:
    - mirrors the program's state
    - binds its things in the program's drawing half (`adopt()`, in `<Project>.elements.spell.js`)
    - starts its app
  - `receive()` reads each patch after.
  - `sendCall()` / `sendTrigger()`:  what the drawing half sends back.
    - Each thing by its reference (`Card#ace-of-hearts`, P27), else by its id.
    - An event's thing as its `"target"`, a call's as its `"on"`.
  - The state names properties as Python does:  the page reads each by its javascript name (`javascriptName()`).
  - Its actions and menus are the program's, from its drawing half (`core.describeAction()`, `describeMenu()`):
    the page fills its toolbars and right-click menus, its keys run actions,
    and `core.runAction()` sends each to the program by its name (epic `language` T51).
  - Its socket comes back after a break, dropped wifi say, on the kit's `ReconnectingSocket` (epic `data` P63):
    the program sends the whole game again as it reopens, and the page starts again from that.
    A program that restarted meanwhile has no game for that visitor:  the page shows the new one it sends (Q4).
  - Python's side is `spell_core.page`'s `PageSession`.

## Remembered props

- A prop declared `remembered: true` keeps its value from one run to the next
  ([remembered.ts](remembered.ts), epic `prefs-and-undo` P8):

  ```ts
  this.declareProp("theme", { oneOf: THEMES, remembered: true })
  ```

  - Kept in the person's preferences:  a `PrefStore` named for the project's id (`spell/util/persist`).
  - The runner names the project after `resetRuntime()`, before the program loads:  `await core.remember(projectId)`.
    - The app's `runCompiled()` does, when it's handed the project's id:  the editor and `<spell-viewer>` hand it one.
    - Its tests never remember.
  - The store is read whole as the run starts:
    so one that must be waited on (the page server's) answers every read at once after that.
- The keys:
  - an app's prop, by its name:  `@owen/solitaire:theme`
  - a page's, under its class's name:  `@owen/solitaire:RulesPage.theme`
  - any other thing's, under the id the program chose:  `@owen/solitaire:main.theme`
  - Worked out by `Thing.rememberedKeyFor()`, with `hasChosenId()`.
  - A made-up id is new each run:  such a thing's remembered prop isn't kept, and the console says so once.
- Only text, numbers and choices are kept.
  - A kept value its prop no longer allows starts afresh, said once on the console.
- Nothing called `core.remember()` (tests, `spell run`):  a remembered prop is a plain one.
- A PREFERENCE compiles to it (epic `data-explorer` P4):  `its "theme" is a preference:  one of light or dark` =>
  `remembered: true`.
  - `, for each tab` => `remembered: "tab"`:  kept in a second store of the same name in the tab's storage
    (`session`;  `core.remember()`'s `tabPlace`), kept across a reload, gone when the tab closes.
  - A page's are kept under its class's name, `@owen/cookbook:CookbookPage.theme` (`Page.rememberedKeyFor()`):
    a program has one of each page, with no id of its own.
- A PREFERENCE PER COLLECTION's values are remembered props too (epic `data-explorer` I5):
  `"visible properties" is a preference per collection` compiles to a class, `static preference = "visible properties"`,
  its body's values declared `remembered`.
  - Its things are the core's, one per property of each collection, made once a run (`preferredPropertiesOf()`,
    `placeCollections.ts`):  each one's id is `visible properties/<place>/<collection>/<property>`, so its values are
    kept as any thing's with a chosen id, `<id>.visible`.  Each reads as its property does (own getters).
  - `core.propertiesWhere(collection, "visible", Class)`:  those whose yes or no is yes, `every visible property in
    the collection`;  no class, the program's holding it, else the property's own (`sortable`).
  - `core.propertiesIn(collection, Class)`:  every one, the hidden ones too, `every property in the collection`
    (epic `data-explorer` P10, Q5);  no class, the program's one preference per collection, else its plain properties.
  - A collection says its place (`PlaceCollection.place`) for the key.

## Undo and redo

- A running program keeps an undo history, `core.RUNTIME.history`
  ([undoing.ts](undoing.ts), epic `prefs-and-undo` P6).
  - An `UndoHistory`, built on the kit's `UndoStack`.
  - One per run;  loading saved state clears it (`core.fromJSON()`, `Loader.load()`).
- Only an action declared undoable is recorded:  on a `Thing` or a `List`, in a static block after its method.

  ```ts
  static { this.declareAction("turnOver", { undoneAs: "Turn Card" }) }
  ```

  - It's ONE step, however long it waits:
    what it calls, and work begun while it waits, join it.
  - An action that waits is steps (above):  the history's `transaction()`, its hooks and its failure steps run as part of
    it (`Steps.then()` gives back steps), so they're held with it too.
  - `{ cantBeUndone: "keeps history" | "clears history" }`:  left out of the history.
    - A saved thing it adds or removes too;  but a step of its own inside it is still one (`separateStep()`):
      a draft's save, `Edit` (epic `language` I88).
    - The second forgets every step, once the action is done.
  - A prop declared `undoable: false` (a selection, say) is left out of every step.
- What a step keeps:
  - each prop's value before its first change, and after its last
  - each list's items before and after:  the same things, not copies
  - Undo and redo set them back through the setters:  nothing runs again.
- Each change is noted in ONE place:
  - every property write:  `noteSetting()` (`core.ts`)
    - for the history, a `while` handler's put-back, a program running elsewhere (`core.remote`), and a place
  - every list change:  `noteItems()`, from `List.writeItems()`
    - for the history, and a place
  - every change IN PLACE to nested JSON a thing holds (`rows[3].done = true`):  `noteNestedSetting()`, which
    `spell/util`'s proxies call (`onNestedWrite()`, epic `solid-2-final` P28)
    - for the history (each key's value before, put back through the proxy), a canceling action, a program running
      elsewhere and a place (the prop, whole), and `when it changes`
- `App` shows the history to people:
  - `undo()`, `redo()`
  - `canUndo`, `canRedo`:  live
  - `undoTitle`, `redoTitle`:  live, in the program's language
    - the core's messages `undo`, `undo-step` ...
- A `<ui-table editable>` of the program's things writes them, everything one edit asks for ONE step, `Edit Table`
  (`listenForTableEdits()`, in [ui.ts](ui.ts);  epic `mockup` P9):  `core.mountApp()` starts it.
  - It cancels Spell UI's `ui-editing` for a table of things, so the table follows the things.
  - A list of a class's things names its table columns (`nameTableColumns()`):  a saved read's, `everyThing()`'s.
    - A link loaded by an id is one column with its id property, of kind `link`, its `idKey` that property
      (epic `data-explorer` P7):  the table shows the id, and never reads the link.
    - A drawing that only shows such a link does the same (`core.propertyShown()`, in [drawing.ts](drawing.ts);
      epic `data-explorer` I17):  `{its author}`, `{the row's (prop) property}`, a cell's `value={...}` draw its id
      as a `<ui-link>`, and read no author.  Any value a drawing can't know the kind of goes through
      `core.valueShown()`:  a date in words, a record by its name, so Solid is never handed a `Date` or a thing.
- ⌘Z and ⇧⌘Z go through the page's Spell UI keyboard registry, while the app has the focus or nothing does.
  - `listenForUndoKeys()`, in [ui.ts](ui.ts), started by `core.mountApp()`.
  - A text field and a modal keep their own.
- The compiler writes no `declareAction()`:  `describeAction()` declares an action described `undoneAs` itself
  (`undoable as "Turn Card"`), or `cantBeUndone`.
  - Every action a program writes (`to ...`) is described `undoneAs` its title, `undoable` said or not
    (Owen, 2026-11-14, epic `language` P55, Q60):  one undo step by itself.
    - `can't be undone` describes it `cantBeUndone: "keeps history"` instead.
    - Not an action:  a question (it gives back yes or no), a drawing, a creation hook, a test.
    - A creation hook run while no action runs (the program's opening, a one of a kind's `when creating it`) is no
      step, as `core.holdWhile()`'s opening steps aren't (`runCreate()`, epic `language` I88):
      Undo at once does nothing.
      - Nor is one run inside an action that can't be undone, the opening included, however long it waits:
        Recipe Box's reads its place, then saves its recipes after the opening's over (epic `epic-engine` I325).
    - What another action calls joins that one's step, as above.
    - One called while a reader runs (a drawing working out what to draw, a derived value), with no step open, is no
      step:  as `can't be undone`, `"keeps history"` (`UndoHistory.run()`;  epic `data-explorer` I9).
      - And recording a step reads the history untracked (`UndoStack.push()`):  else the reader came to depend on
        the history, and the step it wrote ran it again, without end.
    - The program's whole opening can't be undone (epic `language` J180):  every runner imports it through
      `core.runOpening()` (`runCompiled()`, `runProject.ts`;  Python's `run_program()`, `core.run_opening()`),
      so an action its top level calls, not waiting, is no step either, and Undo isn't lit as it starts.
      - A step that waits outlives the opening:  `core.holdWhile()` still keeps it out.
  - A top-level action (`to deal the cards` outside any type) has no class to declare it on (epic `language` J149):
    its function runs its body through the core, `return core.asAction({ undoneAs: "Deal the Cards" }, () => ...)`.
    - The same exceptions;  and a function with no steps stays a plain one.
    - Python's:  `@core.as_action({"undone_as": "Deal the Cards"})` above its `def`.
- An action may call itself off, `cancel` / `cancel if ...` (epic `language` P56):  compiled `core.cancel()`,
  which throws `ActionCanceled` for the action to catch (`runActing()`, [undoing.ts](undoing.ts)).
  - Every change it made is put back (`recordingChanges()`, `core.ts`), it leaves no undo step
    (`dropUnchangedRecords()`), its after hooks don't run, and it answers no;  done, it answers yes.
  - Described `cancels: true` (`core.describeAction()`, `core.asAction()`):  an action that never cancels costs nothing more.
- After hooks, `after moving a card to a pile`, from any file:  `core.addAfterHook(Card, "moveToPile", { hook: "afterMoveToPile" })`.
  - Each runs at the end of its action, inside its undo step, in the order added;  skipped when it's called off.
- The other steps around an action (epic `data` P50), `core.addActionHook(Job, "complete", { moment, hook, level, page })`:
  - `before`, `while` (what it changes put back when the action ends), `after`, `failed` (given the error), and
    `around` (a second `to complete a job`, given what it wraps)
  - by the file each is in, its `level`:  before, while and around from a page's file in to the `.api.spell` file's,
    after and failure steps the other way;  a page's before and while steps only while one of it is made
  - a page's hook is the page's method, given the thing first, `jobsPage.whileComplete(job)`, so its steps read the
    page's own fields (epic `data` I112);  its after and failure steps run on the last one made, once it's left
  - a failure step gives back `core.passTheError()` to send it on;  anything else caught it
  - a server's action (`callsServer`) then runs `core.addServerFailureStep()`'s, last;  a refusal's notice, held till
    then (`holdNotice()`), shows only for what nobody caught, and the error goes on to the caller
  - `core.errorIs(error, "not found")`:  the error by Spell's names, from what places and the network throw
  - `core.savedThingOrMissing(Job, 7151)`:  a missing id's stand-in runs only its failure steps, with "not found"
  - all in `runActing()` ([undoing.ts](undoing.ts));  not in Python's core yet (`not_ported_yet.json5`)
- A thing that belongs to one list remembers the one it was in before its latest move:  `Pile.lastOwnerOf(card)`,
  compiled spell's `the card's last pile` -- part of the undo step, put back by undo and by a cancel (`noteKept()`).
- Python's core has the same history, `undoing.py` (epic `language` P54):
  - its app's `can_undo`, `undo_title` ... go to the page on the app, `"$history"` (`StateWriter`);
    the page's `App` reads them from `core.remote.history` (`page.ts`), so `<action "undo"/>` and the menus follow it
  - its Undo and Redo, and ⌘Z, run there:  the app's `undo` action, a call of the program's
  - both cores play the moves in `undoing.expected.json5` (below)
  - `"cant_be_undone": "keeps history"` too (`run_unrecorded()`), as `can't be undone` compiles
  - NOT ported:  `"clears history"` and props declared `undoable: false`, which compiled spell never writes

## Timers

- A type's TIMER, `every second` in its outline, its steps under it ([timers.ts](timers.ts), epic `language` T159):
  - Compiled spell describes it after the class:  `core.addTimer(Clock, "everySecond", { seconds: 1 })`,
    with `until` (a getter giving the moment it stops) and `times` (how many runs) when the line says them.
  - Each thing of the class (a sub-class's too) starts its own once it's made:  `noteMade()` tells the timers
    (`onMade()`), which start it after the code making it has run, as its class's timers are described after it.
    A copy (`withoutCreate()`) starts none.
  - `core.every(seconds, run, { until, times })` runs any steps so:  the first run `seconds` from now.
  - Each run adds no undo step, as an action that `can't be undone`:  nor does an action it calls.
    A failure is said on the console;  a run still going when the next is due skips that one.
  - They belong to the run (`core.RUNTIME.timers`):  `resetRuntime()` and `clearRuntime()` stop them.
    `inBackground`, so `spell run` ends when its program does.
  - NOT yet:  a recompile that carries things over (`carryOver()`) or an edit taken while running
    (`loadOverRunning()`) starts no timer for a new `every` line;  a running one carries on, calling the new method.
- Python's twin is `spell_core.timers`:  asyncio tasks, which wait for a running loop (a page) to start.

## Sending events

- `core.send(target, type, params?, sender?)` sends an event to ONE thing, and up its chain until a handler takes it
  ([sending.ts](sending.ts), epic `elemental-spell` P9):
  - the thing, then its `eventParent` or the exclusive list holding it (`holderOf()`, [List.ts](classes/List.ts)),
    then the running app (`core.RUNTIME.app`, set by the first `App` made), then `trigger()`'s listeners
  - a handler is the thing's `on<Name>()`, else `when<Name>()`
  - the one that runs takes it, unless it calls `event.pass()`;  `event.cancel()` sets `canceled`, which the sender
    reads (compiled spell checks it only for a name still happening, `closing`)
  - nobody takes it:  dropped, silently;  a handler that throws is warned about, and the event stops there
- `trigger(type, params)` ([runtime.ts](runtime.ts)) is everyone's:  no chain, nothing takes it.
  - The app and each page hear it first, by their own handler (`core.RUNTIME.app`, `core.RUNTIME.pages`;
    epic `language` T78):  a page's `on fizz` hears `trigger fizz`.
  - Then the program's own listeners, `on fizz:` at a file's top.
- `core.input` ([input.ts](input.ts)):  the mouse and keys, readable anywhere, reactive.
  - The page's runner calls `listen(window, { isMac })` once per core;
    the meta key is command on a Mac, control elsewhere.
  - `onStillDown`:  the mouse held a second within 4 pixels.
- `send` and `input` aren't in the Python core yet (`not_ported_yet.json5`).

## The Python core

- Its Python twin, `spell_core`, is in the py folder ([py's AGENTS.md](../py/AGENTS.md), epic `python-target` P21).
  - The seven files both cores read stay in the JavaScript core:
    its method list here, the six expected files with its tests (`tests/core/`):
    - [core.declarations.json5](core.declarations.json5)
    - [messages.expected.json5](../../tests/core/messages.expected.json5)
    - [seededRandom.expected.json5](../../tests/core/seededRandom.expected.json5)
    - [stateById.expected.json5](../../tests/core/stateById.expected.json5)
    - [savedById.expected.json5](../../tests/core/savedById.expected.json5)
    - [undoing.expected.json5](../../tests/core/undoing.expected.json5):  a game's moves, undone and redone
    - [dates.expected.json5](../../tests/core/dates.expected.json5):  dates' parts, names and formats, by language and region

## Decorators

As WWOD §12, plus:

- The parser folder's [vitest.config.ts](../../vitest.config.ts) uses the toolchain's decorator pre-pass
  (`spell/toolchain/decorators`).

## Types / Exports

As WWOD §8, plus our self-namespace:

- `SC` ~== `spell/parser/core`
