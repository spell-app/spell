# Spell:  what the language can say

```spell
a "card" is a view
	its "suit" is one of clubs, diamonds, hearts or spades
	its "color" is
		red if its suit is diamonds or hearts
		black otherwise

	its "rank" is one of ace, 2 ... 10, jack, queen, king
	it "is a face card" if its rank is jack, queen or king
	it "is a (rank)"
	it "is the (rank) of (suit)"
```

_The card from [the kit's front page](https://github.com/spell-app/spell/blob/main/README.md), in the outline style:  a name, then a line for each thing that's true of it.
It lints clean, and every output on this page is the compiler's own, from a real run._

Ten lines, and the language is bigger than it was.
Each quoted line teaches Spell new words, and from the next line on Spell reads them like its own:

```sh
spell parse --in ./solitaire 'the card is a new card whose rank is 7 and suit is hearts
print the card is a face card, the card is not a 7, the color of the card'
```

<details>
<summary>What it printed</summary>

```text
... the match tree, and in it:
    expression_suffix › is_a_face_card  is a face card
    expression_suffix › is_a_$rank  is not a 7

export const card = new Card({ rank: 7, suit: "hearts" })
core.console.log(card.isAFaceCard, !card.isARank(7), card.color)
```

</details>

The match tree names the rules that read those two aliases, `is_a_face_card` and `is_a_$rank`.
Nobody wrote them:  the card's lines made them, a moment before.
The `not` came free;  an alias that starts with `is` reads `is not` and `isn't` too.

If you've grown a grammar for a parser generator, that's the part to notice.
There, a new phrase is an edit to the grammar file and a rebuild;
in a regular expression, it's one more alternation nobody can read next month.
Spell has no grammar file.
Its grammar is 619 syntax strings on 407 rule classes, and a program adds rules of its own as it's read.

And it doesn't guess.
The same line compiles to the same code every time, and a line nothing reads is an error where it stands:
`print the card is rather fond of jazz` prints the card,
then compiles the rest to `/* PARSE ERROR: Don't understand "is rather fond of jazz" */`,
and `spell lint` fails on it by file, line and column.

<details>
<summary>Run the card yourself</summary>

You need `spell` on your PATH:
[setup from zero](https://github.com/spell-app/spell/blob/main/README.md#setup-from-zero),
then [the command line](https://github.com/spell-app/spell/blob/main/README/cli.md#setting-it-up).
In any folder outside the checkout, save the card as `try/solitaire/Card.spell`, then:

```sh
echo '{}' > try/solitaire/__project.json5
cd try
spell compile ./solitaire --stdout
```

<details>
<summary>What it printed</summary>

```text
✓ @local/try/solitaire
import { core, Thing, List, App, View, ViewableList } from "@spell/core"

export class Card extends View {
  static elementTag = core.defineElement(this, "solitaire")
...
```

</details>

- `{}` is a whole project file (below, "The compiler").
- `--stdout` prints the code and writes nothing;  without it, the code goes to the build folder (below, "The compiler").
- `--target ts/solid` prints the TypeScript, `--target py` the Python.
- The element's tag is the app's name, then the template's:  `<solitaire-card>`.
- Look for `2 ... 10`:  it became the nine numbers between, and the choice of words a list on the class, `Card.Suits`.
- The whole of all three, JavaScript, TypeScript and Python, is folded under the card on
  [the kit's front page](https://github.com/spell-app/spell/blob/main/README.md);  the three side by side, a line of Spell at a time, are in
  [README-targets](README-targets.md#the-card-line-by-line).

</details>

## Two styles, one meaning

The card above is an outline.
Here are the same facts as sentences, as a card could be written:

```spell
a card is a thing
cards have a rank as one of ace, 2, 3, 4, 5, 6, 7, 8, 9, 10, jack, queen or king
cards have a suit as one of clubs, diamonds, hearts or spades
the color of a card is red if its suit is either diamonds or hearts otherwise it is black
a card "is a face card" if its rank is one of jack, queen or king
a card "is a (rank)" for its ranks
a card "is the (rank) of (suits)" for its ranks and its suits
```

_Seven lines in the sentence style, the way the Solitaire example's card was written before it was an outline._

Compile both, and `diff` finds the same JavaScript, member for member, but for three things:
- the outline's card is a `view`, so it extends `View` and gets an element of its own;
  the sentences' card is a plain `Thing`
- each stored property's comment quotes the line that made it, outline or sentence
- `(suits)`, with an `s`, makes `isTheRankOfSuits`, where `(suit)` makes `isTheRankOfSuit`
  (below, "Aliases become rules", says why that `s` matters)

| The outline's line | The sentence | Both compile to |
| --- | --- | --- |
| `its "suit" is one of clubs, diamonds, hearts or spades` | `cards have a suit as one of clubs, diamonds, hearts or spades` | `static Suits = [...]`, and a `suit` declared as one of them |
| `its "color" is`, then one value a line | `the color of a card is red if its suit is either diamonds or hearts otherwise it is black` | `get color()`, worked out each time it's read |
| `it "is a face card" if its rank is jack, queen or king` | `a card "is a face card" if its rank is one of jack, queen or king` | `get isAFaceCard()` |
| `it "is a (rank)"` | `a card "is a (rank)" for its ranks` | `isARank(rank)` |

- Inside a template's action, `the X` reads its property too:  `shuffle the stock` for `shuffle its stock`.
  - The rule of thumb:  `the X` is the thing you're in, `its X` is whatever `it` is now.
  - A local, argument or loop variable of that name comes first.
  - It's always the thing the action runs on:  in a loop, `its X` is the item's, and `the X` still the action's thing's.
    - `its X` in a loop whose item has no `X`, when the action's thing has one, is an error saying so:
      `"its" here is the row's, and a row has no "shown":  the recipe table's is "the shown"`.
  - A bare `stock` never reads a property.
  - `set the score to 1` writes the property, unless a local has that name;
    `set score to 1` makes a local.
  - A local hiding a property is allowed, but warned:  where it's made, and where `the X` reads it.
    An argument or loop variable warns only on that read.
- `the character's name` is `the name of the character`, said the other way, in English (the curly `’` too).
  - `its friend's name`, `the deck's length`, `the deck's first card` and `set the character's name to "Luke"` work too.
  - A chain reads left to right:  `the character's friend's name`.
  - After an `of`, the types decide what the `'s` belongs to:
    - `the name of the character's friend`:  the character's friend's name, as a character has a friend
    - `the first card of the deck's suit`:  the first card's suit, as a deck has no suit
    - when both would work, the nearest name's, with a warning saying how to write the other
  - `it's name` is an error:  `it's` means "it is".
  - A plural's apostrophe alone:  `the cards' names` is `the names of the cards`;  any word ending in `s`, `the boss' name`.
    `the card' name` is an error, saying to write `the card's name`.
  - A declaration too:  `a card's color is red if ...` is `the color of a card is red if ...`.
    `cards' color is red if ...` means it too, with a warning to write `a card's color`:  a declaration names one card.
- One letter of text is a `letter` (or `char`):  `character` is free for a program's own type, Star Wars's say.
  - `the first character of the name` and `the characters of the name` still read its letters.
  - A fill-in in a text reads the same way:  `"Score: [score]"` is `the score`, with `[its name]` for what `it` is now.
    A fill-in that doesn't read as anything is an error.
- In an outline, `it` and `its` mean the template its first line names, and a blank like `(rank)` finds its own list;
  a sentence names both.
- A file may mix the two:
  in [Solitaire's game](https://github.com/spell-app/spell/blob/main/app/spaces/@spell/examples/Solitaire/Solitaire.spell), one block of plain Spell holds its play, `to play a card`, a sentence,
  and what a pile does while a card is dragged over it, an outline under `a pile`.
- That the two compile the same is a test's job, [outline.test.ts](tests/spell/parserTests/outline.test.ts),
  not a hope.

## A line, and what's under it

A line with lines indented under it needs no colon:  what's under it is its body.

```spell
a "card" is a draggable two sided view, aka "playing card"
	its score is a number, starting at -1
	its "direction" is one of up or down, with default down
	its "state" is
		// Its shorthand:  Q♠↓ is the queen of spades, face down
		return its rank && its suit
	to "deal the cards" with title "Deal", icon "card", shortcut "meta+N"
		undoable
		print "dealt"
```

- `a "card" is a draggable two sided view`:  an ability is a word before the template.
  `clickable`, `selectable` and `droppable` are the others;  `it is draggable` under it says the same.
- A declaration's description is the comment lines at the top of its body, up to a blank line, `-- Its shorthand`:
  hovered in an editor, shown in the Type Explorer, and written above it in the code, `/** Its shorthand ... */`.
  - Several lines are one description, a paragraph:  none of them is also a comment of the line under them.
  - A comment after a blank line, or after a line of code, is a plain comment again.
  - A line with no body takes one holding just the comment:  `its "hint" is text`, then `-- Said beside the score`.
  - A comment right above a declaration still describes it, when nothing under it does.
  - A comment on a line of its own never ends a block, however it's indented:
    one out of line reads at the indent of the line of code under it.
- A note goes on a line of its own, never after a line's code:
  a `//` note at a line's end still reads, with a warning, and `spell lint --fix` moves it to the line under it,
  as `--`.

  ```spell
  its "primary image" is text
  	-- an address
  ```

  - A `--` at the end of a drawing's line or a type's line stays:  `to draw its placeholder  -- a grey ace`.
- The line that declares a thing can say more about it, after a comma:
  - a template's short name, `, aka "playing card"`
  - a property's start, `, starting at -1`, and a list's first value, `, with default down`;  a yes or no's,
    `its "picked" is yes or no, with default yes`
  - an action's title, icon, shortcuts and undo, its name in quotes:  `to "deal the cards" with title "Deal", ...`
  - The lines that say the same under it still read.
- A colon still reads where one is written:  `a game:`, `its "color" is one of red, black:`.
- A PREFERENCE is a value kept for the person, from one visit to the next:  its kind after the colon, as a sort's is.

  ```spell
  a "cookbook page" is a page
  	its "theme" is a preference:  one of light or dark, with default light
  	its "servings" is a preference:  a number starting at 4
  	its "draft" is a preference, for each tab:  text
  ```

  - Kept on this device unless the line says otherwise;  `, stored on this device` may say so, the words a place has.
  - `, for each tab`:  this browser tab only, kept across a reload, gone when the tab closes, as
    `scratch is stored on this device, for each tab` keeps a place's.
  - Text, a number, yes or no, or a choice;  a choice it no longer has starts afresh.
  - Kept under the project, then the page's class:  `@nana/cookbook:CookbookPage.theme`;  an app's by its name alone.
  - Spanish:  `su "tema" es una preferencia:  uno de claro u oscuro`, `, se guarda en este dispositivo`,
    `, para cada pestaña`.
  - Spell UI's `remember="..."` attribute is something else:  where an element keeps its own layout (a toolbar's
    tabs, a diagram's boxes), not a value the program reads.
- A PREFERENCE PER COLLECTION keeps values for each property of each collection a page shows, a place's
  (`every collection in family cookbook`):

  ```spell
  "visible properties" is a preference per collection, stored on this device
  	for each property in the collection
  		its "visible" is yes or no, with default yes

  a "cookbook page" is a page
  	its "collection" is a collection
  	to draw it
  		<for prop in every visible property in the collection>
  			<text>{its name}</text>
  		</for>
  ```

  - Its values are preferences, each kept for each property of each collection, under its place's name and its
    collection's:  `@nana/cookbook:visible properties/family cookbook/recipes/title.visible`.  A column hidden in one
    collection changes no other, nor another place's collection of the same name.
  - `every visible property in the collection` is the properties whose `visible` is yes, a yes or no as a describing
    word;  each reads as its property does (`its name`, `the row's (prop) property`), and `set prop's visible to no`
    keeps it.  A yes or no every property has reads the same way:  `every sortable property in the collection`.
    A word that's both, a property's own and one a preference keeps, is an error naming both.
  - `every property in the collection` is every one, the hidden ones too, each holding its kept values:  a Columns
    panel ticks `prop's visible` for each.  With no preference per collection, a collection's plain properties;  with
    two, an error saying which describing word picks one.
  - A kept value read on a plain property (`the collection's properties`' items) is an error saying to read them from
    `every property in the collection`:  a plain property holds none.
  - `, for each tab` keeps them for this browser tab only;  `its` may come first, `its "visible properties" is ...`.
  - Its type is named for it, made singular (`visible property`), made from `property`:  `to hide (column as a
    visible property)`.
  - Spanish:  `"propiedades visibles" es una preferencia por colección`, `para cada propiedad de la colección`,
    `cada propiedad visible en la colección`, `cada propiedad en la colección`.
- Spanish, the same lines its own way:  `una "carta" es una vista reversible arrastrable`, `, alias "carta"`,
  `, empezando en -1`, `, por defecto abajo`, `para "repartir las cartas" con título "Repartir", icono "carta", atajo "meta+N"`.

## The whole language, module by module

Spell's grammar is twenty-two modules of rules.
Each row below is one rule's own test:  a line it reads, and the JavaScript that line becomes.

| Module | What it reads | Rules | A line | Its JavaScript |
| --- | --- | --- | --- | --- |
| `spell` | the base:  a file, its blocks and lines, a statement;  a line nothing else reads | 5 | (the whole file) | |
| core | numbers, text, yes and no, nothing, comments | 12 | `nothing` | `undefined` |
| variables | names, of one word or several | 10 | `the start pile` | `startPile` |
| constants | words that are values | 3 | `red` | `"red"` |
| expressions | comparisons, `and` / `or`, `is a`, `is in` | 40 | `thing is green or blue` | `core.includes(["green", "blue"], thing)` |
| math | arithmetic, biggest and smallest, rounding, `a random number between 1 and 6` | 11 | `largest of the prices` | `core.largestOf(prices)` |
| properties | `the ... of ...`, `its ...`, `the ...` in an action, `the ...'s ...`, object literals | 20 | `the short rank of the card` | `card.shortRank` |
| lists | positions, ranges, adding, removing, `for`, `where` | 50 | `remove last card of deck` | `core.removeItemAt(deck, -1)` |
| UI | `print`, notices, alerts and prompts, picking from a list (`choose a card from the cards`), `scroll to the top`, `open printing`, sounds and videos (a file, [one of Spell's own](#built-in-sounds), naming one, `play`, `stop`, `pause`, `resume`, asking about one), styles | 25 | `prompt "Name for the new baby?"` | `const it = await core.prompt("Name for the new baby?")` |
| classes | templates, properties, aliases, saving, versions | 78 | `a card is a thing` | `export class Card extends Thing {}` |
| async | waiting, pauses, processes | 8 | `pause for 2 seconds` | `await core.pauseFor(2, "seconds")` |
| draw | drawing a list's items | 3 | `draw each card in the deck` | `core.drawItems(deck)` |
| places | where data lives:  a place, what's kept in it, reading and writing it | 77 | `family cookbook is a web server from "https://api.example.com/v1"` | `export class FamilyCookbook extends Place {}` |
| sites | a site:  its pages, dialogs and sidebars, and going to one | 6 | `film page` | `filmPage` |
| JSX | elements, fragments, `<markdown>` blocks | 10 | `<a/>` | `h("a")` |
| types | type names, singular and plural | 12 | `things` | `Thing` |
| assignment | `set ... to ...`, `... is ...`, `get`, `return` | 4 | `set unknown-var to yes` | `export const unknownVar = true` |
| statements | statements with nothing else to say | 2 | `do nothing` | `core.doNothing()` |
| events | firing and handling events | 14 | `on card click` | `on("card-click")` |
| if | `if`, `otherwise`, a value `if ... otherwise` | 6 | `print 1 if bar else 2` | `core.console.log(bar ? 1 : 2)` |
| methods | `to ...` actions, animations, quoted aliases | 20 | `to start the game` | `export function startTheGame() {}` |
| tests | `expect`, `should be`, `echo` | 4 | `its rank should be queen` | `core.expect(it.rank, ...)` |

The weight is in `classes` and `places`:  154 of the 407 rule classes, and 277 of the 619 syntaxes, are ways to DECLARE
something (a template, a property, an alias, how a thing is saved, where it's kept).
A language that reads like English spends most of its grammar letting you say what things ARE;
doing things is the smaller half.

- Twenty-one modules are folders of [the rules folder](src/spell/rules/), one rule class per file;
  the base rules sit at the top of it:  a block, a line, a blank line, a line nothing reads.
- The 407 classes are 359 rules, and 48 base classes that no syntax names.
  There are more syntaxes than rules because a rule with several ways to be written is registered once per way.
- Every rule, with every syntax and what each target writes for it:
  the generated syntax table, [spellSyntax.json](src/spell/spellSyntax.json), which the Spell Syntax guide draws
  (below, "More in the docs site").
  - Each syntax there carries an example from its tests, as the JavaScript, TypeScript and Python writers write it.
  - The counts on this page are from it, on 2026-10-22;  `yarn spell:gen:syntax` rewrites it (below, "Adding a rule").

## What a line can say

Each part below is one family of lines:  real lines, from the frozen test projects and the rules' own tests,
and the JavaScript they become.

### Templates, choices and worked-out values

| Spell | JavaScript |
| --- | --- |
| `a card is a thing` | `export class Card extends Thing {}` |
| `a deck is a list of cards` | `export class Deck extends List { static instanceType = Card }` |
| `solitaire is an app` | `export class Solitaire extends App`, its element `<solitaire-app>`, and `export const solitaire = new Solitaire()` |
| `cards have a suit as one of clubs, diamonds, hearts or spades` | `static Suits = ["clubs", "diamonds", "hearts", "spades"]`, and the property |
| `the color of a card is red if ... otherwise it is black` | `get color() { ... }` |
| `its "color" is one of red, black:` + its value lines below | `static Colors = ["red", "black"]`, then `get color() { ... }` |
| `the value of a card is the position of its rank in card ranks` | `get value() { return spellPosition(positionOf(Card.Ranks, this.rank)) }` |
| `its "suit" is a card suit`, in a foundation's outline | `static { this.declareProp("suit", { oneOf: () => Card.Suits }) }` |
| `card suits`, `every card suit` | `Card.Suits` |
| `a random card suit` | `core.randomItemOf(Card.Suits)` |

- `Thing`, `List` and `App` are the runtime's base classes ([README-core](README-core.md)).
- After `a card is a thing`, "card" is a word every line knows, in every file of the project:
  each template a project declares is known before its first line is read, so a line may use one declared further down.
- A stored property is declared with its choices;  a worked-out one is a getter, read when you ask for it.
  - A worked-out one can have choices too:  `its "color" is one of red, black`, its value lines indented under it,
    then its aliases under those, each bulleted with `- ` so it reads as an alias, not a value.
    - With nothing but its aliases or a comment under it, it's stored:  its value lines make it worked out.
- A property's choices are a kind of their own, named by the template, then the property:  a card's suits make `card suit`.
  - Known on the lines above its template too, said either way:  `its "suit" is one of ...` or `its "suit" as one of ...`
    (Spanish `su "palo" es uno de ...`, `su "palo" como uno de ...`).
  - Another template's property can be one of them, `its "suit" is a card suit`:  setting it to `stars` warns, as a card's own would.
  - Its plural is the list, `card suits`;  a loop over it can name its item for it, `for card rank in card ranks`.
  - It holds plain text and numbers, so it has no properties or aliases of its own:  Spell says so if you give it one.
  - Spanish puts the words in its own order:  `palo de carta`, plural `palos de carta`.
- A card's value is its rank's position, so an ace is 1 and a queen is 12:  the Solitaire example's card test checks the queen.

### Aliases become rules

An alias in quotes teaches Spell new words, as a rule of its own, from the next line on.
That's where the card's `is_a_face_card` came from.

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"-apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif","fontSize":"15px","primaryColor":"#EFECFB","primaryBorderColor":"#6550CA","primaryTextColor":"#1A1C27","secondaryColor":"#F4F1E9","tertiaryColor":"#F7F6FC","lineColor":"#7F6FD6","textColor":"#7F6FD6","clusterBkg":"#F7F6FC","clusterBorder":"#B9B0E8","titleColor":"#1A1C27","edgeLabelBackground":"#F7F6FC","actorBkg":"#EFECFB","actorBorder":"#6550CA","actorTextColor":"#1A1C27","actorLineColor":"#9C90DE","signalColor":"#7F6FD6","signalTextColor":"#7F6FD6","labelBoxBkgColor":"#EFECFB","labelBoxBorderColor":"#6550CA","labelTextColor":"#1A1C27","loopTextColor":"#7F6FD6","noteBkgColor":"#F1E7D4","noteBorderColor":"#C9B48A","noteTextColor":"#1A1C27","activationBkgColor":"#DCD6F7","activationBorderColor":"#6550CA","sequenceNumberColor":"#FFFFFF"},"flowchart":{"curve":"basis","padding":12,"nodeSpacing":40,"rankSpacing":44}}}%%
flowchart LR
  bullet["it #quot;is a (rank)#quot;<br/>a line of the card"] -->|parsing it adds| rule["the rule is_a_$rank<br/>to the project's scope"]
  rule -->|which reads| later["the card is not a 7<br/>on any later line"]
  later -->|compiled| js["!card.isARank(7)"]
  %% the Spell look:  yarn mermaid:pretty
  classDef default fill:#EFECFB,stroke:#6550CA,stroke-width:1.5px,color:#1A1C27,rx:8px,ry:8px
```

_A quoted line is parsed like any other, and parsing it adds a rule:
every later line can use the alias, in this project and in any project that imports it._

| Spell | Reads, after it | JavaScript |
| --- | --- | --- |
| `a card "is face up" if its direction is up` | `the card is face up`, `the card is not face up` | `get isFaceUp() { return this.direction === "up" }` |
| `a card "is a (suit)" for its suits` | `the card is a spade`, `the card is a heart` ... | `isASuit(suit) { return this.suit === suit }` |
| `a card "is the (rank) of (suits)" for its ranks and its suits` | `the card is the queen of spades` | `isTheRankOfSuits(rank, suit)` |

- A blank in brackets is one alias per value of a list:  `(suit)` reads each suit, `(rank)` each rank.
- An alias may sit indented under its property, `it "is a (suit)"` under `its "suit" is one of ...`:
  it reads as if written after it.
- The blank reads the word in the form you wrote it:  `(suit)` reads `spade`, `(suits)` reads `spades`.
  So the card at the top of this page answers to `the card is the queen of spade`;
  the Solitaire example's card wrote `(suits)`, and answers to `the queen of spades`.
- An alias reaches every file of its project, e.g. from Solitaire's `Card.spell` to its `Solitaire.spell`:
  a tableau's `return the card is a king` reads an alias the card made, `is a (rank)`.
  - It travels with its project's declarations too, to a project that imports it.

**The edge, and it's a sharp one:**  an alias in the other form doesn't fail;  it reads as something else.
Against the card at the top, `the card is the queen of spades` compiles to `card === "spades".queen`:
`spell lint` passes it, and only a test catches it,
`` `the card is the queen of spades` should be `yes` but is actually `false` ``.

**Not yet:**  an alias used above the line that makes it.
An action can be called before its definition (below);  an alias can't, and `spell lint` says so at the line
([why, in README-parser](README-parser.md#how-earlier-lines-teach-later-ones)).

### Actions, and waiting for them

`to ...` defines an action.
Its first line is how you call it, with each blank's type in brackets:

| Spell | JavaScript |
| --- | --- |
| `to start the game` | `export function startTheGame() {}` |
| `to move (a card) to (a pile)` | `moveToPile(pile) { ... }`, a method of the card |
| `for card in the deck`, then `move it to the stock` | `for (const card of deck) { yield card.moveToPile(stock) }`, when moving waits |
| `move the card to the stock` | `yield card.moveToPile(stock)`, inside an action, when moving waits |

- An action that waits runs as steps, a generator, each wait a `yield`:
  `moveToPile(pile) { return core.steps(this, function* moveToPile() { ... }) }`.
  - What it changes before its first wait shows at once;
    the rest reaches the screen together when it ends, so a board never shows half loaded.
  - Except at a `pause`:  the screen catches up there, so a deal that pauses between cards shows each card as it's
    dealt.
  - Outside an action (the program's top level, a waiting value, a test) a wait is `await`.

- An action's last line is its value, when that line is a value, as in Ruby and Rust:
  it gives it back with no `return`, in JavaScript, TypeScript and Python alike.
  A worked-out property's body does the same.

  ```spell
  a bill is a thing
  	it has an amount as a number
  	to double it
  		set twice to its amount * 2
  		twice + 1
  	its "doubled" is
  		double it
  ```

  - A value:  an expression (`twice + 1`, `"hey"`) or a call (`double it`).
    `doubled` gives back what `double it` does.
  - A last line that's a step stays a step:  `set`, `if`, `for each`, `print`, `return` ...
  - It works the same in Spanish.
  - The edge:  an action ending in a call gives back what that call gives,
    so `to deal` ending `shuffle the deck` gives what shuffling gives.
  - Not a test's body, and not a drawing's:  a drawing's lines draw.
    A markup line anywhere else is still an error.
- An action may be written in any file, yet be a method of a template another file declares:
  a class takes its members from every file of the project.
  - E.g. Solitaire's `to play a card` is a method of `Card`, which its `Card.spell` declares
    ([Solitaire.spell](https://github.com/spell-app/spell/blob/main/app/spaces/@spell/examples/Solitaire/Solitaire.spell)).
- An action that pauses (`pause for 50 msec`) waits, and so does every action that calls it:
  each call waits for it to finish, with no word in the source, in JavaScript, TypeScript and Python alike.
  - One project-wide pass works this out, by name:  if one `play` waits, every `play` does.
  - A `where` whose condition waits asks each item in turn.
  - The edges:
    - A program's top level starts its actions and carries on, so a long deal doesn't hold the first draw.
    - In JavaScript and TypeScript, a drawing, a `create` and a `to test` must answer at once:
      they start what they call without waiting for it.
    - `pause` in a drawing is an error:  make it a getter that waits, and draw that.
    - A `send` waits only if a handler of that event does.
- Nothing says it, so nothing needs saying:  `animation`, `wait for` and `await` are retired, in English and Spanish.
  - Old source still reads, each one an error, and `spell lint --fix` rewrites it:
    `animation deal:` is `to deal:`, and `wait for: deal` is `deal`.
  - `start process` and `process x is running` stay;  `start animation` is now `start process`.
  - The editor says which calls wait:  hover one.
- A getter may wait too, with no new words:

  ```spell
  a game is an app
  	it has a score as a number
  	its "total" is
  		pause for 1 sec
  		return the score + 1
  	to go it
  		print the total
  	to draw it
  		<div>Total: {the total}</div>
  ```

  - A drawing shows `…` where the value goes, then fills it in, and the rest of the page keeps moving.
    A later change keeps the old value until the new one lands.
  - An `if` or an attribute has no spot for a `…`, so that whole thing shows one first.
    An app's whole drawing doing that hides the board until the first answer, so it warns on the program's console.
  - An action reading it waits for the answer, the newest:  a write just before it counts.
  - A getter follows its own members, however late it reads them.
    A member of something else, read after its first wait, isn't followed, and warns:  read it above the wait.
  - Python sends its page with its values, so no `…` shows there.
    A library's is a plain async getter, which code that imports it awaits.
- To not wait, say so, in JavaScript, TypeScript and Python alike:

  ```spell
  to deal in a burst
  	at the same time
  		move the first card to the pile
  		move the second card to the pile
  	meanwhile load the scores
  	print "dealt"
  ```

  - `at the same time:` runs each line at once, and carries on once they've all ended.
    - A failed line doesn't stop the others;  the failure comes out once they've ended.
    - A loop right in the block runs all its items at once.  One inside an `if` still runs one by one.
    - A local made in one line belongs to that line.
  - `meanwhile load the scores` starts it and carries on.
    A failure is said on the program's console, and people's clicks don't wait for it.
  - `load the scores without waiting` says the same, at the end of the line.
    It's for a call:  `set x to load the scores without waiting` is an error, as there'd be no value yet to set.
  - Spanish:  `al mismo tiempo:`, `mientras tanto`, `sin esperar`.
- A search in text ignores capitals:  `"Hello" includes "hello"`, and `starts with` and `ends with` the same.
  - `includes exactly` (`incluye exactamente`) counts them.  A list's items are always compared exactly.
- A toast is the one slow thing nothing waits for:  `notify "Bye" for 5 seconds` shows it and carries on.
  - `notify "Bye" for 5 seconds and wait` waits until it's gone, and holds clicks that long too (Spanish `y esperar`).
  - One that stays until it's closed can't be waited for:  `until clicked`, `with "Got it"`.
  - Your own actions always wait:  the caller decides, with `without waiting`.
- What a person starts runs one at a time:  a click, a key, a menu item, a drop.
  - The same action again, on the same thing, is ignored, so a double click on Deal deals once.
  - Another action waits its turn, and only the latest waits:  three clicks during a deal run the third.
  - A click a control inside handled is that control's alone, as a browser's nested controls are:  a row's or a cell's
    `onClick` doesn't run for a click on a link or a button in it (its own `onClick`, or one the browser follows), so
    the row's doesn't follow the link's and replace it.  A cell that's only focusable isn't a control.
  - What the program calls itself never waits in that line, so a deal can't wait for itself.
    Nor does a drag's move, a `while`, or what a drawing reads:  a click never waits behind a slow load.
  - One that fails says so on the program's console, and the next one runs.
  - Under an action, `a new one replaces the last one` makes the newest win:  the running one stops at its next wait,
    for a search as you type.
    Code can do the same with `core.cancelActions()`, which leaves what the action already wrote.
  - Each step of an action that waits shows as it happens.
    A step with no real pause doesn't paint:  the browser draws between timers, so use `pause for`.
- An action can be used above its definition, or from an earlier file:
  every action's first line is registered before the project's first line is read.
- An action of a template can DESCRIBE itself, in lines indented under it, before its steps:

  ```spell
  	to turn it over
  		shortcut meta+T
  		enabled when it is face down
  		undoable as "Turn Card"
  		set its direction to up
  ```

  - `shortcut` (once per key), `enabled when`, `selected when`, `undoable`, `icon`, `titled` and `a new one replaces the last one` are the lines it may have;
    `meta` is command on a Mac, control elsewhere.
  - Its title in menus, key tooltips and the Inspector is its words in Initial Caps:  `to turn it over` is Turn It Over.
  - `titled "Compile and Run"` says another, where its words aren't it;
    a fill-in follows the program, `titled "Duplicate [the project name]…"`.
  - Or its head line says it, its name in quotes:
    `to "compile and run" with title "Run", icon "play", shortcut "meta+R"`, and `undoable` too.
    The same action, whichever way it's said.
    - In another language:  its words there come from the program's names dictionary in that language,
      `spell translate`'s, written into a words file of titles (`Editor.es.js`), which a host hands the core
      (`core.useTitles()`).
  - They're the template's data, kept beside the class:
    `core.describeAction(Card, "turnOver", { title: "Turn It Over", shortcuts: ["meta+T"], ... })`,
    each condition a getter of its own, `turnOverIsEnabled`.
  - Its shortcut runs it while it's enabled, from the focused thing up to the app;
    run any way, an action `undoable as "Turn Card"` is one undo step, and the app's undo then reads `Undo Turn Card`.
  - A template's MENU lists its actions, and the app's own `undo` and `redo`, `"-"` a line between groups:

    ```spell
    solitaire is an app
    	its "game" menu has actions "deal", "-", "undo" and "redo"
    	its menu bar is "game menu"
    ```

    - Its name is its words and `menu`, `game menu`;  its title, with no `titled`, is its words, `game`.
    - The page draws it as the app's menu bar, as a toolbar (`<ui-toolbar menu="game menu" />`), and as a right
      click's menu (`context-menu="game menu"` on any element of a drawing), each item a `<ui-action>`.
    - One action alone is a button in a drawing, `<action "auto play"/>`:  its title, icon, key and enabled are
      the action's, live, and a click runs it;  every other attribute goes to the button (`icon-only` shows only its
      icon).
      In Spanish, `<acción "deshacer" solo-icono/>` takes Spell UI's Spanish names, as a Spanish `ui-*` tag does.
      The editor offers the action's names inside its quotes.
    - Inside a `<menu>`, an action is one of its rows instead, greyed and ticked as the action says, and a
      `<divider/>` a line between groups:  `<menu><action "deal"/><divider/><action "undo"/></menu>`.
    - A right click's menu can be written in the element it belongs to, its actions and dividers inside:

      ```spell
      <grid>
      	<context-menu>
      		<action "deal"/>
      		<divider/>
      		<action "undo"/>
      	</>
      </grid>
      ```
    - A menu may hold other menus, its sub-menus, after its actions, so a menu bar is a menu of menus;
      a menu's own title comes last, `titled "File"`:

      ```spell
      editor is an app
      	its "file" menu has actions "save" and "open" and menus "more examples", titled "File"
      	its "more examples" menu has its examples, each running "open (an example)"
      	its "bar" menu has menus "file" and "edit"
      	its menu bar is "bar menu"
      ```

    - The same menus, said the older way, each item quoted by its full name, sub-menus among the actions:
      `its "file menu" is a menu of "save", "-" and "more examples", titled "File"`.
    - A menu filled from a list, `each running`, has an item per thing in it, titled with its title (else its name),
      which runs the action with that thing.

### Calling your own TypeScript or Python:  `call native`

When Spell has no words for something, write it as a plain function in a code file beside your Spell,
and call it from an action with `call native`:

```spell
use copyText, shout from clipboard.ts

to copy (text as text) to the clipboard
	call native copyText with text

to shout (text as text)
	call native shout with text
```

```ts
// clipboard.ts, beside it
export async function copyText(text: string): Promise<void> { ... }
export function shout(text: string): string { return text.toUpperCase() }
```

- Add the code file to the project file's `imports` list, beside its Spell files:
  `{ path: "/clipboard.ts", active: true }`.
- Write one code file per language, the same name before the dot:
  - JavaScript and TypeScript:  `clipboard.ts` or `clipboard.js`
  - Python:  `clipboard.py`, its names in Python's style (`copy_text`)
- A `use` line at the top of the Spell file names the file each function comes from.
  `use all from clipboard.ts` takes every function in it.
- With no `use` line, Spell searches the listed code files from first to last, and takes the first match.
- A function that gives back a promise, or a Python `async def`, is waited for.
- A TypeScript or JavaScript code file may import other files by a relative path, beside it or in another project's
  folder (`import { measure } from "../shapes/measure.ts"`):  wherever it runs in a browser (the editor, the run page,
  a built site, VS Code), it's handed over bundled with them, its types taken out.
  - A package it imports by name (`@spell/core`) stays an import, which the runner resolves.
  - `spell run` runs it in node, where its imports resolve as they are;  a compile that writes it beside its program
    writes it bundled.
  - Python's code files import as Python does, from beside them.
  - The working example is the Greeter test project, bundled by [its tests](tests/spell/natives/NativeBundle.test.ts):
    [greeter.ts](tests/spell/natives/greeter/greeter.ts) imports its sibling and
    [measure.ts](tests/spell/natives/measure/measure.ts), from another folder.
- Spell stops before running, with an error that says how to fix it, when it finds:
  - a name no listed code file exports
  - a target with no file for it (a Python build with no `clipboard.py`)
  - `call native` outside an action's steps
  - a code file marked `only: "browser"` (one only a browser can run), when the program is built for Python
- **Its edge:**  the function is yours, so Spell can't check what it does;  it's checked only for its name.
- The working example is the Clipboard test project, run in both languages by [its tests](tests/spell/natives/NativeCode.test.ts):
  - its Spell file, [Clipboard.spell](tests/spell/natives/clipboard/Clipboard.spell)
  - its code files, [clipboard.ts](tests/spell/natives/clipboard/clipboard.ts) and [clipboard.py](tests/spell/natives/clipboard/clipboard.py)
- How it's read:  [`NativeCode`](src/spell/NativeCode.ts).

### Lists count from 1, and `where`

| Spell | JavaScript |
| --- | --- |
| `add thing to the start of my-list` | `core.prepend(myList, thing)` |
| `the first item of my-list` | `core.getItemAt(myList, 0)` |
| `remove item 4 of my-list` | `core.removeItemAt(myList, 3)` |
| `the number of items in my-list where its id > 1` | `core.itemCountOf(core.filter(myList, (item) => item.id > 1))` |
| `return tasks in its tasks where it is active` | `return core.filter(this.tasks, (task) => task.isActive)` |
| `every task where it is active` | `core.filter(core.everyThing(Task), (task) => task.isActive)` |
| `every task in its tasks where it is active` | `core.filter(this.tasks, (task) => task.isActive)` |
| `the first 3 tasks in its tasks where it is active` | `core.rangeStartingAt(core.filter(this.tasks, (task) => task.isActive), 0, 3)` |
| `every task, sorted by its title` | `core.sortedBy(core.everyThing(Task), (item) => item.title)` |
| `every message, sorted by its sent, newest first` | `core.sortedBy(core.everyThing(Message), (item) => core.descending(item.sent))` |
| `move card to tableau` | `core.move(card, tableau)` |
| `a card belongs to one pile` | `Pile.exclusive = true`, and a `pile` getter on the card |

- Positions count from 1, as people count:
  the compiler turns them into the target's own ([README-core](README-core.md#positions-count-from-1)).
- A project whose project file says `"listsStartAt": 0` counts from 0 instead:  the frozen `lists-from-zero`.
- `every` and `the first N` read a list's items as they read a type's, after `in`, with or without a `where`:
  `every task in its tasks`, `the first 6 properties in mains`.  The word names what the list holds:
  `every recipe in its tasks` is an error saying it holds tasks.  `every collection in family cookbook where ...` too.
- `a card belongs to one pile` makes piles exclusive:  adding a card to one takes it out of the last.
- A list's starting items go one to a line, under a line ending in `:`, each starting `- `
  ([PARSING](src/spell/PARSING.md#dashed-lists--its-sizes-is-a-list-of-numbers-then---25-spdashedlist)):

  | Spell | JavaScript |
  | --- | --- |
  | `its "sizes" is a list of numbers:` then `- 25`, `- 50` | `new List({ instanceType: "number", items: [25, 50] })` |
  | `its "columns" is a list of table columns:` then `- property = "name", title = "Name"` | `items: [new TableColumn({ property: "name", title: "Name" })]` |
  | `set the sizes to:` then `- 25` | `this.sizes = [25]` |

  A plain value's `[25, 50]` stays;  a bracketed list of `(a new ... with ...)` is an old form (`bracketed-things`,
  Spell 0.11.0), rewritten one to a line.

### Numbers with units

A property can say what it measures, and Spell converts it.
The kinds of measure are dimensions, and their units are written in Spell.

```spell
a person is a thing
	its "height" is a length in cm
	its "mass" is a weight in kg

print the person's height in feet and inches
print 2' 3 1/2" in cm
```

| Spell | JavaScript |
| --- | --- |
| `its height in feet` | `core.convertMeasure(this.height, "Length", "centimeter", "foot")` |
| `its height in feet and inches` | `core.measureText(this.height, "Length", "centimeter", ["foot", "inch"])` |
| `5 ft 8 in in cm` | `core.convertMeasure(68, "Length", "inch", "centimeter")` |

- The value stays a plain number in its stored unit, so saved data and places don't change.
- One unit gives a number;  several give the measure written for people, `5 ft 8 in`.
- A written measure is a number and its unit, as people write it:  `172 cm`, `5 ft 8 in`, `2' 3 1/2"`, `100 °C`.
  - `'` and `"` are feet and inches only straight after a number.
- Six dimensions are built in:  length, weight, temperature, volume, speed, and proportion, a part of a whole.
  Their units are in the core's `dimensions/dimensions.spell`, and its Spanish twin.
- A percent is a proportion, kept as its fraction:  `18%` (`18 percent`, Spanish `18 por ciento`) is `0.18`.
  - So `the bill * the tip` is the tip, with no `/ 100`, as a spreadsheet keeps a percent.
  - `its "tip" is a percent` declares one;  `its tip in percent` is `18`.
  - Shown with its % sign the reader's way:  `18%`, Spanish `18 %`;  `<input type="percent">` edits it as `18`.
- A program declares its own the same way:

  ```spell
  data size is a dimension
  	its base is "byte", aka "B"
  	one "kilobyte", aka "KB", is 1000 B
  ```

  - Each unit is said in a unit named above it.
    One that doesn't start at the same place says where it does:  `one "fahrenheit", aka "°F", is 5/9 °C, starting at 32`.
- A unit of another dimension is an error naming both:  `its height in kg`.

### Asking the person:  `prompt` and `choose`

A program asks with a dialog, HyperTalk's way:
what the person typed or picked is `it`, and the button that closed the dialog is `the result`, `ok` or `cancel`.

```spell
choose a card from the cards with prompt "Which card?"
if the result is ok, turn it over
```

- `prompt "Your name?"`:  `it` is the text typed.
- `choose a card from the cards`:  `it` is the card picked;  each row shows its title, label or name.
  - `choose one of ["easy", "medium", "hard"]`:  a list of words.
  - From a record, its keys are the rows, and `it` is the value under the key picked.
  - A kind's own values need no `from`:  `choose a card suit`.
  - `choose a color`:  Spell UI's 13 colors, each a chip beside its name;  `it` is its name, `red`.
  - Several:  `choose cards`, `choose many cards`, `choose up to 2 cards`, `choose between 2 and 4 cards`;
    `it` is a list.
  - Up to 20 rows are buttons;  more, a list with a search box.
    `, showing 10 at a time` sets how many rows show before it scrolls.
  - An empty list asks nothing:  `the result` is `cancel`.
- In Spanish:  `elegir una carta de las cartas con el mensaje "¿Qué carta?", mostrando 10 a la vez`.

### Drawing

A view is a web component of its own, with its own styles:
the card at the top draws as `<solitaire-card>`.
A project's stylesheet reaches inside it too, so `.card .title` styles what the card draws.

```spell
a "tableau" is a pile
	<css>
		::slotted(:not(:last-child)) {
			height: 2.6rem;
			overflow: hidden;
		}
	</css>
```

_Solitaire's tableau as it was once written, its rules and its other styles left out:
each card in the column but the last shows only its top.  Today [its styles.css](https://github.com/spell-app/spell/blob/main/app/spaces/@spell/examples/Solitaire/styles.css) lays the piles out._

```js
export class Tableau extends Pile {
  static elementTag = core.defineElement(this, "Solitaire")
  static css = css`...`
```

- A tag's name is its app's, then its template's:  the tableau is `<solitaire-tableau>`.
- `to draw it` returns markup, with Spell inside its braces:
  `<text color={its color}>{its picture}</text>`, the front of
  [Solitaire's Card.spell](https://github.com/spell-app/spell/blob/main/app/spaces/@spell/examples/Solitaire/Card.spell).
  - A click on the card is its own handler there, `<on click>`, whose body is `play it`.
- The element's attributes are its card's properties, and its methods call its card's:
  the TypeScript target writes that element out as a class, `CardElement`
  ([README-targets](README-targets.md#the-card-line-by-line)).
- `draw each card in the deck` draws each in turn:  `core.drawItems(deck)`.
- A view drawing one element sits in the layout around it as if that element were written there:
  `<space width="50%" />` in a view, in a row, is half the row.
  - An `<if>` / `<otherwise>` adds no box of its own, so the same holds through one.
  - A view that keeps a box of its own (it draws several elements, or can be dragged or selected) shares a row it's in:
    it grows to the room the rest of the row leaves, so `width="50%"` inside it is half of that room.
- A thing has ONE drawing, its `to draw it`:  a card face down checks its own direction there,
  in the two sided view it's built on ([Solitaire's Card.spell](https://github.com/spell-app/spell/blob/main/app/spaces/@spell/examples/Solitaire/Card.spell), below).
  - In an outline, `to "draw it":` takes markup as its body, no `return` needed;
    `to draw it:` unquoted takes a method's body, which returns it.
  - In that body, a line of markup IS what it draws, with no `return`:  the lines around it pick which,
    `if it is face up`, then markup, `otherwise`, then other markup.
  - Several such lines draw all of them, in order;  so does a loop, one each time round:
    `<ui-text>Scores</ui-text>`, then `for score in its scores` with `<ui-text>{the score}</ui-text>` under it.
- A view's tag names the thing it draws by its quoted word, its id:  `<tableau "T1"/>` ~== `<tableau id="T1"/>`.
  - A view whose type declares a title, `its "title" is text`, takes its quoted word as that instead:
    `<data-explorer "Recipes API"/>` ~== `<data-explorer title="Recipes API"/>`.  A word naming a thing the page has
    too is warned about;  the view declared further down is an error saying to write `title="..."`.
- A view can have SLOTS, named drawings it places:
  - `it has slots "front" and "back"` names them;  `to draw its front:` draws one, `drawFront()`
    (Spanish:  `tiene las ranuras "frente" y "dorso"`)
  - `draw its front` places it, on a line of its own or inside markup:  `<div>{draw its front}</div>`
  - the slot's drawing carries its name for CSS, `part="front"`, so a page can style it with `::part(front)`
  - where the view is drawn, a slot can be filled from outside, the web's way:
    `<solitaire-card><ui-text in="front">Ace</ui-text></solitaire-card>` (`in=` is Spell's word for `slot=`;
    with its bare name, `<card><text slot="front">Ace</text></card>`)
    - that card shows the filling in place of its front;  every other card draws its own
    - a placed slot compiles to the web's `<slot name="front">`, holding its own drawing
  - the old `it has parts ...` still reads, as an error naming `slots`;  `spell lint --fix` writes it
- `a card is a two sided view` gives the card a front and a back:
  - its direction, `down` or `up` (a new one starts face down), `it is face up`, `it is face down`
  - `turn it face up`, `turn it face down`, `turn it over`
  - a drawing of both its sides, back to back:  its front face up, its back face down, turning over in 3D as its
    direction changes (its own `<css>`;  `--spell-turn-perspective` sets how deep, `--spell-turn-time` how long)
  - So the card says only `to draw its front:` and `to draw its back:`.
    In Spanish:  `una carta es una vista reversible`, `para dibujar su frente`, `voltear la carta`.
  - A two sided view is written in Spell itself, and compiled once into the runtime's `TwoSidedView`:
    [TwoSidedView.spell](src/core/templates/TwoSidedView.spell).
    The card compiles to just its own two drawings, `class Card extends TwoSidedView`.
- A viewable list has three:
  - its `to draw it` is the WRAPPER around its items, by default nothing but the place they show
  - its `to draw each item` is the wrapper each item is drawn in, by default just the item's own drawing:
    `core.drawItems()` draws each item with it, `drawEachItem(item)`
  - its `to draw its placeholder` is what it shows while it's empty, by default nothing:
    `drawItsPlaceholder()`, e.g. a stock pile's face-down card (Spanish:  `para dibujar su marcador`)
- A viewable list's element numbers its items for CSS:  each one's `--index`, from 0, and its own `--count`,
  so a pile can lay its cards out with no code
  ([Solitaire's styles.css](https://github.com/spell-app/spell/blob/main/app/spaces/@spell/examples/Solitaire/styles.css)).
- A thing that moves from one list to another glides there on the page.
- A viewable list's wrapper may have named places a child can fill,
  `<children name="header"/>`, filled by a child written `<h3 in="header">`.
- A chart is one line, its kind first, then the list, then what each bar or point shows:
  `{draw a bar chart of the sales with the total of amount for each region}`
  ([the Sales Charts example](https://github.com/spell-app/spell/blob/main/app/spaces/@spell/examples/SalesCharts/SalesCharts.spell)).
  - It compiles to a `<ui-chart>` and its description, Observable Plot's JSON:  the same chart a page writes by hand.
  - `draw a chart of the sales`, with nothing more, picks one:  a number column added up for each category.
  - A detailed chart is a kind of chart, written once and fed any list:  `a sales report is a chart`.
    - Its lines are its layers and its reference lines:
      `stacked bars with the total of amount for each month`, `a dashed line at 30000`.
    - Its axes and small charts too:  `its y axis shows money`, `one chart for each year`.
    - Then `draw a sales report of the sales` draws it
      ([its Charts.spell](https://github.com/spell-app/spell/blob/main/app/spaces/@spell/examples/SalesCharts/Charts.spell)).
  - A sparkline is a word-sized line of numbers in a sentence:
    - a list each thing has:  `draw a sparkline of its weekly visits`
    - one number from each thing:  `draw a sparkline of the sales with the amount of each`
    - a table column of them, every row on one range:  `its weekly visits are shown as a sparkline`
  - In Spanish:  `dibujar un gráfico de barras de ventas con el total de importe para cada mes`.
  - Not yet:  a one-off chart (`monthly sales is a bar chart`) is refused;  a chart can be a kind, not a single thing.
- An app says how its widgets look by default in a `<ui-defaults>` block, at a file's top:
  one sample tag per widget, each attribute a default.

  ```spell
  <ui-defaults>
    <ui-button appearance="pill"/>
    <ui-segment appearance="raised"/>
  </ui-defaults>
  ```

  - Every button the app draws is a pill, unless it says otherwise:  `<ui-button appearance="basic">` stays basic.
  - Any attribute but what a widget shows (`label`, `value`, `text`);
    a widget, attribute or value Spell UI doesn't have is an error naming what it takes.
  - A Spanish file writes Spell UI's Spanish words, `<es-boton apariencia="píldora"/>`:
    it compiles to the English ones, `core.useDefaults("/Tema.es.spell", { "ui-button": { appearance: "pill" } })`.
  - `<ui-defaults source="@spell/library/theme/ui-defaults.spell"/>` takes another project's file of them,
    that project in your project file's imports.
  - The app's element hands them to everything drawn inside it, as `<ui-root defaults>` does;
    the editor's Inspector says "From ui-defaults" on a value that came from them, naming the file.
- `open printing` opens the browser's Print dialog for the app alone, HyperTalk's words:
  `<ui-button onClick={open printing}>Print</ui-button>`, or a step in an action (Spanish:  `abrir impresión`).
  - The editor and its toolbars and side bars around the app are left out, in the editor and in a tab of its own.
  - What the app prints is up to its own styles:  `@media print { ui-toolbar { display: none } }` leaves its toolbar out.
  - `print` is something else:  it writes on the program's console.

### Events

A thing hears an event when its handler says so, and sends one with `send`:

| Spell | JavaScript |
| --- | --- |
| `on mouse down:` in a card's outline | `onMouseDown(event) { ... }`, a method of `Card` |
| `when flipped:` | `onFlipped(event) { ... }`:  `when` and `on` say the same |
| `send flipped to the card with side = 1` | `send(card, "flipped", { side: 1 })` |
| `send closing`, in a handler | `if ((await send(this, "closing", {}, this)).canceled) return` |
| `trigger card-click` | `trigger("card-click")`:  to every `on card-click` in the program, the app's and pages' own too |

- `send` goes to ONE thing, and up its chain until a handler takes it:
  - the thing itself
  - then the list holding it (`a card belongs to one pile`:  its pile)
  - then the app
  - then the program's `on <event>` listeners
  - Nobody takes it:  it's dropped, silently.
- A handler that runs takes the event:  a card's `on mouse down:` runs, its pile's doesn't.
  - `pass event` (or `pass mouse down`) hands it on up the chain.
- An event whose name is still happening (`closing`, `dropping`;  Spanish `cerrando`) can be cancelled.
  - `cancel event` in its handler, and the sender stops:  `send closing` returns from the step that sent it.
  - Its finished half, `closed`, is what happened, and can't be.
- What comes with it is named in the handler:  `send flipped with side = 1` is read as `side` in `when flipped:`.
  - `target`:  the thing whose handler is running;  `the original target`:  the thing it was sent to;
    `sender`:  the thing that sent it.
  - A card's press passed up to its pile:  in the pile's handler, `target` is the pile, `the original target` the card.
- `while the mouse is down:` holds while it's true, and is put back after:
  every property its steps set returns to what it was as the mouse goes up.
  - `while the mouse is over it:` likewise, as the mouse comes and goes.
- The mouse and the keys can be read anywhere, a handler's step or not, as they are at that moment:
  - `the shift key is down`, `the meta key` (command on a Mac, control elsewhere), `the option key`,
    `the control key`
  - `the mouse is down` (the left button), `the right button`, `the center button`, `the mouse is still down`
    (held a second, barely moving)
  - `space is down`, `the escape key is down`, `the up arrow is down` ...
  - `the thing under the mouse`;  `the focused thing`, the one being typed in;  `the selected text`
  - `the mouse x`, `the mouse y`, `the mouse location`:  in the program's own pixels, from its top left, whatever the
    page's zoom
- The browser's other live values read the same way, and a drawing that shows one keeps itself up to date
  (epic `solid-2-final` P35;  the core's `screen`, `clock` and `device`):
  - the window:  `the window width`, `the window height` (the page's own area, without the browser's bars),
    `the screen is small` (or `medium`, `large`:  Spell UI's sizes), `the window is scrolled down`,
    `the window scroll` (how far down, in pixels, 0 at the top;  `the scroll position` too), `the window scroll x`,
    `the app is full screen`
  - the person's settings:  `dark mode is on`, `light mode is on`, `reduce motion is on`
  - `the browser tab is hidden`, and `when the browser tab is hidden:` as it happens;
    `when the browser tab is shown:` as the person comes back to it
  - a thing's drawing:  `its visible width`, `its visible height`;  in its outline, `- when it comes on screen:`,
    `- when it goes off screen:`
  - the device:  `the device is online` (or `offline`), `the device is a phone` (or `a tablet`, `a computer`),
    `the current location` (the browser asks the person the first time) and its parts,
    `the latitude of the current location`, `the longitude of ...`, `the accuracy of ...` (in meters),
    `the battery level`, `the battery is charging`, `the network is slow` (the last three only in Chrome and Edge)
  - the microphone:  `the microphone level`, how loud it is now, 0 to 100 (the browser asks the person the first time)
  - the clock:  `now`, `the time`, `the date` and `as a duration` keep themselves right where they're drawn,
    redrawing as often as what they show changes:  `{now as a short time}` each minute, `{now as a long time}` each
    second, "5 minutes ago" as it becomes 6
  - `when the app is idle for 5 minutes:`, any duration:  once each time the person touches nothing that long
  - A program's own variable or property of the same words wins, with a warning (S131).
- A program repeats steps with `every`, its steps under it:  in a type's outline, for each of its things;
  at a file's top, for the whole program, from when it starts (epic `solid-2-final` P35, Q42).
  - How often is any duration:  `every 2 seconds`, `every minute`, `every 1 minute 30 seconds`.
  - It stops when the program ends, or as its line says:  `until its end` (a moment, read before each run),
    `10 times`, or `while the game is running`, read before each run:  the first time it's false, it stops for good.
  - Named, it stops from anywhere:  `every 2 seconds, called "polling"`, then `stop "polling"`.
    A sound or video of the same name keeps playing then, and the console says which stopped.
- The camera and the microphone, which the browser asks the person about the first time (Q42):
  - `<video source="camera" />` draws the camera's live picture;  `show the camera` opens it in a window over the
    program.  The camera is on only while one of them shows it.
  - `use the front camera`, `use the back camera`, `use the camera "FaceTime HD"`:  which one, from then on.
    None said, the device's first;  a name it doesn't have shows a notice, and the first.
  - `record from the microphone for 5 seconds` gives the sound it heard as `it`, to play or keep;
    `stop recording` ends it sooner.  `set the microphone to "AirPods"` picks which, as the camera's line does.
- The browser does a few things for a program, as the person clicks or presses a key:
  `go full screen`, `exit full screen`, `copy its link to the clipboard`, `share its link titled "Soup"` (the device's
  own Share menu, or a copy where there's none), `send a system notification "Timer done"` (the system's own, seen
  even when the tab is hidden;  `notify` shows one inside the program).
- `save the report as a file named "parts.csv"` (Spanish `guardar el informe como un archivo llamado "parts.csv"`)
  hands the person a file the page made itself, in the browser's Downloads folder, as any download;  nothing is sent
  to a server.
  - The text is any value, said as a drawing says it;  always UTF-8, typed by the name's ending:  `.csv` `text/csv`
    (starting with a byte-order mark, so a spreadsheet reads its accents right), `.json` `application/json`, any other
    `text/plain`.
  - The name is kept as written.  The console says what it couldn't do as asked:  no name, or no browser page
    (nothing saved);  a folder in the name (saved under its last part, as browsers do);  a name with no ending
    (saved as plain text).
- `trigger` and `fire` stay what they were:  to every listener, no chain, nothing to cancel.
  - The app and each page hear it too, by their own handler:  a page's `<on fizz>` hears `trigger fizz`,
    with no `on fizz:` at a file's top (FizzBuzz's explainer).
  - Any other thing doesn't:  `send` an event to it.
  `card click` and `card-click` name the same event, and `with card = 1` hands the listener a property
  ([README-parser](README-parser.md#one-line-six-stages) follows `fire event card click with card = 1` through every
  stage of the parse).
- `it sends "flipped" with side as a direction` says an event a template's things send, and what comes with it:
  `core.describeEvent(Card, "flipped", { params: { side: "Direction" } })`.

<details>
<summary>Every event a thing hears</summary>

| Event | When it's sent | Who gets it first | Can be cancelled | What comes with it |
| --- | --- | --- | --- | --- |
| `click` | a click on the thing's view | the innermost thing under the mouse, then up its chain | no | |
| `double click` | a double click | the same | no | |
| `right click` | a right click | the same | no | |
| `long press` | a finger held still on the view, half a second;  with no mouse (a phone, a tablet) it's a `right click` too, unless something takes it | the same | no | |
| `center click` | a click of the center button | the same | no | |
| `mouse down`, `mouse up` | a button pressed, let go | the same | no | |
| `mouse enter`, `mouse leave` | the mouse comes onto the view, leaves it | the thing, then up its chain | no | |
| `mouse still down` | held a second, moving 4 pixels at most | the thing pressed, then up its chain | no | |
| `key down` | a key pressed | the thing whose view has the focus, then up its chain;  else the app | no | `key`:  its name, `a`, `enter`, `arrowup` |
| `a card is dragged over it`, `dragged out of it` | a drag comes onto a list's view, leaves it | the list | no | the card |
| `a card is dropped on it` | the drop | the list | no | the card |
| `created` | a thing is made | the new thing:  `when creating a card:` is its creation hook, not an event | no | |
| one a template declares, `flipped` | `send flipped` | the thing it's sent to, then up its chain | when its name is still happening (`closing`) | what the template says (`side`) |
| one the program triggers, `card-click` | `trigger card-click` | the app's and every page's own handler, then every `on card-click` | no | its `with` properties |

- The mouse's events come from the browser's own, `click` to `mouseleave`;  the view's element sends each once,
  from the innermost thing, and never for a press in a control inside the view.
- The page's mouse and key events have English names only, so far;  Spanish says some with a passive `cuando`:
  `cuando se pulsa con el botón derecho` is `right click`, `cuando se mantiene pulsada` is `long press`.

</details>

### Sounds and videos

A page or the app names a sound or a video once, and plays it by that name from anywhere while it's showing.

| Spell | JavaScript |
| --- | --- |
| `sound "card slide" is at "sounds/slide.mp3"`, in the app | `this.declareProp("cardSlide", { init: () => core.media("sound", "sounds/slide.mp3", "card slide"), early: true })` |
| `its "intro" is a video at "intro.mp4"` | the same, a video |
| `<video "intro" source="intro.mp4" />`, in its drawing | the same, and drawn right there |
| `play the card slide sound at double speed` | `core.play(core.mediaNamed("card slide", "sound"), { speed: 2 })` |
| `play the "intro" video from 0:30 in a new window and wait` | `await core.play(core.mediaNamed("intro", "video"), { from: 30, where: "window" })` |
| `if the "intro" video is playing` | `if (core.isPlaying(core.mediaNamed("intro", "video")))` |
| `when the "intro" video ends` | `onIntroVideoEnds(event) { ... }` |

- `video` and `movie` are one word;  Spanish says `sonido`, `vídeo` (or `video`) and `película`.
- The name becomes a property of the page or app, so `play its card slide` works too.
- Four ways to play one:  `play sound "card slide"`, `play the "card slide" sound`, the same without quotes when the
  words are one of the names, and `play "card slide"` alone, which looks for the name first, then plays the file at
  that address.
  - A name that starts with one of the program's own words (`card`, `pile`) needs its quotes.
- After what it plays, each optional, in this order:
  - speed:  `at 1.5x`, `at half speed`, `at double speed`
  - where to start:  `from 0:30`, in minutes and seconds
  - volume:  `at 50% volume`, `quietly`, `muted`
  - looping:  `over and over`, `looping`
  - where a video plays:  `in a new window`, `full screen`
  - `and wait`:  the next line runs once it ends
- A video plays where the page draws it, if it does;  otherwise in a new window.
  - `in a new window` always opens one:  a see-through framed window on a desktop, full screen on a phone, with the
    video's controls.  Closing it stops the video;  the video ending closes it.
  - `full screen` plays it full screen, on a desktop too.
- `stop sound "card slide"`, `pause video "intro"`, `resume video "intro"`, `stop all sounds`, `stop all videos`.
- `the "intro" video is done`, `the length of the "intro" video`, a duration:  `... as a duration` says `2 minutes`.
- Each one sends events as it plays, so a program can build its own player:  `when the "intro" video ends`,
  `... starts playing`, `... pauses`;  `on intro video ends` hears the same.
  - Everyone hears them, as `trigger` sends:  the app and each page by its own handler, then the program's listeners.
- Spanish, the same lines its own way:  `sonido "deslizar" está en "..."`, `reproducir el vídeo "intro" a 1.5x en una ventana nueva y esperar`,
  `pausar el vídeo "intro"`, `parar todos los sonidos`, `si el vídeo "intro" está sonando`, `cuando el vídeo "intro" termina`.
- A program compiled to Python plays sounds too:  its page plays each one as the program asks.
- While a test runs, nothing plays:  Counter's `to test counting` counts up twice as the program loads.

#### Built-in sounds

`play "click"` plays one of Spell's 139 built-in sounds, by its name, when the program has no sound of that name.
- Names are plain words (`"card slide"`, `"win"`), each with a Spanish one too:  `reproducir "deslizar carta"`.
- A name Spell has no sound for plays nothing, and the program's console says so.
- The editor lists the names as you type `play "`;  its first row, "Pick a sound…", opens the sound picker,
  where ▶ plays each one before you pick it.
- The examples that play them:  Solitaire and Solitario, Checkers, Counter, Calculator and Calculadora.
- They're Ogg files, which Safari plays only from version 18.4.
- They're [Kenney](https://kenney.nl)'s, from seven of his free packs, CC0:
  [Spell UI's runtime page](https://github.com/spell-app/spell/blob/main/ui/README-runtime.md#sounds) says more.

### Tours

A page's tour, Spell UI's `<ui-tour>`, walks a person through a feature one step at a time;  these lines drive it.

| Spell | JavaScript |
| --- | --- |
| `start tour "first game"`, `start the "first game" tour` | `core.startTour("first game")` |
| `start tour "first game" at step 3`, `start the "first game" tour at step "drag"` | `core.startTour("first game", 3)` |
| `stop tour`, `stop the tour` | `core.stopTour()` |
| `show step 3`, `show the tour step 3`, `show step "drag"` | `core.showTourStep(3)`, `core.showTourStep("drag")` |
| `go to the next step`, `show the next step of the tour` | `core.nextTourStep()` |
| `go back a step` | `core.previousTourStep()` |

- The quoted name is the tour's:  `start the "first game" tour` never reads as a property.
- "The tour" is always the tour showing now:  `stop the tour` beats an action of the program's named `tour`.
- A bare `go back` is not a step back.
- Each line works in a handler too:  `<ui-button onClick={go to the next step}>Next</ui-button>`.
- No tours on the page, or none of that name:  the program's console says so, and the program goes on.
- The tour itself is written in the page's HTML, as a `<ui-tour>`, for now.
- Spanish:  `empieza el recorrido "primera partida"`, `... en el paso 3`, `para el recorrido`, `muestra el paso 3`,
  `ve al siguiente paso`, `retrocede un paso`.
- A program compiled to Python doesn't drive tours yet.

### Driving the Spell editor

Lines that make the Spell editor itself do something, so a button, a help page or a tour can switch modes, inspect a
view or show a panel:  each compiles to `core.driveEditor(...)`, which the editor does.

| Spell | JavaScript |
| --- | --- |
| `switch the editor to edit mode`, `... run mode`, `... site mode`, `... the design tab` | `core.driveEditor("switchTo", "edit")` |
| `switch the editor back` | `core.driveEditor("switchBack")` |
| `start inspecting`, `stop inspecting` | `core.driveEditor("startInspecting")` |
| `inspect the stock`, `inspect the stock and the discards` | `core.driveEditor("inspect", [this.stock, this.discards])` |
| `show the stock in the code editor`, `show the stock in the editor anatomy` | `core.driveEditor("showInCode", this.stock)` |
| `show the editor anatomy as outlines` | `core.driveEditor("showAnatomyAs", "outlines")` |
| `show the editor inspector`, `hide ...`, `toggle ...` | `core.driveEditor("show", "inspector")` |
| `open "Card.spell"`, `open "Card.spell" at line 12` | `core.driveEditor("open", "Card.spell", 12)` |
| `find "pile" in the code`, `find "pile" in file "Card.spell"` | `core.driveEditor("find", "pile")` |
| `save the editor draft`, `discard the editor draft` | `core.driveEditor("saveDraft")` |
| `make a new file`, `... app`, `... project`;  `make a property editor for Card` | `core.driveEditor("makeNew", "file")` |
| `restart the app`, `reset the app`, `run the project tests`, `clear the editor console` | `core.driveEditor("restartApp")` |
| `start debugging`, `stop debugging`, `add a breakpoint at line 12 of "Card.spell"` | `core.driveEditor("startDebugging")` |
| `step over in the debugger`, `step into ...`, `step out ...`, `continue in the debugger` | `core.driveEditor("step", "over")` |
| `explain lines 3 to 8 of "Card.spell"`, `explain the stock` | `core.driveEditor("explainLines", 3, 8, "Card.spell")` |
| `go to the editor home`, `show the editor project settings`, `show the editor project versions` | `core.driveEditor("goHome")` |
| `chat with the agent about how scoring works` | `core.driveEditor("chatWithAgent", "how scoring works")` |
| `start the editor "design" tour` | `core.driveEditor("startEditorTour", "design")` |

- What `show`, `hide` and `toggle` take, each after "the editor":  `inspector`, `code panel`, `compiled panel`,
  `program panel`, `console`, `view tree`, `view reference`, `add palette`, `line numbers`, `anatomy`,
  `keyboard shortcuts`, `help`, `tours menu`;  and the Inspector's cards, `properties panel`, `views panel`, and
  `the inspector code panel`.
  - `show` never hides, and `hide` never shows;  `toggle` does whichever it isn't.
- "The editor" is part of the words, "the" before it optional:  `switch editor to edit mode`, never `switch to edit mode`.
- Its events, after `when` or `after`, compile to `core.whenEditor(...)`:

  | Spell | JavaScript |
  | --- | --- |
  | `when entering edit mode`, `when exiting run mode` | `core.whenEditor("entering", () => ..., "edit")` |
  | `when inspecting starts`, `when inspecting stops`, `when inspecting the stock` | `core.whenEditor("inspectingStarts", () => ...)` |
  | `when showing the editor inspector`, `when hiding ...` | `core.whenEditor("showing", () => ..., "inspector")` |
  | `when opening "Card.spell"` | `core.whenEditor("opening", () => ..., "Card.spell")` |
  | `after compiling the app`, `after restarting the app`, `when pausing at a breakpoint` | `core.whenEditor("compiling", () => ...)` |

  - A toggle sends the show or the hide it did, and so does a click on the editor's own buttons.
- Who may use them:
  - the editor's own Spell (its help and tours):  all of them
  - an app's own Spell:  only the ones that show something, and only in the 10 seconds after a click or a key press
    in the app;  so a button that loads a file, then opens it, still counts as the click
  - what changes work (save, discard, make, restart, debug ...) stays the editor's own;  an app asking says why on its
    console
  - outside the editor (a published app), they do nothing, quietly
- The app's own reading wins where the words clash:  `start solitaire`, `stop "polling"`, `save its recipe`,
  `clear its discards`, a site's page called "editor help", and an action of the app's own named `stop inspecting`
  read as they did before.
- The editor's menus run the same commands:  View › Switch to Edit Mode is `switch the editor to edit mode`.
- Spanish:  `cambia el editor al modo de edición`, `empieza a inspeccionar`, `inspecciona la pila`,
  `muestra el inspector del editor`, `abre "Carta.spell" en la línea 12`, `al entrar en el modo de edición`.
- A program compiled to Python doesn't drive the editor:  it runs in none.

### Tests, in English

`to test ...` is a test, and each `expect ... to be ...` one check in it:

```spell
to test card setup
	the card is a new card whose rank is queen, suit is spades and direction is up
	expect the rank of the card to be queen
	expect the color of the card to be black
	expect the card is face up to be yes
```

_The first checks of a card test, in the sentence style:  `expect ... to be ...`, a few left out._

```js
export function testCardSetup() {
  return core.test("test card setup", function testCardSetup() {
    // ...
    const card = new Card({
      rank: "queen",
      suit: "spades",
      direction: "up"
    })
    // ...
    core.expect(card.rank, `the rank of the card`, "queen", `queen`)
    core.expect(card.color, `the color of the card`, "black", `black`)
    core.expect(card.isFaceUp, `the card is face up`, true, `yes`)
```

- Each check keeps its words, so a failure says in English what was wrong, as the alias edge above showed.
- In a template's outline, `to test card setup:` tests that template:  a test like any other, starting with a new
  one of it as its `it`, `const it = new Card()`.
- A program runs its own tests the first time it loads, and never on a hot reload:
  `if (!core.isCarryingOver) testCardSetup()`.
- `spell test` runs them.
  On a copy of the Solitaire example (a compile writes beside a project's source):

```sh
cp -R ~/www/spell/app/spaces/@spell/examples/Solitaire try/
cd try
spell test ./Solitaire
```

<details>
<summary>What it printed</summary>

```text
✓ Compiling @local/try/Solitaire
✓ test card setup  (19 checks)
✓ test a new deck  (5 checks)
✓ test piles  (8 checks)
✓ test the moves  (11 checks)

4 passed
```

</details>

- A warning is something the program should say;  it never stops a line compiling, and never counts as an error.

### Ids, names and addresses

Every thing has an `id`, built in:  nobody declares it.

| Spell | JavaScript |
| --- | --- |
| `bob is a new person whose name is "bob"` | `export const bob = new Person({ name: "bob" })` |
| `matt = a new person with id = "matt", name = "Matt"` | `export const matt = new Person({ id: "matt", name: "Matt" })` |
| `a person is saved in its own file` | `Person.savedInFile = true` |
| `a dated-event is saved inline` | `DatedEvent.savedInline = true` |

- A thing saves as readable JSON, its type first:
  the format is the runtime's ([README-core](README-core.md#the-pieces--one-object-built-as-it-loads), "JSON").
- Saved in its own file, each person is a file of their own;
  saved inline, a small thing stays inside what holds it ([people](https://github.com/spell-app/spell/blob/main/app/spaces/@spell/test/people/People.spell)).

One thing of a running program is named by its template, then its name or its place:

| | By name | By place |
| --- | --- | --- |
| In text | `Tableau#T1` | `Tableau#1` |
| In Spell | `print the name of tableau T1` | `print the name of the first tableau` |
| Compiled | `core.thingNamed(Tableau, "T1")?.name` | `core.thingAtPlace(Tableau, 1)?.name` |

- From [thing-references](https://github.com/spell-app/spell/blob/main/app/spaces/@spell/test/thing-references/ThingReferences.spell),
  which also names two tableaus `T1`:  a reference to `T1` warns, and finds the first.

A project, and each file in it, has an ADDRESS:  a group, then the project, then the file.

```text
@spell/examples/Solitaire/Solitaire.spell

@spell/examples                       the group:  its space, then its short name, examples
@spell                                the space:  an org, or a person at one, as in owen@spell
@spell/examples/Solitaire             the project's address:  its name is ONE part, with no dot
/Solitaire.spell                     the file in it:  every file's name has a dot
/assets/                              a folder in it:  a slash at the end
```

- The groups (`@spell/examples`, `@spell/library`, `@spell/test`) are spell-app's spaces',
  which tells Spell where each one's folder is ([README-spaces](https://github.com/spell-app/spell/blob/main/app/README-spaces.md)).
- A project outside every group is `@local/<folders>`:  the card above, compiled in `try/`, was `@local/try/solitaire`.

### Sites:  pages at addresses

A SITE lists a program's pages, each at an address, and the dialogs and sidebars any page can open.
The pages never name their addresses:  the site does, so a page moves without its file changing.

```spell
galaxy guide is a site at "owen@spell/galaxy"
	it has a films page at "/films", named "Films"
		it has a film page at "/films/:film"
	it has a settings dialog
	it has a person sidebar
	it has a not found page
```

- `:film` is the film page's own property (`it has a film`):  the address fills it with that film.
- `:section?` may be left out, as Express writes it:  `it has a settings page at "/settings/:section?"`.
  - `/settings` opens the page with its `section` at its starting value (what the page gives it, else empty);
    `/settings/billing` with it `"billing"`.  Several may follow one another, `"/library/:tab?/:view?"`.
  - A page listed earlier still wins:  `/library/books/:book`, listed before the library page, keeps
    `/library/books/42` for itself.
  - Its navigation lists the page at its address without them, `/settings`.
- A TEXT parameter changed on the page writes the page's address, a step in the history:  tabs bound to the page's
  `section`, as any form control is, put the tab picked in `/settings/billing`.  The page isn't drawn again (its other
  tabs, scroll and typing stay), and Back and Forward pick the tab again.  A parameter naming a thing (`:film`) is
  left to `go to`.
- What a page keeps in its address's `?...` part is named at the end, as the web writes it (URI Template's
  `{?...}`):  `it has a recipes page at "/recipes/:course?{?order,searches}"`.
  - Each is the page's own property:  a sort (`its "order" is a sort:  title`), a search (`its "searches" is a
    search`), or text.
  - A sort is its words with dashes, a `-` before it newest first:  `/recipes/desserts?order=-created-at`.  A search
    is a part for each property searched:  `?order=-created-at&title=cake&cook=nana`.
  - Followed as a text parameter is:  each at its starting value is left out, and the page isn't drawn again.  A
    sort clicked is a step in the history;  a search typed replaces the address, so Back doesn't step back letter by
    letter.  A copied address opens the page sorted and searched.
  - `theme` and `scheme` are Spell UI's theme menu's, read from every address:  a page can't keep them.
  - A `go to` can set them, after `with`:  `go to the recipes page with order = "-created-at"`.
- Every site lists a not found page and an error page.
- A `:name` the page has no property for, or two pages at one address, is refused at its line;  so is a `{?name}`
  the page has no property for, or one named `theme` or `scheme`.
- A site wears a theme, named on its line:  `galaxy guide is a site with theme "mockup"`.
  - The project's own, a `mockup.theme.json5` beside the site's Spell, else one of Spell UI's
    ([Spell UI's themes page](https://github.com/spell-app/spell/blob/main/ui/README-themes.md#6-a-projects-own-theme)).
  - Its line takes its own values the way a type's does, several joined by commas.
  - `its "theme" is "mockup"`, under the site, says the same.
- An app, a site too, shows its own icon on the browser tab while it runs:  `its icon is "rocket"`, under it.
  - An icon's name, as `<icon "rocket" />` names one, drawn in `its icon color is "green"`:
    one of Spell UI's colours, or any CSS colour.
  - Or a picture, a file of the project:  `its icon is "static/icon.png"`.
  - On a site's line too:  `galaxy guide is a site with icon "rocket"`.
  - Spanish:  `su icono es "rocket"`, `su color del icono es "green"`.
  - The run page and the editor's Run show it, and their own icon again when it stops;
    `<spell-viewer>` and VS Code leave their tab alone.
- A site's page says what its browser tab, a search and a shared link show of it, in three words under it:
  - `its page title is "Galaxy Guide"`:  the tab's title, and a search result's
  - `its page summary is "Every film, every planet"`:  the line or two a search or a shared link shows under it
  - `its page picture is "snapshots/galaxy.jpg"`:  the picture a shared link shows, a file of the project
  - Under the site, they're every page's;  under a page, its own, which win, and may read its things:
    `its page title is its film's title`.
  - The tab says the page's own title, then the site's, `A New Hope · Galaxy Guide`;  a page with no title of its own
    is called by its name in the navigation, `Film · Galaxy Guide`.
  - What the tabs show, on the site:
    - `its page titles show breadcrumbs`:  the page, then the pages above it, the way its breadcrumbs go read
      backwards, then the site's title:  `A New Hope · Films · Galaxy Guide`.
      - The site's home page, at `/`, is the site:  its tab says the site's title alone.
      - A group's heading isn't a page:  never in it.
    - `its page titles show the page name`, the default:  the page, then the site's title.
    - Either one `with separator " • "`:  what goes between, `A New Hope • Films • Galaxy Guide`;  `" · "` when left out.
    - A piece the same as the one after it is said once.
    - The breadcrumbs themselves don't change:  the page shown is its own title alone.
    - Spanish:  `sus títulos de página muestran migas de pan con separador " • "`,
      `... muestran el nombre de la página`.
  - On a site's line too:  `galaxy guide is a site with page title "Galaxy Guide"`.
  - Spanish:  `su título de página es`, `su resumen de página es`, `su imagen de página es`.
  - A site written out (`spell site write`) and a page that's the site's own show them in its head.
- A site can be its titles and addresses alone, `Galaxy.site.spell`, each page a file of its own:

```spell
galaxy guide is a site
	it has a home page at "/", named "Home"
	it has a system notices sidebar
	it has an inbox page at "/my-inbox", named "My Inbox", live "https://example.com/inbox"
```

- A page listed before any file declares it waits:  it runs as its title, and a line saying it isn't made yet.
- `live=` is the real page it stands for:  its card in the site editor opens it.
- `, not in the navigation` keeps a page out of the navigation:  it's reached by its address and the links to it
  (a settings page behind a gear button).

A site's navigation can also link OUT of the site, to a docs site or another app.
The line is written like a page's, with an address in place of the page:

```spell
galaxy guide is a site
	it has a home page at "/", named "Home"
	group "Help", icon "book"
	it has a link to "https://docs.example.com", named "Help", icon "book"
```

- It shows where its line is, under the group above it;  picking it opens the address in a new tab.
- With no `named`, it shows the address.
- An address from the site's root, like `/help`, is refused:  that's one of the site's own pages, so list the page.

A PAGE LAYOUT is what stays on screen around a site's pages:  its menu, its drawer, side bars and a footer.
Going between pages in the same layout redraws only the page, so nothing around it flashes.

```spell
main layout is a page layout
	to draw its app menu
		<app-menu>
			<site-nav-button slot="start" />
			<site-breadcrumbs slot="start" />
			<button slot="end" icon="bell" appearance="tertiary" title="Notices" />
		</app-menu>
	to draw its footer
		<text color="grey">Made with Spell</text>

login page is a page, no layout
print page is a page, in the bare layout
home page is a page, filling the window
```

- Its slots:  `app menu` (the top bar), `page menu` (a row under it:  the page's family as tabs, unless it draws
  something else), `drawer` (the site's navigation, unless it draws its own), `left sidebar`, `right sidebar`, `footer`.
  A slot nothing draws takes no room.
- A drawer it draws itself holds the site's navigation where it writes `<site-nav />`, its pages filled in;
  around them, its own:  a logo in its `start` slot, a row of buttons in its `end` slot, at the drawer's foot.
  `<site-nav groups="headings">` draws each group as a plain heading over its pages, always open.
- Every page is in the `main layout`;  a page picks another, or none, at the end of its own line.
- `, filling the window` (after its layout, if it picks one):  the page is exactly the window's height, never scrolling
  it.  Its boxes with `height="fluid"` share out what's left under the menus, each scrolling what doesn't fit:  a
  `<grid height="fluid">` whose `<row height="fluid">` takes what the other rows leave, a `<segment height="fluid">`
  list under a card's heading.
- A page may draw a slot itself, `to draw its right sidebar`:  its own shows while it's shown.
- A layout can build on another, `wide layout is a main layout`, drawing one slot again.
- `<site-nav-button />` shows only the drawer's icons, or all of it again;  resting the pointer on the icons opens it
  over the page.  Each person's choice is kept, for each site and layout.
- A site with no main layout draws its navigation and the page, nothing else.

Every move names the page, never its address:

| Spell | What it does |
| --- | --- |
| `go to the film page for this film` | shows that page, its address in the URL |
| `show the film page with this film` | the same, in the words a program shows things with |
| `show the settings dialog` | opens the dialog;  a sidebar opens the same way |
| `close the review dialog` | closes it, from a button inside it |
| `the address of the planet page for planet` | the text for a link |
| `go to the film page for this film with tab = "cast"` | shows that page, its `?tab=cast` set:  what else it keeps in its address, after `with` |
| `go to the films page with order = "-year"` | the same with no main thing:  a page that needs one fails without it, as before |
| `show the film page for this film with tab = "cast", order = "-year"` | several settings, by commas or `and` |
| `the address of the film page for this film with tab = "cast"` | a link's text, its settings in it |

After `with`, a `name = value` (or `is`, `of`, as `a new film with ...` reads them) is a SETTING;  anything else is the
page's main thing, as before:  `show the film page with this film`.

- A setting is any name in the page's address:  its path's (`with film = this film`, the main thing named this way
  instead of after `for`) or its `?...` part's.  A name of several words is named as the page names it:
  `with pane columns = "*,420px"` for `?pane-columns=`.
- Each at its starting value is left out, as a click leaves it out.  It goes there by address, so the browser's
  address, a reload, a copied link, Back and Forward keep it.
- A main thing that's a `new ...` keeps the `with` after it for itself:  brackets say otherwise,
  `for (a new film with title = "Alien") with order = "-year"`.
- An error at its line, once the whole project has read:  a name the page's address doesn't have (one of the page's
  properties it doesn't keep there says how to keep it), the main thing given twice, the same setting twice, and
  settings on a dialog or a sidebar, which have no address.
- Compiles to a record after the main thing, keyed as the address names each:
  `core.showSitePart("film page", film, { tab: "cast" })`.

The dialog or sidebar open is kept in the address's hash, on every site:  its name without its last word, lower case
with dashes, then the id of the thing it was opened for, if any.

- `show the confirm order dialog for this order` => `/orders#confirm-order/1042`;  `show the customer sidebar for
  this customer` => `/orders#customer/ada`.
- Opening one writes it, a step in the history;  closing it (its buttons, the x, Escape) takes it out;  Back closes
  it, Forward opens it again.
- Opening the address opens it, its thing looked up by its id as a page's parameter is.
- A thing kept in no place, holding one that is (`show the record sidebar for (a new open record with record = row,
  collection = the collection)`), is kept by that one's type and id:  `#record/job/1042`.  Opening the address makes a
  new one around it again:  the record read by its id, and the collection it's read from in the property holding one.
- A page's tab changed while one is open (or in the same click that opens it:  `set the page's collection to ...`,
  then `show the record sidebar for ...`) keeps it open, its hash after the tab's new address, one step in the history.
- A hash that names no dialog or sidebar is a `#section` of the page to land on, as before.

A page says what it must let people do before it's laid out, first in its own declaration:

```spell
film page is a page
	<stories>
		<story "S1" done>read the film's opening crawl</story>
		<story "S2" done>
			As a fan, I want to see who's in a film, so that I can find their other films
			----
			Done when its people are listed, each a link to their page
		</story>
	</stories>
```

- Nothing draws the stories:  they're kept with the page for good.
- A story is its words, then a line `----` and its details, if it has some;  `done` ticks it off.
  - Two blank lines in place of the line, as stories were written before, read the same.
  - Only the first `----` counts:  a later one is part of the details.
- The site editor draws the line as a rule between a story's words and its details, and can group the stories by who
  they're for, read from their words:  `As a fan, I want ...`.
- In Spanish:  `<historias>` and `<historia "H1" hecha>`.
- The example:  [Star Wars Site](https://github.com/spell-app/spell/blob/main/app/spaces/@spell/examples/StarWarsSite/StarWarsSite.spell).
- **Not yet:**  Python runs no site, and a page has no state
  (old, new, mocked, built).

### Pages written as they read

A PAGE FILE is a page written the way it reads:  its head, a line of Spell, and its body indented under it.
The notebooks and Spell UI's guides are written this way.

```spell
a "counter" is a view
	its "count" is a number
	to draw it
		<button onClick={add 1 to its count}>Clicked {its count} times</button>

"counter guide" is a notebook page
	A button that counts its clicks.

	## Try it
	<example "one counter">
		<counter/>
	</example>
```

- The head is the page's quoted name, its flags, then `page`:  `notebook` lets the editor edit it in place,
  `locked` keeps it from being edited.
  In Spanish:  `"guía del contador" es una página cuaderno`, flags `cuaderno` and `bloqueada`.
- Its body draws, line by line:
  - a line of prose is markdown
  - a `##` heading starts a section, sticky and foldable, as the docs pages' are
  - markup and `<example "...">` are drawn as written
  - `<if ...>`, `<otherwise>` and `<for ...>` pick and repeat what's drawn;
    a `<for>` takes `loading=`, `empty=` and `as=`, or `<loading>`, `<empty>` and `<failed>` inside it;
    inside `<failed>`, `the error` is what went wrong
  - an `<html>` block is markup as written;  a `<spell>` block, plain Spell
  - `<!-- ... -->` is a comment, anywhere
- Its indentation ends it:  no closing tag.
- The page's own views are plain Spell, above its head in the same file, named as written.
- It compiles to exactly what the same page written as plain Spell would:  `counter guide is a page:`, its body its
  drawing.
- **The edge:**  `spell translate` leaves page files as they are.

## The compiler

A project is a folder with a project file, `__project.json5`.
It compiles as ONE program, a module per target, with each class's members gathered from every file.
Here's Solitaire's project file, its files in the order they run:

```json5
{
  "imports": [
    { "path": "/Card.spell", "active": true },
    { "path": "/Deck.spell", "active": true },
    { "path": "/Pile.spell", "active": true },
    { "path": "/Solitaire.spell", "active": true },
    { "path": "/styles.css", "active": true }
  ]
}
```

- `imports` lists the project's own files by path, and other projects by address, naming what it takes from them:
  `{ "path": "@spell/library/people", "active": true, "import": ["Person"] }`.
- Other keys:  `"targets"` (the people library's is `["ts/lib"]`), `"listsStartAt"`, `"title"`, and `"packs"`:
  the component packs a `.spell` drawing names components from by their bare names, Spell UI's (`["spell-ui"]`)
  unless it says more.
- A group folder's `__group.json5` gives every project under it its defaults (`SP.GROUP_FILE`):  `places`,
  `holdReadsFor`, `startup` and `icon` (`SP.GROUP_KEYS`), any other key ignored and said once in the log.
  - The nearest one walking up from the folder holding the project, never its org's folder;  never chained.
  - A project setting wins, one level:  two objects (`places`) merge by name, the project's entry winning whole.
  - A path in it (a place's `fixtures`, the startup screen's `logo`, the tab's `icon`) is from the group's folder.
  - Pictures its projects share go in a `static/` folder beside it, served at `/spaces/@acme/tools/static/logo.svg`:
    only a picture directly in that folder, never a dotfile or one of spaces' own names.
  - Read with the project's file by `withGroupDefaults()` ([groupDefaults.ts](src/spell/node/groupDefaults.ts)):  the
    index's `places` and `holdReadsFor`, the page server's places, `spell place ingest`.  A save writes the project's
    file alone.
- A project's STARTUP SCREEN, the card its page shows while it loads in Run, Edit and Preview, and its browser tab:
  `"startup"` and `"icon"`, in its project file or its group's, written into the page as it's sent
  (the app's [startupScreen.ts](../app/src/spaces/server/node/routes/startupScreen.ts)):

  ```json5
  // @acme/tools/__group.json5
  {
    "startup": { "name": "Acme", "logo": "static/logo.svg", "color": { "light": "#2b6cb0", "dark": "#90cdf4" } },
    "icon": "static/tab.png"
  }
  ```

  - `name`:  the big word, in place of "Spell";  `line`:  the line under it, in place of "All Magic, No Fuss!";  no
    `line`, the project's title (its `"title"`, else its name made from its folder's);  `"line": ""`, none.
  - `logo`:  a picture where the hat is, as tall as the hat;  `color`:  the sparkles' and the line's, one CSS colour
    or `{ "light", "dark" }`.  A key it leaves out keeps Spell's.
  - `icon`:  the tab's picture, in all three of the page's icon links (`.png`, `.svg`, `.ico`, `.jpg`, `.gif`,
    `.webp`);  an app that says its own icon (`its icon is ...`) still wins while it runs.
  - With a `startup` block the tab says the project's title from the first paint;  a Spanish browser keeps its words.
  - A picture that isn't there, or isn't served:  Spell's, said once in the server's log.
- A file's human language is in its name, not the project file:  `Carta.es.spell` is Spanish, `Card.spell` English.
- A project file can start as `{}`, as the card's did:  the first compile lists the folder's files in it,
  and spell-app's spaces keeps that list in step with the folder, adding a new file and dropping a deleted one.
- `SpellProject` reads a project's files (`SpellFile`s) and compiles them
  ([SpellProject.ts](src/spell/SpellProject.ts)).

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"-apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif","fontSize":"15px","primaryColor":"#EFECFB","primaryBorderColor":"#6550CA","primaryTextColor":"#1A1C27","secondaryColor":"#F4F1E9","tertiaryColor":"#F7F6FC","lineColor":"#7F6FD6","textColor":"#7F6FD6","clusterBkg":"#F7F6FC","clusterBorder":"#B9B0E8","titleColor":"#1A1C27","edgeLabelBackground":"#F7F6FC","actorBkg":"#EFECFB","actorBorder":"#6550CA","actorTextColor":"#1A1C27","actorLineColor":"#9C90DE","signalColor":"#7F6FD6","signalTextColor":"#7F6FD6","labelBoxBkgColor":"#EFECFB","labelBoxBorderColor":"#6550CA","labelTextColor":"#1A1C27","loopTextColor":"#7F6FD6","noteBkgColor":"#F1E7D4","noteBorderColor":"#C9B48A","noteTextColor":"#1A1C27","activationBkgColor":"#DCD6F7","activationBorderColor":"#6550CA","sequenceNumberColor":"#FFFFFF"},"flowchart":{"curve":"basis","padding":12,"nodeSpacing":40,"rankSpacing":44}}}%%
flowchart LR
  project["solitaire/<br/>__project.json5 · Card.spell"] --> compile["SpellProject.compile()"]
  compile --> build["the build folder<br/>.spell.js · .scopes.js · .declarations.json5 · .en.js"]
  build -->|read by| importer["a project that imports it"]
  compile --> beside["beside the source<br/>.lib.ts · .app.py"]
  %% the Spell look:  yarn mermaid:pretty
  classDef default fill:#EFECFB,stroke:#6550CA,stroke-width:1.5px,color:#1A1C27,rx:8px,ry:8px
  classDef folder fill:#E6EAF5,stroke:#8E96B5,stroke-width:1.5px,color:#1A1C27,rx:4px,ry:4px
  class project folder
```

_A compile writes everything it builds to a build folder, never committed:
only code that others import or edit stays beside the source._

What a compile writes, for a project `<Project>`:
- Code, in the build folder (spell-app's `build/`), which mirrors the project's path and is never committed:
  - `<Project>.spell.js`, always:  `js/solid`, what the editor, the runners and `spell run` run
  - `<Project>.spell.tsx` and `<Project>.spell.py`, when the project or the command asks for them
  - for a Python program that draws, its drawing half too, `<Project>.elements.spell.js`
  - the scope pack, `<Project>.scopes.js`:  what the Type Explorer shows, for pages that have no parser;
    written after a clean compile
  - `<Project>.declarations.json5`:  what other projects import, so they needn't parse this one
  - `<Project>.en.js`:  Spell's English for each member, for a runner's Thing Explorer
    (a Spanish project's is `<Project>.es.js`);
    and Python's own copy of those words, `<Project>.py.en.json5`
  - A project that imports one never compiled compiles it first;  so does the page server, when a page asks for one.
- Beside the source, and committed with it:
  - `<Project>.lib.ts`, for a library (`ts/lib`)
  - `<Project>.app.py`, a Python program's web app, rewritten only while nobody has edited it
- Outside every group, the build folder is the project's own folder.

You seldom run it by hand.
The page server compiles `@spell/examples` and `@spell/library` as it starts,
and spell-app's spaces compiles a project whose built file is missing.
When you do, `spell compile --stale` rebuilds only the projects whose build is missing or older than its sources.

Every compile writes `js/solid` first;  a project file's `"targets"` add more,
and `spell compile --target <name>` adds one for a single run.
All four, and what each writes:  [README-targets](README-targets.md).

From code:

```ts
import { SP } from "spell/parser/spell"

SP.spellParser.compile("print 1 + 2", "statement") // => "core.console.log(1 + 2)"
```

- `SP.spellParser` is the shared parser, every module's rules in it.
- `SP.spellParser.parse(text, "statement")` returns the match tree instead ([README-parser](README-parser.md)).

## The frozen test projects

Seven projects in spell-app's [spaces/@spell/test/](https://github.com/spell-app/spell/tree/main/app/spaces/@spell/test/)
pin what Spell does, line for line:
each has a snapshot of every target's output beside it, and a test fails on any change.
They're NEVER edited to follow the live examples, which people change.

| Project | What it shows |
| --- | --- |
| [fizzbuzz](https://github.com/spell-app/spell/tree/main/app/spaces/@spell/test/fizzbuzz/) | a loop, `if` / `otherwise`, `print` |
| [counter](https://github.com/spell-app/spell/tree/main/app/spaces/@spell/test/counter/) | a counter, drawn as a button that counts its clicks:  a frozen library, for `counter-app` to import |
| [counter-app](https://github.com/spell-app/spell/tree/main/app/spaces/@spell/test/counter-app/) | that library's counter, made and drawn:  one project importing another |
| [lists-from-zero](https://github.com/spell-app/spell/tree/main/app/spaces/@spell/test/lists-from-zero/) | a rack of five tiles, its lists counting from 0 |
| [thing-references](https://github.com/spell-app/spell/tree/main/app/spaces/@spell/test/thing-references/) | naming one thing:  `tableau T1`, `the first tableau` |
| [people](https://github.com/spell-app/spell/tree/main/app/spaces/@spell/test/people/) | people and what they keep, as a TypeScript library |
| [todos-form-based](https://github.com/spell-app/spell/tree/main/app/spaces/@spell/test/todos-form-based/) | a to-do app drawn with Spell UI's form elements |

Two examples are tested the same way, but as they are, never as frozen copies:
[Solitaire](https://github.com/spell-app/spell/tree/main/app/spaces/@spell/examples/Solitaire/), a whole game,
and [Solitario](https://github.com/spell-app/spell/tree/main/app/spaces/@spell/examples/Solitario/), the same game in Spanish.
- Their snapshots are spell-app's tests', not beside the example:
  [`tests/spell/__examples__/`](https://github.com/spell-app/spell/tree/main/app/tests/spell/__examples__/).
- A change to an example changes its snapshots, blessed again with it.

The snapshots, for a project `<Project>`:

| Snapshot | What it pins |
| --- | --- |
| `<Project>.snapshot.js` | the JavaScript |
| `<Project>.snapshot.tsx` | the TypeScript |
| `<Project>.snapshot.tsc.txt` | what `tsc` says of the TypeScript |
| `<Project>.snapshot.py` | the Python |
| `<Project>.snapshot.pyright.txt` | what pyright says of the Python |
| `<Project>.snapshot.declarations.json5` | its declarations |
| `<Project>.en.snapshot.js` | its words (`Solitario.es.snapshot.js`, in Spanish) |
| `<Project>.elements.snapshot.js` | a program's drawing half, for Python |
| `<Project>.lib.snapshot.ts` | the library target, for `people` |

- Seven have a Python snapshot too, `PYTHON_FIXTURES`, which the Python runtime runs:
  `counter`, `counter-app`, `fizzbuzz`, `lists-from-zero`, `people`, `thing-references` and Solitaire.
  What `tsc` and pyright found, and why the to-do app has no Python yet:
  [README-targets](README-targets.md#typescript--the-same-program-typed-as-solid-developers-write-it).
- They and their tests are spell-app's, beside its other `@spell` groups:
  so a test project can import another `@spell` project, and Spell's own tests never read a folder above it.
- `spell content check` checks them all, with the examples and Spell guides, in spell-app
  ([fixtures.test.ts](https://github.com/spell-app/spell/blob/main/app/tests/spell/test/fixtures.test.ts), [typescript.test.ts](https://github.com/spell-app/spell/blob/main/app/tests/spell/test/typescript.test.ts),
  [python.test.ts](https://github.com/spell-app/spell/blob/main/app/tests/spell/test/python.test.ts)).
- After a deliberate change:  `spell content check --bless`, then read the diff.  The diff is the review.
- Add a test project by copying a project in:  every folder there with a project file is one.
- In tests, read them with `loadFixtureProject()`, `fixturePath()` and `fixtureProjectId()`,
  from spell-app's `spell/app/spaces/test`:  by name, a frozen project's or a tested example's (`Solitaire`).
- Spell's own tests here write their projects inline, with `parseSpellProject()` from `spell/parser/spell/test`.
- They're the group `@spell/test`, which the app lists in dev only.

## Adding a rule

A rule is a class with a syntax string and its own tests;  what each part does is
[README-parser](README-parser.md)'s.
Spell's rules live in its modules, laid out like this:

```text
src/spell/rules/<module>/
  <module>.parser.ts    the module's parser, and nothing else
  <RuleClass>.ts        one rule class each:  what it does, in every language
  <module>.en.ts        its English:  every rule's syntax and tests, in tie-break order
  <module>.es.ts        the same rules' Spanish, in the same order
  <module>.shared.ts    what several of its rule files share, if anything
  index.ts              exports every rule class

tests/spell/rules/<module>/
  <module>.test.ts      calls unitTestModuleRules(), or its tests never run
  __snapshots__/        its group specs
```

1. Add `<RuleClass>.ts` to the module's folder.
   Its docstring's first line starts with the rule's name, its class name in snake case:
   `` `pause` rule:  delay for a certain amount of time ``.
2. Write the class:  its `@proto static` settings first, then `getAST()`.
   Export it from the module's `index.ts`.
3. Register it in the module's `<module>.en.ts`:  `<module>.addRule(...)`, once per syntax, each with its tests.
   Its place there is its registration order, which breaks ties.
4. Register it in `<module>.es.ts` too, with its Spanish syntax, in the same place.
   `spell translate check` lists what the Spanish lacks against the English;
   `spell translate fix` writes a stub for each, the English copied and marked to translate.
5. `yarn spell:test:rules`, then `yarn spell:test:rules:bless` once the output is right, and read the diff.
6. `yarn spell:gen:syntax`:  the syntax table's test fails until you do.
7. A built-in type's member (`the length of the name`) is data, not a rule (below, "The built-in types"):
   add it to the table in [builtinTypes.ts](src/spell/builtinTypes.ts), then run `yarn lsp:scopes --builtins` in
   spell-app, which rewrites their docs for pages with no parser, [core.scopes.js](src/core/core.scopes.js).
8. A new operator, or a change to how parsing works:  [PARSING.md](src/spell/PARSING.md), in the same change.

The `yarn` scripts run in spell-parser's folder.
A test pins every rule's name, module and registration order, so a renamed class that renames a rule fails it
([ruleNames.test.ts](tests/spell/rules/ruleNames.test.ts)).

<details>
<summary>A whole rule, to copy from:  <code>pause</code></summary>

```ts
import { proto } from "spell/util"
import { P } from "spell/parser/parser"
// Import directly to avoid circular import
import { SpellStatement } from "spell/parser/spell/rules/Statement"
import { Wording } from "spell/parser/spell/rules/expressions"

/**
 * `pause` rule:  delay for a certain amount of time, e.g. `pause for 2 seconds`.
 * - Compiles to `await core.pauseFor(number, 'units')`.
 * ...
 */
export class Pause extends SpellStatement<"number|units"> {
  @proto static alias = "statement"

  getAST(match: P.MatchFor<this>) {
    const { number, units } = match.groups
    return new P.ASTAwaitExpression(match, {
      expression: new P.ASTCoreMethodInvocation(match, {
        methodName: "pauseFor",
        args: [
          P.asAST<P.ASTExpression>(number.AST),
          new P.ASTQuotedExpression(units, Wording.meaningOf(units) ?? DEFAULT_UNITS)
        ]
      })
    })
  }
}
```

_[Pause.ts](src/spell/rules/async/Pause.ts), in the `async` module:  the class, the same in every language._

```ts
_async.addRule(Pause, {
  syntax: "pause for {number:expression} {units:pause_units}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        // ...
        [`pause for (10 + 10) sec`, 'await core.pauseFor(10 + 10, "sec")']
      ]
    }
  ]
})
```

_Its English, in [async.en.ts](src/spell/rules/async/async.en.ts):  one of its four tests kept.
Its Spanish, in [async.es.ts](src/spell/rules/async/async.es.ts), registers the same class as
`pausar (por|durante)? {number:expression} {units:pause_units}`._

- The syntax is [Rulex](README-rulex.md):  `{number:expression}` is another rule, kept as `number`;
  `{units:pause_units}` a word rule, kept as `units`:  `seconds`, `msec` ... in English, `segundos`, `mseg` ... in
  Spanish, each MEANING the runtime's name for the unit, so `pausar 2 segundos` compiles as `pause for 2 seconds` does.
- `getAST()` builds the language-neutral Spell tree;  each target's writer turns it into code.

</details>

The rules for writing rules, in full, are in [the `spell` folder's AGENTS.md](src/spell/AGENTS.md), "Parser rules":
what goes on the class and what on the match, and why `getAST()` must never touch scope.

**The cost:**  each human language lives in its own syntax strings, so every rule is written once per language.
A rule's class takes any language's syntax, which is why `addRule()` takes only `{ syntax, tests }`:
English's are in each module's `<module>.en.ts`, Spanish's in its `<module>.es.ts`
([how a language is added](README-parser.md#spell-in-another-human-language)).
Spanish has all of English's:  `spell translate check` says `Spanish (es):  complete, 19 modules`.
A file in Spanish says so in its name, `Carta.es.spell`, as Solitario's do;  a name with no language is English,
and one project may mix them, each file read by its own language's rules.

## What lives here, and what doesn't

Spell reads and compiles projects;  it doesn't keep them.
Where projects live, and the editor, the language server and the extension people use them in, are spell-app's,
all on one language service built on this parser ([what isn't in this folder](README.md#whats-not-here)).
Two seams show when you work in this folder:
- **Project groups:**  Spell's registry of groups starts empty.
  spell-app's spaces registers `@spell/examples` and the rest ([README-spaces](https://github.com/spell-app/spell/blob/main/app/README-spaces.md)),
  and Spell never imports spaces.
- **Projects on disk:**  Spell holds none, not even the frozen test projects:  they're spell-app's too.

And what IS here, though you might look elsewhere:
- **The highlighter:**  `SP.SpellHighlighter.spans(text)` colours a snippet with no project,
  for `<ui-code language="spell">`.
- **The bubbly look, as data:**  `SP.BubblyLayout.of(text)` lays a snippet out as Spell's pages draw it:
  each declaration a head on a band with what was typed in pills, its body under it, a control line's steps in a
  bracket.
  - How each rule presents is its ROLES, beside its syntax (`addRule(Rule, { syntax, roles })`, `SP.BubblyRuleRoles`),
    each role drawn one way;  a line's shape (a control line's bracket, a group) is `SP.BubblyPresentation`'s.
  - The app draws it (`<spell-code>`, every `<ui-code language="spell">`);  so will the code editors.
- **Node-only helpers**, never in the entry (`spell/parser/spell/node/...`):
  the TypeScript check and its build, pyright, the syntax table.

## 🌱 Coming:  mixins, and Spell UI written in Spell

Today a template has one parent:  a card is a view, or a thing.
Next is "a card is a sortable view", a template that takes its behaviour from several named sources,
the way Spell UI's elements would compose too.
After that, Spell UI's simpler elements written in Spell, and compiled ahead to the TypeScript Spell UI ships:
divider, label, card, then form controls, with every attribute given a Spell phrase.

Where it stands:  planned, not started.

<details>
<summary>The built-in types:  members that are data, not rules</summary>

A built-in type's members are data in [builtinTypes.ts](src/spell/builtinTypes.ts):
each says its words, and what it reads as in `core` or JavaScript.

| Type | Some of its members |
| --- | --- |
| thing | `id`;  `(a thing) belongs to one (list)`;  `draw (a thing)` |
| list | `length`, `size`;  `item (n) of (a list)`;  `items in (a list) where`;  `add (a thing) to (a list)`;  `shuffle (a list)` |
| app | `start (an app)` |
| view, viewable list | what a thing or list that draws itself adds |
| text | `length`;  `characters`;  `character (n) of (a text)`;  `(a text) as upper case`, `as lower case`, `as title case`;  `(a text) before (a text)`, `after`, at the time an ordinal says:  `its owner before "@"`, `the path after the last "/"` |
| date | `year`, `day`, `hour`;  HyperTalk's ways to say it, `short date`, `long date`, `abbreviated date`, `short time`, `long time`, and `timestamp`;  `as a date and time` shows both, `Nov 7, 2026, 9:14 AM` (also `(a date) as a short date` ...);  `as a numeric date and time`, `11/07/26 09:14:42`, and `as a short numeric date and time`, `11/07 09:14`, never its seconds and no year this year;  `datetime` is `date and time` in each, `as a short numeric datetime` |

How a program shows every date it draws or joins to text is one line, `dates are shown as short numeric datetimes`
(`datetimes` is `dates and times` in each style).
- Under a view's or a page's heading, beside its properties, the line is that view's alone (epic `spell-main` P15):
  everything it draws follows it, the views drawn inside it too, however deep, unless one has a line of its own.
  Under a type that isn't a view, it's an error.
- Its methods' `&` and a date's `+` follow it too, in a click handler or after an `await`, as its thing was drawn last.
- The limit:  code outside any view (a top-level handler, a function) and the methods of things that aren't views
  show dates as the whole program's line says, and so does a view's thing that was never drawn.

</details>

<details>
<summary>The files</summary>

| File | What it is |
| --- | --- |
| [SpellParser.ts](src/spell/SpellParser.ts) | Spell's parser:  its tokenizer settings, the shared root scope |
| [languages/](src/spell/languages/) | the language packs, English's and Spanish's:  each one's words, inflector and messages, `SP.Language` |
| [rules/](src/spell/rules/) | the twenty-two modules;  `SP.spellParser` from their index |
| [SpellProject.ts](src/spell/SpellProject.ts), [SpellFile.ts](src/spell/SpellFile.ts) | a project and its files:  reading, compiling, saving |
| [hoistClassMembers.ts](src/spell/hoistClassMembers.ts) | gathers each class's members from every file into its class |
| [SpellLocation.ts](src/spell/SpellLocation.ts), [SpellUrls.ts](src/spell/SpellUrls.ts), [SpellSetup.ts](src/spell/SpellSetup.ts) | addresses, their URLs and folders, the registry of groups |
| [targets.ts](src/spell/targets.ts) | the four targets:  `SP.TARGETS` |
| [builtinTypes.ts](src/spell/builtinTypes.ts) | the built-in types' members |
| [SpellDeclarations.ts](src/spell/SpellDeclarations.ts), [SpellWords.ts](src/spell/SpellWords.ts) | what a project declares, and its words |
| [SpellWarnings.ts](src/spell/SpellWarnings.ts) | warnings:  what a program should say, which never stops it compiling |
| [highlight/](src/spell/highlight/) | `SpellHighlighter`:  colours a snippet with no project;  `BubblyLayout`, `BubblyPresentation`:  the bubbly look as data |
| [node/](src/spell/node/) | node only:  the TypeScript check and build, pyright, the syntax table |
| [test/](src/spell/test/) | test helpers:  `parseSpellProject()`, `runSpell()`, `unitTestModuleRules()` |
| [spellSyntax.json](src/spell/spellSyntax.json) | GENERATED:  every rule, syntax and output |
| [spellSyntax.es.json](src/spell/spellSyntax.es.json) | GENERATED:  the same, in Spanish's syntax |
| [PARSING.md](src/spell/PARSING.md) | the detailed map of the parse pipeline |

</details>

<details>
<summary>PARSING.md, the deep map</summary>

[PARSING.md](src/spell/PARSING.md) is the detailed map of how Spell's text becomes the Spell tree,
for anyone working on the parser or the language:
- tokens, then block, line, statement
- when scope changes, and how projects share a parser
- expressions and precedence, members, datatypes
- outline bodies, value kinds, inferred aliases
- projects on disk and their build folders
- incremental parsing, and the language server's use of it

It's kept up to date in the same change as the parsing mechanism.
Its file references are dated:  trust the code where they drift.

</details>

<details>
<summary>More in the docs site</summary>

These guides need a checkout with the epic folder beside it, and the page server running.

| Guide | Served at |
| --- | --- |
| Spell Syntax:  every rule, drawn from the syntax table | `/guides/spell-syntax/spell-syntax.html` |
| Outline Spell | `/guides/outline-spell.html` |
| People and Orgs:  ids, addresses, saving | `/guides/people-and-orgs.html` |
| Views | `/guides/drawable-thing.html` |

</details>

## Where data lives

A program says once where its data lives, and where each type's things are, then writes what it writes for things in memory.

```spell
family cookbook is a web server at "https://api.example.com/v1"
	check it every 30 seconds

a "recipe" is a thing
	it is loaded from "/dishes"
	its "title" is text

recipe box is an app
	its "search" is text
	its "matches" is every recipe where its title includes the search, sorted by its title
	to draw it
		for recipe in the matches
			draw the recipe
		while waiting
			<ui-loader/>
		if there are none
			<ui-text>No recipes yet.</ui-text>
		if that fails
			<ui-message color="red">Can't reach the cookbook.</ui-message>
```

- In a page, or inside an element of a drawing, the same loop is one tag:
  `<for recipe in the matches empty="No recipes yet." />` draws each recipe,
  with a loader, Try again and the empty message by itself.
- Moving the data changes the first line:
  - `a graphql server at`, `a data folder at`
  - `a json file at` (one JSON5 file of every collection's rows;  a bare `a file at` asks which kind), `a room at`
  - `a sheet at`, or `a csv file at`, `a google sheet at`
  - `a spreadsheet at "recipes.xlsx"` reads an Excel workbook, by its ending;
    `an excel file at` names one whatever its address ends in.
    Each sheet of it is a collection, named by its tab.
    A save, through a place server, keeps its other sheets, formulas and column widths,
    but not its cell colours and fonts.
  - `an airtable at`, `an atmosphere account at`
  - `a personal atmosphere account`
  - `an atmosphere space at` (it compiles;  reading one says Spell can't reach those yet)
  - `is stored on this device`, and `is stored on this device, for each tab`;  `is stored in memory`
    (the older `a database on this device` and `an in memory database` still read)
  - `a data folder at` names a project data folder, three ways:
    - `"recipes"`:  the program's own
    - `personal "recipes"`:  one per person
    - `"owen@spell/recipes"`:  a space's, written by its members
  - `a sheet at "recipes.csv"`, a CSV file's name alone, is the program's own CSV file, in its project data folder:
    the server writes it, changing only the lines that change;  any other address is a file that's read only.
  - `a json file at "recipes.json"`, a JSON file's name alone, is the program's own JSON file, in its project data folder:
    the server writes it whole, plain JSON, `{ "recipes": [...] }`, each thing's lists inside its row.
  - `family cookbook is saved in the cloud` is a person's own project data folder on Spell's server:
    kept in the browser until they sign in, then on every device they sign in on.
  - `at` and `from` mean the same.  Only where it's read from, never read only.
- Each type says where its own things are, in its own block:  `it is loaded from "/dishes"`.
  - In a file with more than one place, it names the place:  `it is loaded from the published sheet at "volunteers"`.
    The short form is refused there, naming the file's places.
  - `it lives in family cookbook` stays, for a type with no address of its own.
  - A brace in the address means one at a time, by its id:  `it is loaded from "/users/{name}"`.
  - A list AND another address for one at a time:  `it is loaded from "/users/{login}"`, then `many are loaded from "/users"`.
  - An id the server calls something else:  `its id is its "login"`, in the type.
  - Where its rows are, when the server wraps them in its answer:  `its rows are in "incidents"`, in the type, under its
    `it is loaded from` line;  further in, `its rows are in the "items" of its "data"`.  Spanish says
    `sus filas están en "incidents"`.
    - The same line in the server's block is every list's;  a type's own wins for its list.  So one answer holding
      several lists side by side (`{ "systems": [...], "incidents": [...] }`) is one place, each list's type saying
      its own field.
    - The old words, `its rows are its "results"`, still read.
  - The server's own block keeps only lists with no type of their own (`the server status lives at "/status"`,
    `backups live at "/backups"`), and the lines that hold for every list.
- The old lines in the server's block are an error since Spell 0.10.0:
  `recipes live at "/dishes"`, `users are found at "/users/{name}"`, `a user's id is its "login"`.
  - Its message quotes the whole new line, and its Fix it moves it into the type's block;
    `spell upgrade` and `spell lint --fix` do the same.
  - Only when the type's block is in the same file:  a type declared in another file keeps its old line working.
  - A rows line one step in under a list's `live at` line is an error too:  it said where EVERY list's rows are, and it
    goes in the type's block now.  The fix that moves the list's line takes it along.
  - `spell place update <file> --form-only` moves a whole file to the new form, asking no server.
    It writes nothing unless every place compiles the same,
    and marks a line for a person to read with `// CHECK ME` (an action named only by its address's last word).
  - `spell place ingest` and `spell place update` write the new form.
- Asking again, for a server that can't say what changed:  `check it every 30 seconds`, or `every 5 minutes`.
  - `every hour` works too.
  - Or `check it once a day at 5am`, which reads again when 5am comes round on the person's clock;
    `at 5am UTC` goes by the server's.
- Hearing a server that tells of its changes as they happen, instead of asking again:
  `it announces changes at "/api/recipes/changes"`.
  - Under the server, each message is a change that names its list and its thing.
  - In a type's own block, each message is one new thing of its list:
    Wikipedia's edits, `it announces changes at "https://stream.wikimedia.org/v2/stream/recentchange"`.
  - How it tells (events, lines, a socket, a long poll) is its answer's own.
    After the wifi drops it comes back by itself, from where it stood, and says once that it's away.
- Keeping what it reads, so a visit before then asks the server nothing:  `keep a copy on each device`, or `..., up to 20 MB`.
  - Only a place that says so:  what's kept is fresh until its next check, then shown at once while it's read again.
  - Past its limit (50 MB unless it says), what was read least recently goes;  `reload the films` asks the server whatever's kept.
  - Each browser that runs the program keeps its own:  nothing is sent between devices.
  - The old words, `keep a copy on this device`, still work, with a warning;  `spell lint --fix` writes the new ones.
- How long it holds what it read once nothing reads or draws it:  `hold what it read for 5 minutes after nothing uses it`.
  - Then it lets it go, and reads it again if asked;  writes waiting to go and a copy on the device are never let go.
  - Without the line, the project file's `"holdReadsFor"` (in seconds), else 5 minutes.
- How long what it read is used as it is, with no request, when something reads it again:  `it is fresh for 30 seconds`.
  - Without the line, it asks again at once;  `check it every` stays the timer while a list is on screen.
- What never changes is read once a page:  `it never changes`.  No timer asks it again, and a read of it again uses
  what it read.
  - It's still let go once nothing has used it for its hold (above), and read again when it's next shown.
- One list's own pace:  `check it every ...`, `check it once a day ...`, `it is fresh for ...` and `it never changes`,
  count for that list alone.  The place's own line stays every other list's.
  - A type's list:  in the type's own block, beside `it is loaded from`, not indented.
  - A list with no type of its own (`the server status lives at`), or one under each thing
    (`its file is loaded from`):  one step in under its line.
  ```
  acme is a web server at "https://acme.test/api"
  	check it every 5 minutes
  	the server status lives at "/status"
  		check it every 30 seconds

  a "revision" is a thing
  	it is loaded from "/revisions"
  	it is fresh for 30 seconds
  	its file is loaded from "/revisions/{id}/content"
  		it never changes
  ```
- How long a read waits for the server to start replying:  `wait up to 2 minutes for a reply`, or
  `wait up to 2 minutes for a reply to start`, which means the same.
  - Only the start of the reply is timed:  once it starts coming, a big list takes as long as it takes.
  - Past it, the read fails, saying the server didn't answer.  Without the line, 30 seconds.
  - Under the server, every read of it;  in a type's own block, its list's alone, as `check it every`.
  - Reads only, for a server a page reads through Spell's page server (one with a secret):  writes aren't timed.
- Reading:  `every recipe`, `all recipes`.
  - `recipes where it is quick`, `recipes, sorted by title`
  - `load the recipes`
  - A server that searches says so:  `it searches names with "search"`.
    Then `every recipe where its name includes the search` asks it, `?search=soup`, not every page;  the program still checks what comes back.
  - A `where` goes to the server in the parts its list filters by, and a sort the list can do goes too.
    - A part it can't take is an error, naming that part, unless the read ends `, filtered here`;
      a sort it can't do, unless the read ends `, sorted here`.  Then every row is fetched, and the Spell server does it.
    - `the first 20 recipes` asks for one page;  `the first 20 recipes where ...`, with a part left over, reads page by
      page and stops at 20 that pass.
      - The count may be a name holding a number, `the first count recipes`, or any number in parentheses,
        `the first (its count) recipes where it is quick`:  worked out as it's read, and read again when it changes.
    - `the number of recipes` asks for one row and reads the server's own total.
      With `, roughly` after it, a server that counts only its pages gives its estimate, pages times page size.
  - What the program has by that name wins over the type's plural:  a list property or variable called `recipes`.
  - `the saved recipes` always means the place's, even beside a property of that name.
  - A filter says what a `where` would, shorter:  `every favourite with the same address and name "blah"`;
    a place gets it as its query too.
  - A field holding another thing may be nothing, and the X of nothing is nothing:
    `the name of its homeworld`, with no homeworld, is nothing, not a throw.
  - A property holding only another thing's id keeps it, and a link beside it is loaded by it:
    `its "author key" is a list of text`, then `its "authors" is a list of authors, loaded by author key`.
    - `its author key` reads the id, asking for nothing;  reading `its authors` asks the authors' place for each,
      only then, once per author, kept as the authors' own reads are.
    - Setting the link sets its id property.  The id property must be on the same type, and what it links to kept in
      a place:  Spell says so if not.
    - In a table of things the two are one column, of kind `link`:  its cells show the id, as a link, reading nothing.
    - Only shown in a drawing, `{its author}`, `{the row's (prop) property}` or a cell's `value={...}`, the link is
      the same:  its id, drawn as a link, asking for nothing.  What reads into it (`the name of its author`) asks.
    - Any other thing drawn that way, one living under the row (`its comments are loaded from "..."`), is read:  it
      waits and fails as any read in a drawing does, the nearest `<failed>` saying so, else a "⚠", never the drawing
      around it.
    - Read in an action, `its author` or `the row's (prop) property`, it waits for the author, asked for then if
      nothing has read it yet.
    - `spell place ingest` writes one beside each id property it can match to a list:  a read found the id, a list's
      id has its name (the closest name wins when two do;  a list whose type is the field's words wins over one whose
      id ends its name, `order_item_id` an order item's, and none at all when that list's id is named otherwise), or
      its description says a filter's values come from that list.
- What a real server is like, a line each under it (or in a type's block, where said), which the ingest writes when it
  finds it:
  - a secret it can't go without:  `it is authenticated with the secret "JOBS_TOKEN"`;
    a page reads it through Spell's page server, which adds the secret from its environment and never sends it back
    (the old words, `its key is the secret "..."`, still read, with a warning naming the new line)
  - a key it can go without:  `it is optionally authenticated with the secret "GITHUB_TOKEN"`
  - a key it wants anywhere but `Authorization: Bearer`:
    `its secret goes in its "X-Api-Key" header`, or `its secret goes in the address as "api_key"`
  - paging by a header:  `its next page is in its "Link" header`
  - how many at a time, when that isn't its `limit`:  `it gives up to 100 at a time, asked for with "per_page"`
  - lists of names only, each thing reading the rest from its own address:  `its lists give only each one's "name"`
  - no list, only a search, in the book's block:  `it is searched at "/search.json"`;  then `every book` won't compile
    - one type's search at its own address:  `it is searched with "q" at "/search/users"`
  - a search of everything, at its own address:
    `it searches everything with "q" at "/v1.1/search"`, read as `every artwork matching the search`
  - pictures on another server, in the book's block:
    `its "cover i" is a picture at "https://covers.openlibrary.org/b/id/{id}-M.jpg"`
  - a list under each thing, in the post's block:  `its "comments" is a list of comments, loaded from "/posts/{id}/comments"`,
    or `its comments are loaded from "/posts/{id}/comments"`;  ONE thing under each:  `its snapshot is loaded from "..."`
    - its braces name the thing's own fields, `{id}` its id:
      `its receipt is loaded from "/shops/{shop}/orders/{id}/receipts/{current_receipt_id}"`;
      a thing with no value in one of them reads nothing there, and a first brace naming no field is its id
    - only refresh and wait go one step in under it;  a paging or asking line there is refused
    - when its things are a type of their own, that type says where, a brace naming the OTHER type's id:
      `it is loaded from "/posts/{post's id}/comments"`, and the post says only `its "comments" is a list of comments`.
      Spell's examples and the ingest write such lists this way.
      In Spanish, the brace is `{identificador de post}`:  `se carga desde "/posts/{identificador de post}/comments"`.
  - answers only to a question, in the forecast's block:  `it is asked for by its latitude and longitude`;
    a read without both won't compile
  - its pace:  `it takes up to 80 requests a second`
  - what one list does for itself, in its type's own block beside `it is loaded from "/dishes"`, not indented
    (a type's own line wins for its list;  the place's lines still hold for every other list):
    - `it filters by cuisine and cook-id`, the fields it filters on, one dashed word each
    - `it searches names with "search"`
    - `it sorts by title`;  `it sorts with "order_by"`, then `it can be sorted by:` with one named sort a line under it:
      ```text
      it can be sorted by:
      	- "creation" as "created_at"
      	- "completion" as "recency", by end time
      ```
      `, by end time` says the field when the value doesn't name one.
      - Each runs newest first only.  A page's sort the other way round (`the first 50 measurements sorted by the
        order`, set oldest first) asks for newest first from the end of the list, and turns it round:  the oldest 50
        there are.  Then two requests:  the first 50 says how many there are, the second reads the last 50
        (`?offset=` that many less 50).  A list that doesn't say how many, or pages by cursor, turns round the first 50.
    - any field:  `it can be sorted by any field, with "sort"`, `it can be filtered by any field, with "field" and "value"`
    - its paging, `its next page is asked for with ...` and `it gives up to 50 at a time`;  its refresh and wait
      (above);  `it announces changes at ...`
  - Lists side by side (one of hours, one per measure) read as one thing per hour, and a map keyed by a code
    (`"EUR": { ... }`) as a list of things with a code:  neither needs a line.
    - A map keyed by a name that repeats from thing to thing (each part's own `"front": { ... }` socket) reads the same
      when its thing declares a `key` in place of a `code`:  `a "socket" is a thing` / `its "key" is text`.
      Not an `id`:  an id names one thing in the whole program.
    - At any depth:  a part's parts, and theirs, are lists too.
- Asking how many:  `if there are no recipes`, `if there are less than 2 recipes where it is quick`, anywhere a condition reads.
  - Not the rider `if there are none:`, under a read in a drawing, which says no noun.
- A failure's words alone, its Try again kept:  `if that fails say "Can't reach the cookbook."`;
  `if that fails:` with lines under it draws them instead, `the error` there the failure's words:
  `<failed><text>{the error}</text></failed>`.
  - In an action, `if that fails:` runs under the line above it:  `set found to every recipe`, then `if that fails:`.
- A new answer on its way, the old one still showing:  `if the matches are still arriving`
  (Spanish's `si las coincidencias todavía están llegando`, or `... están llegando todavía`).
  - The same words as a read's first load, `still waiting`.
  - True only while a value that has already shown is read again:  a new search, `reload the recipes`.
  - A first load is never still arriving:  that's the `<loading>`, or `while waiting`.
  - Only what's read from a place, and what's worked out from it, can be;  a place's own check every 30 seconds doesn't count.
  - So a small mark beside the old matches says a new answer is coming:
    `<if the matches are still arriving><text size="small" color="grey">Asking again…</text></if>`.
  - A type with its own property `still arriving` reads that instead, with a warning (S130).
- A model's reply, word by word:  `its "answer" is the model's reply to the question, as it comes`
  (Spanish's `su "respuesta" es la respuesta del modelo a la pregunta, a medida que llega`).
  - Its value is the text that's come so far:  empty until the first words, longer with each piece.
    A check on it sees what's come so far.
  - Without `, as it comes`, the whole reply at once, when its last word is in:  `the model's reply to the question`.
  - Where its question comes from:
    - after `to`:  `the model's reply to "Tell me a joke about" && its topic`
    - none said:  the thing's own field `question` (Spanish's `pregunta`)
    - or a step asks it, `ask the model the question` (Spanish's `preguntar al modelo la pregunta`), and a reply with no
      question of its own shows what was asked last
    - none of those:  a warning (S132), as nothing asks it
  - Asked again as the question changes;  an empty question, or the same one again, asks nothing.
    So a form that writes on leave, `<form value={it} apply="on leave">`, asks once per question, not once per letter.
  - Where it is:  `if the answer is still waiting` (asked, nothing yet), `still arriving` (until its last word),
    `complete` (all in).  Spanish's `todavía está esperando`, `todavía está llegando`, `está completa`.
    - A program's own field of those words wins, with a warning (S130):  a to-do's `if the task is complete`.
  - Set into something saved, it's saved once the whole reply is in, never a part.
- The model is a place of its own kind, asked a question, its reply coming word by word:
  - `model is an anthropic model`, `writer is an openai model`, `helper is a model server at "..."`
    (Spanish's `un modelo de anthropic`, `un modelo de openai`, `un servidor de modelos en "..."`).
  - Its kind says the address, where the secret goes, and how the reply comes;  its line under it, which secret:
    `it is authenticated with the secret "ANTHROPIC_API_KEY"`, the page server adding it to each question.
  - Which model, and the longest reply:  `it uses "claude-sonnet-5-5"`, `its replies are at most 2000 tokens`
    (Spanish's `usa "..."`, `sus respuestas tienen como mucho 2000 tokens`).
    Without them, Spell's default model for that kind, and a long limit.
  - Or a web server, every choice written out:  `it replies at "/v1/messages", the way anthropic does`
    (Spanish's `contesta en "/v1/messages", como anthropic`).
- When a place is read:  a page reads only what it draws, as it draws it.  Spell never reads ahead.
  - Lists one drawing asks for at once go in one request, where the place can take several.
  - A collection every page needs at once can say so, a line in its type's block:  `it is read on startup`
    (Spanish's `se lee al arrancar`).  It's read as the program starts, its first page, and kept.
    Nothing else is, and nothing is by default.
- How many a list draws at a time:  `show them 12 at a time`, or `page-size="12"` on a `<for>`;
  a page holds that many, and scrolling draws that many more.
- A name in quotes can hold a number:  `its "isbn 10" is text`, and `its isbn 10` reads it.
- A field finds the server's own spelling by its words:  `its "cook name" is text`.
  - It reads `cook_name` or `cookName`.
  - Even `Cook Name`.
  - Only a name that really differs says so, on its own line:  `its "title" is text, stored as "dish_name"`.
  - A number written as text reads as one:  `"172"`, `"1,200"`.
    A field the server didn't send is nothing, not 0.
  - The server's word for none:  `its "servings" is a number or "unknown"`, quiet, and what saving nothing writes back.
  - A yes or no the server sends as null is no, unless it says `its "passed" is yes, no or nothing`:
    then null is nothing, and `its passed is no` only a real no.
  - A list of choices the server may send as null says so the same way:  `its "layer" is one of subsystems, qos, cryo or nothing`
    (Spanish `uno de a, b o nada`).
    - `nothing` is no choice of it:  its choices are `subsystems`, `qos` and `cryo`, and a list of choices never holds
      the word `nothing`.
    - Unset, or null from the server, it's nothing:  `its layer is nothing` is true, and setting it to nothing warns of
      nothing.  A plain list of choices starts at its first.
  - Rarely needed, as the ingest writes them when it sees it:  `it writes numbers like "1.200,5"`, `it writes names like "cook_name"`.
- The person using the program, who may not be whoever wrote it:  `they`, `them`.
  - Or `their name`, `the person`.
  - `add a new recipe with cook = them`
- A place can't do what it can't do, and the compiler says so at that line:
  - a write to a sheet won't compile
  - a key written into a program won't compile:  name it, `it is authenticated with the secret "COOKBOOK_KEY"`, and keep it on a server side
  - a web server can't announce what changed, so it warns until a line says how often to ask
  - an airtable warns that the last save wins, of fields it works out, and of a missing id column or key;  its key stays on a server side
- There's no save step:  changing a recipe keeps it.  `a draft of the recipe`, then `save the draft`, is for an Edit screen with a Cancel button.
- Removing from the place:  `remove saved favourites with the same address`, or `remove favourites from the favourites where ...`.
  - Each match leaves its place in one go, one Undo;  refused on a read-only place.
  - A loop over a read goes round a copy, so removing each one as it goes reaches every match.
- A new thing with its fields:  `a new card with suit hearts, rank queen`;  `with the suit` takes the suit in reach.
- A type with no place stays in memory.
- A place is known by its project as well as its name:  `@spell/examples/StarWars#star_wars`.
  - So two libraries that each have a `store` both work in one program, whichever is imported first.
  - People still see the name alone:  the sign-in bar, the editor's Inspector.
  - The catch:  places of projects with no address (a test's) go by the name alone, so two of one name there
    are a compile error, naming both projects.
- Python saves to five kinds of place:  a database on this device, a data folder, a sheet, an Excel file
  and an atmosphere account.  A Python project with any other kind of place doesn't compile, and says why.

## See also

- The guide:  [The Spell Language](../guides/spell-language/spell-language.html), in the kit's guides/ folder
- [README-parser](README-parser.md):  what a rule is underneath, how a choice is settled, and how scope lets
  earlier lines teach later ones
- [README-rulex](README-rulex.md):  the little language every syntax string here is written in
- [README-targets](README-targets.md):  what each writer makes of the Spell tree, and what Python can't do yet
- [README-core](README-core.md):  what compiled Spell calls:  `Thing`, `List`, drawing, events, positions from 1
- [the `spell` folder's AGENTS.md](src/spell/AGENTS.md):  the rules for writing rules, for when you add one
