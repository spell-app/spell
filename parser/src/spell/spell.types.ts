/**
 * Shared types for the spell language layer.
 * - `import type` only, per `AGENTS.md`.
 * - NOTE: `rules/Statement.ts` imports `BODY_KEYWORDS` from here directly,
 *   so this MUST stay free of runtime imports.
 * - The `spell/parser/parser/rulex` registration is in `SpellParser.ts`, which every rule module imports anyway.
 */

import type { PropRule } from "spell/util"
import type { SavedAsks } from "spell/places/SavedAnswers"
import type { P } from "spell/parser/parser"
import type { PlaceDeployment } from "spell/parser/core/runtime"
import type { SpellLocation } from "./SpellLocation"
import type { SpellFile } from "./SpellFile"
import type { SpellJSFile } from "./SpellJSFile"
import type { SpellCSSFile } from "./SpellCSSFile"

// ## SpellFile

/** Any of the file classes a `SpellProject` can hold in its manifest. */
export type AnySpellFile = SpellFile | SpellJSFile | SpellCSSFile

/** The subset of `AnySpellFile` that can actually be `parse()`d/`compile()`d as spell source. */
export type CompilableSpellFile = SpellFile | SpellCSSFile

/**
 * The FORM a spell file is written in:  plain Spell, or a PAGE file, one holding a page's head,
 * `"button api" is a notebook page`, its body indented under it (`formOfText()`).
 * - Both read by the same rules, to the same program:  a page file through the page tokenizer (`SP.PageTokenizer`).
 */
export type SpellForm = "spell" | "page"

// ## SpellProject

/**
 * Name of the file in a project's folder saying what it is and what it imports, e.g. its title, imports and targets.
 * - Its folder IS the project, e.g. for `locationForDiskPath()`.
 * - Its shape:  `ProjectFileJSON`, in `spell/app/spaces/server/node/projects/server.types`.
 * - JSON5, a comment kept when spell saves it.
 * - One of spaces' own `__` names, so no file list shows it (epic `people-and-orgs` P12, Q33).
 * - It was `project.json` before:  read still, never written (`OLD_PROJECT_FILES`).
 */
export const PROJECT_FILE = "__project.json5"

/**
 * A project file's old names, read while a project still has one, newest first.
 * - A save writes `PROJECT_FILE`, and removes the old one.
 */
export const OLD_PROJECT_FILES = ["project.json"] as const

/** Every name a project file goes by, `PROJECT_FILE` first:  the order a reader looks for them in. */
export const PROJECT_FILES = [PROJECT_FILE, ...OLD_PROJECT_FILES] as const

/**
 * Name of a GROUP FILE:  a group folder's defaults for every project under it, `@acme/tools/__group.json5`.
 * - Found walking up from the folder holding a project, never above its org's folder;  the nearest one wins, whole.
 * - A project's settings are its project file's over it, one level:  `withGroupDefaults()`, in
 *   `spell/parser/spell/node/groupDefaults`.
 * - The keys it may give:  `GROUP_KEYS`.  JSON5, like a project file.
 * - One of spaces' own `__` names, so no project or file takes it, and a group's page lists no project for it.
 */
export const GROUP_FILE = "__group.json5"

/**
 * The settings a group file may give its projects:  the same for every project in a group.
 * - `places`:  each place's deployments;  `holdReadsFor`:  how long a place keeps what it read;
 *   `startup` and `icon`:  the startup screen, and the browser tab's picture.
 * - Every other key stays a project setting (it says which project this is, or changes what its code means):  in a
 *   group file it's ignored, said once in the log.
 */
export const GROUP_KEYS = ["places", "holdReadsFor", "startup", "icon"] as const

/** Is `name` (a file's name, no folder) a project file, by its name today or an old one? */
export function isProjectFile(name: string): boolean {
  return (PROJECT_FILES as readonly string[]).includes(name)
}

/** End of a code spell file's name:  `Card.spell`, `Carta.es.spell`. */
export const SPELL_SUFFIX = ".spell"

/**
 * A page's head, at a file's left edge, in any language (epic `language` P45):
 * `"button api" is a notebook page`, `"api del botón" es una página cuaderno`.
 * - Each language's own is its `SP.PageWords.plainPage`;  this one only says a file has one.
 */
const PAGE_HEAD_LINE =
  /^"[^"\n]+"[ \t]+(?:is[ \t]+an?[ \t]+(?:(?:notebook|locked)[ \t]+)*page|es[ \t]+una[ \t]+p[áa]gina(?:[ \t]+(?:cuaderno|bloqueado|bloqueada))*)[ \t]*(?:\/\/[^\n]*)?$/mu

/**
 * The form `text` is written in (epic `language` P40, P47):  `"page"` when it holds a page's head, else `"spell"`.
 * - A page's head is a line at the file's left edge, `"button api" is a notebook page`;
 *   lines inside a `/* ... *\/` or `<!-- ... -->` comment don't count.
 * - The ONE check:  everything that tells the two apart asks it, or a file's `form`.
 * - No text (a new file, one not loaded yet) is plain.
 */
export function formOfText(text: string | undefined): SpellForm {
  return text && holdsPageHead(text) ? "page" : "spell"
}

/** Is any line of `text`, outside a comment, a page's head?  See `formOfText()`. */
function holdsPageHead(text: string): boolean {
  if (!PAGE_HEAD_LINE.test(text)) return false
  let closer: string | undefined
  for (const line of text.split("\n")) {
    if (closer) {
      if (line.includes(closer)) closer = undefined
      continue
    }
    if (line.startsWith("/*") || line.startsWith("<!--")) {
      const end = line.startsWith("/*") ? "*/" : "-->"
      if (!line.includes(end)) closer = end
      continue
    }
    if (PAGE_HEAD_LINE.test(line)) return true
  }
  return false
}

/**
 * Is `name` (a file's name or path) a spell SOURCE file's, in any language?
 * - `Card.spell`, `Carta.es.spell`
 * - NOT a project's built output, `Solitaire.spell.js`.
 * - NOT a property editors file, `Card.editor.spell` (`isPropertyEditorsName()`):  it's never compiled.
 * - NOT a samples file, `Card.samples.spell` (`isSamplesName()`):  nor is it.
 */
export function isSpellSourceName(name: string | undefined): boolean {
  return !!name && name.endsWith(SPELL_SUFFIX) && !isPropertyEditorsName(name) && !isSamplesName(name)
}

/** The end of a property editors file's name:  `.editor.spell`, `.editors.spell`, `.editor.es.spell`, and the old endings. */
const PROPERTY_EDITORS_NAME = /\.editors?(?:\.[a-z]{2}(?:-[A-Za-z]{2,4})?)?\.spell$/

/**
 * Is `name` (a file's name or path) a PROPERTY EDITORS file's (epic `editor` P25, from `data`'s P31 Q28)?
 * - `Card.editor.spell`, one type's;  `Solitaire.editors.spell`, any of the project's types'
 * - In another language, its code before the ending:  `Carta.editor.es.spell`
 * - It holds `<property-editor "card">` blocks, each a type's layout for its Inspector card, as the tag's
 *   markup (epic `language` T125;  Spanish `<editor-de-propiedades "carta">`)
 *   - or the plain head they mean, `"card" is a property editor`, its markup indented under its line (J72)
 * - One of a project's own files, which the editor opens and the Inspector reads;
 *   NEVER compiled, so it's no spell SOURCE file (`isSpellSourceName()`).
 * - Not the property editor PAGE, `Card.editor.html` (`EDITOR_PAGE_SUFFIX`):  that's a page of its own.
 */
export function isPropertyEditorsName(name: string | undefined): boolean {
  return !!name && PROPERTY_EDITORS_NAME.test(name)
}

/** The end of a samples file's name:  `.samples.spell`, `.samples.es.spell`. */
const SAMPLES_NAME = /\.samples(?:\.[a-z]{2}(?:-[A-Za-z]{2,4})?)?\.spell$/

/**
 * Is `name` (a file's name or path) a SAMPLES file's (epic `editor` P38, Q61 A)?
 * - `Card.samples.spell`, beside the view it's for, as its property editor is (`Card.editor.spell`)
 * - It holds the view's samples, each a name and the Spell that makes one, which the editor's Design gallery draws:
 *   `"queen of spades" is a new card whose rank is queen, suit is spades and direction is down`
 * - One of a project's own files, which the editor opens and Design reads;
 *   NEVER compiled, so it's no spell SOURCE file (`isSpellSourceName()`).
 */
export function isSamplesName(name: string | undefined): boolean {
  return !!name && SAMPLES_NAME.test(name)
}

/**
 * End of a project's compiled output file's name, e.g. `Solitaire.spell.js` -- see `SpellProject.outputFile`.
 * - NEVER one of a project's own files:  the server leaves it out of the manifest.
 * - In the project's build folder, `build/` at the repo root, not beside its source:
 *   `buildFolderFor()`, in `spell/app/spaces/server/node/projects/project-utils`.
 * - It was `.compiled.js` until epic `people-and-orgs` P11.
 *   The server leaves those out of the manifest too:  `isManifestFile()`, in the same file.
 */
export const COMPILED_JS_SUFFIX = ".spell.js"

/**
 * End of a project's compiled TypeScript file's name, for the `ts/solid` target, e.g. `Solitaire.spell.tsx`.
 * - In the project's build folder, as `COMPILED_JS_SUFFIX`.
 * - It was `.compiled.tsx` until epic `people-and-orgs` P11.
 */
export const COMPILED_TSX_SUFFIX = ".spell.tsx"

/**
 * End of a project's compiled Python file's name, for the `py` target, e.g. `Solitaire.spell.py`.
 * - In the project's build folder, as `COMPILED_JS_SUFFIX`.
 * - It was `.compiled.py` until epic `people-and-orgs` P11.
 */
export const COMPILED_PY_SUFFIX = ".spell.py"

/**
 * End of a project's declarations file's name, e.g. `Solitaire.declarations.json5`.
 * - The file:  what it offers importers.  See `SpellProject.declarationsFile`.
 * - In the project's build folder, as `COMPILED_JS_SUFFIX` (epic `elemental-spell` P4:  committed beside its source before).
 * - Its shape:  `SP.SpellDeclarationsData`.
 * - NEVER one of a project's own files:  the server lists only `.spell`, `.css`, `.js`, `.jsx`
 *   and property editor pages (`EDITOR_PAGE_SUFFIX`).
 */
export const DECLARATIONS_JSON_SUFFIX = ".declarations.json5"

/**
 * End of a property editor PAGE's name, e.g. `Card.editor.html` (epic `property-editor` P6):
 * plain markup, which `<ui-property-editor source>` loads.
 * - One of a project's own files:  the server lists it, and the editor opens it as text (a `SpellJSFile`).
 * - NEVER compiled.
 * - The spell editor's "New Property Editor..." writes one (`editor.createPropertyEditor()`, in the app).
 */
export const EDITOR_PAGE_SUFFIX = ".editor.html"

/**
 * End of a test fixture's snapshot file's name, e.g. `Solitaire.snapshot.js`:
 * its compiled output, which spell-app's `fixtures.test.ts` checks against.
 * - NEVER one of a project's own files:  the server leaves it out of the manifest, as `COMPILED_JS_SUFFIX`.
 */
export const SNAPSHOT_JS_SUFFIX = ".snapshot.js"

/**
 * End of a Python program's page file's name, e.g. `Solitaire.elements.spell.js` (epic `python-target` P19).
 * - The file:  its drawing half in javascript, for a page that mirrors it (`PY.ElementsWriter`).
 *   See `SP.Target.elementsSuffix`.
 * - NEVER one of a project's own files:  the server leaves it out of the manifest, as `COMPILED_JS_SUFFIX`.
 * - In the project's build folder, as `COMPILED_JS_SUFFIX`.
 * - It was `.elements.js` until epic `people-and-orgs` P11.
 */
export const ELEMENTS_JS_SUFFIX = ".elements.spell.js"

/**
 * End of a project's scope pack file's name, e.g. `Solitaire.scopes.js`.
 * - The file:  what its Type Explorer shows, for pages which run it without the parser, e.g. `<spell-viewer>`.
 *   See `LSP.ScopePack`.
 * - NEVER one of a project's own files:  the server leaves it out of the manifest, as `COMPILED_JS_SUFFIX`.
 * - In the project's build folder, as `COMPILED_JS_SUFFIX`.
 */
export const SCOPES_JS_SUFFIX = ".scopes.js"

/**
 * End of a project's words file's name, in English, e.g. `Solitaire.en.js`:
 * spell's wording of each member of its types, by the name its compiled code uses.
 * - Another language's ends in its own code, e.g. `Solitario.es.js`:  `wordsSuffixFor()`.
 * - See `SpellProject.wordsFile`, `SP.SpellWords`.
 * - NEVER one of a project's own files:
 *   the server leaves any language's out of the manifest (`SP.SpellWords.isWordsFile()`).
 * - In the project's build folder, as `COMPILED_JS_SUFFIX` (epic `elemental-spell` P4).
 */
export const WORDS_JS_SUFFIX = ".en.js"

/** End of the words file's name for a project written in language `lang`, e.g. `.es.js`. */
export function wordsSuffixFor(lang = "en"): string {
  return `.${lang}.js`
}

/**
 * End of a project's names dictionary's name in language `lang`, e.g. `.es.names.json5`:
 * `spell translate`'s, beside the project, as `Solitaire.es.names.json5`.
 * - The project's index lists the languages it has one in, `namesLanguages`,
 *   so nothing asks for one that isn't there (epic `editor` I68).
 */
export function namesSuffixFor(lang: string): string {
  return `.${lang}.names.json5`
}

/**
 * Start of the ES module specifier for another project's compiled JS, e.g. `@spell/project/owen@spell/cards`.
 * - A runner fetches that project's compiled JS from the server, at its file's URL,
 *   `/spaces/<project>/<Project>.spell.js` (`SpellUrls.fileUrl()`), and points the specifier at it.
 * - See `runCompiled()` in `spell/app/app/runner/runCompiled`.
 */
export const SPELL_PROJECT_MODULE = "@spell/project/"

/**
 * Start of the ES module specifier for one of a project's code files, e.g. `@spell/native/owen@spell/clipboard/clipboard.ts`:
 * what `call native` imports its function from.
 * - A runner points it at the file, as it points `SPELL_PROJECT_MODULE` at a project's compiled code.
 * - See `SP.NativeCode.moduleIn()`.
 */
export const SPELL_NATIVE_MODULE = "@spell/native/"

/**
 * Start of the ES module specifier for a project's COMPONENT PACK, its own elements:
 * `@spell/pack/acme/widgets/__pack/widgets.pack.js`, the project's address then the pack's script's path in it.
 * - Written only into the running code (`js/solid`) of a project whose project file declares one (`componentPack`),
 *   and of every project importing it, at any depth:  `import {} from "@spell/pack/..."`, nothing named.
 * - A runner loads the pack before the program draws (`runCompiled()`'s `loadPack`), and points the specifier at an
 *   empty module.
 * - Its script is built with the project's compiled output, in its build folder (`spell compile`):
 *   `SpellUrls.packUrl()` is where a page finds it.
 */
export const SPELL_PACK_MODULE = "@spell/pack/"

/**
 * What a project file says of the project's own elements, its COMPONENT PACK:
 * `"componentPack": { "name": "widgets", "prefix": "widget-" }`, the shape of a package's `"spellPack"`.
 * - `name`:  its files' (`widgets.pack.js`);  `prefix`:  every tag's (`widget-`);
 *   `components`:  its families' folder in the project, `components` by default
 * - Built with the project's compiled output (`spell compile`), and loaded on every page that runs it or a project
 *   importing it (`SPELL_PACK_MODULE`).
 * - Read by the kit's `ComponentPack.read()`, which reads a `"spellPack"` too.
 */
export type ComponentPackJSON = { name: string; prefix: string; components?: string }

/** JSON5 shape of a project's index file, as read/written by the server. */
export type ProjectManifestJSON5 = {
  /** All manifest-eligible files in project, keyed by `path`. */
  manifest: Record<string, ProjectManifestEntry>
  /** Ordered list of files to compile, synced against `manifest` -- plus other projects it imports. */
  imports: ProjectManifestImport[]
  /** Its name for people, from its project file, when its folder's name can't say it:  see `SpellProject.title`. */
  title?: string
  /**
   * This project's semver, from its project file -- stamped on its declarations.
   * - It marks a project made to be imported:  with no `exports`, its own types are made by name (`P.WriterOptions.extendable`).
   */
  version?: string
  /** Names it offers importers, from its project file -- default:  everything it declares. */
  exports?: string[]
  /** Targets it compiles to, from its project file, e.g. `["ts/solid"]` -- `js/solid` always:  see `SP.TARGETS`. */
  targets?: string[]
  /**
   * The Spell it was written for, from its project file, e.g. `"0.9.0"` (epic `language` P68, Q79, Q83):
   * so it says which of Spell's old forms it may still hold (`SP.OLD_FORMS`).
   * - Written when it's made, and by `spell upgrade` / `spell lint --fix`;  none:  written before projects said.
   * - Shown in Project Settings, never edited there:  only an upgrade changes it.
   */
  spellVersion?: string
  /**
   * The component packs its drawings name components from, by their bare names (`<button>`), first first,
   * from its project file -- default:  Spell UI's, `["spell-ui"]` (`SP.ComponentPacks`, epic `elemental-spell` P7).
   */
  packs?: string[]
  /** Its own elements, from its project file, built into a component pack:  see `ComponentPackJSON`. */
  componentPack?: ComponentPackJSON
  /** Where its lists start counting, from its project file:  `1` (the default) or `0` -- see `P.WriterOptions`. */
  listsStartAt?: 0 | 1
  /**
   * How long each of its places holds what it read once nothing uses it, in seconds, from its project file:
   * `"holdReadsFor": 600` (epic `data` P59, Q120).
   * - A place's own line wins:  `hold what it read for 5 minutes after nothing uses it`.
   * - Compiled into each place's details as `holdFor` (`SpellProject.holdReadsForIn()`);  none:  the core's 5 minutes.
   */
  holdReadsFor?: number
  /**
   * Where the server puts what compiling builds, e.g. `Solitaire.spell.py`, inside the checkout's `build/`.
   * - e.g. `spaces/@spell/examples/solitaire`, for a project in spell-app's built-ins (epic `people-and-orgs` J33)
   * - Not there:  beside its source.
   * - Only a Python program's web app needs it so far, to find the program:  `PY.QuartAppSpec.outputs`.
   */
  buildFolder?: string
  /**
   * Languages it has a names dictionary in, beside its project file, e.g. `["es"]` for `Solitaire.es.names.json5`.
   * - Found by the server (spaces' `getIndex()`):  a `.json5` file is never in `manifest`.
   * - What a compile reads its action titles in other languages from:  see `SpellProject.titleLanguages`.
   */
  namesLanguages?: string[]
  /**
   * Each place's deployments, from its project file, by the place's name as written, then the deployment's:
   * `{ "netbox": { dev: { at: "...", key: "NETBOX_DEV_TOKEN" }, prod: { at: "...", readOnly: true } } }`
   * (epic `data` P49).
   * - Which one a run uses:  `SpellProject.deploymentsPicked()`, by `SPELL_DEPLOYMENT`, else production's
   *   (`SpellProject.deploymentToRun()`).
   */
  places?: Record<string, Record<string, PlaceDeployment>>
}

/**
 * The environment variable naming the deployment of each place a run uses, `dev` or `prod` (epic `data` P49):
 * `spell run` and the page server both read it (`SpellProject.deploymentsPicked()`).
 */
export const DEPLOYMENT_VARIABLE = "SPELL_DEPLOYMENT"

/**
 * Thrown by `SpellProject.deploymentsPicked()` for a deployment no place in the project's file lists:
 * `spell run` stops with its words, and the page server refuses to read that project's places with them.
 * - Its message names the project, the deployment asked for, the ones the file lists, and the fix,
 *   in short lines.
 */
export class UnlistedDeploymentError extends TypeError {
  declare cause: UnlistedDeploymentCause | undefined
}
UnlistedDeploymentError.prototype.name = "UnlistedDeploymentError"

/** Why an `UnlistedDeploymentError` was thrown. */
export type UnlistedDeploymentCause = {
  /** The project, by address:  `@acme/jobs`. */
  projectId: string
  /** The deployment asked for:  `prod`. */
  deployment: string
  /** The deployments its file does list, in its order:  `["dev", "staging"]`. */
  listed: string[]
}

/** A single entry in `contents.manifest`, augmented with `path`/`location`/`file` once loaded. */
export type ProjectManifestEntry = {
  /** File creation time (ms epoch), from the server. */
  created: number
  /** File last-modified time (ms epoch), from the server. */
  modified: number
  /** File size in bytes, from the server. */
  size: number
  /** Full path, added by the `manifest` getter once loaded. */
  path?: string
  /** `SpellLocation` for `path`, added by the `manifest` getter once loaded. */
  location?: SpellLocation
  /** Pointer to the loaded file, added by the `manifest` getter once loaded. */
  file?: AnySpellFile
}

/**
 * A single entry in `contents.imports`, as read/written to `project.json` on the server.
 * - A FILE of ours, e.g. `/Card.spell`
 * - or ANOTHER PROJECT, e.g. `@spell/library/people`:  see `SpellProject.projectImports`
 */
export type ProjectManifestImport = {
  /**
   * Local `filePath`, e.g. `/Card.spell`.
   * - Or another project, by its address:  `@spell/library/people` (see `SpellProject.projectIdForImport()`).
   */
  path: string
  /** `true` if file should be included when compiling the project. */
  active: boolean
  /** File contents, preloaded server-side -- only set for `active` imports of preloadable extensions. */
  contents?: string
  /** Another project:  names to import, e.g. `["Card"]` -- default everything.  See `DeclarationsImport.import`. */
  import?: string[]
  /** Another project:  semver range its `version` must satisfy, e.g. `"^1.2"`. */
  version?: string
  /** Another project:  `true` to parse its `.spell` files ahead of ours, rather than its compiled declarations. */
  source?: boolean
  /**
   * A code file (`/clipboard.ts`) only a browser can run:  `"browser"` -- Python refuses its functions while compiling
   * (`SP.NativeCode`).
   */
  only?: "browser"
}

/** Another project a project imports -- see `SpellProject.projectImports`. */
export type ProjectImport = {
  /** Its `imports` entry's `path` as written, e.g. `@spell/library/people` -- named in errors, and `P.ImportScope.origins`. */
  from: string
  /** Its project id, e.g. `@spell/library/people`. */
  projectId: string
  /** Names to import -- see `DeclarationsImport.import`. */
  import?: string[]
  /** Semver range its `version` must satisfy. */
  version?: string
  /** `true` to parse its `.spell` files ahead of ours, rather than load its compiled declarations. */
  source?: boolean
}

/** Derived (client-side) import reference, as returned by `project.imports`. */
export type ProjectImportRef = {
  /** Full `path` of import, resolved against owning project. */
  path: string
  /** `true` if file should be included when compiling project. */
  active: boolean
  /** `SpellLocation` for `path`. */
  location: SpellLocation
  /** Pointer to loaded file for `path`. */
  file: AnySpellFile
}

/** Contents of a `SpellProjectRoot`:  each project's address, e.g. `owen@spell/errors`, and its title if it has one. */
export type ProjectList = ProjectListEntry[]

/**
 * One project of a group's list:  `{ path: "@spell/examples/TaskList", title: "Task List", description: "..." }`.
 * - `title` only when its project file has one (decision Q45):  else `SpellProject.title` makes it from the name.
 * - `description` only when its project file has one:  what it shows, for the editor's landing page cards.
 * - `language` only when its files are all written in another language than English, by their names:
 *   `es` for Solitario (`Carta.es.spell` ...), so the landing page lists it in its section "En español".
 * - `isSite` only when one of its files declares a site:  the page of a group's sites lists those.
 */
export type ProjectListEntry = {
  path: string
  title?: string
  description?: string
  language?: string
  isSite?: boolean
}

/** List of project addresses, e.g. `owen@spell/errors`:  a `ProjectList`'s paths. */
export type ProjectPathList = string[]

// ## CompileCache

/**
 * Where `SP.CompileCache` keeps its entries, as text, by key:  the editor's is the page server's `/api/compiles`.
 * - It files each under the compiler's version:  a new compiler finds none.
 * - Either may throw:  the cache then just misses.
 */
export type CompileCacheStore = {
  /** Entry `key`'s text, or `undefined` if there's none */
  get(key: string): Promise<string | undefined>
  /** Keep `text` as entry `key` */
  put(key: string, text: string): Promise<void>
}

/** What a project's compile wrote, as `SP.CompileCache` keeps it:  everything `SpellProject.compile()` sets. */
export type CompiledEntry = {
  /** Its running code (`js/solid`'s), as `SpellProject.compiled`:  without the line pointing at its source map */
  compiled: string
  /** Its declarations file's text */
  declarations: string
  /** The languages it has words files in, its program's first */
  languages: string[]
  /** Its words files' text, by language */
  words: Record<string, string>
  /** What it wrote for each target, by target name, `js/solid` first */
  targets: Record<string, CompiledTargetEntry>
  /**
   * Did it parse with no errors (`SpellProject.compiledCleanly`):  sent by the editor's language worker with its
   * compile, so the page keeps a clean one in the cache (epic `solid-2-final` I57).
   * - Never kept in the cache itself:  every entry there is clean.
   */
  clean?: boolean
}

/** What a project's compile wrote for one target:  see `CompiledEntry`. */
export type CompiledTargetEntry = {
  /** Its output file's text */
  code: string
  /** Its source map's text, for a target that has one */
  map?: string
  /** Its own words files' text, by language, for a target that has them (Python's) */
  words?: Record<string, string>
  /** Its page's drawing half, for a target that has one */
  elements?: string
  /** Its web app, for a target that has one */
  app?: string
}

// ## SpellProjectRoot

/**
 * Which folder an address's `SpellUrls.folderFor()` path is under.
 * Spaces' `environment` says where each one is:
 * - `builtins`:  the `@spell` space's projects, spell-app's `spaces/`:  `@spell/examples/...`, and the test projects,
 *   `@spell/test/...`
 * - `spaces`:  every person's and org's space, spell-spaces beside the main checkout (`@spell/owen@/...`)
 */
export type SpaceFolderBase = "builtins" | "spaces"

/**
 * A project group's ADDRESS, what its projects' addresses start with (epic `people-and-orgs` P4).
 * - one of spaces' groups (`SPACES.PROJECT_GROUPS`), e.g. `@spell/examples`, `owen@spell`
 * - or one added at runtime with `SpellSetup.addProjectRoot()`, e.g. `@local/my-folder`
 */
export type ProjectRootPath = `${string}@${string}`

/**
 * One entry in the set of "roots" a project can live under:  a project GROUP.
 * - Its address, plus the display strings the UI needs for it.
 * - `Type`/`type` are both kept so callers can concatenate without case-munging at the call site.
 */
export type ProjectRootSpec = {
  /**
   * Its address, e.g. `@spell/examples` or `owen@spell`.
   * - Each of its projects' is that, a slash and the project's name:  `@spell/examples/solitaire`, `owen@spell/errors`.
   * - A project's URLs and folder come from it:  `SpellUrls.fileUrl()`, `SpellUrls.folderFor()`.
   * - A runtime group's is `@local/<folder name>`:  it has no folder of its own, so it says `serverPath`.
   */
  path: ProjectRootPath
  /** The space it's in:  `@spell`, `owen@spell`, `@local`. */
  space: string
  /** Its short name, as `projects`, `examples` or `guides`:  what the `spell` command and the editor call it. */
  domain: string
  /** User-friendly title of project. */
  title: string
  /** Type of project for string concatenation, as `Project`, `Example` or `Guide`. */
  Type: string
  /** Type of project for string concatenation, as `project`, `example` or `guide`. */
  type: string
  /** User friendly description of project. */
  description: string
  /**
   * Folder on disk holding this group's projects (one sub-folder each) -- NODE ONLY.
   * - Spaces' groups leave it out:  their folder comes from their address (`SpellUrls.folderFor()`).
   */
  serverPath?: string
  /** Shown in the app's UI only in dev, e.g. `@spell/test` -- it's there in every build, just not listed. */
  devOnly?: boolean
  /** Semantic UI icon of project. */
  icon: string
}

// ## Statements

/** What a `SpellStatement` takes as its body -- decoded from the body keyword ending its `syntax`. */
export type StatementBodySpec = {
  /** Rule to parse rest of the line as, if we take an inline body, e.g. `value_if` for `property_value_either`. */
  inlineAs?: "statement" | "expression" | "value_if"
  /** How to parse the indented block after us, if we take one:  every line as a `"block"`, or ONE line. */
  nestedAs?: "block" | "expression"
  /** Body keyword rule from `syntax`, e.g. `{statement_body}?`, echoed back by `toRulexSyntax()`. */
  syntaxRule: P.Rule
  /**
   * `true`:  the keyword is ALSO a registered rule, matching the words which open the body at the end of our line,
   * e.g. `{with_nested_statements}` matching `where:`.
   * - It stays in `rules`.
   * - We take a nested body only when it matched -- see `SpellStatement.takesNestedBody()`.
   */
  leadIn?: boolean
}

/**
 * Body keywords which may END a `SpellStatement`'s `syntax`, alone or as a choice,
 * e.g. `({inline_statement}|{nested_statements})?`.
 * - Not registered rules:  `SpellStatement` takes them out of `rules`, so they're never parsed as rules.
 * - Except a `leadIn` one, which matches words on our line, e.g. `{with_nested_statements}`.
 */
export const BODY_KEYWORDS: Record<string, Omit<StatementBodySpec, "syntaxRule">> = {
  // Statement bodies, e.g. `if`, `for each`, method definitions.
  /** Usual case:  `{statement_body}` ~== `({inline_statement}|{nested_statements})`. */
  statement_body: { inlineAs: "statement", nestedAs: "block" },
  /** Rest of the line, as a statement. */
  inline_statement: { inlineAs: "statement" },
  /** Indented block of statements after the line, wrapped in `{}` when compiled. */
  nested_statements: { nestedAs: "block" },
  /**
   * `where:`, `with:` or `:` ending the line, then an indented block, e.g. a type's outline body.
   * - A registered rule matching those words (`rules/classes/WithNestedStatements.ts`),
   *   so it stays in `rules` -- see `leadIn`.
   */
  with_nested_statements: { nestedAs: "block", leadIn: true },

  // Expression bodies, e.g. property getters, `where` clauses, `return`.
  /** Getter-style body:  `{expression_body}` ~== `({inline_expression}|{nested_statements})`. */
  expression_body: { inlineAs: "expression", nestedAs: "block" },
  /** Rest of the line, as an expression. */
  inline_expression: { inlineAs: "expression" },
  /**
   * Rest of the line, as ONE line of a getter's body (`value_if`), e.g. `property_value_either`'s:
   * `red if ... otherwise it is black`
   */
  inline_value_if: { inlineAs: "value_if" },
  /**
   * ONE indented line after the line, as an expression, e.g. `return` + indented JSX.
   * - TODO: review -- only `return` uses it, and only because a line can't see the indented lines under it.
   */
  nested_expression: { nestedAs: "expression" }
}

/**
 * A property `set the X of Y to ...` declared at its first set, as `Y`'s type never did.
 * - Noted on that `set`'s match as `data.autoDeclared` (see `AssignmentStatement`), for its FILE to compile once:
 *   `Card.declareProp('pile', { type: 'Pile' })` + `Object.defineProperty(Card.prototype, 'pile', ...)`.
 * - See `SP.Block.autoDeclarations()`.
 */
export type AutoDeclaredProperty = {
  /** Its type's name, e.g. `Card`. */
  typeName: string
  /** Its name as it compiles, e.g. `pile`. */
  property: string
  /** What its setter checks values against, e.g. `Pile` -- see `SC.PropCheck.type`.  None if unknown. */
  checkType?: string
  /** Statement declaring its type:  if that's in the same file, the property goes right after it. */
  typeDeclaredBy: P.Match
}

// ## Warnings

/**
 * Something a program should say, but which doesn't stop it parsing or running,
 * e.g. what a property is:  `a calculator has an input` => "Say what "input" is, e.g. ...".
 * - Noted by the rule which spotted it, on its match, while parsing -- see `SP.SpellWarnings`.
 */
export type SpellWarning = {
  /** What to say, e.g. `Say what "input" is, e.g. "a calculator has an input as text"`. */
  message: string
  /** What it's about:  editors show it under this match's text, e.g. `(digit)` in a method's signature. */
  at: P.Match
  /** Its code, e.g. `S014`, whose page says how to fix it -- see `SP.WarningCodes`;  none for a message that has none. */
  code?: string
}

// ## Built-in types

/**
 * One built-in type in `SP.BUILT_IN_TYPE_TABLE`:  what it is, and its members.
 * - DATA, read by the parser, editors and the Type Explorer's pack.  See `builtinTypes.ts`.
 * - Why data, not a `.spell` file or statics on runtime classes:  nothing to parse at startup,
 *   and the parser never imports runtime code (epic page D25).
 */
export type BuiltInType = {
  /** Its datatype, in spell's words, e.g. `text`, `list` -- one of `P.BUILT_IN_TYPES`. */
  name: P.Datatype
  /** Its super-type, if any, e.g. `thing` for `app` -- MUST be what `P.BUILT_IN_TYPES` says. */
  superType?: P.Datatype
  /** What it holds, if it's a sort of list, e.g. `character` for `text` -- see `P.TypeScope.itemType`. */
  itemType?: P.Datatype
  /** Slots every type built on it can place, by the name they compile by:  a view's `thumbnail`. */
  slots?: string[]
  /** One-line summary, for the Type Explorer, e.g. `counts from 1`. */
  detail?: string
  /** Its docs, as markdown. */
  docstring?: string
  /** Built-in rules which make or declare one, e.g. `create_type`, by name. */
  rules?: string[]
  /** What it has, in the order the Type Explorer lists them. */
  members: BuiltInMember[]
}

/**
 * One member of a `BuiltInType` -- read through its `readAs` template, or written with its own built-in `rules`.
 * - With `readAs`:  a property READ, resolved by the type of what it's read from:
 *   - `the length of the name` => `name.length`
 *   - `the length of the deck` => `core.itemCountOf(deck)`
 *   - loaded into its type's `TypeScope` as a `P.ScopeVariable`, so `TypeScope.getMember()` finds it
 * - With `rules` (and no `readAs`):  docs for what built-in rules already say, e.g. `shuffle (a list)`.
 *   - Their rules compile them;  NOT loaded into scope -- see `loadBuiltInTypes()`.
 * - `stored`:  a property every one of the type HAS, read and set like a declared one, e.g. `the id of the card`.
 *   - Loaded into its type's `TypeScope`, so reads find it and nobody declares it again.
 */
export type BuiltInMember = {
  /**
   * Its words, e.g. `length`, `first character`.
   * - A method's with its arguments, e.g. `add (a thing) to (a list)`.
   */
  words: string
  /**
   * The words its value can be, in English, e.g. `unlocked` and `locked` for a page's `lock`.
   * - Each becomes a word the language knows, as a two sided view's `down` is.
   * - Another language's are the keys of its `builtInMemberValues`.
   */
  values?: readonly string[]
  /** What the Type Explorer files it under. */
  kind: "property" | "method"
  /** What it is, or returns, in spell's words, e.g. `number`. */
  datatype?: P.Datatype
  /** A method's parameters, if it takes any, e.g. `[{ name: "thing" }]`. */
  params?: P.ScopeParam[]
  /**
   * How a read of it compiles:  a template, `{it}` standing for what it's read from.  One of:
   * - `{it}.length`:  a javascript property
   * - `{it}.getFullYear()`:  a javascript method, no arguments
   * - `core.itemCountOf({it})`:  a `core` helper, `{it}` its one argument
   * - Pinned to a real property or method by `builtinTypes.test.ts`.  See `parseReadAsTemplate()`.
   */
  readAs?: string
  /**
   * A property the runtime class keeps, read and set as `{it}.name`, e.g. `id`:  `the id of the card` => `card.id`.
   * - Unlike `readAs`, a `set` of it is allowed.
   * - Another language's words for it compile to the same name, e.g. Spanish's `el nombre de la pila` => `pila.name`.
   * - Pinned to a real property of the runtime class by `builtinTypes.test.ts`.
   */
  stored?: true
  /**
   * The name a `stored` member compiles to, when it isn't its words':  `spell id` reads and sets `{it}.id`, as `id`
   * does (epic `data` P54).
   */
  output?: string
  /**
   * A `stored` member a type may declare a field of the same name for anyway, its data's own:  a place's `"id": 25`
   * (epic `data` P54, Owen:  "the collection thing wins").
   * - The field compiles to a name of its own, its name and `field` (`idField`), `stored as` its name;  `its id` reads it.
   * - `spell id` still reads the member:  see `SP.BUILT_IN_TYPE_TABLE`'s `spell` members.
   */
  givesWay?: true
  /**
   * A `stored` member a type may still declare, with the member's own datatype or none, e.g. a list's `name`:
   * `a pile has a name as text` is fine, `a pile has a name as number` is refused.
   * - Without it, no type may declare it, e.g. `id` -- see `SpellStatement.refuseBuiltInType()`.
   */
  declarable?: true
  /**
   * A `declarable` member a type may declare with any datatype of its own:
   * `its "thumbnail" is a thumbnail`, a view's own data, is fine for all a view's built-in `thumbnail` is text.
   */
  anyDatatype?: true
  /** Built-in rules which spell it, by name, e.g. `list_shuffle` -- their syntax shows in the Type Explorer. */
  rules?: string[]
  /** Its docs, as markdown. */
  docstring?: string
}

/** A `BuiltInMember.readAs` template, taken apart -- see `parseReadAsTemplate()`. */
export type ReadAsTemplate = {
  /**
   * Which form it is:
   * - `property`:  `{it}.name`
   * - `method`:  `{it}.name()`
   * - `core`:  `core.name({it})`
   * - `static`:  `Type.name({it})` -- a VALUE kind's property, e.g. `Suit.color({it})` (epic `outline-spell`)
   */
  form: "property" | "method" | "core" | "static"
  /** Property or method name, e.g. `length`, `itemCountOf`. */
  name: string
  /** `static` form:  the class it's called on, e.g. `Suit`. */
  type?: string
}

// ## Declarations

/**
 * Semver of the spell LANGUAGE and its compiler -- stamped on every project's declarations as `spellVersion`.
 * - Set by hand, NOT from `package.json`:
 *   the app's version (`PACKAGE_VERSION` in `spell/util`) changes for reasons
 *   that don't touch what compiled projects can read.
 * - Bump the MAJOR when declarations' shape, or generated-name mangling (e.g. `frobnicate_$thing`), changes:
 *   declarations from another major are refused.
 * - Bump the MINOR once for each new old form, `SP.OLD_FORMS` (epic `language` P68, Q79):
 *   `0.9.0` for a note after a line's code, `//` (T166);  `0.11.0` for a bracketed list of things,
 *   `[(a new box with ...), ...]`, written one to a line now (`SP.DashedList`).
 *   A project's file says which Spell it matches, `spellVersion`, so it says which old forms it may still hold.
 */
export const SPELL_VERSION = "0.11.0"

/**
 * Everything a project added to scope while parsing, as plain data -- see `SpellDeclarations`.
 * - Lives in `<Project>.declarations.json5`, beside its compiled output,
 *   so another project can import it WITHOUT re-parsing its `.spell` files -- whatever language that output is in.
 * - JSON:  no `Match`es, classes or functions.
 */
/**
 * An app's widget defaults:  tag => attribute => value, in its component pack's own names (epic `language` P29).
 * - e.g. `{ "ui-button": { appearance: "pill" } }`:  what `<ui-defaults>` compiles to (`ui_defaults`),
 *   and what `core.useDefaults()` takes.
 */
export type UIDefaultsTable = Readonly<Record<string, Readonly<Record<string, string | number | boolean>>>>

export type SpellDeclarationsData = {
  /** This project's own semver, from its `project.json` -- if it has one. */
  version?: string
  /** Semver of the compiler which wrote these -- see `SPELL_VERSION`. */
  spellVersion: string
  /**
   * The human languages the project's files are written in, e.g. `["es", "en"]` -- missing for English alone.
   * - Each has a words file, e.g. `Solitario.es.js`:  so a runner finds them before it has any other word of the project.
   * - The first is the one its program speaks to the person running it:  `SpellDeclarations.speakingFirst()`.
   * - Read through `SpellDeclarations.languagesOf()`.
   */
  languages?: string[]
  /**
   * DEPRECATED:  the ONE language of declarations from before epic `spanish` P19, e.g. `es` -- read, never written.
   * - See `languages`.
   */
  language?: string
  /**
   * Names this project offers importers:  its types, then its top-level functions.
   * - Each an `export` of its compiled JS.
   */
  provides: string[]
  /**
   * The imported types this project makes its own class of, by adding to them (epic `language` P26), e.g. `["Card"]`:
   * `export class Card extends CardsCard`.  Missing when none.
   * - Each is in `provides` too.
   * - An importer must import the project it comes from FIRST:  ours extends that one's -- see `SpellDeclarations.load()`.
   */
  subclasses?: string[]
  /**
   * The component packs its running code loads, its own and those of the projects it imports, deepest first, by
   * module (`SPELL_PACK_MODULE`):  so a project importing it loads them too.  Missing when none.
   */
  packs?: string[]
  /**
   * Each page alone in its file, its class's name by its file, from the project's folder:
   * `{ Chrome: "/Chrome.spell" }`.  Missing when none.
   * - Known before anything parses, from each file's head (`SP.AlonePage`):  so a site built page by page says them
   *   too, its frame compiled without them (epic `editor` P46), where `statements` hold none of them.
   * - Preview reads it to show a page FILE's address as its page (`OpenedFile.pagesIn()`);  an importer, never.
   */
  alonePages?: Record<string, string>
  /** What each declaring statement declared, in source order. */
  statements: SpellDeclaration[]
  /**
   * Where each of `statements` starts in the compiled output:  its line, from 0.
   * - So a Type Explorer can show a declaration's code.
   * - Missing in declarations read from an older compiled `.js`.
   */
  codeLines?: number[]
}

/** A place, as a project's declarations say it -- see `SpellDeclaration.place`. */
export type DeclaredPlace = {
  /** Its name, as its line says it:  `family_cookbook`. */
  name: string
  /**
   * The project it's declared in, when that has an address:  `@acme/cookbook` (epic `language` J310).
   * - With `name`, its id as the running program knows it:  `@acme/cookbook#family_cookbook`.
   */
  project?: string
  /** Its kind, in `core.place()`'s words:  `web server`.  None for a kind a library added. */
  kind?: string
  /** Where a project data folder's things are:  see `P.TypeScope.placeAt`. */
  at?: string
  /** What the compiler asks about its lines, when they say anything:  see `P.ImportedPlaceDetails`. */
  details?: P.ImportedPlaceDetails
  /**
   * An authenticated place a page reads through Spell's page server:  what that server needs to read it, adding the
   * secret.  Never the secret, only its name.
   * - Only for the project that says it:  a project importing this one reads none of it.
   */
  served?: ServedPlace
}

/** What Spell's page server needs to read an authenticated place for a page:  see `DeclaredPlace.served`. */
export type ServedPlace = {
  /** Where a page reads it, on the page server:  `/api/places/projects/@acme/jobs/jobs`. */
  servedAt: string
  /** Its own address, as its line says. */
  at: string
  /** Its kind's word:  `web server`. */
  kind: string
  /** The NAME of its secret. */
  keyNamed: string
  /** Where its secret goes on a request, when that isn't `Authorization: Bearer`. */
  keyGoes?: { header: string } | { inAddress: string }
  /** Where a token is made from its secret. */
  tokenFrom?: string
  /** Where its secret, a token, is renewed before it runs out:  `its token is renewed at "..."`. */
  renewsAt?: string
  /** It takes no writes. */
  readOnly?: boolean
  /** What its lines call its search and sort questions, and the orders it names:  how its saved answers answer them. */
  asks?: SavedAsks
  /**
   * It reads its saved answers first (`it reads its saved answers first`, epic `data`):  live only for what its
   * deployment's saved answers hold nothing of, one read at a time, tried again, and saved for next time.
   */
  savedFirst?: boolean
  /**
   * How long a read waits for it to start answering, in seconds:  `wait up to 2 minutes for a reply`, under its line.
   * - Left out:  the page server's own (`READ_WAIT_MS`).
   */
  readWait?: number
  /**
   * How long a read of one of its addresses waits, in seconds, by that address under its own, when the line under the
   * address says it:  `{ "/jobs/{id}/log": 120 }`.  A read there, or under it, waits that long, not `readWait`.
   */
  readWaits?: Record<string, number>
}

/** Where a type is saved, as a project's declarations say it -- see `SpellDeclaration.savedIn`. */
export type DeclaredSaved = {
  /** The place's name, as `core.place()` knows it:  `family_cookbook`. */
  place: string
  /** The place's type, by class name:  `FamilyCookbook`. */
  placeType: string
  /** The collection its things are in:  `recipes`. */
  collection: string
  /** `- it keeps no times`:  it has no `created` or `modified` (epic `data` T57). */
  keepsNoTimes?: boolean
  /** What its place lets be done to its things, by its line:  see `P.TypeScope.enabledOperations` (epic `data` P49). */
  enabledOperations?: string[]
}

/**
 * Where one of a project's declarations is written:  a type, or one of its properties, methods, events or abilities
 * (epic `editor` P23) -- see `SP.SpellDeclarationPlaces`.
 * - In the program's source map, `x_spellDeclarations`:  the build folder's, never what ships.
 * - Lines and columns from 0.
 */
export type SpellDeclarationPlace = {
  /** What it is:  `event` for `- on click:`, `ability` for `- clickable when ...`, `method` for `to play a card`. */
  kind: P.DeclarationKind | "ability"
  /**
   * Its name:  a type's class name (`Card`);  else as the parser names it (`play a card`, `click`, `rank`),
   * or an ability's words (`clickable when`).
   */
  name: string
  /** The type it's on, by class name:  `Card`.  None for a type or a top-level function. */
  of?: string
  /** Its file, by its name in the project:  `Solitaire.spell`. */
  path: string
  /** Its first line. */
  line: number
  /** Where it starts on that line. */
  column: number
  /** Its last line, its body's included. */
  endLine: number
  /** Where its code starts on its first line, when it follows its words there:  `play it` in `- on click play it`. */
  codeColumn?: number
  /** Its compiled name, when it has one:  `playACard`, `onClick`.  So a running thing's method finds its place. */
  output?: string
  /** For a type:  the project's other types it names (Q33), by class name. */
  uses?: string[]
  /**
   * A `to test ...` method, e.g. `<test "card setup">`:  a top-level function, so no `of`;
   * the side bar shows it with the type whose lines it's written in.
   */
  test?: true
}

/**
 * A project's words in one language:  spell's wording of each member of its types,
 * by the name its compiled code uses.
 * - What `<Project>.en.js` exports as `words`.  See `SpellWords`.
 * - e.g. `{ lang: "en", types: { Card: { moveToPile: "move (a card) to (a pile)", isSetUp: "is-set-up" } } }`
 * - Another language is another file of the same shape, e.g. `Solitaire.es.js`.
 * - A target with words of its own writes the same shape as JSON, by its names:  Python's `<Project>.py.en.json5`.
 */
export type SpellWordsData = {
  /** Its language, e.g. `en`. */
  lang: string
  /** Each type's members' words, by the type's class name, then each member's compiled name. */
  types: Record<string, Record<string, string>>
  /**
   * What the core says to the person running the program, in its language, by the core's keys -- `SP.Language.messages`.
   * - The runner hands them to the core (`core.useMessages()`) before the program runs.
   * - Only for a language other than English:  English's are the core's own.
   */
  messages?: Record<string, string>
  /**
   * Each action's title in this file's language, by its title as written (epic `language` P18, Q20):
   * `{ "Compile and Run": "Compilar y ejecutar" }` in an English program's Spanish words file.
   * - Only in a words file of a language the program ISN'T written in:  its own language's titles are in its code.
   * - Written from the program's names dictionary in that language, `<Project>.es.names.json5`, its `texts`:
   *   `spell translate` fills them -- see `SP.SpellWords.titlesFrom()`.
   * - A host showing the program in that language hands them to the core:  `core.useTitles()`.
   */
  titles?: Record<string, string>
  /**
   * Each type's members by GROUP, in the order its file says them, by the type's class name (epic `debut` P26):
   * `{ Card: [{ name: "rank", description: "Ace is low ...", members: ["rank", "isARank", "value"] }, ...] }`.
   * - A group:  a template's `- group "rank"`, or a heading over its members
   *   (`## turning it over`).
   * - Members by compiled name, as in `types`;  one under no group isn't listed.
   * - Left out when no type has any.
   * - The Inspector shows a thing's fields in these bands.
   */
  groups?: Record<string, SpellWordsGroup[]>
}

/** One group of a type's members, in a words file -- see `SpellWordsData.groups`. */
export type SpellWordsGroup = {
  /** As written:  `rank`, or a heading's text, `turning it over:  face up or down`. */
  name: string
  /** What its line says of it, if anything:  a group's `description`. */
  description?: string
  /** Its members' compiled names, in the file's order. */
  members: string[]
}

/**
 * The group a template's member is under, as `Block` hands it to `SpellDeclarations.declarationFor()`
 * (epic `debut` P26):  the last `- group "rank"` above it in its block, or the last heading (`## drawing`).
 */
export type MemberGroup = {
  /** Its name:  `rank`, or the heading's text. */
  name: string
  /** The comment on a group's line. */
  description?: string
}

/**
 * What a rule that opens a group of a template's members has (`DefineGroup`), duck-typed by `Block` and
 * `SpellDeclarations`, which can't import it.
 */
export type GroupRule = {
  /** The name of the group `match` opens:  `rank`. */
  groupName(match: P.Match): string
}

/** The slots `- it has slots "front" and "back"` declared on its type, for the project's declarations -- see `HasSlots`. */
export type DeclaredSlots = {
  /** The type they're on, by class name, e.g. `TwoSidedView`. */
  of: string
  /** Their names, e.g. `["front", "back"]`. */
  slots: string[]
}

/**
 * What ONE statement declared, flat:  a `/*! SPELL: DECLARES {...} *\/` comment.
 * - e.g. `{ property: "suit", classVariable: "Suits", of: "Card", enumeration: [...] }`
 * - Only what can't be worked out from the rest:
 *   e.g. `constants` are left out when they're just `enumeration`'s strings.
 * - Keys are shared by what it declared:  `of` is both a property's type and its rules' owner.
 */
export type SpellDeclaration = {
  /** Type it declares, e.g. `Card`. */
  type?: string
  /** `type`'s supertype, e.g. `Thing`. */
  superType?: string
  /** `type`'s short name, e.g. `Account` for `a bank account aka account` -- see `P.TypeScope.aka`. */
  aka?: string
  /**
   * `type`'s grammatical gender, e.g. `feminine` for `una carta es una cosa` -- see `P.TypeScope.gender`.
   * - Only when it has one:  English types never do.
   */
  gender?: string
  /**
   * What `type` holds, if it's a list type, e.g. `Card` for `a deck is a list of cards`.
   * - See `P.TypeScope.itemType`.
   */
  itemType?: string
  /**
   * `type`'s units, if it's a DIMENSION, e.g. a program's own `data size is a dimension:` (epic `language` T34) --
   * see `P.TypeScope.units`:  so an importer reads `3 KB in B` too.
   */
  units?: P.DimensionUnit[]
  /**
   * What `type` is as a place, if it's one, e.g. `family cookbook is a web server at "..."` (epic `data` I19).
   * - So a project importing it knows its name and kind:  see `P.TypeScope.placeName`.
   */
  place?: DeclaredPlace
  /**
   * Where `type` is saved, e.g. for `a recipe is saved in the family cookbook` (epic `data` I19).
   * - On the type's own declaration:  a line of its own would leave a blank one behind in the compiled code.
   * - So in a project importing it, `every recipe` reads the place:  see `P.TypeScope.saved`.
   */
  savedIn?: DeclaredSaved
  /** What a `property` measures, e.g. a length in cm -- see `P.ScopeVariable.measure`. */
  measure?: P.Measure
  /**
   * `true` if `property` names the ONE list of a family holding its item,
   * e.g. `pile` on `Card` for `a card belongs to one pile` -- its `datatype` is the list type.
   * - Read-only:  see `P.ScopeVariable.exclusive`.
   */
  exclusive?: boolean
  /**
   * A `property`'s rules:  what its value must be, beyond its type -- see `P.ScopeVariable.rules`.
   * - e.g. `[{ type: "empty" }]` for `- its title must not be empty` (epic `property-editor` P9)
   */
  rules?: readonly PropRule[]
  /** Instance property it declares, e.g. `suit`. */
  property?: string
  /**
   * `property`'s words as written, when not its name, e.g. `short rank` for `short_rank`.
   * - So an importer's editors show what the author typed.  See `P.ScopeVariable.asWritten`.
   */
  asWritten?: string
  /**
   * Class variable holding an enumerated property's values, e.g. `Suits` -- instances see it too.
   * - Its values are `enumeration`.
   */
  classVariable?: string
  /** Type it declares things ON, e.g. `Card` -- also its rule's owner.  None for a top-level function. */
  of?: string
  /** `property`'s datatype, e.g. `text`. */
  datatype?: string
  /**
   * How `property` is read, when not as a property, e.g. `Suit.color({it})` for a value kind's `the color of a suit`.
   * - See `P.ScopeVariable.readAs`.
   */
  readAs?: string
  /**
   * `property` was declared by its first `set`, as its type never declared it.
   * - See `P.ScopeVariable.autoDeclared`.
   */
  autoDeclared?: boolean
  /** A method's parameters, with their datatypes where known -- see `P.ScopeMethod.params`. */
  params?: P.ScopeParam[]
  /** What a method returns, if known -- see `P.ScopeMethod.returns`. */
  returns?: string
  /** A method that waits, e.g. `pause for 50 msec`:  `true`, else left out -- see `P.ScopeMethod.waits`. */
  waits?: boolean
  /**
   * An action's own title, as written, when it says one:  `Compile and Run` for `- titled "Compile and Run"`
   * (epic `language` P18).  Fill-ins as typed.
   */
  title?: string
  /** `property`'s compiled initial value. */
  initializer?: string
  /** `classVariable`'s values as parsed, e.g. `["'clubs'", "'diamonds'"]`. */
  enumeration?: Array<string | number>
  /** Constants it declares, e.g. `["red", "black"]` -- default:  `enumeration`'s strings, unquoted. */
  constants?: string[]
  /** Compiled output of any `constants` NOT output as just their name, quoted. */
  constantOutputs?: Record<string, string>
  /**
   * On a PROPERTY:  the value each of its values said compiles to, when it isn't itself --
   * a built-in template's Spanish `arriba` sets its `direction` to `up` (epic `language` T53).
   * - See `P.ScopeVariable.valueOutputs`.
   */
  enumerationOutputs?: Record<string, string>
  /**
   * The slots a view declared, e.g. `["front", "back"]` for `- it has slots "front" and "back"`, on type `of`
   * (epic `elemental-spell` P5) -- see `DeclaredSlots`.
   */
  slots?: string[]
  /**
   * An app's widget defaults, its `<ui-defaults>` block (epic `language` P29):  tag => attribute => value.
   * - Another project names its file in `<ui-defaults source="...">`:  see `SpellDeclarations.uiDefaultsIn()`.
   */
  uiDefaults?: UIDefaultsTable
  /**
   * The name each slot compiles by, when it isn't its own:  a built-in template's Spanish `frente` draws its `front`
   * (epic `elemental-spell` Q71) -- see `P.TypeScope.slotOutputs`.
   */
  slotOutputs?: Record<string, string>
  /** The group of its template's members it's in (`rank`), or the heading it's under -- see `MemberGroup`. */
  group?: string
  /** `group`'s description, on its first member only:  the comment on the group's line. */
  groupDescription?: string
  /**
   * `importableAs` name of the class its rule was `specialize()`d from, e.g. `"method_call"`.
   * - Its OTHER keys here are what that class's `specialize()` takes, e.g. `output` + `alias`.
   * - See `P.Rule.importableRule()`.
   */
  rule?: string
  /**
   * Its rule's syntax.
   * - None in an OLD `rule: "enumeration"` declaration, from before `class_member`:  loading skips those.
   */
  syntax?: string
  /**
   * Name of the generated method its rule calls, in compiled JS, e.g. `play_fizzbuzz`.
   * - On a PROPERTY:  the name it compiles to, when it isn't its own -- a built-in template's Spanish words,
   *   `dirección` for `.direction` (epic `elemental-spell` Q71).
   */
  output?: string
  /** What it declares, for editors, e.g. `function` -- left out when a key above says, e.g. `type`. */
  kind?: string
  /**
   * Its name as written, for editors, e.g. `draw (a card)` -- only with `kind`, and left out when it's `syntax`.
   * - See `P.Declaration.name`.
   */
  name?: string
  /**
   * Where it is, as `<file>:<start>-<end>` character offsets, e.g. `/FizzBuzz.spell:23-412` -- for editors.
   * - Project-relative:  a library may move.
   */
  defined?: string
} & Record<string, unknown>

/**
 * One project another imports, for `SpellDeclarations.importScope()` -- from a `project.json` `imports` entry.
 */
export type DeclarationsImport = {
  /** Where it came from, e.g. `owen@spell/cards` -- recorded in `P.ImportScope.origins`, and named in errors. */
  from: string
  /** Its declarations. */
  declarations: SpellDeclarationsData
  /**
   * Names to import, e.g. `["Card"]`;  `"*"` ~== everything else it provides.  Default `["*"]`.
   * - Each brings its type dependencies, and the constants and rules it owns.
   * - `Name:Alias` renames a type, e.g. `Card:Playingcard` -- see `SpellDeclarations.picked()`.
   */
  import?: string[]
  /**
   * Its project id, e.g. `owen@spell/cards` -- what loaded records' `declaredAt` paths start with.
   * - Default `from`.
   */
  projectId?: string
  /** Semver range its `version` must satisfy, e.g. `"^1.2"`. */
  version?: string
  /**
   * ES module specifier its compiled JS is imported by at runtime, e.g. `@spell/project/owen@spell/cards`.
   * - Recorded with the names loaded in `P.ImportScope.modules`, so the importer's compiled output imports them.
   */
  module?: string
}

////////////////
// ## Highlighting
////////////////

/**
 * One coloured stretch of spell source, from `SpellHighlighter.spans()`.
 * - `kind` is a highlight.js scope (`keyword`, `title.function`, `section` ...), so `<ui-code>` colours spell with
 *   the same `hljs-*` classes as every other language.
 */
export type SpellHighlightSpan = {
  /** first character */
  start: number
  /** one past the last */
  end: number
  /** highlight.js scope */
  kind: string
}
