/**
 * The `properties` rules in Spanish (epic `spanish`):
 * each rule's syntax and its tests, registered on Spanish's own `properties` parser.
 * - The rule CLASSES are their own files, beside this one, shared with every language.
 * - Registered in the same order as `properties.en.ts`:  a tie between two rules goes to the first.
 * - Its tests compile to the same javascript as English's:  the same program, said in Spanish.
 *   A person's own names stay as English's tests have them (`rank`, `card`, `bar`), so the javascript does too.
 */
import { P } from "spell/parser/parser"
import { SpellParser } from "spell/parser/spell/SpellParser"

import { BodyMemberWords } from "./BodyMemberWords"
import { ItsKnownProperty } from "./ItsKnownProperty"
import { TheOwnProperty } from "./TheOwnProperty"
import { ItsOrdinal } from "./ItsOrdinal"
import { ItsProperty } from "./ItsProperty"
import { MemberWords } from "./MemberWords"
import { ObjectLiteralProperties } from "./ObjectLiteralProperties"
import { DeclaredMemberWords } from "./DeclaredMemberWords"
import {
  ObjectLiteralProperty,
  NamedObjectLiteralProperty,
  FlagObjectLiteralProperty,
  SaidObjectLiteralProperty,
  TheObjectLiteralProperty
} from "./ObjectLiteralProperty"
import { Property } from "./Property"
import { PropertyExpression } from "./PropertyExpression"
import { PropertyNamedRead } from "./PropertyNamedRead"
import { QuotedKeyRead } from "./QuotedKeyRead"
import { QuotedMember } from "./QuotedMember"

/** Spanish's `properties` rules. */
export const propertiesEs = new SpellParser({ module: "properties" })

propertiesEs.addRule(Property)

propertiesEs.addRule(MemberWords, {
  tests: [
    {
      tests: [
        { title: "one word", input: "rank", js: "rank" },
        { title: "several words", input: "short rank", js: "shortRank" },
        { title: "a word English's blacklist holds", input: "short", js: "short" },
        { title: "dashed", input: "short-rank", js: "shortRank" },
        { title: "a structural word", input: "de", js: undefined },
        { title: "a leading preposition", input: "con jokers", js: "conJokers" },
        { title: "a preposition after the first word ends it", input: "jokers con", js: "jokers" }
      ]
    }
  ]
})

propertiesEs.addRule(BodyMemberWords, {
  tests: [
    {
      tests: [
        { title: "a name", input: "short rank", js: "shortRank" },
        { title: "a statement's first word", input: "devolver x", js: undefined }
      ]
    }
  ]
})

propertiesEs.addRule(DeclaredMemberWords, {
  tests: [
    {
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            "una carta es una cosa",
            "una carta tiene un palo como uno de tréboles, corazones",
            "una carta tiene un nombre corto como texto"
          ].join("\n"),
          "block"
        )
      },
      tests: [
        { title: "un nombre declarado, todas sus palabras", input: "nombre corto", js: "nombreCorto" },
        { title: "termina donde termina el nombre declarado", input: "palo corazones", js: "palo" },
        { title: "ningún tipo lo declara", input: "color", js: undefined }
      ]
    }
  ]
})

propertiesEs.addRule(QuotedMember, {
  tests: [
    {
      tests: [
        { title: "one word", input: '"rank"', js: "rank" },
        { title: "several words", input: '"short rank"', js: "shortRank" },
        { title: "dashed", input: '"short-rank"', js: "shortRank" },
        { title: "a leading preposition", input: '"con jokers"', js: "conJokers" },
        {
          title: "a structural word inside (epic `spanish` P14)",
          input: '"fecha de nacimiento"',
          js: "fechaDeNacimiento"
        },
        { title: "a structural word last", input: '"rank de"', js: "rankDe" },
        { title: "a structural word first", input: '"de juego"', js: undefined }
      ]
    }
  ]
})

propertiesEs.addRule(PropertyExpression, {
  syntax:
    "(el|la|los|las)? {property:member_words} (de|del) ((each:cada) ({expression:each_item_where}|{arg:singular_identifier} (en|de|del) {expression:operand})|{expression:operand})",
  tests: [
    {
      // Spanish names here:
      // Spanish's inflector makes English's `suit` plural as `suites`, and `cards` a type of its own
      title: "resolved:  what the type declares",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            "una carta es una cosa",
            "una carta tiene un palo como uno de tréboles, diamantes",
            "el short rank de una carta es: 1",
            "el long-name de una carta es: 2",
            "un mazo es una lista de cartas",
            "la última carta de un mazo es: su última carta",
            "la carta es una nueva carta",
            "el mazo es un nuevo mazo"
          ].join("\n"),
          "block"
        )
      },
      tests: [
        ["el short rank de la carta", "carta.shortRank"],
        ["el short-rank de la carta", "carta.shortRank"],
        ["el long name de la carta", "carta.longName"],
        ["la última carta del mazo", "mazo.últimaCarta"],
        ["el short rank de la última carta del mazo", "mazo.últimaCarta.shortRank"],
        ["el palo de la carta", "carta.palo"],
        ["los palos de la carta", "Carta.Palos"]
      ]
    },
    {
      title: "a list's items:  each item's, as a list (epic `language` I155)",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            "una carta es una cosa",
            "una carta tiene una abreviatura como texto",
            "un mazo es una lista de cartas",
            "un mazo tiene una abreviatura como texto",
            "la carta es una nueva carta",
            "el mazo es un nuevo mazo"
          ].join("\n"),
          "block"
        )
      },
      tests: [
        {
          title: "each item",
          input: "la abreviatura de cada carta en el mazo",
          js: "core.mapToList(mazo, (carta) => carta.abreviatura)",
          ts: "core.mapToList(mazo, (carta: Carta) => carta.abreviatura)"
        },
        {
          title: "each item, `del`",
          input: "la abreviatura de cada carta del mazo",
          js: "core.mapToList(mazo, (carta) => carta.abreviatura)",
          ts: "core.mapToList(mazo, (carta: Carta) => carta.abreviatura)"
        },
        {
          title: "the words name the items",
          input: "la abreviatura de las cartas en el mazo",
          js: "core.mapToList(mazo, (carta) => carta.abreviatura)",
          ts: "core.mapToList(mazo, (carta: Carta) => carta.abreviatura)"
        },
        {
          title: "a plural word",
          input: "las abreviaturas de las cartas en el mazo",
          js: "core.mapToList(mazo, (carta) => carta.abreviatura)",
          ts: "core.mapToList(mazo, (carta: Carta) => carta.abreviatura)"
        },
        { title: "the list's own, named as the list", input: "la abreviatura del mazo", js: "mazo.abreviatura" },
        { title: "one thing:  unchanged", input: "la abreviatura de la carta", js: "carta.abreviatura" }
      ]
    },
    {
      title: "built in:  as the type's table entry compiles it -- see `SP.BUILT_IN_TYPE_TABLE`",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add({ name: "name", datatype: "text" })
        scope.variables?.add({ name: "deck", datatype: "list" })
        scope.variables?.add({ name: "due", datatype: "date" })
        scope.variables?.add("bar")
      },
      tests: [
        ["el largo del name", "name.length"],
        ["la longitud del name", "name.length"],
        ["el largo del deck", "core.itemCountOf(deck)"],
        ["el año del due", "core.yearOf(due)"],
        ["la hora del due", "core.hourOf(due)"],
        ["la fecha corta del due", "core.shortDate(due)"],
        { title: "unknown type:  a loose read, as before", input: "el largo de bar", js: "bar.largo" }
      ]
    },
    {
      title: "loose:  one word, nothing need declare",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("bar")
        scope.variables?.add("baz")
      },
      tests: [
        ["el foo de bar", "bar.foo"],
        ["el foo de la bar", "bar.foo"],
        ["el foo del bar", "bar.foo"],
        ["el foo de la bar de la baz", "baz.bar.foo"],
        ["el foo-bar de la baz", "baz.fooBar"],
        // `qux`, not English's `bar`:  `bar` is a variable here, so `el foo bar de la baz` is the foo AT `bar` in baz,
        //   as Spanish says `la card n del deck`, `core.getItemAt(baz, position(bar))`
        { title: "several undeclared words:  not a property read", input: "el foo qux de la baz", js: undefined },
        { title: "a blacklisted word:  not a loose read", input: "el si de la baz", js: undefined }
      ]
    }
  ]
})

propertiesEs.addRule(TheOwnProperty, {
  syntax: "{definite_article} {property:member_words}",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "an action in an app's outline for another type reads the app's members (epic `language` P55)",
          input: [
            'una "carta" es una cosa',
            'una "pila" es una lista de cartas',
            "solitario es una aplicación",
            '\t"reserva" es una nueva pila',
            "\tpara jugar una carta",
            "\t\timprimir la reserva"
          ],
          js: [
            "export class Carta extends Thing {",
            "  jugar() {",
            "    core.console.log(solitario.reserva)",
            "  }",
            "}",
            'core.describeAction(Carta, "jugar", { title: "Jugar Carta", undoneAs: "Jugar Carta" })',
            "export class Pila extends List {",
            "  static instanceType = Carta",
            "}",
            "export class Solitario extends App {",
            '  static elementTag = core.defineElement(this, "test_properties", "App")',
            "",
            '  // "reserva" es una nueva pila',
            '  static { this.declareProp("reserva", { init: () => new Pila({ id: "reserva" }), early: true }) }',
            '  get reserva() { return this.getProp("reserva") }',
            '  set reserva(value) { this.setProp("reserva", value) }',
            "}",
            "export const solitario = new Solitario()"
          ],
          ts: [
            "export class Carta extends Thing {",
            "  jugar() {",
            "    core.console.log(solitario.reserva)",
            "  }",
            "}",
            'core.describeAction(Carta, "jugar", { title: "Jugar Carta", undoneAs: "Jugar Carta" })',
            "export class Pila extends List<Carta> {",
            "  static instanceType = Carta",
            "}",
            "export class Solitario extends App {",
            '  static elementTag = core.defineElement(this, "test_properties", "App")',
            "",
            '  // "reserva" es una nueva pila',
            '  @prop({ init: () => new Pila({ id: "reserva" }), early: true })',
            "  accessor reserva!: Pila",
            "}",
            "",
            "/**",
            " * `<test-properties-app>`:  a solitario, drawn in its own element, e.g. by `draw the solitario`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its solitario's properties;  its methods call its solitario's.",
            " * - What every view's element does, e.g. drawing its solitario, is `SpellElement`'s.",
            " */",
            "export class SolitarioElement extends SpellElement<Solitario> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-properties-app", "solitario", [',
            '    { name: "reserva", kind: "json", description: "Its reserva." }',
            "  ])",
            "}",
            "core.useElement(Solitario, SolitarioElement)",
            "export const solitario = new Solitario()"
          ]
        }
      ]
    }
  ]
})

// a key in quotes, read as written:  `el "run_by" de su meta`
propertiesEs.addRule(PropertyNamedRead, {
  syntax: "la propiedad \\( {name:expression} \\) de {expression:operand}",
  tests: [
    {
      title: "a property named by what the brackets hold:  a variable's text, or a place's property",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("fila")
        scope.variables?.add("prop")
      },
      tests: [["la propiedad (prop) de la fila", "core.propertyNamed(fila, prop)"]]
    }
  ]
})

propertiesEs.addRule(QuotedKeyRead, {
  // its article always:  a bare `"x" de g` is text given to a call, `titulada "x" de g`
  syntax: "(el|la|los|las) {key:text} (de|del) {expression:operand}",
  tests: [
    {
      title: "una clave entre comillas, leída tal cual",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(["un aparato es una cosa", "el aparato es un nuevo aparato"].join("\n"), "block")
      },
      tests: [
        ['el "run_by" del aparato', "aparato.run_by"],
        ['el "Display Title" del aparato', 'aparato["Display Title"]']
      ]
    }
  ]
})

// NOTE:  no possessive:  English's `the character's name` is `el nombre del personaje`, which `property_expression` reads
// packs: none PossessiveMark -- Spanish has no "'s"
// packs: none PossessiveOwner -- Spanish has no "'s"
// packs: none PossessiveProperty -- Spanish has no "the character's name":  "el nombre del personaje"
// packs: none PossessiveQuotedKeyRead -- Spanish has no "its meta's \"run_by\"":  "el \"run_by\" de su meta"

propertiesEs.addRule(ItsKnownProperty, {
  syntax: "(su|sus) {property:member_words}",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.compile(["una card es una cosa", "el short rank de una card es: 1"].join("\n"), "block")
      },
      tests: [
        [
          ["obtener una nueva card", "imprimir su short rank"],
          ["const it = new Card()", "core.console.log(it.shortRank)"]
        ],
        [
          ["obtener una nueva card", "imprimir su short rank + 1"],
          ["const it = new Card()", "core.console.log(it.shortRank + 1)"]
        ]
      ]
    }
  ]
})

propertiesEs.addRule(ItsProperty, {
  syntax: "(su|sus) {property}",
  tests: [
    {
      title: "tracks `it` when it var defined explicitly",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add({ name: "it", output: "it" })
      },
      tests: [
        ["su foo", "it.foo"],
        ["el foo de su bar", "it.bar.foo"]
      ]
    },
    {
      title: "tracks `it` when it var defined via get",
      compileAs: "block",
      tests: [
        [
          ["obtener una nueva cosa", "imprimir su foo"],
          ["const it = new Thing()", "core.console.log(it.foo)"]
        ]
      ]
    },
    {
      title: "tracks `it` when it var defined as output `other`",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add({ name: "it", output: "other" })
      },
      tests: [
        ["su foo", "other.foo"],
        ["el foo de su bar", "other.bar.foo"]
      ]
    },
    {
      title: "maps to `this` when `it` is not defined",
      compileAs: "expression",
      tests: [
        ["su foo", "this.foo"],
        ["el foo de su bar", "this.bar.foo"]
      ]
    }
  ]
})

propertiesEs.addRule(ItsOrdinal, {
  syntax: "(su|sus) {ordinal} {arg:singular_identifier}",
  tests: [
    {
      title: "tracks `it` when it var defined explicitly",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add({ name: "it", output: "it" })
      },
      tests: [
        ["su tercer foo", "core.getItemAt(it, 2)"],
        ["su última card", "core.getItemAt(it, -1)"],
        ["su ultima card", "core.getItemAt(it, -1)"]
      ]
    },
    {
      title: "tracks `it` when it var defined via get",
      compileAs: "block",
      tests: [
        [
          ["obtener una nueva cosa", "imprimir su último item"],
          ["const it = new Thing()", "core.console.log(core.getItemAt(it, -1))"],
          ["const it = new Thing()", "core.console.log(core.getItemAt(it, -1)!)"]
        ]
      ]
    },
    {
      title: "tracks `it` when it var defined as output `other`",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add({ name: "it", output: "other" })
      },
      tests: [["su tercera thing", "core.getItemAt(other, 2)"]]
    },
    {
      title: "maps to `this` when `it` is not defined",
      compileAs: "expression",
      tests: [["su tercera thing", "core.getItemAt(this, 2)"]]
    }
  ]
})

propertiesEs.addRule(ObjectLiteralProperty, {
  syntax: "(property:{member_words}|{property}) (=|es|de) {value:expression}",
  tests: [
    {
      beforeEach(scope: P.Scope) {
        scope.variables?.add("bar")
      },
      tests: [
        [``, undefined],
        [`x = 1`, `x: 1`],
        [`b = sí`, `b: true`],
        [`c = "quoted"`, `c: "quoted"`],
        [`b = el foo de la bar`, `b: bar.foo`],

        [`length es 1`, `length: 1`],
        [`rank de "queen"`, `rank: "queen"`],
        [`short rank es 1`, "shortRank: 1"],

        // TODO: `{property}` converts to `foo_bar` before we get here
        [`foo-bar = 1`, "fooBar: 1"]
      ]
    }
  ]
})

propertiesEs.addRule(NamedObjectLiteralProperty, {
  syntax: "{property} {value:thing_name}",
  tests: [
    {
      tests: [
        [`name T1`, `name: "T1"`],
        [`name t1`, undefined]
      ]
    }
  ]
})

propertiesEs.addRule(FlagObjectLiteralProperty, {
  syntax: "{property}",
  tests: [{ tests: [[`jokers`, `jokers: true`]] }]
})

propertiesEs.addRule(FlagObjectLiteralProperty, {
  syntax: "{property:declared_member_words}",
  tests: [
    {
      beforeEach(scope: P.Scope) {
        scope.compile(["una carta es una cosa", "una carta tiene un boca arriba como sí o no"].join("\n"), "block")
      },
      tests: [[`boca arriba`, `bocaArriba: true`]]
    }
  ]
})

propertiesEs.addRule(SaidObjectLiteralProperty, {
  syntax: "{property:declared_member_words} {value:expression}",
  tests: [
    {
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            "una carta es una cosa",
            "una carta tiene un palo como uno de tréboles, corazones",
            "una carta tiene un nombre corto como texto"
          ].join("\n"),
          "block"
        )
      },
      tests: [
        [`palo corazones`, `palo: "corazones"`],
        [`nombre corto "foo"`, `nombreCorto: "foo"`],
        [`color rojo`, undefined]
      ]
    }
  ]
})

propertiesEs.addRule(TheObjectLiteralProperty, {
  syntax: "(el|la|los|las) {property:declared_member_words}",
  tests: [
    {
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
        [`el palo`, `palo: palo`],
        [`el palo del mazo`, undefined]
      ]
    }
  ]
})

propertiesEs.addRule(ObjectLiteralProperties, {
  syntax: "[{object_literal_property} (,|y|e)]",
  tests: [
    {
      beforeEach(scope: P.Scope) {
        scope.variables?.add("bar")
      },
      tests: [
        [``, undefined],
        [`x = 1`, `{ x: 1 }`],
        [`x = 1,`, `{ x: 1 }`],
        [`x = 1, b = sí, c = "quoted"`, [`{`, `  x: 1,`, `  b: true,`, `  c: "quoted"`, `}`]],
        [`x = 1, b = el foo de la bar`, `{ x: 1, b: bar.foo }`],
        [`x = 1 y b = 2`, `{ x: 1, b: 2 }`],

        [`length es 1, rank de "queen"`, `{ length: 1, rank: "queen" }`],

        // TODO: `{property}` converts to `foo_bar` before we get here
        [`foo-bar = 1`, "{ fooBar: 1 }"]
      ]
    }
  ]
})
