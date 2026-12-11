import type { E } from "spell/ui/core"

/**
 * `<ui-chip-grid>` in Spanish:  `<es-cuadricula-fichas>`, with the names only it uses (from `UIChipGrid.en.ts`).
 * - The names it shares with other tags are translated once, for every tag:  in `components.es.ts`.
 * - Names stay ASCII (no accents):  tags and attributes are typed, and a tag can't hold every letter safely.
 * - The column variables (`--ui-chip-grid-col-1` ...) and `chip-group` stay English, as every CSS name does.
 */
export const chipGridEs = {
  lang: "es",
  tag: "ui-chip-grid",
  name: "cuadricula-fichas",
  snippet:
    '<es-cuadricula-fichas partes="text detail">\n  <es-etiqueta detalle="0.8.16">spell</es-etiqueta><br>\n  <es-etiqueta detalle="2.0.0">solid-js</es-etiqueta>\n</es-cuadricula-fichas>',
  aka: ["fichas alineadas", "etiquetas alineadas", "columnas de fichas", "cuadrícula de fichas"],
  attributes: { parts: "partes", texts: "textos", max: "maximos", narrow: "estrecho" }
} as const satisfies E.TagDictionary
