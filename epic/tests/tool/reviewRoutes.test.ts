/**
 * Tests of the review route module on a real page server, over HTTP, in a scratch checkout:
 * - its own epic page
 * - a worktree's, as the main checkout's server serves it
 * - pages that aren't epic pages
 * - From the docs tools' `reviewRoutes.test.ts` (epic `epic-components`, P7):  every case.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test"

import { PageServer } from "spell/server/page"
import { ask } from "spell/server/test/serve"

import { ReviewInbox } from "spell/epic/tool/ReviewInbox"
import reviewRoutes from "spell/epic/tool/reviewRoutes"

let root: string
let server: PageServer
let port: number
/**
 * A stand-in for `~/.claude` (live sessions) and `~/.spell` (window bridges, airplane mode):
 * a Send or Do Now with nobody listening WAKES the epic (P16), and must never reach Owen's real windows
 */
let home: string

/** pages in the scratch checkout, relative to it */
const PAGES = {
  plan: "epics/big/big.plan.html",
  far: ".claude/worktrees/w/epics/far/far.plan.html",
  other: "epics/big/notes.html",
  details: "packages/docs/details/pick.html",
  epic: "epics/neat/neat.plan.html",
  saga: "sagas/epics/epics.saga.html",
  notSaga: "sagas/epics/other.saga.html"
}

/** the scratch epic page's items */
const PLAN = `<!doctype html><title>x</title><body class="plan-doc"><epic-page epic="big" title="Big">
<epic-section id="phases" kind="phases"><epic-phase id="p1" title="Go" status="active"></epic-phase></epic-section>
<epic-section id="judgements" kind="judgements"><epic-item id="j3" title="a" status="open"></epic-item></epic-section>
<epic-section id="decisions" kind="questions"><epic-item id="q8" title="b" status="open"></epic-item></epic-section>
<epic-section id="issues" kind="issues"><epic-item id="i2" title="c" status="open"></epic-item></epic-section>
<epic-section id="tests" kind="tests"><epic-item id="m1" title="d" status="open"></epic-item></epic-section>
</epic-page>`

/** an epic page in `<epic-*>` markup:  the summary, an Overview sub-section, a phase, an item */
const EPIC_PLAN = `<!doctype html><title>x</title><body class="plan-doc"><epic-page epic="neat" title="Neat">
<epic-overview id="overview"><epic-summary>Neat.</epic-summary><epic-section id="o1" kind="overview-part" title="Structure"></epic-section></epic-overview>
<epic-section id="phases" kind="phases"><epic-phase id="p1" title="Go" status="active"></epic-phase></epic-section>
<epic-section id="decisions" kind="questions"><epic-item id="q7" title="which?" status="open"></epic-item></epic-section>
<epic-section id="judgements" kind="judgements"><epic-item id="j4" title="a call" status="open"></epic-item></epic-section>
</epic-page>`

/**
 * a saga page (epic `epic-workflow` P15):  an epic page of kind "saga",
 * with its summary, an Overview part, a todo
 */
const SAGA = `<!doctype html><title>x</title><body class="plan-doc"><epic-page kind="saga" saga="epics" title="Epic Tooling">
<epic-overview id="overview"><epic-summary>Epics.</epic-summary><epic-section id="o1" kind="overview-part" title="Done so far"></epic-section></epic-overview>
<epic-section id="todos" kind="todos"><epic-item id="t1" title="a todo" status="open"></epic-item></epic-section>
</epic-page>`

beforeAll(async () => {
  home = mkdtempSync(join(tmpdir(), "review-start-"))
  mkdirSync(join(home, "sessions"))
  mkdirSync(join(home, "windows"))
  process.env.CLAUDE_CONFIG_DIR = home
  process.env.SPELL_WINDOWS_DIR = join(home, "windows")
  // spell-epic's own registry too, empty:  else a real window of Owen's (its extension's bridge) is found and typed into
  process.env.SPELL_EPIC_WINDOWS_DIR = join(home, "epic-windows")
  process.env.SPELL_AIRPLANE_FILE = join(home, "airplane.json")
  // the sessions' inbox pollers' files, empty:  never the real ones (epic `epic-engine` I144)
  process.env.SPELL_EPIC_LISTENERS_DIR = join(home, "listeners")
  root = mkdtempSync(join(tmpdir(), "review-routes-"))
  mkdirSync(join(root, ".git"))
  for (const page of Object.values(PAGES)) {
    mkdirSync(dirname(join(root, page)), { recursive: true })
    writeFileSync(join(root, page), page === PAGES.epic ? EPIC_PLAN : page.startsWith("sagas/") ? SAGA : PLAN)
  }
  // worktrees at `/worktrees/<w>/`, as epics' running-epics route module has the main server serve them
  server = new PageServer({ root }).serveWorktrees(join(root, ".claude", "worktrees"))
  await reviewRoutes.setup(server.routeContext())
  await server.start({ port: 0, routes: false, pidFile: false })
  port = server.info.port
})

afterAll(async () => {
  await server.stop()
  rmSync(root, { recursive: true, force: true })
  delete process.env.CLAUDE_CONFIG_DIR
  delete process.env.SPELL_WINDOWS_DIR
  delete process.env.SPELL_EPIC_WINDOWS_DIR
  delete process.env.SPELL_AIRPLANE_FILE
  delete process.env.SPELL_EPIC_LISTENERS_DIR
  rmSync(home, { recursive: true, force: true })
})

beforeEach(() => {
  for (const page of [PAGES.plan, PAGES.far, PAGES.saga]) rmSync(inboxFile(page), { force: true })
})

/** headers of a write from a page this server served */
function headers(extra: Record<string, string> = {}) {
  return {
    "content-type": "application/json",
    "x-server-token": server.web.guard.token,
    origin: `http://127.0.0.1:${port}`,
    ...extra
  }
}

/** POST `body` to route `route`;  the status and the inbox (or error) it answered */
async function post(route: string, body: unknown, extra?: Record<string, string>) {
  const answer = await ask(port, "POST", `/api/epics/review/${route}`, {
    body: JSON.stringify(body),
    headers: headers(extra)
  })
  return { status: answer.status, body: JSON.parse(answer.text) }
}

/** the inbox file of page `relative` */
function inboxFile(relative: string): string {
  return join(root, relative.replace(/\.(plan|saga)\.html$/, ".inbox.json5"))
}

/** what's in the inbox file of page `relative` */
function written(relative: string) {
  return JSON.parse(readFileSync(inboxFile(relative), "utf8"))
}

const PLAN_URL = `/${PAGES.plan}`

// epic `epic-workflow` P15:  a saga page is reviewed as an epic page is, in its own inbox
test("a saga page:  marked and sent in its own inbox beside it;  a page under sagas/ that isn't one is a 403", async () => {
  const page = `/${PAGES.saga}`
  const marked = await post("mark", { page, id: "o1", mark: { action: "revisit", when: "soon", note: "more?" } })
  expect(marked.status).toBe(200)
  expect(written(PAGES.saga).marks.o1).toMatchObject({ action: "revisit", note: "more?" })
  expect((await post("mark", { page, id: "t9", mark: { action: "approve" } })).status).toBe(400)
  await post("draft", { page, id: "t1", action: "revisit", note: "x" })
  expect((await post("send", { page })).status).toBe(200)
  expect(written(PAGES.saga).sent).toEqual(expect.any(String))
  expect((await post("mark", { page: `/${PAGES.notSaga}`, id: "t1", mark: null })).status).toBe(403)
})

test("GET:  an empty inbox before any mark, and no file", async () => {
  const got = await ask(port, "GET", `/api/epics/review/inbox?page=${encodeURIComponent(PLAN_URL)}`)
  expect(got.status).toBe(200)
  // the file's JSON, plus the comments Send would hand over (none)
  expect(JSON.parse(got.text)).toEqual({
    ...new ReviewInbox().toRecord(),
    lastListener: null,
    unsentComments: [],
    waitingComments: [],
    repliedComments: []
  })
  expect(existsSync(inboxFile(PAGES.plan))).toBe(false)
})

test("the old path, `/api/review/...`, answers not found:  no alias (epic `people-and-orgs` P16)", async () => {
  expect((await ask(port, "GET", `/api/review/inbox?page=${encodeURIComponent(PLAN_URL)}`)).status).toBe(404)
})

test("mark:  set (stamped here), replaced, removed;  every answer is the whole inbox", async () => {
  const first = await post("mark", { page: PLAN_URL, id: "J3", mark: { action: "approve", at: "forged" } })
  expect(first.status).toBe(200)
  expect(first.body.marks.j3.action).toBe("approve")
  expect(first.body.marks.j3.at).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}[+-]\d\d:\d\d$/)
  // the comments are every person's comments files', not the inbox file's (epic `epic-friend` P9)
  expect({
    ...written(PAGES.plan),
    comments: {},
    lastListener: null,
    unsentComments: [],
    waitingComments: [],
    repliedComments: []
  }).toEqual(first.body)
  const picked = await post("mark", { page: PLAN_URL, id: "q8", mark: { action: "pick", pick: "B" } })
  expect(picked.body.marks.q8).toMatchObject({ action: "pick", pick: "B" })
  const gone = await post("mark", { page: PLAN_URL, id: "j3", mark: null })
  expect(Object.keys(gone.body.marks)).toEqual(["q8"])
  await post("mark", { page: PLAN_URL, id: "q8", mark: null })
  expect(existsSync(inboxFile(PAGES.plan))).toBe(false)
})

// epic `windows-and-review` P1:  a note box's text saved as typed, on the server every address reads
test("draft:  kept as typed until the mark that uses it;  blank drops it;  only note actions", async () => {
  const typed = await post("draft", { page: PLAN_URL, id: "Q8", action: "revisit", note: "why not B?\n" })
  expect(typed.status).toBe(200)
  expect(typed.body.drafts.q8).toMatchObject({ action: "revisit", note: "why not B?\n" })
  expect(typed.body.marks).toEqual({})
  expect(written(PAGES.plan).drafts.q8.note).toBe("why not B?\n")
  const marked = await post("mark", { page: PLAN_URL, id: "q8", mark: { action: "revisit", note: "why not B?" } })
  expect(marked.body.drafts).toEqual({})
  await post("draft", { page: PLAN_URL, id: "j3", action: "revisit", note: "x" })
  expect((await post("draft", { page: PLAN_URL, id: "j3", action: "revisit", note: "  " })).body.drafts).toEqual({})
  expect((await post("draft", { page: PLAN_URL, id: "j3", action: "approve", note: "x" })).status).toBe(400)
  expect((await post("draft", { page: PLAN_URL, id: "z9", action: "revisit", note: "x" })).status).toBe(400)
})

// epic `windows-and-review` P2
test("cancel:  a queued request and its mark go, recorded as canceled;  nothing asked is still a 200", async () => {
  await post("now", { page: PLAN_URL, id: "i2", action: "details" })
  const off = await post("cancel", { page: PLAN_URL, id: "I2" })
  expect(off.status).toBe(200)
  expect(off.body.now).toEqual([])
  expect(off.body.marks).toEqual({})
  expect(off.body.canceled.i2).toMatchObject({ action: "details", told: true })
  expect((await post("cancel", { page: PLAN_URL, id: "j3" })).status).toBe(200)
  expect((await post("cancel", { page: PLAN_URL, id: "z9" })).status).toBe(400)
})

test("now:  queued and marked;  revisit carries its note", async () => {
  const details = await post("now", { page: PLAN_URL, id: "i2", action: "details" })
  expect(details.status).toBe(200)
  expect(details.body.now).toMatchObject([{ id: "i2", action: "details" }])
  expect(details.body.marks.i2.action).toBe("details")
  const revisit = await post("now", { page: PLAN_URL, id: "q8", action: "revisit", note: " why? " })
  expect(revisit.body.marks.q8).toMatchObject({ action: "revisit", when: "now", note: "why?" })
  expect(revisit.body.now.map((each: { id: string }) => each.id)).toEqual(["i2", "q8"])
  expect((await post("now", { page: PLAN_URL, id: "j3", action: "approve" })).status).toBe(400)
})

test("a pick and a revisit together:  the mark carries both;  revisit now keeps the pick;  a bad letter is a 400", async () => {
  await post("mark", { page: PLAN_URL, id: "q8", mark: { action: "pick", pick: "B" } })
  const both = await post("mark", {
    page: PLAN_URL,
    id: "q8",
    mark: { action: "revisit", when: "soon", note: "only epic pages?", pick: "B" }
  })
  expect(both.status).toBe(200)
  expect(both.body.marks.q8).toMatchObject({ action: "revisit", when: "soon", note: "only epic pages?", pick: "B" })
  const now = await post("now", { page: PLAN_URL, id: "q8", action: "revisit", note: "now?" })
  expect(now.body.marks.q8).toMatchObject({ action: "revisit", when: "now", note: "now?", pick: "B" })
  expect(now.body.now).toMatchObject([{ id: "q8", action: "revisit", note: "now?", pick: "B" }])
  const bad = { action: "revisit", note: "x", pick: "b" }
  expect((await post("mark", { page: PLAN_URL, id: "q8", mark: bad })).status).toBe(400)
  expect(written(PAGES.plan).marks.q8.note).toBe("now?")
})

test("a stale listening answers null;  a live one as written;  the file keeps it", async () => {
  const old = new Date(Date.now() - 5 * 60_000).toISOString()
  const listening = { session: "gone", since: old, seen: old }
  writeFileSync(inboxFile(PAGES.plan), JSON.stringify({ ...new ReviewInbox().toRecord(), listening }))
  const stale = await ask(port, "GET", `/api/epics/review/inbox?page=${encodeURIComponent(PLAN_URL)}`)
  expect(JSON.parse(stale.text).listening).toBeNull()
  expect((await post("send", { page: PLAN_URL })).body.listening).toBeNull()
  expect(written(PAGES.plan).listening).toEqual(listening)
  const fresh = { ...listening, seen: new Date().toISOString() }
  writeFileSync(inboxFile(PAGES.plan), JSON.stringify({ ...new ReviewInbox().toRecord(), listening: fresh }))
  const live = await ask(port, "GET", `/api/epics/review/inbox?page=${encodeURIComponent(PLAN_URL)}`)
  expect(JSON.parse(live.text).listening).toEqual(fresh)
})

test("send:  dates the marks so far", async () => {
  await post("mark", { page: PLAN_URL, id: "j3", mark: { action: "approve" } })
  const sent = await post("send", { page: PLAN_URL })
  expect(sent.status).toBe(200)
  expect(sent.body.sent).toMatch(/^\d{4}-\d\d-\d\dT/)
  expect(written(PAGES.plan).sent).toBe(sent.body.sent)
})

test("send now (Review Now):  a waiting revisit asked now, the approval sent", async () => {
  await post("mark", { page: PLAN_URL, id: "j3", mark: { action: "approve" } })
  await post("mark", { page: PLAN_URL, id: "q8", mark: { action: "revisit", when: "soon", note: "why?" } })
  const sent = await post("send", { page: PLAN_URL, now: true })
  expect(sent.status).toBe(200)
  expect(sent.body.now.map((each: { id: string }) => each.id)).toEqual(["q8"])
  expect(written(PAGES.plan).marks.q8).toMatchObject({ action: "revisit", when: "now", note: "why?" })
  expect(written(PAGES.plan).sent).toBe(sent.body.sent)
})

test("a worktree's epic page, through /worktrees/", async () => {
  const far = await post("mark", {
    page: `/worktrees/w/epics/far/far.plan.html`,
    id: "j3",
    mark: { action: "todo" }
  })
  expect(far.status).toBe(200)
  expect(written(PAGES.far).marks.j3.action).toBe("todo")
})

test("only epic pages:  403;  missing:  404;  not a path:  400", async () => {
  const mark = { action: "approve" }
  expect((await post("mark", { page: `/${PAGES.other}`, id: "j3", mark })).status).toBe(403)
  expect((await post("mark", { page: `/${PAGES.details}`, id: "j3", mark })).status).toBe(403)
  expect((await post("mark", { page: "/epics/gone/gone.plan.html", id: "j3", mark })).status).toBe(404)
  expect((await post("send", { page: "/epics/big/../big/notes.html" })).status).toBe(403)
  expect((await post("send", { page: "nope" })).status).toBe(400)
  const get = await ask(port, "GET", `/api/epics/review/inbox?page=${encodeURIComponent(`/${PAGES.other}`)}`)
  expect(get.status).toBe(403)
})

test("unknown items and bad marks:  400, nothing written", async () => {
  expect((await post("mark", { page: PLAN_URL, id: "t99", mark: { action: "approve" } })).status).toBe(400)
  // a section is no item (a phase is, since epic `airplane` P2)
  expect((await post("mark", { page: PLAN_URL, id: "phases", mark: { action: "approve" } })).status).toBe(400)
  expect((await post("mark", { page: PLAN_URL, id: "j3", mark: { action: "nope" } })).status).toBe(400)
  expect((await post("mark", { page: PLAN_URL, id: "q8", mark: { action: "pick", pick: "b" } })).status).toBe(400)
  expect((await post("mark", { page: PLAN_URL, id: "j3" })).status).toBe(400)
  expect(existsSync(inboxFile(PAGES.plan))).toBe(false)
})

// epic `epic-components` P8:  the new markup's items, and the Overview's sub-sections (Q14);
// epic `airplane` P2:  its phases and its summary too
test("a doc in <epic-*> markup:  its items, Overview sub-sections, phases and summary take marks", async () => {
  const page = `/${PAGES.epic}`
  expect((await post("mark", { page, id: "Q7", mark: { action: "approve" } })).status).toBe(200)
  expect((await post("mark", { page, id: "o1", mark: { action: "todo", note: "more" } })).status).toBe(200)
  expect((await post("mark", { page, id: "P1", mark: { action: "revisit", note: "too big?" } })).status).toBe(200)
  expect((await post("now", { page, id: "summary", action: "details" })).status).toBe(200)
  expect((await post("mark", { page, id: "p9", mark: { action: "todo" } })).status).toBe(400)
  expect(Object.keys(written(PAGES.epic).marks)).toEqual(["q7", "o1", "p1", "summary"])
  rmSync(inboxFile(PAGES.epic), { force: true })
})

// epic `airplane` P2:  a new todo or question from the page, under a key of its own
test("new:  each under the next free key;  edited, removed;  `near` must be in the doc;  never through /mark", async () => {
  const page = `/${PAGES.epic}`
  const first = await post("new", { page, entry: { kind: "todo", title: "pack", near: "P1" } })
  expect(first.status).toBe(200)
  expect(first.body.marks.new1).toMatchObject({ action: "new", kind: "todo", title: "pack", near: "p1" })
  const second = await post("new", {
    page,
    entry: { kind: "question", title: "window or aisle?", note: "long flight" }
  })
  expect(Object.keys(second.body.marks)).toEqual(["new1", "new2"])
  const edited = await post("new", { page, id: "new2", entry: { kind: "question", title: "aisle?" } })
  expect(edited.body.marks.new2).toMatchObject({ action: "new", kind: "question", title: "aisle?" })
  expect(edited.body.marks.new2.note).toBeUndefined()
  expect((await post("new", { page, entry: { kind: "todo", title: "x", near: "q99" } })).status).toBe(400)
  expect((await post("new", { page, entry: { kind: "todo", title: "" } })).status).toBe(400)
  expect((await post("new", { page })).status).toBe(400)
  expect((await post("new", { page, entry: null })).status).toBe(400)
  expect((await post("mark", { page, id: "new1", mark: null })).status).toBe(400)
  expect((await post("mark", { page, id: "q7", mark: { action: "new", kind: "todo", title: "x" } })).status).toBe(400)
  await post("new", { page, id: "new1", entry: null })
  const last = await post("new", { page, id: "new2", entry: null })
  expect(last.body.marks).toEqual({})
  expect(existsSync(inboxFile(PAGES.epic))).toBe(false)
})

test("writes need the token, our origin and our host", async () => {
  const body = { page: PLAN_URL }
  const bare = await ask(port, "POST", "/api/epics/review/send", {
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" }
  })
  expect(bare.status).toBe(403)
  expect((await post("send", body, { origin: "http://evil.example" })).status).toBe(403)
  expect((await post("send", body, { host: "evil.example" })).status).toBe(403)
  expect(existsSync(inboxFile(PAGES.plan))).toBe(false)
})

test("urgency:  an id chip's calm set and dropped;  only a call or an issue of that doc", async () => {
  const page = `/${PAGES.epic}`
  const calm = await post("urgency", { page, id: "J4", calm: true })
  expect(calm.status).toBe(200)
  expect(calm.body.urgency.j4.calm).toBe(true)
  expect(calm.body.marks).toEqual({})
  expect((await post("urgency", { page, id: "q7", calm: true })).status).toBe(400)
  expect((await post("urgency", { page, id: "j9", calm: true })).status).toBe(400)
  expect((await post("urgency", { page, id: "j4", calm: "yes" })).status).toBe(400)
  const dropped = await post("urgency", { page, id: "j4", calm: null })
  expect(dropped.body.urgency).toEqual({})
  expect(existsSync(inboxFile(PAGES.epic))).toBe(false)
})

// epic `airplane` P12:  "start a review" types `/epic review <epic>`
// into the ONE session titled for the epic;
// epic `epic-workflow` P16:  Send and Do Now, nobody listening, wake the epic
describe("start, and waking the epic", () => {
  let bridge: Server
  let bridgePort: number
  /** what the fake window bridge was asked:  `[op, body]` */
  const asked: [string, unknown][] = []

  /** live session records, `[title, pid]` each:  the pids must be alive (this process, its parent) */
  function sessions(...records: [string, number][]) {
    rmSync(join(home, "sessions"), { recursive: true, force: true })
    mkdirSync(join(home, "sessions"), { recursive: true })
    records.forEach(([name, pid], index) => {
      const sessionId = `0000000${index}-0000-0000-0000-000000000000`
      const record = { pid, sessionId, name, status: "idle", cwd: root }
      writeFileSync(join(home, "sessions", `${index}.json`), JSON.stringify(record))
    })
  }

  /** this process's window:  the fake bridge, or none */
  function window(on: boolean) {
    const file = join(home, "windows", `${process.pid}.json`)
    if (on) writeFileSync(file, JSON.stringify({ pid: process.pid, port: bridgePort, token: "t" }))
    else rmSync(file, { force: true })
  }

  beforeAll(async () => {
    bridge = createServer((request, response) => {
      let text = ""
      request.on("data", (chunk) => (text += chunk))
      request.on("end", () => {
        asked.push([request.url!.slice(1), JSON.parse(text)])
        response.setHeader("content-type", "application/json")
        response.end(JSON.stringify({ ok: true }))
      })
    })
    await new Promise<void>((done) => bridge.listen(0, "127.0.0.1", done))
    bridgePort = (bridge.address() as AddressInfo).port
  })

  afterAll(() => {
    bridge.close()
    sessions()
    window(false)
  })

  beforeEach(() => {
    asked.splice(0)
    window(true)
  })

  test("one session titled for the epic:  the command typed into its tab, through its window", async () => {
    sessions(["🚧 big", process.pid], ["🚧 other", process.ppid])
    const got = await post("start", { page: PLAN_URL })
    expect(got.status).toBe(200)
    expect(got.body).toMatchObject({ state: "sent", command: "/epic review big", sessions: ["🚧 big"] })
    expect(asked).toEqual([
      [
        "open-session",
        { sessionId: "00000000-0000-0000-0000-000000000000", prompt: "/epic review big", title: "🚧 big" }
      ]
    ])
  })

  // epic `epic-engine` I144, request r39
  test("one session titled for the epic, its inbox poller running:  asked through the inbox, nothing typed", async () => {
    sessions(["🚧 big", process.pid])
    mkdirSync(join(home, "listeners"), { recursive: true })
    writeFileSync(join(home, "listeners", `${process.pid}.pid`), `${process.ppid}\n`)
    try {
      const got = await post("start", { page: PLAN_URL })
      expect(got.body).toMatchObject({ state: "asked", command: "/epic review big", sessions: ["🚧 big"] })
      expect(asked).toEqual([])
      expect(written(PAGES.plan).reviewAsked).toBeTruthy()
    } finally {
      rmSync(join(home, "listeners"), { recursive: true, force: true })
    }
  })

  // epic `epic-engine` T168
  test("the gear's Tidy (ask: tidy):  /epic tidy typed into the one session's tab", async () => {
    sessions(["🚧 big", process.pid])
    const got = await post("start", { page: PLAN_URL, ask: "tidy" })
    expect(got.body).toMatchObject({ state: "sent", command: "/epic tidy big" })
    expect(asked[0]?.[1]).toMatchObject({ prompt: "/epic tidy big" })
  })

  // epic `epic-engine` T174
  test("the gear's other asks:  each one's command typed;  an unknown ask is a review", async () => {
    sessions(["🚧 big", process.pid])
    const typed = []
    for (const ask of ["status", "hush", "fresh", "nonsense"]) {
      asked.length = 0
      typed.push((await post("start", { page: PLAN_URL, ask })).body.command)
    }
    expect(typed).toEqual(["/wtf", "/epic hush big", "/epic fresh", "/epic review big"])
  })

  test("Merge and push:  refused unless the page's epic is the tooling home;  GET home says which", async () => {
    sessions(["🚧 big", process.pid])
    const home = (page: string) => ask(port, "GET", `/api/epics/review/home?page=${encodeURIComponent(page)}`)
    expect(JSON.parse((await home(PLAN_URL)).text)).toEqual({ home: false })
    expect((await post("start", { page: PLAN_URL, ask: "push" })).status).toBe(403)
    writeFileSync(join(root, "epics", "home.json5"), '{ "epic": "big" }\n')
    try {
      expect(JSON.parse((await home(PLAN_URL)).text)).toEqual({ home: true })
      expect(JSON.parse((await home(`/${PAGES.saga}`)).text)).toEqual({ home: false })
      const got = await post("start", { page: PLAN_URL, ask: "push" })
      expect(got.body).toMatchObject({ state: "sent" })
      expect(got.body.command).toMatch(/^Merge and push/)
    } finally {
      rmSync(join(root, "epics", "home.json5"), { force: true })
    }
  })

  test("none:  nothing sent, and says so", async () => {
    sessions(["🚧 other", process.pid], ["bigger things", process.ppid])
    const got = await post("start", { page: PLAN_URL })
    expect(got.body).toMatchObject({ state: "none", sessions: [] })
    expect(asked).toEqual([])
  })

  test("several:  nothing sent, and names them", async () => {
    sessions(["🚧 big", process.pid], ["big review", process.ppid])
    const got = await post("start", { page: PLAN_URL })
    expect(got.body).toMatchObject({ state: "several", sessions: ["🚧 big", "big review"] })
    expect(asked).toEqual([])
  })

  test("one, but no window bridge for it:  nothing sent, the command to type there", async () => {
    sessions(["🚧 big", process.pid])
    window(false)
    const got = await post("start", { page: PLAN_URL })
    expect(got.body).toMatchObject({ state: "no-window", command: "/epic review big" })
    expect(asked).toEqual([])
  })

  test("not an epic page:  403;  a bad token:  403", async () => {
    expect((await post("start", { page: `/${PAGES.other}` })).status).toBe(403)
    expect((await post("start", { page: PLAN_URL }, { "x-server-token": "nope" })).status).toBe(403)
  })

  ////////////////
  // ## Waking the epic (epic `epic-workflow` P16)
  ////////////////

  /** this process's window, a MAIN checkout's:  `folders` its folders (the scratch root first) */
  function mainWindow(folders: string[] = [root]) {
    const file = join(home, "windows", `${process.pid}.json`)
    writeFileSync(file, JSON.stringify({ pid: process.pid, port: bridgePort, token: "t", folders }))
  }

  /** the inbox file of the scratch epic page, changed by `change` (as a session's `epic inbox` would) */
  function inboxOf(change: (inbox: ReviewInbox) => unknown) {
    ReviewInbox.update(inboxFile(PAGES.plan), change)
  }

  test("Do Now, nobody listening:  the command typed into the ONE session titled for the epic;  a second Do Now inside 10 minutes types nothing, and says when", async () => {
    sessions(["🚧 big", process.pid], ["🚧 other", process.ppid])
    const first = await post("now", { page: PLAN_URL, id: "q8", action: "details" })
    expect(first.status).toBe(200)
    expect(first.body.wake).toMatchObject({
      state: "typed",
      command: "/epic review big",
      message: "Typed /epic review big into 🚧 big:  press Enter there."
    })
    expect(asked).toEqual([
      [
        "open-session",
        { sessionId: "00000000-0000-0000-0000-000000000000", prompt: "/epic review big", title: "🚧 big" }
      ]
    ])
    // the page's pill says it, from the inbox, until a session listens
    expect(first.body.woken).toMatchObject({ state: "typed", did: "typed /epic review big into 🚧 big" })
    expect(first.body.now.map((each: { id: string }) => each.id)).toEqual(["q8"])
    const second = await post("now", { page: PLAN_URL, id: "j3", action: "details" })
    expect(second.body.wake.state).toBe("already")
    expect(second.body.wake.message).toMatch(
      /^Already typed \/epic review big into 🚧 big at \d\d:\d\d:  press Enter there\.$/
    )
    expect(asked).toHaveLength(1)
  })

  test("a session listening:  no wake (`wake: null`);  once it listens, the record goes, and the next Send with nobody listening wakes again", async () => {
    sessions(["🚧 big", process.pid])
    await post("now", { page: PLAN_URL, id: "q8", action: "details" })
    expect(asked).toHaveLength(1)
    inboxOf((inbox) => inbox.setListening("s1"))
    expect(written(PAGES.plan).woken).toBeNull()
    await post("mark", { page: PLAN_URL, id: "j3", mark: { action: "todo" } })
    const heard = await post("send", { page: PLAN_URL })
    expect(heard.body.wake).toBeNull()
    expect(asked).toHaveLength(1)
    inboxOf((inbox) => inbox.setListening(null))
    await post("mark", { page: PLAN_URL, id: "i2", mark: { action: "todo" } })
    const again = await post("send", { page: PLAN_URL })
    expect(again.body.wake.state).toBe("typed")
    expect(asked).toHaveLength(2)
  })

  test("several sessions titled for the epic:  nothing typed, and names them", async () => {
    sessions(["🚧 big", process.pid], ["big review", process.ppid])
    const got = await post("now", { page: PLAN_URL, id: "q8", action: "details" })
    expect(got.body.wake).toMatchObject({ state: "several", sessions: ["🚧 big", "big review"] })
    expect(got.body.woken).toBeNull()
    expect(asked).toEqual([])
  })

  test("no session, no worktree:  a NEW session in a main window, the command typed in;  never a worktree", async () => {
    sessions()
    mainWindow()
    const got = await post("now", { page: PLAN_URL, id: "q8", action: "details" })
    expect(got.body.wake).toMatchObject({
      state: "opened",
      message: "Opened a new session in a main window, /epic review big typed in:  press Enter there."
    })
    expect(asked).toEqual([["open-session", { prompt: "/epic review big" }]])
    expect(existsSync(join(root, ".claude", "worktrees", "big"))).toBe(false)
  })

  test("no session, the epic's worktree window open:  a new session in THAT window (not a main one)", async () => {
    sessions()
    const worktree = join(root, ".claude", "worktrees", "big")
    mkdirSync(worktree, { recursive: true })
    try {
      mainWindow([root, worktree])
      const got = await post("now", { page: PLAN_URL, id: "q8", action: "details" })
      expect(got.body.wake).toMatchObject({
        state: "opened",
        message: "Opened a new session in big's window:  it takes your Send by itself, nothing to press."
      })
      // nothing typed:  its start's poller wakes it, and it's titled 🚧 big as it starts (I286)
      expect(asked).toEqual([["open-session", {}]])
    } finally {
      rmSync(worktree, { recursive: true, force: true })
    }
  })

  test("no VS Code window at all:  nothing opened, the command to type;  no record, and a Send with nothing new wakes nobody", async () => {
    sessions()
    window(false)
    await post("mark", { page: PLAN_URL, id: "j3", mark: { action: "todo" } })
    const got = await post("send", { page: PLAN_URL })
    expect(got.body.wake).toMatchObject({
      state: "no-vscode",
      message: "No VS Code window is open:  type /epic review big in a new session."
    })
    expect(got.body.woken).toBeNull()
    const again = await post("send", { page: PLAN_URL })
    expect(again.body.wake.state).toBe("nothing-new")
    // Review Now with only an approval sent:  nothing new either
    expect((await post("send", { page: PLAN_URL, now: true })).body.wake.state).toBe("nothing-new")
  })

  test("airplane mode:  nothing woken;  the marks wait for /airplane land", async () => {
    sessions(["🚧 big", process.pid])
    writeFileSync(process.env.SPELL_AIRPLANE_FILE!, JSON.stringify({ on: true, since: new Date().toISOString() }))
    try {
      const got = await post("now", { page: PLAN_URL, id: "q8", action: "details" })
      expect(got.body.wake).toMatchObject({ state: "airplane" })
      expect(asked).toEqual([])
    } finally {
      rmSync(process.env.SPELL_AIRPLANE_FILE!, { force: true })
    }
  })

  test("a bad Do Now (no such action) is a 400, and wakes nobody", async () => {
    sessions(["🚧 big", process.pid])
    expect((await post("now", { page: PLAN_URL, id: "q8", action: "dance" })).status).toBe(400)
    expect(asked).toEqual([])
  })
})

////////////////
// ## A test run (epic `epic-engine` P4)
////////////////

describe("a test run:  answers and screenshots", () => {
  /** a PNG's bytes:  its signature, then `size - 8` zeros (the route checks the signature and the size, no more) */
  function png(size = 64) {
    const bytes = Buffer.alloc(size)
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes)
    return bytes
  }

  /** `bytes` as the data URL a paste gives */
  const dataUrl = (bytes: Buffer) => `data:image/png;base64,${bytes.toString("base64")}`

  /** the screenshots' folder, beside the page (`root` is made in `beforeAll()`) */
  const shots = () => join(root, "epics", "big", "tests")

  beforeEach(() => rmSync(shots(), { recursive: true, force: true }))

  test("shot:  written beside the page in tests/, never over one;  the mark then carries it", async () => {
    const first = await post("shot", { page: PLAN_URL, id: "M1", png: dataUrl(png()) })
    expect(first.status).toBe(200)
    expect(first.body.shot).toMatch(/^tests\/m1-\d{8}-\d{4}\.png$/)
    expect(readFileSync(join(root, "epics", "big", first.body.shot))).toEqual(png())
    const second = await post("shot", { page: PLAN_URL, id: "m1", png: dataUrl(png(80)) })
    expect(second.body.shot).not.toBe(first.body.shot)
    expect(readFileSync(join(root, "epics", "big", first.body.shot))).toEqual(png())
    const mark = { action: "test", result: "failed", note: "grey", shot: first.body.shot }
    const marked = await post("mark", { page: PLAN_URL, id: "m1", mark })
    expect(marked.status).toBe(200)
    expect(written(PAGES.plan).marks.m1).toMatchObject(mark)
  })

  test("shot:  only a PNG, only a test's or an option set holder's, at most 8 MB;  the guard as every write", async () => {
    expect((await post("shot", { page: PLAN_URL, id: "m1", png: "data:image/jpeg;base64,AAAA" })).status).toBe(400)
    expect((await post("shot", { page: PLAN_URL, id: "m1", png: dataUrl(Buffer.from("not a png")) })).status).toBe(400)
    expect((await post("shot", { page: PLAN_URL, id: "summary", png: dataUrl(png()) })).status).toBe(400)
    expect((await post("shot", { page: PLAN_URL, id: "m9", png: dataUrl(png()) })).status).toBe(400)
    expect((await post("shot", { page: `/${PAGES.other}`, id: "m1", png: dataUrl(png()) })).status).toBe(403)
    const big = await post("shot", { page: PLAN_URL, id: "m1", png: dataUrl(png(8 * 1024 * 1024 + 1)) })
    expect([big.status, big.body.error]).toEqual([413, "a screenshot is 8 MB at most"])
    expect(
      (await post("shot", { page: PLAN_URL, id: "m1", png: dataUrl(png()) }, { "x-server-token": "nope" })).status
    ).toBe(403)
    expect(existsSync(shots())).toBe(false)
  })

  // epic `epic-engine` P50:  a picture for an option Owen adds, named by the set's holder
  test("shot:  an option set's holder (an item) takes one too", async () => {
    const saved = await post("shot", { page: PLAN_URL, id: "j3", png: dataUrl(png()) })
    expect([saved.status, saved.body.shot]).toEqual([200, expect.stringMatching(/^tests\/j3-\d{8}-\d{4}\.png$/)])
  })

  test("mark:  a test's answer only on a test, with a result", async () => {
    expect((await post("mark", { page: PLAN_URL, id: "j3", mark: { action: "test", result: "passed" } })).status).toBe(
      400
    )
    expect((await post("mark", { page: PLAN_URL, id: "m1", mark: { action: "test", result: "ok" } })).status).toBe(400)
    expect((await post("mark", { page: PLAN_URL, id: "m1", mark: { action: "test", result: "notnow" } })).status).toBe(
      200
    )
  })
})

// epic `epic-engine` I268:  a Read in "0. While you were out" takes effect at once, with no Send
describe("a Read in While you were out", () => {
  /** a page with the section drawn:  What was done, one phase, with a new update block */
  const AWAY = "epics/away/away.plan.html"
  const now = new Date()
  const at = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")} 08:00`
  const PAGE = `<!doctype html><title>x</title><body class="plan-doc"><epic-page epic="away" title="Away" away-read="2026-01-01T00:00">
<epic-section id="away" kind="away" title="While you were out" lines="done p-go"><epic-away-line line="done" state="recent" heading><b>What was done</b></epic-away-line><epic-away-line line="p-go" state="recent"><a href="#p-go">P1 · Go</a> done</epic-away-line></epic-section>
<epic-section id="phases" kind="phases"><epic-phase id="p-go" title="Go" status="done"><epic-update at="${at}" summary="Built twice"><p>Built a second way.</p></epic-update></epic-phase></epic-section>
</epic-page>`

  test("a part's heading:  applied to the page now, its lines' update blocks seen, the inbox left empty", async () => {
    mkdirSync(dirname(join(root, AWAY)), { recursive: true })
    writeFileSync(join(root, AWAY), PAGE)
    const { status, body } = await post("mark", { page: `/${AWAY}`, id: "away:done", mark: { action: "seen" } })
    expect(status).toBe(200)
    expect(body.marks).toEqual({})
    const page = readFileSync(join(root, AWAY), "utf8")
    expect(page).toMatch(/away-seen="done=/)
    expect(page).toMatch(/<epic-update[^>]* seen=/)
  })
})

// epic `epic-engine` I304:  an item's ✓ or x with nothing for Claude is applied by the page server, with no Send
describe("an instant mark", () => {
  /** a page of its own, written fresh for each test:  an open issue, a todo, a test */
  const INSTANT = "epics/inst/inst.plan.html"
  const PAGE = `<!doctype html><title>x</title><body class="plan-doc"><epic-page epic="inst" title="Inst">
<epic-overview id="overview"><epic-summary>Inst.</epic-summary></epic-overview>
<epic-section id="issues" kind="issues"><epic-item id="i1" title="an issue" status="open"></epic-item></epic-section>
<epic-section id="todos" kind="todos"><epic-item id="t1" title="a todo" status="open"></epic-item></epic-section>
<epic-section id="tests" kind="tests"><epic-item id="m1" title="a test" status="open"></epic-item></epic-section>
</epic-page>`
  /** a little past the grace, and the run's write:  what a test that expects NOTHING applied waits */
  const PAST_GRACE = 2600

  /**
   * Wait for the background run to apply the page's due instant marks:  `check` passes, polled.
   * - The run starts a little past the grace (`instantLater()`), then loads `InstantMarks` (and `PlanDoc`) and writes
   *   the page:  under a full run's load that took past `PAST_GRACE`, and a different test failed each run.
   * - Up to 10s, inside the node project's 15s test timeout.
   */
  const whenApplied = (check: () => void) => vi.waitFor(check, { timeout: 10_000, interval: 50 })

  /** the page's undo records (`InstantUndo`):  the run writes them last, after the page and the inbox */
  const UNDO = "epics/inst/inst.instant-undo.json5"

  beforeEach(() => {
    mkdirSync(dirname(join(root, INSTANT)), { recursive: true })
    writeFileSync(join(root, INSTANT), PAGE)
    rmSync(inboxFile(INSTANT), { force: true })
  })

  /** the scratch page's item `id`'s start tag */
  const tagOf = (id: string) =>
    readFileSync(join(root, INSTANT), "utf8").match(new RegExp(`<epic-item[^>]* id="${id}"[^>]*>`))![0]

  test("a ✓ on an issue:  not unsent (Send leaves it), then applied once its grace passes, the inbox emptied", async () => {
    const marked = await post("mark", { page: `/${INSTANT}`, id: "i1", mark: { action: "approve" } })
    expect(marked.status).toBe(200)
    expect(marked.body.marks.i1).toMatchObject({ action: "approve" })
    expect(ReviewInbox.read(inboxFile(INSTANT)).unsentMarks).toEqual([])
    expect(tagOf("i1")).not.toMatch(/review-as=/)
    await whenApplied(() => expect(ReviewInbox.read(inboxFile(INSTANT)).markList).toEqual([]))
    expect(tagOf("i1")).toMatch(/review-as="approve"/)
  })

  test("a second click inside the grace takes it back:  nothing applied", async () => {
    await post("mark", { page: `/${INSTANT}`, id: "t1", mark: { action: "drop" } })
    await post("mark", { page: `/${INSTANT}`, id: "t1", mark: null })
    await new Promise((done) => setTimeout(done, PAST_GRACE))
    expect(tagOf("t1")).toMatch(/status="open"/)
  })

  test("an x with a note, and a test's ✓, wait for Send", async () => {
    await post("mark", { page: `/${INSTANT}`, id: "i1", mark: { action: "skip", note: "but check X" } })
    await post("mark", { page: `/${INSTANT}`, id: "m1", mark: { action: "approve" } })
    await new Promise((done) => setTimeout(done, PAST_GRACE))
    expect(Object.keys(written(INSTANT).marks).sort()).toEqual(["i1", "m1"])
    expect(
      ReviewInbox.read(inboxFile(INSTANT))
        .unsentMarks.map((mark) => mark.id)
        .sort()
    ).toEqual(["i1", "m1"])
  })

  // epic `epic-engine` T80:  "Cmd-z to undo the mark on the hidden thing?"
  test("applied, it's undone by POST undo:  the item as it was before, once;  nothing to undo is a 404", async () => {
    rmSync(join(root, UNDO), { force: true })
    await post("mark", { page: `/${INSTANT}`, id: "t1", mark: { action: "drop" } })
    await whenApplied(() => expect(existsSync(join(root, UNDO))).toBe(true))
    expect(tagOf("t1")).toMatch(/status="canceled"/)
    const undone = await post("undo", { page: `/${INSTANT}`, id: "t1" })
    expect(undone.status).toBe(200)
    expect(undone.body.did).toMatch(/taken back/)
    // as before:  open, never reviewed (the tool's own `state` drawn on every edit aside)
    expect(tagOf("t1")).toMatch(/status="open"/)
    expect(tagOf("t1")).not.toMatch(/review-as=|reviewed=/)
    expect(readFileSync(join(root, INSTANT), "utf8")).toMatch(/T1 undone:/)
    expect((await post("undo", { page: `/${INSTANT}`, id: "t1" })).status).toBe(404)
  })

  test("changed since it was applied (reopened), the undo is refused:  409", async () => {
    rmSync(join(root, UNDO), { force: true })
    await post("mark", { page: `/${INSTANT}`, id: "i1", mark: { action: "skip" } })
    await whenApplied(() => expect(existsSync(join(root, UNDO))).toBe(true))
    const file = join(root, INSTANT)
    writeFileSync(file, readFileSync(file, "utf8").replace(/(<epic-item[^>]* id="i1")/, '$1 urgent=""'))
    const refused = await post("undo", { page: `/${INSTANT}`, id: "i1" })
    expect(refused.status).toBe(409)
  })
})
