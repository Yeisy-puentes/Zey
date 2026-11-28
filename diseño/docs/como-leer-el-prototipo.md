# Cómo leer los archivos del prototipo (`prototipo/*.dc.html`)

Cada archivo es **una pantalla**. Son plantillas de un editor de diseño, no React, pero se traducen directo a componentes React.

| En el prototipo | Equivale en React |
|---|---|
| `<x-dc> … </x-dc>` | El JSX del componente |
| `<helmet><style>…</style></helmet>` | CSS global (fuentes, temas, `@keyframes`) |
| `{{ algo }}` | `{algo}`: un valor que calcula `renderVals()` |
| `<sc-for list="{{items}}" as="it">…</sc-for>` | `items.map(it => …)` |
| `<sc-if value="{{cond}}">…</sc-if>` | `{cond && …}` |
| `onClick="{{pick}}"` | `onClick={pick}` |
| `class Component extends DCLogic` con `state`, `setState`, `renderVals()` | Componente con `useState`; `renderVals()` es la lógica que arma los datos |
| `style="…"` en línea | Los estilos exactos; pásalos a CSS Modules o Tailwind, pero con los **mismos valores** |
| `<a href="Venta.dc.html">` | Navegación a esa pantalla (React Router) |

## Datos
- Los datos de los archivos son **de ejemplo**: productos de perfumería, esencias, empleados, etc. En la app real salen de SQLite.
- Lo que está entre corchetes, como `[EMPRESA 1]`, `[NOMBRE]` o `[NIT]`, es contenido que configura cada empresa.
- `zeyTheme()` y la clase `t-morado`, `t-electrico`, etc. son el sistema de temas. En la app real, el tema se guarda en la tabla `configuracion`.

## Pantallas
| Archivo | Pantalla |
|---|---|
| `Login.dc.html` | Inicio de sesión y elección de empresa |
| `Main.dc.html` | Panel principal (estantes de líquido por categoría) |
| `Productos.dc.html` | Productos e inventario |
| `Venta.dc.html` | Vender (productos + pestaña Preparar fragancia) |
| `Fragancias.dc.html` | Configurar esencias, porcentajes, tamaños, precios y frascos |
| `Compras.dc.html` | Compras y proveedores |
| `Informes.dc.html` | Informes con gráficas interactivas |
| `Nomina.dc.html` | Nómina |
| `Ajustes.dc.html` | Apariencia (temas), Catálogo, Roles y usuarios, Empresa, Copias en Drive |
