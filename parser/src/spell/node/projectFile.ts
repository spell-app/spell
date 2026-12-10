import { existsSync, readFileSync, writeFileSync } from "fs"
import { readFile } from "fs/promises"
import { basename, dirname, isAbsolute, join, relative, resolve } from "path"

import JSON5 from "json5"

import { json5Edited } from "spell/util/node/json5"
import { SP } from "spell/parser/spell"
import { GROUP_FILE, GROUP_KEYS, PROJECT_FILE, PROJECT_FILES } from "spell/parser/spell/spell.types"

/**
 * A project's file on disk, by whichever name it has:  `__project.json5`, or an old `project.json`
 * (`SP.PROJECT_FILES`, epic `people-and-orgs` P12).
 * - NODE ONLY:  it looks at the disk.
 * - And the Spell a project matches, written into it:  `writeSpellVersion()`.
 */

/** The project file in folder `folder`, its full path:  the first name it has, `undefined` for none. */
export function projectFileIn(folder: string): string | undefined {
  for (const name of PROJECT_FILES) {
    const file = resolve(folder, name)
    if (existsSync(file)) return file
  }
  return undefined
}

/** Does folder `folder` hold a project file, by any of its names?  Then it's a project's folder. */
export function hasProjectFile(folder: string): boolean {
  return projectFileIn(folder) !== undefined
}

/** Where folder `folder`'s project file is, or would be written:  the one it has, else `__project.json5`. */
export function projectFileFor(folder: string): string {
  return projectFileIn(folder) ?? resolve(folder, PROJECT_FILE)
}

/**
 * Write the Spell the project in folder `folder` now matches, `SP.SPELL_VERSION`, into its project file, as
 * `spellVersion` (epic `language` P68, Q79):  once its old forms are rewritten (`SP.OldForms`).
 * - Only when the file names an older Spell, or none;  its comments stay (`json5Edited()`).
 * - Nothing for a folder with no project file.
 * - `write: false`:  only whether it would.
 * - Returns whether it changed (or would change) the file.
 * - Read by `spell upgrade` / `spell lint --fix`, and the language server's upgrade.
 */
export function writeSpellVersion(folder: string, { write = true }: { write?: boolean } = {}): boolean {
  const path = projectFileIn(folder)
  if (!path) return false
  const source = readFileSync(path, "utf8")
  const settings = JSON5.parse<Record<string, unknown>>(source.trim() || "{}")
  if (!SP.OldForms.isOlderSpell(settings.spellVersion as string | undefined)) return false
  if (write) writeFileSync(path, json5Edited(source, { ...settings, spellVersion: SP.SPELL_VERSION }))
  return true
}

////////////////
// ## A group's defaults
////////////////

/**
 * The group file a project in folder `projectFolder` gets its defaults from (`SP.GROUP_FILE`), its full path:
 * `undefined` for none.
 * - Looked for in the folder holding the project, then the one above it, and so on:  the nearest one wins.
 * - Never in the project's folder (its settings are its project file's), nor in its org's folder (`@acme/`) or above.
 * - `groupDepth`:  how many group folders its address has between its org and itself, `@acme/tools/jobs` 1;  else
 *   up to the first folder named `@...` on disk, the org's, a folder with none above it (not in spaces) having none.
 * - Read from disk each time it's asked.
 */
export function groupFileFor(projectFolder: string, { groupDepth }: GroupFileOptions = {}): string | undefined {
  const searched: string[] = []
  let folder = dirname(resolve(projectFolder))
  while (groupDepth === undefined ? !basename(folder).startsWith("@") : searched.length < groupDepth) {
    const parent = dirname(folder)
    if (parent === folder) return undefined
    searched.push(folder)
    folder = parent
  }
  return searched.map((each) => join(each, GROUP_FILE)).find((file) => existsSync(file))
}

/** Options of `groupFileFor()`, `groupDefaultsFor()` and `withGroupDefaults()`. */
export type GroupFileOptions = {
  /**
   * How many group folders the project's address has between its org and itself:  `@acme/tools/jobs` 1,
   * `@acme/jobs` 0.  Default:  found on disk, up to the org's folder.
   */
  groupDepth?: number
}

/** How many group folders project address `projectId` has between its org and itself:  `@acme/tools/jobs` 1. */
export function groupDepthOf(projectId: string): number {
  return Math.max(0, projectId.split("/").filter(Boolean).length - 2)
}

/**
 * The defaults project folder `projectFolder` gets from its group file (`groupFileFor()`):  `undefined` for none.
 * - Only the keys a group may give (`SP.GROUP_KEYS`);  any other is ignored, said once in the log while this runs,
 *   naming the file and the key.
 * - A place's saved answers' folder (`fixtures`) is written from the group's folder, and handed on from the project's:
 *   `board/fixtures/dev` in `@acme/tools/__group.json5` is `../board/fixtures/dev` for
 *   `@acme/tools/jobs`.  One starting `/` or `~` is left as it is.
 * - Read fresh on each call, as a project file is.
 * - Throws when the file won't parse, naming it, as a project file that won't does.
 */
export async function groupDefaultsFor(
  projectFolder: string,
  options: GroupFileOptions = {}
): Promise<Record<string, unknown> | undefined> {
  const file = groupFileFor(projectFolder, options)
  if (!file) return undefined
  const text = await readFile(file, "utf8").catch(() => undefined)
  if (text === undefined) return undefined
  let settings: Record<string, unknown>
  try {
    settings = JSON5.parse<Record<string, unknown>>(text.trim() || "{}")
  } catch (error) {
    throw new SyntaxError(`${shownPath(file)}:  ${(error as Error).message}`, { cause: error })
  }
  const defaults: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(settings ?? {})) {
    if ((GROUP_KEYS as readonly string[]).includes(key)) defaults[key] = value
    else warnOnce(file, key)
  }
  if (isObject(defaults.places)) defaults.places = placesFrom(defaults.places, dirname(file), projectFolder)
  return defaults
}

/**
 * A project's settings:  `project`, its project file's, over its group's defaults (`groupDefaultsFor()`), one level.
 * - A key only the group gives, the project gets;  a key both give, the project's wins.
 * - Except when both are objects (`places`, `startup`):  their entries merge by name, the project's entry replacing the
 *   group's whole.  So a project can add one place, or replace one, and still get the rest.
 * - What it returns is for READING:  a save writes the project file alone, so a group's defaults are never written
 *   into it.
 */
export async function withGroupDefaults<T extends object>(
  project: T,
  projectFolder: string,
  options: GroupFileOptions = {}
): Promise<T> {
  const defaults = await groupDefaultsFor(projectFolder, options)
  return defaults ? mergedOver(defaults, project) : project
}

/** `project` over `defaults`, one level:  see `withGroupDefaults()`. */
export function mergedOver<T extends object>(defaults: Record<string, unknown>, project: T): T {
  const merged: Record<string, unknown> = { ...defaults }
  for (const [key, value] of Object.entries(project)) {
    const given = defaults[key]
    merged[key] = isObject(given) && isObject(value) ? { ...given, ...value } : value
  }
  return merged as T
}

/** Each place's deployments in a group file, their saved answers' folders from the project's folder. */
function placesFrom(places: Record<string, unknown>, groupFolder: string, projectFolder: string) {
  return Object.fromEntries(
    Object.entries(places).map(([name, deployments]) => [
      name,
      isObject(deployments)
        ? Object.fromEntries(
            Object.entries(deployments).map(([deployment, said]) => [
              deployment,
              isObject(said) && typeof said.fixtures === "string"
                ? { ...said, fixtures: pathFrom(said.fixtures, groupFolder, projectFolder) }
                : said
            ])
          )
        : deployments
    ])
  )
}

/** `path`, written from folder `from`, as a path from folder `to`;  one starting `/` or `~` as it is. */
function pathFrom(path: string, from: string, to: string): string {
  if (isAbsolute(path) || path === "~" || path.startsWith("~/")) return path
  return relative(resolve(to), resolve(from, path)) || "."
}

/** A plain object, not a list. */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/**
 * The settings only a project file gives:  in a group file, each is said to be a project's.
 * - Any other key a group may not give is one Spell doesn't know, a typo such as `"place"`.
 */
const PROJECT_KEYS = [
  "title",
  "description",
  "onHome",
  "imports",
  "version",
  "exports",
  "targets",
  "packs",
  "componentPack",
  "spellVersion",
  "listsStartAt",
  "development",
  "thumbnail",
  "unsaved"
]

/** Each group file's key said to be ignored, so it's said once while this runs:  `<file>\n<key>`. */
const warned = new Set<string>()

/** Say, once while this runs, that `file` gives `key`, which a group may not, and that it's ignored. */
function warnOnce(file: string, key: string): void {
  const said = `${file}\n${key}`
  if (warned.has(said)) return
  warned.add(said)
  const why = PROJECT_KEYS.includes(key) ? "is a project setting, not a group's" : "isn't a setting Spell knows"
  console.warn(`${shownPath(file)}:  "${key}" ${why}:  ignored`)
}

/**
 * A group file's path as the log shows it:  from its spaces folder's name, `spaces/@acme/tools/__group.json5`;
 * with no org's folder above it, whole.
 */
function shownPath(file: string): string {
  let folder = dirname(file)
  while (!basename(folder).startsWith("@")) {
    if (dirname(folder) === folder) return file
    folder = dirname(folder)
  }
  return relative(dirname(dirname(folder)), file)
}
