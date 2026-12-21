import type { E } from "spell/ui/core"

/**
 * `<ui-table>` in Spanish:  `<es-tabla>`, with the names and texts only it uses (from `UITable.en.ts`).
 * - The names it shares with other tags (`size`, `color`, `ui-changed` ...) are translated once, for every tag:
 *   in `components.es.ts`, with the values every tag shares.
 * - Names stay ASCII (no accents):  tags and attributes are typed, and a tag can't hold every letter safely.
 */
export const tableEs = {
  lang: "es",
  tag: "ui-table",
  name: "tabla",
  aka: ["tabla", "tabla de datos", "cuadrícula de datos", "hoja de cálculo"],
  attributes: {
    definition: "definicion",
    selectable: "seleccionable",
    "single-line": "una-linea",
    "header-font": "letra-encabezado",
    sortable: "ordenable",
    "stack-by": "apilar-por",
    overflowing: "desbordante",
    stuck: "fijado",
    "sort-column": "columna-orden",
    "sort-direction": "direccion-orden",
    "client-sort": "orden-cliente",
    "resizable-columns": "columnas-redimensionables",
    "column-defs": "definiciones-columnas"
  },
  values: { appearance: { striped: "rayado", structured: "estructurado" } },
  events: {
    "ui-sorting": "ordenando",
    "ui-searching": "buscando",
    "ui-editing": "editando",
    "ui-column-resized": "columna-redimensionada"
  },
  texts: {
    label: "Tabla",
    search: "Buscar",
    "search-on-page": "Buscado en esta página, entre las filas leídas",
    "delete-row": "Borrar fila",
    "new-row": "Fila nueva:  escribe para añadirla"
  }
} as const satisfies E.TagDictionary
