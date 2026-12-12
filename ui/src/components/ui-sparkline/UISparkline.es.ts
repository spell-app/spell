import type { E } from "spell/ui/core"

/**
 * `<ui-sparkline>` in Spanish:  `<es-minigrafico>`, with the names and texts only it uses (from `UISparkline.en.ts`).
 * - "Minigráfico" is the word spreadsheets use in Spanish for a sparkline;  it follows `<es-grafico>`.
 * - The names it shares with other tags (`label`, `width`, `ui-hovered` ...) are translated once, for every tag:
 *   in `components.es.ts`, with the values every tag shares.
 * - Names stay ASCII (no accents):  tags and attributes are typed, and a tag can't hold every letter safely.
 */
export const sparklineEs = {
  lang: "es",
  tag: "ui-sparkline",
  name: "minigrafico",
  snippet: '<es-minigrafico valores="12 18 15 22 30 26 41" etiqueta="Visitas semanales"></es-minigrafico>',
  aka: ["minigráfico", "gráfico de línea pequeño", "línea de tendencia", "gráfico en línea"],
  attributes: {
    values: "valores",
    key: "clave",
    marks: "marcas",
    "normal-range": "rango-normal",
    range: "rango"
  },
  values: { kind: { line: "línea", bars: "barras", "win-loss": "gana-pierde" } },
  parts: { sparkline: "minigrafico", drawing: "dibujo", value: "valor" },
  texts: {
    sparklineName: "Gráfico de línea pequeño",
    sparklineSays: "{label}:  {count} valores, primero {first}, último {last}.  Mayor {highest}, menor {lowest}.",
    sparklineSaysResults: "{label}:  {count} resultados, {wins} por encima de cero y {losses} por debajo.",
    sparklineMissing: "Faltan {missing}.",
    sparklineEmpty: "{label}:  aún no hay valores.",
    sparklinePoint: "{place} de {count}:  {value}",
    sparklineGap: "{place} de {count}:  falta"
  }
} as const satisfies E.TagDictionary
