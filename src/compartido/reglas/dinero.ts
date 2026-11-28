// Formato y lectura de dinero en pesos colombianos (enteros).

/** 189000 → "$ 189.000" */
export function formatoPesos(valor: number): string {
  const entero = Math.round(valor)
  const signo = entero < 0 ? '−' : ''
  const miles = Math.abs(entero)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${signo}$ ${miles}`
}

/** 189000 → "189.000" (para mostrar dentro de un campo). */
export function formatoMiles(valor: number): string {
  return Math.round(valor)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

/** Lee lo que escribe la persona ("$ 45.000", "45000") y devuelve un entero. Vacío → 0. */
export function leerEntero(texto: string | number): number {
  if (typeof texto === 'number') return Number.isFinite(texto) ? Math.round(texto) : 0
  const digitos = String(texto).replace(/\D/g, '')
  return digitos ? parseInt(digitos, 10) : 0
}

/** Redondea a mil, con un mínimo de 1.000 (como sugiere el prototipo). */
export function redondearMil(valor: number): number {
  return Math.max(1000, Math.round(valor / 1000) * 1000)
}
