// Llamadas a la API de Google Drive (v3) con fetch: carpetas, subir, descargar y borrar.
import type Database from 'better-sqlite3'
import { guardarConfiguracionInterna, leerConfiguracion } from '../db/repositorios/configuracion'

const API = 'https://www.googleapis.com/drive/v3/files'
const SUBIDA = 'https://www.googleapis.com/upload/drive/v3/files'
const CARPETA = 'application/vnd.google-apps.folder'

async function llamar(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  const r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init.headers ?? {}) } })
  if (!r.ok && r.status !== 404) {
    const texto = await r.text().catch(() => '')
    if (r.status === 403 && /storageQuotaExceeded/.test(texto)) throw new Error('El Drive de esta cuenta está lleno.')
    if (r.status === 401) throw new Error('Google pidió volver a conectar la cuenta.')
    throw new Error(`Drive respondió con un error (${r.status}). Revisa la conexión a internet e intenta de nuevo.`)
  }
  return r
}

async function existe(token: string, id: string): Promise<boolean> {
  const r = await llamar(token, `${API}/${id}?fields=id,trashed`)
  if (r.status === 404) return false
  const f = await r.json() as { trashed?: boolean }
  return !f.trashed
}

async function crearCarpeta(token: string, nombre: string, padre?: string): Promise<string> {
  const r = await llamar(token, `${API}?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: nombre, mimeType: CARPETA, ...(padre ? { parents: [padre] } : {}) })
  })
  return (await r.json() as { id: string }).id
}

/** Carpeta Zey / <Empresa> (se crea si no existe o si la borraron). */
export async function carpetaEmpresa(db: Database.Database, E: number, token: string, empresa: string): Promise<string> {
  let raiz = leerConfiguracion(db, E, 'drive_carpeta_raiz')
  if (!raiz || !(await existe(token, raiz))) {
    raiz = await crearCarpeta(token, 'Zey')
    guardarConfiguracionInterna(db, E, 'drive_carpeta_raiz', raiz)
    guardarConfiguracionInterna(db, E, 'drive_carpeta', null)
  }
  let carpeta = leerConfiguracion(db, E, 'drive_carpeta')
  if (!carpeta || !(await existe(token, carpeta))) {
    carpeta = await crearCarpeta(token, empresa, raiz)
    guardarConfiguracionInterna(db, E, 'drive_carpeta', carpeta)
  }
  return carpeta
}

/** Sube un archivo con carga reanudable (sirve para archivos grandes). */
export async function subirArchivo(token: string, carpeta: string, nombre: string, tipo: string, datos: Buffer): Promise<{ id: string; tamano: number }> {
  const inicio = await llamar(token, `${SUBIDA}?uploadType=resumable&fields=id,size`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': tipo, 'X-Upload-Content-Length': String(datos.length) },
    body: JSON.stringify({ name: nombre, parents: [carpeta] })
  })
  const destino = inicio.headers.get('location')
  if (!destino) throw new Error('Drive no aceptó la subida. Intenta de nuevo.')
  const r = await llamar(token, destino, { method: 'PUT', headers: { 'Content-Type': tipo }, body: new Uint8Array(datos) })
  const f = await r.json() as { id: string; size?: string }
  return { id: f.id, tamano: Number(f.size ?? datos.length) }
}

export async function descargarArchivo(token: string, id: string): Promise<Buffer> {
  const r = await llamar(token, `${API}/${id}?alt=media`)
  if (r.status === 404) throw new Error('Esa copia ya no está en Drive.')
  return Buffer.from(await r.arrayBuffer())
}

/** Borra un archivo de Drive (si ya no estaba, no pasa nada). */
export async function borrarArchivo(token: string, id: string): Promise<void> {
  await llamar(token, `${API}/${id}`, { method: 'DELETE' })
}

const comillas = (s: string): string => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")

/** Busca por nombre dentro de una carpeta (solo ve lo que Zey creó: permiso drive.file). */
async function buscar(token: string, nombre: string, padre: string, carpeta: boolean): Promise<string | null> {
  const q = `name = '${comillas(nombre)}' and '${comillas(padre)}' in parents and trashed = false and mimeType ${carpeta ? '=' : '!='} '${CARPETA}'`
  const r = await llamar(token, `${API}?q=${encodeURIComponent(q)}&fields=files(id)&orderBy=createdTime&pageSize=1`)
  const f = await r.json() as { files?: { id: string }[] }
  return f.files?.[0]?.id ?? null
}

/** Carpeta con ese nombre dentro de otra; la crea si no existe (nunca la duplica). */
export async function carpetaDentro(token: string, nombre: string, padre: string): Promise<string> {
  return (await buscar(token, nombre, padre, true)) ?? crearCarpeta(token, nombre, padre)
}

/** Sube el archivo o, si ya hay uno con ese nombre en la carpeta, reemplaza su contenido (mismo archivo, sin copias). */
export async function subirOReemplazar(token: string, carpeta: string, nombre: string, tipo: string, datos: Buffer): Promise<{ id: string; tamano: number; nuevo: boolean }> {
  const id = await buscar(token, nombre, carpeta, false)
  if (!id) return { ...(await subirArchivo(token, carpeta, nombre, tipo, datos)), nuevo: true }
  const r = await llamar(token, `${SUBIDA}/${id}?uploadType=media&fields=id,size`, { method: 'PATCH', headers: { 'Content-Type': tipo }, body: new Uint8Array(datos) })
  const f = await r.json() as { id: string; size?: string }
  return { id: f.id, tamano: Number(f.size ?? datos.length), nuevo: false }
}
