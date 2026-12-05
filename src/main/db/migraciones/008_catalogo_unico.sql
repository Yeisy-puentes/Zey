-- Zey · migración 008: un solo catálogo de inventario.
-- 1) Unidades de medida y tipos de producto configurables por empresa (con valores por defecto).
-- 2) Cada esencia y cada frasco pasa a ser también un producto: el stock y el costo viven solo en `productos`.
--    `esencias` y `frascos` conservan lo propio de la perfumería (familia, color, capacidad, forma, valor extra)
--    y quedan enlazadas con `producto_id`.
-- 3) El kárdex (movimientos_inventario) guarda el costo unitario y todo movimiento apunta a un producto.
-- 4) El módulo de Fragancias queda encendido en las empresas que ya lo usan.

-- ── 1. Unidades y tipos ──
CREATE TABLE unidades (
  id INTEGER PRIMARY KEY,
  empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL,
  abreviatura TEXT NOT NULL,
  clave TEXT,                 -- 'und' y 'ml' las usa el sistema (no se pueden borrar); las demás son libres
  activo INTEGER DEFAULT 1,
  UNIQUE (empresa_id, abreviatura)
);
CREATE TABLE tipos_producto (
  id INTEGER PRIMARY KEY,
  empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL,
  clave TEXT,                 -- 'terminado', 'esencia', 'envase', 'insumo' los usa el sistema; los demás son libres
  unidad_id INTEGER REFERENCES unidades(id),  -- unidad sugerida al crear un producto de este tipo
  se_vende INTEGER DEFAULT 0, -- 1 = aparece en Vender y en los estantes del Panel
  orden INTEGER DEFAULT 0,
  activo INTEGER DEFAULT 1,
  UNIQUE (empresa_id, nombre)
);

INSERT INTO unidades (empresa_id, nombre, abreviatura, clave) SELECT id, 'Unidad', 'und', 'und' FROM empresas;
INSERT INTO unidades (empresa_id, nombre, abreviatura, clave) SELECT id, 'Mililitro', 'ml', 'ml' FROM empresas;

INSERT INTO tipos_producto (empresa_id, nombre, clave, unidad_id, se_vende, orden)
  SELECT e.id, 'Productos terminados', 'terminado', (SELECT u.id FROM unidades u WHERE u.empresa_id = e.id AND u.clave = 'und'), 1, 1 FROM empresas e;
INSERT INTO tipos_producto (empresa_id, nombre, clave, unidad_id, se_vende, orden)
  SELECT e.id, 'Esencias', 'esencia', (SELECT u.id FROM unidades u WHERE u.empresa_id = e.id AND u.clave = 'ml'), 0, 2 FROM empresas e;
INSERT INTO tipos_producto (empresa_id, nombre, clave, unidad_id, se_vende, orden)
  SELECT e.id, 'Envases', 'envase', (SELECT u.id FROM unidades u WHERE u.empresa_id = e.id AND u.clave = 'und'), 0, 3 FROM empresas e;
INSERT INTO tipos_producto (empresa_id, nombre, clave, unidad_id, se_vende, orden)
  SELECT e.id, 'Otros insumos', 'insumo', (SELECT u.id FROM unidades u WHERE u.empresa_id = e.id AND u.clave = 'und'), 0, 4 FROM empresas e;

-- ── 2. Productos: tipo y unidad ──
ALTER TABLE productos ADD COLUMN tipo_id INTEGER REFERENCES tipos_producto(id);
ALTER TABLE productos ADD COLUMN unidad_id INTEGER REFERENCES unidades(id);
CREATE INDEX IF NOT EXISTS idx_productos_tipo ON productos(empresa_id, tipo_id);

-- Todo lo que ya estaba en `productos` es producto terminado, por unidad.
UPDATE productos SET
  tipo_id = (SELECT t.id FROM tipos_producto t WHERE t.empresa_id = productos.empresa_id AND t.clave = 'terminado'),
  unidad_id = (SELECT u.id FROM unidades u WHERE u.empresa_id = productos.empresa_id AND u.clave = 'und');

ALTER TABLE esencias ADD COLUMN producto_id INTEGER REFERENCES productos(id);
ALTER TABLE frascos ADD COLUMN producto_id INTEGER REFERENCES productos(id);

-- Columna temporal para enlazar cada fila nueva con su esencia o frasco de origen (se borra al final).
ALTER TABLE productos ADD COLUMN _origen TEXT;

INSERT INTO productos (empresa_id, nombre, precio, costo, existencias, stock_minimo, tipo_id, unidad_id, _origen)
  SELECT e.empresa_id, e.nombre, 0, COALESCE(e.costo_por_ml, 0), COALESCE(e.ml_en_bodega, 0), 0,
    (SELECT t.id FROM tipos_producto t WHERE t.empresa_id = e.empresa_id AND t.clave = 'esencia'),
    (SELECT u.id FROM unidades u WHERE u.empresa_id = e.empresa_id AND u.clave = 'ml'),
    'esencia:' || e.id
  FROM esencias e ORDER BY e.id;

INSERT INTO productos (empresa_id, nombre, precio, costo, existencias, stock_minimo, tipo_id, unidad_id, _origen)
  SELECT f.empresa_id, f.nombre, 0, COALESCE(f.costo, 0), COALESCE(f.stock, 0), 0,
    (SELECT t.id FROM tipos_producto t WHERE t.empresa_id = f.empresa_id AND t.clave = 'envase'),
    (SELECT u.id FROM unidades u WHERE u.empresa_id = f.empresa_id AND u.clave = 'und'),
    'frasco:' || f.id
  FROM frascos f ORDER BY f.id;

UPDATE esencias SET producto_id = (SELECT p.id FROM productos p WHERE p._origen = 'esencia:' || esencias.id);
UPDATE frascos SET producto_id = (SELECT p.id FROM productos p WHERE p._origen = 'frasco:' || frascos.id);

ALTER TABLE productos DROP COLUMN _origen;
CREATE UNIQUE INDEX IF NOT EXISTS idx_esencias_producto ON esencias(producto_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_frascos_producto ON frascos(producto_id);

-- El stock y el costo ya no se guardan en esencias y frascos: así nunca hay dos cifras distintas.
ALTER TABLE esencias DROP COLUMN ml_en_bodega;
ALTER TABLE esencias DROP COLUMN costo_por_ml;
ALTER TABLE frascos DROP COLUMN stock;
ALTER TABLE frascos DROP COLUMN costo;

-- ── 3. Kárdex ──
ALTER TABLE movimientos_inventario ADD COLUMN costo_unitario INTEGER;
UPDATE movimientos_inventario SET producto_id = (SELECT e.producto_id FROM esencias e WHERE e.id = movimientos_inventario.esencia_id)
  WHERE producto_id IS NULL AND esencia_id IS NOT NULL;
UPDATE movimientos_inventario SET producto_id = (SELECT f.producto_id FROM frascos f WHERE f.id = movimientos_inventario.frasco_id)
  WHERE producto_id IS NULL AND frasco_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_mov_producto_fecha ON movimientos_inventario(producto_id, id);

-- ── 4. Módulo de Fragancias: encendido si la empresa es perfumería o ya tiene esencias ──
INSERT OR REPLACE INTO configuracion (empresa_id, clave, valor)
  SELECT e.id, 'modulo_fragancias',
    CASE WHEN e.tipo LIKE 'Perfum%' OR EXISTS (SELECT 1 FROM esencias s WHERE s.empresa_id = e.id) THEN '1' ELSE '0' END
  FROM empresas e;
