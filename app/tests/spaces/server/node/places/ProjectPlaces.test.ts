/**
 * End to end:  a program's authenticated web server, read by a PAGE through the page server,
 * which adds the secret;  the secret never reaches the page;  a secret that isn't set is named at startup, and the
 * page's read refused in those words.
 * - A deployment SPELL_DEPLOYMENT names that the project's file doesn't list:  named at startup, every read refused.
 * - The program is compiled here, in a project with an address, and its declarations written where the page server
 *   reads them (`ProjectPlaces`).
 * - The page:  the compiled program run on the core with nothing that holds a key, as in a browser, its requests to
 *   its own server's addresses sent to the page server here.
 * - The place:  a stand-in server that answers only with the secret, and says it back.
 */
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs"
import { createServer } from "http"
import { tmpdir } from "os"
import { dirname, join, relative } from "path"
import { afterEach, describe, expect, test, vi } from "vite-plus/test"

import { AUTHENTICATED_PLACES_PREFIX, PlaceError } from "spell/places"
import { SRV } from "spell/server"
import { AuthenticatedPlaces } from "spell/server/places"
import { serveHandler } from "spell/server/test/serve"
import { core } from "spell/parser/core"
import { SP } from "spell/parser/spell"
import { parseSpellProject, runSpellFiles } from "spell/parser/spell/test"
import "spell/app/spaces"
import { ProjectPlaces, type ProjectPlacesProps } from "spell/app/spaces/server/node/places/ProjectPlaces"
import { withGroupDefaults } from "spell/parser/spell/node/groupDefaults"
import { buildFolderFor, spacesBuildDir } from "spell/app/spaces/server/node/projects/project-utils"
import environment from "spell/app/spaces/server/node/environment"

/** The project the program's in:  a test project's address, which no folder holds. */
const PROJECT = "@spell/test/jobs-board"

/** The secret the stand-in server wants. */
const SECRET = "s3cret-jobs-token"

/** This run's write token, as the page server hands its pages. */
const TOKEN = "this-run"

/** What to undo after each test. */
const closing: Array<() => void | Promise<void>> = []
afterEach(async () => {
  for (const close of closing.splice(0).reverse()) await close()
  vi.unstubAllGlobals()
})

/** The program:  an authenticated web server at `at`, and the jobs on it. */
function program(at: string): string[] {
  return [
    `board is a web server at "${at}":`,
    `\tit is authenticated with the secret "JOBS_TOKEN"`,
    `\tit is read only`,
    `a "job" is a thing:`,
    `\tit lives in the board`,
    `\tits "title" is text`
  ]
}

/** A stand-in for the place:  `/jobs` only with the secret as a bearer, saying back what it was sent. */
async function standIn(): Promise<{ url: string; sent: string[] }> {
  const sent: string[] = []
  const server = createServer((request, reply) => {
    const bearer = request.headers.authorization?.replace(/^Bearer /, "") ?? ""
    sent.push(bearer)
    const ok = bearer === SECRET && request.url === "/jobs"
    reply.writeHead(ok ? 200 : 401, { "content-type": "application/json" })
    reply.end(JSON.stringify(ok ? [{ id: "j-1", title: "Plumber", sentWith: bearer }] : { error: "who are you?" }))
  })
  const port = await SRV.listenPreferred(server)
  closing.push(
    () =>
      new Promise<void>((done) => {
        server.closeAllConnections()
        server.close(() => done())
      })
  )
  return { url: `http://127.0.0.1:${port}`, sent }
}

/**
 * The page server:  the project compiled, its declarations where `ProjectPlaces` reads them, and `from` its environment.
 * - `places`:  its project file's deployments;  default none.
 * - `project`:  how its settings and its folder are read;  default `places`, and the build folder.
 * - SIDE EFFECT:  this test's page has the page server's token, and its requests to `/api/...` go there;
 *   every answer it got is in `seen`.
 */
async function pageServer(
  lines: string[],
  from: Record<string, string | undefined>,
  places?: SP.ProjectManifestJSON5["places"],
  project: Pick<ProjectPlacesProps, "projectFileOf" | "projectFolderOf"> = {}
) {
  const { files } = parseSpellProject([{ path: "/Jobs.spell", contents: `${lines.join("\n")}\n` }], {
    projectPath: PROJECT
  })
  expect(files[0]!.errors).toEqual([])
  // as a compile writes them:  its statements' declarations, under a header saying what wrote them
  const declarations = SP.SpellDeclarations.fromComments(
    `/*! SPELL: PROJECT {"spellVersion":"test"} */\n${files[0]!.compiled}`
  )!
  const buildDir = mkdtempSync(join(tmpdir(), "project-places-"))
  closing.push(() => rmSync(buildDir, { recursive: true, force: true }))
  const location = SP.SpellLocation.getProjectLocation(PROJECT)
  const folder = buildFolderFor(location.serverPath, { ...environment, buildDir })
  const file = join(folder, `${location.projectName}${SP.DECLARATIONS_JSON_SUFFIX}`)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify(declarations))

  const router = new SRV.Router()
  const guard = new SRV.Guard({ token: TOKEN })
  const projectFileOf = project.projectFileOf ?? (async () => ({ ...(places && { places }) }))
  // the project's own folder:  the build folder will do, as a test's project has none
  const projectFolderOf = project.projectFolderOf ?? (() => buildDir)
  const kept = { kept: () => undefined, keep: () => undefined }
  const served = AuthenticatedPlaces.for({ router, guard }, { from, kept }).addSource(
    new ProjectPlaces({ from, buildDir, projectFileOf, projectFolderOf })
  )
  const server = await serveHandler(router.handle)
  guard.allowPort(server.port)
  closing.push(() => server.close())

  // the page:  its server's token, and its own addresses on its server
  const seen: string[] = []
  const realFetch = globalThis.fetch
  vi.stubGlobal("SPELL_SERVER", { token: TOKEN })
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = `${input instanceof Request ? input.url : input}`
    seen.push(url)
    const answer = await realFetch(url.startsWith("/") ? `${server.base}${url}` : url, init)
    seen.push(await answer.clone().text())
    return answer
  })
  return { places: served, compiled: files[0]!.compiled, seen, buildDir, file }
}

/** The program's jobs, read as its page reads them. */
async function jobsRead(lines: string[]): Promise<Array<Record<string, unknown>>> {
  core.resetRuntime()
  const { Job } = runSpellFiles([{ path: "/Jobs.spell", contents: lines.join("\n") }], { projectPath: PROJECT })("Job")
  delete (Job as { savedIn: { select?: unknown } }).savedIn.select
  return (await core.savedThings(Job as new () => unknown)).items as Array<Record<string, unknown>>
}

describe("an authenticated place, read by a page through the page server", () => {
  test("the page asks its own server;  the place gets the secret;  the page never sees it", async () => {
    const { url, sent } = await standIn()
    const lines = program(url)
    const { compiled, seen } = await pageServer(lines, { JOBS_TOKEN: SECRET })
    expect(compiled).toContain(`servedAt: "${AUTHENTICATED_PLACES_PREFIX}/${PROJECT}/board"`)

    const jobs = await jobsRead(lines)
    expect(jobs.map(({ title }) => title)).toEqual(["Plumber"])
    expect(sent).toEqual([SECRET])
    // every address it asked, every answer it got:  its own server's, and no secret in any
    expect(
      seen.filter((_, index) => index % 2 === 0).every((asked) => asked.startsWith(AUTHENTICATED_PLACES_PREFIX))
    ).toBe(true)
    expect(seen.join("\n")).not.toContain(SECRET)
    expect(seen.join("\n")).not.toContain(url)
  })

  test("a secret that isn't set:  named as the page server starts, and the page's read refused in those words", async () => {
    const { url, sent } = await standIn()
    const lines = program(url)
    const { places } = await pageServer(lines, {})
    const said: string[] = []
    await places.sayMissing((line) => said.push(line))
    expect(said).toEqual([
      `JOBS_TOKEN is not set:  the board place in ${PROJECT} needs it.  Set it where Spell's page server starts, then start it again`
    ])

    const read = jobsRead(lines)
    await expect(read).rejects.toBeInstanceOf(PlaceError)
    await expect(read).rejects.toMatchObject({ kind: "refused", message: said[0] })
    expect(sent).toEqual([])
  })

  // every page server, compile and lint on a project's spaces wrote into one `build/spell-spaces/`, so a server read
  // the places another checkout of the project built
  test("every place:  this server's spaces' build and the built-ins', never another spaces folder's", async () => {
    const { buildDir, file } = await pageServer(program("http://127.0.0.1:1"), {})
    const source = new ProjectPlaces({ from: {}, buildDir })
    expect(await source.every()).toHaveLength(1)

    // another checkout's spaces, on this kit:  their own build folder, which this server never reads
    const elsewhere = join(buildDir, "spell-spaces.elsewhere-0123abcd", "@acme", "jobs-board")
    mkdirSync(elsewhere, { recursive: true })
    cpSync(file, join(elsewhere, `jobs-board${SP.DECLARATIONS_JSON_SUFFIX}`))
    expect(await source.every()).toHaveLength(1)

    // this server's own spaces' build folder:  read
    const own = spacesBuildDir({ ...environment, buildDir })
    expect(relative(buildDir, own)).toMatch(/^spell-spaces(\.|$)/)
    mkdirSync(join(own, "@acme", "jobs-board"), { recursive: true })
    cpSync(file, join(own, "@acme", "jobs-board", `jobs-board${SP.DECLARATIONS_JSON_SUFFIX}`))
    expect(await source.every()).toHaveLength(2)
  })

  // `wait up to 30 seconds for a reply`:  the place's;  one step in under an address, that address's own
  test("how long a read waits:  the place's line, an address's own line, and none;  as the page server reads them", async () => {
    // the jobs' own wait in their type's block, after where they're loaded from (epic `data` P67)
    const [server, secret, readOnly, job, , title] = program("http://127.0.0.1:1")
    const lines = [
      server!,
      "\twait up to 45 seconds for a reply",
      secret!,
      readOnly!,
      job!,
      '\tit is loaded from "/jobs"',
      "\twait up to 2 minutes for a reply to start",
      title!
    ]
    const { buildDir } = await pageServer(lines, {})
    const [place] = await new ProjectPlaces({ from: {}, buildDir }).every()
    expect(place).toMatchObject({ name: "board", readWait: 45, readWaits: { "/jobs": 120 } })

    // no line:  the page server's own
    const { buildDir: plain } = await pageServer(program("http://127.0.0.1:1"), {})
    const [bare] = await new ProjectPlaces({ from: {}, buildDir: plain }).every()
    expect(bare!.readWait).toBeUndefined()
    expect(bare!.readWaits).toBeUndefined()
  })

  test("its deployment, picked by SPELL_DEPLOYMENT from the project file, as spell run picks", () => {
    const places = { jobs: { dev: { at: "https://dev.acme.test", key: "JOBS_DEV_TOKEN" } } }
    expect(SP.SpellProject.deploymentsIn(places, "dev", PROJECT)).toEqual({
      jobs: { at: "https://dev.acme.test", key: "JOBS_DEV_TOKEN" }
    })
    expect(() => SP.SpellProject.deploymentsIn(places, "prod", PROJECT)).toThrow(SP.UnlistedDeploymentError)
    expect(() => SP.SpellProject.deploymentsIn(places, "prod", PROJECT)).toThrow(
      /no deployment by that name\.\n[^]*The file lists these:  dev\.  To use one, start Spell again with SPELL_DEPLOYMENT=dev/
    )
  })

  test("a deployment the project file doesn't list:  named as the page server starts, every read refused in those words", async () => {
    const { url, sent } = await standIn()
    const lines = program(url)
    const deployments = { board: { dev: { at: url, key: "JOBS_TOKEN" } } }
    const { places } = await pageServer(lines, { JOBS_TOKEN: SECRET, SPELL_DEPLOYMENT: "prod" }, deployments)
    const said: string[] = []
    await places.sayMissing((line) => said.push(line))
    expect(said).toHaveLength(1)
    expect(said[0]).toMatch(new RegExp(`^Spell can't read the places in ${PROJECT}\\.\\n`))
    expect(said[0]).toContain(`the deployment "prod"`)
    expect(said[0]).toContain("The file lists these:  dev.")

    const read = jobsRead(lines)
    await expect(read).rejects.toBeInstanceOf(PlaceError)
    await expect(read).rejects.toMatchObject({ kind: "refused", message: said[0] })
    // never read as its line says:  nothing reached its server
    expect(sent).toEqual([])
  })

  test("a production deployment is read only, unless its line says it may be written", () => {
    const places = {
      jobs: { prod: { at: "https://acme.test" }, production: { at: "https://acme.test", readOnly: false } },
      board: { prod: { at: "https://board.acme.test" }, staging: { at: "https://staging.acme.test" } }
    }
    expect(SP.SpellProject.deploymentsIn(places, "prod", PROJECT)).toEqual({
      jobs: { at: "https://acme.test", readOnly: true },
      board: { at: "https://board.acme.test", readOnly: true }
    })
    expect(SP.SpellProject.deploymentsIn(places, "production", PROJECT).jobs).toEqual({
      at: "https://acme.test",
      readOnly: false
    })
    expect(SP.SpellProject.deploymentsIn(places, "staging", PROJECT).board!.readOnly).toBeUndefined()
  })

  test("a deployment's saved answers, under the project's folder:  read when its server doesn't answer", async () => {
    // a port listened on, then closed:  nothing answers there
    const closed = createServer()
    const port = await SRV.listenPreferred(closed)
    await new Promise<void>((done) => closed.close(() => done()))
    const at = `http://127.0.0.1:${port}`
    const lines = program(at)
    const deployments = { board: { dev: { at, fixtures: "saved/dev" } } }
    const { buildDir } = await pageServer(lines, { JOBS_TOKEN: SECRET, SPELL_DEPLOYMENT: "dev" }, deployments)
    mkdirSync(join(buildDir, "saved/dev"), { recursive: true })
    writeFileSync(join(buildDir, "saved/dev/jobs.json"), JSON.stringify([{ id: "j-9", title: "Saved plumber" }]))
    const jobs = await jobsRead(lines)
    expect(jobs.map(({ title }) => title)).toEqual(["Saved plumber"])
  })

  test("a place only its group file gives:  its deployment and saved answers, from the group's folder", async () => {
    const closed = createServer()
    const port = await SRV.listenPreferred(closed)
    await new Promise<void>((done) => closed.close(() => done()))
    const at = `http://127.0.0.1:${port}`
    const lines = program(at)
    // a made-up org and group:  the group file names the saved answers from its own folder
    const spaces = mkdtempSync(join(tmpdir(), "group-places-"))
    closing.push(() => rmSync(spaces, { recursive: true, force: true }))
    const group = join(spaces, "@acme", "tools")
    const folder = join(group, "jobs-board")
    mkdirSync(join(folder, "saved/dev"), { recursive: true })
    writeFileSync(join(folder, SP.PROJECT_FILE), "{ imports: [] }")
    writeFileSync(join(folder, "saved/dev/jobs.json"), JSON.stringify([{ id: "j-7", title: "Group's plumber" }]))
    writeFileSync(
      join(group, SP.GROUP_FILE),
      JSON.stringify({ places: { board: { dev: { at, fixtures: "jobs-board/saved/dev" } } } })
    )
    await pageServer(lines, { JOBS_TOKEN: SECRET, SPELL_DEPLOYMENT: "dev" }, undefined, {
      projectFileOf: () => withGroupDefaults({}, folder),
      projectFolderOf: () => folder
    })
    const jobs = await jobsRead(lines)
    expect(jobs.map(({ title }) => title)).toEqual(["Group's plumber"])
  })

  test("no SPELL_DEPLOYMENT:  production's, when the project file lists one;  else each place as its line says", () => {
    const places = { board: { dev: { at: "https://dev.jobs.test" }, prod: { at: "https://jobs.test" } } }
    expect(SP.SpellProject.deploymentToRun(places, undefined)).toBe("prod")
    expect(SP.SpellProject.deploymentToRun({ board: { production: { at: "https://jobs.test" } } }, undefined)).toBe(
      "production"
    )
    expect(SP.SpellProject.deploymentToRun(places, "dev")).toBe("dev")
    expect(
      SP.SpellProject.deploymentToRun({ board: { dev: { at: "https://dev.jobs.test" } } }, undefined)
    ).toBeUndefined()
    expect(SP.SpellProject.deploymentToRun(undefined, undefined)).toBeUndefined()
  })

  test("no SPELL_DEPLOYMENT:  the page reads production's deployment, its offline paths from its saved answers", async () => {
    const closed = createServer()
    const port = await SRV.listenPreferred(closed)
    await new Promise<void>((done) => closed.close(() => done()))
    const at = `http://127.0.0.1:${port}`
    const lines = program(at)
    const deployments = {
      board: { dev: { at, fixtures: "saved/dev" }, prod: { at, fixtures: "saved/prod", offline: ["/jobs"] } }
    }
    const { buildDir } = await pageServer(lines, { JOBS_TOKEN: SECRET }, deployments)
    for (const env of ["dev", "prod"]) {
      mkdirSync(join(buildDir, `saved/${env}`), { recursive: true })
      writeFileSync(join(buildDir, `saved/${env}/jobs.json`), JSON.stringify([{ id: "j-1", title: `Saved on ${env}` }]))
    }
    const jobs = await jobsRead(lines)
    expect(jobs.map(({ title }) => title)).toEqual(["Saved on prod"])
  })

  // ingest I49
  test("a place that reads its saved answers first:  its line reaches the page server, which never asks its server for what's saved", async () => {
    const { url, sent } = await standIn()
    const [server, ...rest] = program(url)
    const lines = [server!, "\tit reads its saved answers first", ...rest]
    const deployments = { board: { dev: { at: url, fixtures: "saved/dev" } } }
    const { buildDir } = await pageServer(lines, { JOBS_TOKEN: SECRET, SPELL_DEPLOYMENT: "dev" }, deployments)
    const [place] = await new ProjectPlaces({ from: {}, buildDir }).every()
    expect(place).toMatchObject({ name: "board", savedFirst: true })
    mkdirSync(join(buildDir, "saved/dev"), { recursive: true })
    writeFileSync(join(buildDir, "saved/dev/jobs.json"), JSON.stringify([{ id: "j-9", title: "Saved plumber" }]))
    const jobs = await jobsRead(lines)
    expect(jobs.map(({ title }) => title)).toEqual(["Saved plumber"])
    expect(sent).toEqual([])
  })

  // ingest I47
  test("the deployment:  compiled with its project's address;  the page server names the one it picked", async () => {
    const lines = [...program("http://127.0.0.1:1"), "to say where:", "\treturn the deployment"]
    const { compiled, buildDir } = await pageServer(lines, {})
    expect(compiled).toContain(`core.deployment("${PROJECT}")`)
    const places = { board: { dev: { at: "https://dev.jobs.test" }, prod: { at: "https://jobs.test" } } }
    const projectFileOf = async () => ({ places })
    expect(await new ProjectPlaces({ from: {}, buildDir, projectFileOf }).deploymentOf(PROJECT)).toBe("prod")
    const named = new ProjectPlaces({ from: { SPELL_DEPLOYMENT: "dev" }, buildDir, projectFileOf })
    expect(await named.deploymentOf(encodeURIComponent("@spell") + "/test/jobs-board")).toBe("dev")
    const none = async () => ({ places: { board: { dev: { at: "https://dev.jobs.test" } } } })
    expect(await new ProjectPlaces({ from: {}, buildDir, projectFileOf: none }).deploymentOf(PROJECT)).toBe("")
    const unreadable = async () => Promise.reject(new Error("no file"))
    expect(await new ProjectPlaces({ from: {}, buildDir, projectFileOf: unreadable }).deploymentOf(PROJECT)).toBe("")
  })

  test("a token that renews itself:  its line reaches the page server, which says how it is", async () => {
    const { url } = await standIn()
    const lines = [...program(url).slice(0, 2), `\tits token is renewed at "/auth/refresh"`, ...program(url).slice(2)]
    // a sign-in token with ten minutes left, not yet renewed:  expiring
    const claims = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 600 })).toString("base64url")
    const { places } = await pageServer(lines, { JOBS_TOKEN: `e30.${claims}.sig` })
    expect(await places.tokens()).toEqual([
      expect.objectContaining({ project: PROJECT, place: "board", secret: "JOBS_TOKEN", state: "expiring" })
    ])
  })
})
