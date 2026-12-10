import { core, App, View, Place, prop, drawn } from "@spell/core"
import { E, SpellElement } from "@spell/elements"

export class Receta extends View {
  static elementTag = core.defineElement(this, "test-project")

  // su "título" es texto
  @prop({ type: "text", declaredAt: { path: "/CajaDeRecetas.es.spell", start: 232, end: 252 } })
  accessor título!: string

  // sus "porciones" es un número
  @prop({ type: "number", declaredAt: { path: "/CajaDeRecetas.es.spell", start: 256, end: 284 } })
  accessor porciones!: number

  @drawn draw() {
    return (
      <ui-form class="recipe" prop:value={this}>
        <ui-input name="título" aria-label="Receta" />
        <ui-text class="servings">para {this.porciones}</ui-text>
        <ui-button class="remove" onClick={core.pressed(this, () => this.quitarEso())} style="cursor:var(--ui-control-cursor,pointer);user-select:none">
          Quitar
        </ui-button>
      </ui-form>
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
  @prop({ type: "date", storedAs: "created", declaredAt: { path: "/CajaDeRecetas.es.spell", start: 194, end: 228 } })
  accessor creado!: any /* spell: type unknown */

  // se guarda en el recetario familiar
  @prop({ type: "date", storedAs: "modified", declaredAt: { path: "/CajaDeRecetas.es.spell", start: 194, end: 228 } })
  accessor modificado!: any /* spell: type unknown */
}

/**
 * `<test-project-receta>`:  a receta, drawn in its own element, e.g. by `draw the receta`.
 * - The page defines its tag with this class:  `core.useElement()`, below.
 * - Its attributes are its receta's properties;  its methods call its receta's.
 * - What every view's element does, e.g. drawing its receta, is `SpellElement`'s.
 */
export class RecetaElement extends SpellElement<Receta> {
  @E.proto static vocabulary = SpellElement.vocabularyFor("test-project-receta", "receta", [
    { name: "título", kind: "string", description: "Its título." },
    { name: "porciones", kind: "number", description: "Its porciones." },
    { name: "creado", kind: "json", description: "Its creado." },
    { name: "modificado", kind: "json", description: "Its modificado." }
  ])

  quitarEso() {
    return this.currentThing?.quitarEso()
  }
}
core.useElement(Receta, RecetaElement)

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
  @prop({ type: "text" })
  accessor búsqueda!: string

  // su "borrador" es texto
  @prop({ type: "text" })
  accessor borrador!: string

  static { this.declareProp("coincidencias", { declaredAt: { path: "/CajaDeRecetas.es.spell", start: 709, end: 818 }, readsFrom: ["@spell/test/recetario#recetario_familiar"] }) }
  get coincidencias() { return core.waitedValue(this, "coincidencias", () => core.waitedSteps(this, function* () {
    return core.sortedBy(core.filter((yield* core.waitFor(core.savedThings(Receta, {}, "looks through"))), (receta: Receta) => core.includes(receta.título, this.búsqueda)), (item: Receta) => item.título)
  }), () => [this.búsqueda]) }

  agregarElBorrador() {
    if (this.borrador === "") return
    core.saveThing(new (core.classToMake(Receta))({ título: this.borrador, porciones: 2 }))
    this.borrador = ""
  }

  @drawn draw() {
    return [
      <ui-form class="box" prop:value={this}>
        <ui-input class="search" name="búsqueda" aria-label="Búsqueda" />
        <ui-input class="draft" name="borrador" aria-label="Receta nueva" />
        <ui-button class="add" onClick={core.pressed(this, () => this.agregarElBorrador())} style="cursor:var(--ui-control-cursor,pointer);user-select:none">
          Agregar
        </ui-button>
      </ui-form>,
      core.drawRead(() => this.coincidencias, (receta: Receta) => core.drawThing(receta), {
        waiting: () => <ui-loader class="waiting" />,
        none: () => <ui-text class="none">Todavía no hay recetas.</ui-text>,
        failed: () => <ui-message class="failed" color="red">
          No se puede llegar al recetario.
          <ui-button class="again" onClick={core.pressed(this, () => core.reloadSaved())} style="cursor:var(--ui-control-cursor,pointer);user-select:none">
            Reintentar
          </ui-button>
        </ui-message>
      })
    ]
  }
}

/**
 * `<test-project-app>`:  a caja de recetas, drawn in its own element, e.g. by `draw the caja de recetas`.
 * - The page defines its tag with this class:  `core.useElement()`, below.
 * - Its attributes are its caja de recetas's properties;  its methods call its caja de recetas's.
 * - What every view's element does, e.g. drawing its caja de recetas, is `SpellElement`'s.
 */
export class CajaDeRecetasElement extends SpellElement<CajaDeRecetas> {
  @E.proto static vocabulary = SpellElement.vocabularyFor("test-project-app", "caja de recetas", [
    { name: "búsqueda", kind: "string", description: "Its búsqueda." },
    { name: "borrador", kind: "string", description: "Its borrador." }
  ])

  agregarElBorrador() {
    return this.currentThing?.agregarElBorrador()
  }
}
core.useElement(CajaDeRecetas, CajaDeRecetasElement)
export const cajaDeRecetas = new CajaDeRecetas()
core.describeAction(CajaDeRecetas, "agregarElBorrador", { title: "Agregar el Borrador", undoneAs: "Agregar el Borrador" })

if (!core.isCarryingOver) cajaDeRecetas.start()

// each view type's tag, for the JSX
declare module "@solidjs/web/types/jsx.js" {
  namespace JSX {
    interface IntrinsicElements {
      /** `RecetaElement` */
      "test-project-receta": HTMLAttributes<HTMLElement> & { [attribute: string]: unknown }
      /** `CajaDeRecetasElement` */
      "test-project-app": HTMLAttributes<HTMLElement> & { [attribute: string]: unknown }
    }
  }
}
