# Casos de prueba de webshell

## Vistas comunes de Mercurio y edit-table (bandeja 20261225-2185)

| Caso | Qué hacer | Resultado esperado |
|---|---|---|
| W1 | En una venta o una compra nueva, capturar una partida sin escribir su nota y guardar | La partida viaja con `notas: ""` (columna `Memo` de `lines`) y `dventa.notas` / `dcompra.notas` quedan `''`, no NULL |
| W2 | En «Aplicar» de cxc o cxp (`enter-mode="down"`, sin `AutoAddRow`), teclear un importe en el último renglón y Enter | Se confirma la celda, el editor se cierra y el selector se queda en esa celda (como sin `enter-mode`); en los demás renglones, Enter baja |
| W3 | Lo mismo en un renglón que no es el último | Enter confirma y baja al renglón siguiente, como antes |

# Casos de prueba: recorridos del equipo (Mercurio, bandeja 20261225-2192)

| Caso | Qué hacer | Resultado esperado |
|---|---|---|
| R1 | «Precios por cliente» de un cliente sin precios | La tabla trae un renglón vacío: código, Enter, precio, Enter y guardar dejan el precio en `precioventa` |
| R2 | Procesar una factura de venta con un emisor de CFDI predeterminado | La pantalla va a la página a la que redirige el servidor (la de timbrar de mxcfdi), como el formulario de `main`; no se queda con el error de esa página dentro del diálogo |

# Casos de prueba: recorridos RV-11 en adelante (Mercurio, bandeja 20261225-2197)

| Caso | Qué hacer | Resultado esperado |
|---|---|---|
| R3 | Lista de `edit-table` con una casilla en una columna con plantilla (estado de cuenta de bancos, columna Conciliado): un clic en la casilla de un renglón no seleccionado | Se marca y se manda su petición con ese primer clic (`mov.marcar` → `POST /efectivo/_services/mov_cuenta/`); otro clic la desmarca. Antes, el primer clic solo seleccionaba el renglón (`CellFocus` volvía a dibujar la celda y la casilla se perdía antes de su `change`) |
| R4 | Clic en el texto de una celda normal y en una celda con plantilla fuera de sus controles | Selecciona la celda como siempre |

# Casos de prueba: `select` sobre una columna decimal (webshell 1.6.9, global_issues#419)

| Caso | Qué hacer | Resultado esperado |
|---|---|---|
| S1 | Ficha de cliente de cxc con `precio` 1, 2, 6 y 106 (`decimal(19,8)`: llega como `1.00000000`): abrirla | El `select` Precio muestra «Precio 1», «Precio 2», «El del centro de consumo» y «Precio 6», con su `<option selected>`. Antes, siempre la primera opción (6) |
| S2 | Guardar cada una sin tocar nada | El PATCH manda el mismo `precio` y la base no cambia. Antes escribía 6 |
| S3 | Cambiar la lista a propósito (2 → 3), guardar y reabrir | La base queda en 3 y la ficha reabre con «Precio 3» |
| S4 | Cliente con `precio` NULL | Sigue mostrando la primera opción (6), como antes y como `main` |
| S5 | Formularios con `select` sobre enteros, textos y referencias (centro de consumo: precio y almacén; categoría: tipo; configuración de impuestos: tipos y objeto de impuesto) y una ficha nueva | La opción elegida es la misma que antes del cambio |

# Casos de prueba: paridad de las fichas de catálogo (webshell 1.6.10, D126)

| Caso | Qué hacer | Resultado esperado |
|---|---|---|
| P1 | Ficha con `"controls": "induxsoft"` (producto de prodserv), nueva y guardada, a 1366 y 390 px | Cajas `induxsoft-form-control` / `induxsoft-form-select` (36 px, letra 16 px), etiquetas `small` de 12.25 px; en negritas solo las obligatorias o `main`. Igual que la ficha de antes |
| P2 | En esa ficha, una referencia obligatoria por `require` del DDM (Línea, Moneda) y una opcional (Marca) | La obligatoria lleva etiqueta en negritas y `required` en el `input-key` (borde de color a la izquierda); la opcional no |
| P3 | `"save_caption": "{icon}"` | El botón Guardar es solo el icono de guardar, con `title="Guardar"`; sin la clave: «Guardar» en catálogos e icono + «Guardar» en documentos, como antes |
| P4 | `"css": [...]` | Cada hoja sale como `<link rel="stylesheet">` en la página de la ficha |
| P5 | Fichas sin esas claves (venta, cliente, catálogos de catbas) | Sin cambios: mismas clases, etiquetas y botones que con la 1.6.9 |
| P6 | Columna de colección con `"suffix": "%"` (% Representación del ensamble de prodserv) | La celda muestra el valor con «%» (atributo `sufix` de `edit-th`), como antes; las columnas sin la clave no cambian |
| P7 | Pantalla que enlaza `/$/webshell/css/mercurio.barra-propia.css` (líneas, catálogos de catbas, bancos, operaciones de la cuenta del cliente y proveedor), a 390 px | La barra no se pliega: título a la izquierda y los botones a la derecha, como su barra propia de antes; las demás pantallas no cambian |

# Casos de prueba: aspecto de las capturas como las de antes (webshell 1.6.14, bandeja 20261225-2102)

| Caso | Qué hacer | Resultado esperado |
|---|---|---|
| A1 | Botón de documento con `icon` (y `icon_only`) en `vista.json` (venta: Guardar, Cerrar, Reabrir, Procesar, Imprimir; Cancelar, Eliminar, Editar datos y Exportar con texto) | Se ve el ícono de la captura de antes (`ventas/_lib/icons.dk`); con `icon_only` solo el ícono y el texto en `title`; sin `icon`, el texto como antes. Con ícono, el texto va en `span.mv-btn-txt` (el módulo cambia ese texto, no el botón) |
| A2 | Herramienta de partidas (`lines.tools`) con `icon` (venta: Agregar y Remover) | Ícono y texto, como la barra de antes |
| A3 | Campo con `"control": "switch"` (venta: «No realizar salida del inventario») | Interruptor (`form-check form-switch`, `role="switch"`); guarda 1/0 como la casilla |
| A4 | Columna de partidas con `align` y decimales (venta: Cantidad centrada) | La celda toma `align`; antes salían dos `textalign` y valía el primero (`right`). Sin `align`, los números siguen a la derecha |
| A5 | Documento con `"totals_bar": true` (venta) a 1366 y 390 px | Los totales en una barra gris al pie, a todo lo ancho, «Subtotal: $…» en negritas; en pantalla angosta en dos columnas y el total en azul. Sin la clave, la tabla a la derecha como antes |
| A6 | `lines.design_from.fields` con varias listas (venta: con y sin lotes y series) y un diseño guardado en la captura de antes con cualquiera de ellas | El diseño se traduce y se respeta (`v12_qa/herramientas/mercurio/comparador/visible/diseno_guardado.py`); con una sola lista, como antes |
| A8 | `lines.min_rows: 10` (venta) | Diez renglones a la vista, vacíos los que falten, sin foco ni renglón seleccionado; los vacíos no cuentan como cambio ni se guardan |
| A9 | `columns[].shade` (venta: Origen, Cotizado, Subtotal, Impuestos, Importe; el módulo agrega Precio si no se puede cambiar) | Esas celdas, también las de los renglones vacíos, en el color de lo deshabilitado; el renglón seleccionado en azul encima |
| A10 | `columns[].hidden` (venta: Descuento, Promoción, Almacén), sin diseño guardado y con un diseño guardado que muestra una de ellas | Sin diseño: no se ven, pero están en el selector de columnas y sus valores se guardan. Con diseño: se ve la que el diseño trae; el diseño de la persona no se sobrescribe |
| A11 | `lines.bar: "inline"` con `bar_hint` y `tabs_style: "line"` (venta) | Barra de una línea con borde sobre la tabla: aviso a la izquierda; Agregar, Remover, Descuento, Promociones, Más y Lector a la derecha. La pestaña activa con fondo suave y raya inferior |
| A7 | Las demás capturas (compra, movimientos, requisición, producto, catálogos de cxc) | Se ven igual que antes de 1.6.12: los cambios solo se activan con las claves nuevas de `vista.json` |
| A12 | Documento con `totals_bar` y muchas partidas a 1366 × 768; luego a 390 px | En ancho, la tabla tiene su desplazamiento y la página no (encabezado, barra y totales a la vista); en angosto, los totales quedan pegados al pie |
| A13 | Cualquier captura con partidas | Sin renglón de teclas bajo la tabla (V12Capture `keysLegend: false`); con `bar: inline` y «Más ▾», Lector va dentro de «Más» con ✓ cuando está encendido |
| A14 | Herramienta `V12Document.noteLine` (venta: «Más ▾ Nota») | Abre la nota de la partida actual, como F12 |
| A15 | Documento con `lines.tab` a 390, 700 y 1366 px | La pestaña de partidas («Productos») sale solo bajo 576 px, como antes; de 576 px en adelante la cuadrícula se ve bajo el encabezado |
| A16 | Documento con `totals_bar` | La franja de totales es gris claro (la de `bg-light` de antes, no azulada) y Total va en letra 1.1 veces más grande |
| A17 | Botón con `icon: add_row` | Muestra el icono de insertar renglón de la compra de antes |
| FV1 | Una lista con columna de fecha y un registro sin fecha (NULL) | La lista abre y esa celda sale vacía; antes la pantalla daba error 500 (webshell 1.6.15) |
| CR1 | Clave repetida en un formulario con buscador (cliente final de `fldsvc`) | «Ya existe otro registro con Código «…».», con el código del registro y no el del cliente (webshell 1.6.15) |
| A18 | `lines.min_rows` en un documento cerrado y en uno sin totales (órdenes de `dprod`) | Diez renglones a la vista también cerrado; en ancho, solo la tabla se desplaza y se ve el pie de la pantalla (webshell 1.6.16) |
| A19 | Herramienta con `when` y `locked: true` (órdenes de `dprod`, requisición) | Fuera de sus estados el botón se ve en gris y no responde; sin `locked`, se oculta |
| A20 | `lines.tab_below: 768` (órdenes de `dprod`) | La pestaña «Productos» sale bajo 768 px; sin la clave, bajo 576 px |
| A21 | Documento con `totals_bar` | La franja de totales lleva la clase `bg-light` (el gris de antes) |
| OP1 | Pagar un documento por pagar abriendo la operación directo (sin pasar por la lista) y luego desde la lista | Directo: queda en el documento (`then: "{id}/"`); desde la lista: vuelve a la lista (webshell 1.6.17) |
| A22 | Tabla de partidas dentro de una caja flexible (En proceso de `cmpreq`, receta de `alibeb`) | Ocupa todo el ancho de la caja (webshell 1.6.18) |
| A23 | Venta o compra nueva (`lines.min_rows` 10): clic en el encabezado «Descripción» de la tabla vacía; después capturar una partida, ordenar otra vez y Remover la partida | Siempre quedan al menos 10 renglones donde capturar, como antes; la partida capturada no se pierde al ordenar (webshell 1.6.19, bandeja 2107) |
| A24 | Ficha con `look.save_type: "button"` (Repartidor, Agente), registro guardado: Enter, F6 y Ctrl+S en una caja; después clic en Guardar | Con las teclas no guarda ni sale, como antes; el clic revisa lo obligatorio y guarda (webshell 1.6.22) |
| A25 | Buscador de una ficha o de un filtro: lupa o F4 con la caja vacía | La ventana abre con «Escribe para buscar» y el cursor en la caja, como antes; con `empty_search: true` lista los registros (webshell 1.6.22) |
| A26 | Orden de producción en espera: botón Ejecutar (guarda y va a Ejecutar), salir sin ejecutar y abrir otra captura (una venta nueva) | En ninguna sale «Se guardaron los cambios.»; al Guardar la orden sí sale en la lista (webshell 1.6.23) |
| A29 | `look` con solo `save_type` | La ficha conserva el aspecto de una vista sin `look`; solo cambia el botón Guardar (webshell 1.6.25) |
| A30 | HTML de una ficha con `look.bar: "icons"`, de una compra cerrada (menú «Más» sin opciones) y de procesar una nota de crédito | Ningún `<section … />` ni `<div … />`: `#work_area` y la cuadrícula no quedan dentro de `#top_area` ni del menú (webshell 1.6.25) |
| A31 | F4 o Agregar en una partida vacía (venta, compra, movimiento) | El buscador abre con «Escribe para buscar», como antes (webshell 1.6.25) |
| A32 | Venta, compra o documento de cxc nuevo: Guardar sin cliente o proveedor | La burbuja del navegador en el buscador («Rellene este campo»), sin texto que empuje la pantalla, como antes (webshell 1.6.27) |
| A33 | Clave repetida en una ficha cuya etiqueta lleva asterisco («Código:*») | El aviso dice «Código «V1»», sin «:*» (webshell 1.6.27) |
| A34 | Lista con botones o casillas en el renglón (estado de cuenta de efectivo, cuentas, promociones, máximos y mínimos, conteo físico, existencias por producto): elegir un renglón y pulsar el botón o la casilla de otro | El renglón del control queda elegido, como antes: Eliminar actúa sobre él, también después de Confirmación o Conciliado. La casilla se marca y guarda al primer clic (webshell 1.6.28) |
| A27 | Abrir cualquier pantalla y ver el código de la página: los recursos de `/$/webshell/…` | Llevan `?v=` igual a `version` de `pack.manifest` (1.6.24). `herramientas/sync-webcomponents.sh --check` termina con «ok versión». Desde la 1.6.8 se quedaron en `?v=1.6.7` y un navegador con caché no recibía las correcciones de JS y CSS (webshell 1.6.24) |
| A28 | Receta de `alibeb`: Agregar insumo y buscar un código que no existe | El buscador dice «No se encontraron productos» (`lookup.nodata` de V12Capture; sin la clave, el texto de siempre del control) (webshell 1.6.18) |

# Casos de prueba: cierre de venta y compra (webshell 1.6.20, bandeja 20261225-2109)

| Caso | Qué hacer | Resultado esperado |
|---|---|---|
| T1 | Documento con `totals_bar` (venta, compra, requisición) a 390 px, en cada pestaña (General, Más datos, Transportación, Productos), con 1 y con 60 partidas | La franja de totales queda al fondo de la pantalla en todas las pestañas, con su gris, como antes; con 60 partidas solo se desplaza el contenido y la franja no se mueve. A 1366 px, sin cambio |
| T2 | Herramienta de partidas con `width: "wide"` / `"narrow"` (venta: Descuento y «Descuento global…») a 390 y 1366 px | Bajo 576 px el botón Descuento no sale y «Más ▾» trae «Descuento global…»; de 576 px en adelante, al revés |
| T3 | `lines.bar: "inline"` con `bar_hint` y `bar_hint_min: 992` (venta y compra) bajo 992 px; y sin la clave (requisición, órdenes de `dprod`) | Con la clave el aviso no sale bajo 992 px (como `vnt-barra-texto` y `cmp-barra-texto` de antes); sin ella, sale siempre |
| T4 | Campo de fecha con `empty_today` (F. Entrega y F. Embarque de venta y compra) en un documento guardado con la fecha vacía (NULL) | Se ve la fecha de hoy, como `form(…,'dt')` de antes; sin la clave, vacía |
| T5 | Buscador de un documento con `"required": true` en `vista.json` (cliente de la venta, proveedor de la compra), vacío | El input-key lleva `required` y su marca de color a la izquierda, como antes |
| T7 | Partida con un código que no existe, Esc en el buscador, cantidad escrita y Guardar (venta y compra) | Ese renglón no se manda y el documento se guarda sin él, como antes (antes de 1.6.20 el servidor rechazaba todo: «la partida 1 no tiene producto») |
| T8 | `V12Document.rules.free = {campo: fn}` con `readonly: "lines"` | Si la función devuelve true, el campo no se bloquea por las partidas (divisa de la venta exportada) |
| T9 | Captura de partidas: elegir un producto (el cursor pasa solo a Cantidad), clic en Cantidad y escribir 3 (`venta-revision.md` 3) | La celda queda en 3: el primer clic en la celda a la que llegó el programa solo la elige, y lo escrito la reemplaza (antes de 1.6.20 abría el editor sin seleccionar y quedaba 13). El segundo clic sí abre el editor, como antes |
| T10 | Casilla o interruptor protegido por estado en el DDM (`protected "noinventario" on update when …`), documento procesado («No realizar salida del inventario» de la venta) | Sale deshabilitado y un clic no lo cambia, como antes; su oculto de valor 0 también se deshabilita para no enviarse. En un documento abierto se puede usar |
| T11 | `V12Document.choose` con el input-key cargado (Lote, Serie, Incluir documento, Insertar doc.) | Abre la ventana del input-key (la de siempre) con `columns`, `captions`, `title`; `initial: '%'` lista todo y `''` espera a que se escriba; resuelve con el renglón elegido o null al cancelar |
| T12 | Botones de `lines.tools` con `"locked": true` fuera de su `when` | Se ven en gris (disabled), no se ocultan; iconos nuevos `n123`, `abc`, `journal_plus` y `stack` |
| T13 | `V12Document.globalDiscount({…, preview})` | La ventana agrega la vista previa que devuelve `preview(filas|null)` y su aviso; sin `preview`, la ventana chica de siempre |
| T14 | Salir de un documento con cambios; `V12Document.remove(id, {native, confirm})` | «Hay cambios sin guardar en el documento. ¿Salir sin guardarlos?» («Seguir capturando» / «Salir sin guardar»); en un catálogo, la corta. Con `native`, la confirmación del navegador |
| T15 | Guardar con un buscador obligatorio vacío (cliente de la venta) | Se marca el campo («Este campo es obligatorio») y no se manda nada al servidor |
| T16 | Documento con Imprimir en `buttons` y la barra de V12 | Imprimir queda entre el CSV y Refrescar, con el aspecto de los botones de la barra |
| T17 | Etiqueta de un buscador cuya referencia no es obligatoria (Vendedor, Repartidor, Porteador); campo memo | Sin negrita (antes salía en negrita porque el código del catálogo sí es obligatorio); el memo lleva «:» y `form-control` sin `-sm` |
| T18 | Documento (`mv-document`) sin `look` en vista.json | El formulario no lleva `px-1`: el contenido ocupa el ancho del contenedor, como los documentos de antes (8 px más que los catálogos); los catálogos siguen con `px-1` |

## Hoja de los informes, renglones y totales (1.6.31)

La hoja (`_lib/rpt.tabla.dk`) escribe cada renglón de una vez y suma solo las columnas que suman. Lo que se ve no cambia.

| Caso | Qué hacer | Resultado esperado |
|---|---|---|
| RT1 | Cortes de caja (VP40): sin columnas que sumen | «Total general (n)» con n = renglones; el folio sigue siendo una liga |
| RT2 | Ventas por cliente (VD23): agrupado | Subtotal por cliente y total general iguales a los de antes |
| RT3 | Antigüedad de saldos (GB30): dos líneas por celda y varias divisas | Iguales; el nombre con &, <, > o comillas se ve tal cual |
| RT4 | Cualquiera con un periodo vacío | «Sin datos con estos filtros.» |

## Revisión cruzada de la vista común (1.6.37, bandeja 20261225-2121)

| Caso | Qué hacer | Resultado esperado |
|---|---|---|
| X1 | Red lenta (latencia de 2.5 s): pulsar Guardar, Procesar, Agregar, Remover, Promociones o Descuento en cuanto se pintan, antes de que carguen los scripts (venta, compra, orden) | Sin errores de JavaScript («V12Document is not defined», «VentaDocumento is not defined»); el último clic se repite cuando la pantalla está lista (Promociones abre su ventana, Guardar revisa lo obligatorio) |
| X2 | Red lenta: en Procesar documento (remisión), Aceptar de Contado antes de que cargue la página | Se procesa la remisión y vuelve a la lista, como antes; ya no se manda como formulario normal («(409) Forma de pago no implementado») |
| X3 | Venta u orden nueva: escribir en el buscador del cliente (o del producto de la orden), cerrar con Esc sin elegir y pulsar Esc otra vez | Sale sin preguntar, como antes. Si se eligió un cliente, o se borró el que había, sí pregunta «Cambios sin guardar» |
| X4 | Venta a 390 px con una partida (Agregar, Remover, Promociones (0), Más ▾) | La barra de la tabla queda en un renglón, como antes |

## Cambiar la clave por una que ya usa otro registro (1.6.40)

| Caso | Qué hacer | Resultado esperado |
|---|---|---|
| CL1 | Marcas, almacenes o departamentos: abrir uno, poner en Código el de otro y Guardar | No guarda y dice «Ya existe otro registro con Código «…».», con el cursor en Código y lo demás capturado; antes decía «La clave declarada y sys_pk no corresponden al mismo documento» |
| CL2 | Grupos de tareas (la clave es el nombre): poner el nombre de otro | Lo mismo, con Nombre |

## Lector de códigos de 20 a 40 ms por tecla con claves cortas (1.6.42, bandeja 20261225-2129)

Venta, compra, entrada y traspaso (`capture.tab: "cells"`). Lector simulado con Playwright; entre paréntesis, el intervalo medido entre teclas.

| Caso | Qué hacer | Resultado esperado |
|---|---|---|
| LS1 | Con el cursor en Cantidad del renglón 1, leer un EAN-13 con Enter a unos 20, 33 y 38 ms por tecla, y una clave de 6 o 7 teclas a 38 ms | Entra como partida nueva; la cantidad del renglón 1 no cambia. En 1.6.39 solo entraba por debajo de 20 ms (7501000000017 quedaba como cantidad); 1.6.41 tolera hasta 50 ms con 8 teclas o más |
| LS2 | 60 lecturas seguidas desde Código a unos 25 ms por tecla, con claves cortas con letras (VDP1) y largas, y guardar | 60 partidas guardadas en orden. En 1.6.39 y 1.6.41, cada clave corta caía en la Cantidad del renglón anterior («VDP2» → 2) y quedaban 31 |
| LS3 | En Cantidad, teclear a mano 123456 (110 ms) y 98765432 (70 ms) con Enter | Se quedan como cantidad, sin renglón nuevo |
| LS4 | En Cantidad, sostener una tecla (autorrepetición) y Enter | Se queda como cantidad: las teclas repetidas no cuentan como lectura (1.6.41) |
| LS5 | En Descripción de un renglón con producto, teclear una palabra corta con Enter | Se queda como descripción: ahí una clave corta con letras solo cuenta como lectura a 20 ms por tecla o menos |
| LS6 | Recursos de la página (`?v=`) | `?v=1.6.42`: 1.6.38 a 1.6.41 seguían con `?v=1.6.37`, y un navegador con la caché podía seguir sin `tab-mode` ni el lector |

## Impresión de las capturas (Ctrl+P) en papel (1.6.43)

| Caso | Qué hacer | Resultado esperado |
|---|---|---|
| PA1 | Captura con cuadrícula compacta, 40 partidas y nombres de más de 80 letras: imprimir en carta vertical | El renglón crece con el texto y no se encima; salen todas las partidas y los totales van al final. En pantalla el alto del renglón no cambia |
| PA2 | Paquete que usa `V12Document.printAs` (ventas, compras): imprimir | Sale la hoja que arma el paquete, no la pantalla; al terminar, la página queda como estaba |
| PA3 | `printAs` con una función que falla (sin red) | Sale la pantalla, como si no se usara |

## Informes en papel: ninguna cifra se corta (1.6.44)

| Caso | Qué hacer | Resultado esperado |
|---|---|---|
| IP1 | Informes con totales de 10 o más cifras y cantidades con 4 decimales (`V12-0A-002` = 4): imprimir y comparar las cifras del PDF con las de la pantalla | Todas completas: las columnas crecen con sus cifras y, si hace falta, baja la letra (hasta 7 pt) y después la hoja va horizontal |
| IP2 | Un informe cuyas cifras ya caben: imprimir | La hoja de siempre: mismos anchos, letra y orientación |
| IP3 | Después de imprimir | La pantalla queda como estaba |

## Partidas en el teléfono: se desplaza la tabla, no la pantalla (1.6.45)

| Caso | Qué hacer | Resultado esperado |
|---|---|---|
| PT1 | Venta, compra y órdenes con 60 partidas, pestaña Productos en 360×740 y 390×844: bajar hasta el final | Los títulos de las columnas, la barra Agregar/Remover y los totales no se mueven; el último renglón queda completo arriba de los totales. Renglón de 30 px |
| PT2 | Lo mismo en 768×1024, 1024×600 y 1366×768 | Igual: los títulos quedan a la vista (antes de 1.6.45 se iban con los renglones también en pantalla ancha) |
| PT3 | Bajar con las flechas hasta el último renglón y regresar | El renglón elegido queda a la vista |
| PT4 | Girar el teléfono (844×390) | Sin lugar para la tabla, se desplaza la pantalla; al volver a girar, la tabla otra vez |
| PT5 | Requisición en el teléfono (sin pestaña Productos) | La tabla ocupa al menos 55 % del alto y la pantalla se desplaza hasta los totales |
| PT6 | Imprimir (Ctrl+P) un documento de 60 partidas | Sin cambio: todas las partidas y los totales al final |
| PT7 | Leer 30 productos seguidos en compra, venta, entrada y órdenes a 390, 360 y 1366 px (1.6.46) | El renglón que se captura queda a la vista; la tabla no regresa al primero cuando cambia el alto de los totales |
| PT8 | Desplazar la tabla a mano y cambiar el alto de los totales o girar el teléfono | La tabla se queda donde estaba |
| PT9 | Compra nueva en el teléfono, pestaña Productos | La tabla crece con los renglones hasta los totales |

## Página de inicio con destino URL (1.6.47)

| Caso | Qué hacer | Resultado esperado |
|---|---|---|
| PI1 | Agregar página de inicio de un usuario, Destino «URL», escribir la dirección y Guardar | Se guarda (1.6.46 no hacía nada ni avisaba) |
| PI2 | Destino «Acceso directo» sin elegir: Guardar | «Es necesario indicar el acceso» |
| PI3 | Editar: pasar de URL a Acceso directo, y de Acceso directo a URL, y guardar | Queda el destino nuevo |
| PI4 | Editar una página ya guardada (URL o acceso directo) | Abre con su usuario y su destino (en 1.6.46 abría en blanco y Guardar no hacía nada) |

## Lecturas muy seguidas y renglón tapado por las sumas (1.6.48, global_issues#443)

Arnés local: `v12_qa/propuestas/mercurio/vistas/pruebas-captura` (EdiTable y módulo reales, servidor simulado) con lector simulado por CDP; scripts de la prueba en `v12_qa/herramientas/mercurio/lector/` (`ls-rafaga.py`, `ls-visible.py`).

| Caso | Qué hacer | Resultado esperado |
|---|---|---|
| LR1 | Lector apagado, cursor en Código: 12 a 20 lecturas de EAN-13 con Enter, 3 a 8 ms por tecla, 10 a 50 ms entre lecturas, CPU normal y 6 veces más lenta | Cada lectura en su renglón y en orden; ninguna Cantidad con un código. En 1.6.47, con 3 ms y CPU ×6, 4 de 4 corridas dejaban códigos en Cantidad (la lectura siguiente tomaba como «escrito a mano» los dígitos de la anterior, que esperaba el editor) y partidas fuera de orden |
| LR2 | Lo mismo con el modo Lector | Igual a 8 ms por tecla. A 3 ms por tecla con CPU ×6 todavía puede partir un código (1 de 3): es del tecleo rápido de EdiTable (`_f8Tecleo`), ver v12_qa |
| LR3 | Tabla con renglón de sumas (`summary`) a 1366, 1024 y 390: leer 30 productos, con y sin modo Lector; bajar con las flechas | El renglón elegido queda completo sobre las sumas. En 1.6.47, 10 u 11 de 30 lecturas dejaban ver 0 a 3 px de 30 |
| LR4 | Con texto escrito a mano en Cantidad, leer un código | La cantidad escrita se queda y la lectura entra en el primer renglón libre (como LS1) |
