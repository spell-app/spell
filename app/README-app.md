# The editor and the runners

```html
<script type="module" src="/element/spell-viewer.js"></script>
<spell-viewer project="@spell/examples/calculator" toolbar></spell-viewer>
```

_From [the `<spell-viewer>` page](spaces/@spell/guides/AppUI/SpellViewer.spell), which shows it live;
the calculator's `width` left out._

A page needs nothing more:  no framework, no build step of its own, nothing wrapped around the tag.
It runs [the Calculator example](README-examples.md), a program written in English,
inside the element's own shadow root, with a toolbar holding Restart and Debug.

- The page loads about 590 KB of JavaScript, as built and before compression:
  the element, Solid and Spell UI's core, and the app's own copy of Spell's runtime.
  After that it loads only the Spell UI widgets the calculator draws, each the first time one appears.
- It never loads the editor.
  CodeMirror, the code editor with Spell's language service in it, is a 681 KB file of its own,
  and only a `<spell-editor>` asks for it.
- The JavaScript comes from the page server, which compiles
  [Calculator.spell](spaces/@spell/examples/calculator/Calculator.spell) when it starts, or the first time it's asked.

The same code runs that calculator in three places:  in this element, in the editor in your browser,
and in VS Code's Run Project panel.
It all lives in [src/app/](src/app/), Spell's editor:
the web app where you write Spell on one side and watch it run on the other.
It's [Solid](https://docs.solidjs.com/) 2 on [Spell UI](https://github.com/spell-app/spell/blob/main/ui/README.md)'s components,
with [CodeMirror](https://codemirror.net/) 6 for the text.

Its server isn't in this folder:
it's [spaces'](README-spaces.md#the-servers--an-api-that-nothing-starts), a route module on the page server.
Vite builds the app from [app/](app/), which also holds the demo pages and App UI's docs pages;
the rules for working in either are [app's AGENTS.md](src/app/AGENTS.md).

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"-apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif","fontSize":"15px","primaryColor":"#EFECFB","primaryBorderColor":"#6550CA","primaryTextColor":"#1A1C27","secondaryColor":"#F4F1E9","tertiaryColor":"#F7F6FC","lineColor":"#7F6FD6","textColor":"#7F6FD6","clusterBkg":"#F7F6FC","clusterBorder":"#B9B0E8","titleColor":"#1A1C27","edgeLabelBackground":"#F7F6FC","actorBkg":"#EFECFB","actorBorder":"#6550CA","actorTextColor":"#1A1C27","actorLineColor":"#9C90DE","signalColor":"#7F6FD6","signalTextColor":"#7F6FD6","labelBoxBkgColor":"#EFECFB","labelBoxBorderColor":"#6550CA","labelTextColor":"#1A1C27","loopTextColor":"#7F6FD6","noteBkgColor":"#F1E7D4","noteBorderColor":"#C9B48A","noteTextColor":"#1A1C27","activationBkgColor":"#DCD6F7","activationBorderColor":"#6550CA","sequenceNumberColor":"#FFFFFF"},"flowchart":{"curve":"basis","padding":12,"nodeSpacing":40,"rankSpacing":44}}}%%
flowchart TB
  subgraph web["the editor app"]
    routes["the routes:  /edit, /run, the chooser"] --> screens["the screens:  panes, menus, dialogs"]
    screens --> store["editor:  the one store"]
    screens --> codemirror["CodeMirror, asking the language service in the page"]
  end
  store --> runner["the runner:  runCompiled()"]
  panel["VS Code's Run Project panel"] --> runner
  element["&lt;spell-viewer&gt;, on any page"] --> runner
  runner --> runtime["a copy of the runtime:  spell-runtime.js"]
  runtime --> program["your program, drawing on the page"]
  %% the Spell look:  yarn mermaid:pretty
  classDef default fill:#EFECFB,stroke:#6550CA,stroke-width:1.5px,color:#1A1C27,rx:8px,ry:8px
```

_Three hosts, one runner:  every program runs on a copy of the runtime, never on the page's own._

## Four elements, for any page

Each one is a real tag, with attributes, events and a script API,
written on [the kit's element framework](https://github.com/spell-app/spell/blob/main/README/element.md);
each has a folder of its own in [src/app/components/](src/app/components/).
So a plain HTML page can hold one, as the demos below do.
Inside a framework's page is another matter:  Spell UI's `<ui-dropdown>` has been checked in React, Solid and Vue
([Spell UI and frameworks](https://github.com/spell-app/spell/blob/main/ui/README-frameworks.md)), and these four haven't been yet.

| Tag | What it does | What you set |
| --- | --- | --- |
| `<spell-viewer>` | runs a project, with an optional toolbar and a debug pane below it:  the Type Explorer, the Thing Explorer and the console;  a root of its own, so the page needs nothing around it | `project` or `src`:  what to run;  `editor`:  a `<spell-editor>` to take programs from;  `toolbar`;  `debug`:  the pane's first tab |
| `<spell-editor>` | CodeMirror with tabs, editing a project on the page server;  it compiles as it opens, two seconds after typing stops and on Cmd+Enter, and hands what it compiled to its apps | `project`;  `file`:  the one to show first;  `app`:  a selector for the apps it feeds |
| `<spell-code>` | Spell UI's `<ui-code>`, drawing Spell in the bubbly look from Spell's own parser:  each declaration on a band, what was typed in pills;  once it loads, every `<ui-code language="spell">` on the page is drawn so too | `language`:  `spell` unless it says otherwise;  `line-numbers` or `wrap`:  coloured lines instead;  `appearance="plain"`:  no frame of its own, inside a box that has one |
| `<spell-markdown>` | Spell UI's `<ui-markdown>`, drawn by spell-parser's own markdown engine, its Spell blocks coloured | `editable`:  Write and Preview tabs |

Put them on a page either way:

```html
<!-- by itself:  a <spell-viewer> is a root, and loads what it draws -->
<script type="module" src="/element/spell-viewer.js"></script>
<spell-viewer project="@spell/examples/Solitaire" toolbar debug="explorer" height="640px"></spell-viewer>

<!-- as a component pack, under a <ui-root>:  here an editor beside the app it feeds -->
<script type="module" src="/element/spell-ui.js"></script>
<ui-root>
  <ui-components source="/element/spell.pack.js"></ui-components>
  <spell-editor project="@spell/examples/calculator" app="#calculator" height="420px"></spell-editor>
  <spell-viewer id="calculator" project="@spell/examples/calculator" toolbar></spell-viewer>
</ui-root>
```

_From [the `<spell-viewer>` page](spaces/@spell/guides/AppUI/SpellViewer.spell) and the demo page [spell-editor.html](app/demo/spell-editor.html),
their styles and headings left out._

- `/element/...` is the page server's:  it serves the app's `dist-element/`, which `yarn build:element` builds.
  It serves it under every worktree's address too (the settings' `engineRoutes`), so App UI's pages find `spell.pack.js` there.
- The demos are on the editor's own server, port 3000 when it's free:
  `/demo/spell-editor.html`, and two more below.
  To see them, from spell-app's folder:  `yarn build:element`, then `yarn start`.
- A `<spell-viewer>` loads each tag inside it the first time it appears, from beside its own script:
  a `<spell-editor>` inside one brings `spell-editor.js`, and a page of apps loaded this way never does.
- An editor and its apps link from either side:  the editor's `app="#calculator"`, or an app's `editor="#todos"`.
  Two apps may follow one editor;  an app that names only its editor waits for the editor's first compile.
- On a page with Spell UI of its own, like a docs page, they use that page's Solid and Spell UI core:
  never a second copy.
  How a component pack loads, and why one Solid matters:
  [the element framework](https://github.com/spell-app/spell/blob/main/README/element.md), "Packs and `<ui-root>`".

Where it stops:
- **An editor saves.**
  Every compile saves the files edited since, and Cmd+S saves, back to the project on disk,
  through the page server's API:  saved as this machine's person, whoever's signed in.
  A page with a `<spell-editor>` is for your own machine, not the open web.
- The pack defines all four tags as it registers, so it fetches `spell-editor.js`, 2.0 MB, even where no editor is.
  CodeMirror still waits for an editor to open.
  A page of apps alone is lighter loading `spell-viewer.js` by itself.
- Only a checkout's page server serves the elements today:  the `spell` package on npm ships the app's code,
  but not its element bundles, `dist-element/`, which are never committed either;
  so a fresh checkout serves nothing there until it's built.
  `src` runs a compiled program from any address;  `dist-element/` copied to another host hasn't been tried.

<details>
<summary>Every attribute, event and script call of the app and the editor</summary>

`<spell-viewer>` takes `<ui-root>`'s attributes too, since it is one;  where both name one, these win.

| `<spell-viewer>` | What it does |
| --- | --- |
| `project` | what to run, from the page server's `/api`, sources and all:  `@spell/examples/Solitaire`;  its Type Explorer then shows each declaration's Spell and compiled code |
| `src` | what to run, from anywhere:  `apps/Solitaire.spell.js`, with its scope pack, declarations, words and the projects it imports beside it |
| `scopes` | where its scope pack is, if not where `project` or `src` says |
| `name` | its name in the toolbar;  default, its project's |
| `editor` | a CSS selector for a `<spell-editor>` in the same document or shadow root:  it runs what that editor compiles, and what it compiled already |
| `toolbar` | shows the toolbar:  its name, Restart, Debug |
| `debug` | opens the debug pane to start, on `explorer`, `things` or `console` |
| `width`, `height` | `fluid`, the default, or a CSS length (`50%`, `30em`), set as its inline style;  a fluid height is the app's, plus the debug pane if it's open |
| `assets` | where Lato, `spell-app.css` and the icon packs are;  default, beside its script |
| `display` | while its widgets load, as `<ui-root>`'s:  `immediately`, the default, draws them as they arrive;  `when-ready` keeps the space empty till they're all in;  `skeleton` draws placeholders |
| `icons` | the icon packs for everything inside it;  default `fomantic`, the names its toolbar and panes use.  The page's own icons, outside it, keep theirs |
| `run(compiled)` | runs code pushed to it, a `SpellCompiled`:  `{ projectId, compiled }`, and the scope pack, declarations and words if you have them.  Pushed code wins over `project` and `src`, and works before the element joins the page |
| `restart()` | runs it again afresh:  the toolbar's Restart |
| `pushed` | the property holding the code pushed to it last;  dropped when `project`, `src`, `scopes`, `name` or `editor` changes |
| `spell-open` | the event a Type Explorer link sends:  `detail.href` is the source it points at, `spell:/@spell/examples/Solitaire/Solitaire.spell#L12` |

| `<spell-editor>` | What it does |
| --- | --- |
| `project` | what to edit, from the page server's `/api`, as `<spell-viewer project>` names it;  edits save back to it |
| `file` | which file to show first, `Card.spell`;  default, its first Spell file, with tabs for the others |
| `app` | a CSS selector for the `<spell-viewer>`s it runs what it compiles in, `#game`;  an app can name the editor instead |
| `width`, `height` | a CSS length, set as its inline style |
| `assets` | where `spell-editor.css` and Lato are;  default, beside its script |
| `compile()` | saves the files edited since, then compiles now;  resolves with what it compiled, or `undefined` when there were errors |
| `save()` | saves the files edited since the last save |
| `compiled` | the property holding what it last compiled with no parse errors |
| `spell-compiled` | the event it sends after each such compile, bubbling out of its shadow root:  `detail` is what it made, its project, JavaScript, scope pack and declarations |

- An editor compiles without CodeMirror, so its apps run before CodeMirror has arrived.
- Several editors on one page edit several projects;  two editors of one project share its files,
  so typing in one shows in the other.
- Leaving the page releases an element a moment later;  a move in one go keeps it.
- On a page with Spell UI of its own, they borrow its copies through `SpellUI.packModules`.
  `<spell-code>` and `<spell-markdown>` borrow the families they extend too, so that page's `packModules`
  must also name `spell/ui/components/ui-code` and `spell/ui/components/ui-markdown`,
  or they stop with an error saying so.

</details>

### Its markup can be the app's drawing

Put markup inside a `<spell-viewer>`, and that markup is what the app draws, with the program's things in it:

```html
<spell-viewer project="@spell/examples/Solitaire" name="Solitaire">
  <div class="row">
    <div class="title">Klondike Solitaire</div>
    <div class="score">Score {the score of the solitaire}</div>
    <button on-click="{auto play}">AutoPlay</button>
  </div>
  <div class="row">
    <solitaire-discard-pile id="discards"></solitaire-discard-pile>
    <solitaire-stock-pile>
      <spell>
        when double clicked
          play from the stock
      </spell>
    </solitaire-stock-pile>
    <div></div>
    <solitaire-foundation id="clubs"></solitaire-foundation>
    <!-- diamonds, hearts and spades the same -->
  </div>
  <div class="row">
    <solitaire-tableau id="T1"></solitaire-tableau>
    <!-- T2 to T7 the same -->
  </div>
  <div>{the number of cards in the stock of the solitaire} cards left in the stock</div>
</spell-viewer>
```

_Trimmed from [the Klondike layout demo](app/demo/klondike-layout.html):  the game's own drawing isn't drawn;
this markup is._

- `{the score of the solitaire}` is a hole:  Spell, read against the running program, its value kept live.
- `on-click="{auto play}"`, and a `<spell>` block inside any element, are its handlers.
- Each view's tag is the program's thing its `id` names:  `<solitaire-tableau id="T1">` is the game's `Tableau#T1`.
  With no `id`, it's the program's one thing of that template, like the stock.
- A `<markdown>` block draws as formatted text, its holes live too.
- Holes and handlers compile in the page, so a layout with Spell in it loads Spell's parser,
  about 390 KB more;  a layout without any doesn't.
- Quote an attribute's Spell.
  Unquoted, the browser splits it into words, and a word used twice is lost:  `{the score of the game}` loses a `the`.
- Spell that doesn't read shows ⚠ where it was, and the rest of the page draws.

## One runner, three places

What the three hosts share is [the runner](src/app/runner/).
What differs is who compiles, and what runs a program again:

| Where it runs | Who compiles | Its copy of the runtime | What runs the program again |
| --- | --- | --- | --- |
| the editor's App pane | the page itself:  `editor.compileApp()` | ONE for the page, `editor.loadRuntime()`:  the editor runs one program at a time | a compile, two seconds after typing stops;  `Mod+Enter`;  Restart |
| VS Code's Run Project panel | the language server, asked by the panel | the panel's own | each compile, a save, and `<Project>.spell.js` changing on disk;  a failed compile sends nothing, so the last good app keeps running |
| `<spell-viewer>` | the page server, when the compiled file isn't there yet;  or the `<spell-editor>` it follows | its OWN, one per element | its editor's next compile;  Restart, which fetches the program afresh |

A program isn't a component, and it doesn't run in an iframe.
It's an ES module, and `runCompiled()` ([runCompiled.ts](src/app/runner/runCompiled.ts)) runs it in the page itself:

1. It takes down the app the last run started, and resets the runtime.
2. It reads back what the program remembered last time:  its props declared `remembered` (`core.remember()`),
   kept in the browser under its project's address.
3. It points the program's imports at real addresses:
   - `@spell/core` at the runtime copy this host loaded
   - each other project it imports, `@spell/project/<address>`, at a `blob:` URL of that project's compiled file:
     fetched afresh once per run, deepest first, so a recompiled library shows at once
   - each component pack it draws with, `@spell/pack/<address>/__pack/<name>.pack.js` (a project's own elements,
     below), at an empty module:  the pack itself is loaded onto the page first, in the same walk, deepest first,
     through the host's `loadPack` (Spell UI's `ComponentPacks.load()`, once per page), so its tags are defined before
     the program draws
4. It imports the program from a NEW `blob:` URL every time.
   The browser caches a module by its address:  the same one twice would hand back the old program, unrun.
5. It hands the program's top-level things to `core.things`, for the Thing Explorer.
6. It answers the error message if the program threw, else `undefined`;  the stack goes to devtools too.

No import map:  a page has only one, and each `<spell-viewer>` needs its own `@spell/core`.

The edges:
- A program remembers only when its host names its project, as the editor and `<spell-viewer project>` do.
  - Each prop is kept under the project's address and its own name:  `owen@spell/hello:theme`, say.
  - It comes back on every run, Restart's too.
  - A `<spell-viewer src>` names none, so it remembers nothing.
  - **Not yet:**  VS Code's runner names none either.
  - Tests never remember:  a test mustn't change what your own runs remember.
- Two projects that import each other stop the run:  `Projects import each other: ...`, naming the loop.
- VS Code's runner asks its extension for each project the program imports, which asks the language server
  (`spell/compiledImport`):  that project's compiled file, compiled first if it has none yet.
- **Not yet:**  VS Code's runner loads no component pack:  the program runs, says so on its console, and that
  pack's elements don't draw.

### A project's own elements:  its component pack

A project may ship custom elements of its own:  its project file says so,
`"componentPack": { "name": "widgets", "prefix": "widget-" }` ([the spaces README](README-spaces.md)), and its
families are in its `components/` folder, written as any component pack's are (Spell UI's `AGENTS.md`, "Component
packs").
- Built with its compiled output, by `spell compile`:  `__pack/` beside `<Project>.spell.js` in the project's build
  folder (`ProjectPack`, the kit's `ComponentPack`), only when its sources changed;  none of it committed.
  - A page asking for a pack file that isn't there has its project compiled first (`ProjectBuild.builtFirst()`), so a
    fresh checkout, or a page server just deployed, builds it on its first request;  a deploy needs only
    `spell compile --stale`, and `spell app preview` copies it with the project's other built files.
- Loaded wherever its project runs, and wherever a project importing it runs, at any depth:  its running code, and
  every importer's, starts `import {} from "@spell/pack/..."` (the importers' from the declarations of what they
  import), and the runner loads it (above).  The editor's App pane, the run page and `<spell-viewer>` all do.
- Saved, it updates every open page using it, with no reload:
  - the page server's one watch of the spaces (the same that tells open pages a file changed) sees the save;  once a
    project's `components/` (or a file its elements import) has been quiet a moment, it rebuilds that pack,
    unminified, one at a time per project (`spell compile --pack`, in the child it compiles with), and its live
    reload says the pack's script changed
  - the page (the editor's, the run page;  `PackHotSwap`) runs the rebuilt script in place:  only the families whose
    sources changed are swapped in and re-render;  a new tag reloads the page once.  About four seconds.
  - from Spell's own dev server (`yarn start:dev`), the editor loads the pack's SOURCE entry instead (`<name>.pack.ts`,
    the same catalog and families), and Vite's hot replacement takes a save, the way Spell UI's own elements do:
    the same swap underneath (the kit's `HotDefinitions`), only the new code brought by Vite;  about half a second
    (`projectPacksInDev()` in [the editor's Vite config](app/vite.config.ts));
    `?packs=built` in the page's address loads the built script all the same

### Every program gets its own runtime

Programs run on `spell-runtime.js`, a copy of [spell-parser's core](https://github.com/spell-app/spell/blob/main/parser/README-core.md) built into each bundle,
never on one the page itself imported.
Each `<spell-viewer>` loads a copy of its own.

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"-apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif","fontSize":"15px","primaryColor":"#EFECFB","primaryBorderColor":"#6550CA","primaryTextColor":"#1A1C27","secondaryColor":"#F4F1E9","tertiaryColor":"#F7F6FC","lineColor":"#7F6FD6","textColor":"#7F6FD6","clusterBkg":"#F7F6FC","clusterBorder":"#B9B0E8","titleColor":"#1A1C27","edgeLabelBackground":"#F7F6FC","actorBkg":"#EFECFB","actorBorder":"#6550CA","actorTextColor":"#1A1C27","actorLineColor":"#9C90DE","signalColor":"#7F6FD6","signalTextColor":"#7F6FD6","labelBoxBkgColor":"#EFECFB","labelBoxBorderColor":"#6550CA","labelTextColor":"#1A1C27","loopTextColor":"#7F6FD6","noteBkgColor":"#F1E7D4","noteBorderColor":"#C9B48A","noteTextColor":"#1A1C27","activationBkgColor":"#DCD6F7","activationBorderColor":"#6550CA","sequenceNumberColor":"#FFFFFF"},"flowchart":{"curve":"basis","padding":12,"nodeSpacing":40,"rankSpacing":44}}}%%
flowchart TB
  page["a page with two &lt;spell-viewer&gt;s"] --> a["&lt;spell-viewer&gt; for the calculator"]
  page --> b["&lt;spell-viewer&gt; for the to-do list"]
  a --> ra["runtime copy A, from its own blob: URL"]
  b --> rb["runtime copy B, from its own blob: URL"]
  ra --> pa["the calculator:  its things, console, listeners"]
  rb --> pb["the to-do list:  its things, console, listeners"]
  ra -.-> solid["the page's one Solid and Spell UI core"]
  rb -.-> solid
  %% the Spell look:  yarn mermaid:pretty
  classDef default fill:#EFECFB,stroke:#6550CA,stroke-width:1.5px,color:#1A1C27,rx:8px,ry:8px
```

_Each app has a runtime, and so things, of its own;  they all draw with the page's one Solid._

- Each `<spell-viewer>` fetches the runtime's text once per page, 279,580 bytes, then imports a fresh copy per element
  from a `blob:` URL of its own ([loadRuntime.ts](src/app/runner/loadRuntime.ts)).
  So two apps on a page share no things, no console, no event listeners and no mount point.
- What each copy holds, and what they share, is one rule for the dev server and the production build
  (`PER_COPY`, in [vite.config.ts](app/vite.config.ts)):
  - its own:  core and the runner
  - shared:  Solid, Spell UI, `spell/util` and the places
- The program draws with the page's Solid, into a `<div>` its host hands it and never touches again.
- `core` lives in `spell-runtime.js` alone:  the build tests fail if any other chunk of the app holds it.
- Hand `defineElement()` or `useElement()` a view from another copy, and it warns, naming the class.

### A recompile keeps what the program made

Change a rule while a game is on the table, and the game stays on the table, drawn the new way.

The runner asks the runtime to carry the last run's things over (`keepThings`, then `core.carryOver()`):
each top-level thing, matched by name and type, takes the old one's state, as a thing of the NEW class.
It also skips the program's start, so nothing deals again.
The console says what came over:  `Kept ... from the last run:  Restart starts afresh.`

It starts afresh instead, and says why on the console, when:
- you press Restart:  a new deal, on purpose
- the edit changed the program's start
  - in a project of several files:  the file that starts its app, like Solitaire's,
    if it has a `start the game` line;  an edit to a file of templates, like the card's, keeps the game
  - in a project of one file:  the lines that start its app or run its tests
  - either way, a file more or less
- one of the last run's things can't come over:  its template changed, say
- it's a different program:  the editor carries things over only for the project it ran last

And a run that throws doesn't cost you the game:
the next good compile carries over the things of the last run that finished.
How a thing comes over (a property added, dropped or retyped):  [spell-parser's core](https://github.com/spell-app/spell/blob/main/parser/README-core.md).

### A view is its own element

Declare a template a `view`, and each of its things draws as a custom element of its own, named after the app.
Here's the card, every line of it;  in an app named `solitaire`, it draws as `<solitaire-card>`:

```spell
a "card" is a view
	its "suit" is one of clubs, diamonds, hearts or spades
	its "color" is
		red if its suit is diamonds or hearts
		black otherwise

	its "rank" is one of ace, 2 ... 10, jack, queen, king
	it "is a face card" if its rank is jack, queen or king
	it "is a (rank)"
	it "is the (rank) of (suit)"
```

Compiled to TypeScript, it's two classes:  the card, and the element that draws it.

```ts
export class Card extends View {
  static elementTag = core.defineElement(this, "solitaire")
  // ... its suit, color, rank and aliases
}

export class CardElement extends SpellElement<Card> {
  @E.proto static vocabulary = SpellElement.vocabularyFor("solitaire-card", "card", [
    { name: "suit", kind: "string", description: "Its suit." },
    { name: "rank", kind: "string", description: "Its rank." }
  ])

  isARank(rank: (typeof Card.Ranks)[number]) {
    return this.currentThing?.isARank(rank)
  }

  isTheRankOfSuit(rank: (typeof Card.Ranks)[number], suit: (typeof Card.Suits)[number]) {
    return this.currentThing?.isTheRankOfSuit(rank, suit)
  }
}
core.useElement(Card, CardElement)
```

_Trimmed from `spell compile --stdout --target ts/solid`:
the card's members, its types and its JSX declaration left out._

- The element is a Spell UI component, [SpellElement](src/app/runner/SpellElement.tsx):
  a shadow root with the page's theme, then the template's own `<css>` block.
- Its outside is its template's.
  Each property is an attribute and a property, kept the same on the element and its thing, both ways;
  each of the template's methods is a method of the element, so a page's script can ask `card.isARank("ace")`.
- A property holding a thing shows as that thing's reference:  `<solitaire-card pile="Tableau#T1">`.
- A property never set shows no attribute, as an HTML element's doesn't, though it reads as its default:
  a card with no direction reads `up`, its first choice, and the inspector shows no `direction`.
  A property its template always gives, like a tableau's layout, shows whatever it is.
- Each drawn thing is its own error boundary:  one that fails shows a stand-in and sends `ui-error`,
  and the rest keeps drawing.
- There's ONE tag per type per page, shared by every runtime copy on it.
- Compiled to JavaScript, the card names its tag and no more, and the page builds the element from the template,
  adding what TypeScript writes out:  so both targets draw the same element.

Because it's a real tag, a plain page can write one by hand.
[The drawable elements demo](app/demo/drawable-elements.html) runs Solitaire in a hidden `<spell-viewer>`,
which defines its tags, and then:

```html
<solitaire-card class="ace" rank="ace" suit="spades" direction="up"></solitaire-card>
<solitaire-tableau id="T1"></solitaire-tableau>
<button onclick="document.querySelector('.ace').turnOver()">ace.turnOver()</button>
```

_Trimmed from the demo.
`direction` is Solitaire's card's own, up or down;  the card above has none._

- A tag written by hand with no `id` makes its own thing:  a new ace of spades.
- `<solitaire-tableau id="T1">` is the hidden game's own tableau, its cards and all.
- `turnOver()` changes the ace's `direction` attribute too, so the browser's inspector shows the change.
- **Not yet:**  attribute and method names come in English only.

### The explorers read files, not the parser

A `<spell-viewer>` can show what a program made and what it declares without the parser on the page:
each explorer reads something the program or its compile left behind.

- The **Thing Explorer** reads the runtime copy's `core.things`:
  every thing, and every list, registers itself as it's made, and the program's exports are its top-level things.
  - It labels their members in Spell's words, `move (a card) to (a pile)`,
    from the project's words file, `<Project>.en.js`, built with its compiled code.
  - With no words file, each goes by its name:  `move to pile`.
- The **Type Explorer** reads the project's scope pack, `<Project>.scopes.js`.
  - In a `<spell-viewer>` it's read-only, and a link in it sends `spell-open`.
  - The editor shows none:  its Reference tab reads the same tree from the language service in the page, which has
    the parser at hand ([the Program panel](#run-edit-and-design--the-app-and-the-program-panel)).
  - Who writes the packs, and what's in one:
    [scope packs](README-lsp.md#scope-packs--the-type-explorer-without-a-parser).

## The editor:  one object behind every pane

<img src="docs/images/examples/calculator.png" width="720" alt="The Spell editor on the Calculator:  its code on the left over the program's output, the calculator running on the right over its compiled JavaScript and the Spell tree">

_The editor on the Calculator:  the code and the compile log on the left;
the running app, its compiled JavaScript and the Spell tree of the cursor's line on the right._

Here is the whole of the Restart button in the app's header, and the whole of what it calls:

```tsx
<Action title={appTexts.text("restart")} icon="redo" onClick={() => editor.restartApp()} {...props} />
```

```ts
async restartApp(): Promise<void> {
  editor.startAfresh = true
  await editor.compileApp()
}
```

_From [Actions.tsx](src/app/solid/Actions.tsx) and [editor.ts](src/app/editor.ts), docstrings left out._

That's the shape of the whole app.
All of its state, and everything it does, lives in ONE object, `editor`:  its store and its controller in one.
The panes read it;  the buttons and the keys call it, and do nothing else.

If you know React, there's no `useStore` hook and no selector.
`editor`'s fields are cells, from [the kit's reactive engine](https://github.com/spell-app/spell/blob/main/README/util.md):  values that know who read them.
A bridge makes Solid follow them, so a pane that reads `editor.project` draws again when it changes,
and a read right after a write sees the new value.
The panes themselves are Solid, which looks like React in JSX but runs a component once:
after that, only what read a changed value updates.

- What it holds:  the project group, the project, the file, the selection, a notice and an error.
- What it does:
  - shows a page:  `showEditor()`, `showRunner()`, `selectPath()`
  - makes, copies, renames and deletes projects and files,
    through [spaces' models](README-spaces.md#the-models--making-projects-not-compiling-them)
  - compiles and runs:  `compileApp()`, `compileAppSoon()`, `restartApp()`
  - asks and tells:  `alert()`, `confirm()`, `prompt()`, `choose()`, `showNotice()`, `showError()`
  - makes a property editor page for one of the project's types, `Card.editor.html`:  `createPropertyEditor()`
- Two habits make it easy to extend:
  - Its methods say `editor.x`, never `this`, so they can be handed around unbound:  `setTimeout(editor.compileApp)`.
  - A method reports its own failure with `showError()`, rather than throwing at the button that called it.
- It's a debug global:  type `editor` in the browser's console.
  There `core` is the running program's runtime, and `parse()`, `compile()` and `tokenize()` are Spell's parser's.

A compile, in the order the Program panel's Output tab logs it:
1. `compileApp()` clears the console, and compiles the project in the page with spell-parser's parser and writers.
   It saves the result, `<Project>.spell.js`, through the page server's API.
2. It logs that JavaScript, its lines numbered, under "Compiled to javascript".
3. `executeCompiledApp()` runs it on the runtime, carrying things over when it's the project it ran last.
4. The console ends "Example executed without errors.", or with the error.

### A page file

A page file, a page written the way it reads (`"form usage" is a notebook page`, its body indented under it),
opens as text in the code editor:  coloured, with errors and hover, as any Spell file.
- What a page can say is [Spell's page](https://github.com/spell-app/spell/blob/main/parser/README-spell.md#pages-written-as-they-read).

### The editor in Spell

The editor is being written in Spell, a piece at a time, so one day it can be edited in itself.
It's ONE project, `spell-editor`, in the group `@spell/editor`, beside the examples, and ONE file, `SpellEditor.spell`:
you open and change it in the editor, as any project (epic `editor` P22, P29).
The group is listed on your own machine only, never in the public preview.

```text
app/spaces/@spell/editor/spell-editor/SpellEditor.spell   the app `spell editor`:  its views, the bar, the panes, the tabs and the menus
app/src/app/pages/SpellEditor.tsx                           what's in each section of the bar and each pane, each a thing that draws itself
app/src/app/solid/MenuBar.tsx                               what each action does, and the rows that follow the editor (Undo's)
app/src/app/solid/FileTabs.tsx                              the tabs:  which files there are, what showing one does
```

- `spell editor is an app`, holding its views as members:  `editor bar`, `editor layout`, `file tab bar`,
  the `project menu`, and the bar's menus, `file menu`, `edit menu`, `view menu` and `run menu`.
- The menus are drawn in Spell:  each a Spell UI `<menu>` of the app's `<action "save"/>`s and `<divider/>`s,
  each row its action's title, icon and key, greyed and ticked live, as the actions say.
  - A row's click runs its action through the core;  what it DOES is the editor's, handed over by its name.
  - What follows the editor (Undo's title, the selection's part actions, the Inspector's cards, Theme ›)
    is the editor's own, drawn in a hole the Spell leaves for it.
  - A row that does what one of the words that drive the editor does is named for them, in short form:
    View › Switch to Edit Mode is `switch the editor to edit mode` (epic `language` P71).
    - Its click runs the same command a Spell line does, through the editor's driver
      ([EditorDriver.ts](src/app/solid/EditorDriver.ts)), so a menu, a tour and an app's button do the same thing.
    - The words, and which an app may use:  [README-spell](../parser/README-spell.md#driving-the-spell-editor).
- A tab's right-click menu is a `<context-menu>` inside each tab:  Duplicate, Rename, Delete.
- A `.spell` file the editor imports is compiled as it builds, by `spell compile`, in a small Vite step.
- It runs on the layout's own copy of the runtime, so a program's run never touches it.
  A program's things stay the only ones in the Views card, and its console stays its own.
- It costs a second copy of the 84 KB runtime on the first load, on the page's one Solid:  about 1% more script.
  The tabs show no later:  they already wait for the project's files.
  The top bar does:  about 170 to 300 ms on a local server.
  So a hero covers the whole page until the bar and the code are ready, and nothing appears piecemeal.
- The panes are `<ui-split-panel>`s, Spell UI's.
  A pane that isn't showing stays hidden in its place, so the running app keeps running as the others come and go.
- The page's loading hero stays up until they're drawn:  about 60ms later on a local server, 670ms instead of 610ms,
  with the running app at the same time as before.
- What Spell can't reach yet, it's handed, by the small piece of TypeScript beside it.
- The menus' titles are written in English in the Spell, and shown in the page's language:
  the editor hands the Spell the same texts in that language, by each English title (`appTexts.titles`).
- Opened as a project, its app pane shows each of the app's views in a zone of its own, drawn from the code as you
  type (`<EditorZones>`, epic `editor` T63):  the bar, the layout, the file tabs, each menu drawn open, the home row.
  - The zones are the app's views, in its order, read as it runs:  a view you add shows by itself.
  - What the editor draws in a view's place for it (a pane, the Spell menu's projects) is a grey stand-in naming it.
  - A modal (About Spell, Versions) waits behind a Show button, filled with sample words:  open, it covers the page.
  - A zone whose drawing throws shows the error;  the others go on drawing.
  - It runs on the programs' copy of the runtime, afresh each compile, as a layout:  its app never starts itself.
  - Until I122 the pane showed a second whole editor in a frame, reloaded on every keystroke, which locked the page up.
  - The editor you're using runs the Spell as it's saved.
    At the house site (`test.spell.app`) a save is your draft, so it changes only once you Publish;
    on this Mac's own address it's written in place, and the editor takes it at once.
- The names the editor fills or reads in it by name (`code is showing`, `file tab bar`, `save` ...) are ONE list,
  [editorNames.ts](src/app/layout/editorNames.ts), each saying what it's for (epic `editor` I123).
  - Renamed in the Spell, one is an error under its type as you type, saying the editor needs it.
  - Loaded without one, the editor shows ONE notice naming every name missing, and draws what it can.
  - A rename on purpose:  change it in the list too, and the TypeScript points at each use.
- It loads once for the page (`loadEditorSpell()`), and each view draws where it belongs.
  The bar, the panes and the menus are drawn in place, with no element of their own, so the editor's sheets reach them;
  the file tabs as their view's own element, with its own sheet.

### The Inspector:  look inside the running app

The Inspector's button, first of the top bar's icons, opens the Inspector, a column at the window's far right.
Point at the app and a part of it is outlined;  click, and its properties are there to change.
- A drawn Spell thing, a card in Solitaire:  its type's properties, in bands named by its file's groups,
  in the file's order (rank, suit, names, drawing), then those it inherits (two sided view).
  - What it works out, Value, Color, Picture, is a face card:  its value as text, read only, live as the game plays.
  - Its built-in `id` last, folded.
  - A type may lay its card out itself:  Solitaire's card does, in
    [Card.editor.spell](spaces/@spell/examples/Solitaire/Card.editor.spell), `<property-editor "card">`
    (the same as `"card" is a property editor`, its markup indented under it).
    - Its own file, `<Type>.editor.spell`, or one for the project, `<Project>.editors.spell`:
      never compiled, read by the Inspector (`propertyEditorInSource()`).
- A Spell UI control, a button or an input:  its attributes, as its tag names them.
- Alt-click picks any Spell UI element, the text inside a card too.
- A change shows in the app at once:  set a card's direction to `up` and it turns over.
- It also goes into the program's text, touching only those characters, so the file's tab shows its unsaved dot and Save saves it.
  Where it goes depends on where the value lives, and for a thing on the switch beside its name,
  `This foundation | All foundations`:

  | Where the value comes from | What a change does |
  | --- | --- |
  | Written on the drawn tag | Changes it there |
  | Not on the tag yet | Adds it to the tag |
  | The line that made the thing, `a new foundation with suit = clubs` | This one:  changes it there;  All:  read only, with a link to that line |
  | Not on that line yet | This one:  adds it there;  All:  read only, the code gives it no starting value |
  | The type sets it, `its "layout" is stacked` | This one:  writes nothing, it says to use All;  All:  changes it there |
  | The type's default, `set its count to 0` in `when creating a counter` | Changes it there, and every thing still holding the old one |
  | Code:  an expression, or `suit = the suit` in a loop | Writes nothing, and the card says so, with a link to the code |
  | Nothing in the source says:  the program set it | Writes nothing, and the card says so |

  - ⌘Z undoes it:  the editor's own history, `editor.history`, titled in the Edit menu ("Undo Change Suit").
    In the code, ⌘Z is the code editor's;  in Run, the program's.
  - It works with the code editor not loaded:  a file owns its text, and the code editor only shows it.
  - Save also saves what the side bar changed in files not showing.
  - A thing made in a loop has no line of its own, as a card a deck makes:  "This card" is there to play with,
    and says "Changes to this card can't be saved."
    It starts there when nothing can change for all of them, and on "All" otherwise;  a thing with its own line starts on "This".
  - A type's `when creating a ...` runs after the line that made the thing, so a value it sets can't be given by that line.
  - Each field shows where its value comes from, in `<ui-property-editor origins>`:  a dot and a reset when it's set here,
    a quieter label when it comes from somewhere else, read only and a link when it's code;  its label's tooltip says where.
- Under its properties, its Events:  what it does when people touch it, in the program's own words,
  each with its code under it.
  - A card's `on click` (`play it`);  a tableau's `it can give up a card if` (`the card is face up`).
  - The Code card's Add Event adds one, kept with the project;  its Add Action writes an empty action,
    `to "new action"`, to rename in its signature.
- Then its Actions:  a button for each thing that can be done to it, `play it`, `turn over`.
  - One that takes something has a field after it:  `put it on a pile` a select of the game's piles.
  - A press does it in the running app;  one that can't run now is dimmed, its tooltip saying why.
- The click goes to the Inspector, never the app;  inspecting stops once something's selected,
  and the crosshairs start it again.  Esc stops it.
- To select several while inspecting:  Shift takes everything from the last one clicked, Command or Control adds or
  takes away, and dragging across the app's background draws a rubber band over what it touches.
  The Views tree takes the same clicks.
  - The properties card then shows what they share, "Mixed" where they differ, and a change to all of them is one undo step.
  - `These 3 | All cards` says what a change applies to;  of several types, there's no "All".
  - What's selected is found again by where it's written, after a recompile, a reload or a move.
- Hold the mouse over what you selected to see where it is written:
  `Written in Deck.spell, line 8:  52 of these come from this one place`.
- Esc lets go of what's selected.
- The Inspector's cards come and go together:  View › Inspector shows or hides the whole column,
  and each card folds to its title, but none is hidden on its own.
- Its cards' bars are the top bar's colour;  each card is a pane of the code panel's glass, the page in the seams between them.
- It wears a theme of its own, whatever the editor wears:  that theme's tokens, laid on the column alone.

**Not yet:**  an event's code typed there isn't written back into the code.

### Adding and moving what's on the page

The add bar, in Edit, offers what can be added:  a button per group of parts, each opening its parts beside it.
Click one, then click in the app where it goes;  or drag it there.
- It sits under the top bar, centred, a row as wide as what it holds;
  Edit › Code Editor Settings…' "Where the add bar goes" puts it down the side instead, at the app's left edge.
- The `+` at the right of the top bar shows it or hides it, wherever it is, and so does View › Add Bar:
  remembered for every project, showing until you hide it.
- Its own `+`, the first button, opens every part at once, in columns by topic, with a search;
  ⌥⌘V and View › Add a View… open the same, showing the bar first if it's hidden.
- What it offers is every component whose vocabulary has a `snippet`, the tag it writes, with its Spanish in its dictionary.
  A star on a part puts it at the bar's start.

Dragging a selected part, or a row of the Views tree, moves it.
A line shows where it would land between its neighbours, or a ring round what it would go in:
moving goes by the flow, never by x and y, so what's written stays readable.

Cut, Copy, Paste, Duplicate and Delete work on what's selected, by their keys, the Edit menu and a right click.
A right click on a part, or its row in the Views tree, also offers Show in Code and Inspect:  what can't be done is greyed, and its tooltip says why.
In Run the program has every right click, and with Shift held the browser does.
Each gesture is one undo step, and only its own lines of the program change.

**Its edge:**  only what has a tag of its own in the source can change.
A card a deck makes in a loop says why it can't, and offers nothing else yet.
A program written in outline style with no `<draw>` has nowhere to add to, and says so.

### Asking for a change

On your own machine, select something in the app, press ⌘K (or right click, Change This...), and say what should change.
The box opens next to what you selected:  Enter or its paper plane sends, Shift+Enter starts a new line, its ✕ closes it.
Claude Code makes the change, and the app shows it with its state kept:
the count stays at 3, and only the words on the button move.

With no session listening, the page server starts one itself, headless, in the project's folder:
the box says "Starting Claude…", then "Claude is working on it…".
That session may edit files in the project's folder, read, and run `spell app changes`;  anything else is refused.
A session you leave open takes requests too:

```sh
spell app changes wait    # in the session, in the background:  it prints the next request, and what to do with it
spell app changes done c3 "the button says Pressed now"
```

- The request is a small file in your spaces folder, so it waits if nothing takes it.
- Claude Code not on this machine:  the box says so, links its install page, and shows what to run by hand.
- The result is one step of the editor's history, so ⌘Z takes it back.
- What it doesn't do:
  - It's hidden in the public preview, which has no server.
  - One request at a time.
  - A new file the session makes shows only when the project is opened again.

### Themes, and their code colours

The palette button at the top bar's right picks light, dark or auto, and one of Spell's ten themes,
the same menu and the same themes as on Spell's docs pages.
Each dresses the whole editor;  four of them:

| Theme | What it looks like |
| --- | --- |
| Glass, the default | frosted panels that blur what's behind them, as macOS draws them, on a plain page |
| Fruity | the same frosted panels, over a soft pastel wallpaper |
| Merlot | flat panels on hairlines, edge to edge, in wine reds;  a warm gold in dark |
| Spell | white cards with soft shadows on Spell's pale page |

- The top bar joins the top of the window, 38px high, and the code, the Program panel and the app sit in rounded panels
  under it, with gaps between them;  Spell's hat and name lead the bar, the hat in the theme's primary colour.
  - Merlot's panels meet edge to edge, and Spell's bar has no fill or line of its own.
  - A theme floats its panels or attaches their window-edge sides:  `--ui-panel-pane-window-room` and `-window-radius`,
    `0` and `0` to attach.  Glass and Fruity float.
- The bars' and panels' colours, corners and shadows are the theme's own, as the docs pages' bars are.
- The theme is ONE choice for every Spell place:  pick Merlot dark in the editor, and the epic pages and Spell UI's
  pages draw in it too, open tabs at once;  and the other way round.
  - Kept in your space, `@spell/<you>@/__prefs/spell-site.json5`;  the read-only public build keeps it in the
    browser.
- The code takes the theme's own colours, light and dark:  pick Matrix, and it turns to a mint console.
  It colours Spell's headings, keywords, types, properties, actions and constants from the parse.
  - Every theme's code colours are part of the theme (its `code` group), read off the page as it draws, so the
    theme bench's tuning shows at once;  Spell dark's are Shades of Purple, as the editor drew them before.
  - Each one reads at 4.5:1 or more on its panel, comments too.
  - The code has no background of its own:  the panel shows through behind it.
  - The Spell extension carries the same colours as VS Code themes:  "Spell Matrix Dark" and the rest.
- A theme made with Spell UI's theme editor and kept in the browser is worn over its base,
  while that base is the theme chosen.
- All of it is [EditorTheme.tsx](src/app/solid/EditorTheme.tsx) and
  the one table of which colour each kind of code takes, [CodeRules.ts](src/app/ui/CodeRules.ts).
- **Not yet:**  a menu entry for that kept theme, and a design pass on Merlot and Spell,
  which were built to their first drawings with no round of polish.

### Code follows along

Click a line of the code, a line of compiled code, a row of the Views tree or a thing on the screen, and the others show the same place.

- It's by statement, as a source map is:  a compiled line with no place of its own belongs to the last one above it.
- A line that draws or makes something selects it, every card for the line that makes them all.
  Most lines don't, and leave what's selected as it was.
- It never takes the keyboard's focus, scrolls only what's out of view, and leaves the code alone while you're typing in it.
  It marks the line in the margin, and a thing in another file shows that file.
- The compiled code is off until you ask:  the top bar's compiled-code button, between `</>` and the crosshairs, shows it
  beside the code, and remembers;  its icon is the language it shows, JavaScript, TypeScript or Python,
  chosen in the compiled code's own tabs.
  - The code's column takes room from the app's while it shows.
  - Under 440px, the code keeps the column.

`P.SourceMapLines` reads the one map back, and `editor.followed` holds the place in focus.

### Stepping through a program

Click in the code's left margin to set a breakpoint on a line, as in VS Code,
and the program pauses when it reaches that line.
To get there, the editor runs your program again in a version that can pause on any line,
and keeps the game you're playing.

- While it's paused, a bar above the code has Continue (F5), Step Over (F10), Step Into (F11), Step Out (⇧F11)
  and Stop Debugging.
  These keys are the debugger's only while your program is paused;  at other times they keep their usual meaning.
- Beside the code, a panel shows what the paused action is working with.
  In Solitaire, moving a card onto a pile:
  - the thing it acts on, and its properties:  the pile, and its cards
  - what it was handed:  the card being moved
  - the values its lines have set so far
  - the actions that called it, this one first;  click one to see its line and values
- The paused line is highlighted, in whichever file it's in, and scrolled into view.
- Only the paused action stops.
  The editor stays usable, and a click in your program is handled once you go on.
- Stop Debugging runs the normal version again, the game still where it was, the breakpoints kept for next time.
- **Its edge:**  only the editor runs the pausing version.
  The program you save and the project's tests never pause.
- The code:  [Debugging.ts](src/app/Debugging.ts) runs a debugging session, [Debugger.tsx](src/app/solid/Debugger.tsx)
  draws the bar and the panel, and Spell's runtime pauses at each line.

### Run, Edit and Design:  the app, and the Program panel

The top bar's Run | Edit | Design | Site tabs pick how much of the editor shows:

| Mode | What shows |
| --- | --- |
| Run | the app alone, the whole window:  the same page without its code column, `/run/<address>` |
| Edit | the code on the left, once it's opened for the project, the app to its right, the Inspector at the far right;  the Program panel under the code, while it shows |
| Design | the code on the left, once it's opened, then one bit of a view drawn large on its own, picked in a toolbar across the top:  a drawing (`to draw its front`), its property editor, or a site's page;  `/design/<address>` |
| Site | a site's pages, as a board of cards, and the picked page's form;  only for a site, `/site/<project>` |

- Design (epic `editor` P37, [Design.tsx](src/app/solid/Design.tsx)) shows for a project with a view or a site.
  - One toolbar across the top of the app's pane, left to right (epic `editor` P52,
    [DesignView.tsx](src/app/solid/DesignView.tsx)'s `<DesignToolbar>`), the code's file tabs' own look:
    - the project's views as tabs, the open one chosen;  every view of a file a tab of its own (`Card.spell`'s card
      and card image);  then a site's pages, a line between;  a click opens that one's file here
    - the open view's drawings as pills (Front, Back), then its property editor
    - One | Gallery, pills of their own;  then Add Sample, while the Gallery shows
    - at the right, the size, in a menu
    - Too many tabs for the row:  they scroll, as the file tabs do;  then the pills shorten, then become dropdowns.
  - It opens on the drawing the code's cursor is in, else the view and the bit last picked for the file.
  - What it draws takes the palette's drops, moves, cut, copy and paste, written into the view's file or its
    property editor's (`Card.editor.spell`).
    - Each is your draft, kept by AutoSave, as Edit's changes are;  a new samples file too, which the project file
      names only once it's published.
  - A page picked shows in the app itself, the site going to it;  Site's page form has Design too.
  - Its Gallery (epic `editor` P38) draws a view's samples side by side:  the ones saved in `Card.samples.spell`,
    beside `Card.spell`, else ones made from its choices (each suit, face up and down).
    Add Sample names a new one and writes it there:  the selected one's settings, else a new one's;
    one step Undo takes back.
  - Its sizes, in the size menu:  Fit, Phone, Tablet, Desktop (Spell UI's `<ui-device>`, with its own Rotate), or a
    width you type at its foot;  a site's page takes the size as the app's width.

- Run is a page of its own, with its own address.
- A phone only runs:  no Edit, for now.
- The app is alone in its column, with no header:  its tools are the top bar's.
  - It stays running, never redrawn, while you move between the modes or open the panel.
- The Program panel shows from View › Program Panel, and the editor remembers it.
  It has its tabs:
  - Program Output:  what the program logged, and how compiling and running it went
  - JavaScript:  what the open file compiled to
  - TypeScript and Python:  the whole project as those targets write it, from the last compile
    (`SpellProject.codeFor()`, in spell-parser)
  - Sentence Tree:  the Spell tree of the cursor's line
  - Reference:  what you can use, your app's templates and Spell's, each with what it holds, searchable from the
    panel's header;  a click says what it is, and Show in Code for your own
- The Inspector's Code card, under what's selected (epic `editor` I109):  its events, then its actions, each its
  code in the file;  each folds on its own, remembered for the project.  A type's `when creating ...` is an event's
  row there, never an action to run.
- What the app made is the Inspector's Views card:  one tree of what's drawn, then what isn't (the deck),
  with a filter, and a sort by document order, name or type.
- The add menu (the top bar's `+`) starts with This app:  the app's own views, added as `{draw a new card}`.
- At the panel's right:  Clear Console, on Program Output only, and Close, which hides it.
- It's the same pane VS Code's Run Project panel and `<spell-viewer>` use, `RunnerPane`:
  in a narrow pane its tabs scroll sideways with ‹ › keys instead of wrapping.

The top bar, left to right ([MenuBar.tsx](src/app/solid/MenuBar.tsx)):
- Spell's menu:  Spell's hat and name
  - the group's projects (in columns past ten), then New Example and Home
- the project's menu:  the project's name, bold
  - Rename, Delete, Duplicate, Reset to Saved, ─, Publish, Versions, Delete Draft, ─, Project Settings, ─,
    Export…, Import…, ─, Theme ›, ─, Home
  - Import…:  a new project from a zip, each page and its source your draft until you Publish;
    its project file, and pictures (a draft holds text alone), written as they are
  - Theme › and the ☰ menu's File ›, Edit › ...:  Spell UI's `<ui-submenu>`, opening on hover, a click, Enter or →
- File · Edit · View · Run · Help, each item showing its key
  - File:  New Spell File (⌥⌘N:  ⌘N is the browser's New Window), New CSS File, ─, Save, AutoSave, ─,
    Duplicate File, Revert Changes to the file
- Run | Edit | Design | Site, in the middle, then in Edit and Design two groups of icons, 20px apart:
  - the Inspector's button (a side bar's columns), which shows or hides it, the code's `</>`, the compiled code's
    button (its language's icon) and Anatomy's layers
  - Inspect app's crosshairs, and the `+` that shows or hides the add bar
  - each is pressed while what it shows is showing;  View lists the same, in the same order, with the same icons
- at the right, one group of icons:  Restart, the theme menu, a palette, and you, as an avatar

Every project group has ONE icon, the same in its menus and the landing page's cards:
a folder for your projects, a lightbulb for examples, an open book for guides,
a puzzle piece for libraries, a flask for tests ([projectGroups.ts](src/spaces/models/projectGroups.ts)).

The code column:
- on the left, but closed when a project opens:  the top bar's `</>`, View › Code or Show in Code opens it,
  and the editor remembers it's open for that project;  every other project opens with it closed, a new one too
- every file of the project as a tab, a dot on one not saved, on the top bar's colour;  the code under them on white
  (near-black in dark);  too many, ‹ › scroll them, however narrow
  - a file icon and ▾ at the bar's right list every file, while some aren't in view:  scrolled out of the row, or,
    with more than eight, the ones not opened lately;  a long list goes into columns
  - a site's own file (`X.site.spell`) is always a tab
  - the ✕ at the bar's far right hides the code, as the top bar's `</>` does
  - drag a tab along the row to move its file:  the new order is saved in the project file
- Save, Revert Changes and New Spell File are the File menu's;  line numbers, View's;  the code editor's settings, Edit's
  - Save saves every file with changes not saved, not just the one showing.
  - AutoSave, on unless you turn it off:  each file is kept once typing pauses for 0.8s, and as you leave the page.
- Saving keeps your draft, not the public file:
  it goes in the project's private `__draft/` folder (`ProjectDrafts`, in spaces).
  - A file you have a draft of shows a pen on its tab;  hovered, it says "Updated in your draft.",
    with a link, Discard changes, that takes that file back to what's published.
  - The exception:  in a checkout, a built-in example's file (`@spell/examples/...`, `@spell/library/...`) is
    written in place, so git sees the edit;  through the house-network site it's still a draft.
  - The project menu's Publish makes your drafts public, and keeps the whole project as a version, a zip in
    `versions/`;  if someone published since your draft began, it shows both side by side first.
  - Its Versions restores one as your draft;  its Save Current Changes, on the box's left, keeps your draft in the
    list first, never published.
    - The box is the editor's own Spell, `SpellEditor.spell`'s `versions box`, to change there (epic `editor` I115);
      its words in the page's language and its buttons' work are the editor's (`editor.showVersions()`).
  - Its Delete Draft puts every file back as published, after asking:  one step Undo takes back.
  - File › Revert Changes:  with AutoSave off, the file back to what was last saved;  on, back to what's published.
  - Neither folder is ever served to visitors, nor copied into the preview, whose edits stay in the visitor's browser.
- There's no Compile button:  the editor compiles two seconds after typing stops, and on `Mod+Enter`.
- The code is 17px, with no line numbers until you turn them on;  the browser remembers that choice.

<details>
<summary>The routes, and the keys</summary>

| Address | Page |
| --- | --- |
| `/edit/<address>` | the editor, on a project or one file:  `/edit/@spell/examples/Solitaire/Solitaire.spell` |
| `/run/<address>` | Run:  the app alone, full size, under its header:  `/run/@spell/examples/calculator` |
| anything else | the chooser:  your projects, the examples and the guides side by side, each with a Create button;  in dev, the frozen test projects too |

- One route per page:  moving between files of a project changes the address and keeps the page.
- The app navigates through `editor`, never through links.
  The router takes only `<a link>` clicks, so a running program's own links stay the program's.

The editor's keys, with Command on a Mac or Control elsewhere (either works on both):

| Keys | What it does |
| --- | --- |
| `Mod+S` | save the file |
| `Mod+Shift+R` | revert it:  read it from the server again, dropping unsaved changes |
| `Mod+Enter` | compile and run |
| `Mod+N` | a new file |
| `Esc` | stop inspecting |

- ONE list of them, `EDITOR_HOTKEYS` ([editorHotkeys.ts](src/app/pages/editorHotkeys.ts)):
  the menus show each item's key from it, the code editor's keys are made from it, and the page's keys go through
  Spell UI's keyboard.
- `Mod+Z` and `Mod+Shift+Z` belong to whatever has the focus:
  - in the code, CodeMirror's undo and redo, each file its own history
  - in the running app, the program's:  what it did, one action at a time
    ([spell-parser's core](https://github.com/spell-app/spell/blob/main/parser/README-core.md));
    a text field in it keeps its own

</details>

<details>
<summary>The editor's words, in the page's language</summary>

The editor speaks the page's language:  the document's `lang`, else the browser's.
A Spanish browser gets "Guardar" where an English one gets "Save":

```tsx
<Action title={appTexts.text("save")} icon="cloud upload" onClick={() => editor.saveAll()} {...props} />
```

- Every word the app shows people is a key in [AppTexts.en.ts](src/app/ui/AppTexts.en.ts):  menus, panes, notices.
  - Read with `appTexts.text(key, params)` ([AppTexts.ts](src/app/ui/AppTexts.ts)), through Spell UI's `UI.i18n`.
  - A sentence that names something takes it as a param:  `Created {type} {name}.`, `Se creó {theType} {name}.`
- Spanish is [AppTexts.es.ts](src/app/ui/AppTexts.es.ts), with every key:  a chunk only a Spanish page loads.
  - The web components' own Spanish is beside each one:
    - [SpellViewer.es.ts](src/app/components/spell-viewer/SpellViewer.es.ts)
    - [SpellEditor.es.ts](src/app/components/spell-editor/SpellEditor.es.ts)
  - A Spanish page loads Spell UI's own Spanish too, so its dialogs' buttons match.
- The language server's labels follow the language of the FILE they're about instead, by its name ([README-lsp.md](README-lsp.md)):
  a Spanish program's hover says "declarado en" in any editor.
- Still English:  the spaces' prompts (a new project's name), the dev-only dialog demos.

</details>

<details>
<summary>CodeMirror, and the language service in the page</summary>

- [The app's CodeMirror folder](src/app/ui/codemirror/) wires CodeMirror 6 to Spell:
  the colours, and the errors, hover, completion and the rest, from [the language service](README-lsp.md#what-it-answers-request-by-request),
  called in the page itself.
  - That's why the language service must stay safe to run in a browser.
- An error shows its message on a plain hover over its squiggle;  the rest of the hover waits for ⌥, as the
  code pane's Settings… choose ([CodeMirrorHovers](src/app/ui/codemirror/CodeMirrorHovers.ts)).
- A web address in the code opens in a new tab ([CodeMirrorLinks](src/app/ui/codemirror/CodeMirrorLinks.ts)):
  - a plain click on the small open icon drawn after it (Font Awesome's `up-right-from-square`), which isn't text:
    the caret never lands in it, and copying leaves it out
  - or ⌘-click (Ctrl-click off a Mac) on the address, as in VS Code, in every hover setting:
    ⌘ held over it underlines it, and a plain hover says so
- A colour or an icon attribute's value can be picked, not typed
  ([CodeMirrorValues](src/app/ui/codemirror/CodeMirrorValues.ts)):
  - in its quotes, its words list starts with "Pick a color…" (`color="|"`) or "Pick an icon…" (`icon="|"`)
  - that opens the colour palette, or Spell UI's icon picker, at the caret;  a pick writes the value as one undo step
  - which attribute takes which picker is Spell UI's to say, through the help the language service reads:
    no tag is named, and a Spanish file's `icono` works the same
  - VS Code has no picker, so its list has no Pick row
- Long lines don't wrap:  they scroll sideways, in the code pane and the Inspector's code alike, unless Settings…
  › Wrap long lines is on (`CodeSettings`, epic `editor` I110).  A notebook's cells always wrap.
- Each file is a CodeMirror state at an address like `spell:/@spell/examples/Solitaire/Solitaire.spell`
  ([FileStates](src/app/ui/codemirror/FileStates.ts)), a view of its file, keeping its own undo, folds and caret
  while another is shown:  the project's files stay the source of truth, and each edit re-parses as little as it can.
- A rename saves every file it touched.
- The editors on it are Solid components, in [their folder](src/app/solid/codemirror/):
  - `CodeMirrorEditor` and `FileEditor`, the code pane's
  - `CodeSlice`, the Inspector's code
  - `DiffView`, Publish's diff
- CodeMirror loads lazily, after the program has compiled and run:
  - in the app, through `LazyCodeMirror`
  - in `<spell-editor>`, through `loadCodeMirror()`
- Peek Definition (⌥F12) and Peek References (⇧⌥F12) open a box under the caret's line, showing the other file's
  lines, drawn bubbly, with the uses listed beside them ([CodeMirrorPeek](src/app/ui/codemirror/CodeMirrorPeek.ts)):
  plain DOM, so `<spell-editor>` has it too.
- ⌘F opens a compact find bar like VS Code's, over the code's top right, its Replace row showing until you fold it
  ([CodeMirrorFind](src/app/ui/codemirror/CodeMirrorFind.ts)).
- The popups that show by themselves (suggestions, signature help, hovers) wait for typing to pause,
  as long as Settings… › "Delay before showing help" says ([CodeMirrorPopups](src/app/ui/codemirror/CodeMirrorPopups.ts)):
  Short 0.4 s, Standard 0.8 s, Long 1.5 s.
- Drawn bubbly, every line is 25px, and a block's feet sit in the blank line under it, so scrolling never changes
  the file's height.
  The bubbly marks are made only for the lines on screen ([CodeMirrorRelayout](src/app/ui/codemirror/CodeMirrorRelayout.ts)):
  a keystroke in a 2,668-line file costs 68 ms, measured headless.
- **Not yet:**  `<spell-editor>` has no right-click menu or Find All References list (both are the app's).

</details>

### The site editor:  pages, their jobs, and the data

For a project that is a site, View › Switch to Site Mode opens its own page, `/site/<project>`, beside Run and Edit.

![Star Wars Site open in the Spell editor:  its Spell on the left, the site running on the right](docs/images/examples/StarWarsSite.png)

*The Star Wars site, the example the site editor was built on.*

- **Pages:**  a tree of the site's pages, dialogs and sidebars (drag a row to move it), a board of cards
  (double-click opens the page's own file in Edit, making it first if there's none, with Back to the site there),
  and the picked page's form:  its name, title, address, live link, parameters and stories.
- **The form's pane:**  a header bar, `Page films page`, with the page's State at its right end;  its fields, each with
  an (i), as [SitePage.editor.spell](spaces/@spell/editor/spell-editor/SitePage.editor.spell) lays them out
  (a property editors file of the editor's own Spell:  change it and save, and the page reloads with it).
  One column at the pane's usual width, two once it's dragged wider.
- **Stories:**  each its words, a thin rule, then its details, written `----` between them in the page's file;
  "Group by user" heads them by who they're for, `As a fan`, each then reading `… I want to …`.
- The pencil in a card's corner does what a double-click does, in the same window;
  a page's `live=` link, the real page it stands for, is in its form.
- A site can be its routing alone, `Galaxy.site.spell`:  titles and addresses, `<group>` lines heading the board's
  sections, and each page a file of its own.
- **Data:**  each place the site reads as a NERD, only its linking fields, on `<ui-diagram>`;
  click a box and it turns over to every field, and its sample rows show in `<ui-table editable>`.
- Every change is one undo step in the site file;  renaming a page renames every `go to` naming it, in every file.
- Adding a page doesn't restart the running site:  the editor takes a newly added type as the program runs.
- The code:  [SiteEditorPage.tsx](src/app/pages/SiteEditorPage.tsx), its writes [SiteWrites.ts](src/app/pages/SiteWrites.ts).
- A card shows its page's thumbnail, from its site line's `thumbnail=`, else the page's own;  without one, a tile.
- **The catch:**  only the tree's rows can be dragged, not the cards.

## The public preview:  the editor as plain files

Two things are called "preview", and they're different:

- the PUBLIC PREVIEW, this section:  the whole editor, read-only, as plain files on any web host (`spell app preview`)
- the editor's PREVIEW, Run › Preview (⌥⌘Enter):  one project's app alone, nothing of Spell round it, at its own
  address, `/preview/<project>/<site address>` (`preview.html`, [run/](src/app/run/));  the public preview serves it
  too.  Every `/run/<project>` address is the editor in Run, with its menus, however it's opened.

Someone can make an app here from nothing, with no server behind the page and no code read:
the home page offers a blank app with the palette open, a few tiny starters ([starterProjects.ts](src/spaces/models/starterProjects.ts)),
and Solitaire to change something in.
A new project everywhere starts as that blank app, with a drawing to drop things into.

```sh
spell app preview build
```

<details>
<summary>What it printed</summary>

```text
✓ @spell/examples/bill-splitter  up to date
✓ @spell/examples/calculator  up to date
...
✓ @spell/guides/how-tic-tac-toe-works  up to date
✓ Building the static editor  .../app/app/dist-static
@spell/examples:  @spell/examples/bill-splitter, @spell/examples/calculator, @spell/examples/fizzbuzz, ...
@spell/guides:  @spell/guides/a-first-spell, @spell/guides/a-tour-of-spell, ...
`spell app preview serve` shows it as a host would
```

</details>

That folder, `app/dist-static/`, is the whole editor with the ten examples and twelve guides in it:
2,737 files, 27 MB, and nothing that needs a server.
Put it on any static host and anyone can open an example, change it and run it, with nothing to install.

<img src="docs/images/preview.png" width="720" alt="The preview on Tic-Tac-Toe, in the Glass look:  Run and Reset Example in the top bar, the code on the left, the game on the right under its App, Things, Types, JavaScript and Tree tabs">

_The preview on Tic-Tac-Toe, served by `spell app preview serve`:  Reset Example beside Run, and no Projects._

```sh
spell app preview serve
```

<details>
<summary>What it printed</summary>

```text
http://127.0.0.1:4848/
The static editor (.../app/app/dist-static) is at http://127.0.0.1:4848/ -- Ctrl-C to stop
```

</details>

It serves the folder as a host would, with no page server behind it, and opens your browser (`--headless` doesn't;
`--port` picks another port).

How a page with no server reads and saves files:
- Every file the editor reads or saves goes through one hook, `LoadableFile.fetch`.
  In the preview, [StaticFiles](src/app/static/StaticFiles.ts) answers it in place of the page server:
  - a group's list and a project's index:  JSON files the build wrote, at the URLs the server would answer
  - a file:  the visitor's edit if there is one, else the build's copy
  - a save:  kept in the browser's database (IndexedDB) as the visitor types, until "Reset Example" asks and forgets it
    - a save the browser refuses, its storage full, still holds until the page closes
    - edits an older preview kept in `localStorage` move into the database once, before the first read or save
  - a visitor's own projects, in the group `you@spell`:  their list, files and order in that same database,
    so New, Duplicate, Rename, Delete and every file action work with no server
    - a copy of an example is theirs to change;  the example itself can't be renamed, deleted or given files
    - Export and Import move a project out and back as a zip, its text files only;
      an old `.spell.json` export imports too
    - the first thing they make says once that it lives in this browser, and that clearing the site's data loses it
- ONE flag hides what needs a server:  `isStaticBuild` in code, `:root.spell-static` in CSS
  ([staticBuild.ts](src/app/static/staticBuild.ts)).
  Gone in the preview:  the You avatar, Settings, New Example, New Guide, Help, and the debug globals.
- The build is Vite's, in its `static` mode, so no other build carries any of this.
- Every unknown page goes to the editor, for the hosts that read these:
  `404.html` (GitHub Pages) and `_redirects` (Netlify, Cloudflare Pages).

**Not yet:**  it's built, not deployed anywhere.
And it must be served at a domain's root:  the editor's routes and files are absolute paths.
Save (in File) and Home (in the project's menu and Spell's) are still there:
they read oddly when nothing goes to a server.

### Just the app:  `<spell-viewer>` on your own site

To show a project RUNNING on a page of your own, with no editor around it, write the viewer and the projects into
your site's folder:

```sh
spell app preview viewer ~/www/my-site @spell/examples/Solitaire @spell/examples/Solitario
```

<details>
<summary>What it printed</summary>

```text
✓ @spell/examples/Solitaire  up to date
✓ @spell/examples/Solitario  up to date
✓ Building <spell-viewer> and its projects  .../my-site
element/, and spaces/ for:  @spell/examples/Solitaire, @spell/examples/Solitario
```

</details>

Then the page loads the viewer and names a project:

```html
<script type="module" src="/element/spell-viewer.js"></script>
<spell-viewer project="@spell/examples/Solitaire"></spell-viewer>
```

- It builds `<spell-viewer>` (`yarn build:element`) and copies it into `element/`:
  about 2,400 files, 17 MB, without the editor, CodeMirror or source maps, which a viewer never loads.
- `<spell-code>` comes too (10 files, 1.8 MB, 0.5 MB gzipped), for Spell shown on the page in the bubbly look:
  load `/element/spell-code.js`, and put the Spell in a `<script type="text/plain">` inside it.
  - Its parser loads only when a `<spell-code>` is on the page.
- Each project, compiled where it's out of date, goes into `spaces/<project>/`, with the projects it imports:
  the paths the page server answers, so the viewer reads them as plain files.
- It replaces those two folders, and leaves the rest of the site alone.
- Like the preview, the site must be a domain's own:  the paths are absolute (`/element/`, `/spaces/`).

To let visitors change the code too, add `--editor`, and put a `<spell-editor static>` beside the viewer:

```html
<spell-editor static project="@spell/examples/Solitaire" app="#game"></spell-editor>
<spell-viewer id="game" project="@spell/examples/Solitaire"></spell-viewer>
```

- `--editor` copies `<spell-editor>` and CodeMirror too (7 files, 3.9 MB, 1 MB gzipped),
  and writes each project's index into `api/projects/index/`, which the editor opens it from.
- `static` reads the project from those plain files, through the preview's `StaticFiles`,
  and keeps every edit in the page's memory:  nothing is saved, and a reload starts over.
- Each edit compiles in the page, and the game redraws.
- Load `/element/spell-editor.js` only when someone asks for the editor, and the page stays light until then.
- Spell's own site, spell.app, plays Solitaire this way, in English and in Spanish, with an "Edit the code" button.

## The builds:  one Solid per page, however many bundles

Five builds, each run from spell-app's folder, each into a folder of [app/](app/), and none committed:

| Script | Into | What it builds |
| --- | --- | --- |
| `yarn build` | `app/dist/` | the editor app, after a type check |
| `yarn build:runner` | `app/dist-runner/` | VS Code's Run Project panel |
| `yarn build:element` | `app/dist-element/` | `spell-viewer.js`, `spell-editor.js`, `spell-code.js`, `spell-markdown.js`, `spell-language.js`, and the pack, `spell.pack.js` |
| `spell app preview build` | `app/dist-static/` | the public preview:  the editor in Vite's `static` mode, with the examples and guides compiled in ([above](#the-public-preview--the-editor-as-plain-files)) |
| `yarn build:page` | `app/dist-page/` | `spell-page.js`, the page side of a Python Spell app, which [spaces' Python server](README-spaces.md#the-python-server) serves |

Two copies of Solid on one page break silently, so however many of these bundles a page loads,
it gets ONE Solid.
What each bundle costs is the other half of the design:
- The code editor loads only when an editor opens:  CodeMirror is 681 KB as `<spell-editor>` builds it;
  687 KB in the app's own build.
- `<spell-editor>` has a build of its own, so the editor's styles stay out of `<spell-viewer>`'s:
  `spell-app.css` is 7 KB, `spell-editor.css` 48 KB.
- `spell-language.js` is 611 bytes:  it registers Spell's colours with the page's `<ui-code>`, no element,
  and fetches Spell's parser to colour with the first time a Spell block appears.
  spell-app's part of the page server's settings ([README-page-server.md](README-page-server.md)) adds it to the docs
  pages the server serves, so epic pages and guides colour their Spell.
- `spell-page.js` is the page's `@spell/core` for a Python Spell app:
  it exports what `spell-runtime.js` does, and a test fails on one it leaves out.
- The build tests pin all of it:  no React in any chunk, the runtime's included;  one Solid;
  `core` in `spell-runtime.js` alone;  CodeMirror in chunks of its own, loaded lazily.

You pay for that split at build time:  `yarn build:element` is four Vite builds in a row, `spell-solid.js` first.

<details>
<summary>How the bundles share one Solid</summary>

- `spell-solid.js`, built first into each folder by [its own config](app/vite.solid.config.ts),
  holds Solid, Spell UI's element core and its root, and the `h()` compiled Spell draws with.
  `spell-ui.js` holds the rest of Spell UI, in chunks it loads as they're needed.
- Every other bundle reaches them through `spell-solid-shared.js`:
  the page's own copies when it has them all, else `spell-solid.js`.
- The runtime does too, since compiled Spell draws with Solid;  it never takes `spell-ui.js`.
- `<spell-code>` and `<spell-markdown>` reach the Spell UI families they extend the same way,
  through `spell-ui-shared.js`.

</details>

## App UI:  a page for every component

The app's own components have a guide:  App UI, a Spell guide like the Spell UI site
([app/spaces/@spell/guides/AppUI/](spaces/@spell/guides/AppUI/)), shown at `/components/app/` on the page server,
with no editor, and in the editor at `/run/@spell/guides/AppUI`.
It's 31 pages in seven groups, from the web components through the panes and dialogs to the runner's pieces.

- Each page's props, attributes and "Used in" tables are made from the code:  `yarn site:data`.
  - It writes the guide's data, committed:  `components.json5`, in `app/docs/__data/`, which `<ui-docs-api>` draws.
  - Its test fails while it's stale, while a listed page isn't in the guide's site file,
    or while a component's banner doesn't name its page (`/components/app/menu-bar`).
    So rerun it after changing a documented component's banner, props or uses.
- What needs the whole editor around it is shown by pictures:
  `yarn site:pictures [name...]`, headless screenshots of this checkout's running editor, into `app/docs/_images/`.
  - Check `git status` after:  opening the editor compiles its project,
    which may rewrite its declarations and words files.
- The web components and the runner's pieces are shown live, inside the guide's own `<spell-viewer>`:
  they need `yarn build:element`, since the guide's layout loads `/element/spell.pack.js`.
- Check its pages:  `yarn site:check --site app --all`, in Spell UI's folder.

<details>
<summary>Adding a page</summary>

1. Add its entry to [the hand-kept facts](app/docs/__data/pages.json5), then run `yarn site:data`.
2. Copy a page like it in the guide:  [Notice.spell](spaces/@spell/guides/AppUI/Notice.spell) for one shown by a
   picture, [SpellViewer.spell](spaces/@spell/guides/AppUI/SpellViewer.spell) for a live one.
3. Add its line to [the guide's site file](spaces/@spell/guides/AppUI/AppUI.spell), under its group.

</details>

## Working on it

- Start the editor from spell-app's folder, `yarn start`
  ([what it prints](README.md#setup-from-zero), on the front page).
  - The editor is Vite, so an edit to the app's own code shows at once.
  - `yarn stop` stops a Vite left running.
- The tests are in [tests/app/](tests/app/), at the same paths as the code:
  node tests, `*.browser.test.tsx` in headless Chromium,
  and `tests/app/pages/`, which drive the running editor one file at a time.

  ```sh
  cd ~/www/spell/app
  yarn vp test run --project app:node --project app:integration --project app:browser
  ```

- Two rules that bite:
  - Never import CodeMirror, or the app's two CodeMirror folders, statically outside those folders, types aside:  one static import puts it in the main bundle.
  - Only `spellRuntime.ts` imports `spell/parser/core` as a value:
    anywhere else, it lands in a chunk every app on the page shares, and the build tests fail.
- The rest of the folder's rules:  [app's AGENTS.md](src/app/AGENTS.md).
  The checks every repo shares:  [README/development.md](https://github.com/spell-app/spell/blob/main/README/development.md).

## See also

- The guide:  [The Editor](../guides/codemirror.html), in the kit's guides/ folder
- [The Spell app](README.md):  this folder's front page, with the live loop drawn for people who don't program
- [Spaces](README-spaces.md):  where the projects come from, and the server the editor saves through
- [The element framework](https://github.com/spell-app/spell/blob/main/README/element.md):  what all four elements are written on, and how a pack loads
- [The language server](README-lsp.md):  the service CodeMirror asks in the page, and VS Code asks over stdio
- [Spell in VS Code](https://github.com/spell-app/spell/blob/main/README-vscode.md):  Run Project, the third place the runner runs
