/**
 * The `UI` rules in Spanish (epic `spanish`):
 * each rule's syntax and its tests, registered on Spanish's own `UI` parser.
 * - The rule CLASSES are their own files, beside this one, shared with every language.
 * - Registered in the same order as `UI.en.ts`:  a tie between two rules goes to the first.
 * - Its tests compile to the same javascript as English's:  the same program, said in Spanish.
 * - A keyword with a written accent is accepted without it too:  `(información|informacion)`.
 */
import { P } from "spell/parser/parser"
import { SpellParser } from "spell/parser/spell/SpellParser"
import {
  EDITOR_ANATOMY_LOOKS,
  EDITOR_MODES,
  EDITOR_NEW_KINDS,
  EDITOR_PANELS,
  EDITOR_STEPS
} from "spell/parser/spell/EditorWords"
import { Wording } from "spell/parser/spell/rules/expressions"

import { Alert } from "./Alert"
import { AnswerWord } from "./AnswerWord"
import { Confirm } from "./Confirm"
import { CSSStyles } from "./CSSStyles"
import { UIDefaults } from "./UIDefaults"
import { EndPrintGroup } from "./EndPrintGroup"
import { Notify, NOTIFY_KINDS, TOAST_COLORS, TOAST_POSITIONS, TOAST_PROGRESS } from "./Notify"
import { Print } from "./Print"
import { ScrollToTop } from "./ScrollToTop"
import { OpenPrinting } from "./OpenPrinting"
import { ShowDatesAs } from "./ShowDatesAs"
import { ShowDrawn, ShowDrawnWith } from "./ShowDrawn"
import { TheResult } from "./TheResult"
import { WithoutClosing } from "./WithoutClosing"
import { PlaySound, MEDIA_PLACES } from "./PlaySound"
import { StopSound } from "./StopSound"
import { LoadSound } from "./LoadSound"
import { DefineMedia } from "./DefineMedia"
import { MediaCall } from "./MediaCall"
import { MediaIs } from "./MediaIs"
import { MediaLength } from "./MediaLength"
import { MediaNamed } from "./MediaNamed"
import { MediaNameWords } from "./MediaNameWords"
import { MediaSpeed } from "./MediaSpeed"
import { MediaTime } from "./MediaTime"
import { MediaVolume } from "./MediaVolume"
import { StopAllMedia } from "./StopAllMedia"
import { StartTour } from "./StartTour"
import { StopTour } from "./StopTour"
import { ShowTourStep } from "./ShowTourStep"
import { MoveTourStep } from "./MoveTourStep"
import { AgentChatText } from "./AgentChatText"
import { DriveEditor } from "./DriveEditor"
import { Prompt } from "./Prompt"
import { Choose, ChooseSeveral } from "./Choose"
import { colorWordsSyntax, MEDIA_KINDS, TEXT_SIZES } from "./UI.shared"
import { Warn } from "./Warn"

/** Spanish's `UI` rules. */
export const UIEs = new SpellParser({ module: "UI" })

////////////////
// ## Word rules:  Spanish's words for each of English's, under the same names and meanings
////////////////

// Which kind of message, for `print`:  `imprimir aviso "Yo!"` means `warning`
UIEs.addRule(
  Wording.specialize({ ruleName: "print_kind", meanings: ["info", "warning", "error", "group", "collapsed_group"] }),
  {
    syntax:
      "((info:información|informacion)|(warning:aviso|advertencia)|(error:error)|(group:grupo)" +
      "|(collapsed_group:grupo plegado|grupo cerrado))"
  }
)

// A toast's kind, for `notificar`:  `notificar éxito "¡Guardado!"` means `success`
UIEs.addRule(Wording.specialize({ ruleName: "notify_kind", meanings: NOTIFY_KINDS }), {
  syntax: "((info:información|informacion)|(success:éxito|exito)|(warning:aviso|advertencia)|(error:error))"
})

// A toast's colour, for `notificar ... en rojo`:  each meaning Spell UI's hue name
UIEs.addRule(Wording.specialize({ ruleName: "toast_color", meanings: TOAST_COLORS }), {
  syntax: colorWordsSyntax("es")
})

// Where a toast goes, for `notificar ... arriba a la izquierda`:  each meaning Spell UI's `position`
UIEs.addRule(Wording.specialize({ ruleName: "toast_position", meanings: TOAST_POSITIONS }), {
  syntax:
    "((top_left:arriba a la izquierda)|(top_center:arriba al centro|arriba)|(top_right:arriba a la derecha)" +
    "|(centered:en el centro|en medio)|(bottom_left:abajo a la izquierda)|(bottom_center:abajo al centro|abajo)" +
    "|(bottom_right:abajo a la derecha))"
})

// A toast's progress bar, for `notificar ... con una barra de progreso arriba`:  where it goes, `_up` when it fills
UIEs.addRule(Wording.specialize({ ruleName: "toast_progress", meanings: TOAST_PROGRESS }), {
  syntax:
    "((top_up:con una barra de progreso que se llena arriba)" +
    "|(bottom_up:con una barra de progreso que se llena|con una barra de progreso que se llena abajo)" +
    "|(top:con una barra de progreso arriba)|(bottom:con una barra de progreso|con una barra de progreso abajo))"
})

////////////////
// ## Statements
////////////////

// El tamaño del texto de un diálogo, para `avisar ... en texto grande`
UIEs.addRule(Wording.specialize({ ruleName: "text_size", meanings: TEXT_SIZES }), {
  syntax: "((small:pequeño|chico)|(big:grande)|(huge:enorme))"
})

UIEs.addRule(Print, {
  syntax: "imprimir {operator:print_kind}? [expressions:{expression} ,]",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`imprimir "Yo!"`, `core.console.log("Yo!")`],
        [`imprimir información "Yo!"`, `core.console.info("Yo!")`],
        [`imprimir aviso "Yo!"`, `core.console.warn("Yo!")`],
        [`imprimir advertencia "Yo!"`, `core.console.warn("Yo!")`],
        [`imprimir error "Yo!"`, `core.console.error("Yo!")`],
        [`imprimir grupo "Yo!"`, `core.console.group("Yo!")`],
        [`imprimir grupo plegado "Yo!"`, `core.console.groupCollapsed("Yo!")`]
      ]
    }
  ]
})

// How the program shows its dates (HyperTalk's short, long and abbreviated)
UIEs.addRule(
  Wording.specialize({
    ruleName: "shown_dates",
    meanings: [
      "short",
      "long",
      "abbreviated",
      "short_numeric_date_and_time",
      "numeric_date_and_time",
      "date_and_time",
      "timestamp",
      "plain",
      "reader"
    ]
  }),
  {
    // the longer first:  `fechas y horas` would stop before their `numéricas`
    syntax:
      "((short:fechas cortas)|(long:fechas largas)|(abbreviated:fechas abreviadas)|(short_numeric_date_and_time:fechas y horas numéricas cortas)|(numeric_date_and_time:fechas y horas numéricas)|(date_and_time:fechas y horas)|(timestamp:marcas de tiempo)|(plain:fechas simples)|(reader:las del lector))"
  }
)
UIEs.addRule(ShowDatesAs, {
  syntax: "las fechas se muestran como {style:shown_dates}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        ["las fechas se muestran como fechas cortas", 'core.showDatesAs("short")'],
        ["las fechas se muestran como fechas y horas", 'core.showDatesAs("date and time")'],
        ["las fechas se muestran como fechas y horas numéricas", 'core.showDatesAs("numeric date and time")'],
        [
          "las fechas se muestran como fechas y horas numéricas cortas",
          'core.showDatesAs("short numeric date and time")'
        ],
        ["las fechas se muestran como las del lector", 'core.showDatesAs("reader")']
      ]
    }
  ]
})

UIEs.addRule(ScrollToTop, {
  syntax: "desplazarse hasta arriba",
  tests: [{ compileAs: "statement", tests: [["desplazarse hasta arriba", "core.scrollToTop()"]] }]
})

UIEs.addRule(ShowDrawn, {
  syntax: "(mostrar|(hide:ocultar)) {name:text}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`mostrar "ganaste"`, `await core.showDrawn("ganaste")`],
        [`ocultar "ganaste"`, `core.hideDrawn("ganaste")`]
      ]
    }
  ]
})

UIEs.addRule(ShowDrawnWith, {
  syntax: "mostrar {name:text} con {thing:expression}",
  tests: [
    {
      compileAs: "statement",
      beforeEach(scope: P.Scope) {
        ;(scope as P.RootScope).variables.add("carta")
      },
      tests: [[`mostrar "editar carta" con carta`, [`const it = carta`, `await core.showDrawn("editar carta", it)`]]]
    }
  ]
})

UIEs.addRule(WithoutClosing, {
  syntax: "{call:statement} sin cerrar",
  tests: [{ compileAs: "statement", tests: [[`imprimir 1 sin cerrar`, ["core.keepOpen()", "core.console.log(1)"]]] }]
})

UIEs.addRule(WithoutClosing, {
  syntax: "{call:statement} sin cerrar el modal",
  tests: [
    {
      compileAs: "statement",
      tests: [[`imprimir 1 sin cerrar el modal`, ["core.keepOpen()", "core.console.log(1)"]]]
    }
  ]
})

UIEs.addRule(TheResult, {
  syntax: "el resultado",
  tests: [
    {
      compileAs: "expression",
      tests: [
        [`el resultado`, `core.result()`],
        [`el resultado es aceptar`, `(core.resultIs("ok"))`],
        [`el resultado no es cancelar`, `(!core.resultIs("cancel"))`],
        [`el resultado es descartar`, `(core.resultIs("descartar"))`]
      ]
    }
  ]
})

UIEs.addRule(AnswerWord, {
  roles: { match: "written value" },
  tests: [{ compileAs: "expression", tests: [[`el resultado no es descartar`, `(!core.resultIs("descartar"))`]] }]
})

UIEs.addRule(OpenPrinting, {
  syntax: "abrir impresión",
  tests: [{ compileAs: "statement", tests: [["abrir impresión", "core.openPrinting()"]] }]
})

////////////////
// ## Sonidos y vídeos (epic `language` P65)
////////////////

UIEs.addRule(Wording.specialize({ ruleName: "media_kind", meanings: MEDIA_KINDS }), {
  syntax: "((sound:sonido)|(video:vídeo|video|película))"
})
UIEs.addRule(Wording.specialize({ ruleName: "media_kinds", meanings: MEDIA_KINDS }), {
  syntax: "((sound:sonidos)|(video:vídeos|videos|películas))"
})
UIEs.addRule(Wording.specialize({ ruleName: "media_speed_word", meanings: ["half", "normal", "double"] }), {
  syntax:
    "((half:media velocidad|la mitad de velocidad)|(normal:velocidad normal)" +
    "|(double:doble velocidad|doble de velocidad|el doble de velocidad))"
})
UIEs.addRule(Wording.specialize({ ruleName: "media_loop", meanings: ["loop"] }), {
  syntax: "((loop:una y otra vez|en bucle))"
})
UIEs.addRule(Wording.specialize({ ruleName: "media_place", meanings: MEDIA_PLACES }), {
  syntax: "((window:en una ventana nueva|en una nueva ventana)|(full_screen:a pantalla completa|en pantalla completa))"
})

UIEs.addRule(MediaNameWords, { syntax: "{identifier}" })

UIEs.addRule(MediaNamed, {
  syntax: "(el|la)? {kind:media_kind} {name:text}",
  tests: [
    {
      compileAs: "expression",
      tests: [
        [`el sonido "deslizar"`, `core.mediaNamed("deslizar", "sound")`],
        [`la película "intro"`, `core.mediaNamed("intro", "video")`]
      ]
    }
  ]
})
UIEs.addRule(MediaNamed, {
  syntax: "(el|la)? {kind:media_kind} (llamado|llamada) {name:text}",
  tests: [{ compileAs: "expression", tests: [[`el vídeo llamado "intro"`, `core.mediaNamed("intro", "video")`]] }]
})
UIEs.addRule(MediaNamed, { syntax: "(el|la) {kind:media_kind} {name:media_name_words}" })
UIEs.addRule(MediaNamed, { syntax: "{kind:media_kind} {name:media_name_words}" })

UIEs.addRule(MediaTime, { syntax: "{number} : {number}", tests: [{ tests: [["1:05", 65]] }] })
UIEs.addRule(MediaSpeed, {
  syntax: "(a|al) ({speed:number} x|{word:media_speed_word})",
  tests: [
    {
      tests: [
        ["a 1.5x", 1.5],
        ["a media velocidad", 0.5],
        ["al doble de velocidad", 2]
      ]
    }
  ]
})
UIEs.addRule(MediaVolume, {
  syntax: "(((a|al) {volume:measure_literal} de volumen)|(quiet:bajito|suavemente)|(muted:en silencio|silenciado))"
})

UIEs.addRule(DefineMedia, {
  syntax: "{type:subject_implied} {kind:media_kind} {property:quoted_member} (está|esta) en {path:text}"
})

UIEs.addRule(PlaySound, {
  syntax:
    "reproducir {sound:expression} {speed:media_speed}? (desde {from:media_time})? {volume:media_volume}?" +
    " {loop:media_loop}? {place:media_place}? (wait:y esperar)?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`reproducir "cry.ogg"`, `core.play("cry.ogg")`],
        [`reproducir el sonido "deslizar"`, `core.play(core.mediaNamed("deslizar", "sound"))`],
        [
          `reproducir el vídeo "intro" a 1.5x en una ventana nueva`,
          `core.play(core.mediaNamed("intro", "video"), { speed: 1.5, where: "window" })`
        ],
        [`reproducir "tema" bajito una y otra vez y esperar`, `await core.play("tema", { volume: 0.3, loop: true })`],
        [`reproducir "intro" desde 0:30 a pantalla completa`, `core.play("intro", { from: 30, where: "full screen" })`]
      ]
    }
  ]
})

// `detener "sondeo"`:  una repetición llamada así, también (épica `solid-2-final` P35, Q42)
UIEs.addRule(StopSound, {
  syntax: "(parar|detener) {sound:expression}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`parar "cry.ogg"`, `core.stop("cry.ogg")`],
        [`detener "sondeo"`, `core.stop("sondeo")`]
      ]
    }
  ]
})

UIEs.addRule(StopAllMedia, {
  syntax: "parar (todos los|todas las) {kind:media_kinds}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`parar todos los sonidos`, `core.stopAll("sound")`],
        [`parar todas las películas`, `core.stopAll("video")`]
      ]
    }
  ]
})

// a page's tour, Spell UI's `<ui-tour>` (epic `editor` P40):  `empieza el recorrido "primera partida"`, `para el recorrido`
// at a given step too (epic `editor` T128):  `empieza el recorrido "primera partida" en el paso 3`
UIEs.addRule(StartTour, {
  syntax: "(empieza|inicia) el recorrido {name:text} (en el paso {step:expression})?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`empieza el recorrido "primera partida"`, `core.startTour("primera partida")`],
        [`empieza el recorrido "primera partida" en el paso 3`, `core.startTour("primera partida", 3)`],
        [
          `inicia el recorrido "primera partida" en el paso "arrastrar"`,
          `core.startTour("primera partida", "arrastrar")`
        ]
      ]
    }
  ]
})
// English's second form, `start the "first game" tour`:  Spanish names it after `recorrido` either way
UIEs.addRule(StartTour, {
  syntax: "(empezar|iniciar) el recorrido {name:text} (en el paso {step:expression})?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`iniciar el recorrido "primera partida"`, `core.startTour("primera partida")`],
        [`empezar el recorrido "primera partida" en el paso 2`, `core.startTour("primera partida", 2)`]
      ]
    }
  ]
})

UIEs.addRule(StopTour, {
  syntax: "(para|parar|deten|detener|termina|terminar) el recorrido",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`para el recorrido`, `core.stopTour()`],
        [`detener el recorrido`, `core.stopTour()`]
      ]
    }
  ]
})

UIEs.addRule(ShowTourStep, {
  syntax: "(muestra|mostrar) el paso {step:expression} (del recorrido)?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`muestra el paso 3`, `core.showTourStep(3)`],
        [`mostrar el paso 3 del recorrido`, `core.showTourStep(3)`],
        [`muestra el paso "arrastrar"`, `core.showTourStep("arrastrar")`]
      ]
    }
  ]
})

UIEs.addRule(MoveTourStep, {
  syntax: "(ve al|ir al|muestra el|mostrar el) (next:siguiente) paso (del recorrido)?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`ve al siguiente paso`, `core.nextTourStep()`],
        [`muestra el siguiente paso`, `core.nextTourStep()`],
        [`muestra el siguiente paso del recorrido`, `core.nextTourStep()`]
      ]
    }
  ]
})
UIEs.addRule(MoveTourStep, {
  syntax: "(retrocede|retroceder|vuelve|volver) un paso",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`retrocede un paso`, `core.previousTourStep()`],
        [`volver un paso`, `core.previousTourStep()`]
      ]
    }
  ]
})

////////////////
// ## The words that drive the Spell editor (epic `language` P71):  `SP.EDITOR_COMMANDS`, `DriveEditor`
// - Each verb as a command or as its infinitive, as the tours' words are:  `muestra` or `mostrar`.
////////////////

UIEs.addRule(Wording.specialize({ ruleName: "editor_mode", meanings: [...EDITOR_MODES] }), {
  syntax:
    "((edit:modo de (edición|edicion))|(run:modo de (ejecución|ejecucion))|(site:modo de sitio)|(design:(pestaña|pestana) de (diseño|diseno)))"
})
UIEs.addRule(Wording.specialize({ ruleName: "editor_panel", meanings: [...EDITOR_PANELS] }), {
  syntax:
    "((inspector:el inspector del editor)|(code:el panel de (código|codigo) del editor)" +
    "|(compiled:el panel compilado del editor)|(program:el panel del programa del editor)" +
    "|(console:la consola del editor)|(viewTree:el (árbol|arbol) de vistas del editor)" +
    "|(viewReference:la referencia de vistas del editor)|(properties:el panel de propiedades del editor)" +
    "|(inspectorCode:el panel de (código|codigo) del inspector)|(views:el panel de vistas del editor)" +
    "|(addPalette:la paleta de (añadir|anadir) del editor)|(lineNumbers:los (números|numeros) de (línea|linea) del editor)" +
    "|(anatomy:la (anatomía|anatomia) del editor)|(keyboardShortcuts:los atajos de teclado del editor)" +
    "|(help:la ayuda del editor)|(toursMenu:el (menú|menu) de recorridos del editor))"
})
UIEs.addRule(Wording.specialize({ ruleName: "editor_anatomy_look", meanings: [...EDITOR_ANATOMY_LOOKS] }), {
  syntax: "((views:vistas)|(named:nombres)|(outlines:contornos))"
})
UIEs.addRule(Wording.specialize({ ruleName: "editor_new_kind", meanings: [...EDITOR_NEW_KINDS] }), {
  syntax: "((file:un archivo nuevo)|(app:una (aplicación|aplicacion) nueva)|(project:un proyecto nuevo))"
})
UIEs.addRule(Wording.specialize({ ruleName: "editor_step", meanings: [...EDITOR_STEPS] }), {
  syntax: "((over:(pasa|pasar) por encima)|(into:(entra|entrar))|(out:(sal|salir)))"
})
UIEs.addRule(AgentChatText, { syntax: "{identifier}" })

// modes
UIEs.addRule(DriveEditor.specialize({ command: "switchTo", args: ["mode"] }), {
  syntax: "(cambia|cambiar) el editor (al|a la) {mode:editor_mode}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`cambia el editor al modo de edición`, `core.driveEditor("switchTo", "edit")`],
        [`cambiar el editor al modo de ejecución`, `core.driveEditor("switchTo", "run")`],
        [`cambia el editor a la pestaña de diseño`, `core.driveEditor("switchTo", "design")`]
      ]
    }
  ]
})
UIEs.addRule(DriveEditor.specialize({ command: "switchBack" }), {
  syntax: "(devuelve|devolver) el editor al modo anterior",
  tests: [
    { compileAs: "statement", tests: [[`devuelve el editor al modo anterior`, `core.driveEditor("switchBack")`]] }
  ]
})

// inspecting and Anatomy
UIEs.addRule(DriveEditor.specialize({ command: "startInspecting" }), {
  syntax: "(empieza|empezar) a inspeccionar",
  tests: [{ compileAs: "statement", tests: [[`empieza a inspeccionar`, `core.driveEditor("startInspecting")`]] }]
})
UIEs.addRule(DriveEditor.specialize({ command: "stopInspecting" }), {
  syntax: "(deja|dejar) de inspeccionar",
  tests: [{ compileAs: "statement", tests: [[`deja de inspeccionar`, `core.driveEditor("stopInspecting")`]] }]
})
UIEs.addRule(DriveEditor.specialize({ command: "inspect", args: ["things"] }), {
  syntax: "(inspecciona|inspeccionar) [things:{thing:expression} (,|y)]"
})
UIEs.addRule(DriveEditor.specialize({ command: "showInCode", args: ["thing"] }), {
  syntax: "(muestra|mostrar) {thing:expression} en el editor de (código|codigo)"
})
UIEs.addRule(DriveEditor.specialize({ command: "showInAnatomy", args: ["thing"] }), {
  syntax: "(muestra|mostrar) {thing:expression} en la (anatomía|anatomia) del editor"
})
UIEs.addRule(DriveEditor.specialize({ command: "showAnatomyAs", args: ["look"] }), {
  syntax: "(muestra|mostrar) la (anatomía|anatomia) del editor como {look:editor_anatomy_look}",
  tests: [
    {
      compileAs: "statement",
      tests: [[`muestra la anatomía del editor como contornos`, `core.driveEditor("showAnatomyAs", "outlines")`]]
    }
  ]
})

// panels, dialogs and menus
UIEs.addRule(DriveEditor.specialize({ command: "show", args: ["panel"] }), {
  syntax: "(muestra|mostrar) {panel:editor_panel}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`muestra el inspector del editor`, `core.driveEditor("show", "inspector")`],
        [`mostrar el panel de código del inspector`, 'core.showSitePart("panel de código del inspector")']
      ]
    }
  ]
})
UIEs.addRule(DriveEditor.specialize({ command: "hide", args: ["panel"] }), {
  syntax: "(oculta|ocultar) {panel:editor_panel}",
  tests: [{ compileAs: "statement", tests: [[`oculta la ayuda del editor`, `core.driveEditor("hide", "help")`]] }]
})
UIEs.addRule(DriveEditor.specialize({ command: "toggle", args: ["panel"] }), {
  syntax: "(alterna|alternar) {panel:editor_panel}",
  tests: [
    { compileAs: "statement", tests: [[`alterna la consola del editor`, `core.driveEditor("toggle", "console")`]] }
  ]
})
UIEs.addRule(DriveEditor.specialize({ command: "pinAddPalette" }), {
  syntax: "(fija|fijar) la paleta de (añadir|anadir) del editor",
  tests: [
    { compileAs: "statement", tests: [[`fija la paleta de añadir del editor`, `core.driveEditor("pinAddPalette")`]] }
  ]
})
UIEs.addRule(DriveEditor.specialize({ command: "unpinAddPalette" }), {
  syntax: "(suelta|soltar) la paleta de (añadir|anadir) del editor",
  tests: [
    {
      compileAs: "statement",
      tests: [[`suelta la paleta de añadir del editor`, `core.driveEditor("unpinAddPalette")`]]
    }
  ]
})
UIEs.addRule(DriveEditor.specialize({ command: "softWrap", fixed: [true] }), {
  syntax: "(activa|activar) el ajuste de (línea|linea) del editor",
  tests: [
    { compileAs: "statement", tests: [[`activa el ajuste de línea del editor`, `core.driveEditor("softWrap", true)`]] }
  ]
})
UIEs.addRule(DriveEditor.specialize({ command: "softWrap", fixed: [false] }), {
  syntax: "(desactiva|desactivar) el ajuste de (línea|linea) del editor",
  tests: [
    {
      compileAs: "statement",
      tests: [[`desactiva el ajuste de línea del editor`, `core.driveEditor("softWrap", false)`]]
    }
  ]
})

// files
UIEs.addRule(DriveEditor.specialize({ command: "open", args: ["file", "line"] }), {
  syntax: "(abre|abrir) {file:text} (en la (línea|linea) {line:expression})?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`abre "Carta.spell"`, `core.driveEditor("open", "Carta.spell")`],
        [`abrir "Carta.spell" en la línea 12`, `core.driveEditor("open", "Carta.spell", 12)`]
      ]
    }
  ]
})
UIEs.addRule(DriveEditor.specialize({ command: "find", args: ["words"] }), {
  syntax: "(busca|buscar) {words:text} en el (código|codigo)",
  tests: [{ compileAs: "statement", tests: [[`busca "pila" en el código`, `core.driveEditor("find", "pila")`]] }]
})
UIEs.addRule(DriveEditor.specialize({ command: "find", args: ["words", "file"] }), {
  syntax: "(busca|buscar) {words:text} en el archivo {file:text}",
  tests: [
    {
      compileAs: "statement",
      tests: [[`busca "pila" en el archivo "Carta.spell"`, `core.driveEditor("find", "pila", "Carta.spell")`]]
    }
  ]
})
UIEs.addRule(DriveEditor.specialize({ command: "saveDraft" }), {
  syntax: "(guarda|guardar) el borrador del editor",
  tests: [{ compileAs: "statement", tests: [[`guarda el borrador del editor`, `core.driveEditor("saveDraft")`]] }]
})
UIEs.addRule(DriveEditor.specialize({ command: "discardDraft" }), {
  syntax: "(descarta|descartar) el borrador del editor",
  tests: [{ compileAs: "statement", tests: [[`descarta el borrador del editor`, `core.driveEditor("discardDraft")`]] }]
})
UIEs.addRule(DriveEditor.specialize({ command: "makeNew", args: ["kind"] }), {
  syntax: "(crea|crear) {kind:editor_new_kind}",
  tests: [{ compileAs: "statement", tests: [[`crea un archivo nuevo`, `core.driveEditor("makeNew", "file")`]] }]
})
UIEs.addRule(DriveEditor.specialize({ command: "makePropertyEditor", args: ["type"] }), {
  syntax: "(crea|crear) un editor de propiedades para {type:known_type}"
})
UIEs.addRule(DriveEditor.specialize({ command: "makePropertyEditor", args: ["thing"] }), {
  syntax: "(crea|crear) un editor de propiedades para {thing:expression}"
})

// running and debugging
UIEs.addRule(DriveEditor.specialize({ command: "restartApp" }), {
  syntax: "(reinicia|reiniciar) la (aplicación|aplicacion)",
  tests: [{ compileAs: "statement", tests: [[`reinicia la aplicación`, `core.driveEditor("restartApp")`]] }]
})
UIEs.addRule(DriveEditor.specialize({ command: "resetApp" }), {
  syntax: "(restablece|restablecer) la (aplicación|aplicacion)",
  tests: [{ compileAs: "statement", tests: [[`restablece la aplicación`, `core.driveEditor("resetApp")`]] }]
})
UIEs.addRule(DriveEditor.specialize({ command: "runTests" }), {
  syntax: "(ejecuta|ejecutar) las pruebas del proyecto",
  tests: [{ compileAs: "statement", tests: [[`ejecuta las pruebas del proyecto`, `core.driveEditor("runTests")`]] }]
})
UIEs.addRule(DriveEditor.specialize({ command: "clearConsole" }), {
  syntax: "(limpia|limpiar) la consola del editor",
  tests: [{ compileAs: "statement", tests: [[`limpia la consola del editor`, `core.driveEditor("clearConsole")`]] }]
})
UIEs.addRule(DriveEditor.specialize({ command: "startDebugging" }), {
  syntax: "(empieza|empezar) a depurar",
  tests: [{ compileAs: "statement", tests: [[`empieza a depurar`, `core.driveEditor("startDebugging")`]] }]
})
UIEs.addRule(DriveEditor.specialize({ command: "stopDebugging" }), {
  syntax: "(deja|dejar) de depurar",
  tests: [{ compileAs: "statement", tests: [[`deja de depurar`, `core.driveEditor("stopDebugging")`]] }]
})
UIEs.addRule(DriveEditor.specialize({ command: "addBreakpoint", args: ["line", "file"] }), {
  syntax: "(añade|añadir|anade|anadir) un punto de parada en la (línea|linea) {line:expression} de {file:text}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [
          `añade un punto de parada en la línea 12 de "Carta.spell"`,
          `core.driveEditor("addBreakpoint", 12, "Carta.spell")`
        ]
      ]
    }
  ]
})
UIEs.addRule(DriveEditor.specialize({ command: "step", args: ["way"] }), {
  syntax: "{way:editor_step} en el depurador",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`pasa por encima en el depurador`, `core.driveEditor("step", "over")`],
        [`entrar en el depurador`, `core.driveEditor("step", "into")`],
        [`sal en el depurador`, `core.driveEditor("step", "out")`]
      ]
    }
  ]
})
UIEs.addRule(DriveEditor.specialize({ command: "continueDebugging" }), {
  syntax: "(continúa|continua|continuar) en el depurador",
  tests: [{ compileAs: "statement", tests: [[`continúa en el depurador`, `core.driveEditor("continueDebugging")`]] }]
})

// help and tours
UIEs.addRule(DriveEditor.specialize({ command: "explainLines", args: ["from", "to", "file"] }), {
  syntax: "(explica|explicar) las (líneas|lineas) {from:expression} a {to:expression} de {file:text}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [
          `explica las líneas 3 a 8 de "Carta.spell"`,
          ["core.driveEditor(", '  "explainLines",', "  3,", "  8,", '  "Carta.spell"', ")"],
          'core.driveEditor("explainLines", 3, 8, "Carta.spell")'
        ]
      ]
    }
  ]
})
UIEs.addRule(DriveEditor.specialize({ command: "explainThing", args: ["thing"] }), {
  syntax: "(explica|explicar) {thing:expression}"
})
UIEs.addRule(DriveEditor.specialize({ command: "goHome" }), {
  syntax: "(ve|ir) al inicio del editor",
  tests: [{ compileAs: "statement", tests: [[`ve al inicio del editor`, `core.driveEditor("goHome")`]] }]
})
UIEs.addRule(DriveEditor.specialize({ command: "showProjectSettings" }), {
  syntax: "(muestra|mostrar) los ajustes del proyecto del editor",
  tests: [
    {
      compileAs: "statement",
      tests: [[`muestra los ajustes del proyecto del editor`, `core.driveEditor("showProjectSettings")`]]
    }
  ]
})
UIEs.addRule(DriveEditor.specialize({ command: "showProjectVersions" }), {
  syntax: "(muestra|mostrar) las versiones del proyecto del editor",
  tests: [
    {
      compileAs: "statement",
      tests: [[`muestra las versiones del proyecto del editor`, `core.driveEditor("showProjectVersions")`]]
    }
  ]
})
UIEs.addRule(DriveEditor.specialize({ command: "chatWithAgent", args: ["text"] }), {
  syntax: "(habla|hablar|chatea|chatear) con el agente sobre {text:agent_chat_text}",
  tests: [
    {
      compileAs: "statement",
      tests: [[`habla con el agente sobre cómo se puntúa`, `core.driveEditor("chatWithAgent", "cómo se puntúa")`]]
    }
  ]
})
UIEs.addRule(DriveEditor.specialize({ command: "startEditorTour", args: ["name"] }), {
  syntax: "(empieza|empezar|inicia|iniciar) el recorrido {name:text} del editor",
  tests: [
    {
      compileAs: "statement",
      tests: [[`empieza el recorrido "diseño" del editor`, 'core.startTour("diseño")']]
    }
  ]
})

UIEs.addRule(MediaCall.specialize({ methodName: "pause" }), {
  syntax: "pausar {media:media_named}",
  tests: [
    { compileAs: "statement", tests: [[`pausar el vídeo "intro"`, `core.pause(core.mediaNamed("intro", "video"))`]] }
  ]
})
UIEs.addRule(MediaCall.specialize({ methodName: "resume" }), {
  syntax: "reanudar {media:media_named}",
  tests: [
    { compileAs: "statement", tests: [[`reanudar el vídeo "intro"`, `core.resume(core.mediaNamed("intro", "video"))`]] }
  ]
})

UIEs.addRule(MediaIs, {
  syntax:
    "{media:media_named} {operator:is_or_is_not} ((playing:sonando|reproduciéndose)|(done:terminado|terminada|acabado|acabada))",
  tests: [
    {
      compileAs: "expression",
      tests: [
        [`el vídeo "intro" está sonando`, `core.isPlaying(core.mediaNamed("intro", "video"))`],
        [`el sonido "deslizar" no está terminado`, `!core.isDone(core.mediaNamed("deslizar", "sound"))`]
      ]
    }
  ]
})

UIEs.addRule(MediaLength, {
  syntax: "la (duración|longitud) (del|de) {media:media_named}",
  tests: [
    {
      compileAs: "expression",
      tests: [[`la duración del vídeo "intro"`, `core.mediaLength(core.mediaNamed("intro", "video"))`]]
    }
  ]
})

UIEs.addRule(LoadSound, {
  syntax: "(cargar|precargar) {sound:expression}",
  tests: [{ compileAs: "statement", tests: [[`precargar "cry.ogg"`, `core.loadSound("cry.ogg")`]] }]
})

UIEs.addRule(EndPrintGroup, {
  syntax: "terminar (el)? grupo (de impresión|de impresion)?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`terminar el grupo`, `core.console.groupEnd()`],
        [`terminar grupo de impresión`, `core.console.groupEnd()`]
      ]
    }
  ]
})

UIEs.addRule(Notify, {
  syntax:
    "notificar {kind:notify_kind}? {message:expression} (titulado {title:expression})?" +
    " (en {color:toast_color} (inverted:invertido|invertida)?)? {position:toast_position}?" +
    " ((durante ({time:measure_literal}|{time:expression} {unit:unit_words}))|(untilClicked:hasta un clic|hasta que se haga clic))?" +
    " {progress:toast_progress}? (sideBySide:uno al lado del otro|en fila)? (keepRunning:sin pausa|sin pausar)?" +
    " (con {okButton:text})? (wait:y esperar)?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`notificar "Yo!"`, `core.notify("Yo!")`],
        [`notificar "Yo!" con "entendido"`, `core.notify("Yo!", { button: "entendido" })`],
        [`notificar éxito "¡Guardado!"`, `core.notify("¡Guardado!", { class: "success" })`],
        [`notificar "¡Mira!" titulado "¿Mejor?"`, `core.notify("¡Mira!", { title: "¿Mejor?" })`],
        [`notificar "De colores" en rojo invertido`, `core.notify("De colores", { class: "inverted red" })`],
        [`notificar error "Ups" en negro`, `core.notify("Ups", { class: "error black" })`],
        [`notificar "¡Aquí!" arriba a la izquierda`, `core.notify("¡Aquí!", { position: "top left" })`],
        [`notificar "¡Aquí!" en el centro`, `core.notify("¡Aquí!", { position: "centered" })`],
        [`notificar "Adiós" durante 5 segundos`, `core.notify("Adiós", { time: 5, units: "seconds" })`],
        [`notificar "Adiós" durante 5 segundos y esperar`, `await core.notify("Adiós", { time: 5, units: "seconds" })`],
        [`notificar "Me quedo" hasta un clic`, `core.notify("Me quedo", { time: 0 })`],
        [`notificar "Mira" con una barra de progreso`, `core.notify("Mira", { showProgress: "bottom" })`],
        {
          input: `notificar "Mira" titulado "MIRA" con una barra de progreso que se llena arriba`,
          js: [`core.notify("Mira", {`, `  title: "MIRA",`, `  showProgress: "top",`, `  progressUp: true`, `})`]
        },
        [
          `notificar "Siguiente" arriba a la izquierda uno al lado del otro`,
          `core.notify("Siguiente", { position: "top left", horizontal: true })`
        ],
        [
          `notificar "Ocupado" con una barra de progreso arriba sin pausa`,
          `core.notify("Ocupado", { showProgress: "top", pauseOnHover: false })`
        ],
        {
          input: `notificar "¿Vale?" durante 5 segundos con "Sí"`,
          js: [`core.notify("¿Vale?", {`, `  time: 5,`, `  units: "seconds",`, `  button: "Sí"`, `})`]
        }
      ]
    }
  ]
})

UIEs.addRule(Alert, {
  syntax:
    "avisar {message:expression} ((titulado|titulada) {title:expression})? (en texto {size:text_size})?" +
    " (con {okButton:text})?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`avisar "Yo!"`, `await core.alert("Yo!")`],
        [`avisar "Yo!" con "vale"`, `await core.alert("Yo!", "vale")`],
        [`avisar "¡Ganaste!" titulado "Solitario"`, `await core.alert("¡Ganaste!", { title: "Solitario" })`],
        [`avisar "¡Ganaste!" en texto grande`, `await core.alert("¡Ganaste!", { size: "big" })`],
        [`avisar "Pequeñito" en texto pequeño`, `await core.alert("Pequeñito", { size: "small" })`],
        {
          input: `avisar "¡Ganaste!" titulado "Solitario" en texto enorme con "Otra partida"`,
          js: [
            `await core.alert("¡Ganaste!", {`,
            `  title: "Solitario",`,
            `  size: "huge",`,
            `  okText: "Otra partida"`,
            `})`
          ]
        }
      ]
    }
  ]
})

UIEs.addRule(Warn, {
  syntax:
    "advertir {message:expression} ((titulado|titulada) {title:expression})? (en texto {size:text_size})?" +
    " (con {okButton:text})?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`advertir "Yo!"`, 'await core.warn("Yo!")'],
        [`advertir "Yo!" con "vale"`, 'await core.warn("Yo!", "vale")'],
        [`advertir "¡Cuidado!" titulado "Borrando"`, 'await core.warn("¡Cuidado!", { title: "Borrando" })'],
        [
          `advertir "¡Cuidado!" en texto grande con "Vale"`,
          'await core.warn("¡Cuidado!", { size: "big", okText: "Vale" })'
        ]
      ]
    }
  ]
})

UIEs.addRule(Confirm, {
  syntax:
    "confirmar {message:expression} ((titulado|titulada) {title:expression})? (en texto {size:text_size})?" +
    " (con {okButton:text} ((y|e|o|u) {cancelButton:text})?)?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`confirmar "Yo!"`, `await core.confirm("Yo!")`],
        [`confirmar "Yo!" con "Sí"`, `await core.confirm("Yo!", "Sí")`],
        [`confirmar "Yo!" con "Sí" y "No"`, `await core.confirm("Yo!", "Sí", "No")`],
        [`confirmar "Yo!" con "Sí" o "No"`, `await core.confirm("Yo!", "Sí", "No")`],
        [
          `confirmar "¿Repartir otra vez?" titulado "Solitario"`,
          `await core.confirm("¿Repartir otra vez?", { title: "Solitario" })`
        ],
        {
          input: `confirmar "¿Repartir otra vez?" titulado "Solitario" en texto grande con "Repartir" o "Ahora no"`,
          js: [
            `await core.confirm("¿Repartir otra vez?", {`,
            `  title: "Solitario",`,
            `  size: "big",`,
            `  okText: "Repartir",`,
            `  cancelText: "Ahora no"`,
            `})`
          ]
        }
      ]
    }
  ]
})

UIEs.addRule(Prompt, {
  syntax: "preguntar {message:expression} (con {defaultValue:expression})?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        [`preguntar "¿Nombre para el bebé?"`, `const it = await core.prompt("¿Nombre para el bebé?")`],
        [
          `preguntar "Nombre del archivo:" con "Sin título"`,
          `const it = await core.prompt("Nombre del archivo:", "Sin título")`
        ]
      ]
    }
  ]
})

// Las cláusulas de `elegir` tras aquello de lo que elige:  la pregunta, y cuántas filas se ven antes de desplazarse
const CLAUSULAS_ELEGIR = "(con el mensaje {message:expression})? (,? mostrando {shown:number} a la vez)?"

/** Las pruebas de `elegir`:  una carta es una cosa con un palo;  `mazo` es una lista de cartas, y `niveles` una lista. */
function prepararElegir(): Pick<P.RuleTestBlock, "compileAs" | "beforeEach"> {
  return {
    compileAs: "statement",
    beforeEach(scope: P.Scope) {
      scope.compile(
        ["una carta es una cosa", "una carta tiene un palo como uno de tréboles, diamantes, corazones, picas"].join(
          "\n"
        ),
        "block"
      )
      const { variables } = scope as P.RootScope
      variables.add({ name: "mazo", datatype: "list of cartas" })
      variables.add("niveles")
    }
  }
}

UIEs.addRule(Choose, {
  syntax: `elegir (article:un|una) ({type:known_type}|{arg:singular_identifier}) de {list:expression} ${CLAUSULAS_ELEGIR}`,
  tests: [
    {
      ...prepararElegir(),
      tests: [
        ["elegir una carta de mazo", 'const it = await core.choose(mazo, { thing: "una carta" })'],
        [
          'elegir una carta de mazo con el mensaje "¿Qué carta?"',
          'const it = await core.choose(mazo, { thing: "una carta", prompt: "¿Qué carta?" })'
        ],
        [
          "elegir una carta de mazo, mostrando 10 a la vez",
          'const it = await core.choose(mazo, { thing: "una carta", shown: 10 })'
        ],
        ["elegir un nivel de niveles", 'const it = await core.choose(niveles, { thing: "un nivel" })']
      ]
    }
  ]
})

UIEs.addRule(Choose, {
  syntax: `elegir (one:una|uno) de {list:expression} ${CLAUSULAS_ELEGIR}`,
  tests: [
    {
      ...prepararElegir(),
      tests: [
        [
          'elegir una de ["fácil", "normal", "difícil"]',
          'const it = await core.choose(["fácil", "normal", "difícil"], { thing: "una" })'
        ],
        [
          'elegir uno de niveles con el mensaje "¿Qué tan difícil?"',
          'const it = await core.choose(niveles, { thing: "uno", prompt: "¿Qué tan difícil?" })'
        ]
      ]
    }
  ]
})

UIEs.addRule(Choose, {
  syntax: `elegir (article:un|una) {type:known_type} ${CLAUSULAS_ELEGIR}`,
  tests: [
    {
      ...prepararElegir(),
      tests: [["elegir un palo de carta", 'const it = await core.choose(Carta.Palos, { thing: "un palo de carta" })']]
    }
  ]
})

UIEs.addRule(Choose, {
  syntax: `elegir (article:un|una) (color:color) ${CLAUSULAS_ELEGIR}`,
  tests: [
    {
      compileAs: "statement",
      tests: [["elegir un color", 'const it = await core.chooseColor({ thing: "un color" })']]
    }
  ]
})

UIEs.addRule(ChooseSeveral, {
  syntax:
    "elegir ((many:muchas|muchos)|hasta {most:number}|entre {least:number} y {most:number})?" +
    ` ({type:plural_type}|{arg:plural_identifier}) de {list:expression} ${CLAUSULAS_ELEGIR}`,
  tests: [
    {
      ...prepararElegir(),
      tests: [
        ["elegir cartas de mazo", 'const it = await core.choose(mazo, { things: "cartas" })'],
        ["elegir muchas cartas de mazo", 'const it = await core.choose(mazo, { things: "cartas" })'],
        ["elegir hasta 2 cartas de mazo", 'const it = await core.choose(mazo, { things: "cartas", most: 2 })'],
        {
          input: "elegir entre 2 y 4 cartas de mazo",
          js: [`const it = await core.choose(mazo, {`, `  things: "cartas",`, `  least: 2,`, `  most: 4`, `})`]
        }
      ]
    }
  ]
})

UIEs.addRule(CSSStyles, {
  tests: [
    {
      title: "reconoce css",
      tests: [
        [`""`, `core.installStyles(undefined, \`""\`)`],
        [`".Card {\\n\\theight:30px;\\n}\\n"`, `core.installStyles(undefined, \`".Card {\\n\\theight:30px;\\n}\\n"\`)`]
      ]
    }
  ]
})

UIEs.addRule(UIDefaults, {
  tests: [
    {
      title: "Los valores por defecto de una app:  una etiqueta de muestra por componente",
      compileAs: "statement",
      // sin un paquete de componentes cargado, tal cual;  con Spell UI, en sus nombres:  `UIDefaults.test.ts`
      tests: [
        [
          ["<ui-defaults>", '\t<es-boton apariencia="píldora"/>', "</ui-defaults>"],
          'core.useDefaults("", {\n  "es-boton": { apariencia: "píldora" }\n})'
        ]
      ]
    }
  ]
})
