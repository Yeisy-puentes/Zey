// Reglas de las copias en Google Drive (reglas-de-negocio.md · Copias en Google Drive).

export type FrecuenciaCopia = 'hora' | 'cierre' | 'diaria'
export type ContenidoCopia = 'todo' | 'base' | 'informes'
export type RetencionCopia = '30' | '90' | 'siempre'

export const FRECUENCIAS: { valor: FrecuenciaCopia; nombre: string }[] = [
  { valor: 'hora', nombre: 'Cada hora' },
  { valor: 'cierre', nombre: 'Al cerrar Zey' },
  { valor: 'diaria', nombre: 'Una vez al día' }
]
export const CONTENIDOS: { valor: ContenidoCopia; nombre: string }[] = [
  { valor: 'todo', nombre: 'Base de datos + informes' },
  { valor: 'base', nombre: 'Solo base de datos' },
  { valor: 'informes', nombre: 'Solo informes' }
]
export const RETENCIONES: { valor: RetencionCopia; nombre: string }[] = [
  { valor: '30', nombre: 'Últimos 30 días' },
  { valor: '90', nombre: 'Últimos 90 días' },
  { valor: 'siempre', nombre: 'Siempre' }
]

const HORA = 60 * 60 * 1000
const DIA = 24 * HORA

/**
 * ¿Toca hacer una copia automática ahora?
 * "Cada hora" y "Una vez al día" se revisan mientras Zey está abierta; "Al cerrar Zey" se hace al salir.
 */
export function tocaCopia(frecuencia: FrecuenciaCopia, ultima: Date | null, ahora: Date, alCerrar = false): boolean {
  if (frecuencia === 'cierre') return alCerrar
  if (alCerrar) return false
  if (!ultima) return true
  const pasado = ahora.getTime() - ultima.getTime()
  return frecuencia === 'hora' ? pasado >= HORA : pasado >= DIA
}

/** Copias que ya pasaron el tiempo de retención (se borran de Drive). */
export function copiasVencidas<T extends { fecha: Date }>(copias: T[], retencion: RetencionCopia, ahora: Date): T[] {
  if (retencion === 'siempre') return []
  const limite = ahora.getTime() - Number(retencion) * DIA
  return copias.filter((c) => c.fecha.getTime() < limite)
}

/** Nombre del archivo de la copia: zey-2026-11-28-1540.sqlite.gz (hora local). */
export function nombreCopia(fecha: Date, extension = 'sqlite.gz'): string {
  const d = (n: number): string => String(n).padStart(2, '0')
  return `zey-${fecha.getFullYear()}-${d(fecha.getMonth() + 1)}-${d(fecha.getDate())}-${d(fecha.getHours())}${d(fecha.getMinutes())}.${extension}`
}

/** "Hoy, 9:40 a. m.", "Ayer, 7:58 p. m." o "jueves 26 nov, 8:02 p. m." */
export function cuandoCopia(fecha: Date, ahora: Date): string {
  const hora = fecha.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })
  const dia = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const dias = Math.round((dia(ahora) - dia(fecha)) / DIA)
  if (dias === 0) return `Hoy, ${hora}`
  if (dias === 1) return `Ayer, ${hora}`
  return `${fecha.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'short' })}, ${hora}`
}

/** 4_812_000 → "4,8 MB" */
export function tamanoTexto(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toLocaleString('es-CO', { maximumFractionDigits: 0 })} KB`
  return `${(bytes / 1024 / 1024).toLocaleString('es-CO', { maximumFractionDigits: 1 })} MB`
}

/** ¿Es lunes y todavía no se envió el informe semanal de hoy? */
export function tocaInformeLunes(ahora: Date, ultimoEnvio: string | null): boolean {
  if (ahora.getDay() !== 1) return false
  const hoy = `${ahora.getFullYear()}-${ahora.getMonth() + 1}-${ahora.getDate()}`
  return ultimoEnvio !== hoy
}
