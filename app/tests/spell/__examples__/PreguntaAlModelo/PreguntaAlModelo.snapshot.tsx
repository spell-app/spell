import { core, App, Place, prop, derived, drawn } from "@spell/core"
import { E, SpellElement } from "@spell/elements"

core.heading("Un modelo:  Claude, de Anthropic, que contesta palabra a palabra")
//////////////////////////////////////////////////////////////////////
// ## Un modelo:  Claude, de Anthropic, que contesta palabra a palabra
//////////////////////////////////////////////////////////////////////
// De dónde vienen las respuestas.  Lo que se dibuja está en PreguntaAlModelo.es.spell.
// La clave es tuya, y nunca está en el programa:  la lee el servidor de páginas de Spell, que la añade a cada pregunta.
// Ponla en la terminal desde la que arrancas el servidor de páginas (`export ANTHROPIC_API_KEY=...`),
// o en el archivo ~/.spell/secrets/ANTHROPIC_API_KEY, y vuelve a arrancar el servidor de páginas.

export class Modelo extends Place {}
export const modelo = core.place(new Modelo(), {
  name: "@spell/examples/PreguntaAlModelo#modelo",
  kind: "anthropic model",
  keyNamed: "ANTHROPIC_API_KEY",
  model: "claude-sonnet-5-5",
  mostTokens: 2000,
  servedAt: "/api/places/projects/@spell/examples/PreguntaAlModelo/modelo",
  unclearNumbers: ","
})
// -----------
core.heading("Pregunta al modelo")
////////////////////////
// ## Pregunta al modelo
////////////////////////
// Una pregunta, y la respuesta de un modelo de IA, palabra a palabra mientras se escribe.
// La pregunta sale al dejar su campo o pulsar Intro (`aplicar="al salir"`):
// cada letra escrita sería una pregunta por sí sola, y cada pregunta cuesta.
// Dónde está el modelo, y su clave, está en PreguntaAlModelo.api.es.spell.

export class PreguntaAlModelo extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  // su "pregunta" es texto
  @prop({ type: "text" })
  accessor pregunta!: string

  /** Lo que dice el modelo, que crece mientras llega */
  @derived get respuesta() {
    return core.answerAsItComes(this, "la respuesta del modelo a la pregunta, a medida que llega", "@spell/examples/PreguntaAlModelo#modelo", "say", () => this.pregunta)
  }

  @drawn draw() {
    return (
      <es-contenedor>
        <es-pila espaciado="lg">
          <es-encabezado tamano="grande">Pregunta al modelo</es-encabezado>
          <es-formulario prop:value={this} aplicar="al salir">
            <es-entrada name="pregunta" placeholder="Pregunta algo al modelo" aria-label="Tu pregunta" />
          </es-formulario>
          {core.drawIf(() => core.isStillWaiting(() => this.respuesta), () => <>
            <es-texto tamano="pequeño" color="gris">Pensando…</es-texto>
          </>)}
          <es-texto párrafo={true}>{this.respuesta}</es-texto>
        </es-pila>
      </es-contenedor>
    )
  }
}

/**
 * `<test-project-app>`:  a pregunta al modelo, drawn in its own element, e.g. by `draw the pregunta al modelo`.
 * - The page defines its tag with this class:  `core.useElement()`, below.
 * - Its attributes are its pregunta al modelo's properties;  its methods call its pregunta al modelo's.
 * - What every view's element does, e.g. drawing its pregunta al modelo, is `SpellElement`'s.
 */
export class PreguntaAlModeloElement extends SpellElement<PreguntaAlModelo> {
  @E.proto static vocabulary = SpellElement.vocabularyFor("test-project-app", "pregunta al modelo", [
    { name: "pregunta", kind: "string", description: "Its pregunta." }
  ])
}
core.useElement(PreguntaAlModelo, PreguntaAlModeloElement)
export const preguntaAlModelo = new PreguntaAlModelo()
// -----------
if (!core.isCarryingOver) preguntaAlModelo.start()

// each view type's tag, for the JSX
declare module "@solidjs/web/types/jsx.js" {
  namespace JSX {
    interface IntrinsicElements {
      /** `PreguntaAlModeloElement` */
      "test-project-app": HTMLAttributes<HTMLElement> & { [attribute: string]: unknown }
    }
  }
}
