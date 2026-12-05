// Bandeja de venta: líneas con + y −, total, medio de pago y botón Cobrar.
import { useState } from 'react'
import type { ConfiguracionFragancias, MedioPago, Producto, ResultadoCobro } from '@compartido/tipos'
import { formatoPesos } from '@compartido/reglas/dinero'
import { mensajeDe, pedir, zey } from '@/api'
import { useBandeja } from '@/estado/bandeja'
import estilos from './Vender.module.css'
import Lista from '@/componentes/comunes/Lista'

const MEDIOS: MedioPago[] = ['Efectivo', 'Tarjeta', 'Nequi']

interface Props {
  productos: Producto[]
  fragancias: ConfiguracionFragancias | null
  onCobrado: (r: ResultadoCobro) => void
}

export default function Bandeja({ productos, fragancias, onCobrado }: Props): JSX.Element {
  const b = useBandeja()
  const [error, setError] = useState('')
  const [cobrando, setCobrando] = useState(false)

  const lineas = productos.filter((p) => (b.productos[p.id] ?? 0) > 0).map((p) => ({ p, cantidad: b.productos[p.id] }))
  const unidades = lineas.reduce((a, l) => a + l.cantidad, 0) + b.fragancias.reduce((a, f) => a + f.cantidad, 0) + b.combos.reduce((a, c) => a + c.cantidad, 0)
  const total = lineas.reduce((a, l) => a + l.cantidad * l.p.precio, 0) + b.fragancias.reduce((a, f) => a + f.cantidad * f.precio, 0) + b.combos.reduce((a, c) => a + c.cantidad * c.precio, 0)
  const vacia = unidades === 0

  /** ¿Se puede sumar una unidad más de esta fragancia? Revisa esencia y frascos contando lo ya reservado. */
  const alcanzaOtra = (esenciaId: number, frascoId: number, ml: number): boolean => {
    const e = fragancias?.esencias.find((x) => x.id === esenciaId)
    const f = fragancias?.frascos.find((x) => x.id === frascoId)
    if (!e || !f) return false
    return e.mlEnBodega - (b.reservas.ml[esenciaId] ?? 0) >= ml && f.stock - (b.reservas.frascos[frascoId] ?? 0) >= 1
  }

  const cobrar = async (): Promise<void> => {
    if (vacia || cobrando) return
    setCobrando(true)
    setError('')
    try {
      onCobrado(await pedir(zey.ventas.cobrar({ medioPago: b.medioPago, lineas: b.lineasCobro })))
    } catch (e) {
      setError(mensajeDe(e))
    } finally {
      setCobrando(false)
    }
  }

  return (
    <aside aria-label="Bandeja de venta" className="panel-lateral" style={{ flex: '1 1 340px', maxWidth: 430, gap: 16, animation: 'rise .7s .15s both', position: 'sticky', top: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <h2 className="grotesca" style={{ margin: 0, fontSize: 26 }}>Bandeja</h2>
        <label>
          <span className="solo-lector">Cliente</span>
          <Lista value="Cliente general" style={{ height: 40, borderRadius: 999, border: '1px solid rgba(var(--ov),.16)', background: 'rgba(var(--ov),.07)', color: 'var(--text)', padding: '0 12px', fontSize: 14 }}>
            <option>Cliente general</option>
          </Lista>
        </label>
      </div>

      {vacia && (
        <div style={{ padding: '34px 14px', border: '2px dashed rgba(var(--ov),.25)', borderRadius: 18, textAlign: 'center', color: 'var(--muted)', fontSize: 15, fontWeight: 600 }}>
          Toca un perfume para agregarlo
        </div>
      )}

      <ul aria-live="polite" aria-label="Productos en la bandeja" style={{ listStyle: 'none', margin: 0, padding: 0, display: vacia ? 'none' : 'flex', flexDirection: 'column', gap: 10, maxHeight: 360, overflow: 'auto' }}>
        {lineas.map(({ p, cantidad }) => (
          <Linea key={`p${p.id}`} nombre={p.nombre} detalle={`${formatoPesos(p.precio)} c/u`} color={p.color} cantidad={cantidad}
            subtotal={cantidad * p.precio} puedeSumar={cantidad < p.existencias}
            onCambiar={(n) => b.ponerProducto(p.id, n)} />
        ))}
        {b.fragancias.map((f) => (
          <Linea key={f.clave} nombre={f.nombre} detalle={`${f.detalle} · ${formatoPesos(f.precio)}`} color={f.color} cantidad={f.cantidad}
            subtotal={f.cantidad * f.precio} puedeSumar={alcanzaOtra(f.esenciaId, f.frascoId, f.mlPorUnidad)}
            onCambiar={(n) => b.ponerFragancia(f.clave, n)} />
        ))}
        {b.combos.map((c) => (
          <Linea key={c.clave} nombre={c.nombre} detalle={`${c.detalle} · ${c.precio ? formatoPesos(c.precio) : 'regalo'}`} color={c.color} cantidad={c.cantidad}
            subtotal={c.cantidad * c.precio} puedeSumar onCambiar={(n) => b.ponerCombo(c.clave, n)} />
        ))}
      </ul>

      <div style={{ borderTop: '1px solid rgba(var(--ov),.12)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14, color: 'var(--muted)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Productos</span><span className="numeros" style={{ fontWeight: 700 }}>{unidades}</span></div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', color: 'var(--text)' }}>
          <span style={{ fontSize: 16, fontWeight: 700 }}>Total</span>
          <span className="grotesca numeros" style={{ fontSize: 42, letterSpacing: '-.04em' }}>{formatoPesos(total)}</span>
        </div>
      </div>

      <div role="group" aria-label="Medio de pago" style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 8 }}>
        {MEDIOS.map((m) => (
          <button key={m} type="button" className={estilos.pago} aria-pressed={b.medioPago === m} onClick={() => b.setMedioPago(m)}>{m}</button>
        ))}
      </div>

      {error && <div role="alert" className="aviso-error">{error}</div>}

      <button type="button" onClick={cobrar} disabled={vacia || cobrando}
        style={{ height: 62, borderRadius: 18, border: 0, background: 'var(--accent)', color: '#FFFFFF', fontSize: 18, fontWeight: 800, cursor: vacia ? 'not-allowed' : 'pointer', opacity: vacia ? 0.5 : 1, boxShadow: '0 14px 30px rgba(155,93,229,.45)' }}>
        {cobrando ? 'Cobrando…' : `Cobrar ${formatoPesos(total)}`}
      </button>
    </aside>
  )
}

interface PropsLinea {
  nombre: string
  detalle: string
  color: string
  cantidad: number
  subtotal: number
  puedeSumar: boolean
  onCambiar: (n: number) => void
}

/** Una línea de la bandeja: nombre y subtotal arriba; detalle y botones − / + abajo. */
function Linea({ nombre, detalle, color, cantidad, subtotal, puedeSumar, onCambiar }: PropsLinea): JSX.Element {
  return (
    <li className={estilos.lineaBandeja}>
      <span aria-hidden="true" style={{ width: 10, alignSelf: 'stretch', borderRadius: 999, background: color, flex: 'none' }} />
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
          <span style={{ fontWeight: 700, fontSize: 14 }}>{nombre}</span>
          <span className="numeros" style={{ fontWeight: 800, whiteSpace: 'nowrap' }}>{formatoPesos(subtotal)}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 12, color: 'var(--muted)', minWidth: 0 }}>{detalle}</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flex: 'none' }}>
            <button type="button" className={estilos.masMenos} aria-label={`Quitar una unidad de ${nombre}`} onClick={() => onCambiar(cantidad - 1)}>−</button>
            <span className="numeros" style={{ minWidth: 24, textAlign: 'center', fontWeight: 800 }}>{cantidad}</span>
            <button type="button" className={estilos.masMenos} aria-label={`Agregar una unidad de ${nombre}`} disabled={!puedeSumar} onClick={() => onCambiar(cantidad + 1)}>+</button>
          </div>
        </div>
      </div>
    </li>
  )
}
