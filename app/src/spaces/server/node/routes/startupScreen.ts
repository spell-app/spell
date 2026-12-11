import { existsSync, readFileSync, statSync } from "node:fs"
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path"

import JSON5 from "json5"

// each by its `.ts` name:  the app's Vite config loads this in plain node (as `spellSpacesDir.ts` says), so every
// module it reaches imports node, json5 and constants alone, never the parser
import { groupDepthOf, withGroupDefaults } from "spell/parser/spell/node/groupDefaults.ts"
import { projectTitleFor } from "spell/parser/spell/projectNames.ts"
import { GROUP_FILE, PROJECT_FILES } from "spell/parser/spell/spell.types.ts"
import { SPACE_NAMES } from "spell/app/spaces/models/spaceNames.ts"
import {
  moreSpaces,
  spacesDirForOrg,
  spellSpacesDir,
  type MoreSpaces
} from "spell/app/spaces/server/node/spellSpacesDir.ts"
import { escapeHTML } from "spell/util/string.ts"
import type { EditorPage } from "spell/app/spaces/server/node/routes/editorPaths.ts"

/**
 * A project's STARTUP SCREEN and tab icon, written into the editor's page as it's sent (epic `data-explorer` P13):
 * the card `index.html` shows while a page loads (`#PageLoading`), and Preview's (`preview.html`), with the project's
 * name, line, logo and colour in place of Spell's hat, "Spell" and "All Magic, No Fuss!";  and the tab's title and
 * icon.
 * - From a project's settings, its `__project.json5` over its group's `__group.json5` (`withGroupDefaults()`):
 *   `"startup": { "name", "line", "logo", "color" }` and `"icon"`.
 *   - A key the block leaves out keeps Spell's:  no `name`, "Spell";  no `logo`, the hat;  no `color`, Spell's
 *     sparkles and line.
 *   - No `line`:  the project's title (its `"title"`, else its name made from its folder's, `projectTitleFor()`);
 *     `"line": ""`, no line at all.
 *   - `color`:  one CSS colour, or `{ "light": ..., "dark": ... }`:  the sparkles and the line take it.
 *   - `logo` and `icon`:  a picture, a path from the file that names it (`groupDefaultsFor()` hands a group's on from
 *     the project's folder), served from the project's folder or from a group's `static/` folder
 *     (`groupStaticFile()`);  one that isn't there, isn't a picture or isn't served:  Spell's, said once in the log.
 * - Which project:  the one a `/run/...`, `/edit/...` or `/preview/...` address names (`projectAt()`);  none for any
 *   other address (the home page, an org's or a group's page):  Spell's page, unchanged.
 * - Read from disk for every page sent, so an edit to either file shows on the next load.
 * - The two places that send the editor's pages both ask:  the built editor's server (`EditorServer.builtServer()`)
 *   and the dev server (the app's `vite.config.ts`, `startupScreenInDev()`).
 * - NEVER parses Spell:  two JSON5 files read, in a moment.
 */

/** The folders a project's address is found in:  spaces' own, `environment.spaceFolders`'. */
export type StartupFolders = {
  /** the built-ins' folder, the `@spell` org's projects */
  builtins: string
  /** spell.spaces;  default `spellSpacesDir` */
  spaces?: string
  /** the more spaces folders and the orgs each serves;  default this program's (`moreSpaces`) */
  more?: MoreSpaces[]
}

/** A project's startup screen and tab icon, ready to write into a page (`withStartupScreen()`). */
export type StartupScreen = {
  /** the startup block's card:  `undefined` when the project gives none, so the page keeps Spell's */
  card?: {
    /** in place of "Spell";  `undefined`, "Spell" */
    name?: string
    /** under it, in place of "All Magic, No Fuss!";  `""`, no line */
    line: string
    /** the logo's address, in place of the hat;  `undefined`, the hat */
    logo?: string
    /** the sparkles' and the line's colour, a CSS value;  `undefined`, Spell's */
    color?: string
    /** the tab's title until the editor names it:  the project's title */
    title: string
  }
  /** the tab's icon, in every icon link of the page;  `undefined`, Spell's */
  icon?: { href: string; type: string }
}

/** A project an address names:  its folder, and its address. */
type ProjectAt = {
  /** the folders it was found in */
  folders: StartupFolders
  /** its folder on disk */
  folder: string
  /** its address, `@acme/tools/jobs` */
  address: string
  /** the folder its org's folder is in:  spell.spaces, a more spaces folder, or the built-ins' */
  base: string
}

/**
 * The startup screen of the project `url` names (`/run/<project>/...`, `/edit/<project>/<file>`,
 * `/preview/<project>/...`):  `undefined` when it names none, or its project gives no `startup` and no `icon`.
 * - A project file, or a group file, that won't parse:  `undefined` too, said once in the log:  the page still loads.
 * - NEVER throws.
 */
export async function startupScreenFor(url: string, folders: StartupFolders): Promise<StartupScreen | undefined> {
  try {
    const project = projectAt(url, folders)
    if (!project) return undefined
    const settings = await settingsOf(project)
    if (!settings) return undefined
    const startup = isObject(settings.startup) ? settings.startup : undefined
    const icon = typeof settings.icon === "string" ? pictureOf(settings.icon, "icon", project) : undefined
    if (!startup && !icon) return undefined
    return { ...(startup && { card: cardOf(startup, settings, project) }), ...(icon && { icon }) }
  } catch (error) {
    sayOnce(`startup screen of ${url}:  ${(error as Error).message}`)
    return undefined
  }
}

/** The card of a project's `startup` block. */
function cardOf(
  startup: Record<string, unknown>,
  settings: Record<string, unknown>,
  project: ProjectAt
): NonNullable<StartupScreen["card"]> {
  const title =
    typeof settings.title === "string" && settings.title.trim()
      ? settings.title.trim()
      : projectTitleFor(basename(project.folder))
  const logo = typeof startup.logo === "string" ? pictureOf(startup.logo, "logo", project)?.href : undefined
  const color = colorOf(startup.color, project)
  return {
    ...(typeof startup.name === "string" && startup.name.trim() && { name: startup.name.trim() }),
    line: typeof startup.line === "string" ? startup.line.trim() : title,
    ...(logo && { logo }),
    ...(color && { color }),
    title
  }
}

/** A project's settings, its project file's over its group's;  `undefined` when its project file won't parse. */
async function settingsOf(project: ProjectAt): Promise<Record<string, unknown> | undefined> {
  const file = PROJECT_FILES.map((name) => join(project.folder, name)).find((each) => existsSync(each))
  let own: unknown
  try {
    own = JSON5.parse(readFileSync(file!, "utf8").trim() || "{}")
  } catch (error) {
    sayOnce(`${shown(file!, project)}:  ${(error as Error).message}:  Spell's startup screen`)
    return undefined
  }
  if (!isObject(own)) return undefined
  return await withGroupDefaults(own, project.folder, { groupDepth: groupDepthOf(project.address) })
}

////////////////
// ## Which project
////////////////

/**
 * The project address `url` names, `/run/@acme/tools/jobs/films` => `@acme/tools/jobs`, and its folder:  its first
 * part after the space whose folder holds a project file, in the spaces folder serving its org (`spacesDirForOrg()`);
 * a person's space, `ana@acme/...`, inside its org's folder (`@acme/ana@/...`), as spaces lays them out.
 * - `undefined` for an address that isn't Run's, Edit's or Preview's, names no project, or holds a part that could
 *   leave the folder (`.`, `..`, a `\`).
 */
export function projectAt(url: string, { builtins, spaces = spellSpacesDir, more = moreSpaces }: StartupFolders) {
  const queryAt = url.search(/[?#]/)
  const pathname = queryAt < 0 ? url : url.slice(0, queryAt)
  const path = PROJECT_PAGE.exec(pathname)?.[1]
  if (!path) return undefined
  const parts = path.split("/").filter(Boolean).map(safelyDecoded)
  if (parts.some((part) => part === "." || part === ".." || /[\\\0]/.test(part))) return undefined
  const space = SPACE.exec(parts[0] ?? "")
  if (!space) return undefined
  const [, person, org] = space as unknown as [string, string, string]
  if (org === "local") return undefined
  const base = !person && org === BUILT_IN_ORG ? builtins : spacesDirForOrg(org, more, spaces)
  const root = join(base, `@${org}`, ...(person ? [`${person}@`] : []))
  for (let end = 2; end <= Math.min(parts.length, MOST_PARTS); end++) {
    const folder = join(root, ...parts.slice(1, end))
    if (PROJECT_FILES.some((name) => existsSync(join(folder, name))))
      return {
        folders: { builtins, spaces, more },
        folder,
        address: parts.slice(0, end).join("/"),
        base
      } satisfies ProjectAt
  }
  return undefined
}

/** Run's, Edit's and Preview's addresses:  `/run/`, `/edit/` or `/preview/`, then a project's address. */
const PROJECT_PAGE = /^\/(?:run|edit|preview)\/(.+)$/

/** A space, an address's first part:  `@acme`, an org's, or `ana@acme`, a person's at one;  its person and org. */
const SPACE = /^([^@/]*)@([^@/]+)$/

/** The org whose projects are the built-ins (`SP.SpellUrls.BUILT_IN_ORG`). */
const BUILT_IN_ORG = "spell"

/** How many parts of an address are looked through for a project:  its space, groups, the project. */
const MOST_PARTS = 8

////////////////
// ## Pictures
////////////////

/**
 * The address of picture `path`, a path from project `project`'s folder, and its type:  `undefined` (said once in the
 * log) when it isn't one of the kinds a tab or a page shows (`PICTURE_TYPES`), isn't there, or isn't served.
 * - Served:  a file of the project's folder, at its address, or a picture in a group folder's `static/` folder
 *   (`groupStaticFile()`).
 */
function pictureOf(path: string, key: string, project: ProjectAt): { href: string; type: string } | undefined {
  const file = resolve(project.folder, path)
  const type = PICTURE_TYPES[extname(file).toLowerCase()]
  const said = `${project.address}:  its ${key}, "${path}",`
  if (!type || extname(file).toLowerCase() === ".avif")
    return sayOnce(`${said} isn't a picture a tab and a page both show:  Spell's`)
  if (!isFile(file)) return sayOnce(`${said} isn't there:  Spell's`)
  const href = servedAddressOf(file, project)
  if (!href) return sayOnce(`${said} isn't served:  only a project's files and its group's static/ folder are`)
  return { href, type }
}

/** The address `/spaces/...` file `file` is served at, for project `project`;  `undefined` for one that isn't. */
function servedAddressOf(file: string, project: ProjectAt): string | undefined {
  const inProject = relative(project.folder, file)
  if (!inProject.startsWith("..") && !inProject.startsWith(sep))
    return `/spaces/${encoded([...project.address.split("/"), ...inProject.split(sep)])}`
  const group = dirname(dirname(file))
  if (basename(dirname(file)) !== STATIC_FOLDER || !existsSync(join(group, GROUP_FILE))) return undefined
  const [org = "", second = "", ...rest] = relative(project.base, group).split(sep)
  if (!org.startsWith("@") || org.includes("..")) return undefined
  const person = /^([^@]+)@$/.exec(second)?.[1]
  const address = encoded([...(person ? [`${person}${org}`] : [org, second]), ...rest, STATIC_FOLDER, basename(file)])
  // the one rule of what a group serves, so a page never names a picture the page server refuses
  return groupStaticFile(address, project.folders) === file ? `/spaces/${address}` : undefined
}

/**
 * The file `/spaces/<group>/static/<file>` names, when it's a picture in a group folder's `static/` folder, beside
 * its `__group.json5`:  served as a project's files are, so a group's projects share its pictures (their startup
 * screen's logo, their tab's icon, any page's `<image>`).  `undefined` for any other address:  it's a project's file,
 * or refused, as before.
 * - Only a file directly in that `static/` folder, never in a folder below it;  never a dotfile, nor one of spaces'
 *   own names;  only a picture (`PICTURE_TYPES`).
 * - `address`:  what follows `/spaces/`, its parts each still encoded, a query after it or not.
 * - NEVER throws.
 */
export function groupStaticFile(address: string, folders: Omit<StartupFolders, "builtins"> = {}): string | undefined {
  const queryAt = address.search(/[?#]/)
  const parts = (queryAt < 0 ? address : address.slice(0, queryAt)).split("/").map(safelyDecoded)
  if (parts.length < 4 || parts.some((part) => !part || part === "." || part === ".." || /[\\\0]/.test(part)))
    return undefined
  const name = parts.at(-1)!
  if (parts.at(-2) !== STATIC_FOLDER || name.startsWith(".") || (SPACE_NAMES as readonly string[]).includes(name))
    return undefined
  if (!PICTURE_TYPES[extname(name).toLowerCase()]) return undefined
  const space = SPACE.exec(parts[0]!)
  if (!space) return undefined
  const [, person, org] = space as unknown as [string, string, string]
  if (org === "local" || org === BUILT_IN_ORG) return undefined
  const base = spacesDirForOrg(org, folders.more ?? moreSpaces, folders.spaces ?? spellSpacesDir)
  const group = join(base, `@${org}`, ...(person ? [`${person}@`] : []), ...parts.slice(1, -2))
  if (!existsSync(join(group, GROUP_FILE))) return undefined
  const file = join(group, STATIC_FOLDER, name)
  return isFile(file) ? file : undefined
}

/** A group's pictures' folder, beside its `__group.json5`:  `@acme/tools/static/`. */
const STATIC_FOLDER = "static"

/**
 * The pictures a startup screen's logo or a tab's icon may be, and a group's `static/` folder serves, by their
 * extension:  their type, for the icon links.  `.avif` is served, never a tab's icon (`pictureOf()`).
 */
const PICTURE_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif"
}

////////////////
// ## Colour
////////////////

/**
 * A startup block's `color` as a CSS value:  one colour, or `light-dark(<light>, <dark>)` for `{ light, dark }` (one
 * of the two alone:  for both).  `undefined` for none, or one that isn't a colour's characters (said once in the log):
 * it's written into the page's style.
 */
function colorOf(color: unknown, project: ProjectAt): string | undefined {
  if (color === undefined) return undefined
  const isColor = (value: unknown): value is string => typeof value === "string" && COLOR.test(value.trim())
  if (isColor(color)) return color.trim()
  if (
    isObject(color) &&
    (isColor(color.light) || color.light === undefined) &&
    (isColor(color.dark) || color.dark === undefined)
  ) {
    const light = (color.light as string | undefined)?.trim()
    const dark = (color.dark as string | undefined)?.trim()
    if (light && dark) return `light-dark(${light}, ${dark})`
    if (light || dark) return light ?? dark
  }
  sayOnce(`${project.address}:  its startup color, ${JSON.stringify(color)}, isn't a colour:  Spell's`)
  return undefined
}

/** A CSS colour's characters:  `#69349b`, `rebeccapurple`, `rgb(105 52 155 / 80%)`;  never `;`, quotes or braces. */
const COLOR = /^[#\w\s(),.%/+-]{1,80}$/

////////////////
// ## The page
////////////////

/**
 * `html`, page `page` of the editor's (`editorPageFor()`), with `screen` written in;  as it is with none.
 * - The tab's title:  the project's title, in place of `Spell.app`, with a card.
 * - The icon links:  each `<link rel="icon">` and the `apple-touch-icon` at the icon, its type the picture's.
 * - `index.html`, the editor's, Run's and Edit's:  its startup screen (`#PageLoading`) marked `data-startup` (its
 *   Spanish words left alone), its colour as `--startup-color`, the logo an `<img class="Logo">` where the hat was,
 *   the name and the line in place of Spell's.
 * - `preview.html`:  the same card, first in its `<body>`, in place of its faint hat, gone once the app is whole.
 * - Every word escaped.
 */
export function withStartupScreen(html: string, screen: StartupScreen | undefined, page: EditorPage): string {
  if (!screen) return html
  let written = html
  if (screen.icon) {
    const { href, type } = screen.icon
    written = written
      .replace(ICON_LINK, `<link rel="icon" type="${escapeHTML(type)}" href="${escapeHTML(href)}" />`)
      .replace(TOUCH_ICON_LINK, `<link rel="apple-touch-icon" href="${escapeHTML(href)}" />`)
  }
  const card = screen.card
  if (!card) return written
  written = written.replace(TITLE, `<title>${escapeHTML(card.title)}</title>`)
  return page === "preview.html" ? withPreviewCard(written, card) : withEditorCard(written, card)
}

/** The editor's `#PageLoading`, `card`'s words, logo and colour in place of Spell's. */
function withEditorCard(html: string, card: NonNullable<StartupScreen["card"]>): string {
  let written = html.replace(EDITOR_SCREEN, `<div id="PageLoading" role="status"${screenAttributes(card)}>`)
  if (card.logo) written = written.replace(HAT, logoOf(card.logo))
  if (card.name) written = written.replace(SPELL_NAME, `<h1><span>${escapeHTML(card.name)}</span></h1>`)
  return card.line
    ? written.replace(SPELL_LINE, `<p>${escapeHTML(card.line)}</p>`)
    : written.replace(SPELL_LINE_ALONE, "")
}

/** Preview's page, `card` first in its `<body>`:  the logo (else the hat), the name (else "Spell") and the line. */
function withPreviewCard(html: string, card: NonNullable<StartupScreen["card"]>): string {
  const markup =
    `<div id="PageLoading" role="status"${screenAttributes(card)}><section><div>` +
    (card.logo ? logoOf(card.logo) : `<i class="Hat"></i>`) +
    `<h1><span>${escapeHTML(card.name ?? "Spell")}</span></h1>` +
    (card.line ? `<p>${escapeHTML(card.line)}</p>` : "") +
    `</div></section></div>`
  return html.replace(BODY, (body) => `${body}\n    ${markup}`)
}

/** The startup screen's own attributes:  `data-startup`, and its colour. */
function screenAttributes(card: NonNullable<StartupScreen["card"]>): string {
  return ` data-startup${card.color ? ` style="--startup-color: ${escapeHTML(card.color)}"` : ""}`
}

/** The logo's picture, where the hat was. */
function logoOf(address: string): string {
  return `<img class="Logo" src="${escapeHTML(address)}" alt="" />`
}

/** The page's title. */
const TITLE = /<title>[^<]*<\/title>/
/** Each icon link of the page:  the small picture's and the SVG's. */
const ICON_LINK = /<link rel="icon"[^>]*>/g
/** The phone home screen's icon link. */
const TOUCH_ICON_LINK = /<link rel="apple-touch-icon"[^>]*>/g
/** The editor's startup screen's opening tag (`index.html`). */
const EDITOR_SCREEN = '<div id="PageLoading" role="status">'
/** Spell's hat on it. */
const HAT = '<i class="Hat"></i>'
/** "Spell" on it. */
const SPELL_NAME = "<h1><span>Spell</span></h1>"
/** "All Magic, No Fuss!" on it. */
const SPELL_LINE = "<p>All Magic, No Fuss!</p>"
/** It, on a line of its own:  what `"line": ""` takes away. */
const SPELL_LINE_ALONE = /\n[ \t]*<p>All Magic, No Fuss!<\/p>/
/** Preview's `<body>` tag. */
const BODY = /<body[^>]*>/

////////////////
// ## Helpers
////////////////

/** Is `file` a file (not a folder)?  NEVER throws. */
function isFile(file: string): boolean {
  try {
    return statSync(file).isFile()
  } catch {
    return false
  }
}

/** A plain object, not a list. */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/** `part` decoded;  as it is, when it won't decode. */
function safelyDecoded(part: string): string {
  try {
    return decodeURIComponent(part)
  } catch {
    return part
  }
}

/** Parts of an address, each encoded, `@` kept (`SP.SpellUrls.encodePart()`). */
function encoded(parts: string[]): string {
  return parts.map((part) => encodeURIComponent(part).replace(/%40/g, "@")).join("/")
}

/** `file`, a project's, as the log shows it:  from its org's folder. */
function shown(file: string, project: ProjectAt): string {
  return relative(project.base, file)
}

/** Each thing said to the log, so it's said once while this runs. */
const said = new Set<string>()

/** Say `words` in the server's log, once while it runs;  `undefined`, for a caller to return. */
function sayOnce(words: string): undefined {
  if (said.has(words)) return undefined
  said.add(words)
  console.warn(words)
  return undefined
}
