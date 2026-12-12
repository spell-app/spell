/**
 * The `charts` rule module's Spanish:  the same classes as `charts.en.ts`, in the same order (epic `ui-chart` P2).
 * - Each word through the glossary, `languages/es/GLOSSARY.md`;  a Spanish reader checks them later.
 * - `para cada` groups, or `por`:  never `por cada`, which starts a loop.
 * - `apiladas` and `horizontales` come after the kind:  `un gráfico de barras apiladas de sus ventas`.
 */
import { Wording } from "spell/parser/spell/rules/expressions"
import { SpellParser } from "spell/parser/spell/SpellParser"
import { CHART_KINDS, CHART_MEASURE_ES, CHART_REDUCERS } from "./charts.shared"
import { DrawChart } from "./DrawChart"
import { DrawChartType } from "./DrawChartType"

/** The `charts` rule module, in Spanish. */
export const chartsEs = new SpellParser({ module: "charts" })

/** El título de un gráfico, al final de su línea:  `, titulado "Ventas"`. */
const TITLED = "(,? (titulado|titulada) {title:text})?"

/** Lo que mide la frase, tras su `con`:  un punto para cada fila, o una medida agrupada (`CHART_MEASURE_ES`). */
const WITH_MEASURE = `(con ((dots:un punto) (para cada|por) {each:identifier}|${CHART_MEASURE_ES}))?`

// las clases de gráfico:  `gráfico de barras` ...;  un `gráfico` a secas toma sus clases de sus capas
chartsEs.addRule(Wording.specialize({ ruleName: "chart_kind", meanings: [...CHART_KINDS] }), {
  syntax:
    "((bar:gráfico de barras|grafico de barras)|(line:gráfico de líneas|grafico de lineas)|(dot:gráfico de puntos|grafico de puntos)|(area:gráfico de áreas|grafico de areas)|(chart:gráfico|grafico))"
})

// cómo se suman las filas de cada grupo:  `el total de importe`, `el número de ventas` ...
chartsEs.addRule(Wording.specialize({ ruleName: "chart_reducer", meanings: [...CHART_REDUCERS] }), {
  syntax:
    "((sum:el total de|la suma de)|(count:el número de|el numero de)|(mean:el promedio de|la media de)|(max:el mayor de|el máximo de|el maximo de)|(min:el menor de|el mínimo de|el minimo de))"
})

chartsEs.addRule(DrawChart, {
  syntax: `dibujar (un|una) {kind:chart_kind} (stacked:apiladas|apilados|apilada|apilado)? (horizontal:horizontales|horizontal)? de {rows:expression} ${WITH_MEASURE} ${TITLED}`,
  tests: [
    {
      compileAs: "statement",
      beforeEach(scope) {
        scope.variables?.add("ventas")
      },
      tests: [
        {
          title: "sumado para cada grupo",
          input: "dibujar un gráfico de barras de ventas con el total de importe para cada mes",
          js: [
            "core.drawChart(ventas, { marks: [{",
            '  type: "barY",',
            '  x: "mes",',
            '  y: "importe",',
            '  reduce: "sum"',
            "}] })"
          ]
        },
        {
          title: "apiladas, un color por región, titulado",
          input:
            'dibujar un gráfico de barras apiladas de ventas con el total de importe por mes y un color por región, titulado "Ventas"',
          js: [
            "core.drawChart(ventas, { marks: [{",
            '  type: "barY",',
            '  x: "mes",',
            '  y: "importe",',
            '  reduce: "sum",',
            '  fill: "región"',
            '}], title: "Ventas" })'
          ]
        },
        {
          title: "horizontales, sin tildes",
          input: "dibujar un grafico de barras horizontales de ventas con el numero de ventas por region",
          js: ["core.drawChart(ventas, { marks: [{", '  type: "barX",', '  y: "region",', '  reduce: "count"', "}] })"]
        },
        {
          title: "un punto para cada fila",
          input: "dibujar un gráfico de puntos de ventas con un punto para cada venta",
          js: "core.drawChart(ventas, { magic: { each: true } })"
        },
        {
          title: "un gráfico a secas, sin medida:  la magia",
          input: "dibujar un gráfico de ventas",
          js: "core.drawChart(ventas, { magic: {} })"
        },
        {
          title: "rechazado:  sólo las barras se tumban",
          input: "dibujar un gráfico de líneas horizontales de ventas con importe por mes",
          js: '/* PARSE ERROR: Solo un gráfico de barras puede ir tumbado:  "dibujar un gráfico de barras horizontales de ..." */'
        }
      ]
    }
  ]
})

chartsEs.addRule(DrawChartType, {
  syntax: "dibujar (un|una) {chartType:type} de {rows:expression}",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "un tipo de gráfico, con las filas que dibuja",
          input: [
            "un informe de ventas es un gráfico de barras",
            "tienda es una página",
            '\tsus "ventas" son una lista de cosas',
            "\tpara dibujarla",
            "\t\tdibujar un informe de ventas de sus ventas"
          ],
          js: [
            "export class InformeDeVentas extends BarChart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "}",
            "export class Tienda extends Page {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  // sus "ventas" son una lista de cosas',
            '  static { this.declareProp("ventas", { itemType: "Thing", init: () => new List({ instanceType: "Thing" }) }) }',
            '  get ventas() { return this.getProp("ventas") }',
            '  set ventas(value) { this.setProp("ventas", value) }',
            "",
            "  draw() {",
            "    return core.drawThing(new InformeDeVentas({ data: this.ventas }))",
            "  }",
            "}",
            "export const tienda = new Tienda()"
          ],
          ts: [
            "export class InformeDeVentas extends BarChart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "}",
            "",
            "/**",
            " * `<test-charts-informe-de-ventas>`:  an informe de ventas, drawn in its own element, e.g. by `draw the informe de ventas`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its informe de ventas's properties;  its methods call its informe de ventas's.",
            " * - What every view's element does, e.g. drawing its informe de ventas, is `SpellElement`'s.",
            " */",
            "export class InformeDeVentasElement extends SpellElement<InformeDeVentas> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-charts-informe-de-ventas", "informe de ventas", [])',
            "}",
            "core.useElement(InformeDeVentas, InformeDeVentasElement)",
            "export class Tienda extends Page {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  // sus "ventas" son una lista de cosas',
            '  @prop({ itemType: "Thing", init: () => new List<Thing>({ instanceType: "Thing" }) })',
            "  accessor ventas!: List<Thing>",
            "",
            "  @drawn draw() {",
            "    return core.drawThing(new InformeDeVentas({ data: this.ventas }))",
            "  }",
            "}",
            "",
            "/**",
            " * `<test-charts-tienda>`:  a tienda, drawn in its own element, e.g. by `draw the tienda`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its tienda's properties;  its methods call its tienda's.",
            " * - What every view's element does, e.g. drawing its tienda, is `SpellElement`'s.",
            " */",
            "export class TiendaElement extends SpellElement<Tienda> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-charts-tienda", "tienda", [',
            '    { name: "ventas", kind: "json", description: "Its ventas." }',
            "  ])",
            "}",
            "core.useElement(Tienda, TiendaElement)",
            "export const tienda = new Tienda()"
          ]
        }
      ]
    }
  ]
})
