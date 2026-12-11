import type { E } from "spell/ui/core"

/**
 * `<ui-json-buttons>` in Spanish:  `<es-botones-json para="...">`, with the names only it uses
 * (from `UIJsonButtons.en.ts`).
 * - Its buttons' texts are the viewer's (`UIJson.es.ts`).
 * - The names it shares with other tags are translated once, for every tag:  in `components.es.ts`.
 * - Names stay ASCII (no accents):  tags and attributes are typed, and a tag can't hold every letter safely.
 */
export const jsonButtonsEs = {
  lang: "es",
  tag: "ui-json-buttons",
  name: "botones-json",
  aka: ["botones json", "barra de json", "botón copiar json"],
  attributes: { for: "para" },
  parts: { buttons: "botones", button: "boton" }
} as const satisfies E.TagDictionary
