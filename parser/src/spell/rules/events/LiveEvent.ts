import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { Priority } from "spell/parser/spell/rules/rules.types"
import { On } from "./On"

/**
 * `live_event` rule:  run this as one of the browser's live values changes (epic `solid-2-final` P35, Q41):
 * `when the browser tab is hidden:`, and in a template's outline `- when it comes on screen:`,
 * `- when it goes off screen:`.
 * - Its event is fixed, the same in every language:  `browser-tab-hidden`, `comes-on-screen`, `goes-off-screen`
 *   (the core's `TAB_EVENTS`, `ON_SCREEN_EVENTS`, `screen.ts`).
 *   - The tab's goes to everyone, as `trigger` sends:  the app and each page by their own handler, then the program's
 *     own `on ...` listeners.
 *   - A thing's is sent to it as its drawing scrolls into view or out (`- when it comes on screen:` is
 *     `onComesOnScreen()`), by the page that draws it.
 * - Each moment is its own registration, `specialize()`d with its event.
 * - Above `On`, which would read the same words as an event of their own (`Priority.specific`).
 */
export class LiveEvent extends On {
  /** What `specialize()` takes:  its event's name. */
  declare static readonly SpecializeWith: { event: string }
  @proto static priority = Priority.specific
  @proto static event = "browser-tab-hidden"

  /** Its event, whatever its words:  see the class. */
  ownEventName(_match: P.MatchFor<On>): string {
    return this.event
  }
}

/** Declared, so a `specialize()`d instance reads its own. */
export interface LiveEvent {
  event: string
}
