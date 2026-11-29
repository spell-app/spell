import { core, App, drawn } from "@spell/core"
import { E, SpellElement } from "@spell/elements"

core.heading("Valores vivos")
///////////////////
// ## Valores vivos
///////////////////
// Lo que sabe el navegador, al día por sí solo:  ni temporizador ni oyente del programa.
// Cada línea de abajo se redibuja solo cuando cambia lo que muestra:  cambia el tamaño de la ventana, mueve el ratón,
// pon tu ordenador en modo oscuro, o apaga su wifi.
// La cámara y el micrófono esperan a sus botones:  el navegador te pregunta antes.

export class ValorVivos extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  @drawn draw() {
    return (
      <es-contenedor ancho="32em">
        <es-segmento relleno="lg">
          <es-encabezado tamano="grande">Valores vivos</es-encabezado>
          <es-pila espaciado="sm">
            <es-texto class="window">La ventana mide {core.screen.width} por {core.screen.height} píxeles.</es-texto>
            <es-texto class="screen">
              {core.drawIf(() => core.screen.isSize("small"), () => <>Es del tamaño de un teléfono.</>, () => <>Es más grande que un teléfono.</>)}
            </es-texto>
            <es-texto class="mode">
              {core.drawIf(() => core.screen.darkMode, () => <>Tu ordenador está en modo oscuro.</>, () => <>Tu ordenador está en modo claro.</>)}
            </es-texto>
            <es-texto class="mouse">El ratón está en {core.input.mouseX}, {core.input.mouseY}.</es-texto>
            <es-texto class="clock">Son las {core.dateAs(core.now(), "long time")}</es-texto>
            <es-texto class="online">
              {core.drawIf(() => core.device.offline, () => <>Este dispositivo no tiene conexión.</>, () => <>Este dispositivo tiene conexión.</>)}
            </es-texto>
            <es-texto class="scroll">Está desplazada {core.screen.scrollY} píxeles hacia abajo.</es-texto>
          </es-pila>
          <es-pila direccion="horizontal">
            {core.drawAction(this, "mirarPorLaCámara")}
            {core.drawAction(this, "grabarUnClip")}
          </es-pila>
        </es-segmento>
      </es-contenedor>
    )
  }

  mirarPorLaCámara() {
    core.camera.show()
  }

  /** 3 segundos del micrófono, y luego se reproducen */
  grabarUnClip(): PromiseLike<void> {
    return core.steps(this, function* grabarUnClip() {
      const it = (yield* core.waitFor(core.recordFromMicrophone(3)))
      core.play(it)
    })
  }
}

/**
 * `<test-project-app>`:  a valor vivos, drawn in its own element, e.g. by `draw the valor vivos`.
 * - The page defines its tag with this class:  `core.useElement()`, below.
 * - Its attributes are its valor vivos's properties;  its methods call its valor vivos's.
 * - What every view's element does, e.g. drawing its valor vivos, is `SpellElement`'s.
 */
export class ValorVivosElement extends SpellElement<ValorVivos> {
  @E.proto static vocabulary = SpellElement.vocabularyFor("test-project-app", "valor vivos", [])

  mirarPorLaCámara() {
    return this.currentThing?.mirarPorLaCámara()
  }

  grabarUnClip() {
    return this.currentThing?.grabarUnClip()
  }
}
core.useElement(ValorVivos, ValorVivosElement)
export const valoresVivos = new ValorVivos()
core.describeAction(ValorVivos, "mirarPorLaCámara", { title: "Mirar por la Cámara", undoneAs: "Mirar por la Cámara" })
core.describeAction(ValorVivos, "grabarUnClip", { title: "Grabar un Clip", undoneAs: "Grabar un Clip" })
// -----------
if (!core.isCarryingOver) valoresVivos.start()

// each view type's tag, for the JSX
declare module "@solidjs/web/types/jsx.js" {
  namespace JSX {
    interface IntrinsicElements {
      /** `ValorVivosElement` */
      "test-project-app": HTMLAttributes<HTMLElement> & { [attribute: string]: unknown }
    }
  }
}
