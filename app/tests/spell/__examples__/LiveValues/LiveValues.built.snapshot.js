import { core, App, h } from "@spell/core"

export class LiveValue extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  draw() {
    return h("ui-container", { width: "32em" },
      h("ui-segment", { padding: "lg" },
        h("ui-header", { size: "large" }, "Live Values"),
        h("ui-stack", { spacing: "sm" },
          h("ui-text", { class: "window" },
            "The window is ",
            () => core.screen.width,
            " by ",
            () => core.screen.height,
            " pixels."
          ),
          h("ui-text", { class: "screen" },
            () => core.drawIf(() => core.screen.isSize("small"), () => ["That's a phone's size."], () => ["That's bigger than a phone."])
          ),
          h("ui-text", { class: "mode" },
            () => core.drawIf(() => core.screen.darkMode, () => ["Your computer is in dark mode."], () => ["Your computer is in light mode."])
          ),
          h("ui-text", { class: "mouse" },
            "The mouse is at ",
            () => core.input.mouseX,
            ", ",
            () => core.input.mouseY,
            "."
          ),
          h("ui-text", { class: "clock" }, "It is ", () => core.dateAs(core.now(), "long time"), "."),
          h("ui-text", { class: "online" },
            () => core.drawIf(() => core.device.offline, () => ["This device is offline."], () => ["This device is online."])
          ),
          h("ui-text", { class: "scroll" }, "It's scrolled ", () => core.screen.scrollY, " pixels down.")
        ),
        h("ui-stack", { direction: "horizontal" },
          core.drawAction(this, "lookThroughTheCamera"),
          core.drawAction(this, "recordAClip")
        )
      )
    )
  }

  lookThroughTheCamera() {
    core.camera.show()
  }

  recordAClip() {
    return core.steps(this, function* recordAClip() {
      const it = yield core.recordFromMicrophone(3)
      core.play(it)
    })
  }
}
export const liveValues = new LiveValue()
core.describeAction(LiveValue, "lookThroughTheCamera", { title: "Look Through the Camera", undoneAs: "Look Through the Camera" })
core.describeAction(LiveValue, "recordAClip", { title: "Record a Clip", undoneAs: "Record a Clip" })
// -----------
if (!core.isCarryingOver) liveValues.start()
