// Reglas de costos: reparto del flete, costo real de compra, promedio ponderado, precio sugerido y consumo de combos.
// Todo el dinero va en pesos enteros; las cantidades en la unidad del producto (unidades o ml).
import { mlEsencia } from './fragancias'

export type ModoReparto = 'valor' | 'cantidad'

/**
 * Reparte un monto (flete u otros costos) entre las líneas, proporcional al valor (o a la cantidad).
 * Usa el método del mayor residuo: cada parte es un entero y la suma da exactamente el monto.
 * Si todas las bases son 0, se reparte por partes iguales.
 */
export function repartirMonto(lineas: { valor: number; cantidad: number }[], monto: number, modo: ModoReparto = 'valor'): number[] {
  if (!lineas.length || monto <= 0) return lineas.map(() => 0)
  let bases = lineas.map((l) => Math.max(0, modo === 'valor' ? l.valor : l.cantidad))
  if (bases.every((b) => b === 0)) bases = lineas.map(() => 1)
  const total = bases.reduce((a, b) => a + b, 0)
  const exactas = bases.map((b) => (monto * b) / total)
  const partes = exactas.map(Math.floor)
  let falta = monto - partes.reduce((a, b) => a + b, 0)
  const orden = exactas.map((e, i) => ({ i, resto: e - Math.floor(e) })).sort((a, b) => b.resto - a.resto || a.i - b.i)
  for (let k = 0; falta > 0; k = (k + 1) % orden.length, falta--) partes[orden[k].i]++
  return partes
}

/**
 * Costo unitario real de una línea de compra = (subtotal + su parte de flete y otros costos [+ IVA si no es descontable]) / cantidad.
 * Se redondea al peso.
 */
export function costoUnitarioReal(l: { subtotal: number; cantidad: number; parteCostos: number; iva?: number; ivaNoDescontable?: boolean }): number {
  if (l.cantidad <= 0) throw new Error('La cantidad debe ser mayor que cero.')
  const iva = l.ivaNoDescontable ? (l.iva ?? 0) : 0
  return Math.round((l.subtotal + l.parteCostos + iva) / l.cantidad)
}

/** Costo promedio ponderado = (stock anterior × costo anterior + cantidad nueva × costo nuevo) / stock total. */
export function promedioPonderado(stockAnterior: number, costoAnterior: number, cantidadNueva: number, costoNuevo: number): number {
  const anterior = Math.max(0, stockAnterior) // si había stock negativo o cero, manda el costo nuevo
  const total = anterior + cantidadNueva
  if (total <= 0) return costoNuevo
  return Math.round((anterior * costoAnterior + cantidadNueva * costoNuevo) / total)
}

/**
 * Deshace una entrada en el promedio (al anular una factura):
 * costo anterior = (stock actual × costo actual − cantidad × costo de la entrada) / (stock actual − cantidad).
 * Si no queda stock o el resultado no tiene sentido, se conserva el costo actual.
 */
export function revertirPromedio(stockActual: number, costoActual: number, cantidad: number, costoEntrada: number): number {
  const queda = stockActual - cantidad
  if (queda <= 0) return costoActual
  const valor = stockActual * costoActual - cantidad * costoEntrada
  if (valor < 0) return costoActual
  return Math.round(valor / queda)
}

/** Precio sugerido = costo × (1 + margen %), redondeado hacia arriba a la centena (o al múltiplo indicado). */
export function precioSugerido(costo: number, margenPct: number, redondeo = 100): number {
  if (costo <= 0) return 0
  const bruto = costo * (1 + margenPct / 100)
  return redondeo > 1 ? Math.ceil(Math.round(bruto) / redondeo) * redondeo : Math.round(bruto)
}

/** Utilidad y margen real de una venta. */
export function utilidad(precio: number, costo: number): { utilidad: number; margenPct: number } {
  const u = precio - costo
  return { utilidad: u, margenPct: precio > 0 ? Math.round((u / precio) * 1000) / 10 : 0 }
}

/** IVA que va incluido en un precio de venta: 119.000 con 19 % → 19.000. */
export function ivaIncluido(total: number, ivaPct: number): number {
  if (ivaPct <= 0 || total <= 0) return 0
  return Math.round((total * ivaPct) / (100 + ivaPct))
}

// ── Combos ──

export type ItemCombo =
  | { tipo: 'producto'; productoId: number; cantidad: number; costo: number }
  | {
      tipo: 'fragancia'
      /** Producto de la esencia elegida (ml) y del frasco elegido (und). */
      esenciaProductoId: number
      frascoProductoId: number
      tamanoMl: number
      /** Se da el porcentaje o directamente los ml de esencia. */
      porcentaje?: number
      ml?: number
      costoMl: number
      costoFrasco: number
      /** Alcohol y fijador: no es inventario, solo suma al costo. */
      costoMlAlcohol?: number
      cantidad?: number
    }

/**
 * Lo que descuenta un combo del inventario (producto → cantidad en su unidad) y su costo total.
 * `veces` es cuántos combos se venden.
 */
export function consumoCombo(items: ItemCombo[], veces = 1): { consumo: Map<number, number>; costo: number } {
  if (!Number.isInteger(veces) || veces <= 0) throw new Error('La cantidad de combos debe ser mayor que cero.')
  const consumo = new Map<number, number>()
  const sumar = (id: number, n: number): void => { consumo.set(id, (consumo.get(id) ?? 0) + n) }
  let costo = 0
  for (const it of items) {
    if (it.tipo === 'producto') {
      if (it.cantidad <= 0) throw new Error('Cada producto del combo debe tener cantidad mayor que cero.')
      sumar(it.productoId, it.cantidad * veces)
      costo += it.cantidad * it.costo * veces
    } else {
      const n = (it.cantidad ?? 1) * veces
      const ml = it.ml ?? (it.porcentaje !== undefined ? mlEsencia(it.tamanoMl, it.porcentaje) : NaN)
      if (!Number.isInteger(ml) || ml <= 0) throw new Error('Elige el porcentaje o los ml de esencia de la fragancia.')
      if (ml > it.tamanoMl) throw new Error('Los ml de esencia no pueden ser más que el tamaño del frasco.')
      sumar(it.esenciaProductoId, ml * n)
      sumar(it.frascoProductoId, n)
      costo += (ml * it.costoMl + (it.tamanoMl - ml) * (it.costoMlAlcohol ?? 0) + it.costoFrasco) * n
    }
  }
  return { consumo, costo }
}

/** Productos del consumo que no alcanzan (para avisar antes de confirmar la venta). */
export function faltantes(consumo: Map<number, number>, stock: Map<number, number>): { productoId: number; necesita: number; hay: number }[] {
  return [...consumo].filter(([id, n]) => (stock.get(id) ?? 0) < n).map(([id, n]) => ({ productoId: id, necesita: n, hay: stock.get(id) ?? 0 }))
}
