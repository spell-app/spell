/**
 * Spell's built-in types, as DATA:  each one's docs and members -- `the length of the name`, `shuffle (a list)`.
 * - The parser reads it:  `SpellParser.rootScope` loads it into each built-in type's `P.TypeScope`
 *   (see `loadBuiltInTypes()`), so a member read resolves through the type of what it reads:
 *   - `the length of the name` => `name.length`
 *   - `the length of the deck` => `core.itemCountOf(deck)`
 * - Editors read it:  hover and completion show its members' docs, and the Type Explorer lists its types.
 *   - `LSP.ScopeExplorer`'s `yarn scopes --builtins` GENERATES `core`'s `src/core.scopes.js` from it.
 * - Why data (epic page D25):  no `.spell` file to parse at startup, and no statics on runtime classes --
 *   the parser never imports `core`'s code.
 * - Adding a member:  one entry here, and the `core` method or javascript property its `readAs` names.
 *   - `builtinTypes.test.ts` pins each one.
 *   - See "Built-in types" in `PARSING.md`.
 * - NOTE:  a type's NAME and super-type are `P.BUILT_IN_TYPES`' (the parser's vocabulary):
 *   `superType` here MUST agree, which the test checks.
 *   - A built-in type with no entry here, e.g. `number`, has no members yet.
 */

import { snakeCase } from "spell/util"
import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"

/**
 * The docs of `id`, which every thing and list has (epic `people-and-orgs`, Q9):
 * nobody declares it, and saving refers to a thing by it.
 */
const ID_DOCSTRING = md(
  "What names it among the others of its kind, e.g. `the id of the person`.",
  "- Every thing and list has one:  nobody declares it.",
  "- Made up the first time it's read, e.g. `person-k3x9q2mf`, unless you set it first:",
  '  `a new person with id = "owen"`, or `set the id of the person to "owen"`.',
  "- Saving uses it:  a thing saved in its own file is referred to by it.",
  '- A type whose data has an `id` of its own may declare it, `its "id" is a number`:',
  "  `its id` is then that, and `its spell id` this one (epic `data` P54)."
)

/** Docs of `spell id`:  always Spell's own `id`, whatever a type declares. */
const SPELL_ID_DOCSTRING = md(
  "Spell's own id for it, e.g. `the spell id of the cable`:  the same as `id`,",
  "unless its type declares an `id` of its own.",
  '- A place\'s rows may hold an `id` of their own, `its "id" is a number`:  `its id` reads that, `its spell id` this.',
  "- Saving refers to it by this one."
)

/** Docs of `type`:  the name of a thing's type, unless its type declares a field `type` of its own. */
const TYPE_DOCSTRING = md(
  "The name of its type, e.g. `Card` for a card.",
  '- A type whose data has a `type` of its own may declare it, `its "type" is text`:',
  "  `its type` is then that, and `its spell type` this (epic `data` P54)."
)

/** Docs of `spell type`:  always Spell's own name for a thing's type, whatever its type declares. */
const SPELL_TYPE_DOCSTRING = md(
  "Spell's own name for its type, e.g. `Cable`:  the same as `type`, unless its type declares a `type` of its own.",
  '- A cable\'s `its "type" is one of cat5 or cat6` is its own data:  `its type` reads that, `its spell type` this.'
)

/**
 * What every thing and every list has, to tell Spell's own `id` and `type` from a field of the same name (epic `data`
 * P54):  `spell id`, `type` and `spell type`.
 */
const SPELL_OWN_MEMBERS: SP.BuiltInMember[] = [
  { words: "spell id", kind: "property", datatype: "text", stored: true, output: "id", docstring: SPELL_ID_DOCSTRING },
  { words: "type", kind: "property", datatype: "text", readAs: "{it}.spellType", docstring: TYPE_DOCSTRING },
  { words: "spell type", kind: "property", datatype: "text", readAs: "{it}.spellType", docstring: SPELL_TYPE_DOCSTRING }
]

/**
 * What a site's page says of itself in its head (epic `solid-2-final` Q37):  `page title`, `page summary`,
 * `page picture`.
 * - The same three on a site (every page's) and on a page (its own, which wins:  `SiteBase.headOf()`).
 * - `whose`:  which one's they are, for their docs.
 */
function pageHeadMembers(whose: "a site" | "a page"): SP.BuiltInMember[] {
  const own =
    whose === "a site"
      ? "- On a site it's every page's, unless the page says its own."
      : "- On a page it's its own, over its site's;  it may read the page's things, `its film's title`."
  const member = (words: string, ...docstring: string[]): SP.BuiltInMember => ({
    words,
    kind: "property",
    datatype: "text",
    stored: true,
    declarable: true,
    docstring: md(...docstring)
  })
  return [
    member(
      "page title",
      "The title its browser tab shows, and a search result or a shared link:  `A New Hope`.",
      own,
      "- The tab says it, then the site's:  `A New Hope · Galaxy Guide`;  none, the page's name in the navigation, `Film · Galaxy Guide`.",
      "- The site's `its page titles show breadcrumbs` puts the pages above it between:  `A New Hope · Films · Galaxy Guide`.",
      '- Say it in its body:  `its page title is "Galaxy Guide"`.'
    ),
    member(
      "page summary",
      "A line or two a search result or a shared link shows under its title:  `Every film, every planet`.",
      own,
      '- Say it in its body:  `its page summary is "Every film, every planet"`.'
    ),
    member(
      "page picture",
      "The picture a shared link shows:  a file of its project, `snapshots/galaxy.jpg`, or an address of its own.",
      own,
      "- None:  a site written out (`spell site write`) takes a picture of the page itself.",
      '- Say it in its body:  `its page picture is "snapshots/galaxy.jpg"`.'
    )
  ]
}

/**
 * Spell's built-in types, in the order the Type Explorer lists them -- see `SP.BuiltInType`.
 * - TODO:  members still to add:
 *   - `number`'s `absolute value` and `round`:  their rules (`math/`) compile to `core` methods
 *     which don't exist yet
 *   - a text's `words`
 */
export const BUILT_IN_TYPE_TABLE: SP.BuiltInType[] = [
  {
    name: "thing",
    detail: "base type",
    docstring: md(
      "What your own types are made from -- `a card is a thing` makes a card.",
      "- Give it properties with `has`, e.g. `a card has a suit as one of clubs, diamonds, hearts, spades`.",
      "- Make one with `a new card` or `create a card`, optionally `with suit = hearts`.",
      "- Reactive:  change a property and whatever was drawn from it redraws.",
      "- Setting a property to the wrong sort of value warns in the console -- but it's set anyway.",
      "",
      "```spell",
      "a task is a thing",
      "a task has a name as text",
      "to draw (a task)",
      "  return <div>{its name}</div>",
      "",
      'it = a new task with name = "Test Drawing"',
      "draw it",
      "```"
    ),
    rules: ["create_type", "new_thing", "create_thing"],
    members: [
      {
        words: "id",
        kind: "property",
        datatype: "text",
        stored: true,
        givesWay: true,
        docstring: ID_DOCSTRING
      },
      ...SPELL_OWN_MEMBERS,
      {
        words: "(a thing) belongs to one (list)",
        kind: "method",
        rules: ["belongs_to_one", "can_belong_to_many"],
        docstring: md(
          "In ONE list of a kind at a time, e.g. `a card belongs to one pile`:",
          "- putting the card on one pile takes it off the other, tableaus and other piles included",
          "- `the pile of the card` is the pile it's in, or nothing",
          "- a list of another kind, e.g. a deck, doesn't count:  a card can be in the deck AND one pile",
          "- say it after both types, e.g. after `a pile is a list of cards`",
          "- `a card can belong to many piles`:  the opposite, which lists do anyway"
        )
      },
      {
        words: "draw (a thing)",
        kind: "method",
        rules: ["draw_thing"],
        docstring: md(
          "Draw it on the page -- write how with your own `to draw (a card)`.",
          "- `draw the card` draws it wherever that's used, e.g. inside another thing's `to draw`.",
          "- Redraws by itself when a property it shows changes.",
          "- A thing with no `to draw` of its own can't be drawn:  drawing it is an error."
        )
      }
    ]
  },
  {
    name: "list",
    detail: "counts from 1",
    docstring: md(
      "Things in order -- `a deck is a list of cards` makes a deck.",
      "- Counts from 1:  `card 1 of the deck` is the first.  Negative counts from the end, so",
      "  `card -1 of the deck` is the last -- as is `the last card of the deck`.",
      "- Reactive, like a thing:  add or remove an item and whatever drew the list redraws.",
      "- The word for its items is just for reading:  `number of cards in the deck`",
      "  ~== `number of items in the deck`.",
      "- Its actions also work on a plain list, e.g. `number of items in [1, 2, 3]`.",
      "",
      "```spell",
      "a deck is a list of cards",
      "set the deck to a new deck",
      "add a new card to the deck",
      "shuffle the deck",
      "for each card in the deck",
      '  set the direction of the card to "down"',
      "```"
    ),
    rules: ["create_list_type", "new_list"],
    members: [
      {
        words: "id",
        kind: "property",
        datatype: "text",
        stored: true,
        givesWay: true,
        docstring: ID_DOCSTRING
      },
      ...SPELL_OWN_MEMBERS,
      {
        words: "name",
        kind: "property",
        datatype: "text",
        stored: true,
        declarable: true,
        docstring: md(
          "What it's called, e.g. `the name of the pile` -- nothing until it's given one.",
          '- Give it one when it\'s made, `a new pile with name = "stock"`, or later, `set the name of the pile to "stock"`.',
          "- Every list has one, built in, but a type may still say so:  `a pile has a name as text`.",
          "- One list by its name:  `tableau T1` is the tableau named `T1`."
        )
      },
      {
        words: "length",
        kind: "property",
        datatype: "number",
        readAs: "core.itemCountOf({it})",
        docstring: md(
          "How many items it has, e.g. `the length of the deck`.",
          "- ~== `the size of the deck`, `the number of cards in the deck`."
        )
      },
      {
        words: "size",
        kind: "property",
        datatype: "number",
        readAs: "core.itemCountOf({it})",
        docstring: md("How many items it has, e.g. `the size of the deck` -- its `length`.")
      },
      {
        words: "(a list) can give up (a thing)",
        kind: "method",
        rules: ["can_give_up", "list_guard"],
        docstring: md(
          "Would it let go of a thing moving elsewhere, e.g. `if the stock can give up the card`?",
          "- Yes, unless its type says otherwise:  `a stock-pile can give up a card if: the card is its last card`,",
          "  or `a foundation can never let go of a card`.",
          "- `release`, `remove` and `let go of` mean the same.",
          "- Only `move` asks.  `remove` and `empty` never do."
        )
      },
      {
        words: "(a list) can take (a thing)",
        kind: "method",
        rules: ["can_take", "list_guard"],
        docstring: md(
          "Would it take a thing moving to it, e.g. `if the tableau can take the card`?",
          "- Yes, unless its type says otherwise:  `a tableau can take a card if: ...`, answering yes or no.",
          "- `add` means the same.",
          "- Only `move` asks.  `add` never does."
        )
      },
      {
        words: "(a list) has items where",
        kind: "method",
        rules: ["list_membership_test"],
        docstring: md(
          "Does ANY item pass a test?  e.g. `the deck has cards where the card is an ace`.",
          "- `has no ...` for none of them."
        )
      },
      {
        words: "(a list) starts with (a thing)",
        kind: "method",
        rules: ["starts_with", "ends_with"],
        docstring: md(
          "Is `thing` its first item, e.g. `the pile starts with the king`?",
          "- `ends with` for its last.",
          "- `does not start with` etc for the opposite."
        )
      },
      {
        words: "a copy of (a list)",
        kind: "method",
        rules: ["copy_list"],
        docstring: md(
          "A new list with the same items, e.g. `a copy of the deck` -- change one, the other stays the same.",
          "- The items themselves are NOT copied:  both lists hold the same cards.",
          "- Same type as the original, unless you say `as a list`."
        )
      },
      {
        words: "a random item of (a list)",
        kind: "method",
        rules: ["random_item_expression", "random_items_expression"],
        docstring: md(
          "An item picked at random, e.g. `a random card from the deck`.",
          "- Or several, as a new list:  `3 random cards from the deck`."
        )
      },
      {
        words: "add (a thing) to (a list)",
        kind: "method",
        rules: ["list_add", "list_prepend", "list_append", "list_add_relative"],
        docstring: md(
          "Add `thing` to the end -- or wherever you say:",
          "- `add the card to the deck`, or `... to the end of the deck`",
          "- `add the card to the start of the deck`, or `prepend the card to the deck`",
          "- `add the card to the deck before the ace` (at the start if the ace isn't in it;  `after`:  at the end)"
        )
      },
      {
        words: "draw (a list)",
        kind: "method",
        rules: ["draw_thing", "draw_items"],
        docstring: md(
          "Draw each item, one after the other -- unless you write your own `to draw (a deck)`,",
          "e.g. to wrap them in a `<div>`.",
          "- `draw each card in the deck` draws just the items, even when the list has its own `to draw`.",
          "- Its items MUST be things which can draw themselves."
        )
      },
      {
        words: "empty (a list)",
        kind: "method",
        rules: ["list_empty"],
        docstring: md("Remove everything from it, e.g. `empty the deck` or `clear the deck`.")
      },
      {
        words: "for each (item) in (a list)",
        kind: "method",
        rules: ["list_iteration"],
        docstring: md(
          "Do something with each item in turn, e.g. `for each card in the deck`.",
          "- Its position too, counting from 1:  `for card and index in the deck`."
        )
      },
      {
        words: "item (n) of (a list)",
        kind: "method",
        rules: ["position_expression", "ordinal_position_expression"],
        docstring: md(
          "Item at a position, e.g. `card 3 of the deck`, `the last card of the deck`.",
          "- Ordinals:  `first` to `tenth`, `penultimate`, `last` or `final`, `top` (last) and `bottom` (first), as a pile of cards is stacked.",
          "- Nothing if there's no item there."
        )
      },
      {
        words: "items (start) to (end) of (a list)",
        kind: "method",
        rules: ["range_between_expression", "range_count_expression", "range_starting_with_expression"],
        docstring: md(
          "Several items in a row, as a new list of the same type -- the list itself doesn't change.",
          "- `card 1 to 3 of the deck`",
          "- `first 2 cards of the deck`, `top two cards of the deck` (its last two)",
          "- `cards in the deck starting with the ace`"
        )
      },
      {
        words: "items in (a list) where",
        kind: "method",
        rules: ["list_filter"],
        docstring: md(
          "Items which pass a test, as a new list -- the list itself doesn't change.",
          "- e.g. `cards in the deck where the suit of the card is clubs`",
          "- `it` or the item's own word -- `the card` -- is each item in turn."
        )
      },
      {
        words: "merge (lists)",
        kind: "method",
        rules: ["merge_lists"],
        docstring: md(
          "One new list with the items of each list in a list of lists, in order, e.g. `merge the piles`.",
          "- Same type as the first, unless you say `as a list`."
        )
      },
      {
        words: "move (a thing) to (a list)",
        kind: "method",
        rules: ["list_move"],
        docstring: md(
          "Move it, if both lists agree, e.g. `move the card to the tableau`:",
          "- the list it belongs to must give it up -- see `a card belongs to one pile`",
          "- and the new list must take it -- see `can take`",
          "- `if move the card to the tableau ...`:  whether it moved.  Refused, nothing changes.",
          "- `add` and `remove` never ask:  for dealing, or gathering every card back."
        )
      },
      {
        words: "number of (items) in (a list)",
        kind: "method",
        rules: ["list_length", "list_count"],
        docstring: md("How many items it has, e.g. `number of cards in the deck`.")
      },
      {
        words: "position of (a thing) in (a list)",
        kind: "method",
        rules: ["list_position"],
        docstring: md(
          "Where `thing` first is in it, counting from 1, e.g. `position of the ace in the deck`.",
          "- Nothing if it isn't there."
        )
      },
      {
        words: "remove (a thing) from (a list)",
        kind: "method",
        rules: [
          "list_remove",
          "list_remove_position",
          "list_remove_ordinal",
          "list_remove_range",
          "list_remove_range_ordinal",
          "list_remove_where"
        ],
        docstring: md(
          "Take items out -- later items move up to fill the gap:",
          "- `remove the card from the deck`",
          "- `remove card 4 of the deck`, `remove the last card of the deck`",
          "- `remove cards 2 to 4 of the deck`, `remove first to third cards of the deck`",
          "- `remove cards from the deck where the suit of the card is clubs`"
        )
      },
      {
        words: "reverse (a list)",
        kind: "method",
        rules: ["list_reverse"],
        docstring: md("Turn it back to front, in place, e.g. `reverse the cards of the deck`.")
      },
      {
        words: "shuffle (a list)",
        kind: "method",
        rules: ["list_shuffle"],
        docstring: md("Put it in random order, in place, e.g. `shuffle the deck` or `randomize the deck`.")
      }
    ]
  },
  {
    name: "app",
    superType: "view",
    docstring: md(
      "A view which is a whole program -- `a game is an app` makes a game.",
      "- Everything a view has, plus `start`.",
      "- Its element is named for its project:  `<solitaire-app>` in a solitaire app.",
      "- Write its `to draw (a game)` to lay out the page, then `start the game` to show it.",
      "",
      "```spell",
      "a game is an app",
      "to draw (a game)",
      "  return <div>Hello</div>",
      "",
      "set the game to a new game",
      "start the game",
      "```"
    ),
    rules: ["create_type"],
    members: [
      {
        words: "start (an app)",
        kind: "method",
        rules: ["start_app"],
        docstring: md(
          "Show it on the page, drawn by its `to draw`, e.g. `start the game`.",
          "- Start it ONCE:  it redraws itself when things change.",
          "- In the editor, VS Code or `<spell-viewer>`, it shows in the app's own area;  anywhere else in",
          "  `#spell-app-root`, which is added to the end of the page if there isn't one."
        )
      },
      {
        words: "icon",
        kind: "property",
        datatype: "text",
        stored: true,
        declarable: true,
        docstring: md(
          "The icon its browser tab shows while it runs:  an icon's name, `rocket`, or a picture, `static/icon.png`.",
          "- An icon's name is drawn in its `icon color`;  a picture keeps its own colours.",
          "- When it stops, the tab shows its own icon again.",
          '- Say it in its body:  `its icon is "rocket"`.'
        )
      },
      {
        words: "icon color",
        kind: "property",
        datatype: "text",
        stored: true,
        declarable: true,
        docstring: md(
          "The colour its tab's icon is drawn in, when its `icon` is an icon's name:  `green`, `red` ...",
          '- Say it in its body:  `its icon color is "green"`.'
        )
      },
      ...pageHeadMembers("a site")
    ]
  },
  {
    name: "view",
    superType: "thing",
    docstring: md(
      "A thing drawn as its own custom element -- `a card is a view` makes a card that is one.",
      "- Everything a thing has.",
      "- Its tag starts with the project's or library's name, made singular:  `<solitaire-card>` in a solitaire app.",
      "- ONE drawing, its `to draw it`:  a card face down checks its own direction there.",
      "",
      "```spell",
      "a card is a view where:",
      "  - its rank is a number",
      '  - to "draw it": <div>{its rank}</div>',
      "```"
    ),
    rules: ["create_type", "draw_it"],
    slots: ["thumbnail"],
    members: [
      {
        words: "thumbnail",
        kind: "property",
        datatype: "text",
        stored: true,
        declarable: true,
        anyDatatype: true,
        docstring: md(
          "A picture of it, a file of its project:  `snapshots/terms.jpg`.",
          "- Drawn while it has no drawing of its own:  writing one replaces it.",
          "- A drawing can place it too:  `draw its thumbnail`.",
          "- A site's card shows it, unless the site's line names its own.",
          '- Say it in its body:  `its thumbnail is "snapshots/terms.jpg"`.'
        )
      }
    ]
  },
  {
    name: "page",
    superType: "view",
    docstring: md(
      "A view people reach by its own address -- `a home is a page` makes one.",
      "- Everything a view has.",
      "- Its address, and moving between pages, aren't built yet:  for now it draws as any view does.",
      "",
      "```spell",
      "a home is a page where:",
      '  - to "draw it": <h1>Welcome</h1>',
      "```"
    ),
    rules: ["create_type", "draw_it"],
    members: [
      {
        words: "lock",
        kind: "property",
        datatype: "text",
        stored: true,
        declarable: true,
        values: ["unlocked", "locked"],
        docstring: md(
          "Whether what's changed on the page is saved:  `unlocked` (the default) or `locked`.",
          "- On a locked page every edit is a try-out:  the editor saves it for nobody, its own author included.",
          '- Say it on its line, `"guide" is a locked page`, or in its body, `it is locked` or `its lock is locked`.'
        )
      },
      ...pageHeadMembers("a page")
    ]
  },
  {
    name: "chart",
    superType: "view",
    docstring: md(
      "Rows of data drawn as bars, lines, dots or areas, by Spell UI's `<ui-chart>` (epic `ui-chart` P2).",
      "- One line draws one:  `draw a bar chart of the sales with the total of amount for each month`;",
      "  `draw a chart of the sales` picks what to draw from the rows' columns.",
      "- Its kinds:  `bar chart`, `line chart`, `dot chart`, `area chart`;  a plain `chart` takes its kinds from its layers.",
      "- A kind of chart any rows can be fed into:  `a sales report is a bar chart`, then",
      "  `draw a sales report of its sales`.",
      "",
      "```spell",
      "a sales report is a bar chart",
      '  its title is "Sales"',
      "the shop is a page",
      "  to draw it",
      "    draw a sales report of its sales",
      "```"
    ),
    rules: ["create_type", "draw_chart", "draw_chart_type"],
    members: [
      {
        words: "data",
        kind: "property",
        datatype: "list",
        stored: true,
        declarable: true,
        anyDatatype: true,
        docstring: md(
          "Its rows:  what `draw a sales report of its sales` hands it.",
          "- Read as it draws, so a changed list draws it again."
        )
      },
      chartWords("title", 'Its heading, over the chart:  `its title is "Monthly sales"`.'),
      chartWords("subtitle", 'A line under its heading:  `its subtitle is "This year"`.'),
      chartWords("note", 'A note under the chart:  `its note is "Before tax"`.'),
      chartWords("source", 'Where its numbers come from, under the chart:  `its source is "Finance"`.')
    ]
  },
  {
    name: "bar chart",
    superType: "chart",
    docstring: md(
      "A chart of bars -- `a sales report is a bar chart`, then `draw a sales report of its sales`.",
      "- Everything a chart has;  with no layers of its own, the columns are picked from its rows."
    ),
    rules: ["create_type", "draw_chart"],
    members: []
  },
  {
    name: "line chart",
    superType: "chart",
    docstring: md(
      "A chart of a line -- `a sales report is a line chart`, then `draw a sales report of its sales`.",
      "- Everything a chart has;  with no layers of its own, the columns are picked from its rows."
    ),
    rules: ["create_type", "draw_chart"],
    members: []
  },
  {
    name: "dot chart",
    superType: "chart",
    docstring: md(
      "A chart of dots -- `a sales report is a dot chart`, then `draw a sales report of its sales`.",
      "- Everything a chart has;  with no layers of its own, the columns are picked from its rows."
    ),
    rules: ["create_type", "draw_chart"],
    members: []
  },
  {
    name: "area chart",
    superType: "chart",
    docstring: md(
      "A chart of an area -- `a sales report is a area chart`, then `draw a sales report of its sales`.",
      "- Everything a chart has;  with no layers of its own, the columns are picked from its rows."
    ),
    rules: ["create_type", "draw_chart"],
    members: []
  },
  {
    name: "two sided view",
    superType: "view",
    docstring: md(
      "A view with a front and a back, face up or face down -- `a card is a two sided view`.",
      "- Everything a view has.",
      "- And its own words:  `its direction` (up or down;  a new one starts up), `it is face up`, `it is face down`,",
      "  `turn it face up`, `turn it face down`, `turn it over`.",
      "- Its slots `front` and `back`:  write `to draw its front` and `to draw its back`;  it draws its front face up,",
      "  its back face down.",
      "",
      "```spell",
      "a card is a two sided view where:",
      "  - its rank is a number",
      "  - to draw its front:",
      "    <div>{its rank}</div>",
      "  - to draw its back:",
      '    <div class="back"></div>',
      "```"
    ),
    rules: ["create_type", "draw_it"],
    members: []
  },
  {
    name: "viewable list",
    superType: "list",
    docstring: md(
      "A list drawn as its own custom element, its items inside it -- `a pile is a viewable list of cards`.",
      "- Everything a list has.",
      "- Its `to draw it` is the WRAPPER around its items:  by default nothing but the place they show, `<children/>`.",
      "- Its `to draw each item` is the wrapper each item is drawn in:  by default just the item's own drawing.",
      "- A drawing that fails shows a small stand-in instead;  the rest keeps drawing.",
      "",
      "```spell",
      "a pile is a viewable list of cards where:",
      "  - to draw it:",
      '    return <div class="pile"><children/></div>',
      "  - to draw each item:",
      '    return <div class="spot">{draw the card}</div>',
      "```"
    ),
    rules: ["create_viewable_list_type", "draw_it"],
    members: [
      {
        words: "selection",
        kind: "property",
        datatype: "list",
        readAs: "{it}.selection",
        docstring: md(
          "Its items people have selected on the page, in its order -- `the selection of the tasks`.",
          "- Only items whose type says so:  `a task can be selected`.",
          "- A click selects one;  shift selects up to it, command (ctrl) adds or takes one away.",
          "- e.g. a property editor of every selected task:  `<ui-property-editor value={the selection of the tasks}>`.",
          "- The page's alone:  it's never saved."
        )
      }
    ]
  },
  {
    name: "text",
    itemType: "letter",
    docstring: md(
      'Words, letters -- anything in quotes, e.g. `"hello"`.',
      "- Counts from 1, as a list does:  `the first character of the name` is its first letter, as is `the first letter of the name`.",
      "- One letter of it is a `letter` (or `char`):  `character` is free for a program's own type.",
      '- `+` joins two:  `"total: " + x`.',
      "",
      "```spell",
      'set the name to "Ada"',
      "print the length of the name",
      "print the last character of the name",
      "```"
    ),
    members: [
      {
        words: "length",
        kind: "property",
        datatype: "number",
        readAs: "{it}.length",
        docstring: md(
          "How many characters it has, e.g. `the length of the name`.",
          "- ~== `the number of characters in the name`."
        )
      },
      {
        words: "characters",
        kind: "property",
        datatype: "list of letters",
        readAs: "core.valuesOf({it})",
        docstring: md("Its characters, one by one, as a new list, e.g. `the characters of the name`.")
      },
      {
        words: "letters",
        kind: "property",
        datatype: "list of letters",
        readAs: "core.valuesOf({it})",
        docstring: md("Its letters, one by one, as a new list, e.g. `the letters of the name` -- its `characters`.")
      },
      {
        words: "character (n) of (a text)",
        kind: "method",
        datatype: "letter",
        rules: ["position_expression", "ordinal_position_expression"],
        docstring: md(
          "The character at a position, counting from 1, e.g. `character 2 of the name`.",
          "- Ordinals too:  `the first character of the name`, `the last character of the name`.",
          "- Nothing if there's no character there."
        )
      },
      {
        words: "number of characters in (a text)",
        kind: "method",
        datatype: "number",
        rules: ["list_length"],
        docstring: md("How many characters it has, e.g. `the number of characters in the name` -- its `length`.")
      },
      {
        words: "a random character of (a text)",
        kind: "method",
        datatype: "letter",
        rules: ["random_item_expression"],
        docstring: md("A character picked at random, e.g. `a random character of the name`.")
      },
      {
        words: "(a text) as upper case",
        kind: "method",
        datatype: "text",
        rules: ["as_uppercase", "as_lowercase", "as_title_case"],
        docstring: md(
          "The same text in CAPITALS, e.g. `the name as upper case` -- or `as uppercase`.",
          "- `as lower case` for small letters.",
          '- `as title case` for a capital at the start of each word:  `"ace of spades"` is `"Ace Of Spades"`.'
        )
      },
      {
        words: "(a text) before (a text)",
        kind: "method",
        datatype: "text",
        rules: ["text_before_or_after"],
        docstring: md(
          'The part before a mark in it, e.g. `its owner before "@"` is `ada` for `ada@example.com`.',
          '- `after` for the part after it:  `its owner after "@"` is `example.com`.',
          '- Which time the mark comes, with an ordinal:  `the path after the last "/"`, `the path before the second "/"`.',
          "  The first, unless it says.",
          "- The whole text when the mark isn't there, or is there fewer times than the ordinal asks.",
          '- Capitals don\'t count when finding the mark, unless it says `exactly`:  `before exactly "X"`.',
          '- Cuts before `+` joins:  `its owner before "@" + " until 6:15"`.'
        )
      }
    ]
  },
  {
    name: "date",
    docstring: md(
      "A day and a time of day, e.g. a property declared `as date`:  `a todo has a due date as date`.",
      "- Its parts are numbers, with no leading zero:  `the year of the due date of the todo`, `the minute of now`;",
      "  `the minute of now as two digits` is `05`.",
      "- Its names are in the program's language:  `the month of now` is `November`, `the weekday of now` `Tuesday`.",
      "- Said as HyperTalk says it:  `the short date of it`, `long date`, `abbreviated date`, `short time`, `long time`, `timestamp`;  or `its due date as a short date`.",
      "  - The person's region says the order:  `11/17` in the US, `17/11` in Spain;  a short date has its year when it isn't this year.",
      "  - Times show on the person's clock, 12- or 24-hour;  `the hour of` is always 0 to 23.",
      '- Joined to text with `+`, it says itself as a drawing does:  `"due " + its due date` is `due November 7, 2026`.',
      "- `now + 2 days`, `its due - 1 hour`;  `its due - now` is a duration.",
      "- `its due as a duration`:  `in 2 days`, `3 hours ago`, `tomorrow`;  `as a short duration`, `as a long duration`."
    ),
    members: [
      ...datePart("year", "yearOf", "Its year, e.g. `2026`.", ["years"]),
      ...datePart("short year", "shortYearOf", "Its year's last two digits, a number:  `26` for 2026, `5` for 2005."),
      ...datePart("month", "monthOf", "Its month's name, in the program's language:  `November`.", [], "text"),
      ...datePart("short month", "shortMonthOf", "Its month's name cut short:  `Nov`.", [], "text"),
      ...datePart("month number", "monthNumberOf", "Its month as a number, January is 1:  `11`."),
      ...datePart("day", "dayOf", "Its day of the month, from 1 to 31.", ["days"]),
      ...datePart(
        "hour",
        "hourOf",
        "Its hour of the day, from 0 to 23, whatever clock the person reads:  an hour of a forecast, `the hour of its time` (epic `data` P33).",
        ["hours"]
      ),
      ...datePart("minute", "minuteOf", "Its minute, from 0 to 59:  `the minute of now`.", ["minutes"]),
      ...datePart(
        "second",
        "secondOf",
        "Its second, from 0 to 59:  `the second of now` -- on a date it's the date's part, never the 2nd item.",
        ["seconds"]
      ),
      ...datePart("week", "weekOf", "Its week of the year, ISO's way, the same for everyone:  1 to 53."),
      ...datePart(
        "weekday",
        "weekdayOf",
        "Its day of the week's name, in the program's language:  `Tuesday`.  `as a number` gives its weekday number.",
        ["day of the week"],
        "text"
      ),
      ...datePart(
        "short weekday",
        "shortWeekdayOf",
        "Its day of the week's name cut short:  `Tue`.",
        ["short day of the week"],
        "text"
      ),
      ...datePart(
        "weekday number",
        "weekdayNumberOf",
        "Its day of the week as a number, 1 to 7, counted from the person's first day of the week:  Tuesday is 3 in the US, 2 in Spain.",
        ["day of the week number"]
      ),
      ...datePart(
        "AM or PM",
        "meridiemOf",
        "Whether it's before noon or after, as the clock says it:  `AM` or `PM`.  `if now is PM` asks it.",
        ["AMPM", "meridiem", "meridian"],
        "text"
      ),
      {
        words: "short date",
        kind: "property",
        datatype: "text",
        readAs: "core.shortDate({it})",
        docstring: md(
          "Its day, short, the person's way:  `11/17/25`, Spain's `17/11/25`;  `11/17` this year -- `the short date of its time`, as HyperTalk's `the short date`."
        )
      },
      {
        words: "long date",
        kind: "property",
        datatype: "text",
        readAs: "core.longDate({it})",
        docstring: md("Its day in full, e.g. `Saturday, November 7, 2026`.")
      },
      {
        words: "abbreviated date",
        kind: "property",
        datatype: "text",
        readAs: "core.abbreviatedDate({it})",
        docstring: md("Its day, its names cut short, e.g. `Sat, Nov 7, 2026`.")
      },
      {
        words: "short time",
        kind: "property",
        datatype: "text",
        readAs: "core.shortTime({it})",
        docstring: md("Its time of day on the person's clock, e.g. `9:14 AM`, or `21:14` on a 24-hour clock.")
      },
      {
        words: "long time",
        kind: "property",
        datatype: "text",
        readAs: "core.longTime({it})",
        docstring: md("Its time of day to the second, e.g. `9:14:42 AM`.")
      },
      {
        words: "timestamp",
        kind: "property",
        datatype: "text",
        readAs: "core.timestamp({it})",
        docstring: md(
          "It as an ISO 8601 timestamp, in UTC, e.g. `2026-11-07T17:14:42.000Z`:  what a program sends or saves."
        )
      }
    ]
  },
  {
    name: "collection",
    detail: "what a place offers",
    docstring: md(
      'One collection a place offers at an address, `recipes live at "/dishes"`:  `every collection in family cookbook`\'s items.',
      "- A page lists a place's collections, with none typed by hand, and reads the one it picks with",
      "  `the first 50 things in its collection`.",
      "- Read only:  the place's lines say it all.",
      "",
      "```spell",
      "<for collection in every collection in family cookbook>",
      "  <text>{its name}:  {the number of items in its properties} properties</text>",
      "</for>",
      "```"
    ),
    rules: ["every_collection_in"],
    members: [
      collectionPart("name", "text", "Its name, as its `live at` line names it:  `recipes`."),
      collectionPart("type", "text", "The name of the type its things are:  `recipe`."),
      collectionPart(
        "properties",
        "list of properties",
        "Its type's declared properties, in the order declared:  each a `property`."
      ),
      collectionPart(
        "named sorts",
        "list of texts",
        "The sorts it has names of its own for, from `... can be sorted by:`:  `created at`, `completion`.",
        "namedSorts"
      )
    ]
  },
  {
    name: "property",
    detail: "what a collection's type keeps",
    docstring: md(
      "One property of a collection's type:  `the properties of the collection`'s items.",
      "- Says what it holds, and what the place does with it itself:  a page's table can say which column",
      "  the place filters, searches or sorts, and which are done on the page.",
      "- `row's (prop) property` reads a thing's value of it.",
      "",
      "```spell",
      "<for prop in collection's properties>",
      "  <text>{its name} is {its kind}</text>",
      "</for>",
      "```"
    ),
    members: [
      collectionPart("name", "text", "Its words:  `start time`."),
      collectionPart("kind", "text", "What it holds:  `text`, `number`, `date`, `yes or no`, `choice` or `link`."),
      collectionPart(
        "choices",
        "list",
        "A choice's values:  `candidate`, `verified`, `retired`;  empty for any other kind."
      ),
      collectionPart("link", "collection", "A link's:  the collection it links to;  nothing for any other kind."),
      collectionPart("filterable", "choice", "Yes when its place filters by it itself:  `it filters by cuisine`."),
      collectionPart("searchable", "choice", 'Yes when its place searches it itself:  `it searches titles with "q"`.'),
      collectionPart(
        "sortable",
        "choice",
        "Yes when its place sorts by it itself:  `it sorts by title`, or a sort it names that's in its order."
      )
    ]
  }
]

/**
 * A chart's words around it, a text property each chart may set:  `title` ... (epic `ui-chart` P2).
 * - Any type may still declare its own, of any datatype:  `title`, `note`, `source` are common names.
 */
function chartWords(words: string, docstring: string): SP.BuiltInMember {
  return { words, kind: "property", datatype: "text", stored: true, declarable: true, anyDatatype: true, docstring }
}

////////////////
// ## Type words
////////////////

/**
 * Every way a user may WRITE a built-in type in spell, lowercased and singular => its datatype.
 * - Plurals are singularized before lookup, e.g. `numbers` => `number`.
 * - Spell's vocabulary, not the parser's:  a translation brings its own, with its own `typeName()`.
 */
export const TYPE_WORDS: P.TypeWords = {
  text: "text",
  string: "text",
  number: "number",
  fraction: "number",
  decimal: "number",
  integer: "integer",
  // one letter of text;  `character` is free, for a program's own type (epic `language` Q17, Q18)
  letter: "letter",
  char: "letter",
  choice: "choice",
  boolean: "choice",
  "yes or no": "choice",
  "true or false": "choice",
  date: "date",
  list: "list",
  array: "list",
  thing: "thing",
  app: "app",
  view: "view",
  // several words, so `a pile is a viewable list` leaves none over -- see `P.BUILT_IN_CLASS_NAMES`
  "viewable list": "viewable list",
  "viewable-list": "viewable list",
  page: "page",
  "two sided view": "two sided view",
  "two-sided view": "two sided view",
  "two-sided-view": "two sided view",
  // pages people move between by address, and the dialogs and sidebars they open (epic `mockup` P1)
  site: "site",
  // what stays on screen around a site's pages (epic `mockup` T39)
  "page layout": "page layout",
  "page-layout": "page layout",
  // rows of data drawn as a chart (epic `ui-chart` P2);  its kinds, `bar chart` ..., are the chart rules' words
  chart: "chart",
  "bar chart": "bar chart",
  "bar-chart": "bar chart",
  "line chart": "line chart",
  "line-chart": "line chart",
  "dot chart": "dot chart",
  "dot-chart": "dot chart",
  "area chart": "area chart",
  "area-chart": "area chart",
  // an object type, its file kept whole, every key as it was sent:  `a "data file" is a json document`
  "json document": "Object",
  "json-document": "Object",
  // a kind of measure:  `length is a dimension:` (epic `language` P23)
  dimension: "dimension",
  nothing: "nothing",
  undefined: "nothing",
  null: "nothing"
}

/**
 * Datatype for a type name as a user WROTE it in spell -- `P.typeName()` with spell's `TYPE_WORDS`.
 * - Built-ins lowercase, however written:
 *   - `string` / `Text` => `text`
 *   - `boolean` / `yes or no` => `choice`
 *   - `array` / `List` => `list`
 *   - `fraction` => `number`
 *   - `char` => `character`
 * - A list of something:  `list of cards` / `array of Card` => `list of cards`.
 * - Anything else is a user's type, PascalCase and singular:  `cards` => `Card`.
 */
export function typeName(written: string): P.Datatype {
  const { typeWords, words } = SP.Language.active
  return P.typeName(written, typeWords, words.listOfWord)
}

/**
 * The type `written` names in ANOTHER language's grammar than `scope`'s, and that language (epic `spanish` J89):
 * `cards` in a Spanish file names `Card`, declared in an English one.
 * - Only a type DECLARED in that language (`languageOfType()`), made singular by its inflector:
 *   Spanish's rules read `cards` as one word, as `mes` or `as`, so its own singular finds no type.
 * - `undefined` if no other language's singular names one -- or `scope` knows no types.
 * - A lookup:  call it WHILE PARSING.
 */
export function typeInItsOwnLanguage(
  scope: P.Scope,
  written: string
): { type: P.TypeScope; language: SP.Language } | undefined {
  const own = SP.Language.of(scope)
  for (const language of SP.Language.all.values()) {
    if (language === own) continue
    const datatype = P.Inflector.using(language.inflector, () => {
      const name = typeName(written)
      return P.isValueType(name) ? undefined : P.classCase(name)
    })
    const type = datatype ? scope.types?.get(datatype) : undefined
    if (type && languageOfType(type) === language.lang) return { type, language }
  }
  return undefined
}

/**
 * `word` made singular, by its own language when it names a type in another language's grammar:
 * `cards` => `card` in a Spanish file, when an English one declares `Card` -- see `typeInItsOwnLanguage()`.
 * - Else by the language in play, as `P.singularize()`.
 * - A lookup:  call it WHILE PARSING.
 */
export function singularIn(scope: P.Scope, word: string): string {
  const inItsOwn = typeInItsOwnLanguage(scope, word)
  return P.Inflector.using(inItsOwn?.language.inflector, () => P.singularize(word))
}

/**
 * The language type `type` was declared in, e.g. `en`:
 * a stub's own (`P.TypeScope.lang`), else its declaring statement's file's, else the file it was imported from.
 * - `undefined` for a built-in type, declared by nobody.
 */
export function languageOfType(type: P.TypeScope): string | undefined {
  if (type.lang) return type.lang
  if (type.declaredBy) return SP.Language.of(type.declaredBy.scope).lang
  if (type.declaredAt) return SP.Language.forFile(type.declaredAt.path).lang
  return undefined
}

////////////////
// ## Loading
////////////////

/**
 * Load `BUILT_IN_TYPE_TABLE` into `scope`, the root scope -- which MUST already have each type's `P.TypeScope`.
 * - Each type's `itemType`, e.g. `character` for `text`, so `the first character of the name` is a `character`.
 * - Each member with a `readAs` template, as a `P.ScopeVariable` holding it:
 *   `TypeScope.getMember()` finds it, for `the X of Y` / `its X`, and editors list it.
 *   - A `stored` member too, with no template:  it reads and sets like a declared property, e.g. `id`.
 *     - Under the language's own words, if it has any, its `output` the member's name:
 *       Spanish's `nombre` compiles to `.name`.
 *   - A member spelled only by built-in RULES (no `readAs`) is docs alone.
 * - `keepExisting`:  leave a member the scope already has by that name, as it is --
 *   for a root of several languages, loaded once per language (`SP.Language.rootScopeFor()`).
 * - Throws for a type the scope doesn't have, or a template `parseReadAsTemplate()` can't read.
 * - SIDE EFFECT:  changes the shared root's types, once -- `SpellParser.rootScope` calls it as it builds.
 */
export function loadBuiltInTypes(
  scope: P.RootScope,
  words: SP.LanguageWords = SP.Language.default.words,
  { keepExisting = false }: { keepExisting?: boolean } = {}
): void {
  for (const entry of BUILT_IN_TYPE_TABLE) {
    const type = scope.types.get(entry.name, "LOCAL_ONLY")
    // a built-in template written in spell, in a root without them (`SP.Language.bareRootScope()`):  only its docs here
    if (!type && SP.isBuiltInTemplate(entry.name)) continue
    if (!type) throw new TypeError(`Built-in type '${entry.name}' isn't in the root scope:  see P.BUILT_IN_TYPES`)
    const addMember = (props: P.ScopeVariableProps) => {
      if (!keepExisting || !type.variables.get(props.name, "LOCAL_ONLY")) type.variables.add(props)
    }
    if (entry.itemType) type.itemType = entry.itemType
    // a slot it places, in each of the language's words for it:  Spanish's `dibujar su miniatura` draws its `thumbnail`
    for (const slot of entry.slots ?? []) {
      const said = (words.builtInMembers?.[slot] ?? []).map(builtInMemberName)
      type.slots = [...new Set([...(type.slots ?? []), slot, ...said])]
      if (said.length)
        type.slotOutputs = { ...type.slotOutputs, ...Object.fromEntries(said.map((name) => [name, slot])) }
    }
    for (const member of entry.members) {
      // the language's own words for it, e.g. Spanish's `largo` for `length`:  each reads the same
      const local = words.builtInMembers?.[member.words]
      if (member.stored) {
        const { datatype, docstring } = member
        const output = member.output ?? builtInMemberName(member.words)
        for (const said of local ?? [member.words]) {
          const name = builtInMemberName(said)
          // compiled by its own name:  Spanish's `nombre` reads and sets `.name`
          const renamed = name !== output ? { output } : {}
          // and its values too:  Spanish's `bloqueado` sets a page's `lock` to `locked`
          const valueOutputs = words.builtInMemberValues?.[member.words]
          const values = valueOutputs ? { valueOutputs } : {}
          // the words it can be:  each one a word the language knows, as a two sided view's `down` is
          const listedValues = valueOutputs ? Object.keys(valueOutputs) : member.values
          const listed = listedValues ? { listedValues } : {}
          for (const value of listedValues ?? []) {
            if (!scope.constants.get(value, "LOCAL_ONLY")) scope.constants.add({ name: value })
          }
          addMember({
            name,
            ...(said !== name ? { asWritten: said } : {}),
            ...renamed,
            ...values,
            ...listed,
            datatype,
            docstring
          })
        }
        continue
      }
      if (local && member.readAs) {
        for (const said of local) {
          const name = builtInMemberName(said)
          const { datatype, readAs, docstring } = member
          addMember({ name, ...(said !== name ? { asWritten: said } : {}), datatype, readAs, docstring })
        }
        continue
      }
      if (!member.readAs) continue
      if (!parseReadAsTemplate(member.readAs)) {
        throw new TypeError(`Built-in ${entry.name}'s '${member.words}':  can't read template '${member.readAs}'`)
      }
      const { datatype, readAs, docstring } = member
      const name = builtInMemberName(member.words)
      const asWritten = member.words !== name ? { asWritten: member.words } : {}
      addMember({ name, ...asWritten, datatype, readAs, docstring })
    }
  }
}

/** Name a member with `words` compiles to, and scope keys it by, e.g. `first_character` -- as `member_words` says. */
export function builtInMemberName(words: string): string {
  return snakeCase(words)
}

/**
 * `template`, a member's `readAs`, taken apart.
 * - `undefined` if it's none of the forms `SP.BuiltInMember.readAs` allows.
 */
export function parseReadAsTemplate(template: string): SP.ReadAsTemplate | undefined {
  const match = READ_AS_TEMPLATE.exec(template)
  if (!match) return undefined
  const [, property, method, helper, type, staticName] = match
  if (property) return { form: "property", name: property }
  if (method) return { form: "method", name: method }
  if (helper) return { form: "core", name: helper }
  return { form: "static", type: type!, name: staticName! }
}

/**
 * What `parseReadAsTemplate()` reads:  `{it}.name`, `{it}.name()`, `core.name({it})`, `Type.name({it})`.
 * - The last is a VALUE kind's property, e.g. `Suit.color({it})` -- never in the table:  see `value_kind`.
 */
const READ_AS_TEMPLATE =
  /^(?:\{it\}\.(\w+)|\{it\}\.(\w+)\(\)|core\.(\w+)\(\{it\}\)|(?!core\.)(\p{Lu}[\p{L}\p{N}_$]*)\.([\p{L}\p{N}_$]+)\(\{it\}\))$/u

////////////////
// ## Lookups
////////////////

/**
 * Built-in docs `text`, for a project whose lists start at `startAt` (its project file's `"listsStartAt"`).
 * - Counting from 0:  "counts from 1" says 0, and `card 1 of the deck` says `card 0`.
 * - Counting from 1:  `text` as it is.
 * - Epic `python-target` P2.
 */
export function docsCountingFrom(text: string, startAt: 0 | 1 = 1): string {
  if (startAt !== 0) return text
  return text.replace(/([Cc])ounts from 1/g, "$1ounts from 0").replace(/`card 1 of the deck`/g, "`card 0 of the deck`")
}

/** Table entry of built-in type `name`, however written, e.g. `List` or `list` -- `undefined` if it has none. */
export function builtInTypeEntry(name: string): SP.BuiltInType | undefined {
  const datatype = typeName(name)
  return BUILT_IN_TYPE_TABLE.find((entry) => entry.name === datatype)
}

/**
 * Members spelled by built-in rule `ruleName`, e.g. `list_shuffle` => `shuffle (a list)` -- each with its type.
 * - For hover:  a built-in rule's docs are its member's.
 */
export function builtInMembersOfRule(ruleName: string): Array<{ type: SP.BuiltInType; member: SP.BuiltInMember }> {
  return BUILT_IN_TYPE_TABLE.flatMap((type) =>
    type.members.filter((member) => member.rules?.includes(ruleName)).map((member) => ({ type, member }))
  )
}

/**
 * Is `type` one of spell's built-in types -- the shared root scope's own, which no project declares?
 * - Why:  a project mustn't declare a member on one, as every project shares it.
 * - See `SpellStatement.refuseBuiltInType()`.
 */
export function isBuiltInTypeScope(type: P.TypeScope | undefined): boolean {
  if (!type) return false
  // any root's own:  a plain `P.RootScope`, NOT its sub-classes, a project's scope or its import layer
  // - a Spanish project's built-ins are its own language's root's, a mixed project's its own root's
  // - a built-in template's compile, its bare root's (`SP.Language.bareRootScope()`)
  return type.parentScope?.constructor === P.RootScope
}

/**
 * The built-in `stored` member `words` names on `type` -- `undefined` if it has none.
 * - e.g. `id` on a person, `name` on a pile -- or Spanish's `nombre`, the language's own word for it;
 *   a card has no `name`, so it may declare any.
 * - Found through the built-in type `type` comes from, e.g. `list` for a pile.
 * - Its super-types not known yet (a stub):  only a member no type may declare,
 *   e.g. `id`, which every thing and list has.
 * - `name`:  how it compiles, e.g. `name` for `nombre`;  `on`:  the built-in type whose member it is, e.g. `list`.
 * - Why:  a declaration of one is refused, unless it's `declarable` with the same datatype:
 *   see `SpellStatement.refuseBuiltInType()`.
 * - A lookup:  call it WHILE PARSING.
 */
export function builtInStoredMember(
  type: P.TypeScope | undefined,
  words: string
): { member: SP.BuiltInMember; name: string; on: P.Datatype } | undefined {
  const said = builtInMemberName(words)
  const builtIns = type?.chain().filter(isBuiltInTypeScope) ?? []
  for (const builtIn of builtIns) {
    const variable = builtIn.variables.get(said, "LOCAL_ONLY")
    if (!variable) continue
    const name = variable.output ?? variable.name
    const entry = BUILT_IN_TYPE_TABLE.find((it) => P.classCase(it.name) === builtIn.name)
    const stored = entry?.members.find((member) => member.stored && builtInMemberName(member.words) === name)
    if (stored) return { member: stored, name, on: entry!.name }
  }
  if (builtIns.length) return undefined
  for (const entry of BUILT_IN_TYPE_TABLE) {
    const member = entry.members.find((it) => it.stored && !it.declarable && builtInMemberName(it.words) === said)
    if (member) return { member, name: said, on: entry.name }
  }
  return undefined
}

////////////////
// ## Helpers
////////////////

/** Markdown `lines` as one string -- so a long doc reads as lines here. */
function md(...lines: string[]): string {
  return lines.join("\n")
}

/**
 * One property a place's `collection` or `property` says of itself, read as it is (epic `data-explorer` P2):
 * `core.collectionsIn()` makes them.
 * - `key`:  the runtime's name, when it isn't the words' (`namedSorts`).
 */
function collectionPart(words: string, datatype: P.Datatype, docstring: string, key = words): SP.BuiltInMember {
  return { words, kind: "property", datatype, readAs: `{it}.${key}`, docstring: md(docstring) }
}

/**
 * A date's part (epic `language` P63):  member `words`, read through the core's `method` (`core.minuteOf({it})`), and
 * one more member for each of its `aliases`, the same read:  `minutes`, `day of the week`.
 * - Every one is case-insensitive, as member words are:  `the AMPM of now`, `the ampm of now`.
 */
function datePart(
  words: string,
  method: string,
  docstring: string,
  aliases: string[] = [],
  datatype: P.Datatype = "number"
): SP.BuiltInMember[] {
  const member = (said: string, docs: string): SP.BuiltInMember => ({
    words: said,
    kind: "property",
    datatype,
    readAs: `core.${method}({it})`,
    docstring: md(docs)
  })
  return [member(words, docstring), ...aliases.map((alias) => member(alias, `The same as its \`${words}\`.`))]
}
