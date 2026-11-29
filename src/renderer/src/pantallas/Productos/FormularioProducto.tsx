// Diálogo para crear o editar un producto.
import { useEffect, useState, type FormEvent } from 'react'
import type { Categoria, DatosProducto, Producto, Proveedor } from '@compartido/tipos'
import { formatoMiles, leerEntero } from '@compartido/reglas/dinero'
import { mensajeDe, pedir, zey } from '@/api'
import Dialogo from '@/componentes/comunes/Dialogo'

interface Props {
  abierto: boolean
  producto: Producto | null
  categorias: Categoria[]
  onCerrar: () => void
  onGuardado: (p: Producto) => void
  /** Se quitó del catálogo (queda en el historial). */
  onQuitado: (nombre: string) => void
}

type Campos = Record<'nombre' | 'codigo' | 'codigoBarras' | 'precio' | 'costo' | 'existencias' | 'stockMinimo' | 'lote' | 'vence', string> & { categoriaId: string; proveedorId: string }

function camposDe(p: Producto | null, categorias: Categoria[]): Campos {
  return {
    nombre: p?.nombre ?? '',
    categoriaId: String(p?.categoriaId ?? categorias[0]?.id ?? ''),
    codigo: p?.codigo ?? '',
    codigoBarras: p?.codigoBarras ?? '',
    precio: p ? formatoMiles(p.precio) : '',
    costo: p ? formatoMiles(p.costo) : '',
    existencias: p ? String(p.existencias) : '',
    stockMinimo: p ? String(p.stockMinimo) : '',
    lote: p?.lote ?? '',
    vence: p?.vence ?? '',
    proveedorId: p?.proveedorId ? String(p.proveedorId) : ''
  }
}

export default function FormularioProducto({ abierto, producto, categorias, onCerrar, onGuardado, onQuitado }: Props): JSX.Element | null {
  const [c, setC] = useState<Campos>(() => camposDe(producto, categorias))
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [confirmarQuitar, setConfirmarQuitar] = useState(false)
  const [proveedores, setProveedores] = useState<Proveedor[]>([])

  useEffect(() => {
    if (abierto) { setC(camposDe(producto, categorias)); setError(''); setConfirmarQuitar(false) }
  }, [abierto, producto, categorias])

  useEffect(() => {
    if (abierto) pedir(zey.proveedores.listar()).then(setProveedores).catch(() => setProveedores([]))
  }, [abierto])

  const poner = (k: keyof Campos) => (e: { target: { value: string } }) => setC((x) => ({ ...x, [k]: e.target.value }))
  const ponerDinero = (k: 'precio' | 'costo') => (e: { target: { value: string } }) => {
    const v = e.target.value.replace(/\D/g, '')
    setC((x) => ({ ...x, [k]: v ? formatoMiles(parseInt(v, 10)) : '' }))
  }

  const guardar = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!c.nombre.trim()) { setError('Escribe el nombre del producto.'); return }
    if (!c.precio) { setError('Escribe el precio de venta.'); return }
    const datos: DatosProducto = {
      id: producto?.id,
      nombre: c.nombre,
      categoriaId: c.categoriaId ? Number(c.categoriaId) : null,
      codigo: c.codigo,
      codigoBarras: c.codigoBarras,
      precio: leerEntero(c.precio),
      costo: leerEntero(c.costo),
      existencias: leerEntero(c.existencias),
      stockMinimo: leerEntero(c.stockMinimo),
      lote: c.lote,
      vence: c.vence,
      proveedorId: c.proveedorId ? Number(c.proveedorId) : null
    }
    setGuardando(true)
    try {
      onGuardado(await pedir(zey.productos.guardar(datos)))
    } catch (err) {
      setError(mensajeDe(err))
    } finally {
      setGuardando(false)
    }
  }

  const quitar = async (): Promise<void> => {
    if (!producto) return
    try {
      await pedir(zey.productos.quitar(producto.id))
      onQuitado(producto.nombre)
    } catch (err) { setError(mensajeDe(err)) }
  }

  const titulo = producto ? 'Editar producto' : 'Nuevo producto'
  const fila = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10 }

  return (
    <Dialogo abierto={abierto} titulo={titulo} onCerrar={onCerrar} estiloPanel={{ maxWidth: 640 }}>
      <form onSubmit={guardar} style={{ display: 'flex', flexDirection: 'column', gap: 12 }} noValidate>
        <h2 className="grotesca" style={{ margin: 0, fontSize: 24 }}>{titulo}</h2>
        <label className="etiqueta-campo">Nombre
          <input className="campo" value={c.nombre} onChange={poner('nombre')} placeholder="Ej. Eau de parfum floral 100 ml" autoFocus required aria-invalid={!!error && !c.nombre.trim()} />
        </label>
        <div style={fila}>
          <label className="etiqueta-campo">Categoría
            <select className="campo" value={c.categoriaId} onChange={poner('categoriaId')}>
              {categorias.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
            </select>
          </label>
          <label className="etiqueta-campo">Código
            <input className="campo" value={c.codigo} onChange={poner('codigo')} placeholder="PER-0112" />
          </label>
          <label className="etiqueta-campo">Código de barras
            <input className="campo" value={c.codigoBarras} onChange={poner('codigoBarras')} placeholder="Escanéalo aquí" />
          </label>
        </div>
        <div style={fila}>
          <label className="etiqueta-campo">Precio de venta
            <input className="campo" inputMode="numeric" value={c.precio} onChange={ponerDinero('precio')} placeholder="189.000" required aria-invalid={!!error && !c.precio} />
          </label>
          <label className="etiqueta-campo">Costo
            <input className="campo" inputMode="numeric" value={c.costo} onChange={ponerDinero('costo')} placeholder="104.000" />
          </label>
          {!producto && (
            <label className="etiqueta-campo">Existencias iniciales
              <input className="campo" type="number" min={0} step={1} value={c.existencias} onChange={poner('existencias')} placeholder="0" />
            </label>
          )}
          <label className="etiqueta-campo">Stock mínimo
            <input className="campo" type="number" min={0} step={1} value={c.stockMinimo} onChange={poner('stockMinimo')} placeholder="10" />
          </label>
        </div>
        <div style={fila}>
          <label className="etiqueta-campo">Lote
            <input className="campo" value={c.lote} onChange={poner('lote')} placeholder="A2611" />
          </label>
          <label className="etiqueta-campo">Vence (mes y año)
            <input className="campo" type="month" value={c.vence} onChange={poner('vence')} />
          </label>
          <label className="etiqueta-campo">Proveedor
            <select className="campo" value={c.proveedorId} onChange={poner('proveedorId')}>
              <option value="">Sin proveedor</option>
              {proveedores.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
            </select>
          </label>
        </div>
        {producto && (
          <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
            Las existencias se cambian con “Registrar movimiento”, para que quede en el historial.
          </p>
        )}
        {error && <div role="alert" className="aviso-error">{error}</div>}
        <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
          <button type="button" onClick={onCerrar} style={{ flex: 1, height: 48, borderRadius: 14, border: '1px solid rgba(var(--ov),.2)', background: 'transparent', color: 'var(--text)', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>Cancelar</button>
          <button type="submit" disabled={guardando} style={{ flex: 1, height: 48, borderRadius: 14, border: 0, background: '#2EE6A8', color: '#14112B', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>
            {producto ? 'Guardar cambios' : 'Crear producto'}
          </button>
        </div>
        {producto && (
          confirmarQuitar ? (
            <div role="alert" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, flexWrap: 'wrap', fontSize: 13, fontWeight: 700 }}>
              <span>¿Quitar {producto.nombre} del catálogo? Sus ventas pasadas siguen en los informes.</span>
              <button type="button" onClick={quitar} style={{ height: 34, padding: '0 12px', borderRadius: 10, border: 0, background: '#FF6B6B', color: '#14112B', fontWeight: 800, fontSize: 13, cursor: 'pointer' }}>Sí, quitar</button>
              <button type="button" onClick={() => setConfirmarQuitar(false)} style={{ height: 34, padding: '0 12px', borderRadius: 10, border: '1px solid rgba(var(--ov),.2)', background: 'transparent', color: 'var(--text)', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>No</button>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmarQuitar(true)}
              style={{ alignSelf: 'center', border: 0, background: 'none', color: 'var(--badt)', fontWeight: 700, fontSize: 13, cursor: 'pointer', textDecoration: 'underline' }}>
              Quitar del catálogo
            </button>
          )
        )}
      </form>
    </Dialogo>
  )
}
