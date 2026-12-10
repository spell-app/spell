/**
 * `AuthenticatedPlaces`:  a page's reads of an authenticated place, passed on by the page server with the secret added,
 * and never sent back.
 * - A stand-in server that answers only with the secret, and says it back, so a test sees it scrubbed.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createServer, type IncomingMessage } from "node:http"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { afterEach, describe, expect, test } from "vite-plus/test"

import { AUTHENTICATED_PLACES_PREFIX, PAGE_SERVER_ANSWER_HEADER, STALE_TOKEN_ANSWER } from "spell/places/places.types"
import { SAVED_ANSWER_HEADER } from "spell/places/SavedAnswers"
import { SRV } from "spell/server"
import {
  AuthenticatedPlaces,
  readWaitFor,
  TOKENS_ROUTE,
  type AuthenticatedPlace,
  type AuthenticatedPlacesProps
} from "spell/server/places"
import { ModelServer } from "spell/server/test/modelServer"
import { ask, serveHandler } from "spell/server/test/serve"

/** The secret the stand-in server wants. */
const SECRET = "s3cret-jobs-token"

/** This run's write token. */
const TOKEN = "this-run"

/** What to close after each test. */
const closing: Array<() => Promise<void>> = []
afterEach(async () => {
  for (const close of closing.splice(0)) await close()
})

/**
 * A stand-in authenticated server:  `/jobs` with the secret as a bearer, in `X-Api-Key`, or as `?api_key=`;
 * a 401 without it.  Its answer says the secret back, and its own next page's address.
 * - `/token`:  a token service, turning `id:SECRET` into a token.
 */
async function standIn(): Promise<{ url: string; asked: Array<{ method: string; url: string; body: string }> }> {
  const asked: Array<{ method: string; url: string; body: string }> = []
  const server = createServer(async (request: IncomingMessage, reply) => {
    const body = await new Promise<string>((done) => {
      let text = ""
      request.on("data", (chunk: Buffer) => (text += chunk))
      request.on("end", () => done(text))
    })
    asked.push({ method: request.method!, url: request.url!, body })
    const address = new URL(request.url!, "http://stand.in")
    if (address.pathname === "/token") {
      const basic = Buffer.from(`id:${SECRET}`).toString("base64")
      const ok = request.headers.authorization === `Basic ${basic}`
      reply.writeHead(ok ? 200 : 401, { "content-type": "application/json" })
      return reply.end(JSON.stringify(ok ? { token: "minted-token", expires_in: 3600 } : { error: "no" }))
    }
    const sent =
      request.headers.authorization?.replace(/^Bearer /, "") ??
      (request.headers["x-api-key"] as string | undefined) ??
      address.searchParams.get("api_key") ??
      undefined
    if (sent !== SECRET && sent !== "minted-token") {
      reply.writeHead(401, { "content-type": "application/json" })
      return reply.end(JSON.stringify({ error: "who are you?" }))
    }
    reply.writeHead(200, { "content-type": "application/json", link: `<${base}/jobs?page=2>; rel="next"` })
    reply.end(JSON.stringify({ rows: [{ id: "j-1", title: "Plumber" }], youSent: sent, next: `${base}/jobs?page=2` }))
  })
  const port = await SRV.listenPreferred(server)
  const base = `http://127.0.0.1:${port}`
  closing.push(
    () =>
      new Promise<void>((done) => {
        server.closeAllConnections()
        server.close(() => done())
      })
  )
  return { url: base, asked }
}

/** The page server's side:  `places` read through it, with `from` its environment, and `more` of its props. */
async function pageServer(
  places: AuthenticatedPlace[],
  from: Record<string, string | undefined>,
  more: AuthenticatedPlacesProps = {}
) {
  const router = new SRV.Router()
  const guard = new SRV.Guard({ token: TOKEN })
  const kept = { kept: () => undefined, keep: () => undefined }
  const served = AuthenticatedPlaces.for({ router, guard }, { from, kept, ...more }).addSource({
    placeIn: (path) => {
      const place = places.find(
        ({ project, name }) => path === `${project}/${name}` || path.startsWith(`${project}/${name}/`)
      )
      if (!place) return undefined
      const prefix = `${place.project}/${place.name}`
      return { place, served: prefix, rest: path.slice(prefix.length) }
    },
    every: () => places
  })
  const server = await serveHandler(router.handle)
  guard.allowPort(server.port)
  closing.push(() => server.close())
  const read = (path: string, init: { method?: string; body?: string; token?: string } = {}) =>
    ask(server.port, init.method ?? "GET", `${AUTHENTICATED_PLACES_PREFIX}/${path}`, {
      headers: {
        host: `127.0.0.1:${server.port}`,
        "content-type": "application/json",
        "x-server-token": init.token ?? TOKEN
      },
      ...(init.body !== undefined && { body: init.body })
    })
  const tokens = async () => ask(server.port, "GET", TOKENS_ROUTE, { headers: { host: `127.0.0.1:${server.port}` } })
  return { served, read, tokens, port: server.port }
}

/** A place in `@acme/jobs` at `at`. */
function jobs(at: string, more: Partial<AuthenticatedPlace> = {}): AuthenticatedPlace {
  return { project: "@acme/jobs", name: "jobs", kind: "web server", at, keyNamed: "JOBS_TOKEN", ...more }
}

describe("a page's read, passed on", () => {
  test("goes to the place's own address with the secret, and comes back with the secret and the address taken out", async () => {
    const { url, asked } = await standIn()
    const { read } = await pageServer([jobs(url)], { JOBS_TOKEN: SECRET })
    const answer = await read("@acme/jobs/jobs/jobs?page=1")
    expect(answer.status).toBe(200)
    expect(asked[0]).toMatchObject({ method: "GET", url: "/jobs?page=1" })
    expect(answer.text).not.toContain(SECRET)
    expect(answer.text).not.toContain(url)
    expect(JSON.parse(answer.text)).toEqual({
      rows: [{ id: "j-1", title: "Plumber" }],
      youSent: "[the key JOBS_TOKEN]",
      next: `${AUTHENTICATED_PLACES_PREFIX}/@acme/jobs/jobs/jobs?page=2`
    })
    expect(answer.headers.link).toBe(`<${AUTHENTICATED_PLACES_PREFIX}/@acme/jobs/jobs/jobs?page=2>; rel="next"`)
    expect(answer.headers["cache-control"]).toBe("no-store")
  })

  // epic `data` P60, Q2 A:  100 pages checking one list are one request to its server each time
  test("the same read, asked by 5 pages at once and again just after, goes on once;  a write forgets it", async () => {
    const { url, asked } = await standIn()
    const { read } = await pageServer([jobs(url)], { JOBS_TOKEN: SECRET })
    const answers = await Promise.all([1, 2, 3, 4, 5].map(() => read("@acme/jobs/jobs/jobs?page=1")))
    expect(answers.map(({ status }) => status)).toEqual([200, 200, 200, 200, 200])
    expect(answers[4]!.text).not.toContain(SECRET)
    expect((await read("@acme/jobs/jobs/jobs?page=1")).status).toBe(200)
    expect(asked).toHaveLength(1)
    // another question is its own
    await read("@acme/jobs/jobs/jobs?page=2")
    expect(asked).toHaveLength(2)
    await read("@acme/jobs/jobs/jobs", { method: "POST", body: "{}" })
    await read("@acme/jobs/jobs/jobs?page=1")
    expect(asked.map(({ method, url }) => `${method} ${url}`).slice(2)).toEqual(["POST /jobs", "GET /jobs?page=1"])
  })

  // epic `data` P66:  a model's answer, word by word
  test("a write's answer that comes as it's made goes back as it comes, its secret taken out line by line", async () => {
    const model = await new ModelServer().start()
    closing.push(() => model.close())
    const { port } = await pageServer([jobs(model.url)], { JOBS_TOKEN: SECRET })
    const answer = await fetch(`http://127.0.0.1:${port}${AUTHENTICATED_PLACES_PREFIX}/@acme/jobs/jobs/anthropic`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "text/event-stream", "x-server-token": TOKEN },
      body: JSON.stringify({ messages: [] })
    })
    expect(answer.status).toBe(200)
    expect(answer.headers.get("content-type")).toBe("text/event-stream")
    expect(model.asks[0]!.headers.authorization).toBe(`Bearer ${SECRET}`)
    const reader = answer.body!.getReader()
    const decoder = new TextDecoder()
    let heard = ""
    const hear = async (text: string) => {
      while (!heard.includes(text)) heard += decoder.decode((await reader.read()).value, { stream: true })
    }
    model.say("The capital")
    // before the answer's end:  it came as it was made
    await hear("The capital")
    model.say(` and the key, ${SECRET}`)
    model.finish()
    await hear("message_stop")
    expect(heard).not.toContain(SECRET)
    expect(heard).toContain("[the key JOBS_TOKEN]")
  })

  test("a read whose place never starts answering fails in its wait, not never;  the next read asks again", async () => {
    let asked = 0
    const silent = ((_input: RequestInfo | URL, init?: RequestInit) => {
      asked++
      // a place that never answers:  only giving up ends it
      return new Promise<Response>((_resolve, reject) =>
        init?.signal?.addEventListener("abort", () => reject(init.signal!.reason))
      )
    }) as typeof globalThis.fetch
    const { read } = await pageServer(
      [jobs("https://jobs.example")],
      { JOBS_TOKEN: SECRET },
      {
        fetch: silent,
        readWaitMs: 50
      }
    )
    const answer = await read("@acme/jobs/jobs/jobs")
    expect(answer.status).toBe(502)
    expect(answer.text).toContain("didn't answer:  waited 0s")
    expect(answer.text).not.toContain(SECRET)
    expect((await read("@acme/jobs/jobs/jobs")).status).toBe(502)
    expect(asked).toBe(2)
  })

  // `wait up to 2 minutes for a reply`:  its lines' own wait, the place's or one address's
  test("a read waits as long as its place's line says, not the page server's 30 seconds;  an answer that starts in it comes back", async () => {
    const asked: string[] = []
    // a place whose `/log` never starts answering;  everything else answers at once
    const slowLog = ((input: RequestInfo | URL, init?: RequestInit) => {
      const { pathname } = new URL(`${input as string}`)
      asked.push(pathname)
      if (!pathname.endsWith("/log")) return Promise.resolve(new Response("[]", { status: 200 }))
      return new Promise<Response>((_resolve, reject) =>
        init?.signal?.addEventListener("abort", () => reject(init.signal!.reason))
      )
    }) as typeof globalThis.fetch
    // the page server's own wait would outlast the test:  only the lines' waits end it
    const own = await pageServer(
      [jobs("https://jobs.example", { readWait: 0.05 })],
      { JOBS_TOKEN: SECRET },
      { fetch: slowLog, readWaitMs: 60_000 }
    )
    const answer = await own.read("@acme/jobs/jobs/jobs/12/log")
    expect(answer.status).toBe(502)
    expect(answer.text).toContain("didn't answer:  waited 0s")
    expect((await own.read("@acme/jobs/jobs/jobs")).status).toBe(200)
  })

  test("a read of an address whose own line says how long to wait waits that long, not the place's", async () => {
    const slow = ((_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) =>
        init?.signal?.addEventListener("abort", () => reject(init.signal!.reason))
      )) as typeof globalThis.fetch
    const place = jobs("https://jobs.example", { readWait: 60, readWaits: { "/jobs/{id}/log": 0.05 } })
    const { read } = await pageServer([place], { JOBS_TOKEN: SECRET }, { fetch: slow, readWaitMs: 60_000 })
    const started = Date.now()
    const answer = await read("@acme/jobs/jobs/jobs/12/log?tail=5")
    expect(answer.status).toBe(502)
    expect(Date.now() - started).toBeLessThan(5_000)
  })

  test("readWaitFor():  the address's own wait, the longest address that fits, then the place's;  none, undefined", () => {
    const place = jobs("https://jobs.example", {
      readWait: 45,
      readWaits: { "/jobs": 10, "/jobs/{id}/log": 120, "?list=changes": 5 }
    })
    expect(readWaitFor(place, "/jobs")).toBe(10_000)
    expect(readWaitFor(place, "/jobs/12")).toBe(10_000)
    expect(readWaitFor(place, "/jobs/12/log?tail=5")).toBe(120_000)
    expect(readWaitFor(place, "/people")).toBe(45_000)
    // only a question on the place's own address:  not told apart
    expect(readWaitFor(place, "")).toBe(45_000)
    expect(readWaitFor(jobs("https://jobs.example"), "/jobs")).toBeUndefined()
  })

  test("a refusal isn't shared:  the next read asks again", async () => {
    const { url, asked } = await standIn()
    const { read } = await pageServer([jobs(url)], { JOBS_TOKEN: "wrong" })
    expect((await read("@acme/jobs/jobs/jobs")).status).toBe(401)
    expect((await read("@acme/jobs/jobs/jobs")).status).toBe(401)
    expect(asked).toHaveLength(2)
  })

  test("in the header or the address its line says", async () => {
    const { url, asked } = await standIn()
    const header = await pageServer([jobs(url, { keyGoes: { header: "X-Api-Key" } })], { JOBS_TOKEN: SECRET })
    expect((await header.read("@acme/jobs/jobs/jobs")).status).toBe(200)
    const inAddress = await pageServer([jobs(url, { keyGoes: { inAddress: "api_key" } })], { JOBS_TOKEN: SECRET })
    const answer = await inAddress.read("@acme/jobs/jobs/jobs")
    expect(answer.status).toBe(200)
    expect(asked.at(-1)!.url).toBe(`/jobs?api_key=${SECRET}`)
    expect(answer.text).not.toContain(SECRET)
  })

  test("a token made from the secret, at its token service, kept for the next read", async () => {
    const { url, asked } = await standIn()
    const { read } = await pageServer([jobs(url, { tokenFrom: `${url}/token` })], { JOBS_TOKEN: `id:${SECRET}` })
    expect((await read("@acme/jobs/jobs/jobs")).status).toBe(200)
    expect((await read("@acme/jobs/jobs/jobs")).text).not.toContain("minted-token")
    expect(asked.filter(({ url }) => url === "/token")).toHaveLength(1)
  })

  test("a write goes on with its body;  read only, it's refused, and nothing's sent", async () => {
    const { url, asked } = await standIn()
    const writes = await pageServer([jobs(url)], { JOBS_TOKEN: SECRET })
    const body = JSON.stringify({ title: "Welder" })
    expect((await writes.read("@acme/jobs/jobs/jobs", { method: "POST", body })).status).toBe(200)
    expect(asked.at(-1)).toMatchObject({ method: "POST", body })
    const readOnly = await pageServer([jobs(url, { readOnly: true })], { JOBS_TOKEN: SECRET })
    const refused = await readOnly.read("@acme/jobs/jobs/jobs", { method: "POST", body })
    expect(refused.status).toBe(422)
    expect(refused.headers[PAGE_SERVER_ANSWER_HEADER]).toBe("refused")
    expect(JSON.parse(refused.text)).toMatchObject({ kind: "refused", error: expect.stringMatching(/read only/) })
    expect(asked).toHaveLength(1)
  })

  test("read only, a GET is always a read:  one to an address its lines also add to still goes on", async () => {
    const { url, asked } = await standIn()
    const { read } = await pageServer([jobs(url, { readOnly: true })], { JOBS_TOKEN: SECRET })
    // `to add a photo to a job is at "/jobs/{id}/photos"`, and `it is loaded from "/jobs/{job's id}/photos"`
    const photos = await read("@acme/jobs/jobs/jobs/6f1c/photos")
    expect(photos.status).toBe(200)
    expect(asked.at(-1)).toMatchObject({ method: "GET" })
    expect((await read("@acme/jobs/jobs/jobs/6f1c/photos", { method: "HEAD" })).status).toBe(200)
  })

  test("read only, a POST to that same address is still refused, and nothing's sent", async () => {
    const { url, asked } = await standIn()
    const { read } = await pageServer([jobs(url, { readOnly: true })], { JOBS_TOKEN: SECRET })
    const body = JSON.stringify({ caption: "Weld seam" })
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      const refused = await read("@acme/jobs/jobs/jobs/6f1c/photos", { method, body })
      expect(refused.status).toBe(422)
      expect(JSON.parse(refused.text)).toMatchObject({ kind: "refused", error: expect.stringMatching(/read only/) })
    }
    expect(asked).toHaveLength(0)
  })

  test("a read only graphql server still takes its reads, which are POSTs, and refuses a mutation", async () => {
    const { url, asked } = await standIn()
    const graph = jobs(url, { kind: "graphql server", readOnly: true })
    const { read } = await pageServer([graph], { JOBS_TOKEN: SECRET })
    const query = JSON.stringify({ query: "{ jobs { id } }" })
    expect((await read("@acme/jobs/jobs", { method: "POST", body: query })).status).toBe(200)
    const mutation = JSON.stringify({ query: "mutation { addJob(input: {}) { id } }" })
    expect((await read("@acme/jobs/jobs", { method: "POST", body: mutation })).status).toBe(422)
    expect(asked).toHaveLength(1)
  })

  test("behind the guard, reads too:  no write token, no read;  a path no place has, not found", async () => {
    const { url, asked } = await standIn()
    const { read } = await pageServer([jobs(url)], { JOBS_TOKEN: SECRET })
    const stale = await read("@acme/jobs/jobs/jobs", { token: "stale" })
    expect(stale.status).toBe(403)
    // marked, so the page asks again once it has the new token, rather than taking it as refused (I29)
    expect(stale.headers[PAGE_SERVER_ANSWER_HEADER]).toBe(STALE_TOKEN_ANSWER)
    expect((await read("@acme/other/place")).status).toBe(404)
    expect(asked).toHaveLength(0)
  })
})

describe("a secret that isn't set", () => {
  test("a read is refused in words that name it and the place, never a value", async () => {
    const { url, asked } = await standIn()
    const { read } = await pageServer([jobs(url)], {})
    const answer = await read("@acme/jobs/jobs/jobs")
    expect(answer.status).toBe(422)
    expect(answer.headers[PAGE_SERVER_ANSWER_HEADER]).toBe("refused")
    expect(JSON.parse(answer.text).error).toBe(
      "JOBS_TOKEN is not set:  the jobs place in @acme/jobs needs it.  Set it where Spell's page server starts, then start it again"
    )
    expect(asked).toHaveLength(0)
  })

  test("is said as the page server starts, one line each, only the ones not set", async () => {
    const { served } = await pageServer(
      [jobs("https://jobs.acme.test"), jobs("https://hr.acme.test", { name: "people", keyNamed: "HR_TOKEN" })],
      { HR_TOKEN: "set" }
    )
    const said: string[] = []
    await served.sayMissing((line) => said.push(line))
    expect(said).toEqual([
      "JOBS_TOKEN is not set:  the jobs place in @acme/jobs needs it.  Set it where Spell's page server starts, then start it again"
    ])
    expect(said.join()).not.toContain("set,")
  })
})

/** A folder of saved answers:  `jobs.json`, three rows, and `jobs/j-1.json`;  gone after the test. */
function savedAnswers(): string {
  const folder = mkdtempSync(join(tmpdir(), "spell-saved-answers-"))
  closing.push(async () => rmSync(folder, { recursive: true, force: true }))
  mkdirSync(join(folder, "jobs"))
  const rows = [
    { id: "j-1", title: "Plumber", next: "https://jobs.acme.test/jobs/j-2" },
    { id: "j-2", title: "Welder" },
    { id: "j-3", title: "Baker" }
  ]
  writeFileSync(join(folder, "jobs.json"), JSON.stringify(rows))
  writeFileSync(join(folder, "jobs", "j-1.json"), JSON.stringify(rows[0]))
  return folder
}

/** An address nothing answers at:  a port listened on, then closed. */
async function nobodyThere(): Promise<string> {
  const server = createServer()
  const port = await SRV.listenPreferred(server)
  await new Promise<void>((done) => server.close(() => done()))
  return `http://127.0.0.1:${port}`
}

describe("saved answers", () => {
  test("a read its server doesn't answer is answered from them, paged, marked saved;  a thing by its id too", async () => {
    const at = await nobodyThere()
    const { read } = await pageServer([jobs(at, { fixtures: savedAnswers() })], { JOBS_TOKEN: SECRET })
    const page = await read("@acme/jobs/jobs/jobs?limit=2&offset=0")
    expect(page.status).toBe(200)
    expect(page.headers[SAVED_ANSWER_HEADER]).toBe("saved")
    expect(JSON.parse(page.text).map(({ id }: { id: string }) => id)).toEqual(["j-1", "j-2"])
    expect(JSON.parse((await read("@acme/jobs/jobs/jobs?limit=2&offset=2")).text)).toHaveLength(1)
    expect(JSON.parse((await read("@acme/jobs/jobs/jobs/j-1")).text)).toMatchObject({ title: "Plumber" })
    // nothing saved for it:  the server's own failure
    expect((await read("@acme/jobs/jobs/people")).status).toBe(502)
  })

  test("searched and sorted by its place's own question names", async () => {
    const at = await nobodyThere()
    const asks = {
      search: ["text"],
      sort: ["order_by"],
      orders: [{ as: "by_title", field: "title", descending: false }]
    }
    const { read } = await pageServer([jobs(at, { fixtures: savedAnswers(), asks })], { JOBS_TOKEN: SECRET })
    const ids = async (path: string) => JSON.parse((await read(path)).text).map(({ id }: { id: string }) => id)
    expect(await ids("@acme/jobs/jobs/jobs?order_by=by_title")).toEqual(["j-3", "j-1", "j-2"])
    expect(await ids("@acme/jobs/jobs/jobs?text=weld")).toEqual(["j-2"])
  })

  test("a refusal for its token, a 5xx, or a secret not set:  saved;  a server that answers:  live", async () => {
    const { url, asked } = await standIn()
    const notSet = await pageServer([jobs(url, { fixtures: savedAnswers() })], {})
    const saved = await notSet.read("@acme/jobs/jobs/jobs")
    expect(saved.headers[SAVED_ANSWER_HEADER]).toBe("saved")
    expect(asked).toHaveLength(0)
    const wrong = await pageServer([jobs(url, { fixtures: savedAnswers() })], { JOBS_TOKEN: "not-the-secret" })
    expect((await wrong.read("@acme/jobs/jobs/jobs")).headers[SAVED_ANSWER_HEADER]).toBe("saved")
    const live = await pageServer([jobs(url, { fixtures: savedAnswers() })], { JOBS_TOKEN: SECRET })
    const answer = await live.read("@acme/jobs/jobs/jobs")
    expect(answer.headers[SAVED_ANSWER_HEADER]).toBeUndefined()
    expect(JSON.parse(answer.text)).toMatchObject({ youSent: "[the key JOBS_TOKEN]" })
  })

  test("offline:  read from them alone, its server never asked;  a write refused;  nothing saved, not found", async () => {
    const { url, asked } = await standIn()
    const { read } = await pageServer([jobs(url, { fixtures: savedAnswers(), offline: true })], { JOBS_TOKEN: SECRET })
    expect((await read("@acme/jobs/jobs/jobs")).headers[SAVED_ANSWER_HEADER]).toBe("saved")
    expect((await read("@acme/jobs/jobs/people")).status).toBe(404)
    const write = await read("@acme/jobs/jobs/jobs", { method: "POST", body: "{}" })
    expect(write.status).toBe(422)
    expect(JSON.parse(write.text).error).toMatch(/offline/)
    expect(asked).toHaveLength(0)
  })

  test("offline for some paths:  those from them, the rest live", async () => {
    const { url, asked } = await standIn()
    const place = jobs(url, { fixtures: savedAnswers(), offline: ["/jobs/j-1"] })
    const { read } = await pageServer([place], { JOBS_TOKEN: SECRET })
    expect((await read("@acme/jobs/jobs/jobs/j-1")).headers[SAVED_ANSWER_HEADER]).toBe("saved")
    expect((await read("@acme/jobs/jobs/jobs")).headers[SAVED_ANSWER_HEADER]).toBeUndefined()
    expect(asked).toHaveLength(1)
  })
})

/**
 * A made-up parts registry:  `GET /items?number=...`, a list of the one part by its number, after `waitMs`;
 * `GET /items/<id>`, the part.  Its first `failFirst` answers are 504s.  Says how many it was asked at once, at most.
 */
async function partsRegistry({ waitMs = 20, failFirst = 0 } = {}) {
  const asked: string[] = []
  let now = 0
  let most = 0
  let failing = failFirst
  const server = createServer(async (request: IncomingMessage, reply) => {
    asked.push(request.url!)
    most = Math.max(most, ++now)
    await new Promise((done) => setTimeout(done, waitMs))
    now--
    if (failing-- > 0) {
      reply.writeHead(504, { "content-type": "application/json" })
      return reply.end(JSON.stringify({ error: "too slow" }))
    }
    if (request.headers.authorization !== `Bearer ${SECRET}`) {
      reply.writeHead(401, { "content-type": "application/json" })
      return reply.end("{}")
    }
    const address = new URL(request.url!, "http://stand.in")
    const number = address.searchParams.get("number")
    const part = (id: string) => ({ id, number: `n-${id}`, name: `Part ${id}`, token: SECRET })
    reply.writeHead(200, { "content-type": "application/json" })
    if (address.pathname === "/items") return reply.end(JSON.stringify(number ? [part(number.slice(2))] : []))
    reply.end(JSON.stringify(part(address.pathname.split("/").pop()!)))
  })
  const port = await SRV.listenPreferred(server)
  closing.push(
    () =>
      new Promise<void>((done) => {
        server.closeAllConnections()
        server.close(() => done())
      })
  )
  return { url: `http://127.0.0.1:${port}`, asked, most: () => most }
}

/** A saved answers folder holding one part, `p-1`, in `items.json`. */
function savedParts(): string {
  const folder = mkdtempSync(join(tmpdir(), "spell-saved-first-"))
  closing.push(async () => rmSync(folder, { recursive: true, force: true }))
  writeFileSync(join(folder, "items.json"), JSON.stringify([{ id: "p-1", number: "n-p-1", name: "Saved part" }]))
  return folder
}

/** The parts registry place, reading its saved answers first. */
function parts(at: string, fixtures: string): AuthenticatedPlace {
  return {
    project: "@acme/parts",
    name: "parts",
    kind: "web server",
    at,
    keyNamed: "JOBS_TOKEN",
    fixtures,
    savedFirst: true
  }
}

// ingest I49:  saved first, live only for what nothing saved, one at a time, tried again, saved for next time
describe("saved first", () => {
  test("a read its saved answers hold something for is answered saved, its server never asked", async () => {
    const { url, asked } = await partsRegistry()
    const { read } = await pageServer([parts(url, savedParts())], { JOBS_TOKEN: SECRET })
    const answer = await read("@acme/parts/parts/items?responseview=full&number=n-p-1")
    expect(answer.headers[SAVED_ANSWER_HEADER]).toBe("saved")
    expect(JSON.parse(answer.text)).toEqual([{ id: "p-1", number: "n-p-1", name: "Saved part" }])
    expect(asked).toHaveLength(0)
  })

  test("one nothing saved goes live, and its answer is saved, scrubbed, for next time;  the rest kept", async () => {
    const { url, asked } = await partsRegistry()
    const folder = savedParts()
    const { read } = await pageServer([parts(url, folder)], { JOBS_TOKEN: SECRET })
    const live = await read("@acme/parts/parts/items?responseview=full&number=n-p-2")
    expect(live.headers[SAVED_ANSWER_HEADER]).toBeUndefined()
    expect(JSON.parse(live.text)).toMatchObject([{ id: "p-2", name: "Part p-2" }])
    expect(asked).toEqual(["/items?responseview=full&number=n-p-2"])
    const saved = readFileSync(join(folder, "items.json"), "utf8")
    expect(saved).not.toContain(SECRET)
    expect(JSON.parse(saved).map(({ id }: { id: string }) => id)).toEqual(["p-1", "p-2"])
    // next time:  saved, no request
    const again = await read("@acme/parts/parts/items?responseview=full&number=n-p-2")
    expect(again.headers[SAVED_ANSWER_HEADER]).toBe("saved")
    expect(asked).toHaveLength(1)
    // a thing at its own address:  saved as a file of its own
    await read("@acme/parts/parts/items/p-9")
    expect(existsSync(join(folder, "items", "p-9.json"))).toBe(true)
    expect((await read("@acme/parts/parts/items/p-9")).headers[SAVED_ANSWER_HEADER]).toBe("saved")
    expect(asked).toHaveLength(2)
  })

  test("a page, a search or a sort of a list isn't saved:  part of a list isn't the list", async () => {
    const { url } = await partsRegistry()
    const folder = savedParts()
    const { read } = await pageServer([parts(url, folder)], { JOBS_TOKEN: SECRET })
    await read("@acme/parts/parts/items?number=n-p-3&limit=10")
    expect(JSON.parse(readFileSync(join(folder, "items.json"), "utf8"))).toHaveLength(1)
  })

  test("its live reads go one at a time", async () => {
    const { url, asked, most } = await partsRegistry({ waitMs: 30 })
    const { read } = await pageServer([parts(url, savedParts())], { JOBS_TOKEN: SECRET })
    const answers = await Promise.all(["a", "b", "c"].map((id) => read(`@acme/parts/parts/items?number=n-${id}`)))
    expect(answers.map(({ status }) => status)).toEqual([200, 200, 200])
    expect(asked).toHaveLength(3)
    expect(most()).toBe(1)
  })

  test("a 504 is tried again, up to three times in all;  then saved, as before", async () => {
    const { url, asked } = await partsRegistry({ failFirst: 2 })
    const { read } = await pageServer([parts(url, savedParts())], { JOBS_TOKEN: SECRET }, { retryWaitsMs: [5, 5] })
    const answer = await read("@acme/parts/parts/items?number=n-x")
    expect(answer.status).toBe(200)
    expect(asked).toHaveLength(3)
    const { url: worse, asked: askedWorse } = await partsRegistry({ failFirst: 5 })
    const second = await pageServer([parts(worse, savedParts())], { JOBS_TOKEN: SECRET }, { retryWaitsMs: [5, 5] })
    // still failing after three:  the saved answer, which holds none of it, as any read its server won't answer
    const gaveUp = await second.read("@acme/parts/parts/items?number=n-y")
    expect(gaveUp.headers[SAVED_ANSWER_HEADER]).toBe("saved")
    expect(JSON.parse(gaveUp.text)).toEqual([])
    expect(askedWorse).toHaveLength(3)
  })

  test("without the line, a read goes live first, as before", async () => {
    const { url, asked } = await partsRegistry()
    const { read } = await pageServer([{ ...parts(url, savedParts()), savedFirst: false }], { JOBS_TOKEN: SECRET })
    expect((await read("@acme/parts/parts/items?number=n-p-1")).headers[SAVED_ANSWER_HEADER]).toBeUndefined()
    expect(asked).toHaveLength(1)
  })
})

/** A made-up JWT, unsigned, from `issued` to `ends` (msec):  only its claims are read. */
function jwt(issued: number, ends: number, mark = "a"): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url")
  return `${part({ alg: "none" })}.${part({ iat: Math.floor(issued / 1000), exp: Math.floor(ends / 1000), mark })}.sig`
}

/**
 * A made-up server whose sign-in token renews itself:  `GET /auth/refresh` with a live token, a new one, 8 hours;
 * `GET /jobs`, for the latest only, saying it back.
 */
function renewingServer() {
  const hour = 3_600_000
  const state = { latest: jwt(Date.now() - 7.5 * hour, Date.now() + 0.5 * hour, "given"), refreshes: 0 }
  const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(`${input instanceof Request ? input.url : input}`)
    const sent = new Headers(init?.headers).get("authorization")?.replace(/^Bearer /, "")
    if (sent !== state.latest) return Response.json({ error: "who are you?" }, { status: 401 })
    if (url.pathname === "/auth/refresh") {
      state.refreshes++
      state.latest = jwt(Date.now(), Date.now() + 8 * hour, `r${state.refreshes}`)
      return Response.json({ access_token: state.latest })
    }
    return Response.json({ rows: [{ id: "j-1" }], youSent: sent })
  }) as typeof globalThis.fetch
  return { fetch, state, given: state.latest }
}

describe("a token that renews itself", () => {
  test("renewed at its refresh route before it runs out, kept, sent, and never sent back", async () => {
    const { fetch, state, given } = renewingServer()
    const kept = new Map<string, string>()
    const store = {
      kept: (name: string) => kept.get(name),
      keep: (name: string, value: string) => void kept.set(name, value)
    }
    const said: string[] = []
    const place = jobs("https://jobs.acme.test", { renewsAt: "/auth/refresh" })
    const { read, served } = await pageServer(
      [place],
      { JOBS_TOKEN: given },
      { fetch, kept: store, say: (line) => said.push(line) }
    )
    const answer = await read("@acme/jobs/jobs/jobs")
    expect(answer.status).toBe(200)
    expect(state.refreshes).toBe(1)
    expect(kept.get("JOBS_TOKEN")).toBe(state.latest)
    expect(answer.text).not.toContain(state.latest)
    expect(said).toEqual([
      expect.stringMatching(/^renewed JOBS_TOKEN:  it has 4\d\d minutes left \(the jobs place in @acme\/jobs\)$/)
    ])
    // the renewed one lasts:  read again, nothing renewed
    await read("@acme/jobs/jobs/jobs")
    expect(state.refreshes).toBe(1)
    const [report] = await served.tokens()
    expect(report).toMatchObject({ project: "@acme/jobs", place: "jobs", secret: "JOBS_TOKEN", state: "ok" })
    expect(report!.minutesLeft).toBeGreaterThan(470)
  })

  test("of the environment's and the one kept, the one that lasts longer is sent:  a renewal outlives a restart", async () => {
    const { fetch, state, given } = renewingServer()
    const fresher = jwt(Date.now(), Date.now() + 8 * 3_600_000, "kept")
    state.latest = fresher
    const store = { kept: () => fresher, keep: () => undefined }
    const place = jobs("https://jobs.acme.test", { renewsAt: "/auth/refresh" })
    const { read } = await pageServer([place], { JOBS_TOKEN: given }, { fetch, kept: store })
    expect((await read("@acme/jobs/jobs/jobs")).status).toBe(200)
    expect(state.refreshes).toBe(0)
  })

  test("how each token is, at the tokens route:  never a token, with the line that fixes one", async () => {
    const { fetch, given } = renewingServer()
    const places = [
      jobs("https://jobs.acme.test", { renewsAt: "/auth/refresh" }),
      jobs("https://hr.acme.test", { name: "people", keyNamed: "HR_TOKEN" })
    ]
    const { tokens } = await pageServer(places, { JOBS_TOKEN: given }, { fetch })
    const answer = await tokens()
    expect(answer.status).toBe(200)
    expect(answer.text).not.toContain(given)
    expect(JSON.parse(answer.text)).toEqual([
      { project: "@acme/jobs", place: "jobs", secret: "JOBS_TOKEN", state: "ok", minutesLeft: expect.any(Number) },
      {
        project: "@acme/jobs",
        place: "people",
        secret: "HR_TOKEN",
        state: "missing",
        fix: "Keep a fresh HR_TOKEN in ~/.spell/secrets/HR_TOKEN (or the page server's environment):  the page server reads it at once"
      }
    ])
  })

  test("looked at every few minutes, so it renews while nobody reads", async () => {
    const { fetch, state, given } = renewingServer()
    const place = jobs("https://jobs.acme.test", { renewsAt: "/auth/refresh" })
    const { served } = await pageServer([place], { JOBS_TOKEN: given }, { fetch })
    const stop = served.keepRenewing(60_000)
    closing.push(async () => stop())
    await expect.poll(() => state.refreshes).toBe(1)
  })
})
