import { COLOR_SCHEME_CLASSES } from "spell/util/persist/persist.types"

import { ATTRIBUTES_ONLY } from "./jsShapes"
import { camel, type ReactElement, type ReactElements } from "./ReactElements"
import { relativeModule } from "./ReactExportFiles"
import type { OutputProfile } from "./OutputProfile"

/****************
 * ### `ReactWrappers`
 * The files a React export adds so Spell UI's elements work in the app:
 * a typed wrapper per element a page draws (`<UiComment>`), what they share, and the token bridge;
 * plus what the app's own setup needs, for the export to print (`setup()`).
 * - Written from Spell UI's element list (`ReactElements`), never by hand:  the same data as Spell UI's JSX types.
 * - Two forms, by the app's React (`ReactWrappersSettings.react`):
 *   - React 18 sets every prop as an attribute and never hears a custom event, so its wrappers do it themselves:
 *     - attributes as attributes:  `className` as `class`, a switch that's off left out (or `"false"` when it's on
 *       by default), as React 18 would write `false` as the text "false", which a switch reads as ON
 *     - properties (lists, objects) set on the element, before the browser paints (`useElementProperty()`)
 *     - each `ui-*` event an `onUiX` prop, heard through a ref (`useElementEvent()`)
 *     - the two hooks in one shared file beside them, `useElement.ts`
 *   - React 19 sets a prop as a property when the element has one, and hears `onui-changed` itself:
 *     its wrappers only turn `onUiChanged` into `onui-changed`, and draw the parts.
 *   - Both:  a prop per content part (`<ui-author>` => `author`), drawn as its own element inside;
 *     and the element's family imported first, by its published name (`import "spell-ui/ui-comment"`), so it's
 *     defined before React first draws it (Spell UI's frameworks guide, "React 19").
 * - The token bridge (`spellUiTheme.ts`, `spell-ui.css`), which every wrapper imports:
 *   - Spell UI's tokens from the app's own (`OutputProfile.spellUi.tokens`), unlayered, so they win
 *   - light and dark follow the app's own switch (a class on `<html>`, `darkClass`):
 *     Spell UI's scheme classes, `ColorScheme`'s (`ui-light` / `ui-dark`), and the same `color-scheme`,
 *     put on `<html>` to match.
 *     Never a second switch.
 * - PURE:  data in, text out.  Unformatted:  the export formats each file as the profile says.
 * - A LEAF beside the writer:  imports the element list's and profile's types, the writers' shared shapes, and
 *   the kit's scheme classes (`spell/util`).
 ****************/
export class ReactWrappers {
  constructor(
    /** Spell UI's elements, the app's pinned version's. */
    readonly elements: ReactElements,
    /** The app's profile:  where wrappers go (`wrappers`, its aliases), and `spellUi`. */
    readonly profile: OutputProfile,
    /** Which React the app is on:  18 or 19. */
    readonly react: ReactVersion
  ) {}

  /** The module of the wrapper of `tag`, as the app imports it:  `@/components/spell-ui/UiComment`. */
  moduleOf(tag: string): string {
    const mapped = this.profile.ui[tag.replace(/^ui-/, "")]
    if (mapped && "element" in mapped && mapped.wrapper) return mapped.wrapper
    return (this.profile.wrappers ?? DEFAULT_WRAPPERS).replace("{Wrapper}", ReactWrappers.nameOf(tag))
  }

  /**
   * Every file for the wrappers of `tags` (each `<ui-*>` tag a page draws), by its path under the app's source
   * folder:  each wrapper, `useElement.ts` (React 18) and the token bridge.
   * - And `<ui-root>`'s, for the app's shell (`setup()`), when there are any (and the list has it).
   * - A tag Spell UI's list doesn't have, or a wrapper module outside the app's aliases:  none, and a note in `notes`.
   */
  files(tags: Iterable<string>, notes: string[] = []): Map<string, string> {
    const files = new Map<string, string>()
    const shared = this.fileOf(this.sharedModule)
    const wrapped = [...new Set(tags)]
    // the root's too, for the app's shell (`setup()`)
    if (wrapped.length && this.elements.element(ROOT)) wrapped.push(ROOT)
    for (const tag of [...new Set(wrapped)].sort()) {
      const element = this.elements.element(tag)
      const path = this.fileOf(this.moduleOf(tag))
      if (!element) notes.push(`<${tag}> isn't in Spell UI's element list:  its wrapper isn't written`)
      else if (!path || !shared)
        notes.push(
          `<${tag}>'s wrapper isn't written:  its module, ${this.moduleOf(tag)}, isn't under an alias of the app's`
        )
      else files.set(path, this.wrapper(element, path))
    }
    if (!files.size || !shared) return files
    if (this.react === 18) files.set(this.sharedPath("useElement.ts"), this.useElement())
    files.set(this.sharedPath(`${THEME}.ts`), this.theme())
    files.set(this.sharedPath(BRIDGE_CSS), this.tokens())
    return files
  }

  /**
   * What the app's own setup needs once, for the export to print:  its Vite settings, `<ui-root appContext>` in its
   * shell, and its React 18 / 19 form.
   */
  setup(): string[] {
    const root = this.moduleOf(ROOT)
    return [
      `Spell UI's wrappers are written for React ${this.react}${this.react === 18 ? " (properties and events through a ref)" : " (React sets properties and hears events itself)"}.`,
      "Once, in the app's vite.config.ts:  one copy of Solid, and Spell UI in a chunk of its own:",
      '  resolve: { dedupe: ["solid-js", "@solidjs/web"] }',
      "  build: { rollupOptions: { output: { manualChunks(id) {",
      '    if (/node_modules\\/(spell-ui|solid-js|@solidjs)\\//.test(id)) return "spell-ui"',
      "  } } } }",
      "Once, in the app's shell:  what Spell UI's elements need of the app, as one value (React's context doesn't reach",
      "inside them), set on the root around them:",
      `  import { UiRoot } from "${root}"`,
      "  <UiRoot appContext={{ ... }}>...</UiRoot>"
    ]
  }

  ////////////////
  // ## A wrapper
  ////////////////

  /** The wrapper of `element`, at `path`:  see the class's docstring. */
  wrapper(element: ReactElement, path: string): string {
    const name = ReactWrappers.nameOf(element.tag)
    const own = this.ownProps(element)
    const parts = this.partsDrawn(element, own)
    const taken = [...own.map((prop) => prop.name), ...parts.names]
    const shared = (file: string) => relativeModule(path, this.sharedPath(file))
    const react18 = this.react === 18
    const reactNames = react18
      ? ["createElement", "forwardRef", "useImperativeHandle", "useRef", "type HTMLAttributes", "type ReactNode"]
      : ["createElement", "type HTMLAttributes", "type ReactNode", "type Ref"]
    const attributes = own.filter((prop) => prop.kind === "attribute")
    const properties = own.filter((prop) => prop.kind === "property")
    const hooks = [
      ...(attributes.some((prop) => prop.type === "boolean") ? ["switchText"] : []),
      ...(own.some((prop) => prop.kind === "event") ? ["useElementEvent"] : []),
      ...(own.some((prop) => prop.kind === "property") ? ["useElementProperty"] : [])
    ]
    const families = [element.family, ...parts.families].filter((family, at, all) => all.indexOf(family) === at)
    const lines = [
      `import { ${reactNames.join(", ")} } from "react"`,
      "",
      ...(react18 && hooks.length ? [`import { ${hooks.join(", ")} } from "${shared("useElement")}"`] : []),
      `import "${shared(THEME)}"`,
      "",
      `// Generated by Spell's React export from Spell UI's element list (its custom-elements.json):  <${element.tag}>,`,
      `// for React ${this.react}.  Exported again, it's written again:  change Spell UI, or wrap this wrapper.`,
      "// Its family first, by its published name, so the element is defined before React first draws it:",
      ...families.map((family) => `import "${PUBLISHED}/${family}"`),
      "",
      `/** \`<${element.tag}>\` as the page holds it, with its properties. */`,
      ...(properties.length
        ? [
            `export type ${name}Element = HTMLElement & {`,
            ...properties.map((prop) => `  ${prop.property}?: ${prop.type}`),
            "}"
          ]
        : [`export type ${name}Element = HTMLElement`]),
      "",
      `/** The props of \`<${name}>\`:  its attributes, properties, events and parts, and any HTML attribute. */`,
      `export type ${name}Props = Omit<HTMLAttributes<HTMLElement>, ${taken.map((it) => `"${it}"`).join(" | ") || "never"}> & {`,
      ...this.propTypes(own, parts.names),
      "  children?: ReactNode",
      ...(react18 ? [] : [`  ref?: Ref<${name}Element>`]),
      "}",
      ""
    ]
    // a prop named like a word JavaScript keeps (`for`, `in`) is a local of another name:  `for: forProp`
    const destructured = `{ ${[...taken.map((it) => (it === localOf(it) ? it : `${it}: ${localOf(it)}`)), "className", "children", "...rest"].join(", ")} }`
    const elementProps = [
      "...rest",
      ...(react18 ? ["ref"] : []),
      // React 18 writes `className` as a "classname" attribute on a custom element;  React 19 as `class`
      react18 ? "class: className" : "className",
      // by its attribute's name:  React 19 sets the property when the element has one by that name, else the attribute
      ...attributes.map((prop) => {
        const key = quotedKey(prop.attribute!)
        // a switch on unless told:  "false" when it's off, which Spell UI reads as off (React 19 would remove it)
        const local = localOf(prop.name)
        if (!react18 && prop.defaultOn) return `${key}: ${local} === false ? "false" : ${local}`
        if (!react18 || prop.type !== "boolean") return key === local ? key : `${key}: ${local}`
        return `${key}: switchText(${local}${prop.defaultOn ? ", true" : ""})`
      }),
      ...(react18
        ? []
        : own
            .filter((prop) => prop.kind !== "attribute")
            .map((prop) =>
              prop.kind === "event"
                ? `"on${prop.event}": ${prop.name}`
                : prop.property === localOf(prop.name)
                  ? prop.property
                  : `${quotedKey(prop.property)}: ${localOf(prop.name)}`
            ))
    ]
    const drawn = `createElement("${element.tag}", { ${elementProps.join(", ")} }, ${[...parts.drawn, "children"].join(", ")})`
    if (react18) {
      lines.push(
        `export const ${name} = forwardRef<${name}Element, ${name}Props>(function ${name}(`,
        `  ${destructured},`,
        "  forwarded",
        ") {",
        `  const ref = useRef<${name}Element>(null)`,
        "  useImperativeHandle(forwarded, () => ref.current!)",
        ...own
          .filter((prop) => prop.kind === "property")
          .map((prop) => `  useElementProperty(ref, "${prop.property}", ${localOf(prop.name)})`),
        ...own
          .filter((prop) => prop.kind === "event")
          .map((prop) => `  useElementEvent(ref, "${prop.event}", ${prop.name})`),
        `  return ${drawn}`,
        "})"
      )
    } else {
      lines.push(`export function ${name}(${destructured}: ${name}Props) {`, `  return ${drawn}`, "}")
    }
    return lines.join("\n") + "\n"
  }

  /** `element`'s attributes, properties and events, each as its wrapper's prop. */
  private ownProps(element: ReactElement): WrapperProp[] {
    const props: WrapperProp[] = []
    const names = new Set<string>()
    const add = (prop: WrapperProp) => {
      if (RESERVED_PROPS.has(prop.name) || names.has(prop.name)) return
      names.add(prop.name)
      props.push(prop)
    }
    for (const attribute of element.attributeSpecs) {
      if (ATTRIBUTES_ONLY.has(attribute.name)) continue
      add({
        kind: "attribute",
        name: camel(attribute.name),
        attribute: attribute.name,
        property: attribute.property,
        type: typeText(attribute.type),
        defaultOn:
          attribute.type === "boolean" && (attribute.default === "true" || NOT_OFF_WHEN_ABSENT.has(attribute.name))
      })
    }
    for (const property of element.properties)
      add({ kind: "property", name: property.name, property: property.name, type: typeText(property.type) })
    for (const event of element.events) {
      const words = event.replace(/^ui-/, "").replace(/(?:^|-)(\w)/g, (_whole, letter: string) => letter.toUpperCase())
      add({
        kind: "event",
        name: `onUi${words}`,
        property: event,
        event,
        type: `(event: ${typeText(element.eventTypes.get(event) ?? "CustomEvent")}) => void`
      })
    }
    return props
  }

  /** The type lines of `own` props and of `parts`, grouped and commented. */
  private propTypes(own: WrapperProp[], parts: string[]): string[] {
    const group = (title: string, kind: WrapperProp["kind"]) => {
      const props = own.filter((prop) => prop.kind === kind)
      return props.length ? [`  // ${title}`, ...props.map((prop) => `  ${prop.name}?: ${prop.type}`)] : []
    }
    return [
      ...group("attributes (text and switches)", "attribute"),
      ...group("properties (rich data):  set on the element", "property"),
      ...group("events", "event"),
      ...(parts.length
        ? ["  // parts:  each drawn as its own element inside", ...parts.map((it) => `  ${it}?: ReactNode`)]
        : [])
    ]
  }

  /**
   * `element`'s content parts as props (`ReactElements.partsOf()`), and how they're drawn:
   * - with a `<ui-content>` among them, the parts a content block holds go inside it (`author`, `description`),
   *   in the element's order;  `avatar` before it, `extra` after it
   * - else each in the element's order
   * - each only when given:  `author && createElement("ui-author", null, author)`
   * - a part named like one of the element's own props is left out (it's that prop)
   */
  private partsDrawn(
    element: ReactElement,
    own: WrapperProp[]
  ): { names: string[]; drawn: string[]; families: string[] } {
    const taken = new Set(own.map((prop) => prop.name))
    const tags = this.elements.partsOf(element).filter((tag) => !taken.has(camel(tag.replace(/^ui-/, ""))))
    const nameOf = (tag: string) => camel(tag.replace(/^ui-/, ""))
    const one = (tag: string) => `${localOf(nameOf(tag))} && createElement("${tag}", null, ${localOf(nameOf(tag))})`
    const families = tags.map((tag) => this.elements.element(tag)!.family)
    if (!tags.includes(CONTENT)) return { names: tags.map(nameOf), drawn: tags.map(one), families }
    const before = tags.filter((tag) => OUTSIDE_CONTENT.before.includes(tag))
    const after = tags.filter((tag) => OUTSIDE_CONTENT.after.includes(tag))
    const inside = tags.filter((tag) => tag !== CONTENT && !before.includes(tag) && !after.includes(tag))
    const insideNames = [...inside.map(nameOf), nameOf(CONTENT)].map(localOf)
    const content =
      `(${insideNames.join(" || ")}) && createElement("${CONTENT}", null, ` +
      `${[...inside.map(one), localOf(nameOf(CONTENT))].join(", ")})`
    return {
      names: [...before, CONTENT, ...inside, ...after].map(nameOf),
      drawn: [...before.map(one), content, ...after.map(one)],
      families
    }
  }

  ////////////////
  // ## What every wrapper shares
  ////////////////

  /** `useElement.ts`, React 18's hooks:  a property set, an event heard, a switch written. */
  useElement(): string {
    return `import { useLayoutEffect, useRef, type RefObject } from "react"

// Generated by Spell's React export:  what Spell UI's wrappers share in React 18, which writes every prop as an
// attribute and never hears a custom event.

/** Set rich data (a list, an object) on a custom element as a property:  React 18 would write it as text. */
export function useElementProperty<E extends HTMLElement>(ref: RefObject<E>, name: string, value: unknown) {
  useLayoutEffect(() => {
    if (ref.current && value !== undefined) (ref.current as unknown as Record<string, unknown>)[name] = value
  }, [ref, name, value])
}

/** Hear a custom element's event (\`ui-changed\`):  React 18 never does.  The latest handler runs, added once. */
export function useElementEvent<E extends HTMLElement, V extends Event>(
  ref: RefObject<E>,
  name: string,
  handler: ((event: V) => void) | undefined
) {
  const latest = useRef(handler)
  latest.current = handler
  const listening = handler !== undefined
  useLayoutEffect(() => {
    const element = ref.current
    if (!element || !listening) return
    const listener = (event: Event) => latest.current?.(event as V)
    element.addEventListener(name, listener)
    return () => element.removeEventListener(name, listener)
  }, [ref, name, listening])
}

/**
 * A switch as its attribute's text:  on \`""\`, off left out.
 * - \`onByDefault\`:  a switch that's on unless told, written \`"false"\` when off (Spell UI reads it as off).
 * - React 18 would write \`false\` as the text "false", which a switch reads as ON.
 */
export function switchText(value: boolean | undefined, onByDefault = false): string | undefined {
  if (value === undefined) return undefined
  return value ? "" : onByDefault ? "false" : undefined
}
`
  }

  /** `spellUiTheme.ts`:  the token bridge's sheet, and Spell UI's scheme following the app's switch. */
  theme(): string {
    const dark = (this.profile.spellUi || undefined)?.darkClass ?? DEFAULT_DARK_CLASS
    return `import "./${BRIDGE_CSS}"

// Generated by Spell's React export:  Spell UI's light and dark follow the app's own switch (the "${dark}" class on
// <html>), never a switch of their own.  Spell UI's scheme classes go on <html> to match (its ColorScheme's), with
// the same color-scheme.  Every wrapper imports this file, so it runs once, with the first page that draws one.

/** Put Spell UI's scheme on <html>, as the app's switch says. */
function followTheApp(root: HTMLElement) {
  const isDark = root.classList.contains("${dark}")
  root.classList.toggle("${COLOR_SCHEME_CLASSES.dark}", isDark)
  root.classList.toggle("${COLOR_SCHEME_CLASSES.light}", !isDark)
  root.style.colorScheme = isDark ? "dark" : "light"
}

if (typeof document !== "undefined") {
  const root = document.documentElement
  followTheApp(root)
  new MutationObserver(() => followTheApp(root)).observe(root, { attributes: true, attributeFilter: ["class"] })
}
`
  }

  /** `spell-ui.css`:  Spell UI's tokens from the app's (`OutputProfile.spellUi.tokens`). */
  tokens(): string {
    const tokens = Object.entries((this.profile.spellUi || undefined)?.tokens ?? {})
    return [
      "/* Generated by Spell's React export:  Spell UI's tokens from this app's (its profile's spellUi.tokens).",
      "   Unlayered on purpose:  plain CSS beats Spell UI's layered styles. */",
      ":root {",
      ...(tokens.length
        ? tokens.map(([token, value]) => `  ${token}: ${value};`)
        : ["  /* none named:  Spell UI's own colours */"]),
      "}",
      ""
    ].join("\n")
  }

  ////////////////
  // ## Where they go
  ////////////////

  /** The module of the shared files:  the default wrappers' folder. */
  private get sharedModule(): string {
    return (this.profile.wrappers ?? DEFAULT_WRAPPERS).replace("{Wrapper}", THEME)
  }

  /** A shared file's path, `file` in the shared folder:  `components/spell-ui/useElement.ts`. */
  private sharedPath(file: string): string {
    return this.fileOf(this.sharedModule)!.replace(/[^/]*$/, file)
  }

  /** The file of `module`, through the app's aliases:  `@/components/spell-ui/UiComment` => `components/spell-ui/UiComment.tsx`. */
  private fileOf(module: string): string | undefined {
    const alias = Object.keys(this.profile.app.aliases)
      .sort((a, b) => b.length - a.length)
      .find((prefix) => module.startsWith(prefix))
    if (alias === undefined) return undefined
    return `${this.profile.app.aliases[alias]}${module.slice(alias.length)}.tsx`
  }

  /** The wrapper of Spell UI element `tag`:  `ui-comment` => `UiComment`. */
  static nameOf(tag: string): string {
    return tag.replace(/(?:^|-)(\w)/g, (_whole, letter: string) => letter.toUpperCase())
  }
}

/** Which React an app is on:  see `ReactWrappers.react`. */
export type ReactVersion = 18 | 19

/** One prop of a wrapper:  one of its element's attributes, properties or events. */
type WrapperProp = {
  /** What it stands for. */
  kind: "attribute" | "property" | "event"
  /** The prop's name:  `columnTitles`, `options`, `onUiChanged`. */
  name: string
  /** An attribute's name:  `column-titles`. */
  attribute?: string
  /** The element's property for it:  `columnTitles`;  an event's name for an event. */
  property: string
  /** An event's name:  `ui-changed`. */
  event?: string
  /** Its TypeScript type. */
  type: string
  /** A switch that's on unless told, or whose absence isn't off (`NOT_OFF_WHEN_ABSENT`):  written `"false"` when off. */
  defaultOn?: boolean
}

/** The wrappers' module when the profile names none:  see `OutputProfile.wrappers`. */
const DEFAULT_WRAPPERS = "@/components/spell-ui/{Wrapper}"

/** The token bridge's module, beside the wrappers. */
const THEME = "spellUiTheme"

/** The token bridge's sheet, beside it. */
const BRIDGE_CSS = "spell-ui.css"

/** The class on `<html>` an app's dark mode puts there, when the profile names none (Tailwind's). */
const DEFAULT_DARK_CLASS = "dark"

/** Spell UI's published package, whose families the wrappers import:  `spell-ui/ui-comment`. */
const PUBLISHED = "spell-ui"

/** Spell UI's root, whose wrapper is always written, for the app's shell:  see `setup()`. */
const ROOT = "ui-root"

/** The content part other parts go inside:  see `partsDrawn()`. */
const CONTENT = "ui-content"

/** The parts drawn beside a content block, not in it:  see `partsDrawn()`. */
const OUTSIDE_CONTENT = { before: ["ui-avatar"], after: ["ui-extra"] }

/**
 * Switches whose absence isn't off, though their list gives them no default:  written `"false"` when off.
 * - `visible`:  left out, the family decides (a modal starts hidden);  `visible="false"` hides it.
 */
const NOT_OFF_WHEN_ABSENT = new Set(["visible"])

/** Props React keeps for itself, never an element's. */
const RESERVED_PROPS = new Set(["key", "ref", "children", "className", "class", "style"])

/** The DOM's and TypeScript's own type names, which a type text may name as they are (as `ElementManifests`'). */
const GLOBAL_TYPE =
  /^(?:Element|Event|CustomEvent|Node|DocumentFragment|File|Blob|FileSystem(?:Entry|Handle)|Error|Date|(?:HTML|SVG)\w*Element|\w+Event|Record|Readonly|Partial|Array)$/

/**
 * `text`, a type from Spell UI's element list, as the app can read it:
 * - a Spell UI type it names (`TreeItemData`) is `unknown`, as the app has no import of it
 * - an empty object, `{}` (an event with nothing in its `detail`), is `unknown` too:  lint calls `{}` any value
 */
function typeText(text: string): string {
  return text
    .replace(/\{\s*\}/g, "unknown")
    .replace(/"[^"]*"|\b[A-Z]\w*\b/g, (word) => (word.startsWith('"') || GLOBAL_TYPE.test(word) ? word : "unknown"))
}

/** Words JavaScript keeps for itself, which a prop may be named but a local can't:  `<ui-toc for>`. */
const KEPT_WORDS = new Set(
  (
    "break case catch class const continue debugger default delete do else enum export extends false finally for " +
    "function if import in instanceof new null return super switch this throw true try typeof var void while with " +
    "yield let static implements interface package private protected public await arguments eval"
  ).split(" ")
)

/** A prop's local in its wrapper:  its name, or `forProp` for a kept word (`KEPT_WORDS`). */
function localOf(name: string): string {
  return KEPT_WORDS.has(name) ? `${name}Prop` : name
}

/** `name` as an object key:  quoted when it isn't an identifier (`"column-titles"`). */
function quotedKey(name: string): string {
  return /^[A-Za-z_$][\w$]*$/.test(name) ? name : `"${name}"`
}
