import { proto } from "spell/util"
import { TypeSpecifierYesOrNo } from "./TypeSpecifierYesOrNo"

/**
 * `outline_specifier_yes_or_no` rule:  `yes or no` -- see `outline_specifier_enum`.
 * - Where it starts, as a choice's:  `yes or no, with default yes` (epic `data-explorer` P4), its `start`, which
 *   `define_property_has` makes its starting value.
 */
export class OutlineSpecifierYesOrNo extends TypeSpecifierYesOrNo {
  @proto static alias = "outline_specifier"
}
