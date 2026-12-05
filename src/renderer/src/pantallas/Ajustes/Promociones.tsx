// Ajustes · Catálogo · Promociones, combos y regalos: qué incluye cada una (productos y fragancias a preparar) y su precio.
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import type { ItemCombo, Producto, Promocion, Tamano, TipoPromocion } from '@compartido/tipos'
import { formatoMiles, formatoPesos, leerEntero } from '@compartido/reglas/dinero'
import { mensajeDe, pedir, zey } from '@/api'
import { useSesion } from '@/estado/sesion'
import Dialogo from '@/componentes/comunes/Dialogo'
import Lista from '@/componentes/comunes/Lista'
import BuscadorProducto from '@/componentes/comunes/BuscadorProducto'
import { useProductoRapido } from '@/estado/productoRapido'

const COLOR: Record<TipoPromocion, string> = { 'Combo': '#F15BB5', 'Promoción': '#FFB627', 'Regalo': '#2EE6A8' }
const dinero = (v: string): string => { const d = v.replace(/\D/g, ''); return d ? formatoMiles(parseInt(d, 10)) : '' }

/** "Crema + Perfume 100 ml" */
export function resumenItems(items: ItemCombo[]): string {
  return items.map((i) => `${i.cantidad > 1 ? `${i.cantidad} × ` : ''}${i.tipo === 'producto' ? i.producto : i.nombre}`).join(' + ')
}

export default function Promociones(): JSX.Element {
  const { sesion } = useSesion()
  const conFragancias = !!sesion?.modulos.fragancias
  const [promos, setPromos] = useState<Promocion[]>([])
  const [productos, setProductos] = useState<Producto[]>([])
  const [tamanos, setTamanos] = useState<Tamano[]>([])
  const [editor, setEditor] = useState<{ abierto: boolean; promo: Promocion | null }>({ abierto: false, promo: null })
  const [quitar, setQuitar] = useState<Promocion | null>(null)
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null)

  const cargar = useCallback(async () => {
    const [p, pr, fr] = await Promise.all([
      pedir(zey.promociones.listar()), pedir(zey.productos.listar('todos')),
      conFragancias ? pedir(zey.fragancias.obtener()) : Promise.resolve(null)
    ])
    setPromos(p); setProductos(pr); setTamanos(fr?.tamanos ?? [])
  }, [conFragancias])
  useEffect(() => { cargar().catch((e) => setAviso({ ok: false, texto: mensajeDe(e) })) }, [cargar])

  const confirmarQuitar = async (p: Promocion): Promise<void> => {
    try {
      await pedir(zey.promociones.quitar(p.id))
      setQuitar(null)
      setAviso({ ok: true, texto: `${p.nombre} salió del catálogo (sus ventas pasadas se conservan).` })
      await cargar()
    } catch (e) { setAviso({ ok: false, texto: mensajeDe(e) }) }
  }

  return (
    <section className="tarjeta" style={{ padding: 22, gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 300px' }}>
          <h2 className="grotesca" style={{ margin: 0, fontSize: 24 }}>Promociones, combos y regalos</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 14 }}>
            Arma cada una con sus productos{conFragancias ? ' y sus fragancias a preparar (el olor, el frasco y el porcentaje se eligen al vender)' : ''}.
            Al venderla se descuenta todo del inventario; los regalos también, con su costo.
          </p>
        </div>
        <button type="button" className="boton boton-menta" onClick={() => setEditor({ abierto: true, promo: null })}>+ Nueva promoción</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(240px,1fr))', gap: 10 }}>
        {promos.length === 0 && <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14 }}>Todavía no hay promociones.</p>}
        {promos.map((p, i) => (
          <div key={p.id} className="lift" style={{ position: 'relative', borderRadius: 18, padding: 16, background: COLOR[p.tipo], color: '#14112B', display: 'flex', flexDirection: 'column', gap: 6, animation: 'pop .3s both', animationDelay: `${i * 40}ms` }}>
            <span style={{ fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.04em' }}>{p.tipo}</span>
            <strong style={{ fontSize: 17, paddingRight: 28 }}>{p.nombre}</strong>
            {p.porRearmar ? (
              <span style={{ fontSize: 13, fontWeight: 700, padding: '6px 10px', borderRadius: 10, background: 'rgba(20,17,43,.14)' }}>
                ⚠ Por rearmar: “{p.incluye || 'sin descripción'}”. Edítala y agrega sus productos para poder venderla.
              </span>
            ) : (
              <span style={{ fontSize: 13, fontWeight: 600 }}>{resumenItems(p.items)}</span>
            )}
            <span className="grotesca" style={{ fontSize: 22 }}>{p.tipo === 'Regalo' ? 'Gratis' : formatoPesos(p.precio)}</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" onClick={() => setEditor({ abierto: true, promo: p })}
                style={{ height: 32, padding: '0 12px', borderRadius: 10, border: 0, background: 'rgba(20,17,43,.15)', color: '#14112B', fontWeight: 800, fontSize: 12, cursor: 'pointer' }}>Editar</button>
            </div>
            <button type="button" onClick={() => setQuitar(p)} aria-label={`Quitar ${p.nombre}`}
              style={{ position: 'absolute', top: 10, right: 10, width: 30, height: 30, borderRadius: '50%', border: 0, background: 'rgba(20,17,43,.15)', color: '#14112B', fontWeight: 800, cursor: 'pointer' }}>×</button>
          </div>
        ))}
      </div>
      {aviso && <div role={aviso.ok ? 'status' : 'alert'} style={{ fontSize: 13, fontWeight: 800, color: aviso.ok ? 'var(--okt)' : 'var(--badt)' }}>{aviso.texto}</div>}

      <EditorPromocion
        abierto={editor.abierto} promo={editor.promo} productos={productos} tamanos={tamanos} conFragancias={conFragancias}
        onCerrar={() => setEditor({ abierto: false, promo: null })}
        onProductoCreado={(p) => setProductos((l) => [...l, p])}
        onGuardada={async (p) => { setEditor({ abierto: false, promo: null }); setAviso({ ok: true, texto: `Se guardó ${p.nombre}.` }); await cargar() }}
      />
      {quitar && (
        <Dialogo abierto titulo={`Quitar ${quitar.nombre}`} onCerrar={() => setQuitar(null)} estiloPanel={{ maxWidth: 460 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 className="grotesca" style={{ margin: 0, fontSize: 22 }}>¿Quitar {quitar.nombre}?</h2>
            <p style={{ margin: 0, fontSize: 14 }}>Ya no se podrá vender. Las ventas que ya se hicieron con ella se conservan en los informes.</p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="boton boton-borde" style={{ flex: 1 }} onClick={() => setQuitar(null)}>No</button>
              <button type="button" onClick={() => confirmarQuitar(quitar)} style={{ flex: 1, height: 48, borderRadius: 14, border: 0, background: '#FF6B6B', color: '#14112B', fontWeight: 800, cursor: 'pointer' }}>Sí, quitar</button>
            </div>
          </div>
        </Dialogo>
      )}
    </section>
  )
}

interface ItemEditable { clave: number; tipo: 'producto' | 'fragancia'; producto: Producto | null; cantidad: string; tamanoMl: string; nombre: string }
let clave = 1

function EditorPromocion({ abierto, promo, productos, tamanos, conFragancias, onCerrar, onGuardada, onProductoCreado }: {
  abierto: boolean; promo: Promocion | null; productos: Producto[]; tamanos: Tamano[]; conFragancias: boolean
  onCerrar: () => void; onGuardada: (p: Promocion) => void; onProductoCreado: (p: Producto) => void
}): JSX.Element | null {
  const nuevoProducto = useProductoRapido()
  const [tipo, setTipo] = useState<TipoPromocion>('Combo')
  const [nombre, setNombre] = useState('')
  const [precio, setPrecio] = useState('')
  const [incluye, setIncluye] = useState('')
  const [items, setItems] = useState<ItemEditable[]>([])
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (!abierto) return
    setError('')
    setTipo(promo?.tipo ?? 'Combo'); setNombre(promo?.nombre ?? ''); setIncluye(promo?.incluye ?? '')
    setPrecio(promo && promo.precio ? formatoMiles(promo.precio) : '')
    setItems((promo?.items ?? []).map((i) => ({
      clave: clave++, tipo: i.tipo, producto: productos.find((p) => p.id === i.productoId) ?? null,
      cantidad: String(i.cantidad), tamanoMl: i.tamanoMl ? String(i.tamanoMl) : '', nombre: i.nombre ?? ''
    })))
  }, [abierto, promo]) // eslint-disable-line react-hooks/exhaustive-deps

  const poner = (k: number, c: Partial<ItemEditable>): void => setItems((l) => l.map((i) => (i.clave === k ? { ...i, ...c } : i)))
  const agregar = (t: 'producto' | 'fragancia'): void => setItems((l) => [...l, { clave: clave++, tipo: t, producto: null, cantidad: '1', tamanoMl: '', nombre: t === 'fragancia' ? 'Perfume' : '' }])
  // Costo de lo fijo (las fragancias dependen de lo que se elija al vender).
  const costoFijo = useMemo(() => items.reduce((a, i) => a + (i.tipo === 'producto' && i.producto ? i.producto.costo * leerEntero(i.cantidad) : 0), 0), [items])
  const hayFragancias = items.some((i) => i.tipo === 'fragancia')

  const guardar = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (items.some((i) => i.tipo === 'producto' && !i.producto)) { setError('Elige el producto de cada línea (o quítala).'); return }
    setGuardando(true)
    try {
      onGuardada(await pedir(zey.promociones.guardar({
        id: promo?.id, tipo, nombre, incluye, precio: tipo === 'Regalo' ? 0 : leerEntero(precio),
        items: items.map((i): ItemCombo => i.tipo === 'producto'
          ? { tipo: 'producto', productoId: i.producto!.id, cantidad: leerEntero(i.cantidad) }
          : { tipo: 'fragancia', cantidad: leerEntero(i.cantidad), tamanoMl: i.tamanoMl ? Number(i.tamanoMl) : null, nombre: i.nombre })
      })))
    } catch (err) { setError(mensajeDe(err)) } finally { setGuardando(false) }
  }

  const fila = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 10 }
  const titulo = promo ? `Editar ${promo.nombre}` : 'Nueva promoción'

  return (
    <Dialogo abierto={abierto} titulo={titulo} onCerrar={onCerrar} estiloPanel={{ maxWidth: 760 }}>
      <form onSubmit={guardar} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 className="grotesca" style={{ margin: 0, fontSize: 26 }}>{titulo}</h2>
        <div style={fila}>
          <label className="etiqueta-campo">Tipo
            <Lista className="campo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoPromocion)}>
              <option>Combo</option><option>Promoción</option><option>Regalo</option>
            </Lista>
          </label>
          <label className="etiqueta-campo" style={{ gridColumn: 'span 2' }}>Nombre
            <input className="campo" value={nombre} maxLength={80} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Día de la madre" autoFocus />
          </label>
        </div>
        {promo?.porRearmar && promo.incluye && (
          <p style={{ margin: 0, fontSize: 13, padding: '8px 12px', borderRadius: 12, background: 'rgba(255,182,39,.16)' }}>Antes decía: “{promo.incluye}”. Agrega abajo esos productos.</p>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12, borderRadius: 16, background: 'rgba(var(--ov),.05)' }}>
          <strong style={{ fontSize: 14 }}>Qué incluye</strong>
          {items.length === 0 && <span style={{ fontSize: 13, color: 'var(--muted)' }}>Agrega productos{conFragancias ? ' o fragancias a preparar' : ''}.</span>}
          {items.map((i, n) => (
            <div key={i.clave} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', animation: 'rise .3s both' }}>
              {i.tipo === 'producto' ? (
                <div style={{ flex: '3 1 240px' }}>
                  <BuscadorProducto etiqueta={`Producto ${n + 1} de la promoción`} productos={productos} valor={i.producto}
                    onElegir={(p) => poner(i.clave, { producto: p })}
                    onCrear={(nom) => nuevoProducto({ nombre: nom, alCrear: (p) => { onProductoCreado(p); poner(i.clave, { producto: p }) } })} />
                </div>
              ) : (
                <>
                  <span aria-hidden="true" style={{ padding: '6px 10px', borderRadius: 999, background: '#9B5DE5', color: '#FFFFFF', fontSize: 12, fontWeight: 800 }}>Fragancia</span>
                  <label style={{ flex: '2 1 160px' }}><span className="solo-lector">Nombre de la fragancia {n + 1}</span>
                    <input className="campo" value={i.nombre} maxLength={60} onChange={(e) => poner(i.clave, { nombre: e.target.value })} placeholder="Perfume" style={{ height: 42, fontSize: 14 }} />
                  </label>
                  <label style={{ flex: '1 1 150px' }}><span className="solo-lector">Tamaño de la fragancia {n + 1}</span>
                    <Lista className="campo" value={i.tamanoMl} onChange={(e) => poner(i.clave, { tamanoMl: e.target.value })} style={{ height: 42, fontSize: 14 }}>
                      <option value="">Tamaño a elegir</option>
                      {tamanos.map((t) => <option key={t.id} value={t.ml}>{t.ml} ml fijo</option>)}
                    </Lista>
                  </label>
                </>
              )}
              <label style={{ width: 90 }}><span className="solo-lector">Cantidad de la línea {n + 1}</span>
                <input className="campo" inputMode="numeric" value={i.cantidad} onChange={(e) => poner(i.clave, { cantidad: e.target.value.replace(/\D/g, '') })} style={{ height: 42, fontSize: 14 }} />
              </label>
              <span style={{ fontSize: 12, color: 'var(--muted)', minWidth: 28 }}>{i.tipo === 'producto' ? i.producto?.unidad ?? '' : 'und'}</span>
              <button type="button" onClick={() => setItems((l) => l.filter((x) => x.clave !== i.clave))} aria-label={`Quitar la línea ${n + 1}`}
                style={{ width: 32, height: 32, borderRadius: '50%', border: 0, background: 'rgba(255,107,107,.16)', color: 'var(--badt)', fontWeight: 800, cursor: 'pointer' }}>×</button>
            </div>
          ))}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="chip" style={{ ['--chip' as string]: '#2EE6A8' }} onClick={() => agregar('producto')}>+ Producto</button>
            {conFragancias && <button type="button" className="chip" style={{ ['--chip' as string]: '#9B5DE5' }} onClick={() => agregar('fragancia')}>+ Fragancia a preparar</button>}
          </div>
        </div>

        <div style={fila}>
          {tipo !== 'Regalo' ? (
            <label className="etiqueta-campo">Precio de la promoción
              <input className="campo" inputMode="numeric" value={precio} onChange={(e) => setPrecio(dinero(e.target.value))} placeholder="120.000" />
            </label>
          ) : <p style={{ margin: 0, alignSelf: 'center', fontSize: 13, color: 'var(--muted)' }}>Un regalo vale $ 0: descuenta inventario y registra su costo.</p>}
          <label className="etiqueta-campo" style={{ gridColumn: 'span 2' }}>Descripción (opcional)
            <input className="campo" value={incluye} maxLength={300} onChange={(e) => setIncluye(e.target.value)} placeholder="Ej. válida hasta el 31 de mayo" />
          </label>
        </div>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
          Costo de los productos fijos: <strong className="numeros" style={{ color: 'var(--text)' }}>{formatoPesos(costoFijo)}</strong>
          {hayFragancias ? ' + el de las fragancias (depende del olor, el frasco y el porcentaje que se elijan al vender).' : '.'}
          {tipo !== 'Regalo' && leerEntero(precio) > 0 && !hayFragancias && <> Utilidad: <strong className="numeros" style={{ color: leerEntero(precio) - costoFijo >= 0 ? 'var(--okt)' : 'var(--badt)' }}>{formatoPesos(leerEntero(precio) - costoFijo)}</strong>.</>}
        </p>

        {error && <div role="alert" className="aviso-error">{error}</div>}
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="boton boton-borde" style={{ flex: 1 }} onClick={onCerrar}>Cancelar</button>
          <button type="submit" className="boton boton-menta" style={{ flex: 2 }} disabled={guardando}>Guardar</button>
        </div>
      </form>
    </Dialogo>
  )
}
