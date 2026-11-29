import { describe, expect, test } from "vite-plus/test"

import { parseSpellProject } from "spell/parser/spell/test"

/**
 * The browser's live values in a project (epic `solid-2-final` P35, Q41):  what they compile to in a drawing, in an
 * outline and at a file's top, in English and Spanish;  and a program's own of those words winning, with its warning
 * (S131).
 * - Each rule's own tests, in both languages:  the events module's.
 */

/** `contents`, parsed whole, as `path`:  what it compiled to, its errors and its warnings. */
function parsed(contents: string, path = "/Test.spell") {
  return parseSpellProject([{ path, contents }]).files[0]!
}

const DASHBOARD = `a "card" is a thing
	when it comes on screen
		print "seen"
	when it goes off screen
		print "gone"
	to draw it
		<text>{its visible width} wide</text>

dashboard is an app
	to draw it
		<stack>
			<text>The window is {the window width} by {the window height}.</text>
			<if dark mode is on>
				<text>Dark</text>
			</if>
			<text>The mouse is at {the mouse x}, {the mouse y}.</text>
			<text>It is {now as a short time}.</text>
			<if the device is offline>
				<text>Offline</text>
			</if>
		</stack>

when the browser tab is hidden
	print "hidden"

when the app is idle for 5 minutes
	print "away"
`

describe("the browser's live values, in a project", () => {
  test("in a drawing, an outline and at a file's top", () => {
    const { compiled, errors, warnings } = parsed(DASHBOARD)
    expect(errors).toEqual([])
    expect(warnings.join()).not.toContain("its own")
    expect(compiled).toContain("core.screen.width")
    expect(compiled).toContain("core.screen.height")
    expect(compiled).toContain("core.screen.darkMode")
    expect(compiled).toContain("core.input.mouseX")
    expect(compiled).toContain("core.device.offline")
    expect(compiled).toContain("core.screen.visibleWidthOf(this)")
    expect(compiled).toContain("onComesOnScreen(")
    expect(compiled).toContain("onGoesOffScreen(")
    expect(compiled).toContain('on("browser-tab-hidden"')
    expect(compiled).toContain("core.whenIdle(300,")
  })

  test("in Spanish", () => {
    const { compiled, errors } = parsed(
      `tablero es una aplicación
	para dibujarlo
		<texto>{el ancho de la ventana} por {el alto de la ventana}; {la x del ratón}</texto>

cuando la aplicación está inactiva durante 30 segundos
	imprimir "fuera"
`,
      "/Prueba.es.spell"
    )
    expect(errors).toEqual([])
    expect(compiled).toContain("core.screen.width")
    expect(compiled).toContain("core.screen.height")
    expect(compiled).toContain("core.input.mouseX")
    expect(compiled).toContain("core.whenIdle(30,")
  })

  test("a type with its own `visible width` reads it, and warns that it hides the word", () => {
    const { compiled, errors, warnings } = parsed(`a "card" is a thing
	its "visible width" is a number
	to draw it
		<text>{its visible width}</text>
`)
    expect(errors).toEqual([])
    expect(compiled).toContain("this.visibleWidth")
    expect(compiled).not.toContain("visibleWidthOf")
    expect(warnings.join()).toContain('A card has its own "visible width"')
  })

  test("the browser's actions", () => {
    const { compiled, errors } = parsed(`a "recipe" is a thing
	its "link" is text
	to share it
		copy its link to the clipboard
		share its link titled "Soup"
		send a system notification "Shared"
		go full screen
`)
    expect(errors).toEqual([])
    expect(compiled).toContain("core.copyToClipboard(this.link)")
    expect(compiled).toContain('core.share(this.link, "Soup")')
    expect(compiled).toContain('core.sendSystemNotification("Shared")')
    expect(compiled).toContain("core.screen.goFullScreen()")
  })

  test("`when the app is idle for` takes only a duration", () => {
    const { errors } = parsed(`when the app is idle for 5 apples
	print "away"
`)
    expect(errors.length).toBe(1)
  })
})
