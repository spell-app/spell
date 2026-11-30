/**
 * A fake model service, answering a question word by word, for the tests of answers heard as they come (epic `data`
 * P66):  beside `StreamingServer`, which tells of changes.
 *
 * ```ts
 * const model = await new ModelServer().start()
 * // a place asks `${model.url}/anthropic`;  then the test sends its words
 * await model.answering()
 * model.say("The capital of ")
 * model.finish()
 * ```
 *
 * - Its paths, one shape of answer each, every one a `POST`:
 *   - `/anthropic`:  Anthropic's Messages API, streamed (`content_block_delta` ... `message_stop`)
 *   - `/openai`:  OpenAI's Chat Completions, streamed (`choices[0].delta.content` ... `[DONE]`)
 *   - `/openai-responses`:  OpenAI's Responses, streamed (`response.output_text.delta` ... `response.completed`)
 *   - `/lines`:  bare text lines, `text/plain`, ending where the body does
 * - What a test drives:  `say()` a piece, `finish()`, `fail()` (the service says it failed), `drop()` (the connection
 *   breaks);  and looks at `asks` (each question's body and headers) and `left` (answers the asker walked away from).
 * - Node only;  a test helper:  a fair fake of each shape, nothing more.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http"
import type { AddressInfo } from "node:net"

/** The shapes it answers in, by path. */
const SHAPES = ["/anthropic", "/openai", "/openai-responses", "/lines"] as const

/** One shape it answers in:  its path. */
export type ModelShape = (typeof SHAPES)[number]

/** One question it was asked. */
export type ModelAsk = {
  /** The path:  the shape of its answer. */
  path: string
  /** Its body, read as JSON when it is. */
  body: unknown
  /** Its headers. */
  headers: IncomingMessage["headers"]
}

/** One answer under way. */
type Answering = { path: ModelShape; response: ServerResponse; isFinished: boolean }

/****************
 * ### `ModelServer`
 * See the file's docs.
 ****************/
export class ModelServer {
  /** Every question it was asked. */
  readonly asks: ModelAsk[] = []
  /** How many answers the asker walked away from before they finished. */
  left = 0
  /** Its address, once started. */
  url = ""

  /** The answers under way. */
  private readonly answers = new Set<Answering>()
  /** Who's waiting for the next answer to begin. */
  private readonly waiting = new Set<() => void>()
  /** Its server. */
  private server: Server | undefined

  /** Start it on a free port. */
  async start(): Promise<this> {
    const server = createServer((request, response) => void this.answer(request, response))
    await new Promise<void>((done, fail) => {
      server.once("error", fail)
      server.listen(0, "127.0.0.1", done)
    })
    this.server = server
    this.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    return this
  }

  /** Stop it. */
  async close(): Promise<void> {
    const server = this.server
    if (!server) return
    await new Promise<void>((done) => {
      server.closeAllConnections()
      server.close(() => done())
    })
  }

  /** Once an answer is under way:  at once if one is. */
  answering(): Promise<void> {
    if (this.answers.size) return Promise.resolve()
    return new Promise((done) => this.waiting.add(done))
  }

  /** Send `text`, the next piece, in every answer under way. */
  say(text: string): void {
    this.each(({ path, response }) => {
      if (path === "/anthropic") {
        event(response, "content_block_delta", {
          type: "content_block_delta",
          index: 0,
          delta: { type: "text_delta", text }
        })
      } else if (path === "/openai") {
        event(response, undefined, { choices: [{ index: 0, delta: { content: text } }] })
      } else if (path === "/openai-responses") {
        event(response, "response.output_text.delta", { type: "response.output_text.delta", delta: text })
      } else response.write(text)
    })
  }

  /** End every answer under way, as its shape ends one. */
  finish(): void {
    this.each((answering) => {
      const { path, response } = answering
      if (path === "/anthropic") event(response, "message_stop", { type: "message_stop" })
      else if (path === "/openai") response.write("data: [DONE]\n\n")
      else if (path === "/openai-responses") event(response, "response.completed", { type: "response.completed" })
      answering.isFinished = true
      response.end()
    })
    this.answers.clear()
  }

  /** The service says every answer under way failed, `message`, and ends it. */
  fail(message: string): void {
    this.each((answering) => {
      const { path, response } = answering
      if (path === "/anthropic")
        event(response, "error", { type: "error", error: { type: "overloaded_error", message } })
      else if (path === "/openai") event(response, undefined, { error: { message } })
      else if (path === "/openai-responses") {
        event(response, "response.failed", { type: "response.failed", response: { error: { message } } })
      }
      answering.isFinished = true
      response.end()
    })
    this.answers.clear()
  }

  /** Every answer under way breaks off:  its connection dropped, with no end said. */
  drop(): void {
    this.each((answering) => {
      answering.isFinished = true
      answering.response.socket?.destroy()
    })
    this.answers.clear()
  }

  /** Each answer under way. */
  private each(call: (answering: Answering) => void): void {
    for (const answering of [...this.answers]) call(answering)
  }

  /** A question:  its answer begins, its words when the test says them. */
  private async answer(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const path = (request.url ?? "").split("?")[0] as ModelShape
    if (request.method !== "POST" || !SHAPES.includes(path)) {
      response.statusCode = 404
      return void response.end()
    }
    let text = ""
    for await (const chunk of request) text += chunk
    this.asks.push({ path, body: jsonOrText(text), headers: request.headers })
    response.statusCode = 200
    response.setHeader("content-type", path === "/lines" ? "text/plain; charset=utf-8" : "text/event-stream")
    response.setHeader("cache-control", "no-cache")
    response.flushHeaders()
    if (path === "/anthropic") event(response, "message_start", { type: "message_start", message: { id: "msg_1" } })
    const answering: Answering = { path, response, isFinished: false }
    this.answers.add(answering)
    response.on("close", () => {
      if (!answering.isFinished) this.left++
      this.answers.delete(answering)
    })
    for (const done of this.waiting) done()
    this.waiting.clear()
  }
}

/** Write one Server-Sent Event:  its type, if it has one, and its data as JSON. */
function event(response: ServerResponse, type: string | undefined, data: unknown): void {
  response.write(`${type ? `event: ${type}\n` : ""}data: ${JSON.stringify(data)}\n\n`)
}

/** `text` as JSON, when it is;  else as it is. */
function jsonOrText(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}
