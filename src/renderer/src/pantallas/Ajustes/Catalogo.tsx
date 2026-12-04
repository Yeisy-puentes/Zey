// Ajustes · Catálogo: módulo de Fragancias, categorías y márgenes, tipos de producto, unidades,
// productos (alta rápida) y promociones, regalos y combos.
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { Categoria, Producto, Promocion, TipoPromocion } from '@compartido/tipos'
import { formatoMiles, formatoPesos, leerEntero } from '@compartido/reglas/dinero'
import { mensajeDe, pedir, zey } from '@/api'
import { ImpuestosCompras, MargenesGanancia, ModuloFragancias, TiposDeProducto, Unidades } from './TiposYMargenes'
import Lista from '@/componentes/comunes/Lista'

const CAMPO = { height: 44, borderRadius: 12, border: '1px solid rgba(var(--ov),.16)', background: 'var(--card2)', color: 'var(--text)', padding: '0 12px', fontSize: 14, width: '100%' }
const ETIQUETA = { display: 'flex', flexDirection: 'column' as const, gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--muted)' }
const COLOR_PROMO = ['#FFB627', '#F15BB5', '#2EE6A8', '#4CC9F0']

function Aviso({ m }: { m: { ok: boolean; texto: string } | null }): JSX.Element | null {
  if (!m) return null
  return <div role={m.ok ? 'status' : 'alert'} style={{ fontSize: 13, fontWeight: 800, color: m.ok ? 'var(--okt)' : 'var(--badt)' }}>{m.texto}</div>
}

export default function Catalogo(): JSX.Element {
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [productos, setProductos] = useState<Producto[]>([])
  const [promos, setPromos] = useState<Promocion[]>([])
  const [nuevaCat, setNuevaCat] = useState('')
  const [np, setNp] = useState({ nombre: '', categoriaId: '', precio: '', existencias: '' })
  const [npr, setNpr] = useState<{ tipo: TipoPromocion; nombre: string; incluye: string; precio: string }>({ tipo: 'Promoción', nombre: '', incluye: '', precio: '' })
  const [avisoCat, setAvisoCat] = useState<{ ok: boolean; texto: string } | null>(null)
  const [avisoProd, setAvisoProd] = useState<{ ok: boolean; texto: string } | null>(null)
  const [avisoPromo, setAvisoPromo] = useState<{ ok: boolean; texto: string } | null>(null)

  const cargar = useCallback(async () => {
    const [c, p, pr] = await Promise.all([pedir(zey.categorias.listar()), pedir(zey.productos.listar()), pedir(zey.promociones.listar())])
    setCategorias(c)
    setProductos(p)
    setPromos(pr)
    setNp((x) => ({ ...x, categoriaId: x.categoriaId || String(c[0]?.id ?? '') }))
  }, [])

  useEffect(() => { cargar().catch((e) => setAvisoCat({ ok: false, texto: mensajeDe(e) })) }, [cargar])

  const agregarCategoria = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    try {
      const c = await pedir(zey.categorias.crear(nuevaCat))
      setNuevaCat('')
      setAvisoCat({ ok: true, texto: `Se agregó ${c.nombre}.` })
      await cargar()
    } catch (err) { setAvisoCat({ ok: false, texto: mensajeDe(err) }) }
  }

  const borrarCategoria = async (c: Categoria): Promise<void> => {
    try {
      await pedir(zey.categorias.borrar(c.id))
      setAvisoCat({ ok: true, texto: `Se quitó ${c.nombre}.` })
      await cargar()
    } catch (err) { setAvisoCat({ ok: false, texto: mensajeDe(err) }) }
  }

  const agregarProducto = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!np.nombre.trim()) { setAvisoProd({ ok: false, texto: 'Escribe el nombre del producto.' }); return }
    try {
      await pedir(zey.productos.guardar({
        nombre: np.nombre, categoriaId: np.categoriaId ? Number(np.categoriaId) : null, codigo: '', codigoBarras: '',
        precio: leerEntero(np.precio), costo: 0, existencias: leerEntero(np.existencias), stockMinimo: 0, lote: '', vence: '', proveedorId: null
      }))
      setAvisoProd({ ok: true, texto: `Se agregó ${np.nombre.trim()}. Completa código, costo y mínimo en Productos.` })
      setNp((x) => ({ ...x, nombre: '', precio: '', existencias: '' }))
      await cargar()
    } catch (err) { setAvisoProd({ ok: false, texto: mensajeDe(err) }) }
  }

  const agregarPromo = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    try {
      await pedir(zey.promociones.crear({ tipo: npr.tipo, nombre: npr.nombre, incluye: npr.incluye, precio: leerEntero(npr.precio) }))
      setAvisoPromo({ ok: true, texto: `Se creó ${npr.nombre.trim()}.` })
      setNpr((x) => ({ ...x, nombre: '', incluye: '', precio: '' }))
      await cargar()
    } catch (err) { setAvisoPromo({ ok: false, texto: mensajeDe(err) }) }
  }

  const quitarPromo = async (p: Promocion): Promise<void> => {
    try {
      await pedir(zey.promociones.quitar(p.id))
      await cargar()
    } catch (err) { setAvisoPromo({ ok: false, texto: mensajeDe(err) }) }
  }

  const dinero = (v: string): string => { const d = v.replace(/\D/g, ''); return d ? formatoMiles(parseInt(d, 10)) : '' }
  const colorDe = (id: number | null): string => categorias.find((c) => c.id === id)?.color ?? '#C9C4E6'

  return (
    <div className="aparece" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <ModuloFragancias />
      <section className="tarjeta" style={{ padding: 22, gap: 12 }}>
        <div>
          <h2 className="grotesca" style={{ margin: 0, fontSize: 24 }}>Categorías</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 14 }}>Con estas se arman solos los filtros de Vender e Informes.</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {categorias.map((c) => (
            <span key={c.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, height: 40, padding: '0 6px 0 14px', borderRadius: 999, background: c.color, color: '#14112B', fontWeight: 800, fontSize: 14, animation: 'pop .25s both' }}>
              {c.nombre}
              <button type="button" onClick={() => borrarCategoria(c)} aria-label={`Quitar categoría ${c.nombre}`}
                style={{ width: 30, height: 30, borderRadius: '50%', border: 0, background: 'rgba(20,17,43,.15)', color: '#14112B', fontWeight: 800, cursor: 'pointer' }}>×</button>
            </span>
          ))}
        </div>
        <form onSubmit={agregarCategoria} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <label style={{ flex: '1 1 220px' }}>
            <span className="solo-lector">Nueva categoría</span>
            <input value={nuevaCat} onChange={(e) => setNuevaCat(e.target.value)} placeholder="Ej. Lámparas, Aceites aromáticos" style={{ ...CAMPO, height: 46, borderRadius: 14, fontSize: 15 }} />
          </label>
          <button type="submit" style={{ height: 46, padding: '0 20px', borderRadius: 14, border: 0, background: '#2EE6A8', color: '#14112B', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>Agregar categoría</button>
        </form>
        <Aviso m={avisoCat} />
      </section>

      <MargenesGanancia key={categorias.length} />
      <ImpuestosCompras />
      <TiposDeProducto />
      <Unidades />

      <section className="tarjeta" style={{ padding: 22, gap: 12 }}>
        <h2 className="grotesca" style={{ margin: 0, fontSize: 24 }}>Productos</h2>
        <div style={{ overflowX: 'auto', maxHeight: 360, overflowY: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 620, fontSize: 14 }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--muted)', fontSize: 12, textTransform: 'uppercase', letterSpacing: '.04em' }}>
                <th scope="col" style={{ padding: 8 }}>Producto</th><th scope="col" style={{ padding: 8 }}>Categoría</th>
                <th scope="col" style={{ padding: 8, textAlign: 'right' }}>Precio</th><th scope="col" style={{ padding: 8, textAlign: 'right' }}>Existencias</th>
              </tr>
            </thead>
            <tbody>
              {productos.map((p) => (
                <tr key={p.id} style={{ borderTop: '1px solid rgba(var(--ov),.08)', animation: 'rise .35s both' }}>
                  <td style={{ padding: '10px 8px', fontWeight: 700 }}>{p.nombre}</td>
                  <td style={{ padding: '10px 8px' }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: colorDe(p.categoriaId) }} />{p.categoria}</span></td>
                  <td className="numeros" style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 800 }}>{formatoPesos(p.precio)}</td>
                  <td className="numeros" style={{ padding: '10px 8px', textAlign: 'right' }}>{p.existencias}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form onSubmit={agregarProducto} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 8, alignItems: 'end', padding: 12, borderRadius: 16, background: 'rgba(var(--ov),.05)' }}>
          <label style={ETIQUETA}>Nombre<input value={np.nombre} onChange={(e) => setNp({ ...np, nombre: e.target.value })} placeholder="Lámpara aromática" style={CAMPO} /></label>
          <label style={ETIQUETA}>Categoría
            <Lista value={np.categoriaId} onChange={(e) => setNp({ ...np, categoriaId: e.target.value })} style={{ ...CAMPO, padding: '0 10px' }}>
              {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </Lista>
          </label>
          <label style={ETIQUETA}>Precio<input inputMode="numeric" value={np.precio} onChange={(e) => setNp({ ...np, precio: dinero(e.target.value) })} placeholder="45.000" style={CAMPO} /></label>
          <label style={ETIQUETA}>Existencias<input type="number" min={0} step={1} value={np.existencias} onChange={(e) => setNp({ ...np, existencias: e.target.value })} placeholder="10" style={CAMPO} /></label>
          <button type="submit" style={{ height: 44, borderRadius: 12, border: 0, background: '#2EE6A8', color: '#14112B', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>+ Agregar producto</button>
        </form>
        <Aviso m={avisoProd} />
      </section>

      <section className="tarjeta" style={{ padding: 22, gap: 12 }}>
        <h2 className="grotesca" style={{ margin: 0, fontSize: 24 }}>Promociones y regalos</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(220px,1fr))', gap: 10 }}>
          {promos.length === 0 && <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14 }}>Todavía no hay promociones.</p>}
          {promos.map((p, i) => (
            <div key={p.id} className="lift" style={{ position: 'relative', borderRadius: 18, padding: 16, background: COLOR_PROMO[i % COLOR_PROMO.length], color: '#14112B', display: 'flex', flexDirection: 'column', gap: 6, animation: 'pop .3s both' }}>
              <span style={{ fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.04em' }}>{p.tipo}</span>
              <strong style={{ fontSize: 17, paddingRight: 28 }}>{p.nombre}</strong>
              <span style={{ fontSize: 13, fontWeight: 600 }}>{p.incluye || '—'}</span>
              <span className="grotesca" style={{ fontSize: 22 }}>{formatoPesos(p.precio)}</span>
              <button type="button" onClick={() => quitarPromo(p)} aria-label={`Quitar ${p.nombre}`}
                style={{ position: 'absolute', top: 10, right: 10, width: 30, height: 30, borderRadius: '50%', border: 0, background: 'rgba(20,17,43,.15)', color: '#14112B', fontWeight: 800, cursor: 'pointer' }}>×</button>
            </div>
          ))}
        </div>
        <form onSubmit={agregarPromo} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 8, alignItems: 'end', padding: 12, borderRadius: 16, background: 'rgba(var(--ov),.05)' }}>
          <label style={ETIQUETA}>Tipo
            <Lista value={npr.tipo} onChange={(e) => setNpr({ ...npr, tipo: e.target.value as TipoPromocion })} style={{ ...CAMPO, padding: '0 10px' }}>
              <option>Promoción</option><option>Regalo</option><option>Combo</option>
            </Lista>
          </label>
          <label style={ETIQUETA}>Nombre<input value={npr.nombre} onChange={(e) => setNpr({ ...npr, nombre: e.target.value })} placeholder="Día de la madre" style={CAMPO} /></label>
          <label style={ETIQUETA}>Qué incluye<input value={npr.incluye} onChange={(e) => setNpr({ ...npr, incluye: e.target.value })} placeholder="Perfume 50 ml + crema" style={CAMPO} /></label>
          <label style={ETIQUETA}>Precio<input inputMode="numeric" value={npr.precio} onChange={(e) => setNpr({ ...npr, precio: dinero(e.target.value) })} placeholder="89.000" style={CAMPO} /></label>
          <button type="submit" style={{ height: 44, borderRadius: 12, border: 0, background: '#FFB627', color: '#14112B', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>+ Crear</button>
        </form>
        <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>Por ahora las promociones quedan en el catálogo; venderlas desde la bandeja llegará en una próxima etapa.</p>
        <Aviso m={avisoPromo} />
      </section>
    </div>
  )
}
