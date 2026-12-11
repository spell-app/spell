# AGENTS.md

This file provides guidance to AI coding agents (Claude Code, Codex, and others)
when working with code in this folder, `src/app/` of the kit's app folder (`spell/app/app`),
and in the app's build folder, `app/` at the app folder's root.

**READ the app folder's [AGENTS.md](../../AGENTS.md) and [WWOD](../../agents/wwod/WWOD.md) FIRST:**
- the folder's:  its layout
- WWOD:  the house style every folder shares
- Only what's local is below.
  A section named like a WWOD rule extends it.

## Overview

- The top of the chain (below `cli`):  the web app and the embeddable web components.
  - Everything else is a folder it imports:  spell, lsp, parser, util, Spell UI ...
  - Its server is spaces' (below).
- The app is Solid 2 (READ the root's Solid 2 pointer for Solid work).
  - So is what compiled spell draws, on the page's Spell UI (epic `output-targets` P10-P11):
    `core`'s [drawing.ts](../../../parser/src/core/drawing.ts).
  - No React:  every `.tsx` is Solid.
  - `build.test.ts` pins that no chunk holds React, `spell-runtime.js` included.
  - Three test projects (the root's `vitest.config.ts`):
    - All read the app folder's `tests/app/`, where the tests live at the same paths as the code:
      the test of this folder's `index.tsx` is [solid.test.tsx](../../tests/app/solid.test.tsx).
    - `app:node`, for most tests:  there Solid is its SERVER build
      (`renderToString`;  writes NOT staged, see [solid.test.tsx](../../tests/app/solid.test.tsx))
    - `app:browser` (chromium), for `*.browser.test.ts(x)`:  Solid's client build, as in the app
    - `app:integration`, for `tests/app/pages/*.test.ts`:  headless Playwright over this checkout's running editor,
      one file at a time
  - `spell/app/app/solid` is the app's UI, all Solid (P8).
    - the pages' shell (`SpellPage`, `AppRoot`)
    - menus, panes, dialogs, and the plumbing
    - `trackersOnSolid.ts` makes every Solid computation follow trackers (epic `solid-2-final` P25):
      spell Things, `SP.*`, the editor (P11).
      - Each entry imports it before rendering.
      - `memoOf()` is a memo over such a read.
- `src/` is the app:
  - `solid/`:  the UI
  - `pages/`:  the pages and the router;  among them a site's editor, `/site/<project>` (`SiteEditorPage`, epic
    `mockup` P4), which changes the site's file through `SiteWrites`;  a page's stories, `PageStories` (P6);
    its board of sections and cards, `SiteBoard` and `<SiteBoardView>` (T31);  a site of its routing alone, `X.site.spell`,
    each page a file of its own, made by a double click (`SiteWrites.openPart()`, P17);  a group's sites, `/site/<group>` (`SiteGroupPage`);  every site, `/site` (`SitesHomePage`);
    a place's reference page, `/place/<its description>` (`PlaceReference`, epic `data` P52), linked from the Data tab (`SiteData`):
    a `<spell-reference-page editable>` (below, `components/`), whose words it saves into the place's Spell file
    through `editor.applySourceEdits()` (epic `data` P53);  the guides that ship with Spell, `/guides` (`GuidesPage`, epic
    `epic-engine` P79), read from the installed package through the app's server (`/api/guides/`, `GuideList.ts`),
    whose Start here guides the home page's guides row shows
  - `ui/`:  `UI`, shared UI types, CodeMirror's plumbing,
    and the editor's words, `AppTexts` ([README-app.md](../../README-app.md), "The editor's words")
  - `runner/`:  runs compiled spell (below)
  - `run/`:  PREVIEW, `/preview/<project>[/<site address>]` (epic `spell-main` P3;  was the run page at `/run/`,
    `solid-2-final` P12):  a project's app alone, nothing of Spell round it -- no menus, no Run / Edit bar, no runner
    toolbar -- and no editor, code pane, language service or parser in the page
    - EVERY `/run/` address is the editor in Run, menus and all, however it's opened:  a new tab, a typed address, a
      bookmark, a reload, Back, a duplicated tab, a private window.  One address, one page:  nothing is remembered
      per tab (the session-storage notes of epic `editor` I364 and I327 are gone;  `?editor` is taken off and ignored)
    - its page is `preview.html`, beside `index.html`, a second entry of `vite.config.ts`;  which page an address gets
      is ONE function, spaces' `editorPageFor()`, which the dev server (`previewPageInDev()`) and the built editor's
      server (`EditorServer.builtServer()`) both ask;  an old Preview link, `/run/...?preview`, is redirected to
      `/preview/...` (`previewRedirectFor()`)
    - opened by the editor's Run › Preview (⌥⌘Enter;  epic `editor` I327) in a new tab, at the page Run shows;  the
      project card's "Update picture" runs it in a phone's screen;  an org group's own page (`/@acme/org-spell`) is it
    - it runs what the server built of the project, as `<spell-viewer project>` does (`projectSource()`), on the
      editor's own `spell-runtime.js`;  a site keeps its address in the page's, under `/preview/<project>`
      (`RunSiteHost`), so a reload, a copy of the address or another tab is Preview still
    - one loading screen until it's whole (I364):  the page's colour and Spell's hat over everything, until the app is
      drawn and every Spell UI element in it styled (`:state(ready)`), or the waiting box shows;  8 s at most
    - a phone opening `/edit/<project>` goes to `/preview/<project>` before the editor downloads (`index.html`'s first
      script):  a phone only runs
    - the static build (`spell app preview`, the read-only public build:  a different "preview") serves it too:
      its hosts send `/preview/*` to `preview.html`, every other page to `index.html` (`PreviewSite`)
    - `build.test.ts` pins that it loads no editor, CodeMirror, Inspector, language service or parser
  - `spellEditor/`:  `<spell-editor>`'s pane (below)
  - `editor.ts`:  the editor's state and actions, ONE `editor` for the page
  - `EditorHistory.ts`:  what's undone outside the code, the side bar's changes and a notebook's (`editor.history`);
    `solid/InspectorWrites.ts` writes the Inspector's changes through it;
    `solid/PartEdits.ts` the parts added, moved, cut, pasted and deleted, drawn by `solid/Palette.tsx`
    `solid/ChangeThis.tsx` asks a Claude session on this machine to change what's selected (`spaces`' `ChangeRequests`)
    `solid/SpellConsoleInput.tsx` is the Spell Console's line, under the console's:  a line of Spell typed runs on the
    running app, its things kept (`editor.runInConsole()`, the runtime's `runLine()`;  read by `SP.parseLine()`, as
    `spell repl` reads one;  epic `editor` P32);  `solid/ExplainThis.tsx`, the code's right-click Explain This:
    each line's own hover words (`ui/ExplainedLines.ts`), then Claude Code's summary when it comes (spaces' `ClaudeExplainer`)
  - `layout/`:  how the editor loads its own Spell (`layoutSpell.ts`);  the Spell itself is ONE project of the group `@spell/editor`,
    `spell-editor`, one file, `SpellEditor.spell`:  the app `spell editor`, whose views are the top bar, the panes, the file tabs
    and the menus (P22, P29;  [README-app.md](../../README-app.md), "The editor in Spell");  opened as a project, its app
    pane draws each of its views in a zone of its own (`solid/EditorZones.tsx`, T63)
  - `index.tsx`:  the entry, drawing the app into `#app-root`
  - `reloadOutOfSight.ts`:  the dev server gone while the tab's out of sight, the editor reloads once it's back, out of
    sight, not when the person returns to a blank page (vite's own client waits for the tab to show)
  - `ServerCompileStore.ts`:  the editor's compile cache, on the page server (`/api/compiles`;  epic `language` P27),
    installed by `index.tsx`, never in the static build
    - a reload doesn't compile a project that hasn't changed:  `compileApp()` runs what's kept at once, then
      compiles behind it, not from the cache and saving nothing, for what reads the parse and each file's compile:
      the side bar, the code's marks, the compiled-code pane (`editor.compileBehind()`;  epic `language` r11)
      - a compile behind that fails still parses, so hover and go to definition work before the first edit (I127)
    - the counts:  `SpellProject.compileCache.counts` in devtools, and a `compile-cache` line per compile
- Its server is NOT here (epic `people-and-orgs` P14):  it's spaces' ([spaces' AGENTS.md](../spaces/AGENTS.md)).
  - the API, the editor's route module and `ProjectBuild`
  - in spaces' [route modules folder](../spaces/server/node/routes/)
- In its build folder, [app/](../../app/) at the app folder's root (Vite's root:  its paths are from there):
  - the page, `index.html`
  - `demo/`, `static/`, `scripts/` (App UI's data and pictures, `stop.mjs`)
  - the vite configs, `vite*.config.ts`;  the tests' are the root's `vitest.config.ts`
  - `docs/`, App UI's viewer page and data (below);  the builds, `dist*/`
- Its scripts are the app folder's (its `package.json`), the builds `cd app && ...` (epic `repo-split` P11):
  - The editor (vite, port 3000 if free, else any) is the PAGE SERVER's child.
    - Spaces' [appRoutes.ts](../spaces/server/node/routes/appRoutes.ts) starts it (`EditorServer`)
      once the page server listens, and stops it with the page server.
      - It's a route module ([the kit's server AGENTS.md](../../../src/server/AGENTS.md)).
    - So `spell server` (the kit's root) runs the API AND the editor.
      - its URL:  in `.spell-server.editor.json`, at the checkout's root
      - its output:  in `.spell-server.editor.log`
    - `SPELL_NO_EDITOR=1` skips it.
  - `yarn start`:  restarts the page server, then runs `spell app serve --headless`,
    which waits for the editor and prints its URL.
    - `yarn stop` stops vite:  an orphan, or the page server's (then restart the page server).
    - `yarn start:server` / `start:server:prod` still run the API alone,
      on port 3001 ([its entry](../spaces/server/node/routes/cli.ts), in spaces).
  - `yarn build`:  the app.
    - `yarn build:runner`:  `app/dist-runner/`, VS Code's "Run Project" webview
    - `yarn build:element`:  `app/dist-element/`, the web components and their pack
      - `<spell-viewer>` and `<spell-editor>`
      - `<spell-code>` and `<spell-markdown>`, and `spell-language.js` (`vite.code.config.ts`, below)
      - their pack, `spell.pack.js`
    - `yarn build:page`:  `app/dist-page/`, the page side of a Python spell app (epic `python-target` P20)
      - `spell-page.js` ([spellPage.ts](runner/spellPage.ts)):  the page's `@spell/core`
        - It exports what `spell-runtime.js` does, `css` included:
          [spellPage.test.ts](../../tests/app/runner/spellPage.test.ts) fails on one it leaves out.
      - It sets the page up itself.
      - spaces' `spell_quart`, Python's web server, serves it ([spaces' AGENTS.md](../spaces/AGENTS.md)).
  - `spell app preview build`:  `app/dist-static/`, the STATIC build, the public preview (epic `debut` P9)
    - the editor in Vite's `static` mode, plus the examples and guides compiled, their lists and indexes as files
      ([PreviewSite.ts](../cli/PreviewSite.ts));  `spell app preview serve` shows it as a host would
    - ONE flag hides what needs a server:  `isStaticBuild` in code, `:root.spell-static` in CSS
      ([static/](static/));  the actions it leaves out are `HIDDEN_IN_STATIC_BUILD` (`Actions.tsx`)
    - Files load through `LoadableFile.fetch`, answered by `StaticFiles`:
      - the build's copies
      - a visitor's own projects, in the group `you@spell` (`SPACES.localPerson`, in this build):
        the store `spell-static-projects`, their files' text with the edits
      - a visitor's edits, kept in their browser's database (`DatabasePlace`, the store `spell-static`):
        "Reset Example" forgets them
        - edits kept in `localStorage` before epic `prefs-and-undo` P3 move over once;  every read waits for that
      - what spell builds from them:  the page's memory only
  - ONE Solid per page, across those bundles.
    - `vite.solid.config.ts` builds FIRST, into each folder:
      - `spell-solid.js`:  Solid itself, plus
        - Spell UI's element core (`spell/ui/core`, which carries `spell/element`) and its root family
        - `@solidjs/h`, which compiled spell draws with
        - icon packs beside it
      - `spell-ui.js`:  the `spell-ui` barrel, lazy
        - its chunks in `ui/`
        - it also puts `registerPack` on `globalThis.SpellUI`
      - `spell-solid.js` puts one there first, on a page with none (`PagePacks`, in `components/`;  epic `editor` P44):
        so a Spell page's `<ui-components source>` loads a component pack (a guide's `<epic-*>` examples);  the first
        pack fills `SpellUI.packModules` from these two files, then waits for all of Spell UI, as the site bundle does
    - The element / editor / runner builds import them through `sharedFiles()` (`vite.shared.ts`),
      never bundling their own.
    - They take Solid and the core through `spell-solid-shared.js`:
      - the page's own, when it has them (a docs page's `SpellUI.packModules`)
      - else `spell-solid.js`
    - `<spell-code>` and `<spell-markdown>` take the Spell UI families they extend through `spell-ui-shared.js`
      (`SHARED_FAMILIES`, `vite.shared.ts`):
      - the page's own, on the same condition:  its `SpellUI.packModules` MUST then name them too
        (`spell/ui/components/ui-code`, `spell/ui/components/ui-markdown`), or the script stops with an error saying so
      - else `spell-ui.js`'s
    - `spell-runtime.js` takes Solid and `h` through it too, since compiled spell draws with Solid.
      It never takes `spell-ui.js`.
    - Pinned by `element.build.test.ts`.
  - `spell app vscode` is NOT here:  it's the app folder's (its `src/cli/`).
  - `yarn lsp:start` and `yarn lsp:scopes` are [lsp](../lsp/)'s.
- [The app's CodeMirror plumbing](ui/codemirror/) (no UI):  every place the app shows code is CodeMirror 6
  (epic `codemirror`, 2026-11-16):  the code pane and its fallback editor, the Inspector's Code card, the compiled
  pane, Publish's diff, notebook cells and `<spell-editor>`.
  - Its language features ask the SAME `LSP.SpellLanguageService` VS Code's language server does, by the ONE table of
    requests (`LSP.LANGUAGE_REQUESTS`), through a [LanguageClient](ui/codemirror/LanguageClient.ts)
    ([CodeMirrorLanguage](ui/codemirror/CodeMirrorLanguage.ts);  epic `solid-2-final` P18):
    - in the editor app, the editor's LANGUAGE WORKER answers ([languageWorker.ts](ui/codemirror/languageWorker.ts),
      an `LSP.LanguageHost`):  the parser and the service off the page's thread, its own parse of each project,
      sent each edit as changes, never the whole text
      - started by the app alone, on its first compile (`editorLanguage()`, the editor's ONE client, from `index.tsx`;
        CodeMirror's editors ask the same one):  `<spell-editor>`, the static build and the tests ask the page's own
        service, in-process (`LanguageClient.inThread()`)
      - the page holds no grammar (epic `solid-2-final` P20):  a project opens, compiles and runs from the worker, in
        Run too, the files' text sent with the compile while no code editor has them open;  the page loads its own copy
        on first use (`SP.loadGrammar()`):  a Spell Console line, a project the worker can't load, code shown outside a
        project (`CodeMirrorRelayout`'s `waitFor`)
      - a worker that stops hands every question to the page's own service;  so does a project the worker can't load
        (one only the page holds, made from a start card and not saved yet:  `LanguageClient.onFallback()`)
      - the editor's compile too (`editor.compileApp()`, through `editor.compileElsewhere`):  the worker compiles its
        copy of the project, the pages in play as the page has them, and hands back what the compile wrote
        (`SP.CompiledEntry`), which the page takes as its own and runs (`SpellProject.takeCompiled()`);
        `compiledFrom` says `"elsewhere"`;  a clean one is kept in the compile cache, under the key of the text it
        compiled, when nothing was typed meanwhile (I57)
      - each file's problems too, sent after each of the worker's parses, a compile's parse too (I48), numbered by
        the edit they're of, and taken once the edit is painted (`FileStates.parsedElsewhere()`;  I45);  the editor's
        own Spell keeps the page's, which checks the names it fills
        - a parse edits outran is taken all the same, moved along the edits since (`FileStates.sentSince()`,
          `ParsedElsewhere.behindOf()`;  J70):  dropped, steady typing left the colours seconds behind the text
      - what the code is drawn with comes with each of the worker's parses too (`LSP.LanguageParsed`, in the look the
        editors show):  the blocks that fold, the bubbly drawing or the colours with the look off (`CodeColours`,
        CodeMirror-free, so the worker reads it), the types a tag may name (a space after a tag's name);
        the page lays out and colours nothing from a parse of its own (`CodeMirrorLanguage.elsewhere`)
      - what the thing a word names is, as the cursor rests there (Follow Along):  `spell/declaredThing`
      - the Sentence tab's tree:  `spell/lineTree`;  has a site's part a page yet:  `spell/hasPageOrView`;
        where a site's part is named, for its rename:  `spell/sitePartUses`
      - the tag drawn around a line, which the Inspector selects:  `spell/partPlace`;
      - an action renamed in the Inspector:  `spell/renameAction`;  a project's old forms of Spell, for the offer to upgrade
        it and its Upgrade:  `spell/oldForms` (`editor.oldFormsIn()`);  the Types tab's tree and a node's details:
        `spell/scopes`, `spell/scopeDetails` (`editor.askLanguage`);  the compiled-code pane's code and source map:
        `spell/codeWithMap`, once the worker has compiled the project (`<CodeOutputPane>`);  where the Inspector's fields live
        (the line that made a thing, its type's default) and the types a project has only one of:  `spell/fieldHomes`
        (`FieldHomes`, its answers moved along the Inspector's own edits, so a dragged slider's writes need no new one).
        From outside the code, ask through `FileStates.ask()`:  it opens the file in the worker first
      - the page parses no project the worker parses, typing, clicking or opening one from the compile cache
        (`editor.compileBehind()` compiles it in the worker);  only a Spell Console line parses it on the page, as it runs
        (`editor.parsedForConsole()`):  the line is read and run on the page
    - So `spell/app/lsp` stays browser-safe:  [lsp's AGENTS.md](../lsp/AGENTS.md).
    - Its answers reach CodeMirror through one converter, [LspToCodeMirror](ui/codemirror/LspToCodeMirror.ts).
    - Suggestions, hover, folding, signature help (⇧⌘Space, or once a space is typed and the typing pauses, while Settings… says),
      highlights of the word at the caret (off unless the editor asks), go to definition and type definition,
      Find All References, code actions, accent fixes as you type;  hovers and signature help drawn by `<ui-markdown>`.
    - A Spell UI tag's help on Go to Definition;  Format Document, expand / shrink selection, Go to Symbol.
    - Peek Definition (⌥F12) and Peek References (⇧⌥F12) (epic `codemirror` I5):
      a box under the caret's line showing the place's file read only, a slice of its state (`FileStates.showSlice()`),
      the uses listed on its right;  Enter or a double-click goes there, Esc closes it
      ([CodeMirrorPeek](ui/codemirror/CodeMirrorPeek.ts), plain DOM, so `<spell-editor>` has it too)
  - Spell in CodeMirror is [SpellCodeMirror](ui/codemirror/SpellCodeMirror.ts):  `edit()` makes an editor of a view,
    `codeExtensions()` shows another language's code (the compiled JavaScript, TypeScript and Python, read-only);
    the two sides of a diff are [CodeMirrorMerge](ui/codemirror/CodeMirrorMerge.ts), yours left, theirs right,
    each change's arrow turning into an undo icon once taken (epic `editor` T101).
  - One state per file, [FileStates](ui/codemirror/FileStates.ts):  each file keeps its text, undo, folds and selection
    while another is shown;  the files' states follow `file.contents` both ways.
    - Edits from outside the code go in through `applyEdits()`, one undo step each, marked with their `EditWay`
      (`FileStates.EDIT_WAY`, the one "not typed" mark).
  - Every editor starts from one base setup, [CodeMirrorSetup](ui/codemirror/CodeMirrorSetup.ts):
    keys, undo, find, the gutter (no line numbers, fold arrows over the code's padding),
    and CodeMirror's words, which are `AppTexts` keys (`cm...`), following `appTexts.lang`.
    - Find and replace is a bar like VS Code's ([CodeMirrorFind](ui/codemirror/CodeMirrorFind.ts), epic `codemirror` I8):
      the switches inside the find field, a match count, previous / next, the replace row showing as it opens
      (folded by its chevron, it stays folded:  `spellEditor:findShowsReplace`, epic `codemirror` I8 C1);
      on CodeMirror's own search, as plain DOM, so `<spell-editor>` has it too.
    - Selections don't drag (epic `codemirror` I9):  a press inside one starts a new selection,
      as VS Code's `editor.dragAndDrop: false`;  text dragged in from outside still drops.
    - Four clicks select a block (epic `codemirror` T15):  the one the clicked line's fold arrow folds, or the
      innermost one it's in;  each click after, the block around it (`CLICKS_SELECT_BLOCKS`).
    - Every Go to … jump (Go to Definition, a use listed, Go to Symbol, into another file too) shows the whole block
      it lands in, its head a row below the top when there's text above it (`CodeMirrorSetup.revealBlock()`,
      epic `codemirror` I11).
  - The files' addresses, `spell:/<file.path>`, are the language service's `LSP.AppAddresses`:
    the scope explorer's packs use it too.
  - What a hover says and which code actions show are decided once, editor-free, in
    [CodeEditorFeatures](ui/CodeEditorFeatures.ts):  so are what Rename Symbol says, the hover's ⌥ rule, the web
    addresses and heading comments in a line.
  - The whole bubbly look (epic `language` P50), drawn on the text itself, no layer behind it:
    the look's one sheet, [bubbly.css](components/spell-code/bubbly.css), has the editor's CodeMirror section,
    and nothing of the look is in `codemirror.css`.
    - Spell:  [CodeMirrorBubbly](ui/codemirror/CodeMirrorBubbly.ts), from the parser's `SP.BubblyLayout`;
      a head's description at its band's right end, cut short there with a `…` when it doesn't fit
      (`DescriptionRoom`, epic `codemirror` P7), its whole text then in Spell UI's tooltip (T20);  a drawing's tags as HTML's.
      - Every line one line tall (epic `codemirror` P7):  a block's feet drawn over the lines, in the blank line under it
        or along the bottom of its last line (`FeetWidget`), a row of HTML end tags one line tall;
        so CodeMirror's guess at a line it hasn't drawn is right, and a file's height never changes as it scrolls.
    - HTML, an HTML file's (a property editor page, `Card.editor.html`) and a drawing's tags:
      [CodeMirrorMarkup](ui/codemirror/CodeMirrorMarkup.ts), from [MarkupMarks](ui/MarkupMarks.ts), the page's own
      reading of it (`BubblyMarkup`);  both kinds of marks are worked out by [TextMarks](ui/TextMarks.ts), with no
      editor in them;  pointed ends.
      - A tag's `⟨` and `⟩` and the bar of its `|⟩` are a step darker than its other marks, all one colour
        (`--bubbly-angle-ink`, the editor's `--bubbly-angle-mark`;  epic `codemirror` T17).
    - Marks worked out from the whole text follow it as it's typed, and are worked out again once typing pauses
      ([CodeMirrorRelayout](ui/codemirror/CodeMirrorRelayout.ts)).
      - The marks themselves are made only for the lines CodeMirror draws, from the same layout, again as they change
        (epic `codemirror` P7);  the editor's state keeps the whole file's lines, rails, feet and hidden line breaks.
    - The selection lies on the bands, in the middle of each line, a see-through black (white on dark paper), every
      letter in its own colour under it ([CodeMirrorSelection](ui/codemirror/CodeMirrorSelection.ts), epic `language`
      I124):  drawn in place of CodeMirror's own, which the sheet hides.
    - The caret on a blank body line, its tabs alone, is drawn where its words will go:
      a tab past its tabs, as a plain line's words are (`CodeMirrorBubbly`'s `WordsPlace`, epic `language` I157).
      - Not between a drawing's tags or right above them, where a typed tag starts at its indent;
        nor a group's own lines, already drawn where its members' words are.
      - Drawn so at once, as the caret's snap or Enter writes the line, never after the layout's pause:
        the caret never moves once it lands (`blankLinesDrawn()`, epic `language` I158).
    - On by default;  the code pane's "..." menu, "Settings…", "Bubbly look" turns it off (`codeLook`, through
      [CodeMirrorLook](ui/codemirror/CodeMirrorLook.ts)'s compartment):  then Spell is coloured by the parser's own
      tokens, `SP.SpellHighlighter` ([CodeMirrorTokens](ui/codemirror/CodeMirrorTokens.ts)), no grammar of our own.
    - Not in a page file.
    - ONE colour table, [CodeRules](ui/CodeRules.ts):  a role's `--ui-code-<role>` colour and CodeMirror's highlight
      tags;  the compiled pane is coloured by it, and so is a CSS file (`styles.css`), by CodeMirror's CSS language
      (epic `codemirror` I20).
    - A slice of a file, the Inspector's Code card (`<CodeSlice>`, epic `editor` T72):
      `FileStates.showSlice()`, the file's own text in another view, its edits the file's;
      only what's wholly in its lines is drawn bubbly, so the action whose body it shows draws no band or rail
      cut off at its edges.
      The card draws that band and rail itself, round the slice, from the same sheet
      (`CodeCard.css`, epic `editor` T98).
    - Both sides of a diff too (Publish's `<DiffView>`, on CodeMirror's merge view, epic `editor` T75, T101).
  - The lines being followed (the place in focus, `editor.followed`) are a bar in the gutter
    ([CodeMirrorFollowed](ui/codemirror/CodeMirrorFollowed.ts)).
  - Pinned lines (Settings… › Pinned lines, epic `codemirror` T8):
    the lines opening the blocks the top of the code is inside stay at the top while it scrolls
    ([CodeMirrorPinned](ui/codemirror/CodeMirrorPinned.ts)).
  - Ten helps as Spell is typed, in every Spell editor, the look on or off
    ([CodeMirrorTyping](ui/codemirror/CodeMirrorTyping.ts)):  what each decides from the lines is the language
    service's `LSP.SpellTyping`;  each one undo
    - each writes with its key, so only the editor typed in helps:  a file's editor and a slice of it both have them
    - the caret snaps into the body a blank line is drawn in:  clicked or arrowed onto, the line gets that body's
      indent, which goes again if it's left untyped;  Backspace takes the caret out a level
      - the snap and its undoing are kept out of undo, marked as not typed (`FileStates.EDIT_WAY`)
      - not the blank lines before a group's line:  they're drawn outside the group above, so the caret stays at the
        margin (epic `language` I121)
    - a letter typed on a blank line takes the next line's indent, so it lands in the body it's drawn in;
      not on a line Backspace or Shift+Tab just took out a level, where it stays at that level (epic `language` I159)
    - `group `, `its `, `a ` ... at a line's start open a name's quotes, the caret between;  one undo takes them back
    - a space after a tag's name writes the rest of the tag, the caret where its next words go (epic `editor` T68):
      `<action ` => `<action "|" />`, the program's actions listed once the typing pauses;  `<divider ` => `<divider | />`;
      any other, its closing tag written out, `<segment ` => `<segment |></segment>`;  one undo leaves `<action `
      - the shape choosing it from the suggestion list writes, from the same table (`LSP.CompletionShapes.spaceAfterTag()`)
      - only with nothing more of the tag written after the caret
    - `|>` typed in a tag writes `/>`, which the bubbly look draws as a bar and a point, `|⟩` (epic `codemirror` T16):
      only between a tag's attributes, never in a value, text or Spell code;  one undo leaves the `|>` typed
      - an HTML file's editor has this help alone (`CodeMirrorTyping.markupExtension()`)
    - a paste takes the indent where it lands, a drawing's markup laid out as a tree (epic `editor` I53, I59);
      Cmd+V and the right-click menu's Paste alike (I63)
    - Shift+Tab, or Backspace at a line's indent, takes the lines under it out a level with it:  a tag's children
      and closing tag, a body;  one undo
      - a line of a tag's attributes, under its first line, moves alone (I142);  so does a comment line (I161)
    - Enter between a tag's attributes lays the tag out (epic `language` I133, I135):
      each attribute on its own line, a level in from the tag's, its `>` or `/>` at the end of the last one's line;
      one undo (`LSP.SpellTyping.tagLaidOut()`;  before, epic `editor` I142 lined the rest up under the first attribute)
      - Backspace at an attribute line's start joins it to the line above, a space between, its `>` with it;
        a `>` alone on the line under comes up too (`LSP.SpellTyping.tagLineJoined()`)
      - Format Document keeps such a tag as it is
      - the bubbly look draws it as ONE block of the tag's colour (`CodeMirrorMarkup.tagBlocks`):  its first attribute
        on its name's line, the others lined up under it, its `>` 4px past the last one's ink (I139);
        only drawn so, the file keeps its lines
    - Enter before a comment after code puts the comment on its own line, at the level of the body under that line,
      so the body still reads as its body (epic `editor` I155, I161);  one undo
      - with the caret anywhere in the gap before the comment, or between its `--`'s dashes, which the bubbly look
        draws as one, `—` (epic `codemirror` I24)
    - Enter leaves no tabs or spaces at the end of the line it splits (epic `editor` I160):  the same undo step
  - Enter at the end of a head (`when creating solitaire`, `to draw solitaire`, `for each ...`, `if ...`) goes in a
    level, so its body stays its body (`LSP.SpellKeywords.OPENS_BODY`, epic `language` I160)
  - Enter after an opening tag (`<content>`, `<toolbar class="x">`) goes in a level;
    between `<x>` and `</x>`, the caret a level in and the closing tag on its own line (epic `editor` I65):
    Spell's Enter rules, ONE table, `LSP.SpellTyping.ENTER_RULES`, which `CodeMirrorTyping` follows,
    with VS Code's `language-configuration.json` kept the same by a test (`SpellKeywords.test.ts`)
  - A drawing's attribute value switches between text and code as it's typed
    ([CodeMirrorCodeOrText](ui/codemirror/CodeMirrorCodeOrText.ts), epic `editor` T74):
    a `{` typed in `color="blue"` makes it `color={blue}`;
    a `"` typed right after a code value's `{` makes it text again;  one undo leaves the character typed
    - the right-click menu's Refactor… and the light bulb do it too, "Make it code" / "Make it text"
      (`LSP.CodeOrText`, which both ask, so VS Code has them as well)
  - An error shows its message on a plain hover over its squiggle, though the hover info waits for ⌥
    ([CodeMirrorHovers](ui/codemirror/CodeMirrorHovers.ts), epic `editor` I97);
    the rule is `CodeEditorFeatures.showsHoverInfo()`
  - Rename Symbol (F2) renames an action as the Inspector's Code card does, its calls and buttons too, refused in the
    same words (`CodeEditorFeatures.rename()`, over the service's `renameSaying()`, epic `editor` I147):
    [CodeMirrorRename](ui/codemirror/CodeMirrorRename.ts), a field over the name;
    each file's edits through `FileStates.applyEdits()`, one undo each
    - the right-click menu shows it only where something can be renamed (`canRename`, in
      [CodeMirrorMenu](ui/codemirror/CodeMirrorMenu.tsx)), and F2 elsewhere says what can
  - A web address in the code opens on a click on the icon after it, or on ⌘-click as in VS Code,
    whatever key the hover takes ([CodeMirrorLinks](ui/codemirror/CodeMirrorLinks.ts), epic `editor` I101);
    the addresses in a line are `CodeEditorFeatures`'
  - Heading comments bold ([CodeMirrorHeadings](ui/codemirror/CodeMirrorHeadings.ts));
    which lines are, `CodeEditorFeatures.headingIn()`
  - A colour or an icon attribute's value is picked from its words list's first row, "Pick a color…":
    the palette or the icon picker at the caret (epic `editor` T61);  an attribute's words show quietly under its value
    once the caret rests in it for a second, the value ticked (epic `editor` T70):  typing or moving hides them, the
    keys stay with the code;  ⌥↓ steps in, a click chooses, Ctrl+Space is the suggestion list
    - both:  [CodeMirrorValues](ui/codemirror/CodeMirrorValues.ts),
      drawn by [ValuePopups](ui/ValuePopups.ts), editor-neutral;  where the value is, `LSP.SpellTyping.quotedValueAt()`
  - Suggestions show by themselves only where they help (epic `editor` P28):  a tag after `<`, an attribute inside a tag,
    a property after `its` / `'s` / `of`, ONE list, `SUGGEST_WHERE_IT_HELPS` in `codePopups.ts`;
    "Settings…" › "Suggest as you type" makes it everywhere, or never.
    - What shows by itself as you type (the list, signature help) waits for the typing to pause, `hoverDelay()`
      (the page's `--ui-hover-delay`, read live, 800 msec by default), each key starting the wait again (epic `codemirror` I22);
      Ctrl+Space, ⇧⌘Space and ⌥↓ show at once.
      - Settings… › "Delay before showing help" (Short, Standard, Long) sets `--ui-hover-delay` on the page,
        and `--ui-tooltip-delay` with it (Short 0.75 s, Standard 1.5 s, Long 3 s;  epic `editor` T164),
        so every hover, popup and tooltip follows;  CodeMirror's own waits are made again as it changes (`CodeMirrorPopups.waiting()`;  epic `codemirror` T19).
    - Settings… drives the editors live:
      `codeMirrorOptionsFor()`, in a compartment ([CodeMirrorPopups](ui/codemirror/CodeMirrorPopups.ts)), following `codeChoices`, which `CodeSettings` sets.
    - Spell UI's tags and attributes say what each is, as listed and on hover:  the language service reads them
      through the component pack (`SP.ComponentPacks.help()`), from Spell UI's help table, `help.generated.ts`.
      On every line of a tag split over several, too (I64).
    - A tag or an attribute chosen from the list is written whole, the caret where you type next (I70):
      `<action "|" />`, `<divider />`, `<content>` a line in then `</>`, `color="|"` with its words listed at once;
      a tag that closes itself always with a space before its `/>` (I70 C4).
      The shapes are ONE table, the language service's `LSP.CompletionShapes`, so VS Code writes the same.
  - Its keys are the page's, passed in (`hotkeys`:  the app's `EDITOR_HOTKEYS`;  `SpellCodeMirror.keymapFor()`).
  - Its right-click menu ([CodeMirrorMenu](ui/codemirror/CodeMirrorMenu.tsx)) is the part menu's popup,
    `<MenuPopup>`, Cut / Copy / Paste through `cutCopyOrPaste()`;  Find All References lists the uses in the same popup.
    - NOT in the barrel:  import `CodeMirrorMenu` by its file, where the app is.
  - While it has the focus it's the page's code editor (`codeEditors.focused`, in `ui.types.ts`):
    ⌘Z off the code reaches its history in I167's order (`undoInEdit()`).
  - NEVER imports the editor page (`editorHotkeys.ts`, `editor`, `spell/app/app/solid`), types aside:
    `<spell-editor>`'s lazy chunk is this barrel, on pages with no app (`element.build.test.ts` pins it).
  - The editors on it are Solid, in [their folder](solid/codemirror/):
    `CodeMirrorEditor`, `FileEditor`, `CodeSlice` and `DiffView`.
    Its barrel re-exports the plumbing.
  - Loaded LAZILY, after the program has compiled and run:
    - in the app, through `spell/app/app/solid`'s `LazyCodeMirror`
    - in `<spell-editor>`, through its `loadCodeMirror()`:  the chunk `spell-editor-codemirror.js`
    - NEVER import `spell/app/app/ui/codemirror` or `spell/app/app/solid/codemirror` statically outside those folders
      and the demo page, types aside:  one static import puts it in the main bundle.
  - Its demo page, `/demo/codemirror.html` ([CodeMirrorTest](ui/codemirror/CodeMirrorTest.tsx)), on the dev server.
- Routing (P8):  [the routes](pages/routes.tsx), on `@solidjs/router@next` (`createRouter()`, pinned exactly).
  - The router ships its Solid JSX as SOURCE (`.jsx` files, in its dist folder).
    - [`NOT_SOLID_SOURCE`](../../app/vite.shared.ts) lets the Solid plugin compile it out of `node_modules`.
    - Another such package goes there too.
  - `explicitLinks`:  it takes only `<a link>` clicks, never a running program's own links.
  - `editor` navigates through `navigate()`, in [navigation.ts](pages/navigation.ts) (no Solid in it).
    - The router's root layout hands it its `navigate()`.
    - Route components call `followRoute()`, which hands the URL's params to `editor.selectPath()`.
  - The editor page's shortcuts are ONE list, `EDITOR_HOTKEYS` ([editorHotkeys.ts](pages/editorHotkeys.ts)):
    the page's keys (on Spell UI's keyboard), the code editor's commands and the top bar's menus all read it.
    - The code editor's own are by neutral names (`codeEditorCommand`:  `undo`, `find`, `rename` ...;  epic `codemirror`
      P5), which CodeMirror runs by its commands (`UIT.CodeEditorHandle`).
- `index.html` wraps the app in `<ui-root icons="fomantic">`.
  - So the app's icon names are Fomantic's ([loadUI.ts](solid/loadUI.ts)).
  - It links no Semantic UI sheet:  programs draw with Solid and Spell UI (epic `solid-2-final` T6).
- `runner/` runs compiled spell:  the pieces every runner shares.
  - the runners:
    - the web app's editor
    - VS Code's "Run Project" webview (`VSCodeRunner`, `yarn build:runner`)
      - Its Run Tests runs the project's tests on a runtime copy of their own (`testApp()`),
        as `spell test` does (`core.runTests()`, which both share).
      - How they went shows in Output ([testResults.ts](runner/testResults.ts)),
        and goes to the extension, which shows each failed check on its line (lsp's `spell/testDiagnostics`).
    - the `<spell-viewer>` web component, in `components/spell-viewer/`
      - built by `yarn build:element`, into `dist-element/`
      - its page:  `/components/app/spell-viewer`, in App UI's guide
  - Solid (P7), on `spell-ui`.
    - The runners import the Solid panes' FILES, never the `spell/app/app/solid` barrel (it pulls in the editor).
      - e.g. `spell/app/app/solid/ThingExplorer`, `.../ConsoleLines`, `.../loadUI`
    - `<spell-viewer>` is a root itself, with Fomantic's icons by default.
    - VS Code's webview HTML wraps its `#runner-root` in `<ui-root icons="fomantic">`.
  - The PROGRAM draws with the page's Solid too:  `App.start()` mounts its own root (`core.mountApp()`).
    - A runner hands it `appRoot`, a `<div>` drawn once and never touched again.
    - An app is a view:  it mounts as its own element, `<solitaire-app>`, its drawing that element's children
      (epic `elemental-spell` Q62), so the project's `.css` still reaches it.
    - Each drawn thing has its own error boundary:  a stand-in, a `ui-error`, and the rest keeps drawing.
  - Programs run on `spell-runtime.js`, NEVER the page's own `core`.
    - It's built from [spellRuntime.ts](runner/spellRuntime.ts).
    - The app loads it once (`editor.loadRuntime()`), and so does the VS Code runner.
    - Each `<spell-viewer>` loads its OWN copy (`loadRuntime()`).
      So apps on a page don't share a `core`.
      - One that leaves the page hands its copy to the next (`RuntimeCopies`, epic `solid-2-final` P10):
        the browser never lets go of a module, so a page swapping demos holds only as many as ever showed at once.
    - No import map:  `runCompiled()` links each program's imports.
    - A program runs as a FUNCTION, not a module (`runProgram()`, epic `solid-2-final` P10):
      a module per run, and per live edit, was never let go.
      - The projects it imports and the code files it calls stay modules:  they're reused from run to run.
      - Where the page forbids running text as code (VS Code's webview), it runs as a module still.
    - A recompile of the same program with an app on the page takes the edit as it runs ([LiveEdit](runner/LiveEdit.ts),
      epic `editor`, Edit Without Redraw):  the same elements and things, only what changed drawn again.
      - What it can't take (a type removed or renamed, a line at the top level) waits for Restart, and the editor says so
        (`editor.restartNeededBecause`, `<RestartNeeded>`):  never a surprise reload.
      - A type ADDED is taken as it runs, with its top-level thing (epic `mockup` P4, J15):
        nothing running can be one of it yet, e.g. a site's new page.
      - A program that imports other projects takes it too, each import weighed the same way, deepest first
        (epic `editor`, Live Edit Everywhere);  one whose imports become other projects runs again.
      - A program with no app runs again instead:  nothing is drawn to keep.
      - A notebook's examples are each a part of the page's drawing (core's `drawPart()`):  an edit to one draws that
        one again, not the page;  a line typed above one only moves it (epic `notebook` P4).
        A move keeps every example and section it can, so only what moved goes elsewhere on the page (I6).
      - A property an edit adds shows as its element's attribute at once, both ways (epic `editor` I47):
        the tag's definition grows in place (`E.DOMElement.addAttributes()`), and the page hears of the new classes
        only once the running things are theirs (core's `takeNewClasses()`).
    - A recompile of the same program keeps its things, e.g. the game in progress
      (`keepThings`, epic `drawable-thing` P16).
      - Restart starts afresh, on purpose:  each runner's own (`restart()`, `editor.restartApp()`).
      - The program's start is skipped:  its top-level test calls, and starting its app (P17).
      - It starts afresh, all the same, when (`runCompiled()`):
        - the edit changed the file that starts its app
        - or one of its things can't come over
  - So ONLY `spellRuntime.ts` may value-import `spell/parser/core`.
    - The program finds its elements through `core.domRoot()`, never `document`.
    - SEE [core's AGENTS.md](../../../parser/src/core/AGENTS.md), "Who may value-import it".
    - Mind barrels:  `spell/app/app/runner` holds `runCompiled()`, so a bundle's entry imports its runner's file directly.
  - A view draws as its own Spell UI element (epic `drawable-thing`).
    - e.g. `a card is a view` draws as `<solitaire-card>`.
    - The element:  [SpellElement.tsx](runner/SpellElement.tsx).
    - A view's class names its tag as it's declared:
      `static elementTag = core.defineElement(this, ...)`.
      - Core asks `core.elementDefiner` once the class is whole.
      - `installSpellElements()` fills that in, per runtime copy.
    - `draw the card` then draws `<solitaire-card>`.
      Its `thing` is the card, which the element draws inside it (`drawOwn()`).
      - It loads the Spell UI families its drawing uses itself (`loadSpellUIFamilies()`):
        no root sees into its shadow root.  A Spanish program's `<es-texto>` too (epic `spanish` J96).
    - A viewable LIST's element holds its items as its children (`core.drawItems()`), shown through its drawing's slot.
      - Its `to draw it` is the wrapper in its shadow root;  each child is what its `to draw each item` draws,
        by default the item's own element (epic `spanish` P20).
    - The example:  `@spell/examples/Solitaire`, each card its own element, each pile styled by its `<css>`.
    - ONE tag per type per page, shared by every runtime copy (`SPELL_ELEMENTS`, on `globalThis`).
    - Compiled TypeScript writes each type's element class itself (P10):
      - e.g. `class CardElement extends SpellElement<Card>`
      - saying only its attributes, methods and sheet
      - and hands it over:  `core.useElement(Card, CardElement)`
      - The page builds the tag on it (`defineFor()`), adding what it left out:
        so both targets draw the same element.
      - It imports `SpellElement` by the name `@spell/elements` ([spellElements.ts](runner/spellElements.ts)):
        - the runtime exports it
        - `runCompiled()` points that name at the runtime too
  - Its Type Explorer reads scope packs, `<Project>.scopes.js` (`LSP.ScopePack`):  no parser in the page.
    - `yarn lsp:scopes [--compile] <projectId...>` writes them.
    - So does the language server, after each clean compile.
  - Its Thing Explorer reads the runtime copy's `core.things` (`ThingRegistry`).
    - Each `Thing`, and each instance of a `List` sub-class, registers itself as it's made.
    - The program's exports are its top-level things.
    - It labels their properties and actions in spell's words, `move (a card) to (a pile)`.
      - The words come from the project's words file, `<Project>.en.js`, in its build folder.
      - The code:  `SP.SpellWords`, and the runner's [words.ts](runner/words.ts).
      - Each runner loads the file beside the scope pack:
        - `<spell-viewer>`, by URL
        - VS Code's, from the extension's `run` message, which brings them
        - an editor's, in what it pushes
      - No words file:  each by its name, `move to pile`.
- `components/`:  `<spell-viewer>` and `<spell-editor>` (epic `spell-element`, P4);
  `<spell-code>` and `<spell-markdown>` (epic `repo-split` P2);
  `<spell-reference-page>` (epic `data` P53).
  - They're Spell UI components, written as a component pack's families are
    ([the `epic/` folder's AGENTS.md](../../../epic/src/AGENTS.md)).
  - `components/<tag>/` holds:
    - `<Name>.en.ts`:  the vocabulary
    - `<Name>.tsx`:  two classes
      - the DOM element class, with its script API (`DOMSpellViewerElement`)
      - then the component, on `E.UIComponent` (`import { E } from "spell/element"`).
        `<spell-viewer>`'s is on `UIRoot`.
    - Held to Spell UI's patterns by the lint guard, as every set's elements are (`spell-ui/*`:
      [ui's AGENTS.md](../../../ui/AGENTS.md), "The lint guard";  since epic `people-and-orgs` P17).
    - `index.ts`:  defines the tag;  also the bundle's entry
  - `spell/app/app/components/<tag>` imports one.
  - `<spell-viewer>` is a ROOT (`SpellViewer extends UIRoot`, J37):  a page needs nothing around it.
    - It loads each Spell UI family the runner draws, the first time one appears (in its shadow root too).
      A view's element loads its own:  a root never sees into another element's shadow root.
    - It never loads all of `spell-ui`:  `loadUI.ts` is the editor app's and VS Code's, not its.
    - A spell tag inside it loads from beside its script (`spell-editor` => `spell-editor.js`).
      So a page with only `<spell-viewer>`s never downloads the editor.
    - It takes a root's attributes, like its timeout, theme and size.
    - By default its icons are Fomantic's, and its `display` is `immediately`.
    - Inside another root (a docs page, the editor demo), it's a nested root.
  - A page loads them either way:
    - by itself:  `<script type="module" src="/element/spell-viewer.js">` (or `spell-editor.js`)
    - under a `<ui-root>`, once Spell UI is loaded (`spell-ui.js`)
      - `<ui-components source="/element/spell.pack.js">`
      - e.g. the editor demo:  its editors sit beside the apps, outside any `<spell-viewer>`
  - The pack is NOT `spell pack build`'s one classic script.
    - [vite.element.config.ts](../../app/vite.element.config.ts) writes it, with `componentPack()`:  a classic `spell.pack.js`.
    - Its `define()` imports each family's ES module beside it, one per folder of `components/`.
      - One that won't load is a warning, and the rest still define:
        `spell-code.js` on a docs page whose Spell UI shares no code family, where `<spell-viewer>` still runs.
    - They need lazy chunks (CodeMirror, the parser), and `spell-runtime.js` per app.
  - On a docs page (with Spell UI of its own), both take Solid and Spell UI's core from the page.
    - That's `SpellUI.packModules`, through `spell-solid-shared.js`.
    - Never a second copy (T3).
  - Leaving the page releases each (`domElement.dispose()`) a microtask later.
    A move in one go keeps it.
  - `<spell-code>` and `<spell-markdown>`:  spell's code and markdown, as SUBCLASSES of Spell UI's `<ui-code>` and
    `<ui-markdown>`, which hold nothing of spell (epic `repo-split` P2, Q19 / Q24).
    - `<spell-code>` (`SpellCode extends UICode`):  `language` is `spell` unless it says otherwise.
      - Its family registers `spell` with the page's `UI.code` as it loads ([SpellLanguage](components/spell-code/SpellLanguage.ts)),
        so EVERY `<ui-code language="spell">` on the page is coloured, and every spell block of a markdown.
      - The colours are spell's parser's (`SP.SpellHighlighter`), from source:  a lazy chunk, on first use.
      - Drawn in the bubbly look (epic `language` P49):  the parser's `SP.BubblyLayout`, as HTML by
        [BubblyHtml](components/spell-code/BubblyHtml.ts), styled by [bubbly.css](components/spell-code/bubbly.css),
        the look's ONE sheet;  `<ui-code>` shows a language's drawing (`CodeLanguage.draw`) unless it numbers or
        wraps its lines.
        - Its `--bubbly-` values for VS Code:  `bubbly.values.json`, `yarn tsx --import spell/toolchain/tsx scripts/bubbly-values.ts`.
        - The drawn-bubbly page in the epic repo:  `yarn tsx --import spell/toolchain/tsx scripts/bubbly-page.ts`.
    - `<spell-markdown>` (`SpellMarkdown extends UIMarkdown`):  drawn by spell's engine (`spell/parser/markdown`), plain and
      `editable`, in `ui-*` elements ([MDEngine](components/spell-markdown/MDEngine.ts), a lazy chunk).
      - It overrides `UIMarkdown.loadEngine()`;  its barrel imports the families the engine draws with, and
        `<spell-code>` for its spell blocks.
    - Built by [vite.code.config.ts](../../app/vite.code.config.ts), its own build (`yarn build:element` runs it last):
      - `spell-code.js`, `spell-markdown.js`:  the families' barrels;  the pack imports them too
      - `spell-language.js` ([spellLanguage.ts](spellLanguage.ts)):  ONLY `spell` registered, no element,
        on a page with Spell UI of its own
        - what the page server adds to the docs pages it serves (its `"pageScripts"`:
          [the kit's server AGENTS.md](../../../src/server/AGENTS.md)), so epic pages and guides colour spell (Q23)
        - it needs only the page's core, so any docs bundle will do
        - left off a page whose spell the page server drew ahead (epic `solid-2-final` P15):  `SpellOnServer`,
          the parser and `BubblyHtml` in the server's process, added by the app's drawing route module
          (`spellDrawingRoutes.server.ts`), `replaces` it;  the kit's `SRV.Drawings`
    - Compiled spell's `<markdown>` blocks stay `<ui-markdown>` (marked):
      they're plain text in a drawing (`LayoutSpell.ts`, `MarkdownBlock`).
- A site DRAWN ON THE SERVER (epic `solid-2-final` P36):  a `<spell-viewer>` given a `base` runs a site whose pages
  own the page's head (`RunSiteHost`'s `ownsHead`, `SiteHeadTags`), and can arrive drawn already.
  - `SiteOnServer` runs it in ONE headless page, address by address, and writes the viewer down as markup
    (`siteCapture.ts`):  declarative shadow roots, each root's adopted sheets as linked files, custom states as
    `data-ui-states`, the program's own elements as stand-ins (`<spell-drawn-view data-spell-tag>`), which never start.
  - The page it's in is `SitePageShell`'s, in pieces a page streams:  the page server's `/sites/<project>/<address>`
    sends the first drawing, then the settled one, then the viewer's script (`siteRoutes.server.ts`);
    `spell site write` writes each page out (the cli's `SiteWriter`).
  - The viewer starting over it keeps the server's drawing showing until its program has drawn
    (`DOMSpellViewerElement.takeServerDrawing()`):  nothing flashes;  the elements inside don't start on their own.
- `<spell-reference-page>`:  a REFERENCE PAGE, made from its source each time, with a person's words about each thing
  (epic `data` P53):  a place's today, from its description (`PlaceReferenceSource`);  the language's and an app's
  reference later, handing it the same shapes (`ReferenceSource`, in its `SpellReferencePage.types.ts`).
  - Its parts are tags of their own, and `::part()`s:  `<spell-reference-section>` (a folded section, drawn once
    opened), `<spell-reference-item>` (a field, a change), `<spell-reference-state>` (how trying it went).
  - A person's words are `--` lines in the place's Spell file (`PlaceWords`, the parser's):  the place's prose under
    its line, a type's or a field's on the first lines inside it.
  - `editable`:  an option-click opens something's words;  the page around saves them (`spell-reference-edit`).
  - Built by `vite.code.config.ts`, as `<spell-code>` is:  `spell-reference-page.js`;  the Spell UI families it draws
    with come from the page (`DRAWN_FAMILIES`, `vite.shared.ts`).
- App UI is the guide to the app's components (epic `epic-workflow` P11):  a Spell guide since epic `editor` P44,
  `@spell/guides/AppUI` (`app/spaces/@spell/guides/AppUI/`), as the Spell UI site is.
  - A page per documented component, `MenuBar.spell`, its address the component's name (`/menu-bar`);  the site
    file, `AppUI.spell`, says where each page is and which group lists it.
  - Shown at `/components/app/` with no editor:  [app/docs/](../../app/docs/) holds the viewer page (the set's
    `sitePage`), its data (`__data/`) and its pictures (`_images/`);  in the editor at `/run/@spell/guides/AppUI`.
  - Its live examples (the web components, the runner's pieces) load `/element/spell.pack.js` from the guide's layout,
    so they need `yarn build:element`.
  - Each page's props, attributes and "Used in" tables come from the code:  `yarn site:data`, drawn by
    `<ui-docs-api family="MenuBar">` from the data the viewer page names.
    - [The data builder](tools/AppUIDataBuilder.ts) reads, for each listed file:
      - its exported components with a banner (`### `<Name>``)
      - their props types ([ComponentSource](tools/ComponentSource.ts))
      - and every JSX use in the app
    - The web components and a view's element:  their vocabularies, by Spell UI's own builder.
    - It writes `components.json5`, in `__data/`, COMMITTED.
    - [Its test](../../tests/app/tools/AppUIDataBuilder.test.ts) fails while:
      - it's stale
      - a listed page isn't in the guide's site file
      - its component's banner doesn't name its page's address (`/components/app/menu-bar`)
    - So rerun it after changing a documented component's banner, props or uses.
    - What it documents, and in which group:  [the hand-kept facts](../../app/docs/__data/pages.json5).
  - Pictures, for what needs the whole editor around it:  `yarn site:pictures [name...]`.
    - headless screenshots of this checkout's running editor, into `app/docs/_images/` ([its script](../../app/scripts/site-pictures.ts))
    - Opening the editor compiles its project:  its `*.spell.js`, declarations and words go in `build/`,
      never committed, so nothing beside its source changes.
  - A new page:
    1. its entry in `pages.json5`, then `yarn site:data`
    2. a copy of a page like it in the guide:  `Notice.spell` for a picture, `SpellViewer.spell` for a live one
    3. its line in `AppUI.spell`, under its group
  - Check the pages:  `yarn site:check --site app <page...> | --all`, in `ui/`.
- `spellEditor/` is `<spell-editor>`'s pane:  the app's CodeMirror editor, as a web component.
  - `yarn build:element` => `spell-editor.js`
  - its demo:  `/demo/spell-editor.html`
  - It edits a server project, and feeds `<spell-viewer>`s what it compiles.
    - That's `SPELL_COMPILED_EVENT`, and `SpellCompiled` in [runner.types.ts](runner/runner.types.ts).
  - Built with `<spell-code>` (`vite.code.config.ts`, epic `solid-2-final` P19, Q31's A), so the two share ONE grammar,
    `spell-grammar.js`'s;  never with `<spell-viewer>`, so the editor's CSS (the bubbly look's) stays out of `spell-app.css`.
    - CodeMirror is a lazy chunk, `spell-editor-codemirror.js`:  the parser compiles, and apps run, before it loads.
    - Pinned by `element.build.test.ts`.
  - Several on a page edit several projects.
    - Each `SpellCodeMirror.states.use()`s its own.
    - Each listens with `SpellCodeMirror.onEdit()`, and its `<FileEditor>`'s `onOpen`, NOT through the app's editor.
    - Its keys are its own copy of the editor page's (`SPELL_EDITOR_HOTKEYS`):  `EDITOR_HOTKEYS` brings the app.
    - No right-click menu of the app's, no Find All References list:  `CodeMirrorMenu` is the app's.
    - NEVER import `UI`, `LazyCodeMirror` or the editor page there.
- Styles:  WWOD §18 › "Plain `.css` beside its component" (no Less).
  - app-wide sheets:  `spell.css`, `syntax.css`
  - The top bar's SPACING is one rule, in `solid/chrome.css` (Owen, 2026-10-24):
    groups at least 60px apart (`--spell-bar-group-gap`), icons in a group 12px apart (`--spell-bar-icon-gap`),
    measured between what's drawn.
    A new item takes its place in a group;  never a margin of its own.
  - A panel's bar (the file tabs, the Inspector's cards) and the palette kept open are the top bar's look (`solid/spell.css`;  epic `editor` T83, I194):
    the top bar's fill and blur (`--spell-menu-bar-fill`, `-filter`) on a layer under it, over the page itself,
    as the panel's glass starts under the bar (`--spell-pane-bar-height`, `solid/EditorTheme.css`).
    - A panel's body is its glass under the code's paper at half strength (`--spell-panel-wash`).
    - The site editor's board bar wears the top bar's colour repainted, `--spell-menu-bar-background`:
      the bar's fill over the theme's wallpaper, so it's drawn with `background-attachment: fixed`.
- Prod builds keep class names (`output.keepNames`, here):
  SEE [parser's AGENTS.md](../../../parser/src/parser/AGENTS.md), `keepNames`.

## Imports

- As WWOD §4, with our own source as `spell/app/app` / `spell/app/app/*`:  a file's path under the app folder's `src/`.
  - e.g. `import { UI } from "spell/app/app/ui"`, `import "spell/app/app/components/spell-code"`
  - Vite's own entries and `index.html`'s script are paths from `app/`, Vite's root:  `../src/app/index.tsx`.
    - The dev server asks for that one as `/src/app/index.tsx`, as a URL can't go above its root:
      `repoSourceInDev()`, in [vite.config.ts](../../app/vite.config.ts), finds it in the app folder's `src/`.
- Nothing imports THIS folder except `cli`.
  And the `<script>` entries in its own pages:  `index.html` and the demos.
- One file here is written by the server:  [paletteGroups.json](ui/paletteGroups.json), the + menu's groups,
  which `/palette`'s Save writes through spaces' route (epic `editor` J275).
  - Moving it:  change `PALETTE_TABLE_FILE` there too.
- It may import spaces' models, `spell/app/spaces` (the same folder, `app/`);
  NEVER `spell/app/spaces/server/node/...`, which is node only.
  - Another folder's files by name (`spell/parser/spell`, `spell/ui/core` ...):
    the app folder's [AGENTS.md](../../AGENTS.md), "Import names and global types".
  - The editor ([editor.ts](editor.ts)) does:
    - a group's projects are `SPACES.SpellProjectRoot`
    - a project's file create, copy, rename and delete are `SPACES.ProjectFiles` (never `SpellProject`'s)
  - The "You" panel ([YouPanel.tsx](solid/modals/YouPanel.tsx), epic `people-and-orgs` P9)
    talks to spaces' people routes in plain JSON:  it never loads the people library.
    - the route:  `/api/people/me`
    - typed by `SPACES.MeAnswer`
  - The name page ([NamePage.tsx](solid/NamePage.tsx), epic `repo-split` P27):  `index.tsx` reads who's at this machine
    (`/api/people/local`) before it draws anything, and asks their name first while nobody is, on this machine.
  - `<spell-viewer>` and Preview (`run/`) load only the light files, without the parser:
    - `spell/app/spaces/models/projectGroups`, which registers spell's project groups
    - `spell/parser/spell/SpellSetup`
    - `spell/parser/spell/SpellUrls`
  - Every project file's URL comes from `SP.SpellUrls`:  `/spaces/<project>/<file>`, compiled files too.

## Decorators

As WWOD §12, plus:

- The toolchain's decorator pre-pass, `spell/toolchain/decorators`, is used by every vite config here,
  `vitest.config.ts` included.
  - The server is fine, as `tsx` is esbuild already.

## Types / Exports

As WWOD §8, plus our self-namespace:

- `UI` ~== `spell/app/app/ui`
