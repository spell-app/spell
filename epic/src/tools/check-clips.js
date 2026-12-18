/**
 * `epic pages clips`:  fails on any border, focus ring or ring shadow a box round it cuts off (`Clips`), on any pages.
 * Usage:  epic pages clips <url or path ...> [--base <url>] [--pages <file.json>] [--only <name>]... [--no-states]
 *           [--dark] [--width 1440] [--height 900] [--parallel 4] [--timeout 240] [--budget 60] [--shots <dir>]
 * - the pages:  each URL given, or a path joined to `--base`;  `--pages`, a JSON file listing `{ name, path }` (a
 *   site's pages, as its project keeps them);  `--only` keeps those whose name has its text
 * - each page at rest, then each control in view focused and hovered (`--no-states`:  at rest only, a few seconds a
 *   page)
 * - prints each cut as page, state, element path and px cut per side;  exits 1 if there are any, 2 when given no page
 * - run it on every UI change before merging, against your own server (never a person's running one)
 */
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { parseArgs } from "node:util"

import { ClipCheck } from "./ClipCheck.js"

const USAGE =
  "usage:  epic pages clips <url or path ...> [--base <url>] [--pages <file.json>] [--only <name>]... [--no-states] " +
  "[--dark] [--width 1440] [--height 900] [--parallel 4] [--timeout 240] [--budget 60] [--shots <dir>]"

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    base: { type: "string" },
    pages: { type: "string" },
    only: { type: "string", multiple: true },
    "no-states": { type: "boolean", default: false },
    dark: { type: "boolean", default: false },
    width: { type: "string", default: "1440" },
    height: { type: "string", default: "900" },
    settle: { type: "string", default: "1000" },
    budget: { type: "string", default: "60" },
    timeout: { type: "string", default: "240" },
    parallel: { type: "string", default: "4" },
    shots: { type: "string" },
    help: { type: "boolean", short: "h" }
  }
})
if (values.help) {
  console.log(USAGE)
  process.exit(0)
}

const listed = values.pages ? JSON.parse(readFileSync(resolve(values.pages), "utf8")) : []
const given = [...listed, ...positionals.map((path) => ({ name: path, path }))]
const pages = given
  .filter((page) => !values.only || values.only.some((only) => page.name.includes(only)))
  .map((page) => ({ ...page, url: urlOf(page.path ?? page.url) }))
if (!pages.length) {
  console.error(given.length ? "epic pages clips:  no page's name has --only's text" : USAGE)
  process.exit(2)
}

const total = await ClipCheck.run(pages, {
  states: !values["no-states"],
  dark: values.dark,
  width: +values.width,
  height: +values.height,
  settle: +values.settle,
  budget: +values.budget,
  timeout: +values.timeout,
  parallel: +values.parallel,
  shots: values.shots
})
process.exit(total ? 1 : 0)

/** A page's URL:  as given, or a path on `--base`. */
function urlOf(path) {
  if (/^(https?|file):/.test(path)) return path
  if (!values.base) {
    console.error(`epic pages clips:  ${path} is a path:  say whose server, --base http://localhost:<port>`)
    process.exit(2)
  }
  return values.base.replace(/\/$/, "") + (path.startsWith("/") ? path : `/${path}`)
}
