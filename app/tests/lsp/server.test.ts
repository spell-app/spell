import { describe, test, expect, afterAll } from "vite-plus/test"
import { spawn } from "child_process"
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import { resolve } from "path"
import { fileURLToPath, pathToFileURL } from "url"
import {
  createMessageConnection,
  StreamMessageReader,
  StreamMessageWriter,
  type DocumentSymbol,
  type Hover,
  type PublishDiagnosticsParams,
  type ShowMessageRequestParams
} from "vscode-languageserver/node"

import type { LSP } from "spell/app/lsp"
import { tsxBinary } from "spell/parser/spell/test"

/**
 * The language server as an editor runs it:  a separate `yarn lsp:start` process, speaking JSON-RPC over stdio.
 * - Catches anything printing to stdout, which would corrupt the protocol -- see `stdioGuard.ts`.
 */
describe("spell language server over stdio", () => {
  // the repo's root:  `tsx` reads the `tsconfig.json` where it runs (standard decorators lowered)
  const repoDir = resolve(import.meta.dirname, "../..")
  const child = spawn(
    tsxBinary(),
    ["--import", "spell/toolchain/tsx", resolve(repoDir, "src/lsp/server.ts"), "--stdio"],
    {
      cwd: repoDir,
      stdio: ["pipe", "pipe", "pipe"]
    }
  )
  const connection = createMessageConnection(
    new StreamMessageReader(child.stdout),
    new StreamMessageWriter(child.stdin)
  )
  const published = new Map<string, PublishDiagnosticsParams>()
  const waiting = new Map<string, () => void>()
  connection.onNotification("textDocument/publishDiagnostics", (params: PublishDiagnosticsParams) => {
    published.set(params.uri, params)
    waiting.get(params.uri)?.()
  })
  connection.listen()

  afterAll(async () => {
    await connection.sendRequest("shutdown").catch(() => undefined)
    await connection.sendNotification("exit")
    connection.dispose()
    child.kill()
  })

  test("initialize, open a file, get its diagnostics, outline and a hover", async () => {
    const init = (await connection.sendRequest("initialize", {
      processId: process.pid,
      rootUri: null,
      capabilities: {}
    })) as {
      capabilities: Record<string, unknown>
    }
    expect(init.capabilities).toMatchObject({
      documentSymbolProvider: true,
      foldingRangeProvider: true,
      hoverProvider: true,
      documentFormattingProvider: true,
      signatureHelpProvider: { triggerCharacters: [" "] },
      codeActionProvider: { codeActionKinds: ["quickfix", "refactor.rewrite"] },
      semanticTokensProvider: { full: { delta: true }, range: true }
    })
    await connection.sendNotification("initialized", {})

    const projectDir = resolve(mkdtempSync(resolve(tmpdir(), "spell-stdio-")), "Tiny")
    mkdirSync(projectDir)
    writeFileSync(
      resolve(projectDir, "project.json"),
      JSON.stringify({ imports: [{ path: "/main.spell", active: true }] })
    )
    const text = "set foo to 1\nfoo bar baz"
    writeFileSync(resolve(projectDir, "main.spell"), text)
    const uri = pathToFileURL(resolve(projectDir, "main.spell")).href

    const diagnostics = new Promise<void>((resolveWait) => waiting.set(uri, resolveWait))
    await connection.sendNotification("textDocument/didOpen", {
      textDocument: { uri, languageId: "spell", version: 1, text }
    })
    await diagnostics
    expect(published.get(uri)?.diagnostics.map(({ range, message }) => ({ line: range.start.line, message }))).toEqual([
      { line: 1, message: `Don't understand "foo bar baz"` }
    ])

    const symbols = (await connection.sendRequest("textDocument/documentSymbol", {
      textDocument: { uri }
    })) as DocumentSymbol[]
    expect(symbols.map(({ name }) => name)).toEqual(["foo"])

    const hover = (await connection.sendRequest("textDocument/hover", {
      textDocument: { uri },
      position: { line: 0, character: 5 }
    })) as Hover
    expect((hover.contents as { value: string }).value).toContain("variable **foo**")
    // the first request waits for the server's cold start (tsx compiling it):  6s alone, past 30s in the full suite
  }, 60_000)

  // NOTE: runs after the test above, on the server it initialized.
  test("`spell/compileProject` compiles, and sends the javascript as `spell/projectCompiled`", async () => {
    const projectDir = resolve(mkdtempSync(resolve(tmpdir(), "spell-stdio-")), "Runs")
    mkdirSync(projectDir)
    writeFileSync(
      resolve(projectDir, "project.json"),
      JSON.stringify({ imports: [{ path: "/main.spell", active: true }] })
    )
    const text = "set foo to 1"
    writeFileSync(resolve(projectDir, "main.spell"), text)
    const uri = pathToFileURL(resolve(projectDir, "main.spell")).href
    await connection.sendNotification("textDocument/didOpen", {
      textDocument: { uri, languageId: "spell", version: 1, text }
    })

    const compiled = new Promise<{ project: string; compiled: string }>((resolveWait) =>
      connection.onNotification("spell/projectCompiled", resolveWait)
    )
    expect(await connection.sendRequest("spell/compileProject", { uri })).toEqual({ ok: true })
    const { project, compiledUri, folderUri, wordsUris } = (await connection.sendRequest("spell/project", { uri })) as {
      project: string
      compiledUri: string
      folderUri: string
      wordsUris: string[]
    }
    const sent = await compiled
    expect(sent).toMatchObject({ project, compiled: expect.stringContaining("foo") })
    // ...and wrote it where `spell/project` says, for editors to watch
    expect(compiledUri).toMatch(/\/Runs\/Runs\.spell\.js$/)
    expect(readFileSync(fileURLToPath(compiledUri), "utf8")).toBe(sent.compiled)
    // ...its folder (for the runner's `settings.json5`) and words, by their own URIs, not worked out from it
    expect(fileURLToPath(folderUri)).toBe(projectDir)
    expect(wordsUris).toEqual([expect.stringMatching(/\/Runs\/Runs\.en\.js$/)])
  }, 30_000)

  test("`spell/compiled` answers a file's code for its target:  javascript by default, TypeScript, Python", async () => {
    const projectDir = resolve(mkdtempSync(resolve(tmpdir(), "spell-stdio-")), "Shown")
    mkdirSync(projectDir)
    writeFileSync(
      resolve(projectDir, "project.json"),
      JSON.stringify({ imports: [{ path: "/main.spell", active: true }] })
    )
    const text = "a card is a thing\na card has a direction as either up or down"
    writeFileSync(resolve(projectDir, "main.spell"), text)
    const uri = pathToFileURL(resolve(projectDir, "main.spell")).href
    await connection.sendNotification("textDocument/didOpen", {
      textDocument: { uri, languageId: "spell", version: 1, text }
    })

    const js = await connection.sendRequest("spell/compiled", { uri })
    expect(js).toContain("class Card extends Thing")
    expect(await connection.sendRequest("spell/compiled", { uri, target: "js" })).toBe(js)
    expect(await connection.sendRequest("spell/compiled", { uri, target: "ts" })).toMatch(/accessor direction!?: /)
    expect(await connection.sendRequest("spell/compiled", { uri, target: "py" })).toContain("class Card(Thing):")
  }, 30_000)

  test("`spell/scopes` answers the project's live scope tree", async () => {
    const projectDir = resolve(mkdtempSync(resolve(tmpdir(), "spell-stdio-")), "Scoped")
    mkdirSync(projectDir)
    writeFileSync(
      resolve(projectDir, "project.json"),
      JSON.stringify({ imports: [{ path: "/main.spell", active: true }] })
    )
    const text = "a card is a thing\ncards have a suit as one of hearts or spades"
    writeFileSync(resolve(projectDir, "main.spell"), text)
    const uri = pathToFileURL(resolve(projectDir, "main.spell")).href
    await connection.sendNotification("textDocument/didOpen", {
      textDocument: { uri, languageId: "spell", version: 1, text }
    })
    const tree = (await connection.sendRequest("spell/scopes", { uri })) as LSP.ScopeNode
    const project = tree.children.find((child) => child.name === "Scoped")!
    const card = project.children[0]!.children.find((child) => child.name === "Card")!
    expect(card.members.map((member) => member.name)).toContain("suit")
  }, 30_000)

  test("`spell/compiledImport` answers the javascript of a project it imports, for VS Code's runner;  `null` for none", async () => {
    const projectDir = resolve(mkdtempSync(resolve(tmpdir(), "spell-stdio-")), "Imports")
    mkdirSync(projectDir)
    writeFileSync(
      resolve(projectDir, "project.json"),
      JSON.stringify({
        imports: [
          { path: "@spell/library/people", active: true, import: ["Person"] },
          { path: "/main.spell", active: true }
        ]
      })
    )
    const text = "set foo to 1"
    writeFileSync(resolve(projectDir, "main.spell"), text)
    const uri = pathToFileURL(resolve(projectDir, "main.spell")).href
    await connection.sendNotification("textDocument/didOpen", {
      textDocument: { uri, languageId: "spell", version: 1, text }
    })
    const people = await connection.sendRequest("spell/compiledImport", { uri, projectId: "@spell/library/people" })
    expect(people).toContain("class Person extends")
    expect(await connection.sendRequest("spell/compiledImport", { uri, projectId: "@spell/library/nowhere" })).toBe(
      null
    )
  }, 60_000)

  test("`spell/codeFile` answers a code file's javascript, its types taken out, for VS Code's runner;  `null` for none (from-console J110)", async () => {
    const projectDir = resolve(mkdtempSync(resolve(tmpdir(), "spell-stdio-")), "Native")
    mkdirSync(projectDir)
    writeFileSync(
      resolve(projectDir, "project.json"),
      JSON.stringify({ imports: [{ path: "/main.spell", active: true }] })
    )
    const text = "set foo to 1"
    writeFileSync(resolve(projectDir, "main.spell"), text)
    writeFileSync(resolve(projectDir, "shout.ts"), "export function shout(text: string): string { return text }\n")
    const uri = pathToFileURL(resolve(projectDir, "main.spell")).href
    await connection.sendNotification("textDocument/didOpen", {
      textDocument: { uri, languageId: "spell", version: 1, text }
    })
    const info = (await connection.sendRequest("spell/project", { uri })) as { project: string }
    // as `SP.NativeCode.moduleFor()` writes it
    const module = `@spell/native/${encodeURI(info.project)}/shout.ts`
    const javascript = (await connection.sendRequest("spell/codeFile", { uri, module })) as string
    expect(javascript).toMatch(/function shout\(text\) {[\s\S]*export {\s*shout\s*}/)
    const missing = `@spell/native/${encodeURI(info.project)}/nowhere.ts`
    expect(await connection.sendRequest("spell/codeFile", { uri, module: missing })).toBe(null)
  }, 60_000)

  test("`spell/compileProject` of a project that doesn't parse:  not ok, and sends nothing", async () => {
    const projectDir = resolve(mkdtempSync(resolve(tmpdir(), "spell-stdio-")), "Broken")
    mkdirSync(projectDir)
    writeFileSync(
      resolve(projectDir, "project.json"),
      JSON.stringify({ imports: [{ path: "/main.spell", active: true }] })
    )
    const text = "set foo to 1\nfoo bar baz"
    writeFileSync(resolve(projectDir, "main.spell"), text)
    const uri = pathToFileURL(resolve(projectDir, "main.spell")).href
    await connection.sendNotification("textDocument/didOpen", {
      textDocument: { uri, languageId: "spell", version: 1, text }
    })
    const sent: unknown[] = []
    connection.onNotification("spell/projectCompiled", (params) => {
      sent.push(params)
    })
    // Sent before the answer, if at all -- messages arrive in order.
    expect(await connection.sendRequest("spell/compileProject", { uri })).toEqual({ ok: false })
    expect(sent).toEqual([])
  }, 30_000)

  test("a project written for an older Spell:  a Fix it link on an old line's hover, and a notice whose Upgrade rewrites it (epic `language` P68)", async () => {
    const projectDir = resolve(mkdtempSync(resolve(tmpdir(), "spell-stdio-")), "Older")
    mkdirSync(projectDir)
    const projectFile = resolve(projectDir, "__project.json5")
    writeFileSync(projectFile, JSON.stringify({ imports: [{ path: "/main.spell", active: true }] }))
    const text = "set foo to 1  // the count\n"
    const main = resolve(projectDir, "main.spell")
    writeFileSync(main, text)
    const uri = pathToFileURL(main).href
    // the notice, answered Upgrade;  then what it did, asked the same way, with nothing to pick
    const asked: string[] = []
    let upgraded: (message: string) => void
    const said = new Promise<string>((resolveSaid) => (upgraded = resolveSaid))
    connection.onRequest("window/showMessageRequest", ({ message, actions }: ShowMessageRequestParams) => {
      if (actions?.length) asked.push(message)
      else upgraded(message)
      return actions?.[0] ?? null
    })
    await connection.sendNotification("textDocument/didOpen", {
      textDocument: { uri, languageId: "spell", version: 1, text }
    })

    const hover = (await connection.sendRequest("textDocument/hover", {
      textDocument: { uri },
      position: { line: 0, character: 16 }
    })) as Hover
    expect((hover.contents as { value: string }).value).toMatch(
      /^\[\*\*Fix it\*\*\]\(command:spell\.fixIt\?%5B%7B%22changes[^)]*\):  Move the note below/
    )

    expect(await said).toMatch(/^Your project now matches Spell 0\.11\.  Spell rewrote 1 line that used an older style/)
    expect(asked).toEqual([expect.stringMatching(/^This project was written for an older version of Spell\./)])
    expect(readFileSync(main, "utf8")).toBe("set foo to 1\n\t-- the count\n")
    expect(readFileSync(projectFile, "utf8")).toContain('"spellVersion": "0.11.0"')
  }, 30_000)
})
