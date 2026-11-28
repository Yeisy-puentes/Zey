// Base SQLite real en memoria con todas las migraciones y los datos de ejemplo (solo para pruebas).
import Database from 'better-sqlite3'
import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { cargarDatosDeEjemplo } from '../src/main/db/datos-ejemplo'

const CARPETA = join(__dirname, '..', 'src', 'main', 'db', 'migraciones')

export function baseDePrueba(): Database.Database {
  const db = new Database(':memory:')
  db.pragma('foreign_keys = ON')
  const archivos = readdirSync(CARPETA).filter((f) => f.endsWith('.sql')).sort()
  archivos.forEach((f, i) => {
    db.exec(readFileSync(join(CARPETA, f), 'utf8'))
    db.pragma(`user_version = ${i + 1}`)
  })
  cargarDatosDeEjemplo(db)
  return db
}
