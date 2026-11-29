// Productos e inventario: lista con buscador y filtros, panel de detalle, crear y editar.
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Categoria, Movimiento, Producto } from '@compartido/tipos'
import { formatoPesos } from '@compartido/reglas/dinero'
import { COLOR_ESTADO, anchoBarra, estadoStock, filtroDeEstado, type FiltroEstado } from '@compartido/reglas/stock'
import { mensajeDe, pedir, zey } from '@/api'
import { useSesion } from '@/estado/sesion'
import { cascada, formatoVence } from '@/utilidades'
import BarraStock from '@/componentes/comunes/BarraStock'
import { IconoFrasco } from '@/componentes/comunes/Frascos'
import DetalleProducto from './DetalleProducto'
import FormularioProducto from './FormularioProducto'
import estilos from './Productos.module.css'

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
      const [p, c] = await Promise.all([pedir(zey.productos.listar()), pedir(zey.categorias.listar())])
      setProductos(p)
      setCategorias(c)
      setSeleccion((s) => (s && p.some((x) => x.id === s) ? s : p[0]?.id ?? null))
      setError('')
    } catch (e) {
      setError(mensajeDe(e))
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => { cargar() }, [cargar])

  const cargarMovimientos = useCallback(async (id: number) => {
    try { setMovimientos(await pedir(zey.productos.movimientos(id))) } catch { setMovimientos([]) }
  }, [])

  useEffect(() => { if (seleccion) cargarMovimientos(seleccion) }, [seleccion, cargarMovimientos])

  const lista = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return productos.filter((p) => {
      const estado = estadoStock(p.existencias, p.stockMinimo)
      if (filtro !== 'Todos' && filtroDeEstado(estado) !== filtro) return false
      if (categoria !== 'todas' && p.categoriaId !== categoria) return false
      if (!q) return true
      return `${p.nombre} ${p.codigo} ${p.codigoBarras}`.toLowerCase().includes(q)
    })
  }, [productos, busqueda, filtro, categoria])

  const necesitanAtencion = productos.filter((p) => estadoStock(p.existencias, p.stockMinimo) !== 'disponible').length
  const elegido = productos.find((p) => p.id === seleccion) ?? null

  const alGuardar = (p: Producto): void => {
    setFormulario({ abierto: false, producto: null })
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

      <div className={estilos.filtros}>
        <label className={estilos.buscador}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <span className="solo-lector">Buscar productos</span>
          <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Nombre, código o código de barras" />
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
          <select className={estilos.selectCategoria} value={categoria} onChange={(e) => setCategoria(e.target.value === 'todas' ? 'todas' : Number(e.target.value))}>
            <option value="todas">Todas las categorías</option>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </label>
      </div>

      {error && <div role="alert" className="aviso-error">{error}</div>}
      {aviso && <div role="status" style={{ fontSize: 14, fontWeight: 800, color: 'var(--okt)' }}>{aviso}</div>}

      <div className={estilos.cuerpo}>
        <ul aria-label="Lista de productos" className={estilos.lista}>
          {!cargando && lista.length === 0 && (
            <li className={estilos.vacio}>No hay productos con ese filtro.</li>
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
                  <span className="numeros" style={{ fontWeight: 800 }}>{formatoPesos(p.precio)}</span>
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: col.texto }}>
                      {p.existencias === 0 ? 'Agotado' : `${p.existencias} de ${p.stockMinimo}`}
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
