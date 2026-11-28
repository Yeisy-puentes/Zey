# Zey · Paquete para Codex

**Zey** es una app de escritorio de inventario y ventas. La primera versión es para una **perfumería**; después servirá para varias empresas.
Esta carpeta trae todo lo necesario para construirla **igual al prototipo**.

## Qué hay en la carpeta

| Carpeta / archivo | Para qué sirve |
|---|---|
| `PROMPT_PARA_CODEX.md` | El mensaje que se pega en Codex para empezar. |
| `docs/especificacion-pantallas.md` | Qué tiene y cómo se comporta cada una de las 9 pantallas. |
| `docs/reglas-de-negocio.md` | Cálculos: precio de fragancias, descuento de esencia, nómina, comisiones, roles. |
| `docs/modelo-datos.sql` | Tablas de la base de datos SQLite. |
| `docs/etapas.md` | Orden recomendado para construirla por partes. |
| `docs/como-leer-el-prototipo.md` | Cómo interpretar los archivos `.dc.html`. |
| `tema/temas.css` | Los 5 temas (variables de color), colores de estado y todas las animaciones. |
| `prototipo/*.dc.html` | Código fuente de las 9 pantallas del prototipo (estilos exactos y lógica). |
| `assets/logo-zey.svg` | Logo provisional (Z en zigzag azul→menta). |

## Antes de empezar (Yeisy)

1. Descarga de Canva el logo que elegiste como **PNG** y guárdalo en `assets/logo-zey.png`.
2. Opcional pero muy útil: toma una **captura** de cada pantalla del prototipo y guárdalas en `capturas/` (ej. `capturas/vender.png`). Codex puede mirar imágenes como guía.
3. Crea la carpeta del proyecto en tu Mac, copia esta carpeta adentro como `diseño/` y ábrela con Codex.
4. Pega el contenido de `PROMPT_PARA_CODEX.md`.

## Tipografías (gratis, Google Fonts)

- **Bricolage Grotesque** (600 y 800): títulos y números grandes.
- **DM Sans** (400, 500, 600 y 700): texto general.

En una app de escritorio, lo mejor es descargarlas e incluirlas en el proyecto para que funcionen sin internet.
