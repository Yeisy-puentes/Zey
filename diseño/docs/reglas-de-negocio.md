# Reglas de negocio · Zey

## Fragancias preparadas
- **Precio de venta** = `precios_fragancia[tamaño][porcentaje]` + `frasco.valor_extra`.
- **Esencia usada (ml)** = `redondear(tamaño_ml × porcentaje / 100)`. Ejemplo: 100 ml al 80 % = 80 ml de esencia.
- **Alcohol y fijador (ml)** = `tamaño_ml − esencia_ml`.
- **Costo aproximado** = `esencia_ml × costo_por_ml_esencia` + `alcohol_ml × costo_por_ml_alcohol` + `frasco.costo`. El costo por ml de alcohol es configurable; en el prototipo vale 40.
- **Ganancia** = precio − costo.
- **Validación antes de agregar a la bandeja:**
  - La esencia disponible debe alcanzar. Esencia disponible = ml en bodega − ml ya reservados en la bandeja.
  - Debe quedar al menos 1 frasco disponible del tipo elegido.
  - Si alguna de las dos no se cumple, mostrar un aviso y desactivar el botón.
- **Al cobrar** (todo dentro de una transacción SQLite):
  - Restar `esencia_ml × cantidad` de la esencia y `cantidad` del frasco.
  - Registrar los movimientos en `movimientos_inventario`.
- **Agregar un porcentaje nuevo:** se sugiere `precio = precio_último_porcentaje × (0.6 + 0.4 × nuevo / último)`, redondeado a mil. Después se ajusta a mano.
- **Agregar un tamaño nuevo:** se sugiere `precio = precio_100ml × (0.35 + 0.65 × nuevo / 100)`, redondeado a mil.

## Productos y stock
- **Estado según la proporción** stock / stock_mínimo (o capacidad): menos de 0.25 → crítico o agotado (coral), menos de 0.5 → bajo (mango), en otro caso → disponible (menta).
- **Agotado** = existencias 0. Una ficha agotada no se puede tocar en Vender.
- Cada venta, compra o ajuste queda en `movimientos_inventario`, con usuario y fecha.

## Compras
- **Cantidad sugerida** = `stock_minimo − existencias` (solo si es mayor que 0).
- **Costo de la orden** = Σ cantidad × costo.

## Nómina (control interno)
- **Salario del período:** en quincena = salario mensual × 0.5; en mes = salario mensual.
- **Comisión** = ventas del empleado en el período × porcentaje de comisión. Las ventas se toman de `ventas.usuario_id`.
- **Deducciones del empleado:** salud 4 % + pensión 4 % sobre el salario del período.
- **Neto** = salario del período + comisión − deducciones.
- El auxilio de transporte y otros conceptos deben ser **configurables**, porque sus valores cambian cada año.
- La nómina electrónica ante la DIAN requiere un proveedor autorizado. Zey solo lleva el control interno y exporta los datos a Excel.

## Roles y permisos
- **Permisos:** vender, ver_productos, editar_productos, compras, informes, nomina, ajustes, anular_ventas, preparar_fragancias.
- **Roles iniciales:**
  - Administrador: todos los permisos.
  - Vendedor: vender, ver_productos y preparar_fragancias.
  - Bodega: ver y editar productos, y compras.
  - Contador: informes y nómina.
- Se pueden crear roles nuevos. El menú solo muestra las secciones que el rol permite.

## Multiempresa
- Todas las tablas de negocio llevan `empresa_id`.
- Al abrir la app por primera vez aparece un asistente: nombre de la empresa, logo, categorías, primer usuario administrador y tema.

## Copias en Google Drive
- Se sube una copia del archivo SQLite y de los informes a la cuenta de Google **del cliente**, en la carpeta `Zey/<Empresa>/`, usando OAuth y la API de Drive.
- **Frecuencia configurable:** cada hora, al cerrar caja o diaria. Se conservan las copias de 30 días, 90 días o todas.
- **Restaurar:** se descarga la copia elegida y se reemplaza la base local, después de pedir confirmación.
- Drive es solo para copias. Para varios equipos conectados (etapa futura) se usará Supabase.
