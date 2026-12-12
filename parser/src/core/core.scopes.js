/*! SPELL: SCOPES @spell/core */
;(globalThis.SPELL_SCOPES ??= {})[document.currentScript.src] = {
  id: "@spell/core",
  entries: [
    {
      path: "type:Thing",
      detail: "base type",
      description: "What your own types are made from -- `a card is a thing` makes a card.\n- Give it properties with `has`, e.g. `a card has a suit as one of clubs, diamonds, hearts, spades`.\n- Make one with `a new card` or `create a card`, optionally `with suit = hearts`.\n- Reactive:  change a property and whatever was drawn from it redraws.\n- Setting a property to the wrong sort of value warns in the console -- but it's set anyway.\n\n```spell\na task is a thing\na task has a name as text\nto draw (a task)\n  return <div>{its name}</div>\n\nit = a new task with name = \"Test Drawing\"\ndraw it\n```",
      rules: [
        { name: "create_type", syntax: "(a|an) {type:type_words} (aka {aka:singular_type})? is (a|an) ([ability:{draggable_or_droppable} ,?] ,?)? {superType:type} (with {defaults:object_literal_properties})? (, up to {size:number} {unit:size_unit})? (, aka {aka:quoted_type})? {with_nested_statements}?" },
        { name: "create_type", syntax: "(a|an) {type:quoted_type} is (a|an) ([ability:{draggable_or_droppable} ,?] ,?)? {superType:type} (with {defaults:object_literal_properties})? (, up to {size:number} {unit:size_unit})? (, aka {aka:quoted_type})? {with_nested_statements}?" },
        { name: "new_thing", syntax: "a new {type:known_type} ((with|where|whose) {props:object_literal_properties})?" },
        { name: "create_thing", syntax: "create (a|an) new? {type:known_type} ((with|where|whose) {props:object_literal_properties})?" }
      ]
    },
    {
      path: "type:Thing/property:id",
      detail: "text",
      description: "What names it among the others of its kind, e.g. `the id of the person`.\n- Every thing and list has one:  nobody declares it.\n- Made up the first time it's read, e.g. `person-k3x9q2mf`, unless you set it first:\n  `a new person with id = \"owen\"`, or `set the id of the person to \"owen\"`.\n- Saving uses it:  a thing saved in its own file is referred to by it.\n- A type whose data has an `id` of its own may declare it, `its \"id\" is a number`:\n  `its id` is then that, and `its spell id` this one (epic `data` P54)."
    },
    {
      path: "type:Thing/property:spell_id",
      name: "spell id",
      detail: "text",
      description: "Spell's own id for it, e.g. `the spell id of the cable`:  the same as `id`,\nunless its type declares an `id` of its own.\n- A place's rows may hold an `id` of their own, `its \"id\" is a number`:  `its id` reads that, `its spell id` this.\n- Saving refers to it by this one."
    },
    {
      path: "type:Thing/property:type",
      detail: "text",
      description: "The name of its type, e.g. `Card` for a card.\n- A type whose data has a `type` of its own may declare it, `its \"type\" is text`:\n  `its type` is then that, and `its spell type` this (epic `data` P54)."
    },
    {
      path: "type:Thing/property:spell_type",
      name: "spell type",
      detail: "text",
      description: "Spell's own name for its type, e.g. `Cable`:  the same as `type`, unless its type declares a `type` of its own.\n- A cable's `its \"type\" is one of cat5 or cat6` is its own data:  `its type` reads that, `its spell type` this."
    },
    {
      path: "type:Thing/method:(a thing) belongs to one (list)",
      description: "In ONE list of a kind at a time, e.g. `a card belongs to one pile`:\n- putting the card on one pile takes it off the other, tableaus and other piles included\n- `the pile of the card` is the pile it's in, or nothing\n- a list of another kind, e.g. a deck, doesn't count:  a card can be in the deck AND one pile\n- say it after both types, e.g. after `a pile is a list of cards`\n- `a card can belong to many piles`:  the opposite, which lists do anyway",
      rules: [
        { name: "belongs_to_one", syntax: "(a|an) {type} belongs to one {list:type}" },
        { name: "belongs_to_one", syntax: "{type:subject_it} belongs to (one|a|an) {list:type}" },
        { name: "belongs_to_one", syntax: "{type:subject_implied} belongs to (one|a|an) {list:type}" },
        { name: "can_belong_to_many", syntax: "(a|an) {type:known_type} can belong to many {list:known_type}" }
      ]
    },
    {
      path: "type:Thing/method:draw (a thing)",
      description: "Draw it on the page -- write how with your own `to draw (a card)`.\n- `draw the card` draws it wherever that's used, e.g. inside another thing's `to draw`.\n- Redraws by itself when a property it shows changes.\n- A thing with no `to draw` of its own can't be drawn:  drawing it is an error.",
      rules: [
        { name: "draw_thing", syntax: "draw {expression}" }
      ]
    },
    {
      path: "type:List",
      detail: "counts from 1",
      description: "Things in order -- `a deck is a list of cards` makes a deck.\n- Counts from 1:  `card 1 of the deck` is the first.  Negative counts from the end, so\n  `card -1 of the deck` is the last -- as is `the last card of the deck`.\n- Reactive, like a thing:  add or remove an item and whatever drew the list redraws.\n- The word for its items is just for reading:  `number of cards in the deck`\n  ~== `number of items in the deck`.\n- Its actions also work on a plain list, e.g. `number of items in [1, 2, 3]`.\n\n```spell\na deck is a list of cards\nset the deck to a new deck\nadd a new card to the deck\nshuffle the deck\nfor each card in the deck\n  set the direction of the card to \"down\"\n```",
      rules: [
        { name: "create_list_type", syntax: "create a type (named|called) {type} as (a|an) list of {instanceType:type}" },
        { name: "create_list_type", syntax: "(a|an) {type:type_words} (aka {aka:singular_type})? is (a|an) ([ability:{draggable_or_droppable} ,?] ,?)? list of {instanceType:type} {with_nested_statements}?" },
        { name: "create_list_type", syntax: "(a|an) {type:quoted_type} is (a|an) ([ability:{draggable_or_droppable} ,?] ,?)? list of {instanceType:type} {with_nested_statements}?" },
        { name: "new_list", syntax: "a new (list|List) of {instanceType:type}? {items:dashed_list}?" }
      ]
    },
    {
      path: "type:List/property:id",
      detail: "text",
      description: "What names it among the others of its kind, e.g. `the id of the person`.\n- Every thing and list has one:  nobody declares it.\n- Made up the first time it's read, e.g. `person-k3x9q2mf`, unless you set it first:\n  `a new person with id = \"owen\"`, or `set the id of the person to \"owen\"`.\n- Saving uses it:  a thing saved in its own file is referred to by it.\n- A type whose data has an `id` of its own may declare it, `its \"id\" is a number`:\n  `its id` is then that, and `its spell id` this one (epic `data` P54)."
    },
    {
      path: "type:List/property:spell_id",
      name: "spell id",
      detail: "text",
      description: "Spell's own id for it, e.g. `the spell id of the cable`:  the same as `id`,\nunless its type declares an `id` of its own.\n- A place's rows may hold an `id` of their own, `its \"id\" is a number`:  `its id` reads that, `its spell id` this.\n- Saving refers to it by this one."
    },
    {
      path: "type:List/property:type",
      detail: "text",
      description: "The name of its type, e.g. `Card` for a card.\n- A type whose data has a `type` of its own may declare it, `its \"type\" is text`:\n  `its type` is then that, and `its spell type` this (epic `data` P54)."
    },
    {
      path: "type:List/property:spell_type",
      name: "spell type",
      detail: "text",
      description: "Spell's own name for its type, e.g. `Cable`:  the same as `type`, unless its type declares a `type` of its own.\n- A cable's `its \"type\" is one of cat5 or cat6` is its own data:  `its type` reads that, `its spell type` this."
    },
    {
      path: "type:List/property:name",
      detail: "text",
      description: "What it's called, e.g. `the name of the pile` -- nothing until it's given one.\n- Give it one when it's made, `a new pile with name = \"stock\"`, or later, `set the name of the pile to \"stock\"`.\n- Every list has one, built in, but a type may still say so:  `a pile has a name as text`.\n- One list by its name:  `tableau T1` is the tableau named `T1`."
    },
    {
      path: "type:List/property:length",
      detail: "number",
      description: "How many items it has, e.g. `the length of the deck`.\n- ~== `the size of the deck`, `the number of cards in the deck`."
    },
    {
      path: "type:List/property:size",
      detail: "number",
      description: "How many items it has, e.g. `the size of the deck` -- its `length`."
    },
    {
      path: "type:List/method:(a list) can give up (a thing)",
      description: "Would it let go of a thing moving elsewhere, e.g. `if the stock can give up the card`?\n- Yes, unless its type says otherwise:  `a stock-pile can give up a card if: the card is its last card`,\n  or `a foundation can never let go of a card`.\n- `release`, `remove` and `let go of` mean the same.\n- Only `move` asks.  `remove` and `empty` never do.",
      rules: [
        { name: "can_give_up", syntax: "{operator:can_or_cannot} (release|remove|give up|let go of) {expression:operand}" },
        { name: "can_give_up", syntax: "{operator:can_or_cannot} give {expression:operand} up" },
        { name: "can_give_up", syntax: "{operator:can_or_cannot} let {expression:operand} go" },
        { name: "list_guard", syntax: "(a|an) {type:known_type} can {verb:take_or_give_up} (a|an) {item:type} {when:when_or_if} :? {expression_body}?" },
        { name: "list_guard", syntax: "(a|an) {type:known_type} can (never:never) {verb:take_or_give_up} (a|an) {item:type}" },
        { name: "list_guard", syntax: "{type:subject_it} can {verb:take_or_give_up} (a|an) {item:type} {when:when_or_if} :? {expression_body}?" },
        { name: "list_guard", syntax: "{type:subject_it} can (never:never) {verb:take_or_give_up} (a|an) {item:type}" },
        { name: "list_guard", syntax: "{type:subject_implied} can {verb:take_or_give_up} (a|an) {item:type} {when:when_or_if} :? {expression_body}?" },
        { name: "list_guard", syntax: "{type:subject_implied} can (never:never) {verb:take_or_give_up} (a|an) {item:type}" },
        { name: "list_guard", syntax: "{type:subject_its} {item:plural_type} are draggable when :? {expression_body}" },
        { name: "list_guard", syntax: "{type:subject_implied} droppable when :? {expression_body}" },
        { name: "list_guard", syntax: "{type:subject_it} is droppable when :? {expression_body}" }
      ]
    },
    {
      path: "type:List/method:(a list) can take (a thing)",
      description: "Would it take a thing moving to it, e.g. `if the tableau can take the card`?\n- Yes, unless its type says otherwise:  `a tableau can take a card if: ...`, answering yes or no.\n- `add` means the same.\n- Only `move` asks.  `add` never does.",
      rules: [
        { name: "can_take", syntax: "{operator:can_or_cannot} (add|take) {expression:operand}" },
        { name: "list_guard", syntax: "(a|an) {type:known_type} can {verb:take_or_give_up} (a|an) {item:type} {when:when_or_if} :? {expression_body}?" },
        { name: "list_guard", syntax: "(a|an) {type:known_type} can (never:never) {verb:take_or_give_up} (a|an) {item:type}" },
        { name: "list_guard", syntax: "{type:subject_it} can {verb:take_or_give_up} (a|an) {item:type} {when:when_or_if} :? {expression_body}?" },
        { name: "list_guard", syntax: "{type:subject_it} can (never:never) {verb:take_or_give_up} (a|an) {item:type}" },
        { name: "list_guard", syntax: "{type:subject_implied} can {verb:take_or_give_up} (a|an) {item:type} {when:when_or_if} :? {expression_body}?" },
        { name: "list_guard", syntax: "{type:subject_implied} can (never:never) {verb:take_or_give_up} (a|an) {item:type}" },
        { name: "list_guard", syntax: "{type:subject_its} {item:plural_type} are draggable when :? {expression_body}" },
        { name: "list_guard", syntax: "{type:subject_implied} droppable when :? {expression_body}" },
        { name: "list_guard", syntax: "{type:subject_it} is droppable when :? {expression_body}" }
      ]
    },
    {
      path: "type:List/method:(a list) has items where",
      description: "Does ANY item pass a test?  e.g. `the deck has cards where the card is an ace`.\n- `has no ...` for none of them.",
      rules: [
        { name: "list_membership_test", syntax: "{operator:has_or_has_no} {arg:plural_identifier} (where:where|which|that|who) {inline_expression}?" }
      ]
    },
    {
      path: "type:List/method:(a list) starts with (a thing)",
      description: "Is `thing` its first item, e.g. `the pile starts with the king`?\n- `ends with` for its last.\n- `does not start with` etc for the opposite.",
      rules: [
        { name: "starts_with", syntax: "{operator:starts_with_or_not} (exactly:exactly)? {expression:operand}" },
        { name: "ends_with", syntax: "{operator:ends_with_or_not} (exactly:exactly)? {expression:operand}" }
      ]
    },
    {
      path: "type:List/method:a copy of (a list)",
      description: "A new list with the same items, e.g. `a copy of the deck` -- change one, the other stays the same.\n- The items themselves are NOT copied:  both lists hold the same cards.\n- Same type as the original, unless you say `as a list`.",
      rules: [
        { name: "copy_list", syntax: "a (copy|duplicate) of list? {expression:operand} (as (a|an) {type:known_type})?" }
      ]
    },
    {
      path: "type:List/method:a random item of (a list)",
      description: "An item picked at random, e.g. `a random card from the deck`.\n- Or several, as a new list:  `3 random cards from the deck`.",
      rules: [
        { name: "random_item_expression", syntax: "a random {arg:singular_identifier} (of|from|in) {list:operand}" },
        { name: "random_items_expression", syntax: "{number} random {arg:plural_identifier} (of|from|in) {list:operand}" }
      ]
    },
    {
      path: "type:List/method:add (a thing) to (a list)",
      description: "Add `thing` to the end -- or wherever you say:\n- `add the card to the deck`, or `... to the end of the deck`\n- `add the card to the start of the deck`, or `prepend the card to the deck`\n- `add the card to the deck before the ace` (at the start if the ace isn't in it;  `after`:  at the end)",
      rules: [
        { name: "list_add", syntax: "add {thing:expression} to (the {method:list_end} of)? {list:expression}" },
        { name: "list_prepend", syntax: "prepend {thing:expression} to {list:expression}" },
        { name: "list_append", syntax: "append {thing:expression} to {list:expression}" },
        { name: "list_add_relative", syntax: "add {thing:expression} to {list:expression} {operator:before_or_after} {item:expression}" }
      ]
    },
    {
      path: "type:List/method:draw (a list)",
      description: "Draw each item, one after the other -- unless you write your own `to draw (a deck)`,\ne.g. to wrap them in a `<div>`.\n- `draw each card in the deck` draws just the items, even when the list has its own `to draw`.\n- Its items MUST be things which can draw themselves.",
      rules: [
        { name: "draw_thing", syntax: "draw {expression}" },
        { name: "draw_items", syntax: "draw (each {variable}|(the|all)? {plural_identifier}) (of|in) {expression}" }
      ]
    },
    {
      path: "type:List/method:empty (a list)",
      description: "Remove everything from it, e.g. `empty the deck` or `clear the deck`.",
      rules: [
        { name: "list_empty", syntax: "(empty|clear) {list:expression}" }
      ]
    },
    {
      path: "type:List/method:for each (item) in (a list)",
      description: "Do something with each item in turn, e.g. `for each card in the deck`.\n- Its position too, counting from 1:  `for card and index in the deck`.",
      rules: [
        { name: "list_iteration", syntax: "for (each|every)? {item:singular_identifier} ((and|,) {position:singular_identifier})? (in|of) {list:expression} (:|,)? {statement_body}?" },
        { name: "list_iteration", syntax: "for (each|every)? {item:kind_name} (in|of) {list:expression} (:|,)? {statement_body}?" }
      ]
    },
    {
      path: "type:List/method:item (n) of (a list)",
      description: "Item at a position, e.g. `card 3 of the deck`, `the last card of the deck`.\n- Ordinals:  `first` to `tenth`, `penultimate`, `last` or `final`, `top` (last) and `bottom` (first), as a pile of cards is stacked.\n- Nothing if there's no item there.",
      rules: [
        { name: "position_expression", syntax: "{arg:singular_identifier} {position:expression} of {expression:operand}" },
        { name: "ordinal_position_expression", syntax: "the {ordinal} {arg:singular_identifier} (in|of) {expression:operand}" }
      ]
    },
    {
      path: "type:List/method:items (start) to (end) of (a list)",
      description: "Several items in a row, as a new list of the same type -- the list itself doesn't change.\n- `card 1 to 3 of the deck`\n- `first 2 cards of the deck`, `top two cards of the deck` (its last two)\n- `cards in the deck starting with the ace`",
      rules: [
        { name: "range_between_expression", syntax: "{arg:variable} {start:expression} to {end:expression} (of|in|from) {list:operand}" },
        { name: "range_count_expression", syntax: "the? {ordinal} {number} {arg:plural_identifier} (of|in|from) {list:operand}" },
        { name: "range_starting_with_expression", syntax: "{arg:plural_identifier} (in|of) {list:expression} starting with {thing:operand}" }
      ]
    },
    {
      path: "type:List/method:items in (a list) where",
      description: "Items which pass a test, as a new list -- the list itself doesn't change.\n- e.g. `cards in the deck where the suit of the card is clubs`\n- `it` or the item's own word -- `the card` -- is each item in turn.",
      rules: [
        { name: "list_filter", syntax: "the? {arg:plural_identifier} (in|of) {list:expression} (where:where|which|that|who) {inline_expression}?" },
        { name: "list_filter", syntax: "every {arg:singular_identifier} in {list:expression} (where:where|which|that|who) {inline_expression}?" }
      ]
    },
    {
      path: "type:List/method:merge (lists)",
      description: "One new list with the items of each list in a list of lists, in order, e.g. `merge the piles`.\n- Same type as the first, unless you say `as a list`.",
      rules: [
        { name: "merge_lists", syntax: "merge lists? {expression:operand} ((as|into) (a|an) new? {type:known_type})?" }
      ]
    },
    {
      path: "type:List/method:move (a thing) to (a list)",
      description: "Move it, if both lists agree, e.g. `move the card to the tableau`:\n- the list it belongs to must give it up -- see `a card belongs to one pile`\n- and the new list must take it -- see `can take`\n- `if move the card to the tableau ...`:  whether it moved.  Refused, nothing changes.\n- `add` and `remove` never ask:  for dealing, or gathering every card back.",
      rules: [
        { name: "list_move", syntax: "move {thing:expression} to {list:expression}" }
      ]
    },
    {
      path: "type:List/method:number of (items) in (a list)",
      description: "How many items it has, e.g. `number of cards in the deck`.",
      rules: [
        { name: "list_length", syntax: "the? number of {arg:plural_identifier} (in|of) {list:operand}" },
        { name: "list_length", syntax: "the? number of {arg:plural_identifier} (in|of) {list:operand} (where:where|which|that|who) {inline_expression}?" },
        { name: "list_count", syntax: "the? number of {list:operand}" }
      ]
    },
    {
      path: "type:List/method:position of (a thing) in (a list)",
      description: "Where `thing` first is in it, counting from 1, e.g. `position of the ace in the deck`.\n- Nothing if it isn't there.",
      rules: [
        { name: "list_position", syntax: "the? position of {thing:expression} in {list:operand}" },
        { name: "list_position", syntax: "the? position of {thing:expression}" }
      ]
    },
    {
      path: "type:List/method:remove (a thing) from (a list)",
      description: "Take items out -- later items move up to fill the gap:\n- `remove the card from the deck`\n- `remove card 4 of the deck`, `remove the last card of the deck`\n- `remove cards 2 to 4 of the deck`, `remove first to third cards of the deck`\n- `remove cards from the deck where the suit of the card is clubs`",
      rules: [
        { name: "list_remove", syntax: "remove {thing:expression} from {list:expression}" },
        { name: "list_remove_position", syntax: "remove {arg:singular_identifier} {number:expression} of {list:expression}" },
        { name: "list_remove_ordinal", syntax: "remove the? {position:ordinal} {arg:singular_identifier} of {list:expression}" },
        { name: "list_remove_range", syntax: "remove {arg:plural_identifier} {start:expression} to {end:expression} of {list:expression}" },
        { name: "list_remove_range_ordinal", syntax: "remove {start:ordinal} to {end:ordinal} {arg:plural_identifier} of {list:expression}" },
        { name: "list_remove_where", syntax: "remove {arg:plural_identifier} (in|of|from) {list:expression} (where:where|which|that|who) {inline_expression}?" }
      ]
    },
    {
      path: "type:List/method:reverse (a list)",
      description: "Turn it back to front, in place, e.g. `reverse the cards of the deck`.",
      rules: [
        { name: "list_reverse", syntax: "reverse (the? {arg:plural_identifier} (in|of))? {list:expression}" }
      ]
    },
    {
      path: "type:List/method:shuffle (a list)",
      description: "Put it in random order, in place, e.g. `shuffle the deck` or `randomize the deck`.",
      rules: [
        { name: "list_shuffle", syntax: "(randomize|shuffle) (the? {arg:plural_identifier} (in|of))? {list:expression}" }
      ]
    },
    {
      path: "type:App",
      super: "type:View",
      description: "A view which is a whole program -- `a game is an app` makes a game.\n- Everything a view has, plus `start`.\n- Its element is named for its project:  `<solitaire-app>` in a solitaire app.\n- Write its `to draw (a game)` to lay out the page, then `start the game` to show it.\n\n```spell\na game is an app\nto draw (a game)\n  return <div>Hello</div>\n\nset the game to a new game\nstart the game\n```",
      rules: [
        { name: "create_type", syntax: "(a|an) {type:type_words} (aka {aka:singular_type})? is (a|an) ([ability:{draggable_or_droppable} ,?] ,?)? {superType:type} (with {defaults:object_literal_properties})? (, up to {size:number} {unit:size_unit})? (, aka {aka:quoted_type})? {with_nested_statements}?" },
        { name: "create_type", syntax: "(a|an) {type:quoted_type} is (a|an) ([ability:{draggable_or_droppable} ,?] ,?)? {superType:type} (with {defaults:object_literal_properties})? (, up to {size:number} {unit:size_unit})? (, aka {aka:quoted_type})? {with_nested_statements}?" }
      ]
    },
    {
      path: "type:App/method:start (an app)",
      description: "Show it on the page, drawn by its `to draw`, e.g. `start the game`.\n- Start it ONCE:  it redraws itself when things change.\n- In the editor, VS Code or `<spell-viewer>`, it shows in the app's own area;  anywhere else in\n  `#spell-app-root`, which is added to the end of the page if there isn't one.",
      rules: [
        { name: "start_app", syntax: "start {app:expression}" }
      ]
    },
    {
      path: "type:App/property:icon",
      detail: "text",
      description: "The icon its browser tab shows while it runs:  an icon's name, `rocket`, or a picture, `static/icon.png`.\n- An icon's name is drawn in its `icon color`;  a picture keeps its own colours.\n- When it stops, the tab shows its own icon again.\n- Say it in its body:  `its icon is \"rocket\"`."
    },
    {
      path: "type:App/property:icon_color",
      name: "icon color",
      detail: "text",
      description: "The colour its tab's icon is drawn in, when its `icon` is an icon's name:  `green`, `red` ...\n- Say it in its body:  `its icon color is \"green\"`."
    },
    {
      path: "type:App/property:page_title",
      name: "page title",
      detail: "text",
      description: "The title its browser tab shows, and a search result or a shared link:  `A New Hope`.\n- On a site it's every page's, unless the page says its own.\n- The tab says it, then the site's:  `A New Hope · Galaxy Guide`;  none, the page's name in the navigation, `Film · Galaxy Guide`.\n- The site's `its page titles show breadcrumbs` puts the pages above it between:  `A New Hope · Films · Galaxy Guide`.\n- Say it in its body:  `its page title is \"Galaxy Guide\"`."
    },
    {
      path: "type:App/property:page_summary",
      name: "page summary",
      detail: "text",
      description: "A line or two a search result or a shared link shows under its title:  `Every film, every planet`.\n- On a site it's every page's, unless the page says its own.\n- Say it in its body:  `its page summary is \"Every film, every planet\"`."
    },
    {
      path: "type:App/property:page_picture",
      name: "page picture",
      detail: "text",
      description: "The picture a shared link shows:  a file of its project, `snapshots/galaxy.jpg`, or an address of its own.\n- On a site it's every page's, unless the page says its own.\n- None:  a site written out (`spell site write`) takes a picture of the page itself.\n- Say it in its body:  `its page picture is \"snapshots/galaxy.jpg\"`."
    },
    {
      path: "type:View",
      super: "type:Thing",
      description: "A thing drawn as its own custom element -- `a card is a view` makes a card that is one.\n- Everything a thing has.\n- Its tag starts with the project's or library's name, made singular:  `<solitaire-card>` in a solitaire app.\n- ONE drawing, its `to draw it`:  a card face down checks its own direction there.\n\n```spell\na card is a view where:\n  - its rank is a number\n  - to \"draw it\": <div>{its rank}</div>\n```",
      rules: [
        { name: "create_type", syntax: "(a|an) {type:type_words} (aka {aka:singular_type})? is (a|an) ([ability:{draggable_or_droppable} ,?] ,?)? {superType:type} (with {defaults:object_literal_properties})? (, up to {size:number} {unit:size_unit})? (, aka {aka:quoted_type})? {with_nested_statements}?" },
        { name: "create_type", syntax: "(a|an) {type:quoted_type} is (a|an) ([ability:{draggable_or_droppable} ,?] ,?)? {superType:type} (with {defaults:object_literal_properties})? (, up to {size:number} {unit:size_unit})? (, aka {aka:quoted_type})? {with_nested_statements}?" },
        { name: "draw_it", syntax: "to {alias:text} :? ({inline_expression}|{nested_expression})?" },
        { name: "draw_it", syntax: "to {phrase:draw_method} :? {statement_body}?" },
        { name: "draw_it", syntax: "to draw its {slot:member_words} :? {statement_body}?" }
      ]
    },
    {
      path: "type:View/property:thumbnail",
      detail: "text",
      description: "A picture of it, a file of its project:  `snapshots/terms.jpg`.\n- Drawn while it has no drawing of its own:  writing one replaces it.\n- A drawing can place it too:  `draw its thumbnail`.\n- A site's card shows it, unless the site's line names its own.\n- Say it in its body:  `its thumbnail is \"snapshots/terms.jpg\"`."
    },
    {
      path: "type:Page",
      super: "type:View",
      description: "A view people reach by its own address -- `a home is a page` makes one.\n- Everything a view has.\n- Its address, and moving between pages, aren't built yet:  for now it draws as any view does.\n\n```spell\na home is a page where:\n  - to \"draw it\": <h1>Welcome</h1>\n```",
      rules: [
        { name: "create_type", syntax: "(a|an) {type:type_words} (aka {aka:singular_type})? is (a|an) ([ability:{draggable_or_droppable} ,?] ,?)? {superType:type} (with {defaults:object_literal_properties})? (, up to {size:number} {unit:size_unit})? (, aka {aka:quoted_type})? {with_nested_statements}?" },
        { name: "create_type", syntax: "(a|an) {type:quoted_type} is (a|an) ([ability:{draggable_or_droppable} ,?] ,?)? {superType:type} (with {defaults:object_literal_properties})? (, up to {size:number} {unit:size_unit})? (, aka {aka:quoted_type})? {with_nested_statements}?" },
        { name: "draw_it", syntax: "to {alias:text} :? ({inline_expression}|{nested_expression})?" },
        { name: "draw_it", syntax: "to {phrase:draw_method} :? {statement_body}?" },
        { name: "draw_it", syntax: "to draw its {slot:member_words} :? {statement_body}?" }
      ]
    },
    {
      path: "type:Page/property:lock",
      detail: "text",
      description: "Whether what's changed on the page is saved:  `unlocked` (the default) or `locked`.\n- On a locked page every edit is a try-out:  the editor saves it for nobody, its own author included.\n- Say it on its line, `\"guide\" is a locked page`, or in its body, `it is locked` or `its lock is locked`."
    },
    {
      path: "type:Page/property:page_title",
      name: "page title",
      detail: "text",
      description: "The title its browser tab shows, and a search result or a shared link:  `A New Hope`.\n- On a page it's its own, over its site's;  it may read the page's things, `its film's title`.\n- The tab says it, then the site's:  `A New Hope · Galaxy Guide`;  none, the page's name in the navigation, `Film · Galaxy Guide`.\n- The site's `its page titles show breadcrumbs` puts the pages above it between:  `A New Hope · Films · Galaxy Guide`.\n- Say it in its body:  `its page title is \"Galaxy Guide\"`."
    },
    {
      path: "type:Page/property:page_summary",
      name: "page summary",
      detail: "text",
      description: "A line or two a search result or a shared link shows under its title:  `Every film, every planet`.\n- On a page it's its own, over its site's;  it may read the page's things, `its film's title`.\n- Say it in its body:  `its page summary is \"Every film, every planet\"`."
    },
    {
      path: "type:Page/property:page_picture",
      name: "page picture",
      detail: "text",
      description: "The picture a shared link shows:  a file of its project, `snapshots/galaxy.jpg`, or an address of its own.\n- On a page it's its own, over its site's;  it may read the page's things, `its film's title`.\n- None:  a site written out (`spell site write`) takes a picture of the page itself.\n- Say it in its body:  `its page picture is \"snapshots/galaxy.jpg\"`."
    },
    {
      path: "type:Chart",
      super: "type:View",
      description: "Rows of data drawn as bars, lines, dots or areas, by Spell UI's `<ui-chart>` (epic `ui-chart` P2).\n- One line draws one:  `draw a bar chart of the sales with the total of amount for each month`;\n  `draw a chart of the sales` picks what to draw from the rows' columns.\n- Its kinds:  `bar chart`, `line chart`, `dot chart`, `area chart`;  a plain `chart` takes its kinds from its layers.\n- A kind of chart any rows can be fed into:  `a sales report is a bar chart`, then\n  `draw a sales report of its sales`.\n\n```spell\na sales report is a bar chart\n  its title is \"Sales\"\nthe shop is a page\n  to draw it\n    draw a sales report of its sales\n```",
      rules: [
        { name: "create_type", syntax: "(a|an) {type:type_words} (aka {aka:singular_type})? is (a|an) ([ability:{draggable_or_droppable} ,?] ,?)? {superType:type} (with {defaults:object_literal_properties})? (, up to {size:number} {unit:size_unit})? (, aka {aka:quoted_type})? {with_nested_statements}?" },
        { name: "create_type", syntax: "(a|an) {type:quoted_type} is (a|an) ([ability:{draggable_or_droppable} ,?] ,?)? {superType:type} (with {defaults:object_literal_properties})? (, up to {size:number} {unit:size_unit})? (, aka {aka:quoted_type})? {with_nested_statements}?" },
        { name: "draw_chart", syntax: "draw (a|an) (stacked:stacked)? (horizontal:horizontal)? {kind:chart_kind} of {rows:expression} (with ((dots:a dot) (for each|per) {each:identifier}|({running:chart_running} (of {field:identifier})?|{reduce:chart_reducer}? {field:identifier}) (for each|per) {group:identifier} (and (a|one) (colour|color) (for each|per) {series:identifier})?))? (,? titled {title:text})?" },
        { name: "draw_chart_type", syntax: "draw (a|an) {chartType:type} of {rows:expression}" }
      ]
    },
    {
      path: "type:Chart/property:data",
      detail: "list",
      description: "Its rows:  what `draw a sales report of its sales` hands it.\n- Read as it draws, so a changed list draws it again."
    },
    {
      path: "type:Chart/property:title",
      detail: "text",
      description: "Its heading, over the chart:  `its title is \"Monthly sales\"`."
    },
    {
      path: "type:Chart/property:subtitle",
      detail: "text",
      description: "A line under its heading:  `its subtitle is \"This year\"`."
    },
    {
      path: "type:Chart/property:note",
      detail: "text",
      description: "A note under the chart:  `its note is \"Before tax\"`."
    },
    {
      path: "type:Chart/property:source",
      detail: "text",
      description: "Where its numbers come from, under the chart:  `its source is \"Finance\"`."
    },
    {
      path: "type:BarChart",
      super: "type:Chart"
    },
    {
      path: "type:LineChart",
      super: "type:Chart"
    },
    {
      path: "type:DotChart",
      super: "type:Chart"
    },
    {
      path: "type:AreaChart",
      super: "type:Chart"
    },
    {
      path: "type:TwoSidedView", line: [4, 53],
      super: "type:View",
      uri: "templates/TwoSidedView.spell"
    },
    {
      path: "type:TwoSidedView/property:direction", line: [6, 7],
      uri: "templates/TwoSidedView.spell"
    },
    {
      path: "type:TwoSidedView/enumeration:Directions", line: [6, 7],
      uri: "templates/TwoSidedView.spell"
    },
    {
      path: "type:ViewableList",
      super: "type:List"
    },
    {
      path: "type:ViewableList/property:selection",
      detail: "list",
      description: "Its items people have selected on the page, in its order -- `the selection of the tasks`.\n- Only items whose type says so:  `a task can be selected`.\n- A click selects one;  shift selects up to it, command (ctrl) adds or takes one away.\n- e.g. a property editor of every selected task:  `<ui-property-editor value={the selection of the tasks}>`.\n- The page's alone:  it's never saved."
    },
    {
      path: "type:Text",
      description: "Words, letters -- anything in quotes, e.g. `\"hello\"`.\n- Counts from 1, as a list does:  `the first character of the name` is its first letter, as is `the first letter of the name`.\n- One letter of it is a `letter` (or `char`):  `character` is free for a program's own type.\n- `+` joins two:  `\"total: \" + x`.\n\n```spell\nset the name to \"Ada\"\nprint the length of the name\nprint the last character of the name\n```"
    },
    {
      path: "type:Text/property:length",
      detail: "number",
      description: "How many characters it has, e.g. `the length of the name`.\n- ~== `the number of characters in the name`."
    },
    {
      path: "type:Text/property:characters",
      detail: "list of letters",
      description: "Its characters, one by one, as a new list, e.g. `the characters of the name`."
    },
    {
      path: "type:Text/property:letters",
      detail: "list of letters",
      description: "Its letters, one by one, as a new list, e.g. `the letters of the name` -- its `characters`."
    },
    {
      path: "type:Text/method:character (n) of (a text)",
      description: "The character at a position, counting from 1, e.g. `character 2 of the name`.\n- Ordinals too:  `the first character of the name`, `the last character of the name`.\n- Nothing if there's no character there.",
      rules: [
        { name: "position_expression", syntax: "{arg:singular_identifier} {position:expression} of {expression:operand}" },
        { name: "ordinal_position_expression", syntax: "the {ordinal} {arg:singular_identifier} (in|of) {expression:operand}" }
      ]
    },
    {
      path: "type:Text/method:number of characters in (a text)",
      description: "How many characters it has, e.g. `the number of characters in the name` -- its `length`.",
      rules: [
        { name: "list_length", syntax: "the? number of {arg:plural_identifier} (in|of) {list:operand}" },
        { name: "list_length", syntax: "the? number of {arg:plural_identifier} (in|of) {list:operand} (where:where|which|that|who) {inline_expression}?" }
      ]
    },
    {
      path: "type:Text/method:a random character of (a text)",
      description: "A character picked at random, e.g. `a random character of the name`.",
      rules: [
        { name: "random_item_expression", syntax: "a random {arg:singular_identifier} (of|from|in) {list:operand}" }
      ]
    },
    {
      path: "type:Text/method:(a text) as upper case",
      description: "The same text in CAPITALS, e.g. `the name as upper case` -- or `as uppercase`.\n- `as lower case` for small letters.\n- `as title case` for a capital at the start of each word:  `\"ace of spades\"` is `\"Ace Of Spades\"`.",
      rules: [
        { name: "as_uppercase", syntax: "as (upper case|uppercase)" },
        { name: "as_lowercase", syntax: "as (lower case|lowercase)" },
        { name: "as_title_case", syntax: "as (title case|titlecase)" }
      ]
    },
    {
      path: "type:Text/method:(a text) before (a text)",
      description: "The part before a mark in it, e.g. `its owner before \"@\"` is `ada` for `ada@example.com`.\n- `after` for the part after it:  `its owner after \"@\"` is `example.com`.\n- Which time the mark comes, with an ordinal:  `the path after the last \"/\"`, `the path before the second \"/\"`.\n  The first, unless it says.\n- The whole text when the mark isn't there, or is there fewer times than the ordinal asks.\n- Capitals don't count when finding the mark, unless it says `exactly`:  `before exactly \"X\"`.\n- Cuts before `+` joins:  `its owner before \"@\" + \" until 6:15\"`.",
      rules: [
        { name: "text_before_or_after", syntax: "{operator:before_or_after} (exactly:exactly)? ({expression:operand}|the {ordinal} {expression:operand})" }
      ]
    },
    {
      path: "type:Date",
      description: "A day and a time of day, e.g. a property declared `as date`:  `a todo has a due date as date`.\n- Its parts are numbers, with no leading zero:  `the year of the due date of the todo`, `the minute of now`;\n  `the minute of now as two digits` is `05`.\n- Its names are in the program's language:  `the month of now` is `November`, `the weekday of now` `Tuesday`.\n- Said as HyperTalk says it:  `the short date of it`, `long date`, `abbreviated date`, `short time`, `long time`, `timestamp`;  or `its due date as a short date`.\n  - The person's region says the order:  `11/17` in the US, `17/11` in Spain;  a short date has its year when it isn't this year.\n  - Times show on the person's clock, 12- or 24-hour;  `the hour of` is always 0 to 23.\n- Joined to text with `+`, it says itself as a drawing does:  `\"due \" + its due date` is `due November 7, 2026`.\n- `now + 2 days`, `its due - 1 hour`;  `its due - now` is a duration.\n- `its due as a duration`:  `in 2 days`, `3 hours ago`, `tomorrow`;  `as a short duration`, `as a long duration`."
    },
    {
      path: "type:Date/property:year",
      detail: "number",
      description: "Its year, e.g. `2026`."
    },
    {
      path: "type:Date/property:years",
      detail: "number",
      description: "The same as its `year`."
    },
    {
      path: "type:Date/property:short_year",
      name: "short year",
      detail: "number",
      description: "Its year's last two digits, a number:  `26` for 2026, `5` for 2005."
    },
    {
      path: "type:Date/property:month",
      detail: "text",
      description: "Its month's name, in the program's language:  `November`."
    },
    {
      path: "type:Date/property:short_month",
      name: "short month",
      detail: "text",
      description: "Its month's name cut short:  `Nov`."
    },
    {
      path: "type:Date/property:month_number",
      name: "month number",
      detail: "number",
      description: "Its month as a number, January is 1:  `11`."
    },
    {
      path: "type:Date/property:day",
      detail: "number",
      description: "Its day of the month, from 1 to 31."
    },
    {
      path: "type:Date/property:days",
      detail: "number",
      description: "The same as its `day`."
    },
    {
      path: "type:Date/property:hour",
      detail: "number",
      description: "Its hour of the day, from 0 to 23, whatever clock the person reads:  an hour of a forecast, `the hour of its time` (epic `data` P33)."
    },
    {
      path: "type:Date/property:hours",
      detail: "number",
      description: "The same as its `hour`."
    },
    {
      path: "type:Date/property:minute",
      detail: "number",
      description: "Its minute, from 0 to 59:  `the minute of now`."
    },
    {
      path: "type:Date/property:minutes",
      detail: "number",
      description: "The same as its `minute`."
    },
    {
      path: "type:Date/property:second",
      detail: "number",
      description: "Its second, from 0 to 59:  `the second of now` -- on a date it's the date's part, never the 2nd item."
    },
    {
      path: "type:Date/property:seconds",
      detail: "number",
      description: "The same as its `second`."
    },
    {
      path: "type:Date/property:week",
      detail: "number",
      description: "Its week of the year, ISO's way, the same for everyone:  1 to 53."
    },
    {
      path: "type:Date/property:weekday",
      detail: "text",
      description: "Its day of the week's name, in the program's language:  `Tuesday`.  `as a number` gives its weekday number."
    },
    {
      path: "type:Date/property:day_of_the_week",
      name: "day of the week",
      detail: "text",
      description: "The same as its `weekday`."
    },
    {
      path: "type:Date/property:short_weekday",
      name: "short weekday",
      detail: "text",
      description: "Its day of the week's name cut short:  `Tue`."
    },
    {
      path: "type:Date/property:short_day_of_the_week",
      name: "short day of the week",
      detail: "text",
      description: "The same as its `short weekday`."
    },
    {
      path: "type:Date/property:weekday_number",
      name: "weekday number",
      detail: "number",
      description: "Its day of the week as a number, 1 to 7, counted from the person's first day of the week:  Tuesday is 3 in the US, 2 in Spain."
    },
    {
      path: "type:Date/property:day_of_the_week_number",
      name: "day of the week number",
      detail: "number",
      description: "The same as its `weekday number`."
    },
    {
      path: "type:Date/property:am_or_pm",
      name: "AM or PM",
      detail: "text",
      description: "Whether it's before noon or after, as the clock says it:  `AM` or `PM`.  `if now is PM` asks it."
    },
    {
      path: "type:Date/property:ampm",
      name: "AMPM",
      detail: "text",
      description: "The same as its `AM or PM`."
    },
    {
      path: "type:Date/property:meridiem",
      detail: "text",
      description: "The same as its `AM or PM`."
    },
    {
      path: "type:Date/property:meridian",
      detail: "text",
      description: "The same as its `AM or PM`."
    },
    {
      path: "type:Date/property:short_date",
      name: "short date",
      detail: "text",
      description: "Its day, short, the person's way:  `11/17/25`, Spain's `17/11/25`;  `11/17` this year -- `the short date of its time`, as HyperTalk's `the short date`."
    },
    {
      path: "type:Date/property:long_date",
      name: "long date",
      detail: "text",
      description: "Its day in full, e.g. `Saturday, November 7, 2026`."
    },
    {
      path: "type:Date/property:abbreviated_date",
      name: "abbreviated date",
      detail: "text",
      description: "Its day, its names cut short, e.g. `Sat, Nov 7, 2026`."
    },
    {
      path: "type:Date/property:short_time",
      name: "short time",
      detail: "text",
      description: "Its time of day on the person's clock, e.g. `9:14 AM`, or `21:14` on a 24-hour clock."
    },
    {
      path: "type:Date/property:long_time",
      name: "long time",
      detail: "text",
      description: "Its time of day to the second, e.g. `9:14:42 AM`."
    },
    {
      path: "type:Date/property:timestamp",
      detail: "text",
      description: "It as an ISO 8601 timestamp, in UTC, e.g. `2026-11-07T17:14:42.000Z`:  what a program sends or saves."
    },
    {
      path: "type:collection",
      detail: "what a place offers",
      description: "One collection a place offers at an address, `recipes live at \"/dishes\"`:  `every collection in family cookbook`'s items.\n- A page lists a place's collections, with none typed by hand, and reads the one it picks with\n  `the first 50 things in its collection`.\n- Read only:  the place's lines say it all.\n\n```spell\n<for collection in every collection in family cookbook>\n  <text>{its name}:  {the number of items in its properties} properties</text>\n</for>\n```",
      rules: [
        { name: "every_collection_in", syntax: "every collection in {place:member_words}" },
        { name: "every_collection_in", syntax: "every collection in {place:member_words} (where:where|which|that) {inline_expression}?" }
      ]
    },
    {
      path: "type:collection/property:name",
      detail: "text",
      description: "Its name, as its `live at` line names it:  `recipes`."
    },
    {
      path: "type:collection/property:type",
      detail: "text",
      description: "The name of the type its things are:  `recipe`."
    },
    {
      path: "type:collection/property:properties",
      detail: "list of properties",
      description: "Its type's declared properties, in the order declared:  each a `property`."
    },
    {
      path: "type:collection/property:named_sorts",
      name: "named sorts",
      detail: "list of texts",
      description: "The sorts it has names of its own for, from `... can be sorted by:`:  `created at`, `completion`."
    },
    {
      path: "type:property",
      detail: "what a collection's type keeps",
      description: "One property of a collection's type:  `the properties of the collection`'s items.\n- Says what it holds, and what the place does with it itself:  a page's table can say which column\n  the place filters, searches or sorts, and which are done on the page.\n- `row's (prop) property` reads a thing's value of it.\n\n```spell\n<for prop in collection's properties>\n  <text>{its name} is {its kind}</text>\n</for>\n```"
    },
    {
      path: "type:property/property:name",
      detail: "text",
      description: "Its words:  `start time`."
    },
    {
      path: "type:property/property:kind",
      detail: "text",
      description: "What it holds:  `text`, `number`, `date`, `yes or no`, `choice` or `link`."
    },
    {
      path: "type:property/property:choices",
      detail: "list",
      description: "A choice's values:  `candidate`, `verified`, `retired`;  empty for any other kind."
    },
    {
      path: "type:property/property:link",
      detail: "collection",
      description: "A link's:  the collection it links to;  nothing for any other kind."
    },
    {
      path: "type:property/property:filterable",
      detail: "choice",
      description: "Yes when its place filters by it itself:  `it filters by cuisine`."
    },
    {
      path: "type:property/property:searchable",
      detail: "choice",
      description: "Yes when its place searches it itself:  `it searches titles with \"q\"`."
    },
    {
      path: "type:property/property:sortable",
      detail: "choice",
      description: "Yes when its place sorts by it itself:  `it sorts by title`, or a sort it names that's in its order."
    },
    {
      path: "type:Place",
      super: "type:Thing"
    },
    {
      path: "type:Site", line: [6, 13],
      super: "type:App",
      uri: "templates/Site.spell"
    },
    {
      path: "type:Site/property:current_address", line: [7, 8],
      name: "current address",
      detail: "text",
      uri: "templates/Site.spell"
    },
    {
      path: "type:Site/property:loading", line: [11, 13],
      detail: "text",
      uri: "templates/Site.spell"
    },
    {
      path: "type:Site/property:theme", line: [9, 10],
      detail: "text",
      uri: "templates/Site.spell"
    },
    {
      path: "type:PageLayout", line: [9, 13],
      super: "type:View",
      uri: "templates/PageLayout.spell"
    }
  ]
}
