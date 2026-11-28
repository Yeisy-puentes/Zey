// Panel principal (Main.dc.html): estantes de líquido por categoría, ventas de hoy y movimientos recientes.
// Nada se actualiza solo: los datos se leen al entrar y las animaciones ocurren al entrar o al tocar.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { ResumenPanel } from '@compartido/tipos'
import { formatoPesos } from '@compartido/reglas/dinero'
import { COLOR_ESTADO, anchoBarra, estadoStock } from '@compartido/reglas/stock'
import { mensajeDe, pedir, zey } from '@/api'
import { useSesion } from '@/estado/sesion'
import { cascada, formatoFecha } from '@/utilidades'
import Tanque from '@/componentes/comunes/Tanque'

const SIGNO: Record<string, [string, string]> = {
  venta: ['−', '#2EE6A8'], entrada: ['+', '#4CC9F0'], salida: ['−', '#FFB627'], ajuste: ['±', '#9B5DE5'], devolucion: ['+', '#F15BB5']
}

/** Cuenta de 0 al valor final al entrar (1,8 s con desaceleración); con movimiento reducido muestra el valor de una vez. */
function useConteo(final: number): number {
  const [t, setT] = useState(0)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setT(1); return }
    const inicio = performance.now()
    let id = 0
    const paso = (ahora: number): void => {
      const x = Math.min(1, (ahora - inicio) / 1800)
      setT(x)
      if (x < 1) id = requestAnimationFrame(paso)
    }
    id = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(id)
  }, [final])
  return final * (1 - Math.pow(1 - t, 3))
}

/** Línea de ventas acumuladas de 8 a. m. a 8 p. m. en un lienzo de 300 × 90. */
function lineaVentas(porHora: number[]): { d: string; fin: [number, number] } {
  const horas = porHora.slice(8, 21)
  let acumulado = 0
  const valores = horas.map((v) => (acumulado += v))
  const max = Math.max(acumulado, 1)
  const pts = valores.map((v, i): [number, number] => [(i / (valores.length - 1)) * 300, 84 - (v / max) * 78])
  let d = `M${pts[0][0]} ${pts[0][1]}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2
    d += ` C${p1[0] + (p2[0] - p0[0]) / 6} ${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6} ${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]} ${p2[1]}`
  }
  return { d, fin: pts[pts.length - 1] }
}

export default function Panel(): JSX.Element {
  const { sesion, puede } = useSesion()
  const [datos, setDatos] = useState<ResumenPanel | null>(null)
  const [error, setError] = useState('')
  const [sel, setSel] = useState(0)

  useEffect(() => {
    pedir(zey.panel.resumen()).then((d) => {
      setDatos(d)
      // Se abre el estante que más necesita atención.
      const bajo = d.estantes.reduce((m, e, i, a) => (e.nivel < a[m].nivel ? i : m), 0)
      setSel(bajo)
    }).catch((e) => setError(mensajeDe(e)))
  }, [])

  const total = useConteo(datos?.ventasHoy.total ?? 0)
  const tickets = useConteo(datos?.ventasHoy.cantidad ?? 0)
  const primerNombre = sesion?.usuario.nombre.trim().split(/\s+/)[0] ?? ''

  if (!datos) {
    return <main style={{ padding: '28px 32px' }}>{error ? <div role="alert" className="aviso-error">{error}</div> : null}</main>
  }

  const estante = datos.estantes[sel]
  const ordenados = [...datos.estantes].sort((a, b) => b.nivel - a.nivel)
  const masBajo = ordenados[ordenados.length - 1]
  const mensaje = !datos.estantes.length
    ? 'Todavía no hay productos. Agrégalos en Productos para ver tus estantes.'
    : masBajo && masBajo.nivel < 50
      ? `${masBajo.nombre} necesita reposición: va en ${masBajo.nivel} %.`
      : `${ordenados.slice(0, 2).map((e) => e.nombre).join(' y ')} ${ordenados.length > 1 ? 'están bien surtidos' : 'está bien surtido'}.`
  const linea = lineaVentas(datos.ventasHoy.porHora)

  return (
    <main style={{ flex: 1, width: '100%', maxWidth: 1400, margin: '0 auto', padding: '28px 32px', display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 18 }}>
        <div style={{ animation: 'rise .7s cubic-bezier(.2,.8,.2,1) both' }}>
          <h1 className="grotesca" style={{ margin: 0, fontSize: 46, letterSpacing: '-.035em', lineHeight: 1.05 }}>
            Hola, {primerNombre}. <span style={{ color: '#FFB627' }}>Tu bodega está viva.</span>
          </h1>
          <p style={{ margin: '10px 0 0', color: 'var(--muted)', fontSize: 17 }}>{mensaje}</p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {datos.agotados > 0 && (
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '11px 16px', borderRadius: 999, background: 'rgba(255,107,107,.16)', color: 'var(--badt)', fontWeight: 700, fontSize: 14 }}>
              <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: '50%', background: '#FF6B6B', boxShadow: '0 0 0 4px rgba(255,107,107,.25)' }} />
              {datos.agotados} {datos.agotados === 1 ? 'agotado' : 'agotados'}
            </span>
          )}
          {puede('vender') && (
            <Link to="/vender" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '11px 20px', borderRadius: 999, background: '#2EE6A8', color: '#14112B', fontWeight: 800, fontSize: 15, textDecoration: 'none', boxShadow: '0 10px 30px rgba(46,230,168,.35)' }}>
              + Nueva venta
            </Link>
          )}
        </div>
      </div>

      <section aria-label="Bodega" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(170px,1fr))', gap: 16 }}>
        {datos.estantes.map((e, i) => {
          const on = i === sel
          return (
            <button key={e.id} type="button" className="tank" onClick={() => setSel(i)} aria-pressed={on}
              aria-label={`${e.nombre}, ${e.nivel} por ciento lleno, ${e.referencias} referencias`}
              style={{ border: `2px solid ${on ? e.color : 'rgba(var(--ov),.08)'}`, background: 'var(--card)', borderRadius: 22, padding: 14, cursor: 'pointer', color: 'var(--text)', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 12, animation: 'rise .7s cubic-bezier(.2,.8,.2,1) both', animationDelay: cascada(i, 110) }}>
              <Tanque color={e.color} nivel={e.nivel} alto={170} radio={16} ola={420} fondoOla="var(--card)">
                <div className="grotesca" style={{ position: 'absolute', top: 10, left: 12, fontSize: 26, textShadow: '0 2px 10px rgba(0,0,0,.4)' }}>{e.nivel}%</div>
              </Tanque>
              <div>
                <div style={{ fontWeight: 700, fontSize: 16 }}>{e.nombre}</div>
                <div style={{ fontSize: 13, color: 'var(--muted)' }}>{e.referencias} {e.referencias === 1 ? 'referencia' : 'referencias'}</div>
              </div>
            </button>
          )
        })}
      </section>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'stretch' }}>
        <section className="tarjeta" style={{ flex: '999 1 520px', minWidth: 0, borderRadius: 22, padding: 22 }}>
          {estante ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <h2 className="grotesca" style={{ margin: 0, fontSize: 24, display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span aria-hidden="true" style={{ width: 14, height: 14, borderRadius: 5, background: estante.color }} />{estante.nombre}
                </h2>
                {puede('ver_productos') && <Link to="/productos" style={{ fontWeight: 700, fontSize: 14 }}>Ver todo el estante</Link>}
              </div>
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
                {estante.productos.slice(0, 6).map((p, i) => {
                  const col = COLOR_ESTADO[estadoStock(p.existencias, p.stockMinimo)]
                  return (
                    <li key={`${estante.id}-${p.id}`} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.3fr) minmax(0,2fr) auto', alignItems: 'center', gap: 14, animation: 'rise .5s both', animationDelay: cascada(i, 90) }}>
                      <div style={{ minWidth: 0 }}><div style={{ fontWeight: 600, fontSize: 15 }}>{p.nombre}</div><div style={{ fontSize: 12, color: 'var(--muted)' }}>{p.codigo}</div></div>
                      <div aria-hidden="true" style={{ height: 14, borderRadius: 999, background: 'rgba(var(--ov),.08)', overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${anchoBarra(p.existencias, p.stockMinimo, 3)}%`, background: col.barra, borderRadius: 999, boxShadow: `0 0 14px ${col.barra}`, transition: 'width .8s cubic-bezier(.2,.8,.2,1)' }} />
                      </div>
                      <div style={{ minWidth: 100, textAlign: 'right', fontSize: 14, fontWeight: 700, color: col.texto }}>{p.existencias === 0 ? 'Agotado' : `${p.existencias} en bodega`}</div>
                    </li>
                  )
                })}
              </ul>
            </>
          ) : <p style={{ margin: 0, color: 'var(--muted)' }}>Sin estantes todavía.</p>}
        </section>

        <section style={{ flex: '1 1 320px', maxWidth: 440, background: '#FFB627', color: '#14112B', borderRadius: 22, padding: 22, display: 'flex', flexDirection: 'column', gap: 8, animation: 'rise .7s .2s both' }}>
          <div style={{ fontSize: 14, fontWeight: 700 }}>Ventas de hoy</div>
          <div className="grotesca numeros" style={{ fontSize: 48, letterSpacing: '-.04em' }}>{formatoPesos(total)}</div>
          <div style={{ fontSize: 14, fontWeight: 700 }}>{Math.round(tickets)} {Math.round(datos.ventasHoy.cantidad) === 1 ? 'venta' : 'ventas'}</div>
          <svg role="img" aria-label={datos.ventasHoy.total ? 'Línea de ventas acumuladas de hoy, por hora' : 'Todavía no hay ventas hoy'} viewBox="0 0 300 90" style={{ width: '100%', height: 96, marginTop: 'auto', overflow: 'visible' }}>
            <path d={linea.d} fill="none" stroke="#14112B" strokeWidth="5" strokeLinecap="round" style={{ strokeDasharray: 600, animation: 'draw 2.2s cubic-bezier(.2,.8,.2,1) both' }} />
            <circle cx={linea.fin[0]} cy={linea.fin[1]} r="6" fill="#14112B" />
          </svg>
        </section>

        <section className="tarjeta" style={{ flex: '1 1 300px', maxWidth: 420, borderRadius: 22, padding: 22, gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Movimientos recientes</h2>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {datos.movimientos.length === 0 && <li style={{ color: 'var(--muted)', fontSize: 14 }}>Sin movimientos todavía.</li>}
            {datos.movimientos.map((m, i) => {
              const [signo, fondo] = SIGNO[m.tipo] ?? ['·', '#C9C4E6']
              return (
                <li key={m.id} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: 10, borderRadius: 14, background: 'rgba(var(--ov),.05)', animation: 'pop .45s cubic-bezier(.2,.8,.2,1) both', animationDelay: cascada(i, 70) }}>
                  <span aria-hidden="true" style={{ width: 38, height: 38, flex: 'none', borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 18, background: fondo, color: '#14112B' }}>{signo}</span>
                  <div style={{ minWidth: 0 }}><div style={{ fontSize: 14, fontWeight: 600 }}>{m.descripcion}</div><div style={{ fontSize: 12, color: 'var(--muted)' }}>{formatoFecha(m.fecha)}</div></div>
                </li>
              )
            })}
          </ul>
        </section>
      </div>
    </main>
  )
}
