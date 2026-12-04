import { mkdtempSync, rmSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vite-plus/test"

import { SRV } from "spell/server"
import { fakeMainCheckout, fakeWorktree } from "spell/server/test/checkouts"
import { serveHandler } from "spell/server/test/serve"

describe("KeeperLink:  asking the server keeper (epic `epic-engine` P82)", () => {
  let folder: string
  let link: SRV.KeeperLink

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "keeper-link-"))
    link = new SRV.KeeperLink(join(folder, "server-keeper.json"))
  })

  afterEach(() => rmSync(folder, { recursive: true, force: true }))

  it("no keeper, or this process's own record:  nothing asked, so the caller does it itself", async () => {
    expect(await link.ask("start", { checkout: "/main" })).toBeUndefined()
    link.write({ pid: process.pid, base: "http://127.0.0.1:1", token: "t" })
    expect(statSync(link.file).mode & 0o777).toBe(0o600)
    expect(link.running()).toBeUndefined()
    expect(await link.ask("start", { checkout: "/main" })).toBeUndefined()
    link.removeIfOurs()
    expect(link.read()).toBeUndefined()
  })

  it("a running keeper:  POSTs the action with its token, and gives back its answer or its words", async () => {
    const asked: unknown[] = []
    const server = await serveHandler(async (request, reply) => {
      asked.push({ path: request.path, token: request.get("x-server-token") })
      if (request.path.endsWith("/stop")) return void reply.status(409).json({ error: "it won't stop" })
      reply.json({ base: "http://127.0.0.1:4747", launched: true })
    })
    try {
      // a record naming another live process:  the test runner's parent stands in for the keeper
      link.write({ pid: process.ppid, base: server.base, token: "secret" })
      expect(await link.ask("start", { checkout: "/main" })).toEqual({ base: "http://127.0.0.1:4747", launched: true })
      await expect(link.ask("stop", { checkout: "/main" })).rejects.toThrow("it won't stop")
      expect(asked[0]).toMatchObject({ path: "/api/servers/start", token: "secret" })
    } finally {
      await server.close()
    }
  })
})

describe("keeperHome():  the server keeper's folder (epic `editor` P48)", () => {
  it("SPELL_KEEPER_HOME, else ~/.spell;  the record in it, unless SPELL_KEEPER_FILE names another;  it says which keeper", () => {
    const before = { home: process.env.SPELL_KEEPER_HOME, file: process.env.SPELL_KEEPER_FILE }
    try {
      process.env.SPELL_KEEPER_HOME = "/scratch/keeper"
      delete process.env.SPELL_KEEPER_FILE
      expect(SRV.keeperHome()).toBe("/scratch/keeper")
      expect(new SRV.KeeperLink().file).toBe("/scratch/keeper/server-keeper.json")
    } finally {
      for (const [variable, value] of [
        ["SPELL_KEEPER_HOME", before.home],
        ["SPELL_KEEPER_FILE", before.file]
      ] as const)
        if (value === undefined) delete process.env[variable]
        else process.env[variable] = value
    }
    const folder = mkdtempSync(join(tmpdir(), "keeper-home-"))
    try {
      const link = new SRV.KeeperLink(join(folder, "server-keeper.json"))
      link.write({ pid: process.ppid, base: "http://127.0.0.1:1", token: "t", keeper: "spell" })
      expect(link.running()).toMatchObject({ keeper: "spell" })
    } finally {
      rmSync(folder, { recursive: true, force: true })
    }
  })
})

describe("KeeperLink.refusedStart():  main's servers refuse an agent's start (epic `epic-engine` P84)", () => {
  const folder = mkdtempSync(join(tmpdir(), "keeper-refuse-"))
  const main = fakeMainCheckout(join(folder, "kit"))
  const worktree = fakeWorktree(main, join(folder, "kit.worktrees", "seo"))
  const link = new SRV.KeeperLink(join(folder, "server-keeper.json"))
  /** an agent's command:  Claude Code's mark, no test run's */
  const AGENT = { CLAUDECODE: "1" }
  /** its parents:  the agent's own process above it */
  const UNDER_AGENT: SRV.Lineage = [
    { pid: 900, command: "/bin/zsh" },
    { pid: 800, command: "/Users/x/.vscode/extensions/anthropic.claude-code/resources/native-binary/claude" }
  ]
  afterAll(() => rmSync(folder, { recursive: true, force: true }))

  it("an agent starting main's page server or editor:  refused, naming the command to ask the keeper with", () => {
    expect(link.refusedStart("page server", main, { env: AGENT, ppid: 1, lineage: UNDER_AGENT })).toMatch(
      /^page server:  not started\..*Claude Code ran this\.\nAsk the keeper instead:  epic servers start page-server --repo kit\n/
    )
    expect(
      link.refusedStart("editor", main, {
        env: { CODEX_THREAD_ID: "t" },
        ppid: 1,
        lineage: [{ pid: 700, command: "/opt/homebrew/bin/codex" }]
      })
    ).toContain("epic servers start editor")
  })

  it("let through:  the person's own terminal, a worktree's, the keeper's mark or its child, a test run", () => {
    expect(link.refusedStart("editor", main, { env: {}, ppid: 1 })).toBeUndefined()
    expect(link.refusedStart("editor", worktree, { env: AGENT, ppid: 1 })).toBeUndefined()
    expect(
      link.refusedStart("editor", main, { env: { ...AGENT, [SRV.KEEPER_START_VARIABLE]: "1" }, ppid: 1 })
    ).toBeUndefined()
    expect(link.refusedStart("editor", main, { env: { ...AGENT, VITEST: "true" }, ppid: 1 })).toBeUndefined()
    link.write({ pid: 4242, base: "http://127.0.0.1:1", token: "t" })
    expect(link.refusedStart("page server", main, { env: AGENT, ppid: 4242 })).toBeUndefined()
    expect(link.refusedStart("page server", main, { env: AGENT, ppid: 4243, lineage: UNDER_AGENT })).toBeDefined()
  })

  it("a page server for a project's spaces (epic `data-explorer` I2):  a project worktree's is the agent's own", () => {
    const project = fakeMainCheckout(join(folder, "project"))
    const explore = fakeWorktree(project, join(folder, "project.worktrees", "explore"))
    // on main's kit, but a worktree's spaces:  let through
    expect(
      link.refusedStart("page server", main, {
        spaces: join(explore, "spaces"),
        env: AGENT,
        ppid: 1,
        lineage: UNDER_AGENT
      })
    ).toBeUndefined()
    // a project MAIN checkout's spaces:  its person's shared server, still refused, naming no keeper command
    const refused = link.refusedStart("page server", main, {
      spaces: join(project, "spaces"),
      env: AGENT,
      ppid: 1,
      lineage: UNDER_AGENT
    })
    expect(refused).toMatch(/^page server:  not started\..*project's, served by its shared server, and Claude Code ran/)
    expect(refused).not.toContain("epic servers start")
    expect(refused).toContain("--spaces <worktree>/spaces")
    // the kit's own spaces (none handed):  main's, as before
    expect(link.refusedStart("page server", main, { env: AGENT, ppid: 1, lineage: UNDER_AGENT })).toContain(
      "epic servers start page-server"
    )
  })

  it("a PERSON's terminal carrying the mark it inherited (a VS Code window an agent opened):  let through", () => {
    const terminal: SRV.Lineage = [
      { pid: 900, command: "/bin/zsh" },
      { pid: 850, command: "/Applications/Visual Studio Code.app/Contents/Frameworks/Code Helper.app/Code Helper" },
      { pid: 800, command: "/Applications/Visual Studio Code.app/Contents/MacOS/Code" }
    ]
    expect(link.refusedStart("page server", main, { env: AGENT, ppid: 900, lineage: terminal })).toBeUndefined()
    // Claude Code's own process, by the pid it hands its commands, though its program is named otherwise
    expect(
      link.refusedStart("page server", main, { env: { ...AGENT, CLAUDE_PID: "850" }, ppid: 900, lineage: terminal })
    ).toBeDefined()
    // the processes can't be listed:  the mark alone, as before
    expect(link.refusedStart("page server", main, { env: AGENT, ppid: 900, lineage: [] })).toBeDefined()
    // `spell server local --force`:  the keeper's mark, set by the person
    expect(
      link.refusedStart("page server", main, {
        env: { ...AGENT, [SRV.KEEPER_START_VARIABLE]: "1" },
        ppid: 1,
        lineage: UNDER_AGENT
      })
    ).toBeUndefined()
  })

  it("agentOf():  the agent's mark, or SPELL_EPIC_AGENT;  none for a person's own terminal", () => {
    expect(SRV.KeeperLink.agentOf({ CLAUDECODE: "1" })).toBe("Claude Code")
    expect(SRV.KeeperLink.agentOf({ SPELL_EPIC_AGENT: "gemini" })).toBe("gemini")
    expect(SRV.KeeperLink.agentOf({})).toBeUndefined()
  })
})
