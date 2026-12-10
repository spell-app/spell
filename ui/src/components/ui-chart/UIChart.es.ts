import type { E } from "spell/ui/core"

/**
 * `<ui-chart>` in Spanish:  `<es-grafico>`, with the names and texts only it uses (from `UIChart.en.ts`).
 * - "gráfico" moved here from the Mermaid element's other names, where it sat until this tag came.
 * - The names it shares with other tags (`source`, `label`, `ui-changed` ...) are translated once, for every tag:
 *   in `components.es.ts`, with the values every tag shares.
 * - Names stay ASCII (no accents):  tags and attributes are typed, and a tag can't hold every letter safely.
 */
export const chartEs = {
  lang: "es",
  tag: "ui-chart",
  name: "grafico",
  aka: ["gráfico", "gráfica", "diagrama de barras", "gráfico de líneas", "diagrama de dispersión", "visualización"],
  attributes: {
    engine: "motor",
    data: "datos",
    spec: "especificacion",
    scheme: "esquema",
    table: "tabla"
  },
  values: { scheme: { auto: "automático" } },
  events: { "ui-hovered": "senalado" },
  slots: { actions: "acciones" },
  parts: { chart: "grafico", drawing: "dibujo", controls: "controles", message: "mensaje", table: "tabla" },
  texts: {
    chartEmpty:
      "Aún no hay datos que mostrar.\nAñade algunos al archivo del gráfico, o dentro del gráfico, y aparecerán aquí.",
    chartCantDraw: "No se pudo dibujar este gráfico.",
    chartFixIt: "Cámbialo en la descripción del gráfico, el JSON que lleva dentro, y el gráfico vuelve.",
    chartUnknownEngine:
      'Encanto no puede dibujar este gráfico:  está hecho para dibujarse con {engine}, que Encanto no tiene.\nEn el HTML de tu página, busca la etiqueta del gráfico y borra la parte que dice engine="{engine}".\nLuego recarga la página, y Encanto dibujará el gráfico donde ahora está este mensaje.',
    chartLoadError: "No se pudieron cargar los datos de {source}.",
    chartLabel: "Gráfico",
    chartMenu: "Acciones del gráfico",
    chartShowData: "Mostrar los datos",
    chartHideData: "Ocultar los datos",
    chartDownloadCsv: "Descargar como CSV",
    chartData: "Los datos"
  }
} as const satisfies E.TagDictionary
