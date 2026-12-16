/**
 * Spell's projects ON DISK:  where each is, its list, its index, and its files' create, copy, rename, delete and save.
 * - The `request_XXX` version can be passed directly to a `SRV.Router` route (Express-shaped):  `routes/api.ts`.
 * - Each change to a file goes through the page server's file operations (`SRV.FileOperations`), in-process:
 *   under the file lock, written all at once.
 * - It was spell's (`spell-parser/spell/node/project-utils`), until epic `people-and-orgs` P15.
 * - NOTE: loads spaces' barrel, so spell's project groups are registered (`SPACES.PROJECT_GROUPS`),
 *   and sets this machine's person and their org's groups (`thisMachinesPerson()`).
 */
import { existsSync, readFileSync, readdirSync } from "fs"
import { readFile, stat } from "fs/promises"
import { escapeRegExp } from "lodash-es"
import { basename, dirname, extname, relative, resolve, sep } from "path"

import { findUp } from "spell/util/node/findUp"
import { PACK_FOLDER } from "spell/element-tools/ComponentPack"
import { SRV } from "spell/server"
import { json5Edited } from "spell/app/spaces/server/node/storage/json5"
// a cycle of functions only, called after both have loaded
import { setSpellVersion } from "./spellVersions"
import environment from "spell/app/spaces/server/node/environment"
import { spacesDirForOrg, type MoreSpaces } from "spell/app/spaces/server/node/spellSpacesDir"
import { groupStaticFile } from "spell/app/spaces/server/node/routes/startupScreen"

import { SP } from "spell/parser/spell"
import { groupDepthOf, withGroupDefaults } from "spell/parser/spell/node/groupDefaults"
import { hasProjectFile, projectFileFor } from "spell/parser/spell/node/projectFile"
import { SPACES } from "spell/app/spaces"
import { declaresSite } from "spell/app/spaces/models/siteFiles"
import { HOUSE_SITE_HEADER } from "spell/app/spaces/models/spaceNames"

import * as fileUtils from "./file-utils"
import * as responseUtils from "./response-utils"
import { thisMachinesPerson } from "spell/app/spaces/server/node/people/localPerson"
import { prefsPersonFor } from "spell/app/spaces/server/node/prefs/prefsRoutes"
import { DRAFT_FOLDER, ProjectDrafts, VERSIONS_FOLDER } from "./ProjectDrafts"
import { ProjectRoles, type ProjectFileChange } from "./ProjectRoles"
import type { ManifestJSON, ProjectFileJSON, ProjectIndexJSON, ProjectSettingsJSON } from "./server.types"

// every language pack, past English:  a node program reads them all (epic `solid-2-final` P11)
import "spell/parser/spell/languages/all"

// This machine's person, and their org's groups in spell.spaces, set before any route answers or any address is read
thisMachinesPerson()

const { respondWithJSON } = responseUtils

/** Express's names, kept so every handler reads as before. */
type Request = SRV.Request
type Response = SRV.Reply

// HACKY!!!
// Make sure we don't save `SP.SpellLocation` instances in the singleton registry or we'll leak memory!
// TESTME: is this still needed?
SP.SpellLocation.useRegistry = false

/**
 * The real, server-only `serverPath` getter for a `SP.SpellLocation`:  where it is on disk, for this install.
 * - Client-side, `SpellLocation.serverPath` just throws:  this monkey-patches in the implementation.
 * - SECURITY: this is the ONLY place a client-supplied path turns into a real on-disk path.
 *   - It relies entirely on `SpellLocation`'s own constructor having already validated its segments,
 *     `owner` / `domain` / `projectName` / `filePath`, before we ever get here.
 *   - That's `SpellLocation.isValidPathSegment()`:  it blocks `.` / `..` segments, and anything outside `[\w\d-$. ]`.
 *   - Every `request_*` handler below reaches this through a fresh `SpellLocation`, built from request params/body:
 *     `SP.SpellLocation.getFileLocation()`, `getProjectLocation()` or `getProjectRoot()`.
 *     So validation always re-runs server-side, even though the client validates too.
 * - `fileUtils.normalizePath()` also collapses any stray `.`/`..`/`//` that validation missed,
 *   as defense in depth.
 * - A file spell BUILDS for its project, e.g. `Solitaire.spell.js`, is in the project's build folder,
 *   not beside its source:  see `isBuiltFile()` and `buildFolderFor()`.
 *   - So is its component pack's, under `__pack/` (`isPackFile()`).
 *   So every reader asks for it by project and name, and this decides where it is on disk.
 */
Object.defineProperty(SP.SpellLocation.prototype, "serverPath", {
  get(this: SP.SpellLocation) {
    const projectFolder = fileUtils.normalizePath(
      ...[serverPathForRoot(this.projectRoot), this.projectName].filter((segment): segment is string => !!segment)
    )
    const path = [isBuiltFile(this) || isPackFile(this) ? buildFolderFor(projectFolder) : projectFolder]
    if (this.filePath) path.push(...this.filePath.split("/"))
    return fileUtils.normalizePath(...path.filter(Boolean))
  }
})

/**
 * Folder on disk holding project root `rootPath`'s projects, one sub-folder each.
 * - A root added at runtime says where with `spec.serverPath`.
 * - One of spaces' groups (`SP.SpellUrls.folderFor()`):
 *   its address's folder, under the folder `environment` names for its base.
 *   - `@spell/examples` => `spaces/@spell/examples`
 *   - `owen@spell` => `<spell-spaces>/@spell/owen@`
 *   - an org another spaces folder holds (`environment.moreSpaces`):  there, `@acme/tools` => `<acme-app>/spaces/@acme/tools`
 * - Throws if `rootPath` isn't a known root, or its place has no folder.
 */
export function serverPathForRoot(rootPath: SP.ProjectRootPath): string {
  const spec = SP.SpellSetup.projectSpectForRootPath(rootPath)
  if (spec.serverPath) return spec.serverPath
  return folderForPlace(spec.path)
}

/**
 * Folder on disk of `place`, e.g. `@spell/examples/Solitaire` => `spaces/@spell/examples/Solitaire`.
 * - Throws if `place` has no folder of its own, e.g. `@local/my-folder`.
 */
export function folderForPlace(place: string): string {
  const folder = SP.SpellUrls.folderFor(place)
  if (!folder) throw new TypeError(`folderForPlace('${place}'):  no folder for this place`)
  const [org = ""] = folder.path.split("/")
  const base =
    folder.base === "spaces"
      ? spacesDirForOrg(org.slice(1), environment.moreSpaces, environment.spaceFolders.spaces)
      : environment.spaceFolders[folder.base]
  return resolve(base, ...folder.path.split("/"))
}

/**
 * End of the name of a project's FINGERPRINT, beside its build:  what it was built from, as hashes
 * (the cli's `staleBecause()`, epic `editor` P45), e.g. `Solitaire.fingerprint.json`.
 */
export const FINGERPRINT_SUFFIX = ".fingerprint.json"

/**
 * Why a build with no fingerprint beside it is out of date, once:  the cli's `staleBecause()` and the page server's
 * `wholeBuildStaleBecause()` both say it.
 */
export const NO_FINGERPRINT = "no fingerprint of what it was built from"

/**
 * Ends of the names of the files spell BUILDS for a project, which go in its build folder (`buildFolderFor()`):
 * only `<Project>` and one of these, at the top of the project, e.g. `Solitaire.spell.js`.
 * - Its words files are built too, in any language:  `isWordsFileOf()`.
 * - Its declarations and words were committed beside the source until epic `elemental-spell` P4:
 *   every compile rewrote them, so test and README runs left changed files in every checkout.
 * - What's committed stays beside the source:  code others import or edit,
 *   `Solitaire.lib.ts` (the `ts/lib` target) and `Solitaire.app.py`.
 */
const BUILT_SUFFIXES = [
  SP.COMPILED_JS_SUFFIX, // `Solitaire.spell.js`
  SP.COMPILED_TSX_SUFFIX, // `Solitaire.spell.tsx`
  SP.COMPILED_PY_SUFFIX, // `Solitaire.spell.py`
  SP.ELEMENTS_JS_SUFFIX, // `Solitaire.elements.spell.js`, a Python program's page file
  SP.SCOPES_JS_SUFFIX, // `Solitaire.scopes.js`, its scope pack
  SP.DECLARATIONS_JSON_SUFFIX, // `Solitaire.declarations.json5`, what it offers projects importing it
  `${SP.COMPILED_JS_SUFFIX}.map`, // `Solitaire.spell.js.map`, its source map (epic `elemental-spell` P14)
  `${SP.COMPILED_TSX_SUFFIX}.map`, // `Solitaire.spell.tsx.map`
  FINGERPRINT_SUFFIX // `Solitaire.fingerprint.json`, what it was built from
]

/**
 * `BUILT_SUFFIXES`' names before epic `people-and-orgs` P11, e.g. `Solitaire.compiled.js`.
 * - A copy left in someone's checkout must never become one of its project's files:  see `GENERATED_SUFFIXES`.
 */
const OLD_BUILT_SUFFIXES = [".compiled.js", ".compiled.tsx", ".compiled.py", ".elements.js"]

/**
 * Is `location` a file spell builds for its project, e.g. `Solitaire.spell.js`, `Solitaire.en.js`?
 * See `BUILT_SUFFIXES`, `isWordsFileOf()`.
 */
export function isBuiltFile(location: SP.SpellLocation): boolean {
  const { projectName, folder, file } = location
  if (!projectName || !file || folder !== "/") return false
  return BUILT_SUFFIXES.some((suffix) => file === `${projectName}${suffix}`) || isWordsFileOf(file, projectName)
}

/**
 * Is `location` a file of its project's COMPONENT PACK, as `spell compile` builds it:
 * under `__pack/` at the top of the project, e.g. `/__pack/widgets.pack.js`, `/__pack/widgets/widget-card.js`?
 * - In the project's build folder, beside its compiled output, as `isBuiltFile()`'s are:  `ProjectPack`.
 * - A project's own `__pack/` folder, beside its source, is never read:  `__` names are spell's.
 */
export function isPackFile(location: SP.SpellLocation): boolean {
  const { projectName, folder, file } = location
  return !!projectName && !!file && !!folder?.startsWith(PACK_FOLDER_PATH)
}

/** Where a project's pack's files are, from the project:  `/__pack/` (the kit's `ComponentPack`'s `PACK_FOLDER`). */
const PACK_FOLDER_PATH = `/${PACK_FOLDER}/`

/**
 * Is `file` one of project `projectName`'s words files, in any language?
 * - Its own, e.g. `Solitaire.en.js`, `Solitario.es.js`:  `SP.SpellWords.isWordsFile()`
 * - Each target's own, e.g. Python's `Solitaire.py.en.json5`:  `TARGET_WORDS`
 */
function isWordsFileOf(file: string, projectName: string): boolean {
  if (SP.SpellWords.isWordsFile(file, projectName)) return true
  const rest = file.startsWith(`${projectName}.`) ? file.slice(projectName.length) : undefined
  return rest !== undefined && TARGET_WORDS.some((pattern) => pattern.test(rest))
}

/**
 * Ends of the names of the targets' own words files, in any language:  `.py.en.json5` => `.py.<lang>.json5`.
 * - `SP.Target.wordsSuffix` names English;  another language's file names its own, as `targetWordsFileFor()` writes it.
 */
const TARGET_WORDS = Object.values(SP.TARGETS).flatMap(({ wordsSuffix }) => {
  if (!wordsSuffix) return []
  const [before, after] = wordsSuffix.split(".en.") as [string, string]
  return [new RegExp(`^${escapeRegExp(before)}\\.[a-z]{2}(-[A-Za-z]{2,4})?\\.${escapeRegExp(after)}$`)]
})

/**
 * Folder on disk for what spell builds for the project in folder `projectFolder`, e.g. its `Solitaire.spell.js`:
 * its path MIRRORED under `build/` at the repo root (epic `people-and-orgs` P11).
 * - Under the repo (its packages, its `tests/`):  the same path under `build/`
 *   - `spaces/@spell/examples/Solitaire` => `build/spaces/@spell/examples/Solitaire`
 *   - the frozen test projects too:  `spaces/@spell/test/fizzbuzz` => `build/spaces/@spell/test/fizzbuzz`
 * - Under spell-spaces:  under the spaces' own build folder (`spacesBuildDir()`), so each checkout builds its own
 *   - `<spell-spaces>/@spell/owen@/errors` => `build/spell-spaces/@spell/owen@/errors`
 *   - a more spaces folder (`environment.moreSpaces`):  its own, as `--spaces` names it,
 *     `<acme-app>/spaces/@acme/tools/jobs` => `build/spell-spaces.acme-app-1a2b3c4d/@acme/tools/jobs`
 *   - a project's spaces (`SPELL_SPACES_DIR`):  `<checkout>/spaces/@acme/app/jobs` =>
 *     `build/spell-spaces.checkout-1a2b3c4d/@acme/app/jobs`, so two checkouts of a project never build over each other
 * - In ANOTHER spell-app checkout (`checkoutHolding()`), e.g. a worktree's example opened by the main checkout's
 *   language server:  the same path under THAT checkout's `build/` (epic `spanish` P21)
 *   - `<worktree>/app/spaces/@spell/examples/Solitaire` => `<worktree>/spell-app/build/spaces/@spell/...`
 *   - Before, it went beside its source, untracked:  that server reads it as a `@local/<folder>` project.
 * - A project anywhere else -- a temporary `@local/<folder>` group, a VS Code workspace elsewhere:
 *   `projectFolder` itself, beside its source, as before `build/`.
 *   - NEVER a `build/` inside its root's folder:  that would list as one of its projects.
 * - `folders`:  where the packages, spell.spaces and `build/` are.
 *   - `environment`'s by default;  tests pass their own.
 */
export function buildFolderFor(projectFolder: string, folders: BuildFolders = environment): string {
  const mirrors: Array<[string | undefined, string]> = [
    [folders.repoDir && resolve(folders.repoDir, "tests"), folders.buildDir],
    [folders.packagesDir, folders.buildDir],
    [folders.spellSpacesDir, spacesBuildDir(folders)],
    // each more spaces folder its own, as a page server given it with `--spaces` names it
    ...(folders.moreSpaces ?? []).map(({ dir }): [string, string] => [
      dir,
      resolve(folders.buildDir, `${SPACES_BUILD}.${SRV.spacesTag(dir)}`)
    ])
  ]
  for (const [from, to] of mirrors) {
    const inside = insidePath(from, projectFolder)
    if (inside) return resolve(to, inside)
  }
  const other = checkoutHolding(projectFolder)
  return other ? resolve(other, "build", insidePath(other, projectFolder)!) : projectFolder
}

/**
 * The build folder of the spaces `folders` names (`spellSpacesDir`), under its `buildDir`:  `buildFolderFor()`'s mirror.
 * - the kit's own spell.spaces (`defaultSpellSpacesDir`, or none given):  `build/spell-spaces/`, as always
 * - any other, a project's served by `--spaces` or named by `SPELL_SPACES_DIR` (`yarn clone`, `spell lint`):  its own,
 *   named as the page server's files are, `build/spell-spaces.<folder>-<hash>/` (`SRV.spacesTag()`)
 *   - Why:  every page server, compile and lint on a project's spaces wrote into the one `build/spell-spaces/`, so a
 *     project two checkouts share (one another imports, read through its built declarations) was whichever compiled
 *     it last, and an agent's half-built project landed where the person's editor reads.
 */
export function spacesBuildDir(folders: BuildFolders = environment): string {
  const { spellSpacesDir, defaultSpellSpacesDir } = folders
  const own = !spellSpacesDir || !defaultSpellSpacesDir || resolve(spellSpacesDir) === resolve(defaultSpellSpacesDir)
  return resolve(folders.buildDir, own ? SPACES_BUILD : `${SPACES_BUILD}.${SRV.spacesTag(spellSpacesDir)}`)
}

/** The kit's own spaces' build folder, in `build/`;  another spaces folder's adds its tag (`spacesBuildDir()`). */
export const SPACES_BUILD = "spell-spaces"

/** Path of `folder` inside `from`, if it's inside it:  `undefined` for `from` itself, or a folder outside it. */
function insidePath(from: string | undefined, folder: string): string | undefined {
  return SRV.pathInside(from, folder) || undefined
}

/**
 * The spell-app checkout whose `spaces/` or `tests/` holds `projectFolder`, if any:
 * the nearest folder above it with a `package.json` named `spell-app`.
 * - So a project of another checkout builds into that checkout's `build/`:  see `buildFolderFor()`.
 * - `undefined` for a project in no checkout's `spaces/` or `tests/`.
 */
function checkoutHolding(projectFolder: string): string | undefined {
  const spaces = findUp(dirname(projectFolder), (dir) => {
    if (!SPACE_FOLDERS.has(basename(dir))) return false
    const packageFile = resolve(dirname(dir), "package.json")
    return existsSync(packageFile) && JSON.parse(readFileSync(packageFile, "utf8")).name === SPELL_APP
  })
  return spaces && dirname(spaces)
}

/** The folders of a spell-app checkout that hold projects:  its built-in spaces, and its tests'. */
const SPACE_FOLDERS = new Set(["spaces", "tests"])

/** spell-app's package name, in a checkout's `package.json`. */
const SPELL_APP = "spell-app"

/**
 * Where `buildFolderFor()` mirrors from, and to.
 * - `packagesDir`, `buildDir`:  where the repo's packages are (its root, epic `repo-split` P8) and its `build/`
 * - `repoDir`:  the checkout, whose `tests/` mirror too
 * - `spellSpacesDir`:  spell-spaces, mirrored under its build folder (`spacesBuildDir()`)
 * - `defaultSpellSpacesDir`:  the kit's own spell.spaces, mirrored under `build/spell-spaces/`;  left out:
 *   `spellSpacesDir` is taken as the kit's own
 * - `moreSpaces`:  more spaces folders served beside it, each mirrored under its own,
 *   `build/spell-spaces.<folder>-<hash>/` (`SRV.spacesTag()`)
 */
export type BuildFolders = {
  packagesDir: string
  buildDir: string
  repoDir?: string
  spellSpacesDir?: string
  defaultSpellSpacesDir?: string
  moreSpaces?: MoreSpaces[]
}

/**
 * Where project `projectId`'s built files go, inside the checkout's build folder:
 * its index's `buildFolder`, `/`-separated.
 * - e.g. `spaces/@spell/examples/Solitaire`, for `build/spaces/@spell/examples/Solitaire`
 * - No `../` (decision J33):  a Python web app names it so, and `spell_quart.built_folder()` finds the checkout's.
 * - `undefined` for a project whose built files sit beside its source (`buildFolderFor()`).
 */
export function buildFolderInBuild(projectId: string): string | undefined {
  const projectFolder = SP.SpellLocation.getProjectLocation(projectId).serverPath
  const buildFolder = buildFolderFor(projectFolder)
  if (buildFolder === projectFolder) return undefined
  return relative(environment.buildDir, buildFolder).split(sep).join("/")
}

/**
 * SIDE EFFECT:  throws a 404 (`SRV.HttpError`) when `folder`, project `projectId`'s, is a GROUP's folder:  it holds
 * projects (a folder with a project file of its own), and has no project file itself.
 * - Read as a project, `getIndex()` found none of its own files there, and wrote `DEFAULT_FILE` and a project file into
 *   it:  the folder was a project from then on, its group gone, and every project in it unreachable by its address
 *   (`@acme/tools/jobs` "isn't a project").  A page asking for a group's address as a project's did it.
 * - A project's folder that holds projects of its own (it has a project file) is a project, as it always was.
 */
function refuseGroupFolder(projectId: string, folder: string): void {
  if (hasProjectFile(folder) || !holdsProjects(folder)) return
  throw new SRV.HttpError(404, `${projectId} is a group of projects, not a project:  its folder holds projects`)
}

/** Does `folder` hold a project:  a folder in it with a project file?  None when it isn't there. */
function holdsProjects(folder: string): boolean {
  try {
    return readdirSync(folder, { withFileTypes: true }).some(
      (entry) => entry.isDirectory() && hasProjectFile(resolve(folder, entry.name))
    )
  } catch {
    return false
  }
}

/** Default file created for a brand-new project, or when `getIndex()` finds a project with zero files. */
const DEFAULT_FILE = {
  filePath: "/Untitled.spell",
  contents: "// New file"
} as const

/**
 * Return list of client projects for `domainId` (a `projectRoot` path like `owen@spell`) as JSON blob.
 * - Format: `[ "<project-path>"... ]`, e.g. `["owen@spell/myProject", ...]`.
 * - Spaces' own folders (`SPACES.isSpaceName()`, e.g. `__members/`) are never projects.
 * - Lists (non-empty) subfolders of `domain`'s `serverPath` as project names:
 *   a "project" is just a folder on disk.
 * - A root whose folder doesn't exist yet has no projects:  `[]`, e.g. `@spell/guides` before its first guide.
 *   Creating a project makes the folder.
 */
export const getProjectList = async (domainId: string): Promise<SP.ProjectList> => {
  const domain = SP.SpellLocation.getProjectRoot(domainId)
  if (!(await fileUtils.pathExists(domain.serverPath))) return []
  const options = { includeFolders: true, includeFiles: false, namesOnly: true, ignoreEmptyFolders: true }
  // an org's own list (`@acme`) never lists its groups (`@acme/tools`) as projects:  each is a group of its own
  const isGroup = (name: string) => `${domain.projectRoot}/${name}` in SP.SpellSetup.projectRoots
  const projectNames = (await fileUtils.getFolderContents(domain.serverPath, options)).filter(
    (name) => !SPACES.isSpaceName(name) && SP.SpellLocation.isValidPathSegment(name) && !isGroup(name)
  )
  return Promise.all(
    projectNames.map(async (projectName) => {
      const path = `${domain.projectRoot}/${projectName}`
      const { title, description, onHome, imports, unsaved } = await loadProjectFile(path)
        .then((file) => file as ProjectFileWithMark)
        .catch((): ProjectFileWithMark => ({ imports: [] }))
      const files = imports.map((each) => each.path)
      const language = languageOf(files)
      const isSite = await holdsSite(resolve(domain.serverPath, projectName), files)
      const hasThumbnail = await fileUtils.pathExists(resolve(domain.serverPath, projectName, SPACES.PROJECT_THUMBNAIL))
      return {
        path,
        ...(title && { title }),
        ...(description && { description }),
        ...(language && { language }),
        ...(isSite && { isSite }),
        ...(onHome === false && { onHome }),
        ...(hasThumbnail && { hasThumbnail }),
        ...(unsaved && { unsaved })
      }
    })
  )
}

/**
 * The language a project's spell files are all written in, by their names (`Carta.es.spell` => `es`):
 * `undefined` for English, or a mix.  Its other files (`styles.css`) say nothing.
 */
function languageOf(files: string[]): string | undefined {
  const spellFiles = files.filter((file) => SP.isSpellSourceName(file))
  const languages = new Set(spellFiles.map((file) => SP.Language.langOfFile(file) ?? "en"))
  const [language] = languages
  return languages.size === 1 && language !== "en" ? language : undefined
}

/** Does one of the project at `folder`'s own spell files, `files`, declare a site?  NEVER throws:  an unreadable one doesn't. */
async function holdsSite(folder: string, files: string[]): Promise<boolean> {
  for (const file of files.filter((each) => each.startsWith("/") && SP.isSpellSourceName(each))) {
    const text = await fileUtils.loadTextFile(resolve(folder, file.slice(1)), "OPTIONAL").catch(() => null)
    if (text && declaresSite(text)) return true
  }
  return false
}

/**
 * `GET /api/projects/readme/<group>` -- an org group's README, for its page (epic `editor` P47, Q99 A):
 * `{ readme }`, the text of `README.md` in the group's folder;  `{}` when it has none.
 * - Only an org's group (`SPACES.orgGroups`):  anything else, 404.
 */
export const request_getGroupReadme = respondWithJSON(async (request): Promise<SPACES.GroupReadme> => {
  const group = decodeURIComponent(tailOf(request, SPACES.GROUP_README_URL)).replace(/\/+$/, "")
  if (!SPACES.orgGroups.includes(group as SP.ProjectRootPath))
    throw new SRV.HttpError(404, `${group} isn't an org's group`)
  const file = resolve(SP.SpellLocation.getProjectRoot(group).serverPath, SPACES.GROUP_README_FILE)
  const readme = await fileUtils.loadTextFile(file, "OPTIONAL").catch(() => null)
  return readme ? { readme } : {}
})

/**
 * `GET /api/projects/list/<group>` -- list projects in a group, e.g. `/api/projects/list/@spell/examples`.
 * - Returns: `SP.ProjectList`, each project's address, and its title and description if its file has them:
 *   `[{ path: "@spell/examples/TaskList", title: "Task List", description: "..." }, { path: "@spell/examples/calculator" }]`.
 * - Failure: 500 (via `respondWithJSON`) if the place isn't a known group's (`SP.SpellUrls.projectIdFor()`).
 */
export const request_getProjectList = respondWithJSON(async (request) => {
  return await getProjectList(SP.SpellUrls.projectIdFor(tailOf(request, SP.SpellUrls.LIST)))
})

////////////////
// ## Project index
////////////////

/**
 * Ends of the names of files spell WRITES, which are never one of a project's own files.
 * - Listed, `getIndex()` would make a `.js` one an import of the project, and parse the rest as spell.
 * - Its words files, e.g. `Solitaire.en.js`, are left out by `SP.SpellWords.isWordsFile()`;
 *   another name's, e.g. `calculator.en.js` in a copy named `calc2`, by `isWordsFileOnDisk()`.
 * - The old names are here too (`OLD_BUILT_SUFFIXES`).
 */
const GENERATED_SUFFIXES = [
  ...BUILT_SUFFIXES, // `Solitaire.spell.js`, `.spell.tsx`, `.spell.py`, `.elements.spell.js`, `.scopes.js`
  SP.SNAPSHOT_JS_SUFFIX, // `Solitaire.snapshot.js`, a test fixture's snapshot of its compiled output
  ...OLD_BUILT_SUFFIXES
]

/**
 * Folders inside a project that `getIndex()` never walks into, by name, at any depth:  what tools put there isn't its source.
 * - `build`, `dist`:  what's built, a compiled `.js` would become one of its imports.
 * - `node_modules`:  someone else's code, and a project in an ordinary web app's folder has one.
 */
const FOLDERS_NOT_SOURCE = new Set(["build", "dist", "node_modules"])

/**
 * Should `getIndex()` stay out of folder `relativePath`, inside the project in folder `projectFolder`?
 * - `__draft/`, `versions/`:  a person's drafts and saved versions (`ProjectDrafts.isPrivatePath()`)
 * - spaces' own names, e.g. `__data/` (`SPACES.isSpaceName()`);  `__snapshots__/` is NOT one of them, and is walked
 * - `FOLDERS_NOT_SOURCE`
 * - a folder with a project file of its own:  a project inside this one, whose files are its own
 * - a name an address can't say (`SP.SpellLocation.isValidPathSegment()`), which would stop the whole project listing
 */
function isFolderOutsideProject(projectFolder: string, relativePath: string): boolean {
  const name = basename(relativePath)
  return (
    ProjectDrafts.isPrivatePath(relativePath) ||
    SPACES.isSpaceName(name) ||
    FOLDERS_NOT_SOURCE.has(name) ||
    !SP.SpellLocation.isValidPathSegment(name) ||
    hasProjectFile(resolve(projectFolder, relativePath))
  )
}

/**
 * Given a file `name`, return `true` if we should add it to the manifest.
 * - `name` is its bare name, `Usage.spell`, with no folder.
 * - RENAME: shares its extension list with `isPreloadFile()` below, kept a separate function so they CAN diverge.
 *   They have:  this one also leaves out compiled output, snapshots, scope packs, page files and words files.
 * - Leaves out spaces' own names, by the list spaces keeps (`SPACES.isSpaceName()`, decision J52):
 *   `__init__.js` or `__helpers__.spell` still list.
 * - Lists property editor pages (`SP.EDITOR_PAGE_SUFFIX`, `Card.editor.html`):  the editor opens them as text.
 */
const manifestExtensions = [SP.SPELL_SUFFIX, ".css", ".js", ".jsx", SP.EDITOR_PAGE_SUFFIX]
export function isManifestFile(name: string, projectName = "") {
  if (SPACES.isSpaceName(name)) return false
  if (GENERATED_SUFFIXES.some((suffix) => name.endsWith(suffix))) return false
  if (SP.SpellWords.isWordsFile(name, projectName)) return false
  return manifestExtensions.some((extension) => name.endsWith(extension))
}

/** Given a file `name`, return `true` if we should preload it (fetch `contents` eagerly in `getIndex()`). */
function isPreloadFile(name: string) {
  return manifestExtensions.some((extension) => name.endsWith(extension))
}

/**
 * Is file `filePath`, from folder `folder`, ANY project's words file -- e.g. `calculator.en.js`, left in a copy named `calc2`?
 * - `isManifestFile()` knows the project's own by its name;  an old name's needs its text read.
 * - Named as one (`SP.SpellWords.isWordsFile()`), and written as one (`SP.SpellWords.isWordsScript()`):
 *   a helper with a name like one, `socket.io.js`, still lists.
 * - Left where it is, never deleted:  it may be the only copy of that project's words.
 *   Compiling writes the new name's.
 * - NEVER throws:  a file it can't read lists.
 */
async function isWordsFileOnDisk(folder: string, filePath: string): Promise<boolean> {
  if (!SP.SpellWords.isWordsFile(basename(filePath))) return false
  const text = await fileUtils.loadTextFile(resolve(folder, filePath), "OPTIONAL").catch(() => null)
  return text !== null && SP.SpellWords.isWordsScript(text)
}

/**
 * Path on disk of a project's file:  the one it has, `__project.json5` or an old `project.json`.
 * - Else where `__project.json5` would be (`projectFileFor()`).
 */
export function projectFilePath(projectId: string): string {
  return projectFileFor(SP.SpellLocation.getProjectLocation(projectId).serverPath)
}

/** Load a project's file (`projectFilePath()`), as JSON5;  `{ imports: [] }` if it has none, or no imports. */
export async function loadProjectFile(projectId: string): Promise<ProjectFileJSON> {
  const existing: Partial<ProjectFileJSON> | null = await fileUtils.loadJSONFile(projectFilePath(projectId), "OPTIONAL")
  return { ...existing, imports: existing?.imports ?? [] }
}

/**
 * A project's SETTINGS, for reading:  its file's (`loadProjectFile()`), over the defaults of its group file
 * (`SP.GROUP_FILE`), the nearest walking up from the folder holding it, one level (`withGroupDefaults()`).
 * - A key only the group gives, the project gets;  a key both give, the project's;  two objects (`places`) merge by
 *   name, the project's entry winning whole.
 * - A place's saved answers' folder from the group's file is handed on as a path from the project's folder.
 * - Read fresh on each call, the group's file too.
 * - `file`:  its project file, when read already.
 * - NEVER for a save:  `saveProjectFile()` is given `loadProjectFile()`'s, so a group's defaults never go into it.
 */
export async function loadProjectSettings(projectId: string, file?: ProjectFileJSON): Promise<ProjectSettingsJSON> {
  const folder = SP.SpellLocation.getProjectLocation(projectId).serverPath
  const project = file ?? (await loadProjectFile(projectId))
  return await withGroupDefaults<ProjectSettingsJSON>(project, folder, { groupDepth: groupDepthOf(projectId) })
}

/**
 * Save a project's file, as `__project.json5`, its comments kept (`editJSON5File()`, decision T1).
 * - Pass what `loadProjectFile()` gave you, changed:  a key `contents` leaves out is removed.
 * - SIDE EFFECT:  an old `project.json` is written as `__project.json5`, and removed.
 */
export async function saveProjectFile(projectId: string, contents: ProjectFileJSON): Promise<boolean> {
  const existing = projectFilePath(projectId)
  const file = SP.SpellLocation.getFileLocation(projectId, SP.PROJECT_FILE).serverPath
  const source = (await fileUtils.loadFile(existing, fileUtils.FORMAT.TEXT, "OPTIONAL")) ?? ""
  const saved = await fileUtils.saveTextFile(file, json5Edited(source, contents))
  if (existing !== file) await fileUtils.deletePath(existing)
  return saved
}

/** Options of `getIndex()`. */
export type GetIndexOptions = {
  /**
   * When the synced imports are saved to the project's file:
   * - `"always"` (the default):  the editor's server, where a new project gets its file this way
   * - `"if it has one"`:  only into a project file that's already there
   */
  saving?: "always" | "if it has one"
  /**
   * Whose text it lists (epic `editor` P24):
   * - `"your drafts"` (the default):  the editor's, which edits your drafts
   * - `"published"`:  the disk reader's, so the language server and `spell compile` read what's published
   */
  reading?: "your drafts" | "published"
  /** Whose drafts `"your drafts"` lists, by address (`ana@rs`);  default this machine's person (epic `atmosphere` P26). */
  person?: string
}

/**
 * Return `index` for a project as a JSON blob -- see `ProjectIndexJSON`.
 * - `manifest` portion always reflects current state of file system.
 *   - Every file of the project, sub-folders too, e.g. `Button/Usage.spell`:  see `isFolderOutsideProject()`.
 * - `imports` portion is synced with `manifest`:  missing files left out, new files appended as `active`.
 *   - SIDE EFFECT:  a new file's import is saved to disk, in the project's file (`saveProjectFile()`).
 *   - Except a file only your draft has (a new document before its first Publish, Q23):  in your index alone, at the
 *     end, never written into the project file, which is everyone's;  the next index after its Publish writes it there
 *     (epic `editor` I391:  Design's first sample made Solitaire's committed project file name its samples file).
 *   - A missing file's import is left out of the index, but NEVER out of the project file:
 *     a file gone for a moment (written again as a new copy, a git checkout) comes back in its place,
 *     not appended at the end -- the order of its imports is the order the program runs them (epic `language` T75).
 *     Deleting a file takes its import out (`deleteFile()`).
 *   - Unless `saving` is `"if it has one"` and the folder has no project file:  then it's synced in memory only.
 *     The disk reader passes that (`installDiskFetch()`), so opening loose spell files in an editor or on the
 *     command line never writes a project file into their folder.
 * - HACKY: if project has zero manifest-worthy files, creates `DEFAULT_FILE` so there's always at least one.
 * - NEVER a group's folder, one holding projects with no project file of its own (`refuseGroupFolder()`):  404, and
 *   nothing written.
 */
export const getIndex = async (
  projectId: string,
  { saving = "always", reading = "your drafts", person = thisMachinesPerson().address }: GetIndexOptions = {}
): Promise<ProjectIndexJSON> => {
  const location = SP.SpellLocation.getProjectLocation(projectId)
  refuseGroupFolder(projectId, location.serverPath)

  // Get non-hidden files in project which the front-end knows how to deal with
  const ignoreFolder = (relativePath: string) => isFolderOutsideProject(location.serverPath, relativePath)
  const inside = await fileUtils.getFilesInside(location.serverPath, { ignoreFolder })
  const listed = inside.filter((filePath) => isManifestFile(basename(filePath), location.projectName))
  const isWords = await Promise.all(listed.map((name) => isWordsFileOnDisk(location.serverPath, name)))
  let fileNames = listed.filter((_name, index) => !isWords[index])
  // a file only drafted so far, e.g. a new document before its first Publish (Q23), is the project's too
  const drafts = reading === "your drafts" ? await draftsOf(projectId, person) : undefined
  // ... but in your index alone:  never written into the project file, which is everyone's (epic `editor` I391)
  const onlyDrafted = new Set<string>()
  for (const filePath of (await drafts?.draftedFiles()) ?? []) {
    const name = filePath.replace(/^\/+/, "")
    if (fileNames.includes(name) || !isManifestFile(basename(name), location.projectName)) continue
    fileNames.push(name)
    onlyDrafted.add(SP.SpellLocation.getFileLocation(projectId, name).path)
  }

  // a code file the project file names, `clipboard.ts`, which its Spell calls (`call native`):
  // only when named, so a `.lib.ts`, `.app.py` or snapshot beside a project never becomes one of its files
  for (const { path } of (await loadProjectFile(projectId)).imports) {
    if (SP.SpellLocation.isAddress(path) || !SP.NativeCode.languageOf(path)) continue
    const name = path.replace(/^\/+/, "")
    if (!fileNames.includes(name) && inside.includes(name)) fileNames.push(name)
  }

  // HACKY: make sure we have at least one valid file by creating a default file
  if (!fileNames.length) {
    await createFile(projectId, DEFAULT_FILE.filePath, DEFAULT_FILE.contents)
    fileNames = [DEFAULT_FILE.filePath]
  }

  // create manifest including created/modified/size info per file
  // in the files' order, not in whichever order the disk answers
  const manifest: ManifestJSON = {}
  const entries = await Promise.all(
    fileNames.map(async (name) => {
      const location = SP.SpellLocation.getFileLocation(projectId, name)
      // only drafted so far:  nothing on disk to say
      if (!(await fileUtils.pathExists(location.serverPath)))
        return [location.path, { created: 0, modified: 0, size: 0 }] as const
      const { created, modified, size } = await fileUtils.getPathInfo(location.serverPath)
      return [location.path, { created, modified, size }] as const
    })
  )
  for (const [path, info] of entries) manifest[path] = info

  // get `imports` from existing imports file if present
  const importsFile = await loadProjectFile(projectId)
  // what the file says, kept for its save:  a missing file's import stays in its place there
  const saidImports = [...importsFile.imports]
  const existingPaths = { ...manifest }
  importsFile.imports = importsFile.imports.filter(({ path }: { path: string }) => {
    // Full paths including projectId refer to other projects
    // So assume we should leave them alone.
    if (SP.SpellLocation.isAddress(path)) return true

    // Get the location relative to this project
    const location = SP.SpellLocation.getFileLocation(projectId, path)
    // not there now:  left out of the index only
    if (!existingPaths[location.path]) return false

    // otherwise return from existing so we know it was found below
    delete existingPaths[location.path]
    return true
  })
  // Anything left in `existingPaths` is MISSING from the imports,
  // add at the end of the imports as `active`.
  const added: ProjectFileJSON["imports"] = []
  // ... and those to write into the project file:  not a file only your draft has, which it names once it's published
  const addedOnDisk: ProjectFileJSON["imports"] = []
  Object.keys(existingPaths).forEach((path) => {
    const location = new SP.SpellLocation(path)
    if (!location.filePath) return
    // Record as a local `filePath` string, which includes the folder / leading slash
    const entry = { path: location.filePath, active: true }
    added.push(entry)
    if (!onlyDrafted.has(path)) addedOnDisk.push(entry)
  })
  importsFile.imports.push(...added)

  // Save the new imports, if there are any
  // NOTE: we explicitly do not save the `manifest`
  const mayWrite = saving === "always" || hasProjectFile(location.serverPath)
  if (addedOnDisk.length && mayWrite)
    await saveProjectFile(projectId, { ...importsFile, imports: [...saidImports, ...addedOnDisk] })

  // Set `contents` for the active imports
  await Promise.all(
    importsFile.imports.map(async (entry) => {
      const { path, active } = entry
      if (!active || !isPreloadFile(path)) return
      const location = SP.SpellLocation.getFileLocation(projectId, path)
      entry.contents = (await drafts?.read(location.filePath!)) ?? (await fileUtils.loadFile(location.serverPath))
    })
  )

  // return manifest and imports
  const { title, version, exports, targets, spellVersion, listsStartAt, development, componentPack } = importsFile
  // its places and how long they hold what they read:  over its group's defaults
  const { holdReadsFor, places } = await loadProjectSettings(projectId, importsFile)
  const buildFolder = buildFolderInBuild(projectId)
  // its names dictionaries, beside its project file:  so a compile asks for no other (epic `editor` I68)
  const namesLanguages = [...SP.Language.all.keys()].filter((lang) =>
    inside.includes(`${location.projectName}${SP.namesSuffixFor(lang)}`)
  )
  return {
    imports: importsFile.imports,
    manifest,
    title,
    version,
    exports,
    targets,
    spellVersion,
    listsStartAt,
    ...(holdReadsFor !== undefined && { holdReadsFor }),
    development,
    buildFolder,
    ...(namesLanguages.length > 0 && { namesLanguages }),
    ...(places && { places }),
    ...(componentPack && { componentPack })
  }
}

/**
 * `GET /api/projects/index/<project>` -- fetch (and resync) a project's index.
 * - e.g. `/api/projects/index/@spell/examples/Solitaire`
 * - Returns: `ProjectIndexJSON`.
 * - Failure: 500 if the place isn't a project's (`SP.SpellUrls.projectIdFor()`).
 */
export const request_getIndex = respondWithJSON(async (request) => {
  const projectId = SP.SpellUrls.projectIdFor(tailOf(request, SP.SpellUrls.INDEX))
  return await getIndex(projectId, { person: personOf(request) })
})

/**
 * The themes a site of project `projectId` may wear, by name:  each theme file's URL, `<name>.theme.json5` at the top
 * of the project's folder, or of a project it imports (`/spaces/@acme/brand/harbor.theme.json5`).
 * - Its own first, then each project it imports, in its project file's order, and theirs in turn:  the first of a
 *   name wins.
 * - An inactive import, one not there, or one met already, is passed over.
 * - So a running site asks for no theme file that isn't there (`SiteThemes`):  the browser logs every 404.
 * - Only what's on disk:  a theme file is never drafted.
 */
export async function themesOf(projectId: string, seen = new Set<string>()): Promise<Record<string, string>> {
  if (seen.has(projectId)) return {}
  seen.add(projectId)
  const folder = SP.SpellLocation.getProjectLocation(projectId).serverPath
  if (!existsSync(folder)) return {}
  const themes: Record<string, string> = {}
  for (const file of readdirSync(folder).sort()) {
    if (!file.endsWith(THEME_SUFFIX)) continue
    themes[file.slice(0, -THEME_SUFFIX.length)] = SP.SpellUrls.fileUrl(`${projectId}/${file}`)
  }
  const { imports } = await loadProjectFile(projectId)
  for (const { path, active } of imports) {
    if (active === false || !SP.SpellLocation.isAddress(path)) continue
    for (const [name, url] of Object.entries(await themesOf(path, seen))) themes[name] ??= url
  }
  return themes
}

/** A theme file's suffix:  `harbor.theme.json5`. */
const THEME_SUFFIX = ".theme.json5"

/**
 * `GET /api/projects/themes/<project>` -- the themes a site of the project may wear:  see `themesOf()`.
 * - e.g. `/api/projects/themes/@acme/shop` => `{ "harbor": "/spaces/@acme/brand/harbor.theme.json5" }`
 * - Failure:  500 if the place isn't a project's (`SP.SpellUrls.projectIdFor()`).
 */
export const request_getThemes = respondWithJSON(async (request) => {
  return await themesOf(SP.SpellUrls.projectIdFor(tailOf(request, SP.SpellUrls.THEMES)))
})

/**
 * EVERY file of project `projectId`, as paths from it (`/Solitaire.spell`, `/__thumbnail.png`):  what Export zips.
 * - More than its index:  pictures and any other file, and its project file (`__project.json5`).
 * - Left out, as they're not the project's to move:
 *   - what spell builds for it (`Solitaire.spell.js`, its words, its declarations), and what's in `build/` or `dist/`
 *   - spaces' own names but its project file:  its drafts and versions (`__draft/`, `versions/`), its data ...
 *   - hidden files (`.DS_Store`), and a project inside it
 * - Only what's on disk:  a file only drafted so far is in its index, which the editor reads too.
 */
export async function everyFileOf(projectId: string): Promise<string[]> {
  const location = SP.SpellLocation.getProjectLocation(projectId)
  const folder = location.serverPath
  const ignoreFolder = (relativePath: string) => isFolderOutsideProject(folder, relativePath)
  const files: string[] = []
  for (const filePath of await fileUtils.getFilesInside(folder, { ignoreFolder })) {
    const name = basename(filePath)
    if (SPACES.isSpaceName(name) && !SP.isProjectFile(name)) continue
    if (GENERATED_SUFFIXES.some((suffix) => name.endsWith(suffix))) continue
    if (filePath === name && isGeneratedFileOf(name, location.projectName ?? "")) continue
    if (await isWordsFileOnDisk(folder, filePath)) continue
    files.push(`/${filePath}`)
  }
  return files
}

/**
 * `GET /api/projects/files/<project>` -- every file of a project, for Export:  see `everyFileOf()`.
 * - e.g. `/api/projects/files/@spell/examples/Solitaire` => `["/Solitaire.spell", ..., "/__project.json5"]`
 * - Failure:  500 if the place isn't a project's (`SP.SpellUrls.projectIdFor()`).
 */
export const request_getEveryFile = respondWithJSON(async (request) => {
  return await everyFileOf(SP.SpellUrls.projectIdFor(tailOf(request, SPACES.PROJECT_FILES_URL)))
})

/**
 * The still-encoded rest of `request`'s path after `prefix`, e.g. `@spell/examples` for `/api/projects/list/...`.
 * - From the path AS IT ARRIVED (`originalUrl`):
 *   a route's params are decoded whole, and a place is decoded part by part (`SP.SpellUrls`, rule 4).
 */
function tailOf(request: Request, prefix: string): string {
  const path = request.originalUrl.split(/[?#]/)[0]!
  const at = path.indexOf(prefix)
  return at < 0 ? "" : path.slice(at + prefix.length)
}

////////////////
// ## Get/save project files
////////////////

/**
 * The file a file's URL names, as a `SpellLocation`.
 * - e.g. `/spaces/@spell/examples/Solitaire/Solitaire.spell` or `/api/projects/file/<project>/<file>`
 * - Split by its group and project BEFORE any path is made (`SP.SpellUrls.fileForUrl()`),
 *   then checked part by part (`new SP.SpellLocation()`).
 * - throws `TypeError` if it names no project's file
 */
export function locationForUrl(url: string): SP.SpellLocation {
  return SP.SpellLocation.getFileLocation(SP.SpellUrls.fileForUrl(url).path)
}

/**
 * Path on disk of file `serverPath`, or of its OLD name when it's a `.json5` file not there yet
 * (epic `people-and-orgs` P12).
 * - `Errors.declarations.json5` is read from an `Errors.declarations.json` that a compile before the rename left,
 *   until the project compiles again.
 */
export function fileOrOldName(serverPath: string): string {
  if (!serverPath.endsWith(".json5") || existsSync(serverPath)) return serverPath
  const old = serverPath.slice(0, -1)
  return existsSync(old) ? old : serverPath
}

/**
 * `GET /spaces/<project>/<file>` -- one project file, as it is on disk, e.g. `/spaces/@spell/examples/Solitaire/Solitaire.spell`.
 * - A file spell BUILDS (`Solitaire.spell.js`, `.scopes.js` ...) is served from the project's build folder
 *   (`serverPath`):  its URL sits beside its source's.
 * - Returns:  raw file body via `SRV.Reply.sendFile()`, `{ dotfiles: "allow" }`, so dotfiles can be fetched too.
 * - `?as=javascript`, for a javascript or TypeScript code file (`clipboard.ts`, for `call native`):
 *   its javascript, the types taken out (`codeFileAsJavascript()`), for the editor's runner to import.
 *   - Its mime type is set from its extension, `.js` as javascript:
 *     so a runner imports a compiled project from here, and `<spell-viewer>` loads its scope pack.
 * - Failure:
 *   - 404 (via `responseUtils.sendFile()`) if file not found
 *   - 400 if the URL names no project's file (no file after the project, an unknown group, a bad part)
 * - NOTE: deliberately NOT wrapped in `respondWithJSON`:
 *   that would send a JSON body on top of the file we already streamed.
 *   We catch by hand instead, so a rejection can't go unhandled and hang the client.
 */
/**
 * `GET /spaces/<group>/static/<picture>` -- a picture in a group folder's `static/` folder, beside its
 * `__group.json5` (`groupStaticFile()`, epic `data-explorer` P13), e.g. `/spaces/@acme/tools/static/logo.svg`:  the
 * group's projects share it, for their startup screen's logo, their tab's icon, any page's `<image>`.
 * - Any other address goes on (`next()`):  a project's file (`request_getFile()`), or refused, as before.
 */
export function request_getGroupFile(request: Request, response: Response, next: () => void) {
  const address = request.originalUrl.slice(
    request.originalUrl.indexOf(SP.SpellUrls.SPACES) + SP.SpellUrls.SPACES.length
  )
  const file = groupStaticFile(address, { spaces: environment.spaceFolders.spaces, more: environment.moreSpaces })
  if (!file) return next()
  responseUtils.sendFile(response, file).catch((error: Error) => {
    if (!response.headersSent) responseUtils.sendError(response, 500, error)
  })
}

/**
 * Why a request's built file isn't there, by request:  what its project's compile said (`ProjectBuild.builtFirst()`).
 * - `request_getFile()` answers with it in place of the file system's "ENOENT ... stat" (I50).
 */
export const buildFailures = new WeakMap<Request, string>()

export const request_getFile = async (request: Request, response: Response) => {
  let location: SP.SpellLocation
  try {
    location = locationForUrl(request.originalUrl)
  } catch (error) {
    return responseUtils.sendError(response, 400, error as Error)
  }
  if (location.filePath && ProjectDrafts.isPrivatePath(location.filePath)) {
    return responseUtils.sendError(response, 404, new Error(`${location.path} not found`))
  }
  try {
    const drafts =
      isDraftable(location) || isBuiltFile(location) ? await draftsFor(request, location.projectId) : undefined
    const draft = isDraftable(location) ? await drafts!.read(location.filePath!) : undefined
    // a code file `call native` calls, as javascript the editor's runner imports (epic `from-console` P10)
    if (request.query.as === "javascript" && SP.NativeCode.languageOf(location.serverPath) === "js") {
      const code = draft ?? (await readFile(location.serverPath, "utf8"))
      const filename = basename(location.serverPath)
      // loaded when asked:  its file brings esbuild and Solid's compiler, which nothing else here needs
      const { codeFileAsJavascript } = await import("spell/parser/spell/node/buildTsx")
      // bundled with what it imports by a relative path:  the runner links it in from a `blob:` URL
      return response.type(".js").send(await codeFileAsJavascript(code, { filename, path: location.serverPath }))
    }
    // its own type, by its extension:  a `.js` draft still imports as a script
    if (draft !== undefined) return response.type(extname(location.serverPath) || "txt").send(draft)
    // what spell built from your drafts is yours, never the shared build (`ProjectDrafts`, "Your build")
    const yourBuilt = isBuiltFile(location) ? await drafts!.builtPathOf(location.filePath!) : undefined
    const builtPath = yourBuilt ?? fileOrOldName(location.serverPath)
    // a built site's program cut into its pages' chunks, each loaded when its page first shows (epic `solid-2-final` P13)
    if (isBuiltFile(location) && location.file?.endsWith(SP.COMPILED_JS_SUFFIX)) {
      const { pages, page } = request.query
      if (pages === PageChunkFiles.LAZY || typeof page === "string") {
        const cut = await PageChunkFiles.of(builtPath)
        const text = typeof page === "string" ? cut.pages.get(page) : cut.main
        if (text === undefined)
          return responseUtils.sendError(response, 404, new Error(`${location.path}:  no page ${page}`))
        return response.type(".js").send(text)
      }
    }
    await responseUtils.sendFile(response, builtPath, { dotfiles: "allow" })
  } catch (error) {
    // Can't send an error body once the file has started streaming -- the client sees a truncated response.
    if (response.headersSent) return
    const failure = (error as NodeJS.ErrnoException).code === "ENOENT" ? buildFailures.get(request) : undefined
    responseUtils.sendError(response, 500, failure ? new Error(failure) : (error as Error))
  }
}

/****************
 * ### `PageChunkFiles`
 * A built site's program, cut into its main chunk and a chunk per page alone in its file (`SP.PageChunks`,
 * epic `solid-2-final` P13):  what `/spaces/<project>/<Project>.spell.js?pages=lazy` and `?page=<Class>` answer.
 * - Cut once per built file, kept by its path while its time and size stay the same.
 * - A program with no page alone in its file answers itself whole, with no mark:  the runner runs it as always.
 ****************/
export class PageChunkFiles {
  /** The query that asks for the main chunk:  `?pages=lazy`. */
  static readonly LAZY = "lazy"

  /** `path`'s chunks:  cut now, or kept from the last time. */
  static async of(path: string): Promise<ReturnType<typeof SP.PageChunks.split>> {
    const { mtimeMs, size } = await stat(path)
    const stamp = `${mtimeMs}:${size}`
    const known = PageChunkFiles.cut.get(path)
    if (known?.stamp === stamp) return known.chunks
    const chunks = SP.PageChunks.split(await readFile(path, "utf8"))
    PageChunkFiles.cut.set(path, { stamp, chunks })
    return chunks
  }

  /** Each built file cut, by its path, with the time and size it was cut at. */
  private static readonly cut = new Map<string, { stamp: string; chunks: ReturnType<typeof SP.PageChunks.split> }>()
}

/**
 * Save a file in a project, creating intervening folders as needed (see `fileUtils.saveFile()`).
 * - NOTE: `filePath` CAN include folder segments:
 *   `SpellLocation.getFileLocation()` and `fileUtils.saveFile()` both handle it.
 * - SIDE EFFECT: overwrites file wholesale, all at once, under the file lock:  the last save wins.
 * - TODO: format according to extension!!!
 */
export const saveFile = async (projectId: string, filePath: string, contents: any) => {
  const location = SP.SpellLocation.getFileLocation(projectId, filePath)
  return await fileUtils.saveFile(location.serverPath, contents)
}

/**
 * `POST /api/projects/file/<project>/<file>` -- save/overwrite one project file.
 * - e.g. `/api/projects/file/owen@spell/errors/1.spell`;  reading it is `GET /spaces/<project>/<file>`.
 * - Client sends: raw body as file contents.
 *   Text or JSON per `Content-Type`:  see the body parsing in `routes/appRoutes.ts`.
 * - Returns: `true` on success.
 * - Failure: 500 (via `respondWithJSON`) on invalid path or write error.
 */
export const request_saveFile = respondWithJSON(async (request) => {
  const location = locationForUrl(request.originalUrl)
  if (location.filePath && ProjectDrafts.isPrivatePath(location.filePath)) {
    throw new SRV.HttpError(400, `${location.path}:  a project's private folders are written by Publish alone`)
  }
  if (isBuiltFile(location)) {
    // built from your drafts:  your build, never the shared one (`ProjectDrafts`, "Your build")
    const drafts = await draftsFor(request, location.projectId)
    if (await drafts.hasDrafts()) {
      await drafts.saveBuilt(location.filePath!, request.body)
      return true
    }
  }
  // its first change keeps a project made from a start card (epic `mockup` I42);  what spell builds isn't one
  if (!isBuiltFile(location)) await noteAppChanged(location.projectId)
  if (!isDraftable(location) || typeof request.body !== "string") {
    await mayChangeOrDie(request, location.projectId, "save")
    return await saveFile(location.projectId, location.filePath!, request.body)
  }
  const drafts = await draftsFor(request, location.projectId)
  // a built-in's file, in a checkout:  the file itself, so the edit shows in git (epic `mockup` P20, r3)
  if (
    savesInPlace(location.projectId, {
      editsBuiltins: environment.editsBuiltins,
      viaHouseSite: isViaHouseSite(request)
    })
  ) {
    await drafts.saveToFile(location.filePath!, request.body)
    return true
  }
  // a page or its source is your draft:  a designer's (T47), whatever your role in its space
  await drafts.save(location.filePath!, request.body)
  return true
})

/**
 * Does a save to project `projectId`'s own file write the file itself, not your draft (epic `mockup` P20, r3)?
 * - Only a built-in project's (`@spell/library/...`, `@spell/sites/...`), never a frozen test project's
 *   (`@spell/test/...`)
 * - Never an example's or a guide's (`SPACES.isExampleProject()`, epic `mockup` T52):  an edit to one is your draft,
 *   which leaving it offers to keep as your own app, or (a manager of `@spell`) to publish into the example
 * - Never one of the editor's own pieces (`SPACES.isEditorPieceProject()`, epic `editor` J73, I329):  the editor
 *   you're using reads the published file, so an edit (typed, dragged, from the Inspector) is your draft, and only
 *   Publish changes the running editor
 * - only where `editsBuiltins` (`environment.editsBuiltins`:  the built-ins are this checkout's own source)
 * - never `viaHouseSite`:  a save from elsewhere on the house network stays a draft (`isViaHouseSite()`)
 */
export function savesInPlace(
  projectId: string,
  { editsBuiltins, viaHouseSite }: { editsBuiltins: boolean; viaHouseSite: boolean }
): boolean {
  if (!editsBuiltins || viaHouseSite || SPACES.isExampleProject(projectId) || SPACES.isEditorPieceProject(projectId)) {
    return false
  }
  return projectId.startsWith(BUILT_IN_SPACE) && !projectId.startsWith(FROZEN_TEST_PROJECTS)
}

/**
 * Did `request` come through the house-network site's Caddy, which marks what it passes on to the editor
 * (`HOUSE_SITE_HEADER`, `LocalSiteServer`'s `editorSite()`)?
 */
export function isViaHouseSite(request: Request): boolean {
  return !!request.headers[HOUSE_SITE_HEADER]
}

/** Where the built-in projects are:  `@spell/examples/Solitaire` ... */
const BUILT_IN_SPACE = "@spell/"
/** The frozen test projects, which a save never writes in place. */
const FROZEN_TEST_PROJECTS = "@spell/test/"

/**
 * Is file `location` saved as your DRAFT (`ProjectDrafts`, epic `editor` P24), not straight to its public file?
 * - A project's own file a person edits (`isManifestFile()`):  its spell, css, scripts.
 * - Never what spell builds, nor any other file (a `.txt`, a data file):  those are written as they are.
 */
export function isDraftable(location: SP.SpellLocation): boolean {
  if (!location.filePath || isBuiltFile(location)) return false
  return isManifestFile(location.file ?? "", location.projectName)
}

////////////////
// ## Project manipulation
////////////////

/**
 * Create project `projectId` by creating file at `filePath` (default `DEFAULT_FILE`) within it.
 * - Its project file says it's written for today's Spell, `spellVersion` (epic `language` P68):
 *   unless that first file IS its project file, an imported project's, which keeps the version it says.
 */
export const createProject = async (projectId: string, filePath: string, contents: any) => {
  refuseGroupFolder(projectId, SP.SpellLocation.getProjectLocation(projectId).serverPath)
  const location = SP.SpellLocation.getFileLocation(projectId, filePath || DEFAULT_FILE.filePath)
  const saved = await fileUtils.saveFile(location.serverPath, contents || DEFAULT_FILE.contents)
  // its file only names its Spell after its first file is there:  `getIndex()` lists that file
  if (!SP.isProjectFile(location.file ?? "")) await setSpellVersion(projectId)
  return saved
}

/**
 * `POST /api/projects/create/project` -- create a new project.
 * - Client sends body: `{ projectId, title?, filePath?, contents? }`.
 *   - `projectId`:  the new project's full path, e.g. `owen@spell/my-project`
 *   - `title`:  its title, when its name can't say it, `My Project!` -- see `setProjectTitle()`
 *   - `filePath` / `contents`:  default to `DEFAULT_FILE`
 * - Returns: updated project list (see `getProjectList()`) for `projectId`'s `projectRoot`.
 * - Failure: 500 if `projectId` is invalid, or on write error.
 */
export const request_createProject = respondWithJSON(async (request) => {
  const { projectId, title, filePath, contents } = request.body
  await createProject(projectId, filePath, contents)
  // an imported project file never says it's a start card's, unkept (epic `mockup` I42):  that's marked after
  await markUnsaved(projectId, null)
  await setProjectTitle(projectId, title)
  return await getProjectList(projectId)
})

/**
 * Duplicate project `projectId` as `newProjectId` -- recursive folder copy via `fileUtils.copyPath()`.
 * - Its build folder is NOT copied, nor what spell wrote for it beside its source:
 *   all named for the old project, e.g. `Old.spell.js`, `Old.en.js`.
 * - The copy's first compile writes its own.  See `forgetBuilt()`.
 */
export const duplicateApp = async (projectId: string, newProjectId: string) => {
  const location = SP.SpellLocation.getProjectLocation(projectId)
  const newLocation = SP.SpellLocation.getProjectLocation(newProjectId)
  await fileUtils.copyPath(location.serverPath, newLocation.serverPath)
  await forgetBuilt(location, newLocation)
  return true
}

/**
 * Copy project `projectId` as `newProjectId` with `drafts`' edits in it (epic `mockup` T52):
 * an example a person changed, saved as an app of their own.
 * - The copy's files are what they saw:  each drafted file's text is their draft's.
 * - Nobody's drafts or versions come along (`__draft/`, `versions/`):  the copy starts with none, other people's
 *   drafts of the example among them.
 * - Then their drafts of `projectId` go:  the example is back to what everyone sees, for them too.
 */
export async function duplicateWithDraft(projectId: string, newProjectId: string, drafts: ProjectDrafts) {
  await duplicateApp(projectId, newProjectId)
  const newFolder = SP.SpellLocation.getProjectLocation(newProjectId).serverPath
  for (const folder of [DRAFT_FOLDER, VERSIONS_FOLDER]) await fileUtils.deletePath(resolve(newFolder, folder))
  const mine = await drafts.drafts()
  for (const { filePath, mine: text } of mine) await saveFile(newProjectId, filePath, text)
  for (const { filePath } of mine) await drafts.discard(filePath)
}

/**
 * `POST /api/projects/duplicate/project` -- duplicate an existing project.
 * - Client sends body: `{ projectId, newProjectId, title?, withDraft? }`:  `title` the copy's, see `setProjectTitle()`.
 *   - `withDraft`:  the copy takes whoever's asking's drafts of `projectId`, which then go (`duplicateWithDraft()`,
 *     epic `mockup` T52)
 * - Returns: updated project list for `projectId`'s `projectRoot`.
 * - Failure: 500 if either id is invalid, or if `fse.copy()` rejects (e.g. `newProjectId` already exists).
 */
export const request_duplicateApp = respondWithJSON(async (request) => {
  const { projectId, newProjectId, title, withDraft } = request.body
  if (withDraft) await duplicateWithDraft(projectId, newProjectId, await draftsFor(request, projectId))
  else await duplicateApp(projectId, newProjectId)
  // a copy is kept for good, whatever its original was (epic `mockup` I42):  a start card's is marked after
  await markUnsaved(newProjectId, null)
  await setProjectTitle(newProjectId, title)
  return await getProjectList(newProjectId)
})

/**
 * Rename project `projectId` to `newProjectId` -- folder move via `fileUtils.movePath()`.
 * - Its build folder is deleted, not moved, as is what spell wrote for it beside its source:
 *   all named for the old project, e.g. `Old.spell.js`, `Old.en.js`.
 * - The next compile writes the new project's.  See `forgetBuilt()`.
 */
export const renameApp = async (projectId: string, newProjectId: string) => {
  const location = SP.SpellLocation.getProjectLocation(projectId)
  const newLocation = SP.SpellLocation.getProjectLocation(newProjectId)
  await fileUtils.movePath(location.serverPath, newLocation.serverPath)
  await clearBuildFolder(location.serverPath)
  await forgetBuilt(location, newLocation)
  return true
}

/**
 * `POST /api/projects/rename/project` -- rename an existing project.
 * - Client sends body: `{ projectId, newProjectId, title? }`:  `title` its new one, see `setProjectTitle()`.
 * - Returns: updated project list for `projectId`'s `projectRoot`.
 * - Failure: 500 if either id is invalid, or if `fse.move()` rejects,
 *   e.g. `newProjectId` already exists (no `overwrite` option passed here).
 */
export const request_renameApp = respondWithJSON(async (request) => {
  const { projectId, newProjectId, title } = request.body
  await renameApp(projectId, newProjectId)
  await noteAppChanged(newProjectId)
  await setProjectTitle(newProjectId, title)
  return await getProjectList(projectId)
})

/**
 * SIDE EFFECT:  project `projectId`'s file says `title` (decision Q45), its comments kept.
 * - text:  its title, e.g. `Todos - Form Based`
 * - `null`:  none, its title made from its name
 * - `undefined`:  left as it is
 */
export async function setProjectTitle(projectId: string, title: string | null | undefined): Promise<void> {
  if (title === undefined) return
  const { title: old, ...rest } = await loadProjectFile(projectId)
  if ((old ?? null) === title) return
  await saveProjectFile(projectId, title === null ? rest : { title, ...rest })
}

/**
 * SIDE EFFECT:  project `projectId`'s file says `settings`, its comments and its `imports` kept
 * (Project Settings, epic `property-editor` P5).
 * - Only the settings a person edits (`SPACES.PROJECT_SETTINGS`), never its `imports`.
 * - A setting that's `null`, `""` or `[]` is removed:  its default applies.
 * - A setting `settings` doesn't name is left as it is.
 * - Returns the settings the file says now.
 */
export async function saveProjectSettings(
  projectId: string,
  settings: SPACES.ProjectSettings
): Promise<SPACES.ProjectSettings> {
  const file: Record<string, unknown> = { ...(await loadProjectFile(projectId)) }
  for (const key of SPACES.PROJECT_SETTINGS) {
    if (!(key in settings)) continue
    const value = settings[key]
    const isEmpty = value === null || value === "" || (Array.isArray(value) && !value.length)
    if (isEmpty) delete file[key]
    else file[key] = value
  }
  await saveProjectFile(projectId, file as ProjectFileJSON)
  return Object.fromEntries(SPACES.PROJECT_SETTINGS.filter((key) => key in file).map((key) => [key, file[key]]))
}

/**
 * `POST /api/projects/settings/project` -- save a project's settings into its project file.
 * - Client sends body:  `{ projectId, settings }`, see `saveProjectSettings()`.
 * - Returns:  the settings its file says now.
 * - Failure:  500 if `projectId` is invalid, or on write error.
 */
export const request_saveProjectSettings = respondWithJSON(async (request) => {
  const { projectId, settings } = request.body
  await noteAppChanged(projectId)
  return await saveProjectSettings(projectId, settings ?? {})
})

/**
 * Remove (permanently delete) project `projectId` -- recursive folder delete via `fileUtils.deletePath()`.
 * - Its build folder too.
 */
export const deleteApp = async (projectId: string) => {
  const location = SP.SpellLocation.getProjectLocation(projectId)
  await fileUtils.deletePath(location.serverPath)
  await clearBuildFolder(location.serverPath)
  return true
}

/**
 * SIDE EFFECT:  delete the build folder of the project in `projectFolder` (`buildFolderFor()`), if it has one.
 * - Does nothing for a project whose built files sit beside its source:  they go with its folder.
 */
async function clearBuildFolder(projectFolder: string): Promise<void> {
  const buildFolder = buildFolderFor(projectFolder)
  if (buildFolder !== projectFolder) await fileUtils.deletePath(buildFolder)
}

/**
 * SIDE EFFECT:  project `location` was just copied or moved to `newLocation`:
 * delete what spell wrote for the old one there, so it never serves output built for another project,
 * or for an older one of its name.
 * - `newLocation`'s build folder, if it has one, e.g. a deleted project of that name's.
 * - When the name changed, the old name's generated files beside its source (`isGeneratedFileOf()`),
 *   e.g. `Old.declarations.json5`;  `Old.en.js` would list as one of its javascript files.
 *   - NOT its `Old.lib.ts` or `Old.app.py`:  code others may import or have edited.  Compiling writes new ones.
 */
async function forgetBuilt(location: SP.SpellLocation, newLocation: SP.SpellLocation): Promise<void> {
  await clearBuildFolder(newLocation.serverPath)
  const { projectName } = location
  if (!projectName || projectName === newLocation.projectName) return
  const names = await fileUtils.getFolderContents(newLocation.serverPath, { namesOnly: true })
  const generated = names.filter((name) => isGeneratedFileOf(name, projectName))
  await Promise.all(generated.map((name) => fileUtils.deletePath(resolve(newLocation.serverPath, name))))
}

/**
 * Is `name` a file spell writes for project `projectName`, and writes again on each compile?
 * - Its compiled output, under any name it has had, e.g. `Solitaire.spell.js`, `Solitaire.compiled.js`.
 *   NOT a fixture's snapshot, `Solitaire.snapshot.js`:  a test's expected output.
 * - Its declarations, `Solitaire.declarations.json5`.
 * - Its words, in any language (`Solitaire.en.js`), and each target's own (`Solitaire.py.en.json5`).
 * - The `.json` names those two had before epic `people-and-orgs` P12, too.
 */
function isGeneratedFileOf(name: string, projectName: string): boolean {
  if (SP.SpellWords.isWordsFile(name, projectName)) return true
  const targetWords = Object.values(SP.TARGETS).flatMap((target) => target.wordsSuffix ?? [])
  const json5 = [SP.DECLARATIONS_JSON_SUFFIX, ...targetWords]
  const oldNames = json5.filter((suffix) => suffix.endsWith(".json5")).map((suffix) => suffix.slice(0, -1))
  const suffixes = [...BUILT_SUFFIXES, ...OLD_BUILT_SUFFIXES, ...json5, ...oldNames]
  return suffixes.some((suffix) => name === `${projectName}${suffix}`)
}

/**
 * `DELETE /api/projects/remove/project` -- permanently delete a project.
 * - Client sends body: `{ projectId }`.
 *   - NOTE: a `DELETE` request carrying a JSON body, which `SpellProjectRoot.deleteApp()` on the client relies on.
 *   - It works because the routes' body parser (`SRV.parseBodies()`, in `cli.ts` and `appRoutes.ts`)
 *     reads a body for every verb, not just `POST`.
 * - Returns: updated project list for `projectId`'s `projectRoot`.
 * - Failure: 500 if `projectId` is invalid.
 * - No confirmation/undo server-side:  deletion is immediate and permanent.
 *   The client's `confirm()` prompt is the only safety net.
 */
export const request_deleteApp = respondWithJSON(async (request) => {
  const { projectId } = request.body
  await deleteApp(projectId)
  return await getProjectList(projectId)
})

////////////////
// ## Apps made from a start card (epic `mockup` I42)
////////////////

/** A project's file, with the mark a start card's project carries until it's kept (`SPACES.UnsavedApp`). */
type ProjectFileWithMark = ProjectFileJSON & { unsaved?: SPACES.UnsavedApp }

/**
 * How long an untouched project made from a start card stays, when nobody came back to delete it:
 * the next one made in its group sweeps it away (`sweepUntouched()`).
 * - A page closed or reloaded never deletes one:  the reload would find it gone.
 */
const UNTOUCHED_KEPT_MS = 24 * 60 * 60 * 1000

/**
 * SIDE EFFECT:  project `projectId`'s file says `unsaved` (`SPACES.UnsavedApp`);  `null` drops the key:  kept for good.
 * - Nothing written when it already says so;  a project with no file yet gets one, its files listed as it's read.
 */
export async function markUnsaved(projectId: string, unsaved: SPACES.UnsavedApp | null): Promise<void> {
  if (unsaved === null && !existsSync(projectFilePath(projectId))) return
  const { unsaved: old, ...rest } = (await loadProjectFile(projectId)) as ProjectFileWithMark
  if ((old ?? null) === unsaved) return
  await saveProjectFile(projectId, unsaved === null ? rest : ({ ...rest, unsaved } as ProjectFileJSON))
}

/**
 * SIDE EFFECT:  something in project `projectId` just changed:  an untouched project made from a start card is
 * `"changed"` now, so it's one of your apps on the home page (`SPACES.UnsavedApp`).
 * - Called by every route that changes a project, before its change;  any other project is left alone.
 * - What spell builds for it, as it compiles, is no change.
 */
export async function noteAppChanged(projectId: string): Promise<void> {
  if (!existsSync(projectFilePath(projectId))) return
  const { unsaved } = (await loadProjectFile(projectId)) as ProjectFileWithMark
  if (unsaved === "untouched") await markUnsaved(projectId, "changed")
}

/**
 * SIDE EFFECT:  delete each untouched project of group `groupId` made from a start card more than
 * `UNTOUCHED_KEPT_MS` ago:  left with its page closed, so nobody came back to delete it.
 * - Never one that's changed, nor anything else in the group.
 */
async function sweepUntouched(groupId: string): Promise<void> {
  const old = Date.now() - UNTOUCHED_KEPT_MS
  for (const { path, unsaved } of (await getProjectList(groupId)) as SPACES.ProjectListEntryWithHome[]) {
    if (unsaved !== "untouched") continue
    const madeAt = (await stat(projectFilePath(path))).mtimeMs
    if (madeAt < old) await deleteApp(path)
  }
}

/**
 * `POST /api/projects/unsaved/project` -- mark a project made from a start card, or keep it for good.
 * - Client sends body:  `{ projectId, unsaved }`:
 *   - `"untouched"`:  just made, nothing changed yet;  older untouched ones of its group go (`sweepUntouched()`)
 *   - `null`:  kept for good, the mark gone
 * - Returns:  updated project list for `projectId`'s group.
 * - Failure:  400 for any other `unsaved`;  500 if `projectId` is invalid.
 */
export const request_markUnsaved = respondWithJSON(async (request) => {
  const { projectId, unsaved } = request.body
  if (unsaved !== "untouched" && unsaved !== null) {
    throw new SRV.HttpError(400, `unsaved:  "untouched" or null, not ${JSON.stringify(unsaved)}`)
  }
  if (unsaved) await sweepUntouched(SP.SpellLocation.getProjectLocation(projectId).projectRoot)
  await markUnsaved(projectId, unsaved)
  return await getProjectList(projectId)
})

////////////////
// ## Project file manipulation
////////////////

/** Create a new project file -- just `saveFile()` under another name, since creating/overwriting are same op. */
export const createFile = async (projectId: string, filePath: string, contents: any) => {
  return await saveFile(projectId, filePath, contents)
}

/**
 * `POST /api/projects/create/file` -- create a new file within an existing project.
 * - Client sends body: `{ projectId, filePath, contents, encoding? }`.
 *   - `encoding`:  `"base64"` (`SPACES.BASE64_ENCODING`) when `contents` is base64:  a file's bytes, a picture
 * - Returns: updated `ProjectIndexJSON` -- `getIndex()` will pick up new file and `import` it at the end.
 * - Failure: 500 if `projectId`/`filePath` invalid, or on write error.
 * - NOTE: no check that file doesn't already exist:  this silently overwrites.
 *   Client-side `SPACES.ProjectFiles.create()` checks first, but nothing stops another caller skipping that.
 */
export const request_createFile = respondWithJSON(async (request) => {
  const { projectId, filePath, encoding } = request.body
  // a picture's bytes, sent as base64 text (`SPACES.ProjectFiles.writeFile()`, Import)
  const contents =
    encoding === SPACES.BASE64_ENCODING ? Buffer.from(request.body.contents, "base64") : request.body.contents
  await mayChangeOrDie(request, projectId, "create")
  await noteAppChanged(projectId)
  const location = SP.SpellLocation.getFileLocation(projectId, filePath)
  // a new document is your draft until its first Publish (Q23):  nothing public before then
  if (isDraftable(location) && typeof contents === "string") {
    await (await draftsFor(request, projectId)).save(location.filePath!, contents)
  } else await createFile(projectId, filePath, contents)
  return await getIndex(projectId, { person: personOf(request) })
})

////////////////
// ## Drafts, Publish and versions -- see `ProjectDrafts` (epic `editor` P24)
////////////////

/** Whoever's asking, by address:  `ana@rs`;  this machine's person until they sign in (`prefsPersonFor()`). */
function personOf(request: Request): string {
  const { id, org } = prefsPersonFor(request)
  return `${id}@${org}`
}

/** The rights over project `projectId`'s own files of whoever's asking (`ProjectRoles`, epic `atmosphere` P25). */
function projectRolesFor(request: Request, projectId: string): ProjectRoles {
  const folder = SP.SpellLocation.getProjectLocation(projectId).serverPath
  return new ProjectRoles({ projectId, person: personOf(request), folder })
}

/** `person`'s drafts of project `projectId`, in its space's private one where it has one (epic `atmosphere` P26). */
async function draftsOf(projectId: string, person: string): Promise<ProjectDrafts> {
  return await ProjectDrafts.for(projectId, person, { folderFor: folderForPlace })
}

/** The drafts of project `projectId` of whoever's asking:  see `draftsOf()`. */
async function draftsFor(request: Request, projectId: string): Promise<ProjectDrafts> {
  return await draftsOf(projectId, personOf(request))
}

/**
 * Where on disk file `location` is, as whoever's asking sees it in the editor:
 * their draft of it, when they have one (`ProjectDrafts`), else the file itself.
 * - What a change asked for on it edits (`POST /api/changes`):
 *   an edit to the public file under a draft changes nothing they see (epic `editor` I152)
 */
export async function shownPathFor(request: Request, location: SP.SpellLocation): Promise<string> {
  if (!isDraftable(location)) return location.serverPath
  const draft = await (await draftsFor(request, location.projectId)).draftPathOf(location.filePath!)
  return draft ?? location.serverPath
}

/** - throws `SRV.HttpError(403)` unless whoever's asking may `change` project `projectId`'s own files (`ProjectRoles`) */
async function mayChangeOrDie(request: Request, projectId: string, change: ProjectFileChange): Promise<void> {
  await projectRolesFor(request, projectId).mayOrDie(change)
}

/**
 * `GET /api/projects/drafts/<project>` -- your drafts of a project, and its versions.
 * - Returns `SPACES.ProjectDraftsJSON`.
 */
export const request_getDrafts = respondWithJSON(async (request): Promise<SPACES.ProjectDraftsJSON> => {
  const projectId = SP.SpellUrls.projectIdFor(tailOf(request, SPACES.DRAFTS_URL))
  const drafts = await draftsFor(request, projectId)
  return {
    drafts: await drafts.drafts(),
    versions: await drafts.versions(),
    mayPublish: await drafts.mayPublish(),
    mayDesign: await drafts.mayDesign(),
    mayCreate: await projectRolesFor(request, projectId).may("create")
  }
})

/**
 * `POST /api/projects/publish` -- publish your drafts of a project, keeping it as a new version.
 * - Client sends body:  `{ projectId, anyway?, of? }`;  `of`:  a designer whose drafts a Manager publishes (T47).
 * - Returns:  `PublishJSON`.
 * - Failure:  409 when a published file changed since your draft of it began, unless `anyway`;  403 if you may not.
 */
export const request_publish = respondWithJSON(async (request) => {
  const { projectId, anyway, of } = request.body
  const published = await (
    await draftsFor(request, projectId)
  ).publish({
    anyway: !!anyway,
    ...(typeof of === "string" && { of })
  })
  // a version of it now:  one of your apps for good (epic `mockup` I42)
  await markUnsaved(projectId, null)
  return published
})

/**
 * `POST /api/projects/discard` -- delete your draft of a file, back to what's published.
 * - Client sends body:  `{ projectId, filePath }`.
 */
export const request_discard = respondWithJSON(async (request) => {
  const { projectId, filePath } = request.body
  const location = SP.SpellLocation.getFileLocation(projectId, filePath)
  await (await draftsFor(request, projectId)).discard(location.filePath!)
  return true
})

/**
 * `POST /api/projects/keep-draft` -- keep your draft of a project as a version of its own, never published.
 * - Client sends body:  `{ projectId }`.
 * - Returns:  the version kept, `VersionJSON`.
 * - Failure:  409 when you have no draft;  403 when you may not design it.
 */
export const request_keepDraft = respondWithJSON(async (request) => {
  const { projectId } = request.body
  const kept = await (await draftsFor(request, projectId)).keepDraft()
  // a version of it now:  one of your apps for good (epic `mockup` I42)
  await markUnsaved(projectId, null)
  return kept
})

/**
 * `POST /api/projects/restore` -- make drafts of a version's files.
 * - Client sends body:  `{ projectId, version }`, the version's name.
 * - Returns:  the files drafted.
 */
export const request_restore = respondWithJSON(async (request) => {
  const { projectId, version } = request.body
  return await (await draftsFor(request, projectId)).restore(version)
})

/**
 * Rename a project file, keeping its position in `imports` (rewriting its `path` entry in place)
 * rather than letting `getIndex()`'s resync drop-and-re-append it at end.
 * - The new path may be in another folder:  it's made if need be, and a folder left empty goes (`removeIfEmpty()`).
 */
export const renameFile = async (projectId: string, filePath: string, newFilePath: string) => {
  const location = SP.SpellLocation.getFileLocation(projectId, filePath)
  const newLocation = SP.SpellLocation.getFileLocation(projectId, newFilePath)
  await fileUtils.movePath(location.serverPath, newLocation.serverPath)
  await removeIfEmpty(location)

  // update `imports` so file order stays the same
  const importsFile = await loadProjectFile(projectId)
  importsFile.imports = importsFile.imports.map((item) => {
    if (isImportOf(projectId, item.path, location)) return { ...item, path: newLocation.filePath! }
    return item
  })
  await saveProjectFile(projectId, importsFile)

  return true
}

/**
 * Put project `projectId`'s files in the order `filePaths` gives (`/Card.spell` ...):
 * its file's `imports`, so its tabs.
 * - Those named come first, in that order;  every other import after them, in the order it had.
 * - A path that isn't one of its imports is skipped.
 */
export const reorderFiles = async (projectId: string, filePaths: string[]) => {
  const importsFile = await loadProjectFile(projectId)
  const placeOf = (importPath: string) =>
    filePaths.findIndex(
      (filePath) =>
        filePath === importPath ||
        isImportOf(projectId, importPath, SP.SpellLocation.getFileLocation(projectId, filePath))
    )
  const named = importsFile.imports.filter(({ path }) => placeOf(path) >= 0)
  named.sort((one, other) => placeOf(one.path) - placeOf(other.path))
  const others = importsFile.imports.filter(({ path }) => placeOf(path) < 0)
  await saveProjectFile(projectId, { ...importsFile, imports: [...named, ...others] })
}

/**
 * `POST /api/projects/reorder/files` -- put a project's files in a new order (its tabs, dragged).
 * - Client sends body:  `{ projectId, filePaths }`, see `reorderFiles()`.
 * - Returns:  updated `ProjectIndexJSON`.
 * - Failure:  403 if you may not.
 */
export const request_reorderFiles = respondWithJSON(async (request) => {
  const { projectId, filePaths } = request.body
  await mayChangeOrDie(request, projectId, "reorder")
  await noteAppChanged(projectId)
  await reorderFiles(projectId, filePaths ?? [])
  return await getIndex(projectId, { person: personOf(request) })
})

/** Is `importPath`, from project `projectId`'s file, an import of its file at `location`?  Another project's never is. */
function isImportOf(projectId: string, importPath: string, location: SP.SpellLocation): boolean {
  if (SP.SpellLocation.isAddress(importPath)) return false
  return SP.SpellLocation.getFileLocation(projectId, importPath).path === location.path
}

/**
 * SIDE EFFECT:  the file at `location` just left its folder:  remove that folder if it's now empty, then its parent ...
 * - Stops at the first folder with anything in it, hidden files included, and at the project's own folder.
 */
async function removeIfEmpty(location: SP.SpellLocation): Promise<void> {
  const projectFolder = SP.SpellLocation.getProjectLocation(location.projectId).serverPath
  let folder = dirname(location.serverPath)
  while (SRV.pathInside(projectFolder, folder)) {
    const inside = await fileUtils.getFolderContents(folder, { includeFolders: true, namesOnly: true })
    if (inside.length) return
    await fileUtils.deletePath(folder)
    folder = dirname(folder)
  }
}

/**
 * `POST /api/projects/rename/file` -- rename/move a file within a project.
 * - Client sends body: `{ projectId, filePath, newFilePath }`.
 * - Returns: updated `ProjectIndexJSON`.
 * - Failure: 500 if either path is invalid, or if `fse.move()` rejects (e.g. `newFilePath` exists).
 */
export const request_renameFile = respondWithJSON(async (request) => {
  const { projectId, filePath, newFilePath } = request.body
  await mayChangeOrDie(request, projectId, "rename")
  await noteAppChanged(projectId)
  await renameFile(projectId, filePath, newFilePath)
  return await getIndex(projectId, { person: personOf(request) })
})

/**
 * Delete a project file, and its import from the project's file, the other imports in their order.
 * - A folder left empty goes too (`removeIfEmpty()`).
 */
export const deleteFile = async (projectId: string, filePath: string) => {
  const location = SP.SpellLocation.getFileLocation(projectId, filePath)
  const deleted = await fileUtils.deletePath(location.serverPath)
  await removeIfEmpty(location)
  // its import goes too:  `getIndex()` never takes one out of the project file
  const importsFile = await loadProjectFile(projectId)
  const imports = importsFile.imports.filter(({ path }) => !isImportOf(projectId, path, location))
  if (imports.length !== importsFile.imports.length) await saveProjectFile(projectId, { ...importsFile, imports })
  return deleted
}

/**
 * `DELETE /api/projects/remove/file` -- delete a file from a project.
 * - Client sends body: `{ projectId, filePath }` (see `request_deleteApp` for the `DELETE`-with-body note).
 * - Returns: updated `ProjectIndexJSON`.
 * - Failure: 500 if `projectId`/`filePath` invalid.
 * - No server-side check this isn't the project's last file:
 *   that guard lives only in client's `SPACES.ProjectFiles.delete()`.
 */
export const request_deleteFile = respondWithJSON(async (request) => {
  const { projectId, filePath } = request.body
  await mayChangeOrDie(request, projectId, "delete")
  await noteAppChanged(projectId)
  await deleteFile(projectId, filePath)
  return await getIndex(projectId, { person: personOf(request) })
})

////////////////
// ## Compilation
////////////////

/** Compile standalone `fileContents` (Spell source, not tied to any project) to a JS string. */
export const compileFile = async (fileContents: string) => {
  const compiled = SP.spellParser.compile(fileContents)
  return compiled
}

/**
 * `GET|POST /api/compile/file` -- compile arbitrary Spell source, unrelated to any saved project/file.
 * - Client sends: for `POST`, raw Spell source as body.
 *   `GET` ignores body and compiles `DEFAULT_FILE_CONTENTS` instead:
 *   handy for hitting the route from a browser URL bar.
 * - Returns: compiled JS as a string.
 * - Failure: 500 (via `respondWithJSON`) with compiler error + stack trace if source doesn't parse/compile.
 */
export const request_compileFile = respondWithJSON(async (request) => {
  const contents =
    request.method === "GET" //
      ? DEFAULT_FILE_CONTENTS
      : request.body
  return await compileFile(contents)
})

/** Sample Spell source compiled by `GET /api/compile/file` -- exists purely to give that route something to show. */
const DEFAULT_FILE_CONTENTS = `## definition of a Card with nice english aliases for working with it
a card is a thing
## properties of cards
// card ranks
cards have a rank as one of ace, 2, 3, 4, 5, 6, 7, 8, 9, 10, jack, queen or king
// card suits
cards have a suit as one of clubs, diamonds, hearts or spades
`
