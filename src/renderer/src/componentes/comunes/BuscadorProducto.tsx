// Buscador de productos con sugerencias: escribe parte del nombre o el código y elige.
// Si no existe, la última opción crea el producto ahí mismo (por ejemplo, una fragancia nueva al registrar una factura).
// Mismo patrón accesible que Lista: combobox con lista en la capa superior, flechas, Enter y Escape.
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import type { Producto } from '@compartido/tipos'
import { formatoPesos } from '@compartido/reglas/dinero'

const POPOVER = { popover: 'manual' } as Record<string, string>
const normalizar = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

interface Props {
  productos: Producto[]
  /** Producto elegido (se muestra su nombre). */
  valor: Producto | null
  onElegir: (p: Producto) => void
  /** Ofrece "Crear «texto»" al final de la lista. */
  onCrear?: (nombre: string) => void
  etiqueta: string
  invalido?: boolean
}

export default function BuscadorProducto({ productos, valor, onElegir, onCrear, etiqueta, invalido }: Props): JSX.Element {
  const [texto, setTexto] = useState(valor?.nombre ?? '')
  const [abierta, setAbierta] = useState(false)
  const [activa, setActiva] = useState(0)
  const campo = useRef<HTMLInputElement>(null)
  const panel = useRef<HTMLUListElement>(null)
  const [contenedor, setContenedor] = useState<HTMLElement | null>(null)
  const base = useId()

  useEffect(() => { setTexto(valor?.nombre ?? '') }, [valor?.id, valor?.nombre])
  useLayoutEffect(() => { setContenedor(campo.current?.closest('dialog') ?? document.body) }, [])

  const resultados = useMemo(() => {
    const q = normalizar(texto.trim())
    const lista = q && q !== normalizar(valor?.nombre ?? '')
      ? productos.filter((p) => normalizar(`${p.nombre} ${p.codigo} ${p.codigoBarras}`).includes(q))
      : productos
    return lista.slice(0, 8)
  }, [productos, texto, valor?.nombre])
  const ofrecerCrear = !!onCrear && texto.trim().length > 1 && !productos.some((p) => normalizar(p.nombre) === normalizar(texto.trim()))
  const total = resultados.length + (ofrecerCrear ? 1 : 0)

  const ubicar = (): void => {
    const c = campo.current, p = panel.current
    if (!c || !p) return
    const r = c.getBoundingClientRect()
    const abajo = window.innerHeight - r.bottom - 8
    const arriba = abajo < 220 && r.top > abajo
    p.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - Math.max(r.width, 300) - 8))}px`
    p.style.minWidth = `${Math.max(r.width, 300)}px`
    p.style.maxHeight = `${Math.max(140, Math.min(340, arriba ? r.top - 16 : abajo))}px`
    p.style.top = arriba ? 'auto' : `${r.bottom + 6}px`
    p.style.bottom = arriba ? `${window.innerHeight - r.top + 6}px` : 'auto'
  }

  useLayoutEffect(() => {
    const p = panel.current
    if (!p) return
    const mostrar = abierta && total > 0
    try {
      if (mostrar && !p.matches(':popover-open')) p.showPopover()
      if (!mostrar && p.matches(':popover-open')) p.hidePopover()
    } catch { /* nada */ }
    if (mostrar) ubicar()
  })

  useEffect(() => {
    if (!abierta) return
    const fuera = (e: PointerEvent): void => {
      const t = e.target as Node
      if (!campo.current?.contains(t) && !panel.current?.contains(t)) { setAbierta(false); setTexto(valor?.nombre ?? '') }
    }
    const mover = (): void => ubicar()
    document.addEventListener('pointerdown', fuera, true)
    window.addEventListener('scroll', mover, true)
    window.addEventListener('resize', mover)
    return () => {
      document.removeEventListener('pointerdown', fuera, true)
      window.removeEventListener('scroll', mover, true)
      window.removeEventListener('resize', mover)
    }
  }, [abierta, valor?.nombre])

  const elegir = (i: number): void => {
    if (i < resultados.length) {
      onElegir(resultados[i])
      setTexto(resultados[i].nombre)
    } else if (ofrecerCrear) {
      onCrear!(texto.trim())
    }
    setAbierta(false)
  }

  const teclado = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (!abierta) setAbierta(true); setActiva((i) => Math.min(total - 1, abierta ? i + 1 : 0)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActiva((i) => Math.max(0, i - 1)) }
    else if (e.key === 'Enter' && abierta && total > 0) { e.preventDefault(); elegir(activa) }
    else if (e.key === 'Escape' && abierta) { e.preventDefault(); e.stopPropagation(); setAbierta(false); setTexto(valor?.nombre ?? '') }
  }

  const idOpcion = (i: number): string => `${base}-op-${i}`

  return (
    <>
      <input
        ref={campo}
        className="campo"
        role="combobox"
        aria-label={etiqueta}
        aria-autocomplete="list"
        aria-expanded={abierta && total > 0}
        aria-controls={`${base}-lista`}
        aria-activedescendant={abierta && total > 0 ? idOpcion(activa) : undefined}
        aria-invalid={invalido}
        value={texto}
        placeholder="Busca o crea un producto"
        onChange={(e) => { setTexto(e.target.value); setActiva(0); setAbierta(true) }}
        onFocus={(e) => { e.target.select(); setAbierta(true) }}
        onKeyDown={teclado}
        style={{ height: 42, fontSize: 14 }}
      />
      {contenedor && createPortal(
        <ul ref={panel} id={`${base}-lista`} role="listbox" aria-label={etiqueta} {...POPOVER} className="lista-opciones">
          {resultados.map((p, i) => (
            <li key={p.id} id={idOpcion(i)} role="option" aria-selected={p.id === valor?.id}
              className={`lista-opcion${i === activa ? ' lista-opcion-activa' : ''}`}
              onPointerMove={() => setActiva(i)} onPointerDown={(e) => e.preventDefault()} onClick={() => elegir(i)}>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block' }}>{p.nombre}</span>
                <span style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--muted)' }}>{p.tipo} · {p.existencias} {p.unidad} · costo {formatoPesos(p.costo)}/{p.unidad}</span>
              </span>
            </li>
          ))}
          {ofrecerCrear && (
            <li id={idOpcion(resultados.length)} role="option" aria-selected={false}
              className={`lista-opcion${activa === resultados.length ? ' lista-opcion-activa' : ''}`}
              style={{ color: 'var(--okt)', fontWeight: 800 }}
              onPointerMove={() => setActiva(resultados.length)} onPointerDown={(e) => e.preventDefault()} onClick={() => elegir(resultados.length)}>
              + Crear «{texto.trim()}»
            </li>
          )}
        </ul>, contenedor)}
    </>
  )
}
