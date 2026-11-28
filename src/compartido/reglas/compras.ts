// Reglas de compras (reglas-de-negocio.md · Compras).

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
