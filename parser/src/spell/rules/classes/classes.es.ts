/**
 * The `classes` rules in Spanish (epic `spanish`):
 * each rule's syntax and its tests, registered on Spanish's own `classes` parser.
 * - The rule CLASSES are their own files, beside this one, shared with every language.
 * - Registered in the same order as `classes.en.ts`:  a tie between two rules goes to the first.
 * - Its tests compile to the same javascript as English's:  the same program, said in Spanish.
 *   A person's own names (`card`, `deck`, `player`) stay as English's tests have them, so the output does too.
 * - Except where Spanish's inflector turns a name into another word:  there the tests say it in Spanish.
 *   - a plural it can't make singular:  `cards` (one syllable), `piles` (`pil`), `people`;  `cartas`, `pilas`, `persons`
 *   - a singular it makes plural its own way, `suit` (`suites`):  `palo`
 *   - Then the output follows the Spanish word:  `Card.Palos`, `Pila`, `Carta`.
 * - A person can't name a thing `a`:  it's Spanish's `to`, never a name (the blacklist), so `con x = 1` for `with a = 1`.
 * - Keywords with a written accent are accepted without it too:  `(versión|version)`, `(vacío|vacio)`.
 * - The Spanish verbs of a property's rule all start with `debe` (must), so `no debe estar vacío` reads as Spanish
 *   says it, the `no` before the verb:  `su title no debe estar vacío`, `, que debe ser un email`.
 */
import { P } from "spell/parser/parser"
import { SpellParser } from "spell/parser/spell/SpellParser"
import { Wording } from "spell/parser/spell/rules/expressions"

import { BelongsToOne } from "./BelongsToOne"
import { CanBelongToMany } from "./CanBelongToMany"
import { ClassMember } from "./ClassMember"
import { CreateViewableListType } from "./CreateViewableListType"
import { CreateListType } from "./CreateListType"
import { CreateOneOfAKind } from "./CreateOneOfAKind"
import { DefineDimension } from "./DefineDimension"
import { UnitNames } from "./UnitNames"
import { DimensionBase } from "./DimensionBase"
import { DimensionUnit } from "./DimensionUnit"
import { OutlineSpecifierMeasure } from "./OutlineSpecifierMeasure"
import { OutlineSpecifierPercent } from "./OutlineSpecifierPercent"
import { OutlineSpecifierMedia } from "./OutlineSpecifierMedia"
import { OutlineSpecifierSort, PageSortBy } from "./OutlineSpecifierSort"
import { PreferenceForEachProperty, PreferencePerCollection } from "./PreferencePerCollection"
import { OutlineSpecifierSearch } from "./OutlineSpecifierSearch"
import { SORT_ORDER_WORDS } from "spell/parser/spell/rules/lists/sortOrderWords"
import { CreateThing } from "./CreateThing"
import { CreateType } from "./CreateType"
import { CSSBlock } from "./CSSBlock"
import { DefinePropertyHas } from "./DefinePropertyHas"
import { DrawIt } from "./DrawIt"
import { DrawnMarkup } from "./DrawnMarkup"
import { DrawSlot, DrawSlotOf } from "./DrawSlot"
import { HasSlots } from "./HasSlots"
import { DefineMenu } from "./DefineMenu"
import { DefineGroup } from "./DefineGroup"
import { MenuBar } from "./MenuBar"
import { EveryThing } from "./EveryThing"
import { EachThing } from "./EachThing"
import { EveryThingWhere } from "./EveryThingWhere"
import { FirstThingWhere } from "./FirstThingWhere"
import { EveryThingWith, TheSavedThingsWith } from "./EveryThingWith"
import { ItsQuotedProperty } from "./ItsQuotedProperty"
import { KindValues } from "./KindValues"
import { ListGuard } from "./ListGuard"
import { MarkdownDescription } from "./MarkdownDescription"
import { MustRule } from "./MustRule"
import { NamedThing } from "./NamedThing"
import { NewList } from "./NewList"
import { NewThing } from "./NewThing"
import { OutlineSpecifierDatatype } from "./OutlineSpecifierDatatype"
import { OutlineSpecifierEnum } from "./OutlineSpecifierEnum"
import { OutlineSpecifierInstance } from "./OutlineSpecifierInstance"
import { OutlineSpecifierList } from "./OutlineSpecifierList"
import { OutlineSpecifierTextKind } from "./OutlineSpecifierTextKind"
import { OutlineSpecifierYesNoOrNothing } from "./OutlineSpecifierYesNoOrNothing"
import { OutlineSpecifierYesOrNo } from "./OutlineSpecifierYesOrNo"
import { PatternText } from "./PatternText"
import { PropertyBodyMust } from "./PropertyBodyMust"
import { PropertyMust } from "./PropertyMust"
import { PropertyValueEither } from "./PropertyValueEither"
import { ItIsValue } from "./ItIsValue"
import { PropertyValueGetter } from "./PropertyValueGetter"
import { QuotedPropertyFormula } from "./QuotedPropertyFormula"
import { RandomKindValue } from "./RandomKindValue"
import { ReopenType } from "./ReopenType"
import { RuleSuggestion } from "./RuleSuggestion"
import { SavedInFile } from "./SavedInFile"
import { DragAndDrop, OLD_ABILITY_WORDS, ABILITY_CONDITION_ES } from "./DragAndDrop"
import { DragHandler } from "./DragHandler"
import { ItemsReordered } from "./ItemsReordered"
import { PublishedAs } from "./PublishedAs"
import { SavedInline } from "./SavedInline"
import { ThePropertyOfAThing } from "./ThePropertyOfAThing"
import { TheThings } from "./TheThings"
import { TheSavedThings } from "./TheSavedThings"
import { FieldValueFilter, SameFieldFilter, ThingFilters } from "./ThingFilter"
import { ThingAtPlace } from "./ThingAtPlace"
import { ThingName } from "./ThingName"
import { TypeSpecifierDatatype } from "./TypeSpecifierDatatype"
import { TypeSpecifierEnum } from "./TypeSpecifierEnum"
import { TypeSpecifierInstance } from "./TypeSpecifierInstance"
import { TypeSpecifierTextKind } from "./TypeSpecifierTextKind"
import { TypeSpecifierYesOrNo } from "./TypeSpecifierYesOrNo"
import { UpgradeMethod } from "./UpgradeMethod"
import { ValueKind } from "./ValueKind"
import { VersionStep } from "./VersionStep"
import { WithNestedStatements } from "./WithNestedStatements"

/** Spanish's `classes` rules. */
export const classesEs = new SpellParser({ module: "classes" })

/** What may follow a property's declaration:  its rules, `, con una longitud máxima de 1`, `, que debe ...`, `, cargado por clave de autor` -- English's `RULES`. */
const RULES =
  "((o|u) [nothing:{word:text} (o|u)])? (,? (guardado|guardada) como {storedAs:text})? (,? (cargado|cargada) por {loadedBy:member_words})? (,? (cargado|cargada) desde {loadedFrom:text})? (,? con una? longitud ((minimum:mínima|minima)|(maximum:máxima|maxima)) de? {lengthCount:number})? (,? que {rule:must_rule})? {nested_statements}?"

/** What a list takes or gives up, after its subject:  `puede tomar una carta si: ...` -- English's `CAN_MOVE`. */
const CAN_MOVE = "(puede|pueden) {verb:take_or_give_up} (un|una) {item:type} {when:when_or_if} :? {expression_body}?"

/** What a list never takes or gives up:  `nunca puede soltar una carta` -- English's `CAN_NEVER_MOVE`. */
const CAN_NEVER_MOVE =
  "(never:nunca puede|nunca pueden|no puede nunca|no pueden nunca) {verb:take_or_give_up} (un|una) {item:type}"

/** A type head's abilities, after its kind, a comma before each optional:  `una lista visible, soltable de cartas`. */
const ABILITIES = "(,? [ability:{draggable_or_droppable} ,?])?"

/** A json document's most:  `un "archivo de datos" es un documento json, hasta 1 MB`;  units as `size_unit`'s. */
const HASTA = "(, hasta {size:number} {unit:size_unit})?"

/** `a`:  either gender. */
const A = "(un|una)"

/** `the`:  either gender, either number. */
const THE = "(el|la|los|las)"

/** `of`, and `of the`. */
const OF = "(de|del)"

/** Where a property's value starts, a comma before it optional:  `empezando en 0`, `empezando con "mundo"`, `con valor inicial 3`. */
const STARTING = "(,)? (empezando (en|con|como)|con valor inicial) {start:expression}"

/** `is`, and `are`, in an outline body:  `- "palo" es ...`, `- fundaciones son ...`, `- sus "comodines" son ...`. */
const IS_OR_ARE = "(es|son)"

/** What a view type's element writes, after its class:  see English's `create_type` tests. */
function viewElement(type: string, tag: string, setup: string[] = []): string[] {
  return [
    "",
    "/**",
    ` * \`<test-classes-${tag}>\`:  a ${tag}, drawn in its own element, e.g. by \`draw the ${tag}\`.`,
    " * - The page defines its tag with this class:  `core.useElement()`, below.",
    ` * - Its attributes are its ${tag}'s properties;  its methods call its ${tag}'s.`,
    ` * - What every view's element does, e.g. drawing its ${tag}, is \`SpellElement\`'s.`,
    " */",
    `export class ${type}Element extends SpellElement<${type}> {`,
    `  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-${tag}", "${tag}", [])`,
    ...setup,
    "}",
    `core.useElement(${type}, ${type}Element)`
  ]
}

/** A view type's class, `class Card extends View` with its element tag;  `members` inside it. */
function viewClass(type: string, superType: string, members: string[] = []): string[] {
  return [
    `export class ${type} extends ${superType} {`,
    ...members,
    '  static elementTag = core.defineElement(this, "test_classes")',
    "}"
  ]
}

////////////////
// ## Word rules:  Spanish's words for each thing, and what each form means (`Wording`)
////////////////

// A json document, for `create_type`'s `, hasta 1 MB`:  only it takes a size (epic `system-page` T62)
classesEs.addRule(Wording.specialize({ ruleName: "json_document", meanings: ["json_document"] }), {
  syntax: "((json_document:documento json|documento-json))"
})

// Which way a list's item moves, for `list_guard`:  `una pila puede soltar una carta si: ...` means `give_up`
classesEs.addRule(Wording.specialize({ ruleName: "take_or_give_up", meanings: ["take", "give_up"] }), {
  syntax: "((take:agregar|añadir|anadir|tomar)|(give_up:soltar|quitar|eliminar|ceder))"
})

// What a type's things may be, for `drag_and_drop`:  `se puede arrastrar`, `se puede soltar encima`
classesEs.addRule(Wording.specialize({ ruleName: "drag_or_drop", meanings: ["dragged", "dropped_on", "selected"] }), {
  syntax: "((dragged:arrastrar)|(dropped_on:soltar encima)|(selected:seleccionar))"
})

// When a list's drag handler runs, for `drag_handler`:  `cuando una carta se suelta sobre ella`;
// "sobre ella" understood, as English's "on it":  `cuando una carta se suelta` (epic `language` I100)
classesEs.addRule(
  Wording.specialize({ ruleName: "drag_moment", meanings: ["dragged_over", "dragged_out_of", "dropped_on"] }),
  {
    syntax:
      "((dragged_over:arrastra sobre)|(dragged_out_of:arrastra fuera de|arrastra fuera)|(dropped_on:suelta sobre|suelta))"
  }
)

// Sin esperar, for `items_reordered`:  `- sus elementos se pueden reordenar de inmediato`
classesEs.addRule(Wording.specialize({ ruleName: "right_away", meanings: ["immediately"] }), {
  syntax: "((immediately:de inmediato|inmediatamente|enseguida))"
})

// The same, as adjectives:  `es arrastrable`, `no es soltable`
classesEs.addRule(
  Wording.specialize({
    ruleName: "draggable_or_droppable",
    meanings: ["dragged", "dropped_on", "selected", "clicked"]
  }),
  {
    syntax: "((dragged:arrastrable)|(dropped_on:soltable)|(selected:seleccionable)|(clicked:pulsable))"
  }
)

// What starts a list's rule, for `list_guard`:  `cuando`, or the old `si`, which still works with a warning (Q42)
classesEs.addRule(Wording.specialize({ ruleName: "when_or_if", meanings: ["when", "if"] }), {
  syntax: "((when:cuando)|(if:si))"
})

// Which bound, for `must_rule`:  `debe tener al menos 3 letras`
classesEs.addRule(Wording.specialize({ ruleName: "at_least_or_at_most", meanings: ["at_least", "at_most"] }), {
  syntax: "((at_least:al menos|como mínimo|como minimo)|(at_most:como mucho|a lo sumo|como máximo|como maximo))"
})

// Which kind of text, for `must_rule` and `type_specifier_text_kind`:  `como una url`, `debe ser un email`
classesEs.addRule(Wording.specialize({ ruleName: "url_or_email", meanings: ["url", "email"] }), {
  syntax: "((url:url)|(email:email|correo electrónico|correo electronico|correo))"
})

// Which drawing a type writes, for `draw_it`:  `para dibujarlo` is `draw`, a list's `para dibujar cada elemento` is
// `draw_each_item`, and its `para dibujar su marcador`, what it shows while it's empty, `draw_its_placeholder` --
// Spanish fuses `it` into its verb, `dibujarlo` (`dibujarla` for a feminine type)
classesEs.addRule(
  Wording.specialize({ ruleName: "draw_method", meanings: ["draw", "draw_each_item", "draw_its_placeholder"] }),
  {
    syntax:
      "((draw:dibujarlo|dibujarla|dibujar (eso|ello))|(draw_each_item:dibujar cada elemento)|" +
      "(draw_its_placeholder:dibujar su marcador))"
  }
)

// el dibujo de una ranura, entre comillas (épica `elemental-spell` P5):
// `para "dibujar su frente":` -- las palabras antes del nombre de la ranura
classesEs.addRule(Wording.specialize({ ruleName: "draw_its_slot", meanings: ["draw_its_slot"] }), {
  syntax: "((draw_its_slot:dibujar su|dibujar el|dibujar la))"
})

classesEs.addRule(WithNestedStatements, {
  syntax: "(donde|con)? :",
  tests: [
    {
      // matched only:  its statement compiles, never this
      compileAs: "with_nested_statements",
      tests: [
        ["donde:", "donde :"],
        ["con:", "con :"],
        [":", ":"]
      ]
    }
  ]
})

// ... and `donde` with no colon (P10)
classesEs.addRule(WithNestedStatements, {
  syntax: "donde",
  tests: [{ compileAs: "with_nested_statements", tests: [["donde", "donde"]] }]
})

classesEs.addRule(CreateType, {
  syntax: `${A} {type:type_words} (alias {aka:singular_type})? es ${A} {superType:type} ${ABILITIES} (con {defaults:object_literal_properties})? ${HASTA} (, alias {aka:quoted_type})? {with_nested_statements}?`,
  tests: [
    {
      compileAs: "statement",
      tests: [
        ["una card es una cosa", "export class Card extends Thing {}"],
        ["un deck es una lista", "export class Deck extends List {}"],
        ["una bank account es una cosa", "export class BankAccount extends Thing {}"],
        ["una bank account alias account es una cosa", "export class BankAccount extends Thing {}"],
        [
          "una card es una vista",
          viewClass("Card", "View"),
          [...viewClass("Card", "View"), ...viewElement("Card", "card")]
        ],
        // a Spanish name:  its element is named from it, `<test-classes-carta>`, as English's `<test-classes-card>`
        [
          "una carta es una vista",
          viewClass("Carta", "View"),
          [...viewClass("Carta", "View"), ...viewElement("Carta", "carta")]
        ],
        // `una card es una vista reversible` gets the two sided view's own lines (epic `elemental-spell` P5):
        // see `parserTests/codeSpellGrows.test.ts`
        [
          "una home es una página",
          viewClass("Home", "Page"),
          [...viewClass("Home", "Page"), ...viewElement("Home", "home")]
        ],
        [
          "una pile es una lista visible",
          viewClass("Pile", "ViewableList"),
          [...viewClass("Pile", "ViewableList"), ...viewElement("Pile", "pile")]
        ]
      ]
    },
    {
      compileAs: "block",
      tests: [
        ["una card es una cosa donde:", "export class Card extends Thing {}"],
        ["una card es una cosa:", "export class Card extends Thing {}"],
        [
          ["una card es una cosa con:", "\t- tiene un rank como un número"],
          [
            "export class Card extends Thing {",
            "  // tiene un rank como un número",
            '  static { this.declareProp("rank", { type: "number" }) }',
            '  get rank() { return this.getProp("rank") }',
            '  set rank(value) { this.setProp("rank", value) }',
            "}"
          ],
          [
            "export class Card extends Thing {",
            "  // tiene un rank como un número",
            '  @prop({ type: "number" })',
            "  accessor rank!: number",
            "}"
          ]
        ]
      ]
    }
  ]
})

classesEs.addRule(CreateType, {
  syntax: `${A} {type:quoted_type} es ${A} {superType:type} ${ABILITIES} (con {defaults:object_literal_properties})? ${HASTA} (, alias {aka:quoted_type})? {with_nested_statements}?`,
  tests: [
    { compileAs: "statement", tests: [['una "card" es una cosa', "export class Card extends Thing {}"]] },
    { compileAs: "block", tests: [['una "card" es una cosa donde:', "export class Card extends Thing {}"]] },
    {
      // a json document's most:  its own, or 1 MB (epic `system-page` T62)
      compileAs: "statement",
      tests: [
        [
          'un "archivo de datos" es un documento json, hasta 2 KB',
          [
            "export class ArchivoDeDatos extends Thing {",
            "  static keepsEveryKey = true",
            "  static mostBytes = 2000",
            "}"
          ]
        ]
      ]
    },
    {
      // several abilities, a comma before each optional (epic `language` I112)
      compileAs: "block",
      tests: [
        [
          'una "carta" es una vista reversible arrastrable, pulsable donde:',
          [
            "export class Carta extends TwoSidedView {",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  static draggable = true",
            "",
            "  static clickable = true",
            "}"
          ],
          [
            "export class Carta extends TwoSidedView {",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  static draggable = true",
            "",
            "  static clickable = true",
            "}",
            "",
            "/**",
            " * `<test-classes-carta>`:  a carta, drawn in its own element, e.g. by `draw the carta`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its carta's properties;  its methods call its carta's.",
            " * - What every view's element does, e.g. drawing its carta, is `SpellElement`'s.",
            " */",
            "export class CartaElement extends SpellElement<Carta> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-carta", "carta", [])',
            "}",
            "core.useElement(Carta, CartaElement)"
          ]
        ],
        [
          'una "carta" es una vista reversible, arrastrable pulsable, alias "card" donde:',
          [
            "export class Carta extends TwoSidedView {",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  static draggable = true",
            "",
            "  static clickable = true",
            "}"
          ],
          [
            "export class Carta extends TwoSidedView {",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  static draggable = true",
            "",
            "  static clickable = true",
            "}",
            "",
            "/**",
            " * `<test-classes-carta>`:  a carta, drawn in its own element, e.g. by `draw the carta`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its carta's properties;  its methods call its carta's.",
            " * - What every view's element does, e.g. drawing its carta, is `SpellElement`'s.",
            " */",
            "export class CartaElement extends SpellElement<Carta> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-carta", "carta", [])',
            "}",
            "core.useElement(Carta, CartaElement)"
          ]
        ]
      ]
    },
    {
      compileAs: "block",
      tests: [
        {
          title: "el valor propio de un tipo para una propiedad de su clase",
          input: [
            'una "pila" es una cosa',
            '\tsu "disposición" es una de apilada o vertical',
            'una "columna" es una pila con disposición "vertical"'
          ],
          js: [
            "export class Pila extends Thing {",
            '  // su "disposición" es una de apilada o vertical',
            '  static Disposiciones = ["apilada", "vertical"]',
            '  static { this.declareProp("disposición", { oneOf: Pila.Disposiciones }) }',
            '  get disposición() { return this.getProp("disposición") }',
            '  set disposición(value) { this.setProp("disposición", value) }',
            "}",
            "export class Columna extends Pila {",
            "  get disposición() {",
            '    return "vertical"',
            "  }",
            "}"
          ],
          ts: [
            "export type Disposición = (typeof Pila.Disposiciones)[number]",
            "",
            "export class Pila extends Thing {",
            '  // su "disposición" es una de apilada o vertical',
            '  static Disposiciones = ["apilada", "vertical"] as const',
            "  @prop({ oneOf: () => Pila.Disposiciones })",
            "  accessor disposición!: Disposición",
            "}",
            "export class Columna extends Pila {",
            "  get disposición(): Disposición {",
            '    return "vertical"',
            "  }",
            "}"
          ]
        },
        {
          input: ['una "pila" es una cosa', 'una "columna" es una pila con ancho = 3'],
          js: [
            "export class Pila extends Thing {}",
            "/* PARSE ERROR: Una pila no tiene ancho:  la línea de un tipo solo da valores a lo que tiene su clase */"
          ]
        }
      ]
    }
  ]
})

// un tipo de medida y sus unidades (épica `language` P23):  `la longitud es una dimensión:`
classesEs.addRule(DefineDimension, {
  syntax: "(el|la)? {type:type_words} es una (dimensión|dimension) {with_nested_statements}?"
})

// el nombre de una unidad, y cada otro nombre que tiene:  `"centímetro", alias "cm"`
classesEs.addRule(UnitNames, { syntax: "[names:{name:text} (, alias)]" })

// la unidad base de una dimensión:  `- su base es "metro", alias "m"`
classesEs.addRule(DimensionBase, { syntax: "{type:subject_its} base es {unit:unit_names}" })

// sus otras unidades:  `- un "centímetro", alias "cm", es 1/100 m`;  `- un "fahrenheit", alias "°F", es 5/9 °C, empezando en 32`
classesEs.addRule(DimensionUnit, {
  syntax:
    "(un|una) {unit:unit_names} , es {top:number} (/ {bottom:number})? {of:unit_words} (, empezando en {start:number})?"
})

// el diseño de una página, en su línea (épica `mockup` T39):  `sistemas es una página, en el diseño sencillo`,
// `entrar es una página, sin diseño`;  luego si llena la ventana:
// `inicio es una página, llenando la ventana`
const PAGE_LAYOUT = "(, en el {layout:type_words}|, (no_layout:sin diseño))? (, (fills_window:llenando la ventana))?"

classesEs.addRule(CreateOneOfAKind, {
  syntax: `{type:type_words} es ${A} {superType:type} ${ABILITIES} (con {defaults:object_literal_properties})? (, alias {aka:quoted_type})? ${PAGE_LAYOUT} {with_nested_statements}?`,
  tests: [
    {
      compileAs: "statement",
      tests: [
        [
          "solitaire es una aplicación",
          [
            "export class Solitaire extends App {",
            '  static elementTag = core.defineElement(this, "test_classes", "App")',
            "}",
            "export const solitaire = new Solitaire()"
          ],
          [
            "export class Solitaire extends App {",
            '  static elementTag = core.defineElement(this, "test_classes", "App")',
            "}",
            "",
            "/**",
            " * `<test-classes-app>`:  a solitaire, drawn in its own element, e.g. by `draw the solitaire`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its solitaire's properties;  its methods call its solitaire's.",
            " * - What every view's element does, e.g. drawing its solitaire, is `SpellElement`'s.",
            " */",
            "export class SolitaireElement extends SpellElement<Solitaire> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-app", "solitaire", [])',
            "}",
            "core.useElement(Solitaire, SolitaireElement)",
            "export const solitaire = new Solitaire()"
          ]
        ],
        ["solitaire es una cosa", undefined]
      ]
    }
  ]
})

classesEs.addRule(CreateListType, {
  syntax: `crear un tipo (llamado|llamada|nombrado) {type} como ${A} lista ${OF} {instanceType:type}`,
  tests: [
    {
      compileAs: "statement",
      tests: [
        [
          "crear un tipo llamado hand como una lista de cartas",
          ["export class Hand extends List {", "  static instanceType = Carta", "}"],
          ["export class Hand extends List<Carta> {", "  static instanceType = Carta", "}"]
        ]
      ]
    }
  ]
})

classesEs.addRule(CreateListType, {
  syntax: `${A} {type:type_words} (alias {aka:singular_type})? es ${A} lista ${ABILITIES} ${OF} {instanceType:type} {with_nested_statements}?`,
  tests: [
    {
      compileAs: "statement",
      tests: [
        [
          "un deck es una lista de cartas",
          ["export class Deck extends List {", "  static instanceType = Carta", "}"],
          ["export class Deck extends List<Carta> {", "  static instanceType = Carta", "}"]
        ]
      ]
    },
    {
      compileAs: "block",
      tests: [
        [
          "un deck es una lista de cartas con:",
          ["export class Deck extends List {", "  static instanceType = Carta", "}"],
          ["export class Deck extends List<Carta> {", "  static instanceType = Carta", "}"]
        ]
      ]
    }
  ]
})

classesEs.addRule(CreateListType, {
  syntax: `${A} {type:quoted_type} es ${A} lista ${ABILITIES} ${OF} {instanceType:type} {with_nested_statements}?`,
  tests: [
    {
      compileAs: "statement",
      tests: [
        [
          'un "deck" es una lista de cartas',
          ["export class Deck extends List {", "  static instanceType = Carta", "}"],
          ["export class Deck extends List<Carta> {", "  static instanceType = Carta", "}"]
        ]
      ]
    },
    {
      compileAs: "block",
      tests: [
        [
          'un "deck" es una lista de cartas con:',
          ["export class Deck extends List {", "  static instanceType = Carta", "}"],
          ["export class Deck extends List<Carta> {", "  static instanceType = Carta", "}"]
        ]
      ]
    }
  ]
})

classesEs.addRule(ReopenType, {
  syntax: `${A} {type} {with_nested_statements}?`
})

classesEs.addRule(CreateViewableListType, {
  syntax: `${A} {type:type_words} (alias {aka:singular_type})? es ${A} lista visible ${ABILITIES} ${OF} {instanceType:type} {with_nested_statements}?`,
  tests: [
    {
      compileAs: "statement",
      tests: [
        [
          "una pile es una lista visible de cartas",
          viewClass("Pile", "ViewableList", ["  static instanceType = Carta"]),
          [
            ...viewClass("Pile", "ViewableList<Carta>", ["  static instanceType = Carta"]),
            ...viewElement("Pile", "pile")
          ]
        ]
      ]
    },
    {
      compileAs: "block",
      tests: [
        [
          "una pile es una lista visible de cartas con:",
          viewClass("Pile", "ViewableList", ["  static instanceType = Carta"]),
          [
            ...viewClass("Pile", "ViewableList<Carta>", ["  static instanceType = Carta"]),
            ...viewElement("Pile", "pile")
          ]
        ]
      ]
    }
  ]
})

// ... with its name quoted, as an outline names it:  `una "pila" es una lista visible de cartas donde:`
classesEs.addRule(CreateViewableListType, {
  syntax: `${A} {type:quoted_type} es ${A} lista visible ${ABILITIES} ${OF} {instanceType:type} {with_nested_statements}?`,
  tests: [
    {
      // its abilities after `visible`, a comma before each optional (epic `language` I112)
      compileAs: "block",
      tests: [
        [
          'una "pila" es una lista visible, soltable de cartas donde:',
          [
            "export class Pila extends ViewableList {",
            "  static instanceType = Carta",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  static droppable = true",
            "}"
          ],
          [
            "export class Pila extends ViewableList<Carta> {",
            "  static instanceType = Carta",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  static droppable = true",
            "}",
            "",
            "/**",
            " * `<test-classes-pila>`:  a pila, drawn in its own element, e.g. by `draw the pila`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its pila's properties;  its methods call its pila's.",
            " * - What every view's element does, e.g. drawing its pila, is `SpellElement`'s.",
            " */",
            "export class PilaElement extends SpellElement<Pila> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-pila", "pila", [])',
            "}",
            "core.useElement(Pila, PilaElement)"
          ]
        ],
        [
          'una "pila" es una lista visible soltable de cartas donde:',
          [
            "export class Pila extends ViewableList {",
            "  static instanceType = Carta",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  static droppable = true",
            "}"
          ],
          [
            "export class Pila extends ViewableList<Carta> {",
            "  static instanceType = Carta",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  static droppable = true",
            "}",
            "",
            "/**",
            " * `<test-classes-pila>`:  a pila, drawn in its own element, e.g. by `draw the pila`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its pila's properties;  its methods call its pila's.",
            " * - What every view's element does, e.g. drawing its pila, is `SpellElement`'s.",
            " */",
            "export class PilaElement extends SpellElement<Pila> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-pila", "pila", [])',
            "}",
            "core.useElement(Pila, PilaElement)"
          ]
        ],
        [
          'una "pila" es una lista visible, soltable, seleccionable de cartas donde:',
          [
            "export class Pila extends ViewableList {",
            "  static instanceType = Carta",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  static droppable = true",
            "",
            "  static selectable = true",
            "}"
          ],
          [
            "export class Pila extends ViewableList<Carta> {",
            "  static instanceType = Carta",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  static droppable = true",
            "",
            "  static selectable = true",
            "}",
            "",
            "/**",
            " * `<test-classes-pila>`:  a pila, drawn in its own element, e.g. by `draw the pila`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its pila's properties;  its methods call its pila's.",
            " * - What every view's element does, e.g. drawing its pila, is `SpellElement`'s.",
            " */",
            "export class PilaElement extends SpellElement<Pila> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-pila", "pila", [])',
            "}",
            "core.useElement(Pila, PilaElement)"
          ]
        ]
      ]
    }
  ]
})

classesEs.addRule(CSSBlock, {
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          ["una card es una vista:", "\t<css>", "\t\t.red { color: crimson }", "\t</css>"],
          [
            "export class Card extends View {",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  static css = css`",
            "    .red { color: crimson }",
            "  `",
            "}"
          ],
          [
            "export class Card extends View {",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  static css = css`",
            "    .red { color: crimson }",
            "  `",
            "}",
            "",
            "/**",
            " * `<test-classes-card>`:  a card, drawn in its own element, e.g. by `draw the card`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its card's properties;  its methods call its card's.",
            " * - What every view's element does, e.g. drawing its card, is `SpellElement`'s.",
            " */",
            "export class CardElement extends SpellElement<Card> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-card", "card", [])',
            "  @E.protoMerged static elementSetup = {",
            '    styleSheets: { "test-classes-card": Card.css }',
            "  } satisfies Partial<E.ElementSetup>",
            "}",
            "core.useElement(Card, CardElement)"
          ]
        ]
      ]
    }
  ]
})

classesEs.addRule(MarkdownDescription, {
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          ["una card es una cosa:", "\t<markdown>", "\t\tUna carta:  **{rank}** de *suit*.", "\t</markdown>"],
          ["export class Card extends Thing {", '  static description = "Una carta:  **{rank}** de *suit*."', "}"]
        ],
        // las historias de una página (épica `mockup` P6):  su `static stories`
        [
          ["una card es una cosa:", "\t<stories>", '\t\t<historia "H1">repartir una carta</historia>', "\t</stories>"],
          [
            "export class Card extends Thing {",
            '  static stories = "<historia \\"H1\\">repartir una carta</historia>"',
            "}"
          ]
        ],
        // not in an outline:  says where it goes
        [
          ["<markdown>", "\tHola", "</markdown>"],
          "/* PARSE ERROR: Un bloque <markdown> va en el esquema de un tipo, como su descripción, o en un dibujo:  devolver <markdown>...</markdown> */"
        ]
      ]
    }
  ]
})

classesEs.addRule(BelongsToOne, {
  syntax: `${A} {type} pertenece a ${A} {list:type}`,
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse(
          ["una carta es una cosa", "una pile es una lista de cartas", "un bag es una lista de things"].join("\n"),
          "block"
        )
      },
      tests: [
        [
          "una carta pertenece a una pile",
          [
            'Object.defineProperty(Carta.prototype, "pile", {',
            "  get() {",
            "    return Pile.ownerOf(this)",
            "  },",
            "  configurable: true",
            "})",
            'Object.defineProperty(Carta.prototype, "últimaPile", {',
            "  get() {",
            "    return Pile.lastOwnerOf(this)",
            "  },",
            "  configurable: true",
            "})",
            "Pile.exclusive = true"
          ],
          [
            "export interface Carta { readonly pile: Pile }",
            'Object.defineProperty(Carta.prototype, "pile", {',
            "  get(this: Carta) {",
            "    return Pile.ownerOf(this)!",
            "  },",
            "  configurable: true",
            "})",
            "export interface Carta { readonly últimaPile: any /* spell: type unknown */ }",
            'Object.defineProperty(Carta.prototype, "últimaPile", {',
            "  get(this: Carta) {",
            "    return Pile.lastOwnerOf(this)",
            "  },",
            "  configurable: true",
            "})",
            "Pile.exclusive = true"
          ]
        ],
        {
          title: "a built-in item type:  no member, it'd go on a type every project shares",
          input: "una cosa pertenece a un bag",
          js: "Bag.exclusive = true"
        },
        {
          title: "both types MUST be declared above",
          input: "una carta pertenece a una hand",
          js: '/* PARSE ERROR: Todavía no se puede decir "una carta pertenece a una hand":  declara "un hand es una lista de cartas" antes */'
        },
        {
          title: "the list type MUST be a list of the project's",
          input: ["una carta pertenece a una lista", "una carta pertenece a una carta"],
          js: [
            '/* PARSE ERROR: No se puede decir "una carta pertenece a una lista":  cada lista tendría una carta una sola vez */',
            '/* PARSE ERROR: No se puede decir "una carta pertenece a una carta":  una carta no es una lista */'
          ]
        }
      ]
    }
  ]
})

// in an outline body:  `- él pertenece a un mazo` -- Spanish leaves `it` out, so `subject_it` matches nothing
classesEs.addRule(BelongsToOne, { syntax: `{type:subject_it} pertenece a ${A} {list:type}` })

// ... and with the subject left out (P8):  `- pertenece a una pila`
classesEs.addRule(BelongsToOne, { syntax: `{type:subject_implied} pertenece a ${A} {list:type}` })

classesEs.addRule(CanBelongToMany, {
  syntax: `${A} {type:known_type} puede pertenecer a (muchos|muchas) {list:known_type}`,
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse(["una card es una cosa", "una pila es una lista de cards"].join("\n"), "block")
      },
      tests: [["una card puede pertenecer a muchas pilas", ""]]
    }
  ]
})

// `una carta se puede arrastrar`, `una pila se puede soltar encima`:  English's `can be dragged`, `can be dropped on`
classesEs.addRule(OLD_ABILITY_WORDS, {
  syntax: `${A} {type:known_type} se puede {what:drag_or_drop}`,
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse(["una carta es una vista", "una pila es una lista visible de cartas"].join("\n"), "block")
      },
      tests: [
        ["una carta se puede arrastrar", "Carta.draggable = true"],
        ["una pila se puede soltar encima", "Pila.droppable = true"],
        ["una carta se puede seleccionar", "Carta.selectable = true"]
      ]
    }
  ]
})

classesEs.addRule(DragAndDrop, {
  syntax: `${A} {type:known_type} {is:is_or_is_not} {what:draggable_or_droppable}`,
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse(["una carta es una vista", "una pila es una lista visible de cartas"].join("\n"), "block")
      },
      tests: [
        ["una carta es arrastrable", "Carta.draggable = true"],
        ["una pila no es soltable", "Pila.droppable = false"],
        ["una carta es pulsable", "Carta.clickable = true"]
      ]
    }
  ]
})

// con una condición:  `una carta es pulsable cuando está boca abajo`
classesEs.addRule(DragAndDrop, {
  syntax: `${A} {type:known_type} {is:is_or_is_not} {what:draggable_or_droppable} ${ABILITY_CONDITION_ES}`,
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse(["una carta es una vista", "una carta tiene un rango como un número"].join("\n"), "block")
      },
      tests: [
        [
          "una carta es pulsable cuando su rango es 1",
          [
            'Object.defineProperty(Carta.prototype, "clickableWhen", {',
            "  get() {",
            "    return this.rango === 1",
            "  },",
            "  configurable: true",
            "})",
            "Carta.clickable = true"
          ],
          [
            "export interface Carta { readonly clickableWhen: boolean }",
            'Object.defineProperty(Carta.prototype, "clickableWhen", {',
            "  get(this: Carta) {",
            "    return this.rango === 1",
            "  },",
            "  configurable: true",
            "})",
            "Carta.clickable = true"
          ]
        ]
      ]
    }
  ]
})

// in a list type's outline body:  `- cuando una carta se suelta sobre ella:`
classesEs.addRule(DragHandler, {
  syntax: "cuando (un|una) {item:type} se {moment:drag_moment} (él|ella|ello)? (:|,)? {statement_body}?"
})
// sin artículo, un tipo que conoce (épica `debut` P27, Q47):  `- al carta se suelta:`, "sobre ella" se entiende
classesEs.addRule(DragHandler, {
  syntax: "(al|cuando) {item:known_type} se? {moment:drag_moment} (él|ella|ello)? (:|,)? {statement_body}?"
})
classesEs.addRule(DragHandler, {
  syntax: "cuando algo se {moment:drag_moment} (él|ella|ello)? (:|,)? {statement_body}?"
})
classesEs.addRule(DragHandler, {
  syntax: "mientras (un|una) {item:type} se {over:drag_moment} (él|ella|ello) (:|,)? {statement_body}?"
})
classesEs.addRule(DragHandler, {
  syntax: "mientras {item:known_type} se? {over:drag_moment} (él|ella|ello)? (:|,)? {statement_body}?"
})
classesEs.addRule(DragHandler, {
  syntax: "mientras algo se {over:drag_moment} (él|ella|ello) (:|,)? {statement_body}?"
})
// `- sus elementos se pueden reordenar`:  English's `- its items can be reordered`
classesEs.addRule(ItemsReordered, {
  syntax:
    "{type:subject_its} elementos se pueden reordenar (después de {seconds:number} (segundo|segundos)|{now:right_away})?"
})

for (const subject of ["subject_it", "subject_implied"]) {
  classesEs.addRule(OLD_ABILITY_WORDS, { syntax: `{type:${subject}} se puede {what:drag_or_drop}` })
  classesEs.addRule(DragAndDrop, {
    syntax: `{type:${subject}} {is:is_or_is_not} {what:draggable_or_droppable}`
  })
  classesEs.addRule(DragAndDrop, {
    syntax: `{type:${subject}} {is:is_or_is_not} {what:draggable_or_droppable} ${ABILITY_CONDITION_ES}`
  })
}
classesEs.addRule(DragAndDrop, { syntax: `{type:subject_implied} {what:draggable_or_droppable}` })
classesEs.addRule(DragAndDrop, {
  syntax: `{type:subject_implied} {what:draggable_or_droppable} ${ABILITY_CONDITION_ES}`
})

classesEs.addRule(SavedInline, {
  syntax: `${A} {type:known_type} se guarda dentro`,
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse(["un dated-event es una cosa", "una card es una vista"].join("\n"), "block")
      },
      tests: [
        ["un dated-event se guarda dentro", "DatedEvent.savedInline = true"],
        {
          title: "a view too:  saved inside, as every thing is by default",
          input: "una card se guarda dentro",
          js: "Card.savedInline = true"
        },
        {
          title: "not a built-in type:  every project shares it",
          input: "una cosa se guarda dentro",
          js: "/* PARSE ERROR: No se puede guardar el tipo cosa dentro:  viene incorporado, y todos los proyectos lo comparten */"
        }
      ]
    }
  ]
})

// in an outline body:  `- se guarda dentro`
classesEs.addRule(SavedInline, { syntax: "{type:subject_it} se guarda dentro" })

classesEs.addRule(SavedInline, { syntax: "{type:subject_implied} se guarda dentro" })

classesEs.addRule(SavedInFile, {
  syntax: `${A} {type:known_type} se guarda en su propio archivo`,
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse("una person es una cosa", "block")
      },
      tests: [
        ["una person se guarda en su propio archivo", "Person.savedInFile = true"],
        {
          title: "not a built-in type:  every project shares it",
          input: "una cosa se guarda en su propio archivo",
          js: "/* PARSE ERROR: No se puede guardar el tipo cosa en su propio archivo:  viene incorporado, y todos los proyectos lo comparten */"
        }
      ]
    }
  ]
})

// in an outline body:  `- se guarda en su propio archivo`
classesEs.addRule(SavedInFile, { syntax: "{type:subject_it} se guarda en su propio archivo" })

classesEs.addRule(SavedInFile, { syntax: "{type:subject_implied} se guarda en su propio archivo" })

classesEs.addRule(PublishedAs, {
  syntax: `${A} {type:known_type} se publica como {name:text}`,
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse("un status es una cosa", "block")
      },
      tests: [
        ['un status se publica como "xyz.statusphere.status"', 'Status.publishedAs = "xyz.statusphere.status"'],
        {
          title: "not a built-in type:  every project shares it",
          input: 'una cosa se publica como "com.example.thing"',
          js: "/* PARSE ERROR: No se pueden publicar los registros del tipo cosa:  viene incorporado, y todos los proyectos lo comparten */"
        }
      ]
    }
  ]
})

classesEs.addRule(PublishedAs, {
  syntax: `${A} {type:known_type} se publica`,
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse("una receta es una cosa", "block")
      },
      tests: [["una receta se publica", "Receta.publishedAs = true"]]
    }
  ]
})

// in an outline body:  `- se publica como "xyz.statusphere.status"`
classesEs.addRule(PublishedAs, { syntax: "{type:subject_it} se publica como {name:text}" })

classesEs.addRule(PublishedAs, { syntax: "{type:subject_implied} se publica como {name:text}" })

classesEs.addRule(PublishedAs, { syntax: "{type:subject_it} se publica" })

classesEs.addRule(PublishedAs, { syntax: "{type:subject_implied} se publica" })

classesEs.addRule(VersionStep, {
  syntax: `${A} {type:known_type} (versión|version) {version:number} renombra {from:identifier} (a|como) {to:identifier}`,
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse("una person es una cosa", "block")
      },
      tests: [
        ["una person versión 2 renombra name a names", 'Person.v2RenamesName = "names"'],
        ["una person version 4 renombra nick-name a nickname", 'Person.v4RenamesNickName = "nickname"'],
        {
          title: "a version step starts at version 2",
          input: "una person versión 1 renombra name a names",
          js: "/* PARSE ERROR: Un paso de versión empieza en la versión 2:  un archivo sin versión es la versión 1 */"
        }
      ]
    }
  ]
})

classesEs.addRule(VersionStep, {
  syntax: `${A} {type:known_type} (versión|version) {version:number} (drops:quita|elimina|descarta) {from:identifier}`,
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse("una person es una cosa", "block")
      },
      tests: [["una person versión 3 quita nickname", "Person.v3DropsNickname = true"]]
    }
  ]
})

classesEs.addRule(UpgradeMethod, {
  syntax: `para actualizar \\( ${A} {type:known_type} \\) a la? (versión|version) {version:number} :? {statement_body}?`,
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse(["una person es una cosa", "una person tiene un name como texto"].join("\n"), "block")
      },
      tests: [
        [
          'para actualizar (una person) a la versión 4: poner su name a "x"',
          ["Person.prototype.upgradeToVersion4 = function () {", '  this.name = "x"', "}"],
          [
            "export interface Person { upgradeToVersion4(): undefined }",
            "Person.prototype.upgradeToVersion4 = function (this: Person) {",
            '  this.name = "x"',
            "}"
          ]
        ],
        {
          title: "an upgrade starts at version 2",
          input: 'para actualizar (una person) a la versión 1: poner su name a "x"',
          js: "/* PARSE ERROR: Una actualización empieza en la versión 2:  un archivo sin versión es la versión 1 */"
        }
      ]
    }
  ]
})

classesEs.addRule(ListGuard, {
  syntax: `${A} {type:known_type} ${CAN_MOVE}`,
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse(["una carta es una cosa", "una pile es una lista de cartas"].join("\n"), "block")
      },
      tests: [
        [
          "una pile puede tomar una carta cuando: la pile está vacía",
          ["Pile.prototype.canTake = function (carta) {", "  return this.isEmpty", "}"],
          [
            "export interface Pile { canTake(carta: Carta): boolean }",
            "Pile.prototype.canTake = function (this: Pile, carta: Carta) {",
            "  return this.isEmpty",
            "}"
          ]
        ],
        {
          title: "an indented body, `la pile` and `la carta`",
          input: [
            "una pile puede agregar una carta si:",
            "\tsi la pile está vacía devolver sí",
            "\tdevolver la carta no es la última carta de la pile"
          ],
          js: [
            "Pile.prototype.canTake = function (carta) {",
            "  if (this.isEmpty) return true",
            "  return carta !== this.lastItem",
            "}"
          ],
          ts: [
            "export interface Pile { canTake(carta: Carta): boolean }",
            "Pile.prototype.canTake = function (this: Pile, carta: Carta) {",
            "  if (this.isEmpty) return true",
            "  return carta !== this.lastItem",
            "}"
          ]
        },
        [
          "una pile puede agregar una carta si: no",
          ["Pile.prototype.canTake = function (carta) {", "  return false", "}"],
          [
            "export interface Pile { canTake(carta: Carta): boolean }",
            "Pile.prototype.canTake = function (this: Pile, carta: Carta) {",
            "  return false",
            "}"
          ]
        ],
        [
          "una pile puede ceder una carta si: la carta es su última carta",
          ["Pile.prototype.canGiveUp = function (carta) {", "  return carta === this.lastItem", "}"],
          [
            "export interface Pile { canGiveUp(carta: Carta): boolean }",
            "Pile.prototype.canGiveUp = function (this: Pile, carta: Carta) {",
            "  return carta === this.lastItem",
            "}"
          ]
        ],
        [
          "una pile puede soltar una carta si: sí",
          ["Pile.prototype.canGiveUp = function (carta) {", "  return true", "}"],
          [
            "export interface Pile { canGiveUp(carta: Carta): boolean }",
            "Pile.prototype.canGiveUp = function (this: Pile, carta: Carta) {",
            "  return true",
            "}"
          ]
        ]
      ]
    }
  ]
})

classesEs.addRule(ListGuard, {
  syntax: `${A} {type:known_type} ${CAN_NEVER_MOVE}`,
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse(["una carta es una cosa", "una pile es una lista de cartas"].join("\n"), "block")
      },
      tests: [
        [
          "una pile nunca puede soltar una carta",
          ["Pile.prototype.canGiveUp = function (carta) {", "  return false", "}"],
          [
            "export interface Pile { canGiveUp(carta: Carta): boolean }",
            "Pile.prototype.canGiveUp = function (this: Pile, carta: Carta) {",
            "  return false",
            "}"
          ]
        ],
        [
          "una pile no puede nunca tomar una carta",
          ["Pile.prototype.canTake = function (carta) {", "  return false", "}"],
          [
            "export interface Pile { canTake(carta: Carta): boolean }",
            "Pile.prototype.canTake = function (this: Pile, carta: Carta) {",
            "  return false",
            "}"
          ]
        ]
      ]
    }
  ]
})

// in a list type's outline body:  `- puede tomar una carta si: ...`, `- nunca puede soltar una carta`
for (const subject of ["subject_it", "subject_implied"]) {
  for (const guard of [CAN_MOVE, CAN_NEVER_MOVE]) {
    classesEs.addRule(ListGuard, { syntax: `{type:${subject}} ${guard}` })
  }
}
// las formas cortas:  `- sus cartas son arrastrables cuando la carta está boca arriba`, `- soltable cuando ...`
classesEs.addRule(ListGuard.specialize({ shortFor: "give_up" }), {
  syntax: "{type:subject_its} {item:plural_type} son arrastrables cuando :? {expression_body}"
})
classesEs.addRule(ListGuard.specialize({ shortFor: "take" }), {
  syntax: "{type:subject_implied} soltable cuando :? {expression_body}"
})
classesEs.addRule(ListGuard.specialize({ shortFor: "take" }), {
  syntax: "{type:subject_it} es soltable cuando :? {expression_body}"
})
// `<soltable cuando>`'s twin, `- es soltable cuando:`:  Spanish leaves `it` out, so `subject_it` matches nothing (T52)
classesEs.addRule(ListGuard.specialize({ shortFor: "take" }), {
  syntax: "{type:subject_implied} es soltable cuando :? {expression_body}"
})

classesEs.addRule(NewThing, {
  syntax: `${A} (nuevo|nueva) {type:known_type} ((con|donde|cuyo|cuya|cuyos|cuyas) {props:object_literal_properties})?`,
  tests: [
    {
      title: "creates normal types",
      compileAs: "expression",
      tests: [
        [`una nueva cosa`, `new Thing()`],
        [`una nueva Thing con x = 1, b = sí`, `new Thing({ x: 1, b: true })`]
      ]
    },
    {
      title: "creates base types",
      compileAs: "expression",
      tests: [
        ["un nuevo Object", "new Object()"],
        ["un nuevo object con x = 1, b = sí", "new Object({ x: 1, b: true })"]
      ]
    },
    {
      title: "una propiedad nombrada sola toma la variable de su nombre, salvo un sí o no (épica `language` T121)",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            'una "carta" es una cosa',
            '\tsu "rango" es un número',
            '\tsu "palo" es texto',
            '\tsu "boca arriba" es sí o no'
          ].join("\n"),
          "block"
        )
        scope.variables?.add("rango")
        scope.variables?.add("palo")
        scope.variables?.add("boca arriba")
      },
      tests: [
        ["una nueva carta con rango y palo", "new Carta({ rango: rango, palo: palo })"],
        [
          "una nueva carta con rango, palo y boca arriba",
          ["new Carta({", "  rango: rango,", "  palo: palo,", "  bocaArriba: true", "})"]
        ]
      ]
    }
  ]
})

classesEs.addRule(NewList, {
  syntax: `${A} (nuevo|nueva) (lista|List) ${OF} {instanceType:type}? {items:dashed_list}?`,
  tests: [
    {
      compileAs: "expression",
      tests: [
        [`una nueva lista`, `new List()`],
        [`una nueva List`, `new List()`],
        [
          `una nueva lista de objects`,
          `new List({ instanceType: "Object" })`,
          'new List<Object>({ instanceType: "Object" })'
        ],
        [
          `una nueva lista de números`,
          `new List({ instanceType: "number" })`,
          'new List<number>({ instanceType: "number" })'
        ],
        [`una nueva lista de Todos`, `new List({ instanceType: "Todo" })`, 'new List<Todo>({ instanceType: "Todo" })']
      ]
    }
  ]
})

classesEs.addRule(CreateThing, {
  syntax: `crear ${A} (nuevo|nueva)? {type:known_type} ((con|donde|cuyo|cuya|cuyos|cuyas) {props:object_literal_properties})?`,
  tests: [
    {
      title: "creates normal objects properly",
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        scope.types?.add("Thing")
      },
      tests: [
        [`crear una Thing`, `new Thing()`],
        [`crear una Thing con x = 1, b = sí`, `new Thing({ x: 1, b: true })`],
        // `nueva` may be said:  `crear una nueva tarea con título = "Compras"` (epic `spanish` P28)
        [`crear una nueva Thing con x = 1`, "new Thing({ x: 1 })"]
      ]
    },
    {
      title:
        "una propiedad nombrada sola toma la variable de su nombre, como con `una nueva ...` (épica `language` J159)",
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            'una "carta" es una cosa',
            '\tsu "rango" es un número',
            '\tsu "palo" es texto',
            '\tsu "boca arriba" es sí o no'
          ].join("\n"),
          "block"
        )
        scope.variables?.add("rango")
        scope.variables?.add("palo")
        scope.variables?.add("boca arriba")
      },
      tests: [
        ["crear una carta con rango y palo", "new Carta({ rango: rango, palo: palo })"],
        [
          "crear una nueva carta con rango, palo y boca arriba",
          ["new Carta({", "  rango: rango,", "  palo: palo,", "  bocaArriba: true", "})"]
        ]
      ]
    },
    {
      title: "creates base types",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.types?.add("Object")
        scope.types?.add("List")
      },
      tests: [
        ["crear un object", "new Object()"],
        ["crear un object con x = 1, b = sí", "new Object({ x: 1, b: true })"],
        ["crear una List", "new List()"],
        ["crear una lista", "new List()"]
      ]
    }
  ]
})

classesEs.addRule(TypeSpecifierEnum, {
  syntax: "como (o bien|uno de|una de) {enumeration:identifier_list}",
  tests: [
    {
      tests: [
        ["como o bien red o black", '["red", "black"]'],
        ["como uno de clubs, diamonds, hearts, spades", '["clubs", "diamonds", "hearts", "spades"]']
      ]
    }
  ]
})

classesEs.addRule(TypeSpecifierDatatype, {
  syntax: `como ${A}? {datatype:singular_type}`,
  tests: [
    {
      tests: [
        ["como un número", "number"],
        ["como un automobile", "Automobile"]
      ]
    }
  ]
})

classesEs.addRule(TypeSpecifierInstance, {
  syntax: "como ({new_list}|{new_thing})",
  tests: [
    {
      tests: [
        ["como una nueva cosa", "new Thing()"],
        ["como una nueva cosa con x=1, b = verdadero", "new Thing({ x: 1, b: true })"],
        [
          "como una nueva lista de números",
          'new List({ instanceType: "number" })',
          'new List<number>({ instanceType: "number" })'
        ]
      ]
    }
  ]
})

classesEs.addRule(TypeSpecifierYesOrNo, {
  syntax: "como (o bien)? ((sí|si) o no|verdadero o falso)",
  tests: [{ tests: [["como sí o no", "choice"]] }]
})

// Spanish's own:  the values alone, `como arriba o abajo` -- English always says `as either` or `as one of`.
// After `type_specifier_datatype`, so one word, `como texto`, ties and stays a type.
classesEs.addRule(TypeSpecifierEnum, {
  syntax: "como {enumeration:identifier_list}",
  tests: [{ tests: [["como up o down", '["up", "down"]']] }]
})

classesEs.addRule(ClassMember, {
  syntax: `{member:member_words} ${OF} {type:known_type}`,
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            "una card es una cosa",
            "una card tiene un palo como uno de tréboles, diamantes",
            "una cuenta-bancaria es una cosa",
            "una cuenta-bancaria tiene un tipo-de-cuenta como uno de ahorro, corriente"
          ].join("\n"),
          "block"
        )
      },
      tests: [
        ["palos de card", "Card.Palos"],
        ["Palos de Card", "Card.Palos"],
        // Spanish words, which Spanish's inflector makes plural:  `tipo-de-cuenta` => `tipos-de-cuenta`
        ["tipos-de-cuenta de cuenta-bancaria", "CuentaBancaria.TiposDeCuenta"],
        { title: "not a class variable", input: "rangos de card", js: undefined }
      ]
    }
  ]
})

classesEs.addRule(DefinePropertyHas, {
  syntax: `${A} {type:singular_type} tiene (un|una|unos|unas|una propiedad)? {property:member_words} {specifier:type_specifier}? ${RULES}`,
  tests: [
    {
      compileAs: "block",
      tests: [
        // a plural property, its article agreeing:  `unas` (epic `spanish` P28)
        // a type whose first word says it's one, written dashed or in camelCase:  a manager of tasks (epic `spanish` P28)
        [
          "un gestor-tareas tiene un nombre como texto",
          [
            "// un gestor-tareas tiene un nombre como texto",
            'GestorTareas.declareProp("nombre", { type: "text" })',
            'Object.defineProperty(GestorTareas.prototype, "nombre", {',
            '  get() { return this.getProp("nombre") },',
            '  set(value) { this.setProp("nombre", value) },',
            "  configurable: true",
            "})"
          ],
          [
            "export interface GestorTareas { nombre: string }",
            "// un gestor-tareas tiene un nombre como texto",
            'GestorTareas.declareProp("nombre", { type: "text" })',
            'Object.defineProperty(GestorTareas.prototype, "nombre", {',
            '  get(this: GestorTareas): string { return this.getProp("nombre") as string },',
            '  set(this: GestorTareas, value: string) { this.setProp("nombre", value) },',
            "  configurable: true",
            "})"
          ]
        ],
        [
          "un gestorTareas tiene un nombre como texto",
          [
            "// un gestorTareas tiene un nombre como texto",
            'GestorTareas.declareProp("nombre", { type: "text" })',
            'Object.defineProperty(GestorTareas.prototype, "nombre", {',
            '  get() { return this.getProp("nombre") },',
            '  set(value) { this.setProp("nombre", value) },',
            "  configurable: true",
            "})"
          ],
          [
            "export interface GestorTareas { nombre: string }",
            "// un gestorTareas tiene un nombre como texto",
            'GestorTareas.declareProp("nombre", { type: "text" })',
            'Object.defineProperty(GestorTareas.prototype, "nombre", {',
            '  get(this: GestorTareas): string { return this.getProp("nombre") as string },',
            '  set(this: GestorTareas, value: string) { this.setProp("nombre", value) },',
            "  configurable: true",
            "})"
          ]
        ],
        [
          "un player tiene unas notas como texto",
          [
            "// un player tiene unas notas como texto",
            'Player.declareProp("notas", { type: "text" })',
            'Object.defineProperty(Player.prototype, "notas", {',
            '  get() { return this.getProp("notas") },',
            '  set(value) { this.setProp("notas", value) },',
            "  configurable: true",
            "})"
          ],
          [
            "export interface Player { notas: string }",
            "// un player tiene unas notas como texto",
            'Player.declareProp("notas", { type: "text" })',
            'Object.defineProperty(Player.prototype, "notas", {',
            '  get(this: Player): string { return this.getProp("notas") as string },',
            '  set(this: Player, value: string) { this.setProp("notas", value) },',
            "  configurable: true",
            "})"
          ]
        ],
        [
          "un player tiene un name como texto",
          [
            "// un player tiene un name como texto",
            'Player.declareProp("name", { type: "text" })',
            'Object.defineProperty(Player.prototype, "name", {',
            '  get() { return this.getProp("name") },',
            '  set(value) { this.setProp("name", value) },',
            "  configurable: true",
            "})"
          ],
          [
            "export interface Player { name: string }",
            "// un player tiene un name como texto",
            'Player.declareProp("name", { type: "text" })',
            'Object.defineProperty(Player.prototype, "name", {',
            '  get(this: Player): string { return this.getProp("name") as string },',
            '  set(this: Player, value: string) { this.setProp("name", value) },',
            "  configurable: true",
            "})"
          ]
        ]
      ]
    },
    {
      title: "declares type's enumeration and property",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            "una card es una cosa",
            "una card tiene un palo como uno de tréboles, diamantes, corazones o espadas",
            "card = una nueva card"
          ].join("\n"),
          "block"
        )
      },
      compileAs: "statement",
      tests: [
        // every way to reach an enumeration names its class variable
        ["imprimir Palos de Card", "core.console.log(Card.Palos)"],
        ["imprimir palos de card", "core.console.log(Card.Palos)"],
        ["imprimir el palo de la card está en palos de card", "core.console.log(core.includes(Card.Palos, card.palo))"],
        ["imprimir el palo de la card", "core.console.log(card.palo)"],
        ["imprimir los palos de la card", "core.console.log(Card.Palos)"],
        // a card is one thing, not a list:  so not how many `palos` it holds, but how many it can be
        ["imprimir el número de palos de card", "core.console.log(core.itemCountOf(Card.Palos))"]
      ]
    },
    {
      title: "an enumeration through `sus`, and on a dashed type",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            "una card es una cosa",
            "una card tiene un palo como uno de tréboles, diamantes, corazones o espadas",
            "una cuenta-bancaria es una cosa",
            "una cuenta-bancaria tiene un tipo-de-cuenta como uno de ahorro o corriente"
          ].join("\n"),
          "block"
        )
      },
      compileAs: "block",
      tests: [
        [
          ["obtener una nueva card", "imprimir sus palos"],
          ["const it = new Card()", "core.console.log(Card.Palos)"]
        ],
        ["imprimir tipos-de-cuenta de cuenta-bancaria", "core.console.log(CuentaBancaria.TiposDeCuenta)"]
      ]
    },
    {
      title:
        "every thing has an `id`, built in;  a type whose data has one of its own keeps it apart, `spell id` still Spell's (epic `data` P54)",
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.compile(["una person es una cosa", "un club es una lista de persons"].join("\n"), "block")
      },
      tests: [
        {
          input: ["una person tiene un tipo como texto", "person = una nueva person", "imprimir el tipo de la person"],
          js: [
            "// una person tiene un tipo como texto",
            'Person.declareProp("tipo", { type: "text" })',
            'Object.defineProperty(Person.prototype, "tipo", {',
            '  get() { return this.getProp("tipo") },',
            '  set(value) { this.setProp("tipo", value) },',
            "  configurable: true",
            "})",
            "export const person = new Person()",
            "core.console.log(person.tipo)"
          ],
          ts: [
            "export interface Person { tipo: string }",
            "// una person tiene un tipo como texto",
            'Person.declareProp("tipo", { type: "text" })',
            'Object.defineProperty(Person.prototype, "tipo", {',
            '  get(this: Person): string { return this.getProp("tipo") as string },',
            '  set(this: Person, value: string) { this.setProp("tipo", value) },',
            "  configurable: true",
            "})",
            "export const person = new Person()",
            "core.console.log(person.tipo)"
          ]
        },
        {
          input: [
            "person = una nueva person",
            "imprimir el tipo de encanto de la person",
            "imprimir el id de encanto de la person"
          ],
          js: [
            "export const person = new Person()",
            "core.console.log(person.spellType)",
            "core.console.log(person.id)"
          ]
        },
        {
          input: [
            "una person tiene un id como número",
            "person = una nueva person",
            "imprimir el id de la person",
            "imprimir el id de encanto de la person"
          ],
          js: [
            "// una person tiene un id como número",
            'Person.declareProp("idField", { type: "number", storedAs: "id" })',
            'Object.defineProperty(Person.prototype, "idField", {',
            '  get() { return this.getProp("idField") },',
            '  set(value) { this.setProp("idField", value) },',
            "  configurable: true",
            "})",
            "export const person = new Person()",
            "core.console.log(person.idField)",
            "core.console.log(person.id)"
          ],
          ts: [
            "export interface Person { idField: number }",
            "// una person tiene un id como número",
            'Person.declareProp("idField", { type: "number", storedAs: "id" })',
            'Object.defineProperty(Person.prototype, "idField", {',
            '  get(this: Person): number { return this.getProp("idField") as number },',
            '  set(this: Person, value: number) { this.setProp("idField", value) },',
            "  configurable: true",
            "})",
            "export const person = new Person()",
            "core.console.log(person.idField)",
            "core.console.log(person.id)"
          ]
        },
        {
          input: "una person tiene un id como texto",
          js: [
            "// una person tiene un id como texto",
            'Person.declareProp("idField", { type: "text", storedAs: "id" })',
            'Object.defineProperty(Person.prototype, "idField", {',
            '  get() { return this.getProp("idField") },',
            '  set(value) { this.setProp("idField", value) },',
            "  configurable: true",
            "})"
          ],
          ts: [
            "export interface Person { idField: string }",
            "// una person tiene un id como texto",
            'Person.declareProp("idField", { type: "text", storedAs: "id" })',
            'Object.defineProperty(Person.prototype, "idField", {',
            '  get(this: Person): string { return this.getProp("idField") as string },',
            '  set(this: Person, value: string) { this.setProp("idField", value) },',
            "  configurable: true",
            "})"
          ]
        },
        {
          input: "un club tiene un id",
          js: [
            "// un club tiene un id",
            'Club.declareProp("idField", { storedAs: "id" })',
            'Object.defineProperty(Club.prototype, "idField", {',
            '  get() { return this.getProp("idField") },',
            '  set(value) { this.setProp("idField", value) },',
            "  configurable: true",
            "})"
          ],
          ts: [
            "export interface Club { idField: any /* spell: type unknown */ }",
            "// un club tiene un id",
            'Club.declareProp("idField", { storedAs: "id" })',
            'Object.defineProperty(Club.prototype, "idField", {',
            '  get(this: Club): any /* spell: type unknown */ { return this.getProp("idField") },',
            '  set(this: Club, value: any /* spell: type unknown */) { this.setProp("idField", value) },',
            "  configurable: true",
            "})"
          ]
        },
        {
          input: ["person = una nueva person", "imprimir el id de la person"],
          js: ["export const person = new Person()", "core.console.log(person.id)"]
        },
        {
          input: ["person = una nueva person", 'poner el id de la person a "owen"'],
          js: ["export const person = new Person()", 'person.id = "owen"']
        },
        {
          input: ["club = un nuevo club", "imprimir el id del club"],
          js: ["export const club = new Club()", "core.console.log(club.id)"]
        }
      ]
    },
    {
      title: "every list has a `name`, built in, which a type may still declare, as text (epic `spanish` P15)",
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.compile(["una carta es una cosa", "una pila es una lista de cartas"].join("\n"), "block")
      },
      tests: [
        {
          input: ["pila = una nueva pila", "imprimir el nombre de la pila"],
          js: ["export const pila = new Pila()", "core.console.log(pila.name)"]
        },
        {
          input: ["pila = una nueva pila", 'poner el nombre de la pila a "mazo"'],
          js: ["export const pila = new Pila()", 'pila.name = "mazo"']
        },
        {
          input: 'pila = una nueva pila con nombre = "mazo"',
          js: 'export const pila = new Pila({ name: "mazo" })'
        },
        {
          input: ["pila = una nueva pila", "el título de una pila es: su nombre"],
          js: [
            "export const pila = new Pila()",
            'Object.defineProperty(Pila.prototype, "título", {',
            "  get() {",
            "    return this.name",
            "  },",
            "  configurable: true",
            "})"
          ],
          ts: [
            "export const pila = new Pila()",
            "export interface Pila { readonly título: string }",
            'Object.defineProperty(Pila.prototype, "título", {',
            "  get(this: Pila) {",
            "    return this.name",
            "  },",
            "  configurable: true",
            "})"
          ]
        },
        {
          input: "una pila tiene un nombre como texto",
          js: [
            "// una pila tiene un nombre como texto",
            'Pila.declareProp("name", { type: "text" })',
            'Object.defineProperty(Pila.prototype, "name", {',
            '  get() { return this.getProp("name") },',
            '  set(value) { this.setProp("name", value) },',
            "  configurable: true",
            "})"
          ],
          ts: [
            "export interface Pila { name: string }",
            "// una pila tiene un nombre como texto",
            'Pila.declareProp("name", { type: "text" })',
            'Object.defineProperty(Pila.prototype, "name", {',
            '  get(this: Pila): string { return this.getProp("name") as string },',
            '  set(this: Pila, value: string) { this.setProp("name", value) },',
            "  configurable: true",
            "})"
          ]
        },
        {
          input: "una pila tiene un nombre como número",
          js: '/* PARSE ERROR: No se puede añadir "nombre" al tipo Pila como número:  cada lista ya tiene uno, incorporado, como texto */'
        },
        {
          title: "a thing has no `name` built in:  any type will do",
          input: "una carta tiene un nombre como número",
          js: [
            "// una carta tiene un nombre como número",
            'Carta.declareProp("nombre", { type: "number" })',
            'Object.defineProperty(Carta.prototype, "nombre", {',
            '  get() { return this.getProp("nombre") },',
            '  set(value) { this.setProp("nombre", value) },',
            "  configurable: true",
            "})"
          ],
          ts: [
            "export interface Carta { nombre: number }",
            "// una carta tiene un nombre como número",
            'Carta.declareProp("nombre", { type: "number" })',
            'Object.defineProperty(Carta.prototype, "nombre", {',
            '  get(this: Carta): number { return this.getProp("nombre") as number },',
            '  set(this: Carta, value: number) { this.setProp("nombre", value) },',
            "  configurable: true",
            "})"
          ]
        }
      ]
    },
    {
      title: "a list says what it holds, so saving knows before it holds any",
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.compile("una friend-list es una cosa", "block")
      },
      tests: [
        {
          input: "una friend-list tiene persons como una nueva lista de persons",
          js: [
            "// una friend-list tiene persons como una nueva lista de persons",
            'FriendList.declareProp("persons", { itemType: "Person", init: () => new List({ instanceType: "Person" }) })',
            'Object.defineProperty(FriendList.prototype, "persons", {',
            '  get() { return this.getProp("persons") },',
            '  set(value) { this.setProp("persons", value) },',
            "  configurable: true",
            "})"
          ],
          ts: [
            "export interface FriendList { persons: List<Person> }",
            "// una friend-list tiene persons como una nueva lista de persons",
            'FriendList.declareProp("persons", { itemType: "Person", init: () => new List<Person>({ instanceType: "Person" }) })',
            'Object.defineProperty(FriendList.prototype, "persons", {',
            '  get(this: FriendList): List<Person> { return this.getProp("persons") as List<Person> },',
            '  set(this: FriendList, value: List<Person>) { this.setProp("persons", value) },',
            "  configurable: true",
            "})"
          ]
        }
      ]
    },
    {
      title: "a name of several words, blacklisted ones too -- the article is optional",
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.compile("una card es una cosa", "block")
      },
      tests: [
        [
          "una card tiene short rank como texto",
          [
            "// una card tiene short rank como texto",
            'Card.declareProp("shortRank", { type: "text" })',
            'Object.defineProperty(Card.prototype, "shortRank", {',
            '  get() { return this.getProp("shortRank") },',
            '  set(value) { this.setProp("shortRank", value) },',
            "  configurable: true",
            "})"
          ],
          [
            "export interface Card { shortRank: string }",
            "// una card tiene short rank como texto",
            'Card.declareProp("shortRank", { type: "text" })',
            'Object.defineProperty(Card.prototype, "shortRank", {',
            '  get(this: Card): string { return this.getProp("shortRank") as string },',
            '  set(this: Card, value: string) { this.setProp("shortRank", value) },',
            "  configurable: true",
            "})"
          ]
        ]
      ]
    }
  ]
})

classesEs.addRule(DefinePropertyHas, {
  syntax: `(los|las)? {type:plural_type} tienen (un|una|unos|unas|una propiedad)? {property:member_words} {specifier:type_specifier}? ${RULES}`,
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          "las cartas tienen una dirección como o bien up o down",
          [
            "// las cartas tienen una dirección como o bien up o down",
            'Carta.Direcciones = ["up", "down"]',
            'Carta.declareProp("dirección", { oneOf: Carta.Direcciones })',
            'Object.defineProperty(Carta.prototype, "dirección", {',
            '  get() { return this.getProp("dirección") },',
            '  set(value) { this.setProp("dirección", value) },',
            "  configurable: true",
            "})"
          ],
          [
            "// las cartas tienen una dirección como o bien up o down",
            'Carta.Direcciones = ["up", "down"]',
            "export interface Carta { dirección: (typeof Carta.Direcciones)[number] }",
            'Carta.declareProp("dirección", { oneOf: Carta.Direcciones })',
            'Object.defineProperty(Carta.prototype, "dirección", {',
            '  get(this: Carta): (typeof Carta.Direcciones)[number] { return this.getProp("dirección") as (typeof Carta.Direcciones)[number] },',
            '  set(this: Carta, value: (typeof Carta.Direcciones)[number]) { this.setProp("dirección", value) },',
            "  configurable: true",
            "})"
          ]
        ],
        [
          "los todos tienen un title como texto",
          [
            "// los todos tienen un title como texto",
            'Todo.declareProp("title", { type: "text" })',
            'Object.defineProperty(Todo.prototype, "title", {',
            '  get() { return this.getProp("title") },',
            '  set(value) { this.setProp("title", value) },',
            "  configurable: true",
            "})"
          ],
          [
            "export interface Todo { title: string }",
            "// los todos tienen un title como texto",
            'Todo.declareProp("title", { type: "text" })',
            'Object.defineProperty(Todo.prototype, "title", {',
            '  get(this: Todo): string { return this.getProp("title") as string },',
            '  set(this: Todo, value: string) { this.setProp("title", value) },',
            "  configurable: true",
            "})"
          ]
        ],
        [
          "todos tienen una propiedad completed como sí o no",
          [
            "// todos tienen una propiedad completed como sí o no",
            'Todo.declareProp("completed", { type: "choice" })',
            'Object.defineProperty(Todo.prototype, "completed", {',
            '  get() { return this.getProp("completed") },',
            '  set(value) { this.setProp("completed", value) },',
            "  configurable: true",
            "})"
          ],
          [
            "export interface Todo { completed: boolean }",
            "// todos tienen una propiedad completed como sí o no",
            'Todo.declareProp("completed", { type: "choice" })',
            'Object.defineProperty(Todo.prototype, "completed", {',
            '  get(this: Todo): boolean { return this.getProp("completed") as boolean },',
            '  set(this: Todo, value: boolean) { this.setProp("completed", value) },',
            "  configurable: true",
            "})"
          ]
        ],
        [
          "los todos tienen una propiedad tags como una nueva lista",
          [
            "// los todos tienen una propiedad tags como una nueva lista",
            'Todo.declareProp("tags", { init: () => new List() })',
            'Object.defineProperty(Todo.prototype, "tags", {',
            '  get() { return this.getProp("tags") },',
            '  set(value) { this.setProp("tags", value) },',
            "  configurable: true",
            "})"
          ],
          [
            "export interface Todo { tags: any /* spell: type unknown */ }",
            "// los todos tienen una propiedad tags como una nueva lista",
            'Todo.declareProp("tags", { init: () => new List() })',
            'Object.defineProperty(Todo.prototype, "tags", {',
            '  get(this: Todo): any /* spell: type unknown */ { return this.getProp("tags") },',
            '  set(this: Todo, value: any /* spell: type unknown */) { this.setProp("tags", value) },',
            "  configurable: true",
            "})"
          ]
        ]
      ]
    }
  ]
})

// a quoted name in the sentence style:  `una carta tiene un "palo" como uno de ...`
classesEs.addRule(DefinePropertyHas, {
  syntax: `${A} {type:singular_type} tiene (un|una|unos|unas|una propiedad)? {property:quoted_member} {specifier:type_specifier}? ${RULES}`
})

classesEs.addRule(DefinePropertyHas, {
  syntax: `(los|las)? {type:plural_type} tienen (un|una|unos|unas|una propiedad)? {property:quoted_member} {specifier:type_specifier}? ${RULES}`
})

// in an outline body:  `- su "palo" es uno de tréboles, diamantes, corazones o espadas`, `- su "rango" es un número`;
// a plural name says `sus ... son`:  `- sus "comodines" son sí o no` (epic `spanish` I10)
classesEs.addRule(DefinePropertyHas, {
  syntax: `{type:subject_it} tiene (un|una|unos|unas|una propiedad)? {property:member_words} {specifier:type_specifier}? ${RULES}`
})

// una preferencia:  un valor que se guarda para la persona, de una visita a la siguiente (epic `data-explorer` P4) --
// `- su "tema" es una preferencia:  uno de claro u oscuro`;  `, para cada pestaña`, solo esta pestaña
// una preferencia por colección (epic `data-explorer` I5):  `"propiedades visibles" es una preferencia por colección`,
// bajo ella `para cada propiedad de la colección`, y bajo eso `su "visible" es sí o no, por defecto sí`
classesEs.addRule(PreferencePerCollection, {
  syntax: `su? {type:quoted_type} es una preferencia por colección (, se guarda en este dispositivo)? (each_tab:, para cada pestaña)? {with_nested_statements}?`
})

classesEs.addRule(PreferenceForEachProperty, {
  syntax: `para cada propiedad de la colección {with_nested_statements}?`
})

classesEs.addRule(DefinePropertyHas, {
  syntax: `{type:subject_its} {property:quoted_member} es una (preference:preferencia) (, se guarda en este dispositivo)? (each_tab:, para cada pestaña)? :? {specifier:outline_specifier} ${RULES}`
})

classesEs.addRule(DefinePropertyHas, {
  syntax: `{type:subject_implied} {property:quoted_member} es una (preference:preferencia) (, se guarda en este dispositivo)? (each_tab:, para cada pestaña)? :? {specifier:outline_specifier} ${RULES}`
})

classesEs.addRule(DefinePropertyHas, {
  syntax: `{type:subject_its} {property:quoted_member} ${IS_OR_ARE} {specifier:outline_specifier} ${RULES}`
})

// ... and its choices said as a sentence says them (epic `data` J289):  `- su "estado" como uno de pendiente o hecho`,
// the same as `- su "estado" es uno de ...`;  and English's `- it has a "status" as ...`, its twin:  Spanish has no word for `it`
classesEs.addRule(DefinePropertyHas, {
  syntax: `{type:subject_its} {property:quoted_member} {specifier:type_specifier_enum} ${RULES}`
})

classesEs.addRule(DefinePropertyHas, {
  syntax: `{type:subject_it} tiene (un|una|unos|unas|una propiedad)? {property:quoted_member} {specifier:type_specifier}? ${RULES}`
})

// ... and with the subject left out (P8):  `- tiene un mazo`, `- "palo" es uno de tréboles, diamantes ...`
classesEs.addRule(DefinePropertyHas, {
  syntax: `{type:subject_implied} tiene (un|una|unos|unas|una propiedad)? {property:member_words} {specifier:type_specifier}? ${RULES}`
})

classesEs.addRule(DefinePropertyHas, {
  syntax: `{type:subject_implied} {property:quoted_member} ${IS_OR_ARE} {specifier:outline_specifier} ${RULES}`
})

// ... and a bare name (P9):  `- palo es un palo de su mazo`, `- fundaciones son una lista de pilas`
classesEs.addRule(DefinePropertyHas, {
  syntax: `{type:subject_implied} {property:body_member_words} ${IS_OR_ARE} {specifier:outline_specifier} ${RULES}`
})

// ... and the quotes are optional:  `- su rango es un número`
classesEs.addRule(DefinePropertyHas, {
  syntax: `{type:subject_its} {property:member_words} ${IS_OR_ARE} {specifier:outline_specifier} ${RULES}`
})

classesEs.addRule(OutlineSpecifierEnum, {
  syntax:
    "(o bien|uno de|una de) {enumeration:identifier_list} ((,)? por defecto ({start:text}|{start:number}|{word:identifier}))?",
  tests: [
    {
      tests: [["uno de clubs, diamonds, hearts, spades", '["clubs", "diamonds", "hearts", "spades"]']]
    }
  ]
})

classesEs.addRule(OutlineSpecifierEnum, {
  syntax: "{enumeration:identifier_list} ((,)? por defecto ({start:text}|{start:number}|{word:identifier}))?",
  tests: [
    {
      tests: [
        ["up o down", '["up", "down"]'],
        ["up", undefined],
        ["up, down", undefined]
      ]
    }
  ]
})

// un sonido o un vídeo, y dónde está su archivo:  `su "deslizar" es un sonido en "..."` (epic `language` P65)
classesEs.addRule(OutlineSpecifierMedia, {
  syntax: "(un|una) {kind:media_kind} en {path:text}",
  tests: [{ tests: [[`un sonido en "sonidos/deslizar.mp3"`, `core.media("sound", "sonidos/deslizar.mp3")`]] }]
})

// un orden que guarda una página, y dónde empieza:  `su "orden" es un orden:  finalización, de más reciente a más antiguo`
// -- before `un {type}`, which would make `orden` a type of its own
classesEs.addRule(PageSortBy)

classesEs.addRule(OutlineSpecifierSort, {
  syntax: `un orden :? {by:page_sort_by} (, ${SORT_ORDER_WORDS.es})?`,
  tests: [
    {
      tests: [
        ["un orden:  finalización, de más reciente a más antiguo", 'core.sort("finalización", true)'],
        ["un orden: nombre", 'core.sort("nombre")']
      ]
    }
  ]
})

// a search a page holds, a text per property:  `its "searches" is a search` -- a read matching it follows it, and a
// table's boxes write into it -- before `a {type}`, which would make `search` a type of its own (epic `data-explorer` P3)
classesEs.addRule(OutlineSpecifierSearch, {
  syntax: "una búsqueda",
  tests: [{ tests: [["una búsqueda", "core.search()"]] }]
})

// un porcentaje, guardado como su fracción:  `su "propina" es un porcentaje` (epic `language` P34)
// -- before `un {type}`, which would make `porcentaje` a type of its own
classesEs.addRule(OutlineSpecifierPercent, {
  syntax: `${A} porcentaje (empezando en {start:expression})?`,
  tests: [{ tests: [["un porcentaje", "number"]] }]
})

classesEs.addRule(OutlineSpecifierDatatype, {
  syntax: `${A} {datatype:singular_type}`,
  tests: [{ tests: [["un número", "number"]] }]
})

// a stored value and where it starts:  `su "cuenta" es un número empezando en 0`, `... empezando con 1`,
// `... empezando como 1`, `... con valor inicial 1` (epic `back2react` T3)
classesEs.addRule(OutlineSpecifierDatatype, {
  syntax: `${A} {datatype:singular_type} ${STARTING}`,
  tests: [
    {
      tests: [
        ["un número empezando en 0", "number"],
        ["un número, empezando con 1", "number"],
        ["un número empezando como 2", "number"],
        ["un número con valor inicial 3", "number"]
      ]
    }
  ]
})

// `un palo de su mazo`:  a value kind, saying where its list is kept -- for the reader;  the kind says it already
classesEs.addRule(OutlineSpecifierDatatype, {
  syntax: `${A} {datatype:singular_type} ${OF} (su|sus) {owner:member_words}`,
  tests: [{ tests: [["un suit de su deck", "Suit"]] }]
})

// without the article, only a KNOWN type:  `su "name" es texto`, but `su "x" es total` stays a getter
classesEs.addRule(OutlineSpecifierDatatype, {
  syntax: "{datatype:known_type}",
  tests: [
    {
      tests: [
        ["texto", "text"],
        ["total", undefined]
      ]
    }
  ]
})

// ... and where it starts:  `su "nombre" es texto empezando con "mundo"` (epic `back2react` T3)
classesEs.addRule(OutlineSpecifierDatatype, {
  syntax: `{datatype:known_type} ${STARTING}`,
  tests: [
    {
      tests: [
        [`texto empezando con "mundo"`, "text"],
        ["total empezando en 0", undefined]
      ]
    }
  ]
})

// a value every one must have:  `su "creado en" es una fecha obligatoria`, `su "estado" es texto obligatorio`
// -- English's `a required date`, `required text`
classesEs.addRule(OutlineSpecifierDatatype, {
  syntax: `${A} {datatype:singular_type} (required:obligatorio|obligatoria) (${STARTING})?`,
  tests: [
    {
      tests: [
        ["una fecha obligatoria", "date"],
        ["un número obligatorio empezando en 1", "number"]
      ]
    }
  ]
})

classesEs.addRule(OutlineSpecifierDatatype, {
  syntax: `{datatype:known_type} (required:obligatorio|obligatoria) (${STARTING})?`,
  tests: [
    {
      tests: [
        ["texto obligatorio", "text"],
        [`texto obligatorio empezando como "x"`, "text"]
      ]
    }
  ]
})

// una propiedad que mide algo, en una unidad:  `su "altura" es una longitud en cm` (épica `language` P23)
classesEs.addRule(OutlineSpecifierMeasure, { syntax: "(un|una) {datatype:singular_type} en {unit:unit_words}" })

classesEs.addRule(OutlineSpecifierYesOrNo, {
  syntax: "(o bien)? ((sí|si) o no|verdadero o falso) ((,)? por defecto {start:boolean})?",
  tests: [
    {
      tests: [
        ["sí o no", "choice"],
        ["sí o no, por defecto sí", "choice"]
      ]
    }
  ]
})

// un sí o no que puede ser nada, como el `null` de un servidor:  `su "aprobado" es sí, no o nada`
classesEs.addRule(OutlineSpecifierYesNoOrNothing, {
  syntax: "(sí|si) , no o nada",
  tests: [{ tests: [["sí, no o nada", "choice"]] }]
})

classesEs.addRule(OutlineSpecifierList, {
  syntax: `${A} (nuevo|nueva)? (lista|List) ${OF} {instanceType:type} {items:dashed_list}?`,
  tests: [
    {
      tests: [
        [
          "una lista de persons",
          'new List({ instanceType: "Person" })',
          'new List<Person>({ instanceType: "Person" })'
        ],
        [
          "una nueva lista de persons",
          'new List({ instanceType: "Person" })',
          'new List<Person>({ instanceType: "Person" })'
        ]
      ]
    }
  ]
})

classesEs.addRule(OutlineSpecifierInstance, {
  syntax: "({new_list}|{new_thing})",
  tests: [
    {
      tests: [
        ["una nueva cosa", "new Thing()"],
        ["una nueva cosa con x=1, b = verdadero", "new Thing({ x: 1, b: true })"]
      ]
    }
  ]
})

// quoted only:  unquoted, `{values:member_words}` matches any words at a line's start
classesEs.addRule(ValueKind, {
  syntax: "{values:quoted_member} {specifier:type_specifier}"
})

classesEs.addRule(ThePropertyOfAThing, {
  syntax: `${THE} {property:member_words} ${OF} ${A} {type}`
})

// a quoted name, "quotes teach a new word":  `el "color" de una carta es rojo si ...`
classesEs.addRule(ThePropertyOfAThing, {
  syntax: `${THE} {property:quoted_member} ${OF} ${A} {type}`
})

// NOTE:  no `a_things_property`:  English's `a cards color` has no Spanish,
// which says `el color de una carta`
// packs: none AThingsProperty -- Spanish has no "a card's color"
// packs: none ThePropertyOfAThing -- Spanish has no "a card's color" (epic `language` T24)
// packs: none ThePropertyOfAThing -- Spanish has no "cards' color" (epic `language` T26)

classesEs.addRule(ItsQuotedProperty, {
  syntax: "{type:subject_its} {property:quoted_member}"
})

classesEs.addRule(ItsQuotedProperty, {
  syntax: "{type:subject_its} {property:member_words}"
})

// ... and with the subject left out (P8):  `- "color" es rojo si ...`
classesEs.addRule(ItsQuotedProperty, {
  syntax: "{type:subject_implied} {property:quoted_member}"
})

// ... and a bare name (P9):  `- color es rojo si ...`
classesEs.addRule(ItsQuotedProperty, {
  syntax: "{type:subject_implied} {property:body_member_words}"
})

// en el cuerpo de un tipo:  `- está bloqueada`, `- es una reina`
classesEs.addRule(ItIsValue, { syntax: "(es|está) (un|una)? {value:constant}" })

classesEs.addRule(PropertyValueEither, {
  syntax: "{type_property} es {inline_value_if}",
  tests: [
    {
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        scope.types?.add("card")
        scope.constants?.add("diamonds", "hearts", "clubs", "spades")
      },
      tests: [
        [
          "el color de una card es red si su suit es o bien diamonds o hearts",
          [
            'Object.defineProperty(Card.prototype, "color", {',
            "  get() {",
            '    if (core.includes(["diamonds", "hearts"], this.suit)) return "red"',
            "  },",
            "  configurable: true",
            "})"
          ],
          [
            "export interface Card { readonly color: any /* spell: type unknown */ }",
            'Object.defineProperty(Card.prototype, "color", {',
            "  get(this: Card) {",
            '    if (core.includes(["diamonds", "hearts"], this.suit)) return "red"',
            "  },",
            "  configurable: true",
            "})"
          ]
        ],
        [
          "el color de una card es black si su suit es o bien clubs o spades de lo contrario es red",
          [
            'Object.defineProperty(Card.prototype, "color", {',
            "  get() {",
            '    if (core.includes(["clubs", "spades"], this.suit)) return "black"',
            '    return "red"',
            "  },",
            "  configurable: true",
            "})"
          ],
          [
            "export interface Card { readonly color: string }",
            'Object.defineProperty(Card.prototype, "color", {',
            "  get(this: Card) {",
            '    if (core.includes(["clubs", "spades"], this.suit)) return "black"',
            '    return "red"',
            "  },",
            "  configurable: true",
            "})"
          ]
        ]
      ]
    }
  ]
})

classesEs.addRule(PropertyValueGetter, {
  syntax: `${THE} {property:member_words} ${OF} ${A} {type:known_type} es :? {expression_body}?`,
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.compile("una card es una cosa\nuna pile es una lista de cards")
      },
      tests: [
        {
          input: "el value de una card es:",
          js: ['Object.defineProperty(Card.prototype, "value", {', "  get() {},", "  configurable: true", "})"],
          ts: [
            "export interface Card { readonly value: any /* spell: type unknown */ }",
            'Object.defineProperty(Card.prototype, "value", {',
            "  get(this: Card) {},",
            "  configurable: true",
            "})"
          ]
        },
        {
          input: "el value de una card es su name",
          js: [
            'Object.defineProperty(Card.prototype, "value", {',
            "  get() {",
            "    return this.name",
            "  },",
            "  configurable: true",
            "})"
          ],
          ts: [
            "export interface Card { readonly value: any /* spell: type unknown */ }",
            'Object.defineProperty(Card.prototype, "value", {',
            "  get(this: Card) {",
            "    return this.name",
            "  },",
            "  configurable: true",
            "})"
          ]
        },
        {
          input: ["el short-name de una card es:", "\tdevolver la primera word del name de la card"],
          js: [
            'Object.defineProperty(Card.prototype, "shortName", {',
            "  get() {",
            "    return core.getItemAt(this.name, 0)",
            "  },",
            "  configurable: true",
            "})"
          ],
          ts: [
            "export interface Card { readonly shortName: any /* spell: type unknown */ }",
            'Object.defineProperty(Card.prototype, "shortName", {',
            "  get(this: Card) {",
            "    return core.getItemAt(this.name, 0)",
            "  },",
            "  configurable: true",
            "})"
          ]
        },
        {
          title: "Show error if both nestedBlock and inlineStatement",
          input: ["el short-name de una card es su name", "\tdevolver la primera word del name de la card"],
          js: [
            'Object.defineProperty(Card.prototype, "shortName", {',
            "  get() {",
            "    return core.getItemAt(this.name, 0)",
            "  },",
            "  configurable: true",
            "})",
            "/* PARSE ERROR: Tiene a la vez una instrucción en la misma línea y un bloque con sangría debajo */"
          ],
          ts: [
            "export interface Card { readonly shortName: any /* spell: type unknown */ }",
            'Object.defineProperty(Card.prototype, "shortName", {',
            "  get(this: Card) {",
            "    return core.getItemAt(this.name, 0)",
            "  },",
            "  configurable: true",
            "})",
            "/* PARSE ERROR: Tiene a la vez una instrucción en la misma línea y un bloque con sangría debajo */"
          ]
        }
      ]
    }
  ]
})

// in an outline body:  `- su "color" es el color de su palo`, `- sus "nombres" son ...`
classesEs.addRule(PropertyValueGetter, {
  syntax: `{type:subject_its} {property:quoted_member} ${IS_OR_ARE} :? {expression_body}?`
})

classesEs.addRule(PropertyValueGetter, {
  syntax: `{type:subject_its} {property:member_words} ${IS_OR_ARE} :? {expression_body}?`
})

// ... and with the subject left out (P8):  `- "color" es el color de su palo`
classesEs.addRule(PropertyValueGetter, {
  syntax: `{type:subject_implied} {property:quoted_member} ${IS_OR_ARE} :? {expression_body}?`
})

// ... and a bare name (P9):  `- estado es:` + a block, `- nombre es: su rango + " de " + su palo`
classesEs.addRule(PropertyValueGetter, {
  syntax: `{type:subject_implied} {property:body_member_words} ${IS_OR_ARE} :? {expression_body}?`
})

// a quoted name in the sentence style:  `el "nombre corto" de una carta es: ...`
classesEs.addRule(PropertyValueGetter, {
  syntax: `${THE} {property:quoted_member} ${OF} ${A} {type:known_type} es :? {expression_body}?`
})

// un valor calculado de una lista propia (épica `elemental-spell` P5):
// `- su "color" es uno de rojo, negro:`, luego sus líneas de valor -- y sus frases, con viñeta, debajo
classesEs.addRule(PropertyValueGetter, {
  syntax: `{type:subject_its} {property:quoted_member} ${IS_OR_ARE} {specifier:outline_specifier_enum} :? {expression_body}?`
})

// ... y sin el sujeto:  `- "color" es uno de rojo, negro:`
classesEs.addRule(PropertyValueGetter, {
  syntax: `{type:subject_implied} {property:quoted_member} ${IS_OR_ARE} {specifier:outline_specifier_enum} :? {expression_body}?`
})

// ... y en el estilo de oraciones (Q20):  `el color de una carta es uno de rojo, negro:`
classesEs.addRule(PropertyValueGetter, {
  syntax: `${THE} {property:member_words} ${OF} ${A} {type:known_type} es {specifier:outline_specifier_enum} :? {expression_body}?`
})

// NOTE:  no possessive (epic `language` T24):  English's `a card's value is ...` is `el valor de una carta es ...`
// packs: none PropertyValueGetter -- Spanish has no "a card's value is"
// packs: none PropertyValueGetter -- Spanish has no "a card's \"short name\" is"
// packs: none PropertyValueGetter -- Spanish has no "a card's color is one of"
// packs: none PropertyValueGetter -- Spanish has no "cards' value is" (epic `language` T26)
// packs: none PropertyValueGetter -- Spanish has no "cards' \"short name\" is"
// packs: none PropertyValueGetter -- Spanish has no "cards' color is one of"

// quoted:  its body is markup, which IS the drawing -- `- para "dibujarla": <div>[rango]</div>`
classesEs.addRule(DrawIt, {
  syntax: "para {alias:text} :? ({inline_expression}|{nested_expression})?"
})

// unquoted:  a method's body, which returns it -- `- para dibujar cada elemento:` + `devolver <div>...</div>`
classesEs.addRule(DrawIt, {
  syntax: "para {phrase:draw_method} :? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: 'a placeholder\'s markup carries its part by itself, `part="placeholder"` (epic `language` P55)',
          input: ['una "pila" es una lista visible de cosas', "\tpara dibujar su marcador", "\t\t<texto>🂠</texto>"],
          js: [
            "export class Pila extends ViewableList {",
            "  static instanceType = Thing",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  drawItsPlaceholder() {",
            '    return h("texto", { part: "placeholder" }, "🂠")',
            "  }",
            "}"
          ],
          ts: [
            "export class Pila extends ViewableList<Thing> {",
            "  static instanceType = Thing",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  drawItsPlaceholder() {",
            '    return <texto part="placeholder">🂠</texto>',
            "  }",
            "}",
            "",
            "/**",
            " * `<test-classes-pila>`:  a pila, drawn in its own element, e.g. by `draw the pila`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its pila's properties;  its methods call its pila's.",
            " * - What every view's element does, e.g. drawing its pila, is `SpellElement`'s.",
            " */",
            "export class PilaElement extends SpellElement<Pila> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-pila", "pila", [])',
            "",
            "  drawItsPlaceholder() {",
            "    return this.currentThing?.drawItsPlaceholder()",
            "  }",
            "}",
            "core.useElement(Pila, PilaElement)"
          ]
        },
        {
          title:
            "a `--` at its line's end is its description, a re-opened type's a plain comment (epic `language` P55, Q55)",
          input: [
            'una "pila" es una lista visible de cosas',
            "\tpara dibujar su marcador  -- un as gris",
            "\t\t<texto>🂠</texto>",
            "una pila  -- la pila otra vez",
            "\tal clic",
            "\t\timprimir 1"
          ],
          js: [
            "export class Pila extends ViewableList {",
            "  static instanceType = Thing",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  /** un as gris */",
            "  drawItsPlaceholder() {",
            '    return h("texto", { part: "placeholder" }, "🂠")',
            "  }",
            "",
            "  onClic(event) {",
            "    core.console.log(1)",
            "  }",
            "}",
            "// la pila otra vez"
          ],
          ts: [
            "export class Pila extends ViewableList<Thing> {",
            "  static instanceType = Thing",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  /** un as gris */",
            "  drawItsPlaceholder() {",
            '    return <texto part="placeholder">🂠</texto>',
            "  }",
            "",
            "  onClic(event: any /* spell: type unknown */) {",
            "    core.console.log(1)",
            "  }",
            "}",
            "",
            "/**",
            " * `<test-classes-pila>`:  a pila, drawn in its own element, e.g. by `draw the pila`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its pila's properties;  its methods call its pila's.",
            " * - What every view's element does, e.g. drawing its pila, is `SpellElement`'s.",
            " */",
            "export class PilaElement extends SpellElement<Pila> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-pila", "pila", [])',
            "",
            "  drawItsPlaceholder() {",
            "    return this.currentThing?.drawItsPlaceholder()",
            "  }",
            "",
            "  onClic(event: any /* spell: type unknown */) {",
            "    return this.currentThing?.onClic(event)",
            "  }",
            "}",
            "core.useElement(Pila, PilaElement)",
            "// la pila otra vez"
          ]
        }
      ]
    }
  ]
})

// el dibujo propio de una ranura (épica `elemental-spell` P5):  `- para dibujar su frente:`, sus líneas lo dibujan
classesEs.addRule(DrawIt, {
  syntax: "para dibujar su {slot:member_words} :? {statement_body}?"
})

// las ranuras de una vista (P27):  `- ella tiene las ranuras "frente" y "dorso"`
classesEs.addRule(HasSlots, {
  syntax: "{type:subject_it} tiene (las)? (ranuras|partes) [slots:{slot:text} (,|y)]"
})

// ... sin el sujeto, como se dice en español:  `- tiene las ranuras "frente" y "dorso"`
classesEs.addRule(HasSlots, {
  syntax: "{type:subject_implied} tiene (las)? (ranuras|partes) [slots:{slot:text} (,|y)]"
})

// ... y en el estilo de oraciones:  `una carta tiene las ranuras "frente" y "dorso"`
classesEs.addRule(HasSlots, {
  syntax: `${A} {type:singular_type} tiene (las)? (ranuras|partes) [slots:{slot:text} (,|y)]`
})

// un grupo de los miembros de una plantilla, un encabezado en su esquema (épica `elemental-spell` P16):
// `- grupo "dirección"`
classesEs.addRule(DefineGroup, {
  syntax: "{type:subject_implied} grupo {group:text}",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "un encabezado sobre los miembros que lo siguen:  no compila a nada",
          input: [
            "una carta es una vista donde:",
            '\t- grupo "dirección"',
            "\t- su dirección es uno de arriba o abajo"
          ],
          js: [
            "export class Carta extends View {",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  // su dirección es uno de arriba o abajo",
            '  static Direcciones = ["arriba", "abajo"]',
            '  static { this.declareProp("dirección", { oneOf: Carta.Direcciones }) }',
            '  get dirección() { return this.getProp("dirección") }',
            '  set dirección(value) { this.setProp("dirección", value) }',
            "}"
          ],
          ts: [
            "export type Dirección = (typeof Carta.Direcciones)[number]",
            "",
            "export class Carta extends View {",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  // su dirección es uno de arriba o abajo",
            '  static Direcciones = ["arriba", "abajo"] as const',
            "  @prop({ oneOf: () => Carta.Direcciones })",
            "  accessor dirección!: Dirección",
            "}",
            "",
            "/**",
            " * `<test-classes-carta>`:  a carta, drawn in its own element, e.g. by `draw the carta`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its carta's properties;  its methods call its carta's.",
            " * - What every view's element does, e.g. drawing its carta, is `SpellElement`'s.",
            " */",
            "export class CartaElement extends SpellElement<Carta> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-carta", "carta", [',
            '    { name: "dirección", kind: "string", description: "Its dirección." }',
            "  ])",
            "}",
            "core.useElement(Carta, CartaElement)"
          ]
        }
      ]
    }
  ]
})

classesEs.addRule(DefineGroup, {
  syntax: "grupo {group:text}",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ['grupo "Las pilas"', "", "una pila es una cosa"],
          js: "export class Pila extends Thing {}"
        }
      ]
    }
  ]
})

// el menú de una plantilla, de sus acciones (épica `elemental-spell` P10):
// `- su "menú del juego" es un menú de "repartir" y "deshacer"`
classesEs.addRule(DefineMenu, {
  syntax:
    "{type:subject_its} {menu:quoted_member} es un (menú|menu) de [items:{item:text} (,|y)] (titulado {title:text})?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "las acciones de la propia aplicación por su nombre en español:  `deshacer`, `rehacer`",
          input: [
            "una partida es una aplicación donde:",
            '\t- su "menú del juego" es un menú de "deshacer", "-" y "rehacer"'
          ],
          js: [
            "export class Partida extends App {",
            '  static elementTag = core.defineElement(this, "test_classes", "App")',
            "}",
            '// su "menú del juego" es un menú de "deshacer", "-" y "rehacer"',
            'core.describeMenu(Partida, "menúDelJuego", { items: ["undo", "-", "redo"] })'
          ],
          ts: [
            "export class Partida extends App {",
            '  static elementTag = core.defineElement(this, "test_classes", "App")',
            "}",
            "",
            "/**",
            " * `<test-classes-app>`:  a partida, drawn in its own element, e.g. by `draw the partida`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its partida's properties;  its methods call its partida's.",
            " * - What every view's element does, e.g. drawing its partida, is `SpellElement`'s.",
            " */",
            "export class PartidaElement extends SpellElement<Partida> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-app", "partida", [])',
            "}",
            "core.useElement(Partida, PartidaElement)",
            '// su "menú del juego" es un menú de "deshacer", "-" y "rehacer"',
            'core.describeMenu(Partida, "menúDelJuego", { items: ["undo", "-", "redo"] })'
          ]
        }
      ]
    }
  ]
})

// ... sin el sujeto:  `- "menú del juego" es un menú de "repartir" y "deshacer"`
classesEs.addRule(DefineMenu, {
  syntax:
    "{type:subject_implied} {menu:quoted_member} es un (menú|menu) de [items:{item:text} (,|y)] (titulado {title:text})?"
})
// ... dicho con TIENE (épica `language` C1):  `- su menú "archivo" tiene acciones "guardar" y "abrir"`;
// sus submenús, `tiene menús "archivo" y "editar"`;  ambos, `tiene acciones "guardar" y menús "recientes"`
classesEs.addRule(DefineMenu, {
  syntax:
    "{type:subject_its} (menuWord:menú|menu) {menu:quoted_member} tiene (acciones [items:{item:text} (,|y)] (y? (menús|menus) [menus:{item:text} (,|y)])?|(menús|menus) [menus:{item:text} (,|y)]) (titulado {title:text})?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "sus acciones, y sus submenús:  nombrado `menú` y sus palabras",
          input: [
            "una partida es una aplicación donde:",
            '\t- su menú "juego" tiene acciones "deshacer", "-" y "rehacer" y menús "ayuda"'
          ],
          js: [
            "export class Partida extends App {",
            '  static elementTag = core.defineElement(this, "test_classes", "App")',
            "}",
            '// su menú "juego" tiene acciones "deshacer", "-" y "rehacer" y menús "ayuda"',
            'core.describeMenu(Partida, "menúJuego", { items: ["undo", "-", "redo", "menúAyuda"], title: "juego" })'
          ],
          ts: [
            "export class Partida extends App {",
            '  static elementTag = core.defineElement(this, "test_classes", "App")',
            "}",
            "",
            "/**",
            " * `<test-classes-app>`:  a partida, drawn in its own element, e.g. by `draw the partida`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its partida's properties;  its methods call its partida's.",
            " * - What every view's element does, e.g. drawing its partida, is `SpellElement`'s.",
            " */",
            "export class PartidaElement extends SpellElement<Partida> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-app", "partida", [])',
            "}",
            "core.useElement(Partida, PartidaElement)",
            '// su menú "juego" tiene acciones "deshacer", "-" y "rehacer" y menús "ayuda"',
            'core.describeMenu(Partida, "menúJuego", { items: ["undo", "-", "redo", "menúAyuda"], title: "juego" })'
          ]
        }
      ]
    }
  ]
})
// ... sin el sujeto:  `- menú "archivo" tiene acciones "guardar" y "abrir"`
classesEs.addRule(DefineMenu, {
  syntax:
    "{type:subject_implied} (menuWord:menú|menu) {menu:quoted_member} tiene (acciones [items:{item:text} (,|y)] (y? (menús|menus) [menus:{item:text} (,|y)])?|(menús|menus) [menus:{item:text} (,|y)]) (titulado {title:text})?"
})
// ... y lleno de una lista:  `- su menú "ejemplos" tiene sus ejemplos, cada uno ejecutando "abrir ejemplo"`
classesEs.addRule(DefineMenu, {
  syntax:
    "{type:subject_its} (menuWord:menú|menu) {menu:quoted_member} tiene {list:expression} , cada uno ejecutando {action:text} (, titulado {title:text})?"
})
// un menú lleno de una lista, un elemento por cada cosa (épica `language` P19, Q21):
// `- su "más ejemplos" es un menú de sus ejemplos, cada uno ejecutando "abrir ejemplo"`
classesEs.addRule(DefineMenu, {
  syntax:
    "{type:subject_its} {menu:quoted_member} es un (menú|menu) de {list:expression} , cada uno ejecutando {action:text} (, titulado {title:text})?"
})

// cuál de los menús de una aplicación es su barra de menú (épica `elemental-spell` P10):
// `- su barra de menú es "menú del juego"`
classesEs.addRule(MenuBar, {
  syntax: "{type:subject_its} barra de (menú|menu) es {menu:text}",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["una partida es una aplicación donde:", '\t- su barra de menú es "menú del juego"'],
          js: [
            "export class Partida extends App {",
            '  static elementTag = core.defineElement(this, "test_classes", "App")',
            "",
            '  static menuBar = "menú del juego"',
            "}"
          ],
          ts: [
            "export class Partida extends App {",
            '  static elementTag = core.defineElement(this, "test_classes", "App")',
            "",
            '  static menuBar = "menú del juego"',
            "}",
            "",
            "/**",
            " * `<test-classes-app>`:  a partida, drawn in its own element, e.g. by `draw the partida`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its partida's properties;  its methods call its partida's.",
            " * - What every view's element does, e.g. drawing its partida, is `SpellElement`'s.",
            " */",
            "export class PartidaElement extends SpellElement<Partida> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-app", "partida", [])',
            "}",
            "core.useElement(Partida, PartidaElement)"
          ]
        }
      ]
    }
  ]
})

classesEs.addRule(DrawSlotOf, { syntax: "dibujar (el|la) {slot:member_words} de {thing:expression}" })
// packs: none DrawSlotOf -- Spanish has no "draw its showing's page" (epic `language` T49)

// poner una ranura en un dibujo:  `dibujar su frente`
classesEs.addRule(DrawSlot, {
  syntax: "dibujar su {slot:member_words}"
})

// una línea de un dibujo que ES el dibujo:  marcado, o una ranura puesta
// - el ejemplo de un cuaderno, o un bloque de markdown, en una línea propia:  los suyos, no los de un elemento (P16)
classesEs.addRule(DrawnMarkup, {
  syntax: "{markup:example_block}"
})

classesEs.addRule(DrawnMarkup, {
  syntax: "{markup:markdown_block}"
})

// el botón de una acción, o un menú contextual, en una línea propia:  los suyos, no los de un elemento cualquiera (I78)
classesEs.addRule(DrawnMarkup, {
  syntax: "{markup:action_button}"
})

classesEs.addRule(DrawnMarkup, {
  syntax: "{markup:context_menu_block}"
})

classesEs.addRule(DrawnMarkup, {
  syntax: "{markup:jsxElement}"
})

classesEs.addRule(DrawnMarkup, {
  syntax: "{markup:jsxFragment}"
})

classesEs.addRule(DrawnMarkup, {
  syntax: "{markup:draw_slot}"
})

classesEs.addRule(DrawnMarkup, {
  syntax: "{markup:draw_slot_of}"
})

classesEs.addRule(QuotedPropertyFormula, {
  syntax: `${A} {type} {alias:text} para [sources:((su|sus) {property:member_words}) y]`,
  tests: [
    {
      beforeEach(scope: P.Scope) {
        scope.parse(
          [
            "una card es una cosa",
            "una card tiene un rango como uno de as, 2, 3, 4, 5, 6, 7, 8, 9, 10, jota, reina, rey",
            "una card tiene un palo como uno de tréboles, diamantes, corazones, espadas"
          ].join("\n"),
          "block"
        )
      },
      compileAs: "block",
      tests: [
        [
          'una card "es un (rango)" para sus rangos',
          ["Card.prototype.esUnRango = function (rango) {", "  return this.rango === rango", "}"],
          [
            "export interface Card { esUnRango(rango: any /* spell: type unknown */): boolean }",
            "Card.prototype.esUnRango = function (this: Card, rango: any /* spell: type unknown */) {",
            "  return this.rango === rango",
            "}"
          ]
        ],
        [
          'una card "es el (rango) de (palos)" para sus rangos y sus palos',
          [
            "Card.prototype.esElRangoDePalos = function (rango, palo) {",
            "  return this.rango === rango && this.palo === palo",
            "}"
          ],
          [
            "export interface Card { esElRangoDePalos(rango: any /* spell: type unknown */, palo: any /* spell: type unknown */): boolean }",
            "Card.prototype.esElRangoDePalos = function (this: Card, rango: any /* spell: type unknown */, palo: any /* spell: type unknown */) {",
            "  return this.rango === rango && this.palo === palo",
            "}"
          ]
        ]
      ]
    },
    {
      beforeEach(scope: P.Scope) {
        scope.parse(
          [
            "una card es una cosa",
            "una card tiene un rango como uno de as, 2, 3, 4, 5, 6, 7, 8, 9, 10, jota, reina, rey",
            "una card tiene un palo como uno de tréboles, diamantes, corazones, espadas",
            'una card "es un (palo)" para sus palos',
            'una card "es el (rango) de (palos)" para sus rangos y sus palos',
            "card = una nueva card"
          ].join("\n"),
          "block"
        )
      },
      compileAs: "statement",
      tests: [
        ["imprimir card es un trébol", 'core.console.log(card.esUnPalo("tréboles"))'],
        ["imprimir card es el 2 de corazones", 'core.console.log(card.esElRangoDePalos(2, "corazones"))']
      ]
    },
    // a blank takes its values singular or plural, numbers too:  `(palo)` reads `tréboles`, `(rango)` reads `2`
    // -- and a sub-type's phrase is its type's static method, which checks the type:  safe on any card
    {
      beforeEach(scope: P.Scope) {
        scope.parse(
          [
            "una card es una cosa",
            "una card tiene un rango como uno de as, 2, 3, 4, 5, 6, 7, 8, 9, 10, jota, reina, rey",
            "una card tiene un palo como uno de tréboles, diamantes, corazones, espadas",
            'una card "es el (rango) de (palo)" para sus rangos y sus palos',
            "un joker es una card",
            "un joker tiene un color como uno de rojo, negro",
            "card = una nueva card"
          ].join("\n"),
          "block"
        )
      },
      compileAs: "block",
      tests: [
        [
          'un joker "es el joker (color)" para sus colores',
          [
            "Joker.esElJokerColor = function (card, color) {",
            "  return card instanceof Joker && card.color === color",
            "}"
          ],
          [
            "Joker.esElJokerColor = function (card: Card, color: any /* spell: type unknown */) {",
            "  return card instanceof Joker && card.color === color",
            "}"
          ]
        ],
        [
          'un joker "es el joker (color)" para sus colores\nimprimir card es el joker rojo',
          [
            "Joker.esElJokerColor = function (card, color) {",
            "  return card instanceof Joker && card.color === color",
            "}",
            'core.console.log(Joker.esElJokerColor(card, "rojo"))'
          ],
          [
            "Joker.esElJokerColor = function (card: Card, color: any /* spell: type unknown */) {",
            "  return card instanceof Joker && card.color === color",
            "}",
            'core.console.log(Joker.esElJokerColor(card, "rojo"))'
          ]
        ],
        ["imprimir card es el 2 de tréboles", 'core.console.log(card.esElRangoDePalo(2, "tréboles"))'],
        ["imprimir card es la reina de espada", 'core.console.log(card.esElRangoDePalo("reina", "espadas"))']
      ]
    }
  ]
})

// in an outline body:  Spanish leaves `it` out, so `subject_it` matches nothing
classesEs.addRule(QuotedPropertyFormula, {
  syntax: "{type:subject_it} {alias:text} para [sources:((su|sus) {property:member_words}) y]"
})

// ... and with the placeholders inferred (P3)
classesEs.addRule(QuotedPropertyFormula, {
  syntax: "{type:subject_it} {alias:text}"
})

// ... and with the subject left out (P8):  `- "es un (palo)"`, `- "es un (palo)" para sus palos`
classesEs.addRule(QuotedPropertyFormula, {
  syntax: "{type:subject_implied} {alias:text} para [sources:((su|sus) {property:member_words}) y]"
})

classesEs.addRule(QuotedPropertyFormula, {
  syntax: "{type:subject_implied} {alias:text}"
})

classesEs.addRule(ThingName, {
  tests: [
    {
      tests: [
        ["T1", '"T1"'],
        ["North-Pile", '"North-Pile"'],
        { title: "lowercase:  quote it instead", input: "stock", js: undefined }
      ]
    }
  ]
})

classesEs.addRule(NamedThing, {
  syntax: "{type:known_type} {name:thing_name}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(["una pile es una lista de things", "un tableau es una pile"].join("\n"), "block")
      },
      tests: [
        ["tableau T1", 'core.thingNamed(Tableau, "T1")'],
        ["pile T1", 'core.thingNamed(Pile, "T1")'],
        { title: "a name in lowercase is quoted", input: "tableau stock", js: undefined }
      ]
    }
  ]
})

// a name in quotes:  any text, e.g. a lowercase one
classesEs.addRule(NamedThing, {
  syntax: "{type:known_type} {name:text}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(["una pile es una lista de things", "una foundation es una pile"].join("\n"), "block")
      },
      tests: [['foundation "clubs"', 'core.thingNamed(Foundation, "clubs")']]
    }
  ]
})

classesEs.addRule(ThingAtPlace, {
  syntax: `${THE} {ordinal} {type:known_type}`,
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(["una pile es una lista de things", "un tableau es una pile"].join("\n"), "block")
      },
      tests: [
        ["el primer tableau", "core.thingAtPlace(Tableau, 1)"],
        ["el segundo tableau", "core.thingAtPlace(Tableau, 2)"],
        ["el último tableau", "core.thingAtPlace(Tableau, -1)"]
      ]
    }
  ]
})

classesEs.addRule(EveryThing, {
  syntax: "(cada|todo|toda) {type:known_type}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(["una pile es una lista de things", "un tableau es una pile"].join("\n"), "block")
      },
      tests: [
        ["cada pile", "core.everyThing(Pile)"],
        ["cada tableau", "core.everyThing(Tableau)"]
      ]
    },
    {
      // cada valor de un tipo de valores:  su lista (epic `spanish` P22)
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          ["una carta es una cosa", "una carta tiene un palo como uno de tréboles, diamantes"].join("\n"),
          "block"
        )
      },
      tests: [["cada palo de carta", "Carta.Palos"]]
    }
  ]
})

// solo la lista de un bucle:  `para cada columna` (épica `language` T128)
classesEs.addRule(EachThing, {
  syntax: "cada {type:known_type}",
  tests: [
    {
      beforeEach(scope: P.Scope) {
        scope.compile(["una pila es una lista de cosas", "una columna es una pila"].join("\n"), "block")
      },
      // leída solo como la lista de un bucle (`para cada columna`):  `cada columna` sola es `every_thing`
      tests: [["cada columna", "core.everyThing(Columna)"]]
    }
  ]
})

classesEs.addRule(EveryThingWhere, {
  syntax: "(cada|todo|toda) {type:known_type} (where:donde|que) {inline_expression}?",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(["una carta es una cosa", "una carta tiene un rango como número"].join("\n"), "block")
      },
      tests: [
        [
          "cada carta donde su rango es 1",
          "core.filter(core.everyThing(Carta), (carta) => carta.rango === 1)",
          "core.filter(core.everyThing(Carta), (carta: Carta) => carta.rango === 1)"
        ],
        [
          "cada carta que no es 1",
          "core.filter(core.everyThing(Carta), (carta) => carta !== 1)",
          "core.filter(core.everyThing(Carta), (carta: Carta) => carta !== 1)"
        ]
      ]
    }
  ]
})

classesEs.addRule(EveryThingWhere, {
  syntax: "((todos|todas) (los|las)?|los|las)? {type:plural_type} (where:donde|que) {inline_expression}?"
})

classesEs.addRule(FirstThingWhere, {
  syntax: "(el|la) (primer|primero|primera) {type:known_type} (where:donde|que) {inline_expression}?",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(["una receta es una cosa", 'una receta tiene un "minutos" como número'].join("\n"), "block")
      },
      tests: [
        [
          "la primera receta donde sus minutos es 5",
          "core.getItemAt(core.filter(core.everyThing(Receta), (receta) => receta.minutos === 5), 0)",
          "core.getItemAt(core.filter(core.everyThing(Receta), (receta: Receta) => receta.minutos === 5), 0)"
        ],
        [
          "el primer receta que no es 5",
          "core.getItemAt(core.filter(core.everyThing(Receta), (receta) => receta !== 5), 0)",
          "core.getItemAt(core.filter(core.everyThing(Receta), (receta: Receta) => receta !== 5), 0)"
        ]
      ]
    }
  ]
})

classesEs.addRule(TheThings, { syntax: "(todos|todas) (los|las)? {type:plural_type}" })
classesEs.addRule(TheThings, { syntax: "{type:plural_type}" })
classesEs.addRule(TheThings, {
  syntax: "(los|las) {type:plural_type}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          ["una pila es una lista de things", "un tableau es una pila", "una base es una pila"].join("\n"),
          "block"
        )
        scope.variables?.add("cards")
      },
      tests: [
        ["las pilas", "core.everyThing(Pila)"],
        ["los tableaus", "core.everyThing(Tableau)"],
        // a plural in -ses:  `base`, not `bas` (epic `spanish` I9)
        ["las bases", "core.everyThing(Base)"],
        ["el tableau", undefined],
        // a variable keeps its meaning
        ["las cards", "cards"],
        ["los gizmos", undefined]
      ]
    }
  ]
})

classesEs.addRule(TheSavedThings, {
  syntax: "(los|las) {type:plural_type} (guardados|guardadas)",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(["una pila es una lista de things"].join("\n"), "block")
      },
      tests: [["las pilas guardadas", "core.everyThing(Pila)"]]
    }
  ]
})

// filtros con `con` (epic `data` P32, Q29):  `cada favorito con la misma dirección y nombre "blah"`
classesEs.addRule(SameFieldFilter, {
  syntax: "(el|la|los|las)? (mismo|misma|mismos|mismas) {field:declared_member_words}"
})
classesEs.addRule(FieldValueFilter, { syntax: "{field:declared_member_words} {value:expression}" })
classesEs.addRule(ThingFilters, { syntax: "[{thing_filter} (,|y|e)]" })

classesEs.addRule(EveryThingWith, {
  syntax: "(cada|todo|toda) {type:known_type} con {filters:thing_filters}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            "una carta es una cosa",
            "una carta tiene un palo como uno de tréboles, corazones",
            "una carta tiene un nombre corto como texto"
          ].join("\n"),
          "block"
        )
        scope.variables?.add("palo")
      },
      tests: [
        [
          "cada carta con el mismo palo",
          "core.filter(core.everyThing(Carta), (carta) => carta.palo === palo)",
          "core.filter(core.everyThing(Carta), (carta: Carta) => carta.palo === palo)"
        ],
        [
          'cada carta con palo corazones y nombre corto "x"',
          'core.filter(core.everyThing(Carta), (carta) => carta.palo === "corazones" && carta.nombreCorto === "x")',
          'core.filter(core.everyThing(Carta), (carta: Carta) => carta.palo === "corazones" && carta.nombreCorto === "x")'
        ]
      ]
    }
  ]
})
classesEs.addRule(EveryThingWith, {
  syntax: "(cada|todo|toda) {type:known_type} con {filters:thing_filters} (where:donde|que) {inline_expression}?"
})
classesEs.addRule(EveryThingWith, {
  syntax: "((todos|todas) (los|las)?|los|las)? {type:plural_type} con {filters:thing_filters}"
})
classesEs.addRule(EveryThingWith, {
  syntax:
    "((todos|todas) (los|las)?|los|las)? {type:plural_type} con {filters:thing_filters} (where:donde|que) {inline_expression}?"
})
classesEs.addRule(TheSavedThingsWith, {
  syntax: "(los|las)? {type:plural_type} (guardados|guardadas) con {filters:thing_filters}"
})
classesEs.addRule(TheSavedThingsWith, {
  syntax:
    "(los|las)? {type:plural_type} (guardados|guardadas) con {filters:thing_filters} (where:donde|que) {inline_expression}?"
})

classesEs.addRule(KindValues, {
  syntax: "{type:plural_type}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            "una carta es una cosa",
            "una carta tiene un palo como uno de tréboles, diamantes",
            "una pila de descartes es una cosa",
            "una pila de descartes tiene un lado como uno de izquierda, derecha"
          ].join("\n"),
          "block"
        )
      },
      tests: [
        ["palos de carta", "Carta.Palos"],
        ["lados de pila de descartes", "PilaDeDescartes.Lados"],
        // un tipo que no es de valores
        ["cartas", "core.everyThing(Carta)"]
      ]
    }
  ]
})

classesEs.addRule(RandomKindValue, {
  syntax: "(un|una) {type:known_type} (al azar|aleatorio|aleatoria)",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          ["una carta es una cosa", "una carta tiene un palo como uno de tréboles, diamantes"].join("\n"),
          "block"
        )
      },
      tests: [
        ["un palo de carta al azar", "core.randomItemOf(Carta.Palos)"],
        ["un palo de carta aleatorio", "core.randomItemOf(Carta.Palos)"],
        ["una carta al azar", undefined]
      ]
    }
  ]
})

classesEs.addRule(PatternText, {
  tests: [
    {
      tests: [
        ['"^\\d+$"', '"^\\\\d+$"'],
        ['"^[a-z]+$"', '"^[a-z]+$"']
      ]
    }
  ]
})

classesEs.addRule(RuleSuggestion, {
  syntax: ",? (con sugerencia|con la sugerencia|diciendo) {prompt:text}",
  tests: [
    {
      tests: [
        ['con sugerencia "Escríbelo como 1.2.3"', '"Escríbelo como 1.2.3"'],
        [', diciendo "Demasiado largo"', '"Demasiado largo"']
      ]
    }
  ]
})

classesEs.addRule(MustRule, {
  syntax:
    "(empty:no debe estar vacío|no debe estar vacio|no debe estar vacía|no debe estar vacia) {suggestion:rule_suggestion}?",
  tests: [
    {
      tests: [
        ["no debe estar vacío", '{ type: "empty" }'],
        ['no debe estar vacía, con sugerencia "Dale un nombre"', '{ type: "empty", prompt: "Dale un nombre" }']
      ]
    }
  ]
})

classesEs.addRule(MustRule, {
  syntax: "debe coincidir con {pattern:pattern_text} {suggestion:rule_suggestion}?",
  tests: [
    {
      tests: [
        ['debe coincidir con "^\\d+$"', '{ type: "regExp", value: "/^\\\\d+$/" }'],
        [
          'debe coincidir con "^[a-z]+$" diciendo "Solo minúsculas"',
          '{ type: "regExp", value: "/^[a-z]+$/", prompt: "Solo minúsculas" }'
        ]
      ]
    }
  ]
})

classesEs.addRule(MustRule, {
  syntax:
    "debe tener {bound:at_least_or_at_most} {count:number} (letra|letras|carácter|caracteres) (de largo)? {suggestion:rule_suggestion}?",
  tests: [
    {
      tests: [
        ["debe tener al menos 3 letras", '{ type: "minLength", value: "3" }'],
        ["debe tener como mucho 140 caracteres de largo", '{ type: "maxLength", value: "140" }']
      ]
    }
  ]
})

classesEs.addRule(MustRule, {
  syntax: "debe estar entre {min:number} y {max:number} {suggestion:rule_suggestion}?",
  tests: [{ tests: [["debe estar entre 1 y 5", '{ type: "range", value: "1..5" }']] }]
})

classesEs.addRule(MustRule, {
  syntax: "debe ser {bound:at_least_or_at_most} {limit:number} {suggestion:rule_suggestion}?",
  tests: [
    {
      tests: [
        ["debe ser al menos 18", '{ type: "minValue", value: "18" }'],
        ["debe ser a lo sumo 120", '{ type: "maxValue", value: "120" }']
      ]
    }
  ]
})

classesEs.addRule(MustRule, {
  syntax: `debe ser ${A} {kind:url_or_email} {suggestion:rule_suggestion}?`,
  tests: [
    {
      tests: [
        ["debe ser un email", '{ type: "email" }'],
        ["debe ser una url", '{ type: "url" }']
      ]
    }
  ]
})

// `must` is the rule's own first word in Spanish (`debe ...`, `no debe ...`):  see the file's docstring
classesEs.addRule(PropertyMust, {
  syntax: "{type:subject_its} {property:member_words} {rule:must_rule}"
})

classesEs.addRule(PropertyMust, {
  syntax: "{type:subject_its} {property:quoted_member} {rule:must_rule}"
})

classesEs.addRule(PropertyMust, {
  syntax: "{type:subject_implied} {property:body_member_words} {rule:must_rule}"
})

// under a property:  `- no debe estar vacío`, `- debe tener como mucho 40 letras`
classesEs.addRule(PropertyBodyMust, {
  syntax: "{rule:must_rule}"
})

classesEs.addRule(TypeSpecifierTextKind, {
  syntax: `como ${A} {kind:url_or_email}`,
  tests: [
    {
      tests: [
        ["como una url", "text"],
        ["como un email", "text"]
      ]
    }
  ]
})

classesEs.addRule(OutlineSpecifierTextKind, {
  syntax: `${A} {kind:url_or_email}`,
  tests: [{ tests: [["una url", "text"]] }]
})
