import { describe, expect, test } from "vite-plus/test"

import { readThroughSpell } from "spell/parser/cli/placeIngest"
import { parseSpellProject } from "spell/parser/spell/test"
import { PlaceIngest } from "spell/parser/spell/ingest/PlaceIngest"
import { descriptionFromDisk, descriptionOnDisk } from "spell/parser/spell/ingest/PlaceOnDisk"
import type { OpenApiDocument } from "spell/parser/spell/ingest/PlaceSpec"
import type { IngestFiles, PlaceDescription } from "spell/parser/spell/ingest/ingest.types"

/**
 * What `spell place verify` and `update` do with a list left out, and with a list another place beside it also has.
 * - A list a person marks left out in the description loses the lines the tool wrote for it;  a person's stay.
 * - A list the description already shows is never newly left out as a copy of another place's, whichever was read
 *   first.
 */

const LAB = "https://lab.test"
const SPEC_AT = `${LAB}/openapi.json`

/** A list answer of `schema`'s rows. */
function listOf(schema: string): unknown {
  return {
    "200": {
      description: "OK",
      content: { "application/json": { schema: { type: "array", items: { $ref: `#/components/schemas/${schema}` } } } }
    }
  }
}

/** A list answer its description says nothing of. */
const UNDESCRIBED = { "200": { description: "OK", content: { "application/json": { schema: {} } } } }

/** A lab:  its devices and loads typed, its jobs and health plain addresses, with no schema. */
const LAB_DOCUMENT: OpenApiDocument = {
  openapi: "3.1.0",
  info: { title: "Lab", version: "1.0.0" },
  paths: {
    "/api/devices": { get: { responses: listOf("Device") } },
    "/api/loads": { get: { responses: listOf("Load") } },
    "/api/jobs": { get: { responses: UNDESCRIBED } },
    "/health": { get: { responses: UNDESCRIBED } }
  },
  components: {
    schemas: {
      Device: { type: "object", properties: { id: { type: "string" }, name: { type: "string" } } },
      Load: { type: "object", properties: { id: { type: "string" }, weight: { type: "number" } } }
    }
  }
} as OpenApiDocument

/** A console beside it, whose jobs and health are typed:  the lab's, read through it. */
const CONSOLE_DOCUMENT: OpenApiDocument = {
  openapi: "3.1.0",
  info: { title: "Console", version: "1.0.0" },
  paths: {
    "/api/v1/proxy/jobs": { get: { responses: listOf("Job") } },
    "/api/v1/proxy/health": { get: { responses: listOf("Health") } }
  },
  components: {
    schemas: {
      Job: { type: "object", properties: { id: { type: "string" }, state: { type: "string" } } },
      Health: { type: "object", properties: { id: { type: "string" }, ok: { type: "boolean" } } }
    }
  }
} as OpenApiDocument

const CONSOLE_AT = "https://console.test"

/** Places in one folder, each served its own description. */
function folder() {
  const texts = new Map<string, string>()
  const descriptions = new Map<string, PlaceDescription>()
  const files: IngestFiles = {
    read: async (path) => texts.get(path),
    write: async (path, text) => void texts.set(path, text),
    readDescription: async (path) => {
      const held = descriptions.get(path)
      return held && descriptionOnDisk(held)
    },
    writeDescription: async (path, description) =>
      void descriptions.set(path, descriptionFromDisk(structuredClone(description))),
    otherSpellBeside: async (path) => [...texts].filter(([at]) => at !== path).map(([, text]) => text),
    otherDescriptionsBeside: async (path) =>
      [...descriptions].filter(([at]) => at !== path.replace(/\.spell$/, ".json5")).map(([, each]) => each)
  }
  const served = new Map<string, OpenApiDocument>([
    [SPEC_AT, LAB_DOCUMENT],
    [`${CONSOLE_AT}/openapi.json`, CONSOLE_DOCUMENT]
  ])
  const ingest = new PlaceIngest({
    fetch: (async (input: RequestInfo | URL) => {
      const url = `${input instanceof Request ? input.url : input}`
      const document = served.get(url)
      return document ? Response.json(document) : new Response("nope", { status: 404 })
    }) as typeof globalThis.fetch,
    ask: async () => undefined,
    files,
    readThrough: readThroughSpell,
    sleep: async () => {},
    now: () => new Date("2026-12-05T12:00:00Z")
  })
  const lab = () => ingest.add({ address: LAB, spec: SPEC_AT, into: "Lab.api.spell", name: "lab" })
  const console = () =>
    ingest.add({
      address: CONSOLE_AT,
      spec: `${CONSOLE_AT}/openapi.json`,
      into: "Console.api.spell",
      name: "console"
    })
  return { ingest, texts, descriptions, served, lab, console }
}

/** `spell`'s errors, compiled alone. */
function errorsOf(spell: string, path = "/Lab.api.spell"): unknown[] {
  return parseSpellProject([{ path, contents: spell }]).files[0]!.errors
}

/** The lab's description, with `list` marked left out by a person. */
function leaveOut(descriptions: Map<string, PlaceDescription>, list: string): void {
  const description = descriptions.get("Lab.api.json5")!
  description.collections[list]!.leftOut = "a person left it out"
}

describe("a list a person marks left out in the description", () => {
  test("loses the lines the tool wrote for it at the next verify:  its type and its fields", async () => {
    const { ingest, texts, descriptions, lab } = folder()
    const { spell: first } = await lab()
    expect(first).toMatch(/^a "load" is a thing\n\tit is loaded from "\/api\/loads"$/m)
    leaveOut(descriptions, "loads")
    const { spell } = await ingest.verify("Lab.api.spell")
    expect(spell).not.toMatch(/\/api\/loads/)
    expect(spell).not.toMatch(/"load"/)
    expect(spell).not.toMatch(/weight/)
    // the others as they were
    expect(spell).toMatch(/^a "device" is a thing\n\tit is loaded from "\/api\/devices"$/m)
    expect(texts.get("Lab.api.spell")).toBe(spell)
    expect(errorsOf(spell)).toEqual([])
  })

  test("and at the next update", async () => {
    const { ingest, descriptions, lab } = folder()
    await lab()
    leaveOut(descriptions, "loads")
    const { spell, couldntChange } = await ingest.update("Lab.api.spell")
    expect(spell).not.toMatch(/\/api\/loads|"load"|weight/)
    expect(couldntChange).toEqual([])
    expect(errorsOf(spell)).toEqual([])
  })

  test("a line a person wrote in its type's block stays, and so does the type, for them to remove", async () => {
    const { ingest, texts, descriptions, lab } = folder()
    await lab()
    texts.set(
      "Lab.api.spell",
      texts
        .get("Lab.api.spell")!
        .replace(`\tits "weight" is a number\n`, `\tits "weight" is a number\n\tits "crate" is text\n`)
    )
    leaveOut(descriptions, "loads")
    const { spell } = await ingest.verify("Lab.api.spell")
    expect(spell).toMatch(/^a "load" is a thing\n\tits "crate" is text$/m)
    expect(spell).not.toMatch(/\/api\/loads|weight/)
  })

  test("stays out at the verify after:  nothing comes back", async () => {
    const { ingest, descriptions, lab } = folder()
    await lab()
    leaveOut(descriptions, "loads")
    const { spell: once } = await ingest.verify("Lab.api.spell")
    const { spell: twice, changes } = await ingest.verify("Lab.api.spell")
    expect(twice).toBe(once)
    expect(changes.join("\n")).not.toMatch(/load/i)
  })
})

describe("beside another place with the same lists, typed", () => {
  /** The lists it shows, by address. */
  const shown = (description: PlaceDescription) =>
    Object.values(description.collections)
      .filter(({ leftOut }) => !leftOut)
      .map(({ at }) => at)
      .sort()

  test("an update keeps the lists its description shows:  none is newly left out as a copy", async () => {
    const { ingest, descriptions, lab, console } = folder()
    await lab()
    const before = shown(descriptions.get("Lab.api.json5")!)
    expect(before).toEqual(["/api/devices", "/api/jobs", "/api/loads", "/health"])
    await console()
    const { spell, description } = await ingest.update("Lab.api.spell")
    expect(shown(description)).toEqual(before)
    expect(spell).toMatch(/"\/api\/jobs"/)
    expect(spell).toMatch(/"\/health"/)
  })

  test("which place is looked at again first doesn't matter:  the same lists either way", async () => {
    const one = folder()
    await one.lab()
    await one.console()
    await one.ingest.update("Lab.api.spell")
    await one.ingest.update("Console.api.spell")
    const other = folder()
    await other.lab()
    await other.console()
    await other.ingest.update("Console.api.spell")
    await other.ingest.update("Lab.api.spell")
    for (const place of ["Lab.api.json5", "Console.api.json5"]) {
      expect(shown(one.descriptions.get(place)!)).toEqual(shown(other.descriptions.get(place)!))
    }
    expect(shown(one.descriptions.get("Lab.api.json5")!)).toEqual([
      "/api/devices",
      "/api/jobs",
      "/api/loads",
      "/health"
    ])
    expect(one.texts.get("Lab.api.spell")).toBe(other.texts.get("Lab.api.spell"))
  })

  test("a first ingest beside it still leaves a copy out, saying which place has its rows", async () => {
    const { descriptions, lab, console } = folder()
    await console()
    await lab()
    const description = descriptions.get("Lab.api.json5")!
    expect(description.collections.jobs!.leftOut).toMatch(/its rows are console's jobs/)
  })
})

describe("a list its server's description doesn't name", () => {
  /** The lab's description without its loads:  a route the server has, its description leaves out. */
  const WITHOUT_LOADS = structuredClone(LAB_DOCUMENT)
  delete WITHOUT_LOADS.paths!["/api/loads"]

  /** The lab ingested, its loads read by a verify, then its description served without them. */
  async function verifiedThenDropped(loads: "verified" | "failed") {
    const place = folder()
    await place.lab()
    const description = place.descriptions.get("Lab.api.json5")!
    description.collections.loads!.state =
      loads === "verified"
        ? { is: "verified", at: "2026-12-04T10:00:00.000Z", deployment: "prod", rows: 3 }
        : { is: "failed", at: "2026-12-04T10:00:00.000Z", deployment: "prod", status: 500, reason: "it broke" }
    place.served.set(SPEC_AT, WITHOUT_LOADS)
    return place
  }

  test("verified by spell place verify, an update keeps it:  its type, its lines, marked, and the run says so", async () => {
    const { ingest } = await verifiedThenDropped("verified")
    const { spell, description, changes, wouldChange } = await ingest.update("Lab.api.spell")
    expect(spell).toMatch(/^a "load" is a thing\n\tit is loaded from "\/api\/loads"$/m)
    expect(spell).toMatch(/^\tits "weight" is a number$/m)
    expect(description.collections.loads).toMatchObject({
      at: "/api/loads",
      notInItsDescription: expect.stringMatching(
        /^Not in the server's description:  .* on 2026-12-04, on its prod deployment/
      )
    })
    expect(changes).toContainEqual(
      expect.stringMatching(/^Kept loads \(\/api\/loads\), not in the server's description/)
    )
    expect(wouldChange!.removed).toEqual([])
    expect(errorsOf(spell)).toEqual([])
  })

  test("never verified, it goes, as the description says", async () => {
    const { ingest } = await verifiedThenDropped("failed")
    const { description, wouldChange } = await ingest.update("Lab.api.spell")
    expect(description.collections.loads).toBeUndefined()
    expect(wouldChange!.removed).toContainEqual(expect.stringMatching(/^The list loads \(\/api\/loads\) is gone/))
  })

  test("in the description again, its mark goes", async () => {
    const place = await verifiedThenDropped("verified")
    await place.ingest.update("Lab.api.spell")
    place.served.set(SPEC_AT, LAB_DOCUMENT)
    const { description } = await place.ingest.update("Lab.api.spell")
    expect(description.collections.loads!.notInItsDescription).toBeUndefined()
  })
})

describe("spell place update --dry-run", () => {
  /** The lab's description with its devices' name gone and their weight a number, and its jobs gone. */
  const CHANGED = structuredClone(LAB_DOCUMENT)
  delete CHANGED.paths!["/api/jobs"]
  const device = CHANGED.components!.schemas!.Device as { properties: Record<string, unknown> }
  delete device.properties.name
  const load = CHANGED.components!.schemas!.Load as { properties: Record<string, unknown> }
  load.properties.weight = { type: "string" }

  test("lists what it would remove and retype, and writes nothing", async () => {
    const { ingest, texts, descriptions, lab, served } = folder()
    await lab()
    const spell = texts.get("Lab.api.spell")
    const description = structuredClone(descriptions.get("Lab.api.json5"))
    served.set(SPEC_AT, CHANGED)
    const { wrote, wouldChange } = await ingest.update("Lab.api.spell", { dryRun: true })
    expect(wrote).toBe(false)
    expect(texts.get("Lab.api.spell")).toBe(spell)
    expect(descriptions.get("Lab.api.json5")).toEqual(description)
    expect(wouldChange!.removed).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^The list jobs \(\/api\/jobs\) is gone/),
        `devices's "name" is gone.`,
        expect.stringMatching(/^From the Spell:  Removed:  its "name" is text/)
      ])
    )
    expect(wouldChange!.retyped).toEqual(
      expect.arrayContaining([
        `loads's "weight":  number => text.`,
        expect.stringMatching(/^In the Spell:  Changed:  its "weight" is text/)
      ])
    )
  })

  test("lists the lines it would add, as the real run adds them", async () => {
    const { ingest, texts, lab, served } = folder()
    await lab()
    const spell = texts.get("Lab.api.spell")
    const added = structuredClone(LAB_DOCUMENT)
    const schema = added.components!.schemas!.Device as { properties: Record<string, unknown> }
    schema.properties.serial = { type: "string" }
    served.set(SPEC_AT, added)
    const dry = await ingest.update("Lab.api.spell", { dryRun: true })
    expect(texts.get("Lab.api.spell")).toBe(spell)
    expect(dry.wouldChange!.added).toEqual([expect.stringMatching(/^To the Spell:  Added:  its "serial" is text/)])
    const real = await ingest.update("Lab.api.spell")
    expect(real.changes).toContainEqual(expect.stringMatching(/^Added:  its "serial" is text/))
    expect(real.wouldChange).toEqual(dry.wouldChange)
  })

  test("the run after it, for real, does what it listed", async () => {
    const { ingest, lab, served } = folder()
    await lab()
    served.set(SPEC_AT, CHANGED)
    const dry = await ingest.update("Lab.api.spell", { dryRun: true })
    const real = await ingest.update("Lab.api.spell")
    expect(real.wrote).toBe(true)
    expect(real.spell).toBe(dry.spell)
    expect(real.wouldChange).toEqual(dry.wouldChange)
  })
})
