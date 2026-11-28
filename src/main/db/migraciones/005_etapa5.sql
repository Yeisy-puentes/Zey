-- Zey · migración 005: nómina. Cada pago guarda el auxilio y quién lo registró; un empleado no se paga dos veces el mismo período.
ALTER TABLE pagos_nomina ADD COLUMN auxilio INTEGER DEFAULT 0;
ALTER TABLE pagos_nomina ADD COLUMN ventas INTEGER DEFAULT 0;
ALTER TABLE pagos_nomina ADD COLUMN usuario_id INTEGER REFERENCES usuarios(id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_pago_unico ON pagos_nomina(empleado_id, periodo);
CREATE INDEX IF NOT EXISTS idx_ventas_usuario ON ventas(usuario_id, fecha);
