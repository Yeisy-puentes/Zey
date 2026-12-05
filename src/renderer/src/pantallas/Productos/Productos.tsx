// Productos: catálogo único con pestañas por tipo (terminados, esencias, envases, insumos…), buscador, filtros,
// panel de detalle con kárdex, crear y editar.
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Categoria, Movimiento, Producto, TipoProducto } from '@compartido/tipos'
import { formatoPesos } from '@compartido/reglas/dinero'
import { COLOR_ESTADO, anchoBarra, estadoStock, filtroDeEstado, type FiltroEstado } from '@compartido/reglas/stock'
import { mensajeDe, pedir, zey } from '@/api'
import { useSesion } from '@/estado/sesion'
import { cascada, formatoVence } from '@/utilidades'
import { EVENTO_PRODUCTO_GUARDADO } from '@/estado/productoRapido'
import BarraStock from '@/componentes/comunes/BarraStock'
import { IconoFrasco } from '@/componentes/comunes/Frascos'
import DetalleProducto from './DetalleProducto'
import FormularioProducto from './FormularioProducto'
import estilos from './Productos.module.css'
import Lista from '@/componentes/comunes/Lista'

const FILTROS: [FiltroEstado, string][] = [
  ['Todos', '#9B5DE5'],
  ['Disponibles', '#2EE6A8'],
  ['Stock bajo', '#FFB627'],
  ['Agotados', '#FF6B6B']
]

export default function Productos(): JSX.Element {
  // Sin permiso de editar, la pantalla es solo de consulta.
  const puedeEditar = useSesion().puede('editar_productos')
  const [productos, setProductos] = useState<Producto[]>([])
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [tipos, setTipos] = useState<TipoProducto[]>([])
  const [tipo, setTipo] = useState<number | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [filtro, setFiltro] = useState<FiltroEstado>('Todos')
  const [categoria, setCategoria] = useState<number | 'todas'>('todas')
  const [seleccion, setSeleccion] = useState<number | null>(null)
  const [movimientos, setMovimientos] = useState<Movimiento[]>([])
  const [formulario, setFormulario] = useState<{ abierto: boolean; producto: Producto | null }>({ abierto: false, producto: null })

  const cargar = useCallback(async () => {
    try {
      const [p, c, t] = await Promise.all([pedir(zey.productos.listar('todos')), pedir(zey.categorias.listar()), pedir(zey.tipos.listar())])
      const visibles = t.filter((x) => x.activo)
      setProductos(p)
      setCategorias(c)
      setTipos(visibles)
      setTipo((actual) => (actual && visibles.some((x) => x.id === actual) ? actual : visibles[0]?.id ?? null))
      setError('')
    } catch (e) {
      setError(mensajeDe(e))
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => { cargar() }, [cargar])
  // Un producto creado desde el botón rápido del encabezado aparece aquí sin recargar a mano.
  useEffect(() => {
    const alGuardarFuera = (): void => { cargar() }
    window.addEventListener(EVENTO_PRODUCTO_GUARDADO, alGuardarFuera)
    return () => window.removeEventListener(EVENTO_PRODUCTO_GUARDADO, alGuardarFuera)
  }, [cargar])

  const cargarMovimientos = useCallback(async (id: number) => {
    try { setMovimientos(await pedir(zey.productos.movimientos(id))) } catch { setMovimientos([]) }
  }, [])

  useEffect(() => { if (seleccion) cargarMovimientos(seleccion) }, [seleccion, cargarMovimientos])

  // Coinciden con búsqueda, estado y categoría (de todos los tipos): así cada pestaña muestra cuántos hay.
  const coinciden = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return productos.filter((p) => {
      const estado = estadoStock(p.existencias, p.stockMinimo)
      if (filtro !== 'Todos' && filtroDeEstado(estado) !== filtro) return false
      if (categoria !== 'todas' && p.categoriaId !== categoria) return false
      if (!q) return true
      return `${p.nombre} ${p.codigo} ${p.codigoBarras} ${p.categoria}`.toLowerCase().includes(q)
    })
  }, [productos, busqueda, filtro, categoria])
  // Dentro de cada categoría, por nombre en orden alfabético español (Ámbar va con la A).
  const lista = useMemo(() => coinciden.filter((p) => p.tipoId === tipo)
    .sort((a, b) => (a.categoriaId ?? 0) - (b.categoriaId ?? 0) || a.nombre.localeCompare(b.nombre, 'es')), [coinciden, tipo])

  // Al cambiar de pestaña o de filtro, el detalle muestra el primero de la lista.
  useEffect(() => {
    setSeleccion((s) => (s && lista.some((x) => x.id === s) ? s : lista[0]?.id ?? null))
  }, [lista])

  const necesitanAtencion = productos.filter((p) => estadoStock(p.existencias, p.stockMinimo) !== 'disponible').length
  const elegido = productos.find((p) => p.id === seleccion) ?? null
  const tipoActual = tipos.find((t) => t.id === tipo)

  const alGuardar = (p: Producto): void => {
    setFormulario({ abierto: false, producto: null })
    if (p.tipoId) setTipo(p.tipoId)
    setSeleccion(p.id)
    cargar()
    cargarMovimientos(p.id)
  }

  const alMover = (p: Producto): void => {
    setProductos((lista) => lista.map((x) => (x.id === p.id ? p : x)))
    cargarMovimientos(p.id)
  }

  return (
    <main className={estilos.pagina}>
      <div className={`${estilos.cabecera} entra`}>
        <div>
          <h1 className="titulo-pagina">Productos</h1>
          <p className="subtitulo-pagina">
            {cargando ? 'Cargando…' : `${productos.length} referencias · ${necesitanAtencion} necesitan atención`}
          </p>
        </div>
        {puedeEditar && (
          <div className={estilos.acciones}>
            <button type="button" className="boton boton-borde" disabled title="Disponible en una próxima etapa">
              Importar desde Excel
            </button>
            <button type="button" className="boton boton-menta" onClick={() => setFormulario({ abierto: true, producto: null })}>
              + Nuevo producto
            </button>
          </div>
        )}
      </div>

      <div role="tablist" aria-label="Tipos de producto" className={estilos.pestanas}>
        {tipos.map((t) => {
          const n = coinciden.filter((p) => p.tipoId === t.id).length
          const on = t.id === tipo
          return (
            <button key={t.id} type="button" role="tab" aria-selected={on} className={on ? estilos.pestanaActiva : `pill ${estilos.pestana}`} onClick={() => setTipo(t.id)}>
              {t.nombre}
              <span className={estilos.cuenta}>{n}</span>
            </button>
          )
        })}
      </div>

      <div className={estilos.filtros}>
        <label className={estilos.buscador}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <span className="solo-lector">Buscar productos</span>
          <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Busca en todo el catálogo: nombre, código o categoría" />
        </label>
        <div role="group" aria-label="Filtrar por estado" className={estilos.chips}>
          {FILTROS.map(([f, color]) => (
            <button key={f} type="button" className="chip" aria-pressed={filtro === f} style={{ ['--chip' as string]: color }} onClick={() => setFiltro(f)}>
              {f}
            </button>
          ))}
        </div>
        <label>
          <span className="solo-lector">Filtrar por categoría</span>
          <Lista className={estilos.selectCategoria} value={categoria} onChange={(e) => setCategoria(e.target.value === 'todas' ? 'todas' : Number(e.target.value))}>
            <option value="todas">Todas las categorías</option>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </Lista>
        </label>
      </div>

      {error && <div role="alert" className="aviso-error">{error}</div>}
      {aviso && <div role="status" style={{ fontSize: 14, fontWeight: 800, color: 'var(--okt)' }}>{aviso}</div>}

      <div className={estilos.cuerpo}>
        <ul aria-label="Lista de productos" className={estilos.lista}>
          {!cargando && lista.length === 0 && (
            <li className={estilos.vacio}>
              {productos.some((p) => p.tipoId === tipo) ? 'No hay productos con ese filtro en esta pestaña.' : `Todavía no hay ${tipoActual?.nombre.toLowerCase() ?? 'productos'}.`}
            </li>
          )}
          {lista.map((p, i) => {
            const estado = estadoStock(p.existencias, p.stockMinimo)
            const col = COLOR_ESTADO[estado]
            const activo = p.id === seleccion
            return (
              <li key={p.id} style={{ animation: 'rise .5s cubic-bezier(.2,.8,.2,1) both', animationDelay: cascada(i, 50) }}>
                <button type="button" className={`lift ${estilos.fila}`} aria-pressed={activo} onClick={() => setSeleccion(p.id)}
                  style={{ borderColor: activo ? p.color : 'transparent' }}>
                  <span aria-hidden="true" className={estilos.icono} style={{ background: p.color }}><IconoFrasco /></span>
                  <span style={{ minWidth: 0 }}>
                    <span className={estilos.nombre}>{p.nombre}</span>
                    <span className={estilos.codigo}>{p.codigo || 'Sin código'} · {p.categoria}</span>
                  </span>
                  {p.seVende ? (
                    <span className="numeros" style={{ fontWeight: 800 }}>{formatoPesos(p.precio)}</span>
                  ) : (
                    <span className="numeros" style={{ fontWeight: 800 }}>{formatoPesos(p.costo)}<span style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}> /{p.unidad}</span></span>
                  )}
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: col.texto }}>
                      {p.existencias === 0 ? 'Agotado' : `${p.existencias} ${p.unidad} · mín. ${p.stockMinimo}`}
                    </span>
                    <BarraStock ancho={anchoBarra(p.existencias, p.stockMinimo)} color={col.barra} />
                  </span>
                  <span className={estilos.vence}>Vence<br />{formatoVence(p.vence)}</span>
                </button>
              </li>
            )
          })}
        </ul>

        {elegido && (
          <DetalleProducto
            key={elegido.id}
            producto={elegido}
            movimientos={movimientos}
            puedeEditar={puedeEditar}
            onEditar={() => setFormulario({ abierto: true, producto: elegido })}
            onMovimiento={alMover}
          />
        )}
      </div>

      <FormularioProducto
        abierto={formulario.abierto}
        producto={formulario.producto}
        categorias={categorias}
        tipoInicial={tipo}
        onCerrar={() => setFormulario({ abierto: false, producto: null })}
        onGuardado={alGuardar}
        onQuitado={(nombre) => {
          setFormulario({ abierto: false, producto: null })
          setSeleccion(null)
          setError('')
          setAviso(`${nombre} salió del catálogo.`)
          cargar()
        }}
      />
    </main>
  )
}
