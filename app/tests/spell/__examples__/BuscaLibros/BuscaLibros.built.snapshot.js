import { core, Thing, List, App, Place, h } from "@spell/core"

export class Libro extends Thing {
  static { this.declareProp("título", { type: "text", storedAs: "title" }) }
  get título() { return this.getProp("título") }
  set título(value) { this.setProp("título", value) }

  static { this.declareProp("autores", { itemType: "text", storedAs: "author_name", init: () => new List({ instanceType: "text" }) }) }
  get autores() { return this.getProp("autores") }
  set autores(value) { this.setProp("autores", value) }

  static { this.declareProp("año", { type: "number", storedAs: "first_publish_year" }) }
  get año() { return this.getProp("año") }
  set año(value) { this.setProp("año", value) }

  static { this.declareProp("portada", { type: "text", storedAs: "cover_i" }) }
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

  static { this.declareProp("creado", { type: "date", storedAs: "created" }) }
  get creado() { return this.getProp("creado") }
  set creado(value) { this.setProp("creado", value) }

  static { this.declareProp("modificado", { type: "date", storedAs: "modified" }) }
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
export class BuscaLibros extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  static { this.declareProp("búsqueda", { type: "text" }) }
  get búsqueda() { return this.getProp("búsqueda") }
  set búsqueda(value) { this.setProp("búsqueda", value) }

  create() {
    this.búsqueda = "dune"
  }

  static { this.declareProp("coincidencias", { readsFrom: ["@spell/examples/BuscaLibros#biblioteca_abierta"] }) }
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

// -----------
if (!core.isCarryingOver) buscaLibros.start()
