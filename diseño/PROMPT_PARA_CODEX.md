Quiero construir **Zey**, una app de escritorio de inventario y ventas. La primera versión es para una perfumería; después se usará en varias empresas.

En la carpeta `diseño/` está el paquete completo del prototipo. **Léelo todo antes de proponer nada**, en este orden:
1. `diseño/LEEME_PRIMERO.md`
2. `diseño/docs/como-leer-el-prototipo.md`
3. `diseño/docs/especificacion-pantallas.md`
4. `diseño/docs/reglas-de-negocio.md`
5. `diseño/docs/modelo-datos.sql`
6. `diseño/tema/temas.css`
7. Los archivos de `diseño/prototipo/`, que tienen los estilos exactos. Si hay capturas en `diseño/capturas/`, míralas también.

## Tecnología
- Electron + React + Vite + TypeScript.
- SQLite local con `better-sqlite3`. La base se crea sola la primera vez que se abre la app.
- Empaquetado con `electron-builder`: `.exe` para Windows y `.dmg` para Mac.
- Código, nombres de pantallas y comentarios en español.
- Los colores van en variables CSS (`tema/temas.css`) para poder cambiar entre los 5 temas.
- Las fuentes Bricolage Grotesque y DM Sans van incluidas localmente para que funcionen sin internet.

## Objetivo visual
La app debe quedar **igual al prototipo**: mismos colores, tipografías, tamaños, bordes redondeados y animaciones. Eso incluye los tanques de líquido con olas, las tarjetas que entran animadas, el confeti al cobrar y las gráficas animadas. Reglas:
- En los temas oscuros no hay paneles blancos.
- No hay nada "en vivo" ni que se actualice solo. Las animaciones solo ocurren al entrar, al pasar el mouse o al hacer una acción.
- Hay que respetar `prefers-reduced-motion` y la accesibilidad: botones reales, etiquetas en los campos y contraste suficiente.

## Forma de trabajo
- Trabaja **por etapas**, según `docs/etapas.md`. Empieza **solo por la Etapa 1**.
- Antes de programar, muéstrame la estructura de carpetas que propones y espera mi aprobación.
- Al terminar cada paso, dime cómo ejecutar la app para probarla (`npm run dev`) y qué debo revisar.
- Si algo del prototipo no se puede hacer igual, explícame por qué y propón la alternativa más parecida.
