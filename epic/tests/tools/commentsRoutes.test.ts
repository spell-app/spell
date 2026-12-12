/**
 * Tests of the comments route module on a real page server, over HTTP, in a scratch checkout:
 * - comments added, edited and deleted on a guide, the home page and a worktree's page
 * - the pages that take none
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, beforeAll, expect, test, vi } from "vite-plus/test"

import { PageServer } from "spell/server/page"
import { ask } from "spell/server/test/serve"
import { CommentList } from "spell/epic/tool/CommentList"
import { GuideInbox } from "spell/epic/tool/GuideInbox"
import { PlanDoc } from "spell/epic/tool/PlanDoc"
import { ReviewInbox } from "spell/epic/tool/ReviewInbox"
import { SharedComments } from "spell/epic/tool/SharedComments"

import { run } from "spell/epic/tools/comments"
import commentsRoutes from "spell/epic/tools/commentsRoutes"

/** A whole epic page in `<epic-*>` markup, the tool's own fixture:  one the tool can edit (its log). */
const EPIC_PAGE = fileURLToPath(new URL("../tool/fixtures/epic-plan.html", import.meta.url))

let root: string
let server: PageServer
let port: number

/** A page with one section. */
const PAGE = `<!doctype html>
<html lang="en">
  <body>
    <main class="spell-doc-main">
      <ui-sticky class="spell-h1"><header class="spell-page-head"><h1>Page</h1></header></ui-sticky>
      <ui-section id="model" label="1. The model" sticky collapsible dividing open="false">
        <p>Body.</p>
      </ui-section>
    </main>
  </body>
</html>
`

/** pages in the scratch checkout, relative to it -> their source */
const PAGES: Record<string, string> = {
  "guides/solid/solid-2.html": PAGE,
  "pages/index.html": PAGE,
  ".claude/worktrees/w/guides/far.html": PAGE,
  "epics/big/big.plan.html": PAGE,
  "epics/big/parts/p3.html": PAGE,
  "epics/big/notes.html": PAGE,
  "epics/old/old.html": PAGE,
  "pages/details/asks.html": PAGE.replace("<p>Body.</p>", "<epic-ask><epic-choices></epic-choices></epic-ask>"),
  "pages/details/plain.html": PAGE,
  // a page answered on the page OUTSIDE a `details/` folder:  still no comments (epic `epic-engine` T79)
  "guides/asks.html": PAGE.replace("<p>Body.</p>", "<epic-ask><epic-choices></epic-choices></epic-ask>"),
  // a details page of comment boxes and notes alone, sent by its `<epic-send>` (epic `epic-engine` r6)
  "epics/big/details/layout.html": PAGE.replace("</h1>", "</h1><epic-send></epic-send>").replace(
    "<p>Body.</p>",
    '<p>Body.</p><epic-text-box for="model"></epic-text-box>'
  ),
  "templates/durable.html": PAGE,
  "goals/spell/index.html": PAGE,
  // a saga page (epic `epic-workflow` P15):  its comments in its own review inbox
  "sagas/epics/epics.saga.html": PAGE,
  // a component set (Epic UI), served at /components/epics/ from its package's docs/
  "epic/src/docs/epic-item.html": PAGE,
  // Epic UI's page of `<epic-send>`, showing one live:  not a details page, so it takes comments
  "epic/src/docs/epic-send.html": PAGE.replace("<p>Body.</p>", "<p>Body.</p><epic-send></epic-send>"),
  "epic/src/docs/__parts/layout.html": PAGE,
  // spell-app's own sets, App UI and Brand (epic `epic-engine`:  their pages load the comments too)
  "packages/app/docs/Chooser.html": PAGE,
  "packages/app/docs/__parts/layout.html": PAGE,
  "packages/brand/docs/brand-color.html": PAGE,
  // epic py's guide:  a page epic py owns (`SeeAlso.ownerOf()`, epic `epic-workflow` P13)
  "guides/py.html": PAGE,
  "epics/py/py.plan.html": `<epic-page epic="py" updated="2026-10-13"><a slot="durable" href="../../guides/py.html">Py</a></epic-page>`,
  // an epic page whose prose names a details page's markup (epic `epic-workflow`'s own item titles)
  // an epic page with parts that take a mark (epic `epic-engine` I158):  a phase, items, an Overview part
  "epics/marks/marks.plan.html": `<epic-page epic="marks"><epic-overview id="overview"><epic-section kind="overview-part" id="o1"></epic-section></epic-overview><epic-phase id="p-build"><epic-field label="Plan"></epic-field></epic-phase><epic-item id="t1"></epic-item><epic-item id="q2"></epic-item><epic-item id="t3"></epic-item></epic-page>`,
  "epics/asks/asks.plan.html": PAGE.replace(
    "<p>Body.</p>",
    '<epic-item id="j1" title="holding an <epic-ask>"></epic-item>'
  )
}

/**
 * The scratch checkout's settings (its root `package.json`'s `"pageServer"`):  the component sets it serves, as
 * spell-app's name them, so the page server serves them at `/components/<set>/`.
 */
const SETTINGS = {
  pageServer: {
    componentSets: {
      ui: { name: "Spell UI", dir: "packages/ui/docs", assets: "packages/ui/site/_assets" },
      epics: { name: "Epic UI", dir: "epic/src/docs", assets: "packages/ui/site/_assets" },
      app: { name: "App UI", dir: "packages/app/docs", assets: "packages/ui/site/_assets" },
      brand: { name: "Brand", dir: "packages/brand/docs", assets: "packages/ui/site/_assets" }
    }
  }
}

/** A comment on the second table of section `model`. */
const ON_TABLE = { anchor: "model#table-2", kind: "table", label: "1. The model", excerpt: "Name Size" }

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), "comments-routes-"))
  mkdirSync(join(root, ".git"))
  // a Send may WAKE its epic (P16):
  // Claude's sessions, VS Code's windows and airplane mode are a scratch folder's,
  // so a test can never type into a real session or open a real window
  mkdirSync(join(root, ".home/sessions"), { recursive: true })
  mkdirSync(join(root, ".home/windows"))
  process.env.CLAUDE_CONFIG_DIR = join(root, ".home")
  process.env.SPELL_WINDOWS_DIR = join(root, ".home/windows")
  process.env.SPELL_EPIC_WINDOWS_DIR = join(root, ".home/windows")
  process.env.SPELL_AIRPLANE_FILE = join(root, ".home/airplane.json")
  for (const [page, html] of Object.entries(PAGES)) {
    mkdirSync(dirname(join(root, page)), { recursive: true })
    writeFileSync(join(root, page), html)
  }
  writeFileSync(join(root, "package.json"), JSON.stringify(SETTINGS))
  // worktrees at `/worktrees/<w>/`, as epics' running-epics route module has the main server serve them
  server = new PageServer({ root }).serveWorktrees(join(root, ".claude", "worktrees"))
  await commentsRoutes.setup(server.routeContext())
  await server.start({ port: 0, routes: false, pidFile: false })
  port = server.info.port
})

afterAll(async () => {
  delete process.env.CLAUDE_CONFIG_DIR
  delete process.env.SPELL_WINDOWS_DIR
  delete process.env.SPELL_EPIC_WINDOWS_DIR
  delete process.env.SPELL_AIRPLANE_FILE
  await server.stop()
  rmSync(root, { recursive: true, force: true })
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

/** POST `body` to the comments route;  `{ status, answer }` */
async function post(body: object, extra?: Record<string, string>) {
  const got = await ask(port, "POST", "/api/docs/comments", { body: JSON.stringify(body), headers: headers(extra) })
  return { status: got.status, answer: JSON.parse(got.text || "{}") }
}

/**
 * The inbox of page `relative` as written:  its inbox file (none:  `{}`), and its `comments` as every person's
 * comments file beside it holds them (`SharedComments`, epic `epic-friend` P9)
 */
function inboxOf(relative: string) {
  const file = join(root, relative.replace(/\.html$/, ".inbox.json5"))
  const local = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {}
  return { ...local, comments: SharedComments.read(file).merged() }
}

/** Remove page `relative`'s inbox file and every comments file beside it. */
function removeInbox(relative: string) {
  const file = join(root, relative.replace(/\.html$/, ".inbox.json5"))
  rmSync(file, { force: true })
  for (const each of SharedComments.pathsBeside(file)) rmSync(each)
}

test("adds a comment to its person's COMMENTS FILE beside the page, never the page, stamped with the server's person;  the answer lists them", async () => {
  const { status, answer } = await post({
    page: "/guides/solid/solid-2.html",
    action: "add",
    ...ON_TABLE,
    text: "Too wide on a phone?",
    // the page's word for who wrote it counts for nothing:  the server stamps its own person (epic `epic-friend` P2)
    by: "Mallory"
  })
  expect(status).toBe(200)
  expect(answer).toMatchObject({ ok: true, id: "c1", comments: [{ id: "c1", ...ON_TABLE, status: "new" }] })
  // the server's person's file (epic `epic-friend` P9):  shared through the epic repo;  the inbox file keeps none
  expect(JSON.parse(readFileSync(join(root, "guides/solid/solid-2.comments.owen.json5"), "utf8"))).toMatchObject({
    version: 1,
    comments: { c1: { ...ON_TABLE, text: "Too wide on a phone?", by: "Owen", status: "new" } },
    on: {}
  })
  expect(existsSync(join(root, "guides/solid/solid-2.inbox.json5"))).toBe(true)
  expect(JSON.parse(readFileSync(join(root, "guides/solid/solid-2.inbox.json5"), "utf8"))).not.toHaveProperty(
    "comments"
  )
  expect(readFileSync(join(root, "guides/solid/solid-2.html"), "utf8")).toBe(PAGE)
})

// epic `epic-workflow` P13:  a guide's Send, as an epic page's
test("a docs page's SEND:  its epic, who is listening, what waits;  Send marks them sent;  an epic page has none", async () => {
  const page = "/guides/py.html"
  const get = async (path: string) => JSON.parse((await ask(port, "GET", `/api/docs/comments?page=${path}`)).text)
  expect((await get(page)).send).toEqual({
    epic: "py",
    owned: true,
    byPage: false,
    wakes: true,
    listening: null,
    sent: null,
    unsent: [],
    waiting: []
  })
  // no epic owns it:  the standing `feedback` epic's (epic `epic-engine` M9), which isn't made here:  no wake
  expect((await get("/guides/solid/solid-2.html")).send).toMatchObject({ epic: "feedback", owned: false, wakes: false })
  expect((await get("/epics/big/big.plan.html")).send).toBeUndefined()
  const added = await post({ page, action: "add", anchor: "page", kind: "page", text: "Say more" })
  expect(added.answer.send).toMatchObject({ unsent: ["c1"], waiting: ["c1"] })
  ReviewInbox.update(join(root, "epics/py/py.inbox.json5"), (box) => box.setListening("session-1"))
  const sendTo = (body: object) =>
    ask(port, "POST", "/api/docs/comments/send", { body: JSON.stringify(body), headers: headers() })
  const sent = await sendTo({ page })
  expect(sent.status).toBe(200)
  expect(JSON.parse(sent.text).send).toMatchObject({
    listening: "session-1",
    sent: expect.any(String),
    unsent: [],
    waiting: ["c1"]
  })
  expect(inboxOf("guides/py.html").sent).toEqual(expect.any(String))
  expect((await sendTo({ page: "/epics/big/big.plan.html" })).status).toBe(400)
  expect(
    (
      await ask(port, "POST", "/api/docs/comments/send", {
        body: JSON.stringify({ page }),
        headers: headers({ "x-server-token": "x" })
      })
    ).status
  ).toBe(403)
})

// epic `epic-workflow` I12:  a guide's Send wakes its epic when nobody listens,
// as an epic page's does (P16)
test("Send with nobody listening wakes the page's epic, and says what that did;  a listener:  no wake", async () => {
  const page = "/guides/py.html"
  ReviewInbox.update(join(root, "epics/py/py.inbox.json5"), (box) => box.setListening(null))
  await post({ page, action: "add", anchor: "page", kind: "page", text: "Wake up" })
  const answer = JSON.parse(
    (await ask(port, "POST", "/api/docs/comments/send", { body: JSON.stringify({ page }), headers: headers() })).text
  )
  // no session, no window in the scratch folder:  nothing could be typed;
  // the page is told what to type
  expect(answer.wake).toMatchObject({ command: "/epic review py" })
  expect(answer.wake.message).toEqual(expect.any(String))
})

// epic `epic-engine` T101:  a guide's NOTE BOX (`<epic-text-box>` in a section) is a comment of kind `note` on that
// section (the docs runtime's `drawNoteBoxes()`), so the page's Send hands it to the guide's epic, as a bullhorn's
test("a guide's note box:  a `note` comment on its section, edited as typed;  Send hands it to the guide's epic", async () => {
  const page = "/guides/py.html"
  removeInbox("guides/py.html")
  ReviewInbox.update(join(root, "epics/py/py.inbox.json5"), (box) => box.setListening("session-1"))
  const place = { anchor: "model", kind: "note", label: "1. The model", excerpt: "Body." }
  const added = await post({ page, action: "add", ...place, text: "First words" })
  expect(added.answer.send).toMatchObject({ epic: "py", unsent: [added.answer.id], waiting: [added.answer.id] })
  await post({ page, action: "edit", id: added.answer.id, text: "Said again, longer" })
  await ask(port, "POST", "/api/docs/comments/send", { body: JSON.stringify({ page }), headers: headers() })
  // what `epic inbox wait py` takes from the guide (`InboxCommands`):  the note, with its section
  const taken = GuideInbox.update(join(root, "guides/py.inbox.json5"), (_comments, inbox) => inbox.takeSent())
  expect(taken?.comments).toEqual([
    expect.objectContaining({ id: added.answer.id, ...place, text: "Said again, longer", status: "new" })
  ])
})

// epic `epic-engine` M9 (J7):  a page no epic owns sends to the STANDING epic `feedback`, and wakes it as an owned
// page's Send wakes its epic;  before `feedback` is made, its comments wait for /airplane land's sweep (no wake)
test("a page no epic owns:  Send goes to feedback;  nobody listening wakes feedback once it's made", async () => {
  const page = "/components/epics/epic-item.html"
  const sendTo = async () =>
    JSON.parse(
      (await ask(port, "POST", "/api/docs/comments/send", { body: JSON.stringify({ page }), headers: headers() })).text
    )
  await post({ page, action: "add", anchor: "page", kind: "page", text: "Why two?" })
  const before = await sendTo()
  expect(before.send).toMatchObject({ epic: "feedback", owned: false, wakes: false, listening: null })
  expect(before.wake).toBeNull()
  mkdirSync(join(root, "epics/feedback"), { recursive: true })
  writeFileSync(
    join(root, "epics/feedback/feedback.plan.html"),
    `<epic-page epic="feedback" standing updated="2026-10-19"></epic-page>`
  )
  await post({ page, action: "add", anchor: "page", kind: "page", text: "And this?" })
  const after = await sendTo()
  expect(after.send).toMatchObject({ epic: "feedback", owned: false, wakes: true, listening: null })
  // no session, no window in the scratch folder:  nothing typed;  the page is told what to type
  expect(after.wake).toMatchObject({ command: "/epic review feedback" })
  // a session listening to feedback:  it takes them, no wake
  ReviewInbox.update(join(root, "epics/feedback/feedback.inbox.json5"), (box) => box.setListening("feedback-1"))
  await post({ page, action: "add", anchor: "page", kind: "page", text: "Third" })
  const heard = await sendTo()
  expect(heard.send).toMatchObject({ epic: "feedback", listening: "feedback-1" })
  expect(heard.wake).toBeNull()
  // the tests after it start from no inbox, and no feedback epic
  removeInbox("epic/src/docs/epic-item.html")
  rmSync(join(root, "epics/feedback"), { recursive: true })
})

test("edits and deletes a new comment;  the last one out takes the file", async () => {
  const page = "/pages/index.html"
  expect((await post({ page, action: "add", anchor: "page", kind: "page", text: "one" })).answer.id).toBe("c1")
  const edited = await post({ page, action: "edit", id: "c1", text: "one, better" })
  expect(edited.answer.comments[0]).toMatchObject({ text: "one, better", edited: expect.any(String) })
  expect((await post({ page, action: "delete", id: "c1" })).answer.comments).toEqual([])
  expect(existsSync(join(root, "pages/index.inbox.json5"))).toBe(false)
  expect((await post({ page, action: "delete", id: "c1" })).status).toBe(404)
})

test("a taken comment can't change:  409", async () => {
  const page = "/epics/big/notes.html"
  const { id } = (await post({ page, action: "add", ...ON_TABLE, text: "x" })).answer
  GuideInbox.update(join(root, "epics/big/notes.inbox.json5"), (comments) =>
    comments.take(id, { epic: "guide-changes", phase: 1 })
  )
  expect((await post({ page, action: "edit", id, text: "y" })).status).toBe(409)
  expect((await post({ page, action: "delete", id })).status).toBe(409)
})

test("any comment clears, taken or not;  an unknown one is a 404", async () => {
  const page = "/epics/big/notes.html"
  const { id } = (await post({ page, action: "add", ...ON_TABLE, text: "x" })).answer
  GuideInbox.update(join(root, "epics/big/notes.inbox.json5"), (comments) =>
    comments.take(id, { epic: "guide-changes", phase: 1 })
  )
  const cleared = await post({ page, action: "clear", id })
  expect(cleared.answer.comments.some((comment: { id: string }) => comment.id === id)).toBe(false)
  expect((await post({ page, action: "clear", id })).status).toBe(404)
})

test("Undo:  `restore` brings back a deleted comment, or a cleared one Claude had, as it was;  same id", async () => {
  const page = "/epics/big/notes.html"
  const quoted = { ...ON_TABLE, quote: "Name", offset: 0 }
  const { id, comments } = (await post({ page, action: "add", ...quoted, text: "back?" })).answer
  const waiting = comments.find((comment: { id: string }) => comment.id === id)
  await post({ page, action: "delete", id })
  const back = await post({ page, action: "restore", id, comment: waiting })
  expect([back.status, back.answer.id]).toEqual([200, id])
  expect(back.answer.comments.find((comment: { id: string }) => comment.id === id)).toEqual(waiting)
  GuideInbox.update(join(root, "epics/big/notes.inbox.json5"), (list) => {
    list.take(id, { epic: "guide-changes", phase: 2 })
    list.answer(id, "<p>Yes.</p>")
  })
  const read = await ask(port, "GET", `/api/docs/comments?page=${encodeURIComponent(page)}`)
  const had = JSON.parse(read.text).comments.find((comment: { id: string }) => comment.id === id)
  await post({ page, action: "clear", id })
  const again = await post({ page, action: "restore", id, comment: had })
  expect(again.answer.comments.find((comment: { id: string }) => comment.id === id)).toEqual(had)
  expect((await post({ page, action: "restore", id })).status).toBe(400)
  expect((await post({ page, action: "restore", id: "c99", comment: { ...had, text: " " } })).status).toBe(400)
  await post({ page, action: "clear", id })
})

test("a THREAD:  `reply` (saved as typed), `resolve` (that's good / skip it), `reopen`;  each with its `turn`", async () => {
  const page = "/epics/big/notes.html"
  const inbox = join(root, "epics/big/notes.inbox.json5")
  const { id, comments } = (await post({ page, action: "add", ...ON_TABLE, text: "Why?" })).answer
  expect(comments.find((each: { id: string }) => each.id === id).turn).toBe("agent")
  GuideInbox.update(inbox, (list) => list.answer(id, "<p>Because.</p>"))
  const read = JSON.parse((await ask(port, "GET", `/api/docs/comments?page=${encodeURIComponent(page)}`)).text)
  expect(read.comments.find((each: { id: string }) => each.id === id).turn).toBe("person")
  // typed in two goes:  one reply, the second save's words
  await post({ page, action: "reply", id, text: "Say" })
  const replied = await post({ page, action: "reply", id, text: "Say more" })
  expect(replied.answer.comments.find((each: { id: string }) => each.id === id)).toMatchObject({
    turn: "agent",
    replies: [
      { by: "Owen", agent: "claude" },
      { by: "Owen", text: "Say more" }
    ]
  })
  // new work for Claude, as a new comment is
  expect(GuideInbox.read(inbox).commentList.waiting.map((each) => each.id)).toContain(id)
  GuideInbox.update(inbox, (list) => list.answer(id, "<p>More.</p>"))
  const good = await post({ page, action: "resolve", id, how: "good" })
  expect(good.answer.comments.find((each: { id: string }) => each.id === id)).toMatchObject({
    turn: "done",
    done: { how: "good" }
  })
  const reopened = await post({ page, action: "reopen", id })
  expect(reopened.answer.comments.find((each: { id: string }) => each.id === id).turn).toBe("person")
  expect((await post({ page, action: "resolve", id, how: "skip" })).status).toBe(200)
  expect(GuideInbox.read(inbox).commentList.comment(id).done?.how).toBe("skip")
  expect((await post({ page, action: "resolve", id, how: "maybe" })).status).toBe(400)
  expect((await post({ page, action: "reply", id: "c99", text: "x" })).status).toBe(404)
  expect((await post({ page, action: "reply", id })).status).toBe(400)
  await post({ page, action: "clear", id })
})

test("WORKING:  `epic comments working` -- the GET carries it (the thread's thinking stub);  `answer` clears it", async () => {
  const page = "/epics/big/notes.html"
  const file = join(root, "epics/big/notes.html")
  const { id } = (await post({ page, action: "add", ...ON_TABLE, text: "Why?" })).answer
  const shown = async () =>
    JSON.parse((await ask(port, "GET", `/api/docs/comments?page=${encodeURIComponent(page)}`)).text).comments.find(
      (each: { id: string }) => each.id === id
    )
  const log = vi.spyOn(console, "log").mockImplementation(() => undefined)
  const error = vi.spyOn(console, "error").mockImplementation(() => undefined)
  try {
    expect(await run(["working", file, id, "on"], {})).toBe(0)
    expect(await shown()).toMatchObject({ turn: "agent", working: expect.any(String) })
    expect(await run(["working", file, id, "off"], {})).toBe(0)
    expect((await shown()).working).toBeUndefined()
    expect(await run(["working", file, id, "on"], {})).toBe(0)
    const answer = join(root, "answer.html")
    writeFileSync(answer, "<p>Because.</p>")
    expect(await run(["answer", file, id], { file: answer })).toBe(0)
    expect(await shown()).toMatchObject({ turn: "person" })
    expect((await shown()).working).toBeUndefined()
    // a comment that isn't there:  1;  on | off missing:  usage
    expect(await run(["working", file, "c99", "on"], {})).toBe(1)
    expect(await run(["working", file, id, "maybe"], {})).toBe(2)
  } finally {
    log.mockRestore()
    error.mockRestore()
  }
  await post({ page, action: "clear", id })
})

test("DELETE:  `epic comments delete <page>#<id>` takes a comment off a docs page, whatever its status (T170)", async () => {
  const page = "/epics/big/notes.html"
  const file = join(root, "epics/big/notes.html")
  const inbox = GuideInbox.fileFor(file)
  const { id } = (await post({ page, action: "add", ...ON_TABLE, text: "Still wanted?" })).answer
  const log = vi.spyOn(console, "log").mockImplementation(() => undefined)
  const error = vi.spyOn(console, "error").mockImplementation(() => undefined)
  try {
    expect(await run(["delete", `${file}#${CommentList.label(id)}`], {})).toBe(0)
    expect(GuideInbox.read(inbox).comments[id]).toBeUndefined()
    // gone already:  1;  no id:  usage
    expect(await run(["delete", file, id], {})).toBe(1)
    expect(await run(["delete", file], {})).toBe(2)
  } finally {
    log.mockRestore()
    error.mockRestore()
  }
})

test("WAIT:  `epic comments wait <page>` exits with a comment new since it started, not one already waiting", async () => {
  const page = "/epics/big/notes.html"
  const file = join(root, "epics/big/notes.html")
  const before = (await post({ page, action: "add", ...ON_TABLE, text: "Already here" })).answer.id
  const log = vi.spyOn(console, "log").mockImplementation(() => undefined)
  try {
    const waiting = run(["wait", file], { timeout: "10s" })
    await new Promise((done) => setTimeout(done, 100))
    const { id } = (await post({ page, action: "add", ...ON_TABLE, text: "Provide more details here." })).answer
    expect(await waiting).toBe(0)
    const printed = log.mock.calls.map(([line]) => String(line)).join("\n")
    expect(printed).toContain(`#${CommentList.label(id)}  table`)
    expect(printed).toContain("Provide more details here.")
    expect(printed).not.toContain("Already here")
    await post({ page, action: "clear", id })
  } finally {
    log.mockRestore()
  }
  await post({ page, action: "clear", id: before })
})

test("the page reads its comments back, every status", async () => {
  const got = await ask(port, "GET", "/api/docs/comments?page=%2Fguides%2Fsolid%2Fsolid-2.html")
  expect(got.status).toBe(200)
  expect(JSON.parse(got.text)).toMatchObject({
    page: "/guides/solid/solid-2.html",
    takesComments: true,
    comments: [{ id: "c1" }]
  })
})

test("a worktree's page through /worktrees/, an epic's own page, a details page without questions", async () => {
  for (const page of ["/worktrees/w/guides/far.html", "/epics/big/notes.html", "/pages/details/plain.html"])
    expect((await post({ page, action: "add", ...ON_TABLE, text: "x" })).status).toBe(200)
  expect(inboxOf(".claude/worktrees/w/guides/far.html").comments.c1.text).toBe("x")
})

test("a component set's page, at its address:  its inbox beside it in the set's folder;  never its __parts", async () => {
  const page = "/components/epics/epic-item.html"
  const { status, answer } = await post({ page, action: "add", ...ON_TABLE, text: "Show a reply too?" })
  expect(status).toBe(200)
  expect(answer.id).toBe("c1")
  expect(inboxOf("epic/src/docs/epic-item.html")).toMatchObject({
    comments: { c1: { text: "Show a reply too?", status: "new" } }
  })
  const read = JSON.parse((await ask(port, "GET", `/api/docs/comments?page=${page}`)).text)
  expect(read).toMatchObject({ takesComments: true, comments: [{ id: "c1" }] })
  const layout = JSON.parse(
    (await ask(port, "GET", "/api/docs/comments?page=/components/epics/__parts/layout.html")).text
  )
  expect(layout.takesComments).toBe(false)
  expect((await post({ page: "/components/epics/missing.html", action: "add", ...ON_TABLE, text: "x" })).status).toBe(
    404
  )
})

// epic `epic-engine`:  App UI's and Brand's pages load the comments as Epic UI's do;  no epic owns them, so their
// Send names the standing `feedback`
test("App UI's and Brand's pages, at their addresses:  their inboxes in the sets' folders, their Send feedback's", async () => {
  for (const [page, file] of [
    ["/components/app/Chooser.html", "packages/app/docs/Chooser.html"],
    ["/components/brand/brand-color.html", "packages/brand/docs/brand-color.html"]
  ]) {
    const { status, answer } = await post({ page, action: "add", anchor: "page", kind: "page", text: `On ${page}` })
    expect(status).toBe(200)
    expect(answer.send).toMatchObject({ epic: "feedback", owned: false, unsent: [answer.id] })
    expect(inboxOf(file)).toMatchObject({ comments: { [answer.id]: { text: `On ${page}`, status: "new" } } })
    const read = JSON.parse((await ask(port, "GET", `/api/docs/comments?page=${page}`)).text)
    expect(read).toMatchObject({ takesComments: true, comments: [{ id: answer.id }], send: { epic: "feedback" } })
    removeInbox(file)
  }
  const layout = JSON.parse(
    (await ask(port, "GET", "/api/docs/comments?page=/components/app/__parts/layout.html")).text
  )
  expect(layout.takesComments).toBe(false)
})

// epic `epic-engine` T79 (request r71, Owen:  "I want to put bullhorn comments in that doc"):  a details page takes
// them, its questions and `<epic-send>` too;  they go with its answer (`byPage`), never a 2nd Send in its header (r6)
test("a details page takes bullhorn comments, questions and <epic-send> and all;  its own Send carries them", async () => {
  const page = "/epics/big/details/layout.html"
  const { status } = await post({ page, action: "add", ...ON_TABLE, text: "what's a box here?" })
  expect(status).toBe(200)
  const read = JSON.parse((await ask(port, "GET", `/api/docs/comments?page=${page}`)).text)
  expect(read).toMatchObject({ takesComments: true, comments: [{ id: "c1" }], send: { byPage: true, unsent: ["c1"] } })
  expect((await post({ page: "/pages/details/asks.html", action: "add", ...ON_TABLE, text: "x" })).status).toBe(200)
  // a guide's Send stays its own:  not sent by a page
  const guide = JSON.parse((await ask(port, "GET", "/api/docs/comments?page=/guides/py.html")).text)
  expect(guide.send.byPage).toBe(false)
  // Epic UI's own page of the element, which shows one live, takes comments with its own Send
  const epicUi = JSON.parse((await ask(port, "GET", "/api/docs/comments?page=/components/epics/epic-send.html")).text)
  expect([epicUi.takesComments, epicUi.send.byPage]).toEqual([true, false])
})

test("an epic page's comments go in the epic's REVIEW INBOX, beside its marks;  a quote rides along", async () => {
  const page = "/epics/big/big.plan.html"
  const quoted = { ...ON_TABLE, anchor: "p3#field-2", kind: "field", quote: "the inbox file", offset: 14 }
  const { status, answer } = await post({ page, action: "add", ...quoted, text: "which one?" })
  expect([status, answer.id]).toEqual([200, "c1"])
  expect(inboxOf("epics/big/big.html")).toMatchObject({
    marks: {},
    comments: { c1: { anchor: "p3#field-2", quote: "the inbox file", offset: 14, text: "which one?" } }
  })
  const read = await ask(port, "GET", "/api/docs/comments?page=%2Fepics%2Fbig%2Fbig.plan.html")
  expect(JSON.parse(read.text)).toMatchObject({ takesComments: true, comments: [{ id: "c1", status: "new" }] })
})

// epic `epic-engine` I158 (Owen, 2026-10-29:  "When I add a comment to a phase, it should show as `revisit` automatically")
test("a NEW comment in a phase's, an item's or an Overview part's text presses its Revisit;  deleted, it lets go", async () => {
  const page = "/epics/marks/marks.plan.html"
  const marks = () => inboxOf("epics/marks/marks.html").marks
  const on = (anchor: string, text: string) => post({ page, action: "add", ...ON_TABLE, anchor, kind: "field", text })
  const c1 = (await on("p-build#field-1", "this step?")).answer.id
  expect(marks()["p-build"]).toMatchObject({
    action: "revisit",
    when: "soon",
    note: "see my comments in its text:  C1",
    comments: [c1]
  })
  // a second one in the same text joins it
  const c2 = (await on("p-build", "and this")).answer.id
  expect(marks()["p-build"]).toMatchObject({ note: "see my comments in its text:  C1, C2", comments: [c1, c2] })
  // the Overview part's too;  the page header and the Overview as a whole take no mark
  await on("o1#prose-1", "why?")
  await on("page", "the whole page")
  await on("overview#prose-1", "the Overview")
  expect(Object.keys(marks()).sort()).toEqual(["o1", "p-build"])
  // deleted:  out of the note;  the last one:  the mark goes
  await post({ page, action: "delete", id: c1 })
  expect(marks()["p-build"]).toMatchObject({ note: "see my comments in its text:  C2", comments: [c2] })
  await post({ page, action: "delete", id: c2 })
  expect(marks()["p-build"]).toBeUndefined()
})

// epic `epic-engine` I514 (r125:  three answered comments went from an epic's comments file, and nothing said how:
// a clear through this route left no trace, so the session took them for lost and wrote them back)
test("an epic page's LOG says a comment Claude had was cleared on the page, and that Undo put it back;  a new one deleted leaves no line", async () => {
  const relative = "epics/logged/logged.plan.html"
  const file = join(root, relative)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, readFileSync(EPIC_PAGE, "utf8"))
  const page = `/${relative}`
  const logged = () =>
    PlanDoc.parse(readFileSync(file, "utf8"))
      .reviewLines()
      .map((line) => line.text)
      .filter((text) => /^C\d+ /.test(text))
  const add = async (text: string) => (await post({ page, action: "add", ...ON_TABLE, text })).answer.id as string
  const kept = await add("Do this last, after the rest")
  const retyped = await add("a typo")
  // still new, never Claude's:  deleted, and put back, with no line
  const fresh = (await post({ page, action: "delete", id: retyped })).answer
  expect(fresh.comments.map((comment: { id: string }) => comment.id)).toEqual([kept])
  ReviewInbox.update(ReviewInbox.pathFor(file), (inbox) => inbox.commentList.answer(kept, "<p>Moved to the end.</p>"))
  const read = await ask(port, "GET", `/api/docs/comments?page=${encodeURIComponent(page)}`)
  const had = JSON.parse(read.text).comments.find((comment: { id: string }) => comment.id === kept)
  expect(had.status).toBe("answered")
  expect((await post({ page, action: "clear", id: kept })).answer.comments).toEqual([])
  await vi.waitFor(() =>
    expect(logged()).toEqual([
      expect.stringMatching(
        /^C1 removed, cleared on the page by .+: it was on MODEL#TABLE-2 \("Do this last, after the rest"\)$/
      )
    ])
  )
  // Undo, the toast's:  back, and the log says that too
  await post({ page, action: "restore", id: kept, comment: had })
  await vi.waitFor(() => expect(logged()[1]).toBe("C1 put back on the page (Undo)"))
  expect(logged()).toHaveLength(2)
})

test("a comment joins a revisit Owen wrote;  a pick stays a pick;  Approve stays Approve, carrying it (I163)", async () => {
  const page = "/epics/marks/marks.plan.html"
  const file = join(root, "epics/marks/marks.inbox.json5")
  ReviewInbox.update(file, (inbox) => {
    inbox.setMark("t1", { action: "revisit", note: "too big" })
    inbox.setMark("q2", { action: "pick", pick: "B", choices: 1 })
    inbox.setMark("t3", { action: "approve" })
  })
  const on = async (anchor: string) =>
    (await post({ page, action: "add", ...ON_TABLE, anchor, kind: "list", text: "hm" })).answer.id as string
  const [onT1, onQ2, onT3] = [await on("t1#list-1"), await on("q2"), await on("t3#list-1")]
  const { marks } = inboxOf("epics/marks/marks.html")
  const label = (id: string) => id.toUpperCase()
  expect(marks.t1).toMatchObject({
    action: "revisit",
    note: `too big\n\nsee my comments in its text:  ${label(onT1)}`,
    comments: [onT1]
  })
  expect(marks.q2).toMatchObject({ action: "revisit", pick: "B", choices: 1, comments: [onQ2] })
  expect(marks.t3).toMatchObject({ action: "approve", comments: [onT3] })
  // deleted:  Owen's words stay;  the pick goes back to the plain pick
  await post({ page, action: "delete", id: onT1 })
  await post({ page, action: "delete", id: onQ2 })
  await post({ page, action: "delete", id: onT3 })
  const after = inboxOf("epics/marks/marks.html").marks
  expect(after.t3).toEqual({ action: "approve", at: after.t3.at })
  expect(after.t1).toEqual({ action: "revisit", when: "soon", note: "too big", at: after.t1.at })
  expect(after.q2).toEqual({ action: "pick", pick: "B", choices: 1, at: after.q2.at })
})

// epic `epic-workflow` P25:  `epic-workflow`'s own page took no comments, its item titles naming `<epic-ask>`
test("an epic page takes comments whatever its prose names:  `<epic-ask>` in an item's title", async () => {
  const read = await ask(port, "GET", "/api/docs/comments?page=%2Fepics%2Fasks%2Fasks.plan.html")
  expect(JSON.parse(read.text)).toMatchObject({ takesComments: true })
})

// epic `epic-workflow` P15:  a saga page is an epic page of kind "saga"
test("a saga page's comments go in its own REVIEW INBOX beside it;  its Send is the page's own, not this route's", async () => {
  const page = "/sagas/epics/epics.saga.html"
  const { status, answer } = await post({ page, action: "add", ...ON_TABLE, anchor: "o1#field-1", text: "more?" })
  expect([status, answer.id]).toEqual([200, "c1"])
  expect(inboxOf("sagas/epics/epics.html")).toMatchObject({
    comments: { c1: { anchor: "o1#field-1", text: "more?" } }
  })
  const read = JSON.parse((await ask(port, "GET", `/api/docs/comments?page=${encodeURIComponent(page)}`)).text)
  expect(read).toMatchObject({ takesComments: true, comments: [{ id: "c1" }] })
  expect(read.send).toBeUndefined()
  const send = await ask(port, "POST", "/api/docs/comments/send", {
    body: JSON.stringify({ page }),
    headers: headers()
  })
  expect(send.status).toBe(400)
})

test("no comments on an epic page's parts, pages answered on the page outside details/, templates, goals, or pages not there", async () => {
  const add = (page: string) => post({ page, action: "add", ...ON_TABLE, text: "x" })
  for (const page of [
    "/epics/big/parts/p3.html",
    "/epics/old/old.html",
    "/guides/asks.html",
    "/templates/durable.html",
    "/goals/spell/index.html",
    "/guides/../templates/durable.html"
  ])
    expect([page, (await add(page)).status]).toEqual([page, 403])
  expect((await add("/guides/missing.html")).status).toBe(404)
  expect((await add("nope")).status).toBe(400)
  // reading is an answer, not a 403:  every docs page asks
  const read = await ask(port, "GET", "/api/docs/comments?page=%2Ftemplates%2Fdurable.html")
  expect([read.status, JSON.parse(read.text)]).toMatchObject([200, { takesComments: false, comments: [] }])
})

test("bad changes are refused", async () => {
  const page = "/guides/solid/solid-2.html"
  expect((await post({ page, action: "shout", ...ON_TABLE, text: "x" })).status).toBe(400)
  expect((await post({ page, action: "add", text: "x" })).status).toBe(400)
  expect((await post({ page, action: "add", ...ON_TABLE, text: "  " })).status).toBe(400)
  expect((await post({ page, action: "add", ...ON_TABLE, anchor: "two words", text: "x" })).status).toBe(400)
  expect((await post({ page, action: "add", ...ON_TABLE, kind: "Not a kind", text: "x" })).status).toBe(400)
  expect((await post({ page, action: "edit", text: "x" })).status).toBe(400)
})

test("NEVER an empty comment:  an add or edit with no text, white space or zero-width spaces is a 400", async () => {
  const page = "/pages/details/plain.html"
  for (const text of [undefined, "", "   ", "\n\t \n", "​"])
    expect([text, (await post({ page, action: "add", ...ON_TABLE, text })).status]).toEqual([text, 400])
  const { id } = (await post({ page, action: "add", ...ON_TABLE, text: "kept" })).answer
  for (const text of [undefined, "", "  \n  "])
    expect([text, (await post({ page, action: "edit", id, text })).status]).toEqual([text, 400])
  const read = JSON.parse((await ask(port, "GET", `/api/docs/comments?page=${encodeURIComponent(page)}`)).text)
  expect(read.comments.find((comment: { id: string }) => comment.id === id).text).toBe("kept")
  await post({ page, action: "delete", id })
})

test("writes need the token, our origin and our host", async () => {
  const body = { page: "/guides/solid/solid-2.html", action: "add", ...ON_TABLE, text: "x" }
  const bare = await ask(port, "POST", "/api/docs/comments", {
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" }
  })
  expect(bare.status).toBe(403)
  expect((await post(body, { origin: "http://evil.example" })).status).toBe(403)
  expect((await post(body, { host: "evil.example" })).status).toBe(403)
})

// epic `epic-engine` I267:  a picture pasted in a comment's field
test("a PICTURE pasted in a comment is saved beside its page, its URL path answered;  only a PNG, only a page taking comments", async () => {
  const png = `data:image/png;base64,${Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]).toString("base64")}`
  const picture = async (body: object) => {
    const got = await ask(port, "POST", "/api/docs/comments/picture", {
      body: JSON.stringify(body),
      headers: headers()
    })
    return { status: got.status, answer: JSON.parse(got.text || "{}") }
  }
  const saved = await picture({ page: "/guides/solid/solid-2.html", png })
  expect(saved.status).toBe(200)
  expect(saved.answer.picture).toMatch(/^\/guides\/solid\/pictures\/solid-2-\d{8}-\d{4}\.png$/)
  const file = join(root, saved.answer.picture.slice(1))
  expect(readFileSync(file).subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]))
  // a second one in the same minute:  never over the first
  expect((await picture({ page: "/guides/solid/solid-2.html", png })).answer.picture).toMatch(/-2\.png$/)
  expect((await picture({ page: "/guides/solid/solid-2.html", png: "data:image/jpeg;base64,AAAA" })).status).toBe(400)
  expect((await picture({ page: "/templates/x.html", png })).status).toBe(403)
  rmSync(dirname(file), { recursive: true, force: true })
})
