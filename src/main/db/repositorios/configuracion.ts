// Configuración por empresa (tema, costo del alcohol, etc.) y datos de la empresa activa.
import type Database from 'better-sqlite3'
import type { Empresa } from '@compartido/tipos'

/** Claves que la interfaz puede leer y cambiar. */
export const CLAVES_PERMITIDAS = ['tema', 'costo_ml_alcohol'] as const
export type ClaveConfiguracion = (typeof CLAVES_PERMITIDAS)[number]

export function leerConfiguracion(db: Database.Database, empresaId: number, clave: string): string | null {
  const fila = db.prepare('SELECT valor FROM configuracion WHERE empresa_id = ? AND clave = ?').get(empresaId, clave) as { valor: string } | undefined
  return fila ? fila.valor : null
}

export function guardarConfiguracion(db: Database.Database, empresaId: number, clave: string, valor: string): void {
  if (!(CLAVES_PERMITIDAS as readonly string[]).includes(clave)) throw new Error(`No se puede cambiar "${clave}".`)
  db.prepare(`INSERT INTO configuracion (empresa_id, clave, valor) VALUES (?, ?, ?)
    ON CONFLICT (empresa_id, clave) DO UPDATE SET valor = excluded.valor`).run(empresaId, clave, valor)
}

export function obtenerEmpresa(db: Database.Database, empresaId: number): Empresa {
  return db.prepare('SELECT id, nombre FROM empresas WHERE id = ?').get(empresaId) as Empresa
}
