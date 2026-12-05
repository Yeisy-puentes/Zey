// Diálogo para crear o editar un producto de cualquier tipo (terminado, esencia, envase, insumo…).
// Se usa en Productos y también como "Nuevo producto" rápido desde el encabezado (y desde Compras).
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import type { Categoria, DatosProducto, Margenes, Producto, Proveedor, TipoProducto, Unidad } from '@compartido/tipos'
import { formatoMiles, formatoPesos, leerEntero } from '@compartido/reglas/dinero'
import { precioSugerido } from '@compartido/reglas/costos'
import { mensajeDe, pedir, zey } from '@/api'
import Dialogo from '@/componentes/comunes/Dialogo'
import Lista from '@/componentes/comunes/Lista'

interface Props {
  abierto: boolean
  producto: Producto | null
  /** Si no se pasan, el diálogo las carga solo (por ejemplo, al abrirlo desde el encabezado). */
  categorias?: Categoria[]
  /** Tipo con el que abre un producto nuevo (la pestaña en la que está la persona). */
  tipoInicial?: number | null
  /** Nombre con el que abre un producto nuevo (por ejemplo, lo que se escribió en un buscador). */
  nombreInicial?: string
  onCerrar: () => void
  onGuardado: (p: Producto) => void
  /** Se quitó del catálogo (queda en el historial). */
  onQuitado?: (nombre: string) => void
}

type Campos = Record<'nombre' | 'codigo' | 'codigoBarras' | 'precio' | 'costo' | 'existencias' | 'stockMinimo' | 'lote' | 'vence' | 'margen', string> &
  { categoriaId: string; proveedorId: string; tipoId: string; unidadId: string }

function camposDe(p: Producto | null, categorias: Categoria[], tipoId: string, unidadId: string, nombre = ''): Campos {
  return {
    nombre: p?.nombre ?? nombre,
    categoriaId: p ? String(p.categoriaId ?? '') : String(categorias[0]?.id ?? ''),
    codigo: p?.codigo ?? '',
    codigoBarras: p?.codigoBarras ?? '',
    precio: p && p.precio ? formatoMiles(p.precio) : '',
    costo: p && p.costo ? formatoMiles(p.costo) : '',
    existencias: p ? String(p.existencias) : '',
    stockMinimo: p ? String(p.stockMinimo) : '',
    lote: p?.lote ?? '',
    vence: p?.vence ?? '',
    proveedorId: p?.proveedorId ? String(p.proveedorId) : '',
    tipoId: p ? String(p.tipoId ?? '') : tipoId,
    unidadId: p ? String(p.unidadId ?? '') : unidadId,
    margen: p?.margen !== null && p?.margen !== undefined ? String(p.margen).replace('.', ',') : ''
  }
}

/** "35,5" o "35.5" → 35.5; vacío → null. */
function leerMargen(t: string): number | null {
  const limpio = t.trim().replace('%', '').replace(',', '.')
  if (!limpio) return null
  const n = Number(limpio)
  return Number.isFinite(n) ? n : NaN
}

export default function FormularioProducto({ abierto, producto, categorias: categoriasProp, tipoInicial, nombreInicial, onCerrar, onGuardado, onQuitado }: Props): JSX.Element | null {
  const [categoriasPropias, setCategoriasPropias] = useState<Categoria[]>([])
  const categorias = categoriasProp ?? categoriasPropias
  const [tipos, setTipos] = useState<TipoProducto[]>([])
  const [unidades, setUnidades] = useState<Unidad[]>([])
  const [margenes, setMargenes] = useState<Margenes | null>(null)
  const [proveedores, setProveedores] = useState<Proveedor[]>([])
  const [c, setC] = useState<Campos>(() => camposDe(producto, categorias, '', ''))
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [confirmarQuitar, setConfirmarQuitar] = useState(false)

  useEffect(() => {
    if (!abierto) return
    let vivo = true
    Promise.all([
      pedir(zey.tipos.listar()), pedir(zey.unidades.listar()), pedir(zey.margenes.leer()),
      pedir(zey.proveedores.listar()).catch(() => [] as Proveedor[]),
      categoriasProp ? Promise.resolve(categoriasProp) : pedir(zey.categorias.listar())
    ]).then(([t, u, m, pr, cat]) => {
      if (!vivo) return
      const visibles = t.filter((x) => x.activo || x.id === producto?.tipoId)
      setTipos(visibles); setUnidades(u.filter((x) => x.activo || x.id === producto?.unidadId)); setMargenes(m); setProveedores(pr)
      if (!categoriasProp) setCategoriasPropias(cat)
      const tipo = visibles.find((x) => x.id === tipoInicial) ?? visibles[0]
      setC(camposDe(producto, cat, String(tipo?.id ?? ''), String(tipo?.unidadId ?? u[0]?.id ?? ''), nombreInicial))
    }).catch((e) => setError(mensajeDe(e)))
    setError(''); setConfirmarQuitar(false)
    return () => { vivo = false }
  }, [abierto, producto, categoriasProp, tipoInicial, nombreInicial])

  const tipo = tipos.find((t) => String(t.id) === c.tipoId)
  const unidad = unidades.find((u) => String(u.id) === c.unidadId)
  const seVende = tipo?.seVende ?? true
  const enFragancias = !!(producto?.esenciaId || producto?.frascoId)

  // Margen que se aplica: el escrito, o el de la categoría, o el general.
  const margenEscrito = leerMargen(c.margen)
  const margenCategoria = margenes?.categorias.find((x) => String(x.id) === c.categoriaId)?.margen ?? null
  const margen = margenEscrito ?? margenCategoria ?? margenes?.general ?? 50
  const origenMargen = margenEscrito !== null ? 'propio' : margenCategoria !== null ? 'de la categoría' : 'general'
  const costo = leerEntero(c.costo)
  const sugerido = useMemo(() => (Number.isFinite(margen) ? precioSugerido(costo, margen) : 0), [costo, margen])

  const poner = (k: keyof Campos) => (e: { target: { value: string } }) => setC((x) => ({ ...x, [k]: e.target.value }))
  const ponerDinero = (k: 'precio' | 'costo') => (e: { target: { value: string } }) => {
    const v = e.target.value.replace(/\D/g, '')
    setC((x) => ({ ...x, [k]: v ? formatoMiles(parseInt(v, 10)) : '' }))
  }
  const cambiarTipo = (e: { target: { value: string } }): void => {
    const t = tipos.find((x) => String(x.id) === e.target.value)
    // La unidad sigue al tipo (Esencias → ml), salvo que ya se haya escogido otra a mano en un producto existente.
    setC((x) => ({ ...x, tipoId: e.target.value, unidadId: t?.unidadId ? String(t.unidadId) : x.unidadId }))
  }

  const guardar = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!c.nombre.trim()) { setError('Escribe el nombre del producto.'); return }
    if (seVende && !c.precio) { setError('Escribe el precio de venta.'); return }
    if (Number.isNaN(margenEscrito)) { setError('El margen debe ser un número, por ejemplo 45.'); return }
    const datos: DatosProducto = {
      id: producto?.id,
      nombre: c.nombre,
      categoriaId: c.categoriaId ? Number(c.categoriaId) : null,
      codigo: c.codigo,
      codigoBarras: c.codigoBarras,
      precio: leerEntero(c.precio),
      costo,
      existencias: leerEntero(c.existencias),
      stockMinimo: leerEntero(c.stockMinimo),
      lote: c.lote,
      vence: c.vence,
      proveedorId: c.proveedorId ? Number(c.proveedorId) : null,
      tipoId: c.tipoId ? Number(c.tipoId) : null,
      unidadId: c.unidadId ? Number(c.unidadId) : null,
      margen: margenEscrito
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
      onQuitado?.(producto.nombre)
    } catch (err) { setError(mensajeDe(err)) }
  }

  const titulo = producto ? 'Editar producto' : 'Nuevo producto'
  const fila = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10 }
  const abrev = unidad?.abreviatura ?? 'und'

  return (
    <Dialogo abierto={abierto} titulo={titulo} onCerrar={onCerrar} estiloPanel={{ maxWidth: 680 }}>
      <form onSubmit={guardar} style={{ display: 'flex', flexDirection: 'column', gap: 12 }} noValidate>
        <h2 className="grotesca" style={{ margin: 0, fontSize: 24 }}>{titulo}</h2>
        <label className="etiqueta-campo">Nombre
          <input className="campo" value={c.nombre} onChange={poner('nombre')} placeholder="Ej. Crema corporal vainilla 250 ml" autoFocus required aria-invalid={!!error && !c.nombre.trim()} />
        </label>
        <div style={fila}>
          <label className="etiqueta-campo">Tipo
            <Lista className="campo" value={c.tipoId} onChange={cambiarTipo} disabled={enFragancias}>
              {tipos.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
            </Lista>
          </label>
          <label className="etiqueta-campo">Unidad
            <Lista className="campo" value={c.unidadId} onChange={poner('unidadId')} disabled={enFragancias}>
              {unidades.map((u) => <option key={u.id} value={u.id}>{u.nombre} ({u.abreviatura})</option>)}
            </Lista>
          </label>
          <label className="etiqueta-campo">Categoría
            <Lista className="campo" value={c.categoriaId} onChange={poner('categoriaId')}>
              <option value="">Sin categoría</option>
              {categorias.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
            </Lista>
          </label>
        </div>
        {enFragancias && (
          <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>Se usa en Fragancias: el tipo y la unidad no se cambian para que el descuento al vender siga siendo exacto.</p>
        )}

        <div style={fila}>
          <label className="etiqueta-campo">Costo real por {abrev}
            <input className="campo" inputMode="numeric" value={c.costo} onChange={ponerDinero('costo')} placeholder={abrev === 'ml' ? '350' : '104.000'} />
          </label>
          <label className="etiqueta-campo">Margen de ganancia (%)
            <input className="campo" inputMode="decimal" value={c.margen} onChange={poner('margen')} placeholder={`${margenCategoria ?? margenes?.general ?? 50} (${margenCategoria !== null ? 'categoría' : 'general'})`}
              aria-describedby="ayuda-margen" />
          </label>
          <label className="etiqueta-campo">Precio de venta{seVende ? '' : ' (opcional)'}
            <input className="campo" inputMode="numeric" value={c.precio} onChange={ponerDinero('precio')} placeholder={sugerido ? formatoMiles(sugerido) : '189.000'} required={seVende} aria-invalid={!!error && seVende && !c.precio} />
          </label>
        </div>
        <div id="ayuda-margen" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 13, color: 'var(--muted)' }}>
          {costo > 0 && Number.isFinite(margen) ? (
            <>
              <span>Precio sugerido con margen {origenMargen} de {String(margen).replace('.', ',')} %: <strong className="numeros" style={{ color: 'var(--text)' }}>{formatoPesos(sugerido)}</strong></span>
              {leerEntero(c.precio) !== sugerido && (
                <button type="button" className="chip" style={{ ['--chip' as string]: '#2EE6A8' }} onClick={() => setC((x) => ({ ...x, precio: formatoMiles(sugerido) }))}>Usar sugerido</button>
              )}
            </>
          ) : <span>Escribe el costo para ver el precio sugerido.</span>}
        </div>

        <div style={fila}>
          {!producto && (
            <label className="etiqueta-campo">Existencias iniciales ({abrev})
              <input className="campo" type="number" min={0} step={1} value={c.existencias} onChange={poner('existencias')} placeholder="0" />
            </label>
          )}
          <label className="etiqueta-campo">Stock mínimo ({abrev})
            <input className="campo" type="number" min={0} step={1} value={c.stockMinimo} onChange={poner('stockMinimo')} placeholder={abrev === 'ml' ? '200' : '10'} />
          </label>
          <label className="etiqueta-campo">Proveedor
            <Lista className="campo" value={c.proveedorId} onChange={poner('proveedorId')}>
              <option value="">Sin proveedor</option>
              {proveedores.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
            </Lista>
          </label>
        </div>
        <details>
          <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 700, color: 'var(--muted)' }}>Código, lote y vencimiento</summary>
          <div style={{ ...fila, marginTop: 10 }}>
            <label className="etiqueta-campo">Código
              <input className="campo" value={c.codigo} onChange={poner('codigo')} placeholder="PER-0112" />
            </label>
            <label className="etiqueta-campo">Código de barras
              <input className="campo" value={c.codigoBarras} onChange={poner('codigoBarras')} placeholder="Escanéalo aquí" />
            </label>
            <label className="etiqueta-campo">Lote
              <input className="campo" value={c.lote} onChange={poner('lote')} placeholder="A2611" />
            </label>
            <label className="etiqueta-campo">Vence (mes y año)
              <input className="campo" type="month" value={c.vence} onChange={poner('vence')} />
            </label>
          </div>
        </details>
        {producto && (
          <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
            Las existencias se cambian con “Registrar movimiento” o con una compra, para que quede en el kárdex.
          </p>
        )}
        {error && <div role="alert" className="aviso-error">{error}</div>}
        <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
          <button type="button" onClick={onCerrar} style={{ flex: 1, height: 48, borderRadius: 14, border: '1px solid rgba(var(--ov),.2)', background: 'transparent', color: 'var(--text)', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>Cancelar</button>
          <button type="submit" disabled={guardando} style={{ flex: 1, height: 48, borderRadius: 14, border: 0, background: '#2EE6A8', color: '#14112B', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>
            {producto ? 'Guardar cambios' : 'Crear producto'}
          </button>
        </div>
        {producto && onQuitado && !enFragancias && (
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
