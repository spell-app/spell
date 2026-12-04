import { core, App, Place, h } from "@spell/core"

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
  static { this.declareProp("question", { type: "text" }) }
  get question() { return this.getProp("question") }
  set question(value) { this.setProp("question", value) }

  /** What the model says, growing as it comes */
  get answer() {
    return core.answerAsItComes(
      this,
      "the model's reply to the question, as it comes",
      "@spell/examples/AskAModel#model",
      "say",
      () => this.question
    )
  }

  draw() {
    return h("ui-container",
      h("ui-stack", { spacing: "lg" },
        h("ui-header", { size: "large" }, "Ask a Model"),
        h("ui-form", { "prop:value": this, apply: "on leave" },
          h("ui-input", { name: "question", placeholder: "Ask the model something", "aria-label": "Your question" })
        ),
        () => core.drawIf(() => core.isStillWaiting(() => this.answer), () => [h("ui-text", { size: "small", color: "grey" }, "Thinking…")]),
        h("ui-text", { paragraph: true }, () => this.answer)
      )
    )
  }
}
export const askAModel = new AskAModel()
// -----------
if (!core.isCarryingOver) askAModel.start()
