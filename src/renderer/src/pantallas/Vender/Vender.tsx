// Vender: pestañas "Productos", "Preparar fragancia" y "Combos y regalos", más la bandeja de cobro.
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { Categoria, ConfiguracionFragancias, Producto, Promocion, ResultadoCobro, DatosEmpresa } from '@compartido/tipos'
import { formatoPesos } from '@compartido/reglas/dinero'
import { COLOR_ESTADO, anchoBarra, estadoStock } from '@compartido/reglas/stock'
import { mensajeDe, pedir, zey } from '@/api'
import { useBandeja } from '@/estado/bandeja'
import { useSesion } from '@/estado/sesion'
import { cascada } from '@/utilidades'
import BarraStock from '@/componentes/comunes/BarraStock'
import { IconoFrasco } from '@/componentes/comunes/Frascos'
import PrepararFragancia from './PrepararFragancia'
import DialogoCombo from './DialogoCombo'
import { resumenItems } from '@/pantallas/Ajustes/Promociones'
import Bandeja from './Bandeja'
import DialogoVentaLista from './DialogoVentaLista'
import VentasDeHoy from './VentasDeHoy'
import { EVENTO_PRODUCTO_GUARDADO } from '@/estado/productoRapido'
import estilos from './Vender.module.css'

const COLOR_PROMO: Record<Promocion['tipo'], string> = { 'Combo': '#F15BB5', 'Promoción': '#FFB627', 'Regalo': '#2EE6A8' }

export default function Vender(): JSX.Element {
  const bandeja = useBandeja()
  const { puede, sesion } = useSesion()
  // "Preparar fragancia" solo aparece si el módulo está encendido en la empresa y el rol lo permite.
  const conFragancias = !!sesion?.modulos.fragancias
  const puedePreparar = conFragancias && puede('preparar_fragancias')
  const [productos, setProductos] = useState<Producto[]>([])
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [fragancias, setFragancias] = useState<ConfiguracionFragancias | null>(null)
  const [error, setError] = useState('')
  const [pestana, setPestana] = useState<0 | 1 | 2>(0)
  const [promos, setPromos] = useState<Promocion[]>([])
  const [combo, setCombo] = useState<Promocion | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [categoria, setCategoria] = useState<number | 'todo'>('todo')
  const [aviso, setAviso] = useState('')
  const [venta, setVenta] = useState<ResultadoCobro | null>(null)
  const [verVentas, setVerVentas] = useState(false)
  // Datos de la empresa para el recibo (logo, NIT, mensaje, impresora)
  const [empresa, setEmpresa] = useState<DatosEmpresa | null>(null)
  const buscador = useRef<HTMLInputElement>(null)

  const cargar = useCallback(async () => {
    try {
      const [p, c, f, pr] = await Promise.all([pedir(zey.productos.listar()), pedir(zey.categorias.listar()),
        conFragancias ? pedir(zey.fragancias.obtener()) : Promise.resolve(null), pedir(zey.promociones.listar())])
      setProductos(p)
      setCategorias(c)
      setFragancias(f)
      // Solo las que ya tienen sus productos; las que preparan fragancias, si el módulo está encendido y el rol puede preparar.
      setPromos(pr.filter((x) => !x.porRearmar && (!x.items.some((i) => i.tipo === 'fragancia') || puedePreparar)))
      setError('')
    } catch (e) {
      setError(mensajeDe(e))
    }
  }, [conFragancias, puedePreparar])

  useEffect(() => { cargar() }, [cargar])
  useEffect(() => {
    const recargar = (): void => { cargar() }
    window.addEventListener(EVENTO_PRODUCTO_GUARDADO, recargar)
    return () => window.removeEventListener(EVENTO_PRODUCTO_GUARDADO, recargar)
  }, [cargar])
  useEffect(() => { if (!puedePreparar) setPestana(0) }, [puedePreparar])
  useEffect(() => { pedir(zey.empresa.datos()).then(setEmpresa).catch(() => setEmpresa(null)) }, [])
  useEffect(() => { if (pestana === 0) buscador.current?.focus() }, [pestana])

  // Las categorías salen solas del catálogo: solo las que tienen productos.
  const chips = useMemo(() => categorias.filter((c) => productos.some((p) => p.categoriaId === c.id)), [categorias, productos])

  const fichas = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return productos.filter((p) => (categoria === 'todo' || p.categoriaId === categoria) &&
      (!q || `${p.nombre} ${p.codigo} ${p.codigoBarras}`.toLowerCase().includes(q)))
  }, [productos, busqueda, categoria])

  const agregar = (p: Producto): boolean => {
    const enBandeja = bandeja.productos[p.id] ?? 0
    if (p.existencias - enBandeja <= 0) return false
    bandeja.sumarProducto(p.id, p.existencias)
    return true
  }

  // Lector de código de barras: escribe el código y envía Enter.
  const alTeclear = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key !== 'Enter') return
    const q = busqueda.trim().toLowerCase()
    if (!q) return
    const exacto = productos.find((p) => p.codigoBarras.toLowerCase() === q || p.codigo.toLowerCase() === q)
    const unico = fichas.length === 1 ? fichas[0] : undefined
    const p = exacto ?? unico
    if (!p) { setAviso('No encontré un producto con ese código.'); return }
    setAviso(agregar(p) ? `Agregado: ${p.nombre}` : `${p.nombre} está agotado.`)
    setBusqueda('')
  }

  const alCobrar = (r: ResultadoCobro): void => {
    setVenta(r)
    bandeja.vaciar()
    cargar()
  }

  return (
    <main className={estilos.pagina}>
      <section aria-label="Productos para vender" className={estilos.izquierda}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div role="tablist" aria-label="Modo de venta" className={`${estilos.pestanas} entra`} style={{ animationDuration: '.5s' }}>
            {([[0, 'Productos', true], [1, 'Preparar fragancia', puedePreparar], [2, 'Combos y regalos', promos.length > 0]] as const)
              .filter(([, , ver]) => ver).map(([i, t]) => (
                <button key={t} type="button" role="tab" id={`pestana-${i}`} aria-controls={`panel-${i}`} aria-selected={pestana === i}
                  onClick={() => setPestana(i)} className={estilos.pestana}>
                  {t}
                </button>
              ))}
          </div>
          <button type="button" onClick={() => setVerVentas(true)} className="boton boton-borde">Ventas de hoy</button>
        </div>

        {error && <div role="alert" className="aviso-error">{error}</div>}

        {pestana === 0 && (
          <div id="panel-0" role="tabpanel" aria-labelledby="pestana-0" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className={`${estilos.filtros} entra`}>
              <label className={estilos.buscador}>
                <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFB627" strokeWidth="2" strokeLinecap="round"><path d="M3 5v14M7 5v14M11 5v14M14 5v14M18 5v14M21 5v14" /></svg>
                <span className="solo-lector">Escanear o buscar producto</span>
                <input ref={buscador} type="search" value={busqueda} onChange={(e) => { setBusqueda(e.target.value); setAviso('') }} onKeyDown={alTeclear}
                  placeholder="Escanea el código o escribe el nombre" />
              </label>
              <div role="group" aria-label="Categorías" className={estilos.chips}>
                <button type="button" className="chip" aria-pressed={categoria === 'todo'} onClick={() => setCategoria('todo')}
                  style={{ ['--chip' as string]: 'var(--text)', ...(categoria === 'todo' ? { color: 'var(--bg)' } : {}) }}>Todo</button>
                {chips.map((c) => (
                  <button key={c.id} type="button" className="chip" aria-pressed={categoria === c.id} onClick={() => setCategoria(c.id)}
                    style={{ ['--chip' as string]: c.color }}>{c.nombre}</button>
                ))}
              </div>
            </div>
            <div role="status" className="solo-lector">{aviso}</div>
            {aviso && <div aria-hidden="true" style={{ fontSize: 13, fontWeight: 700, color: 'var(--muted)', marginTop: -6 }}>{aviso}</div>}

            <div className={estilos.rejilla}>
              {fichas.length === 0 && productos.length > 0 && (
                <div className={estilos.vacio}>No hay productos con esa búsqueda.</div>
              )}
              {fichas.map((p, k) => {
                const enBandeja = bandeja.productos[p.id] ?? 0
                const quedan = p.existencias - enBandeja
                const col = COLOR_ESTADO[estadoStock(quedan, p.stockMinimo)]
                const agotado = quedan <= 0
                return (
                  <button key={p.id} type="button" className={`tile ${estilos.ficha}`} onClick={() => agregar(p)} disabled={agotado}
                    aria-label={`Agregar ${p.nombre}, ${formatoPesos(p.precio)}, ${agotado ? 'agotado' : `${quedan} disponibles`}${enBandeja ? `, ${enBandeja} en la bandeja` : ''}`}
                    style={{ opacity: agotado ? 0.5 : 1, animationDelay: cascada(k, 60) }}>
                    <div className={estilos.fotoFicha} style={{ background: p.color }}>
                      <span style={{ display: 'flex', animation: 'drift 7s ease-in-out infinite', animationDelay: cascada(k, 60) }}>
                        <IconoFrasco ancho={46} alto={62} grosor={3} linea />
                      </span>
                    </div>
                    <div className={estilos.nombreFicha}>{p.nombre}</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 }}>
                      <span className="numeros" style={{ fontWeight: 800, fontSize: 16 }}>{formatoPesos(p.precio)}</span>
                      <span style={{ fontSize: 12, fontWeight: 700, color: col.texto }}>{agotado ? 'Agotado' : `${quedan} disp.`}</span>
                    </div>
                    <BarraStock ancho={anchoBarra(quedan, p.stockMinimo, 0)} color={col.barra} alto={7} />
                    {enBandeja > 0 && <span key={enBandeja} aria-hidden="true" className={estilos.contador}>{enBandeja}</span>}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {pestana === 1 && puedePreparar && fragancias && (
          <div id="panel-1" role="tabpanel" aria-labelledby="pestana-1">
            <PrepararFragancia config={fragancias} />
          </div>
        )}

        {pestana === 2 && (
          <div id="panel-2" role="tabpanel" aria-labelledby="pestana-2" className={estilos.rejilla}>
            {promos.map((p, k) => {
              const color = COLOR_PROMO[p.tipo]
              return (
                <button key={p.id} type="button" className={`tile ${estilos.ficha}`} onClick={() => setCombo(p)} style={{ animationDelay: cascada(k, 60) }}
                  aria-label={`${p.tipo} ${p.nombre}: ${resumenItems(p.items)}, ${p.precio ? formatoPesos(p.precio) : 'gratis'}`}>
                  <div className={estilos.fotoFicha} style={{ background: color, position: 'relative', color: '#14112B' }}>
                    {/* La etiqueta va en la esquina: el frasco flota y antes se montaba sobre ella. */}
                    <span style={{ position: 'absolute', top: 8, left: 10, fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.06em' }}>{p.tipo}</span>
                    <span style={{ display: 'flex', animation: 'drift 7s ease-in-out infinite', animationDelay: cascada(k, 60) }}>
                      <IconoFrasco ancho={40} alto={54} grosor={3} linea />
                    </span>
                  </div>
                  <div className={estilos.nombreFicha}>{p.nombre}</div>
                  <div style={{ fontSize: 12, color: 'var(--muted)', textAlign: 'left' }}>{resumenItems(p.items)}</div>
                  <span className="numeros" style={{ fontWeight: 800, fontSize: 16, textAlign: 'left' }}>{p.precio ? formatoPesos(p.precio) : 'Gratis'}</span>
                </button>
              )
            })}
          </div>
        )}
      </section>

      <Bandeja productos={productos} fragancias={fragancias} onCobrado={alCobrar} />
      <DialogoCombo promo={combo} fragancias={fragancias} color={combo ? COLOR_PROMO[combo.tipo] : '#F15BB5'}
        onCerrar={() => setCombo(null)} onAgregado={(n) => { setCombo(null); setAviso(`Agregado: ${n}`) }} />

      <DialogoVentaLista venta={venta} empresa={empresa} onCerrar={() => { setVenta(null); setPestana(0); buscador.current?.focus() }} />
      <VentasDeHoy abierto={verVentas} empresa={empresa} onCerrar={() => setVerVentas(false)} onAnulada={cargar} />
    </main>
  )
}
