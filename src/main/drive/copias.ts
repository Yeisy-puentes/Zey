// Copias en Google Drive: copia manual y automática, retención y restaurar.
import { app, BrowserWindow } from 'electron'
import Database from 'better-sqlite3'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'fs'
import { join } from 'path'
import { gunzipSync, gzipSync } from 'zlib'
import type { CopiaDrive, EstadoDrive, ProgresoCopia } from '@compartido/tipos'
import {
  carpetasMes, copiasVencidas, mesesPorActualizar, nombreCopia, nombreExcelMes, tocaCopia, tocaInformeLunes,
  type ContenidoCopia, type FrecuenciaCopia, type RetencionCopia
} from '@compartido/reglas/copias'
import { aTextoSqlite, deTextoSqlite } from '@compartido/reglas/periodos'
import { MIGRACIONES, cerrarBase, obtenerBase, rutaBase } from '../db/conexion'
import { guardarConfiguracionInterna, leerConfiguracion } from '../db/repositorios/configuracion'
import { obtenerDatosEmpresa } from '../db/repositorios/empresa'
import { calcularInforme, tablasDelMes } from '../db/repositorios/informes'
import { informeExcelDatos } from '../exportar'
import { libroMesDatos } from '../excel'
import { borrarArchivo, carpetaDentro, carpetaEmpresa, descargarArchivo, subirArchivo, subirOReemplazar } from './api'
import { cuentaConectada, googleConfigurado, tokenDeAcceso } from './oauth'

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
let enCurso = false
let ultimoError: string | null = null

/** Las copias son de toda la base; su configuración se guarda con la primera empresa. */
export function empresaDrive(db: Database.Database): number {
  return (db.prepare('SELECT id FROM empresas ORDER BY id LIMIT 1').get() as { id: number } | undefined)?.id ?? 1
}

const avisar = (canal: string, datos: unknown): void => {
  for (const v of BrowserWindow.getAllWindows()) v.webContents.send(canal, datos)
}
const progreso = (p: ProgresoCopia): void => avisar('drive:progreso', p)

export function estadoDrive(db: Database.Database): EstadoDrive {
  const E = empresaDrive(db)
  const empresa = obtenerDatosEmpresa(db, E).nombre
  return {
    configurado: googleConfigurado(),
    correo: cuentaConectada(db, E),
    carpeta: `Zey / ${empresa}`,
    frecuencia: (leerConfiguracion(db, E, 'drive_frecuencia') as FrecuenciaCopia) ?? 'diaria',
    contenido: (leerConfiguracion(db, E, 'drive_contenido') as ContenidoCopia) ?? 'todo',
    retencion: (leerConfiguracion(db, E, 'drive_retencion') as RetencionCopia) ?? '30',
    informeLunes: leerConfiguracion(db, E, 'informe_lunes') === '1',
    ultima: leerConfiguracion(db, E, 'drive_ultima'),
    enCurso,
    ultimoError
  }
}

export function listarCopias(db: Database.Database): CopiaDrive[] {
  return db.prepare(`SELECT id, COALESCE(nombre, 'Copia') AS nombre, COALESCE(tipo, 'base') AS tipo, COALESCE(tamano_bytes, 0) AS tamano, fecha
    FROM copias_drive WHERE empresa_id = ? AND borrada = 0 ORDER BY id DESC LIMIT 20`).all(empresaDrive(db)) as CopiaDrive[]
}

async function subirYRegistrar(db: Database.Database, E: number, token: string, carpeta: string, nombre: string, tipo: 'base' | 'informe', mime: string, datos: Buffer): Promise<void> {
  const f = await subirArchivo(token, carpeta, nombre, mime, datos)
  db.prepare('INSERT INTO copias_drive (empresa_id, archivo_drive_id, tamano_bytes, nombre, tipo) VALUES (?, ?, ?, ?, ?)').run(E, f.id, f.tamano, nombre, tipo)
}

/** Borra de Drive las copias que sobran: quedan la última de cada día de los últimos 30 (o 90) días y una por mes. */
async function aplicarRetencion(db: Database.Database, E: number, token: string): Promise<void> {
  const retencion = (leerConfiguracion(db, E, 'drive_retencion') as RetencionCopia) ?? '30'
  const copias = (db.prepare("SELECT id, archivo_drive_id AS archivo, fecha, COALESCE(tipo, 'base') AS tipo FROM copias_drive WHERE empresa_id = ? AND borrada = 0").all(E) as { id: number; archivo: string; fecha: string; tipo: string }[])
    .map((c) => ({ ...c, fecha: deTextoSqlite(c.fecha) }))
  for (const c of copiasVencidas(copias, retencion, new Date())) {
    await borrarArchivo(token, c.archivo)
    db.prepare('UPDATE copias_drive SET borrada = 1 WHERE id = ?').run(c.id)
  }
}

/** Hace la copia según "qué se sube": base de datos (comprimida) y/o resumen de informes en Excel. */
export async function hacerCopia(motivo: 'manual' | 'automatica'): Promise<CopiaDrive[]> {
  if (enCurso) throw new Error('Ya hay una copia en curso.')
  enCurso = true
  avisar('drive:estado', null)
  const db = obtenerBase()
  const E = empresaDrive(db)
  const temporal = join(app.getPath('temp'), `zey-copia-${Date.now()}.sqlite`)
  try {
    progreso({ porcentaje: 5, texto: 'Conectando con Google Drive…' })
    const token = await tokenDeAcceso(db, E)
    const empresa = obtenerDatosEmpresa(db, E)
    const carpeta = await carpetaEmpresa(db, E, token, empresa.nombre)
    const contenido = (leerConfiguracion(db, E, 'drive_contenido') as ContenidoCopia) ?? 'todo'
    const ahora = new Date()

    if (contenido !== 'informes') {
      progreso({ porcentaje: 20, texto: 'Copiando productos, ventas y ajustes…' })
      await db.backup(temporal) // copia consistente aunque la base esté en uso
      progreso({ porcentaje: 40, texto: 'Comprimiendo la copia…' })
      const datos = gzipSync(readFileSync(temporal))
      progreso({ porcentaje: 55, texto: 'Subiendo la base de datos a Drive…' })
      await subirYRegistrar(db, E, token, carpeta, nombreCopia(ahora), 'base', 'application/gzip', datos)
    }
    if (contenido !== 'base') {
      progreso({ porcentaje: 75, texto: 'Actualizando el Excel del mes…' })
      await subirExcelesMes(db, token, [{ ano: ahora.getFullYear(), mes: ahora.getMonth() + 1 }], ahora)
    }
    progreso({ porcentaje: 92, texto: 'Ordenando copias antiguas…' })
    await aplicarRetencion(db, E, token)
    guardarConfiguracionInterna(db, E, 'drive_ultima', aTextoSqlite(new Date()))
    ultimoError = null
    progreso({ porcentaje: 100, texto: motivo === 'manual' ? 'Copia completa. Todo está a salvo en Drive.' : 'Copia automática completa.' })
    return listarCopias(db)
  } catch (e) {
    ultimoError = e instanceof Error ? e.message : String(e)
    progreso({ porcentaje: 0, texto: ultimoError })
    throw e
  } finally {
    enCurso = false
    if (existsSync(temporal)) rmSync(temporal, { force: true })
    avisar('drive:estado', null)
  }
}

/**
 * Sube el Excel de cada mes pedido para cada empresa a Zey / Empresa / Año / Mes / Zey_AAAA-MM.xlsx.
 * Si el archivo ya existe se reemplaza su contenido: nunca hay dos del mismo mes.
 */
async function subirExcelesMes(db: Database.Database, token: string, meses: { ano: number; mes: number }[], ahora: Date): Promise<void> {
  const Ed = empresaDrive(db)
  const propia = await carpetaEmpresa(db, Ed, token, obtenerDatosEmpresa(db, Ed).nombre)
  const raiz = leerConfiguracion(db, Ed, 'drive_carpeta_raiz') as string
  const empresas = db.prepare('SELECT id FROM empresas ORDER BY id').all() as { id: number }[]
  for (const { id } of empresas) {
    const datos = obtenerDatosEmpresa(db, id)
    const carpeta = id === Ed ? propia : await carpetaDentro(token, datos.nombre, raiz)
    for (const { ano, mes } of meses) {
      const [cAno, cMes] = carpetasMes(ano, mes)
      const destino = await carpetaDentro(token, cMes, await carpetaDentro(token, cAno, carpeta))
      await subirOReemplazar(token, destino, nombreExcelMes(ano, mes), XLSX, await libroMesDatos(tablasDelMes(db, id, ano, mes), datos, ano, mes))
    }
  }
  const d = (n: number): string => String(n).padStart(2, '0')
  guardarConfiguracionInterna(db, Ed, 'excel_mes_ultimo', `${ahora.getFullYear()}-${d(ahora.getMonth() + 1)}-${d(ahora.getDate())}`)
}

/** Actualiza ahora el Excel del mes en Drive (botón en Ajustes · Copias en Drive). */
export async function actualizarExcelMes(): Promise<void> {
  if (enCurso) throw new Error('Espera a que termine la copia en curso.')
  enCurso = true
  avisar('drive:estado', null)
  try {
    const db = obtenerBase()
    const ahora = new Date()
    progreso({ porcentaje: 20, texto: 'Armando el Excel del mes…' })
    await subirExcelesMes(db, await tokenDeAcceso(db, empresaDrive(db)), [{ ano: ahora.getFullYear(), mes: ahora.getMonth() + 1 }], ahora)
    ultimoError = null
    progreso({ porcentaje: 100, texto: 'Excel del mes actualizado en Drive.' })
  } catch (e) {
    ultimoError = e instanceof Error ? e.message : String(e)
    progreso({ porcentaje: 0, texto: ultimoError })
    throw e
  } finally {
    enCurso = false
    avisar('drive:estado', null)
  }
}

/** Sube un archivo suelto a la carpeta de la empresa (informe del momento u orden de compra). */
export async function subirSuelto(nombre: string, mime: string, datos: Buffer): Promise<void> {
  const db = obtenerBase()
  const E = empresaDrive(db)
  const token = await tokenDeAcceso(db, E)
  const carpeta = await carpetaEmpresa(db, E, token, obtenerDatosEmpresa(db, E).nombre)
  await subirYRegistrar(db, E, token, carpeta, nombre, 'informe', mime, datos)
}

/** Revisa que el archivo descargado sea una base de Zey sana y no más nueva que esta versión de la app. */
function validarCopia(ruta: string): void {
  let prueba: Database.Database | null = null
  try {
    prueba = new Database(ruta, { readonly: true, fileMustExist: true })
    const integridad = prueba.pragma('integrity_check', { simple: true })
    if (integridad !== 'ok') throw new Error('La copia está dañada; no se restauró nada.')
    const version = prueba.pragma('user_version', { simple: true }) as number
    if (version > MIGRACIONES.length) throw new Error('Esa copia es de una versión más nueva de Zey. Actualiza Zey antes de restaurarla.')
    if (!prueba.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'empresas'").get()) throw new Error('Ese archivo no es una copia de Zey.')
  } catch (e) {
    if (e instanceof Error && /copia|Zey/.test(e.message)) throw e
    throw new Error('Ese archivo no es una copia válida de Zey.')
  } finally {
    prueba?.close()
  }
}

/**
 * Restaura una copia: la descarga, la revisa, guarda la base actual como respaldo local
 * (zey-antes-de-restaurar-….sqlite) y reinicia Zey con la copia.
 */
export async function restaurarCopia(id: number): Promise<void> {
  if (enCurso) throw new Error('Espera a que termine la copia en curso.')
  const db = obtenerBase()
  const E = empresaDrive(db)
  const c = db.prepare("SELECT archivo_drive_id AS archivo, tipo FROM copias_drive WHERE id = ? AND empresa_id = ? AND borrada = 0").get(id, E) as { archivo: string; tipo: string } | undefined
  if (!c) throw new Error('Esa copia ya no existe.')
  if (c.tipo !== 'base') throw new Error('Solo se pueden restaurar copias de la base de datos.')
  enCurso = true
  try {
    progreso({ porcentaje: 10, texto: 'Descargando la copia…' })
    const token = await tokenDeAcceso(db, E)
    const datos = gunzipSync(await descargarArchivo(token, c.archivo))
    const carpeta = join(app.getPath('userData'), 'restaurar')
    mkdirSync(carpeta, { recursive: true })
    const nueva = join(carpeta, 'copia.sqlite')
    writeFileSync(nueva, datos)
    progreso({ porcentaje: 60, texto: 'Revisando la copia…' })
    validarCopia(nueva)

    progreso({ porcentaje: 85, texto: 'Guardando la base actual y reiniciando…' })
    const actual = rutaBase()
    cerrarBase() // al cerrar, SQLite pasa todo al archivo principal
    const respaldo = join(app.getPath('userData'), `zey-antes-de-restaurar-${Date.now()}.sqlite`)
    renameSync(actual, respaldo)
    for (const extra of ['-wal', '-shm']) if (existsSync(actual + extra)) rmSync(actual + extra, { force: true })
    renameSync(nueva, actual)
    app.relaunch()
    app.exit(0)
  } catch (e) {
    enCurso = false
    progreso({ porcentaje: 0, texto: e instanceof Error ? e.message : String(e) })
    throw e
  }
}

// ── Copias automáticas ──

let reloj: ReturnType<typeof setInterval> | null = null
const REVISAR_CADA = 10 * 60 * 1000

async function revisarProgramadas(): Promise<void> {
  const db = obtenerBase()
  const E = empresaDrive(db)
  if (!googleConfigurado() || !cuentaConectada(db, E) || enCurso) return
  const frecuencia = (leerConfiguracion(db, E, 'drive_frecuencia') as FrecuenciaCopia) ?? 'diaria'
  const ultima = leerConfiguracion(db, E, 'drive_ultima')
  if (tocaCopia(frecuencia, ultima ? deTextoSqlite(ultima) : null, new Date())) {
    await hacerCopia('automatica').catch(() => {})
  }
  // Excel del mes: una vez al día (y al cambiar de mes, una última vez el mes que terminó). No si solo se sube la base.
  const contenido = (leerConfiguracion(db, E, 'drive_contenido') as ContenidoCopia) ?? 'todo'
  const meses = mesesPorActualizar(leerConfiguracion(db, E, 'excel_mes_ultimo'), new Date())
  if (contenido !== 'base' && meses.length && !enCurso) {
    try { await subirExcelesMes(db, await tokenDeAcceso(db, E), meses, new Date()) } catch { /* se intenta en la próxima revisión */ }
  }
  // Informe semanal en Drive cada lunes (si está activado)
  const ahora = new Date()
  if (leerConfiguracion(db, E, 'informe_lunes') === '1' && tocaInformeLunes(ahora, leerConfiguracion(db, E, 'informe_lunes_ultimo'))) {
    try {
      const inf = calcularInforme(db, E, 'ventas', 'semana')
      await subirSuelto(`Informe semanal ${nombreCopia(ahora, 'xlsx').replace('zey-', '')}`, XLSX, await informeExcelDatos(inf, obtenerDatosEmpresa(db, E)))
      guardarConfiguracionInterna(db, E, 'informe_lunes_ultimo', `${ahora.getFullYear()}-${ahora.getMonth() + 1}-${ahora.getDate()}`)
    } catch { /* se intenta en la próxima revisión */ }
  }
}

export function iniciarCopiasAutomaticas(): void {
  if (reloj) return
  setTimeout(() => { revisarProgramadas().catch(() => {}) }, 2 * 60 * 1000)
  reloj = setInterval(() => { revisarProgramadas().catch(() => {}) }, REVISAR_CADA)
}

/** ¿Hay que hacer copia antes de salir? Solo si Drive está conectado y la frecuencia es "Al cerrar Zey". */
export function necesitaCopiaAlCerrar(): boolean {
  try {
    const db = obtenerBase()
    const E = empresaDrive(db)
    const frecuencia = (leerConfiguracion(db, E, 'drive_frecuencia') as FrecuenciaCopia) ?? 'diaria'
    return googleConfigurado() && !!cuentaConectada(db, E) && !enCurso && tocaCopia(frecuencia, null, new Date(), true)
  } catch {
    return false
  }
}

/** Hace la copia de cierre (máximo 30 segundos para no dejar a nadie esperando). */
export async function copiaAlCerrar(): Promise<void> {
  await Promise.race([hacerCopia('automatica').catch(() => {}), new Promise((r) => setTimeout(r, 30000))])
}
