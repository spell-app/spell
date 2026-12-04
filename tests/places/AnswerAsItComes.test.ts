import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test"

import { BrokenAnswerError, Places, RestPlace, type AnswerShape } from "spell/places"
import { ModelServer, type ModelShape } from "spell/server/test/modelServer"

let model: ModelServer

beforeEach(async () => {
  model = await new ModelServer().start()
})

afterEach(async () => {
  await model.close()
})

/** A place whose operation `ask` is answered at `path`, in `shape`, and a question asked of it, not yet asked. */
function question(path: ModelShape, shape: AnswerShape) {
  const place = new RestPlace({
    url: model.url,
    can: { write: "none" },
    operations: { ask: { at: path, answersAsItComes: shape } }
  })
  const places = new Places().add("model", place)
  const answer = places.askAsItComes({
    placeName: "model",
    operation: "ask",
    input: { messages: [{ role: "user", content: "What's the capital of France?" }] }
  })
  return { answer, places }
}

/** Wait until `answer` holds `text`. */
const holds = (answer: { contents: string | undefined }, text: string) =>
  vi.waitFor(() => expect(answer.contents).toBe(text))

describe("AnswerAsItComes, its text growing piece by piece", () => {
  const shapes: [ModelShape, AnswerShape][] = [
    ["/anthropic", "anthropic"],
    ["/openai", "openai"],
    ["/openai-responses", "openai"],
    ["/lines", "text lines"]
  ]
  test.each(shapes)("%s:  each piece shows as it comes, still arriving, then complete", async (path, shape) => {
    const { answer } = question(path, shape)
    expect(answer.status).toBeUndefined()
    const asking = answer.load()
    expect(answer.status).toBe("still waiting")
    await model.answering()
    expect(model.asks[0]).toMatchObject({ path, body: { messages: [{ content: "What's the capital of France?" }] } })

    model.say("The capital of France is")
    await holds(answer, "The capital of France is")
    expect(answer.status).toBe("still arriving")
    expect(answer.isStillArriving).toBe(true)
    // a check on it sees what's come so far
    expect(answer.contents!.includes("Paris")).toBe(false)

    model.say(" Paris.")
    await holds(answer, "The capital of France is Paris.")
    expect(answer.contents!.includes("Paris")).toBe(true)
    expect(answer.status).toBe("still arriving")

    model.finish()
    expect(await asking).toBe("The capital of France is Paris.")
    expect(answer.status).toBe("complete")
    expect(answer.isStillArriving).toBe(false)
    expect(await answer.arrived).toBe("complete")
  })

  test("a model's answer asks for a stream of events, and goes as a POST, though its place is read only", async () => {
    const { answer } = question("/anthropic", "anthropic")
    const asking = answer.load()
    await model.answering()
    expect(model.asks[0]!.headers.accept).toMatch(/text\/event-stream/)
    model.finish()
    expect(await asking).toBe("")
    expect(answer.status).toBe("complete")
  })

  test("bare text lines keep their line ends, blank lines too, and grow inside a line", async () => {
    const { answer } = question("/lines", "text lines")
    const asking = answer.load()
    await model.answering()
    model.say("First paragraph.\n\nSecond")
    await holds(answer, "First paragraph.\n\nSecond")
    model.say(" paragraph.\n")
    model.finish()
    expect(await asking).toBe("First paragraph.\n\nSecond paragraph.\n")
  })
})

describe("AnswerAsItComes, an answer that breaks off", () => {
  test("a dropped connection keeps what came, and says it couldn't update", async () => {
    const { answer } = question("/anthropic", "anthropic")
    const asking = answer.load()
    await model.answering()
    model.say("The capital of")
    await holds(answer, "The capital of")
    model.drop()
    await expect(asking).rejects.toBeInstanceOf(Error)
    expect(answer.contents).toBe("The capital of")
    expect(answer.status).toBe("couldn't update")
    expect(answer.loadError).toBeInstanceOf(BrokenAnswerError)
    expect(await answer.arrived).toBe("broke off")
  })

  test.each([
    ["/anthropic", "anthropic"],
    ["/openai", "openai"],
    ["/openai-responses", "openai"]
  ] as [ModelShape, AnswerShape][])(
    "%s:  the service saying it failed part way breaks it off, saying why",
    async (path, shape) => {
      const { answer } = question(path, shape)
      const asking = answer.load()
      await model.answering()
      model.say("The capital")
      await holds(answer, "The capital")
      model.fail("Overloaded")
      await expect(asking).rejects.toThrow("Overloaded")
      expect(answer.contents).toBe("The capital")
      expect(answer.status).toBe("couldn't update")
    }
  )

  test("failing before a word came:  no text, and the error", async () => {
    const { answer } = question("/openai", "openai")
    const asking = answer.load()
    await model.answering()
    model.fail("No credit left")
    await expect(asking).rejects.toThrow("No credit left")
    expect(answer.contents).toBeUndefined()
    expect(answer.status).toBeUndefined()
    expect(answer.loadError).toBeInstanceOf(BrokenAnswerError)
  })

  test("the reader leaving aborts the request, and keeps what came", async () => {
    const { answer } = question("/openai", "openai")
    void answer.load()
    await model.answering()
    model.say("The capital")
    await holds(answer, "The capital")
    answer.leave()
    await vi.waitFor(() => expect(model.left).toBe(1))
    expect(answer.contents).toBe("The capital")
    expect(await answer.arrived).toBe("broke off")
    expect(answer.isStillArriving).toBe(false)
  })

  test("an operation whose answer doesn't come as it's made is refused, naming the fix", async () => {
    const place = new RestPlace({ url: model.url, operations: { plain: "/plain" } })
    const answer = new Places().add("model", place).askAsItComes({ placeName: "model", operation: "plain", input: {} })
    await expect(answer.load()).rejects.toThrow(/answersAsItComes/)
    expect(await answer.arrived).toBe("broke off")
  })
})

describe("a model's question, with what its server needs (epic `solid-2-final` P35, Q43)", () => {
  /** The body and headers `operation` was sent, asked with only its messages. */
  async function sentFor(operation: object, path: ModelShape) {
    const place = new RestPlace({
      url: model.url,
      can: { write: "none" },
      operations: { say: { at: path, ...operation } }
    })
    const answer = new Places().add("model", place).askAsItComes({
      placeName: "model",
      operation: "say",
      input: { messages: [{ role: "user", content: "Hi" }] }
    })
    void answer.load()
    await model.answering()
    model.finish()
    await answer.arrived
    return model.asks.at(-1)!
  }

  test("Anthropic's:  its default model, a large limit, as it comes, and the version header", async () => {
    const { body, headers } = await sentFor({ answersAsItComes: "anthropic" }, "/anthropic")
    expect(body).toEqual({
      model: "claude-opus-5-5",
      max_tokens: 64_000,
      stream: true,
      messages: [{ role: "user", content: "Hi" }]
    })
    expect(headers["anthropic-version"]).toBe("2023-06-01")
  })

  test("its lines' model and limit win;  OpenAI's limit has its own name, and no version header", async () => {
    const operation = { answersAsItComes: "openai", model: "gpt-x", mostTokens: 500 }
    const { body, headers } = await sentFor(operation, "/openai")
    expect(body).toMatchObject({ model: "gpt-x", max_completion_tokens: 500, stream: true })
    expect(headers["anthropic-version"]).toBeUndefined()
  })

  test("a plain server is sent its messages, and only the model its lines name", async () => {
    expect((await sentFor({ answersAsItComes: "text lines" }, "/lines")).body).toEqual({
      messages: [{ role: "user", content: "Hi" }]
    })
    const { body } = await sentFor({ answersAsItComes: "text lines", model: "small" }, "/lines")
    expect(body).toEqual({ model: "small", messages: [{ role: "user", content: "Hi" }] })
  })
})
