// Compras: pestañas Facturas (facturas de compra enlazadas al inventario) y Proveedores (pedido sugerido y órdenes).
import { useState } from 'react'
import Facturas from './Facturas'
import Proveedores from './Proveedores'

type Pestana = 'facturas' | 'proveedores'

export default function Compras(): JSX.Element {
  const [pestana, setPestana] = useState<Pestana>('facturas')
  const [abrir, setAbrir] = useState<number | null>(null)
  // Cada clic en "+ Nueva factura" cambia este número y abre el formulario.
  const [nueva, setNueva] = useState(0)

  return (
    <main style={{ flex: 1, width: '100%', maxWidth: 1400, margin: '0 auto', padding: '24px 32px 32px', display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="entra" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 14 }}>
        <div>
          <h1 className="titulo-pagina">Compras</h1>
          <p className="subtitulo-pagina">Registra tus facturas: el stock y el costo real se actualizan solos al confirmarlas.</p>
        </div>
        {pestana === 'facturas' && (
          <button type="button" className="boton boton-menta" onClick={() => setNueva((n) => n + 1)}>+ Nueva factura</button>
        )}
      </div>

      <div role="tablist" aria-label="Secciones de compras" style={{ display: 'flex', gap: 6, padding: 6, borderRadius: 999, alignSelf: 'flex-start', background: 'rgba(var(--ov),.07)', border: '1px solid rgba(var(--ov),.1)' }}>
        {([['facturas', 'Facturas'], ['proveedores', 'Proveedores y pedidos']] as const).map(([v, n]) => {
          const on = pestana === v
          return (
            <button key={v} type="button" role="tab" aria-selected={on} onClick={() => { setPestana(v); if (v === 'proveedores') { setNueva(0); setAbrir(null) } }} className={on ? undefined : 'pill'}
              style={{ height: 44, padding: '0 20px', borderRadius: 999, border: 0, fontSize: 15, fontWeight: on ? 800 : 700, cursor: 'pointer',
                background: on ? '#FFB627' : 'transparent', color: on ? '#14112B' : 'var(--text)', transition: 'background .25s, color .25s' }}>
              {n}
            </button>
          )
        })}
      </div>

      {pestana === 'facturas'
        ? <Facturas abrir={abrir} nueva={nueva} />
        : <Proveedores onFacturaCreada={(id) => { setAbrir(id); setPestana('facturas') }} />}
    </main>
  )
}
