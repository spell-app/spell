/****************
 * ### `ReactElements`
 * Spell UI's elements, as the React writer (`ReactWriter`) checks a page's tags against them:
 * each element's tag, its attributes, its events and its slots.
 * - Read from a list of elements in the custom-elements manifest's format (`custom-elements.json`),
 *   HANDED IN as data:  the parser never imports Spell UI, nor reads a disk.
 *   - The export command reads the app's pinned Spell UI's list, from its `package.json`'s `"customElements"`;
 *     until that version ships one, Spell's own (`ui/docs/__data/custom-elements.json`), with a warning.
 *   - The editor's React tab hands in Spell's own, from the page server.
 * - A LEAF:  imports nothing.
 ****************/
export class ReactElements {
  /** Each element, by its tag:  `ui-comment`. */
  private readonly byTag = new Map<string, ReactElement>()

  constructor(
    /** Whose list it is:  the app's pinned Spell UI's, or Spell's own (which may differ from the app's version). */
    readonly source: ReactElementsSource,
    elements: ReactElement[]
  ) {
    for (const element of elements) this.byTag.set(element.tag, element)
  }

  /**
   * The elements a custom-elements manifest declares (its `modules[].declarations[]` with a `tagName`).
   * - throws a `TypeError` when `manifest` isn't one
   */
  static fromManifest(manifest: unknown, source: ReactElementsSource): ReactElements {
    const modules = (manifest as { modules?: unknown } | undefined)?.modules
    if (!Array.isArray(modules)) {
      throw new TypeError("ReactElements.fromManifest():  not a custom-elements manifest;  it has no `modules` list")
    }
    const elements: ReactElement[] = []
    for (const module of modules as ManifestModule[]) {
      for (const declaration of module.declarations ?? []) {
        if (!declaration.tagName) continue
        const aliases = new Map<string, string>()
        for (const attribute of declaration.attributes ?? [])
          for (const alias of aliasesIn(attribute.description)) aliases.set(alias, attribute.name)
        elements.push({
          tag: declaration.tagName,
          attributes: new Set((declaration.attributes ?? []).map((attribute) => attribute.name)),
          aliases,
          events: (declaration.events ?? []).map((event) => event.name),
          slots: (declaration.slots ?? []).map((slot) => slot.name)
        })
      }
    }
    return new ReactElements(source, elements)
  }

  /** The element Spell's tag `tag` draws:  `comment` and `ui-comment` are both `<ui-comment>`;  `undefined` for none. */
  element(tag: string): ReactElement | undefined {
    return this.byTag.get(tag.startsWith("ui-") ? tag : `ui-${tag}`)
  }
}

/** Whose element list it is:  see `ReactElements.source`. */
export type ReactElementsSource = "app" | "spell"

/** One of Spell UI's elements. */
export type ReactElement = {
  /** Its tag:  `ui-comment`. */
  tag: string
  /** Its attributes' names:  `collapsed`, `disabled`. */
  attributes: ReadonlySet<string>
  /** Its attributes' other names, each its attribute's:  `active` => `selected` (`Alias:  \`active\`` in its description). */
  aliases: ReadonlyMap<string, string>
  /** Its events' names:  `ui-changed`. */
  events: string[]
  /** Its slots' names, `""` for its default one. */
  slots: string[]
}

/** The parts of a manifest's module read here. */
type ManifestModule = {
  declarations?: Array<{
    tagName?: string
    attributes?: Array<{ name: string; description?: string }>
    events?: Array<{ name: string }>
    slots?: Array<{ name: string }>
  }>
}

/** The other names an attribute's description gives it:  `Alias:  \`active\`.` => `active`;  `Aliases:  \`a\`, \`b\``. */
function aliasesIn(description: string | undefined): string[] {
  const said = description && /\bAlias(?:es)?:\s+((?:`[\w-]+`[,\s]*(?:and|or)?\s*)+)/.exec(description)
  return said ? [...said[1]!.matchAll(/`([\w-]+)`/g)].map((it) => it[1]!) : []
}
