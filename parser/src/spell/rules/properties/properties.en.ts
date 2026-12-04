/**
 * The `properties` rules in English:  each rule's syntax and its tests, registered on the `properties` module's parser.
 * - The rule CLASSES are their own files, beside this one:  what a rule does, whatever the language.
 * - Registered in TIE-BREAK order, the order `index.ts` once listed them:  a tie between two rules goes to the first.
 * - Another language registers the same classes with its own syntax, in `properties.<lang>.ts` (epic `spanish`).
 */
import { P } from "spell/parser/parser"

import { properties } from "./properties.parser"
import { BodyMemberWords } from "./BodyMemberWords"
import { ItsKnownProperty } from "./ItsKnownProperty"
import { TheOwnProperty } from "./TheOwnProperty"
import { ItsOrdinal } from "./ItsOrdinal"
import { ItsProperty } from "./ItsProperty"
import { MemberWords } from "./MemberWords"
import { ObjectLiteralProperties } from "./ObjectLiteralProperties"
import { PossessiveMark } from "./PossessiveMark"
import { PossessiveOwner } from "./PossessiveOwner"
import { PossessiveProperty } from "./PossessiveProperty"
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
import { QuotedMember } from "./QuotedMember"
import { PossessiveQuotedKeyRead, QuotedKeyRead } from "./QuotedKeyRead"
import { PropertyNamedRead } from "./PropertyNamedRead"

properties.addRule(Property)

properties.addRule(MemberWords, {
  tests: [
    {
      tests: [
        { title: "one word", input: "rank", js: "rank" },
        { title: "several words", input: "short rank", js: "shortRank" },
        { title: "a blacklisted word", input: "short", js: "short" },
        { title: "dashed", input: "short-rank", js: "shortRank" },
        { title: "a structural word", input: "of", js: undefined },
        { title: "a leading preposition", input: "with jokers", js: "withJokers" },
        { title: "a preposition after the first word ends it", input: "jokers with", js: "jokers" }
      ]
    }
  ]
})

properties.addRule(BodyMemberWords, {
  tests: [
    {
      tests: [
        { title: "a name", input: "short rank", js: "shortRank" },
        { title: "a statement's first word", input: "return x", js: undefined }
      ]
    }
  ]
})

properties.addRule(DeclaredMemberWords, {
  tests: [
    {
      beforeEach(scope: P.Scope) {
        scope.compile(
          ["a card is a thing", "a card has a suit as one of clubs, hearts", "a card has a short name as text"].join(
            "\n"
          ),
          "block"
        )
      },
      tests: [
        { title: "a declared name, all its words", input: "short name", js: "shortName" },
        { title: "stops where the declared name does", input: "suit hearts", js: "suit" },
        { title: "no type declares it", input: "colour", js: undefined }
      ]
    }
  ]
})

properties.addRule(QuotedMember, {
  tests: [
    {
      tests: [
        { title: "one word", input: '"rank"', js: "rank" },
        { title: "several words", input: '"short rank"', js: "shortRank" },
        { title: "dashed", input: '"short-rank"', js: "shortRank" },
        { title: "a leading preposition", input: '"with jokers"', js: "withJokers" },
        { title: "a structural word inside (epic `spanish` P14)", input: '"side of play"', js: "sideOfPlay" },
        { title: "a structural word last", input: '"what if"', js: "whatIf" },
        { title: "a structural word first", input: '"of play"', js: undefined }
      ]
    }
  ]
})

properties.addRule(PropertyExpression, {
  syntax:
    "the {property:member_words} of ((each:each) ({expression:each_item_where}|{arg:singular_identifier} in {expression:operand})|{expression:operand})",
  tests: [
    {
      title: "resolved:  what the type declares",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            "a card is a thing",
            "a card has a suit as one of clubs, diamonds",
            "the short rank of a card is: 1",
            "the long-name of a card is: 2",
            "a deck is a list of cards",
            "the last card of a deck is: its bottom card",
            "the card is a new card",
            "the deck is a new deck"
          ].join("\n"),
          "block"
        )
      },
      tests: [
        ["the short rank of the card", "card.shortRank"],
        ["the short-rank of the card", "card.shortRank"],
        ["the long name of the card", "card.longName"],
        ["the last card of the deck", "deck.lastCard"],
        ["the short rank of the last card of the deck", "deck.lastCard.shortRank"],
        ["the suit of the card", "card.suit"],
        ["the suits of the card", "Card.Suits"]
      ]
    },
    {
      title: "a list's items:  each item's, as a list (epic `language` I155)",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            "a card is a thing",
            "a card has a suit as one of clubs, diamonds",
            "a card has a shorthand as text",
            "a deck is a list of cards",
            "a deck has a shorthand as text",
            "the card is a new card",
            "the deck is a new deck"
          ].join("\n"),
          "block"
        )
        scope.variables?.add({ name: "hand", datatype: "list of cards" })
      },
      tests: [
        {
          title: "each item",
          input: "the shorthand of each card in the deck",
          js: "core.mapToList(deck, (card) => card.shorthand)",
          ts: "core.mapToList(deck, (card: Card) => card.shorthand)"
        },
        {
          title: "each item that meets a condition",
          input: "the shorthand of each card in the deck where its suit is clubs",
          js: 'core.mapToList(deck.filter((card) => card.suit === "clubs"), (card) => card.shorthand)',
          ts: 'core.mapToList(deck.filter((card) => card.suit === "clubs"), (card: Card) => card.shorthand)'
        },
        {
          title: "the words name the items",
          input: "the shorthand of the cards in the deck",
          js: "core.mapToList(deck, (card) => card.shorthand)",
          ts: "core.mapToList(deck, (card: Card) => card.shorthand)"
        },
        {
          title: "a plural word",
          input: "the shorthands of the cards in the deck",
          js: "core.mapToList(deck, (card) => card.shorthand)",
          ts: "core.mapToList(deck, (card: Card) => card.shorthand)"
        },
        { title: "the list's own, named as the list", input: "the shorthand of the deck", js: "deck.shorthand" },
        {
          title: "the list has none:  its items'",
          input: "the shorthands of the hand",
          js: "core.mapToList(hand, (card) => card.shorthand)",
          ts: "core.mapToList(hand, (card: Card) => card.shorthand)"
        },
        {
          title: "an enumeration's value, not its values",
          input: "the suit of each card in the deck",
          js: "core.mapToList(deck, (card) => card.suit)",
          ts: "core.mapToList(deck, (card: Card) => card.suit)"
        },
        { title: "one thing:  unchanged", input: "the suit of the card", js: "card.suit" },
        { title: "the items have none:  the list's", input: "the length of the cards in the deck", js: "deck.length" }
      ]
    },
    {
      title: "a statement's `each` is still its loop:  one add per card (epic `language` I155)",
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            "a card is a thing",
            "a card has a shorthand as text",
            "a deck is a list of cards",
            "the deck is a new deck",
            "the names is a new list of text"
          ].join("\n"),
          "block"
        )
      },
      tests: [
        {
          title: "add",
          input: "add the shorthand of each card in the deck to the names",
          js: "deck.map((card) => core.append(names, card.shorthand))"
        }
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
        ["the length of the name", "name.length"],
        ["the length of the deck", "core.itemCountOf(deck)"],
        ["the year of the due", "core.yearOf(due)"],
        ["the hour of the due", "core.hourOf(due)"],
        ["the short date of the due", "core.shortDate(due)"],
        ["the long time of the due", "core.longTime(due)"],
        { title: "unknown type:  a loose read, as before", input: "the length of bar", js: "bar.length" }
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
        ["the foo of bar", "bar.foo"],
        ["the foo of the bar", "bar.foo"],
        ["the foo of the bar of the baz", "baz.bar.foo"],
        ["the foo-bar of the baz", "baz.fooBar"],
        { title: "several undeclared words:  not a property read", input: "the foo bar of the baz", js: undefined },
        { title: "a blacklisted word:  not a loose read", input: "the if of the baz", js: undefined }
      ]
    }
  ]
})

// its tests:  the table of what a name means inside an action, `NameMeanings.test.ts`
properties.addRule(TheOwnProperty, {
  syntax: "{definite_article} {property:member_words}",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "an action in an app's outline for another type reads the app's members (epic `language` P55)",
          input: [
            'a "card" is a thing',
            'a "pile" is a list of cards',
            "solitaire is an app",
            '\t"stock" is a new pile',
            "\tto play a card",
            "\t\tprint the stock"
          ],
          js: [
            "export class Card extends Thing {",
            "  play() {",
            "    core.console.log(solitaire.stock)",
            "  }",
            "}",
            'core.describeAction(Card, "play", { title: "Play Card", undoneAs: "Play Card" })',
            "export class Pile extends List {",
            "  static instanceType = Card",
            "}",
            "export class Solitaire extends App {",
            '  static elementTag = core.defineElement(this, "test_properties", "App")',
            "",
            '  // "stock" is a new pile',
            '  static { this.declareProp("stock", { init: () => new Pile({ id: "stock" }), early: true }) }',
            '  get stock() { return this.getProp("stock") }',
            '  set stock(value) { this.setProp("stock", value) }',
            "}",
            "export const solitaire = new Solitaire()"
          ],
          ts: [
            "export class Card extends Thing {",
            "  play() {",
            "    core.console.log(solitaire.stock)",
            "  }",
            "}",
            'core.describeAction(Card, "play", { title: "Play Card", undoneAs: "Play Card" })',
            "export class Pile extends List<Card> {",
            "  static instanceType = Card",
            "}",
            "export class Solitaire extends App {",
            '  static elementTag = core.defineElement(this, "test_properties", "App")',
            "",
            '  // "stock" is a new pile',
            '  @prop({ init: () => new Pile({ id: "stock" }), early: true })',
            "  accessor stock!: Pile",
            "}",
            "",
            "/**",
            " * `<test-properties-app>`:  a solitaire, drawn in its own element, e.g. by `draw the solitaire`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its solitaire's properties;  its methods call its solitaire's.",
            " * - What every view's element does, e.g. drawing its solitaire, is `SpellElement`'s.",
            " */",
            "export class SolitaireElement extends SpellElement<Solitaire> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-properties-app", "solitaire", [',
            '    { name: "stock", kind: "json", description: "Its stock." }',
            "  ])",
            "}",
            "core.useElement(Solitaire, SolitaireElement)",
            "export const solitaire = new Solitaire()"
          ]
        }
      ]
    }
  ]
})

properties.addRule(PossessiveMark, { roles: { match: "name" } })
properties.addRule(PossessiveOwner)

properties.addRule(PropertyNamedRead, {
  syntax: "{expression:possessive_owner} {possessive_mark} \\( {name:expression} \\) property",
  tests: [
    {
      title: "a property named by what the brackets hold:  a variable's text, or a place's property",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("row")
        scope.variables?.add("prop")
      },
      tests: [
        ["row's (prop) property", "core.propertyNamed(row, prop)"],
        ["the row's (prop) property", "core.propertyNamed(row, prop)"],
        ['the row\'s ("start time") property', 'core.propertyNamed(row, "start time")'],
        ["the row's (prop) property's length", "core.propertyNamed(row, prop).length"]
      ]
    }
  ]
})

properties.addRule(QuotedKeyRead, {
  syntax: "the {key:text} of {expression:operand}",
  tests: [
    {
      title: "a key in quotes, read as written;  one its type declares, by its name or words, that member",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            "a gadget is a thing",
            'a gadget has a "checked at" as a date',
            "a gadget has a raw as an object",
            "the gadget is a new gadget"
          ].join("\n"),
          "block"
        )
      },
      tests: [
        ['the "run_by" of the gadget', "gadget.run_by"],
        ['the "Display Title" of the gadget', 'gadget["Display Title"]'],
        ['the "owner" of the raw of the gadget', "gadget.raw.owner"],
        ['the "checked_at" of the gadget', "gadget.checkedAt"],
        ['the "checked at" of the gadget', "gadget.checkedAt"]
      ]
    }
  ]
})

properties.addRule(PossessiveQuotedKeyRead, {
  syntax: "{expression:possessive_owner} {possessive_mark} {key:text}",
  tests: [
    {
      title: "a key in quotes, read as written, after an `'s`",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          ["a gadget is a thing", "a gadget has a raw as an object", "the gadget is a new gadget"].join("\n"),
          "block"
        )
      },
      tests: [
        ['the gadget\'s "run_by"', "gadget.run_by"],
        ["the gadget's raw's \"x-total\"", 'gadget.raw["x-total"]']
      ]
    }
  ]
})

// more tests:  `NameMeanings.test.ts`, inside an action
properties.addRule(PossessiveProperty, {
  syntax: "{expression:possessive_owner} {possessive_mark} {property:member_words}",
  tests: [
    {
      title: "resolved:  what the type declares, as `the X of Y`",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            "a card is a thing",
            "a card has a suit as one of clubs, diamonds",
            "a card has a friend as a card",
            "the short rank of a card is: 1",
            "a deck is a list of cards",
            "the card is a new card",
            "the deck is a new deck"
          ].join("\n"),
          "block"
        )
      },
      tests: [
        ["the card's short rank", "card.shortRank"],
        ["the card’s short rank", "card.shortRank"],
        ["the card's suit", "card.suit"],
        ["the card's friend's short rank", "card.friend.shortRank"],
        ["the short rank of the card's friend", "card.friend.shortRank"],
        ["the deck's length", "deck.length"],
        ["the first card of the deck's suit", "deck.firstItem?.suit"],
        { title: "spaced apart:  not a possessive, so only `the card`", input: "the card 's suit", js: "card" },
        { title: "the s not touching:  only `the card`", input: "the card' s suit", js: "card" }
      ]
    },
    {
      title: "a plural's apostrophe alone (T23):  as `the X of Y`",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            "a card is a thing",
            "a card has a suit as one of clubs, diamonds",
            "a boss is a thing",
            "a boss has a name as text",
            "a deck is a list of cards",
            "the cards is a new deck",
            "the boss is a new boss"
          ].join("\n"),
          "block"
        )
      },
      tests: [
        ["the cards' length", "cards.length"],
        ["the cards’ length", "cards.length"],
        ["the cards' names", "cards.names"],
        ["the boss' name", "boss.name"],
        ["the boss' name's length", "boss.name.length"],
        ["the length of the boss' name", "boss.name.length"],
        { title: "a word touching it after:  a contraction, not a possessive", input: "the cards'n suit", js: "cards" }
      ]
    },
    {
      title: "loose:  one word, nothing need declare",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add("bar")
      },
      tests: [
        ["bar's foo", "bar.foo"],
        ["the bar's foo", "bar.foo"],
        ["bar's foo's baz", "bar.foo.baz"]
      ]
    }
  ]
})

properties.addRule(ItsKnownProperty, {
  syntax: "its {property:member_words}",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.compile(["a card is a thing", "the short rank of a card is: 1"].join("\n"), "block")
      },
      tests: [
        [
          ["get a new card", "print its short rank"],
          ["const it = new Card()", "core.console.log(it.shortRank)"]
        ],
        [
          ["get a new card", "print its short rank + 1"],
          ["const it = new Card()", "core.console.log(it.shortRank + 1)"]
        ]
      ]
    }
  ]
})

properties.addRule(ItsProperty, {
  syntax: "its {property}",
  tests: [
    {
      title: "tracks `it` when it var defined explicitly",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add({ name: "it", output: "it" })
      },
      tests: [
        ["its foo", "it.foo"],
        ["the foo of its bar", "it.bar.foo"]
      ]
    },
    {
      title: "tracks `it` when it var defined via get",
      compileAs: "block",
      tests: [
        [
          ["get a new thing", "print its foo"],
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
        ["its foo", "other.foo"],
        ["the foo of its bar", "other.bar.foo"]
      ]
    },
    {
      title: "maps to `this` when `it` is not defined",
      compileAs: "expression",
      tests: [
        ["its foo", "this.foo"],
        ["the foo of its bar", "this.bar.foo"]
      ]
    }
  ]
})

properties.addRule(ItsOrdinal, {
  syntax: "its {ordinal} {arg:singular_identifier}",
  tests: [
    {
      title: "tracks `it` when it var defined explicitly",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add({ name: "it", output: "it" })
      },
      tests: [
        ["its third foo", "core.getItemAt(it, 2)"],
        ["its last card", "core.getItemAt(it, -1)"]
      ]
    },
    {
      title: "tracks `it` when it var defined via get",
      compileAs: "block",
      tests: [
        [
          ["get a new thing", "print its last item"],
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
      tests: [["its third thing", "core.getItemAt(other, 2)"]]
    },
    {
      title: "maps to `this` when `it` is not defined",
      compileAs: "expression",
      tests: [["its third thing", "core.getItemAt(this, 2)"]]
    }
  ]
})

properties.addRule(ObjectLiteralProperty, {
  syntax: "(property:{member_words}|{property}) (=|is|of) {value:expression}",
  tests: [
    {
      beforeEach(scope: P.Scope) {
        scope.variables?.add("bar")
      },
      tests: [
        [``, undefined],
        [`a = 1`, `a: 1`],
        [`b = yes`, `b: true`],
        [`c = "quoted"`, `c: "quoted"`],
        [`b = the foo of the bar`, `b: bar.foo`],

        [`length is 1`, `length: 1`],
        [`rank of "queen"`, `rank: "queen"`],
        [`short rank is 1`, "shortRank: 1"],

        // TODO: `{property}` converts to `foo_bar` before we get here
        [`foo-bar = 1`, "fooBar: 1"]
      ]
    }
  ]
})

properties.addRule(NamedObjectLiteralProperty, {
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

properties.addRule(FlagObjectLiteralProperty, {
  syntax: "{property}",
  tests: [{ tests: [[`jokers`, `jokers: true`]] }]
})

properties.addRule(FlagObjectLiteralProperty, {
  syntax: "{property:declared_member_words}",
  tests: [
    {
      beforeEach(scope: P.Scope) {
        scope.compile(["a card is a thing", "a card has a face up as yes or no"].join("\n"), "block")
      },
      tests: [[`face up`, `faceUp: true`]]
    }
  ]
})

properties.addRule(SaidObjectLiteralProperty, {
  syntax: "{property:declared_member_words} {value:expression}",
  tests: [
    {
      beforeEach(scope: P.Scope) {
        scope.compile(
          ["a card is a thing", "a card has a suit as one of clubs, hearts", "a card has a short name as text"].join(
            "\n"
          ),
          "block"
        )
      },
      tests: [
        [`suit hearts`, `suit: "hearts"`],
        [`short name "foo"`, `shortName: "foo"`],
        [`colour red`, undefined]
      ]
    }
  ]
})

properties.addRule(TheObjectLiteralProperty, {
  syntax: "the {property:declared_member_words}",
  tests: [
    {
      beforeEach(scope: P.Scope) {
        scope.compile(
          ["a card is a thing", "a card has a suit as one of clubs, hearts", "a card has a short name as text"].join(
            "\n"
          ),
          "block"
        )
        scope.variables?.add("suit")
      },
      tests: [
        [`the suit`, `suit: suit`],
        [`the suit of the deck`, undefined]
      ]
    }
  ]
})

properties.addRule(ObjectLiteralProperties, {
  syntax: "[{object_literal_property} (,|and)]",
  tests: [
    {
      beforeEach(scope: P.Scope) {
        scope.variables?.add("bar")
      },
      tests: [
        [``, undefined],
        [`a = 1`, `{ a: 1 }`],
        [`a = 1,`, `{ a: 1 }`],
        [`a = 1, b = yes, c = "quoted"`, [`{`, `  a: 1,`, `  b: true,`, `  c: "quoted"`, `}`]],
        [`a = 1, b = the foo of the bar`, `{ a: 1, b: bar.foo }`],

        [`length is 1, rank of "queen"`, `{ length: 1, rank: "queen" }`],

        // TODO: `{property}` converts to `foo_bar` before we get here
        [`foo-bar = 1`, "{ fooBar: 1 }"]
      ]
    }
  ]
})
