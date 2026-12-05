-- Zey · migración 009: márgenes de ganancia y kárdex completo.
-- 1) Margen (%) por categoría y por producto; si el producto no tiene, usa el de su categoría, y si no, el general.
-- 2) El kárdex acepta compras, anulaciones de compra y regalos (la tabla se rehace para ampliar los tipos).
-- 3) En empresas sin el módulo de Fragancias, el tipo "Esencias" queda oculto mientras no tenga productos.

ALTER TABLE categorias ADD COLUMN margen REAL;
ALTER TABLE productos ADD COLUMN margen REAL;

INSERT OR IGNORE INTO configuracion (empresa_id, clave, valor) SELECT id, 'margen_general', '50' FROM empresas;

-- ── Kárdex: más tipos de movimiento ──
CREATE TABLE movimientos_nueva (
  id INTEGER PRIMARY KEY, empresa_id INTEGER REFERENCES empresas(id), usuario_id INTEGER REFERENCES usuarios(id),
  tipo TEXT CHECK (tipo IN ('venta','entrada','salida','ajuste','devolucion','compra','anulacion_compra','regalo')),
  producto_id INTEGER, esencia_id INTEGER, frasco_id INTEGER, cantidad INTEGER NOT NULL, nota TEXT,
  fecha TEXT DEFAULT CURRENT_TIMESTAMP, costo_unitario INTEGER
);
INSERT INTO movimientos_nueva (id, empresa_id, usuario_id, tipo, producto_id, esencia_id, frasco_id, cantidad, nota, fecha, costo_unitario)
  SELECT id, empresa_id, usuario_id, tipo, producto_id, esencia_id, frasco_id, cantidad, nota, fecha, costo_unitario FROM movimientos_inventario;
DROP TABLE movimientos_inventario;
ALTER TABLE movimientos_nueva RENAME TO movimientos_inventario;
CREATE INDEX idx_mov_producto ON movimientos_inventario(producto_id);
CREATE INDEX idx_mov_fecha ON movimientos_inventario(empresa_id, id);
CREATE INDEX idx_mov_producto_fecha ON movimientos_inventario(producto_id, id);

-- ── Tipo "Esencias" oculto donde no se usa ──
UPDATE tipos_producto SET activo = 0
  WHERE clave = 'esencia'
    AND empresa_id IN (SELECT empresa_id FROM configuracion WHERE clave = 'modulo_fragancias' AND valor = '0')
    AND NOT EXISTS (SELECT 1 FROM productos p WHERE p.tipo_id = tipos_producto.id);
