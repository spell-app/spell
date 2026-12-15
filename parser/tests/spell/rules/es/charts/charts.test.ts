import { describe } from "vite-plus/test"
import { unitTestModuleRules } from "spell/parser/spell/test"
import { SP } from "spell/parser/spell"
import { core } from "spell/parser/core"

describe("testing spell module charts, in Spanish", () => {
  unitTestModuleRules(SP.Language.for("es").parser, "charts", core.resetRuntime)
})
