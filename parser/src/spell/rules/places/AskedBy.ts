import { fieldNamed, PlaceDetail, textIn, type MovedLine, type PlaceDetailValue } from "./PlaceDetail"
import type { P } from "spell/parser/parser"

/**
 * `asked_by` rule:  the fields a web server's things are asked for by, each a query parameter (epic `data` P33).
 * - e.g. `- forecasts are asked for by their latitude and longitude`:
 *   Open-Meteo's, `/v1/forecast?latitude=52.52&longitude=13.41`
 * - So a read says each:
 *   `every forecast where its latitude is 52.52 and its longitude is 13.41` asks for that place's,
 *   and `every forecast` won't compile, saying what to give (`EveryThing.refusalWithoutQuery()`).
 * - Its answer is for those values, whatever it says it's for:  the server's nearest, `52.5126`.
 * - Each field by its words, as `it searches names with "search"` names them:  several words joined, `their instance-id`.
 * - A field holding a list of values asks with each, the question repeated:
 *   `measurements are asked for by their device-ids`, `?device_ids=a&device_ids=b`.
 * - Compiles to `collections: { forecasts: { askedBy: ["latitude", "longitude"] } }`, which `RestPlace` reads.
 */
export class AskedBy extends PlaceDetail<"collection|fields"> {
  /** In its type's block now (epic `data` P67, Q143):  `it is asked for by its latitude and longitude`. */
  protected movedToType(match: P.MatchFor<this>): MovedLine | undefined {
    const { collection, fields } = match.groups
    const type = PlaceDetail.typedListOf(match, `${collection.raw}`)
    // its fields as written, after `by their`:  `latitude and longitude`
    const words =
      textIn(fields) ||
      match.inputText
        .split("\n")[0]!
        .replace(/^.*?\b(?:by|por)\s+(?:their|its|sus?)?\s*/i, "")
        .trim()
    return type && { type, line: PlaceDetail.typeLine(match, "askedBy", { fields: words }) }
  }

  detailOf(match: P.MatchFor<this>): PlaceDetailValue {
    const name = PlaceDetail.listNamed(match, match.groups.collection)
    const askedBy = match.groups.fields.items.map((item: P.Match) => fieldNamed(textIn(item)))
    return { collections: { [name]: { askedBy } } }
  }
}
