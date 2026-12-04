// Reglas de compras (reglas-de-negocio.md · Compras).
import { costoUnitarioReal, repartirMonto, type ModoReparto } from './costos'

/** Cantidad sugerida = stock mínimo − existencias (solo si es mayor que 0). */
export function cantidadSugerida(existencias: number, stockMinimo: number): number {
  return Math.max(0, stockMinimo - existencias)
}

/** Costo de la orden = Σ cantidad × costo. */
export function costoOrden(lineas: { cantidad: number; costo: number }[]): number {
  return lineas.reduce((a, l) => a + l.cantidad * l.costo, 0)
}

/** Avance de la barra de una orden según su estado. */
export function avanceOrden(estado: 'Pedida' | 'En camino' | 'Recibida'): number {
  return estado === 'Recibida' ? 100 : estado === 'En camino' ? 62 : 22
}

/** Enlace de WhatsApp con el mensaje del pedido (lo abre la persona; Zey no envía nada sola). */
export function enlaceWhatsApp(telefono: string, mensaje: string): string | null {
  let n = telefono.replace(/\D/g, '')
  if (!n) return null
  if (n.length === 10 && n.startsWith('3')) n = `57${n}` // celular de Colombia sin indicativo
  return `https://wa.me/${n}?text=${encodeURIComponent(mensaje)}`
}

// ── Facturas de compra ──

export interface EncabezadoCalculo {
  flete: number
  otrosCostos: number
  iva: number
  reparto: ModoReparto
  /** true = el IVA no se puede descontar y suma al costo. */
  ivaNoDescontable: boolean
}

export interface LineaCalculada {
  parteCostos: number
  parteIva: number
  costoUnitario: number
}

/**
 * Reparte flete + otros costos entre las líneas (por valor o por cantidad) y el IVA por valor,
 * y calcula el costo unitario real de cada línea. Lo usan la pantalla (vista previa) y la base (al confirmar).
 */
export function calcularFactura(lineas: { cantidad: number; subtotal: number }[], e: EncabezadoCalculo): { lineas: LineaCalculada[]; subtotal: number; total: number } {
  const base = lineas.map((l) => ({ valor: l.subtotal, cantidad: l.cantidad }))
  const costos = repartirMonto(base, e.flete + e.otrosCostos, e.reparto)
  const ivas = repartirMonto(base, e.iva, 'valor')
  const subtotal = lineas.reduce((a, l) => a + l.subtotal, 0)
  return {
    subtotal,
    total: subtotal + e.flete + e.otrosCostos + e.iva,
    lineas: lineas.map((l, i) => ({
      parteCostos: costos[i],
      parteIva: ivas[i],
      costoUnitario: l.cantidad > 0 ? costoUnitarioReal({ subtotal: l.subtotal, cantidad: l.cantidad, parteCostos: costos[i], iva: ivas[i], ivaNoDescontable: e.ivaNoDescontable }) : 0
    }))
  }
}
