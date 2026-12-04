import { parseHTML } from "linkedom"
import { flush, createSignal, getObserver } from "solid-js"
import { render } from "@solidjs/web"
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test"

import { useSolid } from "spell/util"
import { core, Place, Thing, prop, h } from "spell/parser/core"
import { placesOfProgram } from "spell/parser/core/saved"
import { MemoryPlace, RestPlace } from "spell/places"
import { ModelServer } from "spell/server/test/modelServer"
import type { Drawing } from "spell/parser/core/drawing"

/**
 * `core.answerAsItComes()`, what `its "answer" is the model's reply to the question, as it comes` compiles to
 * (epic `solid-2-final` P35, Q39, Q43):  a model's answer, drawn word by word;  and `core.askModel()`, a step asking it.
 * - As compiled JavaScript writes it, on Solid's client build, into a fake page (linkedom).
 * - The model is the places' fake (`ModelServer`), answering in Anthropic's shape when the test says.
 */

let model: ModelServer
let container: HTMLElement
let dispose: (() => void) | undefined

/** The model, as a place whose operation `say` answers as it comes. */
class Model extends Place {
  makePlace() {
    return new RestPlace({
      url: model.url,
      can: { write: "none" },
      operations: { say: { at: "/anthropic", answersAsItComes: "anthropic" } }
    })
  }
}

/** A question and its answer, as javascript writes them. */
class Asking extends Thing {
  @prop({ type: "text", default: "What's the capital of France?" }) accessor question!: string

  get answer(): string {
    return core.answerAsItComes(this, "the model's reply to the question", "model", "say", () => this.question)
  }

  override draw(): Drawing {
    return h(
      "div",
      () => this.answer,
      () => (core.isStillArriving(() => this.answer) ? " (still writing)" : "")
    ) as unknown as Drawing
  }
}

/** Waits for promises, and the page's staged writes. */
async function settled(): Promise<void> {
  for (let turns = 0; turns < 5; turns++) {
    await new Promise((done) => setTimeout(done, 5))
    core.flush()
    flush()
  }
}

/** The page's text. */
const shown = () => container.textContent?.replace(/\s+/g, " ").trim()

/** Until the page shows `text`. */
const shows = (text: string) =>
  vi.waitFor(() => {
    core.flush()
    flush()
    expect(shown()).toBe(text)
  })

beforeAll(() => {
  const { document, window } = parseHTML("<!doctype html><html><body></body></html>")
  Object.assign(globalThis, { document, window, Node: window.Node, Element: window.Element })
  useSolid({ createSignal, getObserver, flush })
})

beforeEach(async () => {
  model = await new ModelServer().start()
  core.resetRuntime()
  core.place(new Model(), { name: "model" })
})

afterEach(async () => {
  dispose?.()
  dispose = undefined
  await model.close()
})

/** Draws `thing` on a new page. */
function draw(thing: object): void {
  container = document.createElement("div")
  document.body.appendChild(container)
  dispose = render(() => core.drawThing(thing) as never, container)
  flush()
}

describe("as it comes:  a model's answer, word by word", () => {
  test("empty until the first words, growing with each, still arriving until the last", async () => {
    const asking = new Asking()
    draw(asking)
    expect(shown()).toBe("(still writing)")
    await model.answering()
    expect(model.asks[0]).toMatchObject({
      path: "/anthropic",
      body: { messages: [{ role: "user", content: "What's the capital of France?" }] }
    })
    model.say("The capital of France is")
    await shows("The capital of France is (still writing)")
    // a check on it sees what's come so far
    expect(asking.answer.includes("Paris")).toBe(false)
    model.say(" Paris.")
    await shows("The capital of France is Paris. (still writing)")
    expect(asking.answer.includes("Paris")).toBe(true)
    model.finish()
    await shows("The capital of France is Paris.")
    expect(core.isStillArriving(() => asking.answer)).toBe(false)
  })

  test("a new question asks afresh:  the old answer is let go, its request aborted", async () => {
    const asking = new Asking()
    draw(asking)
    await model.answering()
    model.say("The capital")
    await shows("The capital (still writing)")
    asking.question = "What's the capital of Spain?"
    await vi.waitFor(() => expect(model.asks).toHaveLength(2))
    await vi.waitFor(() => expect(model.left).toBe(1))
    expect(model.asks[1]).toMatchObject({ body: { messages: [{ content: "What's the capital of Spain?" }] } })
    model.say("Madrid.")
    model.finish()
    await shows("Madrid.")
  })

  test("an empty question asks nothing:  the answer is empty, and not still arriving", async () => {
    const asking = new Asking()
    asking.question = "  "
    draw(asking)
    await settled()
    expect(shown()).toBe("")
    expect(model.asks).toHaveLength(0)
    expect(core.isStillArriving(() => asking.answer)).toBe(false)
  })

  test("a dropped connection keeps what came, and stops arriving", async () => {
    const asking = new Asking()
    draw(asking)
    await model.answering()
    model.say("The capital of")
    await shows("The capital of (still writing)")
    model.drop()
    await shows("The capital of")
  })
})

describe("as it comes:  saving waits for the whole answer", () => {
  test("a saved field set to an answer still arriving is sent once, whole", async () => {
    const notes = new MemoryPlace({ capabilities: { idOf: "id", select: "every field" } })
    await notes.apply([{ kind: "insert", collection: "notes", id: "n1", fields: { id: "n1", text: "" } }])
    const applied = vi.spyOn(notes, "apply")
    class Notes extends Place {
      makePlace() {
        return notes
      }
    }
    core.place(new Notes(), { name: "notes" })
    class Note extends Thing {
      static savedIn = { place: "notes", collection: "notes" }
      @prop({ type: "text" }) accessor text!: string
    }
    const [note] = (await core.savedThings(Note)) as unknown as { items: Note[] }["items"]
    const asking = new Asking()
    draw(asking)
    await model.answering()
    model.say("The capital of")
    await shows("The capital of (still writing)")
    note!.text = asking.answer
    await settled()
    expect(applied).not.toHaveBeenCalled()
    model.say(" France is Paris.")
    model.finish()
    await shows("The capital of France is Paris.")
    await vi.waitFor(() => expect(applied).toHaveBeenCalled())
    const sent = applied.mock.calls.flatMap(([changes]) => changes as readonly { fields?: { text?: string } }[])
    expect(sent.map((change) => change.fields?.text).filter(Boolean)).toEqual(["The capital of France is Paris."])
    expect(note!.text).toBe("The capital of France is Paris.")
    expect(placesOfProgram()).toBeDefined()
  })
})

/** The whole reply, once it's in, and where it is:  `the model's reply`, `still waiting`, `complete` (Q43). */
class WholeAsking extends Thing {
  @prop({ type: "text", default: "What's the capital of France?" }) accessor question!: string

  get answer(): string {
    return core.answerAsItComes(this, "the model's reply", "model", "say", () => this.question, true)
  }

  override draw(): Drawing {
    return h(
      "div",
      () => this.answer,
      () => (core.isStillWaiting(() => this.answer) ? "(waiting)" : ""),
      () => (core.isComplete(() => this.answer) ? " (complete)" : "")
    ) as unknown as Drawing
  }
}

/** A reply only a step asks:  `ask the model the question` (Q43's Q2 C). */
class StepAsking extends Thing {
  get answer(): string {
    return core.answerAsItComes(this, "the model's reply, as it comes", "model", "say", undefined)
  }

  send(question: string): void {
    core.askModel(this, "model", question)
  }

  override draw(): Drawing {
    return h("div", () => this.answer) as unknown as Drawing
  }
}

describe("whole, and where it is (Q43)", () => {
  test("empty while it comes, then all of it;  still waiting until the first word, complete after the last", async () => {
    const asking = new WholeAsking()
    draw(asking)
    expect(shown()).toBe("(waiting)")
    await model.answering()
    model.say("The capital of France is")
    await settled()
    expect(shown()).toBe("")
    expect(core.isStillArriving(() => asking.answer)).toBe(true)
    model.say(" Paris.")
    model.finish()
    await shows("The capital of France is Paris. (complete)")
    expect(core.isStillWaiting(() => asking.answer)).toBe(false)
  })
})

describe("asked by a step (Q43's Q2 C)", () => {
  test("nothing's asked until the step;  the same question again asks nothing", async () => {
    const asking = new StepAsking()
    draw(asking)
    await settled()
    expect(model.asks).toHaveLength(0)
    asking.send("Tell me a joke")
    await model.answering()
    expect(model.asks[0]).toMatchObject({ body: { messages: [{ content: "Tell me a joke" }] } })
    model.say("Knock knock.")
    model.finish()
    await shows("Knock knock.")
    asking.send("Tell me a joke")
    await settled()
    expect(model.asks).toHaveLength(1)
  })

  test("a step before the reply is read:  the reply, once read, shows its answer", async () => {
    const asking = new StepAsking()
    asking.send("Tell me a joke")
    draw(asking)
    await model.answering()
    model.say("Ha.")
    model.finish()
    await shows("Ha.")
  })
})
