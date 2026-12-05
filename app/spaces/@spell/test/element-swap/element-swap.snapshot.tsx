import { core, App, drawn } from "@spell/core"
import { E, SpellElement } from "@spell/elements"

core.heading("An app drawn with an element of its own project:  its component pack's `<swap-badge>`")
///////////////////////////////////////////////////////////////////////////////////////////
// ## An app drawn with an element of its own project:  its component pack's `<swap-badge>`
///////////////////////////////////////////////////////////////////////////////////////////
/** The run page's swap test (`elementSwap.test.ts`) changes the badge's code, and checks the page swaps it in place. */
export class BadgeBoard extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  @drawn draw() {
    return (
      <div class="Board">
        <swap-badge>Swapped in place</swap-badge>
      </div>
    )
  }
}

/**
 * `<test-project-app>`:  a badge board, drawn in its own element, e.g. by `draw the badge board`.
 * - The page defines its tag with this class:  `core.useElement()`, below.
 * - Its attributes are its badge board's properties;  its methods call its badge board's.
 * - What every view's element does, e.g. drawing its badge board, is `SpellElement`'s.
 */
export class BadgeBoardElement extends SpellElement<BadgeBoard> {
  @E.proto static vocabulary = SpellElement.vocabularyFor("test-project-app", "badge board", [])
}
core.useElement(BadgeBoard, BadgeBoardElement)
export const badgeBoard = new BadgeBoard()

core.heading("Start")
//## Start
if (!core.isCarryingOver) badgeBoard.start()

// each view type's tag, for the JSX
declare module "@solidjs/web/types/jsx.js" {
  namespace JSX {
    interface IntrinsicElements {
      /** `BadgeBoardElement` */
      "test-project-app": HTMLAttributes<HTMLElement> & { [attribute: string]: unknown }
    }
  }
}
