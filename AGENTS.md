# AGENTS.md

This file guides AI coding agents (Claude Code, Codex, and others) working in the kit `spell`, `~/www/spell`:
ONE repo, its own `src/` and its folders `parser/`, `ui/`, `epic/` and `app/` (epic `repo-split` P20).

**ALWAYS, before any code:  READ [WWOD](agents/wwod/WWOD.md), "What Would Owen Do?", the house style every repo shares.**
- Then the `AGENTS.md` of the folder you're working in:
  - one of the kit's ([server's](src/server/AGENTS.md) ...)
  - or one of its big folders' ([Spell UI's](ui/AGENTS.md) ...), and its sub-folder's
- A rule lives in exactly ONE place:  this file holds what's about the kit and what's ACROSS its folders;
  each big folder's, what's about it;  each sub-folder's, what's local to it.

**This repo names no customer project or company -- this holds for commit messages and branch names too
(the ops console whose epics fed Spell UI first of all, and the company it's for);  epic docs outside it may.**
- Code, tests, fixtures, comments, READMEs, docs data, commit messages, branch names:
  say "a project's", "an outside API", "the console", "an example project" instead (Owen, 2026-11-20).
- So the rule itself names neither:  `git grep -il` for either name prints nothing,
  and neither does `git log --all`.
- Checked by `spell names check` (epic `epic-engine` T153), against a list kept OUTSIDE every repo, so no rule names
  them:  `~/.spell/private-names`, one name a line.
  - Every push runs it (`tools/pre-push.ts`), over the commits pushed:  their files, messages, branch names, pictures.
  - `spell publish` runs it over each packed file, pictures included, before publishing anything.
  - The epic repo, which may name them, is never pushed while GitHub says it's public (`SharedSync`).
  - A clone without the list:  the check says so, and passes.

**If working with Solid (2.0):  READ [the Solid 2 rules](agents/solid/solid-2.md) IN FULL FIRST.**
- Solid work is any of:
  - components, JSX, effects / signals / stores
  - spell-parser's `core` rendering, `spell/util` reactivity, `spell/element`
  - `spell-ui` elements, and every set's built on them
  - any React-to-Solid step
- Solid 2 is neither React nor Solid 1,
  and guessing from either produces wrong code.

**If asked for a new skill or `spell` command, or about to add, rename or remove a yarn script:
READ [the commands guide](spell.epics/guides/dev/commands/commands.md) FIRST,**
and suggest where it belongs before building it (below, "Commands").

**Working an epic without Claude Code's skills (Codex, or any other agent):  run `epic guide`, and follow it;**
end every turn with `epic turn end` ([the `epic/` folder's AGENTS.md](epic/AGENTS.md);  epic `epic-friend` P11).

## The kit

- ONE git repo since epic `repo-split` P20.  It holds:
  - the code everything stands on, under ONE `src/` (epic `repo-split` P14, Q47):
    its eight folders, in "The kit's folders" below
  - four big folders beside `src/`, once child repos of their own:  `parser/`, `ui/`, `epic/`, `app/`
    (below, "Which folder holds what")
  - the house style, WWOD, in [agents/wwod/](agents/wwod/) (below, "WWOD and the logs")
  - the glue:  the ONE install, the list of repos beside it, the commands over its folders
    ([README.md](README.md) lists the files)
- It's what three repos became (epic `repo-split` P9), each merged in with its history:
  - spell-util:  `util/`, `toolchain/`
  - spell-server:  `server/`, and `assembler/`, merged into the server in P14 (Q43)
  - spell-element:  `element/`, its tools and test helpers
  - and `cli/`, the `spell` command's base, from spell-app's CLI (epic `repo-split` P13)
  - then, in P20, spell-parser, spell-ui, spell-epic and spell-app, as `parser/`, `ui/`, `epic/` and `app/`
    - each merged in with its history:  [the merge script](tools/one-repo/one-repo.ts)
    - each old commit's new SHA:  `tools/one-repo/commit-map-<folder>.txt`
- ONE npm package, `spell` (Q35;  unscoped, Q36):  its root [package.json](package.json), one version.
  - Its published form is lean (epic `epic-engine` P66):  npm installs only what the `spell` and `epic` commands need.
    Every other dependency is listed in `"spellPublish": { "optionalPeers" }`.
    A new dependency those commands don't import goes on that list;  the scratch install's size limit catches one that doesn't.
  - Every file is imported by ONE name, from anywhere:  the package's name and the file's path
    under `src/`, no extension (`spell/util/string`, `spell/server/page`, `spell/element`);
    a big folder's adds the folder (`spell/ui/components/ui-button`, `spell/parser/parser`).
  - Its `exports` say so in one wildcard entry per folder (below, "Imports");
    a few explicit ones keep the toolchain's names.
  - Outside `src/`, never imported:
    `tests/`, `bin/` (the kit's commands), `scripts/`, `tools/` (the glue), the configs.
  - Two TypeScript programs
    (Owen:  "the base shared for all browser things ... node-specific files only when needed"):
    - [tsconfig.json](tsconfig.json), browser-safe (no node types):  util, element, the test helpers
    - [tsconfig.node.json](tsconfig.node.json), node (and the DOM, for the pages the server serves):
      server, cli, the element tools, the toolchain, util's `node/`, and the bins, scripts, glue and configs
    - and [the tests' own](tests/tsconfig.json)
  - ONE lint config ([vite.config.ts](vite.config.ts)), ONE Vitest config of projects, a project per folder
    ([vitest.config.ts](vitest.config.ts)).
  - `yarn install` runs a `postinstall` that links `node_modules/spell` to the kit:
    yarn links the root package nowhere by itself, and the kit's own files import it by that name.
- Each big folder keeps a `package.json`:  a FOLDER MANIFEST, not a package of its own.
  - It's a private yarn workspace of the kit's one install, still named `spell-parser`, `spell-ui`, `spell-epic`,
    `spell-app`;  the kit lists them in its `workspaces`, lowest first (`kitFolders()`, in
    [kitFolders.ts](src/server/kitFolders.ts)).
  - It holds the folder's scripts (so `cd ui && yarn test` works), its settings (`"spell": { "commands", "hooks" }`,
    `"pageServer"`, `"spellPack"`, `"spellTypes"`, `"spellPublish"`), and its dependencies at the kit's versions,
    plus `spell` itself (`workspace:*`, for the bins).
  - No `exports`:  the kit's hold every folder's names.
    (epic's kept a temporary `spell-epic/...` alias until epic `epic-engine` P49.)
- `yarn install` runs HERE, at the root, never in a folder:  ONE `yarn.lock`.
  - One copy of each package version (`nmHoistingLimits: none`), above all Solid:  pinned by `resolutions`.
  - Tool versions are bumped here (below, "Toolchain:  Vite+").

## The kit's folders

Each folder of `src/` links to its own `AGENTS.md`:  read it before working there.
The big folders beside `src/` (`parser/`, `ui/`, `epic/`, `app/`) have their own too:  below, "Which folder holds what".
- Name:  how every file imports it, the kit's own included.
- Namespace:  its self-namespace (WWOD §8).

| Folder | Name | Namespace | What it is |
| --- | --- | --- | --- |
| [util](src/util/AGENTS.md) | `spell/util` | | the helpers every package shares:  small generic ones (`@proto` ...), spell's own in `spell/`, the reactive engine, and `node/json5` (node only) |
| [places](src/places/AGENTS.md) | `spell/places` | | where data lives (epic `data`):  a place is Spell's word for a back-end;  the cache, the copy kept on this device, writes and healing, sign-in;  its server half is `spell/server/places` |
| [toolchain](src/toolchain/AGENTS.md) | `spell/toolchain/...` | | what every repo's configs share:  the lint and format settings and their rules, the decorator pre-pass, the version stamp, the base tsconfig, the global types, `spell-types`, the esbuild resolver (`sourceNames()`) |
| [server](src/server/AGENTS.md) | `spell/server` | `SRV` | serving pages locally:  static folders, an Express-shaped router, live reload, ports, openers, a file lock, the generic page server, the site header;  and assembling them:  link targets (`Linker`), `formatHTML()`, bundles built on demand (`Bundle`), `DataFile`, `contentFolderOf()` |
| [cli](src/cli/AGENTS.md) | `spell/cli` | `CLI` | the `spell` command's base:  arguments, help, every repo's commands and hooks;  the kit's own commands (server, bundle, commands, wwod, pony) |
| [element](src/element/AGENTS.md) | `spell/element` | `E` | what makes a custom element on Solid 2, for every set's elements (Spell UI's, the epics', the app's) |
| [element-tools](src/element/AGENTS.md) | `spell/element-tools/...` | | the element tools, node only:  the pack build, the root catalog, the elements' Vite settings;  their bin, `spell-pack` (element's `AGENTS.md`) |
| [test-helpers](src/element/AGENTS.md) | `spell/test-helpers/...` | | the test helpers every set's tests use (element's `AGENTS.md`) |

- Every import, inside a folder too, is the package's name plus the path under `src/` (WWOD §4):
  NO `$/`, no `#`, no `../`.
  - Same-folder peers stay `./Peer`.
  - A base class read while a file evaluates comes from its own file, by its full name:  `spell/element/DOMElement`.
  - The toolchain's files import each other as `./peer.ts`:  node runs its bins as they are (below).
  - A pack-module key is the import name too:  a page shares `spell/element`, `spell/ui/core` ... with its
    component packs under those names (`SpellUI.packModules`, `PACK_MODULES`;  epic `repo-split` P14, Q45).
  - Lint fails a `../` import into any package's `src/` (`spell/no-parent-import`, the toolchain's
    `lint.imports.ts`).
- Which folder may use which:
  - `toolchain` and `util` are the bottom:  every config uses the toolchain.
  - `places` uses util;  server uses places (`spell/server/places`, its server half);  places NEVER uses server:
    it runs in a page.
  - `server` uses node, `json5`, linkedom, oxfmt (`formatHTML()`, loaded when it runs), util's json5, util's
    `persist/` (the site header's preferences), util's generic `string` and `time`, and the toolchain's format
    settings.
  - `element` uses util's generic files, one by one, and Solid.
  - `element-tools` uses `element`'s node-safe leaves (`SkeletonText`, the vocabulary types), server, Vite and `tsx`.
  - `test-helpers` use the DOM, Solid and `element`.
  - `cli` uses server, util's json5 and util's generic files (`spell/util/string`, `spell/util/number`);
    nothing in the kit imports `cli`.
    - It names no big folder in its code:
      each one hands it its commands, by its `package.json` (`"spell": { "commands", "hooks" }`).
  - Nothing in `src/` imports a big folder:  every arrow points down.

## Commands

At the kit's root, the kit's own checks:

```sh
yarn kit:ts           # the declarations (spell-types:  both programs, the type check), then the tests' tsc
yarn kit:test         # every Vitest project;  one:  yarn vp test run --project server
yarn kit:lint         # oxlint over src, tests, bin, scripts, tools;  kit:lint:fix fixes what it can
yarn kit:format       # oxfmt over the kit's own files only;  kit:format:check only checks
yarn kit:review       # the finishing pass:  ts, lint:fix, format, test
```

- And over everything, the kit's own (`kit:*`) first, then each folder's script, lowest first
  ([the repos tool](tools/repos.ts)):

  ```sh
  yarn ts    yarn test    yarn lint    yarn review
  ```

- Every big folder runs its own the same way, from its folder:
  `yarn ts`, `yarn test`, `yarn lint`, `yarn review`.
  - They're plain scripts over its one `src/`, in its folder manifest.
- `yarn clone`, `yarn pull`, `yarn status`, `yarn repos`:  over the repos BESIDE the kit only
  ([repos.json5](repos.json5)):  none today, so each says so and succeeds (spell-brand, the only one, was dropped:
  epic `epic-engine` T124).
- The kit's rename codemods:
  - `spell rename imports`:  rewrites old names to the folders' (`spell-ui/x` => `spell/ui/x` ...)
  - `spell rename branches`:  carries an open epic's old child-repo branches into the folders
- The kit's other scripts:  `yarn server` (`spell server`:  the page server), `yarn favicon` (server's icons),
  `yarn cli:install` (puts `spell` on your `PATH`).
- The `spell` command:  the kit's `src/cli/` (its [AGENTS.md](src/cli/AGENTS.md)), run by [its bin](bin/spell.mjs);
  every command, every repo's:  [README/cli.md](README/cli.md).
  - Every big folder adds its own commands to it, named in its `package.json`'s `"spell": { "commands" }`;
    `spell help` lists them, grouped by folder.
  - A word two folders both want goes under each one's short name (`spell parser check`, `spell app check`).
- **Three or more steps for Owen to do, with commands to type, are a RUNBOOK, never a list in a reply**
  (epic `epic-engine` P78):
  - write `<name>.runbook.md` in the `runbooks/` folder beside the code it drives (`parser/runbooks/` ...), or in the
    epic's own folder (`epics/<epic>/runbooks/`), and run `spell runbook check <name>` until it's clean
  - reply with the ONE command that starts it, `spell runbook start <name>`, and what it's for
  - its steps:  by hand (the exact words, the link, a `Should:`), a value to type in (an `ask` block, `secret` for a
    token), commands it runs (an `sh` block, an Output fold to check them), an `If not:` where it can fail
  - how it's written, and what the walk does:  [README/cli.md](README/cli.md), "Walking a runbook"
  - a manual test (`#M`) whose steps are a runbook:  its Step says the start command
- ONE session pushes to GitHub and publishes to npm:  epic `epic-engine`'s, the tooling home (Owen, 2026-11-19).
  - Every other session merges into `main` as usual, then asks it:  `/send epic-engine "release <what>"`.
    Never `git push` or `spell publish` itself.
- Before any push to GitHub or publish to npm, the dependencies are checked and fixed (Owen, 2026-11-09;  epic `epic-engine` P67):
  - `spell deps check`:  the lockfile;  a git hook runs it before a push to `main` (`tools/pre-push.ts`, written by `yarn install`),
    after `spell names check`, which it runs before every push;  then `spell built check` on the commit pushed
    (epic `spell-main` P4, I10:  only the kinds whose sources the push changes, in a scratch copy;  none, seconds;
    T8:  the data-only ones in the checkout itself, their outputs set aside, while nothing they're built from is
    changed there)
  - `spell publish`, on its scratch installs:  what someone outside gets, which the lockfile can't show
  - both fail on a deprecated package, a critical or high advisory not on [the known-open list](deps-known-open.json5),
    or an entry on it that no longer matches anything
  - NEVER `npm audit fix --force`:  it proposed downgrading `spell` to 0.8.1;  `resolutions` don't reach people
    installing from npm, so the real dependency has to change
- `spell publish` publishes three packages:
  - `spell`:  the one package, the kit and every folder, built into `dist/<folder>/`;  it holds the epic command too,
    so `npx spell@next epic init` needs nothing else
  - `spell-ui`:  Spell UI's Vite library build, the element code inside (Q63)
  - `spell-epic`:  the epic plugin, its parts at its root, depending on `spell` (Q64)
  - spell-parser and spell-app are held names, not published again (Q65).
  - [marketplace.json](.claude-plugin/marketplace.json), at the root, the ONE marketplace file:  marketplace `spell`,
    plugin `epic` (`/plugin install epic@spell`), its source `./epic` until `spell publish` turns it to `spell-epic`.
    Owen's machine loads the plugin in place, from the kit's `epic/`:  `epic plugin install` sets it up
    (epic `epic-engine`'s P49).
- The READMEs (every big folder's `README.md` and `README-*.md`;  the kit's `README.md`, `README-epics.md`,
  `README-vscode.md`, and its topic pages in `README/`, `README/cli.md` ...;  epic `epic-friend` P8):
  - `yarn readme:check` fails any other topic page left at the kit's root (its `root-page` rule)
  - `yarn readme:check` (`spell readme check`) checks them
  - `yarn readme:test` (`spell readme test [page...]`) runs every example they print with an Output fold, and
    compares what it prints (epic `readme` P16;  WWOD §6)
  - `yarn readme:pictures` (`spell readme pictures [page...]`) draws each `html example` block they show, light and
    dark, into a picture under it;  the check fails a stale one (epic `ui-gaps` P14, from epic `epic-engine` Q28)
  - `yarn mermaid:pretty` styles their Mermaid pictures ([README/toolchain.md](README/toolchain.md))
- Three ways to make the repo do something:  the `spell` CLI, Claude skills, yarn scripts.
  - Their map, one row per operation:  [the commands page](spell.epics/guides/dev/commands/commands.html).
    - Its data:  `commands.json5` beside it.
    - Shown by the page server:  `epic pages open guides/dev/commands/commands.html`.
  - Target:  the CLI drives everything.
    - Repo tools are `spell <noun> <verb>`:  the kit's `spell`, every folder's commands under one name.
      - e.g. `spell server start`, `spell pack build`, `spell app vscode`
    - Skills keep judgement and dialog, and call it.
    - Yarn keeps each folder's own scripts, and aliases the rest.
- **Owen asks for a new skill or `spell` command, or you're about to add, rename or remove a yarn script:**
  - READ [the commands guide](spell.epics/guides/dev/commands/commands.md) FIRST.
  - Then SUGGEST, before building:  where it belongs, its name, what it replaces,
    which roadmap move it advances.
- MUST keep the commands page true in the same change:  `commands.json5`, then `spell commands check`.
  - `commands.json5` and `commands.md` are in the epic repo (below), but the check reads each branch's CLI.
  - So a branch adding a command can make main's check fail until it merges
    ([the code-debt log](agents/CODE-DEBT.md), "docs").
- Tools are TypeScript (or node JS in [the docs tools](epic/src/tools/)), never python:  one language.
- Skills reach them as `spell ...` (and the epic tools as `epic ...`).
  - `spell` is the link `yarn cli:install` makes, once per machine:  the kit's [spell.mjs](bin/spell.mjs)
    (epic `repo-split` P13;  spell-app's `cli/` until then).
  - Without it:  `node bin/spell.mjs ...` from the kit's root.

## Toolchain:  Vite+

- Every repo builds, lints, formats and tests with ONE dev dependency, `vite-plus` (command `vp`),
  which pins these together:
  - vite (as `@voidzero-dev/vite-plus-core`)
  - vitest, oxlint, oxfmt and tsgolint
- Node 24 (`engines`).
- The versions are the yarn `catalog:` in the kit's [.yarnrc.yml](.yarnrc.yml).
  - Bump them here, together:  `vite-plus` and every `catalog:` entry, to what `vp toolchain` lists.
  - NEVER pin one tool on its own.
- In any repo, at its root:

  ```sh
  yarn vp lint
  yarn vp fmt [--check]
  yarn vp test
  yarn vp check
  ```

  - EXCEPT `vp fmt` / `vp check` at the KIT's root:  they reach every big folder, with only the root's ignore list,
    and rewrite what each folder's own leaves alone (vendored CSS, test fixtures, drafts:  408 files once, epic
    `epic-engine` I156).
    Format the kit with `yarn kit:format`, a folder with its own `yarn format`, one file with `yarn vp fmt <file>`.
- Each `format` covers only its own files, through its own `fmt` ignores:
  - the kit's `kit:format` names its own paths, as `kit:lint` does
  - each big folder's runs in its folder, so it reads that folder's `vite.config.ts`
  - a flag goes AFTER the paths (`vp fmt src tests --check`):  before them, oxfmt can match no file at all

- `yarn review` is the finishing pass (WWOD §1):  a folder's, over its one `src/`;  the root's, over everything.
  - It's about the same (`~==`) as all four of these (the kit's own:  `yarn kit:review`):

    ```sh
    yarn ts + yarn lint:fix + yarn format + yarn test
    ```

- `yarn oxfmt` and `yarn oxlint` don't work:  they're not deps of their own, only `vp`'s.
  - `yarn vitest` does.
- Configs import from `vite-plus` (lint rule `vite-plus/prefer-vite-plus-imports`).
  - Tests:  WWOD §20 › "Test APIs come from Vite+".
- `yarn tsc`, never `npx tsc`:  yarn picks the install's TypeScript 7.
  - Why:  a dependency's own TypeScript can take `.bin/tsc`.
    - E.g. ui's `vite-plugin-dts` needs TypeScript 6 (`@typescript/typescript6`).
    - Today `.bin/tsc` is the root's 7, but only by luck of the hoister
      ([the papercuts log](agents/PAPERCUTS.md), "## ui").
- NEVER hard-code `<package>/node_modules/<dep>`:  yarn hoists to the kit's `node_modules`.
  - Node code resolves the package instead ([NodePackage](src/element-tools/NodePackage.ts)).
  - Nor `<folder>/node_modules`:  the install is the kit's.
- Lint / format settings:  the toolchain's, `spell/toolchain/lint` ([lint.ts](src/toolchain/lint.ts)).
  - Each big folder's ONE `vite.config.ts`, at its root, spreads it in its lint and fmt blocks
    (the kit's:  [vite.config.ts](vite.config.ts)).
  - No `.oxlintrc.json` / `.oxfmtrc.json` any more.
  - Our own rules, two JS plugins beside [lint.ts](src/toolchain/lint.ts):
    - `lint.patterns.ts`:  its rules, `spell-ui/*`, guard Spell UI's patterns in component files:
      "The lint guard" in [spell-ui's AGENTS.md](ui/AGENTS.md).
    - `lint.imports.ts`, everywhere:
      - `spell/no-parent-import` fails a module path starting `../` that lands in a package's `src/` (any repo's):
        its fix is the package name + path under `src/`;  `../` to a file outside `src/` (a config) is fine
      - `spell/no-upward-import` fails an import that points UP the kit's folders, in `workspaces` order:
        the kit's `src/`, then `parser/`, `ui/`, `epic/`, `app/`
    - Their tests:
      - spell-ui's [LintPatterns.test.ts](ui/tests/tools/LintPatterns.test.ts)
      - the kit's [lint.imports.test.ts](tests/toolchain/lint.imports.test.ts)

## Which folder holds what

ONE repo (epic `repo-split` P20):  the kit's `src/`, and four big folders beside it, once child repos of their own.
Lowest first, each using only the ones above it in this table (the lint's `spell/no-upward-import`).

| Folder | What it holds | Import prefix |
| --- | --- | --- |
| `src/` (the kit's own) | `util`, `places`, `toolchain`, `server`, `element`, `element-tools`, `test-helpers`, `cli` | `spell/<folder>` |
| [parser/](parser/AGENTS.md) | `parser`, `markdown`, `core`, `py`, `spell`:  the language | `spell/parser/...` |
| [ui/](ui/AGENTS.md) | Spell UI | `spell/ui/...` |
| [epic/](epic/AGENTS.md) | the epic engine, a Claude Code plugin | `spell/epic/...` |
| [app/](app/AGENTS.md) | `app`, `spaces`, `lsp`, `cli` (and `vscode`, its own yarn project) | `spell/app/...` |

- Each big folder's code is under its ONE `src/`, its tests in its `tests/`, at the same paths.
- Beside the kit, NOT in it:  nothing today.
  - A project of its own beside it (`"spell": "portal:../spell"`) would be a PEER in [repos.json5](repos.json5):
    the kit's page server serves its part of the settings, and a kit worktree uses main's.
  - spell-brand was the only one, dropped by epic `epic-engine` T124 (solid-2-final Q23).
- Data, not code:  `spell.epics/` (the epic repo), inside the kit, and `spell.spaces/` (your projects), beside it
  (`~/www/spell.spaces`).

## Imports across repos

- ONE name per file:  `spell/` plus the file's path under its folder's `src/`, no extension (epic `repo-split` P20):
  `spell/util/class`, `spell/server/page`, `spell/element`, `spell/ui/components/ui-button`, `spell/parser/spell`,
  `spell/app/spaces/...`.
  - Inside a folder too:  no `$/`, no `#`, no `../`.
  - Spell UI's short names:  `spell/ui/ui-button`;  the `spell-ui` bundle's (`spell-ui/ui-button`) are for outside.
  - The `epic/` folder's old name, `spell-epic/...`, is gone since epic `epic-engine` P49:  write `spell/epic/...`.
- The kit's `package.json` `exports`:  one wildcard entry per folder (`./ui/*` => `./ui/src/*`), in three conditions:
  - `spell-source`:  TypeScript reads the SOURCE (every program's `customConditions`)
  - `types`:  built declarations (`dist-types/`, `spell-types`), for the app's node program and for a project beside it
  - `default`:  Vite, Vitest, `tsx` and lint
  - plus `./*.ts` entries for plain node, which adds no extension
- TypeScript reads every folder's source, so no `spell-types --below` runs between them;  except the app's node
  program (`app/tsconfig.node.json`, React's JSX for the Ink screens), which reads declarations:  its `yarn ts` runs
  `spell-types --below` first.
- Lint's type-aware rules read declarations too, for every node-only file:  so every `lint` builds them first,
  as `ts` does (`spell-types`;  the app's `--below`;  the kit's `node bin/spell-types.ts`;  epic `epic-engine` I176).
  - Why:  the linter's type checker (tsgolint) finds only files named `tsconfig.json`.
    A file only `tsconfig.node.json` includes (a folder's `src/cli/` ...) gets a program of default settings,
    with no `spell-source`, so its `spell/...` imports resolve to `dist-types/`.
  - Missing or stale declarations made their types `error`:  `no-redundant-type-constituents` failed on
    `string | TranslatedType` in parser's `NamesReview.ts`, and on `UIVocabulary | undefined` in the app.
- esbuild, used directly, takes the toolchain's `sourceNames()` plugin, which finds our names as their source files
  (a folder's too:  `spell/ui/core` => `ui/src/core.ts`).
- A bundler reads `sideEffects` off the package a name resolves through:  the kit's `package.json` lists every
  folder's (`./ui/src/elements/SpellUISettings.ts` ...), never only the folder's own.
- A file a program needs at run time is found through the package (`spell/package.json`, then the folder), never by
  a path into another folder.

## The page server

- ONE page server, the KIT's, started from the kit's root only:  `spell server start | status | stop`.
- The SERVER KEEPER:  ONE program per Mac keeps every project's servers up, and is the only one that starts, stops or
  restarts a MAIN checkout's (`ServerKeeper`).
  - It's Spell's since epic `editor` P48, the kit's [spell/server/keeper](src/server/keeper/index.ts):
    `spell keeper start | ensure | add | status`, its list `~/.spell/keeper.json5` (each main checkout's
    `spell server start` adds it;  `spell keeper add` registers a project's own server), its worktrees from git.
  - The epic hub ran it until epic `epic-engine` P85:  now the hub hands it its repos, their own servers and itself
    (`spell keeper add`'s list), and runs `spell keeper ensure --take-over`;  the record (`~/.spell/server-keeper.json`)
    names which keeper wrote it, and a keeper that finds another live one in charge stands aside, so one is always
    keeping.
  - Every session's start makes sure it runs, and has it look at once;  it looks again every 10 seconds.
  - `spell server start | stop`, `epic merge`'s restart, the side bar's Restart Page Server and `/airplane` ask it
    (`SRV.KeeperLink`);  `spell server stop` in the main checkout leaves it stopped until Start.
  - **An agent never kills a main checkout's servers, nor starts main's editor by hand:  `spell server
    start|stop|restart|status <server>` asks the keeper** (`page-server`, `editor`, or a registered one;  epic `editor`
    P48;  `epic servers ...` is another name for it since epic `epic-engine` P85).  Enforced twice:
    - the COMMAND GUARD, the epic plugin's `PreToolUse` hook on Bash (`server-guard.mjs`, `ServerGuard`), Claude Code's
      and Codex's:  a kill reaching main's page server, editor or hub, and main's editor started by hand (`vite`,
      `vp dev`, `yarn start`, `yarn start:dev`, `spell app serve`), are refused, naming the `spell server` command to
      run instead;  `spell server ...`, `spell keeper ...` and `epic hub stop` go through;  let through while the
      Servers tab's hands-off switch is on
    - the SERVERS THEMSELVES:  main's page server and editor stop at once when an agent's command starts them and the
      keeper didn't (`SRV.KeeperLink.refusedStart()`:  the agent's mark, `CLAUDECODE` / `CODEX_THREAD_ID`, with no
      `SPELL_KEEPER_START`, and the agent's own process among its parents:  a person's terminal can inherit the
      mark), which catches a script or a command built in pieces;  the person's own terminal still starts them, and
      `spell server local|start --force` sets the keeper's mark for a person by hand;  main's editor stays on 3000
      (`--strictPort`, `yarn start:dev` too)
    - a worktree's own servers are its session's, as before;  so is a page server on the kit serving a project
      WORKTREE's `spaces/` (`spell server local --spaces <worktree>/spaces --port <free port>`, or `start --spaces`
      on the port written down for that worktree;  epic `data-explorer` I2):  its checkout is the spaces', not the kit's
  - A worktree's page server and editor keep ONE port each, written down (`SRV.PortBook`), and stop after 30 minutes
    unused.
  - Reached BY NAME through main's port (epic `editor` P49, `SRV.HostRoutes`):  `<worktree>.localhost:4747` its page
    server, `<worktree>--app.localhost:4747` its editor, started on the first request;  an org repo's worktrees too;
    an unknown name lists them.  Over HTTPS, the certificate lists each worktree's two names.
  - The SERVERS PAGE, on the keeper's own port (`http://localhost:4949/servers/`, `spell keeper status` prints it):
    each server up or down, how long it's been up, what it's building, its last 50 log lines, Restart;
    `spell server status --watch` in a terminal.
  - The top bar's Servers tab shows them all, what just reached `main`, and what waits;  a red dot when one is down.
  - A project's own servers (a proxy server, say):  its `.epic/config.json5`'s `servers` (the hub's keeper), or
    `spell keeper add <name> --check <url | port> [--start "<command>"]` (Spell's).
- Each big folder declares ITS OWN part of its settings in its folder manifest, `"pageServer"`, paths from its folder.
- The Epic repo's part is its `page-server.json5`:  the site's tabs, the writable folders, what's `gone`.
- Merged:  the kit's, the epic repo's, each folder's (`workspaces` order), each peer `repos.json5` names
  (none today), then each project a checkout's own git-ignored `page-server.local.json5` names
  (`{ projects: ["../x"] }`, someone's project trying the epic framework).
- How:  [the server's AGENTS.md](src/server/AGENTS.md), "The page server's settings".
- It keeps a WORKTREE's committed generated files current by itself (epic `epic-engine` P54):  Spell UI's root
  catalog, rebuilt as its sources change or a page finds it stale;  on `main` it only says what to run.
- The bundles it serves it builds wherever it runs, `main` too, as their sources change (below, "Leaving, merging,
  shelving"):  Spell UI's site, the epics pack, the docs pages' bundle.
- In the MAIN checkout it rewrites nothing git tracks (epic `spell-main` P4):  the committed files its builds write
  beside what they serve (the epics pack's catalog and entry, a library's `.lib.ts` from its startup compile) are put
  back as committed, and a stale one logged with what to run in a worktree (`SRV.KeptFiles`).

## Tests

- Spell opts in to WWOD's §21, the code is the spec:  READ [code-is-the-spec.md](agents/wwod/code-is-the-spec.md).
  - A test that disagrees with the code is rewritten to match it, unless the code is obviously wrong.
  - It's opt-in because test-first (TDD) projects do the opposite (epic `repo-split` P31).
- The kit's:  in `tests/` at its root, at the same paths as the code they test under `src/`
  (`tests/server/Router.test.ts` tests `src/server/Router.ts`), with their snapshots and test data.
  - The kit's [vitest.config.ts](vitest.config.ts) runs them, a project per folder;
    [the tests' tsconfig](tests/tsconfig.json) type-checks them.
  - They import what they test by its package name (`spell/server`), as everything else does.
  - Their helpers are in `src/`:  `src/server/test/` (`spell/server/test/serve`), `src/test-helpers/`.
    - `src/test-helpers/` are every set's (`spell/test-helpers/ElementFixture` ...;  epic `repo-split` P10, Q39):
      [element's AGENTS.md](src/element/AGENTS.md), "Tests".
- Tests only reach DOWN:
  - a higher repo's tests may use a lower repo's helpers (spell-app's run Spell UI's setup,
    `spell/ui/test-helpers/setup.ts`;  spell-app's run spell-parser's `parseSpellProject()`) and its test data
  - a lower repo's never read a higher one's:  a fixture of its own, or the test moves up
    - e.g. Spell's frozen test projects (`@spell/test`) and the tests that compile them whole are spell-app's, beside
      its other `@spell` groups (epic `spanish` P18);  spell-parser's own tests write their projects inline
  - a test that needs a higher repo only to check against it skips itself when that repo isn't installed
    (none today:  spell-parser's TypeScript check of compiled spell, against the editor's types, moved up with the
    frozen projects)
- `yarn test` here runs the kit's, then every folder's;  ONE CI workflow for all of it.
- UI work (a page, an element, the editor) runs `epic pages clips <url or path ...> --base <your own server>` on the
  pages it touches before merging:  it fails on any border, focus ring or ring shadow a box round it cuts off
  (epic `spell-main` P14;  [the epic skill](epic/skills/epic/SKILL.md), "done means rows line up").

## CI

- ONE GitHub Actions workflow, [checks.yml](.github/workflows/checks.yml):  on a push to `main`, a pull request, or by
  hand.
  - uv (parser's and app's Python), Playwright, the two VS Code extensions' installs, then `yarn ts`, `yarn lint`,
    `yarn test` over the kit and its folders.

## Words

- Each kind of page has ONE name (Owen, 2026-10-14, epic `epic-workflow` P14).
  - Write these, in docs, skills, comments, labels and messages:
    epic page, saga page, details page, review page, choice page, run page, guide, cheatsheet, commands page,
    components page, components guide, reference page, brand page, home page, list page, changelog, template.
  - What each one is, and where it lives:  "Page kinds" in [spell-epic's AGENTS.md](epic/src/AGENTS.md).
- Owen still says the older words.  Read them as the new ones, but write the new ones:
  - "plan doc", "epic doc" -- the epic page
  - "epic name" -- the epic id (its folder, `epics/<epic-id>/`)
  - "durable doc" -- the epic's guide;  "syntax-choices page" -- a choice page;
    "analysis page" -- a review page;  "docs index", "docs home" -- the home page;
    "goal", "goals page" -- a saga (an epic of epics), a saga page
  - "epic repo", "epic repo", "epic repo", "the epic repo" -- the epic repo, `spell.epics`
    (Owen, 2026-10-29, epic `epic-engine` r47);  "epic folder" -- the epic folder, that repo's folder on disk (r48)
    - `epic repos ...` and the code name `EpicRepo` are about CODE repos, not the epic repo (Q63 of epic `epic-engine`)
- Names only code reads keep the old words:
  - `<epic-id>.plan.html`, `PlanDoc`, `plan-doc.md`
  - spell-epic's `yarn plan-doc` (the `epic` tool in its own order)
  - the epic repo's:  the `contentFolder` setting, `contentOf()`, `contentFolderOf()`, `serveContent()`,
    `contentRemote`, `--content-repo`, the `epic shared ...` verbs
  - So does the record:  log entries, quotes, commit messages.
- Pointing at a saga, an epic or an item (epic `epic-workflow` P15, J32):
  - In Owen's prompts, "saga drawable-spell" names a saga, and a SHORT ADDRESS names a saga, an epic or an item:
    `SAGA:/drawable-spell` (the saga page), `SAGA:/drawable-spell/python-target#T1` (item T1 of that epic).
    - The colon form (`SAGA:/drawable-spell:python-target#T1`) means the same;  ids in any case.
  - Resolve one with the openers, which take an address:
    `epic pages open SAGA:/...` shows it, `epic pages link SAGA:/... --show` gives its links.
  - In pages, write `<epic-link epic="python-target" item="T1"></epic-link>`, not a path;
    a plain `<a href="SAGA:/...">` works too.  The rules:  [spell-epic's AGENTS.md](epic/src/AGENTS.md), "Links".

## Worktrees

- An epic's worktree:  ONE worktree of the kit at `~/www/spell.worktrees/<epic>/`, and one install (epic
  `repo-split` P20).
  - A worktree from before P20 may still hold the old child repos' worktrees inside it (`spell-ui/` ...):
    `spell rename branches` carries their branches into the folders, after merging `main`.
  - A branch cut before the split works in its one repo's worktree, as before
    (spell-app's from before the move in `~/www/spell-app/spell-app.worktrees/`, the old checkout's;
    older still, in spell-app's `.claude/worktrees/<name>`).
- The epic settings for a session working HERE:  [.epic/config.json5](.epic/config.json5).

### Windows

- Owen works in VS Code windows opened from their WINDOW FILES, `<name>.code-workspace`.
  - They live in the epic repo's `windows/` folder, not in a code repo (epic `epic-eject` P13):
    `spell.epics/windows/`, each machine's own, git-ignored there.
    - Where:  `windowsFolder` in [the kit's epic settings](.epic/config.json5);  `epic config windowsFolder` prints it.
    - A worktree's window file is in its `ongoing/` folder.
    - Before P13 they were spell-app's `workspaces/`, tracked and marked `skip-worktree`:
      `epic window move` carried them over once.
  - `epic window init` writes missing ones, and brings the rest up to date.
  - Each has its own theme.
- Each window shows the WHOLE branch:
  - folder 1 is the KIT's root, `~/www/spell` (since epic `repo-split` P9), then the epic repo
    - a worktree's window:  the worktree (`⎇ <name>`), then the epic repo, and NOT the kit's root
      (`windows.worktreeOnly` in [the kit's epic settings](.epic/config.json5);  Owen, 2026-10-22)
      - with the kit's root there too, Quick Open listed every file twice
      - its Claude panel still lists every session:  the worktree's saved-session folder links to the kit's
  - no package folder since 2026-10-06
  - Why the kit first:  the Claude panel lists only the sessions saved under a window's FIRST folder,
    so every window lists every session, of every repo.
  - So sessions start at the kit's root:
    read the repo's and the folder's `AGENTS.md` before working in one.
- Each file shows ONCE in Explorer and Quick Open:
  - The window's `files.exclude` shows the shared links only under `spell.epics`
    ([filesExclude()](epic/src/window.mjs) writes it).
  - A worktree's window holds no main checkout (above), so each file is the worktree's alone.
    - Before 2026-10-22 it hid the main root's files beside a `.spell-main` marker:  that hid them in the Explorer
      only, never in Quick Open.
  - `search.exclude` in [the kit's VS Code settings](.vscode/settings.json), which every window reads:
    its first folder is the kit's root (epic `epic-engine` P73)
    keeps generated files, icons and screenshots out of Quick Open and Find.

### Entering one

- Enter a worktree with `/isolate <name>` (`/epic` does it too), or with Claude's own `EnterWorktree`.
- The `WorktreeCreate` hook ([worktree.mjs](epic/hooks/worktree.mjs), spell-epic's plugin's):
  - makes an epic's worktree on its own branch, `<name>`, from local main:
    a worktree of the kit at `~/www/spell.worktrees/<name>/`
    - which folder and branch:  `worktreesFolder` and `baseBranch` in [the kit's epic settings](.epic/config.json5),
      (`EpicConfig`;  `epic config` prints them)
  - keeps the session saved at the root
    (Claude's own worktrees move it, and it drops out of every window's list)
- New window, or stay?
  - `epic window should-stay` recommends one, with reasons, and Owen picks in a modal
    ([the isolate skill](epic/skills/isolate/SKILL.md), "Start", step 2b).
  - Staying is fine when the session is its window's only one.
  - A session that stays:  same tab, only its folder changes.
    - Its changes show in Source Control,
      since every package window has `git.detectWorktrees` on (each worktree its own repo there).
    - The window is titled `⎇ <name>` and its title bar tinted at once (`epic window stay <name>`).
    - Both are put back at `/isolate done`.
  - NEVER add a worktree's folders to a package window (`epic window add`).
    - VS Code writes them into the window file,
      and they stay there after the worktree is gone (three did, by 2026-10-03).
    - Nobody sees them:  the window files are in no git repo.

### A new window

- Open it at once, from the worktree's root:  `epic window open <name>`.
- On leaving (`/isolate done`), the session does NOT move back:  it stays in that window, which Owen closes.
  - `... close <name>` closes it and deletes its file.
- Then `... handoff <name> --prompt continue`.
  When the turn ends:
  - the session moves to that window, in an editor tab (never the sidebar)
  - `continue` is typed into it
  - its old tab closes (the `Stop` hook, [handoff.mjs](epic/hooks/handoff.mjs))
- So END THE TURN right after `handoff`:  the rest (`yarn install` ...) happens in the new window.
- The old tab is found by the session's title.
  - The `UserPromptSubmit` hook, [prompt-gate.mjs](epic/hooks/prompt-gate.mjs), renames the session
    on `/isolate <name>`, `/epic <name>` and `/unpark <name>`.
  - The hook also blocks those prompts in plan mode or inside another worktree,
    saving their text to `~/.spell/prompts/<name>.md` first.
  - Except `/epic <name>` inside another worktree:  it means "open a window for `<name>`",
    so Claude offers one.
    - `epic window launch <name>`:  a NEW session there.
      - Its window already open (epic `epic-eject` P10, Owen's r2):
        - the window's file and look stay as they are
        - the epic's running session there is typed into;  a new one starts only when none runs
    - The epic skill's "From another worktree" has the steps.
- The window's file:  `<name>.code-workspace`, in the windows folder's `ongoing/` (above, "Windows").
  - Its look:  that of the window it's opened from, or the one asked for.
  - `/epic <name> -purple`:  Tomorrow Night Blue's look in one of 12 hues (`epic window color`).
  - `/epic color <look>` recolours the window you're in, live.
  - Its folders:  the worktree's root (`⎇ <name>`), then the epic repo (above, "Windows").
- Why:  Owen reviews in VS Code;  edits a window doesn't show are invisible there.
- `epic window` works in a fresh worktree, before its `yarn install`.
  - The `spell` link runs the MAIN checkout's CLI, which has its packages.
    Once the worktree is installed, that CLI hands off to the worktree's own `bin/spell.mjs`, so its code runs
    (epic `epic-engine` I282:  main's page server code over a worktree's routes answered every `/api` with a 500).
  - `yarn` couldn't run it:  yarn runs no script there before `yarn install`.
- A doc shown while the move is pending waits, then shows beside the session in the window it moved to.
  - That's `epic open <name> --review` or `epic window show`.
- A running epic's epic page is shared (below, "The epic repo"):  ONE file, the same in every checkout.
  - So the MAIN checkout's page server shows it too,
    listed on the Epics list page with the merged ones.
  - `spell server url` gives that URL ([the page server guide](guides/server.html), "Running epics").
- NEVER `code --add` / `--remove`:
  they act on the focused window, and a one-folder window restarts its extensions, Claude panel included.
- NEVER `code -r`:  it restarts the session.
- `code <file>.code-workspace` only through `epic window open`.

### Leaving, merging, shelving

- Leave with `ExitWorktree` `keep`.
  - The hook's `remove` never deletes uncommitted or unmerged work.
- Merge main into a branch with `epic worktree merge-main`, never a bare `git merge main`.
  - Another agent's uncommitted files never hold it up, nor `epic merge` (epic `epic-engine` I406):
    only a file the merge changes refuses it, named with its agent;  the rest are left alone.
  - It REGENERATES each generated file both sides changed, from the merged source:
    bundles, site data, snapshots, `yarn.lock`.
  - It stops on any other conflict;  `--continue` once they're resolved and added.
  - Those generated files are marked in each repo's root `.gitattributes`:
    - `merge=binary`:  never line-merged
    - `-diff`, when minified
    - `linguist-generated`:  collapsed in GitHub's PR diffs
  - A new committed generated file:
    add it there AND to its repo's generators list, `.epic/generators.json5`
    (each branch's own, read by `MainMerge`;  the kit's:  [generators.json5](.epic/generators.json5)).
- Built files stay current (epic `spell-main` P4):  `spell built check` checks every one on that list against what
  its build writes now;  `--fix` rebuilds the stale ones in place.
  - `epic merge` runs it in the branch's worktree before `main` moves:  a stale one is rebuilt and committed there
    by itself;  the content snapshots changed stop it, left uncommitted for you to read the diff and commit.
  - A push of `main` runs it too (the pre-push hook, checking only), and so does CI:  each with `--since` (the
    remote's `main`;  CI:  the pull request's base or the push's start), so only the kinds whose `sources` changed
    run;  a kind that passed before on the same files is skipped too (remembered in the git folder;  `--no-cache`).
  - A new kind lists its `sources` (what it's built from;  when unsure, the whole folder):  too narrow lets a stale
    file through.
  - So a compiler or generator change needs no rule to remember:  whatever it makes stale (a library's `.lib.ts`,
    the snapshots, App UI's data off a Spell UI change) is caught in the same branch, before the merge.
  - NOT committed at all (since 2026-10-07):  the bundles only the page server serves,
    whose hashed chunk names churned every diff.
    - Spell UI's site bundle, which the other component sets' pages load:  its `_assets/`, in [spell-ui's site](ui/site/)
    - the docs pages' bundle (`epic/src/tools/_assets/spell-ui/`, and the scripts beside it) and the epics pack's
      script and families (`epic/src/components/__pack/epics.pack.js`, `epics/`), since epic `solid-2-final` P7:
      code-split, their chunks churned every diff the same way;  the pack's catalog and entry stay committed
    - They're git-ignored;  `spell publish` builds them into the published package (`"spellPublish": { "bundles" }`).
      The page server builds the stale ones when it starts, and a page waits for them.
    - By hand:  `spell bundle [--stale]`, or `check`.
    - The code:  `Bundle`, in `spell/server`.
    - A merge untracks any `main` still commits.
  - It reports snapshot entries with a value NEITHER side had:
    new behaviour nobody reviewed;  show them to Owen.
  - Then it renames the old Spell UI names the branch still writes (`<ui-docs-toc>` => `<ui-toc>`):
    <!-- spell ui rename: leave this file (the line above quotes an old name on purpose) -->
    `spell ui rename --write` over the branch's files, once every repo is merged (epic `epic-engine` I143).
    - The branch's files:  what the merged branch differs from `main` in;  `main`'s own were renamed on `main`.
    - Each repo's run is the WORKTREE's kit (`node bin/spell.mjs`), never main's.
    - Committed on its own in each repo:  "merge-main:  old Spell UI names renamed (spell ui rename)".
    - Never generated files, never the epic folder.
    - Listed under "renamed old names in N file(s)";  a kit with no `ui rename`, or a failure, is one line,
      and the merge stands.
  - NOT `merge=ours`:  it drops the other side's changes silently,
    and GitHub ignores merge drivers anyway.
- Shelve a session's work while another session changes what it depends on:
  - `/park`:  a WIP commit in its own worktree, plus a `PARKED-<name>.md` note
  - `/unpark`:  pick it back up
  - `/wait-for <other>`:  wait for that session to finish, then merge `main` in and carry on by itself
- Say so in one line:
  "isolated in worktree <name> (branch <name>), open in its own window, ⎇ <name>",
  or "..., staying in this window".

## The epic repo

- The epic repo, `spell.epics`, holds these folders.
  No code repo tracks them, and page URLs follow them (`/epics/seo/seo.plan.html`).
  - Epic `shared-content` made them, live since 2026-10-04.
  - Epic `claude-design` P4 split them into root folders, 2026-10-05.
- The folders:
  - `epics/` -- epic pages, `epics/<name>/<name>.plan.html`, with their inboxes and details pages
  - `guides/` -- every other docs page ([the changelog](spell.epics/guides/changelog.html), say;  those that ship
    with Spell are the kit's own `guides/`, below "How they're found"),
    with its Markdown, JSON and `experiments/`
  - `pages/` -- [the docs' home page](spell.epics/pages/index.html), and the scratch details pages, `pages/details/`
  - `ui/` -- Spell UI's hand-written docs pages (claude-design P6), LEFT for the other checkouts.
    - Since epic `people-and-orgs` P18 they were in [spell-ui's docs/](ui/docs/), served at `/components/ui/`;
      since epic `editor` P43 Spell UI's docs are the Spell UI site (a Spell guide), shown there with no editor.
    - The page server answers "not found" for `/ui/`;  that epic's merge removes the folder (its T3).
  - `brand/` -- the old Brand tab's pages:  Claude Design's exports and their Spell UI copies
    - kept, but no longer offered:  the Brand tab, its `/_brand/assets/` and brand bundle routes went with spell-brand
      (epic `epic-engine` T124), so the pages draw without their `<brand-*>` elements
  - `sagas/` -- the SAGAS, each an epic of epics (epic `epic-workflow` P15):
    - `sagas/sagas.json5`:  the list, in Owen's order;  changed only through `epic saga ...`
    - `sagas/<id>/<id>.saga.html`:  each saga's page
    - `sagas/index.html`:  the Sagas list page, the top bar's tab
    - an epic names its saga with `<epic-page saga="<id>">`, a guide with `<meta name="spell-saga" content="<id>">`
  - `goals/` -- the first saga pages (once goal sets), PARKED since 2026-10-11 (epic `epic-workflow` P6):
    read only, buttons saying TODO.
    Their tooling is in `goals.zip`, at spell-app's root (`packages/goals.zip` before epic `repo-split` P8);
    epic `epic-goals` rebuilds it ([the parked sagas guide](spell.epics/guides/goals/goals.html)).
  - `agents/` -- one copy of the logs for every repo and branch:
    - the three logs:
      [PAPERCUTS.md](agents/PAPERCUTS.md), [SUSPECTED-BUGS.md](agents/SUSPECTED-BUGS.md),
      [CODE-DEBT.md](agents/CODE-DEBT.md)
    - WWOD's old copy (`agents/wwod/`):  WWOD is tracked in the kit since epic `repo-split` P9 (below);
      the copy here stays for the checkouts from before the split, until a later todo deletes it

- The guides that SHIP with Spell are not in it:  they're the kit's own [guides/](guides/), versioned with the code
  (epic `epic-engine` P79;  `guidesFolder` in [the kit's epic settings](.epic/config.json5)).
  - Each keeps its address, `/guides/<path>`:  the page server serves the checkout's copy first.
  - Moved in on a branch with `epic guides move <page>`;  the epic repo's copy goes once `main` has it (`epic merge`).
  - Edited like any file, on a branch;  their list, `guides/guides.json5`, is `epic guides index`'s.
  - The Spell app's Guides page reads them from the installed package (`/guides`).

### How they're found

- They're ONE epic repo, the same for main and every worktree.
  - It's `spell.epics`, inside the kit and git-ignored here (epic `repo-split` J5):  an ordinary git repo, local only.
    - `~/www/spell-app/spell-app.epics` before.
    - An epic's worktree has a link to it, `spell.epics`.
  - Where it is:  `contentFolder`, in [the kit's epic settings](.epic/config.json5) (epic `epic-eject` P4);
    a peer's names the kit's (`{ top: "../spell" }`).
    `epic config contentFolder` prints it.
  - So every worktree sees every edit at once:  no per-branch copy, and these files never conflict on merge.
- Found in the epic folder itself, never linked in at a checkout's root (epic `epic-eject` P12):
  - the page server serves it at `/`, after the checkout's own files, and under every worktree's address
    (`serveContent()`, [the kit's server AGENTS.md](src/server/AGENTS.md))
  - the tools read it from the epic settings (spell-epic's `EpicConfig`, the kit server's `contentFolderOf()`)
  - the one link:  each big folder's `agents`, to the kit's `agents/`, whose three logs link here
    (below, "WWOD and the logs")
  - a checkout cut before P12 still links them in, by its own manifest, until it merges `main`
- Claude edits shared files at their REAL path, from main or any worktree.
  - That's `$(epic config contentFolder)/<path>`:  `/Users/owen/www/spell/spell.epics/<path>`.
    - `/Users/owen/www/spell-app/spell-app.epics/<path>` before epic `repo-split` P9.
  - E.g. `.../spell.epics/agents/PAPERCUTS.md`.
  - A worktree session's Edit / Write refuses a path through a link, before any hook could step in.
    It says "Edit the worktree copy of this file instead of the shared-checkout path":
    there is no worktree copy.
  - Folders are linked, never single files:  Claude's Edit refuses to write through a link to a file.
  - Reading goes through `agents/` as usual;  every other shared file by its real path.
- What `epic shared link` links in at a checkout's root, its manifest:  nothing, in every repo now.
  - The manifest:  the root `package.json`'s `"shared": { "links" }`, else the epic settings' `sharedFolders`
    (`[]` in the kit and spell-app);  and the `.gitignore`'s `# shared:start` ... `# shared:end` block.
  - spell-app's listed `agents` until epic `repo-split` I64:  `agents` is the kit's link now (above).
  - A checkout's links are its OWN branch's manifest's:  `epic shared link` after merging a manifest change,
    which also removes a link into the epic repo the manifest no longer names.
- Old paths last until every checkout has merged the reorg (claude-design T1).
  - The epic repo's old docs folder holds a link per old entry into the root folders,
    so older code still finds its files there:

    ```text
    packages/docs/content/epics -> ../../../epics
    packages/docs/content/solid -> ../../../guides/solid
    ```

  - The old URLs, `/packages/docs/content/<x>`, answer "not found":
    the page server redirects none since `people-and-orgs` P16 (Q30).
  - Older code writes old-style links, and pages at old paths.
    - The repair that moved them (`epic shared repair`, once also the first step of every turn's
      `epic shared commit`) is gone since epic `repo-split` Q45:  its work is done.

### Commits

- The epic repo is committed by itself after every Claude turn.
  - The `Stop` hook, [shared-commit.mjs](epic/hooks/shared-commit.mjs), runs `epic shared commit`.
  - A repo whose `.epic/config.json5` names `contentRemote` also syncs it then, pulling and pushing (epic `epic-friend`
    P5):  the kit's names `spell-app/spell-app.epics` (J18), so `spell.epics` is pulled and pushed every turn too.
  - Nobody commits those files by hand.
- One commit per place the files live:
  - `auto: epic <name>`
  - `auto: guides/<folder or file>`
  - `auto: goals/<set>`
  - `auto: agents`, and likewise for pages, ui and brand
  - else `auto: other`
- Trailers:
  - `Turn-end: <checkout>`:  whose turn swept them up, NOT their author.
    Any turn commits every session's pending edits.
  - `Session:`
- NEVER touch the shared paths from a code repo with any of these:
  - `git add`
  - `git checkout --`
  - `git restore`
- NEVER run git inside the epic repo's folders (`epics/`, `guides/` ...):  it's the epic repo there.
  Run it in the code repo you mean.

### Commands and tips

- `epic shared status | init | link | commit | migrate <worktree>`
  - `--dry-run` on `migrate`
- A new worktree is linked by the `WorktreeCreate` hook.
- A worktree cut before the cutover runs `epic shared migrate <name>` before it merges `main`.
  - First it merges `0fc52e02` (spell-app's main just before the cutover), if it predates the docs move.
- After merging a branch from before the docs move, `epic shared repair` used to tidy up after it.
  It's gone since epic `repo-split` Q45, its work done:
  - It moved pages the branch left in the old docs package's folder into their shared folders.
  - It fixed links (and their tab names) written for an old layout.
  - And the docs package's end (`people-and-orgs` P16):
    the shared pages' links into its old tools folder now point into spell-epic's [src/tools/](epic/src/tools/)
    (`relocate.js relink`, run once).
- Shared docs may link code another branch has and this one doesn't yet:
  `doc-links.js --check` reports those as missing in this checkout.
- Every window shows `spell.epics` as a folder, with its own Source Control:  the auto commits.
- Searching:  the links are git-ignored.
  - `grep -R` follows them (`grep -r` doesn't).
  - `rg` needs `-L --no-ignore-vcs`.
  - Or search `spell.epics`.
- Epic-page item fixes carry the epic's name:  `<epic> I3:  ...`.
  - Phase commits stay `P3:  <phase name> -- ...`.

## WWOD and the logs

- WWOD (`agents/wwod/`) is TRACKED in the kit (epic `repo-split` P9):  a real `agents/` folder at its root.
  - Edit it here.
- So are the Solid 2 rules, `agents/solid/solid-2.md` (epic `repo-split` P31;  the epic repo's `guides/solid/` before).
  - The guide that explains them ships with Spell:  the kit's [guides/solid/solid-2.html](guides/solid/solid-2.html),
    the cheatsheet inside it.
- Both ship in the npm `spell` package (`"spellPublish": { "files" }`), so another project can opt in to them:
  [README/agents.md](README/agents.md), "Using these rules in your own project".
  - Not the logs, nor `agents/coherence/`:  they're Spell's own.
- The three logs stay in the epic repo (Q31):
  `agents/PAPERCUTS.md`, `SUSPECTED-BUGS.md` and `CODE-DEBT.md` are links into `../spell.epics/agents/`.
  - Edit them at their REAL path, `spell.epics/agents/<log>`, never through the link (above, "The epic repo").
- Every big folder has an `agents` link at its root (git-ignored there), to the kit's `../agents`:
  so its instructions name `agents/wwod/WWOD.md`, `agents/PAPERCUTS.md` ...
  - Every `yarn install` here makes them:  so an epic's worktree and CI have them too.
    - The install's step:  the `postinstall`, `tools/repos.ts links` (epic `repo-split` P12).
    - It replaces an `agents` LINK that points anywhere else (epic `repo-split` I64):
      a checkout from before the split linked the epic repo's old WWOD, which teaches `$/` aliases.
    - A real `agents/` folder is left alone.
  - Except `epic/`'s:  a root `agents/` there makes Claude Code load WWOD and the logs as plugin agents
    (epic `epic-engine`'s move check).

## Long-term debt

- [The code-debt log](agents/CODE-DEBT.md) tracks structural debt we have knowingly chosen NOT to fix yet.
- It and the other two logs live in `agents/`, shared (above, "The epic repo"):
  - [the suspected-bugs log](agents/SUSPECTED-BUGS.md)
  - [the papercuts log](agents/PAPERCUTS.md)
  - One file each for every repo and package, with a `## <package>` section per package.
  - Add to your package's section.
- Add a code-debt entry when a problem is structural, too big to fix in passing, and being tolerated deliberately.
  - Especially when a test or lint rule is pinned, skipped or widened to accommodate it.
  - Record the mechanism, not a guess, so nobody rediscovers it.
- NOT for:
  - local cleanups:  an inline `REFACTOR:` marker
  - suspected bugs:  the suspected-bugs log
  - tooling papercuts:  the papercuts log
- See that file's header for the entry format.
- The papercuts log:  anything that slowed down development.
  - Lost time to one mid-session?  Append date · symptom · fix · project.
  - Check it FIRST when tooling fails mysteriously.
- The suspected-bugs log:  something that looks like a bug, but you're not sure.
  Add it under its package.

## Changelog

- [The changelog](spell.epics/guides/changelog.html):  what the repos shipped, newest first.
- MUST be kept up to date by every `/isolate` and `/epic`, unless `epic settings bells.changelog` says `off`
  (Bells & Whistles, the epic page's gear;  epic `epic-engine` P86):
  - `/epic`:  at its Doc Review, add the entry to "2. In worktrees".
    When it merges into `main`, move it under its month in "3. Merged into main".
  - `/isolate done`:  before merging into `main`, add an entry for what the branch shipped.
    Skip a branch with nothing worth a reader's time:  typo fixes, a papercut.
- It's shared (above, "The epic repo"):  write an entry straight into it, from any checkout.
  - No branch commit, no merge conflicts:  the `Stop` hook commits it.
- An entry is one nested `<ui-section>` under its month, newest first.
  - Its markup:  `<ui-section id="<epic or worktree name>" header="YYYY-MM-DD · Title">`.
  - The page's header comment has the markup in full.
  - Inside, a `spell-meta` list with LINKS:
    - the epic page:  `epics/<name>/<name>.plan.html`, with `target="<name>"`
    - the guide
    - the branch
  - Then EVERYTHING it shipped, one bullet each, by phase when there are phases -- not a summary.
- Then finish the page as [spell-epic's AGENTS.md](epic/src/AGENTS.md) says ("Finishing a page"),
  and bump its footer's date.
