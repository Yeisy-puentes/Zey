# Etapas de construcción · Zey

Pensado para avanzar en ratos cortos. Cada etapa termina con algo que se puede abrir y probar.

## Etapa 1 · Base y lo esencial de la perfumería
1. Proyecto Electron + React + Vite + TypeScript, con la ventana, el encabezado, el menú y el fondo con manchas animadas.
2. `tema/temas.css` integrado, con el tema Morado vivo por defecto.
3. Base SQLite con las tablas de `modelo-datos.sql` y datos de ejemplo de la perfumería.
4. **Productos:** listar, buscar, filtrar, crear y editar, con el panel de detalle.
5. **Vender:** fichas, bandeja, medio de pago, cobrar con descuento de stock y confeti.
6. **Fragancias:** configuración completa (esencias, porcentajes, tamaños, precios y frascos) y la pestaña "Preparar fragancia" en Vender, con descuento automático de ml y frascos.

## Etapa 2 · Panel, temas y ajustes
7. **Panel principal:** estantes de líquido, ventas de hoy y movimientos.
8. **Ajustes:** los 5 temas, Catálogo (categorías, productos, promociones), Empresa (logo y datos) y Roles con permisos.
9. **Inicio de sesión** con usuarios y roles; el menú se filtra según los permisos.

## Etapa 3 · Informes y compras
10. **Informes:** las gráficas animadas del prototipo, con exportación a PDF y Excel.
11. **Compras y proveedores:** pedido sugerido y orden de compra en PDF.

## Etapa 4 · Drive e instalador
12. Copias en Google Drive: OAuth con la cuenta del cliente, copia manual y automática, y restaurar.
13. Instaladores con electron-builder y actualizaciones automáticas publicadas en GitHub Releases.

## Etapa 5 · Nómina y crecimiento
14. **Nómina:** empleados, comisiones desde las ventas, pagos e historial.
15. Más adelante: multiempresa completa, app para el celular (Flutter) y sincronización con Supabase.
