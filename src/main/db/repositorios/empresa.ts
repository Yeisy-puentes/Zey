// Datos de la empresa (Ajustes · Empresa) y su logo.
import type Database from 'better-sqlite3'
import { app } from 'electron'
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'fs'
import { extname, join } from 'path'
import type { DatosEmpresa, Empresa, EmpresaInicio } from '@compartido/tipos'
import { guardarConfiguracion, leerConfiguracion } from './configuracion'

const TIPOS_IMAGEN: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' }
const MAXIMO_LOGO = 2 * 1024 * 1024

/** Lee el logo guardado y lo devuelve como data URL (la interfaz no tiene acceso a archivos). */
export function leerLogo(ruta: string | null): string | null {
  if (!ruta || !existsSync(ruta)) return null
  const tipo = TIPOS_IMAGEN[extname(ruta).toLowerCase()]
  if (!tipo) return null
  return `data:${tipo};base64,${readFileSync(ruta).toString('base64')}`
}

/** Copia la imagen elegida a la carpeta de datos de Zey y la deja como logo de la empresa. */
export function guardarLogo(db: Database.Database, empresaId: number, origen: string): string | null {
  const ext = extname(origen).toLowerCase()
  if (!TIPOS_IMAGEN[ext]) throw new Error('El logo debe ser PNG o JPG.')
  if (statSync(origen).size > MAXIMO_LOGO) throw new Error('El logo pesa más de 2 MB. Usa una imagen más liviana.')
  const carpeta = join(app.getPath('userData'), 'logos')
  mkdirSync(carpeta, { recursive: true })
  const destino = join(carpeta, `empresa-${empresaId}-${Date.now()}${ext}`)
  copyFileSync(origen, destino)
  db.prepare('UPDATE empresas SET logo_ruta = ? WHERE id = ?').run(destino, empresaId)
  return leerLogo(destino)
}

export function obtenerEmpresa(db: Database.Database, empresaId: number): Empresa {
  return db.prepare('SELECT id, nombre FROM empresas WHERE id = ?').get(empresaId) as Empresa
}

export function listarEmpresasInicio(db: Database.Database): EmpresaInicio[] {
  const filas = db.prepare("SELECT id, nombre, COALESCE(tipo, 'Tienda') AS tipo, logo_ruta AS ruta FROM empresas ORDER BY id").all() as { id: number; nombre: string; tipo: string; ruta: string | null }[]
  return filas.map((f) => ({ id: f.id, nombre: f.nombre, tipo: f.tipo, logo: leerLogo(f.ruta) }))
}

export function obtenerDatosEmpresa(db: Database.Database, empresaId: number): DatosEmpresa {
  const f = db.prepare(`SELECT id, nombre, COALESCE(tipo, '') AS tipo, COALESCE(nit, '') AS nit, COALESCE(direccion, '') AS direccion,
    COALESCE(telefono, '') AS telefono, COALESCE(mensaje_recibo, '') AS mensajeRecibo, logo_ruta AS ruta FROM empresas WHERE id = ?`)
    .get(empresaId) as Omit<DatosEmpresa, 'logo' | 'impresora'> & { ruta: string | null }
  const { ruta, ...resto } = f
  return { ...resto, impresora: leerConfiguracion(db, empresaId, 'impresora') ?? 'Térmica 80 mm', logo: leerLogo(ruta) }
}

export function guardarDatosEmpresa(db: Database.Database, empresaId: number, d: Omit<DatosEmpresa, 'id' | 'logo'>): void {
  if (!d.nombre.trim()) throw new Error('Escribe el nombre de la empresa.')
  db.transaction(() => {
    db.prepare('UPDATE empresas SET nombre = ?, tipo = ?, nit = ?, direccion = ?, telefono = ?, mensaje_recibo = ? WHERE id = ?')
      .run(d.nombre.trim(), d.tipo.trim(), d.nit.trim(), d.direccion.trim(), d.telefono.trim(), d.mensajeRecibo.trim(), empresaId)
    guardarConfiguracion(db, empresaId, 'impresora', d.impresora)
  })()
}
