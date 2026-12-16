import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, test, vi } from "vite-plus/test"

/**
 * The kit's `spell`, end to end:  `bin/spell.mjs` run as a separate process, as a person would.
 * - Every installed repo's commands load, so `spell help` here lists theirs too;  their own tests are theirs.
 */
const SPELL = resolve(import.meta.dirname, "../../bin/spell.mjs")

/** The kit's root. */
const KIT = resolve(import.meta.dirname, "../..")

/** The settings the bin hands `tsx`. */
const TSX_SETTINGS = join(KIT, "tsconfig.tsx.json")

// each run starts node and `tsx`;  slower under the load of every test file at once
vi.setConfig({ testTimeout: 30_000 })

/**
 * Node's own deprecation warnings, as it prints them:  which ones depends on the machine's Node and on whether the
 * bin runs the prebuilt command or the source through `tsx` (`module.register()`, DEP0205, on Node 26), not on `spell`.
 */
const NODE_DEPRECATIONS = /^\(node:\d+\) \[DEP\d+\] DeprecationWarning: .*\n(?:\(Use `node --trace-deprecation .*\n)?/gm

/** Run `spell ...args` from `cwd`, with `env` added to the environment;  its `stderr` without Node's deprecations. */
function spell(args: string[], cwd = process.cwd(), env: NodeJS.ProcessEnv = {}) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [SPELL, ...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, INIT_CWD: undefined, SPELL_KIT: undefined, ...env }
  })
  return { status, stdout, stderr: stderr.replace(NODE_DEPRECATIONS, "") }
}

describe("spell help", () => {
  test("the kit's commands, under its name", () => {
    const { status, stdout } = spell(["help"])
    expect(status).toBe(0)
    expect(stdout).toMatch(/^Usage: spell \[options\] \[command\]\n/)
    expect(stdout).toMatch(/^spell:$/m)
    for (const command of ["server", "bundle", "commands", "wwod", "pony", "help"]) {
      expect(stdout).toMatch(new RegExp(`^ {2}${command} `, "m"))
    }
  })

  test("one command, and a sub-command, by its path", () => {
    expect(spell(["help", "server"]).stdout).toMatch(/^Usage: spell server \[options\] \[command\]\n/)
    expect(spell(["help", "server", "stop"]).stdout).toMatch(/^Usage: spell server stop \[options\] \[server\]\n/)
  })

  test("spell publish's tag is next unless told otherwise:  a plain publish never moves latest (epic repo-split P22)", () => {
    expect(spell(["help", "publish"]).stdout).toMatch(/--tag <tag>\s+the npm dist-tag[^\n]*\n[^(]*\(default: "next"\)/)
  })

  test("an unknown command", () => {
    const { status, stderr } = spell(["help", "nope"])
    expect(status).toBe(2)
    expect(stderr).toContain("No command 'nope'")
  })

  test("spell dev is gone (epic repo-split P13)", () => {
    const { status, stderr } = spell(["dev", "server", "status"])
    expect(status).not.toBe(0)
    expect(stderr).toContain("unknown command 'dev'")
  })
})

describe("spell pony", () => {
  test("says what it's told", () => {
    const { status, stdout } = spell(["pony", "hello", "there"])
    expect(status).toBe(0)
    expect(stdout).toContain(" < hello there >")
    expect(stdout).toContain("Sparkle")
  })
})

describe("the settings `tsx` runs `spell` under:  tsconfig.tsx.json, as the bin registers it", () => {
  test("a child repo's JSX compiles for the automatic runtime, no `React` in scope (epic repo-split I69)", () => {
    // a stand-in child repo, inside the kit, with a fake `react/jsx-runtime`:  the kit installs no React
    const repo = mkdtempSync(join(import.meta.dirname, "tsx-settings-"))
    try {
      mkdirSync(join(repo, "node_modules", "react"), { recursive: true })
      writeFileSync(join(repo, "node_modules", "react", "package.json"), `{ "name": "react", "type": "module" }`)
      writeFileSync(
        join(repo, "node_modules", "react", "jsx-runtime.js"),
        `export const jsx = (type, props) => ({ type, props })\n`
      )
      writeFileSync(join(repo, "Screen.tsx"), `export const screen = () => <b>hi</b>\n`)
      const probe = [
        `import { registerTsx } from "spell/toolchain/tsxLoader"`,
        `await registerTsx({ tsconfig: ${JSON.stringify(TSX_SETTINGS)} })`,
        `const { screen } = await import(${JSON.stringify(pathToFileURL(join(repo, "Screen.tsx")).href)})`,
        `console.log(JSON.stringify(screen()))`
      ].join("\n")
      const { status, stdout, stderr } = spawnSync(process.execPath, ["--input-type=module", "-e", probe], {
        cwd: KIT,
        encoding: "utf8"
      })
      expect(stderr).not.toContain("React is not defined")
      expect(status).toBe(0)
      expect(JSON.parse(stdout)).toEqual({ type: "b", props: { children: "hi" } })
    } finally {
      rmSync(repo, { recursive: true, force: true })
    }
  })
})

describe("spell server:  the page server's own command line, of the checkout the current folder is in", () => {
  /** A fake kit checkout whose page server command line reports what it got, exiting 3. */
  const temp = realpathSync(mkdtempSync(join(tmpdir(), "spell-server-")))
  const CHECKOUT = join(temp, "checkout")
  /** A folder inside it, to run from:  the tool must still be found. */
  const INSIDE = join(CHECKOUT, "spell-app")
  afterAll(() => rmSync(temp, { recursive: true, force: true }))
  beforeAll(() => {
    mkdirSync(join(CHECKOUT, "src", "server", "page"), { recursive: true })
    mkdirSync(INSIDE, { recursive: true })
    writeFileSync(
      join(CHECKOUT, "src", "server", "page", "cli.ts"),
      `console.log(JSON.stringify({ args: process.argv.slice(2), cwd: process.cwd(), tsconfig: process.env.TSX_TSCONFIG_PATH }))
process.exit(3)
`
    )
    writeFileSync(join(CHECKOUT, "tsconfig.node.json"), "{}")
    writeFileSync(join(CHECKOUT, "package.json"), `{ "type": "module" }`)
  })

  /** Run `spell server ...args` in `INSIDE`:  its exit code, and what the fake tool reported. */
  function server(args: string[]) {
    const { status, stdout, stderr } = spell(["server", ...args], INSIDE)
    return { status, stderr, ...(stdout ? JSON.parse(stdout) : {}) }
  }

  test("each verb, its flags verbatim, under tsx with the kit's node settings, in THIS folder", () => {
    const status = server(["status", "--root", "."])
    expect(status).toMatchObject({ status: 3, args: ["status", "--root", "."] })
    expect(status.tsconfig).toBe(join(CHECKOUT, "tsconfig.node.json"))
    expect(realpathSync(status.cwd)).toBe(INSIDE)
    expect(server(["start"])).toMatchObject({ args: ["start"] })
    expect(server(["local", "--port", "4800"])).toMatchObject({ args: ["local", "--port", "4800"] })
    expect(server(["url", "a.html"])).toMatchObject({ args: ["url", "a.html"] })
    expect(server(["prune", "--dry-run"])).toMatchObject({ args: ["prune", "--dry-run"] })
  })

  // the command line finds the kit itself (`pageServerRoot()`, epic `repo-split` P16):  no `--root` added (I62's)
  test("inside a kit:  its arguments verbatim, from any folder", () => {
    const kit = join(temp, "kit")
    const app = join(kit, "app")
    mkdirSync(join(kit, "src", "server", "page"), { recursive: true })
    mkdirSync(join(kit, "lower", ".git"), { recursive: true })
    mkdirSync(join(app, ".git"), { recursive: true })
    mkdirSync(join(kit, ".git"), { recursive: true })
    writeFileSync(
      join(kit, "src", "server", "page", "cli.ts"),
      `console.log(JSON.stringify({ args: process.argv.slice(2) }))\n`
    )
    writeFileSync(join(kit, "tsconfig.node.json"), "{}")
    writeFileSync(join(kit, "package.json"), `{ "type": "module" }`)
    writeFileSync(join(kit, "repos.json5"), `{ repos: [{ name: "lower" }, { name: "app" }] }`)
    writeFileSync(join(kit, "lower", "package.json"), `{ "name": "lower", "spell": {} }`)
    writeFileSync(join(app, "package.json"), `{ "name": "app", "spell": {}, "pageServer": {} }`)
    const run = (args: string[], cwd: string) =>
      JSON.parse(spell(["server", ...args], cwd).stdout) as { args: string[] }
    expect(run(["status"], kit).args).toEqual(["status"])
    expect(run(["start"], join(kit, "lower")).args).toEqual(["start"])
    expect(run(["status"], app).args).toEqual(["status"])
    expect(run(["status", "--root", "."], kit).args).toEqual(["status", "--root", "."])
  })

  test("stop, stop local and stop page-server:  the page server's stop;  another word names a server the keeper keeps", () => {
    expect(server(["stop"])).toMatchObject({ args: ["stop"] })
    expect(server(["stop", "local"])).toMatchObject({ args: ["stop"] })
    expect(server(["stop", "page-server"])).toMatchObject({ args: ["stop"] })
    // no keeper runs in a test:  a server only it knows can't be stopped
    const bogus = spell(["server", "stop", "bogus"], INSIDE)
    expect(bogus.status).toBe(2)
    expect(bogus.stderr).toContain("only the server keeper starts and stops it")
  })
})

// the `PATH`'s `spell` is the main checkout's:  run in a worktree, it served main's `Router` over the worktree's
// routes, every `/api` request a 500 (epic `epic-engine` I282)
describe("spell in another checkout of the kit:  that checkout's own bin runs", () => {
  const temp = realpathSync(mkdtempSync(join(tmpdir(), "spell-checkout-")))
  /** A fake kit checkout, its bin reporting what it got. */
  const CHECKOUT = join(temp, "worktree")
  /** A big folder of it, to run from:  its own manifest is skipped. */
  const INSIDE = join(CHECKOUT, "ui")
  afterAll(() => rmSync(temp, { recursive: true, force: true }))
  beforeAll(() => {
    mkdirSync(join(CHECKOUT, "bin"), { recursive: true })
    mkdirSync(INSIDE, { recursive: true })
    writeFileSync(join(CHECKOUT, "package.json"), `{ "name": "spell", "type": "module" }`)
    writeFileSync(join(INSIDE, "package.json"), `{ "name": "spell-ui" }`)
    writeFileSync(
      join(CHECKOUT, "bin", "spell.mjs"),
      `console.log(JSON.stringify({ bin: import.meta.filename, args: process.argv.slice(2) }))\n`
    )
  })

  test("installed:  its bin, the arguments verbatim, from any folder of it", () => {
    mkdirSync(join(CHECKOUT, "node_modules", "tsx"), { recursive: true })
    const { status, stdout } = spell(["server", "start", "all"], INSIDE)
    expect(status).toBe(0)
    expect(JSON.parse(stdout)).toEqual({ bin: join(CHECKOUT, "bin", "spell.mjs"), args: ["server", "start", "all"] })
    rmSync(join(CHECKOUT, "node_modules"), { recursive: true })
  })

  test("not installed yet (a fresh worktree):  this checkout's runs", () => {
    const { status, stdout } = spell(["pony", "hi"], INSIDE)
    expect(status).toBe(0)
    expect(stdout).toContain(" < hi >")
  })
})

// the `PATH`'s `spell` is a checkout's:  in a project that installs spell from npm, the project's version runs
// (epic `repo-split` T71)
describe("spell in a project that installs spell from npm", () => {
  const temp = realpathSync(mkdtempSync(join(tmpdir(), "spell-project-")))
  const PROJECT = join(temp, "app")
  afterAll(() => rmSync(temp, { recursive: true, force: true }))
  beforeAll(() => {
    mkdirSync(join(PROJECT, "node_modules", "spell", "bin"), { recursive: true })
    writeFileSync(join(PROJECT, "package.json"), `{ "name": "app" }`)
    writeFileSync(join(PROJECT, "node_modules", "spell", "package.json"), `{ "name": "spell", "type": "module" }`)
    for (const bin of ["bin/spell.mjs", "epic/bin/epic"]) {
      mkdirSync(join(PROJECT, "node_modules", "spell", bin, ".."), { recursive: true })
      writeFileSync(
        join(PROJECT, "node_modules", "spell", bin),
        `console.log(JSON.stringify({ bin: import.meta.filename, args: process.argv.slice(2) }))\n`
      )
    }
  })

  test("running no checkout:  the project's own installed bin, the arguments verbatim", () => {
    const { status, stdout } = spell(["pony", "hi"], join(PROJECT, "node_modules"))
    expect(status).toBe(0)
    expect(JSON.parse(stdout)).toEqual({
      bin: join(PROJECT, "node_modules", "spell", "bin", "spell.mjs"),
      args: ["pony", "hi"]
    })
  })

  test("epic too:  the project's own installed epic", () => {
    const { status, stdout } = spawnSync(process.execPath, [join(KIT, "epic", "bin", "epic"), "status"], {
      cwd: PROJECT,
      encoding: "utf8",
      env: { ...process.env, SPELL_KIT: undefined }
    })
    expect(status).toBe(0)
    expect(JSON.parse(stdout)).toEqual({
      bin: join(PROJECT, "node_modules", "spell", "epic", "bin", "epic"),
      args: ["status"]
    })
  })

  test("SPELL_KIT set:  this checkout runs", () => {
    expect(spell(["pony", "hi"], PROJECT, { SPELL_KIT: KIT }).stdout).toContain(" < hi >")
  })

  test("spell local on and off:  the project's file, and spell and epic on the PATH, made and taken away", () => {
    const home = join(temp, "home")
    const binDir = join(temp, "bin")
    const env = { HOME: home, SPELL_BIN_DIR: binDir, PATH: `${binDir}:${process.env.PATH}` }
    mkdirSync(join(PROJECT, ".spell"), { recursive: true })
    writeFileSync(join(PROJECT, ".spell", "kit.json5"), `{ kit: ${JSON.stringify(KIT)} }`)
    const on = spell(["local", "on", KIT], PROJECT, env)
    expect(on.stderr).toBe("")
    expect(on.stdout).toContain("- typing spell runs your checkout now, from any folder (")
    expect(on.stdout).toContain("- typing epic runs your checkout now, from any folder (")
    expect(realpathSync(join(binDir, "spell"))).toBe(realpathSync(SPELL))
    expect(realpathSync(join(binDir, "epic"))).toBe(realpathSync(join(KIT, "epic", "bin", "epic")))
    const status = spell(["local"], PROJECT, env).stdout
    expect(status).toContain(
      `- spell, typed in a terminal:  ${KIT}  [your checkout]\n  ${join(binDir, "spell")}:  spell local added it`
    )
    expect(status).toContain(`- epic, typed in a terminal:  ${KIT}  [your checkout]`)
    expect(status).toMatch(/- this project's code that imports spell:  .*node_modules\/spell  \[NOT your checkout\]/)
    const off = spell(["local", "off"], PROJECT, env)
    expect(off.stdout).toContain("- removed the spell command spell local added (")
    expect(off.stdout).toContain("- removed the epic command spell local added (")
    expect(spell(["local"], PROJECT, env).stdout).not.toContain("spell local added it")
  })
})
