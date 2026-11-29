import { core, App, drawn } from "@spell/core"
import { E, SpellElement } from "@spell/elements"

core.heading("Live Values")
/////////////////
// ## Live Values
/////////////////
// What the browser knows, kept up to date by itself:  no timer, no listener of the program's own.
// Each line below redraws only when what it shows changes:  resize the window, move the mouse,
// switch your computer to dark mode, or turn off its wifi.
// The camera and the microphone wait for their buttons:  the browser asks you first.

export class LiveValue extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  @drawn draw() {
    return (
      <ui-container width="32em">
        <ui-segment padding="lg">
          <ui-header size="large">Live Values</ui-header>
          <ui-stack spacing="sm">
            <ui-text class="window">The window is {core.screen.width} by {core.screen.height} pixels.</ui-text>
            <ui-text class="screen">
              {core.drawIf(() => core.screen.isSize("small"), () => <>That's a phone's size.</>, () => <>That's bigger than a phone.</>)}
            </ui-text>
            <ui-text class="mode">
              {core.drawIf(() => core.screen.darkMode, () => <>Your computer is in dark mode.</>, () => <>Your computer is in light mode.</>)}
            </ui-text>
            <ui-text class="mouse">The mouse is at {core.input.mouseX}, {core.input.mouseY}.</ui-text>
            <ui-text class="clock">It is {core.dateAs(core.now(), "long time")}.</ui-text>
            <ui-text class="online">
              {core.drawIf(() => core.device.offline, () => <>This device is offline.</>, () => <>This device is online.</>)}
            </ui-text>
            <ui-text class="scroll">It's scrolled {core.screen.scrollY} pixels down.</ui-text>
          </ui-stack>
          <ui-stack direction="horizontal">
            {core.drawAction(this, "lookThroughTheCamera")}
            {core.drawAction(this, "recordAClip")}
          </ui-stack>
        </ui-segment>
      </ui-container>
    )
  }

  lookThroughTheCamera() {
    core.camera.show()
  }

  /** 3 seconds from the microphone, then played back */
  recordAClip(): PromiseLike<void> {
    return core.steps(this, function* recordAClip() {
      const it = (yield* core.waitFor(core.recordFromMicrophone(3)))
      core.play(it)
    })
  }
}

/**
 * `<test-project-app>`:  a live value, drawn in its own element, e.g. by `draw the live value`.
 * - The page defines its tag with this class:  `core.useElement()`, below.
 * - Its attributes are its live value's properties;  its methods call its live value's.
 * - What every view's element does, e.g. drawing its live value, is `SpellElement`'s.
 */
export class LiveValueElement extends SpellElement<LiveValue> {
  @E.proto static vocabulary = SpellElement.vocabularyFor("test-project-app", "live value", [])

  lookThroughTheCamera() {
    return this.currentThing?.lookThroughTheCamera()
  }

  recordAClip() {
    return this.currentThing?.recordAClip()
  }
}
core.useElement(LiveValue, LiveValueElement)
export const liveValues = new LiveValue()
core.describeAction(LiveValue, "lookThroughTheCamera", { title: "Look Through the Camera", undoneAs: "Look Through the Camera" })
core.describeAction(LiveValue, "recordAClip", { title: "Record a Clip", undoneAs: "Record a Clip" })
// -----------
if (!core.isCarryingOver) liveValues.start()

// each view type's tag, for the JSX
declare module "@solidjs/web/types/jsx.js" {
  namespace JSX {
    interface IntrinsicElements {
      /** `LiveValueElement` */
      "test-project-app": HTMLAttributes<HTMLElement> & { [attribute: string]: unknown }
    }
  }
}
