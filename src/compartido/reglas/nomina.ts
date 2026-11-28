// Reglas de nómina (reglas-de-negocio.md · Nómina, control interno).
// Los porcentajes y el auxilio de transporte son configurables porque cambian cada año.

export type PeriodoNomina = 'q1' | 'q2' | 'mes'

export const PERIODOS_NOMINA: { periodo: PeriodoNomina; nombre: string }[] = [
  { periodo: 'q1', nombre: '1ª quincena' },
  { periodo: 'q2', nombre: '2ª quincena' },
  { periodo: 'mes', nombre: 'Mes completo' }
]

export interface ParametrosNomina {
  /** % de salud que paga el empleado (por defecto 4). */
  saludPct: number
  /** % de pensión que paga el empleado (por defecto 4). */
  pensionPct: number
  /** Auxilio de transporte mensual (0 = no se paga). */
  auxilioMensual: number
  /** Salario mensual máximo para recibir el auxilio (0 = sin tope). */
  topeAuxilio: number
}

export const PARAMETROS_INICIALES: ParametrosNomina = { saludPct: 4, pensionPct: 4, auxilioMensual: 0, topeAuxilio: 0 }

/** Fracción del mes que cubre el período: quincena = 0,5; mes = 1. */
export const fraccion = (p: PeriodoNomina): number => (p === 'mes' ? 1 : 0.5)

/** Salario del período: en quincena = salario mensual × 0,5; en mes = salario mensual. */
export const salarioPeriodo = (mensual: number, p: PeriodoNomina): number => Math.round(mensual * fraccion(p))

/** Comisión = ventas del empleado en el período × porcentaje de comisión. */
export const comision = (ventas: number, pct: number): number => Math.round((ventas * pct) / 100)

/** Deducciones del empleado: salud + pensión sobre el salario del período. */
export const deducciones = (salario: number, par: ParametrosNomina): number =>
  Math.round((salario * (par.saludPct + par.pensionPct)) / 100)

/** Auxilio de transporte del período, si el salario no pasa del tope. */
export function auxilio(mensual: number, p: PeriodoNomina, par: ParametrosNomina): number {
  if (par.auxilioMensual <= 0) return 0
  if (par.topeAuxilio > 0 && mensual > par.topeAuxilio) return 0
  return Math.round(par.auxilioMensual * fraccion(p))
}

export interface LiquidacionEmpleado {
  salario: number
  auxilio: number
  comision: number
  deducciones: number
  neto: number
}

/** Neto = salario del período + auxilio + comisión − deducciones. */
export function liquidar(mensual: number, comisionPct: number, ventas: number, p: PeriodoNomina, par: ParametrosNomina): LiquidacionEmpleado {
  const s = salarioPeriodo(mensual, p)
  const a = auxilio(mensual, p, par)
  const c = comision(ventas, comisionPct)
  const d = deducciones(s, par)
  return { salario: s, auxilio: a, comision: c, deducciones: d, neto: s + a + c - d }
}

/** Fechas (locales) que cubre el período: 1ª quincena = días 1 a 15; 2ª = 16 a fin de mes. */
export function rangoNomina(ano: number, mes: number, p: PeriodoNomina): { inicio: Date; fin: Date } {
  const inicio = new Date(ano, mes - 1, p === 'q2' ? 16 : 1)
  const fin = p === 'q1' ? new Date(ano, mes - 1, 16) : new Date(ano, mes, 1)
  return { inicio, fin }
}

/** Clave del período para no pagar dos veces lo mismo: "2026-11-q1". */
export const clavePeriodo = (ano: number, mes: number, p: PeriodoNomina): string => `${ano}-${String(mes).padStart(2, '0')}-${p}`

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** "1ª quincena de noviembre 2026" */
export function nombrePeriodo(ano: number, mes: number, p: PeriodoNomina): string {
  const n = PERIODOS_NOMINA.find((x) => x.periodo === p)?.nombre ?? ''
  return `${p === 'mes' ? 'Mes completo' : n} de ${MESES[mes - 1]} ${ano}`
}

/** "2026-11-q1" → texto corto para el historial: "1ª quincena nov". */
export function periodoCorto(clave: string): string {
  const m = /^(\d{4})-(\d{2})-(q1|q2|mes)$/.exec(clave)
  if (!m) return clave
  const mes = MESES[Number(m[2]) - 1].slice(0, 3)
  return m[3] === 'mes' ? `Mes de ${mes}` : `${m[3] === 'q1' ? '1ª' : '2ª'} quincena ${mes}`
}
