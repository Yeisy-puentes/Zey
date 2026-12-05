// Bandeja de venta: vive a nivel de la app para no perderse al cambiar de sección.
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import type { EleccionFragancia, LineaCobro, MedioPago } from '@compartido/tipos'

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

/** Un combo, promoción o regalo ya armado (con sus fragancias elegidas). */
export interface LineaCombo {
  clave: string
  promocionId: number
  nombre: string
  detalle: string
  color: string
  precio: number
  /** Costo por combo (cotizado al agregarlo), para mostrar la utilidad. */
  costo: number
  cantidad: number
  fragancias: EleccionFragancia[]
}

interface ContextoBandeja {
  /** productoId → cantidad */
  productos: Record<number, number>
  fragancias: LineaFragancia[]
  combos: LineaCombo[]
  medioPago: MedioPago
  /** Todo lo de la bandeja como líneas de cobro (para cobrar o para cotizar un combo junto con lo demás). */
  lineasCobro: LineaCobro[]
  ponerProducto: (id: number, cantidad: number) => void
  /** Suma una unidad sin pasar del máximo (cuenta clics seguidos correctamente). */
  sumarProducto: (id: number, maximo: number) => void
  agregarFragancia: (l: Omit<LineaFragancia, 'clave' | 'cantidad'>) => void
  ponerFragancia: (clave: string, cantidad: number) => void
  agregarCombo: (l: Omit<LineaCombo, 'clave' | 'cantidad'>) => void
  ponerCombo: (clave: string, cantidad: number) => void
  setMedioPago: (m: MedioPago) => void
  vaciar: () => void
  /** ml reservados por esencia y frascos reservados por tipo. */
  reservas: { ml: Record<number, number>; frascos: Record<number, number> }
}

const Contexto = createContext<ContextoBandeja | null>(null)

export function ProveedorBandeja({ children }: { children: ReactNode }): JSX.Element {
  const [productos, setProductos] = useState<Record<number, number>>({})
  const [fragancias, setFragancias] = useState<LineaFragancia[]>([])
  const [combos, setCombos] = useState<LineaCombo[]>([])
  const [medioPago, setMedioPago] = useState<MedioPago>('Efectivo')

  const valor = useMemo<ContextoBandeja>(() => {
    const ml: Record<number, number> = {}
    const frascos: Record<number, number> = {}
    for (const f of fragancias) {
      ml[f.esenciaId] = (ml[f.esenciaId] ?? 0) + f.mlPorUnidad * f.cantidad
      frascos[f.frascoId] = (frascos[f.frascoId] ?? 0) + f.cantidad
    }
    const lineasCobro: LineaCobro[] = [
      ...Object.entries(productos).map(([id, cantidad]): LineaCobro => ({ tipo: 'producto', productoId: Number(id), cantidad })),
      ...fragancias.map((f): LineaCobro => ({ tipo: 'fragancia', esenciaId: f.esenciaId, porcentajeId: f.porcentajeId, tamanoId: f.tamanoId, frascoId: f.frascoId, cantidad: f.cantidad })),
      ...combos.map((c): LineaCobro => ({ tipo: 'combo', promocionId: c.promocionId, cantidad: c.cantidad, fragancias: c.fragancias }))
    ]
    return {
      productos,
      fragancias,
      combos,
      lineasCobro,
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
      agregarCombo: (l) => {
        // El mismo combo con las mismas elecciones se acumula en una línea.
        const clave = `${l.promocionId}:${JSON.stringify(l.fragancias)}`
        setCombos((prev) => {
          const existe = prev.find((x) => x.clave === clave)
          if (existe) return prev.map((x) => (x.clave === clave ? { ...x, cantidad: x.cantidad + 1 } : x))
          return [...prev, { ...l, clave, cantidad: 1 }]
        })
      },
      ponerCombo: (clave, cantidad) =>
        setCombos((prev) => (cantidad <= 0 ? prev.filter((x) => x.clave !== clave) : prev.map((x) => (x.clave === clave ? { ...x, cantidad } : x)))),
      vaciar: () => {
        setProductos({})
        setFragancias([])
        setCombos([])
      }
    }
  }, [productos, fragancias, combos, medioPago])

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useBandeja(): ContextoBandeja {
  const c = useContext(Contexto)
  if (!c) throw new Error('useBandeja fuera de ProveedorBandeja')
  return c
}
