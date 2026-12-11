/**
 * Tests of the side bar link route (`scripts/showRoutes.ts`) on a real page server, in a scratch checkout,
 * with an EMPTY window registry (`SPELL_WINDOWS_DIR`, `SPELL_EPIC_WINDOWS_DIR`):
 * nothing here ever reaches a real VS Code window or Chrome.
 */
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeAll, expect, test } from "vite-plus/test"

import { SRV } from "spell/server"
import { PageServer } from "spell/server/page"
import { ask } from "spell/server/test/serve"

import showRoutes, { originOf, pageFile, pickWindow, type WindowEntry } from "spell/epic/tools/showRoutes"

let root: string
let server: PageServer
let port: number

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), "show-routes-"))
  mkdirSync(join(root, ".git"))
  mkdirSync(join(root, "guides"), { recursive: true })
  writeFileSync(join(root, "guides/page.html"), "<!doctype html><title>x</title>")
  writeFileSync(join(root, "guides/data.json"), "{}")
  // a component set, served at its address (epic `epic-engine` I136)
  mkdirSync(join(root, "ui/docs"), { recursive: true })
  writeFileSync(join(root, "ui/docs/ui-button.html"), "<!doctype html><title>Button</title>")
  const componentSets = { ui: { name: "UI", dir: "ui/docs", assets: "ui/site/_assets" } }
  writeFileSync(join(root, "package.json"), JSON.stringify({ pageServer: { componentSets } }))
  process.env.SPELL_WINDOWS_DIR = join(root, "no-windows")
  process.env.SPELL_EPIC_WINDOWS_DIR = join(root, "no-windows")
  server = new PageServer({ root })
  await showRoutes.setup(server.routeContext())
  await server.start({ port: 0, routes: false, pidFile: false })
  port = server.info.port
})

afterAll(async () => {
  await server.stop()
  delete process.env.SPELL_WINDOWS_DIR
  delete process.env.SPELL_EPIC_WINDOWS_DIR
  rmSync(root, { recursive: true, force: true })
})

/** GET the route for `path`, as a click (`Sec-Fetch-Site:  none`) unless `site` says otherwise */
function show(path: string, site = "none") {
  return ask(port, "GET", `/api/docs/show?path=${encodeURIComponent(path)}`, { headers: { "sec-fetch-site": site } })
}

test("answers 400 with no path:  how `epic pages link` tells the route is there", async () => {
  expect((await ask(port, "GET", "/api/docs/show")).status).toBe(400)
})

test("only pages that exist, served here", async () => {
  expect((await show("/guides/missing.html")).status).toBe(404)
  expect((await show("/guides/data.json")).status).toBe(400)
  expect((await show("/packages/docs/../../etc/passwd.html")).status).toBe(403)
})

test("refuses a request another site started", async () => {
  expect((await show("/guides/page.html", "cross-site")).status).toBe(403)
  expect((await show("/guides/page.html", "same-site")).status).toBe(403)
})

test("no VS Code window:  404, saying so", async () => {
  const answer = await show("/guides/page.html")
  expect(answer.status).toBe(404)
  expect(answer.text).toMatch(/no VS Code window/)
})

test("picks the window by pid, else the one holding the file deepest, else any", () => {
  const entries = new Map<number, WindowEntry>([
    [1, { pid: 1, port: 1, token: "a", folders: ["/repo", "/repo/packages/ui"] }],
    [2, { pid: 2, port: 2, token: "b", folders: ["/repo", "/repo/.claude/worktrees/w"] }]
  ])
  expect(pickWindow(1, "/repo/.claude/worktrees/w/packages/docs/x.html", entries)?.pid).toBe(1)
  expect(pickWindow(99, "/repo/.claude/worktrees/w/packages/docs/x.html", entries)?.pid).toBe(2)
  expect(pickWindow(99, "/elsewhere/x.html", entries)?.pid).toBe(1)
  expect(pickWindow(99, "/x.html", new Map())).toBeUndefined()
})

// epic `epic-engine` I202:  a link whose window was reloaded showed an epic's page in another epic's side bar
test("pickWindow():  an epic folder's page, in every window as deep, goes to its epic's own window", () => {
  const epics = "/www/spell/spell.epics"
  const entries = new Map<number, WindowEntry>([
    [1, { pid: 1, port: 1, token: "", folders: ["/www/spell.worktrees/data", epics] }],
    [2, { pid: 2, port: 2, token: "", folders: ["/www/spell.worktrees/epic-engine", epics] }]
  ])
  expect(pickWindow(99, `${epics}/epics/epic-engine/details/x.html`, entries)?.pid).toBe(2)
  expect(pickWindow(99, `${epics}/epics/data/data.plan.html`, entries)?.pid).toBe(1)
  expect(pickWindow(99, `${epics}/guides/x.html`, entries)?.pid).toBe(1)
})

// epic `epic-engine` T167:  a worktree's page reached by name opens in the browser by that name, not its own port
test("originOf():  the name main's page server passed it on from, else its own host", () => {
  const requestWith = (headers: Record<string, string>) => new SRV.Request({ headers } as never)
  expect(originOf(requestWith({ host: "127.0.0.1:4901" }))).toBe("http://127.0.0.1:4901")
  const named = { host: "127.0.0.1:4901", "x-forwarded-host": "seo.localhost:4747" }
  expect(originOf(requestWith(named))).toBe("http://seo.localhost:4747")
  expect(originOf(requestWith({ ...named, "x-forwarded-proto": "https" }))).toBe("https://seo.localhost:4747")
  // a forwarded host that isn't a worktree's name is ignored
  expect(originOf(requestWith({ ...named, "x-forwarded-host": "example.com" }))).toBe("http://127.0.0.1:4901")
})

// epic `epic-engine` I136:  the side bar shows a set's page by the address `epic pages link` prints
test("a component set's address is its page's file", () => {
  expect(pageFile(server.web.files, "/components/ui/ui-button.html")).toBe(join(root, "ui/docs/ui-button.html"))
})

test("plain tsx can load it:  a name it imports from the extension's folder took the side bar links down (I234)", () => {
  const load = `import("spell/epic/tools/showRoutes.ts").catch((error) => { console.error(error); process.exit(1) })`
  execFileSync("node", ["--import", "spell/toolchain/tsx", "-e", load], {
    cwd: resolve(import.meta.dirname, "../.."),
    stdio: "pipe"
  })
}, 30_000)
