# The `spell` command line

```sh
spell --version
```

<details>
<summary>Output</summary>

```text
spell ...
```

</details>

_One package, one version, in about 0.1 s:  every folder that adds commands to `spell` ships inside it._

One command over every Spell repo.
If you've used `git`, `gh` or `cargo`, you know the shape:  one program, a verb after it, `--help` on everything.

What's different is where the verbs come from.
Nobody installs them:  each repo you clone brings its own, named in its `package.json`,
and `spell help` lists them under the repo that added them.
Clone `spell-ui` and `spell icon` is there;  leave it out and it isn't.

And there's no build step.
`spell` runs every repo's SOURCE, straight from your checkout, through `tsx`:
edit a file, and the next `spell` runs your edit.
It loads projects the way the language server does, so `spell lint` and the editor report the same errors.

- `epic`, the other command you'll type, is `spell-epic`'s:  epic pages, worktrees and reviews ([below](#epic)).
- `yarn` runs each repo's own scripts ([README/development.md](development.md)).

## Setting it up

You need the kit and its one install first:  [Setup from zero](../README.md#setup-from-zero), on the kit's front page.
Then one command, in the kit's folder, puts `spell` on your `PATH`:

```sh
cd ~/www/spell
yarn cli:install
# Linked /Users/<you>/.local/bin/spell -> /Users/<you>/www/spell/bin/spell.mjs
spell --version
```

It's a link, not a copy:  `spell` runs [bin/spell.mjs](../bin/spell.mjs) in this checkout, so a `git pull` is an upgrade.

| If | Then |
| --- | --- |
| you wonder where it went | the first folder on your `PATH` it can write to:  `~/.local/bin`, npm's global bin, `/usr/local/bin`, `/opt/homebrew/bin` |
| none of those is on your `PATH` | it links into `~/.local/bin`, and prints a `NOTE:` to add that folder |
| you want it elsewhere | `SPELL_BIN_DIR=/some/dir yarn cli:install` |
| a file that isn't a link is in the way | it replaces nothing, says so, and exits 1 |
| you moved the checkout, or linked `spell` from an older one | run it again:  the link holds a full path |
| you'd rather install nothing | `node ~/www/spell/bin/spell.mjs --help`, or `yarn spell --help` at the kit's root |
| you run your checkout in a project ([below](#your-checkout-in-a-project-that-installs-spell-from-npm)) | `spell local on` there links `spell` and `epic` the same way, and `spell local off` takes them away again |
| you run `spell` or `epic` in a project that installs `spell` from npm, and runs no checkout | it hands off to the project's own install, so you get the version it installed |
| `spell` runs something else | a shell alias or function named `spell` hides it:  `type -a spell`, in a login shell, says which runs |

- It links `spell` only, and never through `npm link`, which would run an npm install over this yarn project.
  `epic` comes with `spell-epic` ([below](#epic));  `spell-types` and `spell-pack` are for yarn scripts, which find
  them in `node_modules/.bin` ([below](#two-more-programs-for-yarn-scripts)).
- The first run takes a few seconds, while `tsx` compiles every repo's source and caches it.
  After that the base answers in about 0.1 s, and a language command, which loads the parser and Spell's rules,
  in about one:  `spell explain print` and `spell parse` each took 0.9 s here.

### Your checkout, in a project that installs Spell from npm

A project that depends on `spell` runs the npm copy.
One command, in the project, makes its `spell` run your checkout instead, for you alone:

```sh
cd ~/work/acme-spell
yarn spell local on ~/www/spell     # the first time:  yarn spell (or npx spell), spell isn't on your PATH yet
spell local                         # from then on, plain spell, here and in ~/www/spell
yarn start                          # the page server and editor from ~/www/spell, the org still acme's
```

- It writes the project's `.spell/kit.json5`, naming your checkout, and adds `/.spell/` to its `.gitignore` when git
  doesn't leave it out already:  everyone else runs npm's copy, and nothing committed changes.
- It puts `spell` and `epic` on your `PATH` too, each linked to that checkout, as `yarn cli:install` does
  ([above](#setting-it-up)):
  - a link to that checkout already there:  it changes nothing
  - a link to another checkout:  it points it at this one, and `spell local off` points it back
  - a file that isn't a link:  it leaves it alone, and says so
  - its folder not on your `PATH`:  a `NOTE:` says which folder to add
  - `~/.spell/path-links.json` records which links `spell local` made, and which projects use them
- `spell local off` takes those links away once no project still runs a checkout (a project's `.spell/kit.json5` gone
  counts as off);  a link you made yourself, with `yarn cli:install` or `epic plugin install`, it never removes.
- A release from before 0.8.17 doesn't link them:  run `yarn spell local on` a second time, and your checkout,
  now running, does it.
- The project's git worktrees run your checkout too:  each follows the main checkout's `.spell/kit.json5`.
  - A release from before 0.8.18 reads only its own folder's, so `spell local on` puts a copy in each worktree
    there is (`/.spell/` in the repo's private ignore list), and `spell local off` removes the copies.
  - A worktree made later has no copy:  `spell local on` again, or wait for that release.
- It switches what's machine-wide too, for EVERY project on this computer:
  - Claude Code's `epic@spell` plugin (its hooks and inbox helper) and its skills in `~/.claude/skills/`, through your
    checkout's `epic plugin install --kit`;  a skill link left in another copy (an `npx` cache) is removed.
    Type `/reload-plugins` in each Claude Code session after;  the old inbox helpers stop by themselves at the end of
    each session's next turn.
  - VS Code's epic extension, from your checkout's `epic/vscode/spell-epic.vsix`, when VS Code has another version or
    an older build of it:  reload each VS Code window after.
    Your checkout builds it with `yarn vscode:package` in its `epic/`, again after each version bump;
    until then, VS Code keeps its own.
  - `~/.spell/local-plugin.json` records that `spell local` switched them, and which projects use them.
- `spell local off` puts the plugin and its skills back on the project's npm copy once no project still runs a
  checkout, and only when `spell local on` switched them;  VS Code keeps the extension it has, never an older one put
  back.
- Servers still running another copy of Spell (an older checkout's page server, an npm copy's epic page server, a
  vite server of an old checkout) are listed, with their pid and port;  only `spell local on --stop` stops them, and
  then starts the epic page server again from your checkout.
- The project's own code that imports `spell/...` always runs the copy npm installed:  nothing can point an import at
  your checkout without changing the project's committed files.
- In a project that doesn't run your checkout, the `spell` and `epic` on your `PATH` hand off to the project's own npm
  install when it has one, so you get the version it installed.
- With no checkout named:  the one this `spell` runs from, else `~/www/spell`.
- `spell local` alone says which Spell runs here, and why, then every way Spell runs here, each marked
  `[your checkout]` or `[NOT your checkout]`, with what to type when it isn't:

  <details><summary>What it printed</summary>

  ```text
  Here, spell runs your checkout:  ~/www/spell (named by .spell/kit.json5)
  - spell, typed in a terminal:  ~/www/spell  [your checkout]
    ~/.local/bin/spell:  spell local added it
  - epic, typed in a terminal:  ~/www/spell  [your checkout]
    ~/.local/bin/epic:  spell local added it
  - yarn spell, npx spell:  ~/www/spell  [your checkout]
  - Claude Code's epic plugin:  ~/.claude/plugins/cache/spell/epic/0.8.9  [NOT your checkout]
    run spell local on again;  then /reload-plugins in Claude Code
  - Claude Code's epic skills:  ~/.npm/_npx/1a2b3c/node_modules/spell/epic/skills  [NOT your checkout]
    20 links in ~/.claude/skills
    run spell local on again;  then /reload-plugins in Claude Code
  - VS Code's epic extension:  VS Code's, version 0.1.3 (your checkout's:  0.8.17)  [NOT your checkout]
    run spell local on again;  then reload VS Code's windows
  - the epic page server:  ~/work/acme-spell.worktrees/seo/node_modules/spell (pid 5120, port 4848)  [NOT your checkout]
    type spell local on --stop to start it again from your checkout
  - a page server:  ~/www/spell-app (pid 4410, port 4747)  [NOT your checkout]
    type spell local on --stop to stop it
  - this project's worktrees:  1 of 2 without your checkout's setting  [NOT your checkout]
    ~/work/acme-spell.worktrees/docs
    run spell local on again
  - this project's code that imports spell:  ~/work/acme-spell/node_modules/spell (0.8.16)  [NOT your checkout]
    that's normal:  your project's own code always uses the copy npm installed
  ```

  </details>

- `spell local off` goes back to npm's.
  Type it as plain `spell`:  a `yarn spell` from a release before 0.8.18 runs npm's own `local off`, which knows
  nothing of the plugin or the worktrees.
- Your checkout runs from its own install:  `yarn install` there first, or nothing is written.
- For every project on the machine:  `export SPELL_KIT=~/www/spell`, in your shell profile.
  It wins over a project's file, so one command can try another checkout.
- A checkout named that can't run stops `spell` with one line saying why, never npm's copy instead.
  - So does a checkout older than the version the project installs (0.8.16 or later):
    the line says to `git pull && yarn install` there.
- It covers `spell` and the commands under it (`spell epic` ...), `epic` from npm's `spell-epic`, and `spell-pack`;
  not `spell-types`.
- Only from a release that has it:  0.8.13 or later.
- The other way, `"spell": "portal:../spell"` in the project's `package.json`, changes its committed files.

## Naming projects:  a path, an address or a group

Every command is `spell <command> [what] [--flags]`, and `--help` after any of them says the rest.
Most of them work on Spell projects, and you name a project the way the editor does:  by its address.

| You type | It means |
| --- | --- |
| `Card.spell`, `./path/to/Project`, `.` | a Spell file, or the project in a folder;  a lone `.spell` file counts as a one-file project |
| `@here` | the project in the current folder |
| `@spell/examples/Solitaire`, `owen@spell/x` | one project, by its address |
| `@spell/examples/Solitaire/Card.spell` | one file in a project:  its name has a dot |
| `@spell/examples`, `owen@spell`, `@spell` | a group, or every group of a space:  pick from their projects, or pass `--all` |
| nothing | the project here;  outside one, `spell` asks, completing as you type |

A group asks which of its projects you mean, with "All projects" at the top of the list.
In a script, with no terminal to ask on, it lists them and exits 2;  `--all` takes the lot without asking:

```sh
spell lint @spell/examples
```

<details>
<summary>Output</summary>

```text
@spell/examples holds several projects -- name one, or pass --all:
...
  @spell/examples/fizzbuzz
...
  @spell/examples/Solitaire
...
```

</details>

```sh
spell lint --all @spell/examples
```

<details>
<summary>Output</summary>

```text
...
✓ @spell/examples/fizzbuzz
...
✓ @spell/examples/Solitaire
...
```

</details>

- A group holding one project uses it without asking.
- `owen@spell` is your own space:  the folder `spell.spaces/@spell/owen@/` beside the kit's folder, in no repo,
  ONE folder for the main checkout and every worktree.
  It has that name for everyone, for now:  the code fixes it.
  `spell projects` lists every group ([below](#spell-app)).
- Two flags work on every command, before or after its name:
  `--all`, and `--verbose`, which lets a command's own logging through on stderr.

<details>
<summary>Picking a project when you name none</summary>

- Outside a project, in a terminal, `spell` asks, completing as you type, like a shell.
- `Tab` completes a level at a time:
  - a group, `@spell/examples/`
  - then a project, `@spell/examples/Solitaire/`
  - then "entire project", or one of its files
- Your last 3 picks come first, kept in `spell-app`'s `.recent-projects.json`:
  git-ignored, so each checkout keeps its own.
  Only what the prompt picked counts;  a project typed on the command line isn't remembered.
- Piped, it says to name one, and exits 2:

  ```text
  No spell project here -- name one, e.g. @spell/examples/Solitaire, or `spell projects`
  ```

</details>

## Each folder brings its own commands

The base is [src/cli/](../src/cli/):  it reads the arguments, prints the help, and finds the commands.
Each folder hands it a list, named in the folder's own `package.json`:

```json
"spell": { "commands": "./src/cli/commands.ts" }
```

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"-apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif","fontSize":"15px","primaryColor":"#EFECFB","primaryBorderColor":"#6550CA","primaryTextColor":"#1A1C27","secondaryColor":"#F4F1E9","tertiaryColor":"#F7F6FC","lineColor":"#7F6FD6","textColor":"#7F6FD6","clusterBkg":"#F7F6FC","clusterBorder":"#B9B0E8","titleColor":"#1A1C27","edgeLabelBackground":"#F7F6FC","actorBkg":"#EFECFB","actorBorder":"#6550CA","actorTextColor":"#1A1C27","actorLineColor":"#9C90DE","signalColor":"#7F6FD6","signalTextColor":"#7F6FD6","labelBoxBkgColor":"#EFECFB","labelBoxBorderColor":"#6550CA","labelTextColor":"#1A1C27","loopTextColor":"#7F6FD6","noteBkgColor":"#F1E7D4","noteBorderColor":"#C9B48A","noteTextColor":"#1A1C27","activationBkgColor":"#DCD6F7","activationBorderColor":"#6550CA","sequenceNumberColor":"#FFFFFF"},"flowchart":{"curve":"basis","padding":12,"nodeSpacing":40,"rankSpacing":44}}}%%
flowchart BT
  base["spell, the base<br/>server · bundle · commands · wwod · publish · pony · help"]
  lang["spell-parser<br/>compile · lint · run · test ... fourteen in all"] --> base
  ui["spell-ui<br/>icon · ssr · pack · design"] --> base
  epic["spell-epic<br/>voice check"] --> base
  app["spell-app<br/>app create · serve · vscode, projects"] --> base
  app -. "its language hook does their work" .-> lang
  %% the Spell look:  yarn mermaid:pretty
  classDef default fill:#EFECFB,stroke:#6550CA,stroke-width:1.5px,color:#1A1C27,rx:8px,ry:8px
  classDef repo fill:#6550CA,stroke:#4A3AA0,stroke-width:2px,color:#FFFFFF,rx:10px,ry:10px,font-weight:600
  class base,lang,ui,epic,app repo
```

_Each folder hands its commands to the base.
The `epic/` folder adds one, `spell voice check`:  its other tools are `epic`'s._

- The base looks at the root's own `package.json`, then each folder's, lowest first (`spellRepos()`):
  `parser/`, `ui/`, `epic/`, `app/`, the root's `workspaces`, the same list in a clone or installed from npm.
  Only a `package.json` with a `"spell"` entry counts.
- `spell help` lists them in that order, one heading per folder, by its folder's name:
  `spell:` (the root's own), `parser:`, `ui:`, `epic:`, `app:`.
- Names stay plain:  `spell compile`, `spell icon`.
  A word two repos both add goes under EACH one's short name, the repo's name less `spell-`,
  and the bare word, hidden from the help, only says where they went.
  No two repos clash today;  this is the rule's own test, two made-up repos that both add `check`:

  ```text
  $ spell check
  "check" is in 2 repos:  spell parser check, or spell app check
  ```

- `spell-app`'s commands live under `app` on purpose, clash or not:  `spell app create`, `spell app serve`.
  The one exception is `spell projects`.
- A repo can also plug work into a lower repo's commands, by hook (`"hooks": "./src/cli/hooks.ts"`).
  Today's one hook is `spell-app`'s `language`, which does the work of `spell-parser`'s commands:
  - it finds projects the app's way:  addresses and groups, `@here`, the build folder
  - it runs the steps after a compile or a lint:  the property editor's pages
  - it opens a running program in your browser, for `spell run`

**The unfinished part:  `spell-parser`'s commands need the app folder.**
In a clone it's always there.
Without it (an install that left it out), each one stops and exits 2:
`the language commands find projects the app's way for now ... They come with the app folder, app/ ...`.
Moving their work down into the parser is still to come ([below](#-coming)).

## The kit

The commands of the shared code under `src/`:  the page server, its bundles, the house checks.
They load no Spell, so they answer in a fraction of a second.
`spell pony` exists to prove exactly that.
If Sparkle, a pony in a wizard hat, tells you "Neigh-tive custom elements, at your service." 0.13 s later, `spell` works.

| Command | What it does |
| --- | --- |
| `spell server <verb>` | the kit's page server, from any folder of the kit:  docs, epic pages, the app's `/api`;  `start all`, every web server of the kit |
| `spell keeper <verb>` | the server keeper:  one program per Mac that keeps every main checkout's page server and editor up, and the servers you register with it ([below](#the-server-keeper)) |
| `spell bundle [names...]` | builds the bundles the page server serves, which are built on demand and never committed:  Spell UI's docs site, `ui-site`;  and the generated files its pages need, which are committed:  `ui-root`, `epics-pack`, `epic-docs` |
| `spell bundle check [names...]` | says which bundles are out of date, and why;  exit 1 if any are |
| `spell commands [list \| check]` | every yarn script, `spell` command, `epic` verb and skill, against the commands page;  `check` exits 1 on a gap |
| `spell wwod [check] [files...]` | checks every WWOD citation and repo path in WWOD, every `AGENTS.md` and `CLAUDE.md`, and the skills |
| `spell wwod init` | asks which of the rules the `spell` package ships a project's agents should read, and writes them into its `CLAUDE.md` and `AGENTS.md` ([README/agents.md](agents.md#using-these-rules-in-your-own-project)) |
| `spell built check [kinds...]` | checks every file the repo builds from its own source and keeps in git ([`.epic/generators.json5`](../.epic/generators.json5)) against what its build writes now, in a scratch copy of `HEAD` (or `--at <revision>`), a data-only kind (`inPlace`) in the checkout itself, its outputs written to a temp folder, while nothing it's built from is changed there:  each stale one, and what to run;  exit 1 if any is;  `--fix` rebuilds them in place;  `--since <revision>`:  only the kinds whose sources changed since it;  a kind that passed before on the same files is skipped (`--no-cache`:  checked anyway);  `epic merge`, a push of `main` and CI run it |
| `spell deps [check]` | fails on a deprecated package, or a critical or high advisory not on `deps-known-open.json5`;  runs by itself before a push to `main` |
| `spell names [check] [revisions...]` | fails when what's about to leave this machine names something on your private list, `~/.spell/private-names`:  files, commit messages, branch names, pictures;  runs by itself before every push, and in `spell publish` |
| `spell publish [--dry-run] [--tag <tag>]` | builds, packs and checks the npm packages, installs them in a scratch project, then publishes them under the tag `next`, lowest first;  `--dry-run` stops before publishing;  a real one runs in the publish workflow, started from GitHub's Actions tab, with no npm token |
| `spell map <verb>` | a map of every repo's code, and one of the docs:  what already does this, what uses it, which pages name it ([below](#asking-the-map)) |
| `spell coherence score` | how coherent the code is:  each mechanism's copies left and its users, scored 0-100, and saved so it trends ([below](#scoring-coherence)) |
| `spell runbook <verb>` | a file of steps it walks you through in the terminal, running the commands itself and remembering where you got to ([below](#walking-a-runbook)) |
| `spell epic <args...>` | the epic tool, `epic`, with its own verbs:  `npx spell@next epic init` sets a repo up for epics, from nothing installed;  it runs the checkout's `epic/bin/epic`, which the published `spell` ships too, else the installed `spell-epic`'s, else `spell-epic` fetched at `spell`'s own version |
| `spell cli build \| status` | the prebuilt `spell`:  `build` builds it now, as `yarn install` does;  `status` says whether the next `spell` runs it or its source, and why.  `spell` starts from it while every file it was built from is unchanged (about 0.13 s, against 0.22 s from the source), else runs the source and builds it again in the background;  `SPELL_SOURCE=1` always runs the source |
| `spell pony [words...]` | Sparkle, Spell's pony, in her wizard hat, says your words, or one of her own, and signs her name |
| `spell help [command...]` | every command, grouped by repo;  or one command's help:  `spell help compile` is `spell compile --help`, and `spell help server stop` a sub-command's |

`spell server` manages the page server;  `spell app serve` opens the editor on it.
The page server belongs to a kit, and starts from its root only:
run from any folder of an epic's worktree, `spell server start` starts that worktree's.

<details>
<summary>Every verb of server, and every option of bundle, commands, wwod, publish and pony</summary>

| Verb | What it does |
| --- | --- |
| `spell server local` | runs the page server in the foreground, until `Ctrl-C` |
| `spell server start` | starts it in the background if it isn't running, and prints where it is (JSON) |
| `spell server start all` | every web server of the kit:  the page server, the app's editor, Spell UI's site;  a row for each, and exit 1 if one didn't come up |
| `spell server stop` | stops the page server, waiting for its process to end;  its editor stops with it |
| `spell server stop all` | the page server, then the app's editor too, even one left running, and the local site, which a plain stop leaves up |
| `spell server start \| stop \| restart <server>` | one server by name:  `page-server`, `editor`, or one `spell keeper add` registered;  in a main checkout the server keeper does it, and a stop keeps it stopped until a start |
| `spell server restart` | the page server again, on its code now;  its editor stays up for the next one |
| `spell server status` | the running page server's details (JSON);  exit 1 when it isn't running |
| `spell server status <server>` | that server's line, as the server keeper last saw it;  exit 1 when it isn't running |
| `spell server status --watch` | every server in a table, redrawn every 2 seconds until `Ctrl-C`:  its state, how long it's been up, what it's building, its address;  from the server keeper, else this kit's own files |
| `spell server url <file>` | starts the page server if needed, then prints the address that serves `<file>`, of this checkout or the epic folder |
| `spell server certificate [--check] [--undo]` | makes the page server's HTTPS certificate with mkcert, and has this computer trust it (asks for the password once);  the page server then speaks HTTPS and HTTP/2 too, at its next start, on the same port ([README/server.md](server.md#https-and-http2-on-the-same-port)) |
| `spell server prune [--dry-run]` | stops the page and Vite servers whose checkout is gone, on any checkout;  `--dry-run` only lists them |

- The page server's own flags pass through, as typed:
  `--root <dir>` (another kit's root:  any other folder is an error that names the kit), `--port <n>`,
  `--spaces <dir>`, `--project-only`.
- `start all` and `stop all` find the kit from the current folder too, and read its merged settings:
  the editor gets a row only where they run `spell-app`'s routes (it's installed);
  Spell UI's site, only where they name its component set.
- The kit's `yarn server` runs the same command line;  `epic server` runs it for the caller's kit.
- What the page server serves, and how:  [README/server.md](server.md).

### The server keeper

One program per Mac keeps Spell's servers running:  kill main's page server, and it's back within 10 seconds.

```sh
spell keeper start                                   # in the background;  its log ~/.spell/keeper.log
spell keeper status                                  # the keeper, then a line per server
spell keeper add proxy --check 8080 --start "yarn proxy"   # one of your project's own servers, watched and started
```

- What it keeps:
  - each main checkout on its list, `~/.spell/keeper.json5`:  its page server always on, restarted on main's new code;
    its editor through the page server, when the page server serves one
    - a main checkout's `spell server start` puts it there;  `spell keeper add --checkout <dir>` by hand
  - each worktree's page server, found from git:  started by its first page, stopped after 30 minutes unused
  - the servers you `add`:  checked by a URL or a port, started with `--start` when they're down, else only shown
- Every `spell` command starts it in the background when none runs, once something is on its list
  (`spell keeper ensure`;  not in CI or the tests, nor with `SPELL_KEEPER=off`).
- A stop by hand (`spell server stop`, or `stop <server>`) keeps that server stopped until you start it again.
- Only one keeper runs:  its record, `~/.spell/server-keeper.json`, names it.
  A second one started takes over, and the first steps aside.
  - The epic tooling's hub runs a keeper too, until it hands over to Spell's;  `spell keeper ensure` leaves the hub's
    alone, and `ensure --take-over` takes over from it.
- THE SERVERS PAGE, `http://localhost:4949/servers/` (`spell keeper status` prints it):  a card per server, up or down, how
  long it's been up, what it's building, the last 50 lines of its log in a fold, and Restart
  - served by the keeper itself, on its own port, so it still answers while every page server is down
  - in a terminal:  `spell server status --watch`
- ONE ADDRESS PER WORKTREE, through main's port:  `editor.localhost:4747` is worktree `editor`'s page server,
  `editor--app.localhost:4747` its editor
  - not running:  the page says it's opening, asks for its servers, and loads once they answer;  the visits count as
    use, so its 30-minute stop still works
  - a name no worktree has lists them all, each a link
  - an org repo's worktrees too, each holding an org's projects, served by a page server of the kit for its spaces
  - over HTTPS too:  the certificate lists each worktree's two names (browsers refuse a `*.localhost` one), made
    again by itself when a new worktree first starts, and taken by the page servers with no restart
  - plain `localhost:4747`, and main's editor on 3000, stay as they are
- `spell keeper local` runs it in the terminal, until `Ctrl-C`;  `--port <n>` (default 4949) and `--here` (this
  checkout's code, to try a branch) for `start` too.
- `SPELL_KEEPER_HOME` moves `~/.spell` for the keeper's files:  a scratch one, to try it without touching yours.

| Option | What it does |
| --- | --- |
| `spell bundle` (no names) | every bundle |
| `spell bundle --stale` | only the bundles whose sources changed since their last build;  the committed ones only in a worktree |
| `spell bundle --json`, `spell bundle check --json` | the report as JSON |
| `spell commands list` | the default:  each command, ✓ if the commands page names it |
| `spell commands check` | only the gaps, exit 1 on any |
| `spell commands --json` | every command, and the gaps, as JSON |
| `spell wwod check` | the default verb |
| `spell wwod check <files...>` | those files too, beyond the default set |
| `spell wwod --json` | the report as JSON;  `init`'s changes |
| `spell wwod init --solid`, `--code-is-the-spec`, `--no-wwod` | that rule in or out, without asking;  each has its `--no-` / plain twin |
| `spell wwod init --yes` | asks nothing:  the flags, else what the project has, else the defaults |
| `spell wwod init --here` | in a workspace, writes in the nearest folder with a `package.json`, not the workspace's root (asked, else the root) |
| `spell wwod init --dry-run` | says what it would change, and writes nothing |
| `spell deps --json` | the report as JSON |
| `spell names check --push <remote>` | what git's pre-push hook hands it, on stdin |
| `spell publish --dry-run` | everything but the publish:  build, pack, check, scratch install |
| `spell publish --no-scratch` | skips the scratch install, which needs the network |
| `spell publish --json` | the packed packages and every check as JSON |
| `spell publish --tag <tag>` | the npm dist-tag to publish under, `next` when not given;  only `--tag latest` moves `latest` |
| `spell pony --gallop` | her legs gallop:  in place in a terminal, else one stride's frames |

- Which bundles there are:  the `"bundles"` in the kit's page server settings, every installed repo's merged.
  The page server builds the stale ones when it starts, and a page waits for them.
- `spell bundle check` ends with the fix:
  `ui-site:  STALE (built from older sources)`, then `fix:  spell bundle ui-site`.
- A committed one (the root catalog, the epics pack, the docs bundle) is rebuilt by `--stale` only in a worktree.
  On `main` it's never written:  the line says what to run instead,
  `ui-root is stale (its check failed):  run yarn gen:root in ui/`.
- `spell commands` checks the nearest kit from the current folder up, so a worktree checks its own.
  The commands page's data is `guides/dev/commands/commands.json5`, in the epic folder.
- `spell wwod`:  run it after editing WWOD or an `AGENTS.md`.
  - It checks that every `WWOD §N › "title"` citation names a real section and rule,
    and that every backticked repo path exists.
  - Where:  WWOD, every `AGENTS.md` and `CLAUDE.md`, the Solid 2 rules, and the skills (citations only).
  - Exits 1 on a broken one.
- `spell wwod init`:  a project's agents get Spell's rules, from the `spell` it installed.
  - Three questions:  WWOD, the Solid 2 rules, and §21, the code is the spec.
  - The defaults:  WWOD yes, Solid 2 when the project depends on `solid-js`, §21 no.
    It's asked only with WWOD, and stays off unless asked for:  many projects write tests first.
  - Run again, it suggests what the project has, and changes its block in place:  never a second copy.
- `spell publish`:  three packages, `spell` first (epic `repo-split` Q65).
  - `spell`:  the ONE package, the kit's `src/` and every folder's, built into `dist/<folder>/`
    (`spell/ui/core` is `dist/ui/core.js`).
    - Lean by default (epic `epic-engine` P66):  npm installs only what the `spell` and `epic` commands need.
      The rest (CodeMirror, Solid, Vite+ ...) publishes as optional peers, the kit's `"spellPublish": { "optionalPeers" }`.
    - A command that needs one prints the `npm install spell@next ...` line to paste.
  - `spell-ui`:  Spell UI on its own, its Vite library build, with the element code inside.
  - Solid's peers are a RANGE in both, `^2.0.4`, the kit's `"spellPublish": { "peerRanges" }` (epic `solid-2-final`
    P24):  an app on its own Solid 2 installs them beside it, while the kit itself stays on one exact Solid.
  - Each ships the kit's `LICENSE`:  MIT, and Fomantic UI's notice, the CSS Spell UI grew from.
  - `spell-epic`:  the epic plugin for Claude Code, its parts at its root, its code `spell`'s.
  - The code is built to JavaScript, one file per source file, so every name its `exports` gives still finds its file;
    types stripped, standard decorators lowered, Solid's JSX compiled.
  - Each is staged in the kit's `dist-packs/stage/<name>/` (git-ignored) with a `package.json` made for npm:
    no `private`, `workspaces`, scripts or dev dependencies;  the checkout's own never changes.
  - One version for all, the kit's `package.json` `version`.
  - Then `npm pack` into `dist-packs/`, the checks (built code only, every `exports` file packed, one `DOMElement`),
    and three scratch projects outside the checkout:
    - lean, `spell` alone:  under a size limit, `npx spell help`, `spell epic init` starting the epic server with its page and
      pack answering, an item saved, and the line to paste for a package left out
    - whole, every package and the add-ons:  a node import, a Vite page that draws a `<ui-button>`, `npx spell help`,
      a command that needs an add-on, `npx epic --help`, and the epic server again
    - a Solid app, `spell-ui` beside the app's own Solid 2.0.4:  npm warns of no peer, one `solid-js` and one
      `@solidjs/web` installed, and a Vite page whose Solid `render()` draws a `<ui-button>`, on one Solid
  - Without `--dry-run`, and only when every check passed:  `npm publish --tag <tag>` for each, lowest first.
  - Where a real publish runs:  the publish workflow (`.github/workflows/publish.yml`), started by hand from GitHub's
    Actions tab;  npm trusts it by name, so it needs no token (epic `repo-split` P29).
  - Publishing from GitHub, the tags, and what trips people up:  [Publishing to npm](npm.md).
  - The tag is `next` unless you say otherwise:  `npm install spell@next` gets the new version,
    while `latest` stays where it was.
    Only `--tag latest` moves `latest`;  or, for a version already out under `next`,
    `npm dist-tag add spell@<version> latest`.

</details>

### Asking the map

Before writing something new, ask what already does it.
`spell map` keeps two maps of the kit and every repo in it, and answers from them in about a second:

```sh
spell map uses Tokenizer
```

<details>
<summary>What it printed</summary>

```text
Affected nodes for Tokenizer
- RulexTokenizer [inherits] parser/src/parser/rulex/RulexTokenizer.ts:L14
- MarkdownTokenizer [inherits] parser/src/markdown/MarkdownTokenizer.ts:L15
- Parser.ts [uses] parser/src/parser/Parser.ts:L8
- SpellLanguageService.ts [uses] app/src/lsp/SpellLanguageService.ts:L35
...
```

</details>

Two subclasses already read a syntax of their own with the parser's tokenizer.
A new syntax is a third subclass, not a new parser.

| Verb | What it does |
| --- | --- |
| `spell map uses <name>` | every file and class that uses it, across repos:  `spell map uses "readJSON5File()"` |
| `spell map explain <name>` | it, and everything linked to it:  what it contains, calls, extends, and what uses it |
| `spell map query <words...>` | a question in words, matched against the names in the map;  `--budget <tokens>` caps the answer |
| `--docs`, on any of the three | asks the docs map:  `spell map explain PrefStore --docs` lists every page and section that names it |
| `spell map build [code \| docs]` | builds the maps, both by default |
| `spell map status [--json]` | whether graphify is installed, and how old each map is |
| `spell map install` | installs graphify with `uv` |

- **The code map** is graphify's, an open-source engine that reads each file's structure, with no model:
  its classes, functions, calls and imports.
  - graphify maps the kit, ONE repo with its folders inside it, and skips what git ignores.
  - Then `spell map` links what graphify can't follow:  imports by package name
    (`spell/util/node/json5`), the names each file takes from them, and classes that extend an imported one
    (`extends P.Tokenizer`).
  - About 40 seconds for every repo;  44,000 things and 126,000 links.
- **The docs map** is read by structure, in TypeScript, in under a second:
  every epic page (with its part files), guide, saga page, README, `AGENTS.md`, skill and `docs/` page;
  each one's headings, the pages it links to, and every code name it mentions.
  It knows what a page names, not what it's about.
- **A stale map** (older than the newest commit of what it maps) is rebuilt before it's asked.
  Uncommitted edits don't count:  `spell map build` takes them in.
- **graphify is optional.**  Without it, the docs map still builds, and every other verb says
  `graphify isn't installed:  spell map install`.  It needs [uv](https://docs.astral.sh/uv/).
- **A name two things share** (`Rule`):  the one in a file named for it wins;  else `spell map` lists them, each with its
  id, and takes an id in the name's place.
- The maps are in the kit's `graphify-out/`, `code.json` and `docs.json`, and each repo's own `graphify-out/`:
  git-ignored, everywhere.

### Scoring coherence

The map says what already does something.
`spell coherence score` says how often the code does it some other way:

```sh
spell coherence score --compare last
```

<details>
<summary>What it printed</summary>

```text
Coherence score:  81 / 100  (users from the code map)

Compared with 20261025-1354-68972f4:
Mechanism                                       Copies then  Now  Improvement  Score
Running git, finding a checkout, a real path             44    9          80%     84
Fetching                                                 40   22          45%     31
Timing                                                   89   76          15%     16
A headless page check                                    30    2          93%     78
...
Total                                                   517  233          55%     81

Copies:  517 → 233, 55% better (fewer copies)
Score:  61 → 81, 33% better (score up)
```

</details>

Before the first fixes, the code ran git its own way 44 times.
After them, 9 places still do;  46 files use the shared `Git` instead.

| Option | What it does |
| --- | --- |
| `spell coherence score` | each mechanism's copies, users and score, then the code's;  the words still to replace;  each repo's tests |
| `--compare <snapshot \| last>` | each row then and now, its improvement, and every file with new copies |
| `--save` | saves a snapshot of the run, so the next run can compare |
| `--at <revision \| time>` | the code as it was:  `--at "main@{2026-10-25 14:00}"` reads each repo's `main` then |
| `--json` | the snapshot, or the comparison, as JSON |

- **A mechanism** is an entry of the kit's catalog of what Spell already has, `agents/coherence/catalog.md`.
  Each one's **Score:** line is the search it counts by:  copies only, never the mechanism's own home.
- **Copies** are lines of code its search finds;  **users** are files that use its home, from the code map.
  - No code map (graphify is optional), or an older revision:  users come from a search for what the home exports,
    and the first line says so.
- **The score** is every mechanism's users over its users and copies, added up:  big mechanisms weigh more.
- **Code only:**  each repo's `src/`.  Tests, their helpers, bundles and generated files never count,
  and neither do comment lines.
  - Tests are counted instead:  each repo's `it()` and `test()` calls, on the last line.
- **Snapshots** are saved in the epic folder, `epics/coherence/details/scores/`, named by when the code was.
- A change reads as an improvement:  "55% better (fewer copies)", or "12% worse";
  a table's Improvement column holds the bare percent, a worse one `−12%`.

### Walking a runbook

Some setups take six steps, half in a browser and half typed in a terminal.
A runbook is those steps in one file, and `spell runbook start` walks you through them:

```sh
spell runbook start netbox-demo
```

- A step done by hand shows its words and waits:  Enter when it's done, `o` to open its link, `s` to skip, `q` to stop.
- A value to type in is asked for;  a secret one, a token, isn't shown as you type it.
- A command runs by itself, in the runbook's folder, with every value in its environment:  no `export` step.
  - It must succeed, and print what its Output fold says, as the README examples do.
  - A secret it prints is shown as its name, `[the secret NETBOX_TOKEN]`.
- It stops where you stop, or where a step fails, showing that step's "If not:":  the next `start` carries on there.

The file is Markdown, named `<name>.runbook.md`, in a `runbooks/` folder:
the kit's, one of its folders' (`parser/runbooks/`), or an epic's (`epics/<epic>/runbooks/`).
It reads as plain instructions on GitHub too.

````markdown
---
title: NetBox's demo, for Spell
folder: ~/netbox-try
fresh until: 04:00 UTC
---

## Make a token

Click your user name, top right, then **API Tokens**, then **Add a Token**.

```ask NETBOX_TOKEN secret
Paste the whole token
```

## Check every list reads

```sh
spell place verify NetBox.api.spell
```

If not:  `403: Invalid v2 token` means part of the token was cut off.
````

- The settings, all optional:  `title`;  `folder`, where its commands run (`~` is your home);
  `fresh until`, a time of day after which a walk started before it is forgotten (the demo wipes itself then).
- A step is a `##` heading:  an `ask` block makes it a value to type in (`ask NAME secret` hides it),
  an `sh` block commands to run, neither something to do by hand.
  - `Should:` and `If not:` paragraphs say what you'll see, and what to do when it doesn't work.

`spell runbook check` reads a runbook and names each mistake, with its line:

```sh
spell runbook check netbox-demo
```

<details>
<summary>Output</summary>

```text
✓ netbox-demo:  5 steps
```

</details>

| Verb | What it does |
| --- | --- |
| `spell runbook start <runbook>` | walks it from the first step not done |
| `spell runbook status <runbook>` | each step, done or not, and when the walk started and when it expires |
| `spell runbook reset <runbook>` | forgets how far you got, so the next start begins at step 1 |
| `spell runbook list` | every runbook found, with how far its walk got |
| `spell runbook check [runbooks...]` | reads each one and says its mistakes, each with its line;  none named:  every one;  exit 1 on a mistake |

- A runbook is named by its file's name (`netbox-demo`), or by its path.
- How far you got:  `~/.spell/runbooks/<name>.json5`, with the plain values you typed;  never a secret.
- Secrets:  one private file each, `~/.spell/secrets/<NAME>`, readable only by you, never in a repo.
  - Spell's places read them when the terminal has no such variable, so `spell place verify` works in a new terminal,
    and so does the page server.
  - `export NETBOX_TOKEN=...` still wins, for that terminal.
- It needs a terminal you type in:  run from a pipe or by an agent, it says so and stops.
  - Its commands get no keyboard:  one that asks a question gets its default answer.
- Agents write one instead of listing three or more steps for you, with commands to type,
  and reply with the one command that starts it.

## spell-parser

The language's fourteen commands:  build a program, run it, test it, see what Spell made of what you wrote,
and check its language packs.
They're `spell-parser`'s, but their work is `spell-app`'s for now, through its `language` hook
([above](#each-folder-brings-its-own-commands));  the language packs' two are the exception, `spell-parser`'s own.

### Writing and building

`spell lint` is the one for CI:  `path:line:col` lines, as `tsc` and ESLint print them, and exit 1 on an error.

| Command | What it does |
| --- | --- |
| `spell compile [projects...]` | compiles each project to JavaScript, `<Project>.spell.js` in its build folder, plus its other targets, its declarations and its words;  a lone `.spell` file prints its JavaScript |
| `spell lint [projects...]` | lists every error as `path:line:col  message`, exit 1 if there are any;  its warnings too (a page's `description-before-example`, each line still written the old way, `old-form`), which alone exit 0;  a project's editor pages (`*.editor.html`) too, against its types |
| `spell upgrade [projects...]` | brings projects written for an older Spell up to date:  rewrites each line still written the old way (`parts` => `slots`, a `// x` note after a line's code moved under it as `-- x`), then writes the Spell it now matches into the project file, `spellVersion`;  the same rewrite as `spell lint --fix` |
| `spell watch [projects...]` | recompiles on every save and shows a live list of errors, until `q` or `Ctrl-C` |
| `spell format [projects...]` | tidies the whitespace of `.spell` files, as VS Code's Format Document does;  never in the frozen test projects |

<details>
<summary>Every option of compile, lint, upgrade, watch and format</summary>

| Option | What it does |
| --- | --- |
| `spell compile --stdout` | prints the compiled output and writes nothing |
| `spell compile --target <name>` | compiles to this target too, e.g. `ts/solid`;  default:  the project file's `"targets"` |
| `spell compile --force` | recompiles the projects it imports too, even those already compiled |
| `spell compile --stale` | only the projects that are out of date, and the same for what they import;  the rest say "up to date" |
| `spell compile --pages` | keeps running, and compiles a site page by page:  its frame first, then each page the first time it's asked for, read from standard input;  the page server's helper, not one you type |
| `spell lint --json` | the errors as a JSON list |
| `spell lint --fix` | puts right what it can:  each line still written the old way, as `spell upgrade` does (`parts` => `slots`;  a note after a line's code, `// x`, moved to the line under it, `-- x`), then the project file's `spellVersion`;  a page's `<text>` just before an example => its `description=`, which plain `spell lint` warns of as `description-before-example`;  and the editor pages (drops gone properties, adds new ones, fixes controls that don't fit) |
| `spell upgrade --dry-run` | lists what it would change, and changes nothing |
| `spell upgrade --json` | what it changed, as a JSON list |
| `spell watch --check-only` | re-checks instead of recompiling:  writes nothing |
| `spell watch --test` | runs each project's tests after each rebuild with no errors |
| `spell watch --name <text>` | with `--test`:  only tests whose names contain it |
| `spell format --check` | writes nothing, lists the files that would change, and exits 1 if any would |

- The targets are `SP.TARGETS`:  `ts/solid`, `ts/lib`, `py`
  ([spell-parser's README-targets.md](https://github.com/spell-app/spell/blob/main/parser/README-targets.md)).
  A target with a type checker is checked once written, TypeScript by `tsc` and Python by `pyright`:
  its errors are listed, but don't fail the compile.
- Warnings, e.g. a property with no type, are listed under the errors and never counted:
  a project with only warnings compiles clean.
- A line that doesn't parse doesn't stop the compile:  it compiles to a `PARSE ERROR` comment, and the compile exits 1.
- `--stale` and `--stdout` together are refused:  one writes only what's out of date, the other writes nothing.
- Out of date means a file it builds is missing, or the TEXT of one of these changed since its build
  (`CLI.staleBecause()`):  its files, its project file, an import's declarations, Spell's compiler.
  - Each build keeps a fingerprint of them beside it, `<Project>.fingerprint.json`:  a file saved unchanged, or a
    merge that touches the compiler without changing it, rebuilds nothing.
  - A build from before the fingerprints counts as out of date once.
- Nothing to run by hand in a fresh checkout:
  the page server runs `spell compile --stale --all @spell/library` as it starts, the libraries alone,
  and the spaces routes compile a project the moment a page asks for a built file of it that's missing.
  - A site with no whole build opens page by page (epic `editor` P46):  its frame first, about 1.5 s for the Spell UI
    site, then each page the first time it's asked for, about 0.1 s, by one `spell compile --pages` the page server
    keeps running;  each kept in `__pages/` beside the site's build, so editing a page compiles only it.
- `watch` rebuilds a watched project when one it imports changes.
  - It watches each project's folder, its `.spell` files, CSS and project file;
    it ignores `*.spell.js` and `*.scopes.js`.
  - Watching a project and one it imports:  the importer rebuilds, from scratch, after the imported one does.
    A project imported but not watched isn't seen changing.
  - On macOS a save arrives as a `rename` event, so `watch` ignores event types and looks at what's on disk.
  - Piped, it prints a timestamped line per rebuild on stderr, instead of its live screen.
  - `--test` with `--check-only` is refused:  the tests run what's compiled.
- `format` never writes into the frozen test projects, `spell-app`'s `spaces/@spell/test/`.
- What each of them writes, and where:  [below](#output-exit-codes-and-what-writes-files).

</details>

### Running and testing

No test runner to configure:  a project's tests are its `to test ...` sections, in English, in its own files.

| Command | What it does |
| --- | --- |
| `spell run [project]` | compiles a project and runs it under node, showing what it prints;  one with a UI opens in your browser, until `Ctrl-C` |
| `spell test [projects...]` | runs each `to test ...` in a project and reports ✓, or ✗ with the checks that failed;  exit 1 on a failure |

```sh
spell test @spell/examples/Solitaire 2>/dev/null
```

<details>
<summary>Output</summary>

```text
✓ test card setup  (15 checks)
✓ test card images  (10 checks)
✓ test piles  (8 checks)
✓ test a new deck  (5 checks)
✓ test the moves  (11 checks)

5 passed
```

</details>

The compile line went to stderr, and so would any warning, each one a fix written in Spell:
`Say what "card-names" holds, e.g. "set card-names to a new list of text"`.

<details>
<summary>Every option of run and test, and what they do under node</summary>

| Option | What it does |
| --- | --- |
| `spell run --browser` | opens it in a browser even if it shows no UI |
| `spell run --no-browser` | never opens one:  skips whatever needs it |
| `spell run --seed <n>`, `spell test --seed <n>` | starts its random numbers from `n` (1 to 2147483646), so every run deals the same |
| `spell run --target ts`, `--target py` | runs it as that target compiles it;  a Python program that draws is served as a web app, on Quart ([README/server.md](server.md)) |
| `spell test --name <text>` | only tests whose names contain it, e.g. `"deck creation"` |
| `spell test --watch` | runs them again whenever a project changes:  `spell watch --test` |
| `spell test --verbose` | shows every check;  without it, `print` inside a test is hidden |

- `spell run` prints to stdout;  a dump of a whole thing (`print the card`) goes to stderr.
- From a project's folder, `spell-app`'s `yarn dev`, `yarn dev:ts` and `yarn dev:py` run it the same three ways.
- `spell test` finds tests by the names they compile to:  `to test card setup` exports `testCardSetup`.
  - A test the project runs itself as it loads counts once, and isn't run again:
    a second run would start from what the first left behind, e.g. a dealt deck.
  - A test that throws fails, with the error;  Spell's own `core.test()` swallows it silently.

Under node:
- Both run in a separate node process, so each run gets a fresh runtime,
  and both compile to a temporary file, never into the project.
- What needs a browser does nothing under node, with a note:  starting a UI (`start the game`), installing styles.
  Other browser-only code, e.g. touching `document` directly, throws.
- Then `run` on a UI project opens it in your browser:
  a page with the app's `<spell-viewer>` element, served from localhost until `Ctrl-C`.
  - It serves the project as compiled for this run (nothing written), its scope pack for the Type Explorer,
    and the compiled projects it imports.
  - The first time in a checkout it builds `<spell-viewer>` (`spell-app`'s `yarn build:element`):  a few seconds.
  - No live reload:  it serves what was compiled at the start.
  - `SPELL_NO_BROWSER=1` prints the address instead of opening a browser:  for tests, CI, a remote shell.

</details>

### Reading a program

When a sentence doesn't do what you meant, these four show what Spell made of it:
the parse, the rules behind a word, the types a project declares.

| Command | What it does |
| --- | --- |
| `spell parse "<text>"` | how Spell reads a line:  its match tree, then the JavaScript it compiles to |
| `spell repl [project]` | `spell parse` a line at a time, where what a line declares is known to the lines after it;  piped, it reads stdin |
| `spell explain <word>` | the rules a word names or starts, with their syntax and an example |
| `spell describe [project] [name] [member]` | what a file or project declares, as the editor's Type Explorer shows it, or everything about one type or member |

```sh
spell explain print
```

<details>
<summary>Output</summary>

```text
print  print {operator:print_kind}? [expressions:{expression} ,]
e.g. print "Yo!"
```

</details>

```sh
spell describe @spell/examples/Solitaire Card color
```

<details>
<summary>Output</summary>

```text
property color of Card
app/spaces/@spell/examples/Solitaire/Card.spell:8

Spell
    its "color" is one of red, black
      red if it is a diamond or it is a heart
      black otherwise
```

</details>

Two more in action, a whole match tree from `spell parse` and FizzBuzz under `spell run`, are on
[the kit's front page](../README.md).

<details>
<summary>Every option of parse, repl, explain and describe</summary>

| Option | What it does |
| --- | --- |
| `spell parse --rule <name>` | parses as that rule only, e.g. `expression`;  default:  as a statement, then as an expression |
| `spell parse --in <project>` | parses in that project's scope, e.g. `@spell/examples/Solitaire` |
| `spell parse --tree` | prints the Spell tree, what it means, not the match tree;  with `--json`, its data |
| `spell parse --html` | with `--tree`:  prints it as a `<ui-tree-diagram>`, for a docs page |
| `spell parse --json` | the result as JSON |
| `spell repl <project>` | parses in that project's scope |
| `spell explain --in <project>` | also what that project declares by that name, as the editor's hover shows it:  a type, property or method |
| `spell explain --json` | what it found, as JSON |
| `spell describe --inherited` | lists the members types inherit, too |
| `spell describe --compiled` | the JavaScript it compiles to, when describing one thing |
| `spell describe --json` | the Type Explorer's own data |

- `parse` reads several lines as a block.
- `repl`:  `↑` and `↓` bring back earlier lines;  `Esc` quits.
- `describe`'s `name` is one thing, e.g. `Card`, or `"test card setup"`;  `member` is one of its members, e.g. `color`.
  - Names ignore case, and a space, a dash and an underscore are all alike:  `stock pile` finds `StockPile`.
  - Members are listed in the order they're declared, as the Type Explorer shows them.
  - It reads the Type Explorer's tree:  a thing by its `path`, where it's declared from its details' `line` and file
    (`declaredAt()`), and its first line worked out by the command itself (`summary()`).

</details>

### Timing the parser

| Command | What it does |
| --- | --- |
| `spell speedtest [module]` | times the parser's rule tests in fresh processes, as a Markdown table;  `--against HEAD` compares with a commit |

<details>
<summary>Every option of speedtest, and how it compares two commits</summary>

| Option | What it does |
| --- | --- |
| `spell speedtest <module>` | only that module's rules, e.g. `if` |
| `spell speedtest --runs <count>` | runs per side, each a fresh node process (default 3);  each is a warm-up, then 20 timed passes |
| `spell speedtest --against <ref>` | times that commit too, e.g. `HEAD`, and adds a Change row |
| `spell speedtest --json` | each side's combined results |
| `spell speedtest --by-module` | each test timed on its own too:  a table by module, then the rules that grew most |
| `spell speedtest --baseline save` | saves this commit and its numbers as the baseline, in the command's `speedBaseline.json` |
| `spell speedtest --budget 5` | times against the saved baseline, by module, and fails when the tests both sides have take over 5% longer |
| `spell speedtest --pipeline` | times the editing pipeline instead:  Solitaire's cold parse, the incremental tests' four edits, a compile, startup, and one run of the compiled program;  with `--json`, `--baseline save` and `--budget 5` too |

- A side's runs combine as the mean of their averages, the lowest min and the highest max.
  With 3 or more runs, one fluke (an average 25% over the median) is dropped.
- `--against` makes a temporary `git worktree` of `spell-parser` at the ref, and links the kit's `node_modules` into it:
  a ref with different dependencies may not run.
  - The ref must have `spell-parser`'s `src/spell/`;  an older one is refused, with a message.
  - The two sides take turns, run by run, so a busy moment hits both alike.
  - The worktree is removed afterwards, even on failure.
- `--by-module` compares only the tests BOTH sides have, so a module that only gained tests isn't called slower.
  - Each test's time is CPU time, at its best run:  a machine busy with other work slows it far less than the clock.
  - The new tests' own time is a column of its own.
- `--budget` is how Spell's compiler speed is guarded:  every phase of the epic that owns the language runs it
  before merging.
  - A run always times the baseline's commit again, beside this one, on the same machine:
    the numbers saved with it are only a record.
- `--pipeline` times what the editor does as you type, each number the median of the runs:
  - CPU time after a warm-up, as the rule tests are, except the program's run, which is a child process:  the clock's
  - its baseline is `spell perf`'s (below), so `--budget` compares with the numbers saved there, not a commit

</details>

### Measuring speed and size

| Command | What it does |
| --- | --- |
| `spell perf run` | measures the editor, a docs page, an epic page and run mode in a headless browser, on a desktop and an emulated phone, then prints the report;  about 5 minutes |
| `spell perf report` | the last run's numbers beside the run before it and the baseline, "WORSE" past 10% |
| `spell perf budget` | every bundle's size, brotli, against its budget and its ceiling;  exits 1 when one grew past its ceiling |
| `spell perf budget --why <ids>` | for those budgets (or `all`):  what's in each file by where it's from, who loads it, and what's built in twice |

<details>
<summary>Every option of perf, and how it measures</summary>

| Option | What it does |
| --- | --- |
| `spell perf run --full` | every measurement, 5 loads each:  load, leaks, huge lists (a 100,000-row table and tree scrolled on the docs page), typing, accessibility, listeners, style sheets, a CPU profile, the editing pipeline, and Solid's warnings in the running editor |
| `spell perf run --page editor,docs` | which pages:  `editor`, `docs`, `epic`, `run` (a project alone on Preview's page, `/preview/`;  the default);  also `site` (a built site on Preview's page), `cloud` (one program on a plain page) and `programs` (several on one page) |
| `spell perf run --profile phone` | which profiles:  `desktop`, `phone`, `phonewide` (default `desktop` and `phone`) |
| `spell perf run --steps load,typing` | which measurements (default `load`) |
| `spell perf run --steps bench` | the list benchmark:  the same 1,000 rows as Spell views (`@spell/test/list-bench`, on Preview's page) and as plain Solid components, each press (make, change every 10th, clear) timed to the frame that shows it;  a Spell list draws only the rows on screen, so each half says how many it drew |
| `spell perf run --steps warnings --page editor` | Solid's dev warnings while it walks this checkout's RUNNING editor (dev mode, `spell server start`) through three projects:  the code, the Inspector, the palette, every menu, the compiled code, typing, Run mode;  writes refused, a step it can't run a failure |
| `spell perf run --runs <count>` | cold loads per page and profile, medians reported (default 1, 5 with `--full`) |
| `spell perf run --wait <minutes>` / `--force` | how long to wait for a quiet machine (default 10) / don't wait |
| `spell perf run --baseline save` | this run is the baseline too, `perfBaseline.json` beside the command's code |
| `spell perf run --https` | the editor build served over HTTPS and HTTP/2, with a throwaway certificate only the measuring browser trusts;  each load says how many files came by each protocol, and how long they waited to be sent |
| `spell perf budget --tighten` | lowers each ceiling to the bundle's size now plus 2%:  after a change that shrank one |

- The phone is Playwright's Pixel 7, its CPU slowed 4x and a 5G-like network (20ms, 50 Mbps down, 20 up);
  `phonewide` is the same at 1280 x 800, where the editor shows its code pane.
- The editor is a production build made into a temporary folder and served, its server paths passed on to the running
  page server:  start it first (`spell server start`).  Nothing in the checkout changes:  its writes are refused.
- A run waits for the machine's test turn (`epic turns run test`), then for a quiet machine (a 1-minute load under half
  the CPUs).  Still busy, it runs anyway, and says so:  times are noisy then, bytes and counts aren't.
- Each run is a dated file in `.perf-results/` at the kit's root, git-ignored.
- The budgets are `app/perf-budgets.json5`, brotli KB:  each with what it should weigh and a CEILING, its size the day
  it was set plus 2%.  CI runs `spell perf budget`, so a bundle can only get smaller;  two of them are numbers a run
  measures in a browser, and are checked only after one.

</details>

### Checking the language packs

Spell reads programs in more than one language:
each language pack registers every rule again, with its own words.
- When a rule is added in English, these two say which packs still need it, and write the stubs to translate.
- Their work is `spell-parser`'s own, not the hook's:  they read only its rule files.

| Command | What it does |
| --- | --- |
| `spell translate check [lang]` | lists, per rule file, what a pack lacks against English, and exits 1 if anything;  default:  every pack but English |
| `spell translate fix [lang]` | writes a stub for each missing registration into its `<module>.<lang>.ts`, English copied and marked `// TODO: translate`, then lists them to review |

<details>
<summary>What they check, and what fix writes</summary>

| Option | What it does |
| --- | --- |
| `spell translate check --json` | the report as JSON |
| `spell translate fix --ai` | asks `claude -p` to translate each stub, marked `// AI draft:  review` instead;  one it can't keeps the stub |

- `check` reads each rules module's files as text, English's (`<module>.en.ts`) and the pack's, and lists:
  - `missing`:  a rule English registers that the pack doesn't
  - `no tests`, `no syntax`:  a registration without them, where English's has them
  - `out of order`:  a registration in another place than English's, so a tie between two rules may go the other way
  - `unregistered`:  a rule class a rules folder exports that no `.en.ts` registers
    (a base class, or a rule built while parsing, doesn't count)
  - the pack's words:  every word table English has, and a word for every built-in type
- A difference on purpose is a comment in the pack's file, with the reason:
  - above the registration:  `// packs: ok -- si no is else AND if no, so else comes first`
  - for one left out:  `// packs: none AThingsProperty -- no "a card's color" in Spanish`
- `fix` puts each stub after the registration English has before it, and adds the imports it needs.
  A module with no file yet gets one, which the language's `parser.ts` must then import.
- `--ai` asks Claude for one stub at a time, and sends it:
  - the rule's class docstring, and its English registration
  - the module's translations so far
  - the pack's glossary, e.g. Spanish's
    [GLOSSARY.md](https://github.com/spell-app/spell/blob/main/parser/src/spell/languages/es/GLOSSARY.md)
- `fix` writes only what's missing:  translate each stub, then run `check` and the module's rule tests.

</details>


### Translating a project

`spell translate` writes a project in another language, in three passes:
1. Names:  every name its people chose (types, properties, values, methods, texts, comments).
   - First from the language's shared glossary:  a name another project chose costs no call, and reads the same.
   - The rest by Claude:  the types alone in one small call, then the other names in a few calls at once,
     each shown the types and the glossary, so one thing has one word everywhere.
   - Each noun comes with its gender, and each name is checked readable by the other language's grammar first.
2. Lines:  each line read in its own language, then written again with the same rule's words in the other.
3. Fix-ups:  the translation is linted, its tests run, and each line compiled beside its English:
   each line that fails, compiles to a different program, couldn't be written, or may read in the wrong order
   goes back to Claude, in context, a few rounds at most.

- It asks Claude through the Claude API when `ANTHROPIC_API_KEY` is set, and through `claude -p` otherwise.
  - The API is faster:  a `claude -p` call spends about 2 s starting, so without a key it says so, once, at the start.
  - On Solitaire through `claude -p`, from the shared glossary alone:  31-41 s in all, the names 22-31 s,
    the fix-ups 9-10 s, in 7 or 8 calls;  with `--cold`, nothing pre-calculated, about 52 s.
  - Either way each answer can only be JSON of the shape asked for, and the language's glossary rides in the
    system prompt, which the API caches across the calls.
  - `--effort fast|balanced|best` says how much each pass spends on its answers, `balanced` unless asked;
    the runner picks a model and how hard it thinks for each pass at each one.
    - On Solitaire and todos, more thought made no better names, only slower ones, so today `fast` and `balanced`
      ask the same, and `best` thinks harder only over the fix-ups.

- The names land in a dictionary beside the project, `<Project>.<lang>.names.json5`, for a person to review;
  with `--out`, in that folder instead, with everything else the run writes (below).
- The shared glossary is the language's own, `languages/<lang>/glossary.json5` in spell-parser:
  card games' words and common ones, each with its gender and where it came from.
- Its work is spell-app's (it finds the project the app's way), then `spell-parser`'s `translateProject.ts`.

| Command | What it does |
| --- | --- |
| `spell translate [project] --to es` | writes the project beside it, named as its dictionary names it (`Solitaire` => `Solitario`), one line for each of its lines;  exits 1 if any line still needs a person, fails lint, a test, or the shape check |
| `spell translate [project] --to es --review` | the same, but between the names and the lines it shows the names it drafted on a page, takes each answer as it's given until Send, and writes the lines with them;  the page shows each pass, and picks the effort (below, "Reviewing the names") |
| `spell translate [project] --to es --learn` | translates nothing:  adds the project's reviewed names to the shared glossary, for every project after it |
| `spell translate speedtest [projects...] --to es` | times translating them, run after run, each on a scratch copy it deletes after:  a table of min, median and max (below, "Timing it") |

<details>
<summary>Its options, and what it leaves for a person</summary>

| Option | What it does |
| --- | --- |
| `--update` | re-translates only the lines changed since the last run (a hash per line, in `<Project>.<lang>.translated.json5`);  every other line stays as it is, a hand edit too |
| `--no-ai` | never asks Claude:  each name the dictionary lacks stays `TODO` in it, and no line is fixed up |
| `--effort <tier>` | how much every pass spends on its answers:  `fast`, `balanced` (the default) or `best` |
| `--names-effort <tier>`, `--fix-ups-effort <tier>` | one pass's, over `--effort` |
| `--seed <project>` | fills the dictionary first from a translation a person made, e.g. `@spell/examples/Solitario` |
| `--out <folder>` | writes it there instead, its dictionary and record too:  nothing is written beside the project.  A dictionary already beside it is read, never written;  `--update` passes the same `--out` to find its record |
| `--review-timeout <time>` | how long `--review` takes answers before going on without Send:  minutes (`30`, the default), or `90s`, `10m`, `1h` |
| `--cold` | for timing:  starts from nothing worked out before (below, "Timing it");  needs `--out` |

- It says how long each pass took, and each call to Claude:
  the types in one, the other names in up to 6 at the same time, one more for any name it couldn't read
  (or that two calls gave the same word), one per round of fix-ups.
- A fix-up answer that isn't JSON anyway (cut off, say) is asked again in two halves, so the round isn't lost.
- Through the API, a 429 (too many requests) or an overloaded API is asked again a few times, a few seconds apart;
  any other failure says what it was (`Claude API (claude-opus-5-5):  401 authentication_error:  ...`).
- And the shape check:  how many statements compile to the same program as the English, names and texts aside.
  A line that reads and lints but means something else (`si no está boca arriba` for `if it is face up`)
  is named, with where the two programs differ.
- And each name the project chose otherwise than the glossary, so drift between projects shows.
- A line it can't write keeps its English, marked `// TODO: translate (why)`:
  a name still missing, or a rule it can't write in that language yet.
  The fix-up pass writes it, unless `--no-ai`.
- A text glued from pieces (`its color + " joker"`) may need its words in another order (`"comodín " + su color`):
  each such line goes to the fix-up pass even when it lints.
- Each fix-up is kept in the record, so `--update` writes the same line again without asking;
  a line kept as it was (a hand edit) is never sent.
- `<ui-*>` tags, their attributes and values become Spell UI's in that language (`<es-texto color="rojo">`),
  and a style sheet's selectors with them;  the app's own views follow its templates' new names.
- A project it imports keeps its own words (`increment el contador`):
  the other language's grammar reads them as the import declares them.

</details>

#### Reviewing the names

Batch by default, so CI never waits:  with `--review`, a person sees every name before a line is written with it.
- After the names pass, a page opens in the side bar's Review tab (else a browser):
  a row per name Claude drafted, never the glossary's or the dictionary's.
  - Each row:  the English, the gender, the kind (type, name, phrase, text, comment), where it came from,
    and the first line that uses it;  the other lines fold under it.
  - Accept the proposal, type over it, or pick one of the 2 or 3 alternatives Claude gave in the same calls
    (types, names and phrases;  a text or a comment has none).
  - Tick "for every project" and the name goes into the shared glossary too, as `reviewed`.
- Each answer reaches the command as you give it, no Send needed:  it goes in the dictionary at once,
  and the row shows "taken".
  - Change it again and the new one replaces it;  clear the box and Claude's proposal is back.
- A typed or picked answer is checked as it arrives, as a drafted name is.
  One Spell can't read (`carta` for `label`, when `card` is `carta`) turns its row into a note saying why, right away:
  type another.  Still unreadable at the end, the proposal stays and the report says so.
- Then Send:  the lines are written with the answers, and each goes in the dictionary marked `reviewed`,
  so `--update` never asks again, and `--learn` ranks it above a seed's.
- A type's gender:  its proposal's, the alternative's, or say it after the name, `naipe (m)`.
- No Send in time (`--review-timeout`, 30 minutes):  the answers given by then are used, the rest kept as drafted,
  and the report says `no Send in time`.
- The page's status card shows each pass as it runs:  names (how many drafted, its calls), lines, fix-ups
  (lines wanted and fixed, its rounds), each with its time and effort.
- Its effort picker (fast, balanced, best) starts at `--effort`, and takes at the next pass:
  pick it while answering and the fix-ups run at it.
  - `--names-effort` or `--fix-ups-effort` still wins for its pass, and the page says so.
- The run ends "finished", "its wait ran out" (no Send in time), or "stopped" (the command failed, or Ctrl-C).
- With `--no-ai`, its rows are the names still missing, to type.
- `--cold` refuses it:  a timing that waits for a person times nothing.
- The page is a command run of the kit's page server, at `/runs/<id>/`.

#### Timing it

A translation usually starts from lists earlier runs worked out, so a second run is quicker than the first
without saying why.
- Those lists:
  - the language's shared glossary
  - the project's own dictionary, `<Project>.<lang>.names.json5`
  - with `--update`, the record of each fix-up, `<Project>.<lang>.translated.json5`
  - with `--seed`, a person's translation
- `--cold` uses none of them, whatever is on disk:  every name is asked for, every fix-up made again.
  - It writes only into `--out`, its dictionary and record too:  never the project's folder, never the glossary.
  - So it needs `--out`, and refuses `--update`, `--seed` and `--learn`.
- Every report says which it started from, e.g. `pre-calculated:  none (--cold)`,
  or `pre-calculated:  the Spanish glossary (109 names), the project's dictionary (88 names)`.

`spell translate speedtest` does the timing for you.
- Each run copies the project to a scratch folder of its own (without its dictionary and record), translates it,
  and deletes the folder, even when the run fails.
- With no projects, it times Solitaire and todos-form-based, the two the numbers above were measured on.
- Then a table for each project, mode and tier:  the min, median and max over its runs, of
  - each pass's time, and the calls to Claude
  - the problems left, lint's, and lines still `TODO`
  - the tests passed, and statements with the same shape as their English
  - how many of the names Claude drafted are the same as a person's translation, where there is one
    (Solitaire's is Solitario)

<details>
<summary>Its options</summary>

| Option | What it does |
| --- | --- |
| `--to <lang>` | the language, e.g. `es` |
| `--runs <count>` | runs of each project, mode and tier (default 1) |
| `--effort <tiers>` | the tiers to compare, e.g. `fast,balanced` (default `balanced`) |
| `--mode <modes>` | what each run starts from (default `cold,glossary`):  `cold` (`--cold`), `glossary` (the shared glossary only, as a project translated for the first time), `update` (translated, one English comment changed, then `--update`:  only that run timed) |
| `--reference <project>` | a person's translation of the one project timed, to compare names with |
| `--json <file>` | every run's numbers and the table, for comparing over time |

- A run that fails says why, and the rest still run;  it exits 1 if any failed.
- Its work is spell-app's (it finds the projects, and translates each copy as `spell translate` does),
  then `spell-parser`'s `translateTimes.ts`.

</details>

### Exporting to a React app

`spell react export` writes a page, or every page of a project, into a React 18 or 19 app,
as its own developers write it:
plain function components, its data through the app's RTK Query hooks, in the files and folders the app uses.
- What belongs to the app (its folders, components, endpoints, routes, code style, checks) is in its output profile,
  a `.ts` file kept in the app's folder:  `export default defineOutputProfile({ ... })`.
- It never guesses:  anything it can't write yet stops it before it writes a file, naming each line.
- A Spell UI element the app has no component for gets a typed wrapper (`<UiComment>`):
  React 18's form sets properties and hears `ui-*` events through a ref, React 19's is thin.
  Which:  the app's `package.json`, unless the profile's `spellUi.react` says.
- An app that ships no Spell UI says so in its profile, `spellUi: false`:  no wrapper is written or imported,
  and a Spell UI tag the profile's `ui` names no component for stops the export, naming the tag and its page or view.
  - A tag the app has nothing for YET is named in the profile's `leftOut`, with why (`{ popup: "comes later" }`):
    it's left out of what's drawn, with everything inside it, and every export says so, naming its page or view.
    What only it used isn't written:  a view's state, the actions setting it, a link's click (drawn as its words).
  - The app's own parts, named in the profile:  its types (`data.types`, imported, never written), its table
    (`ui.table`), a page's frame and title (`layout.page`, `layout.pageHeader`), its date helper (`helpers`).
  - A place whose lists come wrapped says the key (`listsIn: "results"`);  a path whose lists come another way says
    its own, `{ at: "/search/items", listsIn: "data" }`, or `listsIn: false` for a bare list.
  - A list its server answers ONE thing of (`the status lives at "/status"`, `loads are asked for by their team`) is
    read as a list of one, with what it was asked put in it, as Spell reads it;  a thing read by an id its address
    holds (`/agents/{id}/workload`) has the id put there.
- A widget the app writes as several of its components (tabs, a dialog, a popover, a select) says what each holds,
  in its `ui` entry (`holds`):  its parts, each holding the Spell tag's children, one of its attributes
  (`"attribute label"`), a child by its tag (`"child description"`), a slot (`"slot actions"`), or the element just
  before the tag (`"before"`, a popover's button);  a part written for each child (`each: "tab"`) follows a `<for>`
  or `<if>` round them as a `.map()` or a condition.
  - `with`:  props written as they are (`["asChild"]`);  `events`:  a Spell UI event's handler prop, run only when
    it says (`{ "ui-closed": { prop: "onOpenChange", parameter: "open", when: "!open" } }`);  `bind`:  a control's
    value and change, in a form, named outside one (`<tabs name="tab">`, the page's own state), or said outright.
  - A key may name one attribute and its value, `"popup[open-on=click]"`:  it draws the tags that say so, and the
    plain key the rest;  `leftOut` takes the same keys.  The attribute it names isn't written again
    (`"segment[class=Flush]"` writes no `className="Flush"`);  `"row[header=]"` names one with no value.
  - An HTML element in place of a component, its name in small letters and no `from` (`{ component: "code" }`):
    written as it is, never imported.
  - A table written out row by row (`<row>`s), not a read shown as one:  the table entry's `rows` (shadcn's
    `Table`), its rows and cells as `ui` says (`row`, `row[header=]`, a part for each `cell`);  without it, such a
    table stops the export.  A whole number for one of React's number props is written as one (`colSpan={2}`).
  - An `<icon>`, with `layout.icon`:  the app's icon component itself (`icons`), its `size` and `color` words its
    classes (`<Inbox className="size-3 text-muted-foreground" aria-hidden />`), its `aria-label` kept;  an icon a
    part holds (`"attribute icon"`) at the size of one saying none (`medium`).  One named by a value of the page's
    or view's own (`name={its icon}`) is looked up in a table of the profile's icons the export writes
    (`lib/icons.ts`, `const Icon = ICONS[icon]`);  one named by an item's value, in a loop, stops the export.
    A lucide icon named as one of the export's types (`Download`) is imported by its other name, `DownloadIcon`.
  - A part may take the widget's value (`bind` on the part:  a search box's input, in a frame holding its icon),
    copy the widget's words through the app's helper (`copies: { use: "copyToClipboard", from: ... }`:
    `<code copy>`'s button), or hold one of the profile's icons whatever the design says (`"icon copy"`).
  - `childProps`:  children handed to props by their tag (`{ text: "description", button: "action" }`), looking
    through one stack.
  - A dialog with no heading, and a popover opened from something that isn't a button, are written as the design
    says, with a note:  a screen reader has nothing to call the one, a keyboard can't open the other.
- A table's `<failed>` that draws more than one line of words is drawn in place of the table;  `the error` it's
  handed is the read's error in words, `errorMessage(ticketsError)`, a function written below the page.
- A design's own style (`style="min-width: 0"`) is the app's class where the profile names one (`layout.styles`,
  `{ "min-width: 0": "min-w-0" }`), on a stack, a text, a header, a link or a container;  any other is left out, and
  said.
- `the first 20 tickets` never cuts the list in the browser:  every thing the server sends is shown.  Where the
  place's line says how many it gives at a time (`its next page is asked for with "limit" and "offset"`), the read
  asks for that many (`useGetTicketsQuery({ limit: 20 })`);  else a note says it can't.
- The app's naming habits:  `names.pages` (a page's own name), and for a table `table.columnsType` (its columns a
  typed memo, `ticketColumns`) and `table.ids: "snake"` (`opened_at`).
- A table whose cells are drawn in a loop over the columns the person picked (`<for column in picked><cell ...>`),
  where the app's table picks its columns itself (`table.picks`):  the table gets every column the design's pick is
  made from (`use`, its function's words:  `"the shown columns of ... in ..."`), each `{ id, header, cell }` by the
  column's fields (`column`), the name the picks are kept by in the table's prop for it (`keptIn`), and those not
  unticked (`column.hidden`) shown from the start (`table.shown`).  Its events the app's table handles itself
  (`keeps`, `ui-column-resized`) are left out, and said;  a loop it can't follow to the pick stops the export.
  `<for picked in its drawn>`, `its drawn` a list of one made here (`[its shown]`), draws once.
- A place's address may be another site's whole one (`at: "https://..."`):  a list read only, by the browser itself
  with none of the app's headers (`fetchBaseQuery()`), so the site must let the app's address read it (CORS).
- The app's router (`routing`, React Router's):  a link to one of its pages is its link component (`routing.link`),
  its address from the routes object (`ROUTES.work.ticketScreen`) or as text (`addresses: "literal"`), or the app's
  own function for it (`routing.paths`);  `go to` is `navigate(...)`;  a page's values in its address come from
  `useParams` and `useSearchParams`, a query value set in place or as a step Back undoes (`query: "push"`).
  Without it, `go to` and `the address of` stop the export.
- One of the site's dialogs (`it has an Uptime dialog`, `show the Uptime dialog`):  the page or view showing it holds
  whether it's open (`const [uptimeDialogOpen, setUptimeDialogOpen] = useState(false)`) and draws the profile's dialog
  (`ui.modal`, its parts as it `holds` them) after its own drawing, the dialog's view inside;  `close the Uptime
  dialog` there sets it back.  Its heading as Spell's site shows it:  none for a dialog drawing a view, which heads it
  itself (and a note, as for any dialog with none), the dialog's words for one of no view.  Closed from anywhere else,
  or shown for a thing, it stops the export.
- A drawing whose first steps return (`if its time is nothing` / `return`) returns early, before its JSX:
  `if (time === undefined) return null`.
- A page handed to a view (`its "screen" is a ticket browser page`, `screen={it}`) is one prop, never a copy in the
  view's state:  `the screen's section` is `screen.section`, setting it `screen.setSection(...)`, and a form on it
  (`<form value={its screen}>`) binds its controls the same way (`value={screen.section}
  onValueChange={screen.setSection}`).  The page handing itself along (`'it', the page itself, as a value`) still
  stops the export.
- One page exported alone writes only what that page draws, and only that can stop it.
  What it reads of a project it imports compiled (a place, its things) is read from that project's files.

| Command | What it does |
| --- | --- |
| `spell react export <page> --output-profile <file>` | writes one page (`@spell/examples/PublicServers/JSONPlaceholder.spell`) and what it needs:  its components, types, endpoints, and a test |
| `spell react export <project> --output-profile <file>` | every page of the project |

<details>
<summary>Its options, and what it does each time</summary>

| Option | What it does |
| --- | --- |
| `--output-profile <file>` | the app's output profile (required) |
| `--app <checkout>` | the folder the profile's `app.src` is under (default the current folder) |
| `--out <folder>` | the export folder:  each file's last export, and the shell patch (default `~/.spell/react-exports/<app>-<hash>`, one per checkout, outside it) |
| `--feature <name>` | the feature folder (default the project's name in kebab case, `public-servers`) |
| `--no-checks` | skips the app's checks |

1. Each file is formatted with the profile's quotes, semicolons, width and trailing commas.
2. Each is written into the app, merged with the app's copy the way git merges two branches:
   - the export folder keeps what it wrote last time, as the merge's base
   - a hand edit survives the next export;  a clash is left as git's conflict markers, and the export exits 1
   - a clash stays one:  every export says it again, touching nothing, until the markers are taken out of the
     app's file;  then that file is settled, and the next export merges into it
   - a file the app deleted stays deleted
3. The app's shell files (its routes, router, side menu and breadcrumbs) are NEVER written:
   the edits a new page needs are printed as a patch, `shell.patch` in the export folder, for a person to apply
   (`git apply`).
   Each edit copies the app's own last line of its kind.
   A new page goes in the side menu's section the profile names (`shell.section`, its title and icon), which is
   also its key in the routes object and the start of its address;  else its feature's.
   A page whose address takes values (`/tickets/:picked`) keeps its fixed start in the routes object, and its router
   line adds the rest (`` `${ROUTES.work.ticket}/:picked` ``).
4. The app's checks run in its checkout, each the command its profile names (`checks`:  `typecheck`, `lint`,
   `test`, `build`);  `{files}` is the files just written (for `test`, the page tests).
   A failing check makes it exit 1.

- Spell UI's tags are checked against the element list of the app's pinned `spell-ui`, else Spell's own, with a note.
- Spell UI's setup is printed, never written:  Vite's `dedupe` and chunk for it, and `<UiRoot appContext>` in the
  app's shell;  the token bridge (`spell-ui.css`, `spellUiTheme.ts`) is written beside the wrappers.
- The app's own endpoints, in the files its profile's `data.reuse` names, are used for a read or write with the same
  method and path.
- Its work is spell-app's (it finds and compiles the project), then `spell-parser`'s `reactExport.ts`.

</details>

### Looking at a data source

`spell place ingest` looks at a data source for real, and writes down what it found:
what it holds, how it pages, what it can do, and the Spell to reach it.
`spell place update` looks again later.

```sh
spell place ingest https://swapi.py4e.com/api --into StarWars.api.spell
spell place update StarWars.api.spell
```

- It reads a few pages of each collection, politely, naming itself, and stops at a size.
  - It keeps to the server's pace:  a rate limit its headers name (GitHub's), or one its docs page names (the Met's
    80 requests a second).
  - It never sends a write, unless `--try-writes`:  everything goes through one reader that refuses to.
- An agent reads samples and any docs, through the Claude API with `ANTHROPIC_API_KEY` set, else `claude -p`.
- It checks the Spell compiles, and that a read through it really returns rows, before it writes a thing.
- One server to a file:  the Spell goes in `StarWars.api.spell`, with your program in another,
  so `spell place update` rewrites what the server holds, and never touches what you drew.
  - Added to, never overwritten;  the same place never twice;  a second server stops, asking for a file of its own.
- The description goes beside it, `StarWars.api.json5`:
  its collections, fields and types, ids, links, paging and limits, what Spell can't say about it,
  the version where the source names one, and always the date and a fingerprint of the shape, as many name none.
  - What every collection has the same (its id's field, how it pages, where its rows are) is written once,
    in `allCollections`;  a collection's own setting wins.
  - Lists that keep their rows under different fields of their answers each get their own line in their type's block,
    `its rows are in "incidents"`, unless the field is one a read finds by itself (`results`, `data`, `items`,
    `records`, `rows`).
  - The project's file names it, in `development.apis`.

`spell place ingest <address>`:

| Flag | What it does |
| --- | --- |
| `--kind <kind>` | `web server`, `graphql server`, `sheet` (a CSV file, or an Excel `.xlsx`, one collection per sheet), `google sheet`.  With none, it reads the address, then asks the address itself, then asks you;  with no one to ask, it stops, naming those it tried |
| `--into <file>` | the `.spell` file, one server to a file:  `StarWars.api.spell`.  With none, it asks;  with no one to ask, it stops |
| `--name <words>` | what the program calls the place |
| `--key-secret <NAME>` | the NAME of the key it needs, read from the environment, never written down;  the Spell says `it is authenticated with the secret "NAME"` |
| `--key-header <name>` | the header its key goes in, as it is:  `X-Api-Key`.  With none, `Authorization: Bearer`.  The Spell says `its secret goes in its "X-Api-Key" header` |
| `--key-in-address <name>` | the question its key goes in the address as:  `api_key`, hidden from every message.  The Spell says `its secret goes in the address as "api_key"` |
| `--docs <address>` | where its docs are, over those it finds by itself |
| `--collections <paths>` | its collections' paths, comma-separated, for a source that doesn't list them.  `name=path` names one;  a name in braces is found by name, with no list (`"wiki pages=/page/summary/{name}"`);  one asked with a search is searched (`"books=/search.json?q=dune"`) |
| `--samples <names>` | names to read a collection found by name by:  `Tatooine,Hoth`;  `name=sample` for one collection's own (`authors=OL79034A`) |
| `--pictures <fields>` | fields holding a picture's id on another server, each `field=address` with braces where the id goes:  `"cover_i=https://covers.openlibrary.org/b/id/{id}-M.jpg"`;  it checks one real picture first |
| `--try-writes [lists]` | tries one add, change and delete, on its first list or on each list named (`posts,comments`), and says what each answered and whether the server keeps them;  each write's state goes in its description:  only for a server that keeps nothing (JSONPlaceholder) or one you don't mind writing to |
| `--no-ai` | asks no agent:  only what can be worked out from what comes back |

`spell place update <file>` looks again at the place described beside the file:
it says what changed, updates both, keeps every line you wrote or changed,
says what it couldn't change for you, and exits 1 if there's any.
`--no-ai` works the same as the ingest's.

- Your words about the place, its types and its fields are `--` lines in its Spell file:
  the place's own under its line, a type's or a field's on the first line inside it.
  Each look keeps them with their line;  a line that's gone takes its words with it, and says so.
- What it finds new, or can no longer find, gets a dated line:
  `-- NEW as of 2026-11-18`, `-- APPARENTLY DELETED as of 2026-11-18`.
- `--dry-run` looks again and writes nothing.
  It lists every line it would remove, rename, retype and add, so you can read the list before any screen breaks.
- A list the server's OpenAPI description doesn't name, but `spell place verify` read, stays.
  Its description marks it `notInItsDescription`, with when and on which deployment it was read.
  A list verify never read goes, as the description says.
- A list you mark left out in its description (`"leftOut": "why"`) loses the lines the tool wrote for it at the next
  update or verify.
  A line you wrote in its type stays, and so does the type.

`spell place check <file...>` checks that each place's Spell file matches its description,
as its reference page shows it:
it exits 1 on a list the Spell has no type for, or on words about something the source no longer has.

`spell place nerd <file>` draws the place's NERD, the shape of its data, from the description beside the file:
a box per collection showing only its links, solid for what it holds, dashed for what it refers to.

```sh
spell place nerd StarWars.api.spell --output star-wars.svg
```

- `--output` ending in `.svg` draws it, the same picture the site editor's Data tab shows and saves;
  ending in `.json` writes the NERD's spec, which `<ui-diagram>` opens as it is.
- No `--output`:  the spec, printed.
- `--columns <n>`:  its most columns, 3 by default.

`spell place sign-in <place> [address]` signs you in to a site behind its own sign-in, such as a company's:
Spell opens a browser window of its own, you sign in as usual, then press Enter or close the window.

```sh
spell place sign-in work https://example.com
spell place ingest https://example.com/api --signed-in work --into Work.api.spell
spell place read-page https://example.com/racks --signed-in work --select "table" --as racks --into Work.api.spell
```

- The session is kept in `~/.spell/place-sessions`, under the place's name, readable only by you and in no repo.
  Its values are taken out of everything Spell writes.
- `spell place ingest --signed-in <place>` reads as you, and `spell place update` keeps doing so.
  Cookies go only to their own host.
  When the session has run out, it says so, with the command to sign in again.
- `spell place read-page` copies rows off one page for what the API doesn't serve:
  `--select` names a table, or each row.
  `--into` keeps them beside the place, in `<Name>.<collection>.samples.json`, and without it they're printed.
- A program made this way reaches the place with no session of its own:  only the look at it was signed in.

`spell site screenshots <site>` takes pictures of a site's old pages while you walk it, in a window Spell opens:

```sh
spell site screenshots owen@spell/my-site --size 1440x900 --signed-in work
```

- A small bar on top of each page takes the picture's name and the site's page it's of, picked or new.
- Save writes `snapshots/<name>.jpg` into the site's project, sets that page's `thumbnail`,
  and records the address it was taken at as its `live` link, what its card's new-tab icon opens.
- A new page is added at the address the browser is on.

`spell site write <site>` writes a site out as plain files any web host serves, each page drawn already:

```sh
spell site write @spell/examples/StarWarsSite --out dist-sites/galaxy --origin https://galaxy.example.com --serve
```

- Each page paints before any script:  the site is run in a headless page, address by address, and each page written
  down as it showed, its shadow roots and all.  Then `<spell-viewer>` starts over it, and the site runs as usual.
- Which pages:  each one with no address part it can't do without (`/settings` for `/settings/:tab?`),
  and every address those pages link to (`/films/1`, linked from `/films`);  up to `--limit`, 500 by default.
- An address it didn't write (`/films/99`) gets the site's `404.html`, its not found page, whose viewer then shows
  the page the address names.
- Each page's head says its title and, for a shared link, its words and a picture of the page (`--no-pictures`
  leaves the picture out);  `sitemap.xml` lists every page, whole when `--origin` says where the site will be.
  - The site or the page says them in Spell:  `its page title is "Galaxy Guide"`, `its page summary is ...`,
    `its page picture is ...`;  with no picture of its own, the page's is taken.
- `--serve` shows it after, as a host would.  Putting it on a host is up to you.
- `--no-build` takes `<spell-viewer>`'s last build as it is, rather than building it first.

The page server streams a site too:  `/sites/<project>/<address>` (`/sites/@spell/examples/StarWarsSite/films`)
sends the page as soon as its program has drawn, then what its places answered, then the script that runs it.

## spell-ui

Spell UI's four:  find an icon, render pages as plain HTML, build component packs and the design system.
`spell ssr` is the odd one:  server rendering, done ahead of time and written to files,
for search engines and readers with no JavaScript.

| Command | What it does |
| --- | --- |
| `spell icon [query...]` | finds Spell UI's icons by name, alias or keyword;  `--open` shows them as pictures in a browser |
| `spell ssr <pages...>` | renders `ui-*` pages as plain HTML:  `page.static.html` beside each page, plus one `ui.static.css` per folder |
| `spell pack <verb>` | component packs, a repo's custom elements that `<ui-root>` loads on demand:  `create`, `add`, `build`, `check` |
| `spell design <verb>` | Spell's design system on claude.ai:  `build` its files, `pull` a board, and track what's `changed` and `pushed` |

```sh
spell icon bell
```

<details>
<summary>Output</summary>

```text
bell                fa7-free
bell                fomantic  also alarm
bell                lucide
bell check          lucide
bell concierge      fa7-free  also concierge bell
...
```

</details>

<details>
<summary>Every option of icon and ssr, and how the static render works</summary>

| Option | What it does |
| --- | --- |
| `spell icon` (no query) | every icon:  each hit's name, its pack and its other names |
| `spell icon --pack <id>` | only that pack:  `fa7-free`, `fa7-brands` (Font Awesome's logos), `fomantic` or `lucide` |
| `spell icon --json` | the icons found, as JSON |
| `spell icon --open` | shows them as pictures in your browser, until `Ctrl-C`;  click one to copy its name |
| `spell ssr <folder>` | every `.html` page in it, at any depth, but `*.static.html`, `node_modules` and dot folders |
| `spell ssr -o <file>`, `-o <folder>` | one page there, or several into that folder;  `--output` is the long form |
| `spell ssr --css <file>` | one stylesheet, for every page, there |
| `spell ssr --inline-css` | each page gets its own stylesheet, holding only its families, in a `<style>`;  no file;  never with `--css` |
| `spell ssr --no-minify` | leaves the stylesheet readable |

- `ssr` never overwrites a page:  an `-o` naming the input is refused.
  Its own outputs are overwritten without asking.

How the static render works:
- Each `ui-*` element goes to light DOM, no shadow DOM, through Spell UI's static server render
  ([src/static/](https://github.com/spell-app/spell/tree/main/ui/src/static)), in a child process ([renderStatic.ts](https://github.com/spell-app/spell/blob/main/ui/src/cli/runner/renderStatic.ts))
  on an SSR-only Vite server ([StaticRenderer.ts](https://github.com/spell-app/spell/blob/main/ui/src/tools/StaticRenderer.ts)).
  - A child, because Spell UI's Solid JSX must compile for the server, which `tsx` can't.
  - Each run starts Vite and compiles every family:  one page took 2.1 seconds here, and several pages share one run.
- Only the families in Spell UI's static catalog render:
  any other tag, e.g. `ui-code` or `ui-markdown`, stays as it is, and is listed on stderr.
- The scripts that would load the elements go, since on a static page they'd show the content twice:
  a script or `<link rel="modulepreload">` naming `spell-ui`, Spell UI's `src/` or `dist/`, a family folder,
  or the docs' `spell-ui.js` bundle.
  Other scripts stay, import maps too.
- Its stylesheet is linked first in the head:
  its `@layer ui-slotted, page, ui;` sets the layer order before a page's own sheet names a `ui.*` layer.
- The page's own CSS is rewritten for the flattened output, `::part()` and `:state()` rules too:
  `ui-card` becomes `[data-ui="card"]`.
  - Its `<style>`s, and each local linked sheet the rewrite changes, are inlined in place
    as `<style data-static-from="...">`, with relative `url()`s rebased.
  - Remote sheets, `@import`s and sheets that don't parse stay as they are:
    their rules for `ui-*` elements and their parts don't apply to the static page.
- One `ui.static.css` per output folder, linked from every page there, so the browser fetches it once.
  It holds the families its pages use AND whatever it held before:
  its first line, `/*! spell-static {...} */`, records what it covers, and each run builds the union.
  So re-rendering one page never drops another's styles;  to start a folder's sheet afresh, delete it.
- Lightning CSS minifies it, sheet by sheet, lowering nothing:  `@scope`, `@layer`, `:where()` and `light-dark()`
  stay as they are.
  A family sheet it can't parse (`ui-popup`'s `@container anchored()`) only loses its comments and blank lines,
  with a warning.
- The cost is the sheet's size:  Spell UI's own test page, nine tags, got a 260 kB `ui.static.css`,
  minified from 309 kB.

</details>

<details>
<summary>The verbs of pack and design</summary>

| Verb | What it does |
| --- | --- |
| `spell pack create <name>` | makes `spell-<name>/`, a pack that is a repo of its own:  `cards` makes `spell-cards` |
| `spell pack create <name> --prefix <prefix>` | every tag's prefix, e.g. `card-`;  default:  the pack's own, else `<name>-` |
| `spell pack add <pack> <tag>` | adds one element:  `src/components/<tag>/`, its test, and its line in `components/index.ts`;  the tag starts with the pack's prefix |
| `spell pack build <pack>` | writes the pack's `src/components/__pack/`:  the catalog from its vocabularies, the entry, and one classic script, `<pack>.pack.js` |
| `spell pack check [<pack>]` | exit 1 when a pack's `src/components/__pack/` is stale;  no pack:  every pack in the kit, e.g. `epics:  current` |
| `spell design build [--out <dir>]` | writes the design system's files, by default to `build/design-system/` |
| `spell design pull <board.dc.html> <page.html>` | pulls a Claude Design board as a page |
| `spell design changed` | what changed in the design system since it was last pushed |
| `spell design pushed` | records that it was pushed to claude.ai |
| `spell design state` | where the push record stands |

- `pack create` and `pack add` write only the files that aren't there;  `package.json` is merged.
  `create` then prints the steps after it:
  make the folder a git repo, give it its line in `repos.json5` (needing `spell-ui`), `yarn install` at the kit's root,
  then `spell pack add`.
- Making a pack or an element builds it too, unless `--no-build`;  every pack verb takes `--json`.
- `build` and `check` run the kit's pack tooling, as each pack's own `yarn pack:build` and `yarn pack:check` do.
  What a pack is:  [README/element.md](element.md).
- **The catch:  a `design` verb's `--help` isn't help.**
  Everything after the verb goes to its tool as typed, so `spell design pushed --help` records a push.
  `spell design --help` lists the verbs safely, and `spell help design pushed` prints one verb's usage.

</details>

## spell-app

The editor's commands:  make a project, open the editor on it, list the projects, build the VS Code extension,
check the built-in examples.
Spell's hosting has its own noun, `spell space`:  its spaces, orgs, cloud, takedowns, backups and Lexicons.
`spell app serve` is the one you'll type daily:  it brings up two servers,
and `Ctrl-C` takes down only what it started.
The editor itself:  [spell-app's README](https://github.com/spell-app/spell/blob/main/app/README.md).

| Command | What it does |
| --- | --- |
| `spell app create <name>` | makes a project, `<name>/__project.json5` and a starter `<name>.spell` that prints a hello, in your own space |
| `spell app serve [project]` | starts the Spell editor and the kit's page server, and opens the editor on a project, until `Ctrl-C` |
| `spell app vscode [build \| install]` | builds the VS Code language extension, `spell-language.vsix`, and installs it;  no verb does both |
| `spell app preview build` | builds the editor as plain files any web host serves, with the examples and guides compiled in:  a visitor's edits stay in their browser, until "Reset Example" |
| `spell app preview viewer <folder> <project...>` | writes `<spell-viewer>` alone (run mode, no editor), `<spell-code>` for Spell shown in the bubbly look, and those projects, compiled, into a site's folder, at the paths the page server would answer (`element/`, `spaces/<project>/`);  `--editor` adds `<spell-editor>` and each project's index, for `<spell-editor static>`, which saves nothing |
| `spell app preview serve` | shows that build as a host would, with no page server, and opens it, until `Ctrl-C`;  `--port <n>` (default 4848), `--headless` |
| `spell space takedown hide \| delete \| restore <target> --reason <words>` | for Spell's admins:  takes down a space's folder (`@family/cookbook`), one thing of it (`--record recipes/r-1`) or an account (`ana@spell`), or puts it back, the reason logged beside it;  `list <target>` prints that log |
| `spell spaces` | which spaces folder the page server serves each org from, and its git branch:  spell.spaces, and the more spaces folders (`~/.spell/more-spaces.json5`) |
| `spell spaces use <folder> [--org <org>] [--no-restart]` | serve a checkout's `spaces/` (a project's main, or a worktree's, to see work before it's merged) for the orgs it holds, or `--org` alone, in place of the folder that served them;  then the server keeper restarts the page server (with no keeper, or `--no-restart`, it says what to run) |
| `spell space backup now \| list \| status \| restore <space>` | every space's nightly backups, on this machine, a week kept:  makes one now, lists them, says if a night was missed (exits 1), or brings one space back (`--from <backup>`, default the newest) |
| `spell space cloud serve [--address <url>]... [--port <n>]` | runs Spell's server for people outside this machine, the cloud a program's `... is saved in the cloud` keeps its things in, invite only, until `Ctrl-C`:  on this machine alone (port 4646), for a tunnel or a proxy to give it its `https` address;  its pages carry no write token, and nobody outside is this machine's person;  given several addresses, the first is its main one, a sign-in begun at one finishes there, and someone signs in once at each |
| `spell space cloud build` | builds the browser bundle programs run on, if it's stale, and starts nothing;  exits 1 when the build fails |
| `spell space cloud status \| invite <email> \| mail [email]` | is it up, where, and its backups (exits 1 when it isn't, or a night was missed);  an account for an email, and its mail;  the newest mail it caught, with its link and code, until a mail service is picked |
| `spell space local setup [--address <url>]... [--undo]` | on a Mac, gets Spell's cloud ready at real-looking addresses for one house network (`https://test.spell.app` and `.space` by default), with nothing public changed:  makes the certificate, trusts it, adds the names to this Mac's hosts file, and writes a folder that sets up another Mac;  needs `brew install mkcert caddy`.  From then on the main checkout's page server runs the site by itself, its output in `~/.spell/local-site/site.log`;  the site outlives the page server, so a restart leaves it up, and only a change to the cloud makes it build the new code first and then swap it in, a few seconds Caddy hides |
| `spell space local start [--address <url>]...` | runs the cloud and HTTPS in front of it in this terminal, to watch it, until `Ctrl-C`;  says so and leaves it alone while the page server is running the site;  real mail by itself once `spell space local mail` has run |
| `spell space local stop` | stops the site, whoever's running it, the page server's or a terminal's;  the page server starts it again the next time it starts |
| `spell space local mail [--gmail <address>] [--new-password]` | sends real mail from this Mac:  its postfix relays through Gmail, with a Gmail app password, asked for once and kept where only root reads it;  sends a test mail |
| `spell space local sign-in [email] [page]` | signs in on the running site:  asks for the link, opens it, then opens the page |
| `spell space org host start [--port <n>] \| stop` | runs Spell's own Spaces host on this machine (ports 4960 and 4961), with two throwaway accounts, and prints the Spaces trial's command line against it;  everything is kept in memory, so stopping it deletes the accounts and all they wrote |
| `spell space org create <org> --name <name> --admin <email> [--team <name>]` | set up an org on Spell's own server in one go:  each first Admin's account, by email;  the org itself, with them in it;  its Admin space, the first Admin its first Board and each one an Admin;  its standing teams;  the folders of its shared and private spaces;  its own copies of the Admin, Inbox, Feed and Chat programs, at `/apps/@rs/OrgAdmin` and so on.  Each Admin's invite goes through the running cloud.  Run again, it makes only what's missing |
| `spell space org codes <org> [holder...] [--needed <n>]` | an org's recovery codes:  with no holders, who holds which part;  with holders, new codes, one part each, printed once to hand over (Spell keeps none), any 2 of them enough by default;  the old codes stop working |
| `spell space org recover <org> --part <code> --part <code> --board <who> [--admin <who>] --reason <words>` | for Spell's admins:  takes an org back with enough parts of its recovery codes, its Board and Admins named anew and every other Board and Admins term ended;  the codes are spent, and logged in the org's Admin space |
| `spell space org audit <org>` | every space of an org whose member list differs from what its roles say, and how:  a term held by someone who left, an org-file manager who manages nothing, a hand-made list in a paired space, a real Space's list;  exits 1 when any does, and changes nothing |
| `spell space org leave <org> <who> [--to <space>]` | someone leaving an org:  every term they hold ended and off every list;  their own space there (`ana@rs`, their "About me") copied into another space of theirs with `--to`, else listed with the two ways to take it;  a Spell admin's |
| `spell space cloud service --address <url>...` | prints the file that starts it with the machine and again if it stops:  launchd's on a Mac, systemd's on Linux, with where it goes |
| `spell space lexicon read <file or url> [--write <file>]` | another app's Lexicon, AT Protocol's schema language, as a Spell type:  the declaration you'd write, marked `- it is published as "<its name>"`;  what Spell can't hold yet is left out, and said in a comment |
| `spell space lexicon publish <library> [--as <handle>] [--dry-run] [--json]` | each type a compiled library marks `- it is published`, as a schema record in the one account that holds Spell's schemas, signed in with an app password (`$ATMOSPHERE_APP_PASSWORD`);  prints the DNS record each name needs, which you make by hand |
| `spell space export <space> <folder>` | writes a space as a folder of plain JSON, with a note on running a program on it and leaving Spell with its id |
| `spell space projection list \| rebuild <space> [name]` | what a space projects into other spaces, by name:  into which space, which fields, which things;  `rebuild` writes one (or every one) again from nothing, through its view |
| `spell space delete <space \| account> --yes` | deletes a space (its managers, or a Spell admin) or an account (its person, or a Spell admin) for good, the account's terms in every org ended;  the backups keep it a week |
| `spell projects [group]` | lists the project groups, or one group's projects, by address;  `--json` |
| `spell content check [--bless]` | runs every check of the examples, notebooks and Spell guides in one go:  their compiled output, what each prints on every target, the notebooks, the examples' page;  `--bless` rewrites every snapshot among them, then you read the diff |
| `spell content compare [--against <ref>] [--target <name>]` | compiles every test project and notebook here and at a commit (`HEAD` unless given), then lists each changed line of their code, errors and warnings, and how many files changed;  `--target py` compares the test projects' Python |
| `spell content update [--json]` | lists what the parser and Spell UI learned since the examples were last brought up to date:  the commits under `parser/` and `ui/` by the epic they name, each epic's changelog entry, new components and attributes, new grammar;  `--done [--always <id> ...]` records the update's end, so the next one starts there |

```sh
spell projects
```

<details>
<summary>Output</summary>

```text
owen@spell       Projects       ...
@spell/examples  Examples       ... projects
@spell/guides    Guides         ... projects
@spell/sites     Sites          1 project
@spell/library   Libraries      ... projects
@spell/editor    The editor     ...
@spell/test      Test fixtures  ... projects
```

</details>

<details>
<summary>Every option of app create, app serve and app vscode, what serve starts and stops, takedowns, backups, export and delete</summary>

| Option | What it does |
| --- | --- |
| `spell app create <name> --in <folder>` | makes it in that folder instead of your own space |
| `spell app create <name> --site` | makes a site instead:  `<name>.site.spell`, its main page layout `main.page-layout.spell`, and a `home.spell` page, as the editor's Site card does |
| `spell app serve <project>` | opens the editor on that project, e.g. `@spell/examples/Solitaire`;  default:  the project here, else the chooser |
| `spell app serve --port <n>` | the editor's port, for a page server this starts;  default 3000, else any free one |
| `spell app serve --headless` | doesn't open a browser:  just prints the address |
| `spell app serve --spaces <dir>` | the spaces its page server serves:  a project's own;  default the spaces of the project's checkout it runs in, the checkout itself when it holds an org's folder (`@acme/`), else its `spaces/` |
| `spell app serve --page-port <n>` | the page server's port, for one this starts;  taken by another server or program, it says so and takes a free one |
| `spell app vscode build` | makes the `.vsix`, in `spell-app`'s `vscode/` folder:  `yarn install`, `yarn build`, `yarn package` there |
| `spell app vscode install` | installs the built `.vsix` into VS Code |
| `spell app vscode --force` | builds or installs even from a branch behind `main`, which would downgrade every window |

`app create`
- The name starts with a letter, then letters, digits, `-` or `_`:  `Snake`.
- It refuses a folder with anything in it, and prints the next step:  `Made Snake:  try  spell run ...`.
- Run in an org's repo, it makes the project in that repo's own spaces, in your space there:  `@acme/alice@/Snake/`.
  - The repo's spaces:  the repo itself when it holds an org's folder (`@acme/`), else its `spaces/`.
  - A repo with neither, whose `package.json` names its org (`"spell": { "org": "acme" }`), starts the new layout:
    `@acme/` at its top.
  - Your space's folder is made when it isn't there yet.

`app serve`
- Two servers:
  - the page server, the kit's ([README/server.md](server.md)), on port 4747, else any free one:
    the app's `/api`, which saves files to disk, plus the docs, the epic pages and Spell UI's docs
  - the editor, the Spell app's Vite with hot reload, passing `/api` on to the page server:
    the page server's own child, which it starts once it listens and stops with itself,
    so `yarn server` alone runs it too
- Their output is hidden unless `--verbose`, or one fails.
- Which page server:
  - run in a project's own checkout (one whose `node_modules/spell` is the kit), or with `--spaces <dir>`:
    that project's own, as `spell server local --spaces spaces` runs it, on any free port:  never the kit's 4747
    - its spaces:  an org's repo keeps its groups at its top (`@acme/org-spell/`), or in `spaces/` (`spaces/@acme/...`);
      the addresses are the same either way, `@acme/org-spell/dashboard`
    - the page server is told the checkout is the app (`SPELL_APP_DIR`), so it reads that repo's org and finds its
      groups
  - it never starts, stops or restarts a page server another checkout owns:  run from a project's checkout with no
    `spaces/`, it uses the kit's only while it's running, as it is
- It starts the page server only if it isn't running.
  - One already running keeps its editor where it is:  `--port` applies to a page server this starts, and it says so.
  - With `--port`, it refuses a port in use rather than drifting to another:
    ask for another (`spell app serve --port 3100`), or stop what's there (`yarn stop` in `spell-app`).
- It waits for the editor's record, `.spell-server.editor.json`, to answer;
  the site header's "Editor" link, `/editor` on the page server, reaches the editor the same way.
- `Ctrl-C` stops the page server, and so the editor, if it started them;  one that was already running stays.
  It stops no other servers, and runs no `yarn install`.
- It opens only projects in the app's groups (`spell projects`):  a project in some other folder opens the chooser.

`app takedown`
- Who may:  this machine's person, if they're `spell-admin` in Spell's own org;  anyone else is refused.
- `hide`:  nobody reads or writes it, through the page server or read straight from its files;  its files stay.
  People who ask are refused with "taken down", and told where to write:  the abuse contact (`SPELL_ABUSE_CONTACT`).
- `delete`:  hidden, and its files removed too;  an account is only ever hidden.
- `restore`:  back as it was, what wasn't deleted.
- An account taken down can't sign in, and every space refuses it;  so does every folder of its own space.
- The log is `__takedowns.json5`, in the folder it's about (an account's:  their own space's folder):
  never served, listed or copied out.  A running page server reads it for every request, so it counts at once.

`app backup`
- Each backup is a plain copy of every space, a folder named by when it was made (`2026-11-04-0312`, UTC).
- They go to `SPELL_BACKUPS_DIR`:  name a second disk.  Without it, `~/.spell/backups`, on the same disk as the spaces.
- The main checkout's page server makes one each night while it runs, and says in its log when a night was missed.
- A week is kept:  the oldest goes as each new one is made.
- `restore` replaces what's there now with the backup's copy:  one space's folder (`@family/cookbook`), or a person's
  whole space (`ana@spell`).

`app export` and `app delete`
- `export` reads the space as this machine's own code:  what Spell took down is left out, its own `__` files too.
  A member downloads the same thing from the page server, a zip, at `/api/exports/spaces/<space>`.
- `delete` keeps only Spell's takedown log, so what it took down stays down.  An account's delete removes its own
  space and its membership of every org.

`app vscode`
- `spell-app`'s root scripts do the same:  `yarn vscode` (both), `yarn vscode:build`, `yarn vscode:install`.
- The extension itself:  [README-vscode.md](../README-vscode.md).

</details>

## epic

`epic` is `spell-epic`'s command, beside `spell` rather than inside it.
An issue tracker keeps a plan in a web app;  an epic keeps it in an HTML page in a git repo,
and `epic` is how agents and people edit that page from a terminal:
its phases and items, the requests between sessions, the worktrees, windows and servers the work runs in.

It loads no Spell:  `epic --version` answers in 0.2 s, and `epic summary` in about 0.4.
Claude Code sessions get it from the plugin;  your own terminal needs one link
([README-epics.md](../README-epics.md)).

A verb names what it acts on with an address after it:

```text
seo                 the epic's page, epics/seo/seo.plan.html
seo#J3              an item:  J3
seo#P3              a phase:  P3
seo#J               a new item of that kind, for add:  epic add seo#J "Title"
SAGA:/epics         a saga's page:  epic add SAGA:/epics#T "Title"
guides/x.html#C3    a comment on a docs page, for epic comments
```

```sh
epic summary seo
epic close seo#J3
epic phase seo#P3 done --done "<ul><li>...</li></ul>"
epic update seo#J3 underway "Writing the answer"
epic worktree merge-main
```

- An id always goes after the `#`:  `epic close seo J3` is refused, and the message spells it right,
  `epic close seo#J3`.
- Every verb runs on the caller's checkout:  a worktree's, when run in one.
  `epic --version` says which code that is:  its commit, branch and checkout.
- `epic --help` lists all 77 verbs, under thirteen headings;
  `epic help <verb>`, or `epic <verb> --help`, shows one's usage, what it does and an example,
  and a group's verbs too (`epic ask create --help`).
- An unknown verb exits 1, listing the verbs;  a usage error exits 2.
- One verb is a `spell` command too:  `spell voice check` is `epic voice check`, the same code and flags,
  so a check of text people see sits beside the repo's other checks.
- The docs pages' tools are `epic`'s too, `epic pages <verb>`;
  `spell-app`'s root scripts reach it as `yarn epic`, and `yarn ask` for `epic ask`.
- Every verb, by group, with what each takes:  [spell-epic's README-cli.md](https://github.com/spell-app/spell/blob/main/epic/README-cli.md).

## Two more programs, for yarn scripts

The kit's package ships two more programs (its `bin/`), so every repo's scripts have them.
You'll rarely type either:  the yarn scripts do.

| Program | What it does |
| --- | --- |
| `spell-types [--below] [--clean]` | builds a package's TypeScript declarations, for the repos above it;  `--below` rebuilds the lower repos' stale ones first, and `--clean` deletes its `dist-types/` first, for a full build ([README/toolchain.md](toolchain.md)) |
| `spell-pack build \| check [<folder>]` | builds a component pack, or checks it's current;  `<folder>` is the pack's, default the current one;  exits 0 built or current, 1 stale or failed, 2 for bad arguments.  `spell-epic`'s `yarn pack:build` uses it ([README/element.md](element.md)) |

## Output, exit codes, and what writes files

Every command keeps stdout for its answer, and puts progress and screens on stderr,
so `spell compile --stdout x | less` still works.

- `--verbose` lets Spell's own logging through, on stderr;  without it, it's dropped, and Spell logs a lot.
- `NO_COLOR=1` turns colour off;  so does output that isn't a terminal.

| Exit code | Means |
| --- | --- |
| `0` | fine |
| `1` | the work had errors:  a line that doesn't parse, a failed test, a stale bundle |
| `2` | the command line is wrong:  an unknown project or verb, a group with no terminal to ask on, a language command with no `spell-app`, `spell help` for a command there isn't |

One wrinkle:  mistakes commander catches by itself, an unknown command or an unknown option, exit 1, not 2.
After an unknown command it adds `(spell help lists the commands)`.

<details>
<summary>Which commands write files, and when</summary>

- `compile` writes the compiled JavaScript, `<Project>.spell.js`, into the project's build folder, as the app does.
  - The build folder:  `build/` at `spell-app`'s root, never committed, at the project's own path
    (`build/spaces/@spell/examples/Solitaire`);  `SPELL_BUILD_DIR` sets another.
  - Beside it, its source map, `<Project>.spell.js.map`:
    each line of JavaScript back to the `.spell` line it came from.
    `spell run`, the editor's runner and `<spell-viewer>` carry it into what they run,
    so an error's stack, and the browser's debugger, show Spell's lines.
  - With no errors, also its scope pack there, `<Project>.scopes.js`, as the language server does:
    what the Type Explorer reads.
  - A library (`ts/lib`) compiled with no errors gets each of its types' JSON Schema there too, for VS Code:
    `schemas/Person.schema.json`;  and its Lexicon beside it, AT Protocol's schema language, `schemas/Person.lexicon.json`,
    named as the type says (`- it is published as "..."`), else by the library's address
    (`space.spell.spell.library.people.person`).
  - Its declarations and words there too:  `<Project>.declarations.json5` and `<Project>.en.js`.
  - Each other target's output, e.g. `<Project>.spell.tsx`, for the `"targets"` in its project file.
  - Each `*.editor.html` page, to its `<type-editor>` module:  the property editor's pages, through the app's hook.
- `watch` writes the same after each rebuild, unless `--check-only`.
- `lint`, `describe`, `run` and `test` write nothing of their own.
  - But a project that imports one never compiled compiles that one first, writing its `.spell.js`:
    parsing fails without it.
  - An imported project's existing `.spell.js` is used as it is, even if its sources changed since:
    compile it first.
- A folder, or a loose `.spell` file, with no project file at or above it is refused:
  loading it would write one there (`projectUtils.getIndex()`).
- Loading any project may still rewrite its project file, if its imports are out of step with its files:
  `getIndex()` does that, the same as in the app.
- `app create` writes its files itself (two, or a site's four), never through `getIndex()`, which would add an `Untitled.spell`.
- `ssr` and the `pack` verbs write what their tables above say, never over a page or a file that's there.
  - `pack create` also adds the new repo's yarn scripts to the commands page's data;  the kit itself needs no wiring.
  - So on `main` the commands check names the new scripts as missing until the branch merges.
- Running a frozen test project from VS Code's ▶ Run Project writes into it (`settings.json5` there);
  test projects should stay frozen, so delete it.

</details>

## How a command is built

A new command goes in the LOWEST repo whose code it needs, so it never imports a repo above its own;
what only a higher repo knows reaches it through a hook.
Where it belongs and what to call it are the commands guide's call:  read it first
([below](#see-also), "More in the docs site").

1. Its work:  a file in that repo's `src/cli/`, `(args, options) => Promise<exitCode>`,
   writing with `CLI.out()` and `CLI.err()`, and throwing `CLI.CliError` for a mistake.
2. Its line in the repo's command list:  `spell.command("name")`, its arguments, flags and help,
   and an action that imports the file when it runs, through `CLI.runCommand()`.
   - A repo with no list yet:  `"spell": { "commands": "./src/cli/commands.ts" }` in its `package.json`.
   - A hook it needs:  `CLI.needHook()`.
3. Its test, then its row on the commands page, and `spell commands check`.

<details>
<summary>What a command list looks like, and how a command runs</summary>

A command list is commander, like any program;  this is `spell app create`, trimmed from
[spell-app's list](https://github.com/spell-app/spell/blob/main/app/src/cli/commands.ts):

```ts
export default function appCommands(spell: Command): void {
  const app = spell.command("app").description("the spell app:  a new project, the editor, the VS Code extension")
  app
    .command("create")
    .argument("<name>", "the project's name, e.g. Snake")
    .action((name: string, _options, command: Command) =>
      CLI.runCommand(async () => (await loadApp()).appCommands.create([name], command.optsWithGlobals()))
    )
}
```

- It MUST load fast:  `spell help` loads every repo's list, so each action imports its work when it runs
  (`await import(...)`).
- Keep each command's name a literal at its call, and each group a `const`:
  `spell commands` reads the list as text (`commandNames()`), so `const server = spell.command("server")`,
  then `server.command("start")`, is `spell server start`.
- `command.optsWithGlobals()` gives a command its own flags and the global ones.
- `CLI.runCommand(work)` runs `work`, prints what went wrong, and exits with its code.
  - A `CliError` prints only its message, and exits with its `exitCode` (default 2, the command line is wrong).
    Every repo throws this one class:  `spell-app`'s `CLI.CliError` is the same one.
  - Anything else is a crash, and prints its stack (exit 1).
- A hooks file's default export names a loader for each hook (a `HookList`), so nothing loads until a command asks:

  ```ts
  export default {
    language: async () => (await loadApp()).languageCommands
  } satisfies HookList
  ```

  - A command asks for one by name:  `await CLI.needHook<LanguageCommands>("language", "clone spell-app")`.
  - The lowest repo that has it answers;  none:  a `CliError` with the message, exit 2.
  - Only then is the hooks file loaded:  `spell help` never loads one.
- The language commands' work is `spell-app`'s `CliSession`:  it loads projects, and it's where their output goes.
  - `console.*` is silenced inside it:  Spell logs a lot, e.g. every server-path lookup.
    Write output through the session.
  - Full-screen views are Ink (React for terminals);  an Ink screen MUST render with `patchConsole: false`,
    or Ink puts `console.*` back on screen.
  - Child processes (`run`, `test`, `speedtest`, `ssr`) import only what they need, never the command line itself.
- A command works on the checkout the current folder is in, found by a file only it has (`findCheckout()`),
  else on the kit `spell` runs from:
  `spell` is usually linked to the main checkout, but in an epic's worktree the files are the worktree's.
- `rawArgsAfter("design", "build")`:  everything typed after the command's words, flags included,
  for a command that hands them on as they are.

</details>

<details>
<summary>The DRY rule (one of each)</summary>

If you find yourself writing a second copy of any of these, stop and reuse.

- the program, its global flags and its help:  `spellProgram()`, `addHelp()`
- running a command and turning its result into an exit code:  `runCommand()`
- a mistake to tell people about, not a crash:  `CliError`, with `EXIT`'s codes
- the checkout to work on:  `findCheckout()`
- running another program with this terminal attached:  `runChild()`
  - `Ctrl-C` reaches the child, which stops cleanly, and we exit with its code
  - killed by a signal:  `128 +` its number, as a shell reports it
- a repo's tool script:  `runTool()`, from the nearest checkout that has it, under `tsx` when its `ToolSpec` says so
- `spell-epic`'s `epic`:  `runEpic()`, the nearest checkout's `epic/bin/epic` (the published `spell` has one too), else the
  installed `spell-epic`'s
  (`publishedEpicBin()`), else the one on the `PATH`
  - `spell epic`:  `runSpellEpic()`, the same first two, else `npx -y spell-epic@<spell's version>`, never the `PATH`'s

</details>

<details>
<summary>The kit's src/cli/ folder, file by file</summary>

| Path | What |
| --- | --- |
| [bin/spell.mjs](../bin/spell.mjs) | the `spell` bin:  `tsx` with the kit's node settings, then `main.ts` |
| [scripts/install-cli.mjs](../scripts/install-cli.mjs) | `yarn cli:install`:  links `spell` onto your `PATH` |
| [main.ts](../src/cli/main.ts) | the process entry:  every repo's commands, then the command line |
| [commands.ts](../src/cli/commands.ts) | the kit's own command list (its `package.json`'s `"spell": { "commands" }`) |
| [program.ts](../src/cli/program.ts) | `spellProgram()`, `addRepoCommands()` (the clash rule), `addHelp()` |
| [repos.ts](../src/cli/repos.ts) | `spellRepos()`, `commandLists()`, `hook()`, `needHook()` |
| [run.ts](../src/cli/run.ts) | `runCommand()`, `rawArgsAfter()`, `out()`, `err()`, `relativePath()`;  the terminal's questions, `ask()`, `askSecret()`, `choose()` |
| [tools.ts](../src/cli/tools.ts) | `runTool()`, `runChild()`, `epicBin()`, `runEpic()`, `runSpellEpic()`, `publishedEpicBin()` |
| [findCheckout.ts](../src/cli/findCheckout.ts) | `findCheckout()`, `KIT_ROOT`, `KIT_MARKER` |
| [cli.types.ts](../src/cli/cli.types.ts) | `EXIT`, `CliError`, the flags' types, `CommandList`, `HookList`, `SpellRepo`, `ToolSpec` |
| [commands/serverCommand.ts](../src/cli/commands/serverCommand.ts) | `spell server`:  the page server's command line, `start all`, `stop` |
| [commands/bundleCommand.ts](../src/cli/commands/bundleCommand.ts) | `spell bundle`, `spell bundle check` |
| [commands/commandsCommand.ts](../src/cli/commands/commandsCommand.ts) | `spell commands`:  every command against the commands page |
| [commands/wwodCommand.ts](../src/cli/commands/wwodCommand.ts) | `spell wwod`;  the check itself is [wwod.ts](../src/cli/commands/wwod.ts), `init`'s work [wwodInit.ts](../src/cli/commands/wwodInit.ts) |
| [commands/publishCommand.ts](../src/cli/commands/publishCommand.ts) | `spell publish`:  which repos, the version, the order, the publish |
| [publish/PackageBuild.ts](../src/cli/publish/PackageBuild.ts) | one repo's `src/` built into the JavaScript its package ships |
| [publish/PublishedPackage.ts](../src/cli/publish/PublishedPackage.ts) | one package's staging folder, its published `package.json`, `npm pack`, the checks |
| [publish/ScratchInstall.ts](../src/cli/publish/ScratchInstall.ts) | the packed packages installed in scratch projects (lean, whole, a Solid app), and their checks |
| [publish/publish.types.ts](../src/cli/publish/publish.types.ts) | `"spellPublish"`'s shape, the reports, the folders |
| [commands/runbookCommand.ts](../src/cli/commands/runbookCommand.ts) | `spell runbook`:  its five verbs |
| [runbook/](../src/cli/runbook/index.ts) | `Runbook` (a runbook read), `RunbookWalk` (the walk), `RunbookProgress` (how far it got), `Runbooks` (finding one) |
| [commandBlocks.ts](../src/cli/commandBlocks.ts) | a page's fenced blocks, an `sh` block's Output fold, and matching what was printed:  the README tester's and the runbooks' |
| [CliBuild.ts](../src/cli/CliBuild.ts) | the prebuilt `spell`:  every file the command line reaches, compiled on its own into `node_modules/.cache/spell-cli/`, and whether it's current |
| [commands/cliCommand.ts](../src/cli/commands/cliCommand.ts) | `spell cli build \| status` |
| [commands/ponyCommand.ts](../src/cli/commands/ponyCommand.ts) | `spell pony` |
| [tsconfig.node.json](../tsconfig.node.json) | the kit's node settings, and its node type check |
| [tsconfig.tsx.json](../tsconfig.tsx.json) | the settings `tsx` runs every folder's commands under:  `tsconfig.node.json`'s, over every folder's files |

- `tsx` takes one settings file for every file it runs, so this one holds what every folder's commands need:
  JSX for the app's Ink screens, and standard decorators lowered for the parser.
- It applies those settings only to the files the settings file includes.
  So `spell` runs under `tsconfig.tsx.json`, which includes every folder:
  under `tsconfig.node.json` alone, the app's screens crashed in a terminal with `React is not defined`.
- The tests:  the kit's in [tests/cli/](../tests/cli/), each folder's commands' in that folder's `tests/cli/`.
  - The kit's run the real `spell` as separate processes, so a broken command list in any folder fails them.
  - The app's include end-to-end runs of every language command, through the kit's bin.
- The folders' lists:  [the parser's](https://github.com/spell-app/spell/blob/main/parser/src/cli/commands.ts)
  (the `language` hook's shape is its [cli.types.ts](https://github.com/spell-app/spell/blob/main/parser/src/cli/cli.types.ts)),
  [Spell UI's](https://github.com/spell-app/spell/blob/main/ui/src/cli/commands.ts) ([its README-site.md](https://github.com/spell-app/spell/blob/main/ui/README-site.md)),
  [the app's](https://github.com/spell-app/spell/blob/main/app/src/cli/commands.ts) and [its hooks](https://github.com/spell-app/spell/blob/main/app/src/cli/hooks.ts).

</details>

<details>
<summary>Under the hood:  working copies, the pinned Ink, and a warning you can ignore</summary>

- `spell` runs the kit's working copy:  whatever is in each folder right now.
  - A half-finished change in any folder breaks `spell`.
  - And a folder's `yarn ts` reports the type errors of the folders below it too.
- Ink is at 5, with React 18:  Ink 6 and later need React 19.
  This React is only the terminal screens', so it's free to move.
- `yarn` warns `YN0072 ... --preserve-symlinks` about the links:  ignore it.
  Node follows each link to the real folder, so those packages' imports find their own dependencies.
- One thing the command line needs IN Spell:  `SpellProject.compile(parentScope, { save })`.
  `save: false` skips writing `<Project>.spell.js`;
  without it, `compile --stdout`, `run` and `test` would write into the project.
- A suspected bug found along the way, in the suspected-bugs log ([README/agents.md](agents.md)):
  `SpellDiskWorkspace.diskChanged(uri, "created")` keeps a loaded file's old text.
- `serve.ts` has twins in `spell-app` (`spell run`'s browser page) and Spell UI (`spell icon --open`):
  one home in the kit's `src/cli/` would do for both.

</details>

## 🌱 Coming

Planned, and none of it started:
- The language commands' work, moved down from `spell/app` into `spell-parser` command by command,
  so they run with `spell-parser` alone.
- `spell lsp`, which starts the language server, so the VS Code extension runs it rather than a `tsx` path.
- A BUNDLED `spell` on npm, one file.
  Today's `npm install spell@next` already runs `npx spell help` with no checkout, from the built folders.
  A bundle needs `keepNames` (rules register by class name), the version stamp, and the projects folder found some other
  way than next to `src/`.
- The repo-wide checks as commands, `ts`, `lint`, `format`, `test` and `review` over every repo,
  under a group of their own, since `lint`, `test` and `format` are the language's words.
- `spell run` on a UI project in a real browser (Playwright), or under a fake DOM.

They're named in the command line's goals and the commands page's roadmap.

## See also

- The guide:  [The `spell` Command](../guides/cli.html), in the kit's guides/ folder
- [README.md](../README.md):  setup from zero, and the index of every page
- [README/server.md](server.md):  what `spell server` and `spell app serve` start
- [spell-epic's README-cli.md](https://github.com/spell-app/spell/blob/main/epic/README-cli.md):  every `epic` verb, in full
- [spell-parser's README](https://github.com/spell-app/spell/blob/main/parser/README.md):  the language these commands read
- [README/development.md](development.md):  the checks, the tests and the worktrees around them
- [README/npm.md](npm.md):  publishing to npm, from the publish workflow to moving `latest`

<details>
<summary>More in the docs site</summary>

These guides live in the epic folder, so they need a checkout with `spell.epics` in it and the page
server running (`spell server start`, then the address it prints):

- "Commands", the map of every command, skill and yarn script, and its roadmap:  `/guides/dev/commands/commands.html`;
  the commands guide beside it, `/guides/dev/commands/commands.md`
- "Spell on Solid 2", whose rules `spell wwod` checks too:  `/guides/solid/solid-2.html`

</details>
