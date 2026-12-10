import { P } from "spell/parser/parser"

/**
 * `agent_chat_text` rule:  the rest of the line, as text, unquoted:  what `chat with the agent about ...` asks
 * (epic `language` P71, Q85).
 * - Anything at all:  a type's name or a thing's reads as words too, `about Card` is the text "Card".
 * - Its value is the words as written, with their own spacing.
 * - Read by its own `parse()`:  its syntax is for people, and the syntax files.
 */
export class AgentChatText extends P.Sequence {
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    if (!tokens.length) return undefined
    const text = tokens
      .map((token) => `${token.raw ?? token.value ?? ""}${token.whitespace ?? ""}`)
      .join("")
      .trim()
    if (!text) return undefined
    return new P.Match({ rule: this, matched: tokens, raw: text, value: text, tokens: [...tokens], scope })
  }

  /** `"how scoring works"`:  the words, as a quoted text. */
  getAST(match: P.Match) {
    return new P.ASTStringLiteral(match, { value: `${match.value}`, quote: '"' })
  }
}
