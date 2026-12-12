/**
 * The `classes` rules in English:  each rule's syntax and its tests, registered on the `classes` module's parser.
 * - The rule CLASSES are their own files, beside this one:  what a rule does, whatever the language.
 * - Registered in the order the rules were registered before (`index.ts`):  a tie between two rules goes to the first.
 * - Another language registers the same classes with its own syntax, in `classes.<lang>.ts` (epic `spanish`).
 */
import { P } from "spell/parser/parser"
import { Wording } from "spell/parser/spell/rules/expressions"

import { classes } from "./classes.parser"
import { AThingsProperty } from "./AThingsProperty"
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
import { DefinePropertyHas, RULES } from "./DefinePropertyHas"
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
import { ListGuard, CAN_MOVE, CAN_NEVER_MOVE, ITEMS_DRAGGABLE, DROPPABLE_WHEN } from "./ListGuard"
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
import { DragAndDrop, OLD_ABILITY_WORDS, ABILITY_CONDITION } from "./DragAndDrop"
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

/** A type head's abilities before its kind, a comma between them optional:  `a draggable, clickable two sided view`. */
const ABILITIES = "([ability:{draggable_or_droppable} ,?] ,?)?"

/** A json document's most:  `a "data file" is a json document, up to 1 MB`;  units as `keep a copy`'s (`size_unit`). */
const UP_TO = "(, up to {size:number} {unit:size_unit})?"

/** A viewable list's abilities AFTER `viewable`, a comma before each optional:  `a viewable, droppable list of cards`. */
const MORE_ABILITIES = "(,? [ability:{draggable_or_droppable} ,?])?"

/** Where a property's value starts, a comma before it optional:  `starting at 0`, `starting with "world"`. */
const STARTING = "(,)? starting (at|as|with|value) {start:expression}"

////////////////
// ## Word rules:  each language's words for one thing, and what each form means (`Wording`)
////////////////

// A json document, for `create_type`'s `, up to 1 MB`:  only it takes a size (epic `system-page` T62)
classes.addRule(Wording.specialize({ ruleName: "json_document", meanings: ["json_document"] }), {
  syntax: "((json_document:json document|json-document))"
})

// Which way a list's item moves, for `list_guard`:  `a pile can let go of a card if: ...` means `give_up`
classes.addRule(Wording.specialize({ ruleName: "take_or_give_up", meanings: ["take", "give_up"] }), {
  syntax: "((take:add|take)|(give_up:release|remove|give up|let go of))"
})

// What a type's things may be, for `drag_and_drop`:  dragged, dropped on, or selected
classes.addRule(Wording.specialize({ ruleName: "drag_or_drop", meanings: ["dragged", "dropped_on", "selected"] }), {
  syntax: "((dragged:dragged)|(dropped_on:dropped on)|(selected:selected))"
})

// When a list's drag handler runs, for `drag_handler`:  `when a card is dropped on it`
classes.addRule(
  Wording.specialize({ ruleName: "drag_moment", meanings: ["dragged_over", "dragged_out_of", "dropped_on"] }),
  {
    syntax: "((dragged_over:dragged over)|(dragged_out_of:dragged out of|dragged out)|(dropped_on:dropped on|dropped))"
  }
)

// No wait, for `items_reordered`:  `- its items can be reordered immediately`
classes.addRule(Wording.specialize({ ruleName: "right_away", meanings: ["immediately"] }), {
  syntax: "((immediately:immediately|right away))"
})

// The same, as adjectives, for `drag_and_drop`:  `is draggable`, `is not droppable`, `clickable when ...`
classes.addRule(
  Wording.specialize({
    ruleName: "draggable_or_droppable",
    meanings: ["dragged", "dropped_on", "selected", "clicked"]
  }),
  {
    syntax: "((dragged:draggable)|(dropped_on:droppable)|(selected:selectable)|(clicked:clickable))"
  }
)

// What starts a condition, for `list_guard`:  `when`, or the old `if`, which still works with a warning (Q42)
classes.addRule(Wording.specialize({ ruleName: "when_or_if", meanings: ["when", "if"] }), {
  syntax: "((when:when)|(if:if))"
})

// Which bound, for `must_rule`:  `be at least 3 letters long`
classes.addRule(Wording.specialize({ ruleName: "at_least_or_at_most", meanings: ["at_least", "at_most"] }), {
  syntax: "((at_least:at least)|(at_most:at most))"
})

// Which kind of text, for `must_rule` and `type_specifier_text_kind`:  `as a url`, `must be an email`
classes.addRule(Wording.specialize({ ruleName: "url_or_email", meanings: ["url", "email"] }), {
  syntax: "((url:url)|(email:email))"
})

// Which drawing a type writes, for `draw_it`:  `to draw it` is `draw`;  a list's `to draw each item` is `draw_each_item`,
// and its `to draw its placeholder`, what it shows while it's empty, `draw_its_placeholder`
classes.addRule(
  Wording.specialize({ ruleName: "draw_method", meanings: ["draw", "draw_each_item", "draw_its_placeholder"] }),
  {
    syntax: "((draw:draw it)|(draw_each_item:draw each item)|(draw_its_placeholder:draw its placeholder))"
  }
)

// a slot's drawing, quoted:  `to "draw its front":` -- the words before the slot's name (epic `elemental-spell` P5)
classes.addRule(Wording.specialize({ ruleName: "draw_its_slot", meanings: ["draw_its_slot"] }), {
  syntax: "((draw_its_slot:draw its|draw the))"
})

classes.addRule(WithNestedStatements, {
  syntax: "(where|with)? :",
  tests: [
    {
      // matched only:  its statement compiles, never this
      compileAs: "with_nested_statements",
      tests: [
        ["where:", "where :"],
        ["with:", "with :"],
        [":", ":"]
      ]
    }
  ]
})

// ... and `where` with no colon (P10)
classes.addRule(WithNestedStatements, {
  syntax: "where",
  tests: [{ compileAs: "with_nested_statements", tests: [["where", "where"]] }]
})

classes.addRule(CreateType, {
  roles: { band: "thing", type: "declaration", ability: "name", superType: "name" },
  syntax: `(a|an) {type:type_words} (aka {aka:singular_type})? is (a|an) ${ABILITIES} {superType:type} (with {defaults:object_literal_properties})? ${UP_TO} (, aka {aka:quoted_type})? {with_nested_statements}?`,
  tests: [
    {
      compileAs: "statement",
      tests: [
        ["a card is a thing", "export class Card extends Thing {}"],
        ["a deck is a list", "export class Deck extends List {}"],
        ["a bank account is a thing", "export class BankAccount extends Thing {}"],
        ["a bank account aka account is a thing", "export class BankAccount extends Thing {}"],
        ["a card in play is a thing", "export class CardInPlay extends Thing {}"],
        ["a box of the year aka box is a thing", "export class BoxOfTheYear extends Thing {}"],
        [
          "a card is a view",
          ["export class Card extends View {", '  static elementTag = core.defineElement(this, "test_classes")', "}"],
          [
            "export class Card extends View {",
            '  static elementTag = core.defineElement(this, "test_classes")',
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
            "}",
            "core.useElement(Card, CardElement)"
          ]
        ],
        // `a card is a two sided view` gets the two sided view's own lines (epic `elemental-spell` P5):
        // see `parserTests/codeSpellGrows.test.ts`
        [
          "a home is a page",
          ["export class Home extends Page {", '  static elementTag = core.defineElement(this, "test_classes")', "}"],
          [
            "export class Home extends Page {",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "}",
            "",
            "/**",
            " * `<test-classes-home>`:  a home, drawn in its own element, e.g. by `draw the home`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its home's properties;  its methods call its home's.",
            " * - What every view's element does, e.g. drawing its home, is `SpellElement`'s.",
            " */",
            "export class HomeElement extends SpellElement<Home> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-home", "home", [])',
            "}",
            "core.useElement(Home, HomeElement)"
          ]
        ],
        [
          "a pile is a viewable list",
          [
            "export class Pile extends ViewableList {",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "}"
          ],
          [
            "export class Pile extends ViewableList {",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "}",
            "",
            "/**",
            " * `<test-classes-pile>`:  a pile, drawn in its own element, e.g. by `draw the pile`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its pile's properties;  its methods call its pile's.",
            " * - What every view's element does, e.g. drawing its pile, is `SpellElement`'s.",
            " */",
            "export class PileElement extends SpellElement<Pile> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-pile", "pile", [])',
            "}",
            "core.useElement(Pile, PileElement)"
          ]
        ]
      ]
    },
    {
      compileAs: "block",
      tests: [
        ["a card is a thing where:", "export class Card extends Thing {}"],
        ["a card is a thing:", "export class Card extends Thing {}"],
        [
          ["a card is a thing with:", "\t- it has a rank as a number"],
          [
            "export class Card extends Thing {",
            "  // - it has a rank as a number",
            '  static { this.declareProp("rank", { type: "number" }) }',
            '  get rank() { return this.getProp("rank") }',
            '  set rank(value) { this.setProp("rank", value) }',
            "}"
          ],
          [
            "export class Card extends Thing {",
            "  // - it has a rank as a number",
            '  @prop({ type: "number" })',
            "  accessor rank!: number",
            "}"
          ]
        ]
      ]
    }
  ]
})

classes.addRule(CreateType, {
  syntax: `(a|an) {type:quoted_type} is (a|an) ${ABILITIES} {superType:type} (with {defaults:object_literal_properties})? ${UP_TO} (, aka {aka:quoted_type})? {with_nested_statements}?`,
  tests: [
    { compileAs: "statement", tests: [['a "card" is a thing', "export class Card extends Thing {}"]] },
    { compileAs: "block", tests: [['a "card" is a thing where:', "export class Card extends Thing {}"]] },
    {
      // a json document's most:  its own, or 1 MB (epic `system-page` T62)
      compileAs: "statement",
      tests: [
        [
          'a "data file" is a json document, up to 2 KB',
          ["export class DataFile extends Thing {", "  static keepsEveryKey = true", "  static mostBytes = 2000", "}"]
        ],
        [
          'a "data file" is a json document',
          [
            "export class DataFile extends Thing {",
            "  static keepsEveryKey = true",
            "  static mostBytes = 1000000",
            "}"
          ]
        ]
      ]
    },
    {
      // several abilities, a comma between them optional (epic `language` I112)
      compileAs: "block",
      tests: [
        [
          'a "card" is a draggable, clickable two sided view where:',
          [
            "export class Card extends TwoSidedView {",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  static draggable = true",
            "",
            "  static clickable = true",
            "}"
          ],
          [
            "export class Card extends TwoSidedView {",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  static draggable = true",
            "",
            "  static clickable = true",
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
            "}",
            "core.useElement(Card, CardElement)"
          ]
        ],
        [
          'a "card" is a draggable clickable two sided view where:',
          [
            "export class Card extends TwoSidedView {",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  static draggable = true",
            "",
            "  static clickable = true",
            "}"
          ],
          [
            "export class Card extends TwoSidedView {",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  static draggable = true",
            "",
            "  static clickable = true",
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
            "}",
            "core.useElement(Card, CardElement)"
          ]
        ]
      ]
    },
    {
      // its own values for its kind's properties, on its line (epic `language` P55):  as its body's lines would be
      compileAs: "block",
      tests: [
        {
          title: "a type's own value for its kind's property:  `with layout \"vertical\"`, or `layout = vertical`",
          input: [
            'a "pile" is a thing',
            '\tits "layout" is one of stacked or vertical',
            '\tits "size" is a number',
            'a "column" is a pile with layout "vertical", size = 3'
          ],
          js: [
            "export class Pile extends Thing {",
            '  // - its "layout" is one of stacked or vertical',
            '  static Layouts = ["stacked", "vertical"]',
            '  static { this.declareProp("layout", { oneOf: Pile.Layouts }) }',
            '  get layout() { return this.getProp("layout") }',
            '  set layout(value) { this.setProp("layout", value) }',
            "",
            '  // - its "size" is a number',
            '  static { this.declareProp("size", { type: "number" }) }',
            '  get size() { return this.getProp("size") }',
            '  set size(value) { this.setProp("size", value) }',
            "}",
            "export class Column extends Pile {",
            "  get layout() {",
            '    return "vertical"',
            "  }",
            "  get size() {",
            "    return 3",
            "  }",
            "}"
          ],
          ts: [
            "export type Layout = (typeof Pile.Layouts)[number]",
            "",
            "export class Pile extends Thing {",
            '  // - its "layout" is one of stacked or vertical',
            '  static Layouts = ["stacked", "vertical"] as const',
            "  @prop({ oneOf: () => Pile.Layouts })",
            "  accessor layout!: Layout",
            "",
            '  // - its "size" is a number',
            '  @prop({ type: "number" })',
            "  accessor size!: number",
            "}",
            "export class Column extends Pile {",
            "  get layout(): Layout {",
            '    return "vertical"',
            "  }",
            "  get size(): number {",
            "    return 3",
            "  }",
            "}"
          ]
        },
        {
          title: "a property its kind hasn't:  an error naming it",
          input: ['a "pile" is a thing', 'a "column" is a pile with width = 3'],
          js: [
            "export class Pile extends Thing {}",
            "/* PARSE ERROR: A pile has no width:  a type's line gives values only to what its kind has */"
          ]
        }
      ]
    }
  ]
})

// a kind of measure and its units (epic `language` P23):  `length is a dimension:`;  tests:  `tests/spell/Dimensions.test.ts`
classes.addRule(DefineDimension, { syntax: "{type:type_words} is (a|an) dimension {with_nested_statements}?" })

// a unit's name, and each other name it goes by:  `"centimeter", aka "cm"`
classes.addRule(UnitNames, { syntax: "[names:{name:text} (, aka)]" })

// a dimension's base unit:  `- its base is "meter", aka "m"`
classes.addRule(DimensionBase, { syntax: "{type:subject_its} base is {unit:unit_names}" })

// a dimension's other units:  `- one "inch", aka "in", is 2.54 cm`;  `- one "fahrenheit", aka "°F", is 5/9 °C, starting at 32`
classes.addRule(DimensionUnit, {
  syntax: "one {unit:unit_names} , is {top:number} (/ {bottom:number})? {of:unit_words} (, starting at {start:number})?"
})

// a page's layout, on its line (epic `mockup` T39):  `systems is a page, in the bare layout`, `login is a page, no layout`;
// then whether it fills the window, sharing its height out:  `home is a page, filling the window`
const PAGE_LAYOUT = "(, in the {layout:type_words}|, (no_layout:no layout))? (, (fills_window:filling the window))?"

classes.addRule(CreateOneOfAKind, {
  roles: { band: "thing", type: "declaration", ability: "name", superType: "name" },
  syntax: `{type:type_words} is (a|an) ${ABILITIES} {superType:type} (with {defaults:object_literal_properties})? (, aka {aka:quoted_type})? ${PAGE_LAYOUT} {with_nested_statements}?`,
  tests: [
    {
      compileAs: "statement",
      tests: [
        [
          "solitaire is an app",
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
        ["solitaire is a thing", undefined]
      ]
    }
  ]
})

// its kind bold, a name, its commas plain:  `a viewable, droppable list of cards`, `una lista visible de cartas`
classes.addRule(CreateListType, {
  roles: {
    band: "thing",
    type: "declaration",
    ability: "name",
    instanceType: "name",
    literal: { viewable: "name", list: "name", of: "name", lista: "name", visible: "name", de: "name", del: "name" }
  },
  syntax: "create a type (named|called) {type} as (a|an) list of {instanceType:type}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [
          "create a type named hand as a list of cards",
          ["export class Hand extends List {", "  static instanceType = Card", "}"],
          ["export class Hand extends List<Card> {", "  static instanceType = Card", "}"]
        ]
      ]
    }
  ]
})

// TODO: "{plural_type} are a list of ..."
classes.addRule(CreateListType, {
  syntax: `(a|an) {type:type_words} (aka {aka:singular_type})? is (a|an) ${ABILITIES} list of {instanceType:type} {with_nested_statements}?`,
  tests: [
    {
      compileAs: "statement",
      tests: [
        [
          "a deck is a list of cards",
          ["export class Deck extends List {", "  static instanceType = Card", "}"],
          ["export class Deck extends List<Card> {", "  static instanceType = Card", "}"]
        ]
      ]
    },
    {
      compileAs: "block",
      tests: [
        [
          "a deck is a list of cards with:",
          ["export class Deck extends List {", "  static instanceType = Card", "}"],
          ["export class Deck extends List<Card> {", "  static instanceType = Card", "}"]
        ]
      ]
    }
  ]
})

classes.addRule(CreateListType, {
  syntax: `(a|an) {type:quoted_type} is (a|an) ${ABILITIES} list of {instanceType:type} {with_nested_statements}?`,
  tests: [
    {
      compileAs: "statement",
      tests: [
        [
          'a "deck" is a list of cards',
          ["export class Deck extends List {", "  static instanceType = Card", "}"],
          ["export class Deck extends List<Card> {", "  static instanceType = Card", "}"]
        ]
      ]
    },
    {
      compileAs: "block",
      tests: [
        [
          'a "deck" is a list of cards with:',
          ["export class Deck extends List {", "  static instanceType = Card", "}"],
          ["export class Deck extends List<Card> {", "  static instanceType = Card", "}"]
        ]
      ]
    }
  ]
})

classes.addRule(ReopenType, {
  roles: { band: "thing" },
  syntax: "(a|an) {type} {with_nested_statements}?"
})

// its kind bold, a name, its commas plain:  `a viewable, droppable list of cards`, `una lista visible de cartas`
classes.addRule(CreateViewableListType, {
  roles: {
    band: "thing",
    type: "declaration",
    ability: "name",
    instanceType: "name",
    literal: { viewable: "name", list: "name", of: "name", lista: "name", visible: "name", de: "name", del: "name" }
  },
  syntax: `(a|an) {type:type_words} (aka {aka:singular_type})? is (a|an) ${ABILITIES} viewable ${MORE_ABILITIES} list of {instanceType:type} {with_nested_statements}?`,
  tests: [
    {
      compileAs: "statement",
      tests: [
        [
          "a pile is a viewable list of cards",
          [
            "export class Pile extends ViewableList {",
            "  static instanceType = Card",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "}"
          ],
          [
            "export class Pile extends ViewableList<Card> {",
            "  static instanceType = Card",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "}",
            "",
            "/**",
            " * `<test-classes-pile>`:  a pile, drawn in its own element, e.g. by `draw the pile`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its pile's properties;  its methods call its pile's.",
            " * - What every view's element does, e.g. drawing its pile, is `SpellElement`'s.",
            " */",
            "export class PileElement extends SpellElement<Pile> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-pile", "pile", [])',
            "}",
            "core.useElement(Pile, PileElement)"
          ]
        ]
      ]
    },
    {
      compileAs: "block",
      tests: [
        [
          "a pile is a viewable list of cards with:",
          [
            "export class Pile extends ViewableList {",
            "  static instanceType = Card",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "}"
          ],
          [
            "export class Pile extends ViewableList<Card> {",
            "  static instanceType = Card",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "}",
            "",
            "/**",
            " * `<test-classes-pile>`:  a pile, drawn in its own element, e.g. by `draw the pile`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its pile's properties;  its methods call its pile's.",
            " * - What every view's element does, e.g. drawing its pile, is `SpellElement`'s.",
            " */",
            "export class PileElement extends SpellElement<Pile> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-pile", "pile", [])',
            "}",
            "core.useElement(Pile, PileElement)"
          ]
        ]
      ]
    }
  ]
})

// ... with its name quoted, as an outline names it:  `a "pile" is a viewable list of cards where:`
classes.addRule(CreateViewableListType, {
  syntax: `(a|an) {type:quoted_type} is (a|an) ${ABILITIES} viewable ${MORE_ABILITIES} list of {instanceType:type} {with_nested_statements}?`,
  tests: [
    {
      // its abilities before `viewable` or after it, a comma between them optional (epic `language` I112)
      compileAs: "block",
      tests: [
        [
          'a "pile" is a viewable, droppable list of cards where:',
          [
            "export class Pile extends ViewableList {",
            "  static instanceType = Card",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  static droppable = true",
            "}"
          ],
          [
            "export class Pile extends ViewableList<Card> {",
            "  static instanceType = Card",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  static droppable = true",
            "}",
            "",
            "/**",
            " * `<test-classes-pile>`:  a pile, drawn in its own element, e.g. by `draw the pile`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its pile's properties;  its methods call its pile's.",
            " * - What every view's element does, e.g. drawing its pile, is `SpellElement`'s.",
            " */",
            "export class PileElement extends SpellElement<Pile> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-pile", "pile", [])',
            "}",
            "core.useElement(Pile, PileElement)"
          ]
        ],
        [
          'a "pile" is a viewable droppable list of cards where:',
          [
            "export class Pile extends ViewableList {",
            "  static instanceType = Card",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  static droppable = true",
            "}"
          ],
          [
            "export class Pile extends ViewableList<Card> {",
            "  static instanceType = Card",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  static droppable = true",
            "}",
            "",
            "/**",
            " * `<test-classes-pile>`:  a pile, drawn in its own element, e.g. by `draw the pile`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its pile's properties;  its methods call its pile's.",
            " * - What every view's element does, e.g. drawing its pile, is `SpellElement`'s.",
            " */",
            "export class PileElement extends SpellElement<Pile> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-pile", "pile", [])',
            "}",
            "core.useElement(Pile, PileElement)"
          ]
        ],
        [
          'a "pile" is a droppable viewable list of cards where:',
          [
            "export class Pile extends ViewableList {",
            "  static instanceType = Card",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  static droppable = true",
            "}"
          ],
          [
            "export class Pile extends ViewableList<Card> {",
            "  static instanceType = Card",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  static droppable = true",
            "}",
            "",
            "/**",
            " * `<test-classes-pile>`:  a pile, drawn in its own element, e.g. by `draw the pile`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its pile's properties;  its methods call its pile's.",
            " * - What every view's element does, e.g. drawing its pile, is `SpellElement`'s.",
            " */",
            "export class PileElement extends SpellElement<Pile> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-pile", "pile", [])',
            "}",
            "core.useElement(Pile, PileElement)"
          ]
        ],
        [
          'a "pile" is a droppable, viewable, selectable list of cards where:',
          [
            "export class Pile extends ViewableList {",
            "  static instanceType = Card",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  static droppable = true",
            "",
            "  static selectable = true",
            "}"
          ],
          [
            "export class Pile extends ViewableList<Card> {",
            "  static instanceType = Card",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  static droppable = true",
            "",
            "  static selectable = true",
            "}",
            "",
            "/**",
            " * `<test-classes-pile>`:  a pile, drawn in its own element, e.g. by `draw the pile`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its pile's properties;  its methods call its pile's.",
            " * - What every view's element does, e.g. drawing its pile, is `SpellElement`'s.",
            " */",
            "export class PileElement extends SpellElement<Pile> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-pile", "pile", [])',
            "}",
            "core.useElement(Pile, PileElement)"
          ]
        ]
      ]
    }
  ]
})

classes.addRule(CSSBlock, {
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          ["a card is a view:", "\t<css>", "\t\t.red { color: crimson }", "\t</css>"],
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

classes.addRule(MarkdownDescription, {
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          ["a card is a thing:", "\t<markdown>", "\t\tA playing card:  **{rank}** of *suit*.", "\t</markdown>"],
          ["export class Card extends Thing {", '  static description = "A playing card:  **{rank}** of *suit*."', "}"]
        ],
        // a page's stories (epic `mockup` P6):  what it must let people do, its `static stories`
        [
          [
            "a card is a thing:",
            "\t<stories>",
            '\t\t<story "S1">deal a card</story>',
            '\t\t<story "S2" done>As a player, I want to turn a card over</story>',
            "\t</stories>"
          ],
          [
            "export class Card extends Thing {",
            '  static stories = "<story \\"S1\\">deal a card</story>\\n<story \\"S2\\" done>As a player, I want to turn a card over</story>"',
            "}"
          ]
        ],
        // not in an outline:  says where it goes
        [
          ["<markdown>", "\tHello", "</markdown>"],
          "/* PARSE ERROR: A <markdown> block goes in a type's outline, as its description, or in a drawing:  return <markdown>...</markdown> */"
        ]
      ]
    }
  ]
})

classes.addRule(BelongsToOne, {
  roles: { band: "property" },
  syntax: "(a|an) {type} belongs to one {list:type}",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse(["a card is a thing", "a pile is a list of cards", "a bag is a list of things"].join("\n"), "block")
      },
      tests: [
        [
          "a card belongs to one pile",
          [
            'Object.defineProperty(Card.prototype, "pile", {',
            "  get() {",
            "    return Pile.ownerOf(this)",
            "  },",
            "  configurable: true",
            "})",
            'Object.defineProperty(Card.prototype, "lastPile", {',
            "  get() {",
            "    return Pile.lastOwnerOf(this)",
            "  },",
            "  configurable: true",
            "})",
            "Pile.exclusive = true"
          ],
          [
            "export interface Card { readonly pile: Pile }",
            'Object.defineProperty(Card.prototype, "pile", {',
            "  get(this: Card) {",
            "    return Pile.ownerOf(this)!",
            "  },",
            "  configurable: true",
            "})",
            "export interface Card { readonly lastPile: any /* spell: type unknown */ }",
            'Object.defineProperty(Card.prototype, "lastPile", {',
            "  get(this: Card) {",
            "    return Pile.lastOwnerOf(this)",
            "  },",
            "  configurable: true",
            "})",
            "Pile.exclusive = true"
          ]
        ],
        {
          title: "a built-in item type:  no member, it'd go on a type every project shares",
          input: "a thing belongs to one bag",
          js: "Bag.exclusive = true"
        },
        {
          title: "both types MUST be declared above",
          input: "a card belongs to one hand",
          js: `/* PARSE ERROR: Can't say "a card belongs to one hand" yet:  declare "a hand is a list of cards" above it */`
        },
        {
          title: "the list type MUST be a list of the project's",
          input: ["a card belongs to one list", "a card belongs to one card"],
          js: [
            `/* PARSE ERROR: Can't say "a card belongs to one list":  every list would hold a card once */`,
            `/* PARSE ERROR: Can't say "a card belongs to one card":  a card isn't a list */`
          ]
        }
      ]
    }
  ]
})

// in an outline body:  `- it belongs to a deck` -- tests in `parserTests/outline.test.ts`
classes.addRule(BelongsToOne, { syntax: "{type:subject_it} belongs to (one|a|an) {list:type}" })

// ... and with the subject left out (P8):  `- belongs to a pile`
classes.addRule(BelongsToOne, { syntax: "{type:subject_implied} belongs to (one|a|an) {list:type}" })

classes.addRule(CanBelongToMany, {
  syntax: "(a|an) {type:known_type} can belong to many {list:known_type}",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse(["a card is a thing", "a pile is a list of cards"].join("\n"), "block")
      },
      tests: [["a card can belong to many piles", ""]]
    }
  ]
})

// `a card can be dragged`, `a pile can be dropped on`:  the old words, one release more, with a warning (epic `debut` P27)
classes.addRule(OLD_ABILITY_WORDS, {
  syntax: "(a|an) {type:known_type} can be {what:drag_or_drop}",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse(["a card is a view", "a pile is a viewable list of cards"].join("\n"), "block")
      },
      tests: [
        ["a card can be dragged", "Card.draggable = true"],
        ["a pile can be dropped on", "Pile.droppable = true"],
        ["a card can be selected", "Card.selectable = true"]
      ]
    }
  ]
})

// ONE word per ability:  `a card is draggable`, `a pile is not droppable`, `a card is clickable when it is face down`
classes.addRule(DragAndDrop, {
  roles: { band: "plain" },
  syntax: `(a|an) {type:known_type} {is:is_or_is_not} {what:draggable_or_droppable}`,
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse(["a card is a view", "a pile is a viewable list of cards"].join("\n"), "block")
      },
      tests: [
        ["a card is draggable", "Card.draggable = true"],
        ["a pile is droppable", "Pile.droppable = true"],
        ["a card is not draggable", "Card.draggable = false"],
        ["a card is selectable", "Card.selectable = true"],
        ["a card is clickable", "Card.clickable = true"]
      ]
    }
  ]
})

// with a condition (Q42, Q47):  `a card is clickable when it is face down`, the colon optional
classes.addRule(DragAndDrop, {
  syntax: `(a|an) {type:known_type} {is:is_or_is_not} {what:draggable_or_droppable} ${ABILITY_CONDITION}`,
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse(["a card is a view", "a card has a rank as a number"].join("\n"), "block")
      },
      tests: [
        [
          "a card is clickable when its rank is 1",
          [
            'Object.defineProperty(Card.prototype, "clickableWhen", {',
            "  get() {",
            "    return this.rank === 1",
            "  },",
            "  configurable: true",
            "})",
            "Card.clickable = true"
          ],
          [
            "export interface Card { readonly clickableWhen: boolean }",
            'Object.defineProperty(Card.prototype, "clickableWhen", {',
            "  get(this: Card) {",
            "    return this.rank === 1",
            "  },",
            "  configurable: true",
            "})",
            "Card.clickable = true"
          ]
        ],
        [
          "a card is draggable when: its rank > 1",
          [
            'Object.defineProperty(Card.prototype, "draggableWhen", {',
            "  get() {",
            "    return this.rank > 1",
            "  },",
            "  configurable: true",
            "})",
            "Card.draggable = true"
          ],
          [
            "export interface Card { readonly draggableWhen: boolean }",
            'Object.defineProperty(Card.prototype, "draggableWhen", {',
            "  get(this: Card) {",
            "    return this.rank > 1",
            "  },",
            "  configurable: true",
            "})",
            "Card.draggable = true"
          ]
        ]
      ]
    }
  ]
})

// in a list type's outline body -- tests in `parserTests/outline.test.ts`:
// `- when a card is dropped on it:` and its short forms (epic `debut` P27, Q47):
// `on` or `when`, the small words optional, "on it" understood --
// `- on card dropped:`, `- when a card is dragged out of it:`, `- while card dragged over:`
// (with no article, only a type it knows:  `something` is any thing)
classes.addRule(DragHandler, {
  roles: {
    band: "action",
    item: "blank",
    moment: "declaration",
    over: "declaration",
    literal: {
      something: "declaration",
      it: "declaration",
      algo: "declaration",
      él: "declaration",
      ella: "declaration",
      ello: "declaration"
    }
  },
  syntax: "(on|when) (a|an) {item:type} is? {moment:drag_moment} it? (:|,)? {statement_body}?"
})
classes.addRule(DragHandler, {
  syntax: "(on|when) {item:known_type} is? {moment:drag_moment} it? (:|,)? {statement_body}?"
})
classes.addRule(DragHandler, { syntax: "(on|when) something is? {moment:drag_moment} it? (:|,)? {statement_body}?" })
classes.addRule(DragHandler, { syntax: "while (a|an) {item:type} is? {over:drag_moment} it? (:|,)? {statement_body}?" })
classes.addRule(DragHandler, { syntax: "while {item:known_type} is? {over:drag_moment} it? (:|,)? {statement_body}?" })
classes.addRule(DragHandler, { syntax: "while something is? {over:drag_moment} it? (:|,)? {statement_body}?" })
// in a list type's outline body -- tests in `parserTests/outline.test.ts`:  `- its items can be reordered`
classes.addRule(ItemsReordered, {
  syntax: "{type:subject_its} items can be reordered (after {seconds:number} (second|seconds)|{now:right_away})?"
})

// in a type's outline body -- tests in `parserTests/outline.test.ts`:
// `- it is draggable`, `- is droppable`, the old `- it can be dragged`;  and with no "it is" (Q47):
// `- draggable`, `- clickable when it is face down`
for (const subject of ["subject_it", "subject_implied"]) {
  classes.addRule(OLD_ABILITY_WORDS, { syntax: `{type:${subject}} can be {what:drag_or_drop}` })
  classes.addRule(DragAndDrop, {
    syntax: `{type:${subject}} {is:is_or_is_not} {what:draggable_or_droppable}`
  })
  classes.addRule(DragAndDrop, {
    syntax: `{type:${subject}} {is:is_or_is_not} {what:draggable_or_droppable} ${ABILITY_CONDITION}`
  })
}
classes.addRule(DragAndDrop, { syntax: `{type:subject_implied} {what:draggable_or_droppable}` })
classes.addRule(DragAndDrop, { syntax: `{type:subject_implied} {what:draggable_or_droppable} ${ABILITY_CONDITION}` })

classes.addRule(SavedInline, {
  syntax: "(a|an) {type:known_type} is saved inline",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse(["a dated-event is a thing", "a card is a view"].join("\n"), "block")
      },
      tests: [
        ["a dated-event is saved inline", "DatedEvent.savedInline = true"],
        {
          title: "a view too:  saved inside, as every thing is by default",
          input: "a card is saved inline",
          js: "Card.savedInline = true"
        },
        {
          title: "not a built-in type:  every project shares it",
          input: "a thing is saved inline",
          js: `/* PARSE ERROR: Can't save thing inline:  it's built in, and every project shares it */`
        }
      ]
    }
  ]
})

// in an outline body:  `- it is saved inline` -- tests in `parserTests/outline.test.ts`
classes.addRule(SavedInline, { syntax: "{type:subject_it} is saved inline" })

classes.addRule(SavedInline, { syntax: "{type:subject_implied} is saved inline" })

classes.addRule(SavedInFile, {
  syntax: "(a|an) {type:known_type} is saved in its own file",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse("a person is a thing", "block")
      },
      tests: [
        ["a person is saved in its own file", "Person.savedInFile = true"],
        {
          title: "not a built-in type:  every project shares it",
          input: "a thing is saved in its own file",
          js: `/* PARSE ERROR: Can't save thing in its own file:  it's built in, and every project shares it */`
        }
      ]
    }
  ]
})

// in an outline body:  `- it is saved in its own file` -- tests in `parserTests/outline.test.ts`
classes.addRule(SavedInFile, { syntax: "{type:subject_it} is saved in its own file" })

classes.addRule(SavedInFile, { syntax: "{type:subject_implied} is saved in its own file" })

classes.addRule(PublishedAs, {
  syntax: "(a|an) {type:known_type} is published as {name:text}",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse("a status is a thing", "block")
      },
      tests: [
        ['a status is published as "xyz.statusphere.status"', 'Status.publishedAs = "xyz.statusphere.status"'],
        {
          title: "a schema's name is an NSID",
          input: 'a status is published as "statuses"',
          js: `/* PARSE ERROR: "statuses" can't name a schema:  it reads like a domain written backwards, then a name of letters and digits, e.g. "com.example.recipe" */`
        },
        {
          title: "not a built-in type:  every project shares it",
          input: 'a thing is published as "com.example.thing"',
          js: `/* PARSE ERROR: Can't publish thing's records:  it's built in, and every project shares it */`
        }
      ]
    }
  ]
})

classes.addRule(PublishedAs, {
  syntax: "(a|an) {type:known_type} is published",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse("a recipe is a thing", "block")
      },
      tests: [["a recipe is published", "Recipe.publishedAs = true"]]
    }
  ]
})

// in an outline body:  `- it is published as "xyz.statusphere.status"`
classes.addRule(PublishedAs, { syntax: "{type:subject_it} is published as {name:text}" })

classes.addRule(PublishedAs, { syntax: "{type:subject_implied} is published as {name:text}" })

classes.addRule(PublishedAs, { syntax: "{type:subject_it} is published" })

classes.addRule(PublishedAs, { syntax: "{type:subject_implied} is published" })

classes.addRule(VersionStep, {
  syntax: "(a|an) {type:known_type} version {version:number} renames {from:identifier} to {to:identifier}",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse("a person is a thing", "block")
      },
      tests: [
        ["a person version 2 renames name to names", 'Person.v2RenamesName = "names"'],
        ["a person version 4 renames nick-name to nickname", 'Person.v4RenamesNickName = "nickname"'],
        {
          title: "a version step starts at version 2",
          input: "a person version 1 renames name to names",
          js: "/* PARSE ERROR: A version step starts at version 2:  a file with no version is version 1 */"
        }
      ]
    }
  ]
})

classes.addRule(VersionStep, {
  syntax: "(a|an) {type:known_type} version {version:number} (drops:drops) {from:identifier}",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse("a person is a thing", "block")
      },
      tests: [["a person version 3 drops nickname", "Person.v3DropsNickname = true"]]
    }
  ]
})

classes.addRule(UpgradeMethod, {
  syntax: "to upgrade \\( (a|an) {type:known_type} \\) to version {version:number} :? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse(["a person is a thing", "a person has a name as text"].join("\n"), "block")
      },
      tests: [
        [
          'to upgrade (a person) to version 4: set its name to "x"',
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
          input: 'to upgrade (a person) to version 1: set its name to "x"',
          js: "/* PARSE ERROR: An upgrade starts at version 2:  a file with no version is version 1 */"
        }
      ]
    }
  ]
})

classes.addRule(ListGuard, {
  roles: {
    band: "property",
    literal: { draggable: "name", droppable: "name", arrastrables: "name", soltable: "name" }
  },
  syntax: `(a|an) {type:known_type} ${CAN_MOVE}`,
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse(["a card is a thing", "a pile is a list of cards"].join("\n"), "block")
      },
      tests: [
        [
          "a pile can take a card when: it is empty",
          ["Pile.prototype.canTake = function (card) {", "  return this.isEmpty", "}"],
          [
            "export interface Pile { canTake(card: Card): boolean }",
            "Pile.prototype.canTake = function (this: Pile, card: Card) {",
            "  return this.isEmpty",
            "}"
          ]
        ],
        {
          title: "an indented body, `the pile` and `the card`",
          input: [
            "a pile can add a card when:",
            "\tif the pile is empty return yes",
            "\treturn the card is not the last card of the pile"
          ],
          js: [
            "Pile.prototype.canTake = function (card) {",
            "  if (this.isEmpty) return true",
            "  return card !== this.lastItem",
            "}"
          ],
          ts: [
            "export interface Pile { canTake(card: Card): boolean }",
            "Pile.prototype.canTake = function (this: Pile, card: Card) {",
            "  if (this.isEmpty) return true",
            "  return card !== this.lastItem",
            "}"
          ]
        },
        [
          "a pile can give up a card when: the card is its last card",
          ["Pile.prototype.canGiveUp = function (card) {", "  return card === this.lastItem", "}"],
          [
            "export interface Pile { canGiveUp(card: Card): boolean }",
            "Pile.prototype.canGiveUp = function (this: Pile, card: Card) {",
            "  return card === this.lastItem",
            "}"
          ]
        ],
        [
          "a pile can let go of a card if: yes",
          ["Pile.prototype.canGiveUp = function (card) {", "  return true", "}"],
          [
            "export interface Pile { canGiveUp(card: Card): boolean }",
            "Pile.prototype.canGiveUp = function (this: Pile, card: Card) {",
            "  return true",
            "}"
          ]
        ]
      ]
    }
  ]
})

classes.addRule(ListGuard, {
  syntax: `(a|an) {type:known_type} ${CAN_NEVER_MOVE}`,
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.parse(["a card is a thing", "a pile is a list of cards"].join("\n"), "block")
      },
      tests: [
        [
          "a pile can never let go of a card",
          ["Pile.prototype.canGiveUp = function (card) {", "  return false", "}"],
          [
            "export interface Pile { canGiveUp(card: Card): boolean }",
            "Pile.prototype.canGiveUp = function (this: Pile, card: Card) {",
            "  return false",
            "}"
          ]
        ],
        [
          "a pile can never take a card",
          ["Pile.prototype.canTake = function (card) {", "  return false", "}"],
          [
            "export interface Pile { canTake(card: Card): boolean }",
            "Pile.prototype.canTake = function (this: Pile, card: Card) {",
            "  return false",
            "}"
          ]
        ]
      ]
    }
  ]
})

// in a list type's outline body -- tests in `parserTests/outline.test.ts`:
// - `- it can take a card if: ...`, `- it can never let go of a card`, `- it can never take a card`
// - and with the subject left out:  `- can take a card if: ...`
for (const subject of ["subject_it", "subject_implied"]) {
  for (const guard of [CAN_MOVE, CAN_NEVER_MOVE]) {
    classes.addRule(ListGuard, { syntax: `{type:${subject}} ${guard}` })
  }
}
// the short forms (epic `debut` P27, Q47) -- tests in `parserTests/outline.test.ts`:
// `- its cards are draggable when the card is face up`, `- droppable when the card is one lower`
classes.addRule(ListGuard.specialize({ shortFor: "give_up" }), { syntax: ITEMS_DRAGGABLE })
classes.addRule(ListGuard.specialize({ shortFor: "take" }), { syntax: DROPPABLE_WHEN })
classes.addRule(ListGuard.specialize({ shortFor: "take" }), {
  syntax: "{type:subject_it} is droppable when :? {expression_body}"
})

classes.addRule(NewThing, {
  roles: { type: "name", literal: { a: "name", new: "name", un: "name", una: "name", nuevo: "name", nueva: "name" } },
  syntax: "a new {type:known_type} ((with|where|whose) {props:object_literal_properties})?",
  tests: [
    {
      title: "creates normal types",
      compileAs: "expression",
      tests: [
        [`a new thing`, `new Thing()`],
        [`a new Thing with a = 1, b = yes`, `new Thing({ a: 1, b: true })`]
      ]
    },
    {
      title: "creates base types",
      compileAs: "expression",
      tests: [
        ["a new Object", "new Object()"],
        ["a new object with a = 1, b = yes", "new Object({ a: 1, b: true })"],
        { title: "a new date is this moment", input: "a new date", js: "new Date()" }
      ]
    },
    {
      title: "a property named alone takes the variable of its name, unless it's a yes or no (epic `language` T121)",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            'a "card" is a thing',
            '\tits "rank" is a number',
            '\tits "suit" is text',
            '\tits "face up" is yes or no'
          ].join("\n"),
          "block"
        )
        scope.variables?.add("rank")
        scope.variables?.add("suit")
        scope.variables?.add("face up")
      },
      tests: [
        ["a new card with rank and suit", "new Card({ rank: rank, suit: suit })"],
        [
          "a new card with rank, suit and face up",
          ["new Card({", "  rank: rank,", "  suit: suit,", "  faceUp: true", "})"]
        ],
        ["a new card with rank = 1, suit", "new Card({ rank: 1, suit: suit })"]
      ]
    },
    {
      title: "... and stays a flag when no variable goes by its name",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(['a "card" is a thing', '\tits "rank" is a number'].join("\n"), "block")
      },
      tests: [["a new card with rank", "new Card({ rank: true })"]]
    }
  ]
})

classes.addRule(NewList, {
  syntax: "a new (list|List) of {instanceType:type}? {items:dashed_list}?",
  tests: [
    {
      compileAs: "expression",
      tests: [
        [`a new list`, `new List()`],
        [`a new List`, `new List()`],
        [
          `a new list of objects`,
          `new List({ instanceType: "Object" })`,
          'new List<Object>({ instanceType: "Object" })'
        ],
        [
          `a new list of numbers`,
          `new List({ instanceType: "number" })`,
          'new List<number>({ instanceType: "number" })'
        ],
        [`a new list of Todos`, `new List({ instanceType: "Todo" })`, 'new List<Todo>({ instanceType: "Todo" })']
      ]
    }
  ]
})

classes.addRule(CreateThing, {
  syntax: "create (a|an) new? {type:known_type} ((with|where|whose) {props:object_literal_properties})?",
  tests: [
    {
      title: "creates normal objects properly",
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        scope.types?.add("Thing")
      },
      tests: [
        [`create a Thing`, `new Thing()`],
        [`create a Thing with a = 1, b = yes`, `new Thing({ a: 1, b: true })`],
        // `new` may be said:  `create a new task with title = "Shop"` (epic `spanish` P28)
        [`create a new Thing with a = 1`, "new Thing({ a: 1 })"]
      ]
    },
    {
      title: "a property named alone takes the variable of its name, as `a new ...` does (epic `language` J159)",
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            'a "card" is a thing',
            '\tits "rank" is a number',
            '\tits "suit" is text',
            '\tits "face up" is yes or no'
          ].join("\n"),
          "block"
        )
        scope.variables?.add("rank")
        scope.variables?.add("suit")
        scope.variables?.add("face up")
      },
      tests: [
        ["create a card with rank and suit", "new Card({ rank: rank, suit: suit })"],
        [
          "create a new card with rank, suit and face up",
          ["new Card({", "  rank: rank,", "  suit: suit,", "  faceUp: true", "})"]
        ]
      ]
    },
    {
      title: "... and stays a flag when no variable goes by its name",
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        scope.compile(['a "card" is a thing', '\tits "rank" is a number'].join("\n"), "block")
      },
      tests: [["create a card with rank", "new Card({ rank: true })"]]
    },
    {
      title: "creates base types",
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.types?.add("Object")
        scope.types?.add("List")
      },
      tests: [
        ["create an object", "new Object()"],
        ["create an object with a = 1, b = yes", "new Object({ a: 1, b: true })"],
        // FIXME: the following don't make sense if they have arguments...
        ["create a List", "new List()"],
        ["create a list", "new List()"]
        // FIXME: the following don't make sense in JS but are legal parse-wise

        //           ["create text", "new String()"],
        //           ["create character", "new Character()"],
        //           ["create number", "new Number()"],
        //           ["create integer", "new Integer()"],
        //           ["create decimal", "new Decimal()"],
        //           ["create boolean", "new Boolean()"],
      ]
    }
  ]
})

classes.addRule(TypeSpecifierEnum, {
  roles: { enumeration: "choice" },
  syntax: "as (either|one of) {enumeration:identifier_list}",
  tests: [
    {
      tests: [
        ["as either red or black", '["red", "black"]'],
        ["as one of clubs, diamonds, hearts, spades", '["clubs", "diamonds", "hearts", "spades"]']
      ]
    }
  ]
})

classes.addRule(TypeSpecifierDatatype, {
  syntax: "as (a|an)? {datatype:singular_type}",
  tests: [
    {
      tests: [
        ["as a number", "number"],
        ["as an automobile", "Automobile"]
      ]
    }
  ]
})

classes.addRule(TypeSpecifierInstance, {
  syntax: "as ({new_list}|{new_thing})",
  tests: [
    {
      tests: [
        ["as a new thing", "new Thing()"],
        ["as a new thing with a=1, b = true", "new Thing({ a: 1, b: true })"],
        [
          "as a new list of numbers",
          'new List({ instanceType: "number" })',
          'new List<number>({ instanceType: "number" })'
        ]
      ]
    }
  ]
})

classes.addRule(TypeSpecifierYesOrNo, {
  syntax: "as either? (yes or no|true or false)",
  tests: [{ tests: [["as yes or no", "choice"]] }]
})

classes.addRule(ClassMember, {
  syntax: "{type:known_type} {member:member_words}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            "a card is a thing",
            "a card has a suit as one of clubs, diamonds",
            "a bank-account is a thing",
            "a bank-account has an account-type as one of savings, checking",
            "a deck is a list of cards with:",
            '\t- "ranks" as one of ace, king'
          ].join("\n"),
          "block"
        )
      },
      tests: [
        // a property's own list is its kind's plural too, `card suit`:  `kind_values` reads it the same
        ["card suits", "Card.Suits"],
        ["Card Suits", "Card.Suits"],
        ["bank-account account-types", "BankAccount.AccountTypes"],
        // a value kind's list, on the type whose body names it
        ["deck ranks", "Deck.Ranks"],
        { title: "not a class variable", input: "card ranks", js: undefined }
      ]
    }
  ]
})

classes.addRule(DefinePropertyHas, {
  roles: { band: "property" },
  syntax: `(a|an) {type:singular_type} has (a|an|a property)? {property:member_words} {specifier:type_specifier}? ${RULES}`,
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          "a player has a name as text",
          [
            "// a player has a name as text",
            'Player.declareProp("name", { type: "text" })',
            'Object.defineProperty(Player.prototype, "name", {',
            '  get() { return this.getProp("name") },',
            '  set(value) { this.setProp("name", value) },',
            "  configurable: true",
            "})"
          ],
          [
            "export interface Player { name: string }",
            "// a player has a name as text",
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
            "a card is a thing",
            "a card has a suit as one of clubs, diamonds, hearts or spades",
            "card = a new card"
          ].join("\n"),
          "block"
        )
      },
      compileAs: "statement",
      tests: [
        // every way to reach an enumeration names its class variable --
        // was CODE-DEBT "Enumerated properties are reachable under inconsistent names"
        ["print Card suits", "core.console.log(Card.Suits)"],
        ["print card suits", "core.console.log(Card.Suits)"],
        ["print the suit of the card is in card suits", "core.console.log(core.includes(Card.Suits, card.suit))"],
        ["print the suit of the card", "core.console.log(card.suit)"],
        ["print the suits of the card", "core.console.log(Card.Suits)"],
        ["print the number of card suits", "core.console.log(core.itemCountOf(Card.Suits))"]
      ]
    },
    {
      title: "an enumeration through `its`, and on a dashed type",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            "a card is a thing",
            "a card has a suit as one of clubs, diamonds, hearts or spades",
            "a bank-account is a thing",
            "a bank-account has an account-type as one of savings or checking"
          ].join("\n"),
          "block"
        )
      },
      compileAs: "block",
      tests: [
        [
          ["get a new card", "print its suits"],
          ["const it = new Card()", "core.console.log(Card.Suits)"]
        ],
        ["print bank-account account-types", "core.console.log(BankAccount.AccountTypes)"]
      ]
    },
    {
      title:
        "every thing has an `id`, built in;  a type whose data has one of its own keeps it apart, `spell id` still Spell's (epic `data` P54)",
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.compile(["a person is a thing", "a club is a list of people"].join("\n"), "block")
      },
      tests: [
        {
          input: ["a person has a type as text", "person = a new person", "print the type of the person"],
          js: [
            "// a person has a type as text",
            'Person.declareProp("type", { type: "text" })',
            'Object.defineProperty(Person.prototype, "type", {',
            '  get() { return this.getProp("type") },',
            '  set(value) { this.setProp("type", value) },',
            "  configurable: true",
            "})",
            "export const person = new Person()",
            "core.console.log(person.type)"
          ],
          ts: [
            "export interface Person { type: string }",
            "// a person has a type as text",
            'Person.declareProp("type", { type: "text" })',
            'Object.defineProperty(Person.prototype, "type", {',
            '  get(this: Person): string { return this.getProp("type") as string },',
            '  set(this: Person, value: string) { this.setProp("type", value) },',
            "  configurable: true",
            "})",
            "export const person = new Person()",
            "core.console.log(person.type)"
          ]
        },
        {
          input: ["person = a new person", "print the type of the person"],
          js: ["export const person = new Person()", "core.console.log(person.spellType)"]
        },
        {
          input: ["person = a new person", "print the spell type of the person", "print the spell id of the person"],
          js: [
            "export const person = new Person()",
            "core.console.log(person.spellType)",
            "core.console.log(person.id)"
          ]
        },
        {
          input: [
            "a person has an id as a number",
            "person = a new person",
            "print the id of the person",
            "print the spell id of the person"
          ],
          js: [
            "// a person has an id as a number",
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
            "// a person has an id as a number",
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
          input: "a person has an id as text",
          js: [
            "// a person has an id as text",
            'Person.declareProp("idField", { type: "text", storedAs: "id" })',
            'Object.defineProperty(Person.prototype, "idField", {',
            '  get() { return this.getProp("idField") },',
            '  set(value) { this.setProp("idField", value) },',
            "  configurable: true",
            "})"
          ],
          ts: [
            "export interface Person { idField: string }",
            "// a person has an id as text",
            'Person.declareProp("idField", { type: "text", storedAs: "id" })',
            'Object.defineProperty(Person.prototype, "idField", {',
            '  get(this: Person): string { return this.getProp("idField") as string },',
            '  set(this: Person, value: string) { this.setProp("idField", value) },',
            "  configurable: true",
            "})"
          ]
        },
        {
          input: "a club has an id",
          js: [
            "// a club has an id",
            'Club.declareProp("idField", { storedAs: "id" })',
            'Object.defineProperty(Club.prototype, "idField", {',
            '  get() { return this.getProp("idField") },',
            '  set(value) { this.setProp("idField", value) },',
            "  configurable: true",
            "})"
          ],
          ts: [
            "export interface Club { idField: any /* spell: type unknown */ }",
            "// a club has an id",
            'Club.declareProp("idField", { storedAs: "id" })',
            'Object.defineProperty(Club.prototype, "idField", {',
            '  get(this: Club): any /* spell: type unknown */ { return this.getProp("idField") },',
            '  set(this: Club, value: any /* spell: type unknown */) { this.setProp("idField", value) },',
            "  configurable: true",
            "})"
          ]
        },
        {
          input: ["person = a new person", "print the id of the person"],
          js: ["export const person = new Person()", "core.console.log(person.id)"]
        },
        {
          input: ["person = a new person", 'set the id of the person to "owen"'],
          js: ["export const person = new Person()", 'person.id = "owen"']
        },
        {
          input: ["club = a new club", "print the id of the club"],
          js: ["export const club = new Club()", "core.console.log(club.id)"]
        }
      ]
    },
    {
      title: "every list has a `name`, built in, which a type may still declare, as text (epic `spanish` P15)",
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.compile(["a card is a thing", "a pile is a list of cards"].join("\n"), "block")
      },
      tests: [
        {
          input: ["pile = a new pile", "print the name of the pile"],
          js: ["export const pile = new Pile()", "core.console.log(pile.name)"]
        },
        {
          input: ["pile = a new pile", 'set the name of the pile to "stock"'],
          js: ["export const pile = new Pile()", 'pile.name = "stock"']
        },
        {
          input: 'pile = a new pile with name = "stock"',
          js: 'export const pile = new Pile({ name: "stock" })'
        },
        {
          input: "a pile has a name as text",
          js: [
            "// a pile has a name as text",
            'Pile.declareProp("name", { type: "text" })',
            'Object.defineProperty(Pile.prototype, "name", {',
            '  get() { return this.getProp("name") },',
            '  set(value) { this.setProp("name", value) },',
            "  configurable: true",
            "})"
          ],
          ts: [
            "export interface Pile { name: string }",
            "// a pile has a name as text",
            'Pile.declareProp("name", { type: "text" })',
            'Object.defineProperty(Pile.prototype, "name", {',
            '  get(this: Pile): string { return this.getProp("name") as string },',
            '  set(this: Pile, value: string) { this.setProp("name", value) },',
            "  configurable: true",
            "})"
          ]
        },
        {
          input: "a pile has a name as number",
          js: '/* PARSE ERROR: Can\'t add "name" to Pile as number:  every list has one, built in, as text */'
        },
        {
          title: "a thing has no `name` built in:  any type will do",
          input: "a card has a name as number",
          js: [
            "// a card has a name as number",
            'Card.declareProp("name", { type: "number" })',
            'Object.defineProperty(Card.prototype, "name", {',
            '  get() { return this.getProp("name") },',
            '  set(value) { this.setProp("name", value) },',
            "  configurable: true",
            "})"
          ],
          ts: [
            "export interface Card { name: number }",
            "// a card has a name as number",
            'Card.declareProp("name", { type: "number" })',
            'Object.defineProperty(Card.prototype, "name", {',
            '  get(this: Card): number { return this.getProp("name") as number },',
            '  set(this: Card, value: number) { this.setProp("name", value) },',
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
        scope.compile("a friend-list is a thing", "block")
      },
      tests: [
        {
          input: "a friend-list has people as a new list of people",
          js: [
            "// a friend-list has people as a new list of people",
            'FriendList.declareProp("people", { itemType: "Person", init: () => new List({ instanceType: "Person" }) })',
            'Object.defineProperty(FriendList.prototype, "people", {',
            '  get() { return this.getProp("people") },',
            '  set(value) { this.setProp("people", value) },',
            "  configurable: true",
            "})"
          ],
          ts: [
            "export interface FriendList { people: List<Person> }",
            "// a friend-list has people as a new list of people",
            'FriendList.declareProp("people", { itemType: "Person", init: () => new List<Person>({ instanceType: "Person" }) })',
            'Object.defineProperty(FriendList.prototype, "people", {',
            '  get(this: FriendList): List<Person> { return this.getProp("people") as List<Person> },',
            '  set(this: FriendList, value: List<Person>) { this.setProp("people", value) },',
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
        scope.compile("a card is a thing", "block")
      },
      tests: [
        [
          "a card has short rank as text",
          [
            "// a card has short rank as text",
            'Card.declareProp("shortRank", { type: "text" })',
            'Object.defineProperty(Card.prototype, "shortRank", {',
            '  get() { return this.getProp("shortRank") },',
            '  set(value) { this.setProp("shortRank", value) },',
            "  configurable: true",
            "})"
          ],
          [
            "export interface Card { shortRank: string }",
            "// a card has short rank as text",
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

classes.addRule(DefinePropertyHas, {
  syntax: `{type:plural_type} have (a|an|a property)? {property:member_words} {specifier:type_specifier}? ${RULES}`,
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          "cards have a direction as either up or down",
          [
            "// cards have a direction as either up or down",
            'Card.Directions = ["up", "down"]',
            'Card.declareProp("direction", { oneOf: Card.Directions })',
            'Object.defineProperty(Card.prototype, "direction", {',
            '  get() { return this.getProp("direction") },',
            '  set(value) { this.setProp("direction", value) },',
            "  configurable: true",
            "})"
          ],
          [
            "// cards have a direction as either up or down",
            'Card.Directions = ["up", "down"]',
            "export interface Card { direction: (typeof Card.Directions)[number] }",
            'Card.declareProp("direction", { oneOf: Card.Directions })',
            'Object.defineProperty(Card.prototype, "direction", {',
            '  get(this: Card): (typeof Card.Directions)[number] { return this.getProp("direction") as (typeof Card.Directions)[number] },',
            '  set(this: Card, value: (typeof Card.Directions)[number]) { this.setProp("direction", value) },',
            "  configurable: true",
            "})"
          ]
        ],
        [
          "todos have a title as text",
          [
            "// todos have a title as text",
            'Todo.declareProp("title", { type: "text" })',
            'Object.defineProperty(Todo.prototype, "title", {',
            '  get() { return this.getProp("title") },',
            '  set(value) { this.setProp("title", value) },',
            "  configurable: true",
            "})"
          ],
          [
            "export interface Todo { title: string }",
            "// todos have a title as text",
            'Todo.declareProp("title", { type: "text" })',
            'Object.defineProperty(Todo.prototype, "title", {',
            '  get(this: Todo): string { return this.getProp("title") as string },',
            '  set(this: Todo, value: string) { this.setProp("title", value) },',
            "  configurable: true",
            "})"
          ]
        ],
        [
          "todos have a property completed as yes or no",
          [
            "// todos have a property completed as yes or no",
            'Todo.declareProp("completed", { type: "choice" })',
            'Object.defineProperty(Todo.prototype, "completed", {',
            '  get() { return this.getProp("completed") },',
            '  set(value) { this.setProp("completed", value) },',
            "  configurable: true",
            "})"
          ],
          [
            "export interface Todo { completed: boolean }",
            "// todos have a property completed as yes or no",
            'Todo.declareProp("completed", { type: "choice" })',
            'Object.defineProperty(Todo.prototype, "completed", {',
            '  get(this: Todo): boolean { return this.getProp("completed") as boolean },',
            '  set(this: Todo, value: boolean) { this.setProp("completed", value) },',
            "  configurable: true",
            "})"
          ]
        ],
        [
          "todos have a property tags as a new list",
          [
            "// todos have a property tags as a new list",
            'Todo.declareProp("tags", { init: () => new List() })',
            'Object.defineProperty(Todo.prototype, "tags", {',
            '  get() { return this.getProp("tags") },',
            '  set(value) { this.setProp("tags", value) },',
            "  configurable: true",
            "})"
          ],
          [
            "export interface Todo { tags: any /* spell: type unknown */ }",
            "// todos have a property tags as a new list",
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

// a quoted name in the sentence style (epic page J3, option C) -- tests in `parserTests/outline.test.ts`:
// `a card has a "suit" as one of ...`, `cards have a "direction" as either up or down`
classes.addRule(DefinePropertyHas, {
  syntax: `(a|an) {type:singular_type} has (a|an|a property)? {property:quoted_member} {specifier:type_specifier}? ${RULES}`
})

classes.addRule(DefinePropertyHas, {
  syntax: `{type:plural_type} have (a|an|a property)? {property:quoted_member} {specifier:type_specifier}? ${RULES}`
})

// in an outline body -- tests in `parserTests/outline.test.ts`:
// - `- it has a deck`
// - `- its "suit" is one of clubs, diamonds, hearts or spades`, `- its "rank" is a number`
classes.addRule(DefinePropertyHas, {
  syntax: `{type:subject_it} has (a|an|a property)? {property:member_words} {specifier:type_specifier}? ${RULES}`
})

// a preference per collection:  values kept for each property of each collection (epic `data-explorer` I5) --
// `"visible properties" is a preference per collection, stored on this device`, then under it
// `for each property in the collection`, and under that the values, `its "visible" is yes or no, with default yes`
classes.addRule(PreferencePerCollection, {
  syntax: `its? {type:quoted_type} is a preference per collection (, stored on this device)? (each_tab:, for each tab)? {with_nested_statements}?`
})

classes.addRule(PreferenceForEachProperty, {
  syntax: `for each property in the collection {with_nested_statements}?`
})

// a preference:  a value kept for the person, from one visit to the next (epic `data-explorer` P4) --
// `- its "theme" is a preference:  one of light or dark, with default light`;  on this device unless it says, and
// `, for each tab` for this browser tab only, the words a place has (`scratch is stored on this device, for each tab`)
classes.addRule(DefinePropertyHas, {
  syntax: `{type:subject_its} {property:quoted_member} is a (preference:preference) (, stored on this device)? (each_tab:, for each tab)? :? {specifier:outline_specifier} ${RULES}`
})

classes.addRule(DefinePropertyHas, {
  syntax: `{type:subject_implied} {property:quoted_member} is a (preference:preference) (, stored on this device)? (each_tab:, for each tab)? :? {specifier:outline_specifier} ${RULES}`
})

classes.addRule(DefinePropertyHas, {
  syntax: `{type:subject_its} {property:quoted_member} is {specifier:outline_specifier} ${RULES}`
})

// ... and its choices said as a sentence says them (epic `data` J289):  `- its "status" as one of pending or done`,
// the same as `- its "status" is one of ...`;  and `- it has a "status" as one of ...`
classes.addRule(DefinePropertyHas, {
  syntax: `{type:subject_its} {property:quoted_member} {specifier:type_specifier_enum} ${RULES}`
})

classes.addRule(DefinePropertyHas, {
  syntax: `{type:subject_it} has (a|an|a property)? {property:quoted_member} {specifier:type_specifier}? ${RULES}`
})

// ... and with the subject left out (P8):  `- has a deck`, `- "suit" is one of clubs, diamonds, hearts or spades`
classes.addRule(DefinePropertyHas, {
  syntax: `{type:subject_implied} has (a|an|a property)? {property:member_words} {specifier:type_specifier}? ${RULES}`
})

classes.addRule(DefinePropertyHas, {
  syntax: `{type:subject_implied} {property:quoted_member} (is|are) {specifier:outline_specifier} ${RULES}`
})

// ... and a bare name (P9):  `- suit is a suit of its deck`, `- foundations are a list of piles`
classes.addRule(DefinePropertyHas, {
  syntax: `{type:subject_implied} {property:body_member_words} (is|are) {specifier:outline_specifier} ${RULES}`
})

// ... and the quotes are optional (epic page Q4):  `- its rank is a number`
classes.addRule(DefinePropertyHas, {
  syntax: `{type:subject_its} {property:member_words} is {specifier:outline_specifier} ${RULES}`
})

classes.addRule(OutlineSpecifierEnum, {
  roles: { enumeration: "choice" },
  syntax:
    "(either|one of) {enumeration:identifier_list} ((,)? with default ({start:text}|{start:number}|{word:identifier}))?",
  tests: [
    {
      tests: [["one of clubs, diamonds, hearts, spades", '["clubs", "diamonds", "hearts", "spades"]']]
    }
  ]
})

classes.addRule(OutlineSpecifierEnum, {
  syntax: "{enumeration:identifier_list} ((,)? with default ({start:text}|{start:number}|{word:identifier}))?",
  tests: [
    {
      tests: [
        ["up or down", '["up", "down"]'],
        ["up", undefined],
        ["up, down", undefined]
      ]
    }
  ]
})

// a sound or a video, and where its file is:  `its "card slide" is a sound at "sounds/slide.mp3"` (epic `language` P65)
// -- before `a {type}`, which would make `sound` a type of its own
classes.addRule(OutlineSpecifierMedia, {
  syntax: "(a|an) {kind:media_kind} at {path:text}",
  tests: [{ tests: [[`a sound at "sounds/slide.mp3"`, `core.media("sound", "sounds/slide.mp3")`]] }]
})

// a sort a page holds, and where it starts:  `its "order" is a sort:  completion, newest first` -- a read sorted by it
// follows it, and a table's header click sets it -- before `a {type}`, which would make `sort` a type of its own
classes.addRule(PageSortBy)

classes.addRule(OutlineSpecifierSort, {
  syntax: `a sort :? {by:page_sort_by} (, ${SORT_ORDER_WORDS.en})?`,
  tests: [
    {
      tests: [
        ["a sort:  completion, newest first", 'core.sort("completion", true)'],
        ["a sort: created at", 'core.sort("created at")'],
        ["a sort: name, a-z", 'core.sort("name")']
      ]
    }
  ]
})

// a search a page holds, a text per property:  `its "searches" is a search` -- a read matching it follows it, and a
// table's boxes write into it -- before `a {type}`, which would make `search` a type of its own (epic `data-explorer` P3)
classes.addRule(OutlineSpecifierSearch, {
  syntax: "a search",
  tests: [{ tests: [["a search", "core.search()"]] }]
})

// a percent, kept as its fraction:  `its "tip" is a percent`, `<property "tip" type="percent">18%</>` (epic `language` P34)
// -- before `a {type}`, which would make `percent` a type of its own
classes.addRule(OutlineSpecifierPercent, {
  syntax: "(a|an) (percent|percentage) (starting at {start:expression})?",
  tests: [{ tests: [["a percent", "number"]] }]
})

classes.addRule(OutlineSpecifierDatatype, {
  syntax: "(a|an) {datatype:singular_type}",
  tests: [{ tests: [["a number", "number"]] }]
})

// a stored value and where it starts:  `its "count" is a number starting at 0`, `... starting with 1`,
// `... starting as 1`, `... starting value 1` (epic `back2react` T3)
classes.addRule(OutlineSpecifierDatatype, {
  syntax: `(a|an) {datatype:singular_type} ${STARTING}`,
  tests: [
    {
      tests: [
        ["a number starting at 0", "number"],
        ["a number, starting with 1", "number"],
        ["a number starting as 2", "number"],
        ["a number starting value 3", "number"]
      ]
    }
  ]
})

// `a suit of its deck`:  a value kind, saying where its list is kept -- for the reader;  the kind says it already
classes.addRule(OutlineSpecifierDatatype, {
  syntax: "(a|an) {datatype:singular_type} of its {owner:member_words}",
  tests: [{ tests: [["a suit of its deck", "Suit"]] }]
})

// without the article, only a KNOWN type:  `its "name" is text`, but `its "x" is total` stays a getter (issue I2)
classes.addRule(OutlineSpecifierDatatype, {
  syntax: "{datatype:known_type}",
  tests: [
    {
      tests: [
        ["text", "text"],
        ["total", undefined]
      ]
    }
  ]
})

// ... and where it starts:  `its "name" is text starting with "world"` (epic `back2react` T3)
classes.addRule(OutlineSpecifierDatatype, {
  syntax: `{datatype:known_type} ${STARTING}`,
  tests: [
    {
      tests: [
        [`text starting with "world"`, "text"],
        ["number starting value 3", "number"],
        ["total starting at 0", undefined]
      ]
    }
  ]
})

// a value every one must have:  `its "created at" is a required date`, `its "status" is required text`
// -- the same as `, which must not be empty` (`DefinePropertyHas.rulesOf()`;  Owen, 2026-11-04, epic `atmosphere`)
classes.addRule(OutlineSpecifierDatatype, {
  syntax: `(a|an) (required:required) {datatype:singular_type} (${STARTING})?`,
  tests: [
    {
      tests: [
        ["a required date", "date"],
        ["a required number starting at 1", "number"]
      ]
    }
  ]
})

classes.addRule(OutlineSpecifierDatatype, {
  syntax: `(required:required) {datatype:known_type} (${STARTING})?`,
  tests: [
    {
      tests: [
        ["required text", "text"],
        [`required text starting as "x"`, "text"]
      ]
    }
  ]
})

// a property that measures something, in a unit:  `its "height" is a length in cm` (epic `language` P23)
classes.addRule(OutlineSpecifierMeasure, { syntax: "(a|an) {datatype:singular_type} in {unit:unit_words}" })

// ... and where it starts, as a choice's:  `yes or no, with default yes` (epic `data-explorer` P4)
classes.addRule(OutlineSpecifierYesOrNo, {
  syntax: "either? (yes or no|true or false) ((,)? with default {start:boolean})?",
  tests: [
    {
      tests: [
        ["yes or no", "choice"],
        ["yes or no, with default yes", "choice"]
      ]
    }
  ]
})

// a yes or no that can be nothing, as a server's `null`:  `its "passed" is yes, no or nothing`
classes.addRule(OutlineSpecifierYesNoOrNothing, {
  syntax: "yes , no or nothing",
  tests: [{ tests: [["yes, no or nothing", "choice"]] }]
})

classes.addRule(OutlineSpecifierList, {
  syntax: "a new? (list|List) of {instanceType:type} {items:dashed_list}?",
  tests: [
    {
      tests: [
        ["a list of people", 'new List({ instanceType: "Person" })', 'new List<Person>({ instanceType: "Person" })'],
        ["a new list of people", 'new List({ instanceType: "Person" })', 'new List<Person>({ instanceType: "Person" })']
      ]
    }
  ]
})

classes.addRule(OutlineSpecifierInstance, {
  syntax: "({new_list}|{new_thing})",
  tests: [
    {
      tests: [
        ["a new thing", "new Thing()"],
        ["a new thing with a=1, b = true", "new Thing({ a: 1, b: true })"]
      ]
    }
  ]
})

// quoted only:  unquoted, `{values:member_words}` matches any words at a line's start,
// e.g. completion offered `as one of ...` after `set y`
classes.addRule(ValueKind, {
  syntax: "{values:quoted_member} {specifier:type_specifier}"
})

classes.addRule(ThePropertyOfAThing, {
  syntax: "the {property:member_words} of (a|an) {type}"
})

// a quoted name, "quotes teach a new word" (epic page J3, option C):  `the "color" of a card is red if ...`
classes.addRule(ThePropertyOfAThing, {
  syntax: "the {property:quoted_member} of (a|an) {type}"
})

// a possessive (epic `language` T24):  `a card's color is red if ...` -- Spanish says `el color de una carta`
classes.addRule(ThePropertyOfAThing, {
  syntax: "(a|an) {type} {possessive_mark} {property:member_words}"
})

// ... a plural with no article (T26):  `cards' color is red if ...`, read as `a card's color`, warning to write that
classes.addRule(ThePropertyOfAThing, {
  syntax: "{type:known_type} {possessive_mark} {property:member_words}"
})

classes.addRule(AThingsProperty, {
  syntax: "(a|an) {type:plural_type} {property:member_words}"
})

classes.addRule(ItsQuotedProperty, {
  syntax: "{type:subject_its} {property:quoted_member}"
})

classes.addRule(ItsQuotedProperty, {
  syntax: "{type:subject_its} {property:member_words}"
})

// ... and with the subject left out (P8):  `- "color" is red if ...`
classes.addRule(ItsQuotedProperty, {
  syntax: "{type:subject_implied} {property:quoted_member}"
})

// ... and a bare name (P9):  `- color is red if ...`
classes.addRule(ItsQuotedProperty, {
  syntax: "{type:subject_implied} {property:body_member_words}"
})

// in a type's body:  `- it is locked`, `- it is a queen` -- tests in `parserTests/itIsValue.test.ts`
classes.addRule(ItIsValue, { syntax: "it is (a|an)? {value:constant}" })

classes.addRule(PropertyValueEither, {
  syntax: "{type_property} is {inline_value_if}",
  tests: [
    {
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        scope.types?.add("card")
        scope.constants?.add("diamonds", "hearts", "clubs", "spades")
      },
      tests: [
        // is one of diamonds or hearts => is_one_of_list
        [
          "the color of a card is red if its suit is either diamonds or hearts",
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
          "a cards color is black if its suit is either clubs or spades otherwise it is red",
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
        ],
        // a possessive (epic `language` T24)
        [
          "a card's color is black if its suit is either clubs or spades otherwise it is red",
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

classes.addRule(PropertyValueGetter, {
  roles: { band: "property" },
  syntax: "the {property:member_words} of (a|an) {type:known_type} is :? {expression_body}?",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.compile("a card is a thing\na pile is a list of cards")
      },
      tests: [
        {
          input: "the value of a card is:",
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
          input: "the value of a card is its name",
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
          input: ["the short-name of a card is:", "\treturn the first word of the name of the card"],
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
          input: ["the short-name of a card is its name", "\treturn the first word of the name of the card"],
          js: [
            'Object.defineProperty(Card.prototype, "shortName", {',
            "  get() {",
            "    return core.getItemAt(this.name, 0)",
            "  },",
            "  configurable: true",
            "})",
            "/* PARSE ERROR: Got both inline statement and nested block */"
          ],
          ts: [
            "export interface Card { readonly shortName: any /* spell: type unknown */ }",
            'Object.defineProperty(Card.prototype, "shortName", {',
            "  get(this: Card) {",
            "    return core.getItemAt(this.name, 0)",
            "  },",
            "  configurable: true",
            "})",
            "/* PARSE ERROR: Got both inline statement and nested block */"
          ]
        }
      ]
    }
  ]
})

// in an outline body:  `- its "color" is the color of its suit` -- tests in `parserTests/outline.test.ts`
classes.addRule(PropertyValueGetter, {
  syntax: "{type:subject_its} {property:quoted_member} (is|are) :? {expression_body}?"
})

classes.addRule(PropertyValueGetter, {
  syntax: "{type:subject_its} {property:member_words} (is|are) :? {expression_body}?"
})

// ... and with the subject left out (P8):  `- "color" is the color of its suit`
classes.addRule(PropertyValueGetter, {
  syntax: "{type:subject_implied} {property:quoted_member} (is|are) :? {expression_body}?"
})

// ... and a bare name (P9):  `- state is:` + a block, `- name is: its rank + " of " + its suit`
classes.addRule(PropertyValueGetter, {
  syntax: "{type:subject_implied} {property:body_member_words} (is|are) :? {expression_body}?"
})

// a quoted name in the sentence style (epic page J3, option C):  `the "short name" of a card is: ...`
classes.addRule(PropertyValueGetter, {
  syntax: "the {property:quoted_member} of (a|an) {type:known_type} is :? {expression_body}?"
})

// a worked-out value from a list of its own (epic `elemental-spell` P5):
// `- its "color" is one of red, black:`, then its value lines -- and its aliases, bulleted, under them
classes.addRule(PropertyValueGetter, {
  syntax: "{type:subject_its} {property:quoted_member} is {specifier:outline_specifier_enum} :? {expression_body}?"
})

// ... and with the subject left out:  `- "color" is one of red, black:`
classes.addRule(PropertyValueGetter, {
  syntax:
    "{type:subject_implied} {property:quoted_member} (is|are) {specifier:outline_specifier_enum} :? {expression_body}?"
})

// ... and in the sentence style (Q20):  `the color of a card is one of red, black:`
classes.addRule(PropertyValueGetter, {
  syntax:
    "the {property:member_words} of (a|an) {type:known_type} is {specifier:outline_specifier_enum} :? {expression_body}?"
})

// ... and as a possessive (epic `language` T24):
// `a card's value is its rank * 2`, `a card's "short name" is:`, `a card's color is one of red, black:`
// -- last, so a translation finds Spanish's `el valor de una carta es` first
classes.addRule(PropertyValueGetter, {
  syntax: "(a|an) {type:known_type} {possessive_mark} {property:member_words} is :? {expression_body}?",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.compile("a card is a thing\na card has a rank as a number")
      },
      tests: [
        {
          input: "a card's value is its rank * 2",
          js: [
            'Object.defineProperty(Card.prototype, "value", {',
            "  get() {",
            "    return this.rank * 2",
            "  },",
            "  configurable: true",
            "})"
          ],
          ts: [
            "export interface Card { readonly value: number }",
            'Object.defineProperty(Card.prototype, "value", {',
            "  get(this: Card) {",
            "    return this.rank * 2",
            "  },",
            "  configurable: true",
            "})"
          ]
        },
        {
          title: "a curly apostrophe, a name of two words, a body",
          input: ["a card’s short name is:", "\treturn its rank"],
          js: [
            'Object.defineProperty(Card.prototype, "shortName", {',
            "  get() {",
            "    return this.rank",
            "  },",
            "  configurable: true",
            "})"
          ],
          ts: [
            "export interface Card { readonly shortName: number }",
            'Object.defineProperty(Card.prototype, "shortName", {',
            "  get(this: Card) {",
            "    return this.rank",
            "  },",
            "  configurable: true",
            "})"
          ]
        }
      ]
    }
  ]
})

classes.addRule(PropertyValueGetter, {
  syntax: "(a|an) {type:known_type} {possessive_mark} {property:quoted_member} is :? {expression_body}?"
})

classes.addRule(PropertyValueGetter, {
  syntax:
    "(a|an) {type:known_type} {possessive_mark} {property:member_words} is {specifier:outline_specifier_enum} :? {expression_body}?"
})

// ... a plural with no article (T26):  `cards' value is ...`, the same getter as `a card's value is ...`,
// warning to write that -- a singular one, `card's value is`, isn't read
classes.addRule(PropertyValueGetter, {
  syntax: "{type:known_type} {possessive_mark} {property:member_words} is :? {expression_body}?",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.compile("a card is a thing\na card has a rank as a number")
      },
      tests: [
        {
          input: "cards' value is its rank * 2",
          js: [
            'Object.defineProperty(Card.prototype, "value", {',
            "  get() {",
            "    return this.rank * 2",
            "  },",
            "  configurable: true",
            "})"
          ],
          ts: [
            "export interface Card { readonly value: number }",
            'Object.defineProperty(Card.prototype, "value", {',
            "  get(this: Card) {",
            "    return this.rank * 2",
            "  },",
            "  configurable: true",
            "})"
          ]
        }
      ]
    }
  ]
})

classes.addRule(PropertyValueGetter, {
  syntax: "{type:known_type} {possessive_mark} {property:quoted_member} is :? {expression_body}?"
})

classes.addRule(PropertyValueGetter, {
  syntax:
    "{type:known_type} {possessive_mark} {property:member_words} is {specifier:outline_specifier_enum} :? {expression_body}?"
})

// quoted:  its body is markup, which IS the drawing -- `- to "draw it": <div>[rank]</div>`
classes.addRule(DrawIt, {
  roles: { band: "action" },
  syntax: "to {alias:text} :? ({inline_expression}|{nested_expression})?"
})

// unquoted:  a method's body, which returns it -- `- to draw each item:` + `return <div>{draw the card}</div>`
classes.addRule(DrawIt, {
  syntax: "to {phrase:draw_method} :? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: 'a placeholder\'s markup carries its part by itself, `part="placeholder"` (epic `language` P55)',
          input: ['a "pile" is a viewable list of things', "\tto draw its placeholder", "\t\t<text>🂠</text>"],
          js: [
            "export class Pile extends ViewableList {",
            "  static instanceType = Thing",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  drawItsPlaceholder() {",
            '    return h("text", { part: "placeholder" }, "🂠")',
            "  }",
            "}"
          ],
          ts: [
            "export class Pile extends ViewableList<Thing> {",
            "  static instanceType = Thing",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  drawItsPlaceholder() {",
            '    return <text part="placeholder">🂠</text>',
            "  }",
            "}",
            "",
            "/**",
            " * `<test-classes-pile>`:  a pile, drawn in its own element, e.g. by `draw the pile`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its pile's properties;  its methods call its pile's.",
            " * - What every view's element does, e.g. drawing its pile, is `SpellElement`'s.",
            " */",
            "export class PileElement extends SpellElement<Pile> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-pile", "pile", [])',
            "",
            "  drawItsPlaceholder() {",
            "    return this.currentThing?.drawItsPlaceholder()",
            "  }",
            "}",
            "core.useElement(Pile, PileElement)"
          ]
        },
        {
          title:
            "a `--` at its line's end is its description, a re-opened type's a plain comment (epic `language` P55, Q55)",
          input: [
            'a "pile" is a viewable list of things',
            "\tto draw its placeholder  -- a grey ace",
            "\t\t<text>🂠</text>",
            "a pile  -- the pile again",
            "\ton click",
            "\t\tprint 1"
          ],
          js: [
            "export class Pile extends ViewableList {",
            "  static instanceType = Thing",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  /** a grey ace */",
            "  drawItsPlaceholder() {",
            '    return h("text", { part: "placeholder" }, "🂠")',
            "  }",
            "",
            "  onClick(event) {",
            "    core.console.log(1)",
            "  }",
            "}",
            "// the pile again"
          ],
          ts: [
            "export class Pile extends ViewableList<Thing> {",
            "  static instanceType = Thing",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  /** a grey ace */",
            "  drawItsPlaceholder() {",
            '    return <text part="placeholder">🂠</text>',
            "  }",
            "",
            "  onClick(event: ClickEvent) {",
            "    core.console.log(1)",
            "  }",
            "}",
            "",
            "/**",
            " * `<test-classes-pile>`:  a pile, drawn in its own element, e.g. by `draw the pile`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its pile's properties;  its methods call its pile's.",
            " * - What every view's element does, e.g. drawing its pile, is `SpellElement`'s.",
            " */",
            "export class PileElement extends SpellElement<Pile> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-pile", "pile", [])',
            "",
            "  drawItsPlaceholder() {",
            "    return this.currentThing?.drawItsPlaceholder()",
            "  }",
            "",
            "  onClick(event: ClickEvent) {",
            "    return this.currentThing?.onClick(event)",
            "  }",
            "}",
            "core.useElement(Pile, PileElement)",
            "// the pile again"
          ]
        }
      ]
    }
  ]
})

// a slot's own drawing (epic `elemental-spell` P5):  `- to draw its front:`, its lines drawing it
classes.addRule(DrawIt, {
  syntax: "to draw its {slot:member_words} :? {statement_body}?"
})

// a view's slots (P27):  `- it has slots "front" and "back"`
classes.addRule(HasSlots, {
  syntax: "{type:subject_it} has (the)? (slots|parts) [slots:{slot:text} (,|and)]"
})

// ... with the subject left out:  `- has slots "front" and "back"`
classes.addRule(HasSlots, {
  syntax: "{type:subject_implied} has (the)? (slots|parts) [slots:{slot:text} (,|and)]"
})

// ... and in the sentence style:  `a card has slots "front" and "back"`
classes.addRule(HasSlots, {
  syntax: "(a|an) {type:singular_type} has (the)? (slots|parts) [slots:{slot:text} (,|and)]"
})

// a template's menu of its actions (epic `elemental-spell` P10):  `- its "game menu" is a menu of "deal" and "undo"`
// a group of a template's members, a heading in its outline (epic `elemental-spell` P16):  `- group "direction"`
classes.addRule(DefineGroup, {
  roles: { band: "plain", group: "declaration", icon: "declaration" },
  syntax: "{type:subject_implied} group {group:text}",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "a heading over the members after it:  compiles to nothing",
          input: [
            "a card is a view where:",
            '\t- group "direction"',
            "\t- its direction is one of up or down",
            "\t- to turn it over:",
            "\t\tset its direction to up"
          ],
          js: [
            "export class Card extends View {",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  // - its direction is one of up or down",
            '  static Directions = ["up", "down"]',
            '  static { this.declareProp("direction", { oneOf: Card.Directions }) }',
            '  get direction() { return this.getProp("direction") }',
            '  set direction(value) { this.setProp("direction", value) }',
            "",
            "  turnOver() {",
            '    this.direction = "up"',
            "  }",
            "}",
            'core.describeAction(Card, "turnOver", { title: "Turn It Over", undoneAs: "Turn It Over" })'
          ],
          ts: [
            "export type Direction = (typeof Card.Directions)[number]",
            "",
            "export class Card extends View {",
            '  static elementTag = core.defineElement(this, "test_classes")',
            "",
            "  // - its direction is one of up or down",
            '  static Directions = ["up", "down"] as const',
            "  @prop({ oneOf: () => Card.Directions })",
            "  accessor direction!: Direction",
            "",
            "  turnOver() {",
            '    this.direction = "up"',
            "  }",
            "}",
            "",
            "/**",
            " * `<test-classes-card>`:  a card, drawn in its own element, e.g. by `draw the card`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its card's properties;  its methods call its card's.",
            " * - What every view's element does, e.g. drawing its card, is `SpellElement`'s.",
            " */",
            "export class CardElement extends SpellElement<Card> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-card", "card", [',
            '    { name: "direction", kind: "string", description: "Its direction." }',
            "  ])",
            "",
            "  turnOver() {",
            "    return this.currentThing?.turnOver()",
            "  }",
            "}",
            "core.useElement(Card, CardElement)",
            'core.describeAction(Card, "turnOver", { title: "Turn It Over", undoneAs: "Turn It Over" })'
          ]
        }
      ]
    }
  ]
})

// ... and at a file's top level, its heading (epic `language` P55, Q54):  `group "The piles"`, as `## The piles`
classes.addRule(DefineGroup, {
  syntax: "group {group:text}",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "a file's heading, as `## The piles` is",
          input: ['group "The piles"', "// Each kind of pile", "", "a pile is a thing"],
          js: ["// Each kind of pile", "", "export class Pile extends Thing {}"]
        }
      ]
    }
  ]
})

classes.addRule(DefineMenu, {
  roles: { band: "property", menu: "declaration" },
  syntax: "{type:subject_its} {menu:quoted_member} is a menu of [items:{item:text} (,|and)] (titled {title:text})?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "each item names an action of the template, or the app's undo and redo;  `-` a line between",
          input: [
            "a game is an app where:",
            "\t- to deal:",
            '\t\t- undoable as "Deal"',
            "\t\tnotify 1",
            "\t- to turn the top card over:",
            "\t\tnotify 2",
            '\t- its "game menu" is a menu of "deal", "turn the top card over", "-", "undo" and "redo"'
          ],
          js: [
            "export class Game extends App {",
            '  static elementTag = core.defineElement(this, "test_classes", "App")',
            "",
            "  deal() {",
            "    core.notify(1)",
            "  }",
            "",
            "  turnTheTopCardOver() {",
            "    core.notify(2)",
            "  }",
            "}",
            'core.describeAction(Game, "deal", { title: "Deal", undoneAs: "Deal" })',
            'core.describeAction(Game, "turnTheTopCardOver", { title: "Turn the Top Card Over", undoneAs: "Turn the Top Card Over" })',
            '// - its "game menu" is a menu of "deal", "turn the top card over", "-", "undo" and "redo"',
            'core.describeMenu(Game, "gameMenu", { items: ["deal", "turnTheTopCardOver", "-", "undo", "redo"] })'
          ],
          ts: [
            "export class Game extends App {",
            '  static elementTag = core.defineElement(this, "test_classes", "App")',
            "",
            "  deal() {",
            "    core.notify(1)",
            "  }",
            "",
            "  turnTheTopCardOver() {",
            "    core.notify(2)",
            "  }",
            "}",
            "",
            "/**",
            " * `<test-classes-app>`:  a game, drawn in its own element, e.g. by `draw the game`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its game's properties;  its methods call its game's.",
            " * - What every view's element does, e.g. drawing its game, is `SpellElement`'s.",
            " */",
            "export class GameElement extends SpellElement<Game> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-app", "game", [])',
            "",
            "  deal() {",
            "    return this.currentThing?.deal()",
            "  }",
            "",
            "  turnTheTopCardOver() {",
            "    return this.currentThing?.turnTheTopCardOver()",
            "  }",
            "}",
            "core.useElement(Game, GameElement)",
            'core.describeAction(Game, "deal", { title: "Deal", undoneAs: "Deal" })',
            'core.describeAction(Game, "turnTheTopCardOver", { title: "Turn the Top Card Over", undoneAs: "Turn the Top Card Over" })',
            '// - its "game menu" is a menu of "deal", "turn the top card over", "-", "undo" and "redo"',
            'core.describeMenu(Game, "gameMenu", { items: ["deal", "turnTheTopCardOver", "-", "undo", "redo"] })'
          ]
        }
      ]
    }
  ]
})

// ... with the subject left out:  `- "game menu" is a menu of "deal" and "undo"`
classes.addRule(DefineMenu, {
  syntax: "{type:subject_implied} {menu:quoted_member} is a menu of [items:{item:text} (,|and)] (titled {title:text})?"
})
// ... said with HAS, Owen's wording (epic `language` C1):  `- its "file" menu has actions "save" and "open"`;
// its sub-menus, `has menus "file" and "edit"`;  both, `has actions "save" and menus "recent"`
classes.addRule(DefineMenu, {
  syntax:
    "{type:subject_its} {menu:quoted_member} (menuWord:menu) has (actions [items:{item:text} (,|and)] (and? menus [menus:{item:text} (,|and)])?|menus [menus:{item:text} (,|and)]) (titled {title:text})?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          title: "its actions:  named for its words and `menu`, titled with its words",
          input: ["a game is an app where:", '\t- its "game" menu has actions "deal", "-" and "undo"'],
          js: [
            "export class Game extends App {",
            '  static elementTag = core.defineElement(this, "test_classes", "App")',
            "}",
            '// - its "game" menu has actions "deal", "-" and "undo"',
            'core.describeMenu(Game, "gameMenu", { items: ["deal", "-", "undo"], title: "game" })'
          ],
          ts: [
            "export class Game extends App {",
            '  static elementTag = core.defineElement(this, "test_classes", "App")',
            "}",
            "",
            "/**",
            " * `<test-classes-app>`:  a game, drawn in its own element, e.g. by `draw the game`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its game's properties;  its methods call its game's.",
            " * - What every view's element does, e.g. drawing its game, is `SpellElement`'s.",
            " */",
            "export class GameElement extends SpellElement<Game> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-app", "game", [])',
            "}",
            "core.useElement(Game, GameElement)",
            '// - its "game" menu has actions "deal", "-" and "undo"',
            'core.describeMenu(Game, "gameMenu", { items: ["deal", "-", "undo"], title: "game" })'
          ]
        },
        {
          title: "its sub-menus, by their words;  a title of its own",
          input: ["a game is an app where:", '\t- its "bar" menu has menus "game" and "help menu", titled "Menus"'],
          js: [
            "export class Game extends App {",
            '  static elementTag = core.defineElement(this, "test_classes", "App")',
            "}",
            '// - its "bar" menu has menus "game" and "help menu", titled "Menus"',
            'core.describeMenu(Game, "barMenu", { items: ["gameMenu", "helpMenu"], title: "Menus" })'
          ],
          ts: [
            "export class Game extends App {",
            '  static elementTag = core.defineElement(this, "test_classes", "App")',
            "}",
            "",
            "/**",
            " * `<test-classes-app>`:  a game, drawn in its own element, e.g. by `draw the game`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its game's properties;  its methods call its game's.",
            " * - What every view's element does, e.g. drawing its game, is `SpellElement`'s.",
            " */",
            "export class GameElement extends SpellElement<Game> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-app", "game", [])',
            "}",
            "core.useElement(Game, GameElement)",
            '// - its "bar" menu has menus "game" and "help menu", titled "Menus"',
            'core.describeMenu(Game, "barMenu", { items: ["gameMenu", "helpMenu"], title: "Menus" })'
          ]
        },
        {
          title: "both:  its actions, then its sub-menus",
          input: ["a game is an app where:", '\t- its "file" menu has actions "deal" and "undo" and menus "recent"'],
          js: [
            "export class Game extends App {",
            '  static elementTag = core.defineElement(this, "test_classes", "App")',
            "}",
            '// - its "file" menu has actions "deal" and "undo" and menus "recent"',
            'core.describeMenu(Game, "fileMenu", { items: ["deal", "undo", "recentMenu"], title: "file" })'
          ],
          ts: [
            "export class Game extends App {",
            '  static elementTag = core.defineElement(this, "test_classes", "App")',
            "}",
            "",
            "/**",
            " * `<test-classes-app>`:  a game, drawn in its own element, e.g. by `draw the game`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its game's properties;  its methods call its game's.",
            " * - What every view's element does, e.g. drawing its game, is `SpellElement`'s.",
            " */",
            "export class GameElement extends SpellElement<Game> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-app", "game", [])',
            "}",
            "core.useElement(Game, GameElement)",
            '// - its "file" menu has actions "deal" and "undo" and menus "recent"',
            'core.describeMenu(Game, "fileMenu", { items: ["deal", "undo", "recentMenu"], title: "file" })'
          ]
        }
      ]
    }
  ]
})
// ... with the subject left out:  `- "file" menu has actions "save" and "open"`
classes.addRule(DefineMenu, {
  syntax:
    "{type:subject_implied} {menu:quoted_member} (menuWord:menu) has (actions [items:{item:text} (,|and)] (and? menus [menus:{item:text} (,|and)])?|menus [menus:{item:text} (,|and)]) (titled {title:text})?"
})
// ... and filled from a list:  `- its "examples" menu has its examples, each running "open example"`
classes.addRule(DefineMenu, {
  syntax:
    "{type:subject_its} {menu:quoted_member} (menuWord:menu) has {list:expression} , each running {action:text} (, titled {title:text})?"
})
// a menu filled from a list, an item per thing in it (epic `language` P19, Q21):
// `- its "more examples" is a menu of its examples, each running "open example"`
classes.addRule(DefineMenu, {
  syntax:
    "{type:subject_its} {menu:quoted_member} is a menu of {list:expression} , each running {action:text} (, titled {title:text})?"
})

// which of an app's menus is its menu bar (epic `elemental-spell` P10):  `- its menu bar is "game menu"`
classes.addRule(MenuBar, {
  syntax: "{type:subject_its} menu bar is {menu:text}",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["a game is an app where:", '\t- its menu bar is "game menu"'],
          js: [
            "export class Game extends App {",
            '  static elementTag = core.defineElement(this, "test_classes", "App")',
            "",
            '  static menuBar = "game menu"',
            "}"
          ],
          ts: [
            "export class Game extends App {",
            '  static elementTag = core.defineElement(this, "test_classes", "App")',
            "",
            '  static menuBar = "game menu"',
            "}",
            "",
            "/**",
            " * `<test-classes-app>`:  a game, drawn in its own element, e.g. by `draw the game`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its game's properties;  its methods call its game's.",
            " * - What every view's element does, e.g. drawing its game, is `SpellElement`'s.",
            " */",
            "export class GameElement extends SpellElement<Game> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-classes-app", "game", [])',
            "}",
            "core.useElement(Game, GameElement)"
          ]
        }
      ]
    }
  ]
})

classes.addRule(DrawSlotOf, { syntax: "draw the {slot:member_words} of {thing:expression}" })
// ... and as a possessive (epic `language` T49):  `draw its showing's page` -- Spanish says `dibujar la página de ...`
classes.addRule(DrawSlotOf, { syntax: "draw {thing:possessive_owner} {possessive_mark} {slot:member_words}" })

// placing a slot in a drawing:  `draw its front`
classes.addRule(DrawSlot, {
  syntax: "draw its {slot:member_words}"
})

// a line of a drawing that IS the drawing:  markup, or a slot placed
// - a notebook's example, or block of markdown, on a line of its own:  theirs, not an element's (P16)
classes.addRule(DrawnMarkup, {
  syntax: "{markup:example_block}"
})

classes.addRule(DrawnMarkup, {
  syntax: "{markup:markdown_block}"
})

// an action's button, or a right-click menu, on a line of its own:  theirs, not a plain element's (epic `language` I78)
classes.addRule(DrawnMarkup, {
  syntax: "{markup:action_button}"
})

classes.addRule(DrawnMarkup, {
  syntax: "{markup:context_menu_block}"
})

classes.addRule(DrawnMarkup, {
  syntax: "{markup:jsxElement}"
})

classes.addRule(DrawnMarkup, {
  syntax: "{markup:jsxFragment}"
})

classes.addRule(DrawnMarkup, {
  syntax: "{markup:draw_slot}"
})

classes.addRule(DrawnMarkup, {
  syntax: "{markup:draw_slot_of}"
})

classes.addRule(QuotedPropertyFormula, {
  roles: { band: "property", alias: "declaration" },
  syntax: "(a|an) {type} {alias:text} for [sources:(its {property:member_words}) and]",
  tests: [
    {
      beforeEach(scope: P.Scope) {
        scope.parse(
          [
            "a card is a thing",
            "a card has a rank as one of ace, 2, 3, 4, 5, 6, 7, 8, 9, 10, jack, queen, king",
            "a card has a suit as one of clubs, diamonds, hearts, spades"
          ].join("\n"),
          "block"
        )
      },
      compileAs: "block",
      tests: [
        [
          'a card "is a (rank)" for its ranks',
          ["Card.prototype.isARank = function (rank) {", "  return this.rank === rank", "}"],
          [
            "export interface Card { isARank(rank: any /* spell: type unknown */): boolean }",
            "Card.prototype.isARank = function (this: Card, rank: any /* spell: type unknown */) {",
            "  return this.rank === rank",
            "}"
          ]
        ],
        [
          'a card "is the (rank) of (suits)" for its ranks and its suits',
          [
            "Card.prototype.isTheRankOfSuits = function (rank, suit) {",
            "  return this.rank === rank && this.suit === suit",
            "}"
          ],
          [
            "export interface Card { isTheRankOfSuits(rank: any /* spell: type unknown */, suit: any /* spell: type unknown */): boolean }",
            "Card.prototype.isTheRankOfSuits = function (this: Card, rank: any /* spell: type unknown */, suit: any /* spell: type unknown */) {",
            "  return this.rank === rank && this.suit === suit",
            "}"
          ]
        ]
      ]
    },
    {
      beforeEach(scope: P.Scope) {
        scope.parse(
          [
            "a card is a thing",
            "a card has a rank as one of ace, 2, 3, 4, 5, 6, 7, 8, 9, 10, jack, queen, king",
            "a card has a suit as one of clubs, diamonds, hearts, spades",
            'a card "is a (suit)" for its suits',
            'a card "is the (rank) of (suits)" for its ranks and its suits',
            "card = a new card"
          ].join("\n"),
          "block"
        )
      },
      compileAs: "statement",
      tests: [
        ["print card is a club", 'core.console.log(card.isASuit("clubs"))'],
        ["print card is the 2 of hearts", 'core.console.log(card.isTheRankOfSuits(2, "hearts"))']
      ]
    },
    // a blank takes its values singular or plural, numbers too:  `(suit)` reads `clubs`, `(rank)` reads `2`
    // -- and a sub-type's phrase is its type's static method, which checks the type:  safe on any card
    {
      beforeEach(scope: P.Scope) {
        scope.parse(
          [
            "a card is a thing",
            "a card has a rank as one of ace, 2, 3, 4, 5, 6, 7, 8, 9, 10, jack, queen, king",
            "a card has a suit as one of clubs, diamonds, hearts, spades",
            'a card "is the (rank) of (suit)" for its ranks and its suits',
            "a joker is a card",
            "a joker has a color as one of red, black",
            "card = a new card"
          ].join("\n"),
          "block"
        )
      },
      compileAs: "block",
      tests: [
        [
          'a joker "is the (color) joker" for its colors',
          [
            "Joker.isTheColorJoker = function (card, color) {",
            "  return card instanceof Joker && card.color === color",
            "}"
          ],
          [
            "Joker.isTheColorJoker = function (card: Card, color: any /* spell: type unknown */) {",
            "  return card instanceof Joker && card.color === color",
            "}"
          ]
        ],
        [
          'a joker "is the (color) joker" for its colors\nprint card is the red joker',
          [
            "Joker.isTheColorJoker = function (card, color) {",
            "  return card instanceof Joker && card.color === color",
            "}",
            'core.console.log(Joker.isTheColorJoker(card, "red"))'
          ],
          [
            "Joker.isTheColorJoker = function (card: Card, color: any /* spell: type unknown */) {",
            "  return card instanceof Joker && card.color === color",
            "}",
            'core.console.log(Joker.isTheColorJoker(card, "red"))'
          ]
        ],
        ["print card is the 2 of clubs", 'core.console.log(card.isTheRankOfSuit(2, "clubs"))'],
        ["print card is the queen of spade", 'core.console.log(card.isTheRankOfSuit("queen", "spades"))']
      ]
    }
  ]
})

// in an outline body:  `- it "is a (suit)" for its suits` -- tests in `parserTests/outline.test.ts`
classes.addRule(QuotedPropertyFormula, {
  syntax: "{type:subject_it} {alias:text} for [sources:(its {property:member_words}) and]"
})

// ... and with the placeholders inferred (P3):  `- it "is a suit"`, `- it "is the rank of suits"` -- see `parse()`
classes.addRule(QuotedPropertyFormula, {
  syntax: "{type:subject_it} {alias:text}"
})

// ... and with the subject left out (P8):  `- "is a (suit)"`, `- "is a (suit)" for its suits`
classes.addRule(QuotedPropertyFormula, {
  syntax: "{type:subject_implied} {alias:text} for [sources:(its {property:member_words}) and]"
})

classes.addRule(QuotedPropertyFormula, {
  syntax: "{type:subject_implied} {alias:text}"
})

classes.addRule(ThingName, {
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

classes.addRule(NamedThing, {
  syntax: "{type:known_type} {name:thing_name}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(["a pile is a list of things", "a tableau is a pile"].join("\n"), "block")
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
classes.addRule(NamedThing, {
  syntax: "{type:known_type} {name:text}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(["a pile is a list of things", "a foundation is a pile"].join("\n"), "block")
      },
      tests: [['foundation "clubs"', 'core.thingNamed(Foundation, "clubs")']]
    }
  ]
})

classes.addRule(ThingAtPlace, {
  syntax: "the {ordinal} {type:known_type}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(["a pile is a list of things", "a tableau is a pile"].join("\n"), "block")
      },
      tests: [
        ["the first tableau", "core.thingAtPlace(Tableau, 1)"],
        ["the second tableau", "core.thingAtPlace(Tableau, 2)"],
        ["the last tableau", "core.thingAtPlace(Tableau, -1)"]
      ]
    }
  ]
})

classes.addRule(EveryThing, {
  syntax: "every {type:known_type}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(["a pile is a list of things", "a tableau is a pile"].join("\n"), "block")
      },
      tests: [
        ["every pile", "core.everyThing(Pile)"],
        ["every tableau", "core.everyThing(Tableau)"]
      ]
    },
    {
      // every value of a kind:  its list (epic `spanish` P22)
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(["a card is a thing", "a card has a suit as one of clubs, diamonds"].join("\n"), "block")
      },
      tests: [["every card suit", "Card.Suits"]]
    }
  ]
})

// a loop's list only:  `for each column` (epic `language` T128)
classes.addRule(EachThing, {
  syntax: "each {type:known_type}",
  tests: [
    {
      beforeEach(scope: P.Scope) {
        scope.compile(["a pile is a list of things", "a column is a pile"].join("\n"), "block")
      },
      // read only as a loop's list (`for each column`):  `each column` alone is no expression
      tests: [["each column", "core.everyThing(Column)"]]
    }
  ]
})

classes.addRule(EveryThingWhere, {
  syntax: "every {type:known_type} (where:where|which|that|who) {inline_expression}?",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(["a card is a thing", "a card has a rank as number"].join("\n"), "block")
      },
      tests: [
        [
          "every card where its rank is 1",
          "core.filter(core.everyThing(Card), (card) => card.rank === 1)",
          "core.filter(core.everyThing(Card), (card: Card) => card.rank === 1)"
        ],
        [
          "every card where it is 1",
          "core.filter(core.everyThing(Card), (card) => card === 1)",
          "core.filter(core.everyThing(Card), (card: Card) => card === 1)"
        ],
        [
          "every card which is not 1",
          "core.filter(core.everyThing(Card), (card) => card !== 1)",
          "core.filter(core.everyThing(Card), (card: Card) => card !== 1)"
        ]
      ]
    },
    {
      // a type of several words, none of them a type by itself
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(["a suite record is a thing", "a suite record has a rank as number"].join("\n"), "block")
      },
      tests: [
        [
          "every suite record where its rank is 1",
          "core.filter(core.everyThing(SuiteRecord), (suiterecord) => suiterecord.rank === 1)",
          "core.filter(core.everyThing(SuiteRecord), (suiterecord: SuiteRecord) => suiterecord.rank === 1)"
        ],
        [
          "all suite records where its rank is 1",
          "core.filter(core.everyThing(SuiteRecord), (suiterecord) => suiterecord.rank === 1)",
          "core.filter(core.everyThing(SuiteRecord), (suiterecord: SuiteRecord) => suiterecord.rank === 1)"
        ]
      ]
    }
  ]
})

classes.addRule(EveryThingWhere, {
  syntax: "(all|the)? {type:plural_type} (where:where|which|that|who) {inline_expression}?"
})

classes.addRule(FirstThingWhere, {
  syntax: "the first {type:known_type} (where:where|which|that|who) {inline_expression}?",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(["a suite record is a thing", "a suite record has a rank as number"].join("\n"), "block")
      },
      tests: [
        [
          "the first suite record where its rank is 1",
          "core.getItemAt(core.filter(core.everyThing(SuiteRecord), (suiterecord) => suiterecord.rank === 1), 0)",
          "core.getItemAt(core.filter(core.everyThing(SuiteRecord), (suiterecord: SuiteRecord) => suiterecord.rank === 1), 0)"
        ],
        [
          "the first suite record which is not 1",
          "core.getItemAt(core.filter(core.everyThing(SuiteRecord), (suiterecord) => suiterecord !== 1), 0)",
          "core.getItemAt(core.filter(core.everyThing(SuiteRecord), (suiterecord: SuiteRecord) => suiterecord !== 1), 0)"
        ]
      ]
    }
  ]
})

classes.addRule(TheThings, { syntax: "all {type:plural_type}" })
classes.addRule(TheThings, { syntax: "{type:plural_type}" })
classes.addRule(TheThings, {
  syntax: "the {type:plural_type}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(["a pile is a list of things", "a tableau is a pile"].join("\n"), "block")
        scope.variables?.add("cards")
      },
      tests: [
        ["the piles", "core.everyThing(Pile)"],
        ["the tableaus", "core.everyThing(Tableau)"],
        ["the tableau", undefined],
        // a variable keeps its meaning
        ["the cards", "cards"],
        ["the gizmos", undefined]
      ]
    }
  ]
})

classes.addRule(TheSavedThings, {
  syntax: "the saved {type:plural_type}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(["a pile is a list of things", "a card is a thing"].join("\n"), "block")
      },
      // every pile the program has, which `the saved piles` won't compile for:  no place saves them
      tests: [["the saved piles", "core.everyThing(Pile)"]]
    }
  ]
})

// `with` filters (epic `data` P32, Q29):  `every favourite with the same address and name "blah"`
classes.addRule(SameFieldFilter, { syntax: "the same {field:declared_member_words}" })
classes.addRule(FieldValueFilter, { syntax: "{field:declared_member_words} {value:expression}" })
classes.addRule(ThingFilters, { syntax: "[{thing_filter} (,|and)]" })

classes.addRule(EveryThingWith, {
  syntax: "every {type:known_type} with {filters:thing_filters}",
  tests: [
    {
      compileAs: "expression",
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
        [
          "every card with the same suit",
          "core.filter(core.everyThing(Card), (card) => card.suit === suit)",
          "core.filter(core.everyThing(Card), (card: Card) => card.suit === suit)"
        ],
        [
          'every card with suit hearts and short name "x"',
          'core.filter(core.everyThing(Card), (card) => card.suit === "hearts" && card.shortName === "x")',
          'core.filter(core.everyThing(Card), (card: Card) => card.suit === "hearts" && card.shortName === "x")'
        ]
      ]
    }
  ]
})
classes.addRule(EveryThingWith, {
  syntax: "every {type:known_type} with {filters:thing_filters} (where:where|which|that|who) {inline_expression}?"
})
classes.addRule(EveryThingWith, { syntax: "(all|the)? {type:plural_type} with {filters:thing_filters}" })
classes.addRule(EveryThingWith, {
  syntax: "(all|the)? {type:plural_type} with {filters:thing_filters} (where:where|which|that|who) {inline_expression}?"
})
classes.addRule(TheSavedThingsWith, { syntax: "the? saved {type:plural_type} with {filters:thing_filters}" })
classes.addRule(TheSavedThingsWith, {
  syntax: "the? saved {type:plural_type} with {filters:thing_filters} (where:where|which|that|who) {inline_expression}?"
})

classes.addRule(KindValues, {
  syntax: "{type:plural_type}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            "a card is a thing",
            "a card has a suit as one of clubs, diamonds",
            "a card has a short rank as one of ace, 2 ... 10"
          ].join("\n"),
          "block"
        )
      },
      tests: [
        ["card suits", "Card.Suits"],
        ["card short ranks", "Card.ShortRanks"],
        // a type that isn't a kind:  a read, by the_things
        ["cards", "core.everyThing(Card)"]
      ]
    }
  ]
})

classes.addRule(RandomKindValue, {
  syntax: "a random {type:known_type}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(["a card is a thing", "a card has a suit as one of clubs, diamonds"].join("\n"), "block")
      },
      tests: [
        ["a random card suit", "core.randomItemOf(Card.Suits)"],
        ["a random card", undefined]
      ]
    }
  ]
})

classes.addRule(PatternText, {
  tests: [
    {
      tests: [
        ['"^\\d+$"', '"^\\\\d+$"'],
        ['"^[a-z]+$"', '"^[a-z]+$"']
      ]
    }
  ]
})

classes.addRule(RuleSuggestion, {
  syntax: ",? (with suggestion|saying) {prompt:text}",
  tests: [
    {
      tests: [
        ['with suggestion "Write it like 1.2.3"', '"Write it like 1.2.3"'],
        [', saying "Too long"', '"Too long"']
      ]
    }
  ]
})

classes.addRule(MustRule, {
  syntax: "(empty:not be empty) {suggestion:rule_suggestion}?",
  tests: [
    {
      tests: [
        ["not be empty", '{ type: "empty" }'],
        ['not be empty, with suggestion "Give it a name"', '{ type: "empty", prompt: "Give it a name" }']
      ]
    }
  ]
})

classes.addRule(MustRule, {
  syntax: "match {pattern:pattern_text} {suggestion:rule_suggestion}?",
  tests: [
    {
      tests: [
        ['match "^\\d+$"', '{ type: "regExp", value: "/^\\\\d+$/" }'],
        [
          'match "^[a-z]+$" saying "Small letters only"',
          '{ type: "regExp", value: "/^[a-z]+$/", prompt: "Small letters only" }'
        ]
      ]
    }
  ]
})

classes.addRule(MustRule, {
  syntax:
    "be {bound:at_least_or_at_most} {count:number} (letter|letters|character|characters) long {suggestion:rule_suggestion}?",
  tests: [
    {
      tests: [
        ["be at least 3 letters long", '{ type: "minLength", value: "3" }'],
        ["be at most 140 characters long", '{ type: "maxLength", value: "140" }'],
        ["be at most 1 letter long", '{ type: "maxLength", value: "1" }']
      ]
    }
  ]
})

classes.addRule(MustRule, {
  syntax: "be between {min:number} and {max:number} {suggestion:rule_suggestion}?",
  tests: [{ tests: [["be between 1 and 5", '{ type: "range", value: "1..5" }']] }]
})

classes.addRule(MustRule, {
  syntax: "be {bound:at_least_or_at_most} {limit:number} {suggestion:rule_suggestion}?",
  tests: [
    {
      tests: [
        ["be at least 18", '{ type: "minValue", value: "18" }'],
        ["be at most 120", '{ type: "maxValue", value: "120" }']
      ]
    }
  ]
})

classes.addRule(MustRule, {
  syntax: "be (a|an) {kind:url_or_email} {suggestion:rule_suggestion}?",
  tests: [
    {
      tests: [
        ["be an email", '{ type: "email" }'],
        ["be a url", '{ type: "url" }']
      ]
    }
  ]
})

classes.addRule(PropertyMust, {
  syntax: "{type:subject_its} {property:member_words} must {rule:must_rule}"
})

classes.addRule(PropertyMust, {
  syntax: "{type:subject_its} {property:quoted_member} must {rule:must_rule}"
})

classes.addRule(PropertyMust, {
  syntax: "{type:subject_implied} {property:body_member_words} must {rule:must_rule}"
})

classes.addRule(PropertyBodyMust, {
  syntax: "(it:it)? must {rule:must_rule}"
})

classes.addRule(TypeSpecifierTextKind, {
  syntax: "as (a|an) {kind:url_or_email}",
  tests: [
    {
      tests: [
        ["as a url", "text"],
        ["as an email", "text"]
      ]
    }
  ]
})

classes.addRule(OutlineSpecifierTextKind, {
  syntax: "(a|an) {kind:url_or_email}",
  tests: [{ tests: [["a url", "text"]] }]
})
