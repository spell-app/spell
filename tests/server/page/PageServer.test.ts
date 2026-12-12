import { spawn } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { stripVTControlCharacters } from "node:util"
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test"

import { SRV } from "spell/server"
import {
  DEFAULT_PORT,
  PageServer,
  componentSetPath,
  componentSetSitePath,
  componentSets,
  engineRoutePath,
  engineRoutes,
  findById,
  folderUrl,
  portFor,
  replaceById,
  SERVER_REPORTS_API,
  urlPathOf,
  withWorktreeLoads
} from "spell/server/page"
import { fakeMainCheckout, fakeWorktree } from "spell/server/test/checkouts"
import { ask, serveHandler } from "spell/server/test/serve"

/**
 * Component sets and engine routes, as the repo root's `package.json` names them (`"pageServer"`):
 * the server knows them only from its settings.
 */
const SERVED = {
  componentSets: {
    ui: { name: "Spell UI", dir: "packages/ui/docs", assets: "packages/ui/site/_assets", sitePage: "index.html" },
    epics: { name: "Epic UI", dir: "epic/src/docs", assets: "packages/ui/site/_assets" },
    app: { name: "App UI", dir: "packages/app/docs", assets: "packages/ui/site/_assets" },
    brand: { name: "Brand", dir: "packages/brand/docs", assets: "packages/ui/site/_assets" }
  },
  engineRoutes: {
    "/_epic/assets/": "epic/src/tools/_assets",
    "/_epic/pack/": "epic/src/components/__pack",
    "/templates/": "epic/templates"
  }
}

/** A page whose formatting an edit must keep, byte for byte. */
const PAGE = `<!doctype html>
<html>
  <head><title>T</title></head>
  <body>
    <section id="one" class="s2">
      <p>One   <b>bold</b></p>
    </section>
    <SECTION id='two'>Two</SECTION>
    <p id="dup">a</p><p id="dup">b</p>
    <template><div id="in-template">t</div></template>
    <img id="void" src="x.png">
  </body>
</html>
`

describe("withWorktreeLoads()", () => {
  const SETS = ["/components/ui", "/components/epics"]

  it("lays root-path loads of a set under the address:  src, source, poster, a <link>'s href", () => {
    const page = [
      `<link rel="stylesheet" href="/components/ui/_assets/site.css" />`,
      `<script type="module" src="/components/epics/_assets/site.js"></script>`,
      `<img src="/components/ui/images/x.png" title="a > b"><video poster="/components/ui/p.png"></video>`,
      `<ui-components source="/components/ui/x.pack.js"></ui-components>`
    ].join("\n")
    expect(withWorktreeLoads(page, "/worktrees/w", SETS)).toBe(
      page.replaceAll("/components/", "/worktrees/w/components/")
    )
  })

  it("leaves links, other addresses, relative loads and script / style text as they are", () => {
    const page = [
      `<a href="/components/ui/ui-button.html">b</a>`,
      `<script src="/_epic/assets/spell-comments.js"></script><script src="_assets/site.js"></script>`,
      `<img src="/components/uix/x.png"><img src="/components/ui">`,
      `<script type="text/plain"><img src="/components/ui/x.png"></script>`,
      `<style>a { background: url("/components/ui/x.png") }</style>`
    ].join("\n")
    expect(withWorktreeLoads(page, "/worktrees/w", SETS)).toBe(page)
    expect(withWorktreeLoads(`<img src="/components/ui/x.png">`, "/worktrees/w", [])).toBe(
      `<img src="/components/ui/x.png">`
    )
  })
})

describe("portFor()", () => {
  const scratch = mkdtempSync(join(tmpdir(), "page-port-"))
  const main = fakeMainCheckout(join(scratch, "main"))
  const worktree = fakeWorktree(main, join(scratch, "worktrees", "language"))
  afterAll(() => rmSync(scratch, { recursive: true, force: true }))

  it("keeps DEFAULT_PORT for the main checkout:  it's main's", () => {
    expect(portFor(main, DEFAULT_PORT)).toBe(DEFAULT_PORT)
  })

  it("never gives a worktree DEFAULT_PORT:  any free one (0) instead (epic-engine I276)", () => {
    expect(portFor(worktree, DEFAULT_PORT)).toBe(0)
  })

  it("keeps any other port asked for, in a worktree too", () => {
    expect(portFor(worktree, 5123)).toBe(5123)
    expect(portFor(main, 0)).toBe(0)
  })
})

// epic `epic-engine` I332:  main's server, finding 4747 taken, started on 59931, and the side bar lost it
describe("PageServer.start():  its port, or no start", () => {
  it("throws when its port is taken, and never takes another", async () => {
    const root = mkdtempSync(join(tmpdir(), "page-taken-"))
    const holder = await serveHandler(new SRV.Router().handle)
    try {
      const port = Number(new URL(holder.base).port)
      await expect(new PageServer({ root }).start({ port, routes: false, pidFile: false })).rejects.toThrow(
        new RegExp(`port ${port} is taken`)
      )
      expect(existsSync(join(root, ".spell-server.json"))).toBe(false)
    } finally {
      await holder.close()
      rmSync(root, { recursive: true, force: true })
    }
  })
})

// epic `epic-engine` I362:  the builds took the processor from the start it was waiting for
describe("PageServer.start():  answers before it builds", () => {
  it("begins the bundles' build only once it listens", async () => {
    const root = mkdtempSync(join(tmpdir(), "page-start-"))
    writeFileSync(join(root, "package.json"), JSON.stringify({ pageServer: { watch: [] } }))
    const server = new PageServer({ root })
    let portThen = 0
    vi.spyOn(server.bundles, "start").mockImplementation(() => {
      portThen = server.info.port
      return server.bundles
    })
    vi.spyOn(server.bundles, "watch").mockReturnValue(server.bundles)
    try {
      const port = await SRV.freePort()
      await server.start({ port, pidFile: false })
      expect(portThen).toBe(port)
    } finally {
      await server.stop()
      rmSync(root, { recursive: true, force: true })
    }
  })
})

// epic `epic-engine` I515:  a route module that failed to load left every `/api` call a bare 404
describe("PageServer.start():  a route module that fails to load", () => {
  it("answers the /api calls nothing else answers with a 503 naming it", async () => {
    const root = mkdtempSync(join(tmpdir(), "page-bad-routes-"))
    writeFileSync(join(root, "package.json"), JSON.stringify({ pageServer: { watch: [], routes: ["bad.mjs"] } }))
    writeFileSync(join(root, "bad.mjs"), `import "./missing-module.mjs"\nexport default { setup() {} }\n`)
    const server = new PageServer({ root })
    vi.spyOn(server.bundles, "start").mockReturnValue(server.bundles)
    vi.spyOn(server.bundles, "watch").mockReturnValue(server.bundles)
    vi.spyOn(server.log, "error").mockImplementation(() => server.log)
    try {
      await server.start({ port: 0, pidFile: false })
      expect(server.failedRoutes.map(({ path }) => path)).toEqual(["bad.mjs"])
      const response = await fetch(`http://127.0.0.1:${server.info.port}/api/projects/list/@spell/examples`)
      expect(response.status).toBe(503)
      const { error } = (await response.json()) as { error: string }
      expect(error).toMatch(/bad\.mjs:.*missing-module/)
      // its own routes still answer
      expect((await fetch(`http://127.0.0.1:${server.info.port}/api/server`)).status).toBe(200)
    } finally {
      await server.stop()
      rmSync(root, { recursive: true, force: true })
    }
  })
})

// epic `epic-engine` I362:  a start's failure read "page server didn't start (Node.js v24.21.0)"
describe("spell server start, when it can't", () => {
  it("says why on its last line, which is all its callers show", async () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), "page-start-fails-")))
    writeFileSync(join(root, "repos.json5"), "{}")
    const holder = await serveHandler(new SRV.Router().handle)
    try {
      const port = new URL(holder.base).port
      const cli = join(import.meta.dirname, "../../../src/server/page/cli.ts")
      const tsconfig = join(import.meta.dirname, "../../../tsconfig.node.json")
      const child = spawn(
        process.execPath,
        ["--import", "spell/toolchain/tsx", cli, "start", "--root", root, "--port", port],
        {
          env: { ...process.env, TSX_TSCONFIG_PATH: tsconfig },
          stdio: ["ignore", "ignore", "pipe"]
        }
      )
      let said = ""
      child.stderr!.on("data", (chunk: Buffer) => (said += chunk.toString()))
      const code = await new Promise((done) => child.once("close", done))
      expect(code).toBe(1)
      expect(said.trim().split("\n").at(-1)).toMatch(/must listen on port \d+/)
    } finally {
      await holder.close()
      rmSync(root, { recursive: true, force: true })
    }
  }, 30_000)
})

describe("PageServer with a certificate (epic solid-2-final P14)", () => {
  /** a certificate in each state, its programs stand-ins:  only `state` and `tls` are read */
  const certificateIn = (state: SRV.CertificateState) =>
    ({ state, tls: state === "ready" ? { key: "KEY", cert: "CERT" } : undefined }) as SRV.LocalCertificate

  it("takes the certificate only once it's ready;  else says why, in a line for its log", () => {
    expect(PageServer.certificateFor(certificateIn("ready"), {})).toEqual({ tls: { key: "KEY", cert: "CERT" } })
    expect(PageServer.certificateFor(certificateIn("untrusted"), {}).why).toMatch(/spell server certificate/)
    expect(PageServer.certificateFor(certificateIn("no-mkcert"), {}).why).toMatch(/brew install mkcert/)
  })

  it("never in tests, CI, or with SPELL_HTTPS=0:  plain HTTP, saying nothing", () => {
    for (const env of [{ VITEST: "true" }, { CI: "true" }, { SPELL_HTTPS: "0" }])
      expect(PageServer.certificateFor(certificateIn("ready"), env)).toEqual({})
  })

  it("without one, says no HTTPS address:  as before", async () => {
    const root = mkdtempSync(join(tmpdir(), "page-plain-"))
    const server = await new PageServer({ root }).start({ port: 0, routes: false, pidFile: false })
    try {
      expect(server.info.https).toBeUndefined()
      expect(server.web.secureUrl).toBeUndefined()
    } finally {
      await server.stop()
      rmSync(root, { recursive: true, force: true })
    }
  })
})

describe("PageServer.codeFor()", () => {
  const scratch = mkdtempSync(join(tmpdir(), "page-code-"))
  afterAll(() => rmSync(scratch, { recursive: true, force: true }))

  /** A kit at `root` with its own page server code, installed or not. */
  function kitWithCode(root: string, installed: boolean) {
    mkdirSync(join(root, "src/server/page"), { recursive: true })
    writeFileSync(join(root, "src/server/page/cli.ts"), "")
    if (installed) mkdirSync(join(root, "node_modules/tsx"), { recursive: true })
    return root
  }

  it("runs an installed kit's OWN code, never the caller's (epic-engine I287)", () => {
    const root = kitWithCode(join(scratch, "main"), true)
    expect(PageServer.codeFor(root)).toEqual({
      cli: join(root, "src/server/page/cli.ts"),
      source: join(root, "src/server"),
      tsconfig: join(root, "tsconfig.node.json")
    })
    expect(PageServer.foreignCodeFor(root)).toBe(join(root, "src/server/page/cli.ts"))
  })

  it("runs this code for a kit not installed yet, or one with no page server of its own", () => {
    const fresh = kitWithCode(join(scratch, "fresh"), false)
    const bare = join(scratch, "bare")
    mkdirSync(bare)
    for (const root of [fresh, bare]) {
      expect(PageServer.codeFor(root).cli).toMatch(/src\/server\/page\/cli\.ts$/)
      expect(PageServer.codeFor(root).cli.startsWith(root)).toBe(false)
      expect(PageServer.foreignCodeFor(root)).toBeUndefined()
    }
  })

  it("refuses a kit whose node_modules are another checkout's, saying to run yarn install there (epic-engine I502)", () => {
    const other = kitWithCode(join(scratch, "other"), true)
    symlinkSync("..", join(other, "node_modules/spell"))
    const mixed = kitWithCode(join(scratch, "mixed"), false)
    symlinkSync(join(other, "node_modules"), join(mixed, "node_modules"))
    for (const code of [undefined, mixed, other]) {
      expect(() => PageServer.refuseMixedCode(mixed, code)).toThrow(SRV.HttpError)
      expect(() => PageServer.refuseMixedCode(mixed, code)).toThrow(`points to another copy, ${realpathSync(other)}`)
    }
    expect(() => PageServer.refuseMixedCode(mixed)).toThrow(`type  yarn install  in a terminal in ${mixed}`)
  })

  it("refuses to serve a kit with another checkout's code, though its own packages are its own", () => {
    const own = kitWithCode(join(scratch, "own"), true)
    symlinkSync("..", join(own, "node_modules/spell"))
    const elsewhere = join(scratch, "elsewhere")
    expect(() => PageServer.refuseMixedCode(own, elsewhere)).toThrow(`another copy, ${elsewhere}`)
    expect(() => PageServer.refuseMixedCode(own, own)).not.toThrow()
    expect(() => PageServer.refuseMixedCode(own)).not.toThrow()
  })

  it("lets a kit not installed yet, or a folder that isn't a kit, be served by any code", () => {
    const fresh = kitWithCode(join(scratch, "fresh-mixed"), false)
    const project = join(scratch, "project")
    mkdirSync(join(project, "node_modules"), { recursive: true })
    symlinkSync(scratch, join(project, "node_modules/spell"))
    for (const root of [fresh, project]) expect(() => PageServer.refuseMixedCode(root, scratch)).not.toThrow()
  })
})

describe("replaceById()", () => {
  it("replaces one element, keeping every other byte", () => {
    const next = replaceById(PAGE, "one", `<section id="one">NEW</section>`)
    const start = PAGE.indexOf(`<section id="one"`)
    const end = PAGE.indexOf("</section>") + "</section>".length
    expect(next).toBe(PAGE.slice(0, start) + `<section id="one">NEW</section>` + PAGE.slice(end))
  })

  it("replaces content only, with `inner`", () => {
    expect(replaceById(PAGE, "two", "2", true)).toContain("<SECTION id='two'>2</SECTION>")
  })

  it("finds a parent by tag, through a child's id", () => {
    const next = replaceById(PAGE, "two", "<section>S</section>", false, "body")
    expect(next).toMatch(/<html>\n  <head><title>T<\/title><\/head>\n  <section>S<\/section>\n<\/html>\n$/)
    expect(() => findById(PAGE, "two", "article")).toThrow(/no <article>/)
  })

  it("finds inside templates;  refuses missing, duplicate and end-tag-less inner", () => {
    expect(PAGE.slice(findById(PAGE, "in-template").start)).toMatch(/^<div id="in-template">/)
    expect(() => findById(PAGE, "nope")).toThrow(/no element/)
    expect(() => findById(PAGE, "dup")).toThrow(/2 elements/)
    expect(() => replaceById(PAGE, "void", "x", true)).toThrow(/no end tag/)
    expect(replaceById(PAGE, "void", `<img id="void" src="y.png">`)).toContain(`src="y.png"`)
  })
})

describe("liveClientScript()", () => {
  it("is a valid classic script", () => {
    // oxlint-disable-next-line no-implied-eval -- parsing (never running) the script is the test
    expect(() => new Function(SRV.liveClientScript())).not.toThrow()
  })
})

describe("PageServer", () => {
  const root = mkdtempSync(join(tmpdir(), "srv-page-"))
  const page = join(root, "docs", "page.html")
  // the epic engine:  spell-epic beside the checkout, linked in at its root as `epic` (epic `epic-eject` I5)
  const engine = `${root}-engine`
  let server: PageServer
  let port: number

  beforeAll(async () => {
    mkdirSync(join(root, "docs"))
    mkdirSync(join(engine, "src", "docs"), { recursive: true })
    symlinkSync(engine, join(root, "epic"))
    // Spell UI's set:  its pages (`packages/ui/docs/`) and its site bundle (`packages/ui/site/_assets/`)
    mkdirSync(join(root, "packages", "ui", "docs", "__data"), { recursive: true })
    mkdirSync(join(root, "packages", "ui", "site", "_assets"), { recursive: true })
    writeFileSync(join(root, "packages", "ui", "docs", "ui-button.html"), "<!doctype html><head></head><p>UI</p>\n")
    writeFileSync(join(root, "packages", "ui", "docs", "index.html"), "<!doctype html><head></head><p>Site</p>\n")
    writeFileSync(join(root, "packages", "ui", "docs", "__data", "components.json5"), `{"from":"ui"}\n`)
    writeFileSync(join(root, "packages", "ui", "site", "_assets", "site.js"), "export {}\n")
    // a page with no `</body>`
    mkdirSync(join(root, "brand"), { recursive: true })
    writeFileSync(join(root, "brand", "index.html"), "<!doctype html><head></head><p>Brand</p>\n")
    // a folder outside `writable`
    mkdirSync(join(root, "other"), { recursive: true })
    writeFileSync(join(root, "other", "button.html"), "<!doctype html><head></head><p>other</p>\n")
    // a built page script, and one not built:  only the first is added (`pageScripts`)
    mkdirSync(join(root, "build"), { recursive: true })
    writeFileSync(join(root, "build", "colours.js"), "export {}\n")
    const pageScripts = [
      { src: "/colours.js", file: "build/colours.js", skip: ["/components/"] },
      { src: "/unbuilt.js", file: "build/unbuilt.js" }
    ]
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({ pageServer: { watch: ["docs"], writable: ["docs"], pageScripts, ...SERVED } })
    )
    writeFileSync(page, PAGE)
    server = await new PageServer({ root }).start({ port: 0, routes: false })
    port = server.info.port
  })

  afterAll(async () => {
    await server.stop()
    rmSync(root, { recursive: true, force: true })
    rmSync(engine, { recursive: true, force: true })
  })

  /** the page's `window.SPELL_SERVER`, as served */
  async function config(): Promise<SRV.ServerConfig> {
    const answer = await ask(port, "GET", "/docs/page.html")
    return JSON.parse(/window\.SPELL_SERVER = (.*?)<\/script>/.exec(answer.text)![1]!) as SRV.ServerConfig
  }

  /** headers for a write */
  function writeHeaders(etag: string, type = "application/json") {
    return { "content-type": type, "x-server-token": server.web.guard.token, "if-match": etag }
  }

  it("writes its pid file and answers its info at /api/server", async () => {
    expect(JSON.parse(readFileSync(join(root, ".spell-server.json"), "utf8"))).toMatchObject({ port, root })
    expect(JSON.parse((await ask(port, "GET", "/api/server")).text)).toMatchObject({ pid: process.pid, root })
    expect(await server.pidFile.status()).toMatchObject({ port, base: `http://127.0.0.1:${port}` })
  })

  it("answers nothing at the old /_server/ calls:  no redirect, no alias", async () => {
    for (const old of ["/_server/ping", "/_server/page?path=/docs/page.html", "/_server/live.js", "/_server/epics"])
      expect((await ask(port, "GET", old)).status, old).toBe(404)
  })

  it("injects SPELL_SERVER and the live client into pages", async () => {
    const answer = await ask(port, "GET", "/docs/page.html")
    expect(answer.text).toContain(`<script src="/api/server/live.js" defer></script>`)
    const served = await config()
    // `source`:  the file on disk, what the site header's "open in VS Code" opens (epic `epic-engine` I42)
    expect(served).toMatchObject({ port, file: "/docs/page.html", source: page, token: server.web.guard.token })
    expect(served.etag).toBe(answer.headers.etag)
  })

  it("adds its settings' page scripts before `</body>`:  only those built, never on pages they skip", async () => {
    const tag = `<script type="module" src="/colours.js" data-spell-page-script></script>`
    const answer = await ask(port, "GET", "/docs/page.html")
    expect(answer.text).toContain(`${tag}\n</body>`)
    expect(answer.text).not.toContain("/unbuilt.js")
    // a component set's page:  skipped (`/components/`)
    expect((await ask(port, "GET", "/components/ui/ui-button.html")).text).not.toContain(tag)
    // a page with no `</body>`:  at its end
    expect((await ask(port, "GET", "/brand/index.html")).text.trimEnd().endsWith(tag)).toBe(true)
  })

  it("tells pages what route modules add (`addPageConfig()`), as each page is served", async () => {
    let flying = false
    server.addPageConfig(() => (flying ? { airplane: true } : {}))
    expect((await config()).airplane).toBeUndefined()
    flying = true
    expect((await config()).airplane).toBe(true)
    flying = false
  })

  it("sends / to the home page", async () => {
    const answer = await ask(port, "GET", "/")
    expect(answer.status).toBe(302)
    expect(answer.headers.location).toBe("/pages/index.html")
  })

  it("serves Spell UI's docs at /components/ui/:  its package's docs/, live;  its site bundle laid over at _assets/", async () => {
    const page = await ask(port, "GET", "/components/ui/ui-button.html")
    expect(page.status).toBe(200)
    expect(page.text).toContain("<p>UI</p>")
    expect(page.text).toContain(`<script src="/api/server/live.js" defer></script>`)
    expect(page.text).toContain(SRV.FAVICON_LINKS)
    const served = JSON.parse(/window\.SPELL_SERVER = (.*?)<\/script>/.exec(page.text)![1]!) as SRV.ServerConfig
    // the page's file, through the overlay:  what the page editor and comments act on
    expect(served.file).toBe("/packages/ui/docs/ui-button.html")
    const script = await ask(port, "GET", "/components/ui/_assets/site.js")
    expect(script.status).toBe(200)
    expect(script.headers["content-type"]).toMatch(/javascript/)
    expect(script.text).toBe("export {}\n")
    expect((await ask(port, "GET", "/components/ui/__data/components.json5")).text).toBe(`{"from":"ui"}\n`)
    expect((await ask(port, "GET", "/components/ui")).status).toBe(302)
    expect((await ask(port, "GET", "/components/ui/missing.html")).status).toBe(404)
    expect((await ask(port, "GET", "/components/ui/_assets/missing.js")).status).toBe(404)
  })

  it("answers a Spell site's addresses with its page (`sitePage`):  never a file, a picture or a set without one", async () => {
    for (const address of ["/components/ui/button/api", "/components/ui/getting-started", "/components/ui/"])
      expect((await ask(port, "GET", address)).text, address).toContain("<p>Site</p>")
    expect((await ask(port, "GET", "/components/ui/ui-button.html")).text).toContain("<p>UI</p>")
    expect((await ask(port, "GET", "/components/ui/images/missing.png")).status).toBe(404)
    expect((await ask(port, "GET", "/components/ui/__data/missing")).status).toBe(404)
    expect((await ask(port, "GET", "/components/epics/epic-item")).status).toBe(404)
    expect(componentSetSitePath("/worktrees/w/components/ui/button", server.componentSets)).toBe(
      "/worktrees/w/packages/ui/docs/index.html"
    )
  })

  it("serves every other set at /components/<set>/:  its docs/, with Spell UI's site bundle as _assets/", async () => {
    // Epic UI's:  spell-epic's, through the checkout's link
    const set = join(engine, "src", "docs")
    mkdirSync(join(set, "__data"), { recursive: true })
    writeFileSync(join(set, "index.html"), "<!doctype html><head></head><p>Epic UI</p>\n")
    writeFileSync(join(set, "epic-item.html"), "<!doctype html><head></head><p>item</p>\n")
    writeFileSync(join(set, "__data", "components.json5"), `{"from":"epics"}\n`)
    const home = await ask(port, "GET", "/components/epics/")
    expect(home.status).toBe(200)
    expect(home.text).toContain("<p>Epic UI</p>")
    expect(home.text).toContain(`<script src="/api/server/live.js" defer></script>`)
    expect((await ask(port, "GET", "/components/epics/epic-item.html")).text).toContain("<p>item</p>")
    expect((await ask(port, "GET", "/components/epics/__data/components.json5")).text).toBe(`{"from":"epics"}\n`)
    // the bundle is Spell UI's site bundle, one for every set
    expect((await ask(port, "GET", "/components/epics/_assets/site.js")).text).toBe("export {}\n")
    expect((await ask(port, "GET", "/components/epics/missing.html")).status).toBe(404)
    // its address without the slash:  with it, so its pages' relative links resolve
    const bare = await ask(port, "GET", "/components/epics")
    expect(bare.status).toBe(302)
    expect(bare.headers.location).toBe("/components/epics/")
    // its long address is a plain folder:  no redirect (Q30)
    expect((await ask(port, "GET", "/epic/src/docs/index.html")).status).toBe(200)
    expect(componentSetPath("/components/app/spell-viewer.html", server.componentSets)).toBe(
      "/packages/app/docs/spell-viewer.html"
    )
    expect(componentSetPath("/components/brand/brand-logo.html", server.componentSets)).toBe(
      "/packages/brand/docs/brand-logo.html"
    )
    expect(componentSetPath("/worktrees/w/components/epics/_assets/site.js", server.componentSets)).toBe(
      "/worktrees/w/packages/ui/site/_assets/site.js"
    )
    expect(componentSetPath("/worktrees/w/components/ui/_assets/site.js", server.componentSets)).toBe(
      "/worktrees/w/packages/ui/site/_assets/site.js"
    )
    expect(componentSetPath("/worktrees/w/components/epics/x.html", server.componentSets)).toBe(
      "/worktrees/w/epic/src/docs/x.html"
    )
    expect(componentSetPath("/components/epics", server.componentSets)).toBeUndefined()
    expect(componentSetPath("/components/nope/x.html", server.componentSets)).toBeUndefined()
  })

  it("serves a worktree's component set from the worktree, at /worktrees/<w>/components/<set>/", async () => {
    // where epics' route module says the worktrees are
    server.serveWorktrees(join(root, ".claude", "worktrees"))
    expect(server.info.worktrees).toBe(join(root, ".claude", "worktrees"))
    const worktree = join(root, ".claude", "worktrees", "w")
    mkdirSync(join(worktree, "epic", "src", "docs"), { recursive: true })
    mkdirSync(join(worktree, "packages", "ui", "site", "_assets"), { recursive: true })
    writeFileSync(join(worktree, "epic", "src", "docs", "index.html"), "<!doctype html><head></head><p>W</p>\n")
    writeFileSync(join(worktree, "packages", "ui", "site", "_assets", "site.js"), "// w\n")
    expect((await ask(port, "GET", "/worktrees/w/components/epics/")).text).toContain("<p>W</p>")
    expect((await ask(port, "GET", "/worktrees/w/components/epics/_assets/site.js")).text).toBe("// w\n")
    // and pages are told the folder, and the URL path live reload reports its files under (`SRV.servedPath()`)
    expect(await config()).toMatchObject({
      worktrees: join(root, ".claude", "worktrees"),
      worktreesPath: "/.claude/worktrees/"
    })
  })

  // epic `epic-engine` r35:  a worktree page whose head said `/components/ui/_assets/site.js` loaded MAIN's bundle
  it("lays a worktree page's root-path loads of a set under its address:  it loads the worktree's own bundle", async () => {
    const worktree = join(root, ".claude", "worktrees", "w")
    mkdirSync(join(worktree, "packages", "ui", "docs"), { recursive: true })
    const head = `<link rel="stylesheet" href="/components/ui/_assets/site.css" /><script type="module" src="/components/ui/_assets/site.js"></script>`
    writeFileSync(
      join(worktree, "packages", "ui", "docs", "ui-new.html"),
      `<!doctype html><head>${head}</head><p>new</p>\n`
    )
    writeFileSync(join(worktree, "packages", "ui", "site", "_assets", "site.js"), "// w\n")
    const page = (await ask(port, "GET", "/worktrees/w/components/ui/ui-new.html")).text
    expect(page).toContain(`<link rel="stylesheet" href="/worktrees/w/components/ui/_assets/site.css" />`)
    expect(page).toContain(`<script type="module" src="/worktrees/w/components/ui/_assets/site.js"></script>`)
    // which is the worktree's
    expect((await ask(port, "GET", "/worktrees/w/components/ui/_assets/site.js")).text).toBe("// w\n")
  })

  // a worktree's epic page too, since epic `epic-engine` P54:  its committed generated files are rebuilt there
  it("starts a worktree's bundles' build at its first request, a page of any kind (worktreeBuildFor())", () => {
    const worktree = join(root, ".claude", "worktrees", "w")
    // not a checkout yet:  nothing to build
    expect(server.worktreeBuildFor("/worktrees/w/components/ui/x.html")).toBeUndefined()
    writeFileSync(join(worktree, "package.json"), "{}\n")
    const build = server.worktreeBuildFor("/worktrees/w/components/ui/_assets/site.js")
    expect(build?.root).toBe(worktree)
    // one per worktree, from any of its pages
    expect(server.worktreeBuildFor("/worktrees/w/components/epics/x.html")).toBe(build)
    expect(server.worktreeBuildFor("/worktrees/w/epics/x/x.plan.html")).toBe(build)
    // not a worktree's address
    expect(server.worktreeBuildFor("/components/ui/x.html")).toBeUndefined()
    expect(server.worktreeBuildFor("/worktrees/../components/ui/x.html")).toBeUndefined()
    expect(server.worktreeBuildFor("/worktrees/nope/components/ui/x.html")).toBeUndefined()
    rmSync(join(worktree, "package.json"))
  })

  // epic `epic-engine` P54:  a page whose root catalog is stale tells its server, which checks its checkout's bundles
  it("takes a page's stale catalog report:  with the write token;  the worktree's build checked again", async () => {
    const worktree = join(root, ".claude", "worktrees", "w")
    writeFileSync(join(worktree, "package.json"), "{}\n")
    const page = (await ask(port, "GET", "/docs/page.html")).text
    expect(page).toContain('"staleReport":"/api/server/stale"')
    const body = JSON.stringify({ path: "/worktrees/w/epics/x/x.plan.html", tag: "ui-menu", missing: ["choose"] })
    const headers = { "content-type": "application/json", "x-server-token": server.web.guard.token }
    expect(
      (await ask(port, "POST", "/api/server/stale", { headers: { "content-type": "application/json" }, body })).status
    ).toBe(403)
    const build = server.worktreeBuildFor("/worktrees/w/epics/x/x.plan.html")!
    let checks = 0
    build.checkAgain = () => void checks++
    const logs: string[] = []
    const info = console.info
    console.info = (line: string) => void logs.push(stripVTControlCharacters(line))
    try {
      const answer = await ask(port, "POST", "/api/server/stale", { headers, body })
      expect(answer.status).toBe(200)
      expect(JSON.parse(answer.text)).toEqual({ checking: true })
    } finally {
      console.info = info
    }
    expect(checks).toBe(1)
    expect(logs).toContain(
      "bundles:  /worktrees/w/epics/x/x.plan.html found its catalog stale, at <ui-menu> (no choose):  checking again"
    )
    rmSync(join(worktree, "package.json"))
  })

  // epic `epic-eject` J28:  worktrees beside the repo, and those left in the old place, at the same URLs
  it("serves worktrees from several folders:  the first that has <w>;  each page told its own folder", async () => {
    // a checkout of its own:  stopping a second server here would take the first's pid file (same pid)
    const main = mkdtempSync(join(tmpdir(), "srv-places-"))
    mkdirSync(join(main, "docs"))
    writeFileSync(join(main, "docs", "page.html"), PAGE)
    const beside = `${main}.worktrees`
    const old = join(main, ".claude", "worktrees")
    const pageIn = (folder: string, name: string, text: string) => {
      mkdirSync(join(folder, name, "docs"), { recursive: true })
      writeFileSync(join(folder, name, "docs", "page.html"), `<!doctype html><head></head><p>${text}</p>\n`)
    }
    pageIn(beside, "moved", "beside")
    pageIn(beside, "both", "beside")
    pageIn(old, "both", "old")
    pageIn(old, "stayed", "old")
    const several = await new PageServer({ root: main }).start({
      port: 0,
      routes: false,
      pidFile: false
    })
    try {
      several.serveWorktrees(beside, old).serveWorktrees(old)
      expect(several.info).toMatchObject({ worktrees: beside, worktreesFolders: [beside, old] })
      const at = several.info.port
      const served = async (path: string) => {
        const answer = await ask(at, "GET", path)
        const told = JSON.parse(/window\.SPELL_SERVER = (.*?)<\/script>/.exec(answer.text)![1]!) as SRV.ServerConfig
        return { text: /<p>(.*?)<\/p>/.exec(answer.text)?.[1], ...told }
      }
      expect(await served("/worktrees/moved/docs/page.html")).toMatchObject({
        text: "beside",
        worktree: "moved",
        worktrees: beside,
        worktreesPath: urlPathOf(main, beside)
      })
      expect(await served("/worktrees/stayed/docs/page.html")).toMatchObject({
        text: "old",
        worktree: "stayed",
        worktrees: old,
        worktreesPath: "/.claude/worktrees/"
      })
      // a worktree in both places:  the first folder's
      expect((await served("/worktrees/both/docs/page.html")).text).toBe("beside")
      // a page of the main checkout:  the first folder
      expect(await served("/docs/page.html")).toMatchObject({ worktrees: beside })
      expect((await ask(at, "GET", "/worktrees/nowhere/docs/page.html")).status).toBe(404)
    } finally {
      await several.stop()
      for (const dir of [main, beside]) rmSync(dir, { recursive: true, force: true })
    }
  })

  // epic `epic-eject` P12:  the epic repo with no link at the checkout's root
  it("serves the epic folder at / after the checkout, and under every worktree's address (serveContent())", async () => {
    // a checkout of its own, with no links:  its epic folder and worktrees beside it
    const main = mkdtempSync(join(tmpdir(), "srv-content-"))
    const content = `${main}.epics`
    const worktrees = `${main}.worktrees`
    const put = (file: string, text: string) => {
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, text)
    }
    const plan = join(content, "epics", "x", "x.plan.html")
    put(plan, "<!doctype html><head></head><p id=p>plan</p>\n")
    put(join(content, "brand", "index.html"), "<!doctype html><head></head><p>content brand</p>\n")
    put(join(main, "brand", "index.html"), "<!doctype html><head></head><p>checkout brand</p>\n")
    put(join(main, "other", "page.html"), "<!doctype html><head></head><p>other</p>\n")
    put(join(worktrees, "w", "epics", "own.html"), "<!doctype html><head></head><p>own</p>\n")
    put(join(main, "package.json"), JSON.stringify({ pageServer: { writable: ["epics", "guides"] } }))
    const served = await new PageServer({ root: main }).start({
      port: 0,
      routes: false,
      pidFile: false
    })
    try {
      const at = served.info.port
      const told = async (path: string) => {
        const answer = await ask(at, "GET", path)
        expect(answer.status, path).toBe(200)
        const config = JSON.parse(/window\.SPELL_SERVER = (.*?)<\/script>/.exec(answer.text)![1]!) as SRV.ServerConfig
        return { text: /<p[^>]*>(.*?)<\/p>/.exec(answer.text)?.[1], ...config }
      }
      expect((await ask(at, "GET", "/epics/x/x.plan.html")).status).toBe(404)
      // the epic folder first, then the worktrees:  either order;  a second call with it changes nothing
      const context = served.routeContext()
      context.serveContent!(content)
      context.serveContent!(content)
      served.serveWorktrees(worktrees)
      expect(() => served.serveContent(worktrees)).toThrow(/already serving/)
      expect(JSON.parse((await ask(at, "GET", "/api/server")).text)).toMatchObject({ contentFolder: content })

      // its pages, told their path in it:  what the page editor saves and live reload reports;
      // and the file itself, in the epic folder, not the checkout (`source`, epic `epic-engine` I42)
      expect(await told("/epics/x/x.plan.html")).toMatchObject({
        text: "plan",
        file: "/epics/x/x.plan.html",
        source: plan
      })
      // the checkout first
      expect((await told("/brand/index.html")).text).toBe("checkout brand")
      // under a worktree's address, after its own files, with ITS badge
      expect(await told("/worktrees/w/epics/x/x.plan.html")).toMatchObject({
        text: "plan",
        file: "/epics/x/x.plan.html",
        source: plan,
        worktree: "w",
        worktrees: worktrees
      })
      expect(await told("/worktrees/w/epics/own.html")).toMatchObject({
        text: "own",
        source: join(worktrees, "w", "epics", "own.html")
      })
      expect((await ask(at, "GET", "/worktrees/w/epics/missing.html")).status).toBe(404)

      // writes land in the epic folder, and live pages hear of it at / and at the worktree's address
      const events = await listen(at)
      const changed = events.next("change", "/epics/x/x.plan.html")
      const inWorktree = events.next("change", `${urlPathOf(main, worktrees)}w/epics/x/x.plan.html`)
      await new Promise((done) => setTimeout(done, 100))
      const { etag } = await told("/epics/x/x.plan.html")
      const headers = { "content-type": "application/json", "x-server-token": served.web.guard.token }
      const patch = await ask(at, "PATCH", "/api/pages?path=/epics/x/x.plan.html", {
        headers: { ...headers, "if-match": etag! },
        body: JSON.stringify({ id: "p", html: "edited", inner: true })
      })
      expect(patch.status).toBe(200)
      expect(readFileSync(plan, "utf8")).toContain("<p id=p>edited</p>")
      // the page comes with its change, as served (epic `epic-engine` P40)
      expect(await changed).toMatchObject({ path: "/epics/x/x.plan.html", html: expect.stringContaining("edited") })
      expect(await inWorktree).toMatchObject({ path: `${urlPathOf(main, worktrees)}w/epics/x/x.plan.html` })
      events.close()
      const text = { ...headers, "content-type": "text/plain" }
      const saved = await ask(at, "PUT", "/api/files?path=/guides/new/notes.md", { headers: text, body: "# New\n" })
      expect(saved.status).toBe(200)
      expect(readFileSync(join(content, "guides", "new", "notes.md"), "utf8")).toBe("# New\n")
      expect(existsSync(join(main, "guides"))).toBe(false)
      expect((await ask(at, "PUT", "/api/files?path=/other/x.md", { headers: text, body: "x" })).status).toBe(403)
    } finally {
      await served.stop()
      for (const dir of [main, content, worktrees]) rmSync(dir, { recursive: true, force: true })
    }
  })

  // epic `epic-engine` P79:  a guide moved out of the epic folder keeps its address, as the checkout's file wins
  it("serves a moved guide at its old address, on main and under a worktree's:  the checkout's copy, not the epic folder's", async () => {
    const main = mkdtempSync(join(tmpdir(), "srv-moved-"))
    const content = `${main}.epics`
    const worktrees = `${main}.worktrees`
    const put = (file: string, text: string) => {
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, `<!doctype html><head></head><p>${text}</p>\n`)
    }
    // the original, left in the epic folder;  the kit's copy (`guidesFolder`), main's and the branch's
    put(join(content, "guides", "rulex", "rulex.html"), "original")
    put(join(main, "guides", "rulex", "rulex.html"), "main's")
    put(join(worktrees, "w", "guides", "rulex", "rulex.html"), "the branch's")
    // a guide of the epic plugin (`epic/guides/`), at its engine route:  ONE copy, this checkout's
    put(join(content, "guides", "airplane.html"), "original")
    put(join(main, "epic", "guides", "airplane.html"), "the plugin's")
    // a guide that never moved:  the epic folder's, at both addresses
    put(join(content, "guides", "stays.html"), "the epic folder's")
    const engineRoutes = { "/guides/": "epic/guides" }
    writeFileSync(join(main, "package.json"), JSON.stringify({ pageServer: { engineRoutes } }))
    const served = await new PageServer({ root: main }).start({ port: 0, routes: false, pidFile: false })
    try {
      served.serveContent(content)
      served.serveWorktrees(worktrees)
      const text = async (path: string) => {
        const answer = await ask(served.info.port, "GET", path)
        expect(answer.status, path).toBe(200)
        return /<p>(.*?)<\/p>/.exec(answer.text)?.[1]
      }
      expect(await text("/guides/rulex/rulex.html")).toBe("main's")
      expect(await text("/worktrees/w/guides/rulex/rulex.html")).toBe("the branch's")
      expect(await text("/guides/airplane.html")).toBe("the plugin's")
      expect(await text("/worktrees/w/guides/airplane.html")).toBe("the plugin's")
      expect(await text("/guides/stays.html")).toBe("the epic folder's")
      expect(await text("/worktrees/w/guides/stays.html")).toBe("the epic folder's")
    } finally {
      await served.stop()
      for (const dir of [main, content, worktrees]) rmSync(dir, { recursive: true, force: true })
    }
  })

  // epic `repo-split` P4:  the sets and engine routes are settings, so the server names nothing of a repo's own
  it("reads its component sets and engine routes from its settings (componentSets(), engineRoutes())", () => {
    expect(server.componentSets.map((set) => [set.name, set.prefix])).toEqual([
      ["Spell UI", "/components/ui"],
      ["Epic UI", "/components/epics"],
      ["App UI", "/components/app"],
      ["Brand", "/components/brand"]
    ])
    expect(componentSets({ componentSets: { x: { name: "X", dir: "x/docs", assets: "x/_assets" } } })).toEqual([
      { name: "X", prefix: "/components/x", dir: "x/docs", assets: "x/_assets" }
    ])
    expect(engineRoutes({ engineRoutes: { "/_x": "/x/files/", "/y/": "y" } })).toEqual([
      ["/_x/", "/x/files/"],
      ["/y/", "/y/"]
    ])
    expect(componentSets({})).toEqual([])
    expect(engineRoutes({})).toEqual([])
  })

  // epic `repo-split` P8:  inside the top repo `spell`, spell-app names Spell UI's and spell-epic's folders beside it
  it("serves the folders its settings name BESIDE the checkout (`../ui/docs`), at /_beside/ (folderUrl())", async () => {
    const top = mkdtempSync(join(tmpdir(), "srv-top-"))
    const checkout = join(top, "app")
    for (const dir of ["app", "ui/docs", "ui/site/_assets", "engine/assets"])
      mkdirSync(join(top, dir), { recursive: true })
    writeFileSync(join(top, "ui", "docs", "ui-button.html"), "<!doctype html><head></head><p>beside</p>\n")
    writeFileSync(join(top, "ui", "site", "_assets", "site.js"), "export const BESIDE = 1\n")
    writeFileSync(join(top, "engine", "assets", "engine.js"), "// beside\n")
    writeFileSync(join(top, "secret.txt"), "never served\n")
    const componentSets = { ui: { name: "Spell UI", dir: "../ui/docs", assets: "../ui/site/_assets" } }
    const settings = { componentSets, engineRoutes: { "/_epic/assets/": "../engine/assets" } }
    writeFileSync(join(checkout, "package.json"), JSON.stringify({ pageServer: settings }))
    const beside = await new PageServer({ root: checkout }).start({ port: 0, routes: false, pidFile: false })
    try {
      const at = beside.info.port
      expect((await ask(at, "GET", "/components/ui/ui-button.html")).text).toContain("<p>beside</p>")
      expect((await ask(at, "GET", "/components/ui/_assets/site.js")).text).toBe("export const BESIDE = 1\n")
      expect((await ask(at, "GET", "/_epic/assets/engine.js")).text).toBe("// beside\n")
      // only the named folders:  never the checkout's parent whole
      expect((await ask(at, "GET", "/_beside/secret.txt")).status).toBe(404)
      expect((await ask(at, "GET", "/_beside/ui/docs/ui-button.html")).status).toBe(200)
      // from a worktree's address:  the main checkout's (a worktree of every repo is P9's)
      expect(componentSetPath("/worktrees/w/components/ui/x.html", beside.componentSets)).toBe(
        "/_beside/ui/docs/x.html"
      )
      expect(engineRoutes(settings)).toEqual([["/_epic/assets/", "/_beside/engine/assets/"]])
    } finally {
      await beside.stop()
      rmSync(top, { recursive: true, force: true })
    }
    expect([folderUrl("app/docs"), folderUrl("./app/docs/"), folderUrl("../ui/docs"), folderUrl(".")]).toEqual([
      "/app/docs",
      "/app/docs",
      "/_beside/ui/docs",
      ""
    ])
    expect(folderUrl("../../x/y")).toBe("/_beside/_up/x/y")
  })

  it("serves no component sets and no engine routes when its root's settings name none", () => {
    const bare = mkdtempSync(join(tmpdir(), "srv-bare-"))
    try {
      expect(new PageServer({ root: bare }).componentSets).toEqual([])
      expect(new PageServer({ root: bare }).engineRoutes).toEqual([])
    } finally {
      rmSync(bare, { recursive: true, force: true })
    }
  })

  it("urlPathOf():  a folder as a URL path from the root, inside it or beside it", () => {
    expect(urlPathOf("/r/app", "/r/app/.claude/worktrees")).toBe("/.claude/worktrees/")
    expect(urlPathOf("/r/app", "/r/app.worktrees")).toBe("/../app.worktrees/")
    expect(urlPathOf("/r/app", "/r/app")).toBe("/")
  })

  it("serves the engine's routes (/_epic/assets/, /_epic/pack/) from spell-epic, through the link (engineRoutePath())", async () => {
    mkdirSync(join(engine, "src", "tools", "_assets"), { recursive: true })
    writeFileSync(join(engine, "src", "tools", "_assets", "engine.js"), "// engine\n")
    mkdirSync(join(engine, "src", "components", "__pack"), { recursive: true })
    writeFileSync(join(engine, "src", "components", "__pack", "epics.pack.js"), "// pack\n")
    expect((await ask(port, "GET", "/_epic/assets/engine.js")).text).toBe("// engine\n")
    expect((await ask(port, "GET", "/_epic/pack/epics.pack.js")).text).toBe("// pack\n")
    expect((await ask(port, "GET", "/_epic/assets/missing.js")).status).toBe(404)
    expect(engineRoutePath("/_epic/assets/emoji/cldr/a.js", server.engineRoutes)).toBe(
      "/epic/src/tools/_assets/emoji/cldr/a.js"
    )
    expect(engineRoutePath("/epics/x.html", server.engineRoutes)).toBeUndefined()
  })

  // epic-eject T11:  every template is the engine's, spell-epic's `templates/`
  it("serves the templates (/templates/) from spell-epic, from a worktree's address too (engineRoutePath())", async () => {
    mkdirSync(join(engine, "templates"), { recursive: true })
    writeFileSync(join(engine, "templates", "durable.html"), "<title>Guide Template</title>\n")
    expect((await ask(port, "GET", "/templates/durable.html")).text).toContain("<title>Guide Template</title>")
    expect((await ask(port, "GET", "/templates/missing.html")).status).toBe(404)
    expect(engineRoutePath("/templates/goals/index.html", server.engineRoutes)).toBe("/epic/templates/goals/index.html")
    expect(engineRoutePath("/worktrees/seo/templates/durable.html", server.engineRoutes)).toBe(
      "/epic/templates/durable.html"
    )
    expect(engineRoutePath("/worktrees/seo/guides/x.html", server.engineRoutes)).toBeUndefined()
  })

  it("reloads a set's pages when their files change, and when its bundle does", async () => {
    const events = await listen(port)
    const changed = events.next("change", "/components/ui/ui-button.html")
    await new Promise((done) => setTimeout(done, 100))
    writeFileSync(join(root, "packages", "ui", "docs", "ui-button.html"), "<!doctype html><head></head><p>UI 2</p>\n")
    // with the page, as served at the set's address, and its ETag (epic `epic-engine` P40)
    expect(await changed).toMatchObject({
      path: "/components/ui/ui-button.html",
      html: expect.stringContaining("<p>UI 2</p>"),
      etag: expect.stringMatching(/^"/)
    })
    const rebuilt = events.next("change", "/components/ui/_assets/site.js")
    writeFileSync(join(root, "packages", "ui", "site", "_assets", "site.js"), "export { }\n")
    expect(await rebuilt).toEqual({ path: "/components/ui/_assets/site.js" })
    events.close()
  })

  it("refuses foreign hosts", async () => {
    expect((await ask(port, "GET", "/docs/page.html", { headers: { host: "evil.example" } })).status).toBe(403)
  })

  it("reads a page, or one element, with its ETag", async () => {
    const whole = JSON.parse((await ask(port, "GET", "/api/pages?path=/docs/page.html")).text)
    expect(whole.html).toBe(readFileSync(page, "utf8"))
    const two = JSON.parse((await ask(port, "GET", "/api/pages?path=docs/page.html&id=two&inner=1")).text)
    expect(two).toMatchObject({ html: "Two", etag: whole.etag })
  })

  it("patches one section, keeping the rest", async () => {
    const before = readFileSync(page, "utf8")
    const { etag } = await config()
    const answer = await ask(port, "PATCH", "/api/pages?path=/docs/page.html", {
      headers: writeHeaders(etag!),
      body: JSON.stringify({ id: "two", html: "Zwei", inner: true })
    })
    expect(answer.status).toBe(200)
    expect(readFileSync(page, "utf8")).toBe(before.replace("'two'>Two<", "'two'>Zwei<"))
    expect(JSON.parse(answer.text).etag).not.toBe(etag)
  })

  it("refuses stale or missing If-Match, bad tokens, bad paths and bad ids", async () => {
    const body = JSON.stringify({ id: "two", html: "x", inner: true })
    const path = "/api/pages?path=/docs/page.html"
    const { etag } = await config()
    expect((await ask(port, "PATCH", path, { headers: writeHeaders(`"0-0"`), body })).status).toBe(409)
    const noMatch = { "content-type": "application/json", "x-server-token": server.web.guard.token }
    expect((await ask(port, "PATCH", path, { headers: noMatch, body })).status).toBe(428)
    const badToken = { ...writeHeaders(etag!), "x-server-token": "nope" }
    expect((await ask(port, "PATCH", path, { headers: badToken, body })).status).toBe(403)
    const evil = { ...writeHeaders(etag!), origin: "http://evil.example" }
    expect((await ask(port, "PATCH", path, { headers: evil, body })).status).toBe(403)
    const dup = JSON.stringify({ id: "dup", html: "x" })
    expect((await ask(port, "PATCH", path, { headers: writeHeaders(etag!), body: dup })).status).toBe(409)
    const missing = JSON.stringify({ id: "nope", html: "x" })
    expect((await ask(port, "PATCH", path, { headers: writeHeaders(etag!), body: missing })).status).toBe(404)
    const outside = "/api/pages?path=/../etc/passwd"
    expect((await ask(port, "PATCH", outside, { headers: writeHeaders(etag!), body })).status).toBe(403)
    const json = "/api/pages?path=/package.json"
    expect((await ask(port, "PUT", json, { headers: writeHeaders(etag!), body: "{}" })).status).toBe(400)
  })

  it("puts a whole page, then tells live pages it changed", async () => {
    const events = await listen(port)
    const { etag } = await config()
    const answer = await ask(port, "PUT", "/api/pages?path=/docs/page.html", {
      headers: writeHeaders(etag!, "text/html"),
      body: "<!doctype html><p id=x>new</p>\n"
    })
    expect(answer.status).toBe(200)
    expect(readFileSync(page, "utf8")).toBe("<!doctype html><p id=x>new</p>\n")
    // with the page as served:  its new markup, and the ETag the PUT answered
    const change = (await events.next("change", "/docs/page.html")) as { path: string; html: string; etag: string }
    expect(change).toMatchObject({ path: "/docs/page.html", html: expect.stringContaining("<p id=x>new</p>") })
    expect(change.etag).toBe((JSON.parse(answer.text) as { etag: string }).etag)
    events.close()
  })

  it("says hello with its run, the run its pages got:  a page from an earlier run knows to reload", async () => {
    const events = await listen(port)
    const { run } = await config()
    expect(run).toMatch(/^[0-9a-f]{8}$/)
    expect(await events.next("hello")).toEqual({ run })
    events.close()
  })

  it("serves a script's fetch() the file AS IS:  no injected tags", async () => {
    const fetched = await ask(port, "GET", "/docs/page.html", { headers: { "sec-fetch-dest": "empty" } })
    expect(fetched.text).toBe(readFileSync(page, "utf8"))
    expect(fetched.headers.etag).toBeTruthy()
  })

  it("puts a whole TEXT file (what <ui-code> / <ui-markdown> save);  never .json or a binary", async () => {
    const notes = join(root, "docs", "notes.md")
    writeFileSync(notes, "# Notes\n")
    const etag = (await ask(port, "GET", "/docs/notes.md")).headers.etag as string
    const answer = await ask(port, "PUT", "/api/pages?path=/docs/notes.md", {
      headers: writeHeaders(etag, "text/plain; charset=utf-8"),
      body: "# Notes\n\nSaved.\n"
    })
    expect(answer.status).toBe(200)
    expect(readFileSync(notes, "utf8")).toBe("# Notes\n\nSaved.\n")
    expect(JSON.parse(answer.text).etag).not.toBe(etag)
    const stale = await ask(port, "PUT", "/api/pages?path=/docs/notes.md", {
      headers: writeHeaders(etag, "text/plain"),
      body: "lost"
    })
    expect(stale.status).toBe(409)
    writeFileSync(join(root, "docs", "logo.png"), "x")
    const binary = await ask(port, "PUT", "/api/pages?path=/docs/logo.png", {
      headers: writeHeaders(etag, "text/plain"),
      body: "x"
    })
    expect(binary.status).toBe(400)
  })

  it("writes pages through /api/pages in its package.json's `writable` folders ONLY;  reads any", async () => {
    const outside = join(root, "other", "readme.md")
    writeFileSync(outside, "# UI\n")
    const etag = (await ask(port, "GET", "/other/readme.md")).headers.etag as string
    const read = await ask(port, "GET", "/api/pages?path=/other/readme.md")
    expect(JSON.parse(read.text)).toMatchObject({ html: "# UI\n", etag })
    const put = await ask(port, "PUT", "/api/pages?path=/other/readme.md", {
      headers: writeHeaders(etag, "text/plain"),
      body: "lost"
    })
    expect(put.status).toBe(403)
    expect(readFileSync(outside, "utf8")).toBe("# UI\n")
    const pageEtag = (await ask(port, "GET", "/other/button.html", { headers: { "sec-fetch-dest": "empty" } })).headers
      .etag as string
    const patch = await ask(port, "PATCH", "/api/pages?path=/other/button.html", {
      headers: writeHeaders(pageEtag),
      body: JSON.stringify({ id: "x", html: "<p>x</p>" })
    })
    expect(patch.status).toBe(403)
  })

  it("changes files through /api/files, in its package.json's `writable` folders ONLY", async () => {
    const headers = { "content-type": "text/plain", "x-server-token": server.web.guard.token }
    const saved = await ask(port, "PUT", "/api/files?path=/docs/saved/notes.md", { headers, body: "# Saved\n" })
    expect(saved.status).toBe(200)
    expect(readFileSync(join(root, "docs", "saved", "notes.md"), "utf8")).toBe("# Saved\n")
    expect((await ask(port, "PUT", "/api/files?path=/other/notes.md", { headers, body: "x" })).status).toBe(403)
    expect(existsSync(join(root, "other", "notes.md"))).toBe(false)
  })

  it("patches pages only:  a text file has no elements to replace", async () => {
    const etag = (await ask(port, "GET", "/docs/notes.md")).headers.etag as string
    const body = JSON.stringify({ id: "x", html: "<p>x</p>" })
    const answer = await ask(port, "PATCH", "/api/pages?path=/docs/notes.md", { headers: writeHeaders(etag), body })
    expect(answer.status).toBe(400)
  })

  it("on stop, removes its own pid file, never another server's", async () => {
    const file = join(root, ".spell-server.json")
    const mine = readFileSync(file, "utf8")
    writeFileSync(file, JSON.stringify({ ...JSON.parse(mine), pid: 1 }))
    const other = await new PageServer({ root }).start({ port: 0, routes: false, pidFile: false })
    await other.stop()
    expect(existsSync(file)).toBe(true)
    writeFileSync(file, mine)
    server.pidFile.removeIfOurs()
    expect(existsSync(file)).toBe(false)
  })
})

// what spell-app's own route module did until epic `repo-split` P16, now the settings':  local copies, what's gone,
// the tabs of sets it serves
describe("PageServer's localCopies, gone and siteTabs", () => {
  const root = mkdtempSync(join(tmpdir(), "page-server-settings-"))
  const cdn = "https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/highlight.min.js"
  let server: PageServer
  let port: number

  beforeAll(async () => {
    const tabs = [
      { name: "Epics", path: "epics/index.html", areas: ["epics"] },
      { name: "Spell/UI", path: "/components/ui/", sets: ["ui"] },
      { name: "App/UI", path: "/components/app/", sets: ["app"] },
      { name: "Brand", path: "brand/index.html", areas: ["brand"], sets: ["brand"] }
    ]
    const settings = {
      componentSets: { ui: { name: "Spell UI", dir: "ui/docs", assets: "ui/site/_assets" } },
      localCopies: { [cdn]: "/_epic/assets/highlight.min.js" },
      gone: ["/ui", "/old"],
      siteTabs: tabs
    }
    writeFileSync(join(root, "package.json"), JSON.stringify({ pageServer: settings }))
    mkdirSync(join(root, "docs"), { recursive: true })
    mkdirSync(join(root, "ui"), { recursive: true })
    mkdirSync(join(root, "brand"), { recursive: true })
    writeFileSync(join(root, "docs/offline.html"), `<!doctype html><head></head><script src="${cdn}"></script>\n`)
    writeFileSync(join(root, "ui/button.html"), "<!doctype html><p>old</p>\n")
    writeFileSync(join(root, "brand/index.html"), "<!doctype html><p>Brand</p>\n")
    // the epic folder still holds `old/`, which moved out of it
    mkdirSync(join(`${root}-content`, "old"), { recursive: true })
    writeFileSync(join(`${root}-content`, "old/button.html"), "<!doctype html><p>old</p>\n")
    server = await new PageServer({ root }).start({ port: 0, routes: false, pidFile: false })
    server.routeContext().serveContent!(`${root}-content`)
    port = server.info.port
  })

  afterAll(async () => {
    await server.stop()
    rmSync(root, { recursive: true, force: true })
    rmSync(`${root}-content`, { recursive: true, force: true })
  })

  it("answers with what route modules report, leaving out a report that fails or has no row", async () => {
    const row = { name: "a site", url: "-", what: "something", state: "running" }
    const { addServerReport } = server.routeContext()
    addServerReport!(() => row)
    addServerReport!(() => undefined)
    addServerReport!(() => Promise.reject(new Error("no")))
    expect(JSON.parse((await ask(port, "GET", SERVER_REPORTS_API)).text)).toEqual([row])
  })

  it("serves each page its CDN files' local copies, so pages load offline (withLocalCopies())", async () => {
    const answer = await ask(port, "GET", "/docs/offline.html")
    expect(answer.text).toContain(`<script src="/_epic/assets/highlight.min.js"></script>`)
    expect(answer.text).not.toContain("cdnjs")
  })

  it('answers "not found" at what\'s gone, though the epic folder holds it:  no redirect (Q30)', async () => {
    for (const old of ["/old/button.html", "/old/", "/old"]) expect((await ask(port, "GET", old)).status, old).toBe(404)
    expect((await ask(port, "GET", "/brand/index.html")).status).toBe(200)
  })

  it("but the checkout's own folder by that name wins, as its files always do:  the kit's ui/ (epic `repo-split` P20)", async () => {
    expect((await ask(port, "GET", "/ui/button.html")).status).toBe(200)
  })

  it("leaves out a tab whose home is a component set it doesn't serve:  no App/UI without spell-app", () => {
    // Brand's home is the epic repo's:  it stays without its set
    expect(server.siteTabs?.map((tab) => tab.name)).toEqual(["Epics", "Spell/UI", "Brand"])
  })
})

/**
 * Listen to the live-reload websocket (`SRV.LIVE_EVENTS`) on `port`, as a page does.
 * - `next(event, path)`:  resolves with the data of the next `event` about `path` (none:  an event with no path)
 * - the `hello` every socket opens with is kept, so `next("hello")` finds it however late it asks
 */
function listen(
  port: number
): Promise<{ next: (event: string, path?: string) => Promise<unknown>; close: () => void }> {
  return new Promise((done, fail) => {
    const waiting: { event: string; path?: string; resolve: (data: unknown) => void }[] = []
    let hello: unknown
    const socket = new WebSocket(`ws://127.0.0.1:${port}${SRV.LIVE_EVENTS}`)
    socket.addEventListener("message", (message: MessageEvent<string>) => {
      const { event, data } = JSON.parse(message.data) as { event: string; data: { path?: string } }
      if (event === "hello") hello = data
      const at = waiting.findIndex((each) => each.event === event && each.path === data.path)
      if (at >= 0) waiting.splice(at, 1)[0]!.resolve(data)
    })
    socket.addEventListener("error", () => fail(new Error(`no live-reload websocket on port ${port}`)))
    socket.addEventListener("open", () =>
      done({
        next: (event, path) =>
          event === "hello" && hello
            ? Promise.resolve(hello)
            : new Promise((resolve) => waiting.push({ event, path, resolve })),
        close: () => socket.close()
      })
    )
  })
}
