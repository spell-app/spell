import { readFileSync, readdirSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { pathToFileURL } from "node:url"

import type { IconPackIndex } from "spell/ui/icons"
// Import directly, with `.ts`:  the editor's Vite config loads this in plain node, and the barrel's imports have none
import { IconName } from "spell/ui/icons/IconName.ts"

/****************
 * ### `AppIcons`
 * The icons the editor's own code names, found when it's built, so its bundle carries them (epic `solid-2-final` J48):
 * one file of SVGs instead of a request per icon (138 of them, 50 KB brotli, opening Solitaire).
 * - Node only:  the editor's build runs it (`appIconsInBuild()`, the app's `vite.config.ts`),
 *   and fills `APP_ICONS` (`spell/app/app/solid/appIcons`) with what it finds.
 * - Where it looks:  `SOURCES`, the app's code, the editor's own Spell and the add bar's groups, and Spell UI's components.
 *   - What it reads as an icon's name (`namesIn()`):  `icon="..."`, `icon: "..."`, Spell's `icon "..."`,
 *     a `<ui-icon name="...">`, an `..._ICON = "..."` constant, and every word of an `..._ICONS = { ... }` table.
 *   - A word that names no icon is left out:  the packs decide.
 * - A name it misses still draws:  the packs fetch it, as before.
 * - Each name means what it means on the editor's page:  Fomantic's first, then Font Awesome's
 *   (`index.html`'s `<ui-root icons="fomantic">`, and `addAppIconsPageWide()`).
 * - STATIC:  no state.
 ****************/
export class AppIcons {
  /**
   * The editor's icons, by file:  each file's SVG text, under every name the code calls it.
   * - `kit`:  the kit's root, where `SOURCES` are
   */
  static async iconsIn(kit: string): Promise<AppIcon[]> {
    const names = new Set<string>()
    for (const file of AppIcons.sourceFiles(kit))
      for (const name of AppIcons.namesIn(readFileSync(file, "utf8"))) names.add(name)
    return AppIcons.iconsFor([...names].toSorted())
  }

  /**
   * The icon names `text` (a source file) names, normalized, in the order found;  some may name no icon.
   * - SEE:  the class's docstring, for what reads as a name.
   */
  static namesIn(text: string): string[] {
    const names: string[] = []
    for (const pattern of NAMED_ICON) for (const match of text.matchAll(pattern)) names.push(match[1])
    for (const table of text.matchAll(ICON_TABLE)) for (const word of table[1].matchAll(QUOTED)) names.push(word[1])
    return [...new Set(names.map((name) => IconName.normalize(name)))]
  }

  /**
   * `names`' icons, by file, as the editor's page reads them;  a name no pack has is left out.
   * - `packs`:  the icon packs' folder;  default Spell UI's own
   */
  static async iconsFor(names: readonly string[], packs = ICON_PACKS): Promise<AppIcon[]> {
    const looks = await Promise.all(PAGE_PACKS.map((id) => AppIcons.packAt(path.join(packs, id))))
    const byFile = new Map<string, string[]>()
    for (const name of names) {
      const file = looks.map((look) => look(name)).find((each) => each !== undefined)
      if (file) byFile.set(file, [...(byFile.get(file) ?? []), name])
    }
    return [...byFile].map(([file, fileNames]) => ({ names: fileNames, svg: readFileSync(file, "utf8").trim() }))
  }

  /** Every file under `SOURCES`, from `kit`. */
  private static sourceFiles(kit: string): string[] {
    return SOURCES.flatMap(({ folder, extensions }) =>
      readdirSync(path.join(kit, folder), { recursive: true, encoding: "utf8" })
        .filter((file) => extensions.test(file))
        .map((file) => path.join(kit, folder, file))
    )
  }

  /** The pack in `folder`:  what finds a normalized name's SVG file there, or `undefined`. */
  private static async packAt(folder: string): Promise<(name: string) => string | undefined> {
    const { default: index } = (await import(pathToFileURL(path.join(folder, "pack.js")).href)) as {
      default: IconPackIndex
    }
    const keys = IconName.claim(Object.entries(index.icons).map(([key, entry]) => [key, entry.alias]))
    return (name) => {
      const key = keys.get(name)
      return key === undefined ? undefined : path.join(folder, `${key}.svg`)
    }
  }
}

/** One icon file the editor's code names:  its SVG text, and every name it's called by. */
export type AppIcon = {
  /** the names, normalized (`info circle`) */
  names: string[]
  /** the file's SVG text */
  svg: string
}

/**
 * Where the editor's code names its icons, from the kit's root:  each folder, and the files read in it.
 * - Spell UI's components too:  their own icons (a dropdown's chevron), and each one's in its vocabulary,
 *   which the add bar shows.
 */
const SOURCES = [
  { folder: "app/src/app", extensions: /\.(tsx?|json)$/ },
  { folder: "app/spaces/@spell/editor", extensions: /\.spell$/ },
  { folder: "ui/src/components", extensions: /\.tsx?$/ },
  { folder: "ui/src/elements", extensions: /\.tsx?$/ }
]

/** An icon's name, as written:  lowercase words, digits and dashes. */
const NAME = String.raw`([a-z0-9][a-z0-9 -]*)`

/** What names one icon, its name the first group:  `icon="x"`, `icon: "x"`, `"icon": "x"`, `icon "x"` and the rest. */
const NAMED_ICON = [
  new RegExp(String.raw`\bicon["']?\s*(?:[:=]\s*\{?\s*|\s+)["']${NAME}["']`, "g"),
  new RegExp(String.raw`<ui-icon\b[^>]*\bname=["']${NAME}["']`, "g"),
  new RegExp(String.raw`\b[A-Z_]*_ICON\b(?:\s*:[^=\n]*)?\s*=\s*["']${NAME}["']`, "g")
]

/** A table of icons, `GROUP_ICONS = { ... }`:  its body the first group. */
const ICON_TABLE = /\b[A-Z_]*_ICONS\b[^=\n]*=\s*\{([^}]*)\}/g

/** A quoted word in a table's body. */
const QUOTED = new RegExp(String.raw`["']${NAME}["']`, "g")

/** The packs a name is looked up in on the editor's page, in that order:  Fomantic's names, then Font Awesome's. */
const PAGE_PACKS = ["fomantic", "fa7-free"]

/** Spell UI's icon packs' folder. */
const ICON_PACKS = path.join(
  path.dirname(createRequire(import.meta.url).resolve("spell/package.json")),
  "ui/src/icons/icon-packs"
)
