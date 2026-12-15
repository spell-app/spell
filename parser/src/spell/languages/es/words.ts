/**
 * Spanish's own small words:  the tables spell's rules read while parsing Spanish (epic `spanish` P5).
 * - The same shape as English's (`SP.LanguageWords`);  rules read the language in play, never these directly.
 * - Keywords typed without their accent (`si`, `numero`) are accepted too (Owen, the bedtime page, 2026-10-22):
 *   each list holds both spellings where people drop one.
 */
import type { P } from "spell/parser/parser"
import type { SP } from "spell/parser/spell"

/** Spanish's words:  see `SP.LanguageWords` for what each list is for. */
export const spanishWords: SP.LanguageWords = {
  /**
   * Words which may never be a one-word name, so they stay spell's:  Spanish's for the roles English's 8 play
   * (`is`, `if`, `the`, `in`, `of`, `with`, `to`, `no`), its articles all.
   * - English's were found by the blacklist analysis (P2);  Spanish's are its counterparts, to be checked the same way.
   */
  blacklist: {
    es: 1,
    si: 1,
    el: 1,
    la: 1,
    los: 1,
    las: 1,
    en: 1,
    de: 1,
    con: 1,
    a: 1,
    no: 1
  },

  /** Words which end a member's name of several words:  `de` ends `el rango corto de`, `como` a declaration ... */
  memberStopWords: new Set([
    "de",
    "del",
    "el",
    "la",
    "los",
    "las",
    "un",
    "una",
    "unos",
    "unas",
    "uno",
    "es",
    "son",
    "está",
    "esta",
    "están",
    "estan",
    "tiene",
    "tienen",
    "en",
    "a",
    "al",
    "y",
    "o",
    "u",
    "si",
    "donde",
    "cuyo",
    "cuya",
    "cuyos",
    "cuyas",
    "como",
    "con",
    "para",
    "desde",
    "entonces",
    "sino",
    "no",
    "por",
    "sobre"
  ]),

  /** Stop words which may still START a member's name, e.g. `con comodines` (with jokers), `en juego` (in play). */
  memberLeadingWords: new Set(["con", "para", "desde", "en", "por", "sobre", "al"]),

  /** Little words after which a method's name keeps its receiver's type:  `actualizar_el_total_de_calculadora`. */
  /** Little words an action's title writes in lower case, unless first:  `Poner Carta en Pila`. */
  titleSmallWords: new Set([
    "en",
    "de",
    "a",
    "la",
    "el",
    "los",
    "las",
    "un",
    "una",
    "y",
    "o",
    "con",
    "para",
    "por",
    "del",
    "al"
  ]),

  lastListWords: { default: "último", feminine: "última" },

  // `después de poner una carta en una pila`:  the verb as an action says it
  verbsForDoing: (doing) => [doing],

  // `mientras se completa un trabajo`:  `completa` => `completar`;  `abre` => `abrer`, `abrir`
  verbsForDuring: (word) => {
    if (/a$/i.test(word)) return [`${word}r`]
    if (/e$/i.test(word)) return [`${word.slice(0, -1)}er`, `${word.slice(0, -1)}ir`, `${word}r`]
    return [word]
  },

  errorNames: {
    "no encontrado": "not found",
    "sin autorizar": "not authorized",
    "no permitido": "not permitted",
    desactualizado: "out of date",
    "servidor no encontrado": "server not found",
    límite: "limit",
    "sin conexión": "offline",
    cualquiera: "anything"
  },

  danglingWords: new Set([
    "de",
    "del",
    "a",
    "al",
    "desde",
    "en",
    "sobre",
    "para",
    "con",
    "sin",
    "antes",
    "después",
    "despues",
    "entre",
    "hacia",
    "bajo",
    "contra"
  ]),

  /** Words which end a type's name of several words:  `alias`, as in `una cuenta bancaria alias cuenta es una cosa`. */
  typeNameStopWords: new Set(["alias"]),

  /** What a warning calls each kind of place, by its word in code. */
  placeKinds: {
    "web server": "servidor web",
    "graphql server": "servidor graphql",
    "data folder": "carpeta de datos",
    "the cloud": "la nube",
    file: "archivo json",
    room: "sala",
    sheet: "hoja",
    "excel file": "archivo de excel",
    "google sheet": "hoja de google",
    airtable: "airtable",
    "atmosphere space": "espacio de atmosphere",
    "atmosphere account": "cuenta de atmosphere",
    "personal atmosphere account": "cuenta personal de atmosphere",
    "database on this device": "base de datos en este dispositivo",
    "in memory database": "base de datos en memoria",
    "anthropic model": "modelo de anthropic",
    "openai model": "modelo de openai",
    "model server": "servidor de modelos"
  },

  /** The word between a list and what it holds:  `lista de cartas`. */
  listOfWord: "de",
  savedTimeWords: { created: "creado", modified: "modificado" },
  // a file or folder dragged in from the desktop, for a drag line (`drag_handler`, epic `language` P67)
  desktopFileWords: { archivo: "File", carpeta: "Folder" },
  // `cerrando`, `abriendo`:  an event still happening, which a handler can cancel (`send`, epic `elemental-spell` P9)
  ongoingEventName: /(ando|iendo|yendo)$/,
  // las acciones de la propia aplicación, como las nombra un menú (`define_menu`, épica `elemental-spell` P10)
  appActions: { deshacer: "undo", rehacer: "redo" },
  // el atributo propio de `<acción>`:  un botón que solo muestra su icono (`action_button`, épica `language` P53)
  iconOnlyAttribute: "solo-icono",
  // el atributo propio de `<acción>` en las acciones de un modal:  su clic deja el modal abierto (épica `language` T155)
  keepOpenAttribute: "mantener-abierto",
  // las palabras con que responde un botón de un modal, `<acción aceptar />`, y con que se compara `el resultado` (épica `language` T155)
  answerWords: { aceptar: "ok", cancelar: "cancel" },
  // el ejemplo de una página, en un dibujo (`example_block`, épica `elemental-spell` P16)
  exampleTag: "ejemplo",
  quotedNameTags: { panel: "etiqueta" },
  // an app\'s widget defaults, sample tags (`ui_defaults`, epic `language` P29):  Spell UI\'s word, in every language
  defaultsTag: "ui-defaults",

  /** Spell's own old words, each an error naming its new one (epic `elemental-spell` P27):  a view's parts are slots. */
  retiredWords: {
    partes: "ranuras",
    animación: "para",
    animacion: "para",
    "crear animación": "para",
    "crear animacion": "para",
    esperar: "",
    "esperar a": ""
  },
  /** La forma vieja de Spell que es cada palabra retirada (`SP.OLD_FORMS`, épica `language` P68). */
  oldForms: {
    partes: "parts",
    animación: "animation",
    animacion: "animation",
    "crear animación": "animation",
    "crear animacion": "animation",
    esperar: "wait-for",
    "esperar a": "wait-for",
    "este dispositivo": "each-device"
  },
  retiredRuleWords: {
    start_process: { animación: "proceso", animacion: "proceso" },
    stop_process: { animación: "proceso", animacion: "proceso" },
    check_process: { animación: "proceso", animacion: "proceso" },
    kept_on_device: { "este dispositivo": "cada dispositivo" }
  },

  /** La línea que dice que una cosa tiene una capacidad:  lo que el aviso de `DragAndDrop` dice que se escriba. */
  abilityLines: {
    draggable: "es arrastrable",
    droppable: "es soltable",
    selectable: "es seleccionable",
    clickable: "es pulsable"
  },

  /** La línea de un lugar autenticado, por su regla:  la que pide el aviso de las palabras viejas (`su clave es ...`). */
  authenticationLines: {
    key_is_secret: 'se autentica con el secreto "{name}"',
    key_if_set: 'se autentica opcionalmente con el secreto "{name}"',
    token_from: 'se autentica con un token de "{address}", hecho con el secreto "{name}"',
    key_goes_in_header: 'su secreto va en su cabecera "{name}"',
    key_goes_in_address: 'su secreto va en la dirección como "{name}"'
  },

  /** Las líneas de una lista con tipo en el bloque de su tipo (épica `data` P67):  aún sin el OK de Owen. */
  typeLines: {
    loadedFrom: 'se carga desde "{path}"',
    loadedFromPlace: 'se carga desde {place} en "{path}"',
    listLoadedFrom: 'sus "{property}" se cargan desde "{path}"',
    oneLoadedFrom: 'su "{property}" se carga desde "{path}"',
    propertyLoadedFrom: 'cargada desde "{path}"',
    id: 'su identificador se llama "{name}"',
    searchedAt: 'se busca en "{path}"',
    searchedWith: 'se busca con "{param}"',
    searchedWithAt: 'se busca con "{param}" en "{path}"',
    askedBy: "se pide por su {fields}",
    readOnStartup: "se lee al arrancar",
    pictureAt: 'su {property} es una imagen en "{path}"',
    // el identificador de OTRO tipo, entre llaves:  `"/netlists/{identificador de netlist}/revisions"` (Q160)
    othersId: "identificador de {type}",
    listOf: 'sus "{property}" es una lista de {type}',
    its: "su",
    isWord: "es"
  },

  /**
   * Las palabras de una página en español (épica `language` P47):  su cabecera, `"api del botón" es una página cuaderno`,
   * y las etiquetas de su cuerpo.
   * - Spell es `encanto` en español (Q36):  `<encanto>`.
   * - Con sus acentos (Q49);  cada una también sin ellos, como se puede escribir.
   */
  page: {
    prefix: "encanto",
    page: "página",
    // sus marcas:  una página que se dibuja en su sitio, editable (épica `notebook` P1), y una bloqueada
    flags: { cuaderno: "notebook", bloqueado: "locked", bloqueada: "locked" },
    controls: {
      si: "if",
      "si no si": "otherwise if",
      "sino si": "otherwise if",
      "de lo contrario si": "otherwise if",
      "si no": "otherwise",
      sino: "otherwise",
      "de lo contrario": "otherwise",
      "para cada": "for each",
      para: "for each",
      cargando: "for waiting",
      vacío: "for none",
      vacio: "for none",
      fallo: "for failed"
    },
    forAttributes: {
      título: "title",
      titulo: "title",
      cargando: "loading",
      vacío: "empty",
      vacio: "empty",
      "ocultar-vacío": "hide-empty",
      "ocultar-vacio": "hide-empty",
      fallo: "failed",
      paginación: "paging",
      paginacion: "paging",
      "tamaño-de-página": "page-size",
      "tamano-de-pagina": "page-size",
      como: "as"
    },
    forFlagsNotAfter: ["es", "son", "está", "esta", "están", "estan", "no"],
    forListWords: ["sus", "su", "cada", "toda", "todas", "todos", "los", "las", "mis", "estos", "estas"],
    // la cabecera de una página (épica `language` P45):  `"api del botón" es una página cuaderno`
    plainPage:
      /^"(?<name>[^"\n]+)"[ \t]+es[ \t]+una[ \t]+p[áa]gina(?<flags>(?:[ \t]+[\p{L}-]+)*?)(?=[ \t]*(?:\/\/[^\n]*)?$)/imu,
    // y su candado, en femenino como `página`:  `"x" es una página bloqueada` (épica `language` J76)
    plainPageLocked: "bloqueada",
    // la línea que se lee por cada una -- ver `SP.PageTwinWords`
    twins: {
      page: "{words} es una página :",
      draw: "para dibujar eso :",
      pageLocked: "su candado es bloqueado",
      // Spell UI's Spanish words for `<ui-section label sticky="stack" collapsible dividing level>`
      pageSection: {
        tag: "seccion",
        label: "etiqueta",
        defaults: { pegado: "apilado", plegable: true, divisorio: true, nivel: "2" }
      },
      controls: {
        if: "si {phrase}",
        "otherwise if": "de lo contrario si {phrase}",
        otherwise: "de lo contrario",
        "for each": "para cada {phrase}",
        "for waiting": "mientras espera :",
        "for none": "si no hay nada :",
        "for failed": "si falla :"
      },
      forTag: {
        waiting: "mientras espera :",
        waitingSay: "mientras espera decir",
        none: "si no hay nada :",
        failed: "si falla :",
        failedSay: "si falla decir",
        items: "mostrarlos en :",
        whole: "mostrar todo en :",
        inPages: "mostrarlos en páginas",
        allAtOnce: "mostrarlos todos",
        atATime: "mostrarlos de {size} en {size}",
        no: "no",
        pages: "páginas",
        none_: "ninguna",
        table: "tabla",
        row: "fila",
        cell: "celda",
        headSlot: "cabeza",
        nothingFound: "No se encontró nada"
      }
    }
  },

  /**
   * The kind of a property's values, by Spanish's word order:  `palo de carta`, from a carta's `su "palo" es uno de ...`.
   * - Its plural is its first word's, `palos de carta`, as for any name with `de` in it.
   */
  propertyKindName: "{property} de {type}",
  uiViewName: "vista ui de {noun}",

  /**
   * Words which name `it` as an object:  `imprimir eso`, `obtener su nombre`, then `imprimir eso`.
   * - Spanish attaches the pronoun to its verb (`imprimirlo`), which spell's words can't split, so `eso` ("that").
   * - `ello` too, the plain pronoun.
   * - And `ella`, `él` after a word like `en` or `sobre`, as Spanish says it of a thing by its gender:
   *   `para tarea y lugar en ella`, in a list's action (epic `language` T89).
   * - The first one is how a translation writes `it`.
   */
  itWords: new Set(["eso", "ello", "ella", "él"]),
  /** None:  after `que`, as after `donde`, Spanish leaves its subject out (`que están boca arriba`, `implied_it`). */
  whichClause: undefined,
  /** `eso`, `su`, `ellos`:  drawn plain in the bubbly look, never bold (`SP.BubblyLayout`). */
  pronouns: new Set(["eso", "ello", "ella", "él", "su", "sus", "ellos", "ellas", "lo", "la", "los", "las"]),

  /**
   * A verb with `it` fused onto its end:  `barajarla`, `dibujarlo`, `voltearlas` => `barajar`, `dibujar`, `voltear`.
   * - Only an infinitive (`-ar`, `-er`, `-ir`) then `lo`, `la`, `los` or `las`:  `para barajarla:` in a type's outline body.
   */
  fusedIt: /^(\p{L}+(?:ar|er|ir|ár|ér|ír))(?:lo|la|los|las)$/iu,

  /** `al` is `a el`, `del` is `de el`:  a method's words and its calls may say either. */
  contractions: { al: "a el", del: "de el" },

  /**
   * Spanish's words for the built-in types' members:  `el largo de la lista`, `el año de la fecha`.
   * - A list's `name` is `nombre`:  `el nombre de la pila` reads and sets `pila.name`.
   */
  builtInMembers: {
    name: ["nombre"],
    // lo de Encanto, aunque el tipo declare un campo `tipo` o `id` propio (épica `data` P54)
    type: ["tipo"],
    "spell type": ["tipo de encanto"],
    "spell id": ["id de encanto"],
    length: ["largo", "longitud"],
    size: ["tamaño", "tamano"],
    characters: ["caracteres"],
    letters: ["letras"],
    year: ["año", "ano"],
    years: ["años", "anos"],
    day: ["día", "dia"],
    days: ["días", "dias"],
    hour: ["hora"],
    hours: ["horas"],
    // las partes de una fecha (épica `language` P63)
    "short year": ["año corto", "ano corto"],
    month: ["mes"],
    "short month": ["mes corto"],
    "month number": ["número del mes", "numero del mes"],
    minute: ["minuto"],
    minutes: ["minutos"],
    second: ["segundo"],
    seconds: ["segundos"],
    week: ["semana"],
    weekday: ["día de la semana", "dia de la semana"],
    "short weekday": ["día de la semana corto", "dia de la semana corto"],
    "weekday number": ["número del día de la semana", "numero del dia de la semana"],
    "AM or PM": ["am o pm"],
    AMPM: ["ampm"],
    "short date": ["fecha corta"],
    "long date": ["fecha larga"],
    "abbreviated date": ["fecha abreviada"],
    "short time": ["hora corta"],
    "long time": ["hora larga"],
    timestamp: ["marca de tiempo"],
    selection: ["selección", "seleccion"],
    // una página bloqueada:  `su candado es bloqueado` (épica `notebook` P1)
    lock: ["candado"],
    // las filas de un gráfico (épica `ui-chart` P2)
    data: ["datos"],
    title: ["título", "titulo"],
    subtitle: ["subtítulo", "subtitulo"],
    note: ["nota"],
    source: ["fuente"],
    // la imagen de una página o vista sin contenido (épica `mockup` P16)
    thumbnail: ["miniatura"],
    // el icono de la pestaña mientras corre una app (épica `editor` P50)
    icon: ["icono", "ícono"],
    "icon color": ["color del icono", "color del ícono"],
    // lo que dice de sí una colección de un lugar, y cada propiedad suya (épica `data-explorer` P2);  su `tipo`, arriba
    properties: ["propiedades"],
    "named sorts": ["órdenes con nombre"],
    kind: ["clase"],
    choices: ["opciones"],
    link: ["enlace"],
    filterable: ["filtrable"],
    searchable: ["buscable"],
    sortable: ["ordenable"],
    // lo que la página de un sitio dice de sí en su cabecera (épica `solid-2-final` Q37)
    "page title": ["título de página", "titulo de pagina"],
    "page summary": ["resumen de página", "resumen de pagina"],
    "page picture": ["imagen de página", "imagen de pagina"]
  },

  builtInMemberValues: {
    // lo que vale el candado de una página (épica `notebook` I1)
    lock: { desbloqueado: "unlocked", bloqueado: "locked", desbloqueada: "unlocked", bloqueada: "locked" }
  },

  /** How a file's raw text declares things, found before it's parsed -- see `SP.DeclarationPatterns`. */
  declarations: {
    /**
     * A line declaring a type, its name captured:  `una carta es una cosa`, `un mazo es una lista de cartas`.
     * - Its groups, in order:
     *   1. a one-word name
     *   2. a name of several words, before `es un` / `es una` or `alias`,
     *      quoted too:  `una "carta de juego" es una cosa`
     *   3. `crear un tipo llamado ...`'s name
     *   4. a one-of-a-kind app's name, `solitario es una aplicación`
     */
    typeDeclaration:
      /^[ \t]*(?:-[ \t]+)?(?:un[oa]?[ \t]+["']?([\p{L}\p{M}\d_-]+)["']?[ \t]+es\b|un[oa]?[ \t]+["']?((?:(?!(?:es|alias)\b)[\p{L}\p{M}\d_-]+[ \t]+){1,3}(?!(?:es|alias)\b)[\p{L}\p{M}\d_-]+)["']?[ \t]+(?:es[ \t]+un[oa]?|alias)\b|crear[ \t]+un[ \t]+tipo[ \t]+(?:llamado|nombrado)[ \t]+([\p{L}\p{M}\d_-]+)|(?!(?:un[oa]?|el|la|los|las|su|sus)\b)((?:(?!es\b)[\p{L}\p{M}\d_-]+[ \t]+){0,3}(?!es\b)[\p{L}\p{M}\d_-]+)[ \t]+es[ \t]+una[ \t]+aplicaci[oó]n\b)/gimu,
    /**
     * A line naming its kind, its groups an article (if any), its name and its kind's words, up to 4 of each:
     * `una "página de puntos" es una página`, `puntuaciones altas es una página de puntos:`.
     * - The kind ends at `donde`, `con`, a `:` or the line's end.
     */
    kindDeclaration:
      /^[ \t]*(?:-[ \t]+)?(un[oa]?[ \t]+)?(?!(?:sus?|el|la|los|las|un[oa]?)[ \t])["']?((?:(?!(?:es|alias)\b)[\p{L}\p{M}\d_-]+[ \t]+){0,3}(?!(?:es|alias)\b)[\p{L}\p{M}\d_-]+)["']?(?:[ \t]+alias[ \t]+["']?[\p{L}\p{M}\d_-]+["']?)?[ \t]+es[ \t]+un[oa]?[ \t]+((?:[\p{L}\p{M}\d_-]+[ \t]+){0,3}?[\p{L}\p{M}\d_-]+)(?=[ \t]*(?:donde\b|con\b|:|,|$))/gimu,
    /**
     * An ability's word beside a type's kind, e.g. `arrastrable`:  as `draggable_or_droppable` reads it;
     * plural in a list's short form, `sus cartas son arrastrables cuando`.
     */
    abilityWord: /^(?:arrastrable|soltable|seleccionable|pulsable)s?$/iu,
    /** A line declaring a value kind, its PLURAL name captured:  `- "palos" como uno de ...`. */
    valueKindDeclaration:
      /^[ \t]*(?:-[ \t]+)?["']([\p{L}\p{M}\d_-]+)["'][ \t]+como[ \t]+(?:uno[ \t]+de|o[ \t]+bien)\b/gimu,
    /**
     * A body's line declaring a property with a list of values, its words captured (group 1, 2 after `tiene`, or 3 after
     * `su ... como`):  `- su "palo" es uno de ...`, `- "palo" es o bien ...`, `- tiene un palo como uno de ...`,
     * `- su "palo" como uno de ...`.
     * - Not a value kind's `- "palos" como uno de ...`:  `como` only after `tiene` or `su`.
     */
    propertyListDeclaration:
      /^[ \t]+(?:-[ \t]+)?(?:(?:sus?[ \t]+)?["']?((?:[\p{L}\p{M}\d_-]+[ \t]+){0,3}?[\p{L}\p{M}\d_-]+)["']?[ \t]+(?:es|son)|tiene[ \t]+(?:un[oa]?[ \t]+)?["']?((?:[\p{L}\p{M}\d_-]+[ \t]+){0,3}?[\p{L}\p{M}\d_-]+)["']?[ \t]+como|sus?[ \t]+["']?((?:[\p{L}\p{M}\d_-]+[ \t]+){0,3}?[\p{L}\p{M}\d_-]+)["']?[ \t]+como)[ \t]+(?:un[oa][ \t]+de|o[ \t]+bien)\b/iu,
    /**
     * A body's line declaring a property, its words in group `has`, `is` or `its`:  `tiene un mazo como un mazo`,
     * `su "palo" es un palo`, `su "palo" como uno de ...`.
     */
    propertyLine:
      /^(?:tiene[ \t]+(?:un[oa]?[ \t]+(?:propiedad[ \t]+)?)?["']?(?<has>(?:[\p{L}\p{M}\d_-]+[ \t]+){0,3}?[\p{L}\p{M}\d_-]+)["']?[ \t]*(?:$|:|como\b|=)|(?:sus?[ \t]+)?["']?(?<is>(?:[\p{L}\p{M}\d_-]+[ \t]+){0,3}?[\p{L}\p{M}\d_-]+)["']?[ \t]+(?:es|son)\b|sus?[ \t]+["']?(?<its>(?:[\p{L}\p{M}\d_-]+[ \t]+){0,3}?[\p{L}\p{M}\d_-]+)["']?[ \t]+como\b)/iu,
    /** A line at a file's top declaring a property, in groups `type` and `property`. */
    typePropertyLines: [
      /^un[oa]?[ \t]+(?<type>(?:[\p{L}\p{M}\d_-]+[ \t]+){0,3}?[\p{L}\p{M}\d_-]+)[ \t]+tiene[ \t]+(?:un[oa]?[ \t]+(?:propiedad[ \t]+)?)?["']?(?<property>(?:[\p{L}\p{M}\d_-]+[ \t]+){0,3}?[\p{L}\p{M}\d_-]+)["']?[ \t]*(?:$|:|como\b|=)/iu,
      /^(?:l[oa]s[ \t]+)?(?<type>(?:[\p{L}\p{M}\d_-]+[ \t]+){0,3}?[\p{L}\p{M}\d_-]+)[ \t]+tienen[ \t]+(?:un[oa]?[ \t]+(?:propiedad[ \t]+)?)?["']?(?<property>(?:[\p{L}\p{M}\d_-]+[ \t]+){0,3}?[\p{L}\p{M}\d_-]+)["']?[ \t]*(?:$|:|como\b|=)/iu,
      /^(?:el|la|los|las)[ \t]+["']?(?<property>(?:[\p{L}\p{M}\d_-]+[ \t]+){0,3}?[\p{L}\p{M}\d_-]+)["']?[ \t]+de[ \t]+un[oa]?[ \t]+(?<type>(?:[\p{L}\p{M}\d_-]+[ \t]+){0,3}?[\p{L}\p{M}\d_-]+)[ \t]+(?:es|son)\b/iu
    ],
    /**
     * A line starting a method:  `para mover una carta`, `animación repartir`.
     * - Not a loop, which starts `para cada` too:  `para cada carta en el mazo:`.
     */
    methodLine: /^(?:para(?![ \t]+cada\b)|(?:crear[ \t]+)?animaci[oó]n)[ \t]/iu,
    /** A type's question, up to its body:  `"puede subir" si`, `una carta "puede subir" si`. */
    questionLine: /^(?:un[oa]?[ \t]+[^"\n]*?[^\s"][ \t]+)?"[^"\n]+"(?:[ \t]+(?:si|es)(?=[ \t:]|$))?(?:[ \t]*:)?/iu,
    /** A line re-opening a type, its name captured:  `una carta:`, `un solitario donde:`, `una pila` (P48). */
    placeDeclaration:
      /^(?!(?:un[oa]?|el|la|los|las|su|sus)[ \t])((?:[\p{L}\p{M}\d_-]+[ \t]+){0,3}[\p{L}\p{M}\d_-]+)[ \t]+es[ \t]+un[oa]?[ \t].*[ \t](?:en|desde)[ \t]+["'][^"']*["'][ \t]*:?[ \t]*$/iu,
    reopenedType:
      /^un[oa]?[ \t]+([\p{L}\p{M}\d_-]+(?:[ \t]+[\p{L}\p{M}\d_-]+){0,3})[ \t]*(?:(?:donde[ \t]*)?:)?[ \t]*$/iu
  }
}

/** Every way a person may WRITE a built-in type in Spanish, lowercased and singular => its datatype. */
export const spanishTypeWords: P.TypeWords = {
  texto: "text",
  cadena: "text",
  número: "number",
  numero: "number",
  fracción: "number",
  fraccion: "number",
  decimal: "number",
  entero: "integer",
  letra: "letter",
  carácter: "letter",
  caracter: "letter",
  opción: "choice",
  opcion: "choice",
  booleano: "choice",
  "sí o no": "choice",
  "si o no": "choice",
  "verdadero o falso": "choice",
  fecha: "date",
  lista: "list",
  arreglo: "list",
  cosa: "thing",
  lugar: "Place",
  aplicación: "app",
  aplicacion: "app",
  vista: "view",
  "lista visible": "viewable list",
  "lista-visible": "viewable list",
  página: "page",
  pagina: "page",
  // a view with a front and a back:  `de` and `a` are grammar words, so not `vista de dos caras`
  "vista reversible": "two sided view",
  "vista-reversible": "two sided view",
  // pages people move between by address (epic `mockup` P1)
  sitio: "site",
  // lo que queda en pantalla alrededor de las páginas de un sitio (épica `mockup` T39):  `diseño principal es un diseño`;
  // `diseño de página` se declara, pero no se nombra así después:  su `de` es una palabra de la gramática
  // filas de datos dibujadas como un gráfico (épica `ui-chart` P2);  sus clases, `gráfico de barras` ..., son palabras de
  // las reglas de gráficos
  gráfico: "chart",
  grafico: "chart",
  "gráfico de barras": "bar chart",
  "grafico de barras": "bar chart",
  "gráfico de líneas": "line chart",
  "grafico de lineas": "line chart",
  "gráfico de puntos": "dot chart",
  "grafico de puntos": "dot chart",
  "gráfico de áreas": "area chart",
  "grafico de areas": "area chart",
  "gráfico-de-barras": "bar chart",
  "grafico-de-barras": "bar chart",
  "gráfico-de-líneas": "line chart",
  "grafico-de-lineas": "line chart",
  "gráfico-de-puntos": "dot chart",
  "grafico-de-puntos": "dot chart",
  "gráfico-de-áreas": "area chart",
  "grafico-de-areas": "area chart",
  diseño: "page layout",
  diseno: "page layout",
  "diseño de página": "page layout",
  "diseño-de-página": "page layout",
  "diseno de pagina": "page layout",
  "diseno-de-pagina": "page layout",
  // un tipo objeto, su archivo guardado entero, cada clave tal como llegó:  `un "archivo de datos" es un documento json`
  "documento json": "Object",
  "documento-json": "Object",
  // un tipo de medida:  `la longitud es una dimensión:` (épica `language` P23)
  dimensión: "dimension",
  dimension: "dimension",
  // lo que un lugar ofrece en una dirección, y lo que guarda su tipo (épica `data-explorer` P2)
  colección: "collection",
  coleccion: "collection",
  propiedad: "property",
  nada: "nothing",
  indefinido: "nothing",
  nulo: "nothing"
}
