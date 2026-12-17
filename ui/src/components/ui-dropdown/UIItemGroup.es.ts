import type { E } from "spell/ui/core"

/**
 * `<ui-item-group>` in Spanish:  `<es-grupo-elementos>`, with the names only it uses (from `UIItemGroup.en.ts`).
 * - Names stay ASCII (no accents):  tags and attributes are typed, and a tag can't hold every letter safely.
 */
export const itemGroupEs = {
  lang: "es",
  tag: "ui-item-group",
  name: "grupo-elementos",
  aka: ["grupo de elementos", "grupo de opciones", "columna de menú"]
} as const satisfies E.TagDictionary
