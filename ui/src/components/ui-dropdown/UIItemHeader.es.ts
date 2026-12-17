import type { E } from "spell/ui/core"

/**
 * `<ui-item-header>` in Spanish:  `<es-encabezado-grupo>`, with the names only it uses (from `UIItemHeader.en.ts`).
 * - Names stay ASCII (no accents):  tags and attributes are typed, and a tag can't hold every letter safely.
 */
export const itemHeaderEs = {
  lang: "es",
  tag: "ui-item-header",
  name: "encabezado-grupo",
  aka: ["encabezado de grupo", "título de grupo"]
} as const satisfies E.TagDictionary
