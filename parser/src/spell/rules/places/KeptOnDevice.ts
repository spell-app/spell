import { PlaceDetail, type PlaceDetailValue } from "./PlaceDetail"
import { Wording } from "spell/parser/spell/rules/expressions"
import { SpellType } from "spell/parser/spell/rules/types"
import type { P } from "spell/parser/parser"

/** How many bytes each of a size's units is:  as a disk says, a megabyte is a million. */
export const SIZE_UNIT_BYTES: Readonly<Record<string, number>> = { kb: 1e3, mb: 1e6, gb: 1e9 }

/**
 * `kept_on_device` rule:  keep a copy of what a place reads on each device that reads it (epic `data` P36).
 * - e.g. `- keep a copy on each device`, `- keep a copy on each device, up to 20 MB`
 * - Opt-in:  without it, nothing a place reads is kept, and every visit reads the server.
 * - Each device that runs the program keeps its own copy, each person's apart:  nothing is sent between devices.
 * - What's kept is fresh until the place's next check time (`check it once a day at 5am`):
 *   - while it's fresh, a page draws from it with no request
 *   - once it's stale, a page draws from it at once, reading the server behind it (`DeviceCopy`)
 * - Its size limit:  50 MB, unless it says;  over it, what was read least recently is discarded.
 * - Compiles to `keptOnDevice: true`, or with a limit, its bytes:  `keptOnDevice: 20000000`.
 * - The old words, `keep a copy on this device`, still read the same, with a warning:  one of Spell's old forms,
 *   `each-device` (`SP.OLD_FORMS`;  the language's `retiredRuleWords`), which `spell lint --fix` rewrites
 *   (epic `data` Q126).
 */
export class KeptOnDevice extends PlaceDetail<"size?|unit?"> {
  /** Notes the old words, `this device`, for the line's warning. */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens)
    return match?.is(KeptOnDevice) ? SpellType.noteRetiredLiterals(match) : match
  }

  detailOf(match: P.MatchFor<this>): PlaceDetailValue {
    const { size, unit } = match.groups
    if (!size) return { keptOnDevice: true }
    return { keptOnDevice: Number(size.raw) * (SIZE_UNIT_BYTES[Wording.meaningOf(unit) ?? "mb"] ?? 1) }
  }
}
