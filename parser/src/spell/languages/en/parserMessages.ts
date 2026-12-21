/**
 * What the parser says to the person WRITING a program, in English (epic `spanish` P17):
 * its warnings, its parse errors, why a rule refused a line, and the long forms editors show as "Reads as".
 * - Every other language's table has the same keys (`languages/<lang>/parserMessages.ts`);
 *   a key it lacks reads English, and `spell translate check` reports it.
 * - Read one in the scope's language:  `SP.Language.of(scope).parserMessage("dont-understand", { text })`.
 * - Each `{name}` is a param the code fills:  a sentence that names something takes it as a param,
 *   never glued from pieces, so each language words it its own way.
 *   - English uses some params, another language others:  `{type}` is `card`, `{aType}` is `a card`.
 *   - A placeholder with no param stays as written:  `{the score of the game}` is an example, not a param.
 * - Examples in them are spell, in the language's own words:  `set {name} to a new list of {items}`.
 * - The twin of the core's `CORE_MESSAGES`, what a program says to the person RUNNING it:
 *   those are copied into a project's words file, these never leave the parser.
 */

/** English's parser messages, by key:  every key there is. */
export const PARSER_MESSAGES = {
  ////////////////
  // ## Warnings:  `SP.SpellWarnings`
  ////////////////

  /** An article that doesn't agree with its noun, `a apple`:  `{phrase}` is the right one, `an apple`. */
  "did-you-mean": 'Did you mean "{phrase}"?',
  "read-whole-everything": "everything this program saves",
  "read-whole-field-named-by-a-value":
    "Spell can't tell which field this names, so {what} is read whole:  name the field in words if you can",
  "read-whole-element-reads-it": "Spell can't see what this element reads of it, so {what} is read whole",
  "read-whole-library-reads-it": "Spell can't see what this library reads, so {what} is read whole",
  /** A method's parameter with no type, `(digit)`:  `{type}` is a guess, e.g. `text`, `a card`. */
  "untyped-parameter": 'Say what "{name}" is, e.g. "({name} as {type})"',
  /** A property declared with no type:  `{line}` is the line as written, `a calculator has an input`. */
  "untyped-property": 'Say what "{name}" is, e.g. "{line} as {type}"',
  /** A property declared as a list of nothing said:  `{line}` is the line up to its `as`. */
  "untyped-list-property": 'Say what "{name}" holds, e.g. "{line} as a new list of {items}"',
  /** `- to it:`, nothing but its thing. */
  "action-without-a-name": '"{text}" doesn\'t name an action:  say what it does, as in "to shuffle it"',
  "cancel-outside-an-action": '"{text}" calls off an action:  it goes in one\'s steps, under "to ..." or "after ..."',
  "hook-names-no-action":
    '"{text}" runs with an action, but no action above it reads that way:  as in "before completing a job", for "to complete a job"',
  "error-name-unknown": '"{name}" isn\'t a kind of error:  say one of {names}',
  "failure-word-outside":
    '"{text}" goes in the steps for a failure, under "if completing a job fails" or "when any server call fails"',
  // `call native copyText with text` and its `use` line (`SP.NativeCode`)
  "place-named-native":
    '"native" can\'t name a place:  "call native ..." calls the project\'s code.  Pick another name',
  "native-outside-to":
    '"{text}" calls a function from the project\'s code:  it goes in an action\'s steps, under "to ..."',
  "native-no-code-files": '"{name}" isn\'t in any code file:  list one in the project file first, e.g. "/clipboard.ts"',
  "native-not-found":
    "\"{name}\" isn't a function in the project's code files ({files}):  check its name, or export it there",
  "native-not-in-file": '"{file}" has no function "{name}":  check its name, or export it there',
  "native-file-not-listed": "\"{file}\" isn't one of the project's code files:  list it in the project file first",
  "call-outside-wrapper":
    '"{text}" goes in an action that wraps a server\'s own:  "to complete a job", its steps around "call the server"',
  "the-server-outside-api":
    '"the server" means the place only in its own API file:  here, call it by its name, "call {place}"',
  "wrapper-never-calls":
    '"{text}" wraps the server\'s own action, but never calls the server:  say "call the server" where the call goes',
  "after-names-no-action":
    '"{text}" runs after an action, but no action above it reads that way:  as in "after putting a card on a pile", for "to put a card on a pile"',
  /**
   * A link loaded by a property its type doesn't declare (epic `data-explorer` P7):
   * `its "job" is a job, loaded by job id`, with no `its "job id" is text`.
   */
  "loaded-by-no-property":
    '{AType} has no "{name}" to load its {property} by:  declare it on a line of its own, as in \'its "{name}" is text\'',
  /** A link loaded by an id, to a type kept in no place:  there's nowhere to ask for it. */
  "loaded-by-not-saved":
    "{AType} isn't kept in a place, so its {property} can't be loaded by an id:  say where it lives, as in \"it lives in ...\"",
  /** Two types whose new things make each other, for good. */
  "made-from-each-other":
    '{circle}:  each makes the next as it\'s made, so none can ever be made.  Hold one with no "new", and make it in an action',
  /**
   * A line that runs as the program starts, reading a one-of-a-kind made further on (epic `data` I44).
   * - `{name}`:  its name, `pokedex`
   */
  "not-made-yet":
    "{name} isn't made yet when this line runs:  it's made further on.  Say it inside an action, as in \"to start:\"",
  /** A loop or a draw on its own line in an element, which shows as text. */
  "statement-in-markup":
    '"{line}" shows as text:  it can\'t sit inside an element on a line of its own.  Write it in braces, as in "{for book in its books: draw book}"',
  /** `if it is empty`, `it` a thing that holds no items. */
  /** A dimension's unit line under a type that isn't one (epic `language` P23). */
  "not-a-dimension": '{AType} isn\'t a dimension:  a unit goes under a line like "length is a dimension:"',
  /** A unit no dimension has, in a measure. */
  "unknown-unit": '{Dimension} has no unit "{unit}"',
  /** A measure converted to another dimension's unit:  `its height in kg`. */
  "units-differ": "Can't give {aDimension} in {unit}:  {unit} is {aOther}",
  "never-empty": "{AType} isn't a list, so it's never empty:  say which, as in \"if its books is empty\"",
  /** `its "books" is a new list`, the `is` already said. */
  "untyped-list-property-is": 'Say what "{name}" holds, e.g. "{line} a list of {items}"',
  /** A new variable set to a list of nothing said, `set state to []`. */
  "untyped-list-variable": 'Say what "{name}" holds, e.g. "set {name} to a new list of {items}"',
  // A list one item to a line, its line ending in `:` (`SP.DashedList`):  `{example}` an item as a line writes it,
  // `{type}` and `{types}` its type's words, `number` and `numbers`
  /** `a list of numbers:` with no lines under it. */
  "dashed-list-nothing-under":
    'A list ends in ":" only when its items follow, indented under it, one to a line:  - {example}',
  /** A line under a list's `:` with no `- ` before it. */
  "dashed-list-needs-dash": 'Each item of the list starts with "- ", one to a line',
  /** Something indented under one of a list's items. */
  "dashed-list-nested": "One item to a line:  an item of a list has nothing indented under it",
  /** `- it must not be empty` under a list's `:`:  `{rule}` is what it must be, `not be empty`. */
  "dashed-list-rule-under-colon": 'A rule about the list goes on its line, before the ":", e.g. ", which must {rule}"',
  /** `- size = 25` in a list of numbers:  `{example}` is the first pair's value. */
  "dashed-list-pairs-in-values": "A {type} has no properties to set:  write each as a value, - {example}",
  /** `- "fifty"` in a list of numbers:  `{value}` as written, `{aKind}` what it is, `a text`. */
  "dashed-list-not-an-item": "Each line under a list of {types} is one {type}:  {value} is {aKind}",
  /** `its "sizes" is:` with plain values one to a line under it:  a list, so say what it holds. */
  "untyped-dashed-list-property": 'Say what "{name}" holds, e.g. "{line} a list of {items}:"',
  /** Dashed items under a line whose indented lines are its steps, `for each size in:`:  `{items}` what they are. */
  "dashed-list-under-steps":
    'What\'s indented under this line is its steps, not a list:  name the list first, e.g. its "..." is a list of {items}:, and use its name here',
  /**
   * `the card is ...` in a body answering yes or no (`it is droppable when`), above its last line:
   * it sets the card, it doesn't ask (epic `language` T137).
   */
  "sets-instead-of-asking":
    'This sets "{thing}", it doesn\'t ask:  to ask, end the line with "and";  to set it, write "set {thing} to {value}"',
  /** A property a `set` declares, from a value that doesn't say what it is. */
  "untyped-set-property": 'Say what "{name}" is:  declare it, e.g. "{aType} has a {name} as {type}"',
  /**
   * A drawing that changes a property, `set its count to its count + 1` in `to draw it` (epic `solid-2-final` P25):
   * what a drawing shows can't change as it's drawn.  The line still runs.
   */
  "drawing-writes":
    'A drawing shows things, it doesn\'t change them:  move "set {theProperty} ..." into an action, or into "when {property} changes"',
  /** A read of a member its type never declares, `the name of the pile`. */
  "undeclared-member": '{AType} never says it has {aName}:  declare it, e.g. "{aType} has {aName} as {type}"',
  /** A local, argument or loop variable with the name of a property of the action's thing. */
  "reads-after-wait":
    "After its first wait, this value can't follow what it reads off other things:  read them above the wait",
  "cant-go-without-waiting": "Only a call can go without waiting:  this has a value or a body to wait for",
  "cant-wait-for-toast-that-stays": "A toast that stays can't be waited for:  clicks would wait until it's closed",
  /** `pause for 2`, `check it every 2 cm`:  how long isn't a duration (epic `language` T140). */
  "not-a-duration": '"{said}" isn\'t a duration:  say how long, as in "300 msec" or "5 minutes"',
  "cant-wait-in-draw": "A drawing can't wait:  make it a property that waits, and draw that",
  /** An action's body with both `- enabled when` and `- disabled when` (epic `language` T132). */
  "enabled-and-disabled-when": 'An action says "enabled when" or "disabled when", not both:  keep one',
  /** A write to a thing saved in a read-only place:  won't compile.  `{place}` is its name, `{kind}` what kind it is. */
  "place-read-only":
    "The {place} is a {kind}, which is read only here:  this can't change it.  Keep what changes somewhere else, or read it from a place that takes writes",
  /**
   * An add or append to a property worked out from a place, `add it to its todos` (epic `data` I61):
   * the read's copy changes, and nothing's saved.
   * - `{theSavedThings}`:  the list that saves, `the saved todos`
   */
  "adds-to-a-read": "This adds only to what was read, and saves nothing:  to save it, add it to {theSavedThings}",
  /** A remove from a property worked out from a place:  `{theSavedThings}` as for `adds-to-a-read`. */
  "removes-from-a-read":
    "This removes only from what was read, and nothing leaves the place:  to remove it there, remove it from {theSavedThings}",
  /** The phrase for every saved thing of a type, as `the_saved_things` reads it:  `{things}` is the type's plural. */
  "the-saved-things": "the saved {things}",
  /** Every thing of a type, by its plural:  `the piles`. */
  "the-things": "the {things}",
  /** `the saved piles`, of a type saved in no place:  won't compile.  `{theThings}` is `the piles`. */
  "not-saved": 'No place saves {things}:  for every {thing} the program has, write "{theThings}"',
  /** `every favourite with the same address`, with nothing called `address` here:  won't compile. */
  "nothing-the-same":
    'Nothing here is called "{field}", for "the same {field}" to match:  set it first, e.g. "set {field} to ...", or say the value, e.g. "every {thing} with {field} "...""',
  /** A key written into a program:  won't compile. */
  "key-written":
    'A secret written here can be read by anyone with the program:  name it instead, e.g. "it is authenticated with the secret "COOKBOOK_KEY"", and keep it on a server side',
  /** A secret's name that looks like the key itself. */
  "key-not-a-name":
    '"{name}" looks like a key, not its name:  a key is never written here.  Name it in capitals, e.g. "it is authenticated with the secret "COOKBOOK_KEY""',
  /** A place named a key:  a browser program has no way to read one. */
  "key-needs-server-side":
    'A program in a browser can\'t read "{name}":  this place needs a small server side, which holds the key and answers for it',
  /** `its secret goes in its "..." header`, a name a header can't have:  won't compile. */
  "key-goes-bad-header":
    '"{name}" can\'t be a header\'s name:  it\'s one word of letters, digits and dashes, e.g. "X-Api-Key"',
  /** `its secret goes in the address as "..."`, a name a question can't have:  won't compile. */
  "key-goes-bad-question":
    '"{name}" can\'t be asked in an address:  it\'s one word of letters, digits, dashes and underscores, e.g. "api_key"',
  /** A line says where a key goes, and no line names one. */
  "key-goes-with-no-key":
    'This says where its key goes, and no line names one:  add "it is authenticated with the secret "COOKBOOK_KEY""',
  /**
   * A read of a place's field its Spell file marks gone, `-- APPARENTLY DELETED as of {date}` (epic `language` P68,
   * Q82):  `{field}` its words, `{aType}` its type with its article, `{place}` the place.
   */
  "place-field-gone":
    'This reads the "{field}" of {aType} from {place}, where your program gets its data.\nWhen {place} was looked at on {date}, it no longer had a "{field}" for {aType}.\nThis line may fail when you run it.  Check {place} for its new name, then use that instead of "{field}".',
  /** As `place-field-gone`, when the same look found one new field, `{newField}`, of the same type of value. */
  "place-field-renamed":
    'This reads the "{field}" of {aType} from {place}, where your program gets its data.\nWhen {place} was looked at on {date}, it no longer had a "{field}" for {aType}, but it had a new "{newField}".\nThat is probably the same thing under a new name.\nThis line may fail when you run it.  Try changing "{field}" to "{newField}".',
  /** A place that can't announce what changed:  `{kind}`. */
  "place-cant-announce":
    "This {kind} can't announce what's changed, so other people's changes won't show until this page reads again:  add \"check it every 30 seconds\" under it",
  /** `when a recipe changes`, on a type in no place:  won't compile.  `{what}` is the type, with its article. */
  "change-not-saved":
    '{what} isn\'t saved in a place, so this would never run.  Say where it\'s saved, e.g. "it is saved in the family cookbook";  or "when its title changes:", for one of its properties',
  /** `when someone else changes it` at a file's top:  won't compile. */
  "someone-else-needs-a-type":
    'Say what changes:  this goes under a saved type, e.g. "when someone else changes it:" under a recipe',
  /** `when someone else changes it`, on a kind of place only you use. */
  "someone-else-alone":
    "Nobody else can change what's kept here:  this would never run.  It takes a place other people share",
  /** `when someone else changes it`, on a place nothing tells about:  `{kind}`. */
  "someone-else-not-told":
    "This {kind} can't announce what's changed, so this would never run:  add \"check it every 30 seconds\" under it",
  /** `everyone here`, with no place that knows. */
  "people-here-only-you": "No place here knows who else is here, so this is only ever you:  that takes a room",
  /** `to publish a recipe is at "..."`, with no place to reach:  in no type's block that says where it's loaded from. */
  "operation-outside-place":
    "This action reaches a place only in its type's block, after the line saying where it's loaded from, so here it does nothing:  move it there, under \"it is loaded from ...\"",
  /** `to publish a recipe is at "..."`, under a kind of place that has no addresses of its own:  `{kind}`. */
  "operation-not-taken":
    "This {kind} takes no action at an address of its own, so this would fail when it runs:  that takes a web server",
  /** A `where` on a saved type that can't go to its place. */
  "where-looks-through":
    "This can't be sent to the place, which only finds exact values:  it reads every {type} and looks through them here, up to a limit",
  /**
   * A read whose `where` a web server's list can't be asked all of, and which doesn't say how it's done:  an error.
   * `{clauses}`, what the server can't take, as written;  `{types}`, the type's plural.
   * - Its ending, `, filtered here`, is `list_filtered_here`'s words:  a change to one is a change to the other.
   */
  "where-stays-here":
    'The server doesn\'t support this filter:  {clauses}.\nIt is possible to have the Spell server pre-fetch rows and filter them here, but this will be slow.\nOptions:\n- Change to another filter.\n- End the line with ", filtered here" to pre-fetch all rows and filter in the Spell server.\n- Say "the first 20 {types} where ..." to pre-fetch only the first 20 matching rows.',
  /**
   * A sort of a web server's list its server can't do that way, which doesn't say how it's done:  an error.
   * `{sort}`, the sort as written.
   * - Its ending, `, sorted here`, is `list_sorted_here`'s words:  a change to one is a change to the other.
   */
  "sort-stays-here":
    'The server doesn\'t support this sort:  {sort}.\nIt is possible to have the Spell server pre-fetch rows and sort them here, but this will be slow.\nOptions:\n- Change to another sort.\n- End the line with ", sorted here" to pre-fetch all rows and sort in the Spell server.',
  /** A sort key that waits:  won't compile. */
  "sort-key-waits":
    "A sort can't wait for its key:  it would sort in no order.  Sort by a field of its own, or work the key out first",
  /** `if that fails:` in an action with nothing above it. */
  "rider-needs-a-line-above": "This goes under the line it's about, as a read of a place",
  /** `return 0 otherwise` with no `return ... if ...` line above it (epic `language` I96). */
  "otherwise-needs-return-if":
    'This goes under a "return ... if ..." line, as its last:  e.g. "return 10 if it is a king", then "return 0 otherwise"',
  /** A rider outside a drawing:  won't compile. */
  "rider-only-in-a-drawing":
    "This shows something while a read has nothing to show, so it only goes in a drawing, under the read:  an action just waits",
  /** `in one go:` where a place can't make it so. */
  "in-one-go-not-atomic":
    "A place here can't apply changes all together:  they go one by one, so others may see some of them for a moment",
  /** `save` of something that's no draft:  `{text}`. */
  "no-save-step":
    '"{text}" isn\'t a draft:  a change is kept as it\'s made, with no save step.  For an Edit screen with a Cancel button:  "a draft of ..."',
  /** `pick a file for` something that's no file a person picks:  `{text}` (epic `editor` P41). */
  "pick-file-not-a-file":
    '"{text}" isn\'t a file a person picks:  say so where it\'s declared, "{text} is a json file you pick"',
  /** A word people bring from elsewhere:  `{word}`. */
  "no-such-data-word":
    'Spell can\'t "{word}" that:  say where the data lives once, "x is a web server at ...", and "it lives in x", then "every recipe where ..." reads it',
  /** `belongs to one` a saved owner with no list of them. */
  "belongs-to-saved-needs-list":
    'A {owner} keeps them, so it needs a list to keep them in:  add its "{items}" is a list of {items}',
  /** The cloud's line, at the line:  what it is, plainly (epic `atmosphere` P8). */
  "place-cloud-is":
    "{place} is kept in each person's own space on Spell's server, its folder \"{folder}\":  until they sign in, in their browser",
  /** A type's line saying the cloud, with no place line to name it. */
  "place-cloud-name-it":
    'Name the place first, then say it\'s saved there:  "family cookbook is saved in the cloud", then "it lives in family cookbook"',
  /** An atmosphere account's line:  everything saved there is anyone's to read (epic `data` T9). */
  "atmosphere-public":
    "Everything saved in this {kind} is public:  anyone can read it, and it's there for good.  Don't keep anything private here",
  /** An atmosphere account's line:  no referee (epic `data` Q13). */
  "atmosphere-your-own":
    "In this {kind} each person changes only their own records:  changing someone else's is refused, and \"everyone here\" means everyone with records here, not who's looking now",
  /** An atmosphere account's line:  a host hands out pages, and that's all. */
  "atmosphere-reads-here":
    'This {kind} only hands out its records a page at a time, so "where" and "sorted by" load them into the browser, up to 50,000;  and it keeps a decimal number as text, "12.50", which other apps read as text',
  /** An atmosphere account's address, or an account named under one, that isn't one. */
  "atmosphere-not-an-account": '"{address}" isn\'t an account:  it starts "did:plc:" or "did:web:"',
  /** A type's own line about its list (`it is loaded from`, `check it every ...`), in a type that lives in no place (epic `data` P67). */
  "type-line-with-no-place":
    'This says where a {type}\'s things are, but a {type} lives in no place:  add "it is loaded from ..." to its block',
  /** `it is loaded from "..."`, in a file with several places:  `{line}`, the line;  `{places}`, their names. */
  "loaded-from-which-place":
    'This file has more than one place, so say which one, e.g. "it is loaded from the {first} at ...".  Its places:  {places}',
  /** A second `it is loaded from` naming another place (Q149):  `{place}`, the one it lives in already. */
  "type-in-two-places": "A type lives in one place, and this one lives in the {place} already",
  /** `it is loaded from "..."`, in a file declaring no place above it. */
  "loaded-from-no-place":
    'No place is declared above this in its file, so say which one, e.g. "it is loaded from the family cookbook at ..."',
  /** `it is loaded from "/x/{netlist's id}/revisions"`, naming no type:  `{type}`. */
  "loaded-under-no-type": "There's no type called \"{type}\" for this address's braces to name",
  /** The same, naming a type with no list of these:  `{owner}`, that type;  `{line}`, the line to add to it. */
  "loaded-under-no-link":
    "A {owner} has no list of these, so nothing fills its id here:  add this line to its block:\n{line}",
  /** `many are loaded from "/users"`, with no braced `it is loaded from` beside it:  `{line}`, the line to write. */
  "many-loaded-from-alone":
    'Say "many are loaded from" only beside where ONE is loaded from, an address with its id in braces.  For just a list, write this line instead:\n{line}',
  /** A paging or asks line under a list under each thing (epic `data` P67, Q158):  `{line}`, that line. */
  "list-under-only-pace":
    "Only how often it's read again, and how long a read waits, go under this:  \"{line}\" is about the whole place, so write it in the place's block",
  /** An action for another type in a type's block (Q153):  `{thing}`, its type;  `{type}`, the block's. */
  "operation-in-another-type": "This is a {thing}'s action, not a {type}'s:  write it in the {thing}'s own block",
  /**
   * A typed list's line in its place's block (epic `data` P67, Q144):  an error, the whole new line to paste.
   * `{AType}`, the type;  `{header}`, its block's first line;  `{line}`, the line to write there.
   */
  "type-address-moved":
    "{AType}'s address goes in its own block now.\nUnder {header}, write this line, and delete this one:\n{line}\n",
  /** The same for a line about it that isn't its address:  its id, an action, a search. */
  "type-line-moved":
    "This line about {aType} goes in its own block now.\nUnder {header}, write this line, and delete this one:\n{line}\n",
  /** The same for a list under each thing, whose property line is there:  `{property}`, that line. */
  "type-list-moved":
    "{AType}'s {list} go in its own block now.\nUnder {header}, change {property} to this line, and delete this one:\n{line}\n",
  /**
   * Where a list's rows are, under its `live at` line (epic `data` I86):  a type's line now.  `{list}`, the list's
   * words;  `{type}`, its type's;  `{header}`, its block's first line;  `{line}`, the line to write there.
   */
  "rows-under-list":
    'This line names the part of the server\'s reply that holds the {list}.  It goes under the {type} itself now, not under "{list} live at".\nUnder {header}, right after "it is loaded from", add this line, then delete the line you\'re on:\n{line}\nOr type spell lint --fix in a terminal, and Spell moves it for you.',
  /** The same, where Spell can't move it:  the type's block isn't in this file, or the list has no type. */
  "rows-under-list-elsewhere":
    "This line names the part of the server's reply that holds the {list}.  It goes under the {type} itself now, not under \"{list} live at\":  add it to the {type}'s own block, then delete the line you're on.",
  /** `to create a recipe is at "..."` (epic `data` T56). */
  "operation-named-create":
    'A {thing}\'s action can\'t be called "create":  that\'s what runs as each {thing} is made.  Call it something else, e.g. "to add a {thing} is at ..."',
  /** `show them 0 at a time`. */
  "page-size-a-whole-number": "A page holds a whole number of things, 1 or more",
  /** An atmosphere space's address that isn't one. */
  "atmosphere-not-a-space": '"{address}" isn\'t a space:  it looks like "at://did:plc:.../space/family"',
  /** A personal atmosphere account's address that isn't the start of a collection's name. */
  "atmosphere-not-a-corner":
    '"{address}" isn\'t a corner of an account:  it reads like a domain written backwards, e.g. "com.example.cookbook"',
  /** A collection's name under an atmosphere account that isn't one. */
  "atmosphere-not-a-collection":
    '"{address}" isn\'t a collection there:  it reads like a domain written backwards, then a name of letters and digits, e.g. "com.example.recipe"',
  /** `a recipe version 2 renames title to name`, on an atmosphere account (epic `data` T10). */
  "version-step-no-rename-there":
    "An atmosphere account can't rename what's saved:  each person's old records keep their old names for good.  This line only changes how they read here;  other programs still see the old names, and your new ones the new.  To really start afresh, keep them under a new collection name",
  /** `personal` before an address, not a name:  a full address is one folder, not one per person (epic `atmosphere` P1). */
  "personal-folder-a-name":
    '"personal" makes one folder for each person, by a name:  write a name alone, e.g. personal "recipes", not "{address}"',
  /** A page's stories written any other way than `<story>` tags (epic `mockup` P17), e.g. the old `- [ ] words`. */
  "stories-not-tags": "A page's stories are tags:  <story \"S1\">words</story>, one for each;  this isn't one:  {text}",
  /** A site's page whose address doesn't start with `/`. */
  "site-address-not-a-path": 'A page\'s address starts with "/", from the site\'s root:  "/{address}", not "{address}"',
  /** A chart's column the rows' kind of thing doesn't have:  `amout` in `the total of amout`. */
  "chart-column-unknown":
    'The rows have no "{column}":  name one of their fields, as in "the total of amount for each month"',
  /** A sparkline of things that names no number of theirs:  `draw a sparkline of the sales`. */
  "sparkline-name-the-number":
    'A sparkline draws numbers, and these are things:  say which number, as in "draw a sparkline of the sales with the amount of each"',
  /** A table column shown as a sparkline that holds no list:  `its visits are shown as a sparkline`, one number. */
  "sparkline-column-needs-list":
    'A sparkline draws a list of numbers in each row, and "{column}" holds one value:  make it a list of numbers',
  /** A chart sentence that lies down anything but bars:  `draw a horizontal line chart of ...`. */
  "chart-horizontal-bars-only": 'Only a bar chart can lie down:  "draw a horizontal bar chart of ..."',
  /** A chart sentence that piles up anything but bars or areas. */
  "chart-stacked-bars-only": 'Only bars and areas pile up:  "draw a stacked bar chart of ..."',
  /** `stacked` with no colour for each something:  nothing to pile up. */
  "chart-stacked-needs-colour":
    'Stacked bars need something to pile up:  add "and a colour for each ...", e.g. "and a colour for each region"',
  /** A chart's setting where it doesn't go:  `it is on a log scale` under a layer;  `{where}` says where it does. */
  "chart-setting-not-here": "A chart's \"{words}\" doesn't go here:  it goes {where}",
  /** Where a layer's settings go, for `chart-setting-not-here`. */
  "chart-goes-under-layer": 'under a layer, such as "a line with the average of amount for each month"',
  /** Where an axis' settings go, for `chart-setting-not-here`. */
  "chart-goes-under-axis": 'under an axis, such as "its y axis"',
  /** Where the chart's own settings go, for `chart-setting-not-here`. */
  "chart-goes-under-chart": "right under the chart, on a line of its own",
  /** An `its ...` setting inside a list of a chart's settings:  `it is dashed and its y axis shows money`. */
  "chart-its-in-a-list":
    'An "its ..." setting goes on a line of its own:  its words run to the end of the line, so a list can\'t hold it',
  /** `not` or `no` before an item a carried verb reads:  `it is not dashed, smooth`. */
  "chart-negative-carried":
    '"{negated}" says "not" for itself only, so "{next}" is still on.  To make that clear, write "{next}" first, then "{negated}"',
  /** A site's link out whose address is one of the site's own, from its root. */
  "site-link-not-outside":
    'A link goes outside the site, to a whole address like "https://example.com";  "{address}" is the site\'s own:  list its page, - it has a help page at "{address}"',
  /** A parameter in a page's address that the page has no property for:  `/films/:film` on a page with no film. */
  "site-param-not-on-page":
    'The {page} has nothing called {param} for ":{param}" to fill:  say what it is on the page, e.g. - it has a {param}',
  /** A page's address keeps a part Spell UI's theme menu reads from every address (epic `data-explorer` P4). */
  /** A page's address keeps a part in its `?...` the page has nothing for (epic `data-explorer` P4). */
  "site-query-not-on-page":
    'The {page} has nothing called {param} to keep in its address\'s "?...":  say what it is on the page, e.g. - its "{param}" is text',
  "site-query-reserved":
    'An address can\'t keep "{param}" in its "?...":  Spell\'s theme menu reads "?{param}=" from every address.  Name it another way',
  /** Two pages of a site at one address. */
  /** A page's own view or thing, whose name is another page of the project (epic `notebook` P10). */
  "page-part-names-a-page": '"{name}" is the name of the {page}, a page of this project:  call it something else',
  "site-address-taken": 'The {page} is already at "{address}":  each page needs an address of its own',
  /** A place in a section that's no row and column:  `in row 0 column 2`. */
  "site-card-place-not-whole": "A card's row and column count from 1, in whole numbers:  {row} and {column} aren't",
  /** `go to the ...` naming a part no site of the program lists (epic `mockup` P3, T6):  `go to the flim page`. */
  "site-part-not-listed": 'The site has no "{part}":  its pages, dialogs and sidebars are {parts}',
  /** `go to the ... with x = 1` naming a setting its page's address doesn't have (epic `spell-main` P13). */
  "site-setting-not-in-address": 'The {page} has no setting called "{setting}":  its address keeps {settings}',
  /** `go to the ... with x = 1`, `x` a property of the page's that its address doesn't keep. */
  "site-setting-not-kept":
    "The {page} doesn't keep \"{setting}\" in its address, so going to it can't set it:  add it to the page's address on the site's line, e.g. {example}",
  /** `go to the ... for x with picked = y`:  the page's main thing given twice. */
  "site-setting-main-twice": '"{setting}" is given twice, after "for" and after "with":  give it once',
  /** `go to the ... with x = 1, x = 2`. */
  "site-setting-twice": '"{setting}" is set twice:  set it once',
  /** `show the settings dialog with tab = "team"`:  a dialog or sidebar has no address to keep settings in. */
  "site-settings-no-address": 'The {part} has no address to keep settings in:  only a page\'s go after "with ... ="',
  /** A layout picked on a line that's not a page's (epic `mockup` T39):  `solitaire is an app, no layout`. */
  "layout-not-on-a-page":
    "Only a page has a page layout:  say it on a page's line, e.g. systems is a page, in the bare layout",
  /** `, filling the window` on a line that's not a page's:  `solitaire is an app, filling the window`. */
  "fills-window-not-on-a-page":
    "Only a page fills the window:  say it on a page's line, e.g. home is a page, filling the window",
  /** A page's layout that the program doesn't declare:  `, in the bare layout` with no `bare layout is a page layout`. */
  "layout-not-declared": 'The program has no "{layout}":  declare it, e.g. {layout} is a page layout',
  /** `- it has a top bar`, retired by page layouts (epic `mockup` T39). */
  "site-top-bar-retired":
    "A site's top bar is its main layout's app menu now:  main layout is a page layout, then - to draw its app menu, with the top bar view's lines in an <app-menu>;  this line does nothing",
  /** `, no top bar` on a site's page, retired by page layouts (epic `mockup` T39). */
  "site-no-top-bar-retired":
    "A page leaves the site's layout on its own line now:  login is a page, no layout;  this does nothing",
  /** A projection of something that's no project data folder in a space (epic `atmosphere` P17). */
  "projection-not-a-folder":
    'A projection shows part of a space\'s data folder:  "{source}" isn\'t one.  Name a place written like this:  family cookbook is a data folder at "@family/recipes"',
  /** A projection with no `into` line, or one that names no space. */
  "projection-needs-a-space":
    'Say which space it\'s written into, by its address, in a line under it:  - into "@rs/picnic"',
  /** A projection with no `showing` line:  nothing would be shown. */
  "projection-needs-fields":
    "Say which fields it shows, in a line under it:  - showing each row's person and shift.  Only the fields named are shown",
  /** `check it every` below what a project data folder takes:  `{seconds}`, its least. */
  "checked-at-most-every":
    "A project data folder is asked at most every {seconds} seconds, as each ask looks at its folder:  this checks every {seconds} seconds",
  /** An Airtable's address that names no base. */
  "airtable-not-a-base":
    '"{address}" isn\'t an Airtable base:  its id starts "app", e.g. "appXXXXXXXXXXXXXX", and it\'s in the base\'s address on Airtable',
  /** An Airtable's line:  no version check (epic `data` T11). */
  "airtable-last-save-wins":
    "Airtable can't tell that someone else got there first:  when two people change one field, the last save wins it, with no notice, and that includes edits made in Airtable itself.  Different fields both stand.  For a referee that says who lost, put a room in front of it",
  /** An Airtable's line:  the compiler can't reach a base to ask which fields it works out. */
  "airtable-worked-out-fields":
    "Airtable works out its formulas, lookups, rollups and counts by itself, and they can only be read:  a program that writes one has the change put back when it runs, with a notice saying why",
  /** An Airtable's line:  requests cost. */
  "airtable-calls-count":
    "Every page of 100 rows is one request, and everyone using this base shares 5 a second.  Airtable's free plan also stops at 1,000 requests a month, which checking every 30 seconds uses in about 8 hours",
  /** An Airtable with no id column (epic `data` I5). */
  "airtable-no-id-column":
    'Airtable makes its own ids, so a new row sent again after a lost answer would be a second row:  add a text column for Spell\'s ids, and "its id is its "spell id"" under this',
  /** An Airtable at a base, with no key named. */
  "airtable-needs-key":
    'Airtable answers nobody without a key:  add "it is authenticated with the secret "AIRTABLE_KEY"" under this, and keep the key on a server side',
  /** Words that can never both be true. */
  "never-both": 'One thing can never be both of these at once, so this finds nothing:  did you mean "or"?',
  /** `where they are the cook`, of something with no `cook`. */
  "where-field-unknown":
    '{AType} has no "{field}":  declare it there, or say "the {field} is them" for the program\'s own',
  /** A rider's word that doesn't agree. */
  "hides-property":
    'Here "{name}" hides the property "{name}":  use another name, or say "its {name}" for the property',
  /** `the name of the character's friend`, when the name of the character has a `friend` too (epic `language` Q16). */
  "possessive-either":
    'Read as {possessive} {property};  {whole} has a {property} too:  for that one, write "the {property} of {whole}"',
  /** `it's name`, which says "it is name". */
  "its-not-it-is": '"it\'s" means "it is":  for its {property}, write "its {property}"',
  /** `the card' name`:  an apostrophe alone, after a word not ending in "s" (epic `language` T23). */
  "possessive-needs-s":
    'An apostrophe alone follows a word ending in "s", as in "the cards\' names":  write "{owner}\'s {property}"',
  /** `cards' color is ...`:  a declaration's owner plural, with no article (epic `language` T26). */
  "possessive-declaration-plural": 'Write "{aType}\'s {property} is ...":  a declaration names one {type}',
  /** A property's rule (`must ...`) above the property it's about. */
  "rule-before-property": 'Declare "{name}" above its rule, e.g. "it has a {name} as text"',
  /** An outline's getter which is only a value, `- score is 0`:  `{type}` is `example-number` ... */
  "always-the-same": '{name} is always {value}:  to give it a type, write "{name} is {type}"',
  /** A line under a property, `- its "suit" is ...`, that is neither its rule nor its alias (epic `elemental-spell` P5). */
  "not-a-property-body-line":
    "Only a property's rules and aliases go under it:  this line still works, but write it after the property, not under it",
  /**
   * A line about files from the person's computer (a file dropped on a view, the uploader's), in a project also
   * compiled to Python (epic `language` I166):  that version never gets them.
   */
  "files-not-in-python":
    "Your project is also set up to turn into a Python program, which runs outside a web page.  That version can't receive files from your computer, so this line does nothing there.  You don't need to change anything.",
  /**
   * A drag line about a `file` or `folder`, in a program with its own type of that name (epic `language` P67, Q78):
   * the line is about the program's own things, never a file dragged in from the computer.
   */
  "own-file-type":
    'Your program already uses the name "{word}" for something it makes.  So this line is about those, dragged inside your program, not files dragged in from your computer.  To take files from your computer, give the thing you made another name, like "my {word}".',
  /**
   * Old words that still read:  `{line}` is the new.
   * - An ability's, `- it can be dragged` for `it is draggable` (epic `debut` P27).
   * - An authenticated place's, `its key is the secret "X"` for `it is authenticated with the secret "X"`.
   */
  "say-is-able": 'Say "{line}":  "{old}" stops working in a later release',
  /** A list's rule's old `if:`, `- it can take a card if: ...` (epic `debut` P27, Q42). */
  "say-when": 'Say "when:":  "if:" here stops working in a later release',
  /** A note after a line's code, `load its sound  // so it plays at once` (epic `language` T166). */
  "line-end-comment":
    'This note uses the old style:  it starts with "//" and sits after the code.  Notes now go on the line under the code, and start with "--".',
  /** `choose a card` with no `from`, for a type with no values of its own (epic `language` P66). */
  "choose-from-what":
    'This line doesn\'t say which {things} to choose from.  Name them after "from", like this:  choose {thing} from the {things}',
  /** `tableau T1` when two tableaus are named `T1`. */
  "named-twice": 'More than one {type} is named "{name}":  this finds the first one made',
  /** `the position of x`, with no list, where `x` isn't one of a value kind's values. */
  "position-not-a-kind": '"{text}":  a {kind} isn\'t a kind\'s value;  say which list, "... in ..."',
  /**
   * A drawing's value read from a place, `{the forecast}`, with no `<failed>` round it (epic `solid-2-final` P34):
   * if the read fails, a "⚠" is all that shows.
   */
  "failure-not-handled":
    'This shows something read from a place.\nIf that read fails, only a small "⚠" shows here.\nTo say what to show instead, put a <failed> in the element around it, e.g. <failed>Couldn\'t load this.</failed>',
  /**
   * `if the card is still arriving`, where a card has its own field `still arriving` (epic `solid-2-final` P35, Q40):
   * that field is read, not whether the value is being fetched again.
   */
  "field-hides-still-arriving":
    '{AType} has its own "{word}" property, so this line checks that property.\nIt doesn\'t check whether new information is still being loaded.\nTo check that, give the property another name, like "being moved".',
  /**
   * `if dark mode is on`, `its visible width`, where the program has its own variable or field of those words
   * (epic `solid-2-final` P35, Q41):  that's read, not the browser's live value.
   */
  "field-hides-live-word":
    '{AType} has its own "{word}", so this line reads that.\nIt doesn\'t read the browser\'s own "{word}".\nTo read the browser\'s, give yours another name, like "my {word}".',
  /** Who has its own word, when it's the program's own variable:  `field-hides-live-word`'s `{AType}`. */
  "live-word-own-program": "This program",
  /**
   * `the model's reply, as it comes` on a thing with no `question` field, and no step asking that model
   * (epic `solid-2-final` P35, Q43's Q2):  nothing asks it.
   */
  "reply-needs-question":
    'Nothing asks this reply a question.\nSay the question after "to", like "the model\'s reply to the question".\nOr give the thing a "{field}" property, or ask from an action, like "ask the model the question".',
  /** A built-in type, as a warning's example writes it after `as`. */
  "example-text": "text",
  "example-number": "a number",
  "example-yes-or-no": "yes or no",

  ////////////////
  // ## Parse errors
  ////////////////

  /** A line, or part of one, no rule could read. */
  "dont-understand": 'Don\'t understand "{text}"',
  /** An outline's line (`it has ...`, `its "x" is ...`) outside a type's outline. */
  "outline-line-outside":
    '"it" and "its" mean a type only in its outline, indented under e.g. "a card is a thing where:"',
  /** A statement with a body on its own line AND one indented under it. */
  "inline-and-nested-body": "Got both inline statement and nested block",
  /** Spanish's `según` before a key that's no sort a page holds:  English never says it. */
  "sorted-by-not-a-sort": '"{words}" isn\'t a sort the page holds:  say "sorted by its ..." for a field',
  /** `, matching ...` before something that's no search a page holds (`its "searches" is a search`;  epic `data-explorer` P3). */
  "matching-not-a-search":
    '"{words}" isn\'t a search the page holds:  declare it with its "searches" is a search, then say ..., matching its searches',
  /** A table's `sort="..."` that names no sort a page holds (`its "order" is a sort:  ...`). */
  /** A table's `search="..."` that names no search a page holds (`its "searches" is a search`;  epic `data-explorer` P3). */
  "table-search-not-a-search":
    'A table\'s search="{words}" names the search its boxes show and set, a property of the page:  declare it with its "searches" is a search, then say search="its searches"',
  "table-sort-not-a-sort":
    'A table\'s sort="{words}" names the sort it shows and sets, a property of the page:  declare it with its "order" is a sort:  ..., then say sort="the order"',
  /** `every collection in x` where `x` is no place the program declares (epic `data-explorer` P2). */
  "collections-of-no-place":
    '"{words}" isn\'t a place:  "every collection in ..." names one the program declares, e.g. every collection in family cookbook',
  /** `for each property in the collection` anywhere but a preference per collection's body (epic `data-explorer` I5). */
  "for-each-property-outside-preference":
    '"for each property in the collection" goes under a preference per collection, e.g. "visible properties" is a preference per collection, then for each property in the collection indented under it',
  /** `every x property in ...` where `x` is no yes or no a property has (epic `data-explorer` I5). */
  "property-describing-word-unknown":
    '"{word}" isn\'t a yes or no a property has:  declare it under a preference per collection, e.g. its "{word}" is yes or no, with default yes',
  /** `every sortable property in ...` where a preference per collection keeps `sortable` too (epic `data-explorer` P10, Q7). */
  "property-describing-word-both":
    '"{word}" is both a property\'s own yes or no and one the "{preference}" preference keeps, so it can\'t say which:  give the preference\'s another name',
  /** `every property in the collection` with two preferences per collection, each keeping its own (epic `data-explorer` P10, Q5). */
  "every-property-which-preference":
    "\"every property in the collection\" can't tell which preference per collection's values to hold:  {preferences};  name one's yes or no, e.g. every visible property in the collection",
  /** `prop's visible`, a value a preference per collection keeps, read on a plain property (epic `data-explorer` P10, Q5). */
  "kept-per-collection-on-property":
    'A collection\'s plain properties don\'t hold "{word}":  the "{preference}" preference keeps it, so read them from "every property in the collection", e.g. <for prop in every property in the collection>',
  /** `its shown` in a loop whose item has none, the action's thing has one (epic `data-explorer` P10, Q3). */
  "its-in-loop-item-lacks": '"its" here is the {item}\'s, and a {item} has no "{name}":  {thing}\'s is "{theName}"',
  /** `<data-explorer "Recipes API">` above the view's own line, which declares a title (epic `data-explorer` P10, Q2b). */
  "view-title-declared-later":
    '<{tag} "{word}">:  its view has a title, but it\'s declared further down, so this read "{word}" as its id:  say {title}="{word}", or declare the view first',
  /** `<data-explorer "recipes"/>`, a titled view's quoted word naming the drawing thing's own (epic `data-explorer` P10, Q2b). */
  "view-title-names-a-thing":
    '<{tag} "{word}"> takes "{word}" as its title, since it has one, not as the "{word}" this page has:  to draw that one, say id="{id}"',
  /** A dotted tag, `<UI.Form>`. */
  "not-an-element": "<{tag}> isn't an element:  write Spell UI's own tag, e.g. <ui-form>",
  /** A bare tag in a page's drawing that no pack has (epic `elemental-spell` P7). */
  "page-unknown-component":
    "<{tag}> isn't a component any pack here has (searched:  {packs}):  check its name, or add its pack to the project's packs",
  /** `loading="skeleton: ..."` whose shape isn't skeleton text (`SkeletonText`). */
  "skeleton-unreadable": "{why}",
  /** A control tag inside an element in a page's drawing (epic `elemental-spell` P7, C29). */
  "page-tag-in-markup":
    "<{tag} ...> can't sit inside an element yet:  write it on a line of its own in the drawing, outside the element",
  /** An attribute in a tag that can't be read:  the tag still ends at its own `>` (epic `notebook` I5). */
  "unreadable-attribute": 'Can\'t read "{text}" in <{tag}>:  check its name and its quotes',
  /** `<action "...">` naming no action of the drawing's thing, up its chain, or anywhere in the program (epic `language`). */
  "unknown-action":
    '<{tag} "{action}"> names no action here:  write an action\'s name as it\'s declared, e.g. "to {action}"',
  /** Something in a `<context-menu>` that isn't one of its items (epic `language`). */
  "context-menu-item":
    '<{tag}> holds only its items:  <action "name"/> for an action, <divider/> for a line between groups',
  /** A right-click menu reusing a menu by its name, naming none the program draws or declares (epic `language` T156). */
  "unknown-menu":
    '<{tag} "{menu}"> names no menu here:  draw one with that name, e.g. <menu "{menu}">, and put its actions in it',
  /** `sound "card slide"`, `the "intro" video`:  a name the program never gives a sound or video (epic `language` P65). */
  "unknown-media": 'Nothing here is named "{name}":  name it first, e.g. sound "{name}" is at "sounds/{name}.mp3"',
  /** A quoted word as an event's name in a handler, holding a fill-in:  `when the "[x]" video ends` (epic `language` P65). */
  "media-event-name":
    "A handler's name must be written out:  say the sound or video's name in quotes, with no [ ] in it",
  /** `context-menu="game menu"` on an element, naming no menu the program draws or declares (epic `language` T156). */
  "unknown-menu-attribute":
    '{attribute}="{menu}" names no menu here:  draw one with that name, e.g. <menu "{menu}">, or declare one, its "{menu}" is a menu of ...',
  /** An item of a `<context-menu>` given an attribute as code, `{...}`:  a menu's row takes only words. */
  "context-menu-code":
    '<{tag}> in a menu takes words, not code:  write its attribute as words, e.g. title="Restart", or leave it bare, e.g. icon-only',
  /** A `{...}` in a `<markdown>` block that isn't spell. */
  "markdown-hole":
    'Don\'t understand "{{hole}}" in <markdown>:  a hole is spell, e.g. {the score of the game};  write \\{ for a brace',

  ////////////////
  // ## Refused lines:  `SP.SpellStatement.refuse()`
  ////////////////

  /** A property declared on a built-in type, `the length of a text is ...`. */
  "cant-add-to-built-in-type": "Can't add {property} to {type}:  it's built in, and every project shares it",
  /** What `{property}` is when the line names none. */
  "a-property": "a property",
  /** A property every thing has built in, `a person has an id as text`. */
  "cant-add-built-in-member": "Can't add {property} to {type}:  every thing has one, built in",
  /** A built-in property declared again with another type, `a pile has a name as number`. */
  "cant-retype-built-in-member":
    "Can't add {property} to {type} as {datatype}:  every {on} has one, built in, as {builtInType}",
  /**
   * A property or alias on the kind of a property's values, `the "value" of a card rank is ...` (epic `spanish` P22):
   * it has no class to hold one.
   */
  "no-members-on-property-kind":
    "{AKind} is one of the values {aType} lists:  it can't have properties or aliases of its own",
  /** A line adding to a type nobody declares:  `{example}` is `example-type`. */
  "no-such-type": 'There\'s no type "{type}":  declare it, e.g. "{example}"',
  /** A type's declaration, as an example writes it. */
  "example-type": "a {type} is a thing",
  /** A list type's declaration, as an example writes it. */
  "example-list-type": "a {list} is a list of {items}",
  /** `it "is face up" is ...`:  a property, written as an alias. */
  "property-starts-its": 'A property starts "its":  write its "{name}" is ...',
  /** A quoted alias with nothing after it, `it "can move"`. */
  "phrase-without-body": "{phrase} has no body:  write {phrase} always, or {phrase} if ...",
  /** A quoted alias with no blank, `it "is red" for its suits`. */
  "phrase-without-blank":
    '"{phrase}" has no blank:  put the word that varies in parens, e.g. "is a (suit)", or say when it\'s true, "{phrase}" if ...',
  /** An alias's blank naming no property with a list of values. */
  "blank-without-values":
    '"({word})" names no property of a {type} with a list of values, e.g. its "suit" is one of clubs, diamonds, hearts or spades',
  /** `for its x`, where `x` has no list of values. */
  "source-without-values":
    '"its {name}" isn\'t a property of a {type} with a list of values, e.g. its "suit" is one of clubs, diamonds, hearts or spades',
  /** A version step for version 1. */
  "version-step-before-2": "A version step starts at version 2:  a file with no version is version 1",
  /** An upgrade to version 1. */
  "upgrade-before-2": "An upgrade starts at version 2:  a file with no version is version 1",
  /** A type declared with another type's short name. */
  "already-a-short-name": '"{name}" is already the short name of {type}',
  /** A short name that names another type. */
  "aka-names-a-type": '"{aka}" already names a type:  {type}',
  /** A type declared twice:  `{words}` as the line says it, `an account`;  `{where}` is `on-line` ... */
  "type-declared-twice": 'There\'s {words} already, {where}:  to add to it, write "{words}:"',
  "on-line": "on line {line}",
  "on-line-of-file": "on line {line} of {file}",
  /** `a thing is saved inline`. */
  /** `app is an app`:  `{name}`, a type made from a type of its own name. */
  /** `draw the fields of its new recipe`:  `{type}`, which isn't a list. */
  "draw-items-of-a-thing":
    "A {type} isn't a list, so it has no items to draw:  a drawing of its own is drawn by it, in its own lines",
  "type-from-itself":
    'Nothing can be made from itself:  "{name}" is already a kind of thing, so call this one something else',
  /** A dot in a field's name, under a place. */
  "check-time-not-a-time": '"{time}" isn\'t a time of day:  say one as 5am, 5:30pm or 17:00',
  /** `its next page is in its "{header}" header`, a header other than `Link`. */
  /** `its next page is asked for with "offset" and "limit"`:  the wrong way round.  `{first}` and `{second}` as written. */
  "next-page-count-first":
    'How many comes first, then where from:  `its next page is asked for with "{second}" and "{first}"`',
  /** A page's number or a cursor where a place in the list goes. */
  "next-page-counts-pages":
    'Those count pages, not rows:  `its next page is asked for by number with "per_page" and "page"`, and `, counting from 0` if its first page is 0',
  "next-page-is-a-cursor":
    'A cursor comes from its answer, so it can\'t be worked out:  `its next page is its "next_cursor", sent back as "cursor"`',
  /** `its next page is asked for by number with "page" and "per_page"`:  the wrong way round. */
  "next-page-number-count-first":
    'How many comes first, then which page:  `its next page is asked for by number with "{second}" and "{first}"`',
  "next-page-header-not-link":
    'A next page is said in a "Link" header, not "{header}":  `its next page is in its "Link" header`, or name the field of its answer that says it',
  "searched-only":
    '{things} are only found by a search, with no list of them all:  search them, "every {thing} where its {field} includes ..."',
  "matching-needs-search":
    '{things} are found this way only in a place that searches all of each thing:  say so under it, "it searches everything with ..."',
  "asked-by-only":
    '{things} are only found by their {fields}, with no list of them all:  say each, "every {thing} where {saying}"',
  "found-only-by-name":
    '{things} are only found by name, with no list of them all:  read one at a time, "the {thing} whose id is ..."',
  "no-dotted-field":
    'A field\'s name has no dot:  what\'s inside "{field}" is a thing of its own, a type with its own fields, read as "{words}"',
  /** A type's own value on its line for a property its super-type hasn't:  `a "column" is a pile with size 3`. */
  "type-default-not-a-property": "{AType} has no {property}:  a type's line gives values only to what its kind has",
  /** A type's creation hook naming another type, `when creating a card` in a deck's outline:  `{aType}` is its own. */
  "one-each-a-statement": 'One "each ... in" a statement:  loop over the other with "for each ... in", around it',
  "create-hook-names-another-type": 'Name the type this is in:  "when {verb} {aType}"',
  "cant-save-built-in-inline": "Can't save {type} inline:  it's built in, and every project shares it",
  /**
   * `add it to the discard pile`, where `it` is something the list can't hold (epic `language` I106):
   * `{what}` is what `it` is (`solitaire`, `a pile`), `{list}` the list as written, `{items}` what it holds.
   */
  "not-an-item-it":
    'it is {what} here, which isn\'t {aItem}, and {list} holds {items}:  say which {item}, or "get" it first',
  /** `add the stock to the discard pile`:  a thing the list can't hold, `{thing}` as written. */
  "not-an-item": '"{thing}" is {what}, which isn\'t {aItem}:  {list} holds {items}',
  /**
   * `the columns in the deck`:  a word naming none of the list's items, nor its lists' (epic `language` I152).
   * - `{items}`:  what it holds, by the word that names them:  `cards`;  a type of several words by its name, plural,
   *   `StatusNodes` -- not `statusnodes`, run together, nor `status nodes`, which doesn't parse before `in`.
   */
  "not-items-in": '{list} holds {items}, not {named}:  say "{items} in {list}"',
  /** `where it can play the card`, an action that gives back something else (epic `language` T146). */
  "can-do-yes-or-no":
    '"{call}" doesn\'t answer yes or no, so "can" can\'t ask it:  end the action with "return yes" or "return no"',
  /**
   * `and` / `or` between values (epic `language` T146):  `{lhs}` and `{rhs}` are the two sides as written,
   * `{word}` the joining word.
   */
  /** `the first card of each column where it can play the card`:  an action asked of each (epic `language` T152). */
  "item-of-each-asks-an-action":
    '"{words}" asks an action of one card at a time, so it can\'t pick one of each:  pick from one list, or ask it in a loop, "for each ..."',
  "and-in-where-joins-conditions":
    'In a "where", "and" joins conditions, and "{rhs}" isn\'t one:  to put it with what the "where" finds, put the list and its "where" in parentheses, "(... where ...) and {rhs}"',
  /** `the stock and cards in the discard pile`:  a list named beside items (epic `language` T152). */
  "joined-list-and-items":
    '"{list}" is one thing and "{items}" are {things}, so "and" can\'t join them into one list:  for its {things}, say "{things} in {list}"',
  "and-plain-value": '"and {rhs}" asks nothing:  say what is {rhs}, e.g. "and it is {rhs}"',
  "joined-question-and-value":
    '"{lhs}" is a question and "{rhs}" isn\'t, so "{word}" can\'t join them:  join two questions, or two values of one kind',
  "joined-values-and-or":
    '"and" and "or" between values:  say which goes first with parentheses, "(A or B) and C" or "A or (B and C)"',
  "joined-values-of-two-kinds": '"{lhs}" and "{rhs}" aren\'t the same kind of thing, so "{word}" can\'t join them',
  /** A built-in type published:  `a thing is published as "..."` (epic `atmosphere` P10). */
  "cant-publish-built-in": "Can't publish {type}'s records:  it's built in, and every project shares it",
  /** `- it is published as "x"`, a name that isn't an NSID (epic `atmosphere` P10). */
  "published-not-a-name":
    '"{name}" can\'t name a schema:  it reads like a domain written backwards, then a name of letters and digits, e.g. "com.example.recipe"',
  /** A published type with decimal numbers:  `{fields}` is their words, `price, weight` (epic `atmosphere` P10). */
  "published-decimals":
    'A schema has no decimal numbers:  {fields} will be kept as text, "12.50", and read back as numbers here, but other apps see text.  A whole number is "an integer"',
  /** A published type's field renamed by a version line (epic `atmosphere` P10). */
  "published-rename":
    "A published schema's fields never change:  other apps go on reading the old name.  This line only changes how records read here;  to rename it for everyone, publish it under a new name",
  /** `a thing is saved in its own file`. */
  "cant-save-built-in-in-file": "Can't save {type} in its own file:  it's built in, and every project shares it",
  /** `a card belongs to a pile` before both are declared:  `{example}` is `example-type` or `example-list-type`. */
  "belongs-to-undeclared": 'Can\'t say {sentence} yet:  declare "{example}" above it',
  /** `a card belongs to a list`. */
  "belongs-to-built-in-list": "Can't say {sentence}:  every list would hold a {type} once",
  /** `a card belongs to a card`. */
  "belongs-to-not-a-list": "Can't say {sentence}:  a {list} isn't a list",
  /** A `<markdown>` block outside a type's outline. */
  "markdown-outside-outline":
    "A <markdown> block goes in a type's outline, as its description, or in a drawing:  return <markdown>...</markdown>",
  /**
   * One of spell's old words, `it has parts "front"`:  `{replacement}` is its new word -- one of Spell's old forms,
   * `old-form-deprecated` (or `old-form-dropped`) after it (`SP.OldForms`, epic `language` P68).
   */
  "retired-word": 'This line uses the old word "{words}".  Spell now says "{replacement}".',
  /**
   * A bracketed list of things ending a line, `[(a new box with ...), ...]`:  `{list}` is what the line ends in now,
   * `a new list of boxes:`;  `{item}` the first thing's line under it.
   */
  /**
   * A stack's `spacing` (or a space's `width`) written as a length that equals a step of the theme's space scale
   * (epic `spell-main` T4):  `{value}` as written, `16px`;  `{step}` the step, `md`.
   */
  "space-is-a-step":
    '{attribute}="{value}" is the step {step}:  write {attribute}="{step}", which grows with the text as a length doesn\'t',
  "old-form-bracketed-things":
    'A list of things goes one to a line:  end this line "{list}", then each under it, "- {item}".',
  /** A list one item to a line, as an old form's fix ends its line:  `{items}` what it holds, `boxes`. */
  "new-list-of": "a new list of {items}:",
  "retired-word-gone": 'This line uses "{words}", which Spell doesn\'t need now:  it waits by itself.',
  /** After an old form's own words (`SP.OldForms.messageFor()`):  the Spell that changed it, and the one that drops it. */
  "old-form-deprecated":
    "Spell {deprecatedIn} changed this on {date}.  Your program still runs, but this line will give an error from Spell {droppedIn} on, so it's best to fix it now.",
  /** After an old form's own words, once Spell has dropped it:  an error. */
  "old-form-dropped":
    "Spell {deprecatedIn} changed this on {date}, and from Spell {droppedIn} on it's an error.  Fix it to run your program.",
  /** A `<css>` block in a type that doesn't draw. */
  "css-not-a-view": 'Only a view has its own <css>:  "{type}" isn\'t a view:  say "a ... is a view"',
  /** `dates are shown as ...` under a type that doesn't draw (epic `spell-main` P15). */
  "dates-not-a-view":
    'Only a view or a page can say how its own dates look:  "{type}" isn\'t a view:  put the line at the top of the file for the whole program',
  /** A `<css>` block outside a type's outline. */
  "css-outside-outline": "Only a view has its own <css>:  put it in a type's outline",
  /** `red if ...` outside a getter. */
  "value-line-outside-getter": 'A line of a getter\'s body:  put it under one, e.g. "the color of a card is:"',
  /** `set the length of the name to 3`:  `{what}` is `the-property` or `the-property-of-a-type`. */
  "cant-set-worked-out": "Can't set {what}:  spell works it out",
  /** A quoted value that isn't one of a property's values, `- its lock is "banana"`;  or `- it is banana` (epic `language` P39). */
  "not-one-of-its-values": "{what} can't be {value}:  it's one of {values}",
  /** What a `not-one-of-its-values` message says for `- it is banana`, where no one property's meant. */
  "it-itself": "It",
  /** `- it is banana`, in a type with no property that has a list of values (epic `language` P39). */
  "no-listed-values": "It can't be {value}:  it has no property with a list of values",
  /** `- it is red`, when two of its properties list `red`:  which one it means (epic `language` P39). */
  "listed-on-two-properties":
    '{value} is a value of both its {first} and its {second}:  say which, "its {first} is {value}"',
  /** `set the pile of the card to x`, when a card belongs to one pile. */
  "cant-set-belongs-to": "Can't set {what}:  it's the {holder} holding it -- move it to a {holder} instead",
  "the-property": "the {property}",
  "the-property-of-a-type": "the {property} of a {type}",

  ////////////////
  // ## Pages:  what spell says about a page file, as it reads it (epic `language` P47)
  ////////////////

  /** `<ui-defaults>` (`ui_defaults`, epic `language` P29):  a child that isn't a sample tag. */
  "ui-defaults-not-a-sample":
    '<ui-defaults> holds sample tags, one per widget, each with its defaults:  <ui-button appearance="pill"/>',
  /** `<ui-defaults>`:  an attribute written `{...}`, which a default can't be. */
  "ui-defaults-not-written": '<{tag} {attribute}>:  a default is written out, e.g. {attribute}="pill", not {...}',
  /** `<ui-defaults>`:  a tag no component pack has. */
  "ui-defaults-unknown-tag": "{tag} isn't a widget Spell UI has",
  /** `<ui-defaults>`:  an attribute the widget doesn't take;  `{attributes}`, the ones it does. */
  "ui-defaults-unknown-attribute": '{tag} has no "{attribute}":  it takes {attributes}',
  /** `<ui-defaults>`:  what the widget shows, rather than how it looks. */
  "ui-defaults-content": '"{attribute}" is what each {tag} shows, not how it looks:  it takes no default',
  /** `<ui-defaults>`:  a value the attribute doesn't take;  `{takes}`, its values, or one of the next three. */
  "ui-defaults-bad-value": '{tag}\'s "{attribute}" takes {takes}, not "{value}"',
  "ui-defaults-takes-number": "a number",
  "ui-defaults-takes-boolean": "true or false",
  "ui-defaults-takes-text": "text",
  /** `<ui-defaults source>` with no address. */
  "ui-defaults-source":
    '<ui-defaults source="..."> names a defaults file:  source="@spell/library/theme/ui-defaults.spell"',
  /** `<ui-defaults source>` with samples of its own too. */
  "ui-defaults-source-and-samples":
    "<ui-defaults> takes its defaults from its source, or from the sample tags inside it:  not both",
  /** `<ui-defaults source>` naming a file no imported project has, with defaults. */
  "ui-defaults-source-unknown":
    "can't find <ui-defaults> in {source}:  import {project} in the project file, and compile it first",
  /** A `</>` or `</word>` with nothing open to close. */
  "page-unexpected-closer": '"{closer}" closes nothing:  remove it',
  /** A named closer for another tag than the one open:  `{open}` is `<if>`. */
  "page-mismatched-closer": '"{closer}" can\'t close {open}:  write "</>"',
  /** A tag the file ends inside. */
  "page-unclosed-tag": '{tag} is never closed:  end it with "</>"',
  /** A tag's head the file ends inside, `<for film in its films` with no `>`. */
  "page-unclosed-head": '{tag} never ends:  close it with ">", or "/>" when nothing goes inside',
  "page-unclosed-comment": '"<!--" is never closed:  end the comment with "-->"',
  /** An `<otherwise>` with no `<if>` before it. */
  /** An if-chain's branch in markup with no element around it (epic `elemental-spell`, Owen 2026-10-25). */
  "chain-outside-markup":
    '{tag} picks what an element shows, so it goes inside one:  to pick the whole drawing, write "{if} ..." on a line of its own',
  "page-otherwise-without-if": '{tag} needs an "{if}" before it',
  /** An `<otherwise>` after a `</>` that closed its `<if>` (Q53). */
  "page-otherwise-after-closed-if":
    '{tag} goes on with the "{if}" above it, but a "</>" closed that:  remove the "</>"',
  /** `<if>` or `<for>` with no phrase after its word:  `{word}` is `if`, `for` ... */
  "page-for-flag-first": 'Move "{flag}" after the attributes of {tag}:  written first, it reads as part of the list',
  "page-for-needs-as": '"{attribute}" on {tag} goes on what\'s around its items:  say which, with {as}="cards"',
  "page-for-table-needs-cells": '{tag} draws a row for each item:  name its columns, <cell "Name">{its name}</cell>',
  "page-for-table-row-alone": "{row}s are each item's rows:  put every {cell} inside one, with nothing beside them",
  /** `<cell {its title}>` that no loop inside a list table's row makes:  `{cell}` is the file's word for a cell. */
  "cell-name-in-braces-outside-loop":
    'A <{cell}>\'s name in braces is worked out for each column a loop makes:  outside one, write it in quotes, <{cell} "Name">',
  /** A later `<row>`'s `<cell "Name">` naming a column the first row doesn't have:  `{names}` are those it has. */
  "page-for-table-no-column":
    'This {cell} goes under "{name}", and the first {row} has no column by that name:  use one of {names}, or take ' +
    "the name out to fill the next column",
  /** A later `<row>`'s named cell under a column a cell above covers:  `{N}` is that cell's `rows`. */
  "page-for-table-column-covered":
    'This {cell} goes under "{name}", which a cell above already covers (rows="{N}"):  put it under another column, ' +
    "or make that cell's rows smaller",
  /** A later `<row>`'s cells, with the columns covered from above, more than the first row's (`{M}`). */
  "page-for-table-row-too-wide":
    "This {row} covers {N} columns, and the table has {M}:  take a cell out, or make a cell's columns smaller",
  /** A cell's `rows` more than its item has from its row down (`{M}`). */
  "page-for-table-cell-too-tall":
    "This {cell} covers {N} rows, and its item has {M} left:  make its rows smaller, or add a {row} under it",
  "page-missing-phrase": '{tag} needs words after its "{word}"',
  /** A line of a body indented less than the body's first line (Q7). */
  "page-indented-less": "This line is indented less than the rest of {tag}:  indent it one step more than {tag}",
  /** `is a file at`:  what kind of file has to be said. */
  "say-json-file":
    'A place that\'s one file has to say what\'s in it:  write "is a json file at", or "is a csv file at"',

  ////////////////
  // ## Long forms:  "Reads as", `SP.SpellStatement.getLongForm()`
  ////////////////

  /** An outline body's `it`, spelled out. */
  "long-form-subject": "a {type}",
  /** An outline body's `its <property>`, spelled out:  `the "color" of a card`. */
  "long-form-property": "the {property} of a {type}",
  /** `its "rank"`, a property with no type. */
  "long-form-has": "a {type} has a {property}",
  /** `its "rank" is a number`. */
  "long-form-has-as": "a {type} has a {property} as {specifier}",
  /** `its direction is up or down`. */
  "long-form-has-one-of": "a {type} has a {property} as one of {values}",
  /** `its "people" is a list of people`. */
  "long-form-has-list": "a {type} has a {property} as a new list of {items}",
  /** `it belongs to a pile`. */
  "long-form-belongs-to-one": "a {type} belongs to one {list}",
  /** `it "is a (suit)"`:  `{sources}` are `long-form-source`s, joined by `long-form-and`. */
  "long-form-phrase-for": 'a {type} "{phrase}" for {sources}',
  "long-form-source": "its {plural}",
  "long-form-and": " and "
}
