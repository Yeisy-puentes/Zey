import { formatoPesos } from '@compartido/reglas/dinero'

// Ayudas de presentación.
const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']

/** "2029-03" → "Mar 2029"; vacío → "No vence". */
export function formatoVence(v: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(v)
  if (!m) return 'No vence'
  return `${MESES[parseInt(m[2], 10) - 1]} ${m[1]}`
}

/** Fecha de SQLite (UTC) → "28 nov, 3:40 p. m." en hora local. */
export function formatoFecha(f: string): string {
  const d = new Date(f.replace(' ', 'T') + 'Z')
  if (isNaN(d.getTime())) return f
  return d.toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}

/** Retraso en cascada para animaciones de entrada. */
export const cascada = (i: number, paso: number): string => `${Math.min(i, 14) * paso}ms`

/** Valor de un informe: en pesos o en unidades. */
export const valorTexto = (n: number, unidad: 'pesos' | 'unidades'): string =>
  unidad === 'pesos' ? formatoPesos(n) : `${Math.round(n).toLocaleString('es-CO')} und`
