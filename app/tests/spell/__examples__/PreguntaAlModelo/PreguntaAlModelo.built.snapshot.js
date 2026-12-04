import { core, App, Place, h } from "@spell/core"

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
export class PreguntaAlModelo extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  static { this.declareProp("pregunta", { type: "text" }) }
  get pregunta() { return this.getProp("pregunta") }
  set pregunta(value) { this.setProp("pregunta", value) }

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
