# Casos de prueba de webshell

## Vistas comunes de Mercurio y edit-table (bandeja 20261225-2185)

| Caso | Qué hacer | Resultado esperado |
|---|---|---|
| W1 | En una venta o una compra nueva, capturar una partida sin escribir su nota y guardar | La partida viaja con `notas: ""` (columna `Memo` de `lines`) y `dventa.notas` / `dcompra.notas` quedan `''`, no NULL |
| W2 | En «Aplicar» de cxc o cxp (`enter-mode="down"`, sin `AutoAddRow`), teclear un importe en el último renglón y Enter | Se confirma la celda, el editor se cierra y el selector se queda en esa celda (como sin `enter-mode`); en los demás renglones, Enter baja |
| W3 | Lo mismo en un renglón que no es el último | Enter confirma y baja al renglón siguiente, como antes |
