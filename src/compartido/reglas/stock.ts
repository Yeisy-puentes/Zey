// Estado del stock según reglas-de-negocio.md:
// proporción = existencias / mínimo (o capacidad).
// < 0.25 → crítico (coral), < 0.5 → bajo (mango), en otro caso → disponible (menta).
// Existencias 0 → agotado.

export type EstadoStock = 'agotado' | 'critico' | 'bajo' | 'disponible'
export type FiltroEstado = 'Todos' | 'Disponibles' | 'Stock bajo' | 'Agotados'

export const COLOR_ESTADO: Record<EstadoStock, { barra: string; texto: string }> = {
  agotado: { barra: '#FF6B6B', texto: 'var(--badt)' },
  critico: { barra: '#FF6B6B', texto: 'var(--badt)' },
  bajo: { barra: '#FFB627', texto: 'var(--warnt)' },
  disponible: { barra: '#2EE6A8', texto: 'var(--okt)' }
}

/** Proporción de 0 a 1 (o más) respecto al mínimo o la capacidad. */
export function proporcionStock(existencias: number, referencia: number): number {
  if (referencia <= 0) return existencias > 0 ? 1 : 0
  return existencias / referencia
}

export function estadoStock(existencias: number, referencia: number): EstadoStock {
  if (existencias <= 0) return 'agotado'
  const p = proporcionStock(existencias, referencia)
  if (p < 0.25) return 'critico'
  if (p < 0.5) return 'bajo'
  return 'disponible'
}

/** Filtro de la pantalla Productos. "Stock bajo" agrupa crítico y bajo. */
export function filtroDeEstado(estado: EstadoStock): Exclude<FiltroEstado, 'Todos'> {
  if (estado === 'agotado') return 'Agotados'
  if (estado === 'disponible') return 'Disponibles'
  return 'Stock bajo'
}

/** Ancho de la barra en porcentaje (0 a 100), con un mínimo visible. */
export function anchoBarra(existencias: number, referencia: number, minimoVisible = 2): number {
  const pct = Math.round(Math.min(1, proporcionStock(existencias, referencia)) * 100)
  return existencias <= 0 ? 0 : Math.max(pct, minimoVisible)
}

/** Nuevo valor de existencias tras un movimiento manual. Devuelve null si no es válido. */
export function aplicarMovimiento(
  existencias: number,
  tipo: 'entrada' | 'salida' | 'ajuste' | 'devolucion',
  cantidad: number
): number | null {
  if (!Number.isInteger(cantidad) || cantidad < 0) return null
  if (tipo === 'ajuste') return cantidad
  if (cantidad === 0) return null
  if (tipo === 'salida') return existencias - cantidad >= 0 ? existencias - cantidad : null
  return existencias + cantidad
}

/** Nivel de un estante (categoría) de 0 a 100: promedio de existencias / mínimo de cada producto, hasta 100 % cada uno. */
export function nivelCategoria(productos: { existencias: number; stockMinimo: number }[]): number {
  if (!productos.length) return 0
  const suma = productos.reduce((a, p) => a + Math.min(1, proporcionStock(p.existencias, p.stockMinimo)), 0)
  return Math.round((suma / productos.length) * 100)
}
