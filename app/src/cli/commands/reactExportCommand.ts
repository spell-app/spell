import { SP } from "spell/parser/spell"
import { CLI } from "spell/app/cli"
import { LSP } from "spell/app/lsp"
import type { ReactExportSource } from "spell/parser/cli/reactExport"

/**
 * `spell react export [page | project] --output-profile <file>`:  a page, or every page of a project, written into a React
 * app (epic `back2react` P5).
 * - Here, only what needs the app:  finding the project (an address, a folder, a page's file), parsing and compiling
 *   it in memory (it saves nothing).
 * - Then spell-parser's `reactExport()` does the rest:  the files, their merge into the app, the shell patch, the checks.
 * - Returns the exit code:  `EXIT.ERRORS` when a file clashes with a hand edit or a check fails.
 */
export async function reactExportCommand(
  session: CLI.CliSession,
  args: string[],
  options: CLI.ReactExportOptions
): Promise<number> {
  const arg = args[0] ?? (await session.defaultProject())
  const resolved = await session.projects([arg])
  if (resolved.length !== 1) throw new CLI.CliError(`'${arg}' is several projects -- name one, or one page's file`)
  const [one] = resolved
  const project = one!.kind === "file" ? one!.file.project : one!.project
  await session.parse(project)
  // compiled in memory, saving nothing:  each file's tree is what a compile makes (`SpellProject.codeFor()` too)
  await project.compile(undefined, { save: false })
  const { reactExport } = await import("spell/parser/cli/reactExport")
  const files: ReactExportSource["files"] = [...project.sourceImportFiles, ...project.activeImports].map((file) => ({
    path: projectPathOf(project, file),
    part: file.AST
  }))
  // the projects it imports compiled, parsed too:  their things and places are read from, never written as pages
  await session.parseImports(project)
  const seen = new Set(files.map((file) => file.path))
  for (const imported of LSP.ScopeExplorer.importedProjects(project)) {
    await imported.compile(undefined, { save: false })
    for (const file of [...imported.sourceImportFiles, ...imported.activeImports]) {
      if (seen.has(file.path)) continue
      seen.add(file.path)
      files.push({ path: file.path, part: file.AST, imported: true })
    }
  }
  return reactExport(
    {
      projectName: project.projectName ?? "project",
      files,
      scope: project.scope!,
      page: one!.kind === "file" ? projectPathOf(project, one!.file) : undefined
    },
    options
  )
}

/** `file`'s path in `project`:  `/JSONPlaceholder.spell`;  a file of another project keeps its whole path. */
function projectPathOf(project: SP.SpellProject, file: SP.CompilableSpellFile): string {
  return file.path.startsWith(project.projectId) ? file.path.slice(project.projectId.length) : file.path
}
