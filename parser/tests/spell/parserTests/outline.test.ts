import { describe, test, expect } from "vite-plus/test"

import { P } from "spell/parser/parser"
import { SP } from "spell/parser/spell"
import { parseSpellProject, runSpellFiles, type RunOptions } from "spell/parser/spell/test"

/**
 * The OUTLINE style (epic page `outline-spell`):  a type's heading, `a card is a thing where:`, then a bulleted
 * body all about cards -- `it` / `its` meaning a card.
 * - Each outline must compile to EXACTLY what today's sentence style does for the same lines (epic page Q1:
 *   both styles, same meaning).
 * - The rules are `TypeDeclaration` (`rules/classes/TypeDeclaration.ts`), `subject_it` / `subject_its` (`types/`),
 *   and each member rule's `{type:subject_it}` syntax.
 */
describe("outline style", () => {
  test("a worked-out value with `its` outranks a stored property's line that reads only its start (epic `data` I1)", () => {
    const { files } = parseSpellProject([
      {
        path: "/test.spell",
        contents: [
          "a card is a thing:",
          '\t- its "rank" is a number',
          "a deck is a thing:",
          '\t- its "cards" is a list of cards',
          '\t- its "high cards" is cards in its cards where its rank > 10',
          '\t- its "other" is a card'
        ].join("\n")
      }
    ])
    const [file] = files
    expect(file!.errors).toEqual([])
    expect(file!.compiled).toContain("get highCards() {")
    expect(file!.compiled).toContain("return core.filter(this.cards, (card) => card.rank > 10)")
    // what reads the same words either way stays a stored property
    expect(file!.compiled).toContain('declareProp("other"')
  })

  test("a type's bulleted body compiles as its sentences do", () => {
    const sentences = [
      "a pile is a list of cards",
      "a card is a thing",
      "a card has a name as text",
      "a card has a direction as either up or down",
      "a card has a rank as a number",
      "a card has a suit as one of clubs, diamonds, hearts or spades",
      'a card "is face up" if its direction is up',
      'a card "is a (suit)" for its suits',
      "the color of a card is red if its suit is either diamonds or hearts otherwise it is black",
      'the short name of a card is: its rank + " of " + its suit',
      "a card belongs to one pile"
    ]
    const outline = [
      "a pile is a list of cards",
      "a card is a thing where:",
      "\t- it has a name as text",
      '\t- its "direction" is either up or down',
      '\t- its "rank" is a number',
      '\t- its "suit" is one of clubs, diamonds, hearts or spades',
      '\t- it "is face up" if its direction is up',
      '\t- it "is a (suit)" for its suits',
      '\t- its "color" is red if its suit is either diamonds or hearts otherwise it is black',
      '\t- its "short name" is: its rank + " of " + its suit',
      "\t- it belongs to a pile"
    ]
    const expected = compile(sentences)
    expect(compile(outline)).toBe(expected)
    // and the members went INTO the class
    expect(expected).toMatch(/export class Card extends Thing \{[^]*get color\(\)/)
  })

  test("a list type's body, a quoted type name, `with:` and a bare `:`", () => {
    const sentences = ["a card is a thing", "a deck is a list of cards", "a deck has with jokers as yes or no"]
    for (const outline of [
      ['a "card" is a thing', 'a "deck" is a list of cards with:', '\t- its "with jokers" is yes or no'],
      ["a card is a thing:", "a deck is a list of cards:", "\t- it has with jokers as yes or no"]
    ]) {
      expect(compile(outline)).toBe(compile(sentences))
    }
  })

  test('`it is saved inline` and `its "dates" is a list of ...` compile as their sentences do', () => {
    const sentences = [
      "a person is a thing",
      "a dated-event is a thing",
      "a dated-event has a label as text",
      "a dated-event is saved inline",
      "a person has dates as a new list of dated-events"
    ]
    const outline = [
      "a person is a thing where:",
      '\t- its "dates" is a list of dated-events',
      "a dated-event is a thing where:",
      "\t- it has a label as text",
      "\t- it is saved inline"
    ]
    const expected = compile(sentences)
    expect(compile(outline)).toBe(expected)
    expect(expected).toContain("static savedInline = true")
    expect(expected).toContain('itemType: "DatedEvent"')
  })

  test("`it` inside a getter's body is the instance, not the type", () => {
    const outline = ["a card is a thing where:", "\t- it has a rank as a number", '\t- its "double" is: its rank * 2']
    expect(compile(outline)).toContain("return this.rank * 2")
  })

  test("`it` / `its` as a subject only work in a type's body", () => {
    const { files } = parseSpellProject([
      { path: "/test.spell", contents: "a card is a thing\nit has a rank as a number" }
    ])
    expect(files[0]!.errors).toEqual([
      `2:0 "it" and "its" mean a type only in its outline, indented under e.g. "a card is a thing where:"`
    ])
  })

  test("a property's quotes are optional:  `its rank is ...` (epic page Q4)", () => {
    const quoted = [
      "a card is a thing where:",
      '\t- its "rank" is a number',
      '\t- its "name" is text',
      '\t- its "double" is: its rank * 2',
      '\t- its "color" is red if its rank is 1 otherwise it is black'
    ]
    const bare = [
      "a card is a thing where:",
      "\t- its rank is a number",
      "\t- its name is text",
      "\t- its double is: its rank * 2",
      "\t- its color is red if its rank is 1 otherwise it is black"
    ]
    expect(compile(bare)).toBe(compile(quoted))
    expect(compile(quoted)).toContain('this.declareProp("name", { type: "text" })')
  })

  test("without its article, only a TYPE makes a declaration:  `its x is total` is a getter (issue I2)", () => {
    expect(compile(["total is 5", "a card is a thing where:", "\t- its x is total"])).toContain("return total")
  })

  test('`- it "rank" is ...` says to write `its` (epic page todo T3)', () => {
    const { files } = parseSpellProject([
      { path: "/test.spell", contents: 'a card is a thing where:\n\t- it "rank" is a number' }
    ])
    expect(files[0]!.errors).toEqual([`2:3 A property starts "its":  write its "rank" is ...`])
  })

  test("quoted property names in the sentence style (epic page J3, option C)", () => {
    const sentences = [
      "a card is a thing",
      "a card has a suit as one of clubs, diamonds, hearts or spades",
      "cards have a direction as either up or down",
      'the short name of a card is: "x" + its suit',
      "the color of a card is red if its suit is either diamonds or hearts otherwise it is black"
    ]
    const quoted = [
      "a card is a thing",
      'a card has a "suit" as one of clubs, diamonds, hearts or spades',
      'cards have a "direction" as either up or down',
      'the "short name" of a card is: "x" + its suit',
      'the "color" of a card is red if its suit is either diamonds or hearts otherwise it is black'
    ]
    expect(compile(quoted)).toBe(compile(sentences))
  })

  describe('`its "status" as one of ...`:  the same as `is one of` (epic `data` J289)', () => {
    const IS = ['a "job" is a thing', '\tits "status" is one of pending, running or errored']

    test("English:  `its ... as one of`, `as either`, and `it has a ... as one of`", () => {
      const expected = compile(IS)
      expect(compile([IS[0]!, '\tits "status" as one of pending, running or errored'])).toBe(expected)
      expect(compile([IS[0]!, '\tit has a "status" as one of pending, running or errored'])).toBe(expected)
      expect(compile([IS[0]!, '\tits "status" as either pending, running or errored'])).toBe(expected)
      // its length, as on any property's line
      expect(compile([IS[0]!, '\tits "status" as one of pending or done, with maximum length 10'])).toContain(
        'rules: [{ type: "maxLength", value: "10" }]'
      )
    })

    test("Spanish:  `su ... como uno de`", () => {
      const es = (line: string) => {
        const { files } = parseSpellProject([
          { path: "/test.es.spell", contents: ['un "trabajo" es una cosa', `\t${line}`].join("\n") }
        ])
        expect(files[0]!.errors).toEqual([])
        return withoutComments(files[0]!.compiled)
      }
      const expected = es('su "estado" es uno de pendiente, corriendo o fallido')
      expect(es('su "estado" como uno de pendiente, corriendo o fallido')).toBe(expected)
      expect(expected).toContain('static Estados = ["pendiente", "corriendo", "fallido"]')
    })

    test("its long form says `as` once", () => {
      const { files } = parseSpellProject([
        {
          path: "/test.spell",
          contents: ["a pile is a thing", IS[0], '\tits "status" as one of pending or done'].join("\n")
        }
      ])
      expect(longFormsOf(files[0]!.match!)).toEqual(["a job has a status as one of pending or done"])
    })

    test("only choices:  `its ... as a number` is still an error", () => {
      const { files } = parseSpellProject([
        { path: "/test.spell", contents: [IS[0], '\tits "count" as a number'].join("\n") }
      ])
      expect(files[0]!.errors).not.toEqual([])
    })
  })

  test("a quoted type can be named above its line (issue I1)", () => {
    const quoted = compile(["the card is a new card", 'a "card" is a thing'])
    expect(quoted).toBe(compile(["the card is a new card", "a card is a thing"]))
  })

  test.each([
    ["after a comma", ['a "playing card" is a thing, aka "card"']],
    ["before its `is`", ["a playing card aka card is a thing"]]
  ])("a type's short name, said %s, is known on the lines above it (epic `language` T104)", (_where, typeLine) => {
    const above = ["set the card to a new card", "a hand is a list of cards"]
    const compiled = compile([...above, ...typeLine])
    expect(compiled).toContain("card = new PlayingCard()")
    expect(compiled).toMatch(/itemType: "PlayingCard"|return PlayingCard/)
  })

  test("a type's short name, by a scan:  English's `aka`, Spanish's `alias`, a comment after it left out", () => {
    const lines = [
      'a "playing card" is a thing, aka "card"  -- A playing card',
      "a bank account aka account is a thing"
    ]
    expect(Object.fromEntries(SP.spellParser.declaredShortNames(lines.join("\n")))).toEqual({
      "playing-card": "card",
      "bank-account": "account"
    })
    const spanish = SP.Language.for("es").parser
    expect(Object.fromEntries(spanish.declaredShortNames('una "carta de juego" es una cosa, alias "carta"'))).toEqual({
      "carta-de-juego": "carta"
    })
  })

  describe("a heading without a colon (P10):  the indented lines under it are its body", () => {
    const withColon = ["a card is a thing where:", "\t- its rank is a number", "\t- suit is one of clubs or spades"]

    test("no `where:`, or `where` alone:  the same body", () => {
      const expected = compile(withColon)
      expect(compile(["a card is a thing", ...withColon.slice(1)])).toBe(expected)
      expect(compile(["a card is a thing where", ...withColon.slice(1)])).toBe(expected)
    })

    test("a list type's sub-type:  `a stock-pile is a pile`, then its guard", () => {
      const sentences = [
        "a card is a thing",
        "a pile is a list of cards",
        "a stock-pile is a pile",
        "a stock-pile can give up a card if: the card is its last card"
      ]
      const outline = [...sentences.slice(0, 3), "\t- can give up a card if: the card is its last card"]
      expect(compile(outline)).toBe(compile(sentences))
    })

    test("nothing indented under it:  the type alone, as before", () => {
      expect(compile(["a card is a thing", "a card has a rank as a number"])).toBe(
        compile(["a card is a thing:", "a card has a rank as a number"])
      )
    })
  })

  test("`every pile`:  every pile the program made, sub-types too, in the order made (P16)", () => {
    const run = runSpell(
      [
        "a card is a thing",
        "a pile is a list of cards",
        "a tableau is a pile",
        'set a to a new pile with name = "a"',
        'set b to a new tableau with name = "b"',
        "set piles to every pile",
        "set tableaus to every tableau"
      ],
      { registered: true }
    )
    const { piles, tableaus } = run("piles, tableaus") as {
      piles: { items: { name: string }[] }
      tableaus: { items: unknown[] }
    }
    expect(piles.items.map(({ name }) => name)).toEqual(["a", "b"])
    expect(tableaus.items.length).toBe(1)
  })

  test("`is in a tableau`:  in any of the program's tableaus, sub-types too (epic `language` P55)", () => {
    const run = runSpell(
      [
        "a card is a thing",
        "a pile is a list of cards",
        "a tableau is a pile",
        "set card to a new card",
        "set other to a new card",
        "set a to a new pile",
        "set b to a new tableau",
        "add card to b",
        "add other to a",
        "set found to card is in a tableau",
        "set missing to other is in a tableau",
        "set held to other is in a pile"
      ],
      { registered: true }
    )
    expect(run("found, missing, held")).toEqual({
      found: true,
      missing: false,
      held: true
    })
  })

  describe("a kind declared BELOW a line is in its family there (epic `language` J177)", () => {
    test("the scan says what each type is a kind of:  its abilities and its comment left out", () => {
      const lines = [
        'a "stock pile" is a pile with layout "stacked"  -- where the cards wait',
        'a "card" is a draggable two sided view  -- A playing card',
        "a deck is a list of cards",
        'a "score" is a number',
        "klondike is a card game"
      ]
      expect(Object.fromEntries(SP.spellParser.declaredSuperTypes(lines.join("\n")))).toEqual({
        "stock-pile": "Pile",
        card: "TwoSidedView"
      })
      const spanish = SP.Language.for("es").parser
      const es = ['una "pila de descartes" es una pila con disposición "apilada"', "una carta es una cosa arrastrable"]
      expect(Object.fromEntries(spanish.declaredSuperTypes(es.join("\n")))).toEqual({
        "pila-de-descartes": "Pila",
        carta: "Thing"
      })
    })

    test('`the card is in the stock` above `a "stock pile" is a pile`:  the card\'s own pile says, no search', () => {
      const compiled = compile([
        "a card is a thing",
        "a pile is a list of cards",
        "a card belongs to one pile",
        "set card to a new card",
        "set stock to a new stock pile",
        "set found to card is in stock",
        'a "stock pile" is a pile'
      ])
      expect(compiled).toContain("found = card.pile === stock")
    })
  })

  test("`the piles` is `every pile` (P23);  a variable called `piles` keeps its meaning", () => {
    const lines = ["a pile is a thing", "a tableau is a pile", 'set a to a new pile with name = "a"']
    const run = runSpell([...lines, "set found to the piles"], { registered: true })
    const { found } = run("found") as { found: { items: { name: string }[] } }
    expect(found.items.map(({ name }) => name)).toEqual(["a"])
    expect(compile([...lines, "set count to the count of the tableaus"])).toContain("core.everyThing(Tableau)")
    expect(compile([...lines, "set piles to 3", "set count to the piles"])).toMatch(/count = piles$/m)
  })

  test("`- can never take a card`:  a pile takes nothing unless its kind says;  `the first pile in the piles where ...`", () => {
    const run = runSpell(
      [
        "a card is a thing",
        "a pile is a list of cards where:",
        "\t- can never take a card",
        "a tableau is a pile where:",
        "\t- can take a card if: it is empty",
        "set card to a new card",
        'set a to a new pile with name = "a"',
        'set b to a new tableau with name = "b"',
        "set taker to the first pile in the piles where it can take the card",
        "set name to the name of taker"
      ],
      { registered: true }
    )
    expect(run("name")).toEqual({ name: "b" })
  })

  test('in a quoted phrase only `(...)` is a parameter:  `"is a number card"` is a getter, `isANumberCard`', () => {
    const compiled = compile([
      "a card is a thing where:",
      '\t- it "is a number card" if yes',
      '\t- it "is (n as a number) away" if yes'
    ])
    expect(compiled).toContain("get isANumberCard()")
    expect(compiled).toContain("isNAway(n) {")
  })

  test("`unicode 1F0A0` is the character, written in hex;  `unicode code` one worked out as the program runs", () => {
    const run = runSpell([
      "set back to unicode 1F0A0\t\t// a comment after it",
      "set heart to unicode 2665",
      "set base to 127137",
      "set ace to unicode base",
      "set next to unicode (base + 1)",
      "set none to unicode 1.5"
    ])
    expect(run("back, heart, ace, next, none")).toEqual({ back: "🂠", heart: "♥", ace: "🂡", next: "🂢", none: "" })
  })

  test("`unicode 1F0A0 + n` ADDS to the code point;  `hex 1F0A0` is a number;  a character of text is a whole one", () => {
    const run = runSpell([
      "set column to 1",
      "set ace to unicode 1F0A0 + column",
      "set queen to unicode 1F0A0 + column + 12",
      "set start to hex 1F0A0",
      "set next to unicode (start + 1)",
      'set second to character 2 of "🂡🂢🂣"',
      'set last to the last character of "🂡🂢🂣"'
    ])
    expect(run("ace, queen, start, next, second, last")).toEqual({
      ace: "🂡",
      queen: "🂭",
      start: 0x1f0a0,
      next: "🂡",
      second: "🂢",
      last: "🂣"
    })
  })

  test("a call that's all words beats a built-in reading:  `{draw its placeholder}` is the pile's own method", () => {
    const compiled = compile([
      "a card is a thing",
      "a pile is a viewable list of cards where:",
      "\t- to draw its placeholder:",
      '\t\treturn <ui-button appearance="basic"/>',
      "\t- to draw it:",
      "\t\treturn <div>{draw its placeholder}</div>"
    ])
    expect(compiled).toContain("this.drawItsPlaceholder()")
    expect(compiled).not.toContain("this.placeholder")
  })

  describe("names of several words (P26)", () => {
    test("a variable:  declared by `set start pile to ...`, read by its words, the same as `start-pile`", () => {
      const run = runSpell([
        "a pile is a list of numbers",
        "set start pile to a new pile",
        "set anything changed to no",
        "if anything changed is no",
        "\tadd 1 to start pile",
        "add 2 to the start pile",
        "add 3 to start-pile",
        "set count to the number of items in start pile"
      ])
      expect(run("count")).toEqual({ count: 3 })
    })

    test("words a variable doesn't go by aren't a read;  a name can't hold `to`", () => {
      expect(() => runSpell(["set start pile to 1", "set x to end pile"])).toThrow(/parse errors/)
      expect(() => runSpell(["set cards to move to 1"])).toThrow(/parse errors/)
    })

    test("an event:  `on card click` hears `fire event card-click`, and the other way round", () => {
      const lines = [
        "on card click with a card",
        "\tprint 1",
        "fire event card click with card = 1",
        "trigger card-click"
      ]
      const compiled = compile(lines)
      expect(compiled).toContain('on("card-click"')
      expect(compiled.match(/trigger\("card-click"/g)).toHaveLength(2)
    })

    test('a type\'s phrase:  `- it "is over" if ...` on `tic tac toe` is a getter of `TicTacToe` (epic `debut` P8)', () => {
      const compiled = compile([
        "tic tac toe is an app where:",
        '\t- its "winner" is text',
        '\t- it "is over" if its winner is not ""',
        'a "big thing" is a thing',
        'a big thing "is done" if it is a big thing'
      ])
      expect(compiled).toMatch(/export class TicTacToe extends App \{[^]*get isOver\(\)/)
      expect(compiled).toMatch(/export class BigThing extends Thing \{[^]*get isDone\(\)/)
      expect(compiled).not.toContain("prototype")
    })
  })

  describe("methods before their definitions (P22)", () => {
    test("a call above its definition:  in a type's body, at the top, before a later method", () => {
      const run = runSpell([
        "game is an app where:",
        "\t- its score is a number",
        "\t- to reset:\n\t\tset its score to 0\n\t\tadd a point",
        "\t- to add a point:\n\t\tset its score to its score + 1",
        "reset",
        "play the game",
        "to play a game:\n\tadd a point\n\tadd a point",
        "set score to the score of game"
      ])
      expect(run("score")).toEqual({ score: 3 })
    })

    test("from another file:  one loaded before the method's", () => {
      const run = runSpellFiles([
        { path: "/A.spell", contents: "set x to double 21" },
        { path: "/B.spell", contents: "to double (n as a number):\n\treturn n * 2" }
      ])
      expect(run("x")).toEqual({ x: 42 })
    })

    test("the scan finds a type's questions, its body left out (epic `language` I154)", () => {
      const lines = [
        "a card  -- what auto play asks of a card",
        '\tit "can go up" if it is high',
        '\t- "is high" if: its rank > 10',
        'a pile "is tall" if its size > 3',
        '\tits "suit" is a suit'
      ]
      expect(SP.spellParser.declaredMethods(lines.join("\n"))).toEqual([
        'card\tit "can go up" if',
        'card\t"is high" if:',
        '\ta pile "is tall" if'
      ])
      const spanish = SP.Language.for("es").parser
      expect(spanish.declaredMethods('una carta\n\t"puede subir" si es alta')).toEqual(['carta\t"puede subir" si'])
    })

    test("a type's question declared BELOW the app is asked in its action:  in a `where`, and an `or` (epic `language` I154)", () => {
      const run = runSpell(
        [
          "a card is a thing",
          "\tits rank is a number",
          "game is an app",
          "\tto choose",
          "\t\tset picked to the last card in the cards where it is low",
          "\t\t\tor the first card in the cards where it can go up",
          "\t\treturn the rank of picked",
          "set high to a new card with rank = 12",
          "set top to choose",
          "a card  -- what the game asks of a card",
          '\tit "can go up" if its rank > 10',
          '\tit "is low" if its rank < 3'
        ],
        { registered: true }
      )
      expect(run("top")).toEqual({ top: 12 })
    })
  })

  describe("one-of-a-kind apps (P21):  `solitaire is an app where:`", () => {
    test("the type and its one instance, made after every class, even one declared below", () => {
      const run = runSpell([
        "game is an app where:",
        "\t- its score is a number",
        '\t- its clubs is a new pile with name = "clubs"',
        "\t- to add a point:\n\t\tset its score to its score + 1",
        "a pile is a thing",
        "\t- to play it:\n\t\tadd a point",
        "set the score of game to 0",
        "add a point",
        "play the clubs of game",
        "set score to the score of the game",
        "set clubs to the name of the clubs of game"
      ])
      // bare calls anywhere:  at the top, and in another type's method
      expect(run("score, clubs")).toEqual({ score: 2, clubs: "clubs" })
    })

    test("compiles to the class, then `export const game = new Game()`;  `a game is an app` makes none", () => {
      // an app is a view:  its element is `<test-project-app>` (epic `elemental-spell` Q62)
      const app =
        'export class Game extends App {\n  static elementTag = core.defineElement(this, "test-project", "App")\n}'
      expect(compile(["game is an app"])).toBe(`${app}\nexport const game = new Game()`)
      expect(compile(["a game is an app"])).toBe(app)
    })

    test("only an app", () => {
      expect(() => runSpell(["game is a thing"])).toThrow(/parse errors/)
    })

    // epic `elemental-spell` C27
    test("a declared kind of several words:  `klondike is a card game`, `high scores is a score page`", () => {
      const game = ['a "card game" is an app where:', '\t- its "name" is "game"']
      const klondike = compile([...game, "klondike is a card game:", '\t- its "name" is "Klondike"'])
      expect(klondike).toContain("export class Klondike extends CardGame {")
      expect(klondike).toContain("export const klondike = new Klondike()")

      const scores = compile([
        'a "score page" is a page where:',
        '\t- its "title" is "Scores"',
        "high scores is a score page"
      ])
      expect(scores).toContain("export class HighScore extends ScorePage {")
      expect(scores).toContain("export const highScores = new HighScore()")
    })

    test("an undeclared kind of several words is no guess:  still not understood", () => {
      expect(() => compile(["klondike is a card game:", '\t- its "name" is "Klondike"'])).toThrow(/Don't understand/)
    })

    test("`if klondike is a card game` stays a test of its kind, not a declaration", () => {
      const lines = ['a "card game" is an app', "klondike is a card game", "if klondike is a card game", "\tprint 1"]
      expect(compile(lines)).toContain("if (klondike instanceof CardGame) core.console.log(1)")
    })

    // epic `elemental-spell` J50:  the scan before parsing finds it, so a line ABOVE it can name its type
    test("a line above `klondike is a card game` can name `klondike`", () => {
      const lines = [
        'a "card game" is an app',
        "to check it (x):",
        "\tif x is a klondike",
        "\t\tprint 1",
        "klondike is a card game"
      ]
      const { files } = parseSpellProject([{ path: "/test.spell", contents: lines.join("\n") }])
      expect(files[0]!.errors).toEqual([])
      expect(files[0]!.compiled).toContain("instanceof Klondike")
      expect(SP.spellParser.declaredTypes(lines.join("\n"))).toEqual(["card-game", "klondike"])
    })

    test("the scan invents nothing:  an undeclared kind, a test of a kind, any other `x is a y`", () => {
      const scan = (...lines: string[]) => SP.spellParser.declaredTypes(lines.join("\n"))
      expect(scan("klondike is a card game")).toEqual([])
      expect(scan('a "card game" is a thing', "klondike is a card game")).toEqual(["card-game"])
      expect(scan('a "card game" is an app', "if klondike is a card game", "\tprint 1")).toEqual(["card-game"])
      expect(scan("the score is a number", "x is a list")).toEqual([])
    })

    test("a kind of a kind, a page, a longer line:  `klondike is a fancy game for two:`", () => {
      const scan = (...lines: string[]) => SP.spellParser.declaredTypes(lines.join("\n"))
      expect(
        scan("klondike is a fancy game for two:", 'a "fancy game" is a card game', 'a "card game" is an app')
      ).toEqual(["fancy-game", "card-game", "klondike"])
      expect(scan("high scores is a score page where:", 'a "score page" is a page')).toEqual([
        "score-page",
        "high-scores"
      ])
      expect(scan("leaderboard is a page")).toEqual(["leaderboard"])
    })

    test("its kind known to the scope, from another file:  `klondike is a card game`", () => {
      const { files } = parseSpellProject([
        { path: "/game.spell", contents: 'a "card game" is an app' },
        {
          path: "/klondike.spell",
          contents: ["to check it (x):", "\tif x is a klondike", "\t\tprint 1", "klondike is a card game"].join("\n")
        }
      ])
      expect(files.flatMap((file) => file.errors)).toEqual([])
      expect(files[1]!.compiled).toContain("instanceof Klondike")
    })

    test("a method in its body is called ahead:  `- to deal:` under `klondike is a card game where:`", () => {
      const lines = ['a "card game" is an app', "klondike is a card game where:", "\t- to deal:", "\t\tprint 1"]
      expect(SP.spellParser.declaredMethods(lines.join("\n"))).toEqual(["klondike\tto deal"])
    })

    test("the properties a file declares, by a scan:  body lines and top lines", () => {
      const lines = [
        "a card has a suit",
        'cards have a "rank" as a number',
        "the short rank of a card is: 1",
        "a game is a thing:",
        "\t- it has a deck",
        "\t- has a stock pile as a pile",
        '\t- its "score" is 1',
        "\t- to play it:",
        "\t- bank is a number"
      ]
      expect(SP.spellParser.declaredProperties(lines.join("\n"))).toEqual([
        "card\tsuit",
        "cards\trank",
        "card\tshort rank",
        "game\tdeck",
        "game\tstock pile",
        "game\tscore",
        "game\tbank"
      ])
      const spanish = SP.Language.for("es").parser
      const es = [
        "una carta tiene un palo",
        "un juego es una cosa:",
        "\t- tiene un mazo como un mazo",
        '\t- su "nota" es 1'
      ]
      expect(spanish.declaredProperties(es.join("\n"))).toEqual(["carta\tpalo", "juego\tmazo", "juego\tnota"])
    })

    test.each(["is", "as"])(
      'a choice said `its "card kind" %s one of ...` is known above its type\'s line (epic `ingest` I83)',
      (verb) => {
        const { files } = parseSpellProject([
          {
            path: "/test.spell",
            contents: [
              "a hand is a thing:",
              '\t- its "cards" is a list of cards',
              '\t- its "faces" is cards in its cards where its card kind is "face"',
              "a card is a thing:",
              `\t- its "card kind" ${verb} one of face, number or ace`
            ].join("\n")
          }
        ])
        expect(files[0]!.errors).toEqual([])
        expect(files[0]!.compiled).toContain('return core.filter(this.cards, (card) => card.cardKind === "face")')
      }
    )

    test.each(["a deck", "a card deck"])(
      'a question reads a property of two words on %s:  `it "has cards" if its card count > 0` (epic `ingest` I38)',
      (type) => {
        const { files } = parseSpellProject([
          {
            path: "/test.spell",
            contents: [
              `${type} is a thing where:`,
              '\t- its "cards" is a list of numbers',
              '\t- its "card count" is the number of items in its cards',
              '\t- it "has cards" if its card count > 0'
            ].join("\n")
          }
        ])
        expect(files[0]!.errors).toEqual([])
        expect(files[0]!.compiled).toContain("return this.cardCount > 0")
      }
    )

    test("the scan finds a choice said with `as`:  `its ... as one of`, Spanish `su ... como uno de`", () => {
      const en = ["a card is a thing:", '\t- its "card kind" as one of face or number']
      expect(SP.spellParser.declaredProperties(en.join("\n"))).toEqual(["card\tcard kind"])
      const spanish = SP.Language.for("es").parser
      const es = ["una carta es una cosa:", '\t- su "tipo de carta" como uno de figura o número']
      expect(spanish.declaredProperties(es.join("\n"))).toEqual(["carta\ttipo de carta"])
      // a value kind's own line, `- "suits" as one of ...`, is still no property
      expect(
        SP.spellParser.declaredProperties(["a deck is a thing:", '\t- "suits" as one of clubs or hearts'].join("\n"))
      ).toEqual([])
    })

    test("in Spanish, the scan:  `puntuaciones altas es una página de puntos`", () => {
      const spanish = SP.Language.for("es").parser
      const lines = ['una "página de puntos" es una página', "puntuaciones altas es una página de puntos"]
      expect(spanish.declaredTypes(lines.join("\n"))).toEqual(["página-de-puntos", "puntuaciones-altas"])
      expect(spanish.declaredTypes("si el juego es una página de puntos")).toEqual([])
    })

    test("in Spanish:  `puntuaciones altas es una página de puntos`", () => {
      const lines = [
        'una "página de puntos" es una página donde:',
        '\t- su "título" es "Puntos"',
        "puntuaciones altas es una página de puntos"
      ]
      const { files } = parseSpellProject([{ path: "/test.es.spell", contents: lines.join("\n") }])
      expect(files[0]!.errors).toEqual([])
      expect(files[0]!.compiled).toMatch(/export class \S+ extends PáginaDePuntos \{/)
    })
  })

  // epic `data` I44:  the one-of-a-kind's variable belongs to the project
  describe("the app's variable, from any file (I44):  `the score of the game`", () => {
    const game = [
      "game is an app where:",
      '\t- its "score" is a number',
      '\t- its "best score" is a number',
      "\t- to reset:\n\t\tset its score to 0"
    ]

    test("a file before the app's reads it, in an action and a type's body", () => {
      const run = runSpellFiles([
        {
          path: "/Card.spell",
          contents: [
            "a card is a thing where:",
            "\t- to tap it:\n\t\tset the score of the game to the score of the game + 1",
            // several words, declared in the later file:  known ahead by name
            "\t- to keep it:\n\t\tset the best score of the game to the score of the game",
            "to bump:\n\treset\n\tset the score of game to the score of game + 10"
          ].join("\n")
        },
        {
          path: "/Game.spell",
          contents: [
            ...game,
            "bump",
            "set card to a new card",
            "tap card",
            "keep card",
            "set score to the score of the game",
            "set best to the best score of the game"
          ].join("\n")
        }
      ])
      expect(run("score, best")).toEqual({ score: 11, best: 11 })
    })

    test("a file after the app's reads it at its top", () => {
      const run = runSpellFiles([
        { path: "/Game.spell", contents: game.join("\n") },
        { path: "/Start.spell", contents: "set the score of the game to 5\nset score to the score of game" }
      ])
      expect(run("score")).toEqual({ score: 5 })
    })

    test("a top-level line that runs before it's made is refused, saying why", () => {
      const { files } = parseSpellProject([
        { path: "/Early.spell", contents: "print the score of the game\nreset\nrepeat 2 times:\n\tprint game" },
        { path: "/Game.spell", contents: ["print game", ...game].join("\n") }
      ])
      const notMade = "game isn't made yet when this line runs:  it's made further on.  Say it inside an action"
      expect(files[0]!.errors.map((error) => error.slice(0, 120))).toEqual([
        expect.stringContaining(notMade),
        expect.stringContaining(notMade),
        expect.stringContaining(notMade)
      ])
      expect(files[1]!.errors).toEqual([expect.stringContaining(notMade)])
    })

    test("other top-level variables stay their file's own", () => {
      const { files } = parseSpellProject([
        { path: "/A.spell", contents: "set x to 1" },
        { path: "/B.spell", contents: "print x + 1" }
      ])
      expect(files[1]!.errors).toEqual([expect.stringContaining("Don't understand")])
    })

    test("the scan knows it ahead:  a stub until its line, then the real one", () => {
      const { scope } = parseSpellProject([{ path: "/Game.spell", contents: game.join("\n") }])
      const variable = scope.variables.get("game", "LOCAL_ONLY")
      expect(variable).toMatchObject({ name: "game", datatype: "Game", kind: "only" })
      expect(variable.ahead).toBeUndefined()
    })

    test("in Spanish:  `los puntos del juego`, from a file before the app's;  a top-level read refused", () => {
      const juego = ["juego es una aplicación donde:", '\t- sus "puntos" es un número']
      const run = runSpellFiles([
        {
          path: "/Sumar.es.spell",
          contents: "para sumar:\n\tponer los puntos del juego a los puntos del juego + 2"
        },
        {
          path: "/Juego.es.spell",
          contents: [...juego, "poner los puntos del juego a 1", "sumar", "puntos = los puntos del juego"].join("\n")
        }
      ])
      expect(run("puntos")).toEqual({ puntos: 3 })

      const { files } = parseSpellProject([
        { path: "/Antes.es.spell", contents: "imprimir los puntos del juego" },
        { path: "/Juego.es.spell", contents: juego.join("\n") }
      ])
      expect(files[0]!.errors).toEqual([
        expect.stringContaining("juego aún no existe cuando corre esta línea:  se crea más adelante")
      ])
    })
  })

  describe("body methods (P20, I15):  a method in a type's body that names no type is the type's", () => {
    test("`- to debug it:` is `to debug a game`;  `- to cheat at it:` keeps the type's name after `at`", () => {
      const sentences = ["a game is an app", "to debug a game:\n\tprint 1", "to cheat at a game:\n\tprint 2"]
      const outline = ["a game is an app where:", "\t- to debug it:\n\t\tprint 1", "\t- to cheat at it:\n\t\tprint 2"]
      // the same, but for each action's title, its words as written (`Debug It`, `Debug A Game`)
      const code = (lines: string[]) => compile(lines).replace(/^core\.describeAction\(.*$/gm, "")
      expect(code(outline)).toBe(code(sentences))
    })

    test("with no `it`:  bare inside its own methods, `of` (or after one word) from outside", () => {
      const run = runSpell([
        "a game is an app where:",
        "\t- its score is a number",
        "\t- to add a point:\n\t\tset its score to its score + 1",
        "\t- to reset:\n\t\tset its score to 0\n\t\tadd a point\n\t\tfor each number from 1 to 2\n\t\t\tadd a point",
        "a stock pile is a list",
        "\t- to flip:\n\t\tprint 1",
        "set game to a new game",
        "reset the game",
        "add a point of game",
        "set score to the score of game"
      ])
      expect(run("score")).toEqual({ score: 4 })
      expect(compile(["a stock pile is a list", "\t- to flip:\n\t\tprint 1"])).toContain(
        "class StockPile extends List {\n  flip()"
      )
    })

    test("one word, `- to reset:`, is bare inside too", () => {
      const lines = ["a game is an app where:", "\t- to reset:\n\t\tprint 1", "\t- to restart:\n\t\treset"]
      expect(compile(lines)).toContain("restart() {\n    this.reset()")
    })

    test("its words alone aren't a call outside the type's own methods", () => {
      const lines = ["a game is an app where:", "\t- to add a point:\n\t\tprint 1", "a card is a thing"]
      expect(() => runSpell([...lines, "add a point"])).toThrow(/parse errors/)
      expect(() => runSpell([...lines, "to play a card:\n\tadd a point"])).toThrow(/parse errors/)
    })
  })

  describe("starting values (P19):  `- its clubs is a new foundation with ...`", () => {
    const types = ["a pile is a thing", "a foundation is a pile", "\t- its symbol is text"]

    test("the same as the sentence `has ... as a new ...`", () => {
      expect(
        compile(["a game is an app where:", '\t- its clubs is a new foundation with name = "clubs"', ...types])
      ).toBe(compile(["a game is an app", 'a game has a clubs as a new foundation with name = "clubs"', ...types]))
    })

    test("each thing gets its own, of the new thing's type;  `name T1` needs no `=`", () => {
      const run = runSpell([
        "a game is an app where:",
        '\t- its clubs is a new foundation with name = "clubs", symbol = "♣️"',
        "\t- its T1 is a new pile with name T1",
        ...types,
        "set a to a new game",
        "set b to a new game",
        "set clubs-a to the clubs of a",
        "set clubs-b to the clubs of b",
        "set t1 to the T1 of b"
      ])
      const { clubs_a, clubs_b, t1 } = run("clubs_a, clubs_b, t1") as Record<string, Record<string, unknown>>
      expect(clubs_a).not.toBe(clubs_b)
      expect(clubs_a).toMatchObject({ name: "clubs", symbol: "♣️" })
      expect(t1).toMatchObject({ name: "T1" })
    })

    test("a thing's takes its member's name as its id, unless its line gives one:  `tableau T1` finds it", () => {
      const lines = [
        "game is an app",
        '\t"T1" is a new tableau',
        '\t"T2" is a new tableau with id "second"',
        '\t"stock" is a new tableau with name "pile"',
        "a tableau is a thing"
      ]
      const code = compile(lines)
      expect(code).toContain('init: () => new Tableau({ id: "T1" }), early: true')
      expect(code).toContain('init: () => new Tableau({ id: "second" }), early: true')
      expect(code).toContain('init: () => new Tableau({ id: "stock", name: "pile" }), early: true')
      const run = runSpell([...lines, "set found to tableau T1", "set same to game's T1"], { registered: true })
      const { found, same } = run("found, same") as Record<string, unknown>
      expect(found).toBe(same)
    })

    test("a thing's is made with it:  `every pile` finds them before anything reads them;  a list's isn't", () => {
      const lines = [
        "a game is an app where:",
        '\t- its clubs is a new pile with name = "clubs"',
        '\t- its hearts is a new pile with name = "hearts"',
        "\t- its scores is a new list of numbers",
        "a pile is a thing"
      ]
      const run = runSpell([...lines, "set game to a new game", "set piles to every pile"], { registered: true })
      const { piles } = run("piles") as { piles: { items: { name: string }[] } }
      expect(piles.items.map(({ name }) => name)).toEqual(["clubs", "hearts"])
      expect(compile(lines)).toContain('init: () => new Pile({ id: "clubs", name: "clubs" }), early: true')
      expect(compile(lines)).not.toMatch(/new List\(.*early/)
    })
  })

  describe("re-opening a type (P11):  `a game:` adds to it", () => {
    test("in the same file:  its bullets go into the one class", () => {
      const sentences = [
        "a game is an app",
        "a card is a thing",
        "a game has a score as a number",
        "the state of a game is: its score * 2"
      ]
      const outline = [
        "a game is an app",
        "a card is a thing",
        "a game:",
        "\t- score is a number",
        "\t- state is: its score * 2"
      ]
      expect(compile(outline)).toBe(compile(sentences))
      expect(compile(["a game is an app", "a game where:", "\t- score is a number"])).toBe(
        compile(sentences.slice(0, 3).filter((line) => !line.startsWith("a card")))
      )
    })

    test("in a later file of the project, as a sentence there would", () => {
      const reopened = parseSpellProject([
        { path: "/Game.spell", contents: "a game is an app" },
        { path: "/Score.spell", contents: "a game:\n\t- score is a number" }
      ])
      const sentence = parseSpellProject([
        { path: "/Game.spell", contents: "a game is an app" },
        { path: "/Score.spell", contents: "a game has a score as a number" }
      ])
      expect(reopened.files.flatMap(({ errors }) => errors)).toEqual([])
      expect(withoutComments(reopened.files[1]!.compiled)).toBe(withoutComments(sentence.files[1]!.compiled))
    })

    test("a type nobody declares is an error saying how:  `a gmae:`", () => {
      expect(errorsOf(["a game is an app", "a gmae:", "\t- score is a number"])).toEqual([
        `2:0 There's no type "gmae":  declare it, e.g. "a gmae is a thing"`,
        // its body isn't read:  nothing to add it to
        `3:3 Don't understand "score is a number"`
      ])
    })

    test("a type declared twice is an error on its second line, saying to re-open it (I13)", () => {
      expect(errorsOf(["a game is an app", "a card is a thing", "a game is an app"])).toEqual([
        `3:0 There's a game already, on line 1:  to add to it, write "a game:"`
      ])
    })

    test("declared twice in two files:  the error names the first one's", () => {
      const { files } = parseSpellProject([
        { path: "/Game.spell", contents: "a game is an app" },
        { path: "/More.spell", contents: "a game is an app" }
      ])
      expect(files[1]!.errors).toEqual([
        `1:0 There's a game already, on line 1 of /Game.spell:  to add to it, write "a game:"`
      ])
    })

    test("a lone `a game` is not an opener:  the colon stays", () => {
      expect(errorsOf(["a game is an app", "a game"])).toEqual([`2:0 Don't understand "a game"`])
    })
  })

  describe('value kinds (P2):  `"suits" as one of ...` in a deck\'s body', () => {
    /** A card's suit is one of the deck's suits, read when set:  the deck's class may be defined after the card's. */
    const LAZY_SUITS = /static \{ this\.declareProp\("suit", \{ oneOf: \(\) => Deck\.Suits \}\) \}/
    const DECK = [
      "a deck is a list of cards with:",
      '\t- "suits" as one of clubs, diamonds, hearts or spades',
      '\t- the "color" of a suit is:',
      "\t\tred if it is diamonds or hearts",
      "\t\tblack otherwise",
      '\t- "ranks" as one of ace, 2 ... 10, jack, queen or king',
      "a card is a thing where:",
      '\t- its "suit" is a suit',
      '\t- its "color" is the color of its suit',
      '\t- its "rank" is a rank'
    ]

    test("compiles:  the list on the deck, the kind's class, its property as a static method", () => {
      const js = compile(DECK)
      expect(js).toContain('static Suits = ["clubs", "diamonds", "hearts", "spades"]')
      expect(js).toContain('static Ranks = ["ace", 2, 3, 4, 5, 6, 7, 8, 9, 10, "jack", "queen", "king"]')
      expect(js).toMatch(/export class Suit \{\s+static color\(suit\) \{/)
      expect(js).toContain('if (core.includes(["diamonds", "hearts"], suit)) return "red"')
      expect(js).toMatch(LAZY_SUITS)
      expect(js).toContain("return Suit.color(this.suit)")
    })

    test("`a suit of its deck` says the same as `a suit`;  `up or down` needs no `either`", () => {
      const said = compile([
        ...DECK.slice(0, 7),
        '\t- its "suit" is a suit of its deck',
        '\t- its "direction" is up or down'
      ])
      expect(said).toMatch(LAZY_SUITS)
      expect(said).toContain('static Directions = ["up", "down"]')
    })

    test("`is jack, queen or king`:  one of those values", () => {
      const js = compile([...DECK, '\t- it "is a face card" if its rank is jack, queen or king'])
      expect(js).toContain('core.includes(["jack", "queen", "king"], this.rank)')
    })

    test("a property of a type nobody declared is an error, not a class that doesn't exist", () => {
      const { files } = parseSpellProject([{ path: "/test.spell", contents: 'a widget "is shiny" if 1 is 1' }])
      expect(files[0]!.errors).toEqual([`1:0 There's no type "widget":  declare it, e.g. "a widget is a thing"`])
    })

    test("the card may come first, above the deck whose kinds it uses (issue I3)", () => {
      const cardFirst = [...DECK.slice(6), ...DECK.slice(0, 6)]
      const js = compile(cardFirst)
      expect(js).toMatch(LAZY_SUITS)
      expect(js).toContain("return Suit.color(this.suit)")
      const run = runSpell([...cardFirst, "the queen is a new card with suit = hearts, rank = queen"])
      expect(run("queen")).toMatchObject({ queen: { color: "red" } })
    })

    test("runs:  a card's color comes from its suit", () => {
      const run = runSpell([
        ...DECK,
        "the queen is a new card with suit = hearts, rank = queen",
        "the other is a new card with suit = spades, rank = 2",
        "set queen-color to the color of the queen",
        "set other-color to the color of the other"
      ])
      expect(run("queen_color, other_color")).toEqual({ queen_color: "red", other_color: "black" })
    })
  })

  describe("a kind's values and lists (P12):  `- value is the position of its rank`", () => {
    const DECK = [
      "a deck is a list of cards with:",
      '\t- "suits" as one of clubs, diamonds, hearts or spades',
      '\t- "ranks" as one of ace, 2 ... 10, jack, queen or king'
    ]
    const CARD = ["a card is a thing where:", "\t- rank is a rank", "\t- value is the position of its rank"]

    test("a kind's value is found in its kind's own list:  12 for a queen, the deck above or below", () => {
      for (const lines of [
        [...DECK, ...CARD],
        [...CARD, ...DECK]
      ]) {
        expect(compile(lines)).toContain("return spellPosition(positionOf(Deck.Ranks, this.rank))")
        const run = runSpell([...lines, "the queen is a new card with rank = queen"])
        expect(run("queen")).toMatchObject({ queen: { value: 12 } })
      }
    })

    test("`... in deck ranks` keeps working", () => {
      expect(
        compile([
          ...DECK,
          "a card is a thing where:",
          "\t- rank is a rank",
          "\t- value is the position of its rank in deck ranks"
        ])
      ).toContain("positionOf(Deck.Ranks, this.rank)")
    })

    test("anything but a kind's value needs its list:  a warning, and no position", () => {
      const lines = [
        "a card is a thing where:",
        "\t- deck is a deck",
        "\t- place is the position of its deck",
        "a deck is a list of cards"
      ]
      const { files } = parseSpellProject([{ path: "/test.spell", contents: lines.join("\n") }])
      expect(files[0]!.errors).toEqual([])
      expect(SP.SpellWarnings.in(files[0]!.match!).map(({ message }) => message)).toEqual([
        `"the position of its deck":  a deck isn't a kind's value;  say which list, "... in ..."`
      ])
    })

    test("a loop over a kind's list knows its item:  a member the kind doesn't have warns (I14)", () => {
      const lines = [
        ...DECK,
        "to set up a deck:",
        "\tfor each rank in its ranks",
        "\t\tfor each suit in its suits",
        "\t\t\tprint suit"
      ]
      const { files } = parseSpellProject([{ path: "/test.spell", contents: lines.join("\n") }])
      expect(SP.SpellWarnings.in(files[0]!.match!).map(({ message }) => message)).toEqual([
        'A rank never says it has a suits:  declare it, e.g. "a rank has a suits as a suits"'
      ])
    })
  })

  describe('the kind of a property\'s values (epic `spanish` P22):  `its "suit" is a card suit`', () => {
    const CARD = [
      'a "card" is a thing where:',
      '\t- its "suit" is one of clubs, diamonds, hearts or spades',
      "",
      '\t- its "rank" is one of ace, 2 ... 10, jack, queen, king'
    ]
    const FOUNDATION = [
      'a "foundation" is a thing where:',
      '\t- its "suit" is a card suit',
      '\t- its "place" is the position of its suit'
    ]
    const PLACE = ["the f is a new foundation with suit = hearts", "set place to the place of the f"]

    test("another type's property of the kind is one of the card's suits, the card above or below", () => {
      for (const lines of [
        [...CARD, ...FOUNDATION],
        [...FOUNDATION, ...CARD]
      ]) {
        const js = compile(lines)
        expect(js).toContain('static { this.declareProp("suit", { oneOf: () => Card.Suits }) }')
        expect(js).toContain("return spellPosition(positionOf(Card.Suits, this.suit))")
        expect(runSpell([...lines, ...PLACE])("place")).toEqual({ place: 3 })
      }
    })

    test("its plural is its list:  `card ranks`, `every card suit`, `a random card suit`, a loop's item", () => {
      const js = compile([
        ...CARD,
        "set ranks to card ranks",
        "set suits to every card suit",
        "set one to a random card suit",
        "set place to the position of queen in card ranks",
        "for each card rank in card ranks: print card rank"
      ])
      expect(js).toContain("export const ranks = Card.Ranks")
      expect(js).toContain("export const suits = Card.Suits")
      expect(js).toContain("export const one = core.randomItemOf(Card.Suits)")
      expect(js).toContain('export const place = spellPosition(positionOf(Card.Ranks, "queen"))')
      expect(js).toContain("Card.Ranks.forEach((cardRank) => core.console.log(cardRank))")
    })

    test("a loop over its list knows each is one:  a member read off one warns", () => {
      const lines = [...CARD, "for each rank in card ranks", "\tprint the name of rank"]
      const { files } = parseSpellProject([{ path: "/test.spell", contents: lines.join("\n") }])
      expect(files[0]!.errors).toEqual([])
      expect(files[0]!.warnings).toEqual([
        "6:11 A card rank is one of the values a card lists:  it can't have properties or aliases of its own"
      ])
    })

    test("Spanish names it by its own word order:  `palo de carta`, its plural `palos de carta`", () => {
      const lines = [
        'una "carta" es una cosa donde:',
        '\t- su "palo" es uno de tréboles, diamantes, corazones o espadas',
        'una "fundación" es una cosa donde:',
        '\t- su "palo" es un palo de carta',
        "poner todos a palos de carta",
        "poner uno a un palo de carta al azar",
        "para cada palo de carta en cada palo de carta: imprimir palo de carta"
      ]
      const { files } = parseSpellProject([{ path: "/test.es.spell", contents: lines.join("\n") }])
      expect(files[0]!.errors).toEqual([])
      const js = withoutComments(files[0]!.compiled)
      expect(js).toContain('static { this.declareProp("palo", { oneOf: () => Carta.Palos }) }')
      expect(js).toContain("export const todos = Carta.Palos")
      expect(js).toContain("export const uno = core.randomItemOf(Carta.Palos)")
      expect(js).toContain("Carta.Palos.forEach((paloDeCarta) => core.console.log(paloDeCarta))")
    })

    test("it has no class of its own:  a property or phrase on it is an error", () => {
      expect(
        errorsOf([...CARD, 'the "value" of a card rank is 1', 'a card rank "is a face card" if it is jack'])
      ).toEqual([
        "5:0 A card rank is one of the values a card lists:  it can't have properties or aliases of its own",
        "6:0 A card rank is one of the values a card lists:  it can't have properties or aliases of its own"
      ])
    })

    test("a type declared with its name keeps it, above or below the card", () => {
      for (const lines of [
        [...CARD, "a card suit is a thing"],
        ["a card suit is a thing", ...CARD]
      ]) {
        const js = compile([...lines, "set x to a new card suit"])
        expect(js).toContain("export class CardSuit extends Thing {}")
        expect(js).toContain("export const x = new CardSuit()")
      }
    })
  })

  describe('inferred phrases (P3, J9):  `it "is a (suit)"` with no `for its suits`', () => {
    const DECK = [
      "a deck is a list of cards with:",
      '\t- "suits" as one of clubs, diamonds, hearts or spades',
      '\t- "ranks" as one of ace, 2 ... 10, jack, queen or king'
    ]
    const CARD = [
      "a card is a thing where:",
      '\t- its "suit" is a suit',
      '\t- its "rank" is a rank',
      "\t- its direction is up or down",
      '\t- it "is a (suit)"',
      '\t- it "is the (rank) of (suits)"'
    ]
    const USES = [
      "the queen is a new card with suit = spades, rank = queen",
      "set spade to the queen is a spade",
      "set heart to the queen is a heart",
      "set queen-of-spades to the queen is the queen of spades",
      "set two-of-spades to the queen is the 2 of spades"
    ]
    const EXPECTED = { spade: true, heart: false, queen_of_spades: true, two_of_spades: false }

    test("the deck first:  the values are known", () => {
      const js = compile([...DECK, ...CARD, ...USES])
      expect(js).toContain("isASuit(suit) {")
      expect(js).toContain('const spade = queen.isASuit("spades")')
      expect(runSpell([...DECK, ...CARD, ...USES])("spade, heart, queen_of_spades, two_of_spades")).toEqual(EXPECTED)
    })

    test("the card first:  checked where it's used (issue I3's order)", () => {
      const js = compile([...CARD, ...DECK, ...USES])
      expect(js).toContain('const spade = queen.isASuit("spades")')
      expect(runSpell([...CARD, ...DECK, ...USES])("spade, heart, queen_of_spades, two_of_spades")).toEqual(EXPECTED)
    })

    test('a phrase on a value kind:  `a rank "is a face card" if ...` is the kind\'s static method', () => {
      const lines = [
        ...DECK,
        '\t- a rank "is a face card" if it is jack, queen or king',
        ...CARD,
        "the queen is a new card with suit = spades, rank = queen",
        "set face to the rank of the queen is a face card",
        "set low to ace is a face card"
      ]
      const js = compile(lines)
      expect(js).toMatch(/export class Rank \{\s+static isAFaceCard\(rank\) \{/)
      expect(js).toContain('core.includes(["jack", "queen", "king"], rank)')
      expect(js).toContain("const face = Rank.isAFaceCard(queen.rank)")
      expect(runSpell(lines)("face, low")).toEqual({ face: true, low: false })
    })

    test("`for its suits` on a value kind's `suit` finds it by its singular (I5), above or below the deck", () => {
      const card = CARD.map((line) =>
        line
          .replace('"is a (suit)"', '"is a (suit)" for its suits')
          .replace('"is the (rank) of (suits)"', '"is the (rank) of (suits)" for its ranks and its suits')
      )
      expect(compile([...DECK, ...card, ...USES])).toContain('const spade = queen.isASuit("spades")')
      expect(runSpell([...DECK, ...card, ...USES])("spade, heart, queen_of_spades, two_of_spades")).toEqual(EXPECTED)
      expect(runSpell([...card, ...DECK, ...USES])("spade, heart, queen_of_spades, two_of_spades")).toEqual(EXPECTED)
    })

    test("`for its ...` naming no property with a list of values is an error (I5), not a crash where it's used", () => {
      expect(errorsOf([...DECK, ...CARD, '\t- it "is a (color)" for its colors'])).toEqual([
        `10:3 "its colors" isn't a property of a card with a list of values, ` +
          `e.g. its "suit" is one of clubs, diamonds, hearts or spades`
      ])
    })

    test('a word that names no property stays a word:  `it "is face up" if ...` is still a phrase method', () => {
      const js = compile([...DECK, ...CARD, '\t- it "is face up" if its direction is up'])
      expect(js).toContain("get isFaceUp() {")
    })

    test('only a word in parens is a blank (J9):  `it "is my suit" if ...` is a plain phrase, `suit` a word', () => {
      const js = compile([...DECK, ...CARD, '\t- it "is my suit" if its suit is spades'])
      expect(js).toContain("get isMySuit() {")
      expect(js).not.toContain("isMySuit(suit)")
    })

    test('no blank and no `if` is an error, not an empty method (J9):  `it "is a suit"`', () => {
      expect(errorsOf([...DECK, ...CARD, '\t- it "is a suit"'])).toEqual([
        `10:3 "is a suit" has no blank:  put the word that varies in parens, e.g. "is a (suit)", ` +
          `or say when it's true, "is a suit" if ...`
      ])
    })

    test('a phrase with no body is an error, not an empty method (I6):  `it "can move"`', () => {
      expect(errorsOf([...DECK, ...CARD, '\t- it "can move"', 'a card "can fly"'])).toEqual([
        `10:3 "can move" has no body:  write "can move" always, or "can move" if ...`,
        `11:0 "can fly" has no body:  write "can fly" always, or "can fly" if ...`
      ])
    })

    test("`always` / `never` is the body of a phrase true for every one of the type (I6, option A)", () => {
      const js = compile([...DECK, ...CARD, '\t- it "can move" always', '\t- it "can fly" never'])
      expect(js).toMatch(/get canMove\(\) \{\s+return true\s+\}/)
      expect(js).toMatch(/get canFly\(\) \{\s+return false\s+\}/)
    })

    test('a blank naming no property with a list of values is an error (J9):  `it "is a (color)"`', () => {
      expect(errorsOf([...DECK, ...CARD, '\t- it "is a (color)"'])).toEqual([
        `10:3 "(color)" names no property of a card with a list of values, ` +
          `e.g. its "suit" is one of clubs, diamonds, hearts or spades`
      ])
    })
  })

  describe("whose phrase (J11, I7):  a phrase after `and` / `or` checks its owner too", () => {
    const TYPES = [
      "a card is a thing where:",
      "\t- its color is red or black",
      '\t- it "is (color)"',
      "\t- its direction is up or down",
      '\t- it "is face up" if its direction is up',
      "a game is a thing where:",
      "\t- its team is red or blue",
      '\t- it "is (team)"',
      "the card is a new card with color = red, direction = up",
      "the game is a new game with team = blue"
    ]

    test("`... and the game is red` is the game's phrase, not the card's (declared first)", () => {
      const lines = [...TYPES, "set both to the card is face up and the game is red"]
      expect(compile(lines)).toContain('const both = card.isFaceUp && game.isTeam("red")')
      expect(runSpell(lines)("both")).toEqual({ both: false })
    })

    test("`... or the game is red` too", () => {
      const lines = [...TYPES, "set either to the card is black or the game is red"]
      expect(compile(lines)).toContain('const either = card.isColor("black") || game.isTeam("red")')
      expect(runSpell(lines)("either")).toEqual({ either: false })
    })

    test("a card's phrase on the game, after `and`, is an error, not silently false", () => {
      // and what it read is a question and a thing, which `and` can't join (epic `language` T146)
      expect(errorsOf([...TYPES, "set both to the card is red and the game is face up"])).toEqual([
        `11:41 Don't understand "is face up"`,
        `11:12 "the card is red" is a question and "the game" isn't, so "and" can't join them:  join two questions, or two values of one kind`
      ])
    })
  })

  describe("drawing:  ONE `to draw it`, and a list's `to draw each item` (epic `spanish` P20)", () => {
    test('`to "draw it":` + markup:  the markup IS its `draw()`, no `return` needed', () => {
      const js = compile([
        "a card is a view where:",
        "\t- its direction is up or down",
        '\t- to "draw it":',
        '\t\t<ui-image source="images/front.png" />'
      ])
      expect(js).toMatch(/draw\(\) \{\s+return h\("ui-image"/)
      expect(js).not.toContain("this.direction ===")
    })

    test("`to draw it:` unquoted is a method's body, which returns it:  the same `draw()`", () => {
      const js = compile([
        "a card is a view where:",
        "\t- its direction is up or down",
        "\t- to draw it:",
        "\t\tif its direction is down",
        '\t\t\treturn <div class="back"/>',
        '\t\treturn <div class="front"/>'
      ])
      expect(js).toMatch(/draw\(\) \{\s+if \(this\.direction === "down"\) return h\("div", \{ class: "back" \}\)/)
    })

    test("a viewable list:  `to draw it` is the wrapper around its items, `to draw each item` the one around each", () => {
      const js = compile([
        "a card is a view",
        'a "pile" is a viewable list of cards where:',
        "\t- to draw it:",
        '\t\treturn <div class="pile"><children/></div>',
        "\t- to draw each item:",
        '\t\treturn <div class="spot">{draw the card}</div>'
      ])
      expect(js).toContain('return h("div", { class: "pile" }, h("slot"))')
      expect(js).toMatch(
        /drawEachItem\(item\) \{\s+return h\("div", \{ class: "spot" \}, \(\) => core\.drawThing\(item\)\)/
      )
    })

    test('`to "draw each item":` + markup:  `the item` is the item too', () => {
      const js = compile([
        "a card is a view",
        "a pile is a viewable list of cards where:",
        '\t- to "draw each item": <b>{draw the item}</b>'
      ])
      expect(js).toMatch(/drawEachItem\(item\) \{\s+return h\("b", \(\) => core\.drawThing\(item\)\)/)
    })

    test("a list's `to draw its placeholder` is what it shows while it's empty:  `drawItsPlaceholder()` (outline-spell P27)", () => {
      const js = compile([
        "a card is a view",
        "a pile is a viewable list of cards where:",
        '\t- to "draw its placeholder": <div part="placeholder"/>',
        "a heap is a viewable list of cards where:",
        "\t- to draw its placeholder:",
        '\t\treturn <div class="spot"/>'
      ])
      expect(js).toMatch(/drawItsPlaceholder\(\) \{\s+return h\("div", \{ part: "placeholder" \}\)/)
      expect(js).toMatch(/drawItsPlaceholder\(\) \{\s+return h\("div", \{ class: "spot" \}\)/)
    })

    test("`- it can be dragged`, `- can be dropped on`:  dragging is opt-in, a flag on the class (outline-spell P28)", () => {
      const js = compile([
        "a card is a view where:",
        "\t- it can be dragged",
        "a pile is a viewable list of cards where:",
        "\t- can be dropped on"
      ])
      expect(js).toContain("static draggable = true")
      expect(js).toContain("static droppable = true")
    })

    test("`- it is draggable`, `- is droppable`:  the same flags;  `is not` turns one off for a sub-type (outline-spell P28)", () => {
      const js = compile([
        "a card is a view where:",
        "\t- it is draggable",
        "a joker is a card where:",
        "\t- it is not draggable",
        "a pile is a viewable list of cards where:",
        "\t- is droppable"
      ])
      expect(js).toContain("static draggable = true")
      expect(js).toContain("static draggable = false")
      expect(js).toContain("static droppable = true")
    })

    test("`- when a card is dragged over it`, `... dragged out of it`, `... dropped on it`:  methods typed by the card (outline-spell P28)", () => {
      const js = compile([
        "a card is a view",
        'a "pile" is a viewable list of cards where:',
        "\t- it can be dropped on",
        '\t- its "hint" is text',
        "\t- when a card is dragged over it:",
        '\t\tset its hint to "drop here"',
        "\t- when a card is dragged out of it:",
        '\t\tset its hint to ""',
        "\t- when a card is dropped on it:",
        "\t\tadd the card to it"
      ])
      expect(js).toMatch(/whenCardDraggedOver\(card\) \{\s+this\.hint = "drop here"/)
      expect(js).toMatch(/whenCardDraggedOutOf\(card\) \{\s+this\.hint = ""/)
      expect(js).toMatch(/whenCardDroppedOn\(card\) \{\s+this\.append\(card\)/)
    })

    test("`when a card is dropped`, `... dragged over`, `... dragged out of`:  `on it` understood, the same methods (I100)", () => {
      // Owen's draft Solitaire:  `a pile` reopened, its handler with no `on it`
      const js = compile([
        "a card is a view",
        'a "pile" is a viewable list of cards',
        "\tit is droppable",
        '\tits "hint" is text',
        "a pile",
        "\twhen a card is dropped",
        "\t\tadd the card to it",
        "\twhen a card is dragged over",
        '\t\tset its hint to "drop here"',
        "\twhen a card is dragged out of",
        '\t\tset its hint to ""'
      ])
      expect(js).toMatch(/whenCardDroppedOn\(card\) \{\s+this\.append\(card\)/)
      expect(js).toMatch(/whenCardDraggedOver\(card\) \{\s+this\.hint = "drop here"/)
      expect(js).toMatch(/whenCardDraggedOutOf\(card\) \{\s+this\.hint = ""/)
    })

    test("`- while a card is dragged over it`, `- when something is dropped on it`:  `the thing` is any thing (outline-spell P28)", () => {
      const js = compile([
        "a card is a view",
        'a "pile" is a viewable list of cards where:',
        "\t- it can be dropped on",
        '\t- its "hint" is text',
        "\t- while a card is dragged over it:",
        '\t\tset its hint to "drop here"',
        "\t- while something is dragged over it:",
        '\t\tset its hint to "not here"',
        "\t- when something is dropped on it:",
        "\t\tprint the thing",
        "\t- when something is dragged out of it:",
        "\t\tclear its hint"
      ])
      expect(js).toMatch(/whileCardDraggedOver\(card\) \{\s+this\.hint = "drop here"/)
      expect(js).toMatch(/whileThingDraggedOver\(thing\) \{\s+this\.hint = "not here"/)
      expect(js).toMatch(/whenThingDroppedOn\(thing\) \{\s+core\.console\.log\(thing\)/)
      expect(js).toMatch(/whenThingDraggedOutOf\(thing\) \{\s+this\.hint = ""/)
    })

    test("`- it can be selected`;  `the selection of the tasks`, what people selected (outline-spell P29)", () => {
      const js = compile([
        "a task is a view where:",
        "\t- it can be selected",
        "a to-do is a viewable list of tasks",
        "to show the selection of a to-do",
        "\tprint the length of the selection of the to-do"
      ])
      expect(js).toContain("static selectable = true")
      expect(js).toContain("core.console.log(core.itemCountOf(this.selection))")
    })

    test("`- its items can be reordered (after 1.5 seconds)`:  the seconds the page waits, on the class (outline-spell P30)", () => {
      const js = compile([
        "a task is a view",
        "a checklist is a viewable list of tasks where:",
        "\t- its items can be reordered",
        "a backlog is a viewable list of tasks where:",
        "\t- its items can be reordered after 1.5 seconds",
        "a queue is a viewable list of tasks where:",
        "\t- its items can be reordered immediately"
      ])
      expect(js).toContain("static reorderItemsAfter = 2")
      expect(js).toContain("static reorderItemsAfter = 1.5")
      expect(js).toContain("static reorderItemsAfter = 0")
    })

    test("what has an onClick looks clickable by itself;  its own style wins (outline-spell P28)", () => {
      const js = compile([
        "a card is a view where:",
        "\t- to draw it:",
        '\t\treturn <div><b onClick={print 1}/><i onClick={print 2} style="color: red"/><u/></div>'
      ])
      expect(js).toContain(
        'h("b", {\n        onClick: core.pressed(this, () => core.console.log(1)),\n        style: "cursor:var(--ui-control-cursor,pointer);user-select:none"\n      })'
      )
      expect(js).toContain('h("i", { onClick: core.pressed(this, () => core.console.log(2)), style: "color: red" })')
      expect(js).toContain('h("u")')
    })

    test("only a list draws each item, or a placeholder;  any view draws its parts (epic `elemental-spell` P5)", () => {
      expect(errorsOf(["a card is a view where:", '\t- to "draw each item": <b/>'])).toHaveLength(1)
      expect(errorsOf(["a card is a view where:", '\t- to "draw its placeholder": <b/>'])).toHaveLength(1)
      // a part, `drawFront()` -- see `codeSpellGrows.test.ts`
      expect(errorsOf(["a card is a view where:", '\t- to "draw its front": <b/>'])).toHaveLength(0)
    })

    test("a view handed a thing, `<card-image card={it} />`, takes it as a property, never an attribute (epic `language` I104)", () => {
      const js = compile([
        "a card is a view where:",
        "\t- its rank is a number",
        "\t- to draw it:",
        "\t\t<card-image card={it} rank=2 />",
        "a card image is a view where:",
        "\t- its card is a card",
        "\t- its rank is a number",
        "\t- to draw it:",
        "\t\t<b/>"
      ])
      // an attribute would be `card="[object Object]"`;  a number stays an attribute
      expect(js).toMatch(/h\("[\w-]*card-image", \{ "prop:card": this, rank: 2 \}\)/)
    })
  })

  test("`[rank]` fills in, in text and markup:  inside a card, a bare property is its own (P4)", () => {
    const lines = [
      "a card is a thing where:",
      "\t- its rank is a number",
      "\t- its suit is text",
      '\t- to "draw it":',
      '\t\t<ui-image source="images/[rank]-of-[suit].png" />',
      '\t- its "label" is: "the [rank] of [suit]"',
      '\t- its "caption" is: <span>[rank] of [suit], [[face down]]</span>'
    ]
    const js = compile(lines)
    // text:  a plain name (an object would be `prop:`)
    expect(js).toContain("{ source: () => `images/${this.rank}-of-${this.suit}.png` }")
    expect(js).toContain("return `the ${this.rank} of ${this.suit}`")
    expect(js).toContain("`${this.rank} of ${this.suit}, [face down]`")
    expect(runSpell([...lines, 'the card is a new card with rank = 2, suit = "spades"'])("card")).toMatchObject({
      card: { label: "the 2 of spades" }
    })
  })

  test("a bullet is never part of the statement:  `- x` and `x` are the same line", () => {
    expect(compile(["- a card is a thing", "- a card has a rank as a number"])).toBe(
      compile(["a card is a thing", "a card has a rank as a number"])
    )
  })

  test("each body line's long form (P6's hover) is the sentence style, and compiles the same", () => {
    const outline = [
      "a pile is a list of cards",
      "a card is a thing where:",
      "\t- it has a name as text",
      '\t- its "rank" is a number',
      "\t- its direction is up or down",
      '\t- its "suit" is one of clubs, diamonds, hearts or spades',
      '\t- it "is face up" if its direction is up',
      '\t- it "is a (suit)"',
      '\t- its "color" is red if its suit is either diamonds or hearts otherwise it is black',
      '\t- its "short name" is: its rank + " of " + its suit',
      "\t- it belongs to a pile"
    ]
    const { files } = parseSpellProject([{ path: "/test.spell", contents: outline.join("\n") }])
    const longForms = longFormsOf(files[0]!.match!)
    expect(longForms).toEqual([
      "a card has a name as text",
      "a card has a rank as a number",
      "a card has a direction as one of up or down",
      "a card has a suit as one of clubs, diamonds, hearts or spades",
      'a card "is face up" if its direction is up',
      'a card "is a (suit)" for its suits',
      'the "color" of a card is red if its suit is either diamonds or hearts otherwise it is black',
      'the "short name" of a card is: its rank + " of " + its suit',
      "a card belongs to one pile"
    ])
    expect(compile(["a pile is a list of cards", "a card is a thing", ...(longForms as string[])])).toBe(
      compile(outline)
    )
  })

  describe('the subject left out (P8):  `- has a name as text`, `- "suit" is ...`', () => {
    const withSubject = [
      "a pile is a list of cards",
      "a card is a thing where:",
      "\t- it has a name as text",
      '\t- its "rank" is a number',
      '\t- its "direction" is either up or down',
      '\t- its "suit" is one of clubs, diamonds, hearts or spades',
      '\t- it "is face up" if its direction is up',
      '\t- it "is a (suit)"',
      '\t- it "can move" always',
      '\t- its "color" is red if its suit is either diamonds or hearts otherwise it is black',
      '\t- its "short name" is: its rank + " of " + its suit',
      "\t- it belongs to a pile",
      "\t- it is saved inline"
    ]
    const withoutSubject = withSubject.map((line) => line.replace(/^\t- its? /, "\t- "))

    test("compiles exactly as the same lines with `it` / `its` do", () => {
      expect(withoutSubject[2]).toBe("\t- has a name as text")
      expect(compile(withoutSubject)).toBe(compile(withSubject))
    })

    test("each line's long form puts the subject back", () => {
      const { files } = parseSpellProject([{ path: "/test.spell", contents: withoutSubject.join("\n") }])
      expect(files[0]!.errors).toEqual([])
      expect(longFormsOf(files[0]!.match!)).toEqual([
        "a card has a name as text",
        "a card has a rank as a number",
        "a card has a direction as either up or down",
        "a card has a suit as one of clubs, diamonds, hearts or spades",
        'a card "is face up" if its direction is up',
        'a card "is a (suit)" for its suits',
        'a card "can move" always',
        'the "color" of a card is red if its suit is either diamonds or hearts otherwise it is black',
        'the "short name" of a card is: its rank + " of " + its suit',
        "a card belongs to one pile",
        "a card is saved inline"
      ])
    })

    test("a list type's guards:  `- can take a card if: ...`, with `it` or without", () => {
      const sentences = [
        "a card is a thing",
        "a pile is a list of cards",
        "a pile can take a card if: it is empty",
        "a pile can give up a card if: the card is its last card",
        "a stock is a list of cards",
        "a stock can never let go of a card"
      ]
      const outline = (subject: string) => [
        "a card is a thing",
        "a pile is a list of cards where:",
        `\t- ${subject}can take a card if: it is empty`,
        `\t- ${subject}can give up a card if: the card is its last card`,
        "a stock is a list of cards where:",
        `\t- ${subject}can never let go of a card`
      ]
      expect(compile(outline("it "))).toBe(compile(sentences))
      expect(compile(outline(""))).toBe(compile(sentences))
    })

    test("a guard's long form:  its type's words as written, its first line only (J97)", () => {
      const outline = [
        "a card is a thing",
        'a "stock pile" is a list of cards where:',
        "\t- it can never take a card",
        "\t- can give up a card if: the card is its last card",
        "\t- it can take a card if:",
        "\t\tif it is empty",
        "\t\t\treturn yes",
        "\t\treturn no"
      ]
      const { files } = parseSpellProject([{ path: "/test.spell", contents: outline.join("\n") }])
      expect(files[0]!.errors).toEqual([])
      expect(longFormsOf(files[0]!.match!)).toEqual([
        "a stock pile can never take a card",
        "a stock pile can give up a card if: the card is its last card",
        "a stock pile can take a card if:"
      ])
    })

    test('`"x" is ...` is a property, not a phrase:  a getter, or a type', () => {
      const compiled = compile(["a card is a thing where:", '\t- "rank" is a number', '\t- "double" is: its rank * 2'])
      expect(compiled).toContain('this.declareProp("rank", { type: "number" })')
      expect(compiled).toContain("return this.rank * 2")
    })

    test("only in a type's body:  at the top level, or in a getter there, it's still an error", () => {
      expect(errorsOf(['"rank" is a number'])).toEqual([`1:0 Don't understand ""rank" is a number"`])
      expect(errorsOf(["has a name as text"])).toEqual([`1:0 Don't understand "has a name as text"`])
    })

    test("a getter's line outside a getter is an error, not a return at the top level (I9)", () => {
      expect(errorsOf(["x is 1", "red if x is 1"])).toEqual([
        `2:0 A line of a getter's body:  put it under one, e.g. "the color of a card is:"`
      ])
    })
  })

  describe("a bare name is a property (P9):  `- suit is a suit of its deck`", () => {
    const withIts = [
      "a pile is a list of cards",
      "a card is a thing where:",
      "\t- its name is text",
      "\t- its rank is a number",
      "\t- its direction is either up or down",
      "\t- its suit is one of clubs, diamonds, hearts or spades",
      "\t- its color is red if its suit is either diamonds or hearts otherwise it is black",
      '\t- its short name is: its rank + " of " + its suit',
      "\t- its state is:",
      "\t\treturn its rank",
      "\t- its piles is a list of piles"
    ]
    const bare = withIts.map((line) => line.replace(/^\t- its /, "\t- "))

    test("compiles exactly as the same lines with `its` do", () => {
      expect(bare[2]).toBe("\t- name is text")
      expect(compile(bare)).toBe(compile(withIts))
    })

    test("`are` as well as `is`:  `- piles are a list of piles`", () => {
      expect(compile([...bare.slice(0, -1), "\t- piles are a list of piles"])).toBe(compile(withIts))
    })

    test("a bare name with a value is a getter, not a variable, and warns:  `- score is 0`", () => {
      const lines = ["a card is a thing where:", "\t- score is 0", '\t- label is "card"']
      const { files } = parseSpellProject([{ path: "/test.spell", contents: lines.join("\n") }])
      expect(files[0]!.errors).toEqual([])
      expect(compile(lines)).toContain("get score() {\n    return 0")
      expect(SP.SpellWarnings.in(files[0]!.match!).map(({ message }) => message)).toEqual([
        'score is always 0:  to give it a type, write "score is a number"',
        'label is always "card":  to give it a type, write "label is text"'
      ])
    })

    test("a line starting with a statement's word stays that statement:  `- return x is 1`", () => {
      expect(compile(["x is 1", "to check:", "\ta card is a thing where:", "\t\t- return x is 1"])).toContain(
        "return x === 1"
      )
    })

    test("only in a type's body:  in a getter there, or at the top level, it sets a variable", () => {
      expect(compile(["a card is a thing where:", "\t- double is:", "\t\ttotal is 2", "\t\treturn total"])).toContain(
        "const total = 2"
      )
      expect(compile(["score is 0"])).toContain("const score = 0")
    })
  })
})

/**
 * `lines` compiled, then RUN on `core`'s source, as `membership.test.ts` does:  a function of the names to return.
 * - Throws on a parse error.
 * - `options.registered`:  its things register in `core.things` -- see `runSpellFiles()`.
 */
function runSpell(lines: string[], options?: RunOptions) {
  return runSpellFiles([{ path: "/Test.spell", contents: lines.join("\n") }], options)
}

/**
 * Compiled `lines`, as one file of its own project:  the CODE alone.
 * - without its `SPELL: DECLARES` comments, which say where each declaration is
 * - without its line comments:  each property's says the spell that made it (epic `people-and-orgs` P19), which is
 *   the outline's line in one, the sentence in the other
 * - Throws on a parse error, naming it.
 */
function compile(lines: string[]): string {
  const { files } = parseSpellProject([{ path: "/test.spell", contents: lines.join("\n") }])
  const [file] = files
  if (file!.errors.length) throw new Error(`parse errors:\n${JSON.stringify(file!.errors, null, 2)}`)
  return withoutComments(file!.compiled)
}

/** `compiled` javascript without its comments and declarations, which name source lines and positions. */
function withoutComments(compiled: string): string {
  return compiled
    .replace(/\/\*! SPELL: DECLARES[^]*?\*\//g, "")
    .split("\n")
    .filter((line) => line.trim() && !line.trim().startsWith("//"))
    .join("\n")
}

/** The long form of each line in the body of `file`'s 2nd line, a type's outline -- see `SpellStatement.getLongForm()`. */
function longFormsOf(file: P.Match): Array<string | undefined> {
  const typeLine = file.matched[1] as P.Match
  const body = (typeLine.data.statement as P.Match).data.body as P.Match
  return body.matched
    .map((line) => (line as P.Match).data.statement as P.Match | undefined)
    .map((statement) => statement && (statement.rule as SP.SpellStatement).getLongForm(statement))
}

/** The parse errors of `lines`, as one file of its own project. */
function errorsOf(lines: string[]): string[] {
  const { files } = parseSpellProject([{ path: "/test.spell", contents: lines.join("\n") }])
  return files[0]!.errors
}
