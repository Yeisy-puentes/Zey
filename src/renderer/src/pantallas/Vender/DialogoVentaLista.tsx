// Diálogo "¡Venta lista!" con confeti y lo que se descontó del inventario.
import { useEffect, useState } from 'react'
import type { DatosEmpresa, ResultadoCobro, VentaDetalle } from '@compartido/tipos'
import { pedir, zey } from '@/api'
import { ReciboParaImprimir, imprimirRecibo, textoRecibo } from '@/componentes/comunes/Recibo'
import { formatoPesos } from '@compartido/reglas/dinero'
import Dialogo from '@/componentes/comunes/Dialogo'
import Confeti from '@/componentes/comunes/Confeti'

const ITEM = { padding: '11px 14px', borderRadius: 14, background: 'rgba(var(--ov),.07)', fontSize: 14, fontWeight: 700 }

export default function DialogoVentaLista({ venta, empresa, onCerrar }: { venta: ResultadoCobro | null; empresa: DatosEmpresa | null; onCerrar: () => void }): JSX.Element | null {
  // Detalle de la venta para el recibo
  const [detalle, setDetalle] = useState<VentaDetalle | null>(null)
  useEffect(() => {
    setDetalle(null)
    if (venta) pedir(zey.ventas.detalle(venta.ventaId)).then(setDetalle).catch(() => setDetalle(null))
  }, [venta])
  const listo = !!detalle && !!empresa
  return (
    <Dialogo abierto={!!venta} titulo="Venta registrada" onCerrar={onCerrar} velo="rgba(20,17,43,.7)" detras={<Confeti />}
      estiloPanel={{ maxWidth: 440, padding: 32, borderRadius: 28, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, animation: 'pop .35s cubic-bezier(.2,.8,.2,1) both' }}>
      {venta && (
        <>
          <div style={{ width: 90, height: 90, borderRadius: '50%', background: '#2EE6A8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg aria-hidden="true" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#14112B" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" style={{ strokeDasharray: 40, animation: 'ok .6s .2s ease-out both' }} />
            </svg>
          </div>
          <h2 className="grotesca" style={{ margin: 0, fontSize: 30 }}>¡Venta lista!</h2>
          <ReciboParaImprimir venta={detalle} empresa={empresa} />
          <p style={{ margin: 0, color: 'var(--muted)', fontSize: 15 }}>{formatoPesos(venta.total)} en {venta.medioPago.toLowerCase()}</p>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8, textAlign: 'left', width: '100%' }}>
            <li style={{ ...ITEM, animation: 'rise .4s .25s both' }}>Inventario actualizado</li>
            <li style={{ ...ITEM, animation: 'rise .4s .4s both', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              Venta #{venta.ventaId} guardada
              {listo && (
                <a href={`https://wa.me/?text=${encodeURIComponent(textoRecibo(detalle!, empresa!))}`} target="_blank" rel="noreferrer" style={{ fontSize: 13, fontWeight: 800 }}>Enviar recibo por WhatsApp</a>
              )}
            </li>
            {venta.descuentos.map((d, i) => (
              <li key={i} style={{ ...ITEM, background: 'rgba(46,230,168,.14)', animation: `rise .4s ${0.55 + i * 0.12}s both` }}>{d}</li>
            ))}
          </ul>
          <div style={{ display: 'flex', gap: 10, width: '100%' }}>
            <button type="button" onClick={imprimirRecibo} disabled={!listo}
              style={{ flex: 1, height: 50, borderRadius: 14, border: '2px solid rgba(var(--ov),.16)', background: 'rgba(var(--ov),.05)', fontWeight: 800, fontSize: 14, color: 'var(--text)', cursor: 'pointer' }}>
              Imprimir recibo
            </button>
            <button type="button" onClick={onCerrar} autoFocus
              style={{ flex: 1, height: 50, borderRadius: 14, border: 0, background: 'var(--accent)', color: '#FFFFFF', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>
              Nueva venta
            </button>
          </div>
        </>
      )}
    </Dialogo>
  )
}
