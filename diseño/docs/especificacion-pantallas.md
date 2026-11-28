# Especificación de pantallas · Zey

## Elementos comunes
- **Fondo:** color del tema (`--bg`) con 3 manchas de color difuminadas que se mueven despacio (animación `drift`, de 18 a 26 s).
- **Encabezado:**
  - Logo Z, que se dibuja al abrir, y el nombre **Zey**.
  - Menú en forma de píldoras: Panel, Productos, Vender, Fragancias, Compras, Informes, Nómina, Ajustes. La sección activa va en mango `#FFB627` con texto oscuro.
  - Indicador de sincronización con Drive.
  - Selector de empresa activa.
- **Tarjetas:** fondo `--card`, borde `rgba(--ov,.08)`, radio de 18 a 26 px. Entran con la animación `rise` en cascada (50 a 110 ms entre una y otra). Las que tienen la clase `lift` se elevan 5 px al pasar el mouse.
- **Estados:** menta `#2EE6A8` = bien (50 % o más del mínimo), mango `#FFB627` = stock bajo (25 % a 49 %), coral `#FF6B6B` = agotado o crítico (menos de 25 %).
- **Tipografías:** títulos en Bricolage Grotesque 800, con espaciado entre letras de -0.035em; texto en DM Sans.

## 1. Inicio de sesión
- A la izquierda: titular grande y 5 frascos de líquido animados.
- A la derecha: tarjeta con dos pasos, "1. Elige la empresa" (la elegida queda marcada en menta) y "2. Usuario y contraseña". Debajo, el botón "Entrar a [empresa]".

## 2. Panel principal
- Saludo con un mensaje que cambia, y chip de alertas de productos agotados, que late.
- **Cinta de noticias** (ticker) con los últimos movimientos.
- **Estantes de líquido por categoría:** cada categoría tiene su color, se llena al porcentaje del stock con dos olas giratorias superpuestas y burbujas, y muestra el porcentaje grande. Al tocar un estante, abajo aparecen sus productos con barras de stock que brillan.
- **Tarjeta mango "Ventas de hoy":** contador que sube y línea que se dibuja sola.
- Lista de movimientos recientes.

## 3. Productos
- Buscador y filtros: Todos, Disponibles, Stock bajo, Agotados.
- Lista de filas, cada una con: ícono de frasco del color de su categoría, nombre, código, precio, barra de stock, y lote y vencimiento.
- **Panel de detalle:** tanque con olas que muestra las unidades, mínimo, precio, fecha de vencimiento, formulario de movimiento (entrada, salida, ajuste o devolución) e historial.
- Botones "Importar desde Excel" y "+ Nuevo producto".

## 4. Vender
- **Pestaña "Productos":**
  - Buscador o lector de código de barras, y filtros por categoría. Las categorías se generan solas a partir del catálogo.
  - Fichas de producto con un frasco que flota, barra de stock y contador verde cuando el producto está en la bandeja.
- **Pestaña "Preparar fragancia":**
  - Se eligen 1. Esencia, 2. Porcentaje, 3. Tamaño y 4. Frasco.
  - Vista previa del frasco: cambia de forma según el tipo, de alto según el tamaño, de color según la esencia, y su intensidad según el porcentaje.
  - Se muestra la esencia que usa, lo que quedará en bodega y los frascos disponibles.
  - Si la esencia o los frascos no alcanzan, aparece un aviso y el botón se desactiva.
  - El precio sale automático.
- **Bandeja:**
  - Líneas con botones + y −, para productos y fragancias preparadas.
  - Total grande, medio de pago (Efectivo, Tarjeta o Nequi) y botón "Cobrar".
- **Al cobrar:**
  - Cae confeti y aparece un diálogo de confirmación.
  - El diálogo dice qué se descontó del inventario, por ejemplo "Se descontaron 30 ml de Vainilla oriental y 2 frascos clásico".

## 5. Fragancias (configuración)
- **Esencias:** tarjetas con color, familia, costo por ml y ml en bodega, con barra de estado. Botón "+ Nueva esencia".
- **Tabla de precios:** filas de tamaños y columnas de porcentajes, editable celda por celda. Se pueden agregar porcentajes (por ejemplo 80 %) y tamaños (por ejemplo 15 ml); al agregarlos, la app sugiere un precio proporcional.
- **Frascos:** con forma, lo que suma al precio, costo y stock. El botón "+ Nuevo frasco" abre un diálogo con nombre, forma (clásico, atomizador, facetado, trapecio de lujo o redondo), costo, lo que suma al precio y stock, con vista previa de la forma.
- **Simulador "Así queda":** frasco lleno, ml de esencia y de alcohol, costo, ganancia y precio de venta.

## 6. Compras y proveedores
- Tarjetas de proveedores de colores.
- **Pedido sugerido**, calculado así: cantidad = stock mínimo − stock actual. Cada producto se puede marcar o desmarcar, y el costo total se ajusta.
- El botón "Generar orden de compra" crea la orden en PDF, la guarda en Drive y deja la opción de enviarla por WhatsApp.
- Órdenes en curso con su barra de progreso: Pedida, En camino, Recibida.

## 7. Informes
- Períodos: Hoy, Semana, Mes y Año.
- 8 tipos de informe: Ventas, Inventario valorizado, Más vendidos, Sin movimiento, Vencimientos, Compras, Utilidad y Por usuario.
- **Gráfica principal:**
  - Barras que crecen en cascada con un pequeño rebote, y modos Barras, Línea y Área.
  - Globo con el valor y la variación al pasar el mouse.
  - Opción para comparar con el período anterior (barras punteadas).
  - El color de acento cambia según el informe.
- **Ventas por categoría:** anillo que se dibuja al entrar. Al pasar el mouse por un segmento, este se agranda y en el centro aparece su porcentaje.
- **Más vendidos:** ranking con barras animadas.
- **Frases de análisis** que se resaltan una por una.
- Exportar a PDF, Excel o Drive, con opción de enviar automáticamente a Drive cada lunes.

## 8. Nómina
- Períodos: 1ª quincena, 2ª quincena y Mes completo.
- **Resumen:** total neto, comisiones y un anillo con los empleados pagados.
- **Tarjeta por empleado:** salario del período, comisión, salud y pensión (8 %), neto y barra de composición.
  - Botón "Registrar pago", con selector de medio de pago. Al usarlo, el estado pasa a "Pagado" con un chulo animado.
- Historial de pagos, "Exportar a Excel" y diálogo para crear un nuevo empleado.

## 9. Ajustes
- **Apariencia:** 5 tarjetas de tema con vista previa. El tema elegido cambia toda la app con una transición suave.
- **Catálogo:**
  - Categorías: se crean y se borran, y alimentan los filtros.
  - Productos: nombre, categoría, precio y existencias.
  - Promociones, regalos y combos: nombre, qué incluye y precio.
- **Roles y usuarios:**
  - Roles personalizables con 9 permisos.
  - Usuarios con selector de rol.
- **Empresa:** logo, nombre (con vista previa del recibo), NIT, dirección, teléfono, mensaje del recibo e impresora. Abajo, la lista de otras empresas.
- **Copias en Drive:**
  - Estado de la conexión y botón "Hacer copia ahora", con barra de progreso.
  - Opciones de frecuencia, de qué se sube y de cuánto tiempo se guardan las copias.
  - Historial de copias, con opción de restaurar.
