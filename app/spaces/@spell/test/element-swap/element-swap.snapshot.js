import { core, App, h } from "@spell/core"

core.heading("An app drawn with an element of its own project:  its component pack's `<swap-badge>`")
///////////////////////////////////////////////////////////////////////////////////////////
// ## An app drawn with an element of its own project:  its component pack's `<swap-badge>`
///////////////////////////////////////////////////////////////////////////////////////////
/** The run page's swap test (`elementSwap.test.ts`) changes the badge's code, and checks the page swaps it in place. */
export class BadgeBoard extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  draw() {
    return h("div", { class: "Board" }, h("swap-badge", "Swapped in place"))
  }
}
export const badgeBoard = new BadgeBoard()

core.heading("Start")
//## Start
if (!core.isCarryingOver) badgeBoard.start()
