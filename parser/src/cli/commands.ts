/**
 * The language's `spell` commands (spell-parser's `package.json`'s `"spell": { "commands" }`, epic `repo-split` Q33):
 * compile, lint, run, test, watch, format, describe, explain, parse, repl, speedtest;
 * and `spell translate check|fix`, for the language packs (epic `spanish` P7);
 * and `spell translate`, a project into another language (epic `spanish` P24):  its work behind the hook, as it
 * finds projects the app's way, then `translateProject.ts`;  `spell translate speedtest` times it (P29,
 * `translateTimes.ts`), the same way;
 * and `spell react export`, a page or project into a React app (epic `back2react` P5):  its work behind the hook, then
 * `reactExport.ts`;
 * and `spell place sign-in` / `read-page`, a site behind its own sign-in (epic `mockup` P12, `placeSignIn.ts`);
 * and `spell place ingest` / `update`, a data source looked at and described (epic `data` P18):  its work is here, `placeIngest.ts`,
 * as it needs no project.
 * - Their WORK comes through the `"language"` hook (`LanguageCommands`), which the app folder provides today:
 *   every one loads projects the app's way (addresses like `@spell/examples/solitaire`, the editor's language service).
 *   - Without the app folder (never, in a checkout), `needHook()` says so and exits 2.
 *   - Moving the work down here, command by command, is epic `repo-split`'s open issue (P13).
 *   - `spell translate check|fix` is the exception:  it needs no project, so its work is here, `packsCommand.ts`.
 * - Loads fast:  nothing of spell until a command runs.
 * - NOTE: `spell commands` reads this file's TEXT, for each `spell.command(...)` call:
 *   keep each command's name a literal at its call.
 */
import type { Command } from "commander"

import { CLI } from "spell/cli"
import type { LanguageCommand, LanguageCommands } from "spell/parser/cli"

export default function languageCommands(spell: Command): void {
  spell
    .command("compile")
    .description(
      "compile projects to <Project>.spell.js (and each *.editor.html to its <type-editor> module), or print a file's compiled javascript"
    )
    .argument("[projects...]", PROJECTS_ARG)
    .option("--stdout", "print a project's compiled output instead of writing it")
    .option("--target <name>", 'compile to this target too, e.g. ts/solid -- default the project file\'s "targets"')
    .option("--force", "recompile the projects it imports too, even those already compiled")
    .option("--stale", "compile only the projects whose build is missing or older than what it's built from")
    .option(
      "--pages",
      "keep running, compiling a site's frame and each page asked for on standard input, one by one:  the page server's"
    )
    .option(
      "--pack",
      "build only each project's component pack (its project file's componentPack), unminified, as the page server " +
        "does when one of its elements is saved"
    )
    .addHelpText("after", PROJECT_HELP)
    .action((projects: string[], _options, command: Command) => language("compile", projects, command))

  spell
    .command("lint")
    .description(
      "list errors, one per line as path:line:col, exiting 1 if there are any -- " +
        "a project's editor pages (*.editor.html) too, against its types"
    )
    .argument("[projects...]", PROJECTS_ARG)
    .option("--json", "print errors as JSON")
    .option(
      "--fix",
      "put right what it can:  Spell's old forms (parts => slots, a note after a line's code moved to the line " +
        "under it, // x => -- x), then the project file's spellVersion;  a page's description before an example " +
        "(=> its description=), " +
        "and the editor pages (gone properties, new ones, controls that don't fit)"
    )
    .addHelpText("after", PROJECT_HELP)
    .action((projects: string[], _options, command: Command) => language("lint", projects, command))

  spell
    .command("upgrade")
    .description(
      "bring projects written for an older Spell up to date:  rewrite each old form the new way " +
        "(parts => slots, // x => -- x on the line under it), then write the Spell they now match " +
        "into the project file (spellVersion) -- the same rewrite as spell lint --fix"
    )
    .argument("[projects...]", PROJECTS_ARG)
    .option("--dry-run", "list what it would change, and change nothing")
    .option("--json", "print what it changed as JSON")
    .addHelpText("after", PROJECT_HELP)
    .action((projects: string[], _options, command: Command) => language("upgrade", projects, command))

  spell
    .command("describe")
    .description("what a file or project declares, as the Type Explorer shows it -- or all about ONE thing in it")
    .argument("[project]", PROJECT_ARG)
    .argument("[name]", 'one thing to describe, e.g. Card, or "test card setup"')
    .argument("[member]", "one of its members, e.g. color")
    .option("--inherited", "list members types inherit, too")
    .option("--compiled", "show the javascript it compiles to, when describing one thing")
    .option("--json", "print the Type Explorer's own data")
    .addHelpText("after", PROJECT_HELP)
    .action((project: string | undefined, name: string | undefined, member: string | undefined, _options, command) =>
      language(
        "describe",
        [project, name, member].filter((it) => it !== undefined),
        command as Command
      )
    )

  spell
    .command("run")
    .description("compile a project and run it -- one that shows a UI opens in your browser, until Ctrl-C")
    .argument("[project]", PROJECT_ARG)
    .option("--browser", "open it in a browser even if it shows no UI")
    .option("--no-browser", "never open a browser:  just skip what needs one")
    .option("--seed <n>", SEED_HELP, Number)
    .option("--target <name>", "run it as `ts` or `py` compiles it -- a Python app that draws is served on Quart")
    .option(
      "--deployment <name>",
      'which deployment of each place to run on, as the project\'s file lists them under "places":  dev, staging, ' +
        "production -- default SPELL_DEPLOYMENT, else prod or production when the file lists one, else each place as its line says"
    )
    .addHelpText("after", PROJECT_HELP)
    .action((project: string | undefined, _options, command: Command) => language("run", listOf(project), command))

  spell
    .command("test")
    .description("run each `to test ...` in projects, reporting ✓ or ✗ -- exits 1 if any fail")
    .argument("[projects...]", PROJECTS_ARG)
    .option("--name <text>", 'only tests whose names contain this, e.g. "deck creation"')
    .option("--watch", "run them again whenever a project changes -- spell watch --test")
    .option("--seed <n>", SEED_HELP, Number)
    .addHelpText("after", PROJECT_HELP)
    .action((projects: string[], _options, command: Command) => language("test", projects, command))

  spell
    .command("watch")
    .description("recompile projects whenever their files change, showing their errors -- until q or Ctrl-C")
    .argument("[projects...]", PROJECTS_ARG)
    .option("--check-only", "re-check instead of recompiling:  writes nothing")
    .option("--test", "run each project's tests after each rebuild with no errors")
    .option("--name <text>", "with --test:  only tests whose names contain this")
    .addHelpText("after", PROJECT_HELP)
    .action((projects: string[], _options, command: Command) => language("watch", projects, command))

  spell
    .command("format")
    .description("tidy the whitespace of .spell files, as VS Code's Format Document does -- never in the test projects")
    .argument("[projects...]", PROJECTS_ARG)
    .option("--check", "write nothing:  list files that would change, exiting 1 if any would")
    .addHelpText("after", PROJECT_HELP)
    .action((projects: string[], _options, command: Command) => language("format", projects, command))

  spell
    .command("speedtest")
    .description("time the parser's rule tests -- --against HEAD to compare with a commit")
    .argument("[module]", "only this module's rules, e.g. if")
    .option("--runs <count>", "runs per side, each a fresh process", (value) => Number(value), 3)
    .option("--against <ref>", "time this git commit too, e.g. HEAD, in a temp worktree")
    .option("--json", "print each side's combined results as JSON")
    .option("--by-module", "time each test too:  a table by module, over the tests both sides have")
    .option("--baseline <save>", "save this checkout's commit and numbers as the baseline --budget times against")
    .option("--budget <percent>", "time against the saved baseline, by module, and fail over this much slower, e.g. 5")
    .option(
      "--pipeline",
      "time the editing pipeline instead:  Solitaire's whole parse, edits, compile, a run and startup"
    )
    .action((module: string | undefined, _options, command: Command) => language("speedtest", listOf(module), command))

  spell
    .command("parse")
    .description("how spell reads a line:  its match tree, then the javascript it compiles to")
    .argument("<text>", 'a line of spell, e.g. "print 1 + 2" -- several lines parse as a block')
    .option("--rule <name>", "parse as this rule only, e.g. expression -- default statement, then expression")
    .option("--in <project>", "parse inside this project's scope, e.g. @spell/examples/Solitaire")
    .option("--json", "print the result as JSON")
    .option("--tree", "print the spell tree -- what it means -- not the match tree;  with --json:  its data")
    .option("--html", "with --tree:  print it as a <ui-tree-diagram> for a docs page")
    .action((text: string, _options, command: Command) => language("parse", [text], command))

  spell
    .command("repl")
    .description("spell parse, a line at a time -- what a line declares, later lines know.  Piped:  reads stdin")
    .argument("[project]", "parse inside this project's scope, e.g. @spell/examples/Solitaire")
    .action((project: string | undefined, _options, command: Command) => language("repl", listOf(project), command))

  spell
    .command("explain")
    .description("what a word means to spell:  rules it names or starts -- and, --in a project, what it declares")
    .argument("<word>", "e.g. print, repeat -- or, with --in, a type, property or method")
    .option("--in <project>", "look in this project too, e.g. @spell/examples/Solitaire")
    .option("--json", "print what was found as JSON")
    .action((word: string, _options, command: Command) => language("explain", [word], command))

  // translating, under `spell translate`:  a project (the command itself), and the language packs' tools
  // - their work is here, not behind the hook, but `translate`'s and `speedtest`'s project finding
  //   (epic `repo-split` P18)
  // - `--to` is checked by each action, not `requiredOption()`:  commander checks a parent's required options for
  //   its subcommands too, and the parent takes `--to` / `--effort` wherever they are, so `speedtest` reads them
  //   through `optsWithGlobals()`
  const translate = spell
    .command("translate")
    .description(
      "write a project in another language:  its names first (<Project>.<lang>.names.json5:  the shared glossary's, " +
        "then Claude's), then line by line, rule by rule, then Claude fixes each line that fails lint, a test " +
        "or the shape check -- through the Claude API with ANTHROPIC_API_KEY set, else claude -p -- " +
        "exits 1 if any line still needs a person"
    )
    .argument("[project]", PROJECT_ARG)
    .option("--to <lang>", "the language to write it in, e.g. es -- required")
    .option(
      "--out <folder>",
      "write it here, its dictionary and record too -- default beside it, named as the dictionary names the project"
    )
    .option("--update", "re-translate only the lines changed since the last run;  the rest stay, hand edits too")
    .option("--no-ai", "never ask Claude:  each name the dictionary lacks stays TODO, and no line is fixed up")
    .option("--effort <tier>", "how much every pass spends on its answers:  fast, balanced or best -- default balanced")
    .option("--names-effort <tier>", "the names pass's own:  fast, balanced or best")
    .option("--fix-ups-effort <tier>", "the fix-ups' own:  fast, balanced or best")
    .option(
      "--seed <project>",
      "fill the dictionary first from a translation a person made, e.g. @spell/examples/Solitario"
    )
    .option(
      "--learn",
      "translate nothing:  add the project's names to the language's shared glossary, for every project"
    )
    .option(
      "--review",
      "between the names and the lines, show the names it drafted on a page in the Review tab:  accept, type or pick " +
        "each (used as you give it), tick it for every project, then Send;  the lines use your answers.  " +
        "The page shows each pass, and picks the effort for the next"
    )
    .option(
      "--review-timeout <time>",
      "how long --review takes answers before going on without Send:  minutes, or 90s, 10m, 1h -- default 30"
    )
    .option(
      "--cold",
      "for timing:  nothing pre-calculated -- no shared glossary, no dictionary of the project's, no record, no seed -- " +
        "written only into --out, which it needs"
    )
    .addHelpText("after", PROJECT_HELP)
    .action((project: string | undefined, _options, command: Command) =>
      language("translate", listOf(project), command, { needsTo: true })
    )
  // for experiments:  an exact model and effort, in the runner's own terms, over every tier
  translate.addOption(translate.createOption("--model <model>", "an exact model[:effort] for every call").hideHelp())

  translate
    .command("check")
    .description(
      "is each language pack complete, against English?  list what one lacks, per rule file -- exits 1 if anything"
    )
    .argument("[lang]", "one language, e.g. es -- default every pack but English")
    .option("--json", "print the report as JSON")
    .action((lang: string | undefined, _options, command: Command) =>
      CLI.runCommand(async () => (await import("./packsCommand")).checkPacks(lang, command.optsWithGlobals()))
    )

  translate
    .command("fix")
    .description("write a stub for each registration a language pack lacks, English copied and marked TODO:  translate")
    .argument("[lang]", "one language, e.g. es -- default every pack but English")
    .option("--ai", "ask claude -p to translate each stub, marked AI draft:  review")
    .action((lang: string | undefined, _options, command: Command) =>
      CLI.runCommand(async () => (await import("./packsCommand")).fixPacks(lang, command.optsWithGlobals()))
    )

  translate
    .command("speedtest")
    .description(
      "time spell translate:  each run on a scratch copy of the project, deleted after -- a table of each pass's " +
        "time, calls, problems left, lint, tests, shape and how many names agree with a person's translation, " +
        "min, median and max over the runs"
    )
    .argument("[projects...]", `${PROJECTS_ARG} -- default Solitaire and todos-form-based`)
    .option("--to <lang>", "the language to write them in, e.g. es -- required")
    .option("--runs <count>", "runs of each project, mode and tier -- default 1", (value) => Number(value))
    .option("--effort <tiers>", "the tiers to compare, e.g. fast,balanced -- default balanced")
    .option(
      "--mode <modes>",
      "what each run starts from:  cold (nothing pre-calculated), glossary (the shared glossary), " +
        "update (translated, one English line changed, then --update) -- default cold,glossary"
    )
    .option("--reference <project>", "a person's translation of the one project, to compare names with")
    .option("--json <file>", "write every run, and the table, to this file too")
    .addHelpText("after", PROJECT_HELP)
    .action((projects: string[], _options, command: Command) =>
      language("translateTime", projects, command, { needsTo: true })
    )

  // React:  a page or project written into a React app, as its developers write it (epic `back2react` P5)
  // - its work behind the hook, as it finds and parses the project the app's way, then `reactExport.ts`
  const react = spell.command("react").description("Spell pages written as React, into a React app")

  react
    .command("export")
    .description(
      "write a page, or every page of a project, into a React app, in the files and folders its profile names;  " +
        "exporting again merges each file with the app's hand edits (a clash is left as a git conflict);  " +
        "the routes, router, side menu and breadcrumbs it needs are printed as a patch, never written;  " +
        "then runs the app's checks -- exits 1 if anything can't be written, clashes, or a check fails"
    )
    .argument("[target]", "a page's spell file (e.g. @spell/examples/PublicServers/JSONPlaceholder.spell) or a project")
    .option(
      "--output-profile <file>",
      "the app's output profile, a .ts file whose default export is its OutputProfile -- required"
    )
    .option(
      "--out <folder>",
      "the export folder:  each file's last export, kept to merge with next time, and the shell patch -- " +
        "default ~/.spell/react-exports/<app>-<hash>"
    )
    .option("--app <checkout>", "the folder the profile's app.src is under -- default the current folder")
    .option("--feature <name>", "the feature folder its files go in -- default the project's name, e.g. public-servers")
    .option("--no-checks", "skip the app's checks (type check, lint, tests, build)")
    .addHelpText("after", PROJECT_HELP)
    .action((target: string | undefined, _options, command: Command) =>
      language("reactExport", listOf(target), command)
    )

  // a program's data sources:  looked at for real, and written up (epic `data` P18)
  const place = spell.command("place").description("the places a program's data lives in")

  place
    .command("ingest")
    .description(
      "look at a data source for real, and write what it found, in a .spell file of its own:  the Spell to reach it, in " +
        "<Name>.api.spell, and a description of it beside that, <Name>.api.json5 -- its collections, fields, ids, links, " +
        "paging and limits -- named in the project's file, development.apis;  through the Claude API with " +
        "ANTHROPIC_API_KEY set, else claude -p.  It reads a few pages, politely, never writes (but with --try-writes), " +
        "and checks the Spell compiles and that a read through it returns rows.  Exits 1 if something needs a person"
    )
    .argument(
      "<address>",
      "where it is, e.g. https://swapi.info/api, recipes.csv, wss://rooms.example.com/family, appXXXXXXXXXXXXXX, did:plc:abc123"
    )
    .option(
      "--kind <kind>",
      "its kind:  web server, graphql server, sheet (a CSV file, or an Excel .xlsx), google sheet, room, data folder, file, airtable, atmosphere account -- default worked out from the address, else it asks"
    )
    .option(
      "--into <file>",
      "the .spell file for its Spell, one server to a file, e.g. StarWars.api.spell:  your program in another, so " +
        "spell place update never touches what you drew;  added to, never overwritten;  a <Name>.es.spell gets Spanish -- default it asks"
    )
    .option("--name <words>", "what the program calls the place -- default the agent's word, else from its address")
    .option("--key-secret <NAME>", "the NAME of the key it needs, read from the environment:  never written down")
    .option(
      "--key-header <name>",
      'the header its key goes in, as it is, e.g. X-Api-Key -- default "Authorization: Bearer <key>";  writes the line that says so'
    )
    .option(
      "--key-in-address <name>",
      "the question its key goes in the address as, e.g. api_key:  it's hidden from every message;  writes the line that says so"
    )
    .option(
      "--signed-in <place>",
      "read it as you, with the session spell place sign-in kept under that name:  its cookies go only to their own " +
        "host, and are never written down;  says so when the session has run out"
    )
    .option("--docs <address>", "where its docs are, over those it finds by itself")
    .option(
      "--token-from <address>",
      "where a short-lived token is made from its key, which is then what's sent:  the key holds <key id>:<secret>, " +
        'and a brace in the address is the key id, e.g. "https://auth.example.com/api-keys/{key id}/token";  ' +
        "writes the line that says so"
    )
    .option(
      "--read-only",
      "it's read only, whatever its description offers:  writes it describes stay in its description, off;  " +
        "writes the line that says so, which every later update keeps"
    )
    .option(
      "--rows <count>",
      "how many rows a program asks for at a time, e.g. 20:  writes the line that says so, which every later update keeps"
    )
    .option(
      "--check-every <time>",
      "how often a program asks it what changed, e.g. 30s, 5m:  writes the line that says so, which every later update keeps"
    )
    .option(
      "--no-examples",
      "keep its real rows off the project:  no real value in its description, the rows read kept in " +
        '~/.spell/places/<name>;  writes "its data is private", which every later update keeps to'
    )
    .option("--examples-into <folder>", "as --no-examples, its rows kept in this folder instead")
    .option(
      "--spec <address>",
      "its OpenAPI description, an address or a file, in JSON:  read whole as the source -- every list, field, write " +
        "and action route from its schemas, with no cap -- each unverified until spell place verify tries it;  " +
        'NetBox\'s is "https://demo.netbox.dev/api/schema/?format=json"'
    )
    .option(
      "--collections <paths>",
      "its collections' paths, comma-separated, for a source that doesn't list them;  name=path names one, and a " +
        'name in braces is found by name, with no list:  "wiki pages=/page/summary/{name}";  one asked with a search ' +
        'is searched:  "books=/search.json?q=dune"'
    )
    .option(
      "--samples <names>",
      "names to read a collection found by name by, comma-separated:  Tatooine,Hoth;  name=sample for one " +
        "collection's own:  authors=OL79034A,editions=OL7353617M"
    )
    .option(
      "--pictures <fields>",
      "fields holding a picture's id on another server, comma-separated, each field=address, its braces where the id " +
        'goes:  "cover_i=https://covers.openlibrary.org/b/id/{id}-M.jpg"'
    )
    .option(
      "--try-writes [lists]",
      "try one write of each kind -- adding, changing, deleting -- and say what each answered, and whether it keeps " +
        "them:  on its first list, or on each list named, comma-separated (posts,comments);  only for a server that " +
        "keeps nothing (JSONPlaceholder) or one you don't mind writing to;  without it, it never writes"
    )
    .option("--no-ai", "ask no agent:  only what can be worked out from what comes back")
    .action((address: string, _options, command: Command) =>
      CLI.runCommand(async () => (await import("./placeIngest")).placeIngest(address, command.optsWithGlobals()))
    )

  place
    .command("sign-in")
    .description(
      "sign in to a company site or other private place, in a browser window Spell opens (never your own Chrome):  " +
        "sign in as usual, then press Enter here or close the window.  The session is kept on this machine under the " +
        "place's name, in ~/.spell/place-sessions, never in a repo"
    )
    .argument("<place>", "a name for it, one word, e.g. console")
    .argument("[address]", "where to sign in, e.g. https://example.com -- default where it signed in last time")
    .action((name: string, address: string | undefined) =>
      CLI.runCommand(async () => (await import("./placeSignIn")).placeSignIn(name, address))
    )

  place
    .command("read-page")
    .description(
      "copy the rows off one page of a signed-in site, for what its API doesn't serve:  a table, or each element a " +
        "selector matches, kept as samples beside the place.  Headless, as you;  says so when the session has run out"
    )
    .argument("<address>", "the page, e.g. https://example.com/racks")
    .requiredOption("--signed-in <place>", "the session spell place sign-in kept under that name")
    .requiredOption("--select <selector>", "what to read:  a table, or the CSS selector of each row")
    .option("--as <collection>", "what these rows are, e.g. racks:  names the samples' file -- default samples")
    .option(
      "--into <file>",
      "the place's .spell file:  the rows go beside it, in <Name>.<collection>.samples.json -- default they're printed"
    )
    .action((address: string, _options, command: Command) =>
      CLI.runCommand(async () => (await import("./placeSignIn")).placeReadPage(address, command.optsWithGlobals()))
    )

  place
    .command("update")
    .description(
      "look again at the place a .spell file reaches, described beside it in <Name>.api.json5:  says what changed, " +
        "updates the description and the Spell, keeps what you wrote, says what it couldn't change.  Exits 1 if " +
        "something needs a person"
    )
    .argument("<file>", "the place's .spell file, e.g. StarWars.api.spell")
    .option(
      "--address <new>",
      "where it's moved to:  looks there instead, and changes the place's line, e.g. https://swapi.py4e.com/api"
    )
    .option("--no-ai", "ask no agent:  only what can be worked out from what comes back")
    .option(
      "--dry-run",
      "the same look, writing nothing:  lists what it would remove, rename, retype and add, and the lists it keeps " +
        "though the server's description doesn't name them"
    )
    .option(
      "--form-only",
      "look at no server:  only move each type's address and lines into its own block (it is loaded from ...), " +
        "writing nothing unless every place the file compiles to comes out the same;  marks lines to read // CHECK ME"
    )
    .action((file: string, _options, command: Command) =>
      CLI.runCommand(async () => (await import("./placeIngest")).placeUpdate(file, command.optsWithGlobals()))
    )

  place
    .command("verify")
    .description(
      "try the place a .spell file reaches against a running server:  each list, and one thing of it by its id, " +
        "read for real;  each collection's state goes in <Name>.api.json5 -- verified with its rows, or failed with " +
        "its status and why, with when and on which deployment -- and each type's line says this type is verified " +
        "or failed.  A list no schema typed gets its fields from what it read.  Never writes, but with --try-writes.  " +
        "Exits 1 if anything failed"
    )
    .argument("<file>", "the place's .spell file, e.g. NetBox.api.spell")
    .option(
      "--deployment <name>",
      "which of the place's deployments, as the project's file lists them under \"places\":  dev, staging, " +
        "production -- default SPELL_DEPLOYMENT, else the first listed, else the place's own address"
    )
    .option(
      "--try-writes [lists]",
      "try a write of each kind too, on its first list or on each list named, comma-separated (tenants,sites):  " +
        "each write's state goes in its description;  never on a deployment marked read only"
    )
    .option(
      "--fixtures [folder]",
      "save what it reads as the place's saved answers, scrubbed of tokens, keys, cookies and emails, one file an " +
        "address:  into this folder, else the deployment's \"fixtures\" -- read when its server can't be reached, or " +
        "always on an offline deployment"
    )
    .action((file: string, _options, command: Command) =>
      CLI.runCommand(async () => (await import("./placeIngest")).placeVerify(file, command.optsWithGlobals()))
    )

  place
    .command("check")
    .description(
      "check that each place's reference page matches its source:  every list and field its description " +
        "(<Name>.api.json5) has is in its Spell (<Name>.api.spell), and no words a person wrote there, as -- lines, " +
        "are about something the source no longer has;  says how many have no words yet.  Exits 1 if one doesn't match"
    )
    .argument("<files...>", "each place's .spell file or its description, e.g. StarWars.api.spell")
    .action((files: string[]) => CLI.runCommand(async () => (await import("./placeCheck")).placeCheck(files)))

  place
    .command("nerd")
    .description(
      "draw a place's NERD, the shape of its data, by the NERD skill's rules:  a box per collection with only its " +
        "links, solid for what it holds, dashed for what it refers to -- read from its <Name>.api.json5, which " +
        "spell place ingest wrote;  printed as the skill's JSON spec, or written with --output"
    )
    .argument("<file>", "the place's .spell file or its description, e.g. StarWars.api.spell")
    .option("--output <file>", "where to write it:  .svg draws it, .json writes the spec")
    .option("--columns <n>", "its most columns -- default 3")
    .action((file: string, _options, command: Command) =>
      CLI.runCommand(async () => (await import("./placeNerd")).placeNerd(file, command.optsWithGlobals()))
    )
}

/**
 * Run language command `name` for `args`, with `command`'s flags and the program's (`--all`, `--verbose`), through
 * the `"language"` hook;  then exit with its code.
 * - `needsTo`:  throws `CliError` without `--to` (`spell translate`, `spell translate speedtest`)
 */
function language(
  name: LanguageCommand,
  args: string[],
  command: Command,
  { needsTo = false }: { needsTo?: boolean } = {}
): Promise<never> {
  return CLI.runCommand(async () => {
    if (needsTo && !command.optsWithGlobals().to) throw new CLI.CliError("which language?  --to <lang>, e.g. --to es")
    const commands = await CLI.needHook<LanguageCommands>("language", `spell ${name}:  ${NO_HOOK}`)
    return commands[name](args, command.optsWithGlobals())
  })
}

/** `value` as a list of one, or none. */
function listOf(value: string | undefined): string[] {
  return value === undefined ? [] : [value]
}

/** What a language command says when no installed repo does its work (`needHook()`). */
const NO_HOOK =
  "the language commands find projects the app's way for now -- addresses, groups, the editor's language service.  " +
  "They come with the app folder, app/:  run spell from a checkout of the whole repo"

/** How to name projects, after each project command's help. */
const PROJECT_HELP = `
Projects:
  Card.spell, ./path/to/Project          a spell file, or the project in a folder
  @here                                  the project in the current folder
  @spell/library/people, owen@spell/x    one project, by its address
  @spell/examples/Solitaire/Card.spell   a file in one:  its name has a dot
  @spell/library, owen@spell, @spell     a group, or all of a space's:  pick from their projects, or pass --all
  (none)                                 the project here -- or, outside one, asks, completing as you type`

/** Help for a command's project argument(s):  a project, or a lone spell file, which counts as one. */
const PROJECT_ARG = "a spell file, project folder, or a project's address -- default the project here, else asks"
const PROJECTS_ARG = "spell files, project folders, or addresses -- default the project here, else asks"

/** Help for `--seed`, which `spell run` and `spell test` share. */
const SEED_HELP = "start the random numbers from this whole number (1 to 2147483646):  the same deal every run"
