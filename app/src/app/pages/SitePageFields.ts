import { propertyEditorInSource } from "spell/app/app/solid/InspectorSource"

/****************
 * ### `SitePageFields`
 * The fields of the site editor's pane, read from the property editors file the editor's own Spell keeps,
 * `SitePage.editor.spell` (epic `system-page` P6, Q19):  each field's label, kind, values and (i) text, in order.
 * - The file is `<property-editor "site page">`, a `<ui-property>` per field, as Solitaire's `Card.editor.spell`;
 *   read as the Inspector reads a type's own editor (`propertyEditorInSource()`), never compiled.
 * - Each `name` is one of the fields the site editor writes into a site's file (`SITE_PAGE_FIELDS`):
 *   another is left out, with a warning, as there's nowhere to write it.
 * - `state`'s is drawn in the pane's header, the rest in its form (`markupOf()`).
 * - Plain text in, text out:  no DOM, so it's tested in node;  `<SitePartForm>` draws the markup.
 ****************/
export class SitePageFields {
  /**
   * The fields `source` lays out, in its order:  each one's name and its `<ui-property>` tag, as written.
   * - `values`:  the choices a field's `options` lists, by its name:  `{ state: ["old", "new", "mocked", "built"] }`;
   *   the `options` itself is taken off its tag, so the form offers what its schema says (`""`, none, first)
   * - `left out`:  the names it can't write, each warned of
   * - `undefined` when `source` has no `<property-editor>` for the pane, or none of its fields can be written:
   *   the pane then draws its form as it did before the file, and says why once in the console.
   * - `editorName`:  the editor's name in `source`'s language, `site page` or `página del sitio`.
   */
  static of(source: string | undefined, editorName: string = SITE_PAGE_EDITOR): SitePageLayout | undefined {
    if (!source) return undefined
    const markup = propertyEditorInSource([editorName], [source])
    if (!markup) return undefined
    const tags = [...markup.matchAll(PROPERTY_TAG)].map((match) => match[0])
    const leftOut: string[] = []
    const fields = tags.flatMap((tag) => {
      const name = attributeOf(tag, "name")
      if (!name || !(SITE_PAGE_FIELDS as readonly string[]).includes(name)) {
        leftOut.push(name ?? "")
        return []
      }
      return [{ name: name as SitePageFieldName, tag }]
    })
    if (!fields.length) return undefined
    const values: Partial<Record<SitePageFieldName, string[]>> = {}
    const written = fields.map(({ name, tag }) => {
      const options = attributeOf(tag, "options")
      if (options === undefined) return { name, tag }
      values[name] = options
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean)
      return { name, tag: tag.replace(OPTIONS_ATTRIBUTE, "") }
    })
    return { fields: written, values, leftOut }
  }

  /**
   * The markup for the fields of `layout` that `names` keeps, in the file's order:  their tags, a line each.
   * - `""` when it keeps none.
   */
  static markupOf(layout: SitePageLayout, names: readonly SitePageFieldName[]): string {
    return layout.fields
      .filter(({ name }) => names.includes(name))
      .map(({ tag }) => tag)
      .join("\n")
  }

  /**
   * The pane's form for a part of `kind`, from `layout`, the file's fields (`of()`):
   * - `names`:  the fields it has:  a page's every one the file lays out, anything else only its name
   * - `markup`:  the file's tags for them but State, which the header draws (`stateMarkup`, its label beside it)
   * - `layout` `undefined`, the file missing or broken:  the form as it was before the file, a page's six fields with
   *   no markup of the file's, and `byLabel`:  each field called by its label in the form's schema and value
   */
  static formFor(layout: SitePageLayout | undefined, kind: string): SitePageForm {
    const isPage = kind === "page"
    const names: SitePageFieldName[] = !isPage
      ? ["name"]
      : (layout?.fields.map(({ name }) => name) ?? [...SITE_PAGE_FIELDS])
    if (!layout) return { names, byLabel: true, markup: "", stateMarkup: "" }
    return {
      names,
      byLabel: false,
      markup: SitePageFields.markupOf(
        layout,
        names.filter((name) => name !== "state")
      ),
      stateMarkup: isPage
        ? SitePageFields.markupOf(layout, ["state"]).replace(/^<ui-property\b/, "<ui-property inline")
        : ""
    }
  }

  /** How many columns the pane's form takes at `width`, its content's (Q21):  one, two from `TWO_COLUMNS_FROM` on. */
  static columnsFor(width: number): 1 | 2 {
    return width >= TWO_COLUMNS_FROM ? 2 : 1
  }

  /** The editor's name in the file, in `language`:  `site page`, `página del sitio`. */
  static editorNameFor(language: string): string {
    return language === "es" ? "página del sitio" : SITE_PAGE_EDITOR
  }
}

/** The fields the site editor writes into a site's file:  a field in the file names one of these. */
export const SITE_PAGE_FIELDS = ["name", "title", "address", "state", "live", "parameters"] as const

/** One of the fields the site editor writes. */
export type SitePageFieldName = (typeof SITE_PAGE_FIELDS)[number]

/** The pane's fields, as the file lays them out (`SitePageFields.of()`). */
export type SitePageLayout = {
  /** Each field, in the file's order. */
  fields: SitePageField[]
  /** The choices a field's `options` lists, by its name. */
  values: Partial<Record<SitePageFieldName, string[]>>
  /** Names the file has that the editor can't write:  left out. */
  leftOut: string[]
}

/** The pane's form for a part (`SitePageFields.formFor()`). */
export type SitePageForm = {
  /** Its fields, in order. */
  names: SitePageFieldName[]
  /** Its fields called by their labels, as before the file:  the file is missing or broken. */
  byLabel: boolean
  /** The file's tags for its fields but State;  `""` with no file. */
  markup: string
  /** State's tag, for the header, its label beside its select;  `""` with no file, or for anything but a page. */
  stateMarkup: string
}

/** One field of the pane:  its name, and its `<ui-property>` tag as written. */
export type SitePageField = { name: SitePageFieldName; tag: string }

/**
 * How wide the pane's content must be before its form goes to two columns (Q21):  one at its usual 320px, two once
 * it's dragged about half as wide again.
 */
export const TWO_COLUMNS_FROM = 440

/** The pane's editor's name in the English file. */
const SITE_PAGE_EDITOR = "site page"

/** One `<ui-property ...>` tag, self-closing or with its end tag, over several lines or one. */
const PROPERTY_TAG = /<ui-property\b[^>]*?(?:\/>|>[^]*?<\/ui-property>)/g

/** A tag's `options="..."`, with the space before it. */
const OPTIONS_ATTRIBUTE = /\s+options\s*=\s*"[^"]*"/

/** Attribute `name` of `tag`, as written;  `undefined` when it has none. */
function attributeOf(tag: string, name: string): string | undefined {
  return new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`).exec(tag)?.[1]
}
