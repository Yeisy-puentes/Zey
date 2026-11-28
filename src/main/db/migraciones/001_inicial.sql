-- Zey · migración 001: modelo inicial (basado en diseño/docs/modelo-datos.sql)
-- Todo el dinero se guarda en pesos enteros (INTEGER) para evitar errores de decimales.
-- Los mililitros de esencia también son enteros (la regla de negocio los redondea).

CREATE TABLE empresas (
  id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, nit TEXT, direccion TEXT, telefono TEXT,
  logo_ruta TEXT, mensaje_recibo TEXT, moneda TEXT DEFAULT 'COP', creada_en TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE configuracion (            -- tema, impresora, Drive, costo alcohol, etc.
  empresa_id INTEGER REFERENCES empresas(id), clave TEXT, valor TEXT, PRIMARY KEY (empresa_id, clave)
);

-- Usuarios, roles y permisos
CREATE TABLE roles (id INTEGER PRIMARY KEY, empresa_id INTEGER REFERENCES empresas(id), nombre TEXT NOT NULL);
CREATE TABLE permisos_rol (rol_id INTEGER REFERENCES roles(id) ON DELETE CASCADE, permiso TEXT, PRIMARY KEY (rol_id, permiso));
CREATE TABLE usuarios (
  id INTEGER PRIMARY KEY, empresa_id INTEGER REFERENCES empresas(id), rol_id INTEGER REFERENCES roles(id),
  nombre TEXT NOT NULL, usuario TEXT UNIQUE NOT NULL, clave_hash TEXT NOT NULL, activo INTEGER DEFAULT 1
);

-- Catálogo
CREATE TABLE categorias (id INTEGER PRIMARY KEY, empresa_id INTEGER REFERENCES empresas(id), nombre TEXT NOT NULL, color TEXT);
CREATE TABLE productos (
  id INTEGER PRIMARY KEY, empresa_id INTEGER REFERENCES empresas(id), categoria_id INTEGER REFERENCES categorias(id),
  codigo TEXT, codigo_barras TEXT, nombre TEXT NOT NULL,
  precio INTEGER NOT NULL CHECK (precio >= 0), costo INTEGER DEFAULT 0 CHECK (costo >= 0),
  existencias INTEGER DEFAULT 0 CHECK (existencias >= 0), stock_minimo INTEGER DEFAULT 0 CHECK (stock_minimo >= 0),
  lote TEXT, vence TEXT, activo INTEGER DEFAULT 1
);
CREATE INDEX idx_productos_empresa ON productos(empresa_id);
CREATE TABLE promociones (
  id INTEGER PRIMARY KEY, empresa_id INTEGER REFERENCES empresas(id), tipo TEXT CHECK (tipo IN ('Promoción','Regalo','Combo')),
  nombre TEXT NOT NULL, incluye TEXT, precio INTEGER, desde TEXT, hasta TEXT, activa INTEGER DEFAULT 1
);

-- Fragancias preparadas
CREATE TABLE esencias (
  id INTEGER PRIMARY KEY, empresa_id INTEGER REFERENCES empresas(id), nombre TEXT NOT NULL, familia TEXT,
  color TEXT, ml_en_bodega INTEGER DEFAULT 0 CHECK (ml_en_bodega >= 0), capacidad_ml INTEGER DEFAULT 1000,
  costo_por_ml INTEGER DEFAULT 0
);
CREATE TABLE porcentajes (
  id INTEGER PRIMARY KEY, empresa_id INTEGER REFERENCES empresas(id), valor INTEGER NOT NULL CHECK (valor BETWEEN 1 AND 100), nombre TEXT,
  UNIQUE (empresa_id, valor)
);
CREATE TABLE tamanos (
  id INTEGER PRIMARY KEY, empresa_id INTEGER REFERENCES empresas(id), ml INTEGER NOT NULL CHECK (ml > 0),
  UNIQUE (empresa_id, ml)
);
CREATE TABLE precios_fragancia (
  tamano_id INTEGER REFERENCES tamanos(id) ON DELETE CASCADE, porcentaje_id INTEGER REFERENCES porcentajes(id) ON DELETE CASCADE,
  precio INTEGER NOT NULL CHECK (precio >= 0),
  PRIMARY KEY (tamano_id, porcentaje_id)
);
CREATE TABLE frascos (
  id INTEGER PRIMARY KEY, empresa_id INTEGER REFERENCES empresas(id), nombre TEXT NOT NULL,
  forma TEXT CHECK (forma IN ('clasico','atomizador','facetado','lujo','redondo')),
  costo INTEGER DEFAULT 0, valor_extra INTEGER DEFAULT 0, stock INTEGER DEFAULT 0 CHECK (stock >= 0)
);

-- Ventas
CREATE TABLE ventas (
  id INTEGER PRIMARY KEY, empresa_id INTEGER REFERENCES empresas(id), usuario_id INTEGER REFERENCES usuarios(id),
  cliente TEXT DEFAULT 'Cliente general', medio_pago TEXT CHECK (medio_pago IN ('Efectivo','Tarjeta','Nequi')),
  total INTEGER NOT NULL, fecha TEXT DEFAULT CURRENT_TIMESTAMP, anulada INTEGER DEFAULT 0
);
CREATE TABLE detalle_venta (
  id INTEGER PRIMARY KEY, venta_id INTEGER REFERENCES ventas(id),
  tipo TEXT CHECK (tipo IN ('producto','fragancia','promocion')),
  producto_id INTEGER REFERENCES productos(id), promocion_id INTEGER REFERENCES promociones(id),
  esencia_id INTEGER REFERENCES esencias(id), porcentaje INTEGER, tamano_ml INTEGER, frasco_id INTEGER REFERENCES frascos(id),
  esencia_ml_usada INTEGER, descripcion TEXT, cantidad INTEGER NOT NULL, precio_unitario INTEGER NOT NULL
);
CREATE TABLE movimientos_inventario (
  id INTEGER PRIMARY KEY, empresa_id INTEGER REFERENCES empresas(id), usuario_id INTEGER REFERENCES usuarios(id),
  tipo TEXT CHECK (tipo IN ('venta','entrada','salida','ajuste','devolucion')),
  producto_id INTEGER, esencia_id INTEGER, frasco_id INTEGER, cantidad INTEGER NOT NULL, nota TEXT, fecha TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_mov_producto ON movimientos_inventario(producto_id);

-- Compras
CREATE TABLE proveedores (id INTEGER PRIMARY KEY, empresa_id INTEGER REFERENCES empresas(id), nombre TEXT NOT NULL, contacto TEXT, telefono TEXT, dias_entrega INTEGER);
CREATE TABLE ordenes_compra (
  id INTEGER PRIMARY KEY, empresa_id INTEGER REFERENCES empresas(id), proveedor_id INTEGER REFERENCES proveedores(id),
  codigo TEXT, estado TEXT CHECK (estado IN ('Pedida','En camino','Recibida')), total INTEGER, fecha TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE detalle_orden (id INTEGER PRIMARY KEY, orden_id INTEGER REFERENCES ordenes_compra(id), producto_id INTEGER, esencia_id INTEGER, frasco_id INTEGER, cantidad INTEGER, costo INTEGER);

-- Nómina
CREATE TABLE empleados (
  id INTEGER PRIMARY KEY, empresa_id INTEGER REFERENCES empresas(id), usuario_id INTEGER REFERENCES usuarios(id),
  nombre TEXT NOT NULL, cargo TEXT, salario_mensual INTEGER NOT NULL, comision_pct REAL DEFAULT 0, activo INTEGER DEFAULT 1
);
CREATE TABLE pagos_nomina (
  id INTEGER PRIMARY KEY, empleado_id INTEGER REFERENCES empleados(id), periodo TEXT,
  salario INTEGER, comision INTEGER, deducciones INTEGER, neto INTEGER, medio_pago TEXT, fecha TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Copias
CREATE TABLE copias_drive (id INTEGER PRIMARY KEY, empresa_id INTEGER REFERENCES empresas(id), archivo_drive_id TEXT, tamano_bytes INTEGER, fecha TEXT DEFAULT CURRENT_TIMESTAMP);
