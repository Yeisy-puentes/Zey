-- Zey · migración 004: datos de cada copia en Drive (nombre, tipo, si sigue en Drive).
ALTER TABLE copias_drive ADD COLUMN nombre TEXT;
ALTER TABLE copias_drive ADD COLUMN tipo TEXT DEFAULT 'base';
ALTER TABLE copias_drive ADD COLUMN borrada INTEGER DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_copias_fecha ON copias_drive(empresa_id, fecha);
