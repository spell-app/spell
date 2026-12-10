import { CLI } from "spell/cli"
import { BuiltFiles } from "spell/cli/commands/built"

/**
 * `spell built check [kinds...] [--fix] [--at <rev>] [--since <rev>] [--no-cache] [--json]`:  the files the repo builds from its
 * own source and keeps in git, against what their builds write now (`BuiltFiles`, epic `spell-main` P4).
 * - check:  in a scratch checkout of `--at` (default `HEAD`), so nothing here changes;  exits 1 when one is stale
 *   - a data-only (`inPlace`) kind in this checkout itself, its outputs set aside, when `--at` is its `HEAD` and
 *     nothing it's built from is changed here (`BuiltFiles.inPlaceGuard()`):  no scratch copy for it
 * - `--fix`:  rebuilds the stale ones in place;  exits 1 when one failed, or a `review` kind (the content snapshots)
 *   was rebuilt and someone has to read its diff before committing it
 * - `--since <rev>`:  only the kinds whose `sources` changed since `<rev>` (`epic merge`:  `main`;  the pre-push hook:
 *   the remote's `main`);  none, and no scratch copy is made
 * - a kind that passed before, nothing it's built from changed since, is skipped;  `--no-cache`:  checked anyway
 * - the kit's list, `.epic/generators.json5`, from the checkout this runs in
 * - progress lines on stderr;  `--json`:  the report as JSON on stdout
 * - Throws `CliError` for another verb, or an unknown kind.
 */
export async function builtCommand(
  verb: string | undefined,
  names: string[],
  options: CLI.BuiltOptions = {}
): Promise<number> {
  if (verb !== "check") throw new CLI.CliError(`unknown verb '${verb ?? ""}':  check`)
  if (options.fix && options.at)
    throw new CLI.CliError("--fix rebuilds this checkout as it is;  --at checks a revision")
  const root = CLI.findCheckout(CLI.KIT_MARKER)
  const built = new BuiltFiles(root)
  if (!built.kinds.length) throw new CLI.CliError(`no built files listed:  ${BuiltFiles.FILE} is missing or empty`)
  const progress = (line: string) => CLI.err(line)
  const run = { names, since: options.since, cache: options.cache !== false, progress }
  let report
  try {
    report = options.fix ? built.fix(run) : built.check({ ...run, at: options.at })
  } catch (error) {
    // an unknown kind
    if (error instanceof TypeError) throw new CLI.CliError(error.message)
    throw error
  }
  if (options.json) CLI.out(JSON.stringify(report, null, 2))
  else for (const line of BuiltFiles.lines(report)) CLI.out(line)
  return BuiltFiles.hasProblems(report) ? CLI.EXIT.ERRORS : CLI.EXIT.OK
}
