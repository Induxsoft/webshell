# Webshell (Entorno Web de V12). 
El paquete Webshell (Entorno Web de V12) es el módulo que provee las bibliotecas y componentes de la interfaz de usuario integrada, además de herramientas para la administración de notificaciones, conversaciones internas (chat) y la configuración de la página de inicio. Su propósito es ofrecer un entorno web unificado, moderno y adaptable para los usuarios del ERP, facilitando la interacción y personalización de la experiencia.

## Manual del usuario

El manual de usuario está disponible aquí: <https://docs.induxsoft.net/es/productos/v12/users/webshell/>

## Código fuente

Todo el código está disponible en la carpeta [src](https://github.com/Induxsoft/webshell/tree/main/src) 



## Cinta de opciones (`ribbon.json`)

En pantalla ancha (992 px o más) el entorno muestra una cinta de opciones. Cada paquete dice qué pone en ella con el archivo `<paquete>/_install/app_info/ribbon.json`. No hay que registrar nada más: webshell lee los archivos de los paquetes instalados y toma la dirección y el título de cada acción de la misma lista del botón de acciones (el rayo). Un botón hace lo mismo que elegir la acción ahí.

```json
{ "tabs": [
  { "id": "sales", "title": "Ventas", "order": 20, "groups": [
    { "id": "operations", "title": "Operaciones", "order": 10, "items": [
      { "action": "VD10", "size": "large" },
      { "action": "VD11", "title": "Nueva venta", "icon": "agregar", "size": "large" },
      { "menu": "Utilidad", "icon": "dinero", "actions": ["VD31", "VD32"] } ] } ] }
] }
```

- **`id`** de pestañas y secciones: se comparten entre paquetes. Si dos usan el mismo, sus botones quedan juntos. Un `id` que no existe crea la pestaña o la sección.
- **`title` y `order`:** ganan los del primer paquete que los traiga, en orden alfabético. Un `title` vacío deja la sección sin nombre. Por eso cada paquete declara completa la pestaña que usa. Sin `order`, 60.
- **`items`:** `action` es el id de un acceso directo o de una acción que no requiera un registro seleccionado; si no existe, el botón no se dibuja. `home` es la única acción propia del entorno: va a la página de inicio. `menu` agrupa varias en `actions`. `order` es opcional, para las secciones que comparten varios paquetes.
- **`icon`:** nombre de un ícono de la biblioteca ([lista](https://github.com/Induxsoft/webcomponents/blob/main/docs/office/contrato-1.0.md), §16) un `<svg>` de un color escrito en el JSON, o `img(/ruta.png)` para una imagen a color. Sin `icon`, la imagen a color del acceso directo.
- **`size`:** `large` o `medium` (por omisión).
- **`app`** es un `id` reservado: se dibuja como el menú **Aplicación**, a pantalla completa. Sus secciones se separan con una línea.

Pestañas comunes:

| `id` | `title` | `order` |
|---|---|---|
| `app` | Aplicación | |
| `home` | Inicio | 10 |
| `sales` | Ventas | 20 |
| `purchases` | Compras | 30 |
| `inventory` | Inventario | 40 |
| `finance` | Finanzas | 50 |
| `admin` | Administración | 90 |

Para una pestaña propia conviene un `id` con el nombre del paquete (`imedik.agenda`).

La variable `webshell_ribbon_color` elige cómo se usa el color de la instalación: `marca` (barra superior), `suave` o `acento`.
