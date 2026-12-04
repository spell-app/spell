import type * as SP from "./spell.types"
// Import directly:  value-light, its imports are types
import { SPELL_NATIVE_MODULE, SPELL_PACK_MODULE, SPELL_SUFFIX } from "./spell.types"
import type { SpellLocation } from "./SpellLocation"
// Import directly:  this file stays as light as `SpellSetup`, so `<spell-viewer>` can build URLs without the barrel
import { SpellSetup } from "./SpellSetup"

/**
 * Where a project and its files are, by URL and by folder (epic `people-and-orgs` P15).
 * - The ONE function spell, spaces' routes and spaces' disk reader share.
 * - A project's URLs hold its ADDRESS as it is (P4), e.g. `@spell/examples/solitaire`.
 * - A file's URL is its address:  `/spaces/@spell/examples/solitaire/Card.spell`.
 *   - Saving it is a call:  `/api/projects/file/@spell/examples/solitaire/Card.spell`.
 *   - A project's index:  `/api/projects/index/<address>`.
 *   - A group's projects:  `/api/projects/list/<address>`.
 * - Where the project ends:  its group's address, then ONE part (`split()`).
 *   What follows is the file, which has a dot in its name (decision Q41).
 * - Each part is encoded on its own (`encodeAddress()`), so the address's slashes stay slashes.
 * - Every URL starts `/spaces/` or `/api/`, and is written whole, never relative.
 * - Its folder (`folderFor()`):  a base folder and a path under it.
 *   - e.g. `@spell/examples/solitaire` is `@spell/examples/solitaire` under spaces' built-ins.
 *   - Which real folder each base is, only spaces knows.
 * - NOTE: imports only `SpellSetup`:  it never sees a path on disk, and never loads the parser.
 */
export const SpellUrls = {
  /** Where a file is READ:  `/spaces/<address>`. */
  SPACES: "/spaces/",
  /** Where a file is SAVED:  `POST /api/projects/file/<address>`. */
  SAVE: "/api/projects/file/",
  /** A project's index:  `GET /api/projects/index/<project's address>`. */
  INDEX: "/api/projects/index/",
  /** A group's projects:  `GET /api/projects/list/<group's address>`. */
  LIST: "/api/projects/list/",
  /** How a project's compile is coming along, while a request waits for it:  `GET /api/projects/building/<address>`. */
  BUILDING: "/api/projects/building/",
  /** The themes a site of a project may wear, its own and its imports':  `GET /api/projects/themes/<address>`. */
  THEMES: "/api/projects/themes/",
  /** The org whose own space is the repo's built-ins, spell-app's `spaces/@spell/`. */
  BUILT_IN_ORG: "spell",

  ////////////////
  // ## URLs
  ////////////////

  /** URL to READ the file at `path` (e.g. `@spell/examples/solitaire/Card.spell`):  `/spaces/<address>`. */
  fileUrl(path: string | SpellLocation): string {
    return SpellUrls.SPACES + tailFor(path)
  },

  /** URL to SAVE the file at `path`:  `/api/projects/file/<address>`. */
  saveUrl(path: string | SpellLocation): string {
    return SpellUrls.SAVE + tailFor(path)
  },

  /**
   * Address of the code file compiled spell imports as `module`, for `call native` (epic `from-console` P10):
   * `@spell/native/owen@spell/clipboard/clipboard.ts` => `owen@spell/clipboard/clipboard.ts`.
   * - throws `TypeError` for a module that isn't a code file's
   */
  codeFilePathFor(module: string): string {
    if (!module.startsWith(SPELL_NATIVE_MODULE))
      throw new TypeError(`SpellUrls:  '${module}' isn't a code file's module`)
    return decodeURI(module.slice(SPELL_NATIVE_MODULE.length))
  },

  /**
   * URL of the javascript of the code file compiled spell imports as `module`, for `call native`:
   * `/spaces/owen@spell/clipboard/clipboard.ts?as=javascript`, which the page server answers with its types taken out.
   * - Every runner that reads code files from Spell's server fetches this:  the editor's, `<spell-viewer>`'s.
   */
  codeFileUrl(module: string): string {
    return `${SpellUrls.fileUrl(SpellUrls.codeFilePathFor(module))}?as=javascript`
  },

  /**
   * The module a project's running code loads its component pack by (`SP.SPELL_PACK_MODULE`):
   * `("acme/widgets", "widgets")` => `@spell/pack/acme/widgets/__pack/widgets.pack.js`.
   */
  packModuleFor(projectId: string, name: string): string {
    return `${SPELL_PACK_MODULE}${encodeURI(projectId)}/${PACK_FOLDER}/${encodeURI(name)}${PACK_SCRIPT_SUFFIX}`
  },

  /**
   * URL of the script of the component pack a program loads as `module`, beside its project's compiled output:
   * `@spell/pack/acme/widgets/__pack/widgets.pack.js` => `/spaces/acme/widgets/__pack/widgets.pack.js`.
   * - throws `TypeError` for a module that isn't a pack's
   */
  packUrl(module: string): string {
    if (!module.startsWith(SPELL_PACK_MODULE)) throw new TypeError(`SpellUrls:  '${module}' isn't a pack's module`)
    return SpellUrls.fileUrl(decodeURI(module.slice(SPELL_PACK_MODULE.length)))
  },

  /** URL of project `projectId`'s index:  `/api/projects/index/<address>`. */
  indexUrl(projectId: string): string {
    return SpellUrls.INDEX + SpellUrls.encodeAddress(projectId)
  },

  /** URL of the themes a site of project `projectId` may wear:  `/api/projects/themes/<address>`. */
  themesUrl(projectId: string): string {
    return SpellUrls.THEMES + SpellUrls.encodeAddress(projectId)
  },

  /** URL of how project `projectId`'s compile is coming along:  `/api/projects/building/<address>`. */
  buildingUrl(projectId: string): string {
    return SpellUrls.BUILDING + SpellUrls.encodeAddress(projectId)
  },

  /** URL of group `rootPath`'s project list:  `/api/projects/list/<group's address>`. */
  listUrl(rootPath: string): string {
    return SpellUrls.LIST + SpellUrls.encodeAddress(rootPath)
  },

  ////////////////
  // ## Back from a URL
  ////////////////

  /**
   * The project and file a file's URL names.
   * - from `/spaces/...` or `/api/projects/file/...`, or just its tail, the address
   * - e.g. `{ projectId: "@spell/examples/solitaire", filePath: "/Card.spell", path: "@spell/examples/solitaire/Card.spell" }`
   * - Decodes each part on its own, then splits off the group and the project (`split()`).
   * - throws `TypeError`:  a part that won't decode, a project no group holds, or no file after it
   * - NOTE: says nothing of whether its parts are valid names:  `new SpellLocation(path)` checks that.
   */
  fileForUrl(url: string): { projectId: string; filePath: string; path: string } {
    const address = decodeParts(tailOf(url, [SpellUrls.SPACES, SpellUrls.SAVE]), url)
    const { projectId, rest } = SpellUrls.split(address)
    if (!rest) throw new TypeError(`SpellUrls.fileForUrl('${url}'):  no file after the project`)
    return { projectId, filePath: `/${rest}`, path: address }
  },

  /**
   * `address` split where its project ends:  its group's address, then ONE part (decision Q41).
   * - e.g. `@spell/examples/solitaire/a/Card.spell` => `{ projectId: "@spell/examples/solitaire", rest: "a/Card.spell" }`
   * - `rest` is `""` for a project or a group alone.
   * - throws `TypeError` if no group holds it
   */
  split(address: string): { projectId: string; rest: string } {
    const group = SpellSetup.groupFor(address)
    if (!group) throw new TypeError(`SpellUrls:  no project group holds '${address}'`)
    if (address === group.path) return { projectId: address, rest: "" }
    const [project, ...rest] = address.slice(group.path.length + 1).split("/")
    return { projectId: `${group.path}/${project}`, rest: rest.join("/") }
  },

  /**
   * The project (or group) address `place` names, checked.
   * - a group's address, or a group's and ONE more part, the project's name
   * - e.g. `@spell/examples/solitaire`, `@spell/examples`
   * - Takes a URL's tail too, still encoded:  `/api/projects/index/<address>` => its project.
   * - throws `TypeError` if no group holds it, or more than one part follows the group's address
   */
  projectIdFor(place: string): string {
    if (/%/.test(place)) place = decodeParts(place, place)
    for (const prefix of [SpellUrls.INDEX, SpellUrls.LIST, SpellUrls.BUILDING, SpellUrls.THEMES])
      if (place.startsWith(prefix)) place = place.slice(prefix.length)
    const group = SpellSetup.groupFor(place)
    const rest = group ? place.slice(group.path.length + 1) : ""
    if (!group || rest.includes("/")) throw new TypeError(`SpellUrls.projectIdFor('${place}'):  no project group there`)
    return place
  },

  /**
   * `address` without a page of its running app:  `owen@spell/solitaire/rules` => `owen@spell/solitaire`.
   * - A page is what follows a project when its last part has no dot and no slash after it (decision Q41).
   * - A file's address (`.../Card.spell`) or a folder's (`.../assets/`) is as it is.
   * - An address no group holds:  as it is, for `new SpellLocation()` to refuse.
   * - `run`:  Run's address, `/run/<project>/...`, where only a Spell FILE names a file (`.../home.spell`, epic
   *   `mockup` I15):  a site's page may have a dot in its last part, `/systems/av1/control/rack.osm384`, and is left
   *   out too.  Without it, Run took that page for a file the project hasn't, and its URL turned to a file's.
   */
  withoutPage(address: string, { run = false }: { run?: boolean } = {}): string {
    if (!SpellSetup.groupFor(address)) return address
    const { projectId, rest } = SpellUrls.split(address)
    const last = rest.slice(rest.lastIndexOf("/") + 1)
    const isFile = run ? last.endsWith(SPELL_SUFFIX) : last.includes(".")
    return !rest || rest.endsWith("/") || isFile ? address : projectId
  },

  ////////////////
  // ## Folders
  ////////////////

  /**
   * Which folder holds `place`:  a `base` and the `path` under it, `/`-separated.
   * - `@spell/examples/solitaire` => `{ base: "builtins", path: "@spell/examples/solitaire" }`:  spell-app's `spaces/`
   *   - the test projects too:  `@spell/test/fizzbuzz` => `{ base: "builtins", path: "@spell/test/fizzbuzz" }`
   * - `owen@spell/errors` => `{ base: "spaces", path: "@spell/owen@/errors" }`:  spell-spaces, beside the repo
   *   - A person's space is inside their org's, so `@` says what each folder is.
   * - `@three-degrees/bubble-trouble` => `{ base: "spaces", path: "@three-degrees/bubble-trouble" }`
   * - `undefined` for a place with no folder of its own, e.g. `@local/my-folder`:
   *   its group says where (`SP.ProjectRootSpec.serverPath`)
   */
  folderFor(place: string): { base: SP.SpaceFolderBase; path: string } | undefined {
    const [space = "", ...rest] = place.split("/")
    const match = /^([^@/]*)@([^@/]+)$/.exec(space)
    if (!match) return undefined
    const [, person, org] = match
    if (org === "local") return undefined
    if (person) return { base: "spaces", path: [`@${org}`, `${person}@`, ...rest].join("/") }
    if (org !== SpellUrls.BUILT_IN_ORG) return { base: "spaces", path: place }
    return { base: "builtins", path: place }
  },

  /**
   * The address a path under one of spaces' folders names:  `folderFor()` backwards.
   * - `("builtins", "@spell/examples/solitaire/Card.spell")` => `@spell/examples/solitaire/Card.spell`
   * - `("spaces", "@spell/owen@/errors/a.spell")` => `owen@spell/errors/a.spell`:
   *   a person's space is inside their org's
   * - `("spaces", "@three-degrees/bubble-trouble/x.spell")` => `@three-degrees/bubble-trouble/x.spell`
   * - `undefined` for a path no address names:  not under an org's folder (`__change-requests.json`)
   * - e.g. the page server tells pages of a changed project file at its address (the app's route module)
   */
  placeForFolder(base: SP.SpaceFolderBase, path: string): string | undefined {
    const [org = "", second = "", ...rest] = path.split("/")
    if (!/^@[^@/]+$/.test(org)) return undefined
    if (base === "builtins") return path
    const person = /^([^@/]+)@$/.exec(second)?.[1]
    return person ? [`${person}${org}`, ...rest].join("/") : path
  },

  /** One part of a URL, encoded on its own:  `@` stays as is, so a place reads as its address. */
  encodePart(part: string): string {
    return encodeURIComponent(part).replace(/%40/g, "@")
  },

  /** `address` with each `/`-part encoded on its own (`encodePart()`):  its slashes stay slashes. */
  encodeAddress(address: string): string {
    return address.split("/").map(SpellUrls.encodePart).join("/")
  }
}
/**
 * How a project's compile is coming along, while a request for a file it builds waits for it:
 * `GET /api/projects/building/<project>`'s answer (`buildingUrl()`), the page server's `ProjectBuild.progress()`.
 * - `building`:  is a request waiting for it?  The rest are there only when one is.
 * - `seconds`:  how long the first one has waited
 * - `afterStartup`:  it waits for the page server's startup build first, of Spell's own projects
 * - `compiled`:  the projects compiled so far by the compile it waits for, e.g. one it imports
 */
export type BuildProgress = { building: boolean; seconds?: number; afterStartup?: boolean; compiled?: string[] }

/** `typeof SpellUrls`, exported so consumers can type a reference to it. */
export type SpellUrls = typeof SpellUrls

/** The address of `path` with each part encoded, checked to name a file:  a dot in its last part (decision Q41). */
function tailFor(path: string | SpellLocation): string {
  const full = typeof path === "string" ? path : path.path
  if (!full.slice(full.lastIndexOf("/") + 1).includes("."))
    throw new TypeError(`SpellUrls:  '${full}' isn't a file's address`)
  return SpellUrls.encodeAddress(full)
}

/** `encoded` with each `/`-part decoded on its own;  throws `TypeError` (naming `url`) when one won't decode. */
function decodeParts(encoded: string, url: string): string {
  try {
    return encoded
      .split("/")
      .map((part) => decodeURIComponent(part))
      .join("/")
  } catch {
    throw new TypeError(`SpellUrls:  can't decode '${url}'`)
  }
}

/** `url`'s path with the first of `prefixes` it starts with taken off, and its query and hash. */
function tailOf(url: string, prefixes: string[]): string {
  const path = url.split(/[?#]/)[0]!
  const prefix = prefixes.find((it) => path.startsWith(it))
  return prefix ? path.slice(prefix.length) : path
}

/** A project's pack's generated folder, beside its compiled output:  the kit's `ComponentPack`'s `PACK_FOLDER`, a copy. */
const PACK_FOLDER = "__pack"

/** End of a pack's script's name:  `widgets.pack.js` (the kit's `ComponentPack`). */
const PACK_SCRIPT_SUFFIX = ".pack.js"
