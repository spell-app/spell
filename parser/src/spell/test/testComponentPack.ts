import { withoutAccents } from "spell/util"
import { SP } from "spell/parser/spell"

/**
 * A few of Spell UI's components, as a drawing names them bare (`<text>`, `<botón>`), for spell-parser's own tests:
 * spell-parser never imports Spell UI, so spell-app registers the real pack (`SP.ComponentPacks`, epic
 * `elemental-spell` P7).
 * - English:  the tag without its `ui-`;  Spanish:  Spell UI's Spanish names, `es-` before them.
 * - SIDE EFFECT:  registers it as `"spell-ui"`, replacing any registered before.
 */
export function registerTestComponentPack(): void {
  SP.ComponentPacks.register({
    name: "spell-ui",
    tagFor: (word, language) => TEST_TAGS[language]?.[withoutAccents(word)],
    canonicalTagFor: (tag, language) => CANONICAL[TEST_TAGS[language]?.[withoutAccents(tag)] ?? tag],
    readDefault: readTestDefault,
    attributeNameFor: (tag, attribute, language) => {
      const canonical = CANONICAL[tag] ?? tag
      if (["ui-modal", "ui-popup"].includes(canonical)) return MODAL_NAMES[language]?.[attribute]
      return ["ui-stack", "ui-space"].includes(canonical) ? SPACE_NAMES[language]?.[attribute] : undefined
    }
  })
}

/**
 * A sample of an app's widget defaults, in the test pack's own names (`SP.ComponentPack.readDefault()`).
 * - `<ui-button>` / `<es-boton>`'s `appearance` (`apariencia`:  `pill`, `píldora`) and `fluid`
 * - and its `label`, which is content
 */
function readTestDefault(sample: SP.DefaultSample, language: string): SP.DefaultReading {
  const bare = withoutAccents(sample.tag.replace(/^(ui|es)-/, ""))
  const tag = TEST_TAGS.en![bare] ?? CANONICAL[TEST_TAGS[language]?.[bare] ?? sample.tag]
  if (tag !== "ui-button") return { problem: "unknown-tag" }
  const written = language === "es" ? "es-boton" : "ui-button"
  const names = BUTTON_NAMES[language] ?? BUTTON_NAMES.en!
  const attribute = names[sample.attribute] ?? sample.attribute
  if (attribute === "label") return { problem: "content", tag: written }
  if (attribute === "fluid") {
    if (sample.value === true) return { tag, attribute, value: true }
    return { problem: "bad-value", tag: written, values: [], takes: "boolean" }
  }
  if (attribute !== "appearance") {
    return { problem: "unknown-attribute", tag: written, attributes: Object.keys(names) }
  }
  const values = APPEARANCES[language] ?? APPEARANCES.en!
  const value = values[withoutAccents(`${sample.value}`)]
  return value ? { tag, attribute, value } : { problem: "bad-value", tag: written, values: Object.keys(values) }
}

/** The test pack's Spanish tags, by their canonical one. */
const CANONICAL: Record<string, string> = {
  "es-boton": "ui-button",
  "es-barra-herramientas": "ui-toolbar",
  "es-modal": "ui-modal",
  "es-menu": "ui-menu",
  "es-emergente": "ui-popup",
  "es-contenido": "ui-content",
  "es-acciones": "ui-actions",
  "es-tabla": "ui-table",
  "es-fila": "ui-row",
  "es-celda": "ui-cell",
  "es-pila": "ui-stack",
  "es-espacio": "ui-space"
}

/** `<ui-stack>`'s and `<ui-space>`'s space attributes in the test pack, by language:  its own name => as written. */
const SPACE_NAMES: Record<string, Record<string, string>> = {
  en: { spacing: "spacing", width: "width", height: "height" },
  es: { spacing: "separacion", width: "ancho", height: "alto" }
}

/** `<ui-modal>`'s and `<ui-popup>`'s attributes in the test pack, by language:  its own name => as written (epic `language` P61). */
const MODAL_NAMES: Record<string, Record<string, string>> = {
  en: { heading: "heading", transparent: "transparent" },
  es: { heading: "encabezado", transparent: "transparente" }
}

/** `<ui-button>`'s attributes in the test pack, by language:  as written => its own name. */
const BUTTON_NAMES: Record<string, Record<string, string>> = {
  en: { appearance: "appearance", fluid: "fluid", label: "label" },
  es: { apariencia: "appearance", fluido: "fluid", etiqueta: "label", appearance: "appearance" }
}

/** `<ui-button appearance>`'s values in the test pack, by language:  as written, without accents => its own. */
const APPEARANCES: Record<string, Record<string, string>> = {
  en: { basic: "basic", pill: "pill" },
  es: { basico: "basic", pildora: "pill" }
}

/** The test pack's tags, by language, then bare name. */
const TEST_TAGS: Record<string, Record<string, string>> = {
  en: {
    text: "ui-text",
    image: "ui-image",
    header: "ui-header",
    toolbar: "ui-toolbar",
    button: "ui-button",
    segment: "ui-segment",
    section: "ui-section",
    cards: "ui-cards",
    list: "ui-list",
    table: "ui-table",
    row: "ui-row",
    cell: "ui-cell",
    modal: "ui-modal",
    menu: "ui-menu",
    popup: "ui-popup",
    divider: "ui-divider",
    content: "ui-content",
    actions: "ui-actions",
    stack: "ui-stack",
    space: "ui-space"
  },
  es: {
    texto: "es-texto",
    imagen: "es-imagen",
    encabezado: "es-encabezado",
    boton: "es-boton",
    "barra-herramientas": "es-barra-herramientas",
    tarjetas: "es-tarjetas",
    seccion: "es-seccion",
    tabla: "es-tabla",
    fila: "es-fila",
    celda: "es-celda",
    modal: "es-modal",
    menu: "es-menu",
    emergente: "es-emergente",
    divisor: "es-divisor",
    contenido: "es-contenido",
    acciones: "es-acciones",
    pila: "es-pila",
    espacio: "es-espacio"
  }
}
