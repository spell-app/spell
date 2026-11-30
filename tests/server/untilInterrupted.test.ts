import { spawn } from "node:child_process"
import { fileURLToPath, pathToFileURL } from "node:url"
import { describe, expect, test } from "vite-plus/test"

/** The module itself, by file:  plain node strips its types, so the child loads nothing else. */
const MODULE = pathToFileURL(fileURLToPath(new URL("../../src/server/untilInterrupted.ts", import.meta.url))).href

/**
 * A child process serving on a free port until `SIGTERM`, with a timer left running after its server closes (as a
 * route module's file watcher was:  epic `epic-engine` I503);  how it ended, and how long it took after the signal.
 * - `exit`, `limitMs`:  `untilInterrupted()`'s options;  `hang`:  its stop never finishes
 */
async function stopped(options: { exit?: boolean; limitMs?: number }, { hang = false } = {}) {
  const script = [
    'import { createServer } from "node:http"',
    `import { untilInterrupted } from ${JSON.stringify(MODULE)}`,
    "const server = createServer().listen(0, '127.0.0.1', () => console.log('up'))",
    // what a stopped server leaves open, keeping a plain process alive
    "setInterval(() => {}, 1000)",
    `await untilInterrupted(server, () => ${hang ? "new Promise(() => {})" : "undefined"}, ${JSON.stringify(options)})`,
    "console.log('stopped')"
  ].join("\n")
  const child = spawn(process.execPath, ["--input-type=module", "-e", script], { stdio: ["ignore", "pipe", "inherit"] })
  let out = ""
  child.stdout.on("data", (data: Buffer) => (out += data.toString()))
  await new Promise((up) => child.stdout.once("data", up))
  const ended = new Promise<number | null>((done) => child.once("exit", (code) => done(code)))
  const signalled = Date.now()
  child.kill("SIGTERM")
  const code = await Promise.race([ended, new Promise<"alive">((alive) => setTimeout(() => alive("alive"), 3000))])
  if (code === "alive") child.kill("SIGKILL")
  return { code, out, ms: Date.now() - signalled }
}

describe("untilInterrupted()", () => {
  test("`exit`:  once stopped, the process ENDS, though something is still open (epic `epic-engine` I503)", async () => {
    const { code, out } = await stopped({ exit: true })
    expect(code).toBe(0)
    expect(out).toContain("stopped")
  })

  test("without `exit`:  it resolves, and the process lives on while anything keeps it running", async () => {
    const { code, out } = await stopped({})
    expect(code).toBe("alive")
    expect(out).toContain("stopped")
  })

  test("`exit` with a stop that never finishes:  the process ends anyway, after `limitMs`", async () => {
    const { code, ms } = await stopped({ exit: true, limitMs: 300 }, { hang: true })
    expect(code).toBe(0)
    expect(ms).toBeLessThan(2500)
  })
})
