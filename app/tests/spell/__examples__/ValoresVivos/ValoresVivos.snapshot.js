import { core, App, h } from "@spell/core"

core.heading("Valores vivos")
///////////////////
// ## Valores vivos
///////////////////
// Lo que sabe el navegador, al día por sí solo:  ni temporizador ni oyente del programa.
// Cada línea de abajo se redibuja solo cuando cambia lo que muestra:  cambia el tamaño de la ventana, mueve el ratón,
// pon tu ordenador en modo oscuro, o apaga su wifi.

export class ValorVivos extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  draw() {
    return h("es-contenedor", { ancho: "32em" },
      h("es-segmento", { relleno: "lg" },
        h("es-encabezado", { tamano: "grande" }, "Valores vivos"),
        h("es-pila", { espaciado: "sm" },
          h("es-texto", { class: "window" },
            "La ventana mide ",
            () => core.screen.width,
            " por ",
            () => core.screen.height,
            " píxeles."
          ),
          h("es-texto", { class: "screen" },
            () => core.drawIf(() => core.screen.isSize("small"), () => ["Es del tamaño de un teléfono."], () => ["Es más grande que un teléfono."])
          ),
          h("es-texto", { class: "mode" },
            () => core.drawIf(() => core.screen.darkMode, () => ["Tu ordenador está en modo oscuro."], () => ["Tu ordenador está en modo claro."])
          ),
          h("es-texto", { class: "mouse" },
            "El ratón está en ",
            () => core.input.mouseX,
            ", ",
            () => core.input.mouseY,
            "."
          ),
          h("es-texto", { class: "clock" }, "Son las ", () => core.dateAs(core.now(), "long time")),
          h("es-texto", { class: "online" },
            () => core.drawIf(() => core.device.offline, () => ["Este dispositivo no tiene conexión."], () => ["Este dispositivo tiene conexión."])
          )
        )
      )
    )
  }
}
export const valoresVivos = new ValorVivos()
// -----------
if (!core.isCarryingOver) valoresVivos.start()
