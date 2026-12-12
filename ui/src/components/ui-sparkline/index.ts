/**
 * The sparkline family:  defines `<ui-sparkline>`, and exports
 * - its component, `UISparkline`
 * - its DOM element class, `DOMSparklineElement`
 * - `SparkDrawing`, where everything in one goes
 * - SIDE EFFECT:  importing it defines the tag.
 * - Also the library's `spell/ui/ui-sparkline` entry.
 * - No chart library:  it draws its own small `<svg>`, so it costs a page a few kB, not `<ui-chart>`'s Plot.
 */

import { DOMSparklineElement, UISparkline } from "./UISparkline"
import { SparkDrawing } from "./SparkDrawing"

UISparkline.define()

export { UISparkline, DOMSparklineElement, SparkDrawing }
