-- Zey · migración 007: código de recuperación para quien administra (uno solo para todo el computador).
-- Se guarda solo su huella (scrypt); el código en sí se muestra una vez y lo guarda la persona.
CREATE TABLE recuperacion (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  codigo_hash TEXT NOT NULL,
  creado TEXT NOT NULL DEFAULT (datetime('now'))
);
