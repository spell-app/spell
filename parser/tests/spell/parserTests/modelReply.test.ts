/**
 * A model's reply, as it comes (epic `solid-2-final` P35, Q43):  the model as a kind of place, its reply's words, where
 * its question comes from, and where the reply is.
 */
import { describe, expect, test } from "vite-plus/test"

import { parseSpellProject } from "spell/parser/spell/test"

/** A project of these lines:  its one file's errors, warnings and compiled code. */
function compiled(lines: readonly string[], path = "/M.spell") {
  return parseSpellProject([{ path, contents: `${lines.join("\n")}\n` }], { projectPath: PROJECT }).files[0]!
}

/** Its warnings, but the one every authenticated place says, that a browser can't read its secret. */
const ownWarnings = (warnings: string[]) => warnings.filter((warning) => !warning.includes("can't read"))

/** A project with an address, so an authenticated place is read through its page server. */
const PROJECT = "@test/ask-a-model"

const MODEL = [
  "model is an anthropic model",
  '\tit is authenticated with the secret "ANTHROPIC_API_KEY"',
  '\t- it uses "claude-sonnet-5-5"',
  "\t- its replies are at most 2000 tokens"
]

describe("the model, a kind of place (Q3 A)", () => {
  test("an anthropic model:  its model and its longest reply", () => {
    const { errors, warnings, compiled: code } = compiled(MODEL)
    expect(errors).toEqual([])
    expect(ownWarnings(warnings)).toEqual([])
    expect(code).toContain('kind: "anthropic model"')
    expect(code).toContain('model: "claude-sonnet-5-5"')
    expect(code).toContain("mostTokens: 2000")
  })

  test("an openai model, and a model server at its address", () => {
    const { errors, compiled: code } = compiled([
      "writer is an openai model",
      'helper is a model server at "https://models.example.com/reply"'
    ])
    expect(errors).toEqual([])
    expect(code).toContain('kind: "openai model"')
    expect(code).toContain('kind: "model server",\n  at: "https://models.example.com/reply"')
  })

  test("in Spanish", () => {
    const { errors, compiled: code } = compiled(
      [
        "modelo es un modelo de anthropic",
        '\tse autentica con el secreto "ANTHROPIC_API_KEY"',
        '\t- usa "claude-sonnet-5-5"',
        "\t- sus respuestas tienen como mucho 2000 tokens",
        'ayudante es un servidor de modelos en "https://models.example.com/reply"'
      ],
      "/M.es.spell"
    )
    expect(errors).toEqual([])
    expect(code).toContain('kind: "anthropic model"')
    expect(code).toContain("mostTokens: 2000")
    expect(code).toContain('kind: "model server"')
  })

  test("lines under a web server (Q3 C):  where it replies, and how", () => {
    const { errors, compiled: code } = compiled([
      'model is a web server at "https://api.anthropic.com"',
      '\tit is authenticated with the secret "ANTHROPIC_API_KEY"',
      '\tits secret goes in its "x-api-key" header',
      '\t- it replies at "/v1/messages", the way anthropic does',
      '\t- it uses "claude-sonnet-5-5"'
    ])
    expect(errors).toEqual([])
    expect(code).toContain('replies: { at: "/v1/messages", shape: "anthropic" }')
  })
})

describe("the reply's words (Q1)", () => {
  test("`as it comes`:  the text so far;  without it, the whole reply once it's in", () => {
    const { errors, compiled: code } = compiled([
      ...MODEL,
      'a "chat" is a thing',
      '\tits "question" is text',
      '\tits "answer" is the model\'s reply, as it comes',
      '\tits "summary" is the model\'s reply'
    ])
    expect(errors).toEqual([])
    expect(code).toMatch(/"the model's reply, as it comes",\s+"[^"]*model",\s+"say",\s+\(\) => this\.question\s+\)/)
    expect(code).toMatch(/"the model's reply",\s+"[^"]*model",\s+"say",\s+\(\) => this\.question,\s+true\s+\)/)
  })

  test("`the model's reply` never reads a field `reply` of the place, and warns of none", () => {
    const {
      errors,
      warnings,
      compiled: code
    } = compiled([...MODEL, 'a "chat" is a thing', '\tits "question" is text', '\tits "answer" is the model\'s reply'])
    expect(errors).toEqual([])
    expect(ownWarnings(warnings)).toEqual([])
    expect(code).not.toContain(".reply")
  })

  test("a comment's own field `reply` is still its own", () => {
    const { errors, compiled: code } = compiled([
      'a "comment" is a thing',
      '\tits "reply" is text',
      '\tits "shown" is the comment\'s reply'
    ])
    expect(errors).toEqual([])
    expect(code).not.toContain("answerAsItComes")
  })

  test("in Spanish:  `la respuesta del modelo`, with and without `a medida que llega`", () => {
    const { errors, compiled: code } = compiled(
      [
        "modelo es un modelo de anthropic",
        'una "charla" es una cosa',
        '\tsu "pregunta" es texto',
        '\tsu "respuesta" es la respuesta del modelo a la pregunta, a medida que llega',
        '\tsu "resumen" es la respuesta del modelo'
      ],
      "/M.es.spell"
    )
    expect(errors).toEqual([])
    expect(code).toMatch(/\(\) => this\.pregunta\s+\)/)
    expect(code).toMatch(/\(\) => this\.pregunta,\s+true\s+\)/)
  })
})

describe("where its question comes from (Q2)", () => {
  test("A:  named after `to`", () => {
    const { errors, compiled: code } = compiled([
      ...MODEL,
      'a "chat" is a thing',
      '\tits "topic" is text',
      '\tits "joke" is the model\'s reply to "Tell me a joke about " + its topic, as it comes'
    ])
    expect(errors).toEqual([])
    expect(code).toMatch(/\(\) => `Tell me a joke about \$\{this\.topic\}`/)
  })

  test("C:  a step asks it, and a reply with no question of its own shows what was asked", () => {
    const {
      errors,
      warnings,
      compiled: code
    } = compiled([
      ...MODEL,
      'a "chat" is a thing',
      '\tits "answer" is the model\'s reply, as it comes',
      "\tto send it",
      '\t\task the model "Tell me a joke"'
    ])
    expect(errors).toEqual([])
    expect(ownWarnings(warnings)).toEqual([])
    expect(code).toContain('core.askModel(this, "@test/ask-a-model#model", "Tell me a joke")')
    expect(code).toMatch(/"say",\s+undefined\s+\)/)
  })

  test("C in Spanish:  `preguntar al modelo la pregunta`", () => {
    const { errors, compiled: code } = compiled(
      [
        "modelo es un modelo de anthropic",
        'una "charla" es una cosa',
        '\tsu "pregunta" es texto',
        '\tsu "respuesta" es la respuesta del modelo, a medida que llega',
        "\tpara enviar eso",
        "\t\tpreguntar al modelo la pregunta"
      ],
      "/M.es.spell"
    )
    expect(errors).toEqual([])
    expect(code).toContain('core.askModel(this, "@test/ask-a-model#modelo", this.pregunta)')
  })

  test("none of the three:  it warns that nothing asks it", () => {
    const { warnings } = compiled([
      ...MODEL,
      'a "chat" is a thing',
      '\tits "answer" is the model\'s reply, as it comes'
    ])
    expect(warnings.join("\n")).toContain("Nothing asks this reply a question")
  })
})

describe("where the reply is (Q4 B)", () => {
  test("still waiting, still arriving and complete", () => {
    const { errors, compiled: code } = compiled([
      ...MODEL,
      "ask the model is an app",
      '\tits "question" is text',
      '\tits "answer" is the model\'s reply, as it comes',
      "\tto draw it",
      "\t\t<if the answer is still waiting>Thinking…</if>",
      "\t\t<if the answer is still arriving>Still writing…</if>",
      "\t\t<if the answer is complete>Done</if>"
    ])
    expect(errors).toEqual([])
    expect(code).toContain("core.isStillWaiting(")
    expect(code).toContain("core.isStillArriving(")
    expect(code).toContain("core.isComplete(")
  })

  test("a to-do's `if the task is complete` still reads its own field, with a warning", () => {
    const {
      errors,
      warnings,
      compiled: code
    } = compiled([
      'a "task" is a thing',
      '\tits "complete" is yes or no',
      "\tto finish it",
      "\t\tif the task is complete then set its complete to no"
    ])
    expect(errors).toEqual([])
    expect(code).not.toContain("core.isComplete")
    expect(code).toContain(".complete")
    expect(warnings.join("\n")).toContain('has its own "complete" property')
  })

  test("a choice's own value `complete` stays the choice's", () => {
    const { errors, compiled: code } = compiled([
      'a "job" is a thing',
      '\tits "status" is one of started, complete',
      "\tto finish it",
      "\t\tif its status is complete then set its status to started"
    ])
    expect(errors).toEqual([])
    expect(code).not.toContain("core.isComplete")
  })
})
