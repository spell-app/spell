import { core, App, prop, drawn } from "@spell/core"
import { E, SpellElement } from "@spell/elements"

core.heading("Your first spell")
//////////////////////
// ## Your first spell
//////////////////////
// These lines in italics are for you to read.  The plain ones are a working program.
// Together they make a SPELL:  a program written in sentences, which this editor runs beside it.
//
// What you'll have at the end:  the sign on the right, saying hello in your own words,
// with a button that counts how many people waved back.
//
// What you need:  nothing but this page.  There's nothing to install.
//
// How it goes:  you change one sentence, and a second or two later the app on the right changes.
// Turning your sentences into a working app is called COMPILING:
// the editor does it each time you stop typing.

core.heading("Step 1:  read the sign")
////////////////////////////
// ## Step 1:  read the sign
////////////////////////////
/**
 * Here is all there is to the sign.  Read it line by line, as you would a recipe.
 * - It's an APP:  a program with a page of its own, the one on the right.
 * - Each line indented under it says one thing about it:  a PROPERTY, something it keeps, like its greeting.
 */
export class HelloSign extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  // - its "greeting" is text
  @prop({ type: "text" })
  accessor greeting!: string

  // - its "name" is text
  @prop({ type: "text" })
  accessor name!: string

  // - its "waves" is a number
  @prop({ type: "number" })
  accessor waves!: number

  /** two lines worked out from the three above:  they change whenever those do */
  get message() {
    return `${this.greeting}, ${this.name}!`
  }

  get count() {
    return `${this.waves} waves so far`
  }

  /** what the button does:  one more wave */
  waveBack() {
    this.waves = this.waves + 1
  }

  /**
   * what it looks like:  the greeting, a button, and the count
   * - the parts in <angle brackets> are the page's pieces:  a heading, a button, a line of text
   * - a part in {curly brackets} is filled in from the sign, so it changes when the sign does
   */
  @drawn draw() {
    return (
      <div class="Sign">
        <h1>{this.message}</h1>
        <ui-button color="primary" onClick={core.pressed(this, () => this.waveBack())} style="cursor:var(--ui-control-cursor,pointer);user-select:none">
          Wave back
        </ui-button>
        <p>{this.count}</p>
      </div>
    )
  }
}

/**
 * `<test-project-app>`:  a hello sign, drawn in its own element, e.g. by `draw the hello sign`.
 * - The page defines its tag with this class:  `core.useElement()`, below.
 * - Its attributes are its hello sign's properties;  its methods call its hello sign's.
 * - What every view's element does, e.g. drawing its hello sign, is `SpellElement`'s.
 */
export class HelloSignElement extends SpellElement<HelloSign> {
  @E.proto static vocabulary = SpellElement.vocabularyFor("test-project-app", "hello sign", [
    { name: "greeting", kind: "string", description: "Its greeting." },
    { name: "name", kind: "string", description: "Its name." },
    { name: "waves", kind: "number", description: "Its waves." }
  ])

  waveBack() {
    return this.currentThing?.waveBack()
  }
}
core.useElement(HelloSign, HelloSignElement)
export const helloSign = new HelloSign()
core.describeAction(HelloSign, "waveBack", { title: "Wave Back", undoneAs: "Wave Back" })

core.heading("Step 2:  change one sentence")
//////////////////////////////////
// ## Step 2:  change one sentence
//////////////////////////////////
// These two lines set the sign up.  The words inside the quotes are what it shows.
//
// Your move:  change "Maya" below to your own name.  Keep the quotes around it.
// What you'll see:  the big line on the right says hello to you instead.
//
// Then try the greeting:  "Hello" could be "Good morning", or "Hola".
helloSign.greeting = "Hello"
helloSign.name = "Maya"

core.heading("Step 3:  click, then change what a click does")
///////////////////////////////////////////////////
// ## Step 3:  click, then change what a click does
///////////////////////////////////////////////////
// Click "Wave back" on the right a few times:  the count goes up by one each time.
//
// Your move:  in Step 1, find the line under "to wave back", and change the 1 to a 10.
// What you'll see:  each click now adds ten.
// You'll see a red cross appear in Program Output, below the editor, too:
// that's the check in Step 5, which still expects three clicks to make 3.
// Change the 10 back to 1, and the cross goes back to a green tick.

core.heading("Step 4:  break it on purpose")
//////////////////////////////////
// ## Step 4:  break it on purpose
//////////////////////////////////
// Everybody types something the editor can't read.  Here's what that looks like, so it won't scare you later.
//
// Your move:  in Step 1, find {wave back} on the button's line, and change it to {wave bak}.
// What you'll see:
// - a wavy red line under that line;  point at it, and a note says it doesn't understand "wave bak"
// - on the right, the button goes blank:  the app shows what it can, and leaves out what it can't read
//
// Put the c back, and the red line goes away and the button comes back.

core.heading("Step 5:  a check that runs by itself")
//////////////////////////////////////////
// ## Step 5:  a check that runs by itself
//////////////////////////////////////////
/**
 * A TEST is a few lines that try the program and say what should happen.
 * Each time the spell compiles, its tests run,
 * and Program Output shows a green tick for each one that passed.
 * 
 * Your move:  in the line that says "should be 3", change the 3 to a 4.
 * What you'll see:  a red cross in Program Output.
 * Click the small arrow beside it, and it says the waves should be 4 but are actually 3.
 * Change it back, and the tick comes back.
 */
export function testWavingBack() {
  return core.test("test waving back", function testWavingBack() {
    core.echoTestAction(`set the waves of hello sign to 0`)
    helloSign.waves = 0
    core.echoTestAction(`wave back`)
    helloSign.waveBack()
    core.echoTestAction(`wave back`)
    helloSign.waveBack()
    core.echoTestAction(`wave back`)
    helloSign.waveBack()
    core.expect(helloSign.waves, `the waves of hello sign`, 3, `3`)
    core.echoTestAction(`set the waves of hello sign to 0`)
    helloSign.waves = 0
  })
}

core.heading("If something went wrong")
/////////////////////////////
// ## If something went wrong
/////////////////////////////
// - The app on the right didn't change:  look for a wavy red line, and point at it.
//   A missing quote mark, or a line pushed left or right, are the usual reasons.
// - A quote mark went missing:  everything after it turns into one long piece of text,
//   and the app on the right goes blank.  Put the quote back.
// - A line in Step 1 moved:  the lines under "hello sign is an app where:" must stay pushed in by one step,
//   and the lines under "- to draw it:" by two.  That's how the spell knows what belongs to what.
// - Lost track of your changes:  choose Reload, at the top of this file, to go back to the last saved version.
//   In the online preview, Reset Guide, at the top of the page, puts the whole guide back as it first was.

core.heading("Where next")
////////////////
// ## Where next
////////////////
// - A tour of Spell, the next guide:
//   things, properties, rules and drawing, the four ideas every spell is made of.
// - Tic-Tac-Toe, in the Examples:  a small game to change, once the tour has shown you around.
// -----------
core.installStyles("@spell/guides/a-first-spell/styles.css", `/* File styles.css:  how the sign looks -- centred, the greeting big. */¬¬.Sign {¬  max-width: 28em;¬  margin-inline: auto;¬  padding-block: 2em;¬  text-align: center;¬}¬¬.Sign h1 {¬  font-size: 2.5em;¬}¬`)
// -----------
if (!core.isCarryingOver) helloSign.start()
// -----------
if (!core.isCarryingOver) testWavingBack()

// each view type's tag, for the JSX
declare module "@solidjs/web/types/jsx.js" {
  namespace JSX {
    interface IntrinsicElements {
      /** `HelloSignElement` */
      "test-project-app": HTMLAttributes<HTMLElement> & { [attribute: string]: unknown }
    }
  }
}
