-- Zey · migración 006: multiempresa. Una persona puede entrar a varias empresas, con un rol distinto en cada una.
-- El acceso (y si está activo) es por empresa; la contraseña es una sola por persona.
CREATE TABLE accesos (
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  rol_id INTEGER REFERENCES roles(id),
  activo INTEGER DEFAULT 1,
  PRIMARY KEY (usuario_id, empresa_id)
);
CREATE INDEX IF NOT EXISTS idx_accesos_empresa ON accesos(empresa_id);

-- Los usuarios que ya existen conservan su acceso a su empresa, con el mismo rol.
INSERT INTO accesos (usuario_id, empresa_id, rol_id, activo)
  SELECT id, empresa_id, rol_id, activo FROM usuarios WHERE empresa_id IS NOT NULL;
