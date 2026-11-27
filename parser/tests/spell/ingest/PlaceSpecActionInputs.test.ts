/**
 * A server's action's inputs, written under its line from the description (epic `data` I114, Owen's pick for I113):
 * `to move a job is at "/api/jobs/{id}/move/{queue}"`, then `its "queue" is text` under it.
 * - What the thing gives isn't listed:  its id, and a body named in the description's schemas, its own row.
 * - A body written out for this action alone is:  its `reason`.
 * - The file it writes reads clean, the action's inputs read as the action's, never its type's fields.
 */
import { describe, expect, test } from "vite-plus/test"

import { readThroughSpell } from "spell/parser/cli/placeIngest"
import { parseSpellProject } from "spell/parser/spell/test"
import { PlaceIngest } from "spell/parser/spell/ingest/PlaceIngest"
import { descriptionFromDisk, descriptionOnDisk } from "spell/parser/spell/ingest/PlaceOnDisk"
import type { OpenApiDocument } from "spell/parser/spell/ingest/PlaceSpec"
import type { IngestFiles, PlaceDescription } from "spell/parser/spell/ingest/ingest.types"

const JOBS_AT = "https://jobs.example.test"
const SPEC_AT = `${JOBS_AT}/openapi.json`

/** An answer of this schema. */
function answers(schema: object): object {
  return { responses: { "200": { content: { "application/json": { schema } } } } }
}

/** A body of this schema. */
function takes(schema: object): object {
  return { requestBody: { content: { "application/json": { schema } } } }
}

const DOCUMENT: OpenApiDocument = {
  openapi: "3.1.0",
  info: { title: "Jobs", version: "1.0.0" },
  paths: {
    "/api/jobs": { get: answers({ type: "array", items: { $ref: "#/components/schemas/Job" } }) },
    "/api/jobs/{id}": { get: answers({ $ref: "#/components/schemas/Job" }) },
    "/api/jobs/{id}/move/{queue}": {
      post: {
        parameters: [{ name: "queue", in: "path", required: true, schema: { type: "string" } }],
        ...answers({ $ref: "#/components/schemas/Job" })
      }
    },
    "/api/jobs/{id}/close": {
      post: { ...takes({ type: "object", properties: { reason: { type: "string" } } }), ...answers({}) }
    },
    "/api/jobs/{id}/rerun": { post: { ...takes({ $ref: "#/components/schemas/Job" }), ...answers({}) } }
  },
  components: {
    schemas: {
      Job: {
        type: "object",
        properties: { id: { type: "integer" }, status: { type: "string" } },
        required: ["id", "status"]
      }
    }
  }
} as OpenApiDocument

/** The jobs service, its description its own:  `into` the file it writes. */
async function ingested(into = "Jobs.api.spell"): Promise<string> {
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
    otherSpellBeside: async () => []
  }
  const ingest = new PlaceIngest({
    fetch: (async (input: RequestInfo | URL) => {
      const url = `${input instanceof Request ? input.url : input}`
      return url === SPEC_AT ? Response.json(DOCUMENT) : Response.json({ detail: "Not Found" }, { status: 404 })
    }) as typeof globalThis.fetch,
    ask: async () => undefined,
    files,
    readThrough: readThroughSpell,
    sleep: async () => {},
    now: () => new Date("2026-11-27T12:00:00Z")
  })
  await ingest.add({ address: JOBS_AT, spec: SPEC_AT, into, name: "job service" })
  return texts.get(into)!
}

describe("a server's action's inputs (epic `data` I114)", () => {
  test("each listed under its action;  the thing's own id and row aren't", async () => {
    const spell = await ingested()
    expect(spell).toContain(`\tto move a job is at "/api/jobs/{id}/move/{queue}"\n\t\tits "queue" is text\n`)
    expect(spell).toContain(`\tto close a job is at "/api/jobs/{id}/close"\n\t\tits "reason" is text\n`)
    expect(spell).toMatch(/\tto rerun a job is at "\/api\/jobs\/\{id\}\/rerun"\n(?!\t\t)/)
    const { files } = parseSpellProject([{ path: "/Jobs.api.spell", contents: spell }])
    expect(files[0]!.errors).toEqual([])
    expect(files[0]!.compiled).not.toContain('declareProp("queue"')
  })
})
