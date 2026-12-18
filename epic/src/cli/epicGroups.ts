/**
 * The verbs of `epic`'s groups (`GroupName`), for their help (epic `epic-workflow` P19), and every verb's FLAGS:
 * - `epic ask create --help` prints that verb's usage, what it does, its flags and an example
 * - `epic ask --help` lists them
 * - a verb's flags (`flags`, and `VERB_FLAGS` for the verbs of no group):
 *   its help lists them, and `EpicProgram` refuses any other `--flag` before the verb runs
 *   (epic `coherence` P20:  `epic summary seo --jsn` printed text, and exited 0)
 *
 * - Help and that check only:  each group's tool or class still READS its own arguments,
 *   passed through verbatim (`parseVerbArgs()`).
 *   - the tools' header comments (`src/tools/`, `src/window.mjs`, the page server's `cli.ts`)
 *     and the classes' (`Worktrees`, `Sessions` ...) say the same in more words:  keep them agreeing
 *   - a flag a tool reads and its verb doesn't list here is refused:  list it
 * - A verb not listed here is refused before the tool runs (`EpicProgram`),
 *   so each list is every verb the tool has.
 * - Lean:  data only, so `epic` starts fast.
 */
export const GROUP_VERBS: Record<GroupName, GroupVerb[]> = {
  ask: [
    {
      name: "create",
      usage:
        '<slug> [--title "..."] [--epic <epic>] [--description "..."] [--template feature-set] [--from <questions.json5>]',
      description:
        "make a details page from the template, and print its path;  --epic:  in that epic's details/ (else a " +
        "scratch page, swept after 14 days);  --from:  the whole page from a list of questions;  " +
        "--template feature-set:  a Feature Set, a ranked list to pick from, --from its sections and items",
      example: 'epic ask create pick-layout --epic seo --title "Pick a layout"',
      flags: {
        "--title <title>": "the page's title",
        "--epic <epic>": "in that epic's details/, kept;  else a scratch page, swept after 14 days",
        "--description <text>": "what the page asks, under its title",
        "--template <name>": "feature-set:  a ranked list to pick from, a table per section, from --from's data",
        "--from <questions.json5>": "the whole page, from a list of questions (a Feature Set:  its sections and items)"
      }
    },
    {
      name: "round",
      usage: '<page> [--title "..."] [--description "..."] [--template feature-set] [--from <questions.json5>]',
      description:
        "ask the same question again:  the ONE page rewritten in place (from --from, else left to edit), the round " +
        "before folded at its bottom with what you sent;  never a second page (create refuses one);  " +
        "--template feature-set:  the page becomes a Feature Set, --from its sections and items",
      example: "epic ask round seo/pick-layout --from round2.json5",
      flags: {
        "--title <title>": "the page's title",
        "--description <text>": "what the page asks, under its title",
        "--template <name>": "feature-set:  turns an ordinary page into a Feature Set, at the same address",
        "--from <questions.json5>": "the new round's questions;  none:  the page stays as it is, to edit"
      }
    },
    {
      name: "show",
      usage: "<page> [--wait] [--timeout 8h]",
      description: "show the page in this session's VS Code side bar (the Details tab);  --wait:  then wait",
      example: "epic ask show seo/pick-layout --wait",
      flags: {
        "--wait": "then wait for the answer, as wait does",
        "--timeout <time>": "how long to wait:  8h (the default), 30m, 1h30m, or seconds"
      }
    },
    {
      name: "wait",
      usage: "<page> [--timeout 8h]",
      description:
        "wait until you send an answer, print it and exit 0 (timeout:  exit 2);  run it in the background:  " +
        "its exit wakes the session",
      example: "epic ask wait seo/pick-layout",
      flags: {
        "--timeout <time>": "how long to wait:  8h (the default), 30m, 1h30m, or seconds"
      }
    },
    {
      name: "answer",
      usage: "<page> [--round <n>]",
      description: "print the answer you already sent (exit 1 if none);  --round:  an earlier round's, as sent",
      example: "epic ask answer seo/pick-layout",
      flags: {
        "--round <n>": "an earlier round's answer, as it was sent"
      }
    },
    {
      name: "draft",
      usage: "<page>",
      description:
        "print what you typed on the page and hasn't sent (exit 1 if nothing);  run it before rewriting a page " +
        "he may have open",
      example: "epic ask draft seo/pick-layout",
      flags: {}
    },
    {
      name: "list",
      usage: "[<epic>]",
      description: "every details page, answered or waiting;  with an epic, only that epic's (epics/<epic>/details/)",
      example: "epic ask list seo",
      flags: {}
    },
    {
      name: "sweep",
      usage: "[--days 14]",
      description: "delete the scratch pages (and their answers) older than that;  never an epic's",
      example: "epic ask sweep --days 7",
      flags: {
        "--days <n>": "older than that many days (default 14)"
      }
    },
    {
      name: "fold",
      usage: "[--dry-run]",
      description:
        "once:  every epic's near-copies made before round (x-2, x-3 beside x) folded into their first page as its " +
        "rounds, their files merged and removed;  --dry-run:  only say what it would do",
      example: "epic ask fold --dry-run",
      flags: {
        "--dry-run": "only say what it would do"
      }
    }
  ],
  choices: [
    {
      name: "create",
      usage: '<slug> --rows <rows.json5> [--title "..."] [--epic <epic>] [--description "..."]',
      description:
        "make a choice page from its rows (a table of names Claude recommends, your call on each), and print its path",
      example: "epic choices create boolean-names --rows rows.json5 --epic seo",
      flags: {
        "--rows <rows.json5>": "the rows (required)",
        "--title <title>": "the page's title",
        "--epic <epic>": "in that epic's details/, kept;  else a scratch page",
        "--description <text>": "what the page asks, under its title"
      }
    },
    {
      name: "round",
      usage: '<page> --rows <rows.json5> [--title "..."] [--description "..."]',
      description:
        "ask the same question again:  the ONE page rewritten with the new rows, the round before folded at its " +
        "bottom with what you sent;  never a second page (create refuses one)",
      example: "epic choices round seo/boolean-names --rows round2.json5",
      flags: {
        "--rows <rows.json5>": "the new round's rows (required)",
        "--title <title>": "the page's title",
        "--description <text>": "what the page asks, under its title"
      }
    },
    {
      name: "show",
      usage: "<page> [--wait] [--timeout 8h]",
      description: "show the page in this session's VS Code side bar;  --wait:  then wait",
      example: "epic choices show seo/boolean-names --wait",
      flags: {
        "--wait": "then wait for the answer, as wait does",
        "--timeout <time>": "how long to wait:  8h (the default), 30m, 1h30m, or seconds"
      }
    },
    {
      name: "wait",
      usage: "<page> [--timeout 8h]",
      description:
        'wait until you press "Do it", print your answer and exit 0 (timeout:  exit 2);  run it in the background',
      example: "epic choices wait seo/boolean-names",
      flags: {
        "--timeout <time>": "how long to wait:  8h (the default), 30m, 1h30m, or seconds"
      }
    },
    {
      name: "answer",
      usage: "<page> [--round <n>]",
      description: "print the answer you already sent (exit 1 if none);  --round:  an earlier round's, as sent",
      example: "epic choices answer seo/boolean-names",
      flags: {
        "--round <n>": "an earlier round's answer, as it was sent"
      }
    },
    {
      name: "list",
      usage: "[<epic>]",
      description: "every choice page:  answered, draft or waiting;  with an epic, only that epic's",
      example: "epic choices list seo",
      flags: {}
    }
  ],
  comments: [
    {
      name: "list",
      usage: "[<epic>] [--all] [--json]",
      description:
        "every comment you left on a docs page, still waiting for Claude;  with an epic, only that epic's;  " +
        "--all:  taken and answered ones too",
      example: "epic comments list seo",
      flags: {
        "--all": "taken and answered ones too",
        "--json": "print them as JSON"
      }
    },
    {
      name: "wait",
      usage: "[<page>...] [--timeout 8h]",
      description:
        "wait until a comment starts waiting (on those pages, else on any), print it and exit 0;  run it in the " +
        "background",
      example: "epic comments wait guides/solid/solid-2.html",
      flags: {
        "--timeout <time>": "how long to wait:  8h (the default), 30m, 1h30m, or seconds"
      }
    },
    {
      name: "gather",
      usage: "[<page>... | --all] [--epic <epic>] [--json]",
      description: "the waiting comments (and new page notes) into the standing epic feedback, one phase per page",
      example: "epic comments gather guides/solid/solid-2.html",
      flags: {
        "--all": "every page's waiting comments",
        "--epic <epic>": "the epic to gather them into (default the standing feedback)",
        "--json": "print what was gathered as JSON"
      }
    },
    {
      name: "working",
      usage: "<page>#<id> on | off",
      description: 'Claude is thinking about the comment (on), or stopped:  its thread shows "Claude: thinking…"',
      example: "epic comments working guides/solid/solid-2.html#C3 on",
      flags: {}
    },
    {
      name: "answer",
      usage: "<page>#<id> --file <reply.html> [--commit <sha>]",
      description: "Claude's answer on the comment's thread;  --commit:  the commit it was built in",
      example: "epic comments answer guides/solid/solid-2.html#C3 --file reply.html",
      flags: {
        "--file <reply.html>": "the answer, as HTML (required)",
        "--commit <sha>": "the commit it was built in"
      }
    },
    {
      name: "delete",
      usage: "<page>#<id>",
      description:
        "take a comment off a docs page or an epic page (seo#C3), whatever its status;  only its writer's;  " +
        "one whose item is gone goes by itself",
      example: "epic comments delete language#C1",
      flags: {}
    }
  ],
  notes: [
    {
      name: "list",
      usage: "[<epic>] [--all] [--json]",
      description:
        "every new page note you left on a docs page;  with an epic, only on the pages it owns;  --all:  answered " +
        "and done ones too",
      example: "epic notes list seo",
      flags: {
        "--all": "answered and done ones too",
        "--json": "print them as JSON"
      }
    },
    {
      name: "answer",
      usage: "<page>#<id> --file <reply.html>",
      description: "Claude's reply under the note, which is then answered",
      example: "epic notes answer guides/solid/solid-2.html#n3 --file reply.html",
      flags: {
        "--file <reply.html>": "the reply, as HTML (required)"
      }
    },
    {
      name: "done",
      usage: "<page>#<id>",
      description: "the note is done:  nothing more to do for it",
      example: "epic notes done guides/solid/solid-2.html#n3",
      flags: {}
    }
  ],
  agents: [
    {
      name: "list",
      usage: "[--json] [--epic <epic>]",
      description: "the agents running now, one line each, oldest first (the default verb)",
      example: "epic agents",
      flags: {
        "--json": "print them as JSON",
        "--epic <epic>": "that epic's list (default this checkout's)"
      }
    },
    {
      name: "add",
      usage: '<name> "<task>" [--status "blocked on <name>"] [--task-id <id>] [--files <path,...>]',
      description: "an agent starting:  prints its full name, <epic>-<name>;  exit 1 if it's running already",
      example: 'epic agents add docstrings "docstrings in string.ts"',
      flags: {
        "--status <status>": 'active, or "blocked on <name>"',
        "--task-id <id>": "the id of the background task it runs as",
        "--files <paths>": "the files it will change, comma-separated:  claimed as it starts (claim)",
        "--epic <epic>": "that epic's list (default this checkout's)"
      }
    },
    {
      name: "claim",
      usage: "<name> <path...>",
      description:
        "the files an agent is changing (a file, a folder or a glob, from the checkout's root):  no other agent " +
        "claims them, and no merge moves them aside;  exit 1, naming the agent, if another has one already",
      example: "epic agents claim docstrings src/util/string.ts epic/src/components/__pack/",
      flags: {
        "--epic <epic>": "that epic's list (default this checkout's)"
      }
    },
    {
      name: "claims",
      usage: "[--json]",
      description: "every running agent's claimed files, one line each",
      example: "epic agents claims",
      flags: {
        "--json": "print them as JSON",
        "--epic <epic>": "that epic's list (default this checkout's)"
      }
    },
    {
      name: "set",
      usage: '<name> [--status active | "blocked on <name>"] [--task-id <id>] [--doing "<line>"]',
      description: "an agent's status, its task id, or the step it's at now",
      example: 'epic agents set docstrings --doing "running unit tests"',
      flags: {
        "--status <status>": 'active, or "blocked on <name>"',
        "--task-id <id>": "the id of the background task it runs as",
        "--doing <line>": 'its step right now, one line, shown in the page\'s agents panel ("" clears it)',
        "--epic <epic>": "that epic's list (default this checkout's)"
      }
    },
    {
      name: "done",
      usage: "<name> [--finished]",
      description: "an agent is back:  off the list;  a paused one stays, unless --finished",
      example: "epic agents done docstrings",
      flags: {
        "--finished": "a paused agent whose whole task did finish:  off the list, what was saved dropped",
        "--epic <epic>": "that epic's list (default this checkout's)"
      }
    },
    {
      name: "pause",
      usage: '<name> --next "<step>" [--item <id>] [--tests "<runs>"]',
      description:
        "an agent is stopped:  saved so any session can start it again (task, item, claimed and uncommitted files, " +
        "commits and whether merged, a merge left part way, the next step);  it keeps its claims",
      example: 'epic agents pause docstrings --item T7 --next "the last two files, then the tests"',
      flags: {
        "--next <step>": "what it does next, in words",
        "--item <id>": "the item or phase it's on (default:  the id in its task)",
        "--tests <runs>": "the test runs abandoned, to run again",
        "--epic <epic>": "that epic's list (default this checkout's)"
      }
    },
    {
      name: "resume",
      usage: "<name>",
      description:
        "a paused agent starts again:  prints its brief and clears what was saved, so once only;  " +
        "exit 1 while a pause is under way",
      example: "epic agents resume docstrings",
      flags: {
        "--epic <epic>": "that epic's list (default this checkout's)"
      }
    },
    {
      name: "last",
      usage: "<name>",
      description:
        "is this agent the last one of its epic still running?  exit 0 when no other is listed (it runs the full " +
        "test suite after merging), exit 1 listing the others",
      example: "epic agents last docstrings",
      flags: {
        "--epic <epic>": "that epic's list (default this checkout's)"
      }
    },
    {
      name: "wait",
      usage: "[--every <s>] [--max <s>] [--json]",
      description:
        "wait until you send an agent a note from the epic page (exit 0, printing it), or none is left running " +
        "(exit 3);  run it in the background",
      example: "epic agents wait",
      flags: {
        "--every <time>": "how often to look (default 2):  seconds, or 30s, 1m",
        "--max <time>": "how long to wait (default 3600):  seconds, or 1h, 2h30m",
        "--json": "print the notes as JSON",
        "--epic <epic>": "that epic's list (default this checkout's)"
      }
    },
    {
      name: "told",
      usage: "<name>",
      description: "your notes to the agent were passed on:  the page shows them told",
      example: "epic agents told docstrings",
      flags: {
        "--epic <epic>": "that epic's list (default this checkout's)"
      }
    }
  ],
  airplane: [
    {
      name: "status",
      usage: "[--json]",
      description: "airplane mode on or off, and since when (the default verb)",
      example: "epic airplane",
      flags: {
        "--json": "print it as JSON"
      }
    },
    {
      name: "on",
      usage: "",
      description: "turn airplane mode on:  everything you leave on the pages waits for /airplane land",
      example: "epic airplane on",
      flags: {
        "--json": "print the state as JSON"
      }
    },
    {
      name: "off",
      usage: "",
      description: "turn airplane mode off",
      example: "epic airplane off",
      flags: {
        "--json": "print the state as JSON"
      }
    },
    {
      name: "check",
      usage: "[--fix] [--json]",
      description: "is this laptop ready to fly?  exit 1 while anything isn't;  --fix:  fix what can be",
      example: "epic airplane check --fix",
      flags: {
        "--fix": "fix what can be",
        "--json": "print the checks as JSON"
      }
    },
    {
      name: "inbox",
      usage: "[--since <iso>] [--json]",
      description: "everything you left while flying, by place:  what /airplane land works through",
      example: "epic airplane inbox",
      flags: {
        "--since <iso>": "since then (default:  since airplane mode went on)",
        "--json": "print it as JSON"
      }
    }
  ],

  demo: [
    {
      name: "check",
      usage: "[--json]",
      description:
        "the staged demo (the default verb):  its step files are there, and nothing of an earlier run is left;  " +
        "exits 1 naming what's wrong",
      example: "epic demo check",
      flags: { "--json": "print the report as JSON" }
    },
    {
      name: "run",
      usage: "<step> [--quiet]",
      description:
        "run a step of the staged demo:  its commands on the real demo epic (in the main checkout), then what " +
        "Claude says;  a step by its number (03) or a word of its file's name (overview)",
      example: "epic demo run 02",
      flags: { "--quiet": "a rehearsal:  nothing shown in VS Code (its epic open and --show lines left out)" }
    },
    {
      name: "lines",
      usage: "[n]",
      description: "n silly working lines (4 by default), picked at random from the demo's silly-lines.txt",
      example: "epic demo lines 4",
      flags: {}
    },
    {
      name: "pause",
      usage: "[seconds]",
      description: "wait a moment between working lines (2 seconds by default, 30 at most)",
      example: "epic demo pause 2",
      flags: {}
    },
    {
      name: "wait",
      usage: "[--timeout 55m]",
      description:
        "wait for your Send or Accept on the demo page (an Accept goes at once, not after 5 minutes), take it in " +
        "(inbox apply), and print the step to run next;  run it in the background",
      example: "epic demo wait",
      flags: { "--timeout <time>": "how long to wait:  55m (the default), 1h, or seconds" }
    },
    {
      name: "next",
      usage: "",
      description: "the demo's next step, read from its page:  run 04, wait (your turn), or done",
      example: "epic demo next",
      flags: {}
    },
    {
      name: "overview",
      usage: "<step>",
      description: "write a step file's html blocks as the demo page's Overview:  its summary, then each numbered part",
      example: "epic demo overview 03",
      flags: {}
    },
    {
      name: "seen",
      usage: "",
      description: "mark the demo page's While you were out read, so it counts from now",
      example: "epic demo seen",
      flags: {}
    },
    {
      name: "reset",
      usage: "[--dry-run]",
      description:
        "delete the demo epic and everything it made (its page and files, its card, a worktree, branch or window " +
        "file named demo, the saved prompt), so it can run again;  never another epic",
      example: "epic demo reset --dry-run",
      flags: { "--dry-run": "only say what would go" }
    }
  ],

  focus: [
    {
      name: "status",
      usage: "[--json]",
      description: "focus mode on or off, since when and why (the default verb)",
      example: "epic focus status",
      flags: {
        "--json": "print it as JSON"
      }
    },
    {
      name: "on",
      usage: '[--why "..."] [--json]',
      description:
        "turn focus mode on (/focus):  each running epic session gets a TELL: line, keep building, ask nothing until /back",
      example: 'epic focus on --why "the demo"',
      flags: {
        "--why <text>": "what you're focusing on, said in each line",
        "--json": "print the state and the lines as JSON"
      }
    },
    {
      name: "off",
      usage: "[--json]",
      description:
        "turn focus mode off (/back):  each running epic session gets a TELL: line to post its status;  " +
        "the epics with no session and news, a line each",
      example: "epic focus off",
      flags: {
        "--json": "print the state, the lines and the idle epics as JSON"
      }
    },
    {
      name: "summary",
      usage: "[<epic>] [--since <time>] [--json]",
      description:
        "what happened on an epic since focus started:  waiting on you, merged, still running;  " +
        "no epic:  a line for each epic with news",
      example: "epic focus summary seo",
      flags: {
        "--since <time>": "since then (default:  when focus mode last went on)",
        "--json": "print it as JSON"
      }
    }
  ],

  fresh: [
    {
      name: "status",
      usage: "[--json]",
      description:
        "the sessions still waiting to go fresh (/epic fresh all), and why each waits;  during a pause (all --pause), " +
        "who is quiet and who is outstanding (the default verb)",
      example: "epic fresh status",
      flags: {
        "--json": "print them as JSON"
      }
    },
    {
      name: "all",
      usage: "[--pause] [--json]",
      description:
        "/epic fresh all:  every running epic session marked to go to a fresh session at its next clear moment " +
        "(no agents running, no question waiting, no prompt in the last 5 minutes), this one last;  a TELL: line " +
        "for each, and which go now and which later",
      example: "epic fresh all",
      flags: {
        "--pause":
          "pause first:  each session stops and saves its agents, then reports back here;  " +
          "run epic fresh all again, plain, once every one is quiet",
        "--json": "print the round, the lines and each session's state as JSON"
      }
    },
    {
      name: "quiet",
      usage: "",
      description:
        "during a pause:  this session has saved its agents and runs nothing;  prints the line that reports back;  " +
        "exit 1 while agents, tests or a merge of its own still run",
      example: "epic fresh quiet",
      flags: {}
    },
    {
      name: "wait",
      usage: "[--max <time>]",
      description:
        "during a pause:  wait until every session is quiet (exit 0);  when the time runs out, name who isn't " +
        "(exit 2), skipping nobody;  no pause:  exit 3;  run it in the background",
      example: "epic fresh wait",
      flags: {
        "--max <time>": "how long before it names who is outstanding (default 2m):  seconds, or 10m, 1h"
      }
    },
    {
      name: "cancel",
      usage: "[--json]",
      description: "call a pause off:  nobody goes fresh, and a TELL: line has each session restart its agents",
      example: "epic fresh cancel",
      flags: {
        "--json": "print the lines as JSON"
      }
    },
    {
      name: "later",
      usage: "<epic>",
      description:
        "/epic fresh while the epic's agents run:  this session goes fresh by itself once they're done, and starts " +
        "no new work meanwhile;  exit 1 when none runs (go now)",
      example: "epic fresh later seo",
      flags: {}
    },
    {
      name: "queued",
      usage: "<epic> [--json]",
      description:
        'the post-fresh list:  the epic\'s items queued "after the fresh", which the new session takes up first',
      example: "epic fresh queued seo",
      flags: {
        "--json": "print them as JSON"
      }
    },
    {
      name: "drop",
      usage: "[<session id>]",
      description:
        "a session no longer waits to go fresh, this one by default:  its epic window fresh was refused, or its " +
        "fresh later called off",
      example: "epic fresh drop",
      flags: {}
    }
  ],

  ////////////////
  // ## Worktrees, sessions, parked work, the epic repo:  this folder's classes
  ////////////////

  worktree: [
    {
      name: "list",
      usage: "[--json]",
      description: "every running session and the worktree, branch and folder it works in;  then idle worktrees",
      example: "epic worktree list",
      flags: {
        "--json": "print them as JSON"
      }
    },
    {
      name: "status",
      usage: "<name>",
      description: "JSON:  where a worktree, branch, epic page or session of that name stands",
      example: "epic worktree status seo",
      flags: {}
    },
    {
      name: "create",
      usage: "<name> [--from <branch>]",
      description:
        "make worktree <name> on branch <name>, from the local base branch, as Claude Code's EnterWorktree does " +
        "through the worktree hook, linked and installed, and print its folder:  for Codex or any agent with no " +
        "worktree hook, and for a helper (made from epic <epic>'s worktree as <epic>-<what>, it's cut from branch " +
        "<epic>);  reused when there already",
      example: "epic worktree create seo-spacing",
      flags: {
        "--from <branch>": "the branch to cut it from, not the base branch (a helper's:  its epic's, by itself)"
      }
    },
    {
      name: "path",
      usage: "<name>",
      description:
        "worktree <name>'s folder, absolute:  where it is (beside the repo, or the old .claude/worktrees), else " +
        "where a new one goes (sessions enter it by NAME, never by this path:  Claude Code would ask)",
      example: "epic worktree path seo",
      flags: {}
    },
    {
      name: "move",
      usage: "<name> | --idle [--dry-run] [--json]",
      description:
        "move a worktree from the old place (.claude/worktrees) beside the repo, its shared links and session " +
        "folder made again;  --idle:  every one no session works in (a busy one stays until its /epic done)",
      example: "epic worktree move --idle --dry-run",
      flags: {
        "--idle": "every one no session works in",
        "--dry-run": "only say what it would do",
        "--json": "print what it did as JSON"
      }
    },
    {
      name: "remove",
      usage: "<name | path> [--force]",
      description:
        "remove a worktree, its page and vite servers stopped FIRST, and its session-folder link;  not its branch " +
        "(git branch -d after);  --force:  git's, for one with changes",
      example: "epic worktree remove seo",
      flags: {
        "--force": "git's:  one with changes too",
        "--branches":
          "and its branch in each repo, when merged (git branch -d;  a merged pull request counts, where main takes only those)"
      }
    },
    {
      name: "repos",
      usage: "[<name>] [--json]",
      description:
        "each repo's checkout in epic <name>'s worktree (default:  the one this runs in):  its branch, what's " +
        "uncommitted, how far it's ahead of and behind its base branch",
      example: "epic worktree repos",
      flags: {
        "--json": "print them as JSON"
      }
    },
    {
      name: "merge-main",
      usage: "[--continue | --abort] [--as <agent>] [--json]",
      description:
        "merge main into this checkout's branch, regenerating the generated files both sides changed;  exit 1 " +
        "on other conflicts:  resolve, git add, then --continue;  one merge at a time on the machine (epic turns), " +
        "never moving aside a file another running agent claims (epic agents claim);  uncommitted files it doesn't " +
        "change are left alone, a merge then made in a temporary worktree, kept open on a conflict to settle there",
      example: "epic worktree merge-main --as docstrings",
      flags: {
        "--continue": "go on, once the conflicts are resolved and added (here, or in the temporary worktree it names)",
        "--abort": "drop the merge stopped on conflicts, and its temporary worktree;  nothing changes",
        "--as <agent>": "the agent merging:  its own claimed generated files may be moved aside",
        "--json": "print what it did as JSON"
      }
    },
    {
      name: "patch",
      usage: "[--all] [--dry-run] [--json]",
      description:
        "give this checkout the fixes its repo lists in .epic/config.json5's checkoutPatches that it doesn't have " +
        "yet:  a file copied from main and git-excluded, or a command run once;  --all:  main and every worktree;  " +
        "the session-start hook runs it by itself",
      example: "epic worktree patch --all --dry-run",
      flags: {
        "--all": "the main checkout and every worktree",
        "--dry-run": "only say what it would do",
        "--json": "print what it did as JSON"
      }
    }
  ],
  session: [
    {
      name: "list",
      usage: "[<words>...] [--all] [--limit <n>] [--json]",
      description: "this repo's saved sessions, newest first, matching every word (the default verb)",
      example: "epic session list --limit 3",
      flags: {
        "--all": "every project's sessions",
        "--limit <n>": "at most that many (default 15)",
        "--json": "print them as JSON"
      }
    },
    {
      name: "find",
      usage: "<name> [--json]",
      description: "the sessions titled <name>, or that worked in worktree <name>",
      example: "epic session find seo",
      flags: {
        "--json": "print them as JSON"
      }
    },
    {
      name: "open",
      usage: "<id prefix | title>",
      description: "open a session in the VS Code Claude panel:  the window it runs in, else this one",
      example: "epic session open 055da582",
      flags: {}
    },
    {
      name: "title",
      usage: "[<title>]",
      description: "this session's title;  with one, queued for its next prompt",
      example: 'epic session title "🚧 seo"',
      flags: {
        "--force": "queue it even when its tab seems to show it already"
      }
    },
    {
      name: "done",
      usage: "[<name>]",
      description: "mark finished work's sessions ✅:  this one, or every session of <name>",
      example: "epic session done seo",
      flags: {}
    },
    {
      name: "icons",
      usage: "[--dry-run]",
      description: "give every named session the icon its work's state calls for (🚧 📅 ✅ 🚨 ⏸️)",
      example: "epic session icons --dry-run",
      flags: {
        "--dry-run": "only say what it would do"
      }
    },
    {
      name: "retire",
      usage: "[--dry-run]",
      description:
        "title the old sessions an /epic fresh replaced 🗄️ <epic> (replaced):  each epic keeps its newest and running ones",
      example: "epic session retire --dry-run",
      flags: {
        "--dry-run": "only say what it would do"
      }
    },
    {
      name: "window",
      usage: "[<pid>]",
      description: "the VS Code window id a process runs in (default this session's)",
      example: "epic session window",
      flags: {}
    },
    {
      name: "transcript",
      usage: "<id prefix> [--json]",
      description: "another session's prompts, last reply and the question it's waiting on",
      example: "epic session transcript 055da582",
      flags: {
        "--json": "print it as JSON"
      }
    },
    {
      name: "listen",
      usage: "[--json] [--monitor <pid>]",
      description:
        "one look at this session's epic page for it:  listen, say what's waiting (the plugin's monitor runs it)",
      example: "epic session listen",
      flags: {
        "--json": "print the look as JSON",
        "--monitor <pid>": "the inbox poller's process:  the listener's place is held while it runs"
      }
    }
  ],
  park: [
    {
      name: "list",
      usage: "",
      description: "JSON:  every parked worktree's PARKED note:  its state and where it stopped",
      example: "epic park list",
      flags: {}
    },
    {
      name: "candidates",
      usage: "",
      description: "JSON:  what /wait-for ? offers:  unfinished worktrees and epics, running sessions",
      example: "epic park candidates",
      flags: {}
    },
    {
      name: "wait",
      usage: "<name> [--every <seconds>] [--max <seconds>]",
      description:
        "poll until <name> finishes, then print its status;  exit 0 finished, 2 time's up (run it again), 3 " +
        "nothing by that name",
      example: "epic park wait seo --every 60",
      flags: {
        "--every <time>": "how often to look (default 60):  seconds, or 30s, 2m",
        "--max <time>": "how long to wait (default 7140):  seconds, or 1h, 2h"
      }
    }
  ],
  shared: [
    {
      name: "status",
      usage: "[--json]",
      description: "each checkout's links, and the epic repo's uncommitted files and last commit (the default verb)",
      example: "epic shared status",
      flags: {
        "--json": "print it as JSON"
      }
    },
    {
      name: "init",
      usage: "[--import]",
      description: "create the epic repo;  --import copies this checkout's folders in",
      example: "epic shared init --import",
      flags: {
        "--import": "copy this checkout's folders in"
      }
    },
    {
      name: "link",
      usage: "[--all]",
      description: "link this checkout's shared folders (--all:  every checkout's)",
      example: "epic shared link",
      flags: {
        "--all": "every checkout's"
      }
    },
    {
      name: "commit",
      usage: "[--session <id>] [--quiet]",
      description:
        "commit whatever changed in the epic repo, one commit per epic, guide or folder (every turn);  then sync, " +
        "when the config names the epic repo's remote (contentRemote)",
      example: "epic shared commit --quiet",
      flags: {
        "--session <id>": "the session whose turn swept them up",
        "--quiet": "print nothing"
      }
    },
    {
      name: "sync",
      usage: "[--session <id>] [--quiet]",
      description:
        "commit, then pull (rebasing), give ids two people both made the next free number on this side, and push:  " +
        "what every turn does, by hand;  needs contentRemote in .epic/config.json5",
      example: "epic shared sync",
      flags: {
        "--session <id>": "the session whose turn swept them up",
        "--quiet": "print nothing"
      }
    },
    {
      name: "migrate",
      usage: "<worktree> [--dry-run] [--json]",
      description: "move a worktree cut before the cutover onto the epic repo",
      example: "epic shared migrate seo --dry-run",
      flags: {
        "--dry-run": "only say what it would do",
        "--json": "print the report as JSON"
      }
    }
  ],

  ////////////////
  // ## Windows and the page server:  scripts passed through
  ////////////////

  window: [
    {
      name: "init",
      usage: "",
      description: "write each package's missing window file, and bring every window file up to date",
      example: "epic window init",
      flags: {}
    },
    {
      name: "move",
      usage: "[--dry-run]",
      description:
        "carry the window files once from the main checkout's workspaces/ to the windows folder " +
        "(epic config windowsFolder), each folder path rewritten;  the old files are kept",
      example: "epic window move --dry-run",
      flags: {
        "--dry-run": "only say what it would do"
      }
    },
    {
      name: "which",
      usage: "",
      description: "this session's VS Code window:  pid, workspace file, folders",
      example: "epic window which",
      flags: {}
    },
    {
      name: "add",
      usage: "<path> [--name <name>]",
      description: "add a folder to the window (never a worktree's:  see the root AGENTS.md)",
      example: "epic window add ../other --name other",
      flags: {
        "--name <name>": "the folder's name in the window"
      }
    },
    {
      name: "remove",
      usage: "<path>",
      description: "remove that folder again",
      example: "epic window remove ../other",
      flags: {}
    },
    {
      name: "show",
      usage: "<file> [--hash <id>] [--review]",
      description:
        "show an .html page in the window's side bar, in the tab its kind says:  a details or choice page in Details, any other in Review",
      example: "epic window show epics/seo/seo.plan.html --review",
      flags: {
        "--hash <id>": "land on that id",
        "--review": "kept for old scripts:  every page but a details or choice page shows in the Review tab"
      }
    },
    {
      name: "reload",
      usage: "[--details]",
      description: "rebuild the side bar's Review view from scratch, at the page it shows",
      example: "epic window reload --details",
      flags: {
        "--details": "the Details tab's view instead",
        "--review": "kept for old scripts:  the Review tab's view, the default"
      }
    },
    {
      name: "open",
      usage: "<name> [--pkg <pkg>] [--color <look>] [--no-open]",
      description: "open worktree <name> in a new window (--no-open:  only write its window file)",
      example: "epic window open seo --color purple",
      flags: {
        "--pkg <pkg>": "the window it's made from (default this one)",
        "--color <look>": "its look (epic window color lists them)",
        "--no-open": "only write its window file"
      }
    },
    {
      name: "launch",
      usage: "<name> [--pkg <pkg>] [--color <look>] [--prompt <text>] [--move]",
      description:
        "wake epic <name>:  its running session, else a NEW one in its open window (look untouched), else make " +
        "worktree <name> if needed, open its window, a NEW session there;  --move:  THIS session goes there instead",
      example: 'epic window launch seo --prompt "/epic request seo r3"',
      flags: {
        "--pkg <pkg>": "the window it's made from (default this one)",
        "--color <look>": "its look (epic window color lists them)",
        "--prompt <text>": "what's typed into the session (default /epic <name>)",
        "--move": "THIS session goes there instead"
      }
    },
    {
      name: "close",
      usage: "<name>",
      description: "close that window, delete its file",
      example: "epic window close seo",
      flags: {}
    },
    {
      name: "handoff",
      usage: "<name> [--back] [--prompt <text>]",
      description: "move this session to <name>'s window when this turn ends",
      example: "epic window handoff seo --prompt continue",
      flags: {
        "--back": "back to the window it came from",
        "--prompt <text>": "what's typed into it there"
      }
    },
    {
      name: "fresh",
      usage: "<epic> [--force]",
      description:
        "hand <epic> to a NEW session in this window when this turn ends, /epic resume <epic> typed in, this tab " +
        "closed (/epic fresh);  refused while the epic's agents run",
      example: "epic window fresh seo",
      flags: {
        "--force": "even with the epic's agents running (closing this tab cuts them off)"
      }
    },
    {
      name: "resume",
      usage: "<record> [--title <title>]...",
      description: "the move itself:  the Stop hook runs it",
      example: "epic window resume ~/.spell-epic/windows/handoffs/<id>.json",
      flags: {
        "--title <title>": "a title its old tab may show, to close it by;  once per title"
      }
    },
    {
      name: "should-stay",
      usage: "[--epic] [--json]",
      description: "stay in this window when isolating, or move?  recommend stay|window, and why",
      example: "epic window should-stay --epic",
      flags: {
        "--epic": "isolating for an epic",
        "--json": "print the advice as JSON"
      }
    },
    {
      name: "hooks",
      usage: "[--again <command>]",
      description:
        "do this session's hooks run?  The skills ask before a worktree is made:  exits 1 with the fix " +
        "(/reload-plugins, then <command> again) when they don't;  under Codex, nothing to check",
      example: 'epic window hooks --again "/epic seo"',
      flags: {
        "--again <command>": "the command the fix says to type again (default:  the same command)"
      }
    },
    {
      name: "color",
      usage: "[<look>]",
      description: "give this window a look, Tomorrow Night Blue's in a hue;  no look:  list them",
      example: "epic window color purple",
      flags: {}
    },
    {
      name: "stay",
      usage: "<name> | --end",
      description: "a session staying here for worktree <name>:  title and tint the window;  --end puts both back",
      example: "epic window stay seo",
      flags: {
        "--end": "put the window's title and tint back"
      }
    }
  ],
  server: [
    {
      name: "serve",
      usage: "[--port <n>]",
      description: "run this checkout's page server in the foreground, until Ctrl-C",
      example: "epic server serve",
      flags: {
        "--port <n>": "the port to try first",
        "--root <dir>": "the kit (default the one this runs in)",
        "--spaces <dir>": "where people's spaces are kept"
      }
    },
    {
      name: "start",
      usage: "[--all] [--port <n>]",
      description: "start it in the background if it isn't running;  --all:  every web server (editor, Spell UI too)",
      example: "epic server start --all",
      flags: {
        "--all": "every web server:  the page server, the editor, Spell UI",
        "--port <n>": "the port to try first",
        "--root <dir>": "the kit (default the one this runs in)",
        "--spaces <dir>": "where people's spaces are kept"
      }
    },
    {
      name: "ensure",
      usage: "[--port <n>]",
      description: "start it in the background if it isn't running, and print where it is",
      example: "epic server ensure",
      flags: {
        "--port <n>": "the port to try first",
        "--root <dir>": "the kit (default the one this runs in)",
        "--spaces <dir>": "where people's spaces are kept"
      }
    },
    {
      name: "stop",
      usage: "",
      description: "stop it",
      example: "epic server stop",
      flags: {
        "--root <dir>": "the kit (default the one this runs in)"
      }
    },
    {
      name: "status",
      usage: "",
      description: "JSON:  where it runs;  exit 1 when it isn't",
      example: "epic server status",
      flags: {
        "--root <dir>": "the kit (default the one this runs in)"
      }
    },
    {
      name: "url",
      usage: "<file>",
      description: "ensure it runs, then print the URL that serves <file>",
      example: "epic server url epics/seo/seo.plan.html",
      flags: {
        "--port <n>": "the port to try first",
        "--root <dir>": "the kit (default the one this runs in)",
        "--spaces <dir>": "where people's spaces are kept"
      }
    },
    {
      name: "prune",
      usage: "[--dry-run]",
      description:
        "stop the page and vite servers whose checkout is gone (a removal stops its own first;  every session's " +
        "start runs this, hourly)",
      example: "epic server prune --dry-run",
      flags: {
        "--dry-run": "only say which",
        "--root <dir>": "the kit (default the one this runs in)"
      }
    }
  ],
  servers: [
    {
      name: "restart",
      usage: "[<server>] [--repo <name>]",
      description:
        "another name for spell server restart:  Spell's server keeper restarts a main checkout's server (page-server, editor, or a name spell keeper add registered)",
      example: "epic servers restart editor",
      flags: {
        "--repo <name>": "which repo's main checkout (default:  the one this checkout is of, else the hub's default)"
      }
    },
    {
      name: "start",
      usage: "[<server>] [--repo <name>]",
      description:
        "another name for spell server start:  in a main checkout, the keeper starts it, one stopped by hand too",
      example: "epic servers start page-server",
      flags: {
        "--repo <name>": "which repo's main checkout (default:  the one this checkout is of, else the hub's default)"
      }
    },
    {
      name: "stop",
      usage: "[<server>] [--repo <name>]",
      description:
        "another name for spell server stop:  in a main checkout, the keeper stops it and leaves it stopped until a start",
      example: "epic servers stop page-server",
      flags: {
        "--repo <name>": "which repo's main checkout (default:  the one this checkout is of, else the hub's default)"
      }
    },
    {
      name: "status",
      usage: "[<server>] [--repo <name>] [--watch]",
      description:
        "another name for spell server status:  the page server's details, a server's line, or (--watch) every server",
      example: "epic servers status editor",
      flags: {
        "--repo <name>": "which repo's main checkout (default:  the one this checkout is of, else the hub's default)",
        "--watch": "every server in a table, redrawn until Ctrl-C"
      }
    }
  ],
  hub: [
    {
      name: "serve",
      usage: "[--port <n>]",
      description: "run the machine's epic server in the foreground, until Ctrl-C",
      example: "epic hub serve",
      flags: {
        "--port <n>": "the port to try first"
      }
    },
    {
      name: "start",
      usage: "[--port <n>]",
      description: "start it in the background if it isn't running",
      example: "epic hub start",
      flags: {
        "--port <n>": "the port to try first"
      }
    },
    {
      name: "ensure",
      usage: "[--port <n>]",
      description:
        "start it in the background if it isn't running (restarted when its code or repos changed), and print where it is",
      example: "epic hub ensure",
      flags: {
        "--port <n>": "the port to try first"
      }
    },
    {
      name: "stop",
      usage: "",
      description: "stop it",
      example: "epic hub stop",
      flags: {}
    },
    {
      name: "status",
      usage: "",
      description: "JSON:  where it runs and what it serves;  exit 1 when it isn't running",
      example: "epic hub status",
      flags: {}
    },
    {
      name: "kick",
      usage: "",
      description:
        "ensure it runs, then have its server keeper look at every server now:  what each session's start runs (epic-engine P82)",
      example: "epic hub kick",
      flags: {
        "--port <n>": "the port to try first"
      }
    },
    {
      name: "url",
      usage: "<file>",
      description: "ensure it runs, then print the URL that serves <file>, a page in a registered repo's content",
      example: "epic hub url epics/seo/seo.plan.html",
      flags: {
        "--port <n>": "the port to try first"
      }
    }
  ],
  repos: [
    {
      name: "add",
      usage: "[<checkout>] [--name <name>] [--default]",
      description:
        "register the repo <checkout> is in (default:  this one) for the epic server;  --default:  served at /",
      example: "epic repos add ~/www/spell-app/spell-app --default",
      flags: {
        "--name <name>": "its name in the URL, /r/<name>/ (default its folder's)",
        "--default": "served at / too"
      }
    },
    {
      name: "list",
      usage: "[--json]",
      description: "every registered repo:  its URL prefix, checkout and epic folder",
      example: "epic repos list",
      flags: {
        "--json": "print them as JSON"
      }
    },
    {
      name: "remove",
      usage: "<name>",
      description: "unregister a repo",
      example: "epic repos remove spell-app",
      flags: {}
    },
    {
      name: "default",
      usage: "<name>",
      description: "serve that repo at / (every repo is at /r/<name>/ too)",
      example: "epic repos default spell-app",
      flags: {}
    }
  ],
  turns: [
    {
      name: "run",
      usage: "<kind> [--stall <minutes>] -- <command> [args...]",
      description:
        "run a command in its turn:  one of each kind at a time on this machine (a full test run:  test);  " +
        "waits, saying who has the turn;  epic merge and merge-main take the merge turn by themselves;  " +
        "a command silent and idle (no output, next to no CPU in its whole process tree) for the stall window " +
        "is stopped, saying where it was, and the turn freed (exit 1)",
      example: "epic turns run test -- yarn test",
      flags: {
        "--stall <minutes>": "the stall window:  10 by default (SPELL_EPIC_TURN_STALL sets it too);  0 never stops it"
      }
    },
    {
      name: "stop",
      usage: "<kind>",
      description:
        "stop this session's own runs of that kind, held or waiting, and free the turn (tests abandoned for a pause);  " +
        "never another session's, and never a merge",
      example: "epic turns stop test",
      flags: {}
    },
    {
      name: "list",
      usage: "",
      description:
        "the turns taken now:  each kind's holder, since when, and whether it's longer than usual or stalled " +
        "(the default verb)",
      example: "epic turns list",
      flags: {}
    }
  ],
  guides: [
    {
      name: "list",
      usage: "[--json]",
      description:
        "every guide and where it is:  code (the repo's guidesFolder), plugin (the epic plugin's own, epic/guides/), " +
        "epic (the epic folder's guides/), or both (moved on a branch not merged yet);  the default verb",
      example: "epic guides list",
      flags: {
        "--json": "print it as JSON"
      }
    },
    {
      name: "move",
      usage: "<page | SAGA:/id>... [--plugin] [--dry-run]",
      description:
        "copy guides from the epic folder into the checkout's guides folder, at the same path, with their twins, " +
        "pictures and experiments (not their comments), for the branch to commit;  the epic folder keeps its copy " +
        "until the branch merges into main",
      example: "epic guides move guides/data/data.html",
      flags: {
        "--plugin":
          "into the epic plugin's own guides folder (epic/guides/) instead:  a guide about the epic tooling, shipped " +
          "with the plugin and read in VS Code's Epic Docs tab",
        "--dry-run": "copy nothing:  say what it would"
      }
    },
    {
      name: "prune",
      usage: "[--dry-run]",
      description:
        "in the main checkout:  delete the epic folder's copy of every file main's guides folder tracks, so the " +
        "code's is the one copy;  epic merge runs it after each merge",
      example: "epic guides prune --dry-run",
      flags: {
        "--dry-run": "delete nothing:  say what it would"
      }
    },
    {
      name: "index",
      usage: "",
      description:
        "write the shipped guides' list, guides.json5 in the guides folder, from each guide's metas (spell-audience, " +
        "spell-topic, spell-start-here):  what the Spell app's Guides page reads",
      example: "epic guides index",
      flags: {}
    },
    {
      name: "check",
      usage: "",
      description:
        "check the shipped guides stand on their own:  no link into the epic repo, no command or file they name " +
        "that isn't there, their list up to date;  exit 1 naming each problem",
      example: "epic guides check",
      flags: {}
    }
  ],
  turn: [
    {
      name: "end",
      usage: "[--session <id>] [--quiet]",
      description:
        "end an agent's turn:  commit the shared plans, then sync them with the team's epic repo (contentRemote);  " +
        "what Claude's and Codex's end-of-turn hooks run, for any agent to run by hand;  quiet with nothing to do",
      example: "epic turn end",
      flags: {
        "--session <id>": "the session whose turn it was (a commit trailer)",
        "--quiet": "print nothing"
      }
    }
  ],
  skills: [
    {
      name: "check",
      usage: "[--json]",
      description:
        "check the epic plugin's skills hold for Claude Code and Codex alike:  each step naming a Claude-only tool " +
        "(the question modal, background agents, the worktree tools ...) has an In Codex: line beside it, each " +
        "Claude-only skill its agents/openai.yaml, and the descriptions fit Codex's list;  exits 1 on a problem",
      example: "epic skills check",
      flags: { "--json": "print the report as JSON" }
    }
  ],
  plugin: [
    {
      name: "install",
      usage: "[--codex] [--kit <folder>] [--dry-run] [--json]",
      description:
        "install the epic plugin in Claude Code as epic@spell, run in place from the kit's epic/ (from npm:  the " +
        "spell-epic package beside spell, its marketplace from GitHub):  the old " +
        "spell-epic@spell-epic taken out, the marketplace spell added, the cache, skill and epic links made;  " +
        "--codex:  for Codex instead, its hooks in ~/.codex/hooks.json, its skills linked in ~/.agents/skills, " +
        "the designer and coherence as Codex agents (~/.codex/agents) and epic on your PATH;  safe to run again",
      example: "epic plugin install --codex --dry-run",
      flags: {
        "--codex": "set it up for Codex:  the end-of-turn and session-start hooks, the skills and the custom agents",
        "--kit <folder>": "the kit's checkout to install from (default this code's main checkout, ~/www/spell)",
        "--dry-run": "only say what it would change",
        "--json": "print the report as JSON"
      }
    }
  ],
  pages: [
    {
      name: "index",
      usage: "",
      description:
        "write the home page's area cards and each area's list page (epics, guides, sagas ...);  a missing one is made",
      example: "epic pages index",
      flags: {}
    },
    {
      name: "update",
      usage: "[--skip-ui-build] [--no-check]",
      description: "check the docs pages against their template:  sections, links, the engine's assets",
      example: "epic pages update --skip-ui-build",
      flags: {
        "--skip-ui-build": "reuse Spell UI's last build (the bundle is still rebuilt)",
        "--no-check": "skip the browser checks"
      }
    },
    {
      name: "create",
      usage: '<kind> <page> --title "..." [--dry-run]',
      description:
        "make a page from a template (durable, ...), at the right depth, and list it on its area's page;  " +
        "--dry-run:  say which template and page, write nothing",
      example: 'epic pages create durable guides/greet.html --title "How greet() works"',
      flags: {
        "--title <title>": "the page's title",
        "--description <text>": "the page's description",
        "--dry-run": "say which template and page, write nothing"
      }
    },
    {
      name: "template",
      usage: "[<name>]",
      description:
        "where a template is (spell-epic's templates/, the repo's own first:  repoTemplates);  " +
        "no name:  the templates folders",
      example: "epic pages template epics/plan-doc.md",
      flags: {}
    },
    {
      name: "open",
      usage: "[<page>] [--vs | --review]",
      description:
        "show a page in Chrome, or in VS Code's side bar (--vs), in the tab its kind says:  a details or choice page in Details, any other in Review",
      example: "epic pages open epics/seo/seo.plan.html --review",
      flags: {
        "--vs": "in VS Code's side bar",
        "--review": "in the side bar (as --vs):  every page but a details or choice page shows in its Review tab"
      }
    },
    {
      name: "link",
      usage: '<page> [--hash <id>] [--text "..."] [--review] [--show]',
      description: "print a page's links for a reply:  the side bar's and the browser's;  --show:  show it too",
      example: "epic pages link epics/seo/seo.plan.html --hash p1 --review",
      flags: {
        "--hash <id>": "a link to that id",
        "--text <text>": "the link's words",
        "--review": "the side bar's link opens the Review tab",
        "--show": "show the page too"
      }
    },
    {
      name: "fuss",
      usage: "<path>... | --branch",
      description: "check the writing of pages and comments against the house rules",
      example: "epic pages fuss --branch",
      flags: {
        "--branch": "the files this branch changed",
        "--json": "print the misses as JSON"
      }
    },
    {
      name: "voice",
      usage: "[<page>...] [--voice <name>] [--done <page>...] [--all] [--json]",
      description:
        "the guides a voice still has to go over (none named:  every guide), and the voice's file;  " +
        "--done:  stamp guides as gone over",
      example: "epic pages voice --done guides/server.html",
      flags: {
        "--voice <name>": "that voice (default the one guides are written in)",
        "--done": "stamp the pages named as gone over",
        "--all": "the guides gone over too",
        "--json": "print the list as JSON"
      }
    },
    {
      name: "offline",
      usage: "[<page>...]",
      description: "what the docs pages load from the internet, for airplane mode",
      example: "epic pages offline",
      flags: {
        "--fix": "point the pages at the local copy first",
        "--json": "print what's left as JSON"
      }
    },
    {
      name: "shots",
      usage:
        "<page | URL> [--out <dir>] [--base <url>] [--full] [--scroll <px | selector>] [--hover <selector>] [--click <selector>]",
      description:
        "the designer review's screenshots:  a page at desk, mid and phone width, light and dark, and the states " +
        "asked for;  a JSON summary last (/designer)",
      example: "epic pages shots guides/changelog.html --full --out /tmp/designer",
      flags: {
        "--out <dir>": "where the shots go (default a temp folder)",
        "--base <url>": "the page server to load a page from",
        "--full": "the whole page at desk and phone width, in slices",
        "--scroll <where>": "desk and phone, scrolled that far down or to that selector;  again for more",
        "--hover <selector>": "desk, the pointer over it;  again for more",
        "--click <selector>": "desk, after clicking it;  again for more"
      }
    },
    {
      name: "clips",
      usage:
        "<url | path>... [--base <url>] [--pages <file.json>] [--only <name>] [--no-states] [--dark] [--width <px>] " +
        "[--height <px>] [--parallel <n>] [--shots <dir>]",
      description:
        "fail on any border, focus ring or ring shadow a box round it cuts off, on any pages:  at rest, then each " +
        "control in view focused and hovered;  run it on every UI change before merging, against your own server",
      example: "epic pages clips /docs/ /settings --base http://localhost:5173 --no-states",
      flags: {
        "--base <url>": "the server a path is on",
        "--pages <file>": "a JSON list of { name, path }:  a site's pages",
        "--only <name>": "only the pages whose name has this text;  again for more",
        "--no-states": "at rest only, no focus or hover sweep:  a few seconds a page",
        "--dark": "the dark colour scheme",
        "--width <px>": "the window's width (1440)",
        "--height <px>": "the window's height (900)",
        "--parallel <n>": "pages checked at once (4)",
        "--timeout <s>": "the most a page may take, all told (240)",
        "--budget <s>": "the most a page's reads are waited on before it's checked as drawn (60)",
        "--shots <dir>": "a screenshot of each page, as checked"
      }
    },
    {
      name: "publish",
      usage: "<page> --site <url> [--as <handle>] [--dry-run] [--no-link] [--json]",
      description:
        "publish one guide to AT Protocol, as a Standard.site document in your atmosphere account:  its title, " +
        "description and address, linking back to the page;  then its head points at the record.  Signs in with an " +
        "app password, $ATMOSPHERE_APP_PASSWORD;  publishing again updates the one record",
      example:
        "epic pages publish guides/atmosphere/spaces-and-spell.html --site https://spell.example --as owen.bsky.social",
      flags: {
        "--site <url>": "where the guides are on the web, https://  (else $SPELL_GUIDES_SITE)",
        "--as <handle>": "the atmosphere account, a handle or DID (else $ATMOSPHERE_HANDLE)",
        "--dry-run": "say the record, sign in to nothing, write nothing",
        "--no-link": "leave the page's head alone",
        "--json": "print what it did as JSON"
      }
    }
  ]
}

/**
 * A group of `epic`'s verbs:
 * - a docs tool or script passed through:
 *   `ask`, `choices`, `comments`, `notes`, `agents`, `airplane`, `window`, `server`
 * - a class of this folder:  `worktree` (`Worktrees`), `session` (`Sessions`), `park` (`Parking`), `shared` (`Shared`),
 *   `servers` (`Servers`), `hub` (`Hub`), `repo` (`Repos`), `turns` (`Turns`), `turn` (`TurnEnd`), `skills` (`SkillsCheck`),
 *   `plugin` (`PluginInstall`)
 * - the docs pages' tools:  `pages` (`EpicTools.runPages()`)
 * - the `epic` tool's, every epic at once:  `focus` (`FocusCommands`, epic `epic-engine` T93), `fresh`
 *   (`FreshCommands`, T113)
 * - the staged demo:  `demo` (`StagedDemo`, epic `epic-engine` P77)
 */
export type GroupName =
  | "ask"
  | "choices"
  | "comments"
  | "notes"
  | "agents"
  | "airplane"
  | "focus"
  | "fresh"
  | "demo"
  | "worktree"
  | "session"
  | "park"
  | "shared"
  | "window"
  | "server"
  | "servers"
  | "hub"
  | "repos"
  | "turns"
  | "turn"
  | "guides"
  | "skills"
  | "plugin"
  | "pages"

/** One verb of a group, for its help:  `epic <group> <name> <usage>`, what it does, a whole command line. */
export type GroupVerb = {
  /** the verb:  `create` */
  name: string
  /** its arguments:  `<slug> [--epic <epic>]` */
  usage: string
  /** what it does, for the person running it */
  description: string
  /** a whole command line:  `epic ask create pick-layout --epic seo` */
  example: string
  /** its flags:  listed in its help, and the only ones it takes (`VerbFlags`) */
  flags: VerbFlags
}

/**
 * A verb's flags:  each as commander writes one, to what it does.
 * - `--json`:  a switch;  `--epic <epic>`:  takes a value;  `--standing [on|off]`:  a value or none
 * - its help lists them (`Options:`), and any other `--flag` is refused before it runs (`EpicProgram`)
 */
export type VerbFlags = Record<string, string>

////////////////
// ## The verbs of no group
////////////////

/** A wait's time, as every `--timeout` takes one (`duration()`). */
const TIME = "8h, 30m, 1h30m, or seconds"

/**
 * The flags of each verb of no group (`epic summary`, `epic send` ...), by verb:  as `GroupVerb.flags`.
 * - an epic page's verbs take `--here` too, unlisted:  accepted and ignored, for old callers (`EpicProgram.page()`)
 */
export const VERB_FLAGS: Record<string, VerbFlags> = {
  // requests from other sessions (`Requests`)
  send: {
    "--text <words>": "your words, verbatim",
    "--file <file>": "his words, from a file",
    "--images <n>": "how many of the images he pasted last to keep (default none)",
    "--context <text>": "what he was looking at:  a page, a file, an item",
    "--from <session>": "the sending session's id (default this one)",
    "--json": "print what was sent, and to whom, as JSON"
  },
  requests: { "--json": "print them as JSON" },
  file: {
    "--file <html>": "the request as HTML, with --from:  in place of its own words",
    "--from <who>": "who sent it, with --file"
  },
  home: {},
  merge: {
    "--ditch": "move up to 3 hand-made stray files aside too, once you say so",
    "--as <agent>": "the agent merging:  its own claimed files never block taking main in",
    "--continue": "go on, once main's conflicts are settled and added in the merge kept open for them",
    "--abort": "drop that merge, changing nothing"
  },

  // an epic page:  making and reading (the `epic` tool's)
  create: {
    "--title <title>": "the page's title (default the name, title-cased)",
    "--prompt <text>": "the prompt that started it",
    "--prompt-file <file>": "the prompt, from a file",
    "--future": "an idea for later, not planned yet",
    "--saga <id>": "the saga it serves",
    "--stage <stage>": "the stage it starts in:  overview (the default), phases or building"
  },
  stage: {},
  rename: {},
  complete: {},
  delete: {},
  change: { "--for <item>": "the item of the change marks that name none" },
  list: { "--json": "print them as JSON" },
  summary: { "--json": "print it as JSON", "--all": "list finished phases and grey items too, not only counted" },
  stale: {
    "--json": "print them as JSON",
    "--underway": "the open items whose Underway card went stale, and whether their work is on main (T78)",
    "--apply":
      "with --underway:  on main => fixed (grey if Claude found it, else for your review);  else a Stale card, once",
    "--hours <n>": "with --underway:  how old an Underway card must be (default 3)",
    "--quiet": "with --apply:  say nothing when nothing changed"
  },
  hush: {
    "--dryrun": "print the table (id, colour, age, hush or keep, why) and change nothing",
    "--json": "print the calls as JSON",
    "--model <model>": "the judge's model (default sonnet)"
  },
  "close-all": {
    "--dryrun": "print the ids it would close, and change nothing"
  },
  badges: {
    "--json": "list:  print the scores, badges and what would close as JSON",
    "--model <model>": "score:  the judge's model (default sonnet)",
    "--care <n>": "set:  care, 0 to 100, how likely you want it",
    "--doubt <n>": "set:  doubt, 0 to 100, how likely it's transient, done already or overtaken",
    "--severe <yes|no>": "set:  an issue blocks or loses work;  a judgement call changes what you said",
    "--your-call <yes|no>": "set:  only you can decide it, OK it or test it",
    "--as <why>": "close:  what a recheck found:  vanished, moot, duplicate or declined",
    "--why <text>": "set, close:  why, in one line"
  },
  summaries: { "--all": "every phase and grey item, as summary --all" },
  items: {
    "--section <section>": "only that section:  questions, judgements, todos, issues or tests",
    "--filter <filter>": "unreviewed (the default), open, reviewed, queued or all",
    "--json": "print them as JSON",
    "--all": "grey items too (limits, handled, canceled):  left out and counted without it",
    "--spec <file>": "write the review's item picker there:  a details page's questions"
  },
  docs: { "--json": "print them as JSON" },
  decisions: { "--json": "print them as JSON" },
  owns: { "--json": "print them as JSON" },
  open: { "--review": "kept for old scripts:  an epic page always shows in the Review tab" },
  lint: {
    "--no-browser": "skip the browser check",
    "--links": "fail on its links' problems too",
    "--fix": "finish status cards left underway on finished items (I355)"
  },

  // an epic page:  phases
  "add-phase": {
    "--symptom <html>": "what's wrong:  one line",
    "--changes <html>": "what changes:  two or three lines",
    "--goal <html>": "its goal",
    "--plan <html>": "Claude's build plan, which waits for your Accept",
    "--files <html>": "the files it touches",
    "--verify <html>": "how it's checked",
    "--estimate <time>": "its estimate, e.g. 1-2h",
    "--after <phase>": "right after that phase:  --after 11 makes it P12",
    "--before <phase>": "in that phase's place:  --before 4 makes it P4"
  },
  update: {
    "--quiet": "a noted card:  leaves the item's change stamp alone",
    "--symptom <html>": "a phase's symptom",
    "--changes <html>": "a phase's changes",
    "--goal <html>": "a phase's goal",
    "--plan <html>": "a phase's build plan, waiting for your Accept",
    "--choices <html>": "a phase's own option sets, <epic-choices> (its Choices field)",
    "--accepted": "with --plan:  written accepted, your comments on your Accept folded in (no second Accept)",
    "--files <html>": "a phase's files",
    "--verify <html>": "how a phase is checked",
    "--estimate <time>": "a phase's estimate, e.g. 1-2h",
    "--title <title>": "a phase's or an item's new title:  links that say the old one follow",
    "--html": "the title is HTML",
    "--title-ok": "with --title:  keep the new title as it is, not read cold first (T123)",
    "--calm": "an item not urgent:  a judgement call grey, an issue yellow",
    "--loud": "an item urgent (red) again;  a todo too, red as a reminder until you review it (T94)",
    "--requested":
      "an issue or todo filed from the person's own words:  light orange once Claude closes it, until they review it",
    "--failed <issue>": 'a manual test failed, filed as that issue (I12):  "failed -> I12" on its line;  off:  not',
    "--standing [on|off]": "the page:  a standing epic, open for good, never done",
    "--no-standing": "the page:  not a standing epic",
    "--branch <name>":
      "the page:  the epic's git branch, when it isn't the epic's id (<epic-page branch>);  merge, merge-main, " +
      "worktree status and pr use it",
    "--filed <what>": "a card:  done --filed is noted's older spelling"
  },
  updated: {
    "--file <file>": "the change, as HTML, from a file",
    "--summary <text>": "its one-line summary (default its first sentence)",
    "--for <ids>": "the items it's for, comma-separated:  nothing written when each has a change mark in the phase"
  },
  phase: {
    "--done <html>": "done:  what was built, a <ul>",
    "--why <html>": 'dropped:  why it was never built ("Moved to P38", the P38 linked), in place of Done',
    "--no-open": "done:  don't bring the page forward in VS Code",
    "--dry-run": "took:  only say the time"
  },
  move: {},
  commit: {},
  commits: {
    "--backfill": "every phase and item commit in the page's history",
    "--merged <shas>": "only those commits, comma-separated",
    "--repo <repo>": "remap:  the old repo, and any older name of it, comma-separated",
    "--to <repo>": "remap:  the repo it was merged into (default this checkout's)",
    "--dry-run": "remap:  only say what it would change"
  },

  // an epic page:  items
  add: {
    "--details <html>": "its details",
    "--title-ok": "keep the title as it is, not read cold first (T123)",
    "--calm": "not urgent (a judgement call grey, an issue yellow):  it wouldn't surprise you",
    "--requested":
      "an issue or todo filed from the person's own words:  light orange once Claude closes it, until they review it",
    "--limit": "a todo:  a limit to know about, not work",
    "--loud": "a todo:  urgent (red) until you review it, a reminder (T94)",
    "--start <words>":
      "taken up at once:  the person's words its body, an Underway card, the spinner on:  blue, not red (T78)",
    "--agent <name>": "with --start:  the agent on it, named on its Underway card",
    "--picture <file>":
      "a picture of the person's, copied to pictures/ beside the page and shown after its words;  repeat for more (T87)",
    "--pasted <n>": "the n pictures the person pasted last into this session's chat, as --picture does (T87)",
    "--step <html>": "a manual test:  exactly what to do",
    "--should <html>": "a manual test:  what should happen",
    "--example <png>": "a manual test:  a screenshot of it, or a line of text",
    "--if-not <html>": "a manual test:  what to tell Claude when it doesn't",
    "--options <list>":
      'a judgement or question:  its option set, split by " | ", "*" the recommended:  "*Do it | Don\'t"',
    "--multiple": "a standing set (#choices):  pick any, not pick one",
    "--note <html>": "a standing set (#choices):  its lead, before it"
  },
  calm: { "--loud": "urgent (red) again;  a todo red as a reminder (T94)" },
  decide: { "--details <html>": "the answer's details, and why", "--option <letter>": "the option chosen" },
  choose: { "--set <n>": "on the Nth card set (default the latest)" },
  option: {
    "--set <n>": "on the Nth card set (default the latest)",
    "--image <png>": "add:  a picture for the option, copied beside the page (tests/)",
    "--title <title>": "edit:  the option's new title",
    "--note <html>": "edit:  the option's new text (HTML, or plain text)"
  },
  close: {
    "--why <text>":
      "close as obsolete:  the reason, naming the commit, phase or item that made it so, saved on the item and in " +
      "the log, plain text;  refuses questions, tests, items Owen wants or asked for lately, fixes waiting for him, " +
      "items waiting on his pick, promised items",
    "--why-file <file>": "a reason per item in one write:  a JSON5 file of id => reason;  no ids or --why beside it"
  },
  reopen: {},
  cancel: {},
  details: {
    "--file <reply.html>": "the details, as HTML",
    "--append": "add it under what's there, e.g. a reply",
    "--more": "add it as a More Details card, the text kept as it is",
    "--step <html>": "a manual test:  exactly what to do",
    "--should <html>": "a manual test:  what should happen",
    "--example <png>": "a manual test:  a screenshot of it, or a line of text",
    "--if-not <html>": "a manual test:  what to tell Claude when it doesn't",
    "--prepared <n>": "a manual test:  written out for Owen by Start testing, nth in his order"
  },
  summarize: { "--file <condensed.html>": "what the item shows now, as HTML" },
  restore: {
    "--file <old.html>": "the earlier text, as HTML",
    "--as-of <date>": 'when it was replaced:  "YYYY-MM-DD HH:MM"'
  },
  review: {},
  defer: {},
  queue: {},
  unqueue: {},

  // an epic page:  the review inbox
  inbox: {
    "--json": "print it as JSON",
    "--session <id>": "watch, wait:  the session that waits (default this one)",
    "--timeout <time>": `wait:  how long (default 3300):  ${TIME}`,
    "--all": "apply:  the marks sent or not",
    "--clear": "status:  nothing being done",
    "--items <ids>": "status:  what it's answering, comma-separated",
    "--file <reply.html>": "done:  a comment's answer, as HTML",
    "--commit <sha>": "done:  the commit a comment's answer was built in"
  },
  test: {
    "--list": "its open tests, in the run's order;  open nothing",
    "--json": "print them as JSON",
    "--all": "every epic with open tests",
    "--at <id>": "land on that test, as <epic>#M3 does"
  },

  // an epic page:  log and upkeep
  log: { "--last <n>": "with no text:  how many of the newest review lines to print (default 20)" },
  prompt: { "--file <file>": "the prompt, from a file" },
  bedtime: {
    "--json": "`all plan` and `status`:  print it as JSON",
    "--include <epics>":
      "`all plan`:  epics no session runs, to take too (comma-separated):  a session starts for each",
    "--file <file>": "`all questions <epic>`:  the epic's up-front questions, a JSON file",
    "--wait <duration>": "`all spec`:  wait this long for the sessions still to send their questions (5m)",
    "--out <file>": "`all spec`:  where to write the details page's spec (default:  tonight's folder)"
  },
  backfill: { "--all": "every epic", "--apply": "mark them:  a dry run without it" },
  split: { "--dry-run": "only say what it would do", "--done": "every finished epic" },
  join: {},
  migrate: {
    "--all": "every epic page",
    "--file <page>": "that page alone",
    "--step <name>": "that step alone (--list lists them)",
    "--dry-run": "only say what it would change",
    "--notify": "an epic whose session runs is told, the rest migrated",
    "--list": "the steps, oldest first"
  },
  saga: {
    "--json": "list:  print them as JSON",
    "--none": "set:  the epic serves no saga",
    "--before <id>": "move:  before that saga",
    "--after <id>": "create, move:  after that saga",
    "--purpose <text>": "create:  what the saga is for",
    "--force": "page:  make the page again"
  },

  // worktrees, sessions, parked work;  the repo's settings
  status: { "--json": "print it as JSON" },
  loc: { "--print": "the by-repo table only;  the page is left as it is", "--json": "the numbers, as JSON" },
  config: { "--json": "print it as JSON" },
  settings: { "--json": "print it as JSON" },
  voice: {
    "--for <kind>": "the voice that kind of page is written in",
    "--json": "print it as JSON",
    "--voice <name>": "check:  the voice to check against (default novice)",
    "--text <text>": "check:  the text itself, in place of a file or -",
    "--about <what>": "check:  what the text is, for the reader",
    "--model <name>": "check:  the reader's model (default sonnet)"
  },
  init: {
    "--name <name>": "the name you go by on the epics (else asked, or git's)",
    "--color <colour>": "the colour of your words:  a free Spell UI colour name (else asked), or a CSS colour",
    "--install <command>":
      "what a new worktree runs to get ready (else asked, suggesting what the repo's README names, or its lock " +
      "file's);  a config naming one keeps it",
    "--content-repo <name>": "the epic repo's name on GitHub (else asked, or <repo>.epics)",
    "--remote <address>": "use this epic repo, made already",
    "--no-remote": "make no epic repo:  the plans stay on this machine",
    "--public":
      "make the epic repo public, without asking:  anyone who can reach your code host can read the plans (else " +
      "asked, or private)",
    "--local":
      "set up on this machine only:  nothing committed, .gitignore left alone, the config and links in " +
      ".git/info/exclude;  run again, it stays so",
    "--no-plugin": "don't install the epic plugin for Claude Code",
    "--no-commit": "don't commit .epic/config.json5 and .gitignore on the base branch",
    "--protected-base":
      "the base branch takes only pull requests:  put the two files on a new branch, epic-setup, and open one",
    "--superpowers":
      "put superpowers' stand-aside words in the repo's AGENTS.md, without asking (else asked when superpowers is on)",
    "--no-server": "don't start the epic server",
    "--host <github|gitlab>": "where the code is hosted, for an address that doesn't say",
    "--dry-run": "only say what it would do",
    "--demo":
      "show it as someone new sees it, every question asked, changing nothing:  for showing epic init to people, in " +
      "any folder",
    "--json": "print what it did as JSON"
  },
  pr: {
    "--title <title>": "the request's title (default:  its one commit's subject, else the branch's name)",
    "--body-file <file>": "the request's description, from a file"
  },
  whoami: {
    "--rename": "keep the name, and write it over your old one wherever it says who wrote something",
    "--dry-run": "with --rename:  only say what it would change",
    "--json": "print it as JSON"
  },
  whois: { "--json": "print it as JSON" },
  upgrade: {
    "--dry-run": "only say what it would do:  asks npm, but installs and changes nothing",
    "--json": "print the report as JSON"
  },
  guide: {
    "--list": "the topics, a line each",
    "--path": "the guide's file, for an agent to read",
    "--root": "the epic plugin's folder:  what a skill's ${CLAUDE_PLUGIN_ROOT} names"
  }
}
