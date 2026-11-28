import { CLI } from "spell/cli"
import { CliBuild } from "spell/cli/CliBuild"

/**
 * `spell cli build | status [--json]`:  the prebuilt `spell` (`CliBuild`, epic `solid-2-final` P41).
 * - `build`:  build it now, as `yarn install` does;  exits 1 when a file won't compile, saying which
 *   - `--quiet` (the install's):  one line when it fails, and exits 0:  `spell` runs its source until it builds
 *   - The bin never runs the prebuilt copy for `spell cli build` itself:  it's the source that builds.
 * - `status`:  whether the next `spell` runs it, or runs the source (and why:  never built, or the first file
 *   changed since)
 */
export async function cliCommand(verb: string, options: { json?: boolean; quiet?: boolean } = {}): Promise<number> {
  const build = new CliBuild(CLI.KIT_ROOT)
  if (verb === "build") {
    let record
    try {
      record = await build.build()
    } catch (error) {
      if (!options.quiet) throw error
      CLI.err(`spell cli build:  ${String(error).split("\n")[0]};  spell runs its source until it builds`)
      return CLI.EXIT.OK
    }
    if (options.json) CLI.out(JSON.stringify({ ms: record.ms, inputs: record.inputs.length }))
    else if (!options.quiet) CLI.out(`spell built in ${record.ms}ms, from ${record.inputs.length} files`)
    return CLI.EXIT.OK
  }
  const status = build.status()
  if (options.json) CLI.out(JSON.stringify(status))
  else if (status.state === "missing") CLI.out("spell runs its source:  not built yet (spell cli build)")
  else if (status.state === "stale") CLI.out(`spell runs its source:  ${status.changed} changed;  it's building again`)
  else CLI.out(`spell runs prebuilt:  built ${new Date(status.builtAt).toLocaleString()}, from ${status.inputs} files`)
  return CLI.EXIT.OK
}
