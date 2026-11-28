// Pestaña "Preparar fragancia": 1. Esencia, 2. Porcentaje, 3. Tamaño, 4. Frasco, con vista previa y validación.
import { useState } from 'react'
import type { ConfiguracionFragancias } from '@compartido/tipos'
import { formatoPesos } from '@compartido/reglas/dinero'
import { mlEsencia, precioFragancia, validarPreparacion } from '@compartido/reglas/fragancias'
import { FORMAS_FRASCO } from '@compartido/formasFrasco'
import { useBandeja } from '@/estado/bandeja'
import { useSesion } from '@/estado/sesion'
import { FrascoMini, VistaFrasco } from '@/componentes/comunes/Frascos'
import { Link } from 'react-router-dom'
import estilos from './Vender.module.css'

const COLORES_PCT = ['#4CC9F0', '#9B5DE5', '#F15BB5', '#FFB627', '#2EE6A8', '#FF6B6B']
/** Ancho base del cuerpo de cada frasco en la vista previa de Vender. */
const BASE_ANCHO: Record<string, number> = { clasico: 46, atomizador: 30, facetado: 50, lujo: 40, redondo: 44 }

/** Alto del frasco según el tamaño: 30 ml → 86, 50 ml → 112, 100 ml → 150 (como el prototipo). */
function altoPorTamano(ml: number): number {
  const p: [number, number][] = [[30, 86], [50, 112], [100, 150]]
  if (ml <= 30) return Math.max(56, Math.round(86 * (ml / 30) ** 0.5))
  if (ml >= 100) return Math.min(175, Math.round(150 + (ml - 100) * 0.25))
  const i = ml <= 50 ? 0 : 1
  const [[x0, y0], [x1, y1]] = [p[i], p[i + 1]]
  return Math.round(y0 + ((ml - x0) / (x1 - x0)) * (y1 - y0))
}

const indiceInicial = (n: number): number => (n > 1 ? 1 : 0)

export default function PrepararFragancia({ config }: { config: ConfiguracionFragancias }): JSX.Element {
  const bandeja = useBandeja()
  const puedeEditar = useSesion().puede('editar_productos')
  const { esencias, porcentajes, tamanos, frascos, precios } = config
  const [ie, setIe] = useState(() => indiceInicial(esencias.length))
  const [ip, setIp] = useState(() => indiceInicial(porcentajes.length))
  const [it, setIt] = useState(() => indiceInicial(tamanos.length))
  const [ib, setIb] = useState(0)

  const E = esencias[ie], P = porcentajes[ip], T = tamanos[it], B = frascos[ib]
  if (!E || !P || !T || !B) {
    return (
      <div className="tarjeta">
        Falta configurar esencias, porcentajes, tamaños o frascos. <Link to="/fragancias">Ir a Fragancias</Link>
      </div>
    )
  }

  const precioTabla = precios[`${T.id}-${P.id}`]
  const necesita = mlEsencia(T.ml, P.valor)
  const reservadoMl = bandeja.reservas.ml[E.id] ?? 0
  const reservadoFr = bandeja.reservas.frascos[B.id] ?? 0
  const v = validarPreparacion({ mlEnBodega: E.mlEnBodega, mlReservados: reservadoMl, mlNecesarios: necesita, frascosEnBodega: B.stock, frascosReservados: reservadoFr })
  const sinPrecio = precioTabla === undefined
  const bloqueado = !v.ok || sinPrecio
  const precio = sinPrecio ? 0 : precioFragancia(precioTabla, B.valorExtra)
  const forma = FORMAS_FRASCO[B.forma]
  const mensaje = sinPrecio ? `No hay precio para ${T.ml} ml al ${P.valor} %` : !v.ok ? v.mensaje : ''

  const agregar = (): void => {
    if (bloqueado) return
    bandeja.agregarFragancia({
      esenciaId: E.id, porcentajeId: P.id, tamanoId: T.id, frascoId: B.id, mlPorUnidad: necesita,
      nombre: `${E.nombre} ${P.valor}%`, detalle: `${T.ml} ml · ${B.nombre}`, color: E.color, precio
    })
  }

  return (
    <div className={estilos.prep}>
      <div className={estilos.pasos}>
        <div className={estilos.paso}>
          <h2 id="paso-esencia">1. Esencia</h2>
          <div role="group" aria-labelledby="paso-esencia" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(150px,1fr))', gap: 8 }}>
            {esencias.map((e, i) => {
              const quedan = e.mlEnBodega - (bandeja.reservas.ml[e.id] ?? 0)
              const r = quedan / Math.max(e.capacidadMl, 1)
              const tono = r < 0.2 ? 'var(--badt)' : r < 0.5 ? 'var(--warnt)' : 'var(--okt)'
              return (
                <button key={e.id} type="button" className={`tile ${estilos.opcion}`} aria-pressed={i === ie} onClick={() => setIe(i)}
                  style={{ borderColor: i === ie ? e.color : 'transparent' }}>
                  <span aria-hidden="true" style={{ flex: 'none', width: 14, height: 14, borderRadius: '50%', background: e.color, boxShadow: `0 0 10px ${e.color}` }} />
                  <span style={{ flex: 1 }}>
                    <span style={{ display: 'block' }}>{e.nombre}</span>
                    <span style={{ display: 'block', fontSize: 11, fontWeight: 600, color: tono }}>{quedan} ml</span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
          <div className={estilos.paso} style={{ flex: '1 1 220px' }}>
            <h2 id="paso-pct">2. Porcentaje</h2>
            <div role="group" aria-labelledby="paso-pct" style={{ display: 'flex', gap: 6 }}>
              {porcentajes.map((p, i) => (
                <button key={p.id} type="button" className={estilos['boton-grande']} aria-pressed={i === ip} onClick={() => setIp(i)}
                  style={i === ip ? { background: COLORES_PCT[i % COLORES_PCT.length] } : undefined}>
                  <strong style={{ display: 'block', fontSize: 18 }}>{p.valor}%</strong>
                  <span style={{ display: 'block', fontSize: 11, fontWeight: 700 }}>{p.nombre}</span>
                </button>
              ))}
            </div>
          </div>
          <div className={estilos.paso} style={{ flex: '1 1 220px' }}>
            <h2 id="paso-tam">3. Tamaño</h2>
            <div role="group" aria-labelledby="paso-tam" style={{ display: 'flex', gap: 6 }}>
              {tamanos.map((t, i) => (
                <button key={t.id} type="button" className={estilos['boton-grande']} aria-pressed={i === it} onClick={() => setIt(i)}
                  style={{ fontSize: 17, fontWeight: 800, ...(i === it ? { background: '#FFB627' } : {}) }}>
                  {t.ml} ml
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className={estilos.paso}>
          <h2 id="paso-frasco">4. Frasco</h2>
          <div role="group" aria-labelledby="paso-frasco" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(160px,1fr))', gap: 8 }}>
            {frascos.map((b, i) => (
              <button key={b.id} type="button" className={`tile ${estilos.opcion}`} aria-pressed={i === ib} onClick={() => setIb(i)}
                style={{ minHeight: 60, gap: 10, borderColor: i === ib ? '#FFB627' : 'transparent' }}>
                <FrascoMini forma={b.forma} />
                <span>
                  <strong style={{ display: 'block', fontSize: 13 }}>{b.nombre}</strong>
                  <span style={{ display: 'block', fontSize: 12, color: 'var(--muted)', fontWeight: 500 }}>{b.valorExtra ? `+${formatoPesos(b.valorExtra)}` : 'Incluido'}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className={estilos.vista}>
        <div style={{ height: 210, borderRadius: 16, background: 'var(--bg)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', paddingBottom: 14 }}>
          <VistaFrasco
            forma={B.forma}
            anchoTapa={Math.round(26 * forma.escala)}
            ancho={Math.round((BASE_ANCHO[B.forma] ?? 44) * forma.escala * 0.9 + T.ml * 0.45)}
            alto={altoPorTamano(T.ml)}
            color={E.color}
            intensidad={Math.min(1, 0.5 + P.valor / 100)}
            fondo="var(--bg)"
          />
        </div>
        <div>
          <div style={{ fontWeight: 800, fontSize: 17 }}>{E.nombre} al {P.valor}%</div>
          <div style={{ fontSize: 13, color: 'var(--muted)' }}>{T.ml} ml · {B.nombre}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '10px 12px', borderRadius: 14, fontSize: 13, background: bloqueado ? 'rgba(255,107,107,.14)' : 'rgba(var(--ov),.06)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span style={{ color: 'var(--muted)' }}>Esencia que usa</span><strong>{necesita} ml</strong></div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span style={{ color: 'var(--muted)' }}>Quedarán en bodega</span><strong style={{ color: v.mlRestantes < 150 ? 'var(--warnt)' : 'var(--okt)' }}>{v.mlRestantes} ml</strong></div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span style={{ color: 'var(--muted)', whiteSpace: 'nowrap' }}>Frascos disponibles</span><strong style={{ textAlign: 'right' }}>{v.frascosRestantes} {B.nombre.toLowerCase()}</strong></div>
          {mensaje && <div role="alert" style={{ fontWeight: 800, color: 'var(--badt)' }}>{mensaje}</div>}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ fontWeight: 700 }}>Precio</span>
          <span className="grotesca numeros" style={{ fontSize: 36, color: '#FFB627' }}>{formatoPesos(precio)}</span>
        </div>
        <button type="button" onClick={agregar} disabled={bloqueado}
          style={{ opacity: bloqueado ? 0.5 : 1, height: 56, borderRadius: 16, border: 0, background: '#2EE6A8', color: '#14112B', fontWeight: 800, fontSize: 16, cursor: bloqueado ? 'not-allowed' : 'pointer', boxShadow: '0 12px 26px rgba(46,230,168,.35)' }}>
          Agregar a la bandeja
        </button>
        {puedeEditar && <Link to="/fragancias" style={{ fontSize: 13, fontWeight: 700, textAlign: 'center' }}>Editar precios y frascos</Link>}
      </div>
    </div>
  )
}
