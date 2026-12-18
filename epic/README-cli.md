# The `epic` command

```sh
epic summary readme --all
```

<details>
<summary>Output</summary>

```text
READMEs
  [x] P1 · Map and Outlines  (3h)
  [x] P2 · Kit Pages  (3-4h)
...
  [x] P8 · Cross-links and Pictures  (2h)
  [x] P9 · Post-split Cleanup  (2h)
  [x] P10 · Doc Review  (1h)
  [x] P11 · Voice Rewrite  (4h)
...
estimate:  ... in all, ... left
open judgements:
...
open issues:
  - I3  Only spell-app has a .vscode/extensions.json
...
```

</details>

The plan for the pages you're reading came back in about a second:
sixteen phases, `[x]` for each one done (a phase under way shows `[~]`), and the loose ends.
P11 is the rewrite this page came out of.

Without `--all`, `summary` lists only what's left:
the done phases are one line, `16 phases done`, and the items the page shows grey (limits, ones handled in a phase)
are a count at the end.
That's what Claude reads when it picks an epic back up.

`epic` read that from one HTML file, the epic page, in a git repo beside the checkout.
It reads and writes the page directly:  no database, no API, no server that has to be up.

It's the same page you review in VS Code.
When Claude runs `epic close readme#J16`, the item closes on your screen, with no reload.

`epic` is the command line under the epic plugin's skills:  they run it for Claude, and you can type any of it yourself.
It has 79 verbs, and 113 more inside the 19 of them that are groups (`epic window` alone has sixteen):
this page has every one, and you'll type about six.

**Claude Code only, for now:**
the verbs that find sessions, move windows and wake a session are built on Claude Code
and spell-epic's VS Code extension.

- Claude Code sessions have `epic` on their `PATH` while the epic plugin is on;
  your own terminal gets it from [the plugin's install](https://github.com/spell-app/spell/blob/main/README/agents.md#the-epic-plugin),
  `node epic/bin/epic plugin install`, which links `~/.local/bin/epic`.
- No build step:  [bin/epic](bin/epic) runs spell-epic's source through `tsx`, so an edit to it is live at once.
- It loads no Spell, so it starts quickly:  `epic --version` answers in about a second.

## Six commands you'll actually type

The skills run the rest.

```sh
epic --version
# epic 8c93afa6e (main) ~/www/spell/epic
epic list
# in progress:  (not reviewed / items)
#   epic-engine              306 / 801  (../spell.worktrees/epic-engine)
#   ...
#   language                 235 / 635  (../spell.worktrees/language)
#   ...
# future:  (not reviewed / items)
#   ...
#   epic-linux                 3 / 3
#   ...
# done:  (not reviewed / items)
#   data                     260 / 546  (../spell.worktrees/data)
#   ...
epic summary readme             # one epic:  its phases, the next one, its loose ends (above)
epic open readme                # its page, in VS Code's Review tab
epic test readme                # your tests:  its page in the Review tab, Claude preparing them first
epic status                     # take stock:  worktrees, branches, sessions, parked work;  what's hung, what's dead
```

`list` counts each epic's items you haven't reviewed, out of all of them.
`--version` names the commit, branch and checkout of the code that ran,
which isn't always the code in front of you ([below](#one-copy-of-the-code-your-checkouts-files)).

## An address is a page and an id

A verb takes an ADDRESS:  the epic's name, then `#` and the id of one thing on its page.
It reads like a link because it nearly is one:  `seo#J3` is item J3 of the seo epic's page (its path:  the first line below).

```text
seo                 the epic's page, epics/seo/seo.plan.html
seo#J3              an item:  J3 (a comment on the page, seo#C3, too;  the old cm3 reads the same)
seo#P3              a phase:  P3, or by its id, seo#p-epic-migrate;  phase, updated and file take its name
                    too:  seo#epic-migrate, "seo#Epic Migrate"
seo#J               a new item of that kind, for add:  epic add seo#J "Title"
SAGA:/epics         a saga's page, sagas/epics/epics.saga.html:  epic add SAGA:/epics#T "Title"
guides/x.html#C3    a comment on a docs page, for epic comments (and a page note, guides/x.html#n3)
```

_The forms `epic --help` lists, as it prints them._

- Ids are short so you can say them in chat:  "approve J3" means one thing on one page.
- A phase also answers to `p3` or a bare `3`.
- A new item's kind answers to its word too:  `seo#judgement` is `seo#J`.
- The id goes after the `#`, never as a word of its own.
  Write it as a word and `epic` refuses, with the right spelling, and exits 2:

  ```sh
  epic close seo J3
  ```

  <details>
  <summary>Output</summary>

  ```text
  close:  epic close seo#J3  (the id goes after a #, not "seo J3")
  ```

  </details>

- A SHORT ADDRESS names an item through its saga, `SAGA:/<saga>/<epic>#<id>`:
  you can type it in chat, and `epic pages open` and `epic pages link` take it.

## One copy of the code, your checkout's files

There's one `epic` on your machine, the main checkout's, and every window and every repo runs it.
What it works ON is wherever you are.

Type `epic server start` in an epic's worktree, and main's code starts that worktree's page server;
type `epic close seo#J3` anywhere, and it closes J3 on the one page every checkout shares.

- "Where you are" is the nearest checkout above your folder whose repo is set up for epics
  (its main checkout has `.epic/config.json5`), so any folder of the repo will do.
  Outside every such repo, it works on spell-epic's own checkout, the one its code is in.
- Pages are the exception.
  They live in the epic folder, which every checkout reads where it is ([below](#the-epic-repo)),
  so no worktree has a copy to fall out of step.
- It works in a worktree made a moment ago, before its install:
  the code that runs is main's, with its packages already installed.
  That's how `/isolate` can open a new worktree's window and move the session there first,
  and leave any install still to do to its first turn in the new window.
- In a worktree whose spell-epic code is newer than main's, though, the `epic` on your `PATH` still runs main's.
  `epic --version` says which code ran;  the worktree's own [bin/epic](bin/epic) runs its own.
- Every write takes the page's lock, so several background agents can answer items on one page at once.

<details>
<summary>Where the command's code is</summary>

- [bin/epic](bin/epic):  the entry on your `PATH`;  it runs [epicMain.ts](src/cli/epicMain.ts) through `tsx`.
- [src/cli/](src/cli/), the command itself:  [EpicProgram.ts](src/cli/EpicProgram.ts) holds every verb, its help
  and its group, and [epicGroups.ts](src/cli/epicGroups.ts) the verbs inside each group.
- What the verbs run stays beside them:
  - [src/command/](src/command/):  worktrees, sessions, requests, parked work, the epic repo
  - [src/server/](src/server/):  the epic server
  - [src/tool/](src/tool/):  the epic pages and their inbox
  - [src/tools/](src/tools/):  the docs pages, answer pages, comments, agents and airplane mode
  - [window.mjs](src/window.mjs):  the windows
- It never loads the kit's `spell` program either, and spell-epic adds no commands to it.
  Its tools are all `epic`'s, the docs tools included (`epic pages <verb>`).
- `yarn epic` runs it too, in the epic folder and in the app's.
  - The app's folder adds `yarn ask`, for `epic ask`.
  - And `yarn window`, for `epic window`.
- `spell epic <verb>` runs it too, from the kit's `spell` command:
  the nearest checkout's [bin/epic](bin/epic), else the published one, at the version of the `spell` that ran it.
  So `npx spell@next epic init` is the one command a new repo needs.

</details>

## One writer for every epic page

`epic update seo#P6 --title "New title"` renames a phase, and every link that said `P6 · Old title` follows it.
That's why code, skills and agents change an epic page through `epic`, never by hand:
like a migration tool for a database, it's the one writer, and it refuses an edit that would break the page.

- It writes the page's `<epic-*>` elements, their attributes and children, never their layout.
- Every edit is checked before it's written.
  One that leaves the page with a problem it didn't have before (a duplicate id, a link to no id, bad markup)
  writes nothing, and says what it would have broken.
- Every edit first brings an older page up to today's markup, and logs it:
  `epic migrate` runs the same steps on every page at once ([below](#epic-page--log-and-upkeep)).
- Writes take the page's lock and land atomically, so a background agent and the session never race.
- A command keeps the ids, states, counts, the log and the Update blocks in step:
  edit through one wherever one exists.
- Never edit the inbox file beside the page (`seo.inbox.json5`) by hand:
  the page server and the inbox verbs write it under a lock of its own.

<details>
<summary>The page on disk:  a skeleton and its parts</summary>

A page is stored SPLIT:  `seo.plan.html` is a skeleton, and each bulky block's body is a file of its own,
`parts/<id>.html`, loaded the first time it's opened.
So the side bar opens a long page fast, and an edit to one item rewrites only that item's file.

- The skeleton keeps everything a reader or a script needs without a body:
  every id, title, status and review mark.
  So links, counts, filters and the docs' home page work with no body loaded.
- The hosts with a part:  an Overview sub-section, a phase, an item with details, the log.
  In the skeleton each one names its body (`source="parts/q7.html"`), and lists the ids inside it (`part-ids`),
  so a link to one of them loads the body first.
- Every verb reads either shape whole, and writes it back split, each changed file once.
  `epic split` and `epic join` switch a page by hand.
- Claude's status cards always stay in the skeleton, beside the item's title.
- **The catch:**  a split page needs the page server.
  Opened from `file://`, a folded body opens empty.

</details>

<details>
<summary>HTML handed in:  old shapes become elements</summary>

Agents and skills hand `epic` HTML (`--details`, `--file`, a phase's fields), some of it in shapes
written for the page's older markup.
On the way in, each becomes its element, so a page never holds them:

| Written | Stored as |
| --- | --- |
| an option grid, `ui-grid.spell-pros-cons`, its cards lettered | `<epic-choices>` of `<epic-option>` |
| `div.plan-reply` | `<epic-reply>` |
| a `Net effect` paragraph and its list | `<epic-net-effect>` |
| `ui-accordion.spell-code`, `ui-accordion.spell-aside` | `<epic-code>`, `<epic-aside>` |
| `ui-message.plan-update` | `<epic-note>` |
| a labelled block, `<b>Where:</b>` | `<epic-field label>` |
| a name and its file's path, `<code>buildTsx()</code>, <code>src/.../buildTsx.ts</code>` | the name, with the path as its tooltip |

- Never inside code, or inside an Original Discussion:  history stays as it was written.
- A tag that's no page markup (`<for x>`, `<script>`) goes in as text, quoted.
- A rewrite never drops text:  what it replaces moves into the item's Original Discussion, one version each.
- Write the elements themselves in new HTML:  the old shapes are only accepted, not wanted.

The code:  [IncomingHtml.ts](src/tool/IncomingHtml.ts);  the markup in full, [PLAN-DOC.md](src/tool/PLAN-DOC.md).

</details>

## A session wakes when its `wait` exits

A Claude Code session that has ended its turn sits idle until something wakes it,
and one thing that does is a command it started in the background finishing.

So a review session runs `epic inbox wait` in the background and ends its turn.
The `wait` blocks until you send something from the page, prints it and exits, and the exit wakes the session.

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"-apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif","fontSize":"15px","primaryColor":"#EFECFB","primaryBorderColor":"#6550CA","primaryTextColor":"#1A1C27","secondaryColor":"#F4F1E9","tertiaryColor":"#F7F6FC","lineColor":"#7F6FD6","textColor":"#7F6FD6","clusterBkg":"#F7F6FC","clusterBorder":"#B9B0E8","titleColor":"#1A1C27","edgeLabelBackground":"#F7F6FC","actorBkg":"#EFECFB","actorBorder":"#6550CA","actorTextColor":"#1A1C27","actorLineColor":"#9C90DE","signalColor":"#7F6FD6","signalTextColor":"#7F6FD6","labelBoxBkgColor":"#EFECFB","labelBoxBorderColor":"#6550CA","labelTextColor":"#1A1C27","loopTextColor":"#7F6FD6","noteBkgColor":"#F1E7D4","noteBorderColor":"#C9B48A","noteTextColor":"#1A1C27","activationBkgColor":"#DCD6F7","activationBorderColor":"#6550CA","sequenceNumberColor":"#FFFFFF"},"flowchart":{"curve":"basis","padding":12,"nodeSpacing":40,"rankSpacing":44}}}%%
flowchart TD
  watch["epic inbox watch seo<br/>the page says someone is reviewing"]
  wait["epic inbox wait seo<br/>in the background;  the turn ends"]
  work["exit 0:  it prints your marks,<br/>and the exit wakes the session"]
  apply["epic inbox apply seo<br/>approvals, picks, todos, test answers"]
  underway["a revisit, first:<br/>epic update seo#J3 underway<br/>a blue card:  what Claude took it to mean"]
  agent["a background agent writes the answer:<br/>epic details seo#J3 --append --file reply.html"]
  done["epic update seo#J3 done<br/>epic inbox done seo#J3"]
  timeout["exit 2:  55 minutes, nothing sent"]
  leave["epic inbox ignore seo"]
  watch --> wait
  wait --> work --> apply --> underway --> agent --> done --> wait
  wait --> timeout --> wait
  wait -. "leaving" .-> leave
  %% the Spell look:  yarn mermaid:pretty
  classDef default fill:#EFECFB,stroke:#6550CA,stroke-width:1.5px,color:#1A1C27,rx:8px,ry:8px
```

_One loop, driven by exit codes:  0 means work, 2 means arm it again._

- Every `wait` works this way:  `inbox wait`, `ask wait`, `choices wait`, `comments wait`, `agents wait`, `park wait`.
  Each gives up after a time of its own, in its row below, and exits 2.
- While it waits, `inbox wait` stamps a heartbeat every 30 seconds.
  Silent for 90, and the page says nobody is reviewing.
- A session with no `wait` running still hears your Send:
  the plugin's inbox poller starts with each session and at each turn's end, watches that session's epic page,
  prints nothing while idle, and wakes the session with one line when you Send ([the hooks' table](README-skills.md#hooks)).
- An unattended session (`claude -p`, the Agent SDK, a background session) has no poller:
  nobody is there to Send, and `claude -p` waits for every session-start hook before its first answer.
  - So the poller, and the restart hook's wake, end at once there.
  - Claude Code says which is which:  `CLAUDE_CODE_SESSION_ATTENDED` is `"0"` when nobody's there;
    unset counts as attended.
- What you see on the page meanwhile:  [README-pages.md](README-pages.md), "A review round".

| Exit | Means |
| --- | --- |
| 0 | done;  for a `wait`, there's work, and it's printed |
| 1 | an unknown verb (the verbs are listed);  a check that failed:  `server status` or `hub status` with no server, `airplane check` not ready, `ask answer` with no answer, `ask draft` with nothing typed, `window hooks` with the session's hooks not running;  `agents add` for one already running, `agents claim` for a file another agent has, `agents last` with others still running;  a window verb with no extension to reach |
| 2 | a usage error, such as an id written without its `#`, or a `--flag` the verb hasn't got (it names the nearest);  a `wait` that timed out:  run it again |
| 3 | `park wait` with nothing by that name;  `agents wait` with no agent left running |

## `--help` on every verb

`epic --help` lists every verb in the groups below, then the address forms and five examples.

- `epic <verb> --help`, or `epic help <verb>`:  its usage, what it does and an example.
- Inside a group too:  `epic ask create --help`.
- An unknown verb exits 1, and lists the verbs:

  ```sh
  epic stok
  ```

  <details>
  <summary>Output</summary>

  ```text
  epic stok?  no such verb.  The verbs:
    send, requests, file, home, merge, ...
  ...
  epic <verb> --help says what each does.
  ```

  </details>

## Every verb, by group

`epic --help` sorts its verbs under thirteen headings, and so does this page, in the same order.
Each group is named for what it works on, so start from the thing you want to change.

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"-apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif","fontSize":"15px","primaryColor":"#EFECFB","primaryBorderColor":"#6550CA","primaryTextColor":"#1A1C27","secondaryColor":"#F4F1E9","tertiaryColor":"#F7F6FC","lineColor":"#7F6FD6","textColor":"#7F6FD6","clusterBkg":"#F7F6FC","clusterBorder":"#B9B0E8","titleColor":"#1A1C27","edgeLabelBackground":"#F7F6FC","actorBkg":"#EFECFB","actorBorder":"#6550CA","actorTextColor":"#1A1C27","actorLineColor":"#9C90DE","signalColor":"#7F6FD6","signalTextColor":"#7F6FD6","labelBoxBkgColor":"#EFECFB","labelBoxBorderColor":"#6550CA","labelTextColor":"#1A1C27","loopTextColor":"#7F6FD6","noteBkgColor":"#F1E7D4","noteBorderColor":"#C9B48A","noteTextColor":"#1A1C27","activationBkgColor":"#DCD6F7","activationBorderColor":"#6550CA","sequenceNumberColor":"#FFFFFF"},"flowchart":{"curve":"basis","padding":12,"nodeSpacing":40,"rankSpacing":44}}}%%
flowchart LR
  epic(["epic"])
  subgraph content ["the epic folder, a git repo"]
    page["an epic page<br/>epics/seo/seo.plan.html"]
    beside["beside it:  its inbox, requests,<br/>agents list and details pages"]
    docs["saga pages, guides,<br/>and the comments on them"]
  end
  subgraph machine ["your machine"]
    git["git worktrees and branches"]
    claude["Claude Code sessions"]
    vscode["VS Code windows<br/>and their side bar"]
    servers["page servers"]
  end
  epic -->|"create, add, phase, close ..."| page
  epic -->|"inbox, test, send, file, agents, ask"| beside
  epic -->|"saga, pages, comments"| docs
  epic -->|"shared"| content
  epic -->|"worktree, park, status, merge"| git
  epic -->|"session"| claude
  epic -->|"window, open"| vscode
  epic -->|"server, hub, repos"| servers
  %% the Spell look:  yarn mermaid:pretty
  classDef default fill:#EFECFB,stroke:#6550CA,stroke-width:1.5px,color:#1A1C27,rx:8px,ry:8px
```

_Find what you want to change:  the label on its arrow names the verbs that change it._

Each row is one verb, with the flags you'll reach for;  `epic <verb> --help` has the rest.
The background agents get the page verbs in one block instead:
the `/epic` skill pastes [its cheat sheet](skills/epic/SKILL.md) into every agent's prompt.

### Requests from other sessions

You're working in one epic and spot something that belongs to another.
`/send` files your words and screenshots as a request to that epic, and wakes its session;
these are the verbs under it.

| Verb | What it does |
| --- | --- |
| `epic send [<epic>] --text "..."` | writes a request into an epic, `epics/<epic>/requests/r3/`:  your words (`--text`, or `--file`), the newest `--images <n>` screenshots pasted into this session, `--context "..."` for what it was looking at;  then prints the request's id and the epic's running sessions to tell, or the command that opens its window;  no epic:  the tooling home |
| `epic requests <epic>` | lists every request sent to an epic, and where each one went |
| `epic file <epic>#P3 <rN>` | files a request into a phase:  its words, context and screenshots into the phase's Requests field, the request marked filed there |
| `epic file <epic>#T5 <rN>` | files a request into a todo:  its words and context at the end of the todo's text, its screenshots as the todo's pictures, the todo marked requested (light orange once done) |
| `epic file <epic>#I5 <rN>` | files a bug report into an issue, as into a todo |
| `epic file <epic> <rN> "same as T12"` | only for a duplicate:  marks the request, naming the todo or phase it duplicates;  every other request becomes an issue, a todo or a phase |
| `epic home [<epic>]` | prints the tooling home, the epic that requests about the tooling itself go to;  with an epic, sets it |
| `epic merge <epic> [--ditch] [--as <agent>] [--continue \| --abort]` | puts a standing epic's phase onto `main` at once, fast-forward only, in each repo its branch has commits in, taking `main` into the branch first when it moved (stopped on conflicts:  settle them where it says, then `--continue`;  `--abort` drops that merge);  it works on the main checkout from anywhere.  A stray snapshot or generated file there is moved aside first;  `--ditch` moves up to 3 others too, once you agree;  `--as`:  the agent merging, whose own claimed files never block it.  A merge that changed a lockfile or a `package.json` installs the packages there, then restarts its page server and editor;  a failed install leaves the merge in, and says what to run.  One merge at a time on the machine (`epic turns`).  Refuses, in one line, where `main` takes only pull requests |

- A request is written BEFORE anyone is told, so nothing is lost when the epic's own session is closed.
- Every request ends up a todo or part of a phase, never a loose note:  the session taking it adds the todo
  (`epic add <epic>#T ... --requested --start`), then files the request into it.

### Epic page:  making and reading

Every verb here only reads, but `create`, `rename`, `complete`, `delete`, `stage` and `change`:  run the rest from anywhere, as often as you like.

| Verb | What it does |
| --- | --- |
| `epic create <epic> --title "Title"` | makes an epic page from the template, and lists it on the docs' home page;  `--prompt "..."` or `--prompt-file <file>`:  the prompt that started it;  `--saga <id>`:  the saga it serves;  `--future`:  an idea for later, not planned yet;  `--stage <stage>`:  the stage it starts in (`overview`, unless you say);  on a future epic's page, plans it where it is |
| `epic rename <epic> <new-name>` | renames an epic:  its folder, its files, its page and the links to it follow, its star and the tooling home too;  refused while it has a worktree, or a branch with work not merged (as each card's `...` menu on the Epics page does) |
| `epic complete <epic>` | marks an epic done:  its phases left are dropped, the items waiting on you canceled, a standing epic stands no more;  refused with no phases |
| `epic delete <epic>` | deletes an epic's folder from the epic repo, which commits first, so its history keeps it;  refused while it has a worktree or a branch not merged, and for the tooling home |
| `epic stage <epic> overview \| phases \| building` | sets the page's stage, which decides what it shows:  `overview` (the Overview, Questions and Todos), `phases` (the Phases and Issues too) or `building` (everything);  a new epic starts in `overview`, a page with none reads as `building` |
| `epic change <epic> [--for <item>]` | stamps the change marks written by hand (`<epic-change item="q13">words</epic-change>`) with their id, time, answer and the words they replaced, then lists them;  `--for`:  the item of the marks that name none;  any epic edit stamps them too |
| `epic list [--json]` | lists every epic once:  in progress, future or done, where it runs, and how many of its items you haven't reviewed |
| `epic summary <epic> [--json] [--all]` | prints an epic's phases left, the next one, and its open questions, judgement calls, issues, todos and manual tests;  the done phases and the grey items (limits, ones handled in a phase) are only counted (`done`, `quiet` in the JSON), unless `--all` |
| `epic badges <epic> [list [--json] \| trial \| on \| off \| score [ids]]` | item badges:  each line starts with what happens next (WILL FIX, YOUR CALL ...), from each item's care and doubt;  `trial` closes nothing;  `score` judges the open items never scored, on this epic alone;  `off` undoes them all |
| `epic badges <epic>#J3 set [--care 80] [--doubt 10] [--severe yes\|no] [--your-call yes\|no]` | stores an item's scores by hand, after a recheck |
| `epic badges <epic> close <ids> [--as vanished\|moot\|duplicate\|declined] [--why "..."]` | closes what a badge would grey, or what a recheck found;  refused in a trial, and for your words or what you got to |
| `epic stale <epic> [--json]` | the facts for judging which open calls, issues and todos have gone stale:  age from when each was written, phase, whether the files and names it mentions still exist (in its worktree or on `main`;  only what git's history has can be gone), commits since, later mentions, the todo made to follow it up, the done phases it says it waits for, its status cards;  decides nothing (`/epic tidy`).  `--underway`:  the open items whose Underway card is older than `--hours` (3), and whether their work is on `main`;  `--apply`:  on `main`, fixed for your review, else a Stale card, once;  never closes anything |
| `epic summaries <page.html> ... [--all]` | prints `summary --json` for each page, by path, worktrees' too:  what `/epics` reads |
| `epic items <epic>` | prints what a review walks:  sections, counts, items, the queue;  `--section issues`, `--filter unreviewed \| open \| reviewed \| queued \| all`, `--json`;  grey items (limits, handled) are counted, listed with `--all`;  `--spec <file>`:  a review's item picker, as a details page's questions |
| `epic docs <epic> [--json]` | lists the docs an epic wrote besides its page (its guide, what its commits changed, docs that name it) and its changelog entry:  what `/docs-check` reads |
| `epic decisions <epic> [--json]` | prints what a page settled:  phases' Done and Updated notes, items' answers and chosen options |
| `epic owns <path> ... [--json]` | prints which open epics own each file, a path from the checkout's root:  their branch changes it (`branch`), or their page names it (`plan`);  each with its stage, `planning` or `building`;  `--` for a file no open epic owns:  what `/coherence` reads to land a finding in its epic |
| `epic open <epic>` | shows an epic's page in VS Code's side bar, in the Review tab, the one an epic page always goes to |
| `epic lint <epic>` | checks ids, `#id` links, phases and parts, then the page's links, then draws it in a headless browser;  `--no-browser` skips the drawing;  `--links`:  a bad link fails it.  The drawing needs Playwright (`npm install playwright`, then `npx playwright install chromium`);  without it, lint skips that check and says so |

### Epic page:  phases

A phase is one step of the plan, `P3 · Short Name`, built and committed on its own.
Insert one, and the phases after it move down a number, but keep their stable ids:
so links and comments stay on the phase they meant.

| Verb | What it does |
| --- | --- |
| `epic add-phase <epic> "Short Name" --symptom <html> --changes <html>` | adds a phase:  what's wrong, in a line, and what changes, in two or three;  `--goal`, `--plan` (Claude's build plan, waiting for your Accept), `--files`, `--verify`, `--estimate 2h`;  `--before N` inserts it as P*N*, `--after N` right after P*N*, and links' words follow the renumbering |
| `epic update <epic>#P3 --goal "<p>...</p>"` | sets a phase's fields, an item's title, or the page's flags:  everything it takes is below |
| `epic updated <epic>#P3 "<p>...</p>"` | records a change to a phase's plan that no item caused:  a dated Update block at the end of its description;  `--summary "..."`, else its first sentence;  `--file <file>` for longer HTML;  `--for q3`:  nothing written when the phase already has a change mark for each |
| `epic phase <epic>#P3 todo \| active \| done \| dropped` | sets a phase's status;  `done --done "<ul>...</ul>"` writes what was built, and clears its UPDATE labels;  `done` writes how long Claude really worked on it too (`took`, from the transcripts, never the time waiting on you) and how long by the clock (`span`, from the log);  `dropped --why <html>`:  never built and won't be, struck through, the why in place of Done;  it brings the page forward in VS Code, unless `--no-open` |
| `epic phase <epic>#P3 took [--dry-run]` | works out again how long a phase done before took, from its log's `active` to its `done` |
| `epic phase <epic>#P3 planning [off]` | Claude is writing its plan:  a blue spinner on its page, which `off` ends, or writing `--plan` |
| `epic move <epic>#P7 P4` | moves a to-do phase into another to-do phase's place:  each numbered by its place, the links and text naming them following |
| `epic commit <epic>#P3 <sha> "what it did"` | lists a commit under a phase, or an item (`<epic>#J3`), replacing its entry there |
| `epic commits <epic> --backfill` | finds every commit in the history whose subject names a phase or an item (`P3:  ...`, `seo I3:  ...`), and lists each one where it belongs, once;  `--merged <sha,...>`:  only those;  `epic phase ... done` and `epic merge` do it by themselves |
| `epic commits remap <map> ... --repo <old repo>` | after a repo was merged into another:  every page's commits of the old repo, pointed at their new ids, from a commit map;  `--to <repo>`, `--dry-run` |

<details>
<summary>Everything <code>update</code> sets</summary>

| On | Flags |
| --- | --- |
| a phase, `seo#P3` | `--symptom`, `--changes`, `--goal`, `--files`, `--verify <html>`:  its body, `""` removes one;  `--plan <html>`:  Claude's build plan, waiting for your Accept (`--accepted`:  written accepted, your comments folded in);  `--choices <html>`:  its own option sets;  `--estimate 1-2h`:  the Overview's total follows;  `--title "New name" [--html]`:  renamed, and links that say the old name follow |
| an item, `seo#J3` | `--title "New title" [--html]`, at most 30 plain words, as `add`'s;  `--calm` or `--loud`;  `--requested`:  an issue filed from your own words, light orange once Claude closes it, until you review it;  `--failed I12` / `--failed off`:  a manual test failed, filed as that issue, or not |
| the page, `seo` | `--standing [on \| off]`, `--no-standing`:  a standing epic, open for good, each phase merging on its own, never done |
| Claude's status card:  an item, an Overview sub-section (`seo#o3`), a phase or `seo#summary` | `underway "<reading>"`, `done ["<summary>"]`, `fixed ["<what changed>"]`, `noted "<what>"` or `promised "<what>"`:  a state word after the target, never with flags (the items' table, next);  `noted --quiet` leaves the item's change stamp alone |

</details>

### Epic page:  items

Fifteen verbs, and one rule:  nothing on a page is deleted.
An item is closed, canceled (struck through) or condensed,
and the text it had moves into a folded Original Discussion.

| Verb | What it does |
| --- | --- |
| `epic add <epic>#J "Title"` | adds an item and prints its id;  the letter is its kind:  `J` judgement call, `Q` question, `I` issue, `T` todo (work still to do;  `--limit`:  a limit to know about;  `--loud`:  red as a reminder until you review it), `M` manual test, `D` a question born answered (it gets a `Q` id);  `C` and `V`, older letters, are refused, naming the new ones (`C` is a comment's now);  `--details <html>`;  `--options "*Do it \| Don't"`:  a call's or question's option set, `*` on the one recommended;  `--requested`:  an issue or todo filed from your own words, light orange once Claude closes it, until you review it;  `--start "<your words>"` (`--agent <name>`):  taken up at once, your words its body, an Underway card naming the agent, blue rather than red;  `--picture <file>` (repeat it) or `--pasted <n>`, the last n pictures you pasted into the session's chat:  shown after its words, deletable on the page;  `--calm`, last, for a call or issue that wouldn't surprise you.  The title is at most 30 plain words, read cold:  one longer, a `"; "` list or two sentences is refused, and the rest goes in `--details` |
| `epic add <epic>#choices "Title"` | adds a standing option set to the page's Choices section;  `--multiple`:  pick any, not pick one;  `--note <html>`:  its lead |
| `epic calm <epic>#J3 [J4 ...]` | marks calls or issues not urgent, yellow rather than red, as clicking the id chip does;  `--loud`:  red again, and a todo red as a reminder until you review it |
| `epic decide <epic>#Q3 "answer"` | answers a question, writing the answer INTO it, and prints its id;  `--option A` marks the chosen option card;  `--details <html>` |
| `epic choose <epic>#J9 <letter> ["outcome"]` | records an option you settled in conversation, on any item, as your pick on the page would:  chosen on the item's latest set of cards (`--set N`:  the Nth), the item answered, closed or reviewed, and a Noted card;  several letters in a pick-any set;  a phase's set or a standing set too |
| `epic option add \| edit \| remove \| close <epic>#Q4 ...` | changes an option set:  `add` one, the next letter (`"Title" ["note"]`, `--image <png>`);  `edit` one in place (`B --title "..." --note "..."`, its old text kept, folded);  `remove` one (kept, folded);  `close` the set;  on an item, a phase or a standing set;  `--set N` |
| `epic close <epic>#J3 [<epic>#I7 ...] [--why "<text>"]` | closes items:  done, never deleted;  `--why` closes them as obsolete, the reason a Done card on each and in the log, and refuses questions, tests and anything you want, are reviewing or must pick (the others still close) |
| `epic close <epic> --why-file <file>` | the same with a reason per item, in one write of the page:  a JSON5 file of id => reason (`/epic tidy`) |
| `epic reopen <epic>#J3` | opens a closed or canceled item again |
| `epic cancel <epic>#J3 ["why"]` | strikes through an item made moot by another decision;  `reopen` undoes it |
| `epic details <epic>#J3 --file <reply.html>` | writes an agent's details into an item, its old text moving into the Original Discussion;  `--append`:  added, as a reply;  `--more`:  a More Details card under it |
| `epic summarize <epic>#J3 --file <condensed.html>` | condenses an item after a long back and forth:  the file replaces what it shows, and its text and every reply move into its Original Discussion, folded;  your picks and the answer stay |
| `epic update <epic>#J3 underway "<reading>"` | puts Claude's status card on an item:  `underway`, blue, what Claude took the task to be, its spinner on;  `done ["<summary>"]`, green, the item's work finished, an open issue or todo closing with it;  `fixed ["<what changed>"]`, an issue or call fixed for your review, orange (light orange from your own words) until your Approve closes it, or, for an issue Claude found that you hadn't got to, grey by itself, `FIXED - <title>`;  `noted "<what>"`, calm, a step done and the item not finished;  `promised "<what>"`, `/epic tidy`'s:  it waits on finished work, and what it promised never came.  A card is short paragraphs:  a blank line starts one, `- ` lines are bullets, `1. ` lines a numbered list;  a paragraph or bullet over 50 words is refused, so the story goes in the item's body;  `--file <html>` for a long card |
| `epic restore <epic>#J3 --file <old.html>` | puts earlier text, taken from git, into an item's Original Discussion;  `--as-of "YYYY-MM-DD HH:MM"` dates it |
| `epic review <epic>#J3 ["outcome"]` | marks an item reviewed today;  the outcome goes in the log |
| `epic defer <epic>#J3` | puts an item off:  dated, still not reviewed |
| `epic queue <epic>#J3 "the work"` | records work a review decided on, waiting to be done |
| `epic unqueue <epic>#J3` | takes it off that list:  started, or dropped |

<details>
<summary>A manual test's fields</summary>

A manual test (`M`) is something you check by hand before merging, and you answer it where it is, on the epic page.
It takes its fields as it's added, each one HTML or plain text:

```sh
epic add seo#M "The sitemap lists every page" --step "Open /sitemap.xml" --should "Every guide is in it"
```

- `--step`:  exactly what to do;  a link of class `epic-test-action` in it is a button in the run.
- `--should`:  what should happen.
- `--example`:  a screenshot of it, copied to `tests/<id>.png` beside the page;  or a line of text.
- `--if-not`:  what to tell Claude when it doesn't.
- `epic details seo#M3` takes the same fields, to change them.

</details>

### Epic page:  the review inbox

Every mark you make on the page saves as you type, into a file beside it, `seo.inbox.json5`,
and waits there until a session takes it.
The inbox's own verb goes first, then the epic;  the other order is refused, with the right spelling:

```sh
epic inbox seo wait
```

<details>
<summary>Output</summary>

```text
inbox:  epic inbox wait seo  (the inbox's verb goes first)
```

</details>

| Verb | What it does |
| --- | --- |
| `epic inbox <epic>` | prints what you left on the page:  marks by action, sent or not, requests for now, agents at work, the session listening |
| `epic inbox watch <epic>` | this session is reviewing the page:  the page stops saying nobody is |
| `epic inbox ignore <epic>` | this session has stopped reviewing:  the page says so |
| `epic inbox wait <epic>` | waits in the background until there's work, prints it and exits 0, which wakes the session;  nothing in 55 minutes:  exit 2 (`--timeout <seconds>`) |
| `epic inbox apply <epic> [ids ...]` | applies the sent approvals, picks, new todos and test answers, printing each, and what it left to talk over;  `--all`:  unsent ones too |
| `epic inbox status <epic> "<text>"` | says what the session is doing (`"Responding"`):  the page's step label turns, the words its tooltip;  `--items q3,c2`:  what it's answering;  `--clear`:  idle |
| `epic inbox working <epic>#J3 on \| off` | turns the page's spinner on an item on or off;  on a comment (`seo#C3`), its "Claude:  thinking…" |
| `epic inbox done <epic>#J3` | an agent finished the item:  its mark and spinner go, unless you changed the mark meanwhile;  on a comment, `--file <reply.html>` is its answer (`--commit <sha>`:  where it was built) |
| `epic inbox clear <epic>#J3` | drops an item's marks:  a revisit talked over |
| `epic test <epic>[#M3]` | opens the page in the Review tab with Start testing pressed:  Claude prepares the open tests, then the first opens (or M3), and you answer each in the page's Manual tests section;  `--list [--json]`:  its open tests, prepared first, Not now ones last, opening nothing;  `--all`:  every epic's, in the sagas' order |

### Epic page:  log and upkeep

Housekeeping, most of it run once, or after a change to the page markup.

| Verb | What it does |
| --- | --- |
| `epic log <epic> ["text"]` | adds a timestamped line to the page's log;  no text:  prints the newest (`--last <n>`, 20 by default) |
| `epic prompt <epic> "text"` | sets the prompt that started the epic, quoted in the Overview;  `--file <file>`;  `""` removes it |
| `epic bedtime <epic> start "P3-P6,P9"` | turns bedtime mode on, for an overnight `/bedtime` run:  its changes stay green until you review them;  `done "summary"` turns it off |
| `epic fresh all [--pause]` | hands every running epic session to a fresh one, each at its next clear moment, printing a `TELL:` line for each;  `--pause`:  each stops and saves its agents and reports back first, and plain `epic fresh all` then refuses until every one is quiet |
| `epic fresh [status] \| quiet \| wait \| cancel` | during a pause:  who is quiet and who is outstanding;  `quiet`:  this session is, and the line that reports it;  `wait`:  until all are, or names who isn't (`--max 2m`);  `cancel`:  calls it off, and each session starts its agents again |
| `epic fresh drop [<session id>]` | lets one session off going fresh, this one by default |
| `epic focus [status] \| on [--why "..."] \| off \| summary [<epic>]` | focus mode, one switch for the machine (`/focus`, `/back`):  every running epic keeps building and asks you nothing;  `on` and `off` print a `TELL:` line for each running epic session;  `summary`:  what happened on an epic since focus started, waiting on you, merged, still running |
| `epic backfill <epic> \| --all` | marks items reviewed that past sessions show you went through;  a dry run unless `--apply` |
| `epic split <epic>` | stores a page as a skeleton plus part files, `parts/<id>.html`, loaded when it opens;  `--done`:  every finished epic;  `--dry-run` |
| `epic join <epic>` | puts a split page back into one file |
| `epic migrate [<kind>] [<epic> ... \| --all]` | brings pages up to today's markup, every step of their kind, oldest first, each page under its lock;  safe to run again |

- New pages start split, and every verb reads and writes either shape.

<details>
<summary>After a change to the page markup</summary>

```sh
epic migrate --all --dry-run       # before merging:  the report only
epic migrate --all --notify        # once it's on main
```

- `--notify` migrates the idle epics, and prints a `TELL:` line for each running one, to pass to its session.
- Alone, `migrate` runs every kind on every page.
  - `<kind>`:  one kind (`epic`, `guide`, `cheatsheet` ...)
  - `--file <page>`:  one page
  - `--step <name>`:  one step
  - `--list` names the steps

</details>

### Sagas

A saga is an epic of epics:  the larger aim several epics serve.
Its page is addressed `SAGA:/<id>`, and every page verb above works on it.

- e.g. `epic add SAGA:/epics#Q "Title"`
- the page:  `<id>.saga.html`, in the epic folder's `sagas/<id>/`
- the sagas' order:  `sagas/sagas.json5`
- each epic page names its own saga (`<epic-page saga="<id>">`)

| Verb | What it does |
| --- | --- |
| `epic saga list [--json]` | lists the sagas in order, each with its epics and how many guides name it |
| `epic saga set <epic> <saga>` | sets the saga an epic serves, logged;  `--none`:  no saga |
| `epic saga create <id> "Title" --purpose "..."` | adds a saga, last or `--after <id>`;  its id one or two words |
| `epic saga move <id> --before <id>` | moves a saga in the list (or `--after`) |
| `epic saga title <id> "Title"` | retitles a saga |
| `epic saga rename <old> <new>` | renames a saga's id:  its epic pages, the guides' saga tags, its folder and the `SAGA:/<old>` addresses follow |
| `epic saga page <id>` | makes a saga's page from the template, its title and purpose from `sagas.json5`;  `--force` remakes it |

### Worktrees, sessions and parked work

Each epic works in a worktree, a branch and a VS Code window of its own, so three can run at once without touching.
These verbs find them, wake them, clean up after them and say where everything stands.

Lost track?  `epic status`.

| Verb | What it does |
| --- | --- |
| `epic status [--json]` | takes stock:  worktrees, branches, sessions, parked work and plans, sorted into in process, hung or parked, and dead |
| `epic worktree list [--json]` | lists every running session with the worktree, branch and folder it works in, then the idle worktrees |
| `epic worktree status <name>` | prints, as JSON, where a worktree, branch, epic page or session of that name stands |
| `epic worktree create <name>` | makes worktree `<name>` on branch `<name>`, from the local base branch, as Claude Code's `EnterWorktree` does through the worktree hook, and prints its folder:  for Codex, or any agent with no worktree hook;  reused when it's there |
| `epic worktree path <name>` | prints a worktree's folder, or where a new one would go;  a session enters it by name, never by this path, or Claude Code would ask |
| `epic pr <name>` | pushes branch `<name>` (`git push -u origin`, never forced) and opens its pull request against the base branch, a merge request on GitLab;  if one's open, says its address and that the push updated it;  `--title <title>`, `--body-file <file>`;  refuses a branch that's unknown or has nothing ahead of the base;  `gh` or `glab` missing or logged out:  the branch is pushed, and it prints what to run |
| `epic worktree remove <name>` | removes a worktree, its page and Vite servers stopped FIRST, and its session-folder link;  not its branch (`git branch -d` after, or `--branches`:  each repo's, when merged;  where `main` takes only pull requests, a merged pull request counts, a squash included);  `--force`:  git's, for one with changes |
| `epic worktree repos [<name>]` | each repo's checkout in an epic's worktree (default:  this one):  its branch, what's uncommitted, how far it's ahead of and behind its base |
| `epic worktree merge-main [--as <agent>] [--continue \| --abort]` | merges `main` into this checkout's branch, regenerating the generated files both sides changed, and commits;  one merge at a time on the machine, and never moving aside a file another running agent claims (`--as`:  the agent merging);  uncommitted files it doesn't change are left alone, a real merge then made in a temporary worktree, so another agent's work in progress never holds it up (a conflict there keeps that worktree open, and names it:  settle the files there, `git add` them, then `--continue`;  `--abort` drops it, changing nothing;  another merge refuses while it's open);  then installs the packages when it changed a lockfile or a `package.json` (the repo's install command), and renames Spell UI's old names the branch still writes (`spell ui rename`);  `--continue` after you resolve any other conflict (below);  `--json` |
| `epic worktree patch [--all]` | gives this checkout (`--all`:  `main` and every worktree) the fixes its repo lists in `.epic/config.json5`'s `checkoutPatches` that it doesn't have yet:  a file copied from `main` and git-excluded, or a command run once;  `--dry-run`, `--json`;  the session-start hook runs it by itself |
| `epic worktree move <name> \| --idle` | moves a worktree from the old place inside the repo, `.claude/worktrees`, to beside it;  `--idle`:  every one no session works in;  `--dry-run` |
| `epic session list [<words> ...]` | lists this repo's saved Claude Code sessions, newest first, matching every word;  `--limit <n>`, `--all` |
| `epic session find <name>` | finds the sessions titled `<name>`, or that worked in worktree `<name>` |
| `epic session open <id prefix \| title>` | opens a session in the VS Code Claude panel:  in the window it runs in, else this one |
| `epic session title [<title>]` | prints this session's title;  with one, queues it for the session's next prompt |
| `epic session done [<name>]` | marks finished work's sessions ✅:  this one, or every session of `<name>` |
| `epic session icons` | gives every named session the icon its work's state calls for:  📅 future, 🚧 under way, 🚨 every phase done but items need you, ⏸️ untouched for days, ✅ finished;  `--dry-run` |
| `epic session window [<pid>]` | prints the VS Code window id a process runs in (default:  this session's) |
| `epic session transcript <id prefix>` | prints another session's prompts, its last reply and the question it's waiting on |
| `epic session listen [--json] [--monitor <pid>]` | one look at THIS session's epic page:  listens for the session, and prints the line to wake it when you sent work;  the plugin's inbox poller runs it as the page's inbox changes, its own pid as `--monitor` |
| `epic park list` | prints, as JSON, every parked worktree's PARKED note:  its state and where it stopped |
| `epic park candidates` | prints, as JSON, what `/wait-for ?` offers:  unfinished worktrees and epics, running sessions |
| `epic park wait <name>` | polls until `<name>` finishes, then prints its status;  `--every 60` seconds, for up to `--max 7140` (just under two hours);  exit 2 when time's up, 3 for nothing by that name |

- Never a bare `git worktree remove`:
  it leaves the worktree's page and Vite servers running, until a session's start prunes them (at most once an hour).
- Never a bare `git merge main` either.
  A bundle or a snapshot is made from BOTH sides' source, so no line merge of the two is right:
  `merge-main` runs its generator on the merged source instead
  (a root lockfile's own tool, the snapshots' update by the repo's own runner, and any generator the repo lists:
  [README-config.md](README-config.md#the-config-file)).
  - Where `main` takes only pull requests, it fast-forwards local `main` from `origin` first, when that's safe.
  - It prints what it regenerated, then each snapshot entry neither side had, under
    `REVIEW <file>:  neither side had these values`:  new behaviour nobody has looked at yet.
  - Any other conflict stops it mid-merge, and it exits 1 listing the files:
    resolve them, `git add` them, then `epic worktree merge-main --continue` finishes the merge.
  - In an epic's worktree of several repos (a checkout whose settings list child repos), it merges every repo,
    the child repos lowest first, the top one last;  a repo that can't merge says FAILED, and the others go on.
    Spell's kit is one repo, so there it's one merge.
  - In a Spell kit, it then rewrites the old Spell UI names the branch's own files still write
    (`spell ui rename --write`, from the kit's root), commits them on their own in each repo, and lists them
    under `renamed old names in N file(s)`.
    - The branch's files:  what the merged branch differs from `main` in.
    - Never generated files, never the epic folder.
    - A kit with no `ui rename`, or a failure:  one line, `spell ui rename skipped:  ...`;  the merge stands.

- A fix to how a checkout is SET UP (a VS Code file like `.ignore`, a command to run once) reaches every checkout at once
  through `checkoutPatches`, not when each branch merges `main`
  ([README-config.md](README-config.md#the-config-file)).
  - Add the fix on `main`, list it there, then `epic worktree patch --all`;
    new and reopened sessions catch up by themselves.
  - A copied file is git-excluded, so `git status` stays clean, and the branch's merge of `main` replaces it with
    the tracked one;  from then on the patch does nothing there.

### The epic repo

The epic pages aren't in your repo.
They live in the epic folder, a git repo of its own beside the checkout, which every checkout reads where it is
(a repo whose config names `sharedFolders` links those in too):
that's why `main` and each worktree edit ONE page.

You'll rarely type these:  the turn-end hook runs `epic turn end` after every turn.
That's `epic shared commit`, which also syncs when the repo's config names the team's epic repo.

| Verb | What it does |
| --- | --- |
| `epic shared status [--json]` | prints each checkout's links, and the epic folder's uncommitted files and last commit |
| `epic shared init` | creates the epic folder's repo;  `--import` copies this checkout's folders in |
| `epic shared link` | links this checkout's shared folders in, the ones its config names (`sharedFolders`);  `--all`:  every checkout's |
| `epic shared commit` | commits whatever changed in the epic folder, one commit per epic, guide or folder, then, when `.epic/config.json5` names the team's epic repo (`contentRemote`), a pull (rebasing), ids both sides made given the next free number on this side, and a push;  `--quiet`, `--session <id>` |
| `epic shared sync` | the same, by hand;  refused when the config names no `contentRemote`;  `--quiet`, `--session <id>` |
| `epic shared migrate <worktree>` | moves a worktree cut before the epic folder existed onto it;  `--dry-run` |

### Any agent:  the workflow, and each turn's end

Codex, or any agent without the skills, works an epic from these;  `skills check` keeps the skills true for Codex too.

| Verb | What it does |
| --- | --- |
| `epic guide [<topic>]` | prints the epic workflow in plain steps:  find the epic, plan, build each phase, take what you send from the page, end each turn, finish;  a topic alone (`epic guide build`), `--list` the topics, `--path` the guide's file.  `superpowers` is the words that tell the superpowers plugin to stand aside in an epic ([With superpowers](README-superpowers.md));  `tidy`, closing what other work made obsolete.  Its last topic, `claude-only-tools`, is the plain way to do each step that needs a tool only Claude Code has;  `--root` prints the plugin's folder, what a skill's `${CLAUDE_PLUGIN_ROOT}` names |
| `epic turns run <kind> -- <command>` | runs a command in its turn:  one of each kind at a time on the machine, so five agents' full test runs queue rather than fight (`epic turns run test -- yarn test`);  it waits, saying who has the turn.  `epic merge` and `merge-main` take the `merge` turn by themselves |
| `epic turns stop <kind>` | stops this session's own runs of that kind, held or waiting, and frees the turn (`epic turns stop test`, for a pause);  never another session's, never a merge |
| `epic turns [list]` | the turns taken now:  each kind's holder, and since when |
| `epic turn end` | ends an agent's turn:  the epic folder committed and synced, as `epic shared commit` does;  what Claude Code's and Codex's end-of-turn hooks run;  quiet with nothing to do, safe to run twice;  `--session <id>`, `--quiet` |
| `epic skills check` | checks the plugin's skills hold for Claude Code and Codex alike:  each step naming a Claude-only tool (the question modal, background agents, the worktree tools ...) has an "In Codex:" line beside it, each Claude-only skill its `agents/openai.yaml`, and the descriptions fit Codex's list;  exits 1 on a problem;  `--json` |

### Windows and the page server

An epic's window is titled `⎇ <name>` and wears a look of its own,
so you can tell three epics' windows apart at a glance.

A session can move itself into a worktree's window, wake an epic's session, or show you a page in the side bar;
[README-vscode.md](README-vscode.md) is the extension that carries it out.
Without the extension, the window verbs exit 1, and say so.

The side bar has two tabs, and a page's kind picks one:
a details or choice page goes to Details, every other page (epic pages, saga pages, guides) to Review.

| Verb | What it does |
| --- | --- |
| `epic window open <name>` | opens worktree `<name>` in a new window, from its window file;  `--color <look>`;  `--no-open`:  only writes the file |
| `epic window close <name>` | closes that window and deletes its file |
| `epic window launch <name>` | wakes an epic:  its running session;  else a new session in its open window;  else makes worktree `<name>` if needed, opens its window and starts a session there;  `--prompt <text>`, `--color <look>`;  `--move`:  this session goes there instead, as its turn ends, or, when nothing would carry the move out, a new session there and a line saying why |
| `epic window handoff <name>` | moves this session to `<name>`'s window when this turn ends;  `--prompt <text>`:  typed into the new tab;  `--back`:  from it to its package's window;  exits 1, saying why and what fixes it, when the end-of-turn hook won't run |
| `epic window resume <record>` | the move itself:  the turn-end hook runs it |
| `epic window should-stay [--epic]` | recommends staying in this window or moving to a new one, when isolating, and says why |
| `epic window stay <name>` | a session staying in this window for worktree `<name>`:  titles and tints the window;  `--end` puts both back |
| `epic window color [<look>]` | gives this window a look, Tomorrow Night Blue's in one of twelve hues:  `red`, `orange`, `amber`, `green`, `teal`, `cyan`, `blue`, `indigo`, `purple`, `pink`, `brown`, `grey`;  no look:  lists them |
| `epic window which` | prints this session's window:  its process, workspace file and folders |
| `epic window hooks [--again <command>]` | do this session's hooks run?  The skills ask before a worktree is made, since a session opened before the plugin was installed has none:  exits 1 with the fix (`/reload-plugins`, then the command again);  under Codex, nothing to check |
| `epic window show <file>` | shows an `.html` page in the window's side bar, in the tab its kind picks;  `--hash <id>` |
| `epic window reload` | rebuilds the side bar's Review view from scratch, at the page it shows;  `--details`:  the Details view |
| `epic window add <path>` | adds a folder to the window (`--name <name>`);  never a worktree's:  a worktree has a window of its own |
| `epic window remove <path>` | removes that folder again |
| `epic window init` | writes each missing window file, and brings every window file up to date:  its folders, `files.exclude`, and the repo's own settings (`windows.settings`) |
| `epic window move` | carries the window files, once, from the main checkout's old `workspaces/` folder to the windows folder (`windowsFolder`), the old files kept;  `--dry-run` |

Two kinds of server serve the pages:  each checkout's own page server, and ONE epic server for the machine,
which serves every repo that uses spell-epic (its address and routes:  [README-config.md](README-config.md#one-epic-server-for-the-machine)).

| Verb | What it does |
| --- | --- |
| `epic server serve` | runs this checkout's page server in the foreground, until Ctrl-C;  `--port <n>` |
| `epic server start` | starts it in the background if it isn't running;  `--all`:  every web server of the checkout, the editor's and Spell UI's too |
| `epic server ensure` | starts it if it isn't running, and prints where it is |
| `epic server stop` | stops it |
| `epic server status` | prints, as JSON, where it runs;  exit 1 when it isn't |
| `epic server url <file>` | makes sure it runs, then prints the URL that serves `<file>` |
| `epic server prune` | stops the page and Vite servers whose checkout is gone;  every session's start runs it, at most once an hour;  `--dry-run` |
| `epic hub serve \| start \| ensure \| stop \| status \| url <file>` | the same six for the machine's epic server:  every registered repo's pages, the engine's scripts and styles, the routes the review buttons call;  `ensure` restarts it when its code or the repo list changed |
| `epic repos add [<checkout>]` | registers a repo for the epic server (default:  this one);  `--default`:  served at `/`, as well as `/r/<name>/` |
| `epic repos list [--json]` | lists every registered repo:  its URL prefix, checkout and epic folder |
| `epic repos remove <name>` | unregisters a repo |
| `epic repos default <name>` | serves that repo at `/` |

And the docs pages they serve:  the home page, the guides, and the pages made from templates.

| Verb | What it does |
| --- | --- |
| `epic pages index` | writes the docs' home page cards, and each area's list page (Epics, Guides, Sagas ...);  a missing one is made |
| `epic pages update` | rebuilds the pages' Spell UI bundle, then checks the docs pages against their template:  sections, links, the engine's assets;  `--skip-ui-build` reuses the last build, `--no-check` skips the browser checks |
| `epic pages create <kind> <page> --title "..."` | makes a page from a template (`durable`, for a guide ...), at the right depth, and lists it on its area's page;  `--dry-run`:  says which template and page, and writes nothing |
| `epic pages template [<name>]` | prints where a template is, the repo's own first (`repoTemplates`), then spell-epic's;  no name:  the template folders |
| `epic pages open [<page>]` | shows a page in Chrome, or in VS Code's side bar (`--vs`;  `--review`:  the Review tab) |
| `epic pages link <page>` | prints a page's two links for a reply, the side bar's and the browser's;  `--hash <id>`, `--review`;  `--show`:  shows it too |
| `epic pages fuss <path> ... \| --branch` | checks the writing of pages and comments against the house rules |
| `epic pages voice [<page> ...] [--voice <name>] [--done <page> ...]` | lists the guides a voice hasn't gone over yet (`/voice` rewrites them), with their word counts;  `--done` stamps one as gone over |
| `epic pages offline [<page> ...]` | lists what the docs pages load from the internet, for airplane mode;  `--fix` points them at the local copy first |
| `epic pages shots <page \| URL>` | the designer review's screenshots (`/designer`):  desk, mid and phone width, light and dark, and the states asked for (`--full`, `--scroll`, `--hover`, `--click`);  a JSON summary last |
| `epic pages publish <page> --site <url> [--as <handle>]` | publishes one guide to AT Protocol, as a Standard.site record in your atmosphere account that describes the page and links to it;  signs in with an app password (`$ATMOSPHERE_APP_PASSWORD`);  then the page's head points at the record (`--no-link`:  it doesn't);  `--dry-run`:  says the record, writes nothing |
| `epic loc [--print] [--json]` | counts the lines of every repo of this checkout, per repo and per folder, code, tests and docs, rewrites the LOC guide (`guides/loc/loc.html`), and prints its links and the totals;  `--print`:  the by-repo table only, the page left as it is |

### The repo's settings

- `init` sets a repo up, and `config` says what it set.
- `settings` says how the tooling behaves for you, and which file said so.
- `whoami` and `whois` say who is who on the pages.
- `plugin install` sets Claude Code up, or Codex;  `upgrade` brings it up to the newest `spell` on npm.

Every key of the config file, and what `epic init` writes:  [README-config.md](README-config.md#the-config-file).

| Verb | What it does |
| --- | --- |
| `epic config [<key>]` | prints where this repo keeps its epic things, from `.epic/config.json5`:  one value, or all of them (`--json`);  folders print absolute |
| `epic settings [<key> [<value>]] [--json]` | `<key> <value>` sets one in your own file;  `bells`, Bells & Whistles' steps, each on or off now;  `bells.<key> on` or `off`, `bells.burn low` (or `medium`, `high`).  Without a value it prints how the epic tooling behaves for you, each value and the file that set it:  three files named `epic_settings.json5`, merged key by key, the later winning:  the kit's own, the epic repo's root (your team's, optional), and `~/.spell/` (yours, optional);  a file that won't read, or a bad value, is said on stderr, and the layer below stands |
| `epic init` | sets a repo up for epics, the one command to start (`npx spell@next epic init` before anything is installed):  the plugin, its config file, the epic folder beside it, the team's epic repo on GitHub or GitLab (made, private unless `--public`, or cloned when the config names one), the links and their `.gitignore` lines, your name and colour, the config and `.gitignore` committed on the base branch (asked first), then the epic server;  `--name <name>`, `--color <colour>`, `--content-repo <name>`, `--remote <address>`, `--no-remote`, `--host github|gitlab` (where the code is hosted, for an address that doesn't say:  [On GitLab](README-setup.md#on-gitlab)), `--protected-base` ([main takes only pull requests](README-setup.md#when-main-takes-only-pull-requests)), `--public`, `--install "<command>"`, `--local` ([nothing in your repo](README-setup.md#nothing-in-your-repo)), `--superpowers` (its stand-aside words in `AGENTS.md`, without asking), `--house-style` / `--no-house-style` (a starter house style, `.epic/house-style.md`, named as the `code` voice:  [Your house style](README-config.md#your-house-style)), `--no-plugin`, `--no-commit`, `--no-server`, `--json`;  `--dry-run` first;  `--demo` shows it as someone new sees it, every question asked, changing nothing, in any folder;  safe to run again |
| `epic whoami [<name>]` | prints who you are on the epics:  your short name (kept, else your GitHub login, else git's `user.name`), your full name, and the agent running it;  with a name, keeps it;  `--rename [--dry-run]` also writes it over your old one on every page, part and comments file, wherever it says who wrote something;  `--json` |
| `epic whois <name>` | what the pages say about someone:  their replies and comments, by place, and when last;  `--json` |
| `epic plugin install` | installs the epic plugin in Claude Code as `epic@spell`, run in place from the kit's `epic/`:  the old `spell-epic@spell-epic` taken out, the marketplace `spell` added from the kit's main checkout, the cache, every skill and `~/.local/bin/epic` linked to it;  `--kit <folder>` names another checkout;  `--dry-run` first;  safe to run again, then `/reload-plugins`.  `--codex`:  for Codex instead, its end-of-turn and session-start hooks in `~/.codex/hooks.json` (`$CODEX_HOME`), your own hooks there kept, every skill linked in `~/.agents/skills/`, the designer, coherence and plan-check reviewers as Codex agents in `~/.codex/agents/`, and `epic` on your `PATH`;  then trust them in Codex's `/hooks` |
| `epic upgrade [--dry-run] [--json]` | brings the epic plugin up to the newest `spell` on npm (`spell@next`), for an install made with `npx spell@next epic init`:  says the version you have and the newest, and stops when they match;  else installs the newest into its own folder, `~/.spell-epic/versions/<version>/` (never npm's download cache, which npm can clear, nor `npm install -g`), and points the plugin, its skills and `~/.local/bin/epic` at it;  then `/reload-plugins` in each open session.  In Spell's own checkout it says to `git pull` (or `epic worktree merge-main`) and changes nothing |
| `epic voice [<name> \| --for <kind>]` | prints a VOICE's file, the rules a kind of page is written to:  `epic voice readme`, or the voice a kind of page takes, `epic voice --for guide`;  no argument lists every voice and the kinds that use it.  A repo names its own in `.epic/config.json5` (`"voices"`, `"pageVoices"`);  spell-epic ships four, which `epic voice` lists |
| `epic voice check [--voice <name>] [<file> \| - \| --text "..."] [--about "..."] [--model sonnet] [--json]` | a FRESH reader with no context (`claude -p`, Sonnet, nothing of the repo) checks a text people will see against a voice, novice by default:  comprehensible, concise, clear, or agent speak, each problem quoted with a rewrite;  exits 0 on a pass, 1 on a fail.  `spell voice check` is the same command, under `spell` |

### Pages you answer on, agents, airplane mode

Some questions need a picture, or more than Claude Code's question box holds (four options, four questions).
So Claude writes a page you answer ON, shows it in your side bar's Details tab, and waits in the background for your Send:
a details page for one question, a choice page for a table of names.

The same group keeps the comments you leave on any docs page, the background agents at work, and airplane mode.

| Verb | What it does |
| --- | --- |
| `epic ask create <slug>` | makes a details page from the template, and prints its path;  `--epic <epic>`:  in that epic's `details/`, else a scratch page, swept after 14 days;  `--title`, `--description`;  `--from <questions.json5>`:  the whole page from a list of questions;  `--template feature-set`:  a Feature Set, a ranked list to pick from, `--from` its sections and items;  a near-copy's slug (`x-2` beside `x`) is refused:  that's `round` |
| `epic ask round <page>` | asks the same question again:  the ONE page rewritten in place (from `--from`, else left to edit), the round before folded at its bottom with what you sent;  `--title`, `--description`;  `--template feature-set`:  the page becomes a Feature Set, `--from` its sections and items |
| `epic ask show <page>` | shows the page in this session's Details tab, where a page still waiting for your answer stays in view and a new one waits its turn;  `--wait`:  then waits |
| `epic ask wait <page>` | waits in the background until you send an answer, prints it and exits 0;  exit 2 after `--timeout` (8h) |
| `epic ask answer <page>` | prints the answer you already sent;  exit 1 if none;  `--round <n>`:  an earlier round's |
| `epic ask draft <page>` | prints what you've typed on the page and not sent, exit 1 if nothing:  run it before rewriting a page you may have open |
| `epic ask list [<epic>]` | lists every details page, answered or waiting;  with an epic, only its own |
| `epic ask sweep [--days 14]` | deletes the scratch details pages, and their answers, older than that;  never an epic's |
| `epic ask fold [--dry-run]` | once:  every epic's near-copies made before rounds existed (`x-2`, `x-3` beside `x`), folded into their first page as its rounds, their files merged and removed |
| `epic choices create <slug> --rows <rows.json5>` | makes a choice page from its rows, names Claude recommends for you to type over, and prints its path;  `--epic`, `--title`, `--description` |
| `epic choices round <page> --rows <rows.json5>` | asks again:  the ONE page rewritten with the new rows, the round before folded at its bottom with what you sent;  `--title`, `--description` |
| `epic choices show \| wait \| answer \| list` | as for details pages:  shows it (`--wait`), waits for your "Do it" (8h), prints the answer you sent, lists them, answered, draft or waiting |
| `epic comments list [<epic>]` | lists the comments you left on docs pages that still wait for Claude;  `--all`:  taken and answered ones too |
| `epic comments wait [<page> ...]` | waits until a comment starts waiting, on those pages or any, prints it and exits 0;  exit 2 after `--timeout` (8h) |
| `epic comments gather [<page> ... \| --all]` | gathers the waiting comments, and new page notes, into the standing epic `feedback` (`--epic <epic>`:  another), one phase per page |
| `epic comments working <page>#C3 on \| off` | shows "Claude:  thinking…" on a comment's thread, or stops |
| `epic comments answer <page>#C3 --file <reply.html>` | writes Claude's answer into the comment's thread;  `--commit <sha>`:  the commit it was built in |
| `epic notes list \| answer \| done` | page notes, the kind from before comments:  lists them (`--all`), answers one (`<page>#n3 --file <reply.html>`), marks one done |
| `epic agents [list]` | lists the background agents running now, oldest first:  this epic's, else this checkout's |
| `epic agents add <name> "<task>"` | records an agent starting, and prints its full name (below);  exit 1 if it's running already;  `--status`, `--task-id`;  `--files <path,...>`:  claims them as it starts |
| `epic agents claim <name> <path...>` | the files an agent is changing, from the checkout's root (a file, a folder or a glob):  no other agent claims them, and no merge moves them aside;  exit 1, naming the agent, if another has one |
| `epic agents claims [--json]` | every running agent's claimed files, one line each |
| `epic agents set <name>` | sets an agent's status (`active`, or `"blocked on <name>"`), its task id, or `--doing "<line>"`, the step it is at now (the agents panel shows it with its age) |
| `epic agents last <name>` | is this agent the last of its epic still running?  Exit 0 when no other is listed, so it runs the full test suite after merging;  exit 1 listing the others |
| `epic agents done <name>` | takes an agent off the list:  it's back;  says how long it worked, and logs it on the epic page;  a paused one stays, unless `--finished` |
| `epic agents pause <name> --next "<step>"` | saves a stopped agent so any session can start it again:  task, item, claimed and uncommitted files, commits and whether merged, a merge left part way, the next step;  `--item`, `--tests`;  it keeps its claims, and doesn't count as running |
| `epic agents resume <name>` | starts a paused agent again, once:  prints its brief and clears what was saved;  exit 1 while a pause is under way |
| `epic agents wait` | waits until you send an agent a note from the epic page (exit 0, printing it) or none is left running (exit 3);  `--every 2`, `--max 3600` seconds |
| `epic agents told <name>` | marks your notes to the agent as passed on:  the page shows them told |
| `epic airplane [status]` | says whether airplane mode is on, and since when |
| `epic airplane on \| off` | turns airplane mode on, so everything you leave on the pages waits for `/airplane land`;  or off |
| `epic airplane check` | checks the laptop is ready to fly:  exit 1 while anything isn't;  `--fix` fixes what it can |
| `epic airplane inbox [--since <iso>]` | lists everything you left on the pages while flying, by place:  what `/airplane land` works through |

The running agents are a list in a file, kept only while they run and never committed:
- in an epic:  `agents.json5`, beside the epic's page
- outside one:  `.spell-agents.json5`, at the checkout's root

An agent's full name starts with the epic's name, else the worktree's, else `main`.
- in epic skillz, `epic agents add aaa` makes `skillz-aaa`
- every `agents` verb takes either name

## Where it stops

- **🌱 Other coding agents.**
  The page verbs are plain file edits, which Codex or any other agent runs as they are,
  and Codex runs the skills too ("Any agent", above);  the wake-up loop is still Claude Code's.
  Where that stands:  [README.md](README.md#-coming).
- **Fast to start, not always to finish.**
  `epic` starts in about a second, but a verb that reads every page reads every page:
  `epic list` took about 11 s over 70 epics when this was written, and it grows with each epic.
- **No undo verb.**
  Each verb writes at once.
  The undo is git:  the epic folder commits after every turn,
  and `epic restore` puts an item's old text back from a file you took from it.
- **Shared plans and comments, local marks.**
  A team shares the epic pages and every comment on them through the epic repo, every turn, each under its
  writer's name, and each person's Claude answers that person's comments;
  but the marks you press on items, and your Send, stay on your own machine.
  [README-teams.md](README-teams.md#working-with-others) says so, with the other edges a repo that isn't Spell would meet.

## See also

- [README-skills.md](README-skills.md):  the skills that run these verbs for you, and when to reach for which
- [README-pages.md](README-pages.md):  what the verbs write, and a review round as you see it on the page
- [README-epics.md](https://github.com/spell-app/spell/blob/main/README-epics.md):  `epic init` in a repo of your own, with a team;  every config key, the epic server
- [The kit's command line page](https://github.com/spell-app/spell/blob/main/README/cli.md#epic):  `epic` beside `spell`, and the rest of the command line
- [README.md](README.md):  what an epic is, its words and its life, if this page assumed too much
