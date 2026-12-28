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
