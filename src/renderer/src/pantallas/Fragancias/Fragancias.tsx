// Fragancias preparadas: esencias, porcentajes, tamaños, tabla de precios, frascos y simulador "Así queda".
import { useCallback, useEffect, useState } from 'react'
import type { ConfiguracionFragancias, Esencia, Frasco } from '@compartido/tipos'
import { formatoPesos } from '@compartido/reglas/dinero'
import { mensajeDe, pedir, zey } from '@/api'
import { cascada } from '@/utilidades'
import { FrascoMini } from '@/componentes/comunes/Frascos'
import TablaPrecios from './TablaPrecios'
import AsiQueda from './AsiQueda'
import DialogoEsencia from './DialogoEsencia'
import DialogoFrasco from './DialogoFrasco'

export default function Fragancias(): JSX.Element {
  const [config, setConfig] = useState<ConfiguracionFragancias | null>(null)
  const [error, setError] = useState('')
  const [ie, setIe] = useState(1)
  const [ib, setIb] = useState(2)
  const [ip, setIp] = useState(1)
  const [it, setIt] = useState(1)
  const [esenciaEditar, setEsenciaEditar] = useState<{ abierto: boolean; esencia: Esencia | null }>({ abierto: false, esencia: null })
  const [frascoEditar, setFrascoEditar] = useState<{ abierto: boolean; frasco: Frasco | null }>({ abierto: false, frasco: null })

  const cargar = useCallback(async () => {
    try {
      const c = await pedir(zey.fragancias.obtener())
      setConfig(c)
      setError('')
      return c
    } catch (e) {
      setError(mensajeDe(e))
      return null
    }
  }, [])

  useEffect(() => { cargar() }, [cargar])

  if (!config) {
    return <main style={{ padding: '24px 32px' }}>{error ? <div role="alert" className="aviso-error">{error}</div> : <p>Cargando…</p>}</main>
  }

  const { esencias, frascos } = config
  const E = esencias[Math.min(ie, esencias.length - 1)]
  const B = frascos[Math.min(ib, frascos.length - 1)]

  return (
    <main style={{ flex: 1, width: '100%', maxWidth: 1400, margin: '0 auto', padding: '24px 32px 32px', display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="entra" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 14 }}>
        <div>
          <h1 className="titulo-pagina">Fragancias preparadas</h1>
          <p className="subtitulo-pagina">Crea tus esencias, porcentajes, tamaños y frascos. En la venta el precio sale solo.</p>
        </div>
        <button type="button" className="boton boton-menta" onClick={() => setEsenciaEditar({ abierto: true, esencia: null })}>+ Nueva esencia</button>
      </div>

      {error && <div role="alert" className="aviso-error">{error}</div>}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'flex-start' }}>
        <div style={{ flex: '999 1 600px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 18 }}>
          <section className="tarjeta">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h2 className="titulo-seccion">1. Esencias</h2>
              {E && (
                <button type="button" className="boton boton-borde" style={{ height: 38, fontSize: 13 }} onClick={() => setEsenciaEditar({ abierto: true, esencia: E })}>
                  Editar {E.nombre}
                </button>
              )}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(170px,1fr))', gap: 10 }}>
              {esencias.map((e, i) => {
                const r = e.mlEnBodega / Math.max(e.capacidadMl, 1)
                const [barra, texto] = r < 0.2 ? ['#FF6B6B', 'var(--badt)'] : r < 0.5 ? ['#FFB627', 'var(--warnt)'] : ['#2EE6A8', 'var(--okt)']
                const on = E?.id === e.id
                return (
                  <button key={e.id} type="button" className="lift" aria-pressed={on} onClick={() => setIe(i)}
                    style={{ textAlign: 'left', color: 'var(--text)', cursor: 'pointer', borderRadius: 18, padding: 12, border: `2px solid ${on ? e.color : 'transparent'}`, background: 'var(--card2)', display: 'flex', flexDirection: 'column', gap: 8, animation: 'rise .5s both', animationDelay: cascada(i, 50) }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span aria-hidden="true" style={{ width: 14, height: 14, borderRadius: '50%', background: e.color, boxShadow: `0 0 12px ${e.color}` }} />
                      <strong style={{ fontSize: 15 }}>{e.nombre}</strong>
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>{e.familia || 'Sin familia'} · {formatoPesos(e.costoPorMl)} / ml</span>
                    <span aria-hidden="true" className="barra" style={{ height: 7, display: 'block' }}><span style={{ width: `${Math.min(100, Math.round(r * 100))}%`, background: barra }} /></span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: texto }}>{e.mlEnBodega} ml en bodega</span>
                  </button>
                )
              })}
            </div>
          </section>

          <TablaPrecios config={config} onCambio={cargar} />

          <section className="tarjeta">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h2 className="titulo-seccion">4. Frascos</h2>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {B && (
                  <button type="button" className="boton boton-borde" style={{ height: 44, fontSize: 13 }} onClick={() => setFrascoEditar({ abierto: true, frasco: B })}>
                    Editar {B.nombre.toLowerCase()}
                  </button>
                )}
                <button type="button" className="boton boton-menta" style={{ height: 44, boxShadow: 'none' }} onClick={() => setFrascoEditar({ abierto: true, frasco: null })}>+ Nuevo frasco</button>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(190px,1fr))', gap: 10 }}>
              {frascos.map((b, i) => {
                const on = B?.id === b.id
                return (
                  <button key={b.id} type="button" className="lift" aria-pressed={on} onClick={() => setIb(i)}
                    style={{ textAlign: 'left', color: 'var(--text)', cursor: 'pointer', borderRadius: 18, padding: 14, border: `2px solid ${on ? '#FFB627' : 'transparent'}`, background: 'var(--card2)', display: 'flex', gap: 12, alignItems: 'center' }}>
                    <FrascoMini forma={b.forma} ancho={34} alto={52} base={20} tapa={12} />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <strong style={{ display: 'block', fontSize: 14 }}>{b.nombre}</strong>
                      <span style={{ display: 'block', fontSize: 12, color: 'var(--muted)' }}>{b.valorExtra ? `+${formatoPesos(b.valorExtra)}` : 'Incluido'} · costo {formatoPesos(b.costo)}</span>
                      <span style={{ display: 'block', fontSize: 12, fontWeight: 700, color: b.stock < 25 ? 'var(--warnt)' : 'var(--okt)' }}>{b.stock} en bodega</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        </div>

        {E && B && <AsiQueda config={config} esencia={E} frasco={B} ip={ip} it={it} setIp={setIp} setIt={setIt} />}
      </div>

      <DialogoEsencia
        abierto={esenciaEditar.abierto}
        esencia={esenciaEditar.esencia}
        onCerrar={() => setEsenciaEditar({ abierto: false, esencia: null })}
        onGuardado={async (nueva) => {
          setEsenciaEditar({ abierto: false, esencia: null })
          const c = await cargar()
          if (c && nueva) setIe(c.esencias.length - 1)
        }}
      />
      <DialogoFrasco
        abierto={frascoEditar.abierto}
        frasco={frascoEditar.frasco}
        onCerrar={() => setFrascoEditar({ abierto: false, frasco: null })}
        onGuardado={async (nuevo) => {
          setFrascoEditar({ abierto: false, frasco: null })
          const c = await cargar()
          if (c && nuevo) setIb(c.frascos.length - 1)
        }}
      />
    </main>
  )
}
