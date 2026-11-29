// Ventas de hoy: lista, vista previa del recibo, imprimir, enviar por WhatsApp y anular (con permiso).
import { useEffect, useState } from 'react'
import type { DatosEmpresa, VentaDetalle } from '@compartido/tipos'
import { formatoPesos } from '@compartido/reglas/dinero'
import { mensajeDe, pedir, zey } from '@/api'
import { useSesion } from '@/estado/sesion'
import Dialogo from '@/componentes/comunes/Dialogo'
import { Recibo, ReciboParaImprimir, imprimirRecibo, textoRecibo } from '@/componentes/comunes/Recibo'

interface Props {
  abierto: boolean
  empresa: DatosEmpresa | null
  onCerrar: () => void
  /** Se anuló una venta: hay que recargar productos y fragancias. */
  onAnulada: () => void
}

export default function VentasDeHoy({ abierto, empresa, onCerrar, onAnulada }: Props): JSX.Element | null {
  const { puede } = useSesion()
  const [ventas, setVentas] = useState<VentaDetalle[]>([])
  const [sel, setSel] = useState<VentaDetalle | null>(null)
  const [confirmar, setConfirmar] = useState(false)
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null)

  const cargar = async (elegir?: number): Promise<void> => {
    const v = await pedir(zey.ventas.hoy())
    setVentas(v)
    setSel(v.find((x) => x.id === elegir) ?? v[0] ?? null)
  }

  useEffect(() => {
    if (!abierto) return
    setConfirmar(false)
    setAviso(null)
    cargar().catch((e) => setAviso({ ok: false, texto: mensajeDe(e) }))
  }, [abierto])

  const anular = async (): Promise<void> => {
    if (!sel) return
    try {
      await pedir(zey.ventas.anular(sel.id))
      setConfirmar(false)
      setAviso({ ok: true, texto: `Venta #${sel.id} anulada: lo vendido volvió al inventario.` })
      await cargar(sel.id)
      onAnulada()
    } catch (e) { setAviso({ ok: false, texto: mensajeDe(e) }) }
  }

  const activas = ventas.filter((v) => !v.anulada)
  const boton = { height: 44, padding: '0 16px', borderRadius: 12, border: 0, fontWeight: 800, fontSize: 14, cursor: 'pointer' }

  return (
    <Dialogo abierto={abierto} titulo="Ventas de hoy" onCerrar={onCerrar} estiloPanel={{ maxWidth: 860, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
        <h2 className="grotesca" style={{ margin: 0, fontSize: 26 }}>Ventas de hoy</h2>
        <span style={{ fontSize: 14, color: 'var(--muted)' }}>{activas.length} {activas.length === 1 ? 'venta' : 'ventas'} · <strong className="numeros" style={{ color: 'var(--text)' }}>{formatoPesos(activas.reduce((a, v) => a + v.total, 0))}</strong></span>
      </div>
      {ventas.length === 0 ? (
        <p style={{ margin: 0, color: 'var(--muted)' }}>Todavía no hay ventas hoy.</p>
      ) : (
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <ul aria-label="Ventas" style={{ flex: '1 1 300px', listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 440, overflowY: 'auto' }}>
            {ventas.map((v) => {
              const on = v.id === sel?.id
              const hora = new Date(v.fecha.replace(' ', 'T') + 'Z').toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })
              return (
                <li key={v.id}>
                  <button type="button" aria-pressed={on} onClick={() => { setSel(v); setConfirmar(false); setAviso(null) }}
                    style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 14, border: `2px solid ${on ? '#FFB627' : 'transparent'}`, background: 'rgba(var(--ov),.06)', color: 'var(--text)', cursor: 'pointer', textAlign: 'left', opacity: v.anulada ? 0.6 : 1 }}>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: 'block', fontWeight: 700, fontSize: 14 }}>#{v.id} · {hora}</span>
                      <span style={{ display: 'block', fontSize: 12, color: 'var(--muted)' }}>{v.medioPago} · {v.vendedor || '—'}{v.anulada ? ' · anulada' : ''}</span>
                    </span>
                    <strong className="numeros" style={{ textDecoration: v.anulada ? 'line-through' : 'none' }}>{formatoPesos(v.total)}</strong>
                  </button>
                </li>
              )
            })}
          </ul>
          {sel && empresa && (
            <div style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
              <div aria-label="Vista previa del recibo" style={{ borderRadius: 12, overflow: 'hidden', boxShadow: '0 10px 30px rgba(0,0,0,.35)', maxWidth: '100%' }}>
                <Recibo venta={sel} empresa={empresa} />
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                <button type="button" onClick={imprimirRecibo} style={{ ...boton, background: 'var(--accent)', color: '#FFFFFF' }}>Imprimir recibo</button>
                <a href={`https://wa.me/?text=${encodeURIComponent(textoRecibo(sel, empresa))}`} target="_blank" rel="noreferrer"
                  style={{ ...boton, background: '#2EE6A8', color: '#14112B', display: 'flex', alignItems: 'center', textDecoration: 'none' }}>WhatsApp</a>
                {puede('anular_ventas') && !sel.anulada && !confirmar && (
                  <button type="button" onClick={() => setConfirmar(true)} style={{ ...boton, background: 'transparent', color: 'var(--badt)', border: '2px solid rgba(255,107,107,.5)' }}>Anular venta</button>
                )}
              </div>
              {confirmar && (
                <div role="alert" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center', fontSize: 14, fontWeight: 700 }}>
                  ¿Anular la venta #{sel.id} por {formatoPesos(sel.total)}? Lo vendido vuelve al inventario.
                  <button type="button" onClick={anular} style={{ ...boton, height: 38, background: '#FF6B6B', color: '#14112B' }}>Sí, anular</button>
                  <button type="button" onClick={() => setConfirmar(false)} style={{ ...boton, height: 38, background: 'transparent', color: 'var(--text)', border: '1px solid rgba(var(--ov),.2)' }}>No</button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
      {aviso && <div role={aviso.ok ? 'status' : 'alert'} style={{ fontSize: 14, fontWeight: 800, color: aviso.ok ? 'var(--okt)' : 'var(--badt)' }}>{aviso.texto}</div>}
      <button type="button" onClick={onCerrar} style={{ alignSelf: 'flex-end', ...boton, background: 'transparent', color: 'var(--text)', border: '1px solid rgba(var(--ov),.2)' }}>Cerrar</button>
      <ReciboParaImprimir venta={sel} empresa={empresa} />
    </Dialogo>
  )
}
