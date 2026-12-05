// Vender un combo, promoción o regalo: para cada fragancia a preparar se elige olor, tamaño, frasco y porcentaje (o ml).
// Antes de agregarlo a la bandeja se ve el costo total, la utilidad y todo lo que se va a descontar.
import { useEffect, useMemo, useState } from 'react'
import type { ConfiguracionFragancias, CotizacionCombo, EleccionFragancia, Promocion } from '@compartido/tipos'
import { formatoPesos } from '@compartido/reglas/dinero'
import { mlEsencia } from '@compartido/reglas/fragancias'
import { mensajeDe, pedir, zey } from '@/api'
import { useBandeja } from '@/estado/bandeja'
import Dialogo from '@/componentes/comunes/Dialogo'
import Lista from '@/componentes/comunes/Lista'
import { resumenItems } from '@/pantallas/Ajustes/Promociones'

type Eleccion = { esenciaId: string; tamanoId: string; frascoId: string; modo: 'porcentaje' | 'ml'; porcentajeId: string; ml: string }

interface Props {
  promo: Promocion | null
  fragancias: ConfiguracionFragancias | null
  color: string
  onCerrar: () => void
  onAgregado: (nombre: string) => void
}

export default function DialogoCombo({ promo, fragancias: cfg, color, onCerrar, onAgregado }: Props): JSX.Element | null {
  const b = useBandeja()
  const slots = useMemo(() => promo?.items.filter((i) => i.tipo === 'fragancia') ?? [], [promo])
  const [elecciones, setElecciones] = useState<Record<number, Eleccion>>({})
  const [cotizacion, setCotizacion] = useState<CotizacionCombo | null>(null)
  const [error, setError] = useState('')

  // Al abrir: primera esencia, el tamaño fijo (o el primero), el primer frasco y el porcentaje del medio.
  useEffect(() => {
    if (!promo) return
    setCotizacion(null); setError('')
    setElecciones(Object.fromEntries(slots.map((s) => {
      const tam = cfg?.tamanos.find((t) => t.ml === s.tamanoMl) ?? cfg?.tamanos[0]
      const pcs = cfg?.porcentajes ?? []
      return [s.id!, {
        esenciaId: String(cfg?.esencias.find((e) => e.mlEnBodega > 0)?.id ?? cfg?.esencias[0]?.id ?? ''), tamanoId: String(tam?.id ?? ''),
        frascoId: String(cfg?.frascos.find((f) => f.stock > 0)?.id ?? cfg?.frascos[0]?.id ?? ''), modo: 'porcentaje',
        porcentajeId: String(pcs[Math.floor(pcs.length / 2)]?.id ?? ''), ml: ''
      }]
    })))
  }, [promo]) // eslint-disable-line react-hooks/exhaustive-deps

  const eleccionesCobro = (): EleccionFragancia[] => slots.map((s) => {
    const e = elecciones[s.id!]
    return {
      itemId: s.id!, esenciaId: Number(e?.esenciaId), frascoId: Number(e?.frascoId), tamanoId: Number(e?.tamanoId),
      porcentajeId: e?.modo === 'porcentaje' ? Number(e.porcentajeId) || null : null,
      ml: e?.modo === 'ml' ? Number(e.ml) || null : null
    }
  })

  // Cada cambio vuelve a cotizar con lo demás de la bandeja (así se valida que alcance todo junto).
  useEffect(() => {
    if (!promo || (slots.length && Object.keys(elecciones).length < slots.length)) return
    let vivo = true
    const t = window.setTimeout(() => {
      pedir(zey.ventas.cotizarCombo({ tipo: 'combo', promocionId: promo.id, cantidad: 1, fragancias: eleccionesCobro() }, b.lineasCobro))
        .then((c) => { if (vivo) { setCotizacion(c); setError('') } })
        .catch((e) => { if (vivo) { setCotizacion(null); setError(mensajeDe(e)) } })
    }, 150)
    return () => { vivo = false; window.clearTimeout(t) }
  }, [promo, elecciones, b.lineasCobro]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!promo) return null
  const poner = (id: number, c: Partial<Eleccion>): void => setElecciones((x) => ({ ...x, [id]: { ...x[id], ...c } }))

  const agregar = (): void => {
    if (!cotizacion) return
    const partes = slots.map((s) => {
      const e = elecciones[s.id!]
      const es = cfg?.esencias.find((x) => String(x.id) === e.esenciaId)
      const t = cfg?.tamanos.find((x) => String(x.id) === e.tamanoId)
      const pc = cfg?.porcentajes.find((x) => String(x.id) === e.porcentajeId)
      return `${es?.nombre ?? ''} ${e.modo === 'ml' ? `${e.ml} ml` : `${pc?.valor ?? ''}%`} · ${t?.ml ?? ''} ml`
    })
    b.agregarCombo({
      promocionId: promo.id, nombre: promo.nombre, color, precio: promo.precio, costo: cotizacion.costo, fragancias: eleccionesCobro(),
      detalle: [promo.items.filter((i) => i.tipo === 'producto').map((i) => i.producto).join(' + '), ...partes].filter(Boolean).join(' + ')
    })
    onAgregado(promo.nombre)
  }

  const chip = (on: boolean): React.CSSProperties => ({ height: 36, padding: '0 14px', borderRadius: 999, border: 0, fontWeight: 800, fontSize: 13, cursor: 'pointer',
    background: on ? 'var(--accent)' : 'rgba(var(--ov),.1)', color: on ? '#FFFFFF' : 'var(--text)', transition: 'background .2s' })

  return (
    <Dialogo abierto titulo={promo.nombre} onCerrar={onCerrar} estiloPanel={{ maxWidth: 720 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span aria-hidden="true" style={{ width: 14, alignSelf: 'stretch', borderRadius: 999, background: color }} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.04em', color: 'var(--muted)' }}>{promo.tipo}</div>
            <h2 className="grotesca" style={{ margin: 0, fontSize: 26 }}>{promo.nombre}</h2>
            <div style={{ fontSize: 14, color: 'var(--muted)' }}>{resumenItems(promo.items)}</div>
          </div>
          <span className="grotesca numeros" style={{ fontSize: 30 }}>{promo.precio ? formatoPesos(promo.precio) : 'Gratis'}</span>
        </div>

        {slots.map((s, n) => {
          const e = elecciones[s.id!]
          if (!e || !cfg) return null
          const t = cfg.tamanos.find((x) => String(x.id) === e.tamanoId)
          const pc = cfg.porcentajes.find((x) => String(x.id) === e.porcentajeId)
          const ml = e.modo === 'ml' ? Number(e.ml) || 0 : t && pc ? mlEsencia(t.ml, pc.valor) : 0
          return (
            <fieldset key={s.id} style={{ border: 0, margin: 0, padding: 14, borderRadius: 18, background: 'rgba(155,93,229,.10)', display: 'flex', flexDirection: 'column', gap: 10, animation: 'rise .35s both', animationDelay: `${n * 60}ms` }}>
              <legend style={{ fontWeight: 800, fontSize: 15, padding: 0, float: 'left', width: '100%' }}>
                {s.nombre}{s.cantidad > 1 ? ` (× ${s.cantidad})` : ''}
              </legend>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10 }}>
                <label className="etiqueta-campo">Olor (esencia)
                  <Lista className="campo" value={e.esenciaId} onChange={(v) => poner(s.id!, { esenciaId: v.target.value })}>
                    {cfg.esencias.map((x) => <option key={x.id} value={x.id} disabled={x.mlEnBodega <= 0}>{x.nombre} · {x.mlEnBodega} ml</option>)}
                  </Lista>
                </label>
                <label className="etiqueta-campo">Tamaño
                  <Lista className="campo" value={e.tamanoId} onChange={(v) => poner(s.id!, { tamanoId: v.target.value })} disabled={!!s.tamanoMl}>
                    {cfg.tamanos.map((x) => <option key={x.id} value={x.id}>{x.ml} ml</option>)}
                  </Lista>
                </label>
                <label className="etiqueta-campo">Frasco
                  <Lista className="campo" value={e.frascoId} onChange={(v) => poner(s.id!, { frascoId: v.target.value })}>
                    {cfg.frascos.map((x) => <option key={x.id} value={x.id} disabled={x.stock <= 0}>{x.nombre} · {x.stock} und</option>)}
                  </Lista>
                </label>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div role="group" aria-label={`Cómo medir la esencia de ${s.nombre}`} style={{ display: 'flex', gap: 6 }}>
                  <button type="button" aria-pressed={e.modo === 'porcentaje'} style={chip(e.modo === 'porcentaje')} onClick={() => poner(s.id!, { modo: 'porcentaje' })}>Porcentaje</button>
                  <button type="button" aria-pressed={e.modo === 'ml'} style={chip(e.modo === 'ml')} onClick={() => poner(s.id!, { modo: 'ml', ml: e.ml || String(ml || '') })}>ml de esencia</button>
                </div>
                {e.modo === 'porcentaje' ? (
                  <div role="group" aria-label={`Porcentaje de esencia de ${s.nombre}`} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {cfg.porcentajes.map((p) => (
                      <button key={p.id} type="button" className="chip" aria-pressed={String(p.id) === e.porcentajeId} style={{ ['--chip' as string]: '#FFB627' }}
                        onClick={() => poner(s.id!, { porcentajeId: String(p.id) })}>{p.valor} %</button>
                    ))}
                  </div>
                ) : (
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700 }}>
                    <input className="campo" inputMode="numeric" aria-label={`ml de esencia de ${s.nombre}`} value={e.ml} onChange={(v) => poner(s.id!, { ml: v.target.value.replace(/\D/g, '') })}
                      style={{ width: 90, height: 40 }} /> ml de {t?.ml ?? '—'} ml
                  </label>
                )}
                <span style={{ marginLeft: 'auto', fontSize: 13, color: 'var(--muted)' }}>Usa {ml} ml de esencia + 1 frasco</span>
              </div>
            </fieldset>
          )
        })}

        <div aria-live="polite" style={{ padding: 16, borderRadius: 18, background: 'rgba(var(--ov),.06)', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {cotizacion ? (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 8, textAlign: 'center' }}>
                <div><div style={{ fontSize: 12, color: 'var(--muted)' }}>Precio</div><strong className="numeros" style={{ fontSize: 20 }}>{formatoPesos(cotizacion.precio)}</strong></div>
                <div><div style={{ fontSize: 12, color: 'var(--muted)' }}>Costo total</div><strong className="numeros" style={{ fontSize: 20 }}>{formatoPesos(cotizacion.costo)}</strong></div>
                <div><div style={{ fontSize: 12, color: 'var(--muted)' }}>{promo.precio ? 'Utilidad' : 'Costo del regalo'}</div>
                  <strong className="numeros" style={{ fontSize: 20, color: cotizacion.utilidad >= 0 ? 'var(--okt)' : 'var(--badt)' }}>{formatoPesos(cotizacion.utilidad)}</strong></div>
              </div>
              <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                Se descontará: {cotizacion.descuentos.map((d) => `${d.cantidad} ${d.unidad} de ${d.producto}`).join(', ')}.
              </div>
            </>
          ) : !error && <span style={{ color: 'var(--muted)', fontSize: 14 }}>Calculando costo…</span>}
          {error && <div role="alert" className="aviso-error">{error}</div>}
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="boton boton-borde" style={{ flex: 1 }} onClick={onCerrar}>Cancelar</button>
          <button type="button" className="boton boton-acento" style={{ flex: 2 }} disabled={!cotizacion} onClick={agregar}>Agregar a la bandeja</button>
        </div>
      </div>
    </Dialogo>
  )
}
