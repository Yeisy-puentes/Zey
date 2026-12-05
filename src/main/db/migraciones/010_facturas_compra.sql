-- Zey · migración 010: facturas de compra enlazadas al inventario.
-- Una factura nace como borrador (se puede corregir), se confirma (suma el stock una sola vez y actualiza el costo
-- con promedio ponderado) y, si hace falta, se anula (revierte stock y costo y queda quién la anuló).
-- Cada línea guarda cómo estaban el stock y el costo antes de confirmar, para poder revertir con exactitud.

CREATE TABLE facturas_compra (
  id INTEGER PRIMARY KEY,
  empresa_id INTEGER NOT NULL REFERENCES empresas(id),
  proveedor_id INTEGER NOT NULL REFERENCES proveedores(id),
  numero TEXT NOT NULL DEFAULT '',
  fecha TEXT NOT NULL,                         -- AAAA-MM-DD, la fecha de la factura (hora local)
  flete INTEGER NOT NULL DEFAULT 0 CHECK (flete >= 0),
  otros_costos INTEGER NOT NULL DEFAULT 0 CHECK (otros_costos >= 0),
  iva INTEGER NOT NULL DEFAULT 0 CHECK (iva >= 0),
  reparto TEXT NOT NULL DEFAULT 'valor' CHECK (reparto IN ('valor', 'cantidad')),
  iva_no_descontable INTEGER NOT NULL DEFAULT 0, -- cómo estaba el ajuste al confirmar (1 = el IVA suma al costo)
  observaciones TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'confirmada', 'anulada')),
  subtotal INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  orden_id INTEGER REFERENCES ordenes_compra(id),
  creada_por INTEGER REFERENCES usuarios(id),
  creada_en TEXT DEFAULT CURRENT_TIMESTAMP,
  confirmada_por INTEGER REFERENCES usuarios(id),
  confirmada_en TEXT,
  anulada_por INTEGER REFERENCES usuarios(id),
  anulada_en TEXT,
  motivo_anulacion TEXT
);
CREATE INDEX idx_facturas_fecha ON facturas_compra(empresa_id, fecha);
CREATE INDEX idx_facturas_proveedor ON facturas_compra(proveedor_id);
-- Sin facturas repetidas: mismo proveedor + mismo número (sin contar las anuladas ni los borradores sin número).
CREATE UNIQUE INDEX idx_factura_unica ON facturas_compra(empresa_id, proveedor_id, lower(trim(numero)))
  WHERE estado <> 'anulada' AND trim(numero) <> '';

CREATE TABLE detalle_factura (
  id INTEGER PRIMARY KEY,
  factura_id INTEGER NOT NULL REFERENCES facturas_compra(id) ON DELETE CASCADE,
  producto_id INTEGER NOT NULL REFERENCES productos(id),
  cantidad INTEGER NOT NULL CHECK (cantidad > 0),
  subtotal INTEGER NOT NULL CHECK (subtotal > 0),  -- cantidad × precio unitario, en pesos
  parte_costos INTEGER NOT NULL DEFAULT 0,          -- su parte del flete y otros costos
  parte_iva INTEGER NOT NULL DEFAULT 0,             -- su parte del IVA
  costo_unitario INTEGER,                           -- costo real por unidad (o por ml)
  stock_anterior INTEGER,
  costo_anterior INTEGER,
  costo_nuevo INTEGER
);
CREATE INDEX idx_detalle_factura ON detalle_factura(factura_id);
CREATE INDEX idx_detalle_factura_producto ON detalle_factura(producto_id);

-- Una orden de compra recibida se convierte en factura (borrador): el stock entra al confirmar la factura.
ALTER TABLE ordenes_compra ADD COLUMN factura_id INTEGER REFERENCES facturas_compra(id);

INSERT OR IGNORE INTO configuracion (empresa_id, clave, valor) SELECT id, 'iva_compras_no_descontable', '0' FROM empresas;
