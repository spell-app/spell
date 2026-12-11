/**
 * `spell place ingest` and `spell place update`:  the terminal's and the disk's half of looking at a data source (epic `data` P18).
 * - The steps are spell's `PlaceIngest`, which knows nothing of either:  here, only what it's handed, and what's printed.
 * - It asks at a terminal, and with none, it stops:  `askAtTerminal()`.
 * - Node only;  loaded when the command runs, as it loads all of spell.
 * - The read through the Spell runs `core` here, by itself, in this process:  `readThroughSpell()`.
 */
// the grammar first:  `PlaceIngest` reads rule files of its own, which need it loaded (epic `data` I110)
import "spell/parser/spell/languages/all"
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { basename, dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

import JSON5 from "json5"

import { json5Edited } from "spell/util/node/json5"
import { commaList } from "spell/util/string"
import { peekProp, schemaOf, whileOnlyShowing } from "spell/util/reactive"
import { CLI } from "spell/cli"
import type { KeyGoes } from "spell/places/keyGoes"
import { descriptionPathFor, PlaceIngest } from "spell/parser/spell/ingest/PlaceIngest"
import { descriptionFromDisk } from "spell/parser/spell/ingest/PlaceOnDisk"
import { withGroupDefaults } from "spell/parser/spell/node/groupDefaults"
import { CHECK_ME, PlaceForm } from "spell/parser/spell/ingest/PlaceForm"
import {
  IngestStopped,
  type AskSomeone,
  type Deployment,
  type IngestFiles,
  type IngestResult,
  type PlaceDescription,
  type PlaceDescriptionOnDisk,
  type ReadOfType,
  type ReadThrough,
  type WritesAsked
} from "spell/parser/spell/ingest/ingest.types"

import { claudeRunnerFor } from "./claudeRunners"

/** What a read through the Spell asks for of each type:  a page, not the whole of it. */
const READ_ROWS = 5

/** What's at the top of a description, the first time it's written. */
const DESCRIPTION_HEAD = `// What \`spell place ingest\` found.  \`spell place update\` looks again, and changes what it wrote.
// A key of your own here, and a comment, stays;  so do the words a field or a collection goes by.
// What every collection has the same is in \`allCollections\`;  a collection's own setting wins.
`

/** The project's file:  see \`SP.PROJECT_FILE\`. */
const PROJECT_FILE = "__project.json5"

/** `spell place ingest`'s flags. */
export type PlaceIngestOptions = {
  kind?: string
  into?: string
  name?: string
  keySecret?: string
  /** `--key-header <name>`:  the header its key goes in, when that isn't `Authorization: Bearer`. */
  keyHeader?: string
  /** `--key-in-address <name>`:  the question its key goes in the address as. */
  keyInAddress?: string
  signedIn?: string
  docs?: string
  /** `--spec <address>`:  its OpenAPI description, read whole as the source (epic `data` P49). */
  spec?: string
  /** `--token-from <address>`:  where a token is made from its key, which is then what's sent (epic `data` P49). */
  tokenFrom?: string
  /** `--read-only`:  it's read only, whatever its description offers. */
  readOnly?: boolean
  /** `--rows <count>`:  how many rows a program asks for at a time. */
  rows?: string
  /** `--check-every <time>`:  how often a program asks it what changed, `30s`, `5m`. */
  checkEvery?: string
  /** `--no-examples`:  its data is private, its rows kept in `~/.spell/places/<name>` (epic `data` P49). */
  examples?: boolean
  /** `--examples-into <folder>`:  its data is private, its rows kept there. */
  examplesInto?: string
  collections?: string
  samples?: string
  pictures?: string
  /** `--try-writes [lists]`:  on its first list, or each named, comma-separated. */
  tryWrites?: boolean | string
  ai?: boolean
}

/**
 * Run the command:  its exit code.
 * - `EXIT.ERRORS` when something needs a person:  it couldn't change a line for them.
 * - throws `CliError` for whatever stopped it, having written nothing
 */
export async function placeIngest(address: string, options: PlaceIngestOptions): Promise<number> {
  const {
    kind,
    into,
    name,
    keySecret,
    signedIn,
    docs,
    spec,
    tokenFrom,
    collections,
    samples,
    pictures,
    tryWrites,
    ai = true,
    examples = true,
    examplesInto,
    readOnly,
    rows,
    checkEvery
  } = options
  const dataIsPrivateIn = examplesInto ?? (examples ? undefined : "")
  const keyGoes = keyGoesFrom(options)
  return stoppedAsCliError(async () => {
    const ingest = await ingestFor(ai, !!signedIn)
    const result = await ingest.add({
      address,
      ...withValues({ kind, into, name, keySecret, signedIn, docs, spec, tokenFrom }),
      ...(dataIsPrivateIn !== undefined && { dataIsPrivateIn }),
      ...(keyGoes && { keyGoes }),
      ...(collections && { collections: collectionsIn(collections) }),
      ...(samples && { samples: samples.split(",").map((each) => each.trim()) }),
      ...(pictures && { pictures: pictures.split(",").map((each) => each.trim()) }),
      ...(tryWrites && { triesWrites: writesAskedIn(tryWrites) }),
      ...(readOnly && { readOnly: true }),
      ...(rows !== undefined && { rows: rowsFrom(rows) }),
      ...(checkEvery !== undefined && { checkEvery: secondsIn(checkEvery) })
    })
    printAdded(result)
    return CLI.EXIT.OK
  })
}

/** `--try-writes [lists]`:  bare, its first list that can take them;  else each collection named, comma-separated. */
export function writesAskedIn(tryWrites: true | string): WritesAsked {
  return tryWrites === true ? true : commaList(tryWrites)
}

/** `--rows`, a whole number above 0.  - throws `CliError` for anything else */
export function rowsFrom(rows: string): number {
  const count = Number(rows)
  if (!Number.isInteger(count) || count < 1) {
    throw new CLI.CliError(`spell place ingest:  --rows is a count, e.g. 20:  not "${rows}"`)
  }
  return count
}

/** The seconds `--check-every` says:  `30`, `30s`, `5m`, `1h`.  - throws `CliError` for anything else */
export function secondsIn(time: string): number {
  const [, amount, unit = "s"] = /^(\d+(?:\.\d+)?)\s*(s|m|h)?$/i.exec(time.trim()) ?? []
  if (amount === undefined) {
    throw new CLI.CliError(`spell place ingest:  --check-every is a time, e.g. 30s or 5m:  not "${time}"`)
  }
  return Number(amount) * { s: 1, m: 60, h: 3600 }[unit.toLowerCase() as "s" | "m" | "h"]
}

/**
 * Where the options say its key goes:  `undefined` for the usual way.
 * - throws `CliError` for both at once, or either with no key named
 */
function keyGoesFrom({ keySecret, keyHeader, keyInAddress }: PlaceIngestOptions): KeyGoes | undefined {
  if (keyHeader === undefined && keyInAddress === undefined) return undefined
  if (keyHeader !== undefined && keyInAddress !== undefined) {
    throw new CLI.CliError("spell place ingest:  a key goes in one place:  --key-header or --key-in-address, not both")
  }
  if (keySecret === undefined) {
    throw new CLI.CliError(
      "spell place ingest:  --key-header and --key-in-address say where a key goes:  name it too, --key-secret <NAME>"
    )
  }
  return keyHeader !== undefined ? { header: keyHeader } : { inAddress: keyInAddress! }
}

/**
 * `spell place update <file>`:  look again at the place described beside it.  Its exit code.
 * - `EXIT.ERRORS` when it couldn't change a line for someone.
 * - `dryRun`:  the same run, writing nothing:  it lists what it would take away, rename, retype and add.
 * - throws `CliError` for whatever stopped it, having written nothing
 */
export async function placeUpdate(
  file: string,
  { ai = true, address, formOnly, dryRun }: { ai?: boolean; address?: string; formOnly?: boolean; dryRun?: boolean }
): Promise<number> {
  if (formOnly) return placeFormOnly(file)
  return stoppedAsCliError(async () => {
    const ingest = await ingestFor(ai, describesSession(file))
    const result = await ingest.update(file, { ...withValues({ movedTo: address }), ...(dryRun && { dryRun }) })
    if (dryRun) printDryRun(result)
    else printUpdate(result)
    return result.couldntChange.length ? CLI.EXIT.ERRORS : CLI.EXIT.OK
  })
}

/** What `spell place update --dry-run` would do, having written nothing. */
function printDryRun({ file, description, wouldChange, couldntChange }: IngestResult): void {
  const { removed = [], renamed = [], retyped = [], added = [], kept = [] } = wouldChange ?? {}
  CLI.out(`A dry run:  looked again at ${description.about.name}, for ${file}, and wrote nothing.`)
  printList(`It would remove (${removed.length}):`, removed.length ? removed : ["Nothing."])
  printList(`It would rename (${renamed.length}):`, renamed.length ? renamed : ["Nothing."])
  printList(`It would retype (${retyped.length}):`, retyped.length ? retyped : ["Nothing."])
  printList(`It would add (${added.length}):`, added.length ? added : ["Nothing."])
  if (kept.length) printList(`It would keep, though its server's description doesn't name them (${kept.length}):`, kept)
  if (couldntChange.length) printList("What it couldn't change for you:", couldntChange)
}

/**
 * `spell place update <file> --form-only`:  moves each type's address and lines into its own block, asking no server
 * (epic `data` P67, Q147).  Its exit code.
 * - Writes only when every place the file compiles to comes out the same (`PlaceForm.moved()`);
 *   prints how many lines moved, and each line marked `// CHECK ME` for a person to read.
 * - Each action's web method, for those marks, from the place's description beside it, when it's there.
 * - throws `CliError`, having written nothing, when it would change what the file does
 */
export async function placeFormOnly(file: string): Promise<number> {
  return stoppedAsCliError(async () => {
    const text = readFileSync(file, "utf8")
    const moved = PlaceForm.moved(text, file, methodsBeside(file))
    if (moved.text === text) {
      CLI.out(`${file} is in the new form already:  nothing to move.`)
      return CLI.EXIT.OK
    }
    writeFileSync(file, moved.text)
    CLI.out(`Moved ${moved.moved} line(s) into their types' blocks in ${file}:  its places compile the same.`)
    printList(
      `Marked ${CHECK_ME}, for you to read (${moved.checkMe.length}):`,
      moved.checkMe.length ? moved.checkMe : ["None."]
    )
    return CLI.EXIT.OK
  })
}

/** Each action's web method, by its name, from the place's description beside `file`:  none when it has none. */
function methodsBeside(file: string): Record<string, string> {
  const path = descriptionPathFor(file)
  if (!existsSync(path)) return {}
  const { collections = {} } = JSON5.parse(readFileSync(path, "utf8")) as {
    collections?: Record<string, { operations?: Record<string, { method?: string }> }>
  }
  const methods: Record<string, string> = {}
  for (const { operations = {} } of Object.values(collections)) {
    for (const [name, { method }] of Object.entries(operations)) if (method) methods[name] = method
  }
  return methods
}

/**
 * `spell place verify <file>`:  try the place described beside it against a running server (epic `data` P49).
 * Its exit code.
 * - The deployment:  `--deployment`, else `SPELL_DEPLOYMENT`, else the first the project's file lists.
 * - `--fixtures [folder]`:  what it reads is saved as the place's saved answers, scrubbed.
 * - `EXIT.ERRORS` when anything failed, or it couldn't change a line for someone.
 * - throws `CliError` for whatever stopped it, having written nothing
 */
export async function placeVerify(
  file: string,
  {
    deployment = process.env.SPELL_DEPLOYMENT || undefined,
    tryWrites,
    fixtures
  }: { deployment?: string; tryWrites?: boolean | string; fixtures?: string | boolean }
): Promise<number> {
  return stoppedAsCliError(async () => {
    const ingest = await ingestFor(false, describesSession(file))
    const result = await ingest.verify(file, {
      ...(deployment && { deployment }),
      ...(tryWrites && { triesWrites: writesAskedIn(tryWrites) }),
      ...(fixtures && { savesAnswers: fixtures })
    })
    const { description, descriptionPath, changes, couldntChange } = result
    CLI.out(`Verified ${description.about.name}, for ${file}.  Its description:  ${descriptionPath}`)
    printList("What changed:", changes.length ? changes : ["Nothing."])
    if (couldntChange.length) printList("What it couldn't change for you:", couldntChange)
    // what the writes it was told to try answered:  else only its description says (epic `data` P55)
    if (tryWrites) printList("Writes:", [description.canDo.write])
    const failed = Object.entries(description.collections).filter(([, { state }]) => state?.is === "failed")
    if (failed.length)
      printList(
        "What failed:",
        failed.map(([name, { state }]) => `${name}:  ${state!.reason}`)
      )
    return failed.length || couldntChange.length ? CLI.EXIT.ERRORS : CLI.EXIT.OK
  })
}

/**
 * The steps, with the terminal and the disk:  asking an agent unless `ai` is off.
 * - `usesSession`:  loads the kept sessions, only then (the server's places are a lot to load).
 */
async function ingestFor(ai: boolean, usesSession: boolean): Promise<PlaceIngest> {
  const chosen = ai ? claudeRunnerFor(process.env, { ai }) : undefined
  const sessions = usesSession ? new (await import("spell/server/places")).PlaceSessions() : undefined
  // the environment's key, else one typed in once (`spell runbook`'s secret asks)
  const secrets = new (await import("spell/server")).SRV.Secrets()
  return new PlaceIngest({
    fetch: fetchWithFiles(globalThis.fetch),
    ask: askAtTerminal,
    files: diskFiles,
    readThrough: readThroughSpell,
    keyNamed: secrets.named,
    ...(sessions && { sessionNamed: (place: string) => sessions.named(place) }),
    say: (line) => CLI.err(line),
    ...(chosen && { claude: chosen.run, claudeVia: chosen.via })
  })
}

/** Does the description beside `file` say it's read signed in?  So only then are the sessions loaded. */
function describesSession(file: string): boolean {
  const description = file.replace(/\.spell$/, ".json5")
  return existsSync(description) && /["']?signedIn["']?\s*:/.test(readFileSync(description, "utf8"))
}

/** `run`'s exit code, its `IngestStopped` a `CliError`.  - throws `CliError`, and whatever else `run` throws */
async function stoppedAsCliError(run: () => Promise<number>): Promise<number> {
  try {
    return await run()
  } catch (error) {
    if (error instanceof IngestStopped) throw new CLI.CliError(error.message)
    throw error
  }
}

/** A piece of `--collections` that starts one of its own:  a path, or a name and a path. */
const NEW_COLLECTION = /^(?:[^=&?/]*=)?\//

/**
 * `--collections`, one entry each (epic `data` P33):
 * split at its commas, but a comma in a query's value stays in it,
 * as Open-Meteo's `forecasts=/v1/forecast?hourly=temperature_2m,precipitation` asks for both.
 * - After one with a query, a piece is a new one only when it's a path or a name and a path, `/x`, `x=/x`:
 *   else it's part of that query, `precipitation`, `wind_speed_10m&forecast_days=2`.
 */
export function collectionsIn(given: string): string[] {
  const entries: string[] = []
  for (const piece of given.split(",").map((each) => each.trim())) {
    const last = entries.at(-1)
    if (last?.includes("?") && !NEW_COLLECTION.test(piece)) entries[entries.length - 1] = `${last},${piece}`
    else entries.push(piece)
  }
  return entries
}

/** `values` without what's undefined. */
function withValues<Values extends Record<string, string | undefined>>(values: Values) {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value)) as {
    [Key in keyof Values]?: string
  }
}

////////////////
// ## What it's handed
////////////////

/** Asks at a terminal:  with none, there's no one to ask. */
export const askAtTerminal: AskSomeone = async ({ text, choices }) => {
  if (!process.stdin.isTTY || !process.stdout.isTTY) return undefined
  if (choices)
    return CLI.choose(
      text,
      choices.map((choice) => ({ value: choice, label: choice }))
    )
  return (await CLI.ask(text)) || undefined
}

/** A `fetch` that also reads a local file, by its path or its `file:` address, as a CSV is often just there. */
export function fetchWithFiles(fetch: typeof globalThis.fetch): typeof globalThis.fetch {
  return async (input, init) => {
    const address = input instanceof Request ? input.url : `${input instanceof URL ? input.href : input}`
    if (/^https?:/i.test(address)) return fetch(input, init)
    const path = address.startsWith("file:") ? fileURLToPath(address) : address
    if (!existsSync(path)) return new Response(`no such file:  ${path}`, { status: 404 })
    const type = /\.csv$/i.test(path) ? "text/csv" : "text/plain"
    return new Response(readFileSync(path), { headers: { "content-type": type } })
  }
}

/** Its files, on disk. */
export const diskFiles: IngestFiles = {
  read: async (path) => {
    const real = path.replace(/^~(?=\/|$)/, homedir())
    return existsSync(real) ? readFileSync(real, "utf8") : undefined
  },
  write: async (path, text) => writeFileSync(path, text),
  writeAway: async (path, text) => {
    const real = path.replace(/^~(?=\/|$)/, homedir())
    mkdirSync(dirname(real), { recursive: true })
    writeFileSync(real, text)
  },
  readDescription: async (path) =>
    existsSync(path) ? (JSON5.parse(readFileSync(path, "utf8")) as PlaceDescriptionOnDisk) : undefined,
  writeDescription: async (path, description) => {
    const text = existsSync(path)
      ? json5Edited(readFileSync(path, "utf8"), description)
      : `${DESCRIPTION_HEAD}${JSON.stringify(description, null, 2)}\n`
    writeFileSync(path, text)
  },
  listInProject: async (file, path) => {
    const projectFile = join(dirname(file), PROJECT_FILE)
    if (!existsSync(projectFile)) return
    const text = readFileSync(projectFile, "utf8")
    const project = JSON5.parse(text) as { development?: { apis?: string[] } }
    const named = basename(path)
    const apis = project.development?.apis ?? []
    if (apis.some((each) => basename(each) === named)) return
    project.development = { ...project.development, apis: [...apis, named] }
    writeFileSync(projectFile, json5Edited(text, project))
  },
  // the project's settings, its file's over its group's defaults:  a place only its group file lists is found too
  deploymentsOf: async (file, place) => {
    const projectFile = join(dirname(file), PROJECT_FILE)
    if (!existsSync(projectFile)) return undefined
    const project = JSON5.parse(readFileSync(projectFile, "utf8")) as {
      places?: Record<string, Record<string, Deployment>>
    }
    return (await withGroupDefaults(project, dirname(file))).places?.[place]
  },
  otherDescriptionsBeside: async (path) =>
    filesBeside(path)
      .filter((name) => /\.api(?:\.[a-z]{2})?\.json5$/.test(name) && name !== basename(descriptionPathFor(path)))
      .flatMap((name) => {
        try {
          return [descriptionFromDisk(JSON5.parse(readFileSync(join(dirname(path), name), "utf8")))]
        } catch {
          return []
        }
      }),
  otherSpellBeside: async (path) =>
    filesBeside(path)
      .filter((name) => name.endsWith(".spell") && name !== basename(path))
      .map((name) => readFileSync(join(dirname(path), name), "utf8")),
  namesInFolder: async (path) => (existsSync(path) ? readdirSync(path) : undefined)
}

/** The files in `path`'s folder. */
function filesBeside(path: string): string[] {
  const folder = dirname(path)
  return existsSync(folder) ? readdirSync(folder) : []
}

/**
 * Compile the Spell and really read each type through it, on `core`:  the same place, the same row reading, as a page has.
 * - Each read asks for a page, not every row;  one that answers only a search searches, as a program has to.
 * - For as long as it runs, `fetch` is the one it's handed, so it can't write, and it stops at a size;
 *   and a relative address means here, as no page says where it is.
 * - What the program complains of on the console is collected:  `Expected weird to be type 'number', got: 30-165`.
 * - So is a declared field no row filled:  the line that names it may be wrong.
 * - Every field is asked for:  what a type's `select` leaves out is what the program reads, and this one reads none.
 * - NEVER throws for a read that fails:  see `ReadThrough`.
 */
export const readThroughSpell: ReadThrough = async ({
  spell,
  types,
  byName = {},
  bySearch = {},
  byQuery = {},
  fetch,
  serverToken
}) => {
  const { core } = await import("spell/parser/core")
  const { runSpellFiles } = await import("spell/parser/spell/test/runSpell")
  const pageGlobals = globalThis as { location?: unknown; SPELL_SERVER?: unknown }
  const held = {
    fetch: globalThis.fetch,
    location: pageGlobals.location,
    server: pageGlobals.SPELL_SERVER,
    warn: console.warn,
    error: console.error
  }
  const complaints: string[] = []
  const complain = (...said: unknown[]) => void complaints.push(said.map(String).join(" "))
  globalThis.fetch = fetch
  Object.assign(globalThis, {
    location: { href: pathToFileURL(`${process.cwd()}/`).href },
    ...(serverToken !== undefined && { SPELL_SERVER: { token: serverToken } })
  })
  console.warn = complain
  console.error = complain
  try {
    const byType: Record<string, ReadOfType> = {}
    const problem = (error: unknown) => ({ rows: 0, problem: error instanceof Error ? error.message : String(error) })
    let classes: Record<string, unknown>
    try {
      core.resetRuntime()
      classes = runSpellFiles([{ path: "/Ingest.spell", contents: spell }])(Object.values(types).join(", "))
    } catch (error) {
      return { byType: Object.fromEntries(Object.keys(types).map((words) => [words, problem(error)])), complaints }
    }
    for (const [words, name] of Object.entries(types)) {
      try {
        const Class = classes[name] as (new () => unknown) & { savedIn: { select?: unknown } }
        delete Class.savedIn.select
        // found by name, with no list:  one read by a name it was looked at by
        const named = byName[words]
        if (named !== undefined) {
          const one = await core.savedThingWithId(Class, named)
          byType[words] = { rows: one ? 1 : 0 }
          for (const field of fieldsNeverFilled(Class, one ? [one] : []))
            complaints.push(`No row read filled ${words}'s "${field}".`)
          continue
        }
        // answering only a search:  searched, as a program has to
        const searched = bySearch[words]
        const search = searched && { search: { [searched.field]: searched.text } }
        // asked for by a query:  asked what it was looked at with, as a program has to
        const asked = byQuery[words]
        const filter = asked && { filter: { ...asked } }
        const list = await core.savedThings(Class, { page: { size: READ_ROWS }, ...search, ...filter })
        byType[words] = { rows: list.items.length }
        // a list that gives only names (`its lists give only each one's "name"`):  its first, read whole, says the rest
        const checked = givesOnly.test(spell) && list.items.length ? await readWhole(Class, list.items[0]!) : list.items
        for (const field of fieldsNeverFilled(Class, checked))
          complaints.push(`No row read filled ${words}'s "${field}".`)
      } catch (error) {
        byType[words] = problem(error)
      }
    }
    return { byType, complaints: withoutListsUnder(complaints, spell) }
  } finally {
    globalThis.fetch = held.fetch
    Object.assign(globalThis, { location: held.location, SPELL_SERVER: held.server })
    console.warn = held.warn
    console.error = held.error
  }
}

/** A place line saying a list is kept under each thing:  `a post's comments live at "/posts/{id}/comments"`. */
const LIST_UNDER = /^\s*- an? (.+)'s (.+) live at /gm

/**
 * `complaints`, less those of a list kept under each thing (epic `data` P30):
 * no row holds a post's comments, as they're read from the post's own address, the first time something reads them.
 */
function withoutListsUnder(complaints: readonly string[], spell: string): string[] {
  const under = [...spell.matchAll(LIST_UNDER)].map(
    ([, type, list]) =>
      `No row read filled ${type}'s "${list!.replace(/ (\p{L})/gu, (_, letter: string) => letter.toUpperCase())}".`
  )
  return complaints.filter((complaint) => !under.includes(complaint))
}

/** A place line saying its lists give only a little of each row:  `its lists give only each one's "name"`. */
const givesOnly = /^\s*- its lists give only each one's /m

/** How long it waits for a thing read whole, a tenth of a second at a time. */
const WHOLE_WAITS = 50

/**
 * `thing`, read whole:  reading the fields its list left out reads it from its address (`core`'s `listsGive`).
 * - Waits until one of them fills, or a while:  `[thing]` either way.
 */
async function readWhole(Class: new () => unknown, thing: unknown): Promise<unknown[]> {
  const unfilled = fieldsNeverFilled(Class, [thing])
  const before = unfilled.length
  if (!before) return [thing]
  // read for real, not only looking:  what asks for it whole
  void (thing as Record<string, unknown>)[unfilled[0]!]
  for (let waits = 0; waits < WHOLE_WAITS && fieldsNeverFilled(Class, [thing]).length === before; waits++) {
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  return [thing]
}

/**
 * Each field `Class` declares that none of `things` filled:  the server left it out, or sent nothing (`null`).
 * - Filled is what a row STORED (`peekProp()`), not a value unlike a new thing's (epic `data` I53):
 *   a yes or no that's no on every row, a count always 0, text always empty, are all the server's answer.
 * - A list is filled when one holds an item;  a date, when there is one.
 * - Only looking:  a field holding an address isn't following it.
 */
function fieldsNeverFilled(Class: new () => unknown, things: readonly unknown[]): string[] {
  if (!things.length) return []
  const usual = new Class() as Record<string, unknown>
  const isFilled = (thing: unknown, field: string) => {
    const value = whileOnlyShowing(() => (thing as Record<string, unknown>)[field])
    if (value instanceof Date) return true
    if (value && typeof value === "object" && "items" in value) return (value.items as unknown[]).length > 0
    const stored = peekProp<unknown>(thing, field)
    if (stored !== undefined) return stored !== null
    // nothing stored:  what it reads by itself, worked out from what is
    return value !== usual[field] && value !== undefined && value !== null
  }
  // Spell's own two times, which no line asked for, are no field the place was meant to fill
  const { times = [] } = (Class as { savedIn?: { times?: readonly string[] } }).savedIn ?? {}
  // nor what no place holds:  a link loaded by an id (epic `data-explorer` P7), whose id property is checked
  return [...schemaOf(Class).declared]
    .filter(([, info]) => (info as { inPlaces?: boolean }).inPlaces !== false)
    .filter(([field, info]) => !times.includes((info as { storedAs?: string }).storedAs ?? field))
    .map(([field]) => field)
    .filter((field) => !things.some((thing) => isFilled(thing, field)))
}

////////////////
// ## What it says
////////////////

/** What adding it did. */
function printAdded({ wrote, file, descriptionPath, description, spell, warnings }: IngestResult): void {
  if (!wrote) {
    CLI.out(
      `${file} already has ${description.about.name}:  nothing changed.  To look again:  spell place update ${file}`
    )
    return
  }
  CLI.out(`Added ${description.about.name} to ${file}.`)
  CLI.out(`Its description:  ${descriptionPath}`)
  CLI.out("")
  CLI.out(spell)
  printDescription(description, warnings)
}

/** What looking again did. */
function printUpdate({ file, descriptionPath, description, changes, couldntChange, warnings }: IngestResult): void {
  CLI.out(`Looked again at ${description.about.name}, for ${file}.  Its description:  ${descriptionPath}`)
  printList("What changed:", changes.length ? changes : ["Nothing."])
  if (couldntChange.length) printList("What it couldn't change for you:", couldntChange)
  printDescription(description, warnings)
}

/** What a run always says:  what it read through the Spell, and what Spell can't say. */
function printDescription(
  { collections, about, spellCantSay, notes }: PlaceDescription,
  warnings: readonly string[]
): void {
  CLI.out("")
  CLI.out(
    `Version:  ${about.version ? `${about.version.says} (${about.version.where})` : "it names none"}.  Looked at ${about.lookedAt}, shape ${about.fingerprint}.`
  )
  const reads = Object.entries(collections)
    .filter(([, { leftOut }]) => !leftOut)
    .map(([name, { state }]) =>
      // read from an OpenAPI description only:  never tried, so no count of rows yet (epic `data` P55)
      state?.is === "unverified" || state?.is === "untyped"
        ? `${name}:  not read yet, ${state.is}`
        : `${name}:  ${state?.rows ?? 0} rows${state?.readByTheLook ? ", by the look itself" : ""}${state?.reason ? ` -- ${state.reason}` : ""}`
    )
  const neverRead = Object.values(collections).filter(
    ({ leftOut, state }) => !leftOut && (state?.is === "unverified" || state?.is === "untyped")
  ).length
  if (neverRead) reads.push(`${neverRead} not read yet:  \`spell place verify\` reads each one`)
  printList("A read through the Spell found:", reads)
  if (spellCantSay.length) printList("What Spell can't say about it:", spellCantSay)
  if (notes.length) printList("To know:", notes)
  if (warnings.length) printList("Compiling says:", warnings)
}

/** A heading, and its lines as bullets. */
function printList(heading: string, lines: readonly string[]): void {
  CLI.out(heading)
  for (const line of lines) CLI.out(`- ${line}`)
}
