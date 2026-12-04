import { core, App, Place, h } from "@spell/core"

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
export class AskAModel extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  static { this.declareProp("question", { type: "text" }) }
  get question() { return this.getProp("question") }
  set question(value) { this.setProp("question", value) }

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
