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
