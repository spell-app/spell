/**
 * The `events` rules in Spanish (epic `spanish`):
 * each rule's syntax and its tests, registered on Spanish's own `events` parser.
 * - The rule CLASSES are their own files, beside this one, shared with every language.
 * - Registered in the same order as `events.en.ts`:  a tie between two rules goes to the first.
 * - Its tests compile to the same javascript as English's:  the same program, said in Spanish.
 */
import { P } from "spell/parser/parser"
import { SpellParser } from "spell/parser/spell/SpellParser"
import { Negatable, Synonyms, Wording } from "spell/parser/spell/rules/expressions"
import { Priority } from "spell/parser/spell/rules/rules.types"

import { DeclareEvent } from "./DeclareEvent"
import { EventWords } from "./EventWords"
import { ChangedProperty } from "./ChangedProperty"
import { On } from "./On"
import { WhenSomeoneElseChanges, WhenThingChanges } from "./WhenChanges"
import { MEDIA_EVENTS, WhenMedia } from "./WhenMedia"
import { Trigger } from "./Trigger"
import { Send } from "./Send"
import { EventPart } from "./EventPart"
import { PassEvent } from "./PassEvent"
import { CancelEvent } from "./CancelEvent"
import { InputState } from "./InputState"
import { LiveValue } from "./LiveValue"
import { LiveEvent } from "./LiveEvent"
import { WhenIdle } from "./WhenIdle"
import { WhenEditor } from "./WhenEditor"
import { BrowserAction } from "./BrowserAction"
import { RecordFromMicrophone } from "./RecordFromMicrophone"
import { WhileHandler } from "./WhileHandler"
import { FileUploadHandler, UPLOAD_MOMENTS, WhenUploading } from "./Uploading"

/** Spanish's `events` rules. */
export const eventsEs = new SpellParser({ module: "events" })

/** `on`, preferred for a property's change:  `on its score change` names the property, not event `its-score-change`. */
const ON_CHANGE = On.specialize({ priority: Priority.preferred })

// a word that may link two words of an event's name:  `clic en carta`, `fin del juego` (epic `spanish` I11)
eventsEs.addRule(Synonyms.specialize({ ruleName: "event_name_link" }), { syntax: "(en|de|del|sobre)" })

eventsEs.addRule(EventWords)

eventsEs.addRule(Trigger, {
  syntax: "(disparar|lanzar) (el? evento)? {eventName:keyword} (con {props:object_literal_properties})?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        //
        { input: `disparar card-click`, js: 'trigger("card-click")' },
        {
          input: `lanzar el evento card-click con card = 1`,
          js: 'trigger("card-click", { card: 1 })'
        }
      ]
    }
  ]
})

// `lanzar evento card click con card = 1`:  an event's name of several words -- see `event_words`
eventsEs.addRule(Trigger, {
  syntax: "(disparar|lanzar) (el? evento)? {eventName:event_words} (con {props:object_literal_properties})?",
  tests: [
    {
      compileAs: "statement",
      tests: [
        ["lanzar evento card click con card = 1", 'trigger("card-click", { card: 1 })'],
        // a linking word inside the name, which ends at `con` (epic `spanish` I11)
        ["disparar evento clic en carta con carta = 1", 'trigger("clic-en-carta", { carta: 1 })'],
        ["disparar evento fin del juego", 'trigger("fin-del-juego")']
      ]
    }
  ]
})

// `enviar volteada con lado = arriba`:  a una cosa, subiendo por su cadena hasta que un manejador la tome (epic `elemental-spell` P9)
eventsEs.addRule(Send, {
  syntax: "enviar (el? evento)? {eventName:keyword} (a {target:expression})? (con {props:object_literal_properties})?",
  tests: [{ compileAs: "statement", tests: [["enviar inicio", 'send(undefined, "inicio")']] }]
})
eventsEs.addRule(Send, {
  syntax:
    "enviar (el? evento)? {eventName:event_words} (a {target:expression})? (con {props:object_literal_properties})?",
  tests: [
    {
      compileAs: "statement",
      tests: [["enviar carta elegida con carta = 1", 'send(undefined, "carta-elegida", { carta: 1 })']]
    }
  ]
})

// las palabras de un manejador:  `pasar evento`, `cancelar evento`, `el remitente`, `el destino`, `el destino original`
eventsEs.addRule(PassEvent, { syntax: "pasar (el? evento|{eventName:keyword}|{eventName:event_words})" })
eventsEs.addRule(CancelEvent, { syntax: "cancelar (el? evento|{eventName:keyword}|{eventName:event_words})" })
// `cancel uploading`, en `al subir:` (épica `language` P67)
eventsEs.addRule(CancelEvent, { syntax: "cancelar la subida" })
eventsEs.addRule(EventPart.specialize({ reads: "originalTarget" }), { syntax: "el destino original" })
eventsEs.addRule(EventPart.specialize({ reads: "sender" }), { syntax: "el? remitente" })
eventsEs.addRule(EventPart.specialize({ reads: "target" }), { syntax: "el? destino" })

// el ratón y las teclas, legibles en cualquier parte:  `la tecla mayúsculas está presionada` es `core.input.shiftKey`
for (const [words, reads] of [
  ["meta", "metaKey"],
  ["(mayúsculas|mayusculas)", "shiftKey"],
  ["(opción|opcion)", "optionKey"],
  ["alt", "optionKey"],
  ["control", "controlKey"]
] as const) {
  eventsEs.addRule(InputState.specialize({ reads }), { syntax: `la tecla ${words} {operator:is_or_is_not} presionada` })
}
eventsEs.addRule(InputState.specialize({ reads: "mouseStillDown" }), {
  syntax: "el (ratón|raton) {operator:is_or_is_not} presionado (todavía|todavia)"
})
eventsEs.addRule(InputState.specialize({ reads: "button" }), {
  syntax: "el (ratón|raton|botón|boton|botón izquierdo|boton izquierdo) {operator:is_or_is_not} presionado",
  tests: [{ compileAs: "expression", tests: [["el ratón está presionado", "core.input.button"]] }]
})
eventsEs.addRule(InputState.specialize({ reads: "rightButton" }), {
  syntax: "el (botón|boton) derecho {operator:is_or_is_not} presionado"
})
eventsEs.addRule(InputState.specialize({ reads: "centerButton" }), {
  syntax: "el (botón|boton) central {operator:is_or_is_not} presionado"
})
for (const [words, key] of [
  ["espacio", " "],
  ["intro", "enter"],
  ["escape", "escape"],
  ["tabulador", "tab"],
  ["retroceso", "backspace"],
  ["suprimir", "delete"],
  ["flecha arriba", "arrowup"],
  ["flecha abajo", "arrowdown"],
  ["flecha izquierda", "arrowleft"],
  ["flecha derecha", "arrowright"]
] as const) {
  eventsEs.addRule(InputState.specialize({ reads: "isKeyDown", key }), {
    syntax: `(el|la)? (tecla)? ${words} {operator:is_or_is_not} (presionado|presionada)`
  })
}
eventsEs.addRule(InputState.specialize({ reads: "thingUnderMouse", datatype: "thing" }), {
  syntax: "la cosa bajo el (ratón|raton)"
})
eventsEs.addRule(InputState.specialize({ reads: "focusedThing", datatype: "thing" }), {
  syntax: "la cosa enfocada",
  tests: [{ compileAs: "expression", tests: [["la cosa enfocada", "core.input.focusedThing"]] }]
})
eventsEs.addRule(InputState.specialize({ reads: "selectedText", datatype: "text" }), {
  syntax: "el texto seleccionado",
  tests: [{ compileAs: "expression", tests: [["el texto seleccionado", "core.input.selectedText"]] }]
})

////////////////
// ## Los valores vivos del navegador (épica `solid-2-final` P35, Q41)
////////////////

// dónde está el ratón, en los píxeles del programa:  `la x del ratón`, `la ubicación del ratón`
for (const [words, reads] of [
  ["x", "mouseX"],
  ["y", "mouseY"]
] as const) {
  eventsEs.addRule(LiveValue.specialize({ of: "input", reads, datatype: "number", word: `${words} del ratón` }), {
    syntax: `la ${words} del (ratón|raton)`,
    tests: [{ compileAs: "expression", tests: [[`la ${words} del ratón`, `core.input.${reads}`]] }]
  })
}
eventsEs.addRule(
  LiveValue.specialize({ of: "input", reads: "mouseLocation", datatype: "", word: "ubicación del ratón" }),
  {
    syntax: "la (ubicación|ubicacion) del (ratón|raton)",
    tests: [{ compileAs: "expression", tests: [["la ubicación del ratón", "core.input.mouseLocation"]] }]
  }
)

// la ventana:  su tamaño, sin las barras del propio navegador
for (const [words, reads] of [
  ["ancho", "width"],
  ["(alto|altura)", "height"]
] as const) {
  eventsEs.addRule(LiveValue.specialize({ of: "screen", reads, datatype: "number" }), {
    syntax: `(el|la) ${words} de la ventana`,
    tests: [
      {
        compileAs: "expression",
        tests: [[`el ${reads === "width" ? "ancho" : "alto"} de la ventana`, `core.screen.${reads}`]]
      }
    ]
  })
}
for (const [words, size] of [
  ["mediana", "medium"],
  ["grande", "large"]
] as const) {
  eventsEs.addRule(LiveValue.specialize({ of: "screen", reads: "isSize", arg: size }), {
    syntax: `la pantalla {operator:is_or_is_not} ${words}`,
    tests: [{ compileAs: "expression", tests: [[`la pantalla es ${words}`, `core.screen.isSize("${size}")`]] }]
  })
}
eventsEs.addRule(LiveValue.specialize({ of: "screen", reads: "isSize", arg: "small" }), {
  syntax: "la pantalla {operator:is_or_is_not} (pequeña|pequena)",
  tests: [
    {
      compileAs: "expression",
      tests: [
        ["la pantalla es pequeña", 'core.screen.isSize("small")'],
        ["la pantalla no es pequeña", '!core.screen.isSize("small")']
      ]
    }
  ]
})
for (const [words, reads, word] of [
  ["el modo oscuro", "darkMode", "modo oscuro"],
  ["el modo claro", "lightMode", "modo claro"],
  ["reducir movimiento", "reduceMotion", "reducir movimiento"]
] as const) {
  eventsEs.addRule(LiveValue.specialize({ of: "screen", reads, word }), {
    syntax: `${words} {operator:is_or_is_not} activado`,
    tests: [
      {
        compileAs: "expression",
        tests: [
          [`${words} está activado`, `core.screen.${reads}`],
          [`${words} no está activado`, `!core.screen.${reads}`]
        ]
      }
    ]
  })
}
eventsEs.addRule(LiveValue.specialize({ of: "screen", reads: "tabHidden" }), {
  syntax: "la (pestaña|pestana) del navegador {operator:is_or_is_not} oculta",
  tests: [{ compileAs: "expression", tests: [["la pestaña del navegador está oculta", "core.screen.tabHidden"]] }]
})
eventsEs.addRule(LiveValue.specialize({ of: "screen", reads: "scrolledDown" }), {
  syntax: "la ventana {operator:is_or_is_not} desplazada hacia abajo",
  tests: [{ compileAs: "expression", tests: [["la ventana está desplazada hacia abajo", "core.screen.scrolledDown"]] }]
})
// cuánto está desplazada, en píxeles (Q42):  `el desplazamiento de la ventana`, 0 arriba;  la ventana del programa gana
for (const [words, reads, sample] of [
  ["", "scrollY", "el desplazamiento de la ventana"],
  [" x", "scrollX", "el desplazamiento x de la ventana"]
] as const) {
  eventsEs.addRule(LiveValue.specialize({ of: "screen", reads, datatype: "number", yieldsTo: "ventana" }), {
    syntax: `el desplazamiento${words} de la ventana`,
    tests: [{ compileAs: "expression", tests: [[sample, `core.screen.${reads}`]] }]
  })
}
// el programa con su propio `desplazamiento` lee su posición en su lista, como las listas dicen
eventsEs.addRule(
  LiveValue.specialize({
    of: "screen",
    reads: "scrollY",
    datatype: "number",
    word: "posición de desplazamiento",
    yieldsTo: "desplazamiento"
  }),
  {
    syntax: "la (posición|posicion) de desplazamiento",
    tests: [{ compileAs: "expression", tests: [["la posición de desplazamiento", "core.screen.scrollY"]] }]
  }
)
eventsEs.addRule(LiveValue.specialize({ of: "screen", reads: "fullScreen" }), {
  syntax: "la (aplicación|aplicacion) {operator:is_or_is_not} en pantalla completa",
  tests: [{ compileAs: "expression", tests: [["la aplicación está en pantalla completa", "core.screen.fullScreen"]] }]
})
// el dibujo de una cosa, tan grande como está en la página ahora
for (const [words, reads, word] of [
  ["ancho", "visibleWidthOf", "ancho visible"],
  ["(alto|altura)", "visibleHeightOf", "alto visible"]
] as const) {
  eventsEs.addRule(LiveValue.specialize({ of: "screen", reads, about: "it", datatype: "number", word }), {
    syntax: `su ${words} visible`,
    tests: [{ compileAs: "expression", tests: [[`su ${word}`, `core.screen.${reads}(this)`]] }]
  })
  eventsEs.addRule(LiveValue.specialize({ of: "screen", reads, about: "thing", datatype: "number" }), {
    syntax: `(el|la) ${words} visible de {thing:operand}`,
    tests: [
      {
        compileAs: "expression",
        beforeEach(scope: P.Scope) {
          scope.variables?.add("carta")
        },
        tests: [[`el ${reads === "visibleWidthOf" ? "ancho" : "alto"} visible de carta`, `core.screen.${reads}(carta)`]]
      }
    ]
  })
}

// el dispositivo
eventsEs.addRule(LiveValue.specialize({ of: "device", reads: "online" }), {
  syntax: "el dispositivo {operator:is_or_is_not} (con conexión|con conexion|en línea|en linea)",
  tests: [{ compileAs: "expression", tests: [["el dispositivo está con conexión", "core.device.online"]] }]
})
eventsEs.addRule(LiveValue.specialize({ of: "device", reads: "offline" }), {
  syntax: "el dispositivo {operator:is_or_is_not} (sin conexión|sin conexion)",
  tests: [{ compileAs: "expression", tests: [["el dispositivo está sin conexión", "core.device.offline"]] }]
})
for (const [words, kind, sample] of [
  ["(teléfono|telefono|móvil|movil)", "phone", "un teléfono"],
  ["tableta", "tablet", "una tableta"],
  ["(ordenador|computadora)", "computer", "un ordenador"]
] as const) {
  eventsEs.addRule(LiveValue.specialize({ of: "device", reads: "isKind", arg: kind }), {
    syntax: `el dispositivo {operator:is_or_is_not_a} ${words}`,
    tests: [{ compileAs: "expression", tests: [[`el dispositivo es ${sample}`, `core.device.isKind("${kind}")`]] }]
  })
}
eventsEs.addRule(LiveValue.specialize({ of: "device", reads: "location", datatype: "", word: "ubicación actual" }), {
  syntax: "la (ubicación|ubicacion) actual",
  tests: [{ compileAs: "expression", tests: [["la ubicación actual", "core.device.location"]] }]
})
eventsEs.addRule(
  LiveValue.specialize({ of: "device", reads: "batteryLevel", datatype: "number", word: "nivel de batería" }),
  {
    syntax: "el nivel de (la)? (batería|bateria)",
    tests: [{ compileAs: "expression", tests: [["el nivel de batería", "core.device.batteryLevel"]] }]
  }
)
eventsEs.addRule(LiveValue.specialize({ of: "device", reads: "networkSlow" }), {
  syntax: "la red {operator:is_or_is_not} lenta",
  tests: [{ compileAs: "expression", tests: [["la red es lenta", "core.device.networkSlow"]] }]
})
// las partes de la ubicación actual (Q42):  la `ubicación actual` del programa gana
for (const [words, part, sample] of [
  ["latitud", "latitude", "la latitud"],
  ["longitud", "longitude", "la longitud"],
  ["(precisión|precision)", "accuracy", "la precisión"]
] as const) {
  eventsEs.addRule(
    LiveValue.specialize({ of: "device", reads: part, datatype: "number", yieldsTo: "ubicación actual" }),
    {
      syntax: `la ${words} de la (ubicación|ubicacion) actual`,
      tests: [{ compileAs: "expression", tests: [[`${sample} de la ubicación actual`, `core.device.${part}`]] }]
    }
  )
}
// `se está`, `no se está`:  `la batería se está cargando`
eventsEs.addRule(Negatable.specialize({ ruleName: "se_esta_o_no" }), {
  syntax: "(se está|se esta|(negated:no se está|no se esta))"
})
eventsEs.addRule(LiveValue.specialize({ of: "device", reads: "batteryCharging", yieldsTo: "batería" }), {
  syntax: "la (batería|bateria) {operator:se_esta_o_no} cargando",
  tests: [
    {
      compileAs: "expression",
      tests: [
        ["la batería se está cargando", "core.device.batteryCharging"],
        ["la batería no se está cargando", "!core.device.batteryCharging"]
      ]
    }
  ]
})

// el micrófono (Q42):  lo fuerte que suena ahora, de 0 a 100
eventsEs.addRule(
  LiveValue.specialize({ of: "microphone", reads: "level", datatype: "number", word: "nivel del micrófono" }),
  {
    syntax: "el nivel del (micrófono|microfono)",
    tests: [{ compileAs: "expression", tests: [["el nivel del micrófono", "core.microphone.level"]] }]
  }
)

// lo que pasa:  la pestaña se oculta, el dibujo de una cosa aparece en pantalla, la persona se ausenta
eventsEs.addRule(LiveEvent.specialize({ event: "browser-tab-hidden" }), {
  syntax: "cuando la (pestaña|pestana) del navegador se oculta (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["cuando la pestaña del navegador se oculta", "\timprimir 1"],
          js: ['on("browser-tab-hidden", () => core.console.log(1))']
        }
      ]
    }
  ]
})
eventsEs.addRule(LiveEvent.specialize({ event: "browser-tab-shown" }), {
  syntax: "cuando la (pestaña|pestana) del navegador se muestra (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["cuando la pestaña del navegador se muestra", "\timprimir 1"],
          js: ['on("browser-tab-shown", () => core.console.log(1))']
        }
      ]
    }
  ]
})
eventsEs.addRule(LiveEvent.specialize({ event: "comes-on-screen" }), {
  syntax: "cuando aparece en pantalla (:|,)? {statement_body}?"
})
eventsEs.addRule(LiveEvent.specialize({ event: "goes-off-screen" }), {
  syntax: "cuando sale de (la)? pantalla (:|,)? {statement_body}?"
})
eventsEs.addRule(WhenIdle, {
  syntax:
    "cuando la (aplicación|aplicacion) (está|esta) inactiva durante {interval:measure_literal} (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["cuando la aplicación está inactiva durante 5 minutos", "\timprimir 1"],
          js: ["core.whenIdle(300, () => core.console.log(1))"]
        }
      ]
    }
  ]
})

// the Spell editor's events (epic `language` P71):  `al` or `después de`, and the command's infinitive
eventsEs.addRule(WhenEditor.specialize({ event: "entering", about: "mode" }), {
  syntax: "(al|después de|despues de) entrar en (el|la) {mode:editor_mode} (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["al entrar en el modo de edición", "\timprimir 1"],
          js: 'core.whenEditor("entering", () => core.console.log(1), "edit")'
        }
      ]
    }
  ]
})
eventsEs.addRule(WhenEditor.specialize({ event: "exiting", about: "mode" }), {
  syntax: "(al|después de|despues de) salir (del|de la) {mode:editor_mode} (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["después de salir de la pestaña de diseño", "\timprimir 1"],
          js: 'core.whenEditor("exiting", () => core.console.log(1), "design")'
        }
      ]
    }
  ]
})
eventsEs.addRule(WhenEditor.specialize({ event: "inspectingStarts" }), {
  syntax: "(cuando|después de que|despues de que) empieza la (inspección|inspeccion) (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["cuando empieza la inspección", "\timprimir 1"],
          js: 'core.whenEditor("inspectingStarts", () => core.console.log(1))'
        }
      ]
    }
  ]
})
eventsEs.addRule(WhenEditor.specialize({ event: "inspectingStops" }), {
  syntax: "(cuando|después de que|despues de que) termina la (inspección|inspeccion) (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["cuando termina la inspección", "\timprimir 1"],
          js: 'core.whenEditor("inspectingStops", () => core.console.log(1))'
        }
      ]
    }
  ]
})
eventsEs.addRule(WhenEditor.specialize({ event: "inspecting", about: "thing" }), {
  syntax: "(al|después de|despues de) inspeccionar {thing:expression} (:|,)? {statement_body}?"
})
eventsEs.addRule(WhenEditor.specialize({ event: "showing", about: "panel" }), {
  syntax: "(al|después de|despues de) mostrar {panel:editor_panel} (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["al mostrar el inspector del editor", "\timprimir 1"],
          js: 'core.whenEditor("showing", () => core.console.log(1), "inspector")'
        }
      ]
    }
  ]
})
eventsEs.addRule(WhenEditor.specialize({ event: "hiding", about: "panel" }), {
  syntax: "(al|después de|despues de) ocultar {panel:editor_panel} (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["después de ocultar los atajos de teclado del editor", "\timprimir 1"],
          js: 'core.whenEditor("hiding", () => core.console.log(1), "keyboardShortcuts")'
        }
      ]
    }
  ]
})
eventsEs.addRule(WhenEditor.specialize({ event: "opening", about: "file" }), {
  syntax: "(al|después de|despues de) abrir {file:text} (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ['al abrir "Carta.spell"', "\timprimir 1"],
          js: 'core.whenEditor("opening", () => core.console.log(1), "Carta.spell")'
        }
      ]
    }
  ]
})
eventsEs.addRule(WhenEditor.specialize({ event: "compiling" }), {
  syntax: "(al|después de|despues de) compilar la (aplicación|aplicacion) (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["después de compilar la aplicación", "\timprimir 1"],
          js: 'core.whenEditor("compiling", () => core.console.log(1))'
        }
      ]
    }
  ]
})
eventsEs.addRule(WhenEditor.specialize({ event: "restarting" }), {
  syntax: "(al|después de|despues de) reiniciar la (aplicación|aplicacion) (:|,)? {statement_body}?"
})
eventsEs.addRule(WhenEditor.specialize({ event: "pausing" }), {
  syntax: "(al|después de|despues de) pausar en un punto de parada (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["al pausar en un punto de parada", "\timprimir 1"],
          js: 'core.whenEditor("pausing", () => core.console.log(1))'
        }
      ]
    }
  ]
})

// lo que el navegador hace por el programa
eventsEs.addRule(BrowserAction.specialize({ of: "screen", method: "goFullScreen" }), {
  syntax: "(pasa|pasar) a pantalla completa",
  tests: [{ compileAs: "statement", tests: [["pasar a pantalla completa", "core.screen.goFullScreen()"]] }]
})
eventsEs.addRule(BrowserAction.specialize({ of: "screen", method: "exitFullScreen" }), {
  syntax: "(sal|salir) de (la)? pantalla completa",
  tests: [{ compileAs: "statement", tests: [["salir de pantalla completa", "core.screen.exitFullScreen()"]] }]
})
eventsEs.addRule(BrowserAction.specialize({ method: "copyToClipboard" }), {
  syntax: "(copia|copiar) {value:expression} al portapapeles",
  tests: [{ compileAs: "statement", tests: [['copiar "hola" al portapapeles', 'core.copyToClipboard("hola")']] }]
})
eventsEs.addRule(BrowserAction.specialize({ method: "saveAsFile" }), {
  syntax: "(guarda|guardar) {value:expression} como (un)? archivo llamado {title:expression}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        ['guardar "a,b" como un archivo llamado "parts.csv"', 'core.saveAsFile("a,b", "parts.csv")'],
        ['guarda "a,b" como archivo llamado "parts.csv"', 'core.saveAsFile("a,b", "parts.csv")']
      ]
    }
  ]
})
eventsEs.addRule(BrowserAction.specialize({ method: "share" }), {
  syntax: "(comparte|compartir) {value:expression} (titulado|titulada) {title:expression}",
  tests: [
    {
      compileAs: "statement",
      tests: [['compartir "https://spell.app" titulado "Spell"', 'core.share("https://spell.app", "Spell")']]
    }
  ]
})
eventsEs.addRule(BrowserAction.specialize({ method: "share" }), {
  syntax: "(comparte|compartir) {value:expression}",
  tests: [{ compileAs: "statement", tests: [['compartir "https://spell.app"', 'core.share("https://spell.app")']] }]
})
eventsEs.addRule(BrowserAction.specialize({ method: "sendSystemNotification" }), {
  syntax: "(envía|envia|enviar) una (notificación|notificacion) del sistema {value:expression}",
  tests: [
    {
      compileAs: "statement",
      tests: [['enviar una notificación del sistema "Listo"', 'core.sendSystemNotification("Listo")']]
    }
  ]
})

// la cámara y el micrófono (Q42):  cuál usar, la imagen de la cámara en una ventana, grabar
for (const [words, facing] of [
  ["frontal", "front"],
  ["trasera", "back"]
] as const) {
  eventsEs.addRule(
    BrowserAction.specialize({ of: "camera", method: "use", arg: facing, priority: Priority.overridable }),
    {
      syntax: `(usa|usar) la (cámara|camara) ${words}`,
      tests: [{ compileAs: "statement", tests: [[`usar la cámara ${words}`, `core.camera.use("${facing}")`]] }]
    }
  )
}
eventsEs.addRule(BrowserAction.specialize({ of: "camera", method: "useNamed", priority: Priority.overridable }), {
  syntax: "(usa|usar) la (cámara|camara) {value:expression}",
  tests: [{ compileAs: "statement", tests: [['usar la cámara "FaceTime HD"', 'core.camera.useNamed("FaceTime HD")']] }]
})
eventsEs.addRule(BrowserAction.specialize({ of: "camera", method: "show" }), {
  syntax: "(muestra|mostrar) la (cámara|camara)",
  tests: [{ compileAs: "statement", tests: [["mostrar la cámara", "core.camera.show()"]] }]
})
eventsEs.addRule(
  BrowserAction.specialize({
    of: "microphone",
    method: "useNamed",
    priority: Priority.specific,
    yieldsTo: "micrófono"
  }),
  {
    syntax: "(fija|fijar) el (micrófono|microfono) a {value:expression}",
    tests: [
      {
        compileAs: "statement",
        tests: [['fijar el micrófono a "AirPods"', 'core.microphone.useNamed("AirPods")']]
      }
    ]
  }
)
eventsEs.addRule(RecordFromMicrophone, {
  syntax: "(graba|grabar) del (micrófono|microfono) durante {interval:measure_literal}",
  tests: [
    {
      compileAs: "statement",
      tests: [["grabar del micrófono durante 5 segundos", "const it = await core.recordFromMicrophone(5)"]]
    }
  ]
})
eventsEs.addRule(BrowserAction.specialize({ of: "microphone", method: "stopRecording" }), {
  syntax: "(deja|dejar) de grabar",
  tests: [{ compileAs: "statement", tests: [["dejar de grabar", "core.microphone.stopRecording()"]] }]
})

eventsEs.addRule(On, {
  syntax: "al evento? {eventName:keyword} {props:with_props_arg}? (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.types?.add("card")
      },
      tests: [
        //
        { title: "No statements", input: `al card-click`, js: 'on("card-click")' },
        {
          title: "Inline statement",
          input: `al evento card-click: imprimir 1`,
          js: 'on("card-click", () => core.console.log(1))'
        },
        {
          title: "Nested block",
          input: [`al evento card-click con una card:`, `\timprimir el name de la card`],
          js: ['on("card-click", (event) => {', "  const { card } = event", "  core.console.log(card.name)", "})"],
          ts: 'on<{ card: Card }>("card-click", ({ card }) => core.console.log(card.name))'
        },
        {
          title: "Show error if nested block and inline statement",
          input: [`al evento card-click con una card: imprimir 1`, `\timprimir el name de la card`],
          js: [
            'on("card-click", (event) => {',
            "  const { card } = event",
            "  core.console.log(card.name)",
            "})",
            "/* PARSE ERROR: Tiene a la vez una instrucción en la misma línea y un bloque con sangría debajo */"
          ],
          ts: [
            'on<{ card: Card }>("card-click", ({ card }) => core.console.log(card.name))',
            "/* PARSE ERROR: Tiene a la vez una instrucción en la misma línea y un bloque con sangría debajo */"
          ]
        }
      ]
    }
  ]
})

// `al card click con una card`:  an event's name of several words, the same event as `card-click` -- see `event_words`
eventsEs.addRule(On, {
  syntax: "al evento? {eventName:event_words} {props:with_props_arg}? (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.types?.add("carta")
      },
      tests: [
        ["al card click", 'on("card-click")'],
        // a linking word inside the name, which ends at `con` (epic `spanish` I11)
        [
          ["al clic en carta con una carta", "\timprimir 1"],
          ['on("clic-en-carta", (event) => {', "  const { carta } = event", "  core.console.log(1)", "})"],
          'on<{ carta: Carta }>("clic-en-carta", ({ carta }) => core.console.log(1))'
        ],
        // never the last word:  `al clic en` is event `clic`, then a word it can't read
        ["al clic en", ['on("clic")', '/* PARSE ERROR: No entiendo "en" */']]
      ]
    }
  ]
})

// un `cuando` pasivo, sobre la cosa misma (épica `debut` P27, Q47):  `cuando se pulsa` es `al clic`
eventsEs.addRule(
  Wording.specialize({
    ruleName: "passive_event",
    meanings: ["click", "double_click", "right_click", "long_press", "drag", "drag_cancelled"]
  }),
  {
    syntax:
      "((click:se pulsa)|(double_click:se pulsa dos veces)|(right_click:se pulsa con el botón derecho)|(long_press:se mantiene pulsado|se mantiene pulsada)|(drag:se arrastra)|(drag_cancelled:se cancela el arrastre|se cancela su arrastre))"
  }
)
eventsEs.addRule(On, {
  syntax: "cuando {passive:passive_event} (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["una carta es una vista donde:", "\t- cuando se pulsa dos veces imprimir 1"],
          js: [
            "export class Carta extends View {",
            '  static elementTag = core.defineElement(this, "test_events")',
            "",
            "  onDoubleClick(event) {",
            "    return core.console.log(1)",
            "  }",
            "}"
          ],
          ts: [
            "export class Carta extends View {",
            '  static elementTag = core.defineElement(this, "test_events")',
            "",
            "  onDoubleClick(event: DoubleClickEvent) {",
            "    return core.console.log(1)",
            "  }",
            "}",
            "",
            "/**",
            " * `<test-events-carta>`:  a carta, drawn in its own element, e.g. by `draw the carta`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its carta's properties;  its methods call its carta's.",
            " * - What every view's element does, e.g. drawing its carta, is `SpellElement`'s.",
            " */",
            "export class CartaElement extends SpellElement<Carta> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-events-carta", "carta", [])',
            "",
            "  onDoubleClick(event: DoubleClickEvent) {",
            "    return this.currentThing?.onDoubleClick(event)",
            "  }",
            "}",
            "core.useElement(Carta, CartaElement)"
          ]
        },
        {
          title: "un dedo quieto sobre una vista, `on long press` en inglés (épica `language` T154)",
          input: ["una carta es una vista donde:", "\t- cuando se mantiene pulsada imprimir 1"],
          js: [
            "export class Carta extends View {",
            '  static elementTag = core.defineElement(this, "test_events")',
            "",
            "  onLongPress(event) {",
            "    return core.console.log(1)",
            "  }",
            "}"
          ],
          ts: [
            "export class Carta extends View {",
            '  static elementTag = core.defineElement(this, "test_events")',
            "",
            "  onLongPress(event: LongPressEvent) {",
            "    return core.console.log(1)",
            "  }",
            "}",
            "",
            "/**",
            " * `<test-events-carta>`:  a carta, drawn in its own element, e.g. by `draw the carta`.",
            " * - The page defines its tag with this class:  `core.useElement()`, below.",
            " * - Its attributes are its carta's properties;  its methods call its carta's.",
            " * - What every view's element does, e.g. drawing its carta, is `SpellElement`'s.",
            " */",
            "export class CartaElement extends SpellElement<Carta> {",
            '  @E.proto static vocabulary = SpellElement.vocabularyFor("test-events-carta", "carta", [])',
            "",
            "  onLongPress(event: LongPressEvent) {",
            "    return this.currentThing?.onLongPress(event)",
            "  }",
            "}",
            "core.useElement(Carta, CartaElement)"
          ]
        }
      ]
    }
  ]
})

// el cambio de una propiedad (épica `debut` P30, Q47):  `- cuando (su) puntuación cambia:` es
// `- al cambiar (su) puntuación:`, el evento `puntuación-change`
eventsEs.addRule(ChangedProperty)
eventsEs.addRule(ON_CHANGE, {
  syntax: "cuando (su|sus|el|la)? {changed:changed_property} (cambia|ha cambiado) (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: [
            "un juego es una cosa donde:",
            '\t- su "puntuación" es un número',
            "\t- cuando su puntuación cambia imprimir su puntuación"
          ],
          js: [
            "export class Juego extends Thing {",
            '  // su "puntuación" es un número',
            '  static { this.declareProp("puntuación", { type: "number" }) }',
            '  get puntuación() { return this.getProp("puntuación") }',
            '  set puntuación(value) { this.setProp("puntuación", value) }',
            "",
            "  onPuntuaciónChange(event) {",
            "    return core.console.log(this.puntuación)",
            "  }",
            "}"
          ],
          ts: [
            "export class Juego extends Thing {",
            '  // su "puntuación" es un número',
            '  @prop({ type: "number" })',
            "  accessor puntuación!: number",
            "",
            "  onPuntuaciónChange(event: PuntuaciónChangeEvent) {",
            "    return core.console.log(this.puntuación)",
            "  }",
            "}"
          ]
        }
      ]
    }
  ]
})
eventsEs.addRule(ON_CHANGE, {
  syntax: "al cambiar (su|sus|el|la)? {changed:changed_property} (:|,)? {statement_body}?"
})

// una cosa guardada cambia (épica `data` P13):  por encima de un evento de las mismas palabras, que nadie enviaría
eventsEs.addRule(WhenThingChanges, {
  syntax: "cuando cambia (un|una) {type:known_type} (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      beforeEach(scope: P.Scope) {
        scope.types?.add("receta")
      },
      tests: [
        {
          input: ["cuando cambia una receta:", "\timprimir el título de la receta"],
          js: [
            'on("a-receta-change", (event) => {',
            "  const { receta } = event",
            "  core.console.log(receta.título)",
            "})"
          ],
          ts: 'on<{ receta: Receta }>("a-receta-change", ({ receta }) => core.console.log(receta.título))'
        }
      ]
    }
  ]
})
eventsEs.addRule(WhenSomeoneElseChanges, { syntax: "cuando otra persona (lo|la) cambia (:|,)? {statement_body}?" })

// un sonido o un vídeo que termina, empieza o se pausa (epic `language` P65)
eventsEs.addRule(Wording.specialize({ ruleName: "media_event", meanings: MEDIA_EVENTS }), {
  syntax: "((ends:termina|acaba)|(starts:empieza a sonar|empieza|comienza)|(pauses:se pausa|se detiene))"
})
eventsEs.addRule(WhenMedia, {
  syntax: "cuando {media:media_named} {happened:media_event} (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: [`cuando el vídeo "intro" termina`, "\timprimir 1"],
          js: ['on("intro-video-ends", () => core.console.log(1))']
        }
      ]
    }
  ]
})

// `cuando volteada:`, lo mismo que `al volteada:` (Q42)
// el `<ui-uploader>` de una vista (épica `language` P67, r32):  antes de subir, mientras, y después de cada archivo
eventsEs.addRule(WhenUploading, {
  syntax: "al subir (:|,)? {statement_body}?",
  tests: [{ compileAs: "block", tests: [["al subir", 'on("uploading")']] }]
})
eventsEs.addRule(Wording.specialize({ ruleName: "upload_moment", meanings: UPLOAD_MOMENTS }), {
  syntax: "((uploaded:se sube)|(fails_to_upload:no se puede subir|no se sube))"
})
eventsEs.addRule(FileUploadHandler, {
  syntax: "cuando (un|el)? archivo {moment:upload_moment} (:|,)? {statement_body}?"
})
eventsEs.addRule(WhileHandler.specialize({ handler: "while_uploading" }), {
  syntax: "mientras se sube (:|,)? {statement_body}?"
})
eventsEs.addRule(On, { syntax: "cuando {eventName:keyword} {props:with_props_arg}? (:|,)? {statement_body}?" })
eventsEs.addRule(On, { syntax: "cuando {eventName:event_words} {props:with_props_arg}? (:|,)? {statement_body}?" })

// `- mientras el ratón está presionado:` (Q51, Q52 A)
eventsEs.addRule(WhileHandler.specialize({ handler: "while_mouse_down" }), {
  syntax: "mientras el (ratón|raton) (está|esta) presionado (sobre (ella|él|el))? (:|,)? {statement_body}?"
})
eventsEs.addRule(WhileHandler.specialize({ handler: "while_mouse_over" }), {
  syntax: "mientras el (ratón|raton) (está|esta) sobre (ella|él|el) (:|,)? {statement_body}?"
})

// an event a template's things send, and what comes with it (epic `elemental-spell` P5):
// `- envía "volteada" con un lado como una dirección`, or `una carta envía "volteada"` -- see `DeclareEvent`
eventsEs.addRule(DeclareEvent, {
  syntax: "{type:subject_it} (envía|envia) {event:text} {props:with_props_arg}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["una carta es una cosa donde:", '\t- envía "volteada" con lado como texto'],
          js: [
            "export class Carta extends Thing {}",
            '// envía "volteada" con lado como texto',
            'core.describeEvent(Carta, "volteada", { params: { lado: "text" } })'
          ]
        }
      ]
    }
  ]
})
eventsEs.addRule(DeclareEvent, { syntax: "{type:subject_implied} (envía|envia) {event:text} {props:with_props_arg}?" })
eventsEs.addRule(DeclareEvent, {
  syntax: "(un|una) {type} (envía|envia) {event:text} {props:with_props_arg}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["una carta es una cosa", 'una carta envía "volteada"'],
          js: [
            "export class Carta extends Thing {}",
            '// una carta envía "volteada"',
            'core.describeEvent(Carta, "volteada", {})'
          ]
        }
      ]
    }
  ]
})
