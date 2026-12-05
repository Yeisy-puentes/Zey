// Panel de detalle: pestañas "Resumen" (tanque con olas, datos clave y movimiento manual) y "Movimientos" (kárdex).
import { useState, type FormEvent } from 'react'
import type { Movimiento, Producto, TipoMovimientoManual } from '@compartido/tipos'
import { formatoPesos, leerEntero } from '@compartido/reglas/dinero'
import { proporcionStock } from '@compartido/reglas/stock'
import { mensajeDe, pedir, zey } from '@/api'
import { formatoFecha, formatoVence } from '@/utilidades'
import Tanque from '@/componentes/comunes/Tanque'
import Lista from '@/componentes/comunes/Lista'

const TIPOS: [TipoMovimientoManual, string][] = [['entrada', 'Entrada'], ['salida', 'Salida'], ['ajuste', 'Ajuste'], ['devolucion', 'Devolución']]
export const NOMBRE_MOVIMIENTO: Record<string, string> = {
  venta: 'Venta', entrada: 'Entrada', salida: 'Salida', ajuste: 'Ajuste de inventario', devolucion: 'Devolución',
  compra: 'Compra', anulacion_compra: 'Compra anulada', regalo: 'Regalo'
}
const COLOR_MOVIMIENTO: Record<string, string> = {
  venta: '#2EE6A8', entrada: '#4CC9F0', salida: '#FFB627', ajuste: '#9B5DE5', devolucion: '#F15BB5',
  compra: '#4CC9F0', anulacion_compra: '#FF6B6B', regalo: '#F15BB5'
}

interface Props {
  producto: Producto
  movimientos: Movimiento[]
  /** Sin permiso de editar no se muestran "Editar" ni el formulario de movimiento. */
  puedeEditar: boolean
  onEditar: () => void
  onMovimiento: (p: Producto) => void
}

export default function DetalleProducto({ producto: p, movimientos, puedeEditar, onEditar, onMovimiento }: Props): JSX.Element {
  const [vista, setVista] = useState<'resumen' | 'movimientos'>('resumen')
  const [tipo, setTipo] = useState<TipoMovimientoManual>('entrada')
  const [cantidad, setCantidad] = useState('1')
  const [nota, setNota] = useState('')
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null)
  const [enviando, setEnviando] = useState(false)

  const nivel = Math.round(Math.min(1, proporcionStock(p.existencias, p.stockMinimo)) * 100)
  const u = p.unidad

  const registrar = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    setEnviando(true)
    try {
      const actualizado = await pedir(zey.productos.registrarMovimiento({ productoId: p.id, tipo, cantidad: leerEntero(cantidad), nota }))
      setMensaje({ ok: true, texto: `Listo: ahora hay ${actualizado.existencias} ${u}.` })
      setCantidad(tipo === 'ajuste' ? String(actualizado.existencias) : '1')
      setNota('')
      onMovimiento(actualizado)
    } catch (err) {
      setMensaje({ ok: false, texto: mensajeDe(err) })
    } finally {
      setEnviando(false)
    }
  }

  const cambiarTipo = (t: TipoMovimientoManual): void => {
    setTipo(t)
    setMensaje(null)
    setCantidad(t === 'ajuste' ? String(p.existencias) : '1')
  }

  const caja = { background: 'rgba(var(--ov),.07)', borderRadius: 14, padding: 10 }
  const etiqueta = { fontSize: 12, color: 'var(--muted)' }

  return (
    <aside aria-label="Detalle del producto" className="panel-lateral" style={{ flex: '1 1 340px', minWidth: 0, maxWidth: 420, position: 'sticky', top: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          <h2 className="titulo-seccion">{p.nombre}</h2>
          <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>{p.tipo} · {p.codigo || 'Sin código'}{p.lote ? ` · Lote ${p.lote}` : ''}</div>
        </div>
        {puedeEditar && <button type="button" onClick={onEditar} className="boton boton-borde" style={{ height: 38, padding: '0 14px', fontSize: 13 }}>Editar</button>}
      </div>

      <div role="tablist" aria-label="Vista del producto" style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 999, background: 'rgba(var(--ov),.07)' }}>
        {([['resumen', 'Resumen'], ['movimientos', 'Movimientos']] as const).map(([v, n]) => (
          <button key={v} type="button" role="tab" aria-selected={vista === v} onClick={() => setVista(v)}
            style={{ flex: 1, height: 38, borderRadius: 999, border: 0, fontWeight: 800, fontSize: 14, cursor: 'pointer', transition: 'all .25s',
              background: vista === v ? 'var(--accent)' : 'transparent', color: vista === v ? '#FFFFFF' : 'var(--text)' }}>
            {n}{v === 'movimientos' && movimientos.length ? ` (${movimientos.length})` : ''}
          </button>
        ))}
      </div>

      {vista === 'resumen' ? (
        <>
          <Tanque color={p.color} nivel={nivel} burbujas={false}>
            <div className="grotesca" style={{ position: 'absolute', top: 14, left: 16, fontSize: 34 }}>
              {p.existencias} <span style={{ fontSize: 15, fontWeight: 700 }}>{u === 'und' ? 'unidades' : u}</span>
            </div>
          </Tanque>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 8 }}>
            <div style={caja}><div style={etiqueta}>Mínimo</div><div style={{ fontWeight: 800, fontSize: 18 }}>{p.stockMinimo} <span style={{ fontSize: 12 }}>{u}</span></div></div>
            <div style={caja}><div style={etiqueta}>Costo / {u}</div><div className="numeros" style={{ fontWeight: 800, fontSize: 14, whiteSpace: 'nowrap' }}>{formatoPesos(p.costo)}</div></div>
            <div style={caja}><div style={etiqueta}>Precio</div><div className="numeros" style={{ fontWeight: 800, fontSize: 14, whiteSpace: 'nowrap' }}>{p.precio ? formatoPesos(p.precio) : '—'}</div></div>
            <div style={caja}><div style={etiqueta}>Margen</div><div style={{ fontWeight: 800, fontSize: 14 }}>{String(p.margenEfectivo).replace('.', ',')} %{p.margen === null ? <span style={{ fontSize: 11, color: 'var(--muted)' }}> (cat.)</span> : ''}</div></div>
            <div style={caja}><div style={etiqueta}>Valor en bodega</div><div className="numeros" style={{ fontWeight: 800, fontSize: 14, whiteSpace: 'nowrap' }}>{formatoPesos(p.existencias * p.costo)}</div></div>
            <div style={caja}><div style={etiqueta}>Vence</div><div style={{ fontWeight: 800, fontSize: 14, whiteSpace: 'nowrap' }}>{formatoVence(p.vence)}</div></div>
          </div>

          {puedeEditar && <form onSubmit={registrar} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <label className="etiqueta-campo" style={{ flex: '1 1 120px' }}>Movimiento
                <Lista className="campo" value={tipo} onChange={(e) => cambiarTipo(e.target.value as TipoMovimientoManual)} style={{ padding: '0 10px', fontSize: 14 }}>
                  {TIPOS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
                </Lista>
              </label>
              <label className="etiqueta-campo" style={{ flex: '1 1 80px' }}>{tipo === 'ajuste' ? `Existencia real (${u})` : `Cantidad (${u})`}
                <input className="campo" type="number" min={0} step={1} inputMode="numeric" value={cantidad}
                  onChange={(e) => { setCantidad(e.target.value); setMensaje(null) }} style={{ fontSize: 14 }} />
              </label>
            </div>
            <label className="etiqueta-campo">Motivo (opcional)
              <input className="campo" value={nota} maxLength={200} onChange={(e) => setNota(e.target.value)} placeholder="Ej. conteo de fin de mes, frasco roto" style={{ fontSize: 14 }} />
            </label>
            <button type="submit" disabled={enviando} style={{ height: 52, borderRadius: 16, border: 0, background: 'var(--accent)', color: '#FFFFFF', fontWeight: 800, fontSize: 15, cursor: 'pointer', boxShadow: '0 12px 26px rgba(155,93,229,.4)' }}>
              Registrar movimiento
            </button>
            {mensaje && (
              <div role={mensaje.ok ? 'status' : 'alert'} style={{ fontSize: 13, fontWeight: 800, color: mensaje.ok ? 'var(--okt)' : 'var(--badt)' }}>{mensaje.texto}</div>
            )}
          </form>}
        </>
      ) : (
        <Kardex movimientos={movimientos} unidad={u} />
      )}
    </aside>
  )
}

/** Kárdex: cada entrada y salida con fecha, cantidad, costo, usuario y existencia que quedó. */
function Kardex({ movimientos, unidad }: { movimientos: Movimiento[]; unidad: string }): JSX.Element {
  if (!movimientos.length) return <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14 }}>Sin movimientos todavía.</p>
  const celda = { padding: '8px 6px', borderTop: '1px solid rgba(var(--ov),.08)', verticalAlign: 'top' as const }
  return (
    <div style={{ overflow: 'auto', maxHeight: 520 }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
        <caption className="solo-lector">Kárdex del producto, del más reciente al más antiguo</caption>
        <thead>
          <tr style={{ textAlign: 'left', color: 'var(--muted)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '.04em', position: 'sticky', top: 0, background: 'var(--card)' }}>
            <th scope="col" style={{ padding: 6 }}>Movimiento</th>
            <th scope="col" style={{ padding: 6, textAlign: 'right' }}>Cantidad</th>
            <th scope="col" style={{ padding: 6, textAlign: 'right' }}>Costo</th>
            <th scope="col" style={{ padding: 6, textAlign: 'right' }}>Saldo</th>
          </tr>
        </thead>
        <tbody>
          {movimientos.map((m, i) => (
            <tr key={m.id} style={{ animation: 'rise .35s both', animationDelay: `${Math.min(i, 12) * 25}ms` }}>
              <td style={celda}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                  <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', background: COLOR_MOVIMIENTO[m.tipo] ?? '#C9C4E6' }} />
                  {NOMBRE_MOVIMIENTO[m.tipo] ?? m.tipo}
                </span>
                <span style={{ display: 'block', fontSize: 11, color: 'var(--muted)' }}>{[formatoFecha(m.fecha), m.nota, m.usuario].filter(Boolean).join(' · ')}</span>
              </td>
              <td className="numeros" style={{ ...celda, textAlign: 'right', fontWeight: 800, whiteSpace: 'nowrap', color: m.cantidad > 0 ? 'var(--okt)' : 'var(--text)' }}>
                {m.cantidad > 0 ? `+${m.cantidad}` : `−${Math.abs(m.cantidad)}`} <span style={{ fontSize: 11, fontWeight: 600 }}>{unidad}</span>
              </td>
              <td className="numeros" style={{ ...celda, textAlign: 'right', whiteSpace: 'nowrap' }}>{m.costoUnitario !== null ? formatoPesos(m.costoUnitario) : '—'}</td>
              <td className="numeros" style={{ ...celda, textAlign: 'right', fontWeight: 700 }}>{m.saldo}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
