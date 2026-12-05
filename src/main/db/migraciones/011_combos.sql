-- Zey · migración 011: combos, promociones y regalos con lo que incluyen de verdad.
-- 1) combo_items: cada promoción lista sus productos (con cantidad) y sus "fragancias a preparar"
--    (el olor, el frasco y el porcentaje o los ml se eligen al vender).
-- 2) venta_componentes: lo que descontó del inventario cada combo vendido, con su costo, para anularlo exacto.
-- Las promociones antiguas que solo tienen texto en "incluye" quedan "por rearmar" (se ven en Ajustes · Catálogo).

CREATE TABLE combo_items (
  id INTEGER PRIMARY KEY,
  promocion_id INTEGER NOT NULL REFERENCES promociones(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('producto', 'fragancia')),
  producto_id INTEGER REFERENCES productos(id),      -- solo en 'producto'
  cantidad INTEGER NOT NULL DEFAULT 1 CHECK (cantidad > 0),
  tamano_ml INTEGER,                                 -- 'fragancia': tamaño fijo opcional (si no, se elige al vender)
  nombre TEXT NOT NULL DEFAULT '',                   -- 'fragancia': cómo se muestra (ej. "Perfume 50 ml")
  orden INTEGER NOT NULL DEFAULT 0,
  CHECK ((tipo = 'producto' AND producto_id IS NOT NULL) OR (tipo = 'fragancia' AND producto_id IS NULL))
);
CREATE INDEX idx_combo_items ON combo_items(promocion_id);

CREATE TABLE venta_componentes (
  id INTEGER PRIMARY KEY,
  detalle_id INTEGER NOT NULL REFERENCES detalle_venta(id),
  producto_id INTEGER NOT NULL REFERENCES productos(id),
  cantidad INTEGER NOT NULL CHECK (cantidad > 0),    -- total descontado (ya multiplicado por los combos vendidos)
  costo_unitario INTEGER NOT NULL DEFAULT 0,
  esencia_id INTEGER REFERENCES esencias(id),
  frasco_id INTEGER REFERENCES frascos(id),
  descripcion TEXT NOT NULL DEFAULT ''
);
CREATE INDEX idx_venta_componentes ON venta_componentes(detalle_id);
