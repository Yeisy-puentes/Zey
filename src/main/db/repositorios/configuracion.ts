// Configuración por empresa (tema, costo del alcohol, impresora, copias en Drive, etc.).
import type Database from 'better-sqlite3'

/** Claves que la interfaz puede leer y cambiar. Los datos de la cuenta de Google no están aquí: solo los maneja el proceso principal. */
export const CLAVES_PERMITIDAS = [
  'tema', 'costo_ml_alcohol', 'impresora',
  'drive_frecuencia', 'drive_contenido', 'drive_retencion', 'informe_lunes',
  'nomina_salud_pct', 'nomina_pension_pct', 'nomina_auxilio', 'nomina_tope_auxilio',
  'iva_compras_no_descontable', 'iva_ventas'
] as const
export type ClaveConfiguracion = (typeof CLAVES_PERMITIDAS)[number]

export function leerConfiguracion(db: Database.Database, empresaId: number, clave: string): string | null {
  const fila = db.prepare('SELECT valor FROM configuracion WHERE empresa_id = ? AND clave = ?').get(empresaId, clave) as { valor: string } | undefined
  return fila ? fila.valor : null
}

export function guardarConfiguracion(db: Database.Database, empresaId: number, clave: string, valor: string): void {
  if (!(CLAVES_PERMITIDAS as readonly string[]).includes(clave)) throw new Error(`No se puede cambiar "${clave}".`)
  if (clave === 'iva_ventas' && !/^\d{1,2}(\.\d{1,2})?$/.test(valor)) throw new Error('El IVA de las ventas debe ser un porcentaje entre 0 y 99.')
  guardarConfiguracionInterna(db, empresaId, clave, valor)
}

/** Solo para el proceso principal (por ejemplo, el token cifrado de Google). */
export function guardarConfiguracionInterna(db: Database.Database, empresaId: number, clave: string, valor: string | null): void {
  if (valor === null) {
    db.prepare('DELETE FROM configuracion WHERE empresa_id = ? AND clave = ?').run(empresaId, clave)
    return
  }
  db.prepare(`INSERT INTO configuracion (empresa_id, clave, valor) VALUES (?, ?, ?)
    ON CONFLICT (empresa_id, clave) DO UPDATE SET valor = excluded.valor`).run(empresaId, clave, valor)
}
