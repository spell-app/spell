import { core, App, View, Place, h, on } from "@spell/core"

export class Receta extends View {
  static elementTag = core.defineElement(this, "test-project")

  // su "título" es texto
  static { this.declareProp("título", { type: "text", declaredAt: { path: "/SalaEnVivo.es.spell", start: 898, end: 918 } }) }
  get título() { return this.getProp("título") }
  set título(value) { this.setProp("título", value) }

  onSomeoneElseChange(event) {
    cajaEnVivo.noticias = `Otra persona cambió ${this.título}`
  }

  draw() {
    return h("ui-form", { class: "recipe", "prop:value": this },
      h("ui-input", { name: "título", "aria-label": "Receta" })
    )
  }

  static savedIn = {
    place: "@spell/test/sala-en-vivo#recetario_familiar",
    collection: "recetas",
    times: ["created", "modified"]
  }

  // se guarda en el recetario familiar
  static { this.declareProp("creado", { type: "date", storedAs: "created", declaredAt: { path: "/SalaEnVivo.es.spell", start: 860, end: 894 } }) }
  get creado() { return this.getProp("creado") }
  set creado(value) { this.setProp("creado", value) }

  // se guarda en el recetario familiar
  static { this.declareProp("modificado", { type: "date", storedAs: "modified", declaredAt: { path: "/SalaEnVivo.es.spell", start: 860, end: 894 } }) }
  get modificado() { return this.getProp("modificado") }
  set modificado(value) { this.setProp("modificado", value) }
}

/** Una caja de recetas que comparten dos personas:  quién está, y qué cambió la otra (épica data P13) */
export class RecetarioFamiliar extends Place {}
export const recetarioFamiliar = core.place(new RecetarioFamiliar(), {
  name: "@spell/test/sala-en-vivo#recetario_familiar",
  kind: "room",
  at: "/api/rooms/recipes",
  unclearNumbers: ","
})

export class CajaEnVivo extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  // sus "noticias" es texto
  static { this.declareProp("noticias", { type: "text" }) }
  get noticias() { return this.getProp("noticias") }
  set noticias(value) { this.setProp("noticias", value) }

  // sus "cambios" es un número
  static { this.declareProp("cambios", { type: "number" }) }
  get cambios() { return this.getProp("cambios") }
  set cambios(value) { this.setProp("cambios", value) }

  agregarUna() {
    core.saveThing(new (core.classToMake(Receta))({ título: "Nueva" }))
  }

  draw() {
    return [
      h("ui-text", { class: "me" }, () => core.currentPerson().name),
      core.drawRead(() => core.peopleHere(), (persona) => h("ui-label", { class: "here" }, () => persona.nombre)),
      h("ui-text", { class: "news" }, () => this.noticias),
      h("ui-text", { class: "changes" }, () => this.cambios),
      h("ui-button", {
        class: "again",
        onClick: core.pressed(this, () => core.reloadSaved(Receta)),
        style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
      }, "Revisar ahora"),
      h("ui-button", {
        class: "add",
        onClick: core.pressed(this, () => this.agregarUna()),
        style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
      }, "Agregar una"),
      core.drawRead(async () => await core.savedThings(Receta, {}, "as drawn"), (receta) => core.drawThing(receta))
    ]
  }
}
export const cajaEnVivo = new CajaEnVivo()
core.describeAction(CajaEnVivo, "agregarUna", { title: "Agregar una", undoneAs: "Agregar una" })

on("a-receta-change", (event) => {
  const { receta } = event
  cajaEnVivo.cambios = cajaEnVivo.cambios + 1
})

if (!core.isCarryingOver) cajaEnVivo.start()
