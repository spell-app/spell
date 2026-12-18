/**
 * What the parser says to the person WRITING a program, in Spanish (epic `spanish` P17):
 * its warnings, its parse errors, why a rule refused a line, and the long forms editors show as "Reads as".
 * - Each key is one of English's, `PARSER_MESSAGES` (`languages/en/parserMessages.ts`):  see it for where each shows.
 *   A key left out reads English;  `spell translate check es` reports it.
 * - Its examples are Spanish spell, in the glossary's words (`GLOSSARY.md`):
 *   `poner X a una nueva lista de texto`, `una carta es una cosa`.
 * - Where English writes `a {type}`, Spanish writes `{aType}`:  the code picks `un` or `una` by the type's gender.
 */
import type { SP } from "spell/parser/spell"

/** Spanish's parser messages, by English's keys. */
export const spanishParserMessages: Partial<SP.ParserMessages> = {
  ////////////////
  // ## Warnings
  ////////////////

  "did-you-mean": '¿Querías decir "{phrase}"?',
  "read-whole-everything": "todo lo que este programa guarda",
  "read-whole-field-named-by-a-value":
    "Encanto no sabe qué campo nombra esto, así que {what} se lee entero:  nombra el campo con palabras si puedes",
  "read-whole-element-reads-it": "Encanto no ve qué lee de ello este elemento, así que {what} se lee entero",
  "read-whole-library-reads-it": "Encanto no ve qué lee esta biblioteca, así que {what} se lee entero",
  "drawing-writes":
    'Un dibujo muestra cosas, no las cambia:  pasa "poner {theProperty} ..." a una acción, o a "cuando {property} cambia"',
  "files-not-in-python":
    "Tu proyecto también está preparado para convertirse en un programa de Python, que funciona fuera de una página web.  Esa versión no puede recibir archivos de tu computadora, así que esta línea no hace nada allí.  No necesitas cambiar nada.",
  "own-file-type":
    'Tu programa ya usa el nombre "{word}" para algo que crea.  Así que esta línea trata de esos, arrastrados dentro de tu programa, no de archivos arrastrados desde tu computadora.  Para recibir archivos de tu computadora, dale otro nombre a lo que creaste, como "mi {word}".',
  "say-is-able": 'Di "{line}":  "{old}" deja de funcionar en una versión próxima',
  "say-when": 'Di "cuando:":  aquí "si:" deja de funcionar en una versión próxima',
  "choose-from-what":
    'Esta línea no dice de qué {things} elegir.  Escríbelo después de "de", así:  elegir {thing} de tus {things}',
  "line-end-comment":
    'Esta nota usa el estilo viejo:  empieza con "//" y va después del código.  Ahora las notas van en la línea de abajo, y empiezan con "--".',
  "untyped-parameter": 'Di qué es "{name}", p. ej. "({name} como {type})"',
  "untyped-property": 'Di qué es "{name}", p. ej. "{line} como {type}"',
  "untyped-list-property": 'Di qué contiene "{name}", p. ej. "{line} como una nueva lista de {items}"',
  "action-without-a-name": '"{text}" no nombra una acción:  di qué hace, como en "para barajarlo"',
  "place-named-native":
    '"native" no puede nombrar un lugar:  "llamar al código nativo ..." llama al código del proyecto.  Elige otro nombre',
  "native-outside-to":
    '"{text}" llama a una función del código del proyecto:  va en los pasos de una acción, bajo "para ..."',
  "native-no-code-files":
    '"{name}" no está en ningún archivo de código:  añade uno al archivo del proyecto, p. ej. "/clipboard.ts"',
  "native-not-found":
    '"{name}" no es una función de los archivos de código del proyecto ({files}):  revisa el nombre, o expórtala allí',
  "native-not-in-file": '"{file}" no tiene la función "{name}":  revisa el nombre, o expórtala allí',
  "native-file-not-listed":
    '"{file}" no es uno de los archivos de código del proyecto:  añádelo primero al archivo del proyecto',
  "cancel-outside-an-action": '"{text}" cancela una acción:  va en sus pasos, bajo "para ..." o "después de ..."',
  "hook-names-no-action":
    '"{text}" se ejecuta con una acción, pero ninguna acción antes se lee así:  como en "antes de completar un trabajo", para "para completar un trabajo"',
  "error-name-unknown": '"{name}" no es un tipo de error:  di uno de {names}',
  "failure-word-outside":
    '"{text}" va en los pasos para un fallo, bajo "si falla al completar un trabajo" o "cuando falla cualquier llamada al servidor"',
  "call-outside-wrapper":
    '"{text}" va en una acción que envuelve la del servidor:  "para completar un trabajo", sus pasos alrededor de "llamar al servidor"',
  "the-server-outside-api":
    '"el servidor" es el lugar solo en su propio archivo de API:  aquí, llámalo por su nombre, "llamar a {place}"',
  "wrapper-never-calls":
    '"{text}" envuelve la acción del servidor, pero nunca llama al servidor:  di "llamar al servidor" donde va la llamada',
  "after-names-no-action":
    '"{text}" se ejecuta después de una acción, pero ninguna acción antes se lee así:  como en "después de poner una carta en una pila", para "para poner una carta en una pila"',
  "loaded-by-no-property":
    '{AType} no tiene "{name}" por el que cargar su {property}:  declárala en una línea propia, como en \'su "{name}" es texto\'',
  "loaded-by-not-saved":
    '{AType} no se guarda en ningún lugar, así que su {property} no puede cargarse por un identificador:  di dónde vive, como en "vive en ..."',
  "made-from-each-other":
    '{circle}:  cada uno hace el siguiente al hacerse, así que ninguno puede hacerse nunca.  Guarda uno sin "nuevo", y hazlo en una acción',
  "not-made-yet":
    '{name} aún no existe cuando corre esta línea:  se crea más adelante.  Dilo dentro de una acción, como en "para empezar:"',
  "statement-in-markup":
    '"{line}" se muestra como texto:  no puede ir dentro de un elemento en una línea propia.  Escríbelo entre llaves, como en "{para libro en sus libros: dibujar libro}"',
  "not-a-dimension":
    '{AType} no es una dimensión:  una unidad va debajo de una línea como "la longitud es una dimensión:"',
  "unknown-unit": '{Dimension} no tiene la unidad "{unit}"',
  "units-differ": "No se puede dar {aDimension} en {unit}:  {unit} es {aOther}",
  "never-empty":
    '{AType} no es una lista, así que no tiene nada que vaciar:  di cuál, como en "si sus libros está vacío"',
  "untyped-list-property-is": 'Di qué contiene "{name}", p. ej. "{line} una lista de {items}"',
  "untyped-list-variable": 'Di qué contiene "{name}", p. ej. "poner {name} a una nueva lista de {items}"',
  "dashed-list-nothing-under":
    'Una lista termina en ":" solo cuando la siguen sus elementos, con sangría debajo, uno por línea:  - {example}',
  "dashed-list-needs-dash": 'Cada elemento de la lista empieza con "- ", uno por línea',
  "dashed-list-nested": "Un elemento por línea:  un elemento de una lista no lleva nada con sangría debajo",
  "dashed-list-rule-under-colon": 'Una regla sobre la lista va en su línea, antes de los ":", p. ej. ", que {rule}"',
  "dashed-list-pairs-in-values":
    "Un {type} no tiene propiedades que fijar:  escribe cada uno como un valor, - {example}",
  "dashed-list-not-an-item": "Cada línea bajo una lista de {types} es un {type}:  {value} es {aKind}",
  "untyped-dashed-list-property": 'Di qué contiene "{name}", p. ej. "{line} una lista de {items}:"',
  "dashed-list-under-steps":
    'Lo que va con sangría bajo esta línea son sus pasos, no una lista:  nombra la lista primero, p. ej. sus "..." es una lista de {items}:, y usa su nombre aquí',
  "sets-instead-of-asking":
    'Esto pone "{thing}", no pregunta:  para preguntar, termina la línea con "y";  para ponerlo, escribe "poner {thing} a {value}"',
  "untyped-set-property": 'Di qué es "{name}":  decláralo, p. ej. "{aType} tiene {aName} como {type}"',
  "undeclared-member": '{AType} nunca dice que tiene {aName}:  decláralo, p. ej. "{aType} tiene {aName} como {type}"',
  "reads-after-wait":
    "Tras su primera espera, este valor no puede seguir lo que lee de otras cosas:  léelas antes de la espera",
  "cant-go-without-waiting": "Solo una llamada puede ir sin esperar:  esto tiene un valor o un cuerpo que esperar",
  "cant-wait-for-toast-that-stays":
    "No se puede esperar a un aviso que se queda:  los clics esperarían hasta que se cierre",
  "not-a-duration": '"{said}" no es una duración:  di cuánto tiempo, como en "300 mseg" o "5 minutos"',
  "cant-wait-in-draw": "Un dibujo no puede esperar:  hazlo una propiedad que espere, y dibuja esa",
  "enabled-and-disabled-when": 'Una acción dice "activa cuando" o "inactiva cuando", no las dos:  deja una',
  "place-read-only":
    "El {place} es un lugar de tipo {kind}, que aquí es de solo lectura:  esto no puede cambiarlo.  Guarda lo que cambia en otro sitio, o léelo de un lugar que admita escritura",
  "adds-to-a-read": "Esto añade solo a lo que se leyó, y no guarda nada:  para guardarlo, añádelo a {theSavedThings}",
  "removes-from-a-read":
    "Esto quita solo de lo que se leyó, y nada sale del lugar:  para quitarlo de allí, quítalo de {theSavedThings}",
  /** Each word but `{things}` agrees with the type:  `las recetas guardadas`, `los mazos guardados`. */
  "the-saved-things": "los {things} guardados",
  "the-things": "los {things}",
  "not-saved": 'Ningún lugar guarda {things}:  para leer lo que tiene el programa, escribe "{theThings}"',
  "nothing-the-same":
    'Aquí nada se llama "{field}" para comparar con él:  ponlo antes, p. ej. "poner {field} a ...", o di el valor, p. ej. "cada {thing} con {field} "...""',
  "key-written":
    'Una clave escrita aquí la puede leer cualquiera con el programa:  nómbrala, p. ej. "se autentica con el secreto "CLAVE_RECETARIO"", y guárdala en un servidor',
  "key-not-a-name":
    '"{name}" parece una clave, no su nombre:  una clave nunca se escribe aquí.  Nómbrala en mayúsculas, p. ej. "se autentica con el secreto "CLAVE_RECETARIO""',
  "key-needs-server-side":
    'Un programa en el navegador no puede leer "{name}":  este lugar necesita un pequeño servidor, que guarde la clave y responda por ella',
  "key-goes-bad-header":
    '"{name}" no puede ser el nombre de una cabecera:  es una palabra de letras, dígitos y guiones, p. ej. "X-Api-Key"',
  "key-goes-bad-question":
    '"{name}" no puede ir en una dirección:  es una palabra de letras, dígitos, guiones y guiones bajos, p. ej. "api_key"',
  "key-goes-with-no-key":
    'Esto dice dónde va su clave, y ninguna línea la nombra:  agrega "se autentica con el secreto "CLAVE_RECETARIO""',
  "place-field-gone":
    'Esto lee "{field}" de {aType} desde {place}, de donde tu programa saca sus datos.\nCuando se revisó {place} el {date}, ya no tenía "{field}" para {aType}.\nEsta línea puede fallar al ejecutarla.  Busca en {place} su nombre nuevo, y úsalo en lugar de "{field}".',
  "place-field-renamed":
    'Esto lee "{field}" de {aType} desde {place}, de donde tu programa saca sus datos.\nCuando se revisó {place} el {date}, ya no tenía "{field}" para {aType}, pero tenía uno nuevo, "{newField}".\nProbablemente es lo mismo con otro nombre.\nEsta línea puede fallar al ejecutarla.  Prueba a cambiar "{field}" por "{newField}".',
  "place-cant-announce":
    'Un lugar de tipo "{kind}" no puede avisar de lo que cambió, así que los cambios de otras personas no se ven hasta que esta página vuelva a leer:  agrega "se revisa cada 30 segundos" debajo',
  "change-not-saved":
    '{what} no se guarda en un lugar, así que esto nunca se ejecutaría.  Di dónde se guarda, p. ej. "se guarda en el recetario familiar";  o "cuando su título cambia:", para una de sus propiedades',
  "someone-else-needs-a-type":
    'Di qué cambia:  esto va debajo de un tipo guardado, p. ej. "cuando otra persona la cambia:" debajo de una receta',
  "someone-else-alone":
    "Nadie más puede cambiar lo que se guarda aquí:  esto nunca se ejecutaría.  Hace falta un lugar que otras personas compartan",
  "someone-else-not-told":
    'Un lugar de tipo "{kind}" no puede avisar de lo que cambió, así que esto nunca se ejecutaría:  agrega "se revisa cada 30 segundos" debajo',
  "people-here-only-you":
    "Ningún lugar aquí sabe quién más está presente, así que esto siempre eres solo tú:  hace falta una sala",
  "operation-outside-place":
    'Esta acción llega a un lugar solo en el bloque de su tipo, después de la línea que dice de dónde se carga, así que aquí no hace nada:  muévela ahí, debajo de "se carga desde ..."',
  "operation-not-taken":
    'Un lugar de tipo "{kind}" no acepta una acción en una dirección propia, así que esto fallaría al ejecutarse:  hace falta un servidor web',
  "draw-items-of-a-thing":
    "Un {type} no es una lista, así que no tiene elementos que dibujar:  un dibujo propio lo dibuja él, en sus propias líneas",
  "type-from-itself":
    'Nada puede hacerse de sí mismo:  "{name}" ya es una clase de cosa, así que llama a esta de otra forma',
  "where-looks-through":
    "Esto no se puede enviar al lugar, que solo busca valores exactos:  lee cada {type} y las revisa aquí, hasta un límite",
  "where-stays-here":
    'El servidor no admite este filtro:  {clauses}.\nSe puede hacer que el servidor de Spell traiga las filas antes y las filtre aquí, pero será lento.\nOpciones:\n- Cambia a otro filtro.\n- Termina la línea con ", filtrado aquí" para traer todas las filas y filtrarlas en el servidor de Spell.\n- Di "los primeros 20 {types} donde ..." para traer solo las 20 primeras filas que coincidan.',
  "sort-stays-here":
    'El servidor no admite este orden:  {sort}.\nSe puede hacer que el servidor de Spell traiga las filas antes y las ordene aquí, pero será lento.\nOpciones:\n- Cambia a otro orden.\n- Termina la línea con ", ordenado aquí" para traer todas las filas y ordenarlas en el servidor de Spell.',
  "sort-key-waits":
    "Un orden no puede esperar a su clave:  ordenaría sin ningún orden.  Ordena por un campo propio, o calcula antes la clave",
  "rider-needs-a-line-above": "Esto va debajo de la línea a la que se refiere, como una lectura de un lugar",
  "otherwise-needs-return-if":
    'Esto va debajo de una línea "devolver ... si ...", como la última:  p. ej. "devolver 10 si es un rey", y luego "devolver 0 de lo contrario"',
  "rider-only-in-a-drawing":
    "Esto muestra algo mientras una lectura no tiene nada que mostrar, así que solo va en un dibujo, debajo de la lectura:  una acción simplemente espera",
  "in-one-go-not-atomic":
    "Un lugar aquí no puede aplicar los cambios todos juntos:  van de uno en uno, así que otros pueden ver algunos por un momento",
  "no-save-step":
    '"{text}" no es un borrador:  un cambio se guarda al hacerlo, sin paso de guardar.  Para una pantalla con botón de cancelar:  "un borrador de ..."',
  "pick-file-not-a-file":
    '"{text}" no es un archivo que se elige:  dilo donde se declara, "{text} es un archivo json que eliges"',
  "no-such-data-word":
    'Encanto no puede "{word}" eso:  di una vez dónde viven los datos, "x es un servidor web en ...", y "vive en x", y luego "cada receta donde ..." los lee',
  "belongs-to-saved-needs-list":
    'Un {owner} los guarda, así que necesita una lista donde guardarlos:  agrega su "{items}" es una lista de {items}',
  "place-cloud-is":
    '{place} se guarda en el espacio propio de cada persona en el servidor de Encanto, su carpeta "{folder}":  hasta que inicie sesión, en su navegador',
  "place-cloud-name-it":
    'Nombra el lugar primero, y luego di que se guarda ahí:  "recetario familiar se guarda en la nube", y luego "vive en recetario familiar"',
  "atmosphere-public":
    "Todo lo que se guarda en esta {kind} es público:  cualquiera puede leerlo, y queda ahí para siempre.  No guardes nada privado aquí",
  "atmosphere-your-own":
    'En esta {kind} cada persona cambia solo sus propios registros:  cambiar los de otra se rechaza, y "todos los presentes" son todos los que tienen registros aquí, no quienes miran ahora',
  "atmosphere-reads-here":
    'Esta {kind} solo entrega sus registros de página en página, así que "donde" y "ordenado por" los cargan en el navegador, hasta 50.000;  y guarda un número decimal como texto, "12.50", que otras aplicaciones leen como texto',
  "atmosphere-not-an-account": '"{address}" no es una cuenta:  empieza por "did:plc:" o "did:web:"',
  "type-line-with-no-place":
    'Esto dice dónde están las cosas de tipo {type}, pero ese tipo no vive en ningún lugar:  añade "se carga desde ..." a su bloque',
  "loaded-from-which-place":
    'Este archivo tiene más de un lugar, así que di cuál, p. ej. "se carga desde {first} en ...".  Sus lugares:  {places}',
  "type-in-two-places": "Un tipo vive en un solo lugar, y este ya vive en {place}",
  "loaded-from-no-place":
    'No hay ningún lugar declarado encima de esto en su archivo, así que di cuál, p. ej. "se carga desde el recetario en ..."',
  "loaded-under-no-type": 'No hay ningún tipo llamado "{type}" para las llaves de esta dirección',
  "loaded-under-no-link":
    "Un {owner} no tiene una lista de estos, así que nada llena su identificador:  añade esta línea a su bloque:\n{line}",
  "many-loaded-from-alone":
    'Di "muchos se cargan desde" solo junto a donde se carga UNO, una dirección con su identificador entre llaves.  Para una lista sola, escribe esta línea:\n{line}',
  "list-under-only-pace":
    'Debajo de esto solo va cada cuánto se vuelve a leer y cuánto espera una lectura:  "{line}" es de todo el lugar, así que escríbela en el bloque del lugar',
  "operation-in-another-type": "Esta es una acción de {thing}, no de {type}:  escríbela en el bloque de {thing}",
  "type-address-moved":
    "La dirección de {aType} va ahora en su propio bloque.\nDebajo de {header}, escribe esta línea y borra esta:\n{line}\n",
  "type-line-moved":
    "Esta línea sobre {aType} va ahora en su propio bloque.\nDebajo de {header}, escribe esta línea y borra esta:\n{line}\n",
  "type-list-moved":
    "Las {list} de {aType} van ahora en su propio bloque.\nDebajo de {header}, cambia {property} por esta línea y borra esta:\n{line}\n",
  "rows-under-list":
    'Esta línea dice qué parte de la respuesta del servidor tiene sus {list}.  Ahora va con el tipo {type}, no debajo de su línea "están en".\nDebajo de {header}, justo después de "se carga desde", añade esta línea y borra la línea donde estás:\n{line}\nO escribe spell lint --fix en una terminal, y Spell la mueve por ti.',
  "rows-under-list-elsewhere":
    'Esta línea dice qué parte de la respuesta del servidor tiene sus {list}.  Ahora va con el tipo {type}, no debajo de su línea "están en":  añádela al bloque de {type} y borra la línea donde estás.',
  "operation-named-create":
    'Una acción de {thing} no puede llamarse "create":  es lo que se ejecuta al crear cada {thing}.  Llámala de otro modo, p. ej. "para añadir una {thing} está en ..."',
  "page-size-a-whole-number": "Una página tiene un número entero de cosas, 1 o más",
  "atmosphere-not-a-space": '"{address}" no es un espacio:  se escribe "at://did:plc:.../space/familia"',
  "atmosphere-not-a-corner":
    '"{address}" no es un rincón de una cuenta:  se lee como un dominio al revés, p. ej. "com.example.cookbook"',
  "atmosphere-not-a-collection":
    '"{address}" no es una colección allí:  se lee como un dominio al revés, y luego un nombre de letras y dígitos, p. ej. "com.example.recipe"',
  "version-step-no-rename-there":
    "Una cuenta de atmosphere no puede cambiar el nombre de lo guardado:  los registros antiguos de cada persona conservan sus nombres para siempre.  Esta línea solo cambia cómo se leen aquí;  otros programas siguen viendo los nombres antiguos, y tus registros nuevos los nuevos.  Para empezar de verdad de cero, guárdalos bajo un nombre de colección nuevo",
  "personal-folder-a-name":
    '"personal" hace una carpeta para cada persona, por un nombre:  escribe solo un nombre, p. ej. carpeta de datos personal en "recetas", no "{address}"',
  "stories-not-tags":
    'Las historias de una página son etiquetas:  <historia "H1">palabras</historia>, una por cada una;  esto no lo es:  {text}',
  "site-address-not-a-path":
    'La dirección de una página empieza con "/", desde la raíz del sitio:  "/{address}", no "{address}"',
  "chart-column-unknown":
    'Las filas no tienen "{column}":  nombra uno de sus campos, como en "el total de importe para cada mes"',
  "sparkline-name-the-number":
    'Un minigráfico dibuja números, y estas son cosas:  di qué número, como en "dibujar un minigráfico de las ventas con el importe de cada una"',
  "sparkline-column-needs-list":
    'Un minigráfico dibuja una lista de números en cada fila, y "{column}" guarda un solo valor:  hazlo una lista de números',
  "chart-horizontal-bars-only":
    'Solo un gráfico de barras puede ir tumbado:  "dibujar un gráfico de barras horizontales de ..."',
  "chart-stacked-bars-only": 'Solo las barras y las áreas se apilan:  "dibujar un gráfico de barras apiladas de ..."',
  "chart-stacked-needs-colour":
    'Las barras apiladas necesitan algo que apilar:  añade "y un color para cada ...", p. ej. "y un color para cada región"',
  "chart-setting-not-here": '"{words}" no va aquí en un gráfico:  va {where}',
  "chart-goes-under-layer": 'debajo de una capa, como "una línea con la media de importe para cada mes"',
  "chart-goes-under-axis": 'debajo de un eje, como "su eje y"',
  "chart-goes-under-chart": "justo debajo del gráfico, en una línea propia",
  "chart-its-in-a-list":
    'Un ajuste "su ..." va en una línea propia:  sus palabras llegan hasta el final de la línea, así que una lista no puede llevarlo',
  "chart-negative-carried":
    '"{negated}" dice "no" solo para sí mismo, así que "{next}" sigue activo.  Para que quede claro, escribe primero "{next}" y luego "{negated}"',
  "site-link-not-outside":
    'Un enlace va fuera del sitio, a una dirección completa como "https://example.com";  "{address}" es del propio sitio:  lista su página, - tiene una página de ayuda en "{address}"',
  "site-param-not-on-page":
    'La {page} no tiene nada llamado {param} que ":{param}" pueda llenar:  di qué es en la página, p. ej. - tiene un {param}',
  "site-query-not-on-page":
    'La {page} no tiene nada llamado {param} que guardar en el "?..." de su dirección:  di qué es en la página, p. ej. - su "{param}" es texto',
  "site-query-reserved":
    'Una dirección no puede guardar "{param}" en su "?...":  el menú de temas de Spell lee "?{param}=" de cada dirección.  Llámalo de otra forma',
  "page-part-names-a-page": '"{name}" es el nombre de {page}, una página de este proyecto:  ponle otro nombre',
  "site-address-taken": 'La {page} ya está en "{address}":  cada página necesita su propia dirección',
  "site-card-place-not-whole":
    "La fila y la columna de una tarjeta se cuentan desde 1, en números enteros:  {row} y {column} no lo son",
  "site-part-not-listed": 'El sitio no tiene "{part}":  sus páginas, diálogos y paneles son {parts}',
  "site-setting-not-in-address":
    'La {page} no tiene ningún ajuste llamado "{setting}":  su dirección guarda {settings}',
  "site-setting-not-kept":
    'La {page} no guarda "{setting}" en su dirección, así que ir a ella no puede fijarlo:  añádelo a la dirección de la página en la línea del sitio, p. ej. {example}',
  "site-setting-main-twice": '"{setting}" se da dos veces, después de "para" y después de "con":  dalo una sola vez',
  "site-setting-twice": '"{setting}" se fija dos veces:  fíjalo una sola vez',
  "site-settings-no-address":
    '"{part}" no tiene dirección donde guardar ajustes:  solo los de una página van después de "con ... ="',
  "layout-not-on-a-page":
    "Solo una página tiene un diseño:  dilo en la línea de una página, p. ej. sistemas es una página, en el diseño sencillo",
  "fills-window-not-on-a-page":
    "Solo una página llena la ventana:  dilo en la línea de una página, p. ej. inicio es una página, llenando la ventana",
  "layout-not-declared": 'El programa no tiene "{layout}":  declaralo, p. ej. {layout} es un diseño',
  "site-top-bar-retired":
    'La barra superior de un sitio es ahora el menú de la aplicación de su diseño principal:  diseño principal es un diseño, luego - para "dibujar su menú de la aplicación", con las líneas de la vista de la barra en una <barra-aplicacion>;  esta línea no hace nada',
  "site-no-top-bar-retired":
    "Una página deja el diseño del sitio en su propia línea:  entrar es una página, sin diseño;  esto no hace nada",
  "projection-not-a-folder":
    'Una proyección muestra parte de la carpeta de datos de un espacio:  "{source}" no lo es.  Nombra un lugar escrito así:  recetario familiar es una carpeta de datos en "@familia/recetas"',
  "projection-needs-a-space":
    'Di en qué espacio se escribe, por su dirección, en una línea debajo:  - dentro de "@rs/picnic"',
  "projection-needs-fields":
    "Di qué campos muestra, en una línea debajo:  - mostrando de cada fila su persona y turno.  Solo se muestran los campos nombrados",
  "checked-at-most-every":
    "A una carpeta de datos de un proyecto se le pregunta como mucho cada {seconds} segundos, ya que cada pregunta mira su carpeta:  esto la revisa cada {seconds} segundos",
  "airtable-not-a-base":
    '"{address}" no es una base de Airtable:  su id empieza por "app", p. ej. "appXXXXXXXXXXXXXX", y está en la dirección de la base en Airtable',
  "airtable-last-save-wins":
    "Airtable no puede saber que otra persona llegó antes:  cuando dos personas cambian un campo, gana el último en guardar, sin aviso, también con lo que se edita en el propio Airtable.  Campos distintos se conservan los dos.  Para un árbitro que diga quién perdió, pon una sala delante",
  "airtable-worked-out-fields":
    "Airtable calcula por sí mismo sus fórmulas, búsquedas, resúmenes y recuentos, y solo se pueden leer:  a un programa que escribe uno se le deshace el cambio al ejecutarse, con un aviso que dice por qué",
  "airtable-calls-count":
    "Cada página de 100 filas es una petición, y todos los que usan esta base comparten 5 por segundo.  El plan gratuito de Airtable además se detiene en 1.000 peticiones al mes, que revisar cada 30 segundos gasta en unas 8 horas",
  "airtable-no-id-column":
    'Airtable crea sus propios ids, así que una fila nueva enviada otra vez tras perderse la respuesta sería una segunda fila:  agrega una columna de texto para los ids de Encanto, y "su id es su "id encanto"" debajo',
  "airtable-needs-key":
    'Airtable no responde a nadie sin una clave:  agrega "se autentica con el secreto "CLAVE_AIRTABLE"" debajo, y guarda la clave en un servidor',
  "never-both": 'Una cosa nunca puede ser las dos a la vez, así que esto no encuentra nada:  ¿querías decir "o"?',
  "where-field-unknown":
    '{AType} no tiene "{field}":  decláralo allí, o di "el {field} es esa persona" si es el del programa',
  "hides-property": 'Aquí "{name}" oculta la propiedad "{name}":  usa otro nombre, o di "su {name}" para la propiedad',
  // English's possessive only:  Spanish has no "'s"
  "possessive-either":
    'Se lee como {property} de {owner};  {whole} también tiene {property}:  para ese, escribe "{property} de {whole}"',
  "its-not-it-is": '"it\'s" quiere decir "it is":  para su {property}, escribe "its {property}"',
  "possessive-needs-s":
    'Un apóstrofo solo sigue a una palabra que acaba en "s", como en "the cards\' names":  escribe "{owner}\'s {property}"',
  "possessive-declaration-plural":
    'Escribe "{aType}\'s {property} is ...":  una declaración habla de uno solo, {aType}',
  "rule-before-property": 'Declara "{name}" antes de su regla, p. ej. "tiene {aName} como texto"',
  "always-the-same": '{name} siempre es {value}:  para darle un tipo, escribe "{name} es {type}"',
  "not-a-property-body-line":
    "Bajo una propiedad van solo sus reglas y sus frases:  esta línea funciona igual, pero escríbela después de la propiedad, no debajo",
  "named-twice": 'Hay más de una cosa de tipo {type} llamada "{name}":  esto encuentra la primera que se creó',
  "position-not-a-kind": '"{text}":  {aKind} no es uno de unos valores fijos;  di en qué lista, "... en ..."',
  "failure-not-handled":
    'Esto muestra algo leído de un lugar.\nSi esa lectura falla, aquí solo se ve un pequeño "⚠".\nPara decir qué mostrar en su lugar, pon un <fallo> en el elemento que lo rodea, p. ej. <fallo>No se pudo cargar.</fallo>',
  "field-hides-still-arriving":
    '{AType} tiene su propia propiedad "{word}", así que esta línea mira esa propiedad.\nNo mira si todavía se está cargando información nueva.\nPara mirar eso, ponle otro nombre a la propiedad, como "moviéndose".',
  "field-hides-live-word":
    '{AType} tiene su propio "{word}", así que esta línea lee ese.\nNo lee el "{word}" del propio navegador.\nPara leer el del navegador, ponle otro nombre al tuyo, como "mi {word}".',
  "live-word-own-program": "Este programa",
  "reply-needs-question":
    'Nada le hace una pregunta a esta respuesta.\nDi la pregunta después de "a", como "la respuesta del modelo a la pregunta".\nO dale a la cosa una propiedad "{field}", o pregunta desde una acción, como "preguntar al modelo la pregunta".',
  "example-text": "texto",
  "example-number": "un número",
  "example-yes-or-no": "sí o no",

  ////////////////
  // ## Parse errors
  ////////////////

  "dont-understand": 'No entiendo "{text}"',
  "outline-line-outside":
    'Una línea sin sujeto, o con "su", habla de un tipo solo en su esquema, con sangría bajo p. ej. "una carta es una cosa donde:"',
  "inline-and-nested-body": "Tiene a la vez una instrucción en la misma línea y un bloque con sangría debajo",
  "sorted-by-not-a-sort":
    '"{words}" no es un orden que guarde la página:  "según" va con uno, "ordenadas según el orden";  para un campo, di "ordenadas por su ..."',
  "matching-not-a-search":
    '"{words}" no es una búsqueda que guarde la página:  decláralo con su "búsqueda" es una búsqueda, y di ..., que coincidan con su búsqueda',
  "table-search-not-a-search":
    'El search="{words}" de una tabla nombra la búsqueda que muestran y cambian sus cajas, una propiedad de la página:  decláralo con su "búsqueda" es una búsqueda, y di search="su búsqueda"',
  "table-sort-not-a-sort":
    'El sort="{words}" de una tabla nombra el orden que muestra y cambia, una propiedad de la página:  decláralo con su "orden" es un orden:  ..., y di sort="el orden"',
  "collections-of-no-place":
    '"{words}" no es un lugar:  "cada colección en ..." nombra uno que el programa declara, p. ej. cada colección en recetario familiar',
  "for-each-property-outside-preference":
    '"para cada propiedad de la colección" va bajo una preferencia por colección, p. ej. "propiedades visibles" es una preferencia por colección, y para cada propiedad de la colección sangrado debajo',
  "property-describing-word-unknown":
    '"{word}" no es un sí o no que tenga una propiedad:  declaralo bajo una preferencia por colección, p. ej. su "{word}" es sí o no, por defecto sí',
  "property-describing-word-both":
    '"{word}" es a la vez un sí o no propio de una propiedad y uno que guarda la preferencia "{preference}", así que no se sabe cuál:  dale otro nombre al de la preferencia',
  "every-property-which-preference":
    '"cada propiedad en la colección" no sabe los valores de qué preferencia por colección guardar:  {preferences};  nombra el sí o no de una, p. ej. cada propiedad visible en la colección',
  "kept-per-collection-on-property":
    'Las propiedades simples de una colección no guardan "{word}":  lo guarda la preferencia "{preference}", así que léelas de "cada propiedad en la colección", p. ej. <para prop en cada propiedad en la colección>',
  "its-in-loop-item-lacks":
    '"su" aquí se refiere a {item}, que no tiene "{name}":  {thing} sí lo tiene, léelo con "{theName}"',
  "view-title-declared-later":
    '<{tag} "{word}">:  su vista tiene un título, pero se declara más abajo, así que aquí "{word}" se leyó como su id:  di {title}="{word}", o declara la vista antes',
  "view-title-names-a-thing":
    '<{tag} "{word}"> toma "{word}" como su título, porque tiene uno, no como el "{word}" que tiene esta página:  para dibujar ese, di id="{id}"',
  "not-an-element": "<{tag}> no es un elemento:  escribe la etiqueta propia de Spell UI, p. ej. <ui-form>",
  /** A bare tag in a page's drawing that no pack has (epic `elemental-spell` P7). */
  "page-unknown-component":
    "<{tag}> no es un componente de ningún paquete de aquí (buscado:  {packs}):  revisa su nombre, o añade su paquete a los paquetes del proyecto",
  /** `cargando="esqueleto: ..."` whose shape isn't skeleton text (`SkeletonText`):  its words are English's. */
  "skeleton-unreadable": "{why}",
  /** A control tag inside an element in a page's drawing (epic `elemental-spell` P7, C29). */
  "page-tag-in-markup":
    "<{tag} ...> aún no puede ir dentro de un elemento:  escríbelo en una línea propia del dibujo, fuera del elemento",
  /** An attribute in a tag that can't be read:  the tag still ends at its own `>` (epic `notebook` I5). */
  "unreadable-attribute": 'No se puede leer "{text}" en <{tag}>:  revisa su nombre y sus comillas',
  "unknown-action":
    '<{tag} "{action}"> no nombra ninguna acción de aquí:  escribe el nombre de una acción tal como se declara, p. ej. "para {action}"',
  "context-menu-item":
    '<{tag}> solo tiene sus elementos:  <acción "nombre"/> para una acción, <divisor/> para una línea entre grupos',
  "unknown-menu":
    '<{tag} "{menu}"> no nombra ningún menú de aquí:  dibuja uno con ese nombre, p. ej. <menú "{menu}">, y pon en él sus acciones',
  "unknown-media":
    'Nada aquí se llama "{name}":  ponle ese nombre primero, p. ej. sonido "{name}" está en "sonidos/{name}.mp3"',
  "media-event-name":
    "El nombre de un manejador debe ir escrito:  di el nombre del sonido o del vídeo entre comillas, sin [ ]",
  "unknown-menu-attribute":
    '{attribute}="{menu}" no nombra ningún menú de aquí:  dibuja uno con ese nombre, p. ej. <menú "{menu}">, o declara uno, su "{menu}" es un menú de ...',
  "context-menu-code":
    '<{tag}> en un menú toma palabras, no código:  escribe su atributo con palabras, p. ej. title="Reiniciar", o solo, p. ej. solo-icono',
  "markdown-hole":
    'No entiendo "{{hole}}" en <markdown>:  un hueco es spell, p. ej. {la puntuación del juego};  escribe \\{ para una llave',

  ////////////////
  // ## Refused lines
  ////////////////

  "cant-add-to-built-in-type":
    "No se puede añadir {property} al tipo {type}:  viene incorporado, y todos los proyectos lo comparten",
  "a-property": "una propiedad",
  "cant-add-built-in-member": "No se puede añadir {property} al tipo {type}:  cada cosa ya tiene uno, incorporado",
  "cant-retype-built-in-member":
    "No se puede añadir {property} al tipo {type} como {datatype}:  cada {on} ya tiene uno, incorporado, como {builtInType}",
  "no-members-on-property-kind":
    "{AKind} es uno de los valores que lista {aType}:  no puede tener propiedades ni frases propias",
  "no-such-type": 'No hay ningún tipo "{type}":  decláralo, p. ej. "{example}"',
  "example-type": "{aType} es una cosa",
  "example-list-type": "{aList} es una lista de {items}",
  "property-starts-its": 'Una propiedad empieza con "su":  escribe su "{name}" es ...',
  "phrase-without-body": "{phrase} no tiene cuerpo:  escribe {phrase} siempre, o {phrase} si ...",
  "phrase-without-blank":
    '"{phrase}" no tiene hueco:  pon entre paréntesis la palabra que cambia, p. ej. "es un (palo)", o di cuándo es verdad, "{phrase}" si ...',
  "blank-without-values":
    '"({word})" no nombra ninguna propiedad de {aType} con una lista de valores, p. ej. su "palo" es uno de tréboles, diamantes, corazones o espadas',
  "source-without-values":
    '"sus {name}" no es una propiedad de {aType} con una lista de valores, p. ej. su "palo" es uno de tréboles, diamantes, corazones o espadas',
  "version-step-before-2": "Un paso de versión empieza en la versión 2:  un archivo sin versión es la versión 1",
  "upgrade-before-2": "Una actualización empieza en la versión 2:  un archivo sin versión es la versión 1",
  "already-a-short-name": '"{name}" ya es el nombre corto de {type}',
  "aka-names-a-type": '"{aka}" ya nombra un tipo:  {type}',
  "type-declared-twice": 'Ya hay {words}, {where}:  para añadirle algo, escribe "{words}:"',
  "on-line": "en la línea {line}",
  "on-line-of-file": "en la línea {line} de {file}",
  "check-time-not-a-time": '"{time}" no es una hora del día:  dila como 5, 5:30 o 17:00',
  "next-page-count-first":
    'Primero cuántos, luego desde dónde:  `su página siguiente se pide con "{second}" y "{first}"`',
  "next-page-counts-pages":
    'Eso cuenta páginas, no filas:  `su página siguiente se pide por número con "per_page" y "page"`, y `, contando desde 0` si su primera página es la 0',
  "next-page-is-a-cursor":
    'Un cursor viene de su respuesta, así que no se puede calcular:  `su página siguiente está en "next_cursor", devuelta como "cursor"`',
  "next-page-number-count-first":
    'Primero cuántos, luego qué página:  `su página siguiente se pide por número con "{second}" y "{first}"`',
  "next-page-header-not-link":
    'La página siguiente se dice en una cabecera "Link", no "{header}":  `su página siguiente está en su cabecera "Link"`, o nombra el campo de su respuesta que la dice',
  "searched-only":
    'Las cosas de "{thing}" solo se encuentran buscándolas, sin una lista de todas:  búscalas por lo que dice su "{field}"',
  "matching-needs-search":
    'Las cosas de "{thing}" no se encuentran así:  solo un lugar que busca en todo cada cosa, "busca en todo con ..."',
  "asked-by-only":
    'Las cosas de "{thing}" solo se piden por su {fields}, sin una lista de todas:  di cada uno, "donde su ... es ..."',
  "found-only-by-name":
    'Las cosas de "{thing}" solo se encuentran por su nombre, sin una lista de todas:  léelas una a una, por su identificador',
  "no-dotted-field":
    'El nombre de un campo no lleva punto:  lo que hay dentro de "{field}" es una cosa aparte, un tipo con sus propios campos, y se lee con palabras',
  "type-default-not-a-property":
    "{AType} no tiene {property}:  la línea de un tipo solo da valores a lo que tiene su clase",
  "one-each-a-statement": 'Un solo "cada ... en" por instrucción:  recorre el otro con "para cada ... en", alrededor',
  "create-hook-names-another-type": 'Nombra el tipo en el que está:  "al {verb} {aType}"',
  "not-an-item-it":
    'eso es {what} aquí, que no es {aItem}, y {list} guarda {items}:  di qué {item}, u "obtener" eso antes',
  "not-an-item": '"{thing}" es {what}, que no es {aItem}:  {list} guarda {items}',
  "not-items-in": '{list} guarda {items}, no {named}:  di "{items} en {list}"',
  "can-do-yes-or-no":
    '"{call}" no responde sí o no, así que "puede" no puede preguntarlo:  termina la acción con "devolver sí" o "devolver no"',
  "item-of-each-asks-an-action":
    '"{words}" pide una acción de una carta a la vez, así que no puede tomar una de cada:  toma de una lista, o pídela en un bucle, "para cada ..."',
  "and-in-where-joins-conditions":
    'En un "donde", "y" une condiciones, y "{rhs}" no es una:  para juntarlo con lo que encuentra el "donde", pon la lista y su "donde" entre paréntesis, "(... donde ...) y {rhs}"',
  "joined-list-and-items":
    '"{list}" es una cosa y "{items}" son {things}, así que "y" no puede unirlos en una lista:  para sus {things}, di "{things} en {list}"',
  "and-plain-value": '"y {rhs}" no pregunta nada:  di qué es {rhs}, p. ej. "y es {rhs}"',
  "joined-question-and-value":
    '"{lhs}" es una pregunta y "{rhs}" no, así que "{word}" no puede unirlas:  une dos preguntas, o dos valores de un mismo tipo',
  "joined-values-and-or": '"y" y "o" entre valores:  di cuál va primero con paréntesis, "(A o B) y C" o "A o (B y C)"',
  "joined-values-of-two-kinds": '"{lhs}" y "{rhs}" no son el mismo tipo de cosa, así que "{word}" no puede unirlos',
  "cant-save-built-in-inline":
    "No se puede guardar el tipo {type} dentro:  viene incorporado, y todos los proyectos lo comparten",
  "cant-publish-built-in":
    "No se pueden publicar los registros del tipo {type}:  viene incorporado, y todos los proyectos lo comparten",
  "published-not-a-name":
    '"{name}" no puede nombrar un esquema:  se lee como un dominio al revés, y luego un nombre de letras y dígitos, p. ej. "com.example.recipe"',
  "published-decimals":
    'Un esquema no tiene números decimales:  {fields} se guardarán como texto, "12.50", y aquí se leerán de nuevo como números, pero otras aplicaciones ven texto.  Un número entero es "un entero"',
  "published-rename":
    "Los campos de un esquema publicado nunca cambian:  otras aplicaciones siguen leyendo el nombre antiguo.  Esta línea solo cambia cómo se leen aquí los registros;  para cambiarlo para todos, publícalo con un nombre nuevo",
  "cant-save-built-in-in-file":
    "No se puede guardar el tipo {type} en su propio archivo:  viene incorporado, y todos los proyectos lo comparten",
  "belongs-to-undeclared": 'Todavía no se puede decir {sentence}:  declara "{example}" antes',
  "belongs-to-built-in-list": "No se puede decir {sentence}:  cada lista tendría {aType} una sola vez",
  "belongs-to-not-a-list": "No se puede decir {sentence}:  {aList} no es una lista",
  "markdown-outside-outline":
    "Un bloque <markdown> va en el esquema de un tipo, como su descripción, o en un dibujo:  devolver <markdown>...</markdown>",
  "retired-word": 'Esta línea usa la palabra vieja "{words}".  Ahora Encanto dice "{replacement}".',
  "retired-word-gone": 'Esta línea usa "{words}", que Encanto ya no necesita:  espera por sí solo.',
  "space-is-a-step":
    '{attribute}="{value}" es el paso {step}:  escribe {attribute}="{step}", que crece con el texto y una longitud no',
  "old-form-bracketed-things":
    'Una lista de cosas va una por línea:  termina esta línea con "{list}", y pon cada una debajo, "- {item}".',
  "new-list-of": "una nueva lista de {items}:",
  "old-form-deprecated":
    "Encanto {deprecatedIn} cambió esto el {date}.  Tu programa aún funciona, pero esta línea dará un error desde Encanto {droppedIn}, así que conviene arreglarla ya.",
  "old-form-dropped":
    "Encanto {deprecatedIn} cambió esto el {date}, y desde Encanto {droppedIn} es un error.  Arréglala para ejecutar tu programa.",
  "css-not-a-view": 'Solo una vista tiene su propio <css>:  "{type}" no es una vista:  di "una ... es una vista"',
  "dates-not-a-view":
    'Solo una vista o una página puede decir cómo se ven sus propias fechas:  "{type}" no es una vista:  pon la línea al principio del archivo para todo el programa',
  "css-outside-outline": "Solo una vista tiene su propio <css>:  ponlo en el esquema de un tipo",
  "value-line-outside-getter":
    'Una línea del cuerpo de una propiedad calculada:  ponla debajo de una, p. ej. "el color de una carta es:"',
  "cant-set-worked-out": "No se puede poner {what}:  spell lo calcula",
  "not-one-of-its-values": "{what} no puede ser {value}:  es uno de {values}",
  "it-itself": "Esto",
  "no-listed-values": "No puede ser {value}:  no tiene ninguna propiedad con una lista de valores",
  "listed-on-two-properties": '{value} es un valor de su {first} y de su {second}:  di cuál, "su {first} es {value}"',
  "cant-set-belongs-to": "No se puede poner {what}:  es {theHolder} que lo contiene -- muévelo a {aHolder}",
  "the-property": "{theProperty}",
  "the-property-of-a-type": "{theProperty} de {aType}",

  ////////////////
  // ## Páginas
  ////////////////

  "ui-defaults-not-a-sample":
    '<ui-defaults> lleva etiquetas de muestra, una por componente, cada una con sus valores:  <es-boton apariencia="píldora"/>',
  "ui-defaults-not-written":
    '<{tag} {attribute}>:  un valor por defecto se escribe tal cual, p. ej. {attribute}="píldora", no {...}',
  "ui-defaults-unknown-tag": "{tag} no es un componente de Spell UI",
  "ui-defaults-unknown-attribute": '{tag} no tiene "{attribute}":  lleva {attributes}',
  "ui-defaults-content": '"{attribute}" es lo que muestra cada {tag}, no su aspecto:  no lleva valor por defecto',
  "ui-defaults-bad-value": '"{attribute}" de {tag} lleva {takes}, no "{value}"',
  "ui-defaults-takes-number": "un número",
  "ui-defaults-takes-boolean": "verdadero o falso",
  "ui-defaults-takes-text": "texto",
  "ui-defaults-source":
    '<ui-defaults source="..."> nombra un archivo de valores:  source="@spell/library/tema/ui-defaults.spell"',
  "ui-defaults-source-and-samples":
    "<ui-defaults> toma sus valores de su source, o de las etiquetas de muestra que lleva dentro:  no de ambos",
  "ui-defaults-source-unknown":
    "no encuentro <ui-defaults> en {source}:  importa {project} en el archivo del proyecto, y compílalo antes",
  "page-unexpected-closer": '"{closer}" no cierra nada:  quítalo',
  "page-mismatched-closer": '"{closer}" no puede cerrar {open}:  escribe "</>"',
  "page-unclosed-tag": '{tag} nunca se cierra:  termínalo con "</>"',
  "page-unclosed-head": '{tag} nunca termina:  ciérralo con ">", o con "/>" si nada va dentro',
  "page-unclosed-comment": '"<!--" nunca se cierra:  termina el comentario con "-->"',
  "chain-outside-markup":
    '{tag} elige lo que muestra un elemento, así que va dentro de uno:  para elegir todo el dibujo, escribe "{if} ..." en una línea propia',
  "page-otherwise-without-if": '{tag} necesita un "{if}" antes',
  "page-otherwise-after-closed-if": '{tag} sigue el "{if}" de arriba, pero un "</>" lo cerró:  quita el "</>"',
  "page-for-flag-first":
    'Mueve "{flag}" después de los atributos de {tag}:  escrito primero, se lee como parte de la lista',
  "page-for-needs-as": '"{attribute}" en {tag} va en lo que rodea a sus elementos:  di cuál, con {as}="tarjetas"',
  "page-for-table-needs-cells":
    '{tag} dibuja una fila por elemento:  nombra sus columnas, <celda "Nombre">{su nombre}</celda>',
  "cell-name-in-braces-outside-loop":
    'El nombre de una <{cell}> entre llaves se calcula para cada columna que hace un bucle:  fuera de uno, escríbelo entre comillas, <{cell} "Nombre">',
  "page-for-table-row-alone":
    "Las {row}s son las filas de cada elemento:  pon cada {cell} dentro de una, sin nada a su lado",
  "page-for-table-no-column":
    'Esta {cell} va bajo "{name}", y la primera {row} no tiene una columna con ese nombre:  usa una de {names}, o ' +
    "quita el nombre para ocupar la columna siguiente",
  "page-for-table-column-covered":
    'Esta {cell} va bajo "{name}", que ya ocupa una celda de arriba (filas="{N}"):  ponla bajo otra columna, o haz ' +
    "menor las filas de esa celda",
  "page-for-table-row-too-wide":
    "Esta {row} ocupa {N} columnas, y la tabla tiene {M}:  quita una celda, o haz menores las columnas de una celda",
  "page-for-table-cell-too-tall":
    "Esta {cell} ocupa {N} filas, y a su elemento le quedan {M}:  haz menor sus filas, o agrega una {row} debajo",
  "page-missing-phrase": '{tag} necesita palabras después de su "{word}"',
  "page-indented-less": "Esta línea tiene menos sangría que el resto de {tag}:  dale un paso más que {tag}",
  "say-json-file":
    'Un lugar que es un solo archivo tiene que decir qué guarda:  escribe "es un archivo json en", o "es un archivo csv en"',

  ////////////////
  // ## Long forms
  ////////////////

  "long-form-subject": "{aType}",
  "long-form-property": "{theProperty} de {aType}",
  "long-form-has": "{aType} tiene {aProperty}",
  "long-form-has-as": "{aType} tiene {aProperty} como {specifier}",
  "long-form-has-one-of": "{aType} tiene {aProperty} como uno de {values}",
  "long-form-has-list": "{aType} tiene {aProperty} como una nueva lista de {items}",
  "long-form-belongs-to-one": "{aType} pertenece a {aList}",
  "long-form-phrase-for": '{aType} "{phrase}" para {sources}',
  "long-form-source": "sus {plural}",
  "long-form-and": " y "
}
