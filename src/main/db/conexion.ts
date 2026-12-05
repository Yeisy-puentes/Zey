// Abre (o crea) la base SQLite local de Zey y aplica las migraciones pendientes.
import Database from 'better-sqlite3'
import { app } from 'electron'
import { mkdirSync } from 'fs'
import { join } from 'path'
import migracion001 from './migraciones/001_inicial.sql?raw'
import migracion002 from './migraciones/002_etapa2.sql?raw'
import migracion003 from './migraciones/003_etapa3.sql?raw'
import migracion004 from './migraciones/004_etapa4.sql?raw'
import migracion005 from './migraciones/005_etapa5.sql?raw'
import migracion006 from './migraciones/006_multiempresa.sql?raw'
import migracion007 from './migraciones/007_recuperacion.sql?raw'
import migracion008 from './migraciones/008_catalogo_unico.sql?raw'
import migracion009 from './migraciones/009_margenes_y_kardex.sql?raw'
import migracion010 from './migraciones/010_facturas_compra.sql?raw'
import migracion011 from './migraciones/011_combos.sql?raw'
import { cargarDatosDeEjemplo } from './datos-ejemplo'

/** En orden. La versión de la base (PRAGMA user_version) es cuántas se han aplicado. */
export const MIGRACIONES = [migracion001, migracion002, migracion003, migracion004, migracion005, migracion006, migracion007, migracion008, migracion009, migracion010, migracion011]

let db: Database.Database | null = null

export function rutaBase(): string {
  return join(app.getPath('userData'), 'zey.sqlite')
}

export function obtenerBase(): Database.Database {
  if (db) return db
  db = new Database(rutaBase())
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  migrar(db, join(app.getPath('userData'), 'respaldos-migracion'))
  cargarDatosDeEjemplo(db)
  return db
}

/**
 * Aplica las migraciones pendientes, cada una en su propia transacción (si falla, la base queda como estaba).
 * Si la base ya tenía datos, antes se guarda una copia completa en `carpetaRespaldo`.
 */
export function migrar(base: Database.Database, carpetaRespaldo?: string): void {
  const version = base.pragma('user_version', { simple: true }) as number
  if (carpetaRespaldo && version > 0 && version < MIGRACIONES.length) {
    mkdirSync(carpetaRespaldo, { recursive: true })
    const sello = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
    const ruta = join(carpetaRespaldo, `zey-antes-de-v${MIGRACIONES.length}-${sello}.sqlite`)
    base.prepare('VACUUM INTO ?').run(ruta)
  }
  for (let i = version; i < MIGRACIONES.length; i++) {
    base.transaction(() => {
      base.exec(MIGRACIONES[i])
      base.pragma(`user_version = ${i + 1}`)
    })()
  }
}

export function cerrarBase(): void {
  db?.close()
  db = null
}
