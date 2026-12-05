// Ajustes · Catálogo: módulo de Fragancias, tipos de producto, unidades de medida y márgenes de ganancia.
// Así Zey sirve para cualquier negocio: cada empresa arma sus propios tipos y unidades.
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { Margenes, TipoProducto, Unidad } from '@compartido/tipos'
import { mensajeDe, pedir, zey } from '@/api'
import { useSesion } from '@/estado/sesion'
import Lista from '@/componentes/comunes/Lista'

const CAMPO = { height: 44, borderRadius: 12, border: '1px solid rgba(var(--ov),.16)', background: 'var(--card2)', color: 'var(--text)', padding: '0 12px', fontSize: 14, width: '100%' }
const ETIQUETA = { display: 'flex', flexDirection: 'column' as const, gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--muted)' }
const BOTON = { height: 44, padding: '0 18px', borderRadius: 12, border: 0, fontWeight: 800, fontSize: 14, cursor: 'pointer' }

type Aviso = { ok: boolean; texto: string } | null
function Mensaje({ m }: { m: Aviso }): JSX.Element | null {
  if (!m) return null
  return <div role={m.ok ? 'status' : 'alert'} style={{ fontSize: 13, fontWeight: 800, color: m.ok ? 'var(--okt)' : 'var(--badt)' }}>{m.texto}</div>
}

/** Interruptor accesible (role="switch"). */
function Interruptor({ encendido, onCambiar, etiqueta, disabled }: { encendido: boolean; onCambiar: (v: boolean) => void; etiqueta: string; disabled?: boolean }): JSX.Element {
  return (
    <button type="button" role="switch" aria-checked={encendido} aria-label={etiqueta} disabled={disabled} onClick={() => onCambiar(!encendido)}
      style={{ width: 52, height: 30, borderRadius: 999, border: 0, padding: 3, cursor: disabled ? 'not-allowed' : 'pointer', flex: 'none', opacity: disabled ? 0.5 : 1,
        background: encendido ? '#2EE6A8' : 'rgba(var(--ov),.2)', transition: 'background .25s', display: 'flex', justifyContent: encendido ? 'flex-end' : 'flex-start' }}>
      <span aria-hidden="true" style={{ width: 24, height: 24, borderRadius: '50%', background: '#FFFFFF', boxShadow: '0 2px 6px rgba(0,0,0,.25)', transition: 'transform .25s' }} />
    </button>
  )
}

export function ModuloFragancias(): JSX.Element {
  const { sesion, refrescar } = useSesion()
  const encendido = !!sesion?.modulos.fragancias
  const [aviso, setAviso] = useState<Aviso>(null)
  const [cambiando, setCambiando] = useState(false)

  const cambiar = async (v: boolean): Promise<void> => {
    setCambiando(true)
    try {
      await pedir(zey.modulos.fragancias(v))
      await refrescar()
      setAviso({ ok: true, texto: v ? 'Fragancias quedó encendido: ya aparece en el menú y en Vender.' : 'Fragancias quedó apagado. Tus esencias, frascos y precios se conservan.' })
    } catch (e) { setAviso({ ok: false, texto: mensajeDe(e) }) } finally { setCambiando(false) }
  }

  return (
    <section className="tarjeta" style={{ padding: 22, gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <div style={{ flex: 1 }}>
          <h2 className="grotesca" style={{ margin: 0, fontSize: 24 }}>Fragancias preparadas</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 14 }}>
            Para perfumerías: esencias en ml, frascos, tabla de precios y “Preparar fragancia” en Vender. Si tu negocio no prepara fragancias, apágalo y desaparece del menú.
          </p>
        </div>
        <Interruptor encendido={encendido} onCambiar={cambiar} etiqueta="Fragancias preparadas" disabled={cambiando} />
      </div>
      <Mensaje m={aviso} />
    </section>
  )
}

export function TiposDeProducto(): JSX.Element {
  const [tipos, setTipos] = useState<TipoProducto[]>([])
  const [unidades, setUnidades] = useState<Unidad[]>([])
  const [borradores, setBorradores] = useState<Record<number, TipoProducto>>({})
  const [nuevo, setNuevo] = useState({ nombre: '', unidadId: '', seVende: false })
  const [aviso, setAviso] = useState<Aviso>(null)

  const cargar = useCallback(async () => {
    const [t, u] = await Promise.all([pedir(zey.tipos.listar()), pedir(zey.unidades.listar())])
    setTipos(t); setUnidades(u); setBorradores({})
    setNuevo((x) => ({ ...x, unidadId: x.unidadId || String(u[0]?.id ?? '') }))
  }, [])
  useEffect(() => { cargar().catch((e) => setAviso({ ok: false, texto: mensajeDe(e) })) }, [cargar])

  const guardar = async (t: TipoProducto): Promise<void> => {
    try {
      await pedir(zey.tipos.guardar({ id: t.id, nombre: t.nombre, unidadId: t.unidadId, seVende: t.seVende, activo: t.activo }))
      setAviso({ ok: true, texto: `Se guardó ${t.nombre.trim()}.` })
      await cargar()
    } catch (e) { setAviso({ ok: false, texto: mensajeDe(e) }) }
  }

  const crear = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    try {
      const t = await pedir(zey.tipos.guardar({ nombre: nuevo.nombre, unidadId: nuevo.unidadId ? Number(nuevo.unidadId) : null, seVende: nuevo.seVende, activo: true }))
      setNuevo((x) => ({ ...x, nombre: '', seVende: false }))
      setAviso({ ok: true, texto: `Se agregó ${t.nombre}: ya aparece como pestaña en Productos.` })
      await cargar()
    } catch (err) { setAviso({ ok: false, texto: mensajeDe(err) }) }
  }

  const quitar = async (t: TipoProducto): Promise<void> => {
    try {
      await pedir(zey.tipos.quitar(t.id))
      setAviso({ ok: true, texto: `Se quitó ${t.nombre}.` })
      await cargar()
    } catch (e) { setAviso({ ok: false, texto: mensajeDe(e) }) }
  }

  return (
    <section className="tarjeta" style={{ padding: 22, gap: 12 }}>
      <div>
        <h2 className="grotesca" style={{ margin: 0, fontSize: 24 }}>Tipos de producto</h2>
        <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 14 }}>
          Cada tipo es una pestaña en Productos. “Se vende” = aparece en Vender y en los estantes del Panel; los insumos (esencias, envases…) no.
        </p>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 620, fontSize: 14 }}>
          <thead>
            <tr style={{ textAlign: 'left', color: 'var(--muted)', fontSize: 12, textTransform: 'uppercase', letterSpacing: '.04em' }}>
              <th scope="col" style={{ padding: 8 }}>Nombre</th><th scope="col" style={{ padding: 8 }}>Unidad sugerida</th>
              <th scope="col" style={{ padding: 8 }}>Se vende</th><th scope="col" style={{ padding: 8 }}>Visible</th>
              <th scope="col" style={{ padding: 8, textAlign: 'right' }}>Productos</th><th scope="col" style={{ padding: 8 }}><span className="solo-lector">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {tipos.map((original) => {
              const t = borradores[original.id] ?? original
              const cambiado = !!borradores[original.id]
              const poner = (cambio: Partial<TipoProducto>): void => setBorradores((b) => ({ ...b, [t.id]: { ...t, ...cambio } }))
              const fijo = t.clave === 'terminado'
              return (
                <tr key={t.id} style={{ borderTop: '1px solid rgba(var(--ov),.08)', opacity: t.activo ? 1 : 0.6, transition: 'opacity .25s' }}>
                  <td style={{ padding: '8px 8px' }}>
                    <label><span className="solo-lector">Nombre del tipo</span>
                      <input value={t.nombre} onChange={(e) => poner({ nombre: e.target.value })} style={{ ...CAMPO, height: 40 }} />
                    </label>
                  </td>
                  <td style={{ padding: '8px 8px' }}>
                    <label><span className="solo-lector">Unidad sugerida de {t.nombre}</span>
                      <Lista value={t.unidadId ?? ''} onChange={(e) => poner({ unidadId: e.target.value ? Number(e.target.value) : null })} style={{ ...CAMPO, height: 40, padding: '0 8px' }}>
                        {unidades.filter((u) => u.activo || u.id === t.unidadId).map((u) => <option key={u.id} value={u.id}>{u.nombre} ({u.abreviatura})</option>)}
                      </Lista>
                    </label>
                  </td>
                  <td style={{ padding: '8px 8px' }}><Interruptor encendido={t.seVende} onCambiar={(v) => poner({ seVende: v })} etiqueta={`${t.nombre} se vende`} disabled={fijo} /></td>
                  <td style={{ padding: '8px 8px' }}><Interruptor encendido={t.activo} onCambiar={(v) => poner({ activo: v })} etiqueta={`${t.nombre} visible`} disabled={fijo} /></td>
                  <td className="numeros" style={{ padding: '8px 8px', textAlign: 'right' }}>{t.productos}</td>
                  <td style={{ padding: '8px 8px', whiteSpace: 'nowrap', textAlign: 'right' }}>
                    {cambiado && <button type="button" onClick={() => guardar(t)} style={{ ...BOTON, height: 36, padding: '0 12px', background: '#2EE6A8', color: '#14112B', animation: 'pop .25s both' }}>Guardar</button>}
                    {!t.clave && !cambiado && (
                      <button type="button" onClick={() => quitar(t)} aria-label={`Quitar el tipo ${t.nombre}`}
                        style={{ width: 34, height: 34, borderRadius: '50%', border: 0, background: 'rgba(255,107,107,.16)', color: 'var(--badt)', fontWeight: 800, cursor: 'pointer' }}>×</button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <form onSubmit={crear} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 8, alignItems: 'end', padding: 12, borderRadius: 16, background: 'rgba(var(--ov),.05)' }}>
        <label style={ETIQUETA}>Nuevo tipo<input value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} placeholder="Ej. Repuestos, Bebidas, Empaques" style={CAMPO} /></label>
        <label style={ETIQUETA}>Unidad sugerida
          <Lista value={nuevo.unidadId} onChange={(e) => setNuevo({ ...nuevo, unidadId: e.target.value })} style={{ ...CAMPO, padding: '0 10px' }}>
            {unidades.filter((u) => u.activo).map((u) => <option key={u.id} value={u.id}>{u.nombre} ({u.abreviatura})</option>)}
          </Lista>
        </label>
        <label style={{ ...ETIQUETA, flexDirection: 'row', alignItems: 'center', gap: 10, height: 44 }}>
          <input type="checkbox" checked={nuevo.seVende} onChange={(e) => setNuevo({ ...nuevo, seVende: e.target.checked })} style={{ width: 20, height: 20 }} />
          Se vende directo
        </label>
        <button type="submit" style={{ ...BOTON, background: '#2EE6A8', color: '#14112B' }}>+ Agregar tipo</button>
      </form>
      <Mensaje m={aviso} />
    </section>
  )
}

export function Unidades(): JSX.Element {
  const [unidades, setUnidades] = useState<Unidad[]>([])
  const [nueva, setNueva] = useState({ nombre: '', abreviatura: '' })
  const [aviso, setAviso] = useState<Aviso>(null)

  const cargar = useCallback(async () => { setUnidades(await pedir(zey.unidades.listar())) }, [])
  useEffect(() => { cargar().catch((e) => setAviso({ ok: false, texto: mensajeDe(e) })) }, [cargar])

  const crear = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    try {
      const u = await pedir(zey.unidades.guardar({ ...nueva, activo: true }))
      setNueva({ nombre: '', abreviatura: '' })
      setAviso({ ok: true, texto: `Se agregó ${u.nombre} (${u.abreviatura}).` })
      await cargar()
    } catch (err) { setAviso({ ok: false, texto: mensajeDe(err) }) }
  }

  const quitar = async (u: Unidad): Promise<void> => {
    try {
      await pedir(zey.unidades.quitar(u.id))
      setAviso({ ok: true, texto: `Se quitó ${u.nombre}.` })
      await cargar()
    } catch (err) { setAviso({ ok: false, texto: mensajeDe(err) }) }
  }

  return (
    <section className="tarjeta" style={{ padding: 22, gap: 12 }}>
      <div>
        <h2 className="grotesca" style={{ margin: 0, fontSize: 24 }}>Unidades de medida</h2>
        <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 14 }}>En qué se cuenta cada producto. Unidad y mililitro los usa Zey y no se pueden quitar.</p>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {unidades.map((u) => (
          <span key={u.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, height: 40, padding: u.clave ? '0 16px' : '0 6px 0 16px', borderRadius: 999,
            background: 'rgba(var(--ov),.08)', fontWeight: 800, fontSize: 14, animation: 'pop .25s both' }}>
            {u.nombre} <span style={{ color: 'var(--muted)', fontWeight: 700 }}>{u.abreviatura}</span>
            <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>· {u.productos}</span>
            {!u.clave && (
              <button type="button" onClick={() => quitar(u)} aria-label={`Quitar la unidad ${u.nombre}`}
                style={{ width: 30, height: 30, borderRadius: '50%', border: 0, background: 'rgba(var(--ov),.12)', color: 'var(--text)', fontWeight: 800, cursor: 'pointer' }}>×</button>
            )}
          </span>
        ))}
      </div>
      <form onSubmit={crear} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 8, alignItems: 'end', padding: 12, borderRadius: 16, background: 'rgba(var(--ov),.05)' }}>
        <label style={ETIQUETA}>Nombre<input value={nueva.nombre} onChange={(e) => setNueva({ ...nueva, nombre: e.target.value })} placeholder="Gramo, Metro, Caja" style={CAMPO} /></label>
        <label style={ETIQUETA}>Abreviatura<input value={nueva.abreviatura} maxLength={8} onChange={(e) => setNueva({ ...nueva, abreviatura: e.target.value })} placeholder="g, m, caja" style={CAMPO} /></label>
        <button type="submit" style={{ ...BOTON, background: '#2EE6A8', color: '#14112B' }}>+ Agregar unidad</button>
      </form>
      <Mensaje m={aviso} />
    </section>
  )
}

/** "35,5" → 35.5; vacío → null; texto raro → NaN. */
const leer = (t: string): number | null => { const l = t.trim().replace('%', '').replace(',', '.'); return l ? Number(l) : null }
const mostrar = (n: number | null): string => (n === null ? '' : String(n).replace('.', ','))

export function MargenesGanancia(): JSX.Element {
  const [datos, setDatos] = useState<Margenes | null>(null)
  const [general, setGeneral] = useState('')
  const [porCategoria, setPorCategoria] = useState<Record<number, string>>({})
  const [aviso, setAviso] = useState<Aviso>(null)

  const cargar = useCallback(async () => {
    const m = await pedir(zey.margenes.leer())
    setDatos(m)
    setGeneral(mostrar(m.general))
    setPorCategoria(Object.fromEntries(m.categorias.map((c) => [c.id, mostrar(c.margen)])))
  }, [])
  useEffect(() => { cargar().catch((e) => setAviso({ ok: false, texto: mensajeDe(e) })) }, [cargar])

  const guardar = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!datos) return
    const g = leer(general)
    const cats = datos.categorias.map((c) => ({ id: c.id, margen: leer(porCategoria[c.id] ?? '') }))
    if (g === null || Number.isNaN(g) || cats.some((c) => Number.isNaN(c.margen))) { setAviso({ ok: false, texto: 'Escribe los márgenes como números, por ejemplo 45 o 37,5.' }); return }
    try {
      await pedir(zey.margenes.guardar({ general: g, categorias: cats }))
      setAviso({ ok: true, texto: 'Márgenes guardados. Los precios sugeridos ya los usan.' })
      await cargar()
    } catch (err) { setAviso({ ok: false, texto: mensajeDe(err) }) }
  }

  return (
    <section className="tarjeta" style={{ padding: 22, gap: 12 }}>
      <div>
        <h2 className="grotesca" style={{ margin: 0, fontSize: 24 }}>Márgenes de ganancia</h2>
        <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 14 }}>
          Precio sugerido = costo real × (1 + margen). Cada producto puede tener el suyo; si no, usa el de su categoría y, si la categoría no tiene, el general.
        </p>
      </div>
      <form onSubmit={guardar} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label style={{ ...ETIQUETA, maxWidth: 220 }}>Margen general (%)
          <input inputMode="decimal" value={general} onChange={(e) => setGeneral(e.target.value)} style={CAMPO} />
        </label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(180px,1fr))', gap: 8 }}>
          {datos?.categorias.map((c) => (
            <label key={c.id} style={ETIQUETA}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: c.color }} />{c.nombre} (%)</span>
              <input inputMode="decimal" value={porCategoria[c.id] ?? ''} placeholder={`${general || '—'} (general)`}
                onChange={(e) => setPorCategoria((x) => ({ ...x, [c.id]: e.target.value }))} style={CAMPO} />
            </label>
          ))}
        </div>
        <button type="submit" style={{ ...BOTON, alignSelf: 'flex-start', background: '#FFB627', color: '#14112B' }}>Guardar márgenes</button>
      </form>
      <Mensaje m={aviso} />
    </section>
  )
}

/**
 * Impuestos: IVA de compras (por defecto descontable: no sube el costo; si no lo es, se suma al costo real)
 * y porcentaje de IVA que traen incluido los precios de venta (para el informe de IVA).
 */
export function ImpuestosCompras(): JSX.Element {
  const [noDescontable, setNoDescontable] = useState<boolean | null>(null)
  const [ivaVentas, setIvaVentas] = useState('')
  const [aviso, setAviso] = useState<Aviso>(null)
  useEffect(() => {
    pedir(zey.configuracion.leer('iva_compras_no_descontable')).then((v) => setNoDescontable(v === '1')).catch((e) => setAviso({ ok: false, texto: mensajeDe(e) }))
    pedir(zey.configuracion.leer('iva_ventas')).then((v) => setIvaVentas((v ?? '0').replace('.', ','))).catch(() => {})
  }, [])

  const guardarIvaVentas = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    const v = ivaVentas.trim().replace(',', '.') || '0'
    if (!/^\d{1,2}(\.\d{1,2})?$/.test(v)) { setAviso({ ok: false, texto: 'Escribe el porcentaje como un número entre 0 y 99, por ejemplo 19.' }); return }
    try {
      await pedir(zey.configuracion.guardar('iva_ventas', v))
      setAviso({ ok: true, texto: Number(v) > 0 ? `Listo: el informe de IVA toma el ${v.replace('.', ',')} % incluido en los precios de venta.` : 'Listo: tus ventas no llevan IVA.' })
    } catch (err) { setAviso({ ok: false, texto: mensajeDe(err) }) }
  }

  const cambiar = async (v: boolean): Promise<void> => {
    try {
      await pedir(zey.configuracion.guardar('iva_compras_no_descontable', v ? '1' : '0'))
      setNoDescontable(v)
      setAviso({ ok: true, texto: v ? 'Desde ahora el IVA de las facturas suma al costo de los productos.' : 'Desde ahora el IVA de las facturas se guarda aparte y no sube el costo.' })
    } catch (e) { setAviso({ ok: false, texto: mensajeDe(e) }) }
  }

  return (
    <section className="tarjeta" style={{ padding: 22, gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <div style={{ flex: 1 }}>
          <h2 className="grotesca" style={{ margin: 0, fontSize: 24 }}>Impuestos</h2>
          <p style={{ margin: '4px 0 0', fontSize: 15, fontWeight: 700 }}>IVA de las compras no descontable</p>
          <p style={{ margin: '2px 0 0', color: 'var(--muted)', fontSize: 14 }}>
            Apagado (lo normal si declaras IVA): el IVA de las facturas se guarda aparte y no sube el costo. Encendido: el IVA se suma al costo real de cada producto.
            Solo afecta las facturas que se confirmen desde ahora.
          </p>
        </div>
        <Interruptor encendido={!!noDescontable} onCambiar={cambiar} etiqueta="IVA de las compras no descontable" disabled={noDescontable === null} />
      </div>
      <form onSubmit={guardarIvaVentas} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12, paddingTop: 12, borderTop: '1px solid rgba(var(--ov),.08)' }}>
        <label className="etiqueta-campo" style={{ flex: '0 1 200px' }}>IVA de las ventas (%)
          <input className="campo" inputMode="decimal" value={ivaVentas} maxLength={5} onChange={(e) => setIvaVentas(e.target.value)} placeholder="0" />
        </label>
        <p style={{ flex: '1 1 260px', margin: 0, color: 'var(--muted)', fontSize: 14 }}>
          El IVA que ya traen incluido tus precios de venta (por ejemplo 19). Déjalo en 0 si no eres responsable de IVA. Se usa en Informes · IVA.
        </p>
        <button type="submit" className="boton boton-menta">Guardar IVA</button>
      </form>
      <Mensaje m={aviso} />
    </section>
  )
}
