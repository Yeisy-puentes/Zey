-- Zey · migración 002: tipo de empresa (se ve al iniciar sesión) e índices para el panel.
ALTER TABLE empresas ADD COLUMN tipo TEXT DEFAULT 'Perfumería';
CREATE INDEX IF NOT EXISTS idx_ventas_fecha ON ventas(empresa_id, fecha);
CREATE INDEX IF NOT EXISTS idx_mov_fecha ON movimientos_inventario(empresa_id, id);
