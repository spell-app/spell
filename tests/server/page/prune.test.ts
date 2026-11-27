import { describe, expect, test } from "vite-plus/test"

import { orphanServers, pruneReport, strayPageServers, type ServerProcess } from "spell/server/page"

const NODE = "/usr/local/bin/node"
const TREES = "/repo/.claude/worktrees"

/** A page server of `root`, as `ps` shows it. */
function pageServer(pid: number, root: string, cwd: string | undefined = root): ServerProcess {
  const command = `${NODE} --import tsx ${root}/src/server/page/cli.ts serve --root ${root} --port 4747`
  return { pid, command, ...(cwd && { cwd }), port: 4747 + pid }
}

/** The editor's vite dev server, of `root`. */
function vite(pid: number, root: string): ServerProcess {
  const command = `${NODE} ${root}/node_modules/vite-plus/bin/vp dev --port 6400${pid} --strictPort`
  return { pid, command, cwd: `${root}/packages/app` }
}

/** The folders that still exist:  `main` and the `live` worktree. */
const EXISTING = new Set(["/repo", `${TREES}/live`, `${TREES}/live/packages/app`])

describe("orphanServers()", () => {
  test("the page and vite servers of a GONE checkout;  never one whose checkout exists", () => {
    const processes = [
      vite(1, `${TREES}/gone`),
      pageServer(2, `${TREES}/gone`),
      pageServer(3, "/repo"),
      pageServer(4, `${TREES}/live`),
      vite(5, `${TREES}/live`),
      { pid: 6, command: `${NODE} ${TREES}/gone/node_modules/.bin/tsc --watch`, cwd: `${TREES}/gone` }
    ]
    const orphans = orphanServers(processes, (path) => EXISTING.has(path))
    expect(orphans.map(({ pid, kind, checkout }) => ({ pid, kind, checkout }))).toEqual([
      { pid: 2, kind: "page", checkout: `${TREES}/gone` },
      { pid: 1, kind: "vite", checkout: `${TREES}/gone` }
    ])
  })

  test("an npm install's page server and epic server, in a project worktree that's gone (repo-split T72)", () => {
    const install = `${TREES}/gone/node_modules/spell`
    const processes = [
      { pid: 7, command: `${NODE} ${install}/dist/epic/cli/epicMain.js hub serve --port 4848` },
      { pid: 8, command: `${NODE} ${install}/dist/server/page/cli.js serve --port 4747` },
      { pid: 9, command: `${NODE} /repo/epic/bin/epic hub serve --port 4848`, cwd: "/repo" }
    ]
    const orphans = orphanServers(processes, (path) => EXISTING.has(path))
    expect(orphans.map(({ pid, kind, checkout }) => ({ pid, kind, checkout }))).toEqual([
      { pid: 8, kind: "page", checkout: `${TREES}/gone` },
      { pid: 7, kind: "epic", checkout: `${TREES}/gone` }
    ])
  })

  test("a server whose working folder still exists is NOT an orphan, whatever its command says", () => {
    const moved = pageServer(1, `${TREES}/gone`, `${TREES}/live`)
    expect(orphanServers([moved], (path) => EXISTING.has(path))).toEqual([])
  })

  test("the checkout comes from the working folder when the command names none", () => {
    const bare = { pid: 1, command: "node node_modules/vite-plus/bin/vp dev", cwd: `${TREES}/gone/packages/app` }
    expect(orphanServers([bare], (path) => EXISTING.has(path))[0]?.checkout).toBe(`${TREES}/gone/packages/app`)
  })
})

describe("pruneReport()", () => {
  test("grouped by checkout, with each server's port when known", () => {
    const orphans = orphanServers([pageServer(2, `${TREES}/gone`), vite(1, `${TREES}/gone`)], () => false)
    expect(pruneReport(orphans, { dryRun: true }).split("\n")).toEqual([
      "would stop 2 servers of 1 removed checkout:",
      `  ${TREES}/gone`,
      "    page  pid 2  port 4749",
      "    vite  pid 1"
    ])
    expect(pruneReport([])).toBe("no servers left by removed checkouts")
  })
})

describe("strayPageServers() (epic `epic-engine` I503)", () => {
  const main = "/repo"
  /** a page server of `main` that answers nobody:  stopped, and never ended */
  const stray = (pid: number): ServerProcess => ({ ...pageServer(pid, main), port: undefined })
  const live = { ...pageServer(40479, main), port: 4747 }

  test("every page server of the kit but the running one and the one on its port;  never another checkout's", () => {
    const processes = [
      live,
      stray(4991),
      stray(11173),
      pageServer(3, `${TREES}/live`),
      vite(5, main),
      // a project's spaces, served by the kit:  a pid file and port of its own
      { pid: 6, command: `${live.command} --spaces /work/app/spaces`, cwd: main }
    ]
    const strays = strayPageServers(processes, { root: main, running: 40479, port: 4747, starting: false })
    expect(strays.map(({ pid }) => pid)).toEqual([4991, 11173])
  })

  test("the server on the port is kept though the pid file names another, and the pid file's though it's elsewhere", () => {
    const named = { ...pageServer(7, main), port: 52841 }
    const strays = strayPageServers([live, named, stray(8)], { root: main, running: 7, port: 4747, starting: false })
    expect(strays.map(({ pid }) => pid)).toEqual([8])
  })

  test("none while a start is under way:  the server it brings up isn't on the port yet", () => {
    expect(strayPageServers([live, stray(9)], { root: main, running: 40479, port: 4747, starting: true })).toEqual([])
  })

  test("the kit's root as given or with a trailing slash:  the same kit", () => {
    const strays = strayPageServers([live, stray(10)], { root: "/repo/", running: 40479, port: 4747, starting: false })
    expect(strays.map(({ pid }) => pid)).toEqual([10])
  })
})
