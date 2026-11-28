// Panel de detalle: tanque con olas, datos clave, formulario de movimiento e historial.
import { useState, type FormEvent } from 'react'
import type { DatosMovimiento, Movimiento, Producto } from '@compartido/tipos'
import { formatoPesos, leerEntero } from '@compartido/reglas/dinero'
import { proporcionStock } from '@compartido/reglas/stock'
import { mensajeDe, pedir, zey } from '@/api'
import { formatoFecha, formatoVence } from '@/utilidades'
import Tanque from '@/componentes/comunes/Tanque'

type TipoManual = DatosMovimiento['tipo']
const TIPOS: [TipoManual, string][] = [['entrada', 'Entrada'], ['salida', 'Salida'], ['ajuste', 'Ajuste'], ['devolucion', 'Devolución']]
const NOMBRE_TIPO: Record<string, string> = { venta: 'Venta', entrada: 'Entrada', salida: 'Salida', ajuste: 'Ajuste de inventario', devolucion: 'Devolución' }

interface Props {
  producto: Producto
  movimientos: Movimiento[]
  /** Sin permiso de editar no se muestran "Editar" ni el formulario de movimiento. */
  puedeEditar: boolean
  onEditar: () => void
  onMovimiento: (p: Producto) => void
}

export default function DetalleProducto({ producto: p, movimientos, puedeEditar, onEditar, onMovimiento }: Props): JSX.Element {
  const [tipo, setTipo] = useState<TipoManual>('entrada')
  const [cantidad, setCantidad] = useState('1')
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null)
  const [enviando, setEnviando] = useState(false)

  const nivel = Math.round(Math.min(1, proporcionStock(p.existencias, p.stockMinimo)) * 100)

  const registrar = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    setEnviando(true)
    try {
      const actualizado = await pedir(zey.productos.registrarMovimiento({ productoId: p.id, tipo, cantidad: leerEntero(cantidad) }))
      setMensaje({ ok: true, texto: `Listo: ahora hay ${actualizado.existencias} unidades.` })
      setCantidad(tipo === 'ajuste' ? String(actualizado.existencias) : '1')
      onMovimiento(actualizado)
    } catch (err) {
      setMensaje({ ok: false, texto: mensajeDe(err) })
    } finally {
      setEnviando(false)
    }
  }

  const cambiarTipo = (t: TipoManual): void => {
    setTipo(t)
    setMensaje(null)
    setCantidad(t === 'ajuste' ? String(p.existencias) : '1')
  }

  const caja = { background: 'rgba(var(--ov),.07)', borderRadius: 14, padding: 10 }

  return (
    <aside aria-label="Detalle del producto" className="panel-lateral" style={{ flex: '1 1 320px', maxWidth: 400, position: 'sticky', top: 20 }}>
      <Tanque color={p.color} nivel={nivel} burbujas={false}>
        <div className="grotesca" style={{ position: 'absolute', top: 14, left: 16, fontSize: 34 }}>
          {p.existencias} <span style={{ fontSize: 15, fontWeight: 700 }}>unidades</span>
        </div>
      </Tanque>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          <h2 className="titulo-seccion">{p.nombre}</h2>
          <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>{p.codigo || 'Sin código'} · Lote {p.lote || '—'}</div>
        </div>
        {puedeEditar && <button type="button" onClick={onEditar} className="boton boton-borde" style={{ height: 38, padding: '0 14px', fontSize: 13 }}>Editar</button>}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 8 }}>
        <div style={caja}><div style={{ fontSize: 12, color: 'var(--muted)' }}>Mínimo</div><div style={{ fontWeight: 800, fontSize: 18 }}>{p.stockMinimo}</div></div>
        <div style={caja}><div style={{ fontSize: 12, color: 'var(--muted)' }}>Precio</div><div className="numeros" style={{ fontWeight: 800, fontSize: 14, whiteSpace: 'nowrap' }}>{formatoPesos(p.precio)}</div></div>
        <div style={caja}><div style={{ fontSize: 12, color: 'var(--muted)' }}>Vence</div><div style={{ fontWeight: 800, fontSize: 14, whiteSpace: 'nowrap' }}>{formatoVence(p.vence)}</div></div>
      </div>

      {puedeEditar && <form onSubmit={registrar} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <label className="etiqueta-campo" style={{ flex: '1 1 120px' }}>Movimiento
            <select className="campo" value={tipo} onChange={(e) => cambiarTipo(e.target.value as TipoManual)} style={{ padding: '0 10px', fontSize: 14 }}>
              {TIPOS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
            </select>
          </label>
          <label className="etiqueta-campo" style={{ flex: '1 1 80px' }}>{tipo === 'ajuste' ? 'Existencia real' : 'Cantidad'}
            <input className="campo" type="number" min={0} step={1} inputMode="numeric" value={cantidad}
              onChange={(e) => { setCantidad(e.target.value); setMensaje(null) }} style={{ fontSize: 14 }} />
          </label>
        </div>
        <button type="submit" disabled={enviando} style={{ height: 52, borderRadius: 16, border: 0, background: 'var(--accent)', color: '#FFFFFF', fontWeight: 800, fontSize: 15, cursor: 'pointer', boxShadow: '0 12px 26px rgba(155,93,229,.4)' }}>
          Registrar movimiento
        </button>
        {mensaje && (
          <div role={mensaje.ok ? 'status' : 'alert'} style={{ fontSize: 13, fontWeight: 800, color: mensaje.ok ? 'var(--okt)' : 'var(--badt)' }}>{mensaje.texto}</div>
        )}
      </form>}

      <h3 style={{ margin: '4px 0 0', fontSize: 14, fontWeight: 800 }}>Historial reciente</h3>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
        {movimientos.length === 0 && <li style={{ color: 'var(--muted)' }}>Sin movimientos todavía.</li>}
        {movimientos.map((m) => (
          <li key={m.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '8px 10px', borderRadius: 10, background: 'rgba(var(--ov),.07)' }}>
            <span style={{ minWidth: 0 }}>
              {NOMBRE_TIPO[m.tipo]}{m.nota ? ` · ${m.nota}` : ''}
              <span style={{ display: 'block', fontSize: 11, color: 'var(--muted)' }}>{formatoFecha(m.fecha)}{m.usuario ? ` · ${m.usuario}` : ''}</span>
            </span>
            <strong className="numeros">{m.cantidad > 0 ? `+${m.cantidad}` : `−${Math.abs(m.cantidad)}`}</strong>
          </li>
        ))}
      </ul>
    </aside>
  )
}
