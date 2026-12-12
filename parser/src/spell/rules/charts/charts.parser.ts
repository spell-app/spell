/**
 * The `charts` rule module's parser:  each of its rule files registers on it (`charts.addRule()`),
 * and `rules/index.ts` combines it into `spellParser`.
 * - A file of its own, so a rule file can import it without importing its siblings.
 */
// Import directly to avoid circular import
import { SpellParser } from "spell/parser/spell/SpellParser"

/** Rule module for charts (epic `ui-chart` P2):  `draw a bar chart of the sales with ...`, one-off charts, chart types. */
export const charts = new SpellParser({ module: "charts" })
