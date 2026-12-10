import { core, List, App, View, TwoSidedView, ViewableList, h, positionOf, spellPosition, position } from "@spell/core"

/**
 * Una carta dice cuáles son su rango, su palo y su color:  un mazo, una pila o el juego solo los leen.
 * Es una vista reversible:  cada lado es una imagen de carta (abajo):  boca arriba la suya, boca abajo el dorso que comparten todas las cartas.
 * En la página cada carta es su propio elemento, `<solitario-carta>`:  se puede arrastrar (`arrastrable`), cuando su pila la deja ir.
 */
// Una carta de la baraja
export class Carta extends TwoSidedView {
  static elementTag = core.defineElement(this, "test-project")

  // su "rango" es uno de as, 2 ... 10, jota, dama, rey
  static Rangos = ["as", 2, 3, 4, 5, 6, 7, 8, 9, 10, "jota", "dama", "rey"]
  static { this.declareProp("rango", { oneOf: Carta.Rangos }) }
  get rango() { return this.getProp("rango") }
  set rango(value) { this.setProp("rango", value) }

  // su "palo" es uno de tréboles, diamantes, corazones o espadas
  static Palos = ["tréboles", "diamantes", "corazones", "espadas"]
  static { this.declareProp("palo", { oneOf: Carta.Palos }) }
  get palo() { return this.getProp("palo") }
  set palo(value) { this.setProp("palo", value) }

  // su "color" es uno de rojo, negro
  //   rojo si es un diamante o es un corazón
  //   negro de lo contrario
  static Colores = ["rojo", "negro"]
  get color() {
    if (this.palo === "diamantes" || this.palo === "corazones") return "rojo"
    return "negro"
  }

  get esUnaFigura() {
    return core.includes(["jota", "dama", "rey"], this.rango)
  }

  get esUnaCartaNumérica() {
    return !this.esUnaFigura
  }

  /** p. ej. la carta es el dos de espadas */
  esElRangoDePalo(rango, palo) {
    return this.rango === rango && this.palo === palo
  }

  get nombre() {
    return core.joined(core.joined(this.rango, "de", " "), this.palo, " ")
  }

  get valor() {
    return spellPosition(positionOf(Carta.Rangos, this.rango))
  }

  get símbolo() {
    if (this.palo === "tréboles") return "♣"
    if (this.palo === "diamantes") return "♦"
    if (this.palo === "corazones") return "♥"
    return "♠"
  }

  /** Su nombre corto:  D♠↓ es la dama de espadas, boca abajo */
  get nombreCorto() {
    const letra = this.valor === 10 ? 10 : `${core.getItemAt(this.rango, 0) ?? ""}`.toLocaleUpperCase()
    const flecha = this.isFaceDirection("up") ? "↑" : "↓"
    return letra + this.símbolo + flecha
  }

  drawFront() {
    return h("test-project-imagen-de-carta", { "prop:carta": this, part: "front" })
  }

  drawBack() {
    return h("test-project-imagen-de-carta", { dirección: () => "abajo", part: "back" })
  }

  /**
   * La carta, y cada carta sobre ella, a la pila, si las reglas de las pilas la dejan ir y la toman
   * - rechazado, nada se mueve, y no hay nada que deshacer
   * - un juego agrega sus propios pasos después:  `después de mover una carta a una pila`
   */
  moverAPila(pila) {
    if (!core.canGiveUp(this.pila, this) || !core.canTake(pila, this)) core.cancel()
    this.pila?.startingWith(this)?.forEach((carta) => pila.append(carta))
  }

  jugar() {
    return core.steps(this, function* jugar() {
      if (this.pila === solitario.reserva) {
        core.play("deslizar carta")
        yield solitario.robarDeLaReserva()
      } else {
        const pilaFinal = core.filter(core.everyThing(Pila), (pila) => core.canTake(pila, this)).firstItem
        if (pilaFinal === undefined) return false
        return this.moverAPila(pilaFinal)
      }
    })
  }

  /** El movimiento suma puntos;  la columna que dejó voltea su nueva última carta */
  afterMoverAPila(pila) {
    core.play("poner carta")
    solitario.puntuación = solitario.puntuación + this.losPuntosPorEnPila(pila)
    const it2 = this.últimaPila
    if (it2 instanceof Columna && !it2?.isEmpty) it2?.lastItem?.turnFaceUp()
  }

  /** Lo que suma un movimiento:  10 a una fundación, 5 desde los descartes, si no nada */
  losPuntosPorEnPila(pila) {
    if (pila instanceof Fundación) return 10
    if (this.últimaPila === solitario.descartes) return 5
    return 0
  }

  onClick(event) {
    return core.steps(this, function* onClick() {
      if (this.isFaceDirection("up") || this.pila === solitario.reserva) core.answered(yield this.jugar())
    })
  }

  static draggable = true

  /** una carta está en una sola pila a la vez:  moverla a otra pila la quita de esta */
  get pila() {
    return Pila.ownerOf(this)
  }

  get últimaPila() {
    return Pila.lastOwnerOf(this)
  }
}
core.describeAction(Carta, "moverAPila", { title: "Mover Carta a Pila", cancels: true, undoneAs: "Mover Carta a Pila" })
core.describeAction(Carta, "jugar", { title: "Jugar Carta", undoneAs: "Jugar carta" })
core.addAfterHook(Carta, "moverAPila", { hook: "afterMoverAPila" })
core.describeAction(Carta, "losPuntosPorEnPila", { title: "Los Puntos por Carta en Pila", undoneAs: "Los Puntos por Carta en Pila" })
// El as es bajo:  as = 1 ... rey = 13

// Spell para identificar cartas

// identificar una carta

/**
 * Dale una carta que dibujar, o un rango y un palo:  `<imagen-de-carta carta={la carta} />`, `<imagen-de-carta rango=as palo={su palo} />`.
 * Está boca arriba, salvo con `dirección=abajo`:  entonces es el dorso que comparten todas las cartas.
 * Hoy es una letra de los Naipes de unicode, del tamaño del texto de alrededor:  su pila la escala para que quepa -- styles.css
 * Dibujos de verdad de las cartas pueden ocupar su lugar:  solo cambian su dibujo y `para dibujar eso`.
 */
// El dibujo de una carta:  el único lugar donde vive el aspecto de una carta
export class ImagenDeCarta extends View {
  static elementTag = core.defineElement(this, "test-project")

  /** la carta que dibuja */
  // su "carta" es una carta
  static { this.declareProp("carta", { type: "Carta" }) }
  get carta() { return this.getProp("carta") }
  set carta(value) { this.setProp("carta", value) }

  // su "rango" es un rango de carta
  static { this.declareProp("rango", { oneOf: () => Carta.Rangos }) }
  get rango() { return this.getProp("rango") }
  set rango(value) { this.setProp("rango", value) }

  // su "palo" es un palo de carta
  static { this.declareProp("palo", { oneOf: () => Carta.Palos }) }
  get palo() { return this.getProp("palo") }
  set palo(value) { this.setProp("palo", value) }

  // su "dirección" es arriba o abajo
  static Direcciones = ["arriba", "abajo"]
  static { this.declareProp("dirección", { oneOf: ImagenDeCarta.Direcciones }) }
  get dirección() { return this.getProp("dirección") }
  set dirección(value) { this.setProp("dirección", value) }

  estáBocaDirección(dirección) {
    return this.dirección === dirección
  }

  /** con una carta:  su rango y su palo son los de la carta;  con un rango y un palo:  su carta es una nueva de ellos (su dorso no necesita ninguna) */
  create() {
    if (this.carta !== undefined) {
      this.rango = this.carta.rango
      this.palo = this.carta.palo
    } else if (!this.estáBocaDirección("abajo")) this.carta = new Carta({ rango: this.rango, palo: this.palo })
  }

  get color() {
    if (this.estáBocaDirección("abajo")) return "azul"
    return this.carta?.color
  }

  /**
   * dibujar la letra unicode de las imágenes de carta
   * ver https://www.compart.com/en/unicode/block/U+1F0A0
   */
  get dibujo() {
    if (this.estáBocaDirección("abajo")) return "🂠"
    const lugar = this.carta?.valor
    if (this.carta?.palo === "tréboles") return core.getItemAt(["🃑", "🃒", "🃓", "🃔", "🃕", "🃖", "🃗", "🃘", "🃙", "🃚", "🃛", "🃝", "🃞"], position(lugar))
    if (this.carta?.palo === "diamantes") return core.getItemAt(["🃁", "🃂", "🃃", "🃄", "🃅", "🃆", "🃇", "🃈", "🃉", "🃊", "🃋", "🃍", "🃎"], position(lugar))
    if (this.carta?.palo === "corazones") return core.getItemAt(["🂱", "🂲", "🂳", "🂴", "🂵", "🂶", "🂷", "🂸", "🂹", "🂺", "🂻", "🂽", "🂾"], position(lugar))
    return core.getItemAt(["🂡", "🂢", "🂣", "🂤", "🂥", "🂦", "🂧", "🂨", "🂩", "🂪", "🂫", "🂭", "🂮"], position(lugar))
  }

  draw() {
    return h("es-texto", { color: () => this.color }, () => this.dibujo)
  }
}

export function testLaPreparaciónDeLaCarta() {
  return core.test("test la preparación de la carta", function testLaPreparaciónDeLaCarta() {
    const it = new Carta()
    core.echoTestAction(`obtener una nueva carta cuyo rango es dama, palo es espadas y dirección es abajo`)
    const it2 = new Carta({
      rango: "dama",
      palo: "espadas",
      direction: "down"
    })
    core.expect(it2.nombre, `su nombre`, "dama de espadas", `"dama de espadas"`)
    core.expect(it2.color, `su color`, "negro", `negro`)
    core.expect(it2.valor, `su valor`, 12, `12`)
    core.expect(it2.nombreCorto, `su nombre corto`, "D♠↓", `"D♠↓"`)
    core.expect(it2.esUnaFigura, `es una figura`, true, `sí`)
    core.expect(it2.palo === "espadas", `es una espada`, true, `sí`)
    core.expect(it2.palo === "tréboles", `es un trébol`, false, `no`)
    core.expect(it2.rango === "dama", `es una dama`, true, `sí`)
    core.expect(it2.rango === 2, `es un 2`, false, `no`)
    core.expect(it2.esElRangoDePalo("dama", "espadas"), `es la dama de espadas`, true, `sí`)
    core.expect(it2.esElRangoDePalo("dama", "tréboles"), `es la dama de tréboles`, false, `no`)

    core.echoTestAction(`voltear eso`)
    it2.turnOver()
    core.expect(it2.isFaceDirection("up"), `está boca arriba`, true, `sí`)
    core.expect(it2.nombreCorto, `su nombre corto`, "D♠↑", `"D♠↑"`)

    core.echoTestAction(`poner siete a una nueva carta cuyo rango es 7 y palo es corazones`)
    const siete = new Carta({ rango: 7, palo: "corazones" })
    core.expect(siete.esUnaCartaNumérica, `siete es una carta numérica`, true, `sí`)
    core.expect(siete.color, `el color del siete`, "rojo", `rojo`)
  })
}

export function testLasImágenesDeCarta() {
  return core.test("test las imágenes de carta", function testLasImágenesDeCarta() {
    const it = new ImagenDeCarta()
    core.echoTestAction(`poner dama a una nueva carta cuyo rango es dama, palo es espadas y dirección es abajo`)
    const dama = new Carta({
      rango: "dama",
      palo: "espadas",
      direction: "down"
    })
    core.echoTestAction(`obtener una nueva imagen de carta cuya carta es la dama`)
    const it2 = new ImagenDeCarta({ carta: dama })
    core.expect(it2.palo, `su palo`, "espadas", `espadas`)
    core.expect(it2.dibujo, `su dibujo`, "🂭", `"🂭"`)
    core.expect(it2.color, `su color`, "negro", `negro`)

    core.echoTestAction(`poner siete a una nueva imagen de carta cuyo rango es 7 y palo es corazones`)
    const siete = new ImagenDeCarta({ rango: 7, palo: "corazones" })
    core.expect(siete.carta?.nombre, `el nombre de la carta del siete`, "7 de corazones", `"7 de corazones"`)
    core.expect(siete.dibujo, `el dibujo del siete`, "🂷", `"🂷"`)
    core.expect(siete.color, `el color del siete`, "rojo", `rojo`)

    core.expect((new ImagenDeCarta({ rango: "as", palo: "tréboles" })).dibujo, `el dibujo de una nueva imagen de carta cuyo rango es as y palo es tréboles`, "🃑", `"🃑"`)
    core.expect((new ImagenDeCarta({ rango: "rey", palo: "diamantes" })).dibujo, `el dibujo de una nueva imagen de carta cuyo rango es rey y palo es diamantes`, "🃎", `"🃎"`)

    core.echoTestAction(`obtener una nueva imagen de carta cuya dirección es abajo`)
    const it3 = new ImagenDeCarta({ dirección: "abajo" })
    core.expect(it3.dibujo, `su dibujo`, "🂠", `"🂠"`)
    core.expect(it3.color, `su color`, "azul", `azul`)
  })
}
// -----------
core.heading("Un mazo")
/////////////
// ## Un mazo
/////////////
// Las 52 cartas de una baraja estándar, el as de tréboles primero.

export class Mazo extends List {
  static instanceType = Carta

  /** Una carta de cada, el as de tréboles primero:  cada una empieza boca abajo, como toda vista reversible */
  create() {
    Carta.Rangos.forEach((rango) => Carta.Palos.forEach((palo) => this.append(new Carta({ rango: rango, palo: palo }))))
  }

  /** Los nombres cortos de sus cartas, de arriba abajo */
  get nombreCorto() {
    const nombres = new List({ instanceType: "text" })
    this.forEach((carta) => nombres.append(carta.nombreCorto))
    return `mazo: ${nombres}`
  }
  static { core.rememberGetter(this.prototype, "nombreCorto") }
}

export function testLaCreaciónDelMazo() {
  return core.test("test la creación del mazo", function testLaCreaciónDelMazo() {
    const it = new Mazo()
    core.echoTestAction(`el mazo es un nuevo mazo`)
    const mazo = new Mazo()
    core.expect(mazo.length, `el número de cartas en el mazo`, 52, `52`)
    core.expect(mazo.filter((carta) => carta.rango === "dama").length, `el número de (cartas en el mazo donde es una dama)`, 4, `4`)
    core.expect(mazo.firstItem?.nombreCorto, `el nombre corto de la primera carta del mazo`, "A♣↓", `"A♣↓"`)
    core.expect(mazo.lastItem?.nombre, `el nombre de la última carta del mazo`, "rey de espadas", `"rey de espadas"`)
    core.echoTestAction(`barajar el mazo`)
    mazo.randomize()
    core.expect(mazo.length, `el número de cartas en el mazo`, 52, `52`)
  })
}
// -----------
core.heading("Una pila de cartas")
////////////////////////
// ## Una pila de cartas
////////////////////////
// La reserva de un juego, sus descartes, una columna en la mesa:  el juego nombra sus pilas, y dice qué toma cada tipo.
// Cada pila es su propio elemento alrededor de los elementos de sus cartas, `<solitario-columna>` alrededor de `<solitario-carta>`s.
// Una carta arrastrada sobre ella brilla cuando la tomaría, según sus propias reglas (`soltable`).

export class Pila extends ViewableList {
  static instanceType = Carta
  static elementTag = core.defineElement(this, "test-project")

  /** Cómo están sus cartas:  una sobre otra, o hacia abajo en una columna -- styles.css */
  // su "disposición" es uno de apilada o vertical
  static Disposiciones = ["apilada", "vertical"]
  static { this.declareProp("disposición", { oneOf: Pila.Disposiciones }) }
  get disposición() { return this.getProp("disposición") }
  set disposición(value) { this.setProp("disposición", value) }

  /** El de su última carta:  sobre qué va la siguiente carta */
  get color() {
    if (this.isEmpty) return "ninguno"
    return this.lastItem.color
  }

  /** El de su última carta */
  get valor() {
    if (this.isEmpty) return 0
    return this.lastItem.valor
  }

  /** Su id, luego los nombres cortos de sus cartas:  reserva: D♠↑ 7♥↓ */
  get nombreCorto() {
    let resumen = `${this.id}:`
    this.forEach((carta) => (resumen = `${resumen} ${carta.nombreCorto}`))
    return resumen
  }
  static { core.rememberGetter(this.prototype, "nombreCorto") }

  /** mover la carta a la pila, si es un movimiento válido */
  whenCartaDroppedOn(carta) {
    carta.moverAPila(this)
  }

  static droppable = true

  static exclusive = true
}

export function testLasPilas() {
  return core.test("test las pilas", function testLasPilas() {
    const it = new Pila()
    core.echoTestAction(`poner la reserva a una nueva pila con id "reserva"`)
    const reserva = new Pila({ id: "reserva" })
    core.expect(reserva.color, `el color de la reserva`, "ninguno", `"ninguno"`)
    core.expect(reserva.valor, `el valor de la reserva`, 0, `0`)
    core.echoTestAction(`agregar (una nueva carta cuyo rango es dama, palo es espadas y dirección es arriba) a la reserva`)
    reserva.append(new Carta({
      rango: "dama",
      palo: "espadas",
      direction: "up"
    }))
    core.echoTestAction(`agregar (una nueva carta cuyo rango es 7 y palo es corazones) a la reserva`)
    reserva.append(new Carta({ rango: 7, palo: "corazones" }))
    core.expect(reserva.color, `el color de la reserva`, "rojo", `rojo`)
    core.expect(reserva.valor, `el valor de la reserva`, 7, `7`)
    core.expect(reserva.nombreCorto, `el nombre corto de la reserva`, "reserva: D♠↑ 7♥↓", `"reserva: D♠↑ 7♥↓"`)

    /** una carta está en una sola pila a la vez */
    const descartes = new Pila({ id: "descartes" })
    core.echoTestAction(`obtener la carta de arriba de la reserva`)
    const it2 = reserva.lastItem
    core.echoTestAction(`agregar eso a los descartes`)
    descartes.append(it2)
    core.expect(it2?.pila === descartes, `su pila es los descartes`, true, `sí`)
    core.expect(reserva.length, `el número de cartas en la reserva`, 1, `1`)
    core.expect(descartes.nombreCorto, `el nombre corto de los descartes`, "descartes: 7♥↓", `"descartes: 7♥↓"`)
  })
}

// -----------
core.heading("Solitario Klondike")
////////////////////////
// ## Solitario Klondike
////////////////////////
// Reparte siete columnas, luego arma cuatro fundaciones, del as al rey, un palo cada una:
// la [wikipedia](https://en.wikipedia.org/wiki/Klondike_(solitaire)) tiene sus reglas, y cómo se llama cada pila.
// Las cartas, el mazo y las pilas son los de este proyecto:  `Carta`, `Mazo` y `Pila`.
// Cada pila se declara donde se dibuja, `<columna "C1"/>`, y también la puntuación, `<número "puntuación"/>`.

/** Las cartas aún sin jugar, boca abajo:  un clic voltea la siguiente, así que no se le puede quitar ninguna */
export class PilaDeReserva extends Pila {
  static elementTag = core.defineElement(this, "test-project")
  get disposición() {
    return "apilada"
  }

  canTake(carta) {
    return false
  }

  canGiveUp(carta) {
    return false
  }

  drawItsPlaceholder() {
    return h("test-project-imagen-de-carta", { dirección: () => "abajo", part: "placeholder" })
  }

  onClick(event) {
    return core.steps(this, function* onClick() {
      yield solitario.robarDeLaReserva()
    })
  }
}

/** Adonde van las cartas de la reserva al voltearse */
export class PilaDeDescartes extends Pila {
  static elementTag = core.defineElement(this, "test-project")
  get disposición() {
    return "apilada"
  }

  canTake(carta) {
    return false
  }

  canGiveUp(carta) {
    return carta === this.lastItem
  }

  static itemsDraggable = true
}

/** Donde se arma un palo, del as al rey, una carta a la vez */
export class Fundación extends Pila {
  static elementTag = core.defineElement(this, "test-project")
  get disposición() {
    return "apilada"
  }

  // su "palo" es un palo de carta
  static { this.declareProp("palo", { oneOf: () => Carta.Palos }) }
  get palo() { return this.getProp("palo") }
  set palo(value) { this.setProp("palo", value) }

  canGiveUp(carta) {
    return false
  }

  /** un as gris claro de su palo, boca arriba */
  drawItsPlaceholder() {
    return h("test-project-imagen-de-carta", { rango: () => "as", "prop:palo": () => this.palo, part: "placeholder" })
  }

  canTake(carta) {
    if (carta !== carta.pila?.lastItem) return false
    return this.palo === carta.palo && this.valor + 1 === carta.valor
  }

  static droppable = true
}

/** Una columna, armada hacia abajo del rey al as, rojo y negro alternados */
export class Columna extends Pila {
  static elementTag = core.defineElement(this, "test-project")
  get disposición() {
    return "vertical"
  }

  canGiveUp(carta) {
    return carta.isFaceDirection("up")
  }

  static itemsDraggable = true

  canTake(carta) {
    return (this.isEmpty && carta.rango === "rey") || (this.color !== carta.color && this.valor === carta.valor + 1)
  }

  static droppable = true
}

export class Solitario extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  // "mazo" es un nuevo mazo
  static { this.declareProp("mazo", { init: () => new Mazo({ id: "mazo" }), early: true }) }
  get mazo() { return this.getProp("mazo") }
  set mazo(value) { this.setProp("mazo", value) }

  create() {
    this.mazo.forEach((carta) => this.reserva.append(carta))
    core.holdWhile(() => this.reiniciarElJuego())
  }

  draw() {
    return [
      h("es-segmento", { invertido: true, "unir-a": "arriba", color: "" },
        h("es-barra-herramientas", {
          class: "GameBar",
          "aria-label": "Juego",
          apariencia: "pildoras",
          invertido: true,
          tamano: "pequeño",
          encogible: true
        },
          h("es-texto", { slot: "titulo", tamano: "grande", extranegrita: true }, "Solitario"),
          core.drawAction(this, "jugarSolo", { "in-menu": true }),
          core.drawAction(this, "hacerTrampa", { "in-menu": true }),
          core.drawAction(this, "reiniciarElJuego", { "in-menu": true }),
          h("ui-action", { kind: "divider" }),
          core.drawAction(this, "undo", { "icon-only": true, "in-menu": true }),
          core.drawAction(this, "redo", { "icon-only": true, "in-menu": true }),
          h("es-texto", { slot: "derecha" }, "Puntos: ", () => this.puntuación)
        )
      ),
      h("es-contenedor", { relleno: "pequeño", columnas: "7", separacion: "xs" },
        h("test-project-pila-de-reserva", { id: "reserva" }),
        h("test-project-pila-de-descartes", { id: "descartes" }),
        h("espaciador"),
        h("test-project-fundacion", { id: "tréboles" }),
        h("test-project-fundacion", { id: "diamantes" }),
        h("test-project-fundacion", { id: "corazones" }),
        h("test-project-fundacion", { id: "espadas" }),
        h("test-project-columna", { id: "C1" }),
        h("test-project-columna", { id: "C2" }),
        h("test-project-columna", { id: "C3" }),
        h("test-project-columna", { id: "C4" }),
        h("test-project-columna", { id: "C5" }),
        h("test-project-columna", { id: "C6" }),
        h("test-project-columna", { id: "C7" })
      ),
      h("es-modal", { id: "ganaste", encabezado: "ganaste" },
        h("ui-content",
          h("es-texto", { tamano: "grande" }, "¡Felicidades!"),
          h("es-texto", "Tus puntos:  ", () => this.puntuación)
        ),
        h("ui-actions",
          core.drawAction(this, "reiniciarElJuego", { title: "Juego nuevo", answer: "reiniciar el juego", "in-dialog": true })
        )
      ),
      core.drawContextMenu(this, ["jugarSolo", "hacerTrampa", "reiniciarElJuego", "-", "undo", "redo"])
    ]
  }
  // <número "puntuación"/>
  static { this.declareProp("puntuación", { type: "number" }) }
  get puntuación() { return this.getProp("puntuación") }
  set puntuación(value) { this.setProp("puntuación", value) }
  // <pila-de-reserva "reserva"/>
  static { this.declareProp("reserva", { init: () => new PilaDeReserva({ id: "reserva" }), early: true }) }
  get reserva() { return this.getProp("reserva") }
  set reserva(value) { this.setProp("reserva", value) }
  // <pila-de-descartes "descartes"/>
  static { this.declareProp("descartes", { init: () => new PilaDeDescartes({ id: "descartes" }), early: true }) }
  get descartes() { return this.getProp("descartes") }
  set descartes(value) { this.setProp("descartes", value) }
  // <fundación "tréboles" palo=tréboles/>
  static { this.declareProp("tréboles", { init: () => new Fundación({ id: "tréboles", palo: "tréboles" }), early: true }) }
  get tréboles() { return this.getProp("tréboles") }
  set tréboles(value) { this.setProp("tréboles", value) }
  // <fundación "diamantes" palo=diamantes/>
  static { this.declareProp("diamantes", { init: () => new Fundación({ id: "diamantes", palo: "diamantes" }), early: true }) }
  get diamantes() { return this.getProp("diamantes") }
  set diamantes(value) { this.setProp("diamantes", value) }
  // <fundación "corazones" palo=corazones/>
  static { this.declareProp("corazones", { init: () => new Fundación({ id: "corazones", palo: "corazones" }), early: true }) }
  get corazones() { return this.getProp("corazones") }
  set corazones(value) { this.setProp("corazones", value) }
  // <fundación "espadas" palo=espadas/>
  static { this.declareProp("espadas", { init: () => new Fundación({ id: "espadas", palo: "espadas" }), early: true }) }
  get espadas() { return this.getProp("espadas") }
  set espadas(value) { this.setProp("espadas", value) }
  // <columna "C1"/>
  static { this.declareProp("C1", { init: () => new Columna({ id: "C1" }), early: true }) }
  get C1() { return this.getProp("C1") }
  set C1(value) { this.setProp("C1", value) }
  // <columna "C2"/>
  static { this.declareProp("C2", { init: () => new Columna({ id: "C2" }), early: true }) }
  get C2() { return this.getProp("C2") }
  set C2(value) { this.setProp("C2", value) }
  // <columna "C3"/>
  static { this.declareProp("C3", { init: () => new Columna({ id: "C3" }), early: true }) }
  get C3() { return this.getProp("C3") }
  set C3(value) { this.setProp("C3", value) }
  // <columna "C4"/>
  static { this.declareProp("C4", { init: () => new Columna({ id: "C4" }), early: true }) }
  get C4() { return this.getProp("C4") }
  set C4(value) { this.setProp("C4", value) }
  // <columna "C5"/>
  static { this.declareProp("C5", { init: () => new Columna({ id: "C5" }), early: true }) }
  get C5() { return this.getProp("C5") }
  set C5(value) { this.setProp("C5", value) }
  // <columna "C6"/>
  static { this.declareProp("C6", { init: () => new Columna({ id: "C6" }), early: true }) }
  get C6() { return this.getProp("C6") }
  set C6(value) { this.setProp("C6", value) }
  // <columna "C7"/>
  static { this.declareProp("C7", { init: () => new Columna({ id: "C7" }), early: true }) }
  get C7() { return this.getProp("C7") }
  set C7(value) { this.setProp("C7", value) }

  reiniciarElJuego() {
    return core.steps(this, function* reiniciarElJuego() {
      this.puntuación = 0
      yield this.repartirLasCartas()
    })
  }

  /** Junta cada carta en la reserva, barájala, y reparte las columnas */
  repartirLasCartas() {
    return core.steps(this, function* repartirLasCartas() {
      for (const carta of this.mazo) {
        const pilaInicial = carta.pila
        carta.turnFaceDown()
        if (pilaInicial !== this.reserva) {
          this.reserva.append(carta)
          yield core.pauseFor(50, "msec")
        }
      }
      this.reserva.randomize()
      // la primera carta de cada fila cae boca abajo, y se voltea donde queda
      for (const fila of core.getRange(1, 7)) {
        for (const lugar of core.getRange(fila, 7)) {
          core.getItemAt(core.everyThing(Columna), position(lugar))?.append(this.reserva.lastItem)
          if (lugar === fila) core.getItemAt(core.everyThing(Columna), position(lugar))?.lastItem?.turnFaceUp()
          yield core.pauseFor(50, "msec")
        }
      }
      yield this.robarDeLaReserva()
    })
  }

  /**
   * Voltea la siguiente carta de la reserva, sobre los descartes:  los descartes de vuelta a la reserva cuando está vacía
   * - un clic en la reserva, un paso para deshacer;  el del reparto ninguno, pues empieza el juego
   */
  robarDeLaReserva() {
    return core.steps(this, function* robarDeLaReserva() {
      if (this.reserva.isEmpty) this.rehacerLaReserva()
      const it = this.reserva.lastItem
      it?.turnFaceUp()
      // lo que tarda su giro (styles.css), así se voltea antes de moverse
      yield core.pauseFor(300, "msec")
      this.descartes.append(it)
    })
  }

  /** Los descartes, volteados, de vuelta a la reserva */
  rehacerLaReserva() {
    const cartas = this.descartes.clone()
    cartas.reverse()
    cartas.forEach((carta) => this.reserva.append(carta))
    this.reserva.forEach((carta) => carta.turnFaceDown())
  }

  /** Juega cada carta que puede ir a algún lado, hasta que ninguna pueda */
  jugarSolo() {
    return core.steps(this, function* jugarSolo() {
      let huboCambios = false
      if (!this.descartes.isEmpty) {
        const candidata = this.descartes.lastItem
        if ((yield candidata?.jugar())) {
          huboCambios = true
          yield core.pauseFor(500, "msec")
        }
      }
      // la última carta de cada columna a su fundación
      yield core.forEachSequential(core.everyThing(Columna), (pila) => core.steps(this, function* () {
        if (pila.isEmpty) return
        const candidata = pila.lastItem
        const fundación = core.filter(core.everyThing(Fundación), (pila) => pila.palo === candidata.palo).firstItem
        if (core.canTake(fundación, candidata)) {
          huboCambios = true
          core.answered(yield candidata.jugar())
          yield core.pauseFor(100, "msec")
        }
      }))
      // las cartas boca arriba de cada columna, todas juntas, a otra columna
      yield core.forEachSequential(core.everyThing(Columna), (pila) => core.steps(this, function* () {
        const cartasVisibles = pila.filter((carta) => carta.isFaceDirection("up"))
        if (cartasVisibles.isEmpty) return
        const candidata = cartasVisibles.firstItem
        if (candidata.rango === "rey" && candidata === pila.firstItem) return
        if ((yield candidata.jugar())) {
          huboCambios = true
          yield core.pauseFor(500, "msec")
        }
      }))
      if (huboCambios) yield this.jugarSolo()
    })
  }

  /** Voltea una carta boca abajo de una columna, al azar, sobre los descartes */
  hacerTrampa() {
    const pilasRestantes = core.filter(core.everyThing(Columna), (pila) => !pila.isEmpty && pila.firstItem?.isFaceDirection("down"))
    if (core.isEmpty(pilasRestantes)) return
    const pila = core.randomItemOf(pilasRestantes)
    const carta = pila?.filter((carta) => carta.isFaceDirection("down"))?.randomItem()
    // volteada mientras se mueve:  se alza boca abajo sobre su columna, luego se voltea mientras pasa a los descartes
    this.descartes.append(carta)
    carta?.turnFaceUp()
  }

  onPuntuaciónChange(event) {
    return core.steps(this, function* () {
      if (core.itemCountOf(core.mergeLists(core.everyThing(Fundación))) === 52) {
        core.play("ganar")
        yield core.showDrawn("ganaste")
      }
    })
  }
}
export const solitario = new Solitario()
core.describeAction(Solitario, "reiniciarElJuego", { title: "Reiniciar el Juego", shortcuts: ["R"], icon: "sync alternate", undoneAs: "Reiniciar el Juego" })
core.describeAction(Solitario, "repartirLasCartas", { title: "Repartir las Cartas", undoneAs: "Repartir las Cartas" })
core.describeAction(Solitario, "robarDeLaReserva", { title: "Robar de la Reserva", undoneAs: "Voltear carta" })
core.describeAction(Solitario, "rehacerLaReserva", { title: "Rehacer la Reserva", undoneAs: "Rehacer la Reserva" })
core.describeAction(Solitario, "jugarSolo", { title: "Jugar Solo", shortcuts: ["A"], icon: "play", undoneAs: "Jugar Solo" })
core.describeAction(Solitario, "hacerTrampa", { title: "Hacer Trampa", shortcuts: ["C"], icon: "eye", undoneAs: "Hacer Trampa" })

// jugar la carta al pulsarla, si es un movimiento válido

core.heading("Las pilas")
///////////////
// ## Las pilas
///////////////
// Cada tipo de pila, qué puede tomar o soltar, y cómo están sus cartas.
// Mientras está vacía, muestra su marcador, si tiene uno.

export function testLosMovimientos() {
  return core.test("test los movimientos", function testLosMovimientos() {
    core.echoTestAction(`poner la columna a una nueva columna con id "T1"`)
    let columna = new Columna({ id: "T1" })
    core.echoTestAction(`poner el rey a una nueva carta cuyo rango es rey, palo es espadas y dirección es arriba`)
    const rey = new Carta({
      rango: "rey",
      palo: "espadas",
      direction: "up"
    })
    core.echoTestAction(`poner la dama a una nueva carta cuyo rango es dama, palo es corazones y dirección es arriba`)
    const dama = new Carta({
      rango: "dama",
      palo: "corazones",
      direction: "up"
    })
    core.echoTestAction(`poner la jota a una nueva carta cuyo rango es jota, palo es tréboles y dirección es arriba`)
    const jota = new Carta({
      rango: "jota",
      palo: "tréboles",
      direction: "up"
    })

    // una columna vacía toma solo un rey, luego uno más bajo del otro color
    core.expect(core.canTake(columna, dama), `la columna puede tomar la dama`, false, `no`)
    core.expect(core.canTake(columna, rey), `la columna puede tomar el rey`, true, `sí`)
    core.echoTestAction(`agregar el rey a la columna`)
    columna.append(rey)
    core.expect(core.canTake(columna, jota), `la columna puede tomar la jota`, false, `no`)
    core.expect(core.canTake(columna, dama), `la columna puede tomar la dama`, true, `sí`)
    core.echoTestAction(`agregar la dama a la columna`)
    columna.append(dama)
    core.expect(columna.nombreCorto, `el nombre corto de la columna`, "T1: R♠↑ D♥↑", `"T1: R♠↑ D♥↑"`)
    core.expect(core.canGiveUp(columna, dama), `la columna puede soltar la dama`, true, `sí`)
    core.echoTestAction(`voltear la dama boca abajo`)
    dama.turnFaceDown()
    core.expect(core.canGiveUp(columna, dama), `la columna puede soltar la dama`, false, `no`)

    /** una fundación toma su palo, el as primero, luego uno más alto:  cada una la última carta de su pila */
    const fundación = new Fundación({ palo: "corazones" })
    core.echoTestAction(`poner el dos a una nueva carta cuyo rango es 2, palo es corazones y dirección es arriba`)
    const dos = new Carta({
      rango: 2,
      palo: "corazones",
      direction: "up"
    })
    core.echoTestAction(`poner el as a una nueva carta cuyo rango es as, palo es corazones y dirección es arriba`)
    const as = new Carta({
      rango: "as",
      palo: "corazones",
      direction: "up"
    })
    core.echoTestAction(`poner la columna a una nueva columna con id "T2"`)
    columna = new Columna({ id: "T2" })
    core.echoTestAction(`agregar el dos a la columna`)
    columna.append(dos)
    core.echoTestAction(`agregar el as a la columna`)
    columna.append(as)
    core.expect(core.canTake(fundación, dos), `la fundación puede tomar el dos`, false, `no`)
    core.expect(core.canTake(fundación, as), `la fundación puede tomar el as`, true, `sí`)
    core.echoTestAction(`mover el as a la fundación`)
    as.moverAPila(fundación)
    core.expect(core.canTake(fundación, dos), `la fundación puede tomar el dos`, true, `sí`)
    core.echoTestAction(`agregar la dama a la columna`)
    columna.append(dama)
    core.expect(core.canTake(fundación, dama), `la fundación puede tomar la dama`, false, `no`)
  })
}
// -----------
core.installStyles("@spell/examples/Solitario/styles.css", `/* File styles.css:  what no attribute draws -- the felt, the toolbar's middle, and the cards and piles.¬   - The toolbar's bar, the board's grid and its spacing are their components' attributes (Solitario.es.spell).¬   - A card is one letter of unicode's Playing Cards, as wide as its pile:  no <ui-*> tag draws one.¬   - A pile is styled by its disposición, its layout (<solitario-columna disposición="vertical">),¬     each card in it by its place:  --index from 0, of --count;¬     an empty pile's placeholder, its marcador, by its part:  ::part(placeholder). */¬¬/* A card's letter, in ems (measured in Chrome on a Mac):  0.604em wide, 0.805em tall, its left edge 0.049em in,¬   with 0.008em to spare above and below */¬:root,¬:host {¬  --card-width: 0.604;¬  /* its height, in widths:  (0.805 + 2 x 0.008) / 0.604 */¬  --card-height: 1.359;¬  /* down a column, how much of each card shows under the next:  its rank and suit */¬  --card-step-down: 0.2;¬  /* the most cards a column can hold:  six face down, then a king to an ace face up */¬  --longest-column: 19;¬}¬¬/* The table:  green felt, as on a casino's card table */¬solitario-app {¬  display: block;¬  min-height: 100%;¬  border-radius: 12px;¬  background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .22 0'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E"), #12683f;¬}¬¬/* A pile:  as wide as its cell of the board, as tall as its cards */¬[disposición] {¬  display: flow-root;¬  position: relative;¬  container-type: inline-size;¬  /* its top card glows when a dragged card would land on it (below), not the whole pile */¬  --spell-drop-glow: none;¬}¬/* its height, a floated sizer:  a padding's percentage is one of its width */¬[disposición]::before {¬  content: "";¬  float: left;¬  width: 100%;¬  padding-top: calc(100% * var(--card-height));¬}¬¬/* Each card in a pile, and its placeholder:  a letter as wide as the pile, cut to the card it draws */¬[disposición] > *,¬[disposición]::part(placeholder) {¬  position: absolute;¬  display: block;¬  font-size: calc(100cqi / var(--card-width));¬}¬/* a card in no pile (one added to the table in the editor):  a column's usual width */¬solitario-carta:not([disposición] > *) {¬  position: relative;¬  display: inline-block;¬  font-size: calc(6rem / var(--card-width));¬}¬[disposición] > *,¬solitario-carta,¬[disposición]::part(placeholder) {¬  width: calc(var(--card-width) * 1em);¬  height: calc(var(--card-width) * var(--card-height) * 1em);¬  overflow: hidden;¬  /* the font that draws the cards, so a theme's font never moves them */¬  font-family: "Apple Symbols", "Segoe UI Symbol", "Noto Sans Symbols 2", sans-serif;¬  /* the face hugs the ink:  Apple Symbols' ink starts 0.917em down a line */¬  box-sizing: border-box;¬  padding-block: 0.008em;¬  line-height: 0.917;¬  --ui-text-line-height: 0.917;¬  text-indent: -0.049em;¬  user-select: none;¬}¬¬/* A card:  a two sided view (Carta.es.spell), its sides turning in 3D, so it cuts nothing itself;¬   a real deck's inks in every theme and scheme */¬[disposición] > *,¬solitario-carta {¬  overflow: visible;¬  --spell-turn-perspective: 3em;¬  color-scheme: light;¬  --ui-red-text: #c8102e;¬  --ui-black-text: #1a1a1a;¬  --ui-blue-text: #2f6fd6;¬}¬/* each side:  its letter cut to the card, on a white face with the letter's rounded corners */¬[disposición] > *::part(front),¬[disposición] > *::part(back),¬solitario-carta::part(front),¬solitario-carta::part(back) {¬  display: block;¬  position: absolute;¬  inset: 0;¬  box-sizing: border-box;¬  padding-block: 0.008em;¬  overflow: hidden;¬  background: #fff;¬  background-clip: content-box;¬  border-radius: 0.035em;¬}¬¬/* Turning over and moving ease, as a card is turned and slid */¬[disposición] > * {¬  transition:¬    transform 0.3s ease-in-out,¬    translate 0.3s ease-out;¬}¬@media (prefers-reduced-motion: reduce) {¬  [disposición] > * {¬    transition: none;¬  }¬}¬¬/* An empty pile's placeholder:  a faint pale card on the felt, whatever the card image's own ink */¬[disposición]::part(placeholder) {¬  color: #d8f0e0;¬  --ui-red-text: currentColor;¬  --ui-black-text: currentColor;¬  --ui-blue-text: currentColor;¬  opacity: 0.4;¬}¬[disposición]::part(placeholder):hover {¬  opacity: 0.5;¬}¬¬/* Dropping:  where a dragged card would land glows -- the pile's top card, or its placeholder¬   (:state(accepting-drop), set by the pile's rules) */¬[disposición]:state(accepting-drop) > :last-child,¬[disposición]:state(accepting-drop)::part(placeholder) {¬  opacity: 1;¬  border-radius: 0.035em;¬  box-shadow:¬    0 0 0 0.012em rgb(150 80 255 / 0.85),¬    0 0 0.06em 0.025em rgb(150 80 255 / 0.55);¬}¬¬/* The disposiciones:  apilada puts every card on top of the one before;  vertical, each a step below it,¬   its column always as tall as the longest it can be, so the board never grows as it fills */¬[disposición="vertical"]::before {¬  padding-top: calc(¬    100% * var(--card-height) * (1 + (max(var(--count, 1), var(--longest-column)) - 1) * var(--card-step-down))¬  );¬}¬[disposición="vertical"] > * {¬  margin-top: calc(var(--index) * var(--card-width) * var(--card-height) * 1em * var(--card-step-down));¬}¬¬/* On a phone (Spell's phone:  a finger on a small screen), the game takes the whole width:¬   the bar half as tall, its title half as big, so the actions' icons fit beside it;¬   the board 4px inside the felt, with 4px between its piles */¬@media (pointer: coarse) and ((width < 600px) or (height < 600px)) {¬  solitario-app > es-segmento {¬    --ui-segment-padding: 4px 8px;¬    /* its title is grande, 1.5em:  0.75em */¬    --ui-text-size-large: 0.75;¬    --ui-menu-min-height: 0;¬    --ui-toolbar-pill-item-padding: 0.3em 0.4em;¬    --ui-menu-item-min: 24px;¬  }¬  solitario-app > es-contenedor {¬    --ui-container-mobile-gutter: 0;¬    --ui-container-lightly-padded: 4px;¬    --ui-grid-very-compact-gutter: 4px;¬    --ui-grid-very-compact-row-spacing: 4px;¬  }¬}¬`)
// -----------
if (!core.isCarryingOver) solitario.start()
// -----------
if (!core.isCarryingOver) testLaPreparaciónDeLaCarta()
if (!core.isCarryingOver) testLasImágenesDeCarta()
if (!core.isCarryingOver) testLaCreaciónDelMazo()
if (!core.isCarryingOver) testLasPilas()
if (!core.isCarryingOver) testLosMovimientos()
