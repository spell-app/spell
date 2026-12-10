/**
 * The `lists` rules in Spanish (epic `spanish`):
 * each rule's syntax and its tests, registered on Spanish's own `lists` parser.
 * - The rule CLASSES are their own files, beside this one, shared with every language.
 * - Registered in the same order as `lists.en.ts`:  a tie between two rules goes to the first.
 * - Its tests compile to the same javascript as English's:  the same program, said in Spanish.
 *   A person's own names (`thing`, `my-list`, `card`) stay as English's tests have them, so the output does too.
 * - Except a plural the Spanish inflector can't tell from a singular:  a one-syllable English word, `cards`, `words`.
 *   There the tests say `cartas`, `palabras`, so a `where`'s item is `carta`, `palabra`.
 * - Keywords with a written accent are accepted without it too:  `(posición|posicion)`, `(después|despues)`.
 */
import { withoutAccents } from "spell/util"
import { P } from "spell/parser/parser"
import { SpellParser } from "spell/parser/spell/SpellParser"
import { Negatable, Wording } from "spell/parser/spell/rules/expressions"
import { Priority } from "spell/parser/spell/rules/rules.types"

import { BracketedList } from "./BracketedList"
import { DashedList } from "./DashedList"
import { CanGiveUp } from "./CanGiveUp"
import { CanDo } from "./CanDo"
import { CanTake } from "./CanTake"
import { CopyList } from "./CopyList"
import { EndsWith } from "./EndsWith"
import { IdentifierList } from "./IdentifierList"
import { ListAdd } from "./ListAdd"
import { ListAddRelative } from "./ListAddRelative"
import { ListAppend } from "./ListAppend"
import { ListCount } from "./ListCount"
import { ListEmpty } from "./ListEmpty"
import { ListFilter } from "./ListFilter"
import { ListItemsIn } from "./ListItemsIn"
import { ListSortedBy } from "./ListSortedBy"
import { ListFilteredHere } from "./ListFilteredHere"
import { ListSortedHere } from "./ListSortedHere"
import { ListMatching } from "./ListMatching"
import { CountRoughly } from "./CountRoughly"
import { SortKeyField } from "./SortKeyField"
import { SortKeyOrder } from "./SortKeyOrder"
import { SORT_ORDER_WORDS } from "./sortOrderWords"
import { AddNewThing } from "./AddNewThing"
import { EachInStatement } from "./EachInStatement"
import { PluralCallStatement } from "./PluralCallStatement"
import { ListIteration, ListIterationNamedForList, ListIterationWhere } from "./ListIteration"
import { EachItemWhere } from "./EachItemWhere"
import { ListLength } from "./ListLength"
import { ListMembershipTest } from "./ListMembershipTest"
import { ListMove } from "./ListMove"
import { ListPosition } from "./ListPosition"
import { ListPrepend } from "./ListPrepend"
import { ListRangeIteration } from "./ListRangeIteration"
import { ListRemove } from "./ListRemove"
import { ListRemoveOrdinal } from "./ListRemoveOrdinal"
import { ListRemovePosition } from "./ListRemovePosition"
import { ListRemoveRange } from "./ListRemoveRange"
import { ListRemoveRangeOrdinal } from "./ListRemoveRangeOrdinal"
import { ListRemoveWhere } from "./ListRemoveWhere"
import { ListRemoveWith } from "./ListRemoveWith"
import { ListReverse } from "./ListReverse"
import { ListShuffle } from "./ListShuffle"
import { MergeLists } from "./MergeLists"
import { NumberRange } from "./NumberRange"
import { Ordinal } from "./Ordinal"
import { OrdinalOfExpression } from "./OrdinalOfExpression"
import { OrdinalPositionExpression } from "./OrdinalPositionExpression"
import { OrdinalWhereExpression } from "./OrdinalWhereExpression"
import { PositionExpression } from "./PositionExpression"
import { RandomItemExpression } from "./RandomItemExpression"
import { RandomItemWhere } from "./RandomItemWhere"
import { ItemOfEach } from "./ItemOfEach"
import { RandomItemsExpression } from "./RandomItemsExpression"
import { RangeBetweenExpression } from "./RangeBetweenExpression"
import { RangeCountExpression } from "./RangeCountExpression"
import { RangeCountWhere } from "./RangeCountWhere"
import { RangeStartingWithExpression } from "./RangeStartingWithExpression"
import { RepeatNTimes } from "./RepeatNTimes"
import { StartsWith } from "./StartsWith"
import { ValueChoices } from "./ValueChoices"

/** Spanish's `lists` rules. */
export const listsEs = new SpellParser({ module: "lists" })

////////////////
// ## Ordinals
////////////////

/**
 * Each Spanish ordinal's forms and the position it means:  every gender and number, with and without its accent.
 * - `primer` and `tercer` are the short forms before a masculine noun:  `el primer item`.
 * - `arriba` (top) and `abajo` (bottom) are the ends of a pile, as English's `top` and `bottom`:
 *   every list is stacked as a pile of cards is, so its top is its last item, its bottom its first (epic `language` Q63).
 */
const ORDINAL_VALUES: Record<string, number> = {
  ...genderedForms("primer", 1),
  primer: 1,
  ...genderedForms("segund", 2),
  ...genderedForms("tercer", 3),
  tercer: 3,
  ...genderedForms("cuart", 4),
  ...genderedForms("quint", 5),
  ...genderedForms("sext", 6),
  ...genderedForms("séptim", 7),
  ...genderedForms("octav", 8),
  ...genderedForms("noven", 9),
  ...genderedForms("décim", 10),
  ...genderedForms("penúltim", -2),
  ...genderedForms("últim", -1),
  final: -1,
  finales: -1,
  arriba: -1,
  abajo: 1
}

/** `stem`'s four endings (`-o`, `-a`, `-os`, `-as`), each with and without its written accent, all meaning `value`. */
function genderedForms(stem: string, value: number): Record<string, number> {
  const forms: Record<string, number> = {}
  for (const ending of ["o", "a", "os", "as"]) {
    const word = stem + ending
    forms[word] = value
    forms[withoutAccents(word)] = value
  }
  return forms
}

/** The ordinal pattern:  exactly one of `ORDINAL_VALUES`' words. */
function ordinalPattern(): RegExp {
  return new RegExp(`^(${Object.keys(ORDINAL_VALUES).join("|")})$`, "u")
}

////////////////
// ## Word rules:  Spanish's words for each thing, and what each form means (`Wording`, `Negatable`)
////////////////

// `empieza con` and its negated forms, for `starts_with`
listsEs.addRule(Negatable.specialize({ ruleName: "starts_with_or_not" }), {
  syntax: "(empieza con|comienza con|(negated:no empieza con|no comienza con))"
})

// `termina con` and its negated forms, for `ends_with`
listsEs.addRule(Negatable.specialize({ ruleName: "ends_with_or_not" }), {
  syntax: "(termina con|acaba con|(negated:no termina con|no acaba con))"
})

// `tiene` and its negated forms, for `list_membership_test`:  `my-list no tiene items donde ...`
listsEs.addRule(Negatable.specialize({ ruleName: "has_or_has_no" }), {
  syntax: "(tiene|tienen|(negated:no tiene|no tienen))"
})

// Which end of a list, for `list_add`:  `agregar thing al principio de my-list`
listsEs.addRule(Wording.specialize({ ruleName: "list_end", meanings: ["start", "end"] }), {
  syntax: "((start:principio|comienzo|inicio|frente|abajo)|(end:final|fin|fondo|arriba))"
})

// Which side of an item, for `list_add_relative`:  `agregar thing a my-list después de other-thing`
listsEs.addRule(Wording.specialize({ ruleName: "before_or_after", meanings: ["before", "after"] }), {
  syntax: "((before:antes de|antes del)|(after:después de|despues de|después del|despues del))"
})

listsEs.addRule(IdentifierList, {
  syntax: "[({number_range}|{known_variable}|{constant}|{number}) ((,)? (o|u|y|e|ni)|,)]",
  tests: [
    {
      tests: [
        ["up o down", '["up", "down"]'],
        ["red y black", '["red", "black"]'],
        ["back ni forth", '["back", "forth"]'],
        ["clubs, diamonds, hearts, spades", '["clubs", "diamonds", "hearts", "spades"]'],
        ["ace, 2, 3, 4, jack, queen o king", '["ace", 2, 3, 4, "jack", "queen", "king"]'],
        ["ace, 2 ... 5, jack, queen o king", '["ace", 2, 3, 4, 5, "jack", "queen", "king"]'],
        ["rojo, negro, o azul", '["rojo", "negro", "azul"]']
      ]
    }
  ]
})

listsEs.addRule(NumberRange, {
  syntax: "{start:number} ... {end:number}",
  tests: [
    {
      tests: [
        ["2 ... 4", "[2, 3, 4]"],
        ["4 ... 2", undefined],
        ["1.5 ... 3", undefined]
      ]
    }
  ]
})

listsEs.addRule(ValueChoices, {
  syntax: "[({known_constant}|{number}) (,|(or:o|u))]",
  tests: [
    {
      beforeEach(scope: P.Scope) {
        for (const name of ["jack", "queen", "king"]) scope.constants?.add(name)
      },
      tests: [
        ["jack o queen", '["jack", "queen"]'],
        ["jack, queen o king", '["jack", "queen", "king"]'],
        ["2 o 3", "[2, 3]"],
        ["jack, queen", undefined],
        ["jack o red", undefined]
      ]
    }
  ]
})

// a list one item to a line, `- 25`, under the line its `:` ends (`DashedList`):  only where a list's words take it
listsEs.addRule(DashedList, { syntax: ":" })

listsEs.addRule(BracketedList, {
  syntax: "\\[ [list:{expression} ,]? \\]",
  tests: [
    {
      title: "correctly matches literal lists",
      tests: [
        ["[]", "[]"],
        ["[1]", "[1]"],
        ["[1,]", "[1]"],
        ["[1,2,3]", "[1, 2, 3]"],
        ["[1, 2, 3]", "[1, 2, 3]"],
        ["[1,2,3,]", "[1, 2, 3]"],
        [`[sí,no,"a",1]`, `[true, false, "a", 1]`]
      ]
    },
    {
      title: "doesn't match malformed lists ",
      tests: [
        ["", undefined],
        ["[,1]", undefined]
      ]
    }
  ]
})

listsEs.addRule(CopyList, {
  syntax: "(una copia|un duplicado) de (la lista)? {expression:operand} (como (un|una) {type:known_type})?",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("piles")
      },
      tests: [
        ["una copia de las piles", "core.duplicateList(piles)"],
        ["un duplicado de la lista las piles como una lista", "core.duplicateList(piles, List)"]
      ]
    }
  ]
})

listsEs.addRule(MergeLists, {
  syntax:
    "(combinar|fusionar|unir) (las listas|la lista)? {expression:operand} ((como|en) (un|una) (nuevo|nueva)? {type:known_type} (nuevo|nueva)?)?",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("piles")
      },
      tests: [
        ["combinar las piles", "core.mergeLists(piles)"],
        ["combinar las piles como una lista", "core.mergeLists(piles, List)"]
      ]
    }
  ]
})

listsEs.addRule(ListLength, {
  syntax: "(el|la)? (número|numero|cantidad) de {arg:plural_identifier} (en|de|del) {list:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
        scope.variables?.add("bar")
      },
      tests: [
        ["número de items en my-list", "core.itemCountOf(myList)"],
        ["el número de cosas en el foo del bar", "core.itemCountOf(bar.foo)"],
        ["la cantidad de items en [1,2,3]", "core.itemCountOf([1, 2, 3])"]
      ]
    },
    {
      // de listas de listas:  sus elementos juntos (épica `language` T130)
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          ["una carta es una cosa", "una pila es una lista de cartas", "una fundación es una pila"].join("\n"),
          "block"
        )
      },
      tests: [
        ["el número de cartas en las fundaciones", "core.itemCountOf(core.mergeLists(core.everyThing(Fundación)))"]
      ]
    }
  ]
})

listsEs.addRule(ListLength, {
  syntax:
    "(el|la)? (número|numero|cantidad) de {arg:plural_identifier} (en|de|del) {list:operand} (where:donde|que) {inline_expression}?",
  tests: [
    {
      compileAs: "expression",
      showAll: true,
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
      },
      tests: [
        [
          "el número de items en my-list donde su id > 1",
          "core.itemCountOf(core.filter(myList, (item) => item.id > 1))"
        ]
      ]
    }
  ]
})

listsEs.addRule(ListCount, {
  syntax: "(el|la)? (número|numero|cantidad) de {list:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          ["una card es una cosa", "una card tiene un palo como uno de tréboles, diamantes", "poner x a 1"].join("\n")
        )
      },
      tests: [
        // a type's list of values, `palos de card`:  `Card.Palos`
        ["el número de palos de card", "core.itemCountOf(Card.Palos)"],
        ["el número de [1, 2]", "core.itemCountOf([1, 2])"],
        { title: "not a list:  a property read", input: "el number de x", js: "x.number" }
      ]
    }
  ]
})

listsEs.addRule(ListPosition, {
  syntax: "la? (posición|posicion) de {thing:expression} en {list:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
        scope.variables?.add("thing")
        scope.variables?.add("bar")
      },
      tests: [
        ["posición de thing en my-list", "spellPosition(positionOf(myList, thing))"],
        ["la posición de thing en el foo del bar", "spellPosition(positionOf(bar.foo, thing))"],
        [`la posicion de "a" en ["a", "b", "c"]`, 'spellPosition(positionOf(["a", "b", "c"], "a"))']
      ]
    }
  ]
})

// ... and a kind's value, in its kind's own list:  `la posición de su rank` -- `del` is `de el`
listsEs.addRule(ListPosition, {
  syntax: "la? (posición|posicion) (de|del) {thing:expression}",
  tests: [
    // ... or a property's own list:  `su "rango" es uno de ...`
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.parse(
          [
            "una card es una cosa",
            "una card tiene un rango como uno de as, 2, 3, 4, 5, 6, 7, 8, 9, 10, jota, reina, rey",
            "card = una nueva card"
          ].join("\n"),
          "block"
        )
      },
      tests: [["la posición del rango de card", "spellPosition(positionOf(Card.Rangos, card.rango))"]]
    }
  ]
})

listsEs.addRule(StartsWith, {
  syntax: "{operator:starts_with_or_not} (exactly:exactamente)? {expression:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
        scope.variables?.add("thing")
      },
      tests: [
        ["my-list empieza con thing", "core.startsWith(myList, thing)"],
        ["[1,2,3] comienza con 1", "core.startsWith([1, 2, 3], 1)"],
        ["[1,2,3] no empieza con 10", "!core.startsWith([1, 2, 3], 10)"],
        ["[1,2,3] no comienza con 10", "!core.startsWith([1, 2, 3], 10)"]
      ]
    }
  ]
})

listsEs.addRule(EndsWith, {
  syntax: "{operator:ends_with_or_not} (exactly:exactamente)? {expression:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
        scope.variables?.add("thing")
      },
      tests: [
        ["my-list termina con thing", "core.endsWith(myList, thing)"],
        ["[1,2,3] acaba con 1", "core.endsWith([1, 2, 3], 1)"],
        ["[1,2,3] no termina con 10", "!core.endsWith([1, 2, 3], 10)"],
        ["[1,2,3] no acaba con 10", "!core.endsWith([1, 2, 3], 10)"]
      ]
    }
  ]
})

listsEs.addRule(Ordinal.specialize({ pattern: ordinalPattern(), VALUE_MAP: ORDINAL_VALUES }), {
  tests: [
    {
      tests: [
        ["primer", 1],
        ["primero", 1],
        ["primera", 1],
        ["primeros", 1],
        ["segundo", 2],
        ["segunda", 2],
        ["tercer", 3],
        ["tercera", 3],
        ["cuarto", 4],
        ["quinta", 5],
        ["sexto", 6],
        ["séptimo", 7],
        ["septima", 7],
        ["octavo", 8],
        ["novena", 9],
        ["décimo", 10],
        ["decima", 10],

        ["penúltimo", -2],
        ["penultima", -2],
        ["final", -1],
        ["último", -1],
        ["ultima", -1],
        ["últimas", -1],

        ["arriba", -1],
        ["abajo", 1]
      ]
    }
  ]
})

listsEs.addRule(PositionExpression, {
  syntax: "(el|la)? {arg:singular_identifier} {position:expression} (de|del) {expression:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
        scope.variables?.add("deck")
        scope.variables?.add("n")
      },
      tests: [
        ["item 1 de my-list", "core.getItemAt(myList, 0)"],
        ["card 10 de deck", "core.getItemAt(deck, 9)"],
        ["la card n de las cards del deck", "core.getItemAt(deck.cards, position(n))"]
      ]
    }
  ]
})

// its article may be in a `del` / `al` before it:  `el título del primer elemento de la lista` (epic `spanish` P28)
listsEs.addRule(OrdinalPositionExpression, {
  syntax: "(el|la)? {ordinal} {arg:singular_identifier} (en|de|del) {expression:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
        scope.variables?.add("deck")
        scope.variables?.add("words")
      },
      tests: [
        ["el primer item de my-list", "core.getItemAt(myList, 0)"],
        ["la décima card de deck", "core.getItemAt(deck, 9)"],
        ["la penúltima word en words", "core.getItemAt(words, -2)"],
        ["primer item de my-list", "core.getItemAt(myList, 0)"]
      ]
    }
  ]
})

// ... and with the end after the noun, as Spanish says a pile's ends:  `la carta de arriba del deck`
// - `Priority.specific`:  it beats the loose property read the same words also are, `deck.arriba.carta`,
//   which English's word order never meets.
listsEs.addRule(OrdinalPositionExpression.specialize({ priority: Priority.specific }), {
  syntax: "(el|la) {arg:singular_identifier} de {ordinal} (en|de|del) {expression:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("deck")
      },
      tests: [
        ["la carta de arriba del deck", "core.getItemAt(deck, -1)"],
        ["la carta de abajo de deck", "core.getItemAt(deck, 0)"]
      ]
    }
  ]
})

listsEs.addRule(OrdinalOfExpression, {
  syntax: "(el|la)? {ordinal} (en|de|del) {expression:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add({ name: "autores", datatype: "list of persons" })
        scope.variables?.add("suelto")
      },
      tests: [
        ["el primero de autores", "core.getItemAt(autores, 0)"],
        ["la última de autores", "core.getItemAt(autores, -1)"],
        ["primero de autores", "core.getItemAt(autores, 0)"],
        ["el primero de suelto", "core.getItemAt(suelto, 0)"]
      ]
    }
  ]
})

// packs: none PossessiveOrdinal -- Spanish has no "the deck's first card":  "la primera carta del mazo"

listsEs.addRule(OrdinalWhereExpression, {
  syntax:
    "(el|la)? {ordinal} {arg:singular_identifier} (en|de|del) {list:expression} (where:donde|que) {inline_expression}?",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
      },
      tests: [
        ["el primer item en my-list donde su id > 1", "core.getItemAt(core.filter(myList, (item) => item.id > 1), 0)"]
      ]
    }
  ]
})

listsEs.addRule(RandomItemExpression, {
  syntax: "(un|una) {arg:singular_identifier} (al azar|aleatorio|aleatoria) (de|del|desde|en) {list:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
        scope.variables?.add("deck")
      },
      tests: [
        ["un item al azar de my-list", "core.randomItemOf(myList)"],
        [`una word aleatoria en "some words"`, `core.randomItemOf("some words")`],
        ["una card al azar del deck", "core.randomItemOf(deck)"]
      ]
    }
  ]
})

// un elemento de una lista que pasa una prueba, al azar (épica `language` I152)
listsEs.addRule(RandomItemWhere, {
  syntax:
    "(un|una) {arg:singular_identifier} (al azar|aleatorio|aleatoria) (de|del|desde|en) {list:expression} (where:donde|que) {inline_expression}?",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            "una carta es una cosa",
            "una carta tiene un rango como un número",
            "una pila es una lista de cartas",
            "una columna es una pila"
          ].join("\n"),
          "block"
        )
      },
      tests: [
        [
          "una carta al azar en las columnas donde su rango es 1",
          "core.randomItemOf(core.filter(core.mergeLists(core.everyThing(Columna)), (carta) => carta.rango === 1))",
          "core.randomItemOf(core.filter(core.mergeLists(core.everyThing(Columna)), (carta: Carta) => carta.rango === 1))"
        ]
      ]
    }
  ]
})

listsEs.addRule(ItemOfEach, {
  syntax:
    "((el|la)? {ordinal} {arg:singular_identifier}|(un|una) {arg:singular_identifier} (random:al azar|aleatorio|aleatoria)) (de|del) ((each:cada) {thing:singular_identifier} (en|de|del) {list:operand}|{things:each_thing})",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          ["una carta es una cosa", "una pila es una lista de cartas", "una columna es una pila"].join("\n"),
          "block"
        )
      },
      tests: [
        [
          "la última carta de cada columna",
          "core.pickFromEach(core.everyThing(Columna), (columna) => columna.lastItem)",
          "core.pickFromEach(core.everyThing(Columna), (columna: Columna) => columna.lastItem)"
        ],
        [
          "una carta al azar de cada columna en las columnas",
          "core.pickFromEach(core.everyThing(Columna), (columna) => columna.randomItem())",
          "core.pickFromEach(core.everyThing(Columna), (columna: Columna) => columna.randomItem())"
        ]
      ]
    }
  ]
})

listsEs.addRule(RandomItemsExpression, {
  syntax: "{number} {arg:plural_identifier} (al azar|aleatorios|aleatorias) (de|del|desde|en) {list:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
        scope.variables?.add("deck")
      },
      tests: [
        ["2 items al azar de my-list", "core.randomItemsOf(myList, 2)"],
        [`2 palabras aleatorias en "some other words"`, `core.randomItemsOf("some other words", 2)`],
        ["3 cartas al azar de deck", "core.randomItemsOf(deck, 3)"]
      ]
    }
  ]
})

listsEs.addRule(RangeBetweenExpression, {
  syntax: "{arg:variable} {start:expression} (a|hasta) {end:expression} (de|del|en|desde) {list:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
        scope.variables?.add("deck")
      },
      tests: [
        ["item 1 a 2 de my-list", "core.rangeBetween(myList, 0, 2)"],
        [`word 2 a 3 en "some other words"`, 'core.rangeBetween("some other words", 1, 3)'],
        ["card 1 hasta 3 de deck", "core.rangeBetween(deck, 0, 3)"]
      ]
    }
  ]
})

listsEs.addRule(RangeStartingWithExpression, {
  syntax:
    "(los|las)? {arg:plural_identifier} (en|de|del) {list:expression} (empezando|comenzando) (con|por) {thing:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
        scope.variables?.add("thing")
      },
      tests: [
        [
          "items en my-list empezando con thing",
          "core.rangeStartingAt(myList, position(spellPosition(positionOf(myList, thing))))"
        ],
        [
          `las palabras en "some words" comenzando por "some"`,
          'core.rangeStartingAt("some words", position(spellPosition(positionOf("some words", "some"))))'
        ]
      ]
    }
  ]
})

listsEs.addRule(RangeCountExpression, {
  syntax: "(los|las)? {ordinal} {number} {arg:plural_identifier} (de|del|en|desde) {list:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
        scope.variables?.add("deck")
      },
      tests: [
        ["arriba 2 items de my-list", "core.rangeStartingAt(myList, -2, 2)"],
        [`las primeras 2 palabras en "some other words"`, 'core.rangeStartingAt("some other words", 0, 2)'],
        ["las últimas dos cartas del deck", "core.rangeStartingAt(deck, -2, 2)"],
        ["las penúltimas dos cartas de deck", "core.rangeStartingAt(deck, -3, 2)"]
      ]
    }
  ]
})

// los primeros elementos de una lista que pasan una prueba (épica `data-explorer` P10, Q4)
listsEs.addRule(RangeCountWhere, {
  syntax:
    "(los|las)? {ordinal} {number} {arg:plural_identifier} (en|de|del) {list:expression} (where:donde|que) {inline_expression}?",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
      },
      tests: [
        [
          "los primeros 2 items en my-list donde su id > 1",
          "core.rangeStartingAt(core.filter(myList, (item) => item.id > 1), 0, 2)"
        ]
      ]
    }
  ]
})

listsEs.addRule(ListFilter, {
  syntax: "(los|las)? {arg:plural_identifier} (en|de|del) {list:expression} (where:donde|que) {inline_expression}?",
  tests: [
    {
      compileAs: "expression",
      showAll: true,
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
      },
      tests: [
        [`palabras en "a word list" donde`, 'core.filter(core.valuesOf("a word list"), () => {})'],
        [
          `palabras en "a word list" donde palabra empieza con "a"`,
          'core.filter(core.valuesOf("a word list"), (palabra) => core.startsWith(palabra, "a"))',
          'core.filter(core.valuesOf("a word list"), (palabra: string) => core.startsWith(palabra, "a"))'
        ],
        ["los items en my-list donde el id del item > 1", "core.filter(myList, (item) => item.id > 1)"],
        ["los items en my-list donde su id > 1", "core.filter(myList, (item) => item.id > 1)"],
        {
          title: "`que`:  su sujeto omitido, como tras `donde` (epic `language` T133)",
          input: "los items en my-list que no son 1",
          js: "core.filter(myList, (item) => item !== 1)"
        },
        ["los items en my-list que están en my-list", "core.filter(myList, (item) => core.includes(myList, item))"],
        {
          title: "cada verbo en plural, tras `y` / `o` también (epic `language` J173)",
          input: "los items en my-list que no son 1 y están en my-list",
          js: "core.filter(myList, (item) => item !== 1 && core.includes(myList, item))"
        },
        ["los items en my-list que son 1 o son 2", "core.filter(myList, (item) => item === 1 || item === 2)"]
      ]
    }
  ]
})

// cada elemento de una lista que pasa una prueba, como se leen los de un tipo (épica `data-explorer` P10, Q4)
listsEs.addRule(ListFilter, {
  syntax: "(cada|todo|toda) {arg:singular_identifier} en {list:expression} (where:donde|que) {inline_expression}?",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
      },
      tests: [["cada item en my-list donde su id > 1", "core.filter(myList, (item) => item.id > 1)"]]
    }
  ]
})

// los elementos de una lista por su palabra, los de sus listas juntos si guarda listas de ellos (épica `language` I152)
listsEs.addRule(ListItemsIn, {
  syntax: "(los|las)? {arg:plural_identifier} en {list:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            "una carta es una cosa",
            "una carta tiene un rango como un número",
            "una pila es una lista de cartas",
            "una columna es una pila"
          ].join("\n"),
          "block"
        )
      },
      tests: [
        ["cartas en las columnas", "core.mergeLists(core.everyThing(Columna))"],
        ["las cartas en las columnas", "core.mergeLists(core.everyThing(Columna))"],
        ["las pilas en las columnas", "core.everyThing(Columna)"]
      ]
    }
  ]
})

// cada elemento de una lista, como se leen los de un tipo (épica `data-explorer` P10, Q4)
listsEs.addRule(ListItemsIn, {
  syntax: "(cada|todo|toda) {arg:singular_identifier} en {list:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
      },
      tests: [["cada item en my-list", "myList"]]
    }
  ]
})

// el elemento de un bucle, su lista y la condición que cumple, para `list_iteration_where` (epic `language` T133)
listsEs.addRule(EachItemWhere, {
  syntax: "{arg:singular_identifier} (en|de|del) {list:expression} (where:donde|que) {inline_expression}?"
})

listsEs.addRule(AddNewThing, { syntax: "(añadir|agregar) {thing:expression}" })

listsEs.addRule(SortKeyField, {
  syntax: "{property:member_words}"
})

listsEs.addRule(SortKeyOrder, {
  syntax: `,? ${SORT_ORDER_WORDS.es}`,
  tests: [
    {
      compileAs: "expression",
      showAll: true,
      beforeEach(scope: P.Scope) {
        scope.variables?.add("mi-lista")
      },
      tests: [
        [
          "mi-lista ordenada por su enviado, de más reciente a más antiguo",
          "core.sortedBy(miLista, (item) => core.descending(item.enviado))"
        ],
        [
          "mi-lista ordenada por sus puntos de mayor a menor",
          "core.sortedBy(miLista, (item) => core.descending(item.puntos))"
        ],
        ["mi-lista ordenada por su enviado, de menor a mayor", "core.sortedBy(miLista, (item) => item.enviado)"],
        ["mi-lista ordenada por su nombre, al revés", "core.sortedBy(miLista, (item) => core.descending(item.nombre))"],
        ["mi-lista ordenada por su nombre z-a", "core.sortedBy(miLista, (item) => core.descending(item.nombre))"],
        ["mi-lista ordenada por su nombre a-z", "core.sortedBy(miLista, (item) => item.nombre)"]
      ]
    }
  ]
})

listsEs.addRule(ListSortedBy, {
  // agrees with its list:  `cada carta, ordenada por ...`, `las cartas, ordenadas por ...`
  syntax: ",? (ordenado|ordenada|ordenados|ordenadas) por {inline_expression}?",
  tests: [
    {
      compileAs: "expression",
      showAll: true,
      beforeEach(scope: P.Scope) {
        scope.variables?.add("mi-lista")
      },
      tests: [
        ["mi-lista ordenada por su foo", "core.sortedBy(miLista, (item) => item.foo)"],
        ["mi-lista, ordenadas por su foo", "core.sortedBy(miLista, (item) => item.foo)"]
      ]
    }
  ]
})

// según un orden que guarda la página:  `las primeras 50 mediciones ordenadas según el orden` -- only a sort a page holds
listsEs.addRule(ListSortedBy, {
  roles: { match: "value" },
  syntax: ",? (ordenado|ordenada|ordenados|ordenadas) (bySort:según|segun) {inline_expression}?"
})

listsEs.addRule(ListFilteredHere, { roles: { match: "value" }, syntax: ",? filtrado aquí" })

listsEs.addRule(ListSortedHere, { roles: { match: "value" }, syntax: ",? ordenado aquí" })

// a list, only what matches a search a page holds:  `, matching its searches` (epic `data-explorer` P3) -- after its
// comma, so `every recipe matching ...` stays a search of every field
listsEs.addRule(ListMatching, {
  roles: { match: "value" },
  syntax: ", que (coincidan|coincida) con {search:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add({ name: "cartas", datatype: "list" })
        scope.variables?.add({ name: "búsqueda", datatype: "search" })
      },
      tests: [["las cartas, que coincidan con la búsqueda", "core.matchingValue(cartas, búsqueda)"]]
    }
  ]
})

listsEs.addRule(CountRoughly, { roles: { match: "value" }, syntax: ",? más o menos" })

listsEs.addRule(ListMembershipTest, {
  syntax: "{operator:has_or_has_no} {arg:plural_identifier} (where:donde|que) {inline_expression}?",
  tests: [
    {
      compileAs: "expression",
      showAll: true,
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
        scope.variables?.add("bar")
      },
      tests: [
        ["my-list tiene items donde", "core.any(myList, () => {})"],
        ["my-list tiene items donde el item es 1", "core.any(myList, (item) => item === 1)"],
        ["my-list tiene items donde su foo es 1", "core.any(myList, (item) => item.foo === 1)"],
        ["my-list no tiene items donde item es 1", "!core.any(myList, (item) => item === 1)"],
        ["el foo del bar no tiene items donde item es 1", "!core.any(bar.foo, (item) => item === 1)"]
      ]
    }
  ]
})

listsEs.addRule(ListAdd, {
  syntax:
    "(agregar|añadir|anadir) {thing:expression} ((al|a la|a el) {method:list_end} (de|del)|a|al) {list:expression}",
  tests: [
    {
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
        scope.variables?.add("thing")
      },
      tests: [
        ["agregar thing al principio de my-list", "core.prepend(myList, thing)"],
        ["añadir thing al frente de my-list", "core.prepend(myList, thing)"],
        ["anadir thing al inicio de my-list", "core.prepend(myList, thing)"],

        ["agregar thing a my-list", "core.append(myList, thing)"],
        ["agregar thing al final de my-list", "core.append(myList, thing)"],
        ["agregar thing al fondo de my-list", "core.append(myList, thing)"],
        ["agregar thing al fin de my-list", "core.append(myList, thing)"]
      ]
    }
  ]
})

listsEs.addRule(ListPrepend, {
  syntax: "anteponer {thing:expression} (a|al) {list:expression}",
  tests: [
    {
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
        scope.variables?.add("thing")
      },
      tests: [["anteponer thing a my-list", "core.prepend(myList, thing)"]]
    }
  ]
})

listsEs.addRule(ListAppend, {
  syntax: "(anexar|adjuntar) {thing:expression} (a|al) {list:expression}",
  tests: [
    {
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
        scope.variables?.add("thing")
      },
      tests: [["anexar thing a my-list", "core.append(myList, thing)"]]
    }
  ]
})

listsEs.addRule(ListAddRelative, {
  syntax:
    "(agregar|añadir|anadir) {thing:expression} (a|al) {list:expression} {operator:before_or_after} {item:expression}",
  tests: [
    {
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
        scope.variables?.add("thing")
        scope.variables?.add("other-thing")
      },
      tests: [
        ["agregar thing a my-list antes de other-thing", "core.addBefore(myList, otherThing, thing)"],
        ["agregar thing a my-list después de other-thing", "core.addAfter(myList, otherThing, thing)"]
      ]
    }
  ]
})

listsEs.addRule(ListEmpty, {
  syntax: "(vaciar|limpiar) {list:expression}",
  tests: [
    {
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
        scope.variables?.add("deck")
      },
      tests: [
        ["vaciar my-list", "core.clear(myList)"],
        ["limpiar las cards del deck", "core.clear(deck.cards)"]
      ]
    }
  ]
})

listsEs.addRule(ListRemoveOrdinal, {
  syntax: "(quitar|eliminar) (el|la)? {position:ordinal} {arg:singular_identifier} (de|del) {list:expression}",
  tests: [
    {
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("deck")
      },
      tests: [
        ["quitar última card de deck", "core.removeItemAt(deck, -1)"],
        ["eliminar la primera card del deck", "core.removeItemAt(deck, 0)"]
      ]
    }
  ]
})

listsEs.addRule(ListRemovePosition, {
  syntax: "(quitar|eliminar) (el|la)? {arg:singular_identifier} {number:expression} (de|del) {list:expression}",
  tests: [
    {
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
      },
      tests: [["quitar item 4 de my-list", "core.removeItemAt(myList, 3)"]]
    }
  ]
})

listsEs.addRule(ListRemoveRange, {
  syntax:
    "(quitar|eliminar) (los|las)? {arg:plural_identifier} {start:expression} (a|hasta) {end:expression} (de|del) {list:expression}",
  tests: [
    {
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("my-list")
      },
      tests: [["quitar items 2 a 4 de my-list", "core.removeRangeBetween(myList, 1, 4)"]]
    }
  ]
})

// The noun comes first in Spanish, as with numbers:  `quitar las cartas primera a tercera del deck`
listsEs.addRule(ListRemoveRangeOrdinal, {
  syntax:
    "(quitar|eliminar) (los|las)? {arg:plural_identifier} {start:ordinal} (a|hasta) {end:ordinal} (de|del) {list:expression}",
  tests: [
    {
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("deck")
      },
      tests: [["quitar las cartas primera a tercera del deck", "core.removeRangeBetween(deck, 0, 3)"]]
    }
  ]
})

listsEs.addRule(ListRemove, {
  syntax: "(quitar|eliminar) {thing:expression} (de|del) {list:expression}",
  tests: [
    {
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("thing")
        scope.variables?.add("my-list")
      },
      tests: [["quitar thing de my-list", "core.remove(myList, thing)"]]
    }
  ]
})

listsEs.addRule(ListRemoveWhere, {
  syntax:
    "(quitar|eliminar) (los|las)? {arg:plural_identifier} (en|de|del|desde) {list:expression} (where:donde|que) {inline_expression}?",
  tests: [
    {
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("deck")
        scope.variables?.add("my-list")
        scope.constants?.add("clubs")
      },
      tests: [
        ["quitar items de my-list donde", "core.removeWhere(myList, () => {})"],
        [`quitar items de my-list donde item no es "ace"`, 'core.removeWhere(myList, (item) => item !== "ace")'],
        [
          "eliminar las cartas en deck donde el suit de la carta es clubs",
          'core.removeWhere(deck, (carta) => carta.suit === "clubs")'
        ],
        ["quitar cartas en deck donde su suit es clubs", 'core.removeWhere(deck, (carta) => carta.suit === "clubs")']
      ]
    }
  ]
})

listsEs.addRule(ListRemoveWith, {
  syntax: "(quitar|eliminar) {list:things_with}",
  tests: [
    {
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        scope.compile(
          ["una carta es una cosa", "una carta tiene un palo como uno de tréboles, corazones"].join("\n"),
          "block"
        )
        scope.variables?.add("palo")
      },
      tests: [
        [
          "quitar cada carta con el mismo palo",
          "core.removeWhere(core.everyThing(Carta), (carta) => carta.palo === palo)",
          "core.removeWhere(core.everyThing(Carta), (carta: Carta) => carta.palo === palo)"
        ],
        [
          "quitar las cartas con palo corazones",
          'core.removeWhere(core.everyThing(Carta), (carta) => carta.palo === "corazones")',
          'core.removeWhere(core.everyThing(Carta), (carta: Carta) => carta.palo === "corazones")'
        ]
      ]
    }
  ]
})

listsEs.addRule(ListMove, {
  syntax: "mover {thing:expression} (a|al) {list:expression}",
  tests: [
    {
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("card")
        scope.variables?.add("tableau")
      },
      tests: [
        ["mover card a tableau", "core.move(card, tableau)"],
        ["si mover card a tableau entonces imprimir 1", "if (core.move(card, tableau)) core.console.log(1)"]
      ]
    }
  ]
})

// ¿dice sí una acción?, preguntado a cada elemento (épica `language` T146):  `donde puede jugar la carta`
listsEs.addRule(CanDo, {
  syntax: "{operator:can_or_cannot} {call:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(["una carta es una cosa", '\tpara "jugarla"', "\t\tdevolver sí"].join("\n"), "block")
        scope.variables?.add({ name: "carta", datatype: "Carta" })
      },
      tests: [
        ["puede jugar la carta", "carta.jugar()"],
        ["no puede jugar la carta", "!carta.jugar()"]
      ]
    }
  ]
})

listsEs.addRule(CanTake, {
  syntax: "{operator:can_or_cannot} (agregar|añadir|anadir|tomar|aceptar) {expression:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("card")
        scope.variables?.add("tableau")
      },
      tests: [
        ["tableau puede tomar card", "core.canTake(tableau, card)"],
        ["tableau puede agregar card", "core.canTake(tableau, card)"],
        ["tableau no puede tomar card", "!core.canTake(tableau, card)"]
      ]
    }
  ]
})

listsEs.addRule(CanGiveUp, {
  syntax: "{operator:can_or_cannot} (soltar|liberar|quitar|ceder|renunciar a|dejar ir) {expression:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("card")
        scope.variables?.add("stock")
      },
      tests: [
        ["stock puede ceder card", "core.canGiveUp(stock, card)"],
        ["stock puede soltar card", "core.canGiveUp(stock, card)"],
        ["stock no puede liberar card", "!core.canGiveUp(stock, card)"]
      ]
    }
  ]
})

// el otro orden:  `la pila puede dejar ir a la carta` (epic `language` P56)
listsEs.addRule(CanGiveUp, {
  syntax: "{operator:can_or_cannot} dejar ir a {expression:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("card")
        scope.variables?.add("stock")
      },
      tests: [["stock puede dejar ir a card", "core.canGiveUp(stock, card)"]]
    }
  ]
})

// ... y `la pila no puede dejar card ir`
listsEs.addRule(CanGiveUp, {
  syntax: "{operator:can_or_cannot} dejar {expression:operand} ir",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("card")
        scope.variables?.add("stock")
      },
      tests: [["stock no puede dejar card ir", "!core.canGiveUp(stock, card)"]]
    }
  ]
})

listsEs.addRule(ListReverse, {
  syntax: "invertir ((el|la|los|las)? {arg:plural_identifier} (en|de|del))? {list:expression}",
  tests: [
    {
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("deck")
        scope.variables?.add("my-list")
      },
      tests: [
        ["invertir las cartas del deck", "core.reverse(deck)"],
        ["invertir my-list", "core.reverse(myList)"]
      ]
    }
  ]
})

listsEs.addRule(ListShuffle, {
  syntax: "(barajar|mezclar|aleatorizar) ((el|la|los|las)? {arg:plural_identifier} (en|de|del))? {list:expression}",
  tests: [
    {
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("deck")
        scope.variables?.add("my-list")
      },
      tests: [
        ["barajar cartas de deck", "core.randomize(deck)"],
        ["barajar las cartas del deck", "core.randomize(deck)"],
        ["mezclar my-list", "core.randomize(myList)"]
      ]
    }
  ]
})

// The count is `número` here:  `repetir 3 veces: imprimir el número`
listsEs.addRule(RepeatNTimes.specialize({ counterName: "número" }), {
  syntax: "repetir {number:expression} (vez|veces) (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "No statements",
          input: "repetir 1 vez:",
          js: "core.map(core.countTo(1), () => {})"
        },
        {
          title: "Inline statement",
          input: "repetir 3 veces: imprimir el número",
          js: "core.map(core.countTo(3), (número) => core.console.log(número))"
        },
        {
          title: "Nested block statement",
          input: ["repetir 3 veces:", "\timprimir el número"],
          js: "core.map(core.countTo(3), (número) => core.console.log(número))"
        },
        {
          title: "Error if nested block and inline statement",
          input: ["repetir 3 veces: imprimir 1", "\timprimir el número"],
          js: [
            "core.map(core.countTo(3), (número) => core.console.log(número))",
            "/* PARSE ERROR: Tiene a la vez una instrucción en la misma línea y un bloque con sangría debajo */"
          ]
        }
      ]
    }
  ]
})

listsEs.addRule(ListIteration, {
  syntax:
    "(para|por) cada? {item:singular_identifier} ((y|e|,) {position:singular_identifier})? (en|de|del) {list:expression} (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("deck")
        scope.variables?.add("my-list")
        scope.variables?.add("messages")
      },
      tests: [
        ["para cada card en deck:", "core.map(deck, () => {})"],
        ["para item, index en my-list:", "core.map(myList, () => {})"],
        [
          `para cada card en deck: poner el direction de la card a "down"`,
          'core.map(deck, (card) => (card.direction = "down"))'
        ],
        [
          "para message, index en messages: agregar message + index a messages",
          "core.map(messages, withSpellPositions((message, index) => core.append(messages, message + index)))",
          "core.map(messages, withSpellPositions((message, index: number) => core.append(messages, message + index)))"
        ],
        [
          "para message, index en messages: poner su list a messages",
          "core.map(messages, (message) => (message.list = messages))"
        ],

        [
          `por cada card en deck:\n\tponer el direction de la card a "down"`,
          'core.map(deck, (card) => (card.direction = "down"))'
        ],
        [
          [`para cada card en deck:`, `\tponer el direction de la card a "down"`, `\tponer el value de la card a 10`],
          ["core.map(deck, (card) => {", '  card.direction = "down"', "  card.value = 10", "})"]
        ],
        [
          ["para message y index en messages:", "\tsi index es mayor que 2 agregar message a messages"],
          [
            "core.map(messages, withSpellPositions((message, index) => {",
            "  if (index > 2) core.append(messages, message)",
            "}))"
          ],
          [
            "core.map(messages, withSpellPositions((message, index: number) => {",
            "  if (index > 2) core.append(messages, message)",
            "}))"
          ]
        ]
      ]
    }
  ]
})

// a statement once for each item of a list, the list said in it (epic `language` P55, Q59):  `add each card in the deck to the stock`
// sobre los elementos que cumplen una condición (epic `language` T133):  `para cada carta del mazo que no está en la reserva`
listsEs.addRule(ListIterationWhere, {
  syntax: "(para|por) cada? {list:each_item_where} (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.compile(["una carta es una cosa", "una pila es una lista de cartas"].join("\n"), "block")
        scope.variables?.add({ name: "mazo", datatype: "Pila" })
        scope.variables?.add({ name: "reserva", datatype: "Pila" })
      },
      tests: [
        [
          "para cada carta del mazo que no está en la reserva: imprimir eso",
          "mazo.filter((carta) => !reserva.includes(carta)).forEach((carta) => core.console.log(carta))"
        ],
        [
          "para cada carta del mazo donde no está en la reserva: imprimir eso",
          "mazo.filter((carta) => !reserva.includes(carta)).forEach((carta) => core.console.log(carta))"
        ],
        [
          ["por cada carta en el mazo que no está en la reserva", "\timprimir la carta"],
          "mazo.filter((carta) => !reserva.includes(carta)).forEach((carta) => core.console.log(carta))"
        ]
      ]
    }
  ]
})

listsEs.addRule(EachInStatement, {
  syntax: "{statement} cada {item:singular_identifier} (en|de|del) {list:expression}",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("mazo")
        scope.variables?.add("reserva")
        scope.variables?.add("pilas")
      },
      tests: [
        ["agregar cada carta en mazo a reserva", "core.map(mazo, (carta) => core.append(reserva, carta))"],
        ["imprimir cada carta de mazo", "core.map(mazo, (carta) => core.console.log(carta))"],
        {
          title: "`del mazo` es `de el mazo`:  la lista es `el mazo`",
          input: "agregar cada carta del mazo a reserva",
          js: "core.map(mazo, (carta) => core.append(reserva, carta))"
        }
      ]
    }
  ]
})

// la acción de una cosa sobre una lista de ellas, hecha a cada una (epic `language` T126):  `voltear las cartas del mazo boca abajo`
listsEs.addRule(PluralCallStatement, {
  syntax: "{statement} (los|las)? {item:plural_identifier} (en|de|del) {list:expression}",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            "una carta es una cosa",
            "\tpara voltearla boca abajo",
            "\t\timprimir 1",
            "una pila es una lista de cartas",
            "para repartir una carta sobre una pila",
            "\timprimir 2"
          ].join("\n"),
          "block"
        )
        scope.variables?.add({ name: "mazo", datatype: "Pila" })
        scope.variables?.add({ name: "reserva", datatype: "Pila" })
      },
      tests: [
        ["voltear las cartas del mazo boca abajo", "mazo.forEach((carta) => carta.voltearBocaAbajo())"],
        ["voltear las cartas en el mazo boca abajo", "mazo.forEach((carta) => carta.voltearBocaAbajo())"],
        {
          title: "lo mismo que `cada carta del`",
          input: "voltear cada carta del mazo boca abajo",
          js: "mazo.forEach((carta) => carta.voltearBocaAbajo())"
        },
        ["repartir las cartas del mazo sobre la reserva", "mazo.forEach((carta) => carta.repartirSobrePila(reserva))"]
      ]
    }
  ]
})

// el elemento nombrado por la lista:  `para películas`
listsEs.addRule(ListIterationNamedForList, { syntax: "(para|por) cada? {list:expression} (:|,)? {statement_body}?" })

// cada cosa de un tipo, el elemento nombrado por él (epic `language` T128):  `para cada columna`
listsEs.addRule(ListIterationNamedForList, {
  syntax: "(para|por) {list:each_thing} (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.compile(["una pila es una lista de cosas", "una columna es una pila"].join("\n"), "block")
      },
      tests: [
        [
          "para cada columna: imprimir eso",
          "core.map(core.everyThing(Columna), (columna) => core.console.log(columna))",
          "core.map(core.everyThing(Columna), (columna: Columna) => core.console.log(columna))"
        ],
        [
          ["para cada columna:", "\timprimir la columna"],
          "core.map(core.everyThing(Columna), (columna) => core.console.log(columna))",
          "core.map(core.everyThing(Columna), (columna: Columna) => core.console.log(columna))"
        ]
      ]
    }
  ]
})

// the item named for a value kind of several words (epic `spanish` P22)
listsEs.addRule(ListIteration, {
  syntax: "(para|por) cada? {item:kind_name} (en|de|del) {list:expression} (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.compile(["una carta es una cosa", "una carta tiene un rango como uno de as, 2, 3"].join("\n"), "block")
      },
      tests: [
        [
          "para cada rango de carta en rangos de carta: imprimir rango de carta",
          "core.map(Carta.Rangos, (rangoDeCarta) => core.console.log(rangoDeCarta))",
          "core.map(Carta.Rangos, (rangoDeCarta: (typeof Carta.Rangos)[number]) => core.console.log(rangoDeCarta))"
        ],
        [
          ["para cada rango de carta en rangos de carta:", "\timprimir eso"],
          "core.map(Carta.Rangos, (rangoDeCarta) => core.console.log(rangoDeCarta))",
          "core.map(Carta.Rangos, (rangoDeCarta: (typeof Carta.Rangos)[number]) => core.console.log(rangoDeCarta))"
        ]
      ]
    }
  ]
})

listsEs.addRule(ListRangeIteration, {
  syntax:
    "(para|por) cada? {item:identifier} (de|desde) {start:expression} (hacia abajo)? (a|hasta) {end:expression} (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        ["para cada number de 1 a 10:", "core.getRange(1, 10).forEach(() => {})"],
        [
          "para cada number desde 1 hasta 10: imprimir el number",
          "core.getRange(1, 10).forEach((number) => core.console.log(number))"
        ],
        [
          "para cada number de 1 a 10:\n\timprimir el number",
          "core.getRange(1, 10).forEach((number) => core.console.log(number))"
        ],
        // a name starting with an accented letter keeps its parameter (epic `spanish` P28)
        [
          "para índice de 1 a 7: imprimir el índice",
          "core.getRange(1, 7).forEach((índice) => core.console.log(índice))"
        ]
      ]
    }
  ]
})
