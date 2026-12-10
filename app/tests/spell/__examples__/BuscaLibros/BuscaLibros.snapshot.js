import { core, Thing, List, App, Place, h } from "@spell/core"

core.heading("Open Library:  libros, encontrados por su título")
//////////////////////////////////////////////////////
// ## Open Library:  libros, encontrados por su título
//////////////////////////////////////////////////////
// Un servidor que lleva otra gente, y lo que guarda.  Lo que se dibuja con ello está en BuscaLibros.es.spell.
// No tiene una lista de todos los libros, solo una búsqueda:  un programa la usa, `cada libro donde su título incluye ...`.
// Sus portadas son imágenes en otro servidor, covers.openlibrary.org, cada dirección hecha con el número de portada del libro.

export class Libro extends Thing {
  // su "título" es texto, guardado como "title"
  static { this.declareProp("título", { type: "text", storedAs: "title", declaredAt: { path: "/BuscaLibros.api.es.spell", start: 686, end: 729 } }) }
  get título() { return this.getProp("título") }
  set título(value) { this.setProp("título", value) }

  // sus "autores" es una lista de texto, guardada como "author_name"
  static { this.declareProp("autores", { itemType: "text", storedAs: "author_name", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/BuscaLibros.api.es.spell", start: 731, end: 795 } }) }
  get autores() { return this.getProp("autores") }
  set autores(value) { this.setProp("autores", value) }

  // su "año" es un número, guardado como "first_publish_year"
  static { this.declareProp("año", { type: "number", storedAs: "first_publish_year", declaredAt: { path: "/BuscaLibros.api.es.spell", start: 797, end: 854 } }) }
  get año() { return this.getProp("año") }
  set año(value) { this.setProp("año", value) }

  /** la dirección de una imagen */
  // su "portada" es texto, guardada como "cover_i"
  //   -- la dirección de una imagen
  static { this.declareProp("portada", { type: "text", storedAs: "cover_i", declaredAt: { path: "/BuscaLibros.api.es.spell", start: 856, end: 934 } }) }
  get portada() { return this.getProp("portada") }
  set portada(value) { this.setProp("portada", value) }

  draw() {
    return h("es-tarjeta", { class: "book" },
      h("es-imagen", { src: () => this.portada, alt: "", "aspect-ratio": "2:3", crop: true }),
      h("es-contenido",
        h("es-encabezado", () => this.título),
        h("es-meta", () => core.getItemAt(this.autores, 0), " · ", () => this.año)
      )
    )
  }

  static savedIn = {
    place: "@spell/examples/BuscaLibros#biblioteca_abierta",
    collection: "libros",
    times: ["created", "modified"], select: ["título", "autores", "año", "portada"] }

  // vive en biblioteca abierta
  static { this.declareProp("creado", { type: "date", storedAs: "created", declaredAt: { path: "/BuscaLibros.api.es.spell", start: 658, end: 684 } }) }
  get creado() { return this.getProp("creado") }
  set creado(value) { this.setProp("creado", value) }

  // vive en biblioteca abierta
  static { this.declareProp("modificado", { type: "date", storedAs: "modified", declaredAt: { path: "/BuscaLibros.api.es.spell", start: 658, end: 684 } }) }
  get modificado() { return this.getProp("modificado") }
  set modificado(value) { this.setProp("modificado", value) }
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

export class BuscaLibros extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  // su "búsqueda" es texto
  static { this.declareProp("búsqueda", { type: "text" }) }
  get búsqueda() { return this.getProp("búsqueda") }
  set búsqueda(value) { this.setProp("búsqueda", value) }

  create() {
    this.búsqueda = "dune"
  }

  /** Lo que Open Library encuentra para la búsqueda */
  static { this.declareProp("coincidencias", { declaredAt: { path: "/BuscaLibros.es.spell", start: 497, end: 566 }, readsFrom: ["@spell/examples/BuscaLibros#biblioteca_abierta"] }) }
  get coincidencias() { return core.waitedValue(this, "coincidencias", () => core.waitedSteps(this, function* () {
    return core.filter(yield core.savedThings(Libro, { search: { título: this.búsqueda } }, "looks through"), (libro) => core.includes(libro.título, this.búsqueda))
  }), () => [this.búsqueda]) }

  draw() {
    return h("es-contenedor",
      h("es-pila", { espaciado: "lg" },
        h("es-formulario", { "prop:value": this },
          h("es-pila", { direccion: "horizontal", ajustar: true, alinear: "centro", repartir: "entre", espaciado: "sm" },
            h("es-encabezado", { tamano: "grande" }, "Busca libros"),
            h("es-entrada", {
              name: "búsqueda",
              icono: "search",
              placeholder: "Un libro, por su título",
              "aria-label": "Buscar en Open Library"
            })
          )
        ),
        () => core.drawIf(() => core.isStillArriving(() => this.coincidencias), () => [
          h("es-texto", { class: "arriving", tamano: "pequeño", color: "gris" },
            "Preguntando otra vez a Open Library…"
          )
        ]),
        () => core.drawRead(() => this.coincidencias, (libro) => core.drawThing(libro), {
          waitingSay: () => "Preguntando a Open Library",
          none: () => h("ui-text", "Ningún libro se llama así."),
          failedSay: () => "No se puede llegar a Open Library ahora mismo.",
          items: () => h("es-tarjetas", { columnas: "5", duplicable: true })
        }),
        h("es-texto", { tamano: "pequeño", color: "gris", párrafo: true },
          "De ",
          h("es-enlace", { enlace: "https://openlibrary.org/developers/api" }, "la API de Open Library"),
          ", a la que se pregunta otra vez en cada búsqueda."
        )
      )
    )
  }
}
export const buscaLibros = new BuscaLibros()

core.heading("Un libro")
//////////////
// ## Un libro
//////////////
// Su portada, su título, quién lo escribió y cuándo.

// -----------
if (!core.isCarryingOver) buscaLibros.start()
