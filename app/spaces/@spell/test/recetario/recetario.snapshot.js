import { core, App, View, Place, h } from "@spell/core"

export class Receta extends View {
  static elementTag = core.defineElement(this, "test-project")

  // su "título" es texto
  static { this.declareProp("título", { type: "text", declaredAt: { path: "/CajaDeRecetas.es.spell", start: 232, end: 252 } }) }
  get título() { return this.getProp("título") }
  set título(value) { this.setProp("título", value) }

  // sus "porciones" es un número
  static { this.declareProp("porciones", { type: "number", declaredAt: { path: "/CajaDeRecetas.es.spell", start: 256, end: 284 } }) }
  get porciones() { return this.getProp("porciones") }
  set porciones(value) { this.setProp("porciones", value) }

  draw() {
    return h("ui-form", { class: "recipe", "prop:value": this },
      h("ui-input", { name: "título", "aria-label": "Receta" }),
      h("ui-text", { class: "servings" }, "para ", () => this.porciones),
      h("ui-button", {
        class: "remove",
        onClick: core.pressed(this, () => this.quitarEso()),
        style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
      }, "Quitar")
    )
  }

  quitarEso() {
    core.removeSaved(this)
  }

  static savedIn = {
    place: "@spell/test/recetario#recetario_familiar",
    collection: "recetas",
    times: ["created", "modified"]
  }

  // se guarda en el recetario familiar
  static { this.declareProp("creado", { type: "date", storedAs: "created", declaredAt: { path: "/CajaDeRecetas.es.spell", start: 194, end: 228 } }) }
  get creado() { return this.getProp("creado") }
  set creado(value) { this.setProp("creado", value) }

  // se guarda en el recetario familiar
  static { this.declareProp("modificado", { type: "date", storedAs: "modified", declaredAt: { path: "/CajaDeRecetas.es.spell", start: 194, end: 228 } }) }
  get modificado() { return this.getProp("modificado") }
  set modificado(value) { this.setProp("modificado", value) }
}

/** La línea que cambia otro servidor:  tests/spell/recipeBox.test.ts solo cambia esta, para cada uno que prueba */
export class RecetarioFamiliar extends Place {}
export const recetarioFamiliar = core.place(new RecetarioFamiliar(), {
  name: "@spell/test/recetario#recetario_familiar",
  kind: "in memory database",
  unclearNumbers: ","
})

core.describeAction(Receta, "quitarEso", { title: "Quitar Eso", undoneAs: "Quitar receta" })

export class CajaDeRecetas extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  // su "búsqueda" es texto
  static { this.declareProp("búsqueda", { type: "text" }) }
  get búsqueda() { return this.getProp("búsqueda") }
  set búsqueda(value) { this.setProp("búsqueda", value) }

  // su "borrador" es texto
  static { this.declareProp("borrador", { type: "text" }) }
  get borrador() { return this.getProp("borrador") }
  set borrador(value) { this.setProp("borrador", value) }

  static { this.declareProp("coincidencias", { declaredAt: { path: "/CajaDeRecetas.es.spell", start: 709, end: 818 }, readsFrom: ["@spell/test/recetario#recetario_familiar"] }) }
  get coincidencias() { return core.waitedValue(this, "coincidencias", () => core.waitedSteps(this, function* () {
    return core.sortedBy(core.filter(yield core.savedThings(Receta, {}, "looks through"), (receta) => core.includes(receta.título, this.búsqueda)), (item) => item.título)
  }), () => [this.búsqueda]) }

  agregarElBorrador() {
    if (this.borrador === "") return
    core.saveThing(new (core.classToMake(Receta))({ título: this.borrador, porciones: 2 }))
    this.borrador = ""
  }

  draw() {
    return [
      h("ui-form", { class: "box", "prop:value": this },
        h("ui-input", { class: "search", name: "búsqueda", "aria-label": "Búsqueda" }),
        h("ui-input", { class: "draft", name: "borrador", "aria-label": "Receta nueva" }),
        h("ui-button", {
          class: "add",
          onClick: core.pressed(this, () => this.agregarElBorrador()),
          style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
        }, "Agregar")
      ),
      core.drawRead(() => this.coincidencias, (receta) => core.drawThing(receta), {
        waiting: () => h("ui-loader", { class: "waiting" }),
        none: () => h("ui-text", { class: "none" }, "Todavía no hay recetas."),
        failed: () => h("ui-message", { class: "failed", color: "red" },
          "No se puede llegar al recetario.",
          h("ui-button", {
            class: "again",
            onClick: core.pressed(this, () => core.reloadSaved()),
            style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
          }, "Reintentar")
        )
      })
    ]
  }
}
export const cajaDeRecetas = new CajaDeRecetas()
core.describeAction(CajaDeRecetas, "agregarElBorrador", { title: "Agregar el Borrador", undoneAs: "Agregar el Borrador" })

if (!core.isCarryingOver) cajaDeRecetas.start()
