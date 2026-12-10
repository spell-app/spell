import type { E } from "spell/ui/core"

/**
 * `<ui-text>` in Spanish:  `<es-texto>`, with the names and texts only it uses (from `UIText.en.ts`).
 * - The names it shares with other tags (`size`, `color`, `ui-changed` ...) are translated once, for every tag:
 *   in `components.es.ts`, with the values every tag shares.
 * - Names stay ASCII (no accents):  tags and attributes are typed, and a tag can't hold every letter safely.
 */
export const textEs = {
  lang: "es",
  tag: "ui-text",
  name: "texto",
  snippet: "<es-texto>Unas palabras</es-texto>",
  aka: ["texto", "texto en línea", "texto de color", "etiqueta de texto", "párrafo"],
  attributes: {
    paragraph: "parrafo",
    bold: "negrita",
    heavy: "extranegrita",
    italic: "cursiva",
    underline: "subrayado",
    strikethrough: "tachado",
    highlight: "resaltado",
    subscript: "subindice",
    superscript: "superindice",
    "all-caps": "mayusculas",
    "title-caps": "iniciales",
    headline: "titular",
    subhead: "subtitulo",
    serif: "serifa",
    "sans-serif": "sin-serifa",
    typewriter: "maquina",
    code: "codigo",
    wrap: "ajustar",
    ellipsis: "elipsis"
  },
  values: {
    wrap: { words: "palabras", anywhere: "donde-sea", none: "ninguno" }
  }
} as const satisfies E.TagDictionary
