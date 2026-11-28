-- Zey · migración 003: proveedor de cada producto, costo guardado en cada venta (para el informe de utilidad)
-- e índices para informes y compras.
ALTER TABLE productos ADD COLUMN proveedor_id INTEGER REFERENCES proveedores(id);
ALTER TABLE detalle_venta ADD COLUMN costo_unitario INTEGER;
CREATE INDEX IF NOT EXISTS idx_detalle_venta ON detalle_venta(venta_id);
CREATE INDEX IF NOT EXISTS idx_ordenes_fecha ON ordenes_compra(empresa_id, fecha);
CREATE INDEX IF NOT EXISTS idx_productos_proveedor ON productos(proveedor_id);
