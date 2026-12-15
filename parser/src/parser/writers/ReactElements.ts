/****************
 * ### `ReactElements`
 * Spell UI's elements, as the React export needs them:  what the writer (`ReactWriter`) checks a page's tags against,
 * and what each element's generated wrapper is written from (`ReactWrappers`).
 * - Each element's tag, its family, its attributes (each with its type), its properties (rich data), its events
 *   (each with its `detail`), its slots, and the content parts it holds as child elements.
 * - Read from a list of elements in the custom-elements manifest's format (`custom-elements.json`),
 *   HANDED IN as data:  the parser never imports Spell UI, nor reads a disk.
 *   - The export command reads the app's pinned Spell UI's list, from its `package.json`'s `"customElements"`;
 *     until that version ships one, Spell's own (`ui/docs/__data/custom-elements.json`), with a warning.
 *   - The editor's React tab hands in Spell's own, from the page server.
 *   - The content parts are Spell UI's own field beyond the standard (`contentParts`):
 *     a list without it gives no element any part props.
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
      const family = FAMILY_PATH.exec(module.path ?? "")?.[1]
      for (const declaration of module.declarations ?? []) {
        if (!declaration.tagName) continue
        const aliases = new Map<string, string>()
        for (const attribute of declaration.attributes ?? [])
          for (const alias of aliasesIn(attribute.description)) aliases.set(alias, attribute.name)
        elements.push({
          tag: declaration.tagName,
          family: family ?? declaration.tagName,
          attributes: new Set((declaration.attributes ?? []).map((attribute) => attribute.name)),
          attributeSpecs: (declaration.attributes ?? []).map((attribute) => ({
            name: attribute.name,
            type: attribute.type?.text ?? "string",
            property: attribute.fieldName ?? camel(attribute.name),
            ...(attribute.default !== undefined && { default: attribute.default })
          })),
          aliases,
          properties: (declaration.members ?? [])
            .filter((member) => member.kind === "field" && member.name)
            .map((member) => ({ name: member.name!, type: member.type?.text ?? "unknown" })),
          events: (declaration.events ?? []).map((event) => event.name),
          eventTypes: new Map(
            (declaration.events ?? []).map((event) => [event.name, event.type?.text ?? "CustomEvent"])
          ),
          slots: (declaration.slots ?? []).map((slot) => slot.name),
          contentParts: declaration.contentParts ?? []
        })
      }
    }
    return new ReactElements(source, elements)
  }

  /** The element Spell's tag `tag` draws:  `comment` and `ui-comment` are both `<ui-comment>`;  `undefined` for none. */
  element(tag: string): ReactElement | undefined {
    return this.byTag.get(tag.startsWith("ui-") ? tag : `ui-${tag}`)
  }

  /**
   * The content parts of `element` its wrapper takes as props (`<ui-author>` => `author`), each drawn as its own
   * element inside it:  those of Spell UI's generic parts (the `ui-parts` family), never another family's element
   * (a comment's thread of replies, `<ui-comments>`, stays a child).
   */
  partsOf(element: ReactElement): string[] {
    return element.contentParts.filter((tag) => this.element(tag)?.family === PARTS_FAMILY)
  }
}

/** Whose element list it is:  see `ReactElements.source`. */
export type ReactElementsSource = "app" | "spell"

/** One of Spell UI's elements. */
export type ReactElement = {
  /** Its tag:  `ui-comment`. */
  tag: string
  /** Its family, the published entry that defines it:  `ui-comment` (`spell-ui/ui-comment`);  `ui-parts` for `ui-author`. */
  family: string
  /** Its attributes' names:  `collapsed`, `disabled`. */
  attributes: ReadonlySet<string>
  /** Its attributes, each with its TypeScript type, `boolean` for a switch, and its default when it has one. */
  attributeSpecs: readonly ReactAttribute[]
  /** Its attributes' other names, each its attribute's:  `active` => `selected` (`Alias:  \`active\`` in its description). */
  aliases: ReadonlyMap<string, string>
  /** Its properties no attribute stands for (rich data, `options`), each with its TypeScript type. */
  properties: readonly { name: string; type: string }[]
  /** Its events' names:  `ui-changed`. */
  events: string[]
  /** Each event's type, by its name:  `CustomEvent<{ value: string }>`. */
  eventTypes: ReadonlyMap<string, string>
  /** Its slots' names, `""` for its default one. */
  slots: string[]
  /** The content parts it holds as child elements, by tag:  `ui-content`, `ui-author`. */
  contentParts: readonly string[]
}

/** One attribute of an element:  see `ReactElement.attributeSpecs`. */
export type ReactAttribute = {
  /** Its name:  `column-titles`. */
  name: string
  /** Its TypeScript type, as the manifest says it:  `boolean`, `string`, `"one" | "many"`. */
  type: string
  /** The element's property for it:  `columnTitles`. */
  property: string
  /** Its value when absent, as JSON text:  `"true"`. */
  default?: string
}

/** The family of Spell UI's generic content parts (`<ui-content>`, `<ui-author>` ...):  see `partsOf()`. */
const PARTS_FAMILY = "ui-parts"

/** A family's barrel in the manifest, its folder the family:  `src/components/ui-comment/index.ts`. */
const FAMILY_PATH = /(?:^|\/)([\w-]+)\/index\.ts$/

/** The parts of a manifest's module read here. */
type ManifestModule = {
  path?: string
  declarations?: Array<{
    tagName?: string
    attributes?: Array<{
      name: string
      description?: string
      type?: { text?: string }
      default?: string
      fieldName?: string
    }>
    members?: Array<{ kind?: string; name?: string; type?: { text?: string } }>
    events?: Array<{ name: string; type?: { text?: string } }>
    slots?: Array<{ name: string }>
    contentParts?: string[]
  }>
}

/** The other names an attribute's description gives it:  `Alias:  \`active\`.` => `active`;  `Aliases:  \`a\`, \`b\``. */
function aliasesIn(description: string | undefined): string[] {
  const said = description && /\bAlias(?:es)?:\s+((?:`[\w-]+`[,\s]*(?:and|or)?\s*)+)/.exec(description)
  return said ? [...said[1]!.matchAll(/`([\w-]+)`/g)].map((it) => it[1]!) : []
}

/** `name`, an attribute's, as its property:  `column-titles` => `columnTitles`. */
export function camel(name: string): string {
  return name.replace(/-(\w)/g, (_whole, letter: string) => letter.toUpperCase())
}
