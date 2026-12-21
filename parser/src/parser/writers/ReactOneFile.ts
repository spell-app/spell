import { P } from "spell/parser/parser"

import { ReactData } from "./ReactData"
import type { OutputProfile } from "./OutputProfile"
import { ReactWriter, type CantWrite } from "./ReactWriter"
import { SAMPLE_OUTPUT_PROFILE } from "./SampleOutputProfile"

/** What `ReactOneFile.oneFile()` is handed. */
export type OneFileInput = {
  /** The project's files as their trees (`undefined`:  a file with none). */
  parts: Array<P.ASTNode | undefined>
  /** The project's scope, parsed. */
  scope: P.Scope
  /** The app it's written for:  none, Spell's sample. */
  profile?: OutputProfile
  /** The feature folder the files would go in. */
  feature: string
}

/****************
 * ### `ReactOneFile`
 * The React writer for the editor's React tab:  the page and its components as ONE file to read, not an app's files.
 * - The `react` target's writer (`SP.TARGETS`), loaded on first use, never through the barrel.
 * - `oneFile()` writes the project as `ReactWriter.exportProject()` does, then joins its files:
 *   - their imports gathered at the top, each once;  the ones between its own files left out
 *   - each file under a comment naming its path in the app
 *   - source marks left in, so `P.SourceMarks.extract()` makes the code's source map, as for the other targets
 * - What it can't write, it says at the top, a comment a line, and shows the rest:  an export stops on those
 *   (`ReactExport.check()`), the tab never does.
 * - A PREVIEW:  a place its profile doesn't map is read from an address of its own name (`ReactData`'s `preview`).
 * - NOT for exporting:  that writes the files themselves (`spell react export`).
 ****************/
export class ReactOneFile extends ReactWriter {
  /** The writer with no project, made the first time it's asked for. */
  static override get instance(): ReactOneFile {
    return (ReactOneFile.oneFileWriter ??= new ReactOneFile())
  }

  /** `instance`, once made. */
  private static oneFileWriter: ReactOneFile | undefined

  /**
   * `input`'s project as one React file, its source marks still in.
   * - Writes as `ReactWriter.exportProject()` does, but through THIS writer, so each member is marked (below).
   * - What it can't write leads it, a comment a line (`cantWriteComment()`).
   * - NEVER throws for what it can't write.
   */
  oneFile({ parts, scope, profile = SAMPLE_OUTPUT_PROFILE, feature }: OneFileInput): string {
    const files = parts.map((part) =>
      part instanceof P.ASTStatementGroup ? (part.statements ?? []) : part ? [part] : []
    )
    const write = () => {
      const writer = ReactOneFile.instance.forProject(files, scope)
      writer.profile = profile
      writer.data = new ReactData(profile, feature, [], true)
      writer.cantWrite.length = 0
      return writer.exportFiles(files, feature)
    }
    const parser = scope.parser
    const written = parser ? parser.inPlay(write) : write()
    return cantWriteComment(written.cantWrite) + joinedFiles(written.files)
  }

  ////////////////
  // ## Source marks
  // The statements a body holds are marked as `write()` writes them;  a member the writer writes in one piece
  // (a state, a derived value, a handler's head, a drawing) is marked here, so Follow Along reaches it.
  ////////////////

  /** A page or view, marked at its declaration:  its `export function` line follows the type's line. */
  protected override component(declaration: P.ASTClassDeclaration, kind: Parameters<ReactWriter["component"]>[1]) {
    return marked(super.component(declaration, kind), declaration)
  }

  /** A page's state, marked at its property. */
  protected override useState(declaration: P.ASTClassDeclaration, property: P.ASTReactiveProperty, frame: never) {
    return marked(super.useState(declaration, property, frame), property)
  }

  /** A derived value, marked at its getter. */
  protected override derivedValue(declaration: P.ASTClassDeclaration, getter: P.ASTPropertyDefinition, frame: never) {
    return marked(super.derivedValue(declaration, getter, frame), getter)
  }

  /** A type in `types.ts`, marked at its declaration. */
  protected override typeDeclaration(type: Parameters<ReactWriter["typeDeclaration"]>[0]) {
    const declaration = this.classes.get(type.name)
    return declaration ? marked(super.typeDeclaration(type), declaration) : super.typeDeclaration(type)
  }

  /** A derived value of a data type as its `lib/` function, marked at its getter. */
  protected override libFunction(
    declaration: P.ASTClassDeclaration,
    type: Parameters<ReactWriter["typeDeclaration"]>[0],
    getter: P.ASTPropertyDefinition,
    self: string
  ) {
    return marked(super.libFunction(declaration, type, getter, self), getter)
  }

  /** A component's data hooks, each line marked at the page or view that makes them. */
  protected override dataHooks(declaration: P.ASTClassDeclaration, getters: P.ASTPropertyDefinition[], frame: never) {
    return super.dataHooks(declaration, getters, frame).map((line) => marked(line, declaration))
  }

  /** A handler, marked at its action. */
  protected override handler(declaration: P.ASTClassDeclaration, action: P.ASTPropertyDefinition, frame: never) {
    return marked(super.handler(declaration, action, frame), action)
  }
}

/** `code`, one member's, with its source mark when marks are being made. */
function marked(code: string, node: P.ASTNode): string {
  return String(P.SourceMarks.mark(code, node))
}

/**
 * What the writer couldn't write, as comments leading the file, one a line;  `""` for nothing:
 * `// - 'randomNumber', in "a random number between 1 and 6":  not written as plain TypeScript yet`.
 */
export function cantWriteComment(cantWrite: readonly CantWrite[]): string {
  if (!cantWrite.length) return ""
  const each = cantWrite.map(({ what, line, why }) =>
    `// - ${what}${line ? `, in "${line}"` : ""}${why ? `:  ${why}` : ""}`.replace(/\s*\n\s*/g, " ")
  )
  return `// Not written yet (an export stops on these):\n${each.join("\n")}\n\n`
}

/** `files`, joined into one:  imports gathered at the top, each file under a comment naming its path. */
function joinedFiles(files: Map<string, string>): string {
  const imports = new Set<string>()
  const own = [...files.keys()].map((path) =>
    path
      .replace(/\.tsx?$/, "")
      .split("/")
      .pop()!
  )
  const bodies: string[] = []
  for (const [path, code] of files) {
    const rest = code.split("\n").filter((line) => {
      const from = IMPORT_LINE.exec(line)?.[1]
      if (from === undefined) return true
      if (!(from.startsWith(".") && own.includes(from.split("/").pop()!))) imports.add(line)
      return false
    })
    bodies.push(`// ${path}\n${rest.join("\n").replace(/^\n+/, "").replace(/\n+$/, "")}`)
  }
  const header = mergedImports([...imports])
  return `${header ? header + "\n\n" : ""}${bodies.join("\n\n")}\n`
}

/** A one-line import, its module in group 1. */
const IMPORT_LINE = /^import (?:type )?.* from "([^"]+)"$/

/** `lines`' imports with one line a module and kind (`import type` apart), their names joined. */
function mergedImports(lines: string[]): string {
  const merged = new Map<string, Set<string>>()
  for (const line of lines) {
    const found = /^(import (?:type )?)\{ (.*) \} from "([^"]+)"$/.exec(line)
    if (!found) {
      merged.set(line, new Set())
      continue
    }
    const key = `${found[1]}|${found[3]}`
    const names = merged.get(key) ?? new Set<string>()
    for (const name of found[2]!.split(", ")) names.add(name)
    merged.set(key, names)
  }
  return [...merged]
    .map(([key, names]) => {
      if (!names.size) return key
      const [kind, from] = key.split("|")
      return `${kind}{ ${[...names].sort().join(", ")} } from "${from}"`
    })
    .join("\n")
}
