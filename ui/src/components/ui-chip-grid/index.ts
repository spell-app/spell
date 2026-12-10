/**
 * The chip grid family:  defines `<ui-chip-grid>` and exports its component, `UIChipGrid`.
 * - SIDE EFFECT:  importing it defines the tag.
 * - Also the library's `spell/ui/ui-chip-grid` entry (its size is in `notes/report.md`).
 */

import { UIChipGrid } from "./UIChipGrid"

UIChipGrid.define()

export { UIChipGrid }
export type { ChipGridTexts } from "./UIChipGrid"
