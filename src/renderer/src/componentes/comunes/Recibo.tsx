// Recibo de venta: logo, datos de la empresa, detalle, total, medio de pago y mensaje al pie.
// Se ve igual en pantalla (vista previa) y al imprimir; siempre en blanco y negro, sin importar el tema.
import { createPortal } from 'react-dom'
import type { DatosEmpresa, VentaDetalle } from '@compartido/tipos'
import { formatoPesos } from '@compartido/reglas/dinero'

/** Ancho del papel según la impresora elegida en Ajustes · Empresa. */
export function anchoRecibo(impresora: string): string {
  if (/58/.test(impresora)) return '48mm'
  if (/80/.test(impresora)) return '72mm'
  return '120mm'
}

export function Recibo({ venta, empresa }: { venta: VentaDetalle; empresa: DatosEmpresa }): JSX.Element {
  const fecha = new Date(venta.fecha.replace(' ', 'T') + 'Z')
  return (
    <div className="recibo" style={{ width: anchoRecibo(empresa.impresora) }}>
      {empresa.logo && <img src={empresa.logo} alt="" className="recibo-logo" />}
      <div className="recibo-empresa">{empresa.nombre}</div>
      {empresa.nit && <div>NIT {empresa.nit}</div>}
      {empresa.direccion && <div>{empresa.direccion}</div>}
      {empresa.telefono && <div>Tel. {empresa.telefono}</div>}
      <div className="recibo-linea" />
      <div>Venta #{venta.id}</div>
      <div>{fecha.toLocaleString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</div>
      {venta.vendedor && <div>Atendió: {venta.vendedor}</div>}
      {venta.anulada && <div className="recibo-anulada">VENTA ANULADA</div>}
      <div className="recibo-linea" />
      {venta.lineas.map((l, i) => (
        <div key={i} className="recibo-item">
          <div>{l.descripcion}</div>
          <div className="recibo-fila"><span>{l.cantidad} × {formatoPesos(l.precioUnitario)}</span><span>{formatoPesos(l.cantidad * l.precioUnitario)}</span></div>
        </div>
      ))}
      <div className="recibo-linea" />
      <div className="recibo-fila recibo-total"><span>TOTAL</span><span>{formatoPesos(venta.total)}</span></div>
      <div className="recibo-fila"><span>Pago</span><span>{venta.medioPago}</span></div>
      <div className="recibo-linea" />
      {empresa.mensajeRecibo && <div className="recibo-pie">{empresa.mensajeRecibo}</div>}
    </div>
  )
}

/**
 * Imprime un recibo con el diálogo de impresión del sistema (sirve para impresoras térmicas y normales).
 * Se dibuja en una capa aparte que solo se ve al imprimir.
 */
export function imprimirRecibo(): void {
  window.print()
}

/** Capa que solo aparece al imprimir (el resto de Zey se oculta). */
export function ReciboParaImprimir({ venta, empresa }: { venta: VentaDetalle | null; empresa: DatosEmpresa | null }): JSX.Element | null {
  if (!venta || !empresa) return null
  return createPortal(<div id="recibo-imprimible"><Recibo venta={venta} empresa={empresa} /></div>, document.body)
}

/** Texto del recibo para enviarlo por WhatsApp. */
export function textoRecibo(venta: VentaDetalle, empresa: DatosEmpresa): string {
  return [
    `*${empresa.nombre}*`,
    `Venta #${venta.id}`,
    ...venta.lineas.map((l) => `• ${l.cantidad} × ${l.descripcion}: ${formatoPesos(l.cantidad * l.precioUnitario)}`),
    `*Total: ${formatoPesos(venta.total)}* (${venta.medioPago.toLowerCase()})`,
    empresa.mensajeRecibo
  ].filter(Boolean).join('\n')
}
