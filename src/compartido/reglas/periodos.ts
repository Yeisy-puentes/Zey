// Períodos de los informes (hora local): Hoy, Semana, Mes y Año, con su período anterior para comparar.
import type { PeriodoInforme } from '../tipos'

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const MESES_CORTOS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
const HORAS = ['8a', '9a', '10a', '11a', '12m', '1p', '2p', '3p', '4p', '5p', '6p', '7p']

export interface RangoPeriodo {
  inicio: Date
  fin: Date
  anteriorInicio: Date
  anteriorFin: Date
  etiquetas: string[]
  /** Texto del rango, por ejemplo "22 al 28 de noviembre". */
  texto: string
  /** Con qué se compara, por ejemplo "vs. semana anterior". */
  comparacion: string
}

const mayuscula = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
const dia = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const sumarDias = (d: Date, n: number): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

export function rangoPeriodo(periodo: PeriodoInforme, ahora: Date): RangoPeriodo {
  const hoy = dia(ahora)
  if (periodo === 'hoy') {
    return {
      inicio: hoy, fin: sumarDias(hoy, 1), anteriorInicio: sumarDias(hoy, -7), anteriorFin: sumarDias(hoy, -6),
      etiquetas: HORAS,
      texto: `${DIAS[hoy.getDay()]} ${hoy.getDate()} de ${MESES[hoy.getMonth()]}`,
      comparacion: `vs. ${DIAS[hoy.getDay()].toLowerCase()} pasado`
    }
  }
  if (periodo === 'semana') {
    const inicio = sumarDias(hoy, -hoy.getDay())
    const ultimo = sumarDias(inicio, 6)
    const texto = inicio.getMonth() === ultimo.getMonth()
      ? `${inicio.getDate()} al ${ultimo.getDate()} de ${MESES[ultimo.getMonth()]}`
      : `${inicio.getDate()} de ${MESES[inicio.getMonth()]} al ${ultimo.getDate()} de ${MESES[ultimo.getMonth()]}`
    return {
      inicio, fin: sumarDias(inicio, 7), anteriorInicio: sumarDias(inicio, -7), anteriorFin: inicio,
      etiquetas: DIAS_CORTOS, texto, comparacion: 'vs. semana anterior'
    }
  }
  if (periodo === 'mes') {
    const inicio = new Date(hoy.getFullYear(), hoy.getMonth(), 1)
    const fin = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 1)
    const anteriorInicio = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1)
    const diasMes = Math.round((fin.getTime() - inicio.getTime()) / 86400000)
    return {
      inicio, fin, anteriorInicio, anteriorFin: inicio,
      etiquetas: Array.from({ length: Math.ceil(diasMes / 7) }, (_, i) => `S${i + 1}`),
      texto: `${mayuscula(MESES[inicio.getMonth()])} ${inicio.getFullYear()}`,
      comparacion: `vs. ${MESES[anteriorInicio.getMonth()]}`
    }
  }
  const inicio = new Date(hoy.getFullYear(), 0, 1)
  return {
    inicio, fin: new Date(hoy.getFullYear() + 1, 0, 1), anteriorInicio: new Date(hoy.getFullYear() - 1, 0, 1), anteriorFin: inicio,
    etiquetas: MESES_CORTOS, texto: String(inicio.getFullYear()), comparacion: `vs. ${inicio.getFullYear() - 1}`
  }
}

/** En qué columna cae una fecha dentro de su período (las horas antes de 8 a. m. o después de 7 p. m. van a los extremos). */
export function indiceEnPeriodo(periodo: PeriodoInforme, fecha: Date, columnas: number): number {
  const i = periodo === 'hoy' ? fecha.getHours() - 8
    : periodo === 'semana' ? fecha.getDay()
      : periodo === 'mes' ? Math.floor((fecha.getDate() - 1) / 7)
        : fecha.getMonth()
  return Math.max(0, Math.min(columnas - 1, i))
}

/** Fecha local → texto UTC como lo guarda SQLite (CURRENT_TIMESTAMP). */
export function aTextoSqlite(d: Date): string {
  return d.toISOString().slice(0, 19).replace('T', ' ')
}

/** Texto de SQLite (UTC) → fecha. */
export function deTextoSqlite(t: string): Date {
  return new Date(t.replace(' ', 'T') + 'Z')
}

/** Variación porcentual redondeada, o null si no hay base para comparar. */
export function variacion(actual: number, anterior: number): number | null {
  if (anterior <= 0) return null
  return Math.round((actual / anterior - 1) * 100)
}

export const MESES_TEXTO = MESES_CORTOS
