import { core, App, Place, prop, derived, drawn } from "@spell/core"
import { E, SpellElement } from "@spell/elements"

core.heading("A model:  Anthropic's Claude, replying word by word")
/////////////////////////////////////////////////////////
// ## A model:  Anthropic's Claude, replying word by word
/////////////////////////////////////////////////////////
// Where the replies come from.  What's drawn is in AskAModel.spell.
// The key is yours, and never in the program:  Spell's page server reads it, and adds it to each question.
// Put it in the terminal you start the page server from (`export ANTHROPIC_API_KEY=...`),
// or in the file ~/.spell/secrets/ANTHROPIC_API_KEY, then start the page server again.

export class Model extends Place {}
export const model = core.place(new Model(), {
  name: "@spell/examples/AskAModel#model",
  kind: "anthropic model",
  keyNamed: "ANTHROPIC_API_KEY",
  model: "claude-sonnet-5-5",
  mostTokens: 2000,
  servedAt: "/api/places/projects/@spell/examples/AskAModel/model"
})
// -----------
core.heading("Ask a Model")
/////////////////
// ## Ask a Model
/////////////////
// A question, and an AI model's reply to it, word by word as it's written.
// The question goes when you leave its field or press Enter (`apply="on leave"`):
// each letter typed would be a question of its own, and each question costs.
// Where the model is, and its key, is in AskAModel.api.spell.

export class AskAModel extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  // - its "question" is text
  @prop({ type: "text" })
  accessor question!: string

  /** What the model says, growing as it comes */
  @derived get answer() {
    return core.answerAsItComes(this, "the model's reply to the question, as it comes", "@spell/examples/AskAModel#model", "say", () => this.question)
  }

  @drawn draw() {
    return (
      <ui-container>
        <ui-stack spacing="lg">
          <ui-header size="large">Ask a Model</ui-header>
          <ui-form prop:value={this} apply="on leave">
            <ui-input name="question" placeholder="Ask the model something" aria-label="Your question" />
          </ui-form>
          {core.drawIf(() => core.isStillWaiting(() => this.answer), () => <>
            <ui-text size="small" color="grey">Thinking…</ui-text>
          </>)}
          <ui-text paragraph={true}>{this.answer}</ui-text>
        </ui-stack>
      </ui-container>
    )
  }
}

/**
 * `<test-project-app>`:  an ask amodel, drawn in its own element, e.g. by `draw the ask amodel`.
 * - The page defines its tag with this class:  `core.useElement()`, below.
 * - Its attributes are its ask amodel's properties;  its methods call its ask amodel's.
 * - What every view's element does, e.g. drawing its ask amodel, is `SpellElement`'s.
 */
export class AskAModelElement extends SpellElement<AskAModel> {
  @E.proto static vocabulary = SpellElement.vocabularyFor("test-project-app", "ask amodel", [
    { name: "question", kind: "string", description: "Its question." }
  ])
}
core.useElement(AskAModel, AskAModelElement)
export const askAModel = new AskAModel()
// -----------
if (!core.isCarryingOver) askAModel.start()

// each view type's tag, for the JSX
declare module "@solidjs/web/types/jsx.js" {
  namespace JSX {
    interface IntrinsicElements {
      /** `AskAModelElement` */
      "test-project-app": HTMLAttributes<HTMLElement> & { [attribute: string]: unknown }
    }
  }
}
