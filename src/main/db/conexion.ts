// Abre (o crea) la base SQLite local de Zey y aplica las migraciones pendientes.
import Database from 'better-sqlite3'
import { app } from 'electron'
import { join } from 'path'
import migracion001 from './migraciones/001_inicial.sql?raw'
import { cargarDatosDeEjemplo } from './datos-ejemplo'

/** Empresa con la que trabaja la app mientras llega el multiempresa (Etapa 2). */
export const EMPRESA_ACTUAL = 1
/** Usuario que firma ventas y movimientos hasta que exista el inicio de sesión (Etapa 2). */
export const USUARIO_ACTUAL = 1

const MIGRACIONES = [migracion001]

let db: Database.Database | null = null

export function rutaBase(): string {
  return join(app.getPath('userData'), 'zey.sqlite')
}

export function obtenerBase(): Database.Database {
  if (db) return db
  db = new Database(rutaBase())
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  migrar(db)
  cargarDatosDeEjemplo(db)
  return db
}

function migrar(base: Database.Database): void {
  const version = base.pragma('user_version', { simple: true }) as number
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
