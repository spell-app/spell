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
    draw: "dibuja",
    data: "datos",
    spec: "especificacion",
    scheme: "esquema",
    render: "dibujado",
    table: "tabla"
  },
  values: { scheme: { auto: "automático" }, render: { page: "página", server: "servidor" } },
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
    chartData: "Los datos",
    chartKindBar: "un gráfico de barras",
    chartKindStackedBar: "un gráfico de barras apiladas",
    chartKindLine: "un gráfico de líneas",
    chartKindDot: "un gráfico de puntos",
    chartKindArea: "un gráfico de área",
    chartKindHistogram: "un histograma",
    chartKindHeatmap: "un mapa de calor",
    chartLayerBars: "barras",
    chartLayerLine: "una línea",
    chartLayerDots: "puntos",
    chartLayerArea: "un área",
    chartLayerCells: "celdas sombreadas",
    chartSaysEach: "{kind} de {value} por cada {category}",
    chartSaysOf: "{kind} de {value}",
    chartSaysColour: "{said}, un color por cada {column}",
    chartSaysPanels: "{said}, un gráfico por cada {column}",
    chartSaysRight: "{said}, en el eje derecho",
    chartSaysAnd: "{said}, y {next}",
    chartTotalOf: "el total de {column}",
    chartAverageOf: "la media de {column}",
    chartBiggestOf: "el mayor de {column}",
    chartSmallestOf: "el menor de {column}",
    chartNumberOf: "el número de filas",
    chartRunningTotalOf: "el total acumulado de {column}",
    chartRunningAverageOf: "la media acumulada de {column}",
    chartStepAverageOf: "la media de {count} {step} de {column}",
    chartEachDay: "día",
    chartEachWeek: "semana",
    chartEachMonth: "mes",
    chartEachQuarter: "trimestre",
    chartEachYear: "año",
    chartStepDay: "días",
    chartStepWeek: "semanas",
    chartStepMonth: "meses",
    chartStepQuarter: "trimestres",
    chartStepYear: "años",
    chartStepPoint: "puntos"
  }
} as const satisfies E.TagDictionary
