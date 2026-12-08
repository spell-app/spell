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

  test("save as a file, from a step and from a button, its name any expression", () => {
    const { compiled, errors } = parsed(`a "shelf" is a thing
	its "name" is text
	its "report" is text
	to save it
		save its report as a file named "parts.csv"
		save its report + "\\n" as a file named its name + ".txt"
	to draw it
		<button onClick={save its report as a file named "boxes.csv"}>Download CSV</button>
`)
    expect(errors).toEqual([])
    expect(compiled).toContain('core.saveAsFile(this.report, "parts.csv")')
    expect(compiled).toContain('core.saveAsFile(this.report + "\\n", `${this.name}.txt`)')
    expect(compiled).toContain('core.saveAsFile(this.report, "boxes.csv")')
  })

  test("save as a file, in Spanish", () => {
    const { compiled, errors } = parsed(
      `un "estante" es una cosa
	su "informe" es texto
	para guardarlo
		guardar su informe como un archivo llamado "piezas.csv"
		guarda su informe como archivo llamado "piezas.txt"
`,
      "/Prueba.es.spell"
    )
    expect(errors).toEqual([])
    expect(compiled).toContain('core.saveAsFile(this.informe, "piezas.csv")')
    expect(compiled).toContain('core.saveAsFile(this.informe, "piezas.txt")')
  })

  test("`when the app is idle for` takes only a duration", () => {
    const { errors } = parsed(`when the app is idle for 5 apples
	print "away"
`)
    expect(errors.length).toBe(1)
  })

  test("round 2 (Q42):  the window scroll, the location's parts, charging, the tab shown, camera and microphone", () => {
    const { compiled, errors } = parsed(`studio is an app
	to draw it
		<stack>
			<video source="camera" />
			<text>{the window scroll}, {the window scroll x}, {the scroll position}</text>
			<text>{the latitude of the current location}, {the longitude of the current location}</text>
			<text>{the accuracy of the current location} meters;  the microphone is at {the microphone level}</text>
			<if the battery is charging>
				<text>Charging</text>
			</if>
		</stack>
	to record a clip
		use the back camera
		use the camera "FaceTime HD"
		show the camera
		set the microphone to "AirPods"
		record from the microphone for 5 seconds
		play it
		stop recording

when the browser tab is shown
	print "back"
`)
    expect(errors).toEqual([])
    for (const read of [
      "core.camera.draw()",
      "core.screen.scrollY",
      "core.screen.scrollX",
      "core.device.latitude",
      "core.device.longitude",
      "core.device.accuracy",
      "core.microphone.level",
      "core.device.batteryCharging",
      'core.camera.use("back")',
      'core.camera.useNamed("FaceTime HD")',
      "core.camera.show()",
      'core.microphone.useNamed("AirPods")',
      "yield core.recordFromMicrophone(5)",
      "core.play(it)",
      "core.microphone.stopRecording()",
      'on("browser-tab-shown"'
    ]) {
      expect(compiled).toContain(read)
    }
  })

  test("a repeat at a file's top, named, stopped by its name;  one while a condition holds (Q42)", () => {
    const { compiled, errors } = parsed(`every 2 seconds, called "polling"
	print "checking"

every second while the window width > 600
	print "wide"

to quit
	stop "polling"
`)
    expect(errors).toEqual([])
    expect(compiled).toContain('core.every(2, () => core.console.log("checking"), { name: "polling" })')
    expect(compiled).toContain("{ while: () => core.screen.width > 600 }")
    expect(compiled).toContain('core.stop("polling")')
  })

  test("in a type's outline, a repeat's `while` is a getter, its name in its description (Q42)", () => {
    const { compiled, errors } = parsed(`clock is an app
	its "ticks" is a number
	every 2 seconds while its ticks < 10, called "tick"
		add 1 to its ticks
`)
    expect(errors).toEqual([])
    expect(compiled).toContain("get every2SecondsWhile()")
    expect(compiled).toContain(
      'core.addTimer(Clock, "every2Seconds", { seconds: 2, while: "every2SecondsWhile", name: "tick" })'
    )
  })

  test("in Spanish, round 2;  `la posición de` a list's item still reads as the lists' (Q42)", () => {
    const { compiled, errors } = parsed(
      `estudio es una aplicación
	para dibujarlo
		<pila>
			<vídeo fuente="cámara" />
			<texto>{el desplazamiento de la ventana}, {el desplazamiento x de la ventana}</texto>
			<texto>{la posición de desplazamiento}, {la latitud de la ubicación actual}, {el nivel del micrófono}</texto>
		</pila>
	para grabar un clip
		usar la cámara frontal
		mostrar la cámara
		fijar el micrófono a "AirPods"
		grabar del micrófono durante 5 segundos
		dejar de grabar
		detener "sondeo"
	para buscar
		fijar nombres a ["a", "b"]
		fijar desplazamiento a "b"
		imprimir la posición de desplazamiento en nombres

cada 2 segundos, llamado "sondeo"
	imprimir 1

cuando la pestaña del navegador se muestra
	imprimir "de vuelta"
`,
      "/Prueba.es.spell"
    )
    expect(errors).toEqual([])
    for (const read of [
      "core.camera.draw()",
      "core.screen.scrollY",
      "core.screen.scrollX",
      "core.device.latitude",
      "core.microphone.level",
      'core.camera.use("front")',
      "core.camera.show()",
      'core.microphone.useNamed("AirPods")',
      "core.recordFromMicrophone(5)",
      "core.microphone.stopRecording()",
      'core.stop("sondeo")',
      'core.every(2, () => core.console.log(1), { name: "sondeo" })',
      'on("browser-tab-shown"',
      "spellPosition(positionOf(nombres, desplazamiento))"
    ]) {
      expect(compiled).toContain(read)
    }
  })

  test("a program's own `microphone`, `current location` and `window scroll` win (Q42)", () => {
    const { compiled, errors, warnings } = parsed(`to look
	set microphone to "mine"
	set the microphone to "AirPods"
	set current location to 4
	print the latitude of the current location
	set window scroll to 2
	print the window scroll
`)
    expect(errors).toEqual([])
    expect(compiled).not.toContain("core.microphone")
    expect(compiled).toContain("currentLocation.latitude")
    expect(compiled).not.toContain("core.screen.scrollY")
    expect(warnings.join()).toContain('This program has its own "window scroll"')
  })
})
