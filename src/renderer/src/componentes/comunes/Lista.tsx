// Lista desplegable propia de Zey: reemplaza al <select> nativo, que en Mac se abre en otro lugar
// cuando la ventana está en un monitor externo. Se usa igual que un <select>:
//   <Lista value={x} onChange={(e) => poner(e.target.value)}><option value="1">Uno</option></Lista>
// Accesible (patrón "combobox" de solo selección): flechas, Inicio/Fin, Enter/Espacio, Escape y búsqueda por letras.
// La lista se muestra en la capa superior (popover), así no la corta un panel con scroll ni un diálogo.
import {
  Children, isValidElement, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState,
  type CSSProperties, type KeyboardEvent, type ReactElement, type ReactNode
} from 'react'
import { createPortal } from 'react-dom'

/** React 18 no tipa el atributo popover, pero lo pasa tal cual al DOM. */
const POPOVER = { popover: 'manual' } as Record<string, string>

interface Opcion { valor: string; etiqueta: string; deshabilitada: boolean }

interface Props {
  value: string | number
  /** Misma forma que el evento de un <select>, para cambiar el tag sin tocar los manejadores. */
  onChange?: (e: { target: { value: string } }) => void
  children: ReactNode
  className?: string
  style?: CSSProperties
  disabled?: boolean
  'aria-label'?: string
  'aria-invalid'?: boolean
  id?: string
}

/** Lee las <option> hijas (también dentro de arreglos y fragmentos). */
function leerOpciones(children: ReactNode): Opcion[] {
  const salida: Opcion[] = []
  const texto = (n: ReactNode): string => Children.toArray(n).map((x) => (typeof x === 'string' || typeof x === 'number' ? String(x) : isValidElement(x) ? texto((x.props as { children?: ReactNode }).children) : '')).join('')
  Children.forEach(children, (hijo) => {
    if (!isValidElement(hijo)) return
    const el = hijo as ReactElement<{ value?: string | number; children?: ReactNode; disabled?: boolean }>
    if (el.type === 'option') {
      const etiqueta = texto(el.props.children)
      salida.push({ valor: el.props.value !== undefined ? String(el.props.value) : etiqueta, etiqueta, deshabilitada: !!el.props.disabled })
    } else if (el.props.children) {
      salida.push(...leerOpciones(el.props.children))
    }
  })
  return salida
}

export default function Lista({ value, onChange, children, className, style, disabled, id, ...aria }: Props): JSX.Element {
  const opciones = useMemo(() => leerOpciones(children), [children])
  const actual = String(value ?? '')
  const indiceActual = opciones.findIndex((o) => o.valor === actual)
  const [abierta, setAbierta] = useState(false)
  const [activa, setActiva] = useState(Math.max(indiceActual, 0))
  const boton = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLUListElement>(null)
  const busqueda = useRef({ texto: '', hasta: 0 })
  // La lista se pinta fuera de la <label> del campo (si no, un clic en una opción vuelve a abrirla y su texto
  // se mezcla con el nombre del campo), pero dentro del diálogo abierto, que es lo único activo mientras está abierto.
  const [contenedor, setContenedor] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => { setContenedor(boton.current?.closest('dialog') ?? document.body) }, [])
  const base = useId()
  const idLista = `${base}-lista`
  const idOpcion = (i: number): string => `${base}-op-${i}`

  const elegir = useCallback((i: number) => {
    const o = opciones[i]
    if (!o || o.deshabilitada) return
    setAbierta(false)
    if (o.valor !== actual) onChange?.({ target: { value: o.valor } })
    boton.current?.focus()
  }, [opciones, actual, onChange])

  const abrir = (i = indiceActual): void => {
    if (disabled || !opciones.length) return
    setActiva(Math.max(i, 0))
    setAbierta(true)
  }

  // Posición bajo el botón (o encima si no cabe abajo), con el mismo ancho.
  const ubicar = useCallback(() => {
    const b = boton.current, p = panel.current
    if (!b || !p) return
    const r = b.getBoundingClientRect()
    const alto = Math.min(p.scrollHeight, 300)
    const abajo = window.innerHeight - r.bottom - 8
    const arriba = abajo < alto && r.top > abajo
    p.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - Math.max(r.width, 180) - 8))}px`
    p.style.minWidth = `${Math.max(r.width, 180)}px`
    p.style.maxHeight = `${Math.max(120, Math.min(300, arriba ? r.top - 16 : abajo))}px`
    p.style.top = arriba ? `${Math.max(8, r.top - Math.min(alto, r.top - 16) - 6)}px` : `${r.bottom + 6}px`
  }, [])

  useLayoutEffect(() => {
    const p = panel.current
    if (!p) return
    if (abierta) {
      try { if (!p.matches(':popover-open')) p.showPopover() } catch { /* sin popover: se ve igual, posicionada fija */ }
      ubicar()
      p.querySelector<HTMLElement>(`#${CSS.escape(idOpcion(activa))}`)?.scrollIntoView({ block: 'nearest' })
    } else {
      try { if (p.matches(':popover-open')) p.hidePopover() } catch { /* nada */ }
    }
  }, [abierta, contenedor]) // eslint-disable-line react-hooks/exhaustive-deps

  // La opción activa siempre visible al moverse con el teclado.
  useEffect(() => {
    if (abierta) panel.current?.querySelector<HTMLElement>(`#${CSS.escape(idOpcion(activa))}`)?.scrollIntoView({ block: 'nearest' })
  }, [activa, abierta]) // eslint-disable-line react-hooks/exhaustive-deps

  // Se cierra al hacer clic fuera, y se reubica si la página se mueve.
  useEffect(() => {
    if (!abierta) return
    const fuera = (e: PointerEvent): void => {
      const t = e.target as Node
      if (!boton.current?.contains(t) && !panel.current?.contains(t)) setAbierta(false)
    }
    const mover = (): void => ubicar()
    document.addEventListener('pointerdown', fuera, true)
    window.addEventListener('resize', mover)
    window.addEventListener('scroll', mover, true)
    return () => {
      document.removeEventListener('pointerdown', fuera, true)
      window.removeEventListener('resize', mover)
      window.removeEventListener('scroll', mover, true)
    }
  }, [abierta, ubicar])

  const siguiente = (desde: number, paso: 1 | -1): number => {
    for (let i = desde + paso; i >= 0 && i < opciones.length; i += paso) if (!opciones[i].deshabilitada) return i
    return desde
  }

  /** Escribir letras salta a la opción que empieza así (como en un <select>). */
  const buscar = (letra: string): void => {
    const ahora = Date.now()
    const b = busqueda.current
    b.texto = ahora > b.hasta ? letra : b.texto + letra
    b.hasta = ahora + 700
    const norm = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    const desde = abierta ? activa : indiceActual
    const orden = [...opciones.keys()].map((k) => (k + desde + (b.texto.length === 1 ? 1 : 0)) % opciones.length)
    const i = orden.find((k) => !opciones[k].deshabilitada && norm(opciones[k].etiqueta).startsWith(norm(b.texto)))
    if (i === undefined) return
    if (abierta) setActiva(i)
    else if (opciones[i].valor !== actual) onChange?.({ target: { value: opciones[i].valor } })
  }

  const teclado = (e: KeyboardEvent<HTMLButtonElement>): void => {
    if (disabled) return
    const k = e.key
    if (!abierta) {
      if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Enter' || k === ' ' || (k === 'ArrowDown' && e.altKey)) { e.preventDefault(); abrir(); return }
      if (k.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); buscar(k) }
      return
    }
    if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); setAbierta(false); return } // no cierra el diálogo de fondo
    if (k === 'Tab') { setAbierta(false); return }
    if (k === 'ArrowDown') { e.preventDefault(); setActiva((i) => siguiente(i, 1)) }
    else if (k === 'ArrowUp') { e.preventDefault(); setActiva((i) => siguiente(i, -1)) }
    else if (k === 'Home') { e.preventDefault(); setActiva(siguiente(-1, 1)) }
    else if (k === 'End') { e.preventDefault(); setActiva(siguiente(opciones.length, -1)) }
    else if (k === 'PageDown') { e.preventDefault(); setActiva((i) => Math.min(opciones.length - 1, i + 8)) }
    else if (k === 'PageUp') { e.preventDefault(); setActiva((i) => Math.max(0, i - 8)) }
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); elegir(activa) }
    else if (k.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); buscar(k) }
  }

  const etiqueta = opciones[indiceActual]?.etiqueta ?? ''

  return (
    <>
      <button
        ref={boton}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={abierta}
        aria-controls={idLista}
        aria-activedescendant={abierta ? idOpcion(activa) : undefined}
        aria-label={aria['aria-label']}
        aria-invalid={aria['aria-invalid']}
        disabled={disabled}
        className={`lista-boton ${className ?? ''}`}
        style={style}
        onClick={() => (abierta ? setAbierta(false) : abrir())}
        onKeyDown={teclado}
      >
        <span className="lista-valor">{etiqueta}</span>
        <svg aria-hidden="true" className="lista-flecha" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"
          style={{ transform: abierta ? 'rotate(180deg)' : 'none' }}>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {contenedor && createPortal(<ul ref={panel} id={idLista} role="listbox" {...POPOVER} aria-label={aria['aria-label']} className="lista-opciones">
        {opciones.map((o, i) => (
          <li key={`${o.valor}-${i}`} id={idOpcion(i)} role="option" aria-selected={o.valor === actual} aria-disabled={o.deshabilitada || undefined}
            className={`lista-opcion${i === activa ? ' lista-opcion-activa' : ''}`}
            onPointerMove={() => { if (!o.deshabilitada && i !== activa) setActiva(i) }}
            onPointerDown={(e) => e.preventDefault() /* el foco se queda en el botón */}
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); elegir(i) }}>
            <span>{o.etiqueta}</span>
            {o.valor === actual && (
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>
            )}
          </li>
        ))}
      </ul>, contenedor)}
    </>
  )
}
