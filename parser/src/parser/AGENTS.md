# AGENTS.md

This file provides guidance to AI coding agents (Claude Code, Codex, and others)
when working with code in this folder, `src/parser/` of the kit's parser folder (`spell/parser/parser`).

**READ the parser folder's [AGENTS.md](../../AGENTS.md) and [WWOD](../../agents/wwod/WWOD.md) FIRST:**
the folder's layout, and the house style every folder shares.
Only what's local is below;  a section named like a WWOD rule extends it.

## Overview

- The generic rule-based parser, `spell/parser/parser` (`P`):
  - tokenizer, rules and `Parser`, `Match`
  - scopes, ASTs, incremental parsing
  - It knows NO language:  the spell language on it is the spell folder (`spell/parser/spell`).
- [PARSING.md](../spell/PARSING.md), the map of the parse pipeline, is still in the spell folder.
  - Read it BEFORE digging into parser internals.
  - A change to the parsing mechanism HERE updates it too
    ([spell's AGENTS.md](../spell/AGENTS.md), "How parsing works").
- Rulex (the rule-syntax language) is `spell/parser/parser/rulex`:
  an OPT-IN side-effect import, that registers itself on `Parser.rulexParser`.
  - The barrel NEVER pulls it in.
- `spell/parser/parser/test` ([test/](test/)) holds the helpers language packages use to test their rules:
  `unitTestModuleRules()` and others.
  - Each rule test checks the javascript and TypeScript writers, `{ input, js, ts }` (`P.RuleTest`).
  - Blessing writes each test's `js` and `ts` into its source.
    - It runs when `BLESS_RULE_TESTS=1` is set.
    - [`RuleTestSource`](test/RuleTestSource.ts) does it:  node-only, loaded only then.
  - Tests that need the SPELL grammar are not here:  they're in spell's tests, `tests/spell/parserTests/`.
- Depends only on `spell/util` (and what that re-exports).
  NEVER import `spell/parser/spell`, or anything above it.
- `writers/` writes ASTs out as a target's code.
  The AST classes never write output themselves.
  - `P.Writer`:  one method per AST class, found by class name (so `keepNames`, below)
  - `P.ProgramWriter`:  what every PROGRAM's writer shares, whatever its language (epic `python-target` P4)
    - what the whole project says:  `forProject()`, a `P.WriterProject`
    - so, what each value is:  `kindOf()`
    - what may be nothing:  `mayBeNothing()`
    - where lists start counting:  `listsStartAt`
    - how it writes spell's names:  `naming`, a `P.Naming`
    - each language says its own file separator and import lines (`fileSeparator`, `importsHeader()`)
  - `P.ReadGathering` (epic `data` P12):  what a project reads from what it saves in places, worked out before it's written,
    beside `P.WriterProject`'s waiting pass
    - by NAME, as the waiting pass is:  which fields anything reads, which places a getter reads
    - never what to read ahead:  a page reads what it draws (`ReadOnStartup`, a place's line, is the one opt-in;
      a link reached for reads the things its address names, at run time:  core's `SiteBase.loadAhead()`)
    - nothing for a project with no saved type:  its code doesn't change
    - what it can't prove reads the whole thing, with a note reaching `SP.SpellWarnings`:
      `P.WriterOptions.noteForAuthor`, a writer's one route onto them
  - `P.JSWriter`:  javascript, on `P.ProgramWriter`
    - It's what `ASTNode.compile()` calls.
    - It writes javascript as a person would, with no build step (epic `output-targets`, P19, P22):
      - every name camelCase, stored properties too (`nameOf()`)
      - a `List`'s own methods
      - `===`, `for...of`, template text
      - tidy, as the TypeScript writer:  `const`, double quotes, no extra parentheses or braces
    - It reads the whole project first, to know what each value is:
      `P.WriterProject`, through `forProject()`.
  - `TSWriter`:  TypeScript on Solid, for `<Project>.spell.tsx`
    - It extends `P.JSWriter`, adding only what's TypeScript's own:
      - real JSX, decorators, the types spell knows
      - `!` where `?.` can't go
      - each view type's element class (epic `drawable-thing` P10).
        - e.g. `class CardElement extends SpellElement<Card>`, its base imported from `@spell/elements`
        - Written by `elementClassFor()`.
  - `LibraryWriter` (epic `people-and-orgs`):
    a project's classes alone, as a TypeScript LIBRARY other code imports
    - The `ts/lib` target:  `TSWriter`, minus the program's top-level steps, its core `spell/parser/core/model`.
    - One file, `<Project>.lib.ts`, its own types:  no `.d.ts` beside it.
    - `isDeclaration()` says what's kept:  classes, what's added to them, comments.
      Python's page writer keeps the same.
  - `ReactWriter` (epic `back2react`):  a project as React 18 and TypeScript, in an app's own files and folders
    - On `TSWriter`, as `LibraryWriter` is;  loaded by its file, never through the barrel.
    - Handed an output profile of the app (`OutputProfile`, a leaf importing nothing;  Spell's example:  `SampleOutputProfile`).
      - `spell/parser/parser/writers/OutputProfile` is importable on its own, from outside Spell too:
        a profile kept in an app's folder imports `defineOutputProfile()` from it, and loads nothing else.
      - Beside the paths and classes, it holds `names` (the app's type and endpoint names over Spell's)
        and `data.idType` (`number` or `string` ids).
    - `ReactWriter.exportProject()`:  the files, by path, and what it couldn't write (`ReactExport`);
      `check()` throws naming each.
    - Its drawing:  layout words and Spell UI's elements as the profile's components;  one it has none for through
      its React wrapper (`<UiComment>`), checked against Spell UI's element list, HANDED IN as data (`ReactElements`,
      a leaf:  this folder never imports `ui/`).
    - Its data:  `ReactData`, the places as RTK Query endpoints and hooks in the feature's `api.ts`;
      an app's own endpoint for the same method and path is used instead (`exportProject()`'s `endpoints`).
      - A read in a handler is its lazy hook, asked as the handler runs;  everywhere else, the component's hook.
      - A thing a read-only server sends with no id has none in its type:  its rows are keyed by place.
    - `ReactExportFiles`, a leaf:  where the export's files go in the app (the profile's paths and aliases, a
      module's name for a path) and each page's test, the feature's hooks mocked with made-up things, checking
      what a person does (a tick, a click), from the facts the writer hands it (`ReactExport.facts`);
      `spell react export` reads it.
    - `ReactOneFile` (the `react` target's writer):  the same export joined into ONE file with source marks, for the editor's React tab.
    - Spell's value helpers as plain TypeScript:  `ReactValues`, each tested against the core's own.
    - What it can't write yet of the core:  [reactNotPortedYet.json5](writers/reactNotPortedYet.json5), checked
      against the core's declarations as Python's list is, and shown on the core reference page.
    - Reads the server's field names through the kit's `spell/places/FieldNames`:
      the one import past `spell/util` in this folder, a leaf that imports nothing.
  - Python's writers are `spell/parser/py`'s ([py's AGENTS.md](../py/AGENTS.md)), built on these:
    - `PY.PyWriter`, on `P.ProgramWriter`
    - `PY.ElementsWriter`, on `P.JSWriter`
  - [jsShapes.ts](writers/jsShapes.ts):  the pure helpers every program writer shares, `P.jsShapes`
  - `P.SourceMarks`:  a source map made as code is written (epic `elemental-spell` P14):
    marks `Writer.write()` puts in, taken out again once the code is finished;
    see "Compile" in [PARSING.md](../spell/PARSING.md)
  - `P.SourceMapLines`:  a source map read back, by line, either way
  - `P.DebugSteps` (epic `editor` P33):  a DEBUGGING build, `P.WriterOptions.debugging`, which the editor runs while
    its step debugger is on, never what ships
    - every action and handler waits (`findWaiting()`'s `actionsWait`), so the program can stop between its lines
      while the page around it keeps going
    - each of their lines asks the core first, `if (frame$.at(25)) await frame$.held()`;
      each opens a frame as it starts, and is done however it ends
    - getters, drawings, questions, `create()` and tests answer at once:  no steps in them
  - `P.jsText`:  javascript's and TypeScript's punctuation
- No UI framework, no JSX, no DOM.
  - Node tools run the parser's SOURCE through `tsx` / esbuild / Vite's oxc,
    none of which compile Solid's JSX.
  - ASTs only write TEXT (`compile()`), JSX included.
    - The app shows compiled code in CodeMirror (`<CodeOutputPane>`, View › Compiled Code).
    - Solid's compiler builds the TypeScript target's JSX later (`spell/parser/spell/node/buildTsx`).
- "Parser rules" (how to write a rule class + its `syntax` + `tests`) is in [spell's AGENTS.md](../spell/AGENTS.md).
  - The rules there are spell's, on this folder's `Rule`.
  - See also the top docstring in [Rule.ts](rules/Rule.ts).
- `keepNames`:  every prod build MUST keep its class names (`output.keepNames`),
  because a rule's name is worked out from its class name.
  - e.g. `ListAddRelative` => `list_add_relative`
  - `P.Rule.ruleNameFor()` works it out.
  - The builds, app's:
    - [vite.config.ts](../../../app/app/vite.config.ts)
    - [vite.code.config.ts](../../../app/app/vite.code.config.ts), which builds `<spell-editor>` too
  - Pinned by app's [build.test.ts](../../../app/tests/app/build.test.ts).

## Imports

- As WWOD §4 (examples there are ours):  `import { P } from "spell/parser/parser"`.
- [barrel.test.ts](../../tests/parser/barrel.test.ts) is the smoke test for circular imports through the barrel:
  run it after moving files.
  - The tests live in the parser folder's `tests/parser/`, at the same paths as the code under `src/parser/`.

## Decorators

As WWOD §12, plus:

- The parser folder's [vitest.config.ts](../../vitest.config.ts) uses the toolchain's decorator pre-pass
  (`spell/toolchain/decorators`).

## Types / Exports

As WWOD §8, plus our self-namespace:

- `P` ~== `spell/parser/parser`
