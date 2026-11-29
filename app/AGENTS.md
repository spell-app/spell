# AGENTS.md

This file guides AI coding agents (Claude Code, Codex, and others)
working in `app/`, the kit's app folder (its yarn workspace is still named `spell-app`).

**ALWAYS, before any code:  READ [WWOD](agents/wwod/WWOD.md), "What Would Owen Do?", the house style.**
- It covers process, style, naming, imports, errors, comments,
  functions, types, classes, decorators, CSS, tests ...
- Its table names the spoke to read for what you're touching.

**The rules for the whole kit are the kit's:  [its AGENTS.md](../AGENTS.md).**
- Among them:  the Solid 2 rules and the commands guide, to read first;  the install;  the toolchain;  CI;
  worktrees and windows;  the epic repo;  the changelog;  the words;  the logs.
- Claude's own:  [the kit's CLAUDE.md](../CLAUDE.md).

## Overview

- `app/`:  Spell's editor and its servers.
  - The editor app, `<spell-viewer>` / `<spell-editor>`, the runner;  spaces, where projects and people live;
    the language server;  the `spell` CLI;  the app's part of the kit's page server;  the spell language's VS Code
    extension.
  - Since epic `repo-split` P8 it holds only those.
    Everything else is in the kit's own `src/`, or in another of its folders (below, "The other folders").
- It's a FOLDER of the kit `spell`, at `~/www/spell/app/` (epic `repo-split` P20):
  once spell-app, a repo of its own, merged in with its history.
  - `git` here is the kit's repo, and CI is the kit's one workflow (the kit's AGENTS.md, "CI").
  - Its code is part of the kit's ONE npm package, `spell`;  `spell-app` is a held npm name, not published again.
  - Its [package.json](package.json) is a FOLDER MANIFEST, not a package of its own:
    - a private yarn workspace of the kit's ONE install:  `yarn install` at `~/www/spell`, never here,
      and no `yarn.lock` here
    - its scripts, its settings (`"spell": { "commands", "hooks" }`, `"pageServer"`, `"spellPublish"`)
      and its dependencies;  no `exports`
  - ALL its code is under ONE [src/](src/), a folder each (`app`, `spaces`, `lsp`, `cli`).
    - A file's import name is `spell/app/`, then its path under `src/`, no extension
      (epic `repo-split` P14, Q47;  P20):
      - `spell/app/app/solid` (a folder's barrel, its `index.ts`), `spell/app/spaces/models/projectGroups`
      - the SAME name inside this folder and from every other:  no `$/` aliases, no `../`
      - same-folder peers stay `./Peer`
    - The KIT's `package.json` `exports` map every name to its file
      (the kit's AGENTS.md, "Imports across repos"):
      - one wildcard entry, `./app/*`, for every file
      - an explicit entry for each folder barrel imported as a folder (`./app/app/solid`, `./app/cli` ...):
        `tsx` won't load a folder through the wildcard
      - one file outside `src/`, which spaces' `PeopleStore` stands on:
        the people library, `spell/app/spaces/@spell/library/people/people.lib.ts`
      - Every condition points at the source, `types` too:  nothing reads the app's declarations, so none are built.
    - The sub-folders have NO `package.json` of their own:  their dependencies and scripts are the folder manifest's.
    - TypeScript sees two programs (below, "Import names and global types"):
      - [tsconfig.json](tsconfig.json):  the browser code, `app`, spaces' models, the language service
      - [tsconfig.node.json](tsconfig.node.json):  what needs node
        - the cli, spaces' servers (the app's route module on the page server among them), the language server's process
        - the app's docs-data tools, the scripts and configs
    - ONE [vite.config.ts](vite.config.ts) (lint, format),
      and ONE [vitest.config.ts](vitest.config.ts), a project per folder.
    - Beside `src/`:
      - the app's build folder `app/`:  its Vite configs, `index.html`, `scripts/`, docs pages and builds
      - the `@spell` space's built-in projects, in `spaces/@spell/`, the frozen test projects among them
      - `tests/`, `scripts/`
  - The checks, at the folder's root, each over the whole folder (below, "Toolchain"):

    ```sh
    yarn ts    yarn test    yarn lint    yarn format    yarn review
    ```

- Every sub-folder's TESTS live in `tests/<folder>/`, at the same path as the code they test under `src/`.
  - E.g. spaces' [projectGroups.ts](src/spaces/models/projectGroups.ts) is tested by
    [projectGroups.test.ts](tests/spaces/models/projectGroups.test.ts).
  - With their snapshots and test data;  the folder's `yarn test`, `yarn ts`, lint and format cover them.
  - They import by package name too:  `import { SPACES } from "spell/app/spaces"`.
  - [vitest.config.ts](vitest.config.ts) has a project per folder, over its tests:
    the app's four are `app:node`, `app:integration`, `app:browser` and `app:pointer`;  and `spell`, below.
    - `app:pointer`:  the browser tests that move the real mouse, ONE FILE AT A TIME:  side by side they scroll the
      one page their iframes share, and move each other's target (its `POINTER_TESTS`).
    - `app:integration`:  [tests/app/pages/](tests/app/pages/), which open this checkout's running editor,
      ONE FILE AT A TIME, because they share it.
      - The folder's `yarn test` and `yarn review` leave them out (about 15 minutes):  `yarn test:integration` runs them.
      - Start it first:  `spell server start all`.
      - A file skips itself when no editor is noted in CI;  anywhere else it fails, saying to start one (epic
        `language` I189).
      - One is noted but doesn't answer:  the file fails and says so.
      - A page whose updates stop for good during a test (Solid's `REACTIVITY_HALTED`) fails that test, naming the
        error, in every file:  [runningEditor.ts](tests/app/pages/runningEditor.ts), "A stopped page".
      - A test that needs a project in your real space makes it with `createTestProject()`
        ([testProject.ts](tests/app/pages/testProject.ts)):
        - it's named with the run's process number, `owen@spell/drafts-test-82913`
        - the next run removes a killed run's project, whose process is gone
        - a removal that fails throws, naming the project and its folder
    - Every Vitest run here fails if it added a folder to your real space, naming it:
      [realSpaceCheck.ts](tests/realSpaceCheck.ts), the config's `globalSetup` (epic `epic-engine` P68).
      - It lists each org, person and project by name, so editing a file never trips it.
      - Another session's running test project isn't counted;  a project you make by hand during a run fails it once.
      - Python's tests run after Vitest, so it doesn't see them.
    - Every Vitest run here first builds the browser bundle again (`yarn build:element`) when it's there but stale:
      [browserBundleCheck.ts](tests/browserBundleCheck.ts), beside it in `globalSetup` (epic `language` I163).
      - The tests that run a program in a browser load it (Recipe Box's ...):  they ran on whatever build was there,
        and a build older than a fix to the core failed them.
      - Not built at all (CI):  left alone, and they skip themselves.
  - [The tests' tsconfig](tests/tsconfig.json) checks them with node's settings;
    [the app's tests' one](tests/app/tsconfig.json), with the app's (Solid's JSX).
  - Spell's frozen test projects (`@spell/test`) are HERE, beside the other `@spell` groups:
    [spaces/@spell/test/](spaces/@spell/test/) (spell-parser's from epic `repo-split` P8 until epic `spanish` P18).
    - Owen, 2026-10-22:  "Seems like all of the @spell/ packages should live in spell-app":
      so a test project may import another `@spell` project:  `counter-app` imports `counter`, a frozen counter library.
    - The tests that compile them whole are here too, in [tests/spell/](tests/spell/), the `spell` project:
      their snapshots, `tsc` and pyright on them, whole-project parsing.
      - The FIXTURES are the frozen ones alone;  every built-in example (`EXAMPLE_PROJECTS`) is tested in place,
        never a frozen copy:  their snapshots are in `tests/spell/__examples__/<Project>/`,
        re-blessed when an example changes.
        - Named with its group, `@spell/examples/fizzbuzz`, so the example FizzBuzz and the fixture `fizzbuzz`
          are two test projects.
      - So is every Spell guide (`@spell/guides`, epic `debut` P10):  its snapshots in `tests/spell/__guides__/<Project>/`.
      - The same paths they had in spell-parser:  `tests/spell/test/fixtures.test.ts`, `tests/spell/parserTests/...`.
      - Their helpers:  [app/spaces/test](src/spaces/test/index.ts) (`loadFixtureProject()`, `compiledFixture()` ...).
      - `spell content check` runs every content check in one Vitest run (epic `content` P2):
        the snapshot tests, the Spanish projects' own tests, the command-line contract,
        the notebooks, README-examples' table.
        - `spell content check --bless` rewrites every snapshot among them;  read the diff.
        - The list of tests is the folder's `spell:test:fixtures` (and `:bless`) yarn scripts, which it runs.
        - The snapshots are generated files:  `linguist-generated merge=binary` in [.gitattributes](.gitattributes),
          and "content snapshots" in the kit's [generators list](../.epic/generators.json5), so
          `epic worktree merge-main` re-blesses them.
    - The parser folder's own tests write their projects inline, and never read these.
- This file holds what's about the app folder:  its sub-folders, the folders it reaches, its commands and toolchain.
  - The house style every folder shares is WWOD (`agents/wwod/`, above).
  - Each sub-folder's `AGENTS.md` holds only what's local to it.
  - A section there with the same name as one here, or as a WWOD rule, EXTENDS it
    ("As the root's, plus:", "As WWOD §4, plus:").
  - Codex reads every `AGENTS.md` from the root down to its working folder;
    Claude Code loads the root `CLAUDE.md` plus the folder's.
    So a rule lives in exactly ONE place:  across the kit, the kit's [AGENTS.md](../AGENTS.md).

### Folders

Each folder of `src/` links to its own `AGENTS.md`:  read it before working there.
- Import:  its barrel's name, the same from this folder and every other.
- Namespace:  the folder's self-namespace (WWOD §8).

| Folder | Import | Namespace | What it is |
| --- | --- | --- | --- |
| [app](src/app/AGENTS.md) | `spell/app/app` | `UI` | the web app, the runner, and the `<spell-viewer>` / `<spell-editor>` web components (`src/app/components/`);  `yarn start` / `build*` are its scripts, at `app/`'s root;  its build folder is `app/` (Vite's configs and root), with App UI's viewer page and data in `app/docs/` (at `/components/app/`;  its guide, `@spell/guides/AppUI`) |
| [spaces](src/spaces/AGENTS.md) | `spell/app/spaces` | `SPACES` | where projects and people live:  its models (`models/`, browser-safe:  spell's project groups and lists), projects on disk (`server/node/projects/`), and the servers that serve them, the editor's (`server/node/`) and Python's, `spell_quart` (`server/py/`, a uv project);  the built-in projects are in `spaces/@spell/`, beside `src/` |
| [lsp](src/lsp/AGENTS.md) | `spell/app/lsp` | `LSP` | spell's language server:  the service browser-safe, its process (`server.ts`) and disk workspace node only |
| [cli](src/cli/AGENTS.md) | `spell/app/cli` | `CLI` | the app's part of the `spell` command-line tool, running the kit's SOURCE through `tsx`;  see the kit's [README/cli.md](../README/cli.md) too |
| `vscode/` | | | the spell language's VS Code extension (below) |

More on some of them:
- The VS Code extension, [vscode/](vscode/), is its own yarn project, NOT part of the kit's install:
  its own `package.json` and `yarn.lock` (CI installs it on its own).
  - `spell app vscode` builds and installs it.
  - Or its two steps:  `spell app vscode build`, then `install`.
  - Its tests run in plain node, as two projects of the app folder's `yarn test`:
    - `vscode`:  its plain-node parts, in the folder's [tests/vscode/](tests/vscode/) ([spellAppRoot.test.ts](tests/vscode/spellAppRoot.test.ts))
    - `vscode:elements`:  the elements help, in [vscode/tests/](vscode/tests/), by the extension's own
      [config](vscode/vitest.config.ts), with a stand-in for the `vscode` module ([fakeVscode.ts](vscode/tests/fakeVscode.ts));
      `yarn test` in `vscode/` runs it alone, and its `yarn check` type-checks it
  - Its language server runs lsp's source, [server.ts](src/lsp/server.ts), with `tsx`, from the app folder's root
    (`LSP_SERVER`, [extension.ts](vscode/src/extension.ts)).
    - A checkout from before epic `repo-split` P14 (`lsp/src/server.ts`) doesn't run:  it says so, naming the file.
  - Whose lsp:  the WINDOW's app folder (the one whose `package.json` is named `spell-app`), found when the server
    starts, so one install works everywhere:
    - the `spell.parserRoot` setting, if set
    - else the window's folders:  first one that is the app folder or holds it, only then one inside a checkout
      (the epic repo sits inside the main checkout's kit);  in each pass the worktree's before the main
      checkout's, whatever order the window lists them in (a worktree's `.git` is a file)
    - else, last, the checkout it was built in
    - The extension's output says which it picked;  the code is `findSpellApp()` ([spellAppRoot.ts](vscode/src/spellAppRoot.ts)).
  - In `.tsx` / `.jsx` files it also gives custom elements' slot, part and dashed-attribute help
    ([ElementsHelp.ts](vscode/src/ElementsHelp.ts), the kit's `JsxElementHelp` bundled in, with TypeScript 6 to read JSX);
    and it carries Spell UI's HTML and CSS data, copied in by its build:
    a vocabulary change shows there after `spell app vscode`.
  - The Review and Details tabs and the window bridge are the `epic/` folder's own extension, not this one.
- THE PAGE SERVER is the kit's, started from the kit's root only (`spell server start`, from any folder;
  epic `repo-split` P16):  [the kit's server AGENTS.md](../src/server/AGENTS.md).
  - The app declares ITS part of its settings in its own [package.json](package.json), `"pageServer"`, the way it
    declares its `"spell": { "commands" }`;  the kit merges every folder's part, paths from each one's folder:
    - `routes`:  the app's route module, [appRoutes.ts](src/spaces/server/node/routes/appRoutes.ts) (the app's
      `/api`, `/element/`, the editor, the built-in projects' build);  Spell's drawing ahead
      ([spellDrawingRoutes.server.ts](src/app/components/spell-code/spellDrawingRoutes.server.ts));  and a site
      streamed, `/sites/<project>/<address>`
      ([siteRoutes.server.ts](src/app/components/spell-viewer/siteRoutes.server.ts), epic `solid-2-final` P36)
    - `pageScripts`:  `spell-language.js` (`app/dist-element/`), which colours spell on the docs pages
    - `componentSets`:  App UI, `app/docs`, its `sitePage` the viewer page of its guide (`@spell/guides/AppUI`)
  - Until P16 its `src/page-server/` added the bundles' build, the offline highlight.js swap and the `/ui/` bridge,
    and its `package.json` held every repo's settings:  now the kit's server, the `epic/` folder's `localCopies` and the
    epic repo's `gone`.
  - The editor's record, `.spell-server.editor.json`, is at the page server's root:  the kit's
    ([the kit's epic settings](../.epic/config.json5)' `app.urlFile`).
- COMPONENT SETS (epic `epic-workflow` P10;  one layout since `people-and-orgs` P18;  Spell guides since epic
  `editor` P43-P44):  a set of elements, and its guide, a Spell guide in the `@spell/guides` group.
  - In the set's folder:
    - `components/`:  the elements (the app's:  `src/app/components/`)
    - `docs/`:  the page that shows its guide with no editor (`index.html`, the set's `sitePage`), and the data and
      pictures the guide reads
  - Served at `/components/<set>/` by the kit's page server:  every address there gets that page, whose
    `<spell-viewer>` shows the guide's page it names (`/components/app/menu-bar`).
    - The list:  `componentSets`, in each folder's part of the settings (its `package.json`'s `"pageServer"`).
  - The sets:
    - Spell UI:  [spell-ui's docs/](../ui/docs/), at `/components/ui/`:  the Spell UI site, `@spell/guides/SpellUI`
    - Epic UI:  [epic's docs/](../epic/src/docs/), at `/components/epics/`:  `@spell/guides/EpicUI`
    - App UI:  [app's docs/](app/docs/), at `/components/app/`:  `@spell/guides/AppUI`, the app folder's only one
    - (Brand UI, spell-brand's, went with that repo:  epic `epic-engine` T124)
    - Each page's address:  `SpellUIGuide` (Spell UI's util), which mends a link to an old HTML page too
      (`/components/app/MenuBar.html` => `/components/app/menu-bar`).
  - A set that's a component PACK (epics) is built by the kit's pack tooling, `spell-pack build`
    ([ComponentPack.ts](../src/element-tools/ComponentPack.ts)):  each pack's `yarn pack:build`.
    `spell pack build <pack>` calls the same tool.
    - A guide draws a pack's elements live:  its layout names the pack (`<ui-components source>`), which a page with
      only `<spell-viewer>` loads (`PagePacks`, the app's components folder).
  - The top bar's Spell/UI, Epic/UI and App/UI tabs.
    - The tabs are settings too:  `siteTabs`, in the Epic repo's part (`spell.epics/page-server.json5`), in the
      bar's order, each naming what lights it (epic `repo-split` I4, P16;
      [the kit's server AGENTS.md](../src/server/AGENTS.md)).
      The kit's header names none of them;  the kit's [siteTabs.test.ts](../tests/server/site/siteTabs.test.ts) pins
      them.
  - The old addresses (`/ui/`, `/epic-ui/`, `/app-ui/`, `/brand/components/`) answer "not found" (Q30).

### The other folders

Everything else is in the kit `spell` (`~/www/spell`):  its own `src/`, and the folders beside this one.
- The list, lowest first, and what each holds:  the kit's [AGENTS.md](../AGENTS.md), "The kit's folders" and
  "Which folder holds what".
- Each folder's rules:  its own `AGENTS.md`
  ([parser's](../parser/AGENTS.md), [ui's](../ui/AGENTS.md), [epic's](../epic/AGENTS.md)).
- Beside the kit, NOT in it:  nothing today (spell-brand was dropped, epic `epic-engine` T124).
- `app/` is the highest folder.
  - It NEEDS the kit's `src/`, `parser/` and `ui/`:  it imports them.
  - It names `epic/` nowhere since epic `repo-split` P16:  the `epic/` folder declares its own part of the kit's page
    server's settings.
    - One command imports the epic tool's node files, by path:  `spell content update` (below, "The `epic/` folder").
  - Nothing imports the app:  every arrow points down (the lint's `spell/no-upward-import`).

### Which folder may import which

One change may touch several folders, but dependencies flow ONE way:

```text
cli -> app -> lsp -> spaces             (this folder's)
app / cli -> spaces                     (the app:  spaces' models only, never server/node)
lsp -> spaces                           (its node files:  projects on disk, in `SpellDiskWorkspace`)
any folder here -> any folder below     (by import name:  spell/parser/spell, spell/ui/core ...)
```

- `spaces` (epic `people-and-orgs`):  where projects and people live, and the servers that serve them.
  - NEVER make it import the app, lsp or cli folders.
  - Its models (`spell/app/spaces`) are safe in a browser.
  - `spell/app/spaces/server/node/...` is node only, imported file by file.
  - The page server loads its route module by PATH (the app's part of its settings, `"pageServer"`), not by import.
  - Spell's project groups (`@spell/examples`, `owen@spell` ...) are spaces'.
    Loading `spell/app/spaces` registers them with spell,
    so every program that reads a spell path loads spaces first ([spaces' AGENTS.md](src/spaces/AGENTS.md)).
  - Owen's own projects are NOT in git:  they're in spell.spaces, beside the kit (`../../spell.spaces` from here),
    one folder for main and every worktree (`SPELL_SPACES_DIR` sets it;  `../spell-spaces` before epic `repo-split` P8).
  - Folders of the kit it needs at run time (spell's `src/`, the core's) it finds by
    PACKAGE, through `node_modules` (`environment.packageFolder("spell/parser/py")` ...), never by a path into that
    folder.
- Another folder's file is imported by its name too (`spell/parser/spell`, `spell/ui/core` ...),
  never by a `../` path:  the rules are the kit's ([AGENTS.md](../AGENTS.md), "Imports across repos", "Tests").

### Import names and global types

- Every import is a name of the kit's package, this folder's own too (`spell/app/app/solid`;  epic `repo-split` P14,
  Q47):  the kit's [AGENTS.md](../AGENTS.md), "Imports across repos", says how each tool reads one.
  - NO `paths` in any tsconfig, no `$/` alias, no `../`:  same-folder peers stay `./Peer`.
  - [tsconfig.json](tsconfig.json) reads every name as SOURCE, every folder's,
    through the `spell-source` condition (its `customConditions`).
  - [tsconfig.node.json](tsconfig.node.json) reads the OTHER folders' names as their BUILT DECLARATIONS (`types`;
    epic `repo-split` P20, Q59):  its React JSX (the cli's Ink screens) can't check their Solid `.tsx`.
    - So `yarn ts` here rebuilds them first where stale (`spell-types --below`:  the kit's, parser's and ui's).
    - This folder's own names still read its source:  their `types` are the source.
  - Vite, Vitest, `tsx` and node read the source.
  - Plain node (no `tsx`:  a Vite config's run-time lookups, `createRequire().resolve()`) adds no extension.
    - a file by its name WITH `.ts`:  `spell/element-tools/RootCatalog.ts`
    - a folder by its barrel's entry
  - Nothing reads the app's declarations:  none built, no `"spellTypes"`.
- `tsx` reads ONE tsconfig for every file it runs, the one where it runs:
  - the kit's `spell` (its `bin/spell.mjs`):  the kit's `tsconfig.tsx.json`, its node settings over every folder's
    files (`tsx` applies a tsconfig only to the files it includes;  epic `repo-split` I69)
  - the page server:  the kit's `tsconfig.node.json`
  - this folder's scripts, from its root:  [tsconfig.json](tsconfig.json) (`tsx app/scripts/site-data.ts`)
  - `spell run`'s runner:  [tsconfig.node.json](tsconfig.node.json) (`TSX_TSCONFIG_PATH`)
  - each with `target: ES2020`, so the parser's standard decorators are lowered
- Global ambient types are the toolchain's, [its types](../src/toolchain/types/index.d.ts).
  - Used bare, no import (WWOD §9 › "Ambient globals used bare").
  - A `tsconfig.json` that wants them names them:  `"types": [..., "spell/toolchain/types"]`.
  - The types:  `Prettify`, `Class`, `AbstractClass`, `SplitString`, `__PACKAGE_VERSION__`;  `vite/client`'s.
- The decorator pre-pass and the version stamp are the toolchain's too:
  `spell/toolchain/decorators`, `spell/toolchain/packageVersion`.
- A string that only NAMES a module is the import name too:
  a page's `SpellUI.packModules` keys (`"spell/ui/core"`, `"spell/element"`),
  the run-time names every page and the `epic/` folder's bundles share.
  - Epic `repo-split` P14, Q45;  the kit's [packModules.ts](../src/element-tools/packModules.ts).

### Paths in the page server's settings

The app's part of the page server's settings (its `package.json`'s `"pageServer"`) names its own folders from
`app/` (`app/docs`), and another folder's by its path from here:  Spell UI's site bundle, `../ui/site/_assets`.
- The kit's server reads every part from the kit's root, so every folder is inside it (`/ui/docs/`):
  no `/_beside/` mounts any more (epic `repo-split` P16).

## Writing an example

Examples are what people and agents copy, so each one shows the current way (Owen, 2026-10-31, epic `data`).
- Always plain Spell, with all of the latest language and UI features (epic `language` P46, Q47;  Owen, 2026-11-11):
  no tags for code.
  - Each member bare on its line, no `- `;  it stays only under a worked-out property's body.
  - Group names in Initial Caps (`group "Game Play"`);  a member made new without its `its`, its name its thing's
    `id` (`"stock" is a new stock pile`, drawn as `<stock-pile "stock" />`;  Owen, 2026-11-12);
    text joined with `&&` (`its rank && "of" && its suit`).
  - A handler's event on its own line, its steps under it.
  - As the drawn-bubbly page writes it (epic `language` P48):  no colon before a body;  an ability on its type's
    line (`a "card" is a draggable two sided view`);  a declaration's description the first comment inside it;
    an action's title on its head line, only where it isn't its name in Initial Caps
    (`to "say i knew it" with title "I knew it", icon "check"`).
  - A drawing names Spell UI's components bare, `<text>`, `</>` closing any element;
    a tag that closes itself has a space before its `/>`, `<divider />` (Owen, 2026-11-14, epic `editor` I70 C4).
  - An action's button is `<action "auto play" />`, its title, icon, key and enabled the action's (Owen, 2026-11-13):
    never a toolbar filled from a menu (`menu="game menu"`), nor CSS making a menu look like buttons.
  - A right-click menu is written inside its element, `<context-menu>` holding `<action "...">`s and `<divider />`s:
    never a template's menu (`its "game menu" is a menu of ...`) named by `context-menu="game menu"`.
  - No HTML.  Minimal CSS.
- Separate concerns:  API, UI and custom widgets each in their own files.
- Avoid custom widgets:  research what the `ui-*` widgets offer, and use those whenever possible.

## Words, worktrees, the epic repo, changelog

The kit's, for every folder:  its [AGENTS.md](../AGENTS.md), "Words", "Worktrees", "The epic repo", "Changelog".
- The app's part in them:
  - the epic settings are the kit's, [.epic/config.json5](../.epic/config.json5)
    (the editor's `app` settings among them);
    - the folder's own [.epic/config.json5](.epic/config.json5) is from before epic `repo-split` P20:
      the epic tools read the main checkout's, the kit's
  - its generated files, for `epic worktree merge-main`:  its own `.gitattributes`, and the kit's
    [generators list](../.epic/generators.json5), which lists every folder's
  - its VS Code settings:  the kit's, [settings.json](../.vscode/settings.json) (epic `epic-engine` P73);
    its own `.vscode/` keeps only the extension's run and build tasks
  - the parked sagas' tooling, `goals.zip`, at its root

## Commands

As the kit's ([AGENTS.md](../AGENTS.md), "Commands"), plus:

- The app's own commands are in its [commands.ts](src/cli/commands.ts):
  `spell app create | serve | vscode`, `spell projects`, `spell content check [--bless]`, `spell content update`.
- The language commands' work (`spell compile`, `run`, `lint` ...) is here too, behind a hook
  ([cli's AGENTS.md](src/cli/AGENTS.md)).

### The `epic/` folder

- The epic engine is the kit's `epic/` folder, beside this one:
  spell-epic, a repo of its own from epic `epic-eject` P6 (2026-10-17), merged into the kit in epic `repo-split` P20.
  - A Claude Code plugin, holding:
    - the epics code (`epic/src/`, its tests in `epic/tests/`)
    - the `epic` command (`bin/epic`)
    - the hooks (`hooks/hooks.json`) and the window script (`src/window.mjs`)
    - the epic skills (`/epic`, `/isolate`, `/details`, `/bg`, `/send` ... 17 of them) and every template
  - A plain workspace of the kit's install since epic `epic-engine` P10.
  - Its README says how it's laid out and installed.
  - Its rules:  [its AGENTS.md](../epic/AGENTS.md) and [its code's](../epic/src/AGENTS.md).
- LIVE since the switch (epic `epic-eject` I5, 2026-10-18):  the app carries no copy of the engine.
  - Gone from here:  the epics package and its tests, the window script, the hooks and the epic skills.
  - Make epic changes IN `epic/`, with its own checks (`yarn ts`, `yarn test`, `yarn lint`, from its folder).
  - Claude Code runs its hooks and skills as the installed plugin (`epic@spell`;  `spell-epic@spell-epic` before
    epic `epic-engine`'s P49), and puts its `bin/epic` on every session's `PATH`;
    [the folder's Claude settings](.claude/settings.json) hold no hooks.
- How the app reaches it:  only `spell content update` (epic `content` P3), which reuses the epic tool's own reading
  of commit subjects, changelog entries and an epic page (`PlanCommits`, `EpicDocs`, `PlanDocFiles`, by path).
  - The app's node program reads them by their built declarations, so the `epic/` folder lists `"spellTypes"` and
    `spell-types --below` builds them.
  - The page server's epic route modules, the folders it watches, the engine's routes (`/_epic/assets/`,
    `/_epic/pack/`, `/templates/`) and Epic UI at `/components/epics/` are the `epic/` folder's own part of the kit's
    page server's settings, in its `package.json` ([the kit's server AGENTS.md](../src/server/AGENTS.md)).
  - The kit's `spell` reaches it as a folder of the kit:
    `epic` itself (`epicBin()`), the engine's design tools (`spell design ...`), the commands page's check
    (`spell commands`).
  - No `spell-epic` link at the checkout's root any more (`engineFolder` is `""` in the kit's epic settings):
    nothing of the app's went through it since epic `repo-split` I42.
  - The old URL bridges that went through it (`MOVED_FOLDERS`, the engine's folders from before `epic-eject`) are
    gone:  the shared pages load `/_epic/...` since `epic-eject` T13.
- `spell dev` and its old spellings of the epic verbs are gone (epic `repo-split` P13):
  callers say `epic <verb>` (`epic pages <verb>` for the docs tools, `epic ask` for details pages).
  - `spell design <sync verb>` (Spell UI's command) runs the engine's design tool.
- The engine's generated files (the docs bundle, the epics pack, Epic UI's data) are the `epic/` folder's to build.
- Its page bundles are built from the MAIN checkout:
  a worktree's change to Spell UI shows on the epic pages only once it's merged,
  and the bundle rebuilt there (`yarn pack:build`, the docs bundle).

## Solid 2

- `spell`'s editor app, runners and web components are Solid 2, on `spell-ui`.
  - Version `2.0.4` (2.0 final;  `@solidjs/h` and the compiler `2.0.3`), for every folder of the kit:
    one copy, pinned by the kit's `resolutions`.
  - So is what compiled spell draws (epic `output-targets` P10-P11).
  - React is left only in the `spell` CLI's terminal screens (Ink).
- The rules:  [solid-2.md](../agents/solid/solid-2.md), read IN FULL before Solid work
  (the kit's [AGENTS.md](../AGENTS.md), at its top).
  - NOT `@`-imported on purpose:  it loads only when the task needs it.
  - Claude also has the [solid-2 skill](.claude/skills/solid-2/SKILL.md), which triggers on Solid work.
- The why and the measurements:  [the Solid 2 guide](../guides/solid/solid-2.html).
- The API:  [the Solid 2 cheatsheet](../spell.epics/guides/solid/cheatsheet.html).
- MUST keep `solid-2.md` up to date when a Solid decision changes, or a Solid release changes behaviour.
- How `ui` writes its elements on Solid:  "Solid authoring" in [spell-ui's AGENTS.md](../ui/AGENTS.md).
- House style for app components, on top of `solid-2.md`:  WWOD §17 ([solid.md](agents/wwod/solid.md)).

## Toolchain

As the kit's ([AGENTS.md](../AGENTS.md), "Toolchain:  Vite+"), plus:

- The ONE [vite.config.ts](vite.config.ts), at the root, spreads the toolchain's lint settings in:
  - `packageLint({ react: true })` for the whole folder (the cli's screens are Ink's)
  - the `spell-ui/*` rules on the app's web components (`patternLintIn(["src/app/components"])`)
- The folder's `ts`, `test`, `lint`, `lint:fix`, `format` and `format:check` each run over the whole folder
  (epic `repo-split` P14:  no `"spellFolders"` any more);  `review` runs them one after another.
  - The kit's own `yarn ts`, `yarn test` ... at its root run them too, after the lower folders'.
  - `ts`:  the lower folders' declarations first (`spell-types --below`, for the node program),
    then `tsc` over the two programs (`tsconfig.json`, `tsconfig.node.json`)
    and the tests' two (`tests/`, `tests/app/`).
  - `test`:  Vitest, a project per folder ([vitest.config.ts](vitest.config.ts)), then spaces' Python tests (pytest).
  - `lint`:  oxlint over `src`, `tests`, `scripts` and `app`, then ruff;  `format`:  oxfmt, then ruff format.
    - spaces' Python is a uv project, `src/spaces/server/py/`:  `uv run --directory src/spaces/server/py ...`.
  - One folder's tests:  `yarn vp test run --project spaces`.
    - The projects:  `spaces`, `lsp`, `app:node`, `app:integration`, `app:browser`, `app:pointer`, `cli`, `spell`,
      `vscode`;
      and `vscode:elements`, the extension's elements help, by its own [config](vscode/vitest.config.ts).
  - No more `yarn workspaces foreach`, nor `vp run -F`:  the folder is one workspace of the kit's install.
- `yarn vitest` here (and the VS Code vitest extension) reads the same [vitest.config.ts](vitest.config.ts).

## Long-term debt

The three logs, and what goes in each:  the kit's [AGENTS.md](../AGENTS.md), "Long-term debt".
- The app's entries go under its sections (`## app` ...).
