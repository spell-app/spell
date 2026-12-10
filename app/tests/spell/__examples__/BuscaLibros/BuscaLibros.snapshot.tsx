import { core, Thing, List, App, Place, prop, thing, drawn } from "@spell/core"
import { E, SpellElement } from "@spell/elements"

core.heading("Open Library:  libros, encontrados por su título")
//////////////////////////////////////////////////////
// ## Open Library:  libros, encontrados por su título
//////////////////////////////////////////////////////
// Un servidor que lleva otra gente, y lo que guarda.  Lo que se dibuja con ello está en BuscaLibros.es.spell.
// No tiene una lista de todos los libros, solo una búsqueda:  un programa la usa, `cada libro donde su título incluye ...`.
// Sus portadas son imágenes en otro servidor, covers.openlibrary.org, cada dirección hecha con el número de portada del libro.

export class Libro extends Thing {
  // su "título" es texto, guardado como "title"
  @prop({ type: "text", storedAs: "title", declaredAt: { path: "/BuscaLibros.api.es.spell", start: 686, end: 729 } })
  accessor título!: string

  // sus "autores" es una lista de texto, guardada como "author_name"
  @prop({ itemType: "text", storedAs: "author_name", init: () => new List<string>({ instanceType: "text" }), declaredAt: { path: "/BuscaLibros.api.es.spell", start: 731, end: 795 } })
  accessor autores!: List<string>

  // su "año" es un número, guardado como "first_publish_year"
  @prop({ type: "number", storedAs: "first_publish_year", declaredAt: { path: "/BuscaLibros.api.es.spell", start: 797, end: 854 } })
  accessor año!: number

  /** la dirección de una imagen */
  // su "portada" es texto, guardada como "cover_i"
  //   -- la dirección de una imagen
  @prop({ type: "text", storedAs: "cover_i", declaredAt: { path: "/BuscaLibros.api.es.spell", start: 856, end: 934 } })
  accessor portada!: string

  @drawn draw() {
    return (
      <es-tarjeta class="book">
        <es-imagen src={this.portada} alt="" aspect-ratio="2:3" crop={true} />
        <es-contenido>
          <es-encabezado>{this.título}</es-encabezado>
          <es-meta>{core.getItemAt(this.autores, 0)} · {this.año}</es-meta>
        </es-contenido>
      </es-tarjeta>
    )
  }

  static savedIn = {
    place: "@spell/examples/BuscaLibros#biblioteca_abierta",
    collection: "libros",
    times: ["created", "modified"], select: ["título", "autores", "año", "portada"] }

  // vive en biblioteca abierta
  @prop({ type: "date", storedAs: "created", declaredAt: { path: "/BuscaLibros.api.es.spell", start: 658, end: 684 } })
  accessor creado!: any /* spell: type unknown */

  // vive en biblioteca abierta
  @prop({ type: "date", storedAs: "modified", declaredAt: { path: "/BuscaLibros.api.es.spell", start: 658, end: 684 } })
  accessor modificado!: any /* spell: type unknown */
}

export class BibliotecaAbierta extends Place {}
export const bibliotecaAbierta = core.place(new BibliotecaAbierta(), {
  name: "@spell/examples/BuscaLibros#biblioteca_abierta",
  kind: "web server",
  at: "https://openlibrary.org",
  idColumn: "key",
  rowsIn: "docs",
  checkedEvery: 30,
  namesLike: "author_key",
  searches: { param: "q", fields: ["títulos"] },
  collections: { libros: {
    at: "/search.json",
    searchedOnly: true,
    pictures: { portada: "https://covers.openlibrary.org/b/id/{id}-M.jpg" }
  } },
  unclearNumbers: ","
})

// -----------
core.heading("Busca libros")
//////////////////
// ## Busca libros
//////////////////
// Libros por su título, de Open Library, encontrados mientras escribes.
// Una búsqueda nueva deja a la vista los libros de antes, con una marca pequeña que dice que vuelve a preguntar, hasta que llegan los nuevos:
// `si las coincidencias todavía están llegando`.  La primera búsqueda muestra su cargador en su lugar.
// De dónde vienen los libros está en BuscaLibros.api.es.spell.

@thing
export class BuscaLibros extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  // su "búsqueda" es texto
  @prop({ type: "text" })
  accessor búsqueda!: string

  create() {
    this.búsqueda = "dune"
  }

  /** Lo que Open Library encuentra para la búsqueda */
  static { this.declareProp("coincidencias", { declaredAt: { path: "/BuscaLibros.es.spell", start: 497, end: 566 }, readsFrom: ["@spell/examples/BuscaLibros#biblioteca_abierta"] }) }
  get coincidencias() { return core.waitedValue(this, "coincidencias", () => core.waitedSteps(this, function* () {
    return core.filter((yield* core.waitFor(core.savedThings(Libro, { search: { título: this.búsqueda } }, "looks through"))), (libro: Libro) => core.includes(libro.título, this.búsqueda))
  }), () => [this.búsqueda]) }

  @drawn draw() {
    return (
      <es-contenedor>
        <es-pila espaciado="lg">
          <es-formulario prop:value={this}>
            <es-pila direccion="horizontal" ajustar={true} alinear="centro" repartir="entre" espaciado="sm">
              <es-encabezado tamano="grande">Busca libros</es-encabezado>
              <es-entrada name="búsqueda" icono="search" placeholder="Un libro, por su título" aria-label="Buscar en Open Library" />
            </es-pila>
          </es-formulario>
          {core.drawIf(() => core.isStillArriving(() => this.coincidencias), () => <>
            <es-texto class="arriving" tamano="pequeño" color="gris">Preguntando otra vez a Open Library…</es-texto>
          </>)}
          {core.drawRead(() => this.coincidencias, (libro: Libro) => core.drawThing(libro), {
            waitingSay: () => "Preguntando a Open Library",
            none: () => <ui-text>{"Ningún libro se llama así."}</ui-text>,
            failedSay: () => "No se puede llegar a Open Library ahora mismo.",
            items: () => <es-tarjetas columnas="5" duplicable={true} />
          })}
          <es-texto tamano="pequeño" color="gris" párrafo={true}>
            {"De "}
            <es-enlace enlace="https://openlibrary.org/developers/api">la API de Open Library</es-enlace>
            , a la que se pregunta otra vez en cada búsqueda.
          </es-texto>
        </es-pila>
      </es-contenedor>
    )
  }
}

/**
 * `<test-project-app>`:  a busca libros, drawn in its own element, e.g. by `draw the busca libros`.
 * - The page defines its tag with this class:  `core.useElement()`, below.
 * - Its attributes are its busca libros's properties;  its methods call its busca libros's.
 * - What every view's element does, e.g. drawing its busca libros, is `SpellElement`'s.
 */
export class BuscaLibrosElement extends SpellElement<BuscaLibros> {
  @E.proto static vocabulary = SpellElement.vocabularyFor("test-project-app", "busca libros", [
    { name: "búsqueda", kind: "string", description: "Its búsqueda." }
  ])

  create() {
    return this.currentThing?.create()
  }
}
core.useElement(BuscaLibros, BuscaLibrosElement)
export const buscaLibros = new BuscaLibros()

core.heading("Un libro")
//////////////
// ## Un libro
//////////////
// Su portada, su título, quién lo escribió y cuándo.

// -----------
if (!core.isCarryingOver) buscaLibros.start()

// each view type's tag, for the JSX
declare module "@solidjs/web/types/jsx.js" {
  namespace JSX {
    interface IntrinsicElements {
      /** `BuscaLibrosElement` */
      "test-project-app": HTMLAttributes<HTMLElement> & { [attribute: string]: unknown }
    }
  }
}
