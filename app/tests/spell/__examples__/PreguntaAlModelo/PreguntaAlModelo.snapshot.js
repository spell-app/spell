import { core, App, Place, h } from "@spell/core"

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
  static { this.declareProp("pregunta", { type: "text" }) }
  get pregunta() { return this.getProp("pregunta") }
  set pregunta(value) { this.setProp("pregunta", value) }

  /** Lo que dice el modelo, que crece mientras llega */
  get respuesta() {
    return core.answerAsItComes(
      this,
      "la respuesta del modelo a la pregunta, a medida que llega",
      "@spell/examples/PreguntaAlModelo#modelo",
      "say",
      () => this.pregunta
    )
  }

  draw() {
    return h("es-contenedor",
      h("es-pila", { espaciado: "lg" },
        h("es-encabezado", { tamano: "grande" }, "Pregunta al modelo"),
        h("es-formulario", { "prop:value": this, aplicar: "al salir" },
          h("es-entrada", { name: "pregunta", placeholder: "Pregunta algo al modelo", "aria-label": "Tu pregunta" })
        ),
        () => core.drawIf(() => core.isStillWaiting(() => this.respuesta), () => [h("es-texto", { tamano: "pequeño", color: "gris" }, "Pensando…")]),
        h("es-texto", { párrafo: true }, () => this.respuesta)
      )
    )
  }
}
export const preguntaAlModelo = new PreguntaAlModelo()
// -----------
if (!core.isCarryingOver) preguntaAlModelo.start()
