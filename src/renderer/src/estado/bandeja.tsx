// Bandeja de venta: vive a nivel de la app para no perderse al cambiar de sección.
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import type { MedioPago } from '@compartido/tipos'

export interface LineaFragancia {
  clave: string
  esenciaId: number
  porcentajeId: number
  tamanoId: number
  frascoId: number
  /** ml de esencia por unidad (para reservar). */
  mlPorUnidad: number
  nombre: string
  detalle: string
  color: string
  precio: number
  cantidad: number
}

interface ContextoBandeja {
  /** productoId → cantidad */
  productos: Record<number, number>
  fragancias: LineaFragancia[]
  medioPago: MedioPago
  ponerProducto: (id: number, cantidad: number) => void
  /** Suma una unidad sin pasar del máximo (cuenta clics seguidos correctamente). */
  sumarProducto: (id: number, maximo: number) => void
  agregarFragancia: (l: Omit<LineaFragancia, 'clave' | 'cantidad'>) => void
  ponerFragancia: (clave: string, cantidad: number) => void
  setMedioPago: (m: MedioPago) => void
  vaciar: () => void
  /** ml reservados por esencia y frascos reservados por tipo. */
  reservas: { ml: Record<number, number>; frascos: Record<number, number> }
}

const Contexto = createContext<ContextoBandeja | null>(null)

export function ProveedorBandeja({ children }: { children: ReactNode }): JSX.Element {
  const [productos, setProductos] = useState<Record<number, number>>({})
  const [fragancias, setFragancias] = useState<LineaFragancia[]>([])
  const [medioPago, setMedioPago] = useState<MedioPago>('Efectivo')

  const valor = useMemo<ContextoBandeja>(() => {
    const ml: Record<number, number> = {}
    const frascos: Record<number, number> = {}
    for (const f of fragancias) {
      ml[f.esenciaId] = (ml[f.esenciaId] ?? 0) + f.mlPorUnidad * f.cantidad
      frascos[f.frascoId] = (frascos[f.frascoId] ?? 0) + f.cantidad
    }
    return {
      productos,
      fragancias,
      medioPago,
      reservas: { ml, frascos },
      setMedioPago,
      ponerProducto: (id, cantidad) =>
        setProductos((prev) => {
          const sig = { ...prev }
          if (cantidad <= 0) delete sig[id]
          else sig[id] = cantidad
          return sig
        }),
      sumarProducto: (id, maximo) =>
        setProductos((prev) => ((prev[id] ?? 0) >= maximo ? prev : { ...prev, [id]: (prev[id] ?? 0) + 1 })),
      agregarFragancia: (l) => {
        const clave = `${l.esenciaId}-${l.porcentajeId}-${l.tamanoId}-${l.frascoId}`
        setFragancias((prev) => {
          const existe = prev.find((x) => x.clave === clave)
          if (existe) return prev.map((x) => (x.clave === clave ? { ...x, cantidad: x.cantidad + 1 } : x))
          return [...prev, { ...l, clave, cantidad: 1 }]
        })
      },
      ponerFragancia: (clave, cantidad) =>
        setFragancias((prev) =>
          cantidad <= 0 ? prev.filter((x) => x.clave !== clave) : prev.map((x) => (x.clave === clave ? { ...x, cantidad } : x))
        ),
      vaciar: () => {
        setProductos({})
        setFragancias([])
      }
    }
  }, [productos, fragancias, medioPago])

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useBandeja(): ContextoBandeja {
  const c = useContext(Contexto)
  if (!c) throw new Error('useBandeja fuera de ProveedorBandeja')
  return c
}
