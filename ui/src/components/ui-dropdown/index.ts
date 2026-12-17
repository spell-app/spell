/**
 * The dropdown family:  defines `<ui-dropdown>`, `<ui-item-group>` and `<ui-item-header>`, and exports their
 * components.
 * - Also the `dropdown` lib entry (`spell/ui/ui-dropdown`), measured in `notes/report.md`.
 * - SIDE EFFECT:  importing it defines `<ui-item>` (through `spell/ui/components/ui-item`, first,
 *   so the dropdown can read upgraded items), then `<ui-item-group>`, `<ui-item-header>` and `<ui-dropdown>`.
 * - `UIItem` belongs to the `item` family (`spell/ui/ui-item`, shared with list and menu):
 *   it isn't exported here.
 */

import { UIDropdown } from "./UIDropdown"
import { UIItemGroup } from "./UIItemGroup"
import { UIItemHeader } from "./UIItemHeader"

import "spell/ui/components/ui-item"

UIItemGroup.define()
UIItemHeader.define()
UIDropdown.define()

export { UIDropdown, UIItemGroup, UIItemHeader }
