import { render } from "ink-testing-library"
import { describe, test, expect, vi } from "vite-plus/test"

import { CLI } from "spell/app/cli"

const KEY = { down: "\u001B[B", tab: "\t", enter: "\r", escape: "\u001B" }

/** Let Ink catch up with the input just written. */
const tick = () => new Promise((done) => setTimeout(done, 60))

/**
 * Draw a `<ProjectPrompt>` with `recents`, type each of `keys`, and return the last frame and what it picked.
 * - `untilPicked`:  then wait (5s at most) for the pick, rather than one `settle()`
 *   - keys typed together wait on each other's choices, read from disk, which take longer on a busy machine
 */
async function prompt(keys: string[], recents: string[] = [], { untilPicked = false } = {}) {
  const onDone = vi.fn()
  // the choices are read from disk, which takes longer on a busy machine:  settled is none still being read
  let reading = 0
  const choicesFor = (text: string) => {
    reading++
    return CLI.projectChoices(text, recents).finally(() => reading--)
  }
  const settle = async () => {
    do await tick()
    while (reading)
    await tick()
  }
  const { stdin, lastFrame, unmount } = render(<CLI.ProjectPrompt choicesFor={choicesFor} onDone={onDone} />)
  await settle()
  for (const key of keys) {
    stdin.write(key)
    await settle()
  }
  if (untilPicked) await vi.waitFor(() => expect(onDone).toHaveBeenCalled(), { timeout: 5_000 })
  const frame = lastFrame() ?? ""
  unmount()
  return { frame, onDone }
}

describe("<ProjectPrompt>", () => {
  test("starts with recent picks, then the groups", async () => {
    const { frame } = await prompt([], ["@spell/test/fizzbuzz"])
    expect(frame).toMatch(/^Which project or file\? {2}█\n❯ @spell\/test\/fizzbuzz {2}\(recent\)\n {2}owen@spell\//)
  })

  test("Tab completes as far as the choices agree", async () => {
    const { frame } = await prompt(["@spell/te", KEY.tab])
    const projects = [
      "counter",
      "counter-app",
      "element-swap",
      "fizzbuzz",
      "kept-in-places",
      "list-bench",
      "lists-from-zero",
      "live-room",
      "page-heads",
      "people"
    ]
    const lines = projects.map((name, at) => `${at ? "  " : "❯ "}@spell/test/${name}/`)
    expect(frame).toContain(["Which project or file?  @spell/test/█", ...lines].join("\n"))
  })

  test("Enter goes into a group, then a project -- entire project first -- and picks", async () => {
    const { frame, onDone } = await prompt([
      "@spell/test/",
      KEY.down,
      KEY.down,
      KEY.down,
      KEY.down,
      KEY.down,
      KEY.down,
      KEY.down,
      KEY.down,
      KEY.down,
      KEY.enter
    ])
    expect(frame).toContain(
      "@spell/test/people/█\n❯ @spell/test/people  entire project\n  @spell/test/people/People.spell"
    )
    expect(onDone).not.toHaveBeenCalled()

    const picked = await prompt(["@spell/test/people/", KEY.down, KEY.enter])
    expect(picked.onDone).toHaveBeenCalledWith("@spell/test/people/People.spell")
    const whole = await prompt(["@spell/test/people/", KEY.enter])
    expect(whole.onDone).toHaveBeenCalledWith("@spell/test/people")
  })

  test("Enter on a recent pick picks it", async () => {
    const { onDone } = await prompt([KEY.enter], ["@spell/test/fizzbuzz"])
    expect(onDone).toHaveBeenCalledWith("@spell/test/fizzbuzz")
  })

  test("keys arriving together, e.g. typed while choices load, still complete in order", async () => {
    const { onDone } = await prompt(["@spell/te\tpe\t\r"], [], { untilPicked: true })
    expect(onDone).toHaveBeenCalledWith("@spell/test/people")
  })

  test("Esc cancels", async () => {
    const { onDone } = await prompt(["@te", KEY.escape])
    expect(onDone).toHaveBeenCalledWith(undefined)
  })
})
