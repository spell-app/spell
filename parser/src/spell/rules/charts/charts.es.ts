/**
 * The `charts` rule module's Spanish:  the same classes as `charts.en.ts`, in the same order (epic `ui-chart` P2).
 * - Each word through the glossary, `languages/es/GLOSSARY.md`;  a Spanish reader checks them later.
 * - `para cada` groups, or `por`:  never `por cada`, which starts a loop.
 * - `apiladas` and `horizontales` come after the kind:  `un gráfico de barras apiladas de sus ventas`.
 * - The lines under a chart say no subject:  `es discontinua, suave y muestra puntos`, English's
 *   `it is dashed, smooth and shows dots`.  An adjective takes each gender and number:  `discontinua`, `discontinuas` ...
 */
import { SPELL_COLORS } from "spell/util"
import { Wording } from "spell/parser/spell/rules/expressions"
import { colorWordsSyntax } from "spell/parser/spell/rules/UI"
import { SpellParser } from "spell/parser/spell/SpellParser"
import { CHART_KINDS, CHART_LAYER_MEASURE_ES, CHART_MEASURE_ES, CHART_REDUCERS } from "./charts.shared"
import {
  CHART_FORMATS,
  CHART_LOOKS,
  CHART_PARTS,
  CHART_PLACES,
  CHART_SCHEMES,
  CHART_SHOWN,
  CHART_WORDS
} from "./chartLines.shared"
import { ChartColourPair } from "./ChartColourPair"
import { ChartColourPairs } from "./ChartColourPairs"
import { ChartColoursLine } from "./ChartColoursLine"
import { ChartLayerLine } from "./ChartLayerLine"
import { ChartPanelsLine } from "./ChartPanelsLine"
import { ChartPartLine } from "./ChartPartLine"
import { ChartReferenceLine } from "./ChartReferenceLine"
import { ChartRunning } from "./ChartRunning"
import { ChartSettings } from "./ChartSettings"
import { ChartSettingsLine } from "./ChartSettingsLine"
import { ChartSettingWords } from "./ChartSettingWords"
import { ChartWordsLine } from "./ChartWordsLine"
import { DrawChart } from "./DrawChart"
import { DrawChartType } from "./DrawChartType"
import { DrawSparkline, SPARKLINE_KIND_WORDS, SPARKLINE_MARKS } from "./DrawSparkline"
import { SparklineColumn } from "./SparklineColumn"
import { SparklineSetting } from "./SparklineSetting"
import { SparklineSettings } from "./SparklineSettings"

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

// una media o un total acumulado:  `la media de 3 meses`, `el total acumulado` (epic `ui-chart` Q24)
chartsEs.addRule(Wording.specialize({ ruleName: "chart_running_kind", meanings: ["sum", "mean"] }), {
  syntax: "((sum:el total acumulado)|(mean:la media acumulada|el promedio acumulado))"
})
chartsEs.addRule(ChartRunning, { syntax: "(la media|el promedio) de {k:number} {step:identifier}" })
chartsEs.addRule(ChartRunning, { syntax: "{which:chart_running_kind}" })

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

////////////////
// ## Las líneas bajo un gráfico (chunk C)
////////////////

// lo que dibuja una capa:  `barras`, `una línea`, `puntos`, `un área`
chartsEs.addRule(Wording.specialize({ ruleName: "chart_mark", meanings: ["bar", "line", "dot", "area"] }), {
  syntax: "((bar:barras)|(line:línea|linea|líneas|lineas)|(dot:puntos)|(area:área|area|áreas|areas))"
})

// un aspecto, tras `es`:  `discontinua`, `suave`, `en escala logarítmica` ...
chartsEs.addRule(Wording.specialize({ ruleName: "chart_look", meanings: [...CHART_LOOKS] }), {
  syntax:
    "((dashed:discontinua|discontinuas|discontinuo|discontinuos)|(dotted:punteada|punteadas|punteado|punteados)|(thick:gruesa|gruesas|grueso|gruesos)|(smooth:suave|suaves)|(sorted_biggest_first:ordenada de mayor a menor|ordenadas de mayor a menor|ordenado de mayor a menor|ordenados de mayor a menor)|(sorted_smallest_first:ordenada de menor a mayor|ordenadas de menor a mayor|ordenado de menor a mayor|ordenados de menor a mayor)|(log:en escala logarítmica|en escala logaritmica)|(reversed:invertida|invertidas|invertido|invertidos))"
})

// lo que se muestra, tras `muestra`:  `puntos`, `los valores`, `la cuadrícula`, `la leyenda` ...
chartsEs.addRule(Wording.specialize({ ruleName: "chart_shown", meanings: [...CHART_SHOWN] }), {
  syntax:
    "((dots:puntos|los puntos)|(values:los valores|valores)|(totals:los totales|totales)|(grid_lines:la cuadrícula|la cuadricula|cuadrícula|cuadricula)|(legend:la leyenda|leyenda|una leyenda)|(x_axis:el eje x|eje x|un eje x)|(y_axis:el eje y|eje y|un eje y))"
})

// qué eje:  `derecho`, `izquierdo`
chartsEs.addRule(Wording.specialize({ ruleName: "chart_side", meanings: ["right", "left"] }), {
  syntax: "((right:derecho)|(left:izquierdo))"
})

// un color fijo:  las palabras de color de Spell
chartsEs.addRule(Wording.specialize({ ruleName: "chart_colour", meanings: [...SPELL_COLORS] }), {
  syntax: colorWordsSyntax("es")
})

// un ajuste en una lista, con su verbo dicho o llevado:  el `no` va antes del verbo
chartsEs.addRule(ChartSettingWords, { syntax: "(negated:no)? (verb:es|son|está|están|esta|estan)? {look:chart_look}" })
chartsEs.addRule(ChartSettingWords, {
  syntax: "(verb:es|son|está|están|esta|estan)? (full:apilada al|apiladas al|apilado al|apilados al) {percent:number} %"
})
chartsEs.addRule(ChartSettingWords, { syntax: "(verb:es|son|está|están|esta|estan)? en {colour:chart_colour}" })
chartsEs.addRule(ChartSettingWords, {
  syntax: "(verb:es|son|está|están|esta|estan)? (titulada|titulado|tituladas|titulados) {title:text}"
})
chartsEs.addRule(ChartSettingWords, { syntax: "(verb:está|están|esta|estan)? en el eje {side:chart_side}" })
chartsEs.addRule(ChartSettingWords, { syntax: "(verb:usa|usan) el eje {side:chart_side}" })
chartsEs.addRule(ChartSettingWords, { syntax: "(negated:no)? (verb:muestra|muestran)? {shown:chart_shown}" })
chartsEs.addRule(ChartSettingWords, {
  syntax: "(verb:va|van)? de {from:number} a {to:number} (en pasos de {step:number})?"
})
chartsEs.addRule(ChartSettings, { syntax: "[{chart_setting_words} (,|y)]" })

// las partes de un gráfico que nombran sus líneas `su ...`
chartsEs.addRule(Wording.specialize({ ruleName: "chart_part", meanings: [...CHART_PARTS] }), {
  syntax: "((x_axis:eje x)|(y_axis:eje y)|(right_axis:eje derecho)|(legend:leyenda))"
})
chartsEs.addRule(Wording.specialize({ ruleName: "chart_format", meanings: [...CHART_FORMATS] }), {
  syntax:
    "((money:dinero)|(thousands:miles)|(percents:porcentajes)|(abbreviated_months:meses abreviados)|(months_and_years:meses y años|meses y anos)|(quarters:trimestres))"
})
chartsEs.addRule(Wording.specialize({ ruleName: "chart_place", meanings: [...CHART_PLACES] }), {
  syntax: "((top:arriba)|(bottom:abajo)|(left:a la izquierda)|(right:a la derecha))"
})
chartsEs.addRule(Wording.specialize({ ruleName: "chart_scheme", meanings: [...CHART_SCHEMES] }), {
  syntax:
    "((blues:azules)|(greens:verdes)|(reds:rojos)|(warm:cálidos|calidos)|(cool:fríos|frios)|(rdbu:de rojo a azul)|(rdylgn:de rojo a verde))"
})
chartsEs.addRule(Wording.specialize({ ruleName: "chart_words", meanings: [...CHART_WORDS] }), {
  syntax:
    "((title:título|titulo)|(subtitle:subtítulo|subtitulo)|(note:nota)|(source:fuente)|(description:descripción|descripcion))"
})
chartsEs.addRule(ChartColourPair, { syntax: "{value:identifier} en {colour:chart_colour}" })
chartsEs.addRule(ChartColourPairs, { syntax: "[{chart_colour_pair} (,|y)]" })

chartsEs.addRule(ChartLayerLine, {
  syntax: `(un|una)? {mark:chart_mark} (stacked:apiladas)? (horizontal:horizontales)? (dashed:discontinua|discontinuas)? con ${CHART_LAYER_MEASURE_ES} (, {settings:chart_settings})? {with_nested_statements}?`,
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "las capas del gráfico detallado:  barras apiladas, luego una línea que toma su grupo y su importe",
          input: [
            "un informe de ventas es un gráfico",
            "\tbarras apiladas con el total de importe para cada mes y un color para cada región",
            '\tuna línea con la media de 3 meses, en negro, titulada "Media"',
            "\t\tes discontinua, suave, muestra puntos y usa el eje derecho"
          ],
          js: [
            "export class InformeDeVentas extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "barY",',
            '    x: "mes",',
            '    y: "importe",',
            '    reduce: "sum",',
            '    fill: "región"',
            "  }, {",
            '    type: "lineY",',
            '    x: "mes",',
            '    y: "importe",',
            '    reduce: "sum",',
            '    running: { reduce: "mean", k: 3 },',
            '    stroke: "black",',
            '    label: "Media",',
            '    strokeDasharray: "6 4",',
            '    curve: "monotone-x",',
            '    marker: "circle",',
            '    axis: "right"',
            "  }] }",
            "}"
          ],
          ts: [
            "export class InformeDeVentas extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "barY",',
            '    x: "mes",',
            '    y: "importe",',
            '    reduce: "sum",',
            '    fill: "región"',
            "  }, {",
            '    type: "lineY",',
            '    x: "mes",',
            '    y: "importe",',
            '    reduce: "sum",',
            '    running: { reduce: "mean", k: 3 },',
            '    stroke: "black",',
            '    label: "Media",',
            '    strokeDasharray: "6 4",',
            '    curve: "monotone-x",',
            '    marker: "circle",',
            '    axis: "right"',
            "  }] }",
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
            "core.useElement(InformeDeVentas, InformeDeVentasElement)"
          ]
        },
        {
          title: "un total acumulado;  horizontales, ordenadas de mayor a menor",
          input: [
            "un informe de ventas es un gráfico",
            "\tbarras horizontales con el total de importe por región, ordenadas de mayor a menor y muestra los valores",
            "\tuna línea discontinua con el total acumulado de importe por mes"
          ],
          js: [
            "export class InformeDeVentas extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "barX",',
            '    y: "región",',
            '    x: "importe",',
            '    reduce: "sum",',
            '    sort: { y: "-x" }',
            "  }, {",
            '    type: "text",',
            '    y: "región",',
            '    x: "importe",',
            '    reduce: "sum",',
            '    text: "importe",',
            "    dx: 8,",
            '    textAnchor: "start",',
            '    fill: "currentColor"',
            "  }, {",
            '    type: "lineY",',
            '    x: "mes",',
            '    y: "importe",',
            '    reduce: "sum",',
            '    running: { reduce: "sum" },',
            '    strokeDasharray: "6 4"',
            "  }] }",
            "}"
          ],
          ts: [
            "export class InformeDeVentas extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "barX",',
            '    y: "región",',
            '    x: "importe",',
            '    reduce: "sum",',
            '    sort: { y: "-x" }',
            "  }, {",
            '    type: "text",',
            '    y: "región",',
            '    x: "importe",',
            '    reduce: "sum",',
            '    text: "importe",',
            "    dx: 8,",
            '    textAnchor: "start",',
            '    fill: "currentColor"',
            "  }, {",
            '    type: "lineY",',
            '    x: "mes",',
            '    y: "importe",',
            '    reduce: "sum",',
            '    running: { reduce: "sum" },',
            '    strokeDasharray: "6 4"',
            "  }] }",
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
            "core.useElement(InformeDeVentas, InformeDeVentasElement)"
          ]
        },
        {
          title: "rechazado:  barras apiladas sin nada que apilar",
          input: ["un informe de ventas es un gráfico", "\tbarras apiladas con el total de importe para cada mes"],
          js: [
            "export class InformeDeVentas extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "}",
            '/* PARSE ERROR: Las barras apiladas necesitan algo que apilar:  añade "y un color para cada ...", p. ej. "y un color para cada región" */'
          ],
          ts: [
            "export class InformeDeVentas extends Chart {",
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
            '/* PARSE ERROR: Las barras apiladas necesitan algo que apilar:  añade "y un color para cada ...", p. ej. "y un color para cada región" */'
          ]
        }
      ]
    }
  ]
})

chartsEs.addRule(ChartReferenceLine, {
  syntax:
    "una (línea|linea) (dashed:discontinua)? en {at:number} (, {settings:chart_settings})? {with_nested_statements}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "una línea de objetivo, su nombre al final",
          input: [
            "un informe de ventas es un gráfico",
            "\tbarras con el total de importe para cada mes",
            '\tuna línea discontinua en 300000, titulada "Objetivo"'
          ],
          js: [
            "export class InformeDeVentas extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "barY",',
            '    x: "mes",',
            '    y: "importe",',
            '    reduce: "sum"',
            "  }, {",
            '    type: "ruleY",',
            "    data: [{ y: 300000 }],",
            '    y: "y",',
            '    strokeDasharray: "6 4",',
            '    label: "Objetivo"',
            "  }, {",
            '    type: "text",',
            '    data: [{ y: 300000, text: "Objetivo" }],',
            '    y: "y",',
            '    text: "text",',
            '    frameAnchor: "right",',
            '    textAnchor: "start",',
            "    dx: 4,",
            '    fill: "currentColor"',
            "  }] }",
            "}"
          ],
          ts: [
            "export class InformeDeVentas extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "barY",',
            '    x: "mes",',
            '    y: "importe",',
            '    reduce: "sum"',
            "  }, {",
            '    type: "ruleY",',
            "    data: [{ y: 300000 }],",
            '    y: "y",',
            '    strokeDasharray: "6 4",',
            '    label: "Objetivo"',
            "  }, {",
            '    type: "text",',
            '    data: [{ y: 300000, text: "Objetivo" }],',
            '    y: "y",',
            '    text: "text",',
            '    frameAnchor: "right",',
            '    textAnchor: "start",',
            "    dx: 4,",
            '    fill: "currentColor"',
            "  }] }",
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
            "core.useElement(InformeDeVentas, InformeDeVentasElement)"
          ]
        }
      ]
    }
  ]
})

chartsEs.addRule(ChartReferenceLine, {
  syntax: "una banda de {from:number} a {to:number} (, {settings:chart_settings})? {with_nested_statements}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "una banda",
          input: [
            "un informe de ventas es un gráfico",
            "\tuna línea con grados para cada día",
            '\tuna banda de 50 a 80, titulada "Normal"'
          ],
          js: [
            "export class InformeDeVentas extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "lineY",',
            '    x: "día",',
            '    y: "grados"',
            "  }, {",
            '    type: "rectY",',
            "    data: [{ y1: 50, y2: 80 }],",
            '    y1: "y1",',
            '    y2: "y2",',
            "    fillOpacity: 0.15,",
            '    label: "Normal"',
            "  }, {",
            '    type: "text",',
            '    data: [{ y: 80, text: "Normal" }],',
            '    y: "y",',
            '    text: "text",',
            '    frameAnchor: "right",',
            '    textAnchor: "start",',
            "    dx: 4,",
            '    fill: "currentColor"',
            "  }] }",
            "}"
          ],
          ts: [
            "export class InformeDeVentas extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "lineY",',
            '    x: "día",',
            '    y: "grados"',
            "  }, {",
            '    type: "rectY",',
            "    data: [{ y1: 50, y2: 80 }],",
            '    y1: "y1",',
            '    y2: "y2",',
            "    fillOpacity: 0.15,",
            '    label: "Normal"',
            "  }, {",
            '    type: "text",',
            '    data: [{ y: 80, text: "Normal" }],',
            '    y: "y",',
            '    text: "text",',
            '    frameAnchor: "right",',
            '    textAnchor: "start",',
            "    dx: 4,",
            '    fill: "currentColor"',
            "  }] }",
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
            "core.useElement(InformeDeVentas, InformeDeVentasElement)"
          ]
        }
      ]
    }
  ]
})

chartsEs.addRule(ChartSettingsLine, {
  syntax: "{settings:chart_settings}",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "los del propio gráfico:  sin leyenda ni eje x",
          input: ["un informe de ventas es un gráfico de barras", "\tno muestra leyenda y no muestra el eje x"],
          js: [
            "export class InformeDeVentas extends BarChart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = {",
            '    magic: { type: "barY" },',
            "    color: { legend: false },",
            "    x: { axis: false }",
            "  }",
            "}"
          ],
          ts: [
            "export class InformeDeVentas extends BarChart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = {",
            '    magic: { type: "barY" },',
            "    color: { legend: false },",
            "    x: { axis: false }",
            "  }",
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
            "core.useElement(InformeDeVentas, InformeDeVentasElement)"
          ]
        },
        {
          title: "rechazado:  un ajuste del eje bajo una capa",
          input: [
            "un informe de ventas es un gráfico",
            "\tbarras con el total de importe para cada mes",
            "\t\testá en escala logarítmica"
          ],
          js: [
            "export class InformeDeVentas extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "barY",',
            '    x: "mes",',
            '    y: "importe",',
            '    reduce: "sum"',
            "  }] }",
            "}",
            '/* PARSE ERROR: "está en escala logarítmica" no va aquí en un gráfico:  va debajo de un eje, como "su eje y" */'
          ],
          ts: [
            "export class InformeDeVentas extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "barY",',
            '    x: "mes",',
            '    y: "importe",',
            '    reduce: "sum"',
            "  }] }",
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
            '/* PARSE ERROR: "está en escala logarítmica" no va aquí en un gráfico:  va debajo de un eje, como "su eje y" */'
          ]
        },
        {
          title: "rechazado:  un ajuste su ... dentro de una lista",
          input: [
            "un informe de ventas es un gráfico",
            "\tuna línea con el total de importe para cada mes",
            "\t\tes discontinua y su eje y muestra dinero"
          ],
          js: [
            "export class InformeDeVentas extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "lineY",',
            '    x: "mes",',
            '    y: "importe",',
            '    reduce: "sum"',
            "  }] }",
            "}",
            '/* PARSE ERROR: Un ajuste "su ..." va en una línea propia:  sus palabras llegan hasta el final de la línea, así que una lista no puede llevarlo */'
          ],
          ts: [
            "export class InformeDeVentas extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = { marks: [{",
            '    type: "lineY",',
            '    x: "mes",',
            '    y: "importe",',
            '    reduce: "sum"',
            "  }] }",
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
            '/* PARSE ERROR: Un ajuste "su ..." va en una línea propia:  sus palabras llegan hasta el final de la línea, así que una lista no puede llevarlo */'
          ]
        }
      ]
    }
  ]
})

chartsEs.addRule(ChartPartLine, {
  syntax:
    "su {part:chart_part} (muestra ({decimals:number} (decimal|decimales)|{format:chart_format})|está {place:chart_place}|esta {place:chart_place})? {with_nested_statements}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "el valor de una parte y las líneas bajo ella",
          input: [
            "un informe de ventas es un gráfico",
            "\tbarras con el total de importe para cada mes",
            "\tsu eje x muestra meses abreviados",
            "\t\tsus etiquetas están inclinadas",
            "\tsu eje y muestra dinero",
            '\t\tsu título es "Ingresos"',
            "\t\tva de 0 a 400000 en pasos de 100000 y muestra la cuadrícula",
            "\tsu leyenda está abajo",
            '\t\tsu título es "Región"'
          ],
          js: [
            "export class InformeDeVentas extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = {",
            '    x: { format: "abbreviated months", tickRotate: -45 },',
            "    y: {",
            '      format: "money",',
            '      label: "Ingresos",',
            "      domain: [0, 400000],",
            "      ticks: [0, 100000, 200000, 300000, 400000],",
            "      grid: true",
            "    },",
            '    legend: { at: "bottom" },',
            '    color: { legend: true, label: "Región" },',
            "    marks: [{",
            '      type: "barY",',
            '      x: "mes",',
            '      y: "importe",',
            '      reduce: "sum"',
            "    }]",
            "  }",
            "}"
          ],
          ts: [
            "export class InformeDeVentas extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = {",
            '    x: { format: "abbreviated months", tickRotate: -45 },',
            "    y: {",
            '      format: "money",',
            '      label: "Ingresos",',
            "      domain: [0, 400000],",
            "      ticks: [0, 100000, 200000, 300000, 400000],",
            "      grid: true",
            "    },",
            '    legend: { at: "bottom" },',
            '    color: { legend: true, label: "Región" },',
            "    marks: [{",
            '      type: "barY",',
            '      x: "mes",',
            '      y: "importe",',
            '      reduce: "sum"',
            "    }]",
            "  }",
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
            "core.useElement(InformeDeVentas, InformeDeVentasElement)"
          ]
        },
        {
          title: "sin capas:  el gráfico mágico, con su clase",
          input: [
            "un informe de ventas es un gráfico de barras",
            "\tsu eje y muestra miles",
            "\tsu eje derecho muestra 1 decimal"
          ],
          js: [
            "export class InformeDeVentas extends BarChart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = {",
            '    magic: { type: "barY" },',
            '    y: { format: "thousands" },',
            '    yRight: { format: "1 decimal" }',
            "  }",
            "}"
          ],
          ts: [
            "export class InformeDeVentas extends BarChart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = {",
            '    magic: { type: "barY" },',
            '    y: { format: "thousands" },',
            '    yRight: { format: "1 decimal" }',
            "  }",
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
            "core.useElement(InformeDeVentas, InformeDeVentasElement)"
          ]
        }
      ]
    }
  ]
})

chartsEs.addRule(ChartWordsLine, {
  syntax: "su {words:chart_words} es {value:text}",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "las palabras de alrededor:  valores por defecto que cada gráfico puede cambiar",
          input: [
            "un informe de ventas es un gráfico",
            '\tsu título es "Ingresos mensuales"',
            '\tsu subtítulo es "Las ventas de cada región"',
            '\tsu fuente es "Finanzas"'
          ],
          js: [
            "export class InformeDeVentas extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = {",
            "    magic: {},",
            '    title: "Ingresos mensuales",',
            '    subtitle: "Las ventas de cada región",',
            '    source: "Finanzas"',
            "  }",
            "}"
          ],
          ts: [
            "export class InformeDeVentas extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = {",
            "    magic: {},",
            '    title: "Ingresos mensuales",',
            '    subtitle: "Las ventas de cada región",',
            '    source: "Finanzas"',
            "  }",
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
            "core.useElement(InformeDeVentas, InformeDeVentasElement)"
          ]
        }
      ]
    }
  ]
})

chartsEs.addRule(ChartWordsLine, { syntax: "sus etiquetas (están|estan) (tilted:inclinadas)" })

chartsEs.addRule(ChartColoursLine, {
  syntax: "sus colores son ({scheme:chart_scheme}|{pairs:chart_colour_pairs})",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "una gama",
          input: ["un informe de ventas es un gráfico de barras", "\tsus colores son de rojo a azul"],
          js: [
            "export class InformeDeVentas extends BarChart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  static chart = { magic: { type: "barY" }, color: { scheme: "rdbu" } }',
            "}"
          ],
          ts: [
            "export class InformeDeVentas extends BarChart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  static chart = { magic: { type: "barY" }, color: { scheme: "rdbu" } }',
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
            "core.useElement(InformeDeVentas, InformeDeVentasElement)"
          ]
        },
        {
          title: "el color de cada valor",
          input: [
            "un informe de ventas es un gráfico de barras",
            "\tsus colores son este en azul, oeste en naranja y norte en gris"
          ],
          js: [
            "export class InformeDeVentas extends BarChart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  static chart = { magic: { type: "barY" }, color: { domain: ["este", "oeste", "norte"], range: ["blue", "orange", "grey"] } }',
            "}"
          ],
          ts: [
            "export class InformeDeVentas extends BarChart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  static chart = { magic: { type: "barY" }, color: { domain: ["este", "oeste", "norte"], range: ["blue", "orange", "grey"] } }',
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
            "core.useElement(InformeDeVentas, InformeDeVentasElement)"
          ]
        }
      ]
    }
  ]
})

chartsEs.addRule(ChartPanelsLine, {
  syntax: "un (gráfico|grafico) (para cada|por) {across:identifier} (y {down:identifier})?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "el gráfico detallado, entero",
          input: [
            "un informe de ventas es un gráfico",
            '\tsu título es "Ingresos mensuales"',
            "\tbarras apiladas con el total de importe para cada mes y un color para cada región",
            '\tuna línea con la media de 3 meses para cada mes, titulada "Media"',
            "\t\tes suave y muestra puntos",
            '\tuna línea discontinua en 300000, titulada "Objetivo"',
            "\tsu eje y muestra dinero",
            "\tsu leyenda está arriba",
            "\tun gráfico para cada año"
          ],
          js: [
            "export class InformeDeVentas extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = {",
            '    title: "Ingresos mensuales",',
            '    y: { format: "money" },',
            "    color: { legend: true },",
            "    marks: [{",
            '      type: "barY",',
            '      x: "mes",',
            '      y: "importe",',
            '      reduce: "sum",',
            '      fill: "región",',
            '      fx: "año"',
            "    }, {",
            '      type: "lineY",',
            '      x: "mes",',
            '      y: "importe",',
            '      reduce: "sum",',
            '      running: { reduce: "mean", k: 3 },',
            '      label: "Media",',
            '      curve: "monotone-x",',
            '      marker: "circle",',
            '      fx: "año"',
            "    }, {",
            '      type: "ruleY",',
            "      data: [{ y: 300000 }],",
            '      y: "y",',
            '      strokeDasharray: "6 4",',
            '      label: "Objetivo"',
            "    }, {",
            '      type: "text",',
            '      data: [{ y: 300000, text: "Objetivo" }],',
            '      y: "y",',
            '      text: "text",',
            '      frameAnchor: "right",',
            '      textAnchor: "start",',
            "      dx: 4,",
            '      fill: "currentColor"',
            "    }]",
            "  }",
            "}"
          ],
          ts: [
            "export class InformeDeVentas extends Chart {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            "  static chart = {",
            '    title: "Ingresos mensuales",',
            '    y: { format: "money" },',
            "    color: { legend: true },",
            "    marks: [{",
            '      type: "barY",',
            '      x: "mes",',
            '      y: "importe",',
            '      reduce: "sum",',
            '      fill: "región",',
            '      fx: "año"',
            "    }, {",
            '      type: "lineY",',
            '      x: "mes",',
            '      y: "importe",',
            '      reduce: "sum",',
            '      running: { reduce: "mean", k: 3 },',
            '      label: "Media",',
            '      curve: "monotone-x",',
            '      marker: "circle",',
            '      fx: "año"',
            "    }, {",
            '      type: "ruleY",',
            "      data: [{ y: 300000 }],",
            '      y: "y",',
            '      strokeDasharray: "6 4",',
            '      label: "Objetivo"',
            "    }, {",
            '      type: "text",',
            '      data: [{ y: 300000, text: "Objetivo" }],',
            '      y: "y",',
            '      text: "text",',
            '      frameAnchor: "right",',
            '      textAnchor: "start",',
            "      dx: 4,",
            '      fill: "currentColor"',
            "    }]",
            "  }",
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
            "core.useElement(InformeDeVentas, InformeDeVentasElement)"
          ]
        }
      ]
    }
  ]
})

////////////////
// ## Minigráficos (epic `ui-chart` P3)
////////////////

// las clases de minigráfico:  una línea, barras, o ganancias y pérdidas
chartsEs.addRule(Wording.specialize({ ruleName: "sparkline_kind", meanings: [...SPARKLINE_KIND_WORDS] }), {
  syntax:
    "((bars:minigráfico de barras|minigrafico de barras)|(wins:minigráfico de ganancias y pérdidas|minigrafico de ganancias y perdidas)|(line:minigráfico de líneas|minigrafico de lineas|minigráfico|minigrafico))"
})

// los puntos que marca:  `el más alto`, `el más bajo` ...
chartsEs.addRule(Wording.specialize({ ruleName: "sparkline_mark", meanings: [...SPARKLINE_MARKS] }), {
  syntax:
    "((first:primero|primera)|(last:último|última|ultimo|ultima)|(highest:más alto|mas alto|máximo|maximo)|(lowest:más bajo|mas bajo|mínimo|minimo))"
})

// `marcando el más alto y el más bajo`:  `el más bajo` su propio elemento, `marcando` llevado del anterior
chartsEs.addRule(SparklineSetting, { syntax: "marcando (el|la)? {mark:sparkline_mark}" })
chartsEs.addRule(SparklineSetting, { syntax: "(el|la)? {mark:sparkline_mark}" })
chartsEs.addRule(SparklineSetting, { syntax: "con (last:su último valor|su ultimo valor)" })
chartsEs.addRule(SparklineSetting, { syntax: "con un rango normal de {low:number} a {high:number}" })
chartsEs.addRule(SparklineSetting, { syntax: "(zero:empezando en cero|desde cero)" })
chartsEs.addRule(SparklineSettings, { syntax: "[{sparkline_setting} (,|y)]" })

chartsEs.addRule(DrawSparkline, {
  syntax:
    "dibujar (un|una) {kind:sparkline_kind} de {values:expression} (con (el|la|los|las) {key:identifier} de (cada uno|cada una))? (,? {settings:sparkline_settings})?",
  tests: [
    {
      compileAs: "statement",
      beforeEach(scope) {
        scope.variables?.add("visitas")
        scope.variables?.add("resultados")
      },
      tests: [
        {
          title: "una lista de números, su último valor marcado",
          input: "dibujar un minigráfico de visitas",
          js: 'core.drawSparkline(visitas, { marks: "last", label: "visitas" })'
        },
        {
          title: "barras",
          input: "dibujar un minigráfico de barras de visitas",
          js: ["core.drawSparkline(visitas, {", '  kind: "bars",', '  marks: "last",', '  label: "visitas"', "})"]
        },
        {
          title: "ganancias y pérdidas",
          input: "dibujar un minigráfico de ganancias y pérdidas de resultados",
          js: [
            "core.drawSparkline(resultados, {",
            '  kind: "win-loss",',
            '  marks: "last",',
            '  label: "resultados"',
            "})"
          ]
        },
        {
          title: "el más alto y el más bajo marcados",
          input: "dibujar un minigráfico de visitas marcando el más alto y el más bajo",
          js: 'core.drawSparkline(visitas, { marks: "last highest lowest", label: "visitas" })'
        },
        {
          title: "varios ajustes, una lista",
          input:
            "dibujar un minigráfico de visitas marcando el primero, con un rango normal de 20 a 40 y empezando en cero",
          js: [
            "core.drawSparkline(visitas, {",
            '  marks: "last first",',
            '  normalRange: "20 40",',
            '  range: "zero",',
            '  label: "visitas"',
            "})"
          ]
        }
      ]
    },
    {
      compileAs: "block",
      tests: [
        {
          title: "un número de cada una de muchas cosas",
          input: [
            "una entrada es una cosa",
            '\tsu "visitas" es un número',
            "blog es una página",
            '\tsu "entradas" es una lista de entradas',
            "\tpara dibujarlo",
            "\t\tdibujar un minigráfico de sus entradas con las visitas de cada una"
          ],
          js: [
            "export class Entrada extends Thing {",
            '  // su "visitas" es un número',
            '  static { this.declareProp("visitas", { type: "number" }) }',
            '  get visitas() { return this.getProp("visitas") }',
            '  set visitas(value) { this.setProp("visitas", value) }',
            "}",
            "export class Blog extends Page {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  // su "entradas" es una lista de entradas',
            '  static { this.declareProp("entradas", { itemType: "Entrada", init: () => new List({ instanceType: "Entrada" }) }) }',
            '  get entradas() { return this.getProp("entradas") }',
            '  set entradas(value) { this.setProp("entradas", value) }',
            "",
            "  draw() {",
            "    core.drawSparkline(this.entradas, {",
            '      key: "visitas",',
            '      marks: "last",',
            '      label: "visitas"',
            "    })",
            "  }",
            "}",
            "export const blog = new Blog()"
          ],
          ts: [
            "export class Entrada extends Thing {",
            '  // su "visitas" es un número',
            '  @prop({ type: "number" })',
            "  accessor visitas!: number",
            "}",
            "export class Blog extends Page {",
            '  static elementTag = core.defineElement(this, "test_charts")',
            "",
            '  // su "entradas" es una lista de entradas',
            '  @prop({ itemType: "Entrada", init: () => new List<Entrada>({ instanceType: "Entrada" }) })',
            "  accessor entradas!: List<Entrada>",
            "",
            "  @drawn draw() {",
            "    core.drawSparkline(this.entradas, {",
            '      key: "visitas",',
            '      marks: "last",',
            '      label: "visitas"',
            "    })",
            "  }",
            "}",
            "",
            "/**",
            " * `<test-charts-blog>`:  a blog, drawn in its own element, e.g. by `draw the blog`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its blog's properties;  its methods call its blog's.",
            " * - What every view's element does, e.g. drawing its blog, is `SpellElement`'s.",
            " */",
            "export class BlogElement extends SpellElement<Blog> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-charts-blog", "blog", [',
            '    { name: "entradas", kind: "json", description: "Its entradas." }',
            "  ])",
            "}",
            "core.useElement(Blog, BlogElement)",
            "export const blog = new Blog()"
          ]
        }
      ]
    }
  ]
})
chartsEs.addRule(SparklineColumn, {
  syntax: "{type:subject_its} {property:member_words} se (muestran|muestra) como (un|una) {kind:sparkline_kind}",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "una columna de minigráficos, uno por fila",
          input: [
            "una entrada es una cosa",
            '\tsu "visitas semanales" es una lista de números',
            "\tsus visitas semanales se muestran como un minigráfico"
          ],
          js: [
            "export class Entrada extends Thing {",
            '  // su "visitas semanales" es una lista de números',
            '  static { this.declareProp("visitasSemanales", { itemType: "number", init: () => new List({ instanceType: "number" }) }) }',
            '  get visitasSemanales() { return this.getProp("visitasSemanales") }',
            '  set visitasSemanales(value) { this.setProp("visitasSemanales", value) }',
            "",
            '  static visitasSemanalesShownAs = "line"',
            "}"
          ],
          ts: [
            "export class Entrada extends Thing {",
            '  // su "visitas semanales" es una lista de números',
            '  @prop({ itemType: "number", init: () => new List<number>({ instanceType: "number" }) })',
            "  accessor visitasSemanales!: List<number>",
            "",
            '  static visitasSemanalesShownAs = "line"',
            "}"
          ]
        }
      ]
    }
  ]
})
