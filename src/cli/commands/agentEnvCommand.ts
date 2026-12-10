import { existsSync, lstatSync, realpathSync, rmSync, symlinkSync } from "node:fs"
import { join, resolve } from "node:path"

import { CLI } from "spell/cli"
import { SRV } from "spell/server"

/**
 * `spell agent-env [project] [--spaces <dir>] [--stop] [--json]`:  ONE command sets an agent up to look at a project's
 * pages (epic `spell-main` I17, Owen's C4:  "are the agents smart enough to know when they need this?"), so no agent
 * works out the steps for itself.
 * - Run with a Spell WORKTREE's bin:  the standing one for agents that don't change Spell, `../spell.worktrees/agents`,
 *   kept on `main` by itself (`tools/agents-worktree.ts`);  an agent that changes Spell, its own worktree's.
 *   - NEVER the main checkout's:  refused.  A page server run from it stops the editor open there (one editor per
 *     checkout).
 * - `project`:  the agent's own WORKTREE of the project (default:  where it's run);  a main checkout is refused
 * - What it does, each step skipped when it's done already:
 *   1. `<project>/node_modules/spell` made a link to THIS checkout, so the project's code imports the Spell its page
 *      server runs, never the main checkout's (`PageServer.refuseMixedCode()`);  the project's own `yarn install`
 *      puts its link back, so run this again after one
 *   2. a page server for the project's spaces alone (`--spaces`, default `spaces/`), from this checkout, in the
 *      background (`PageServer.ensure()`):  on the ports written down for the project worktree (`SRV.PortBook`), the
 *      same at every start, its editor on its own;  never 3000, 4747 or 4760
 *      - the project is its app (`SPELL_APP_DIR`):  its org and groups, as a server started inside it has
 *      - for a project only (`SPELL_PROJECT_ONLY`):  none of the kit's own bundles built, and the BUILT editor served,
 *        built first when it's older than the code (`EditorServer`)
 *      - running already, on this checkout's code now:  left as it is;  on older code (`main` moved since):  restarted
 *   3. waits for its editor, then prints where both are, its log, and how to stop it
 * - `--stop`:  stops that page server, its editor with it
 * - `--json`:  what it found, as JSON
 */
export async function agentEnvCommand(project: string | undefined, options: AgentEnvOptions = {}): Promise<number> {
  const kit = CLI.KIT_ROOT
  const here = process.env.INIT_CWD ?? process.cwd()
  const folder = resolve(here, project ?? ".")
  if (!SRV.checkoutOf(kit)?.worktree)
    throw new CLI.CliError(
      `spell agent-env:  ${kit} is Spell's MAIN checkout, and a page server from it stops the editor open there.  ` +
        "Run it with a Spell worktree's bin:  the standing one for agents, " +
        `node ../spell.worktrees/agents/bin/spell.mjs agent-env ${folder} (beside the main checkout)`
    )
  const checkout = SRV.checkoutOf(folder)
  if (!checkout?.worktree)
    throw new CLI.CliError(
      `spell agent-env:  ${folder} isn't a worktree of a project:  give it your own worktree (a main checkout is the person's)`
    )
  const spaces = resolve(checkout.root, options.spaces ?? "spaces")
  if (!existsSync(spaces)) throw new CLI.CliError(`spell agent-env:  no spaces folder at ${spaces}  (--spaces <dir>)`)
  process.env.SPELL_SPACES_DIR = spaces
  // the app is the project, not the kit the server starts in (`localPerson.ts`, `appDir()`):  its org, its groups
  process.env.SPELL_APP_DIR = checkout.root
  // a page server for a project only:  none of the kit's bundles, the built editor (`page.types.ts` names it)
  process.env.SPELL_PROJECT_ONLY = "1"
  const { PageServer } = await import("spell/server/page")
  const stopWith = `node ${join(kit, "bin", "spell.mjs")} agent-env ${checkout.root} --stop`

  if (options.stop) {
    const stopped = await PageServer.stop(kit)
    if (options.json) CLI.out(JSON.stringify({ stopped, spaces }))
    else CLI.out(stopped ? `stopped the page server for ${spaces}` : `no page server running for ${spaces}`)
    return CLI.EXIT.OK
  }

  const linked = linkSpell(checkout.root, kit)
  const started = Date.now()
  const running = await PageServer.ensure(kit)
  const pidFile = SRV.PidFile.forPageServer(kit, spaces)
  const editor = await editorOf(pidFile, EDITOR_WAIT_MS)
  const log = pidFile.file.replace(/\.json$/, ".log")
  const report = {
    kit,
    project: checkout.root,
    spaces,
    linked,
    launched: running.launched,
    pageServer: running.base,
    pid: running.pid,
    editor,
    log,
    stop: stopWith,
    seconds: Math.round((Date.now() - started) / 100) / 10
  }
  if (options.json) {
    CLI.out(JSON.stringify(report, null, 2))
    return editor ? CLI.EXIT.OK : CLI.EXIT.ERRORS
  }
  CLI.out(
    [
      `Spell        ${kit}${linked ? `  (${join(checkout.root, "node_modules", "spell")} links to it now)` : ""}`,
      `page server  ${running.base}  (pid ${running.pid}, ${running.launched ? `started in ${report.seconds}s` : "running already"})`,
      `editor       ${editor ?? `not answering after ${EDITOR_WAIT_MS / 1000}s:  see the log`}`,
      `log          ${log}`,
      `stop it      ${stopWith}`
    ].join("\n")
  )
  return editor ? CLI.EXIT.OK : CLI.EXIT.ERRORS
}

/** `spell agent-env`'s flags. */
export type AgentEnvOptions = CLI.GlobalOptions & {
  /** the project's spaces folder, from its root (default `spaces`) */
  spaces?: string
  /** stop its page server instead */
  stop?: boolean
  json?: boolean
}

/** How long it waits for the editor to answer, in ms:  a first build of the editor takes about 10s, more under load. */
const EDITOR_WAIT_MS = 180_000

/**
 * SIDE EFFECT:  `<project>/node_modules/spell` made a link to `kit`;  whether it changed.
 * - a link elsewhere (the project's own install links the main checkout):  replaced;  none:  made
 * - a real folder (an npm install of `spell`):  refused, saying what to use instead
 */
function linkSpell(project: string, kit: string): boolean {
  const link = join(project, "node_modules", "spell")
  const stat = lstatSync(link, { throwIfNoEntry: false })
  if (!existsSync(join(project, "node_modules")))
    throw new CLI.CliError(`spell agent-env:  ${project} has no packages yet:  run yarn install there first`)
  if (stat && !stat.isSymbolicLink())
    throw new CLI.CliError(
      `spell agent-env:  ${link} is an installed copy of spell, not a link:  \`spell local on <checkout>\` switches it`
    )
  if (stat && existsSync(link) && realpathSync(link) === realpathSync(kit)) return false
  if (stat) rmSync(link)
  symlinkSync(kit, link)
  return true
}

/** The editor's address once the page server at `pidFile` says it answers;  `undefined` after `ms`. */
async function editorOf(pidFile: SRV.PidFile, ms: number): Promise<string | undefined> {
  for (const until = Date.now() + ms; ;) {
    const editor = (await pidFile.status())?.editor
    if (editor) return editor
    if (Date.now() > until) return undefined
    await new Promise((done) => setTimeout(done, 500))
  }
}
