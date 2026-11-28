// Simulador "Así queda": frasco lleno, ml de esencia y alcohol, costo, ganancia y precio de venta.
import type { ConfiguracionFragancias, Esencia, Frasco } from '@compartido/tipos'
import { formatoPesos } from '@compartido/reglas/dinero'
import { costoFragancia, mlAlcohol, mlEsencia, precioFragancia } from '@compartido/reglas/fragancias'
import { FORMAS_FRASCO } from '@compartido/formasFrasco'
import { VistaFrasco } from '@/componentes/comunes/Frascos'

const COLORES_PCT = ['#4CC9F0', '#9B5DE5', '#F15BB5', '#FFB627', '#2EE6A8', '#FF6B6B']

interface Props {
  config: ConfiguracionFragancias
  esencia: Esencia
  frasco: Frasco
  ip: number
  it: number
  setIp: (i: number) => void
  setIt: (i: number) => void
}

export default function AsiQueda({ config, esencia: E, frasco: B, ip, it, setIp, setIt }: Props): JSX.Element {
  const P = config.porcentajes[Math.min(ip, config.porcentajes.length - 1)]
  const T = config.tamanos[Math.min(it, config.tamanos.length - 1)]
  const forma = FORMAS_FRASCO[B.forma]
  const fila = { display: 'flex', justifyContent: 'space-between' }

  if (!P || !T) {
    return <aside className="panel-lateral" style={{ flex: '1 1 330px', maxWidth: 420 }}>Agrega al menos un porcentaje y un tamaño.</aside>
  }

  const tabla = config.precios[`${T.id}-${P.id}`] ?? 0
  const precio = precioFragancia(tabla, B.valorExtra)
  const costo = costoFragancia(T.ml, P.valor, E.costoPorMl, config.costoMlAlcohol, B.costo)

  return (
    <aside aria-label="Simulador de precio" className="panel-lateral" style={{ flex: '1 1 330px', maxWidth: 420, position: 'sticky', top: 20, boxShadow: 'none' }}>
      <h2 className="titulo-seccion">Así queda</h2>
      <div style={{ height: 240, borderRadius: 20, background: 'var(--card)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', paddingBottom: 18 }}>
        <VistaFrasco
          forma={B.forma}
          anchoTapa={Math.round(30 * forma.escala)}
          altoTapa={26}
          ancho={Math.round(46 * forma.escala + Math.min(T.ml, 120) * 0.5)}
          alto={Math.round(80 + Math.min(T.ml, 120) * 0.9)}
          color={E.color}
          intensidad={Math.min(1, 0.5 + P.valor / 100)}
          fondo="var(--card)"
          ola={300}
        />
      </div>
      <div>
        <div style={{ fontWeight: 800, fontSize: 18 }}>{E.nombre} al {P.valor}%</div>
        <div style={{ fontSize: 13, color: 'var(--muted)' }}>{T.ml} ml · {B.nombre}</div>
      </div>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14 }}>
        <li style={fila}><span style={{ color: 'var(--muted)' }}>Esencia</span><strong>{mlEsencia(T.ml, P.valor)} ml</strong></li>
        <li style={fila}><span style={{ color: 'var(--muted)' }}>Alcohol y fijador</span><strong>{mlAlcohol(T.ml, P.valor)} ml</strong></li>
        <li style={fila}><span style={{ color: 'var(--muted)' }}>Costo aproximado</span><strong className="numeros">{formatoPesos(costo)}</strong></li>
        <li style={fila}><span style={{ color: 'var(--muted)' }}>Ganancia</span><strong className="numeros" style={{ color: precio - costo >= 0 ? 'var(--okt)' : 'var(--badt)' }}>{formatoPesos(precio - costo)}</strong></li>
      </ul>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, paddingTop: 10, borderTop: '1px solid rgba(var(--ov),.12)' }}>
        <span style={{ fontWeight: 700 }}>Precio de venta</span>
        <span className="grotesca numeros" style={{ fontSize: 38, color: '#FFB627' }}>{formatoPesos(precio)}</span>
      </div>
      <div role="group" aria-label="Probar porcentaje" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {config.porcentajes.map((p, i) => {
          const on = p.id === P.id
          return (
            <button key={p.id} type="button" aria-pressed={on} onClick={() => setIp(i)}
              style={{ flex: 1, minWidth: 56, height: 44, borderRadius: 12, border: 0, fontWeight: 800, cursor: 'pointer', background: on ? COLORES_PCT[i % COLORES_PCT.length] : 'rgba(var(--ov),.07)', color: on ? '#14112B' : 'var(--text)' }}>
              {p.valor}%
            </button>
          )
        })}
      </div>
      <div role="group" aria-label="Probar tamaño" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {config.tamanos.map((t, i) => {
          const on = t.id === T.id
          return (
            <button key={t.id} type="button" aria-pressed={on} onClick={() => setIt(i)}
              style={{ flex: 1, minWidth: 56, height: 44, borderRadius: 12, border: 0, fontWeight: 800, cursor: 'pointer', background: on ? '#FFB627' : 'rgba(var(--ov),.07)', color: on ? '#14112B' : 'var(--text)' }}>
              {t.ml} ml
            </button>
          )
        })}
      </div>
    </aside>
  )
}
