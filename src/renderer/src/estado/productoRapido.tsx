// "Nuevo producto" desde cualquier pantalla: un solo diálogo para toda la app.
// Al guardar se avisa con un evento para que las pantallas abiertas (Productos, Vender, Compras) recarguen.
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import type { Producto } from '@compartido/tipos'
import FormularioProducto from '@/pantallas/Productos/FormularioProducto'

export const EVENTO_PRODUCTO_GUARDADO = 'zey:producto-guardado'

interface Opciones {
  nombre?: string
  tipoId?: number | null
  /** Recibe el producto recién creado (por ejemplo, para ponerlo en una línea de compra). */
  alCrear?: (p: Producto) => void
}

const Contexto = createContext<((o?: Opciones) => void) | null>(null)

export function ProveedorProductoRapido({ children }: { children: ReactNode }): JSX.Element {
  const [abierto, setAbierto] = useState<Opciones | null>(null)
  const [aviso, setAviso] = useState('')

  const abrir = useCallback((o: Opciones = {}) => { setAviso(''); setAbierto(o) }, [])

  return (
    <Contexto.Provider value={abrir}>
      {children}
      <FormularioProducto
        abierto={!!abierto}
        producto={null}
        tipoInicial={abierto?.tipoId ?? null}
        nombreInicial={abierto?.nombre ?? ''}
        onCerrar={() => setAbierto(null)}
        onGuardado={(p) => {
          abierto?.alCrear?.(p)
          setAbierto(null)
          setAviso(`${p.nombre} quedó en el catálogo.`)
          window.dispatchEvent(new CustomEvent(EVENTO_PRODUCTO_GUARDADO, { detail: p }))
          window.setTimeout(() => setAviso(''), 3500)
        }}
      />
      {aviso && (
        <div role="status" style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 50, padding: '12px 20px', borderRadius: 999,
          background: '#2EE6A8', color: '#14112B', fontWeight: 800, fontSize: 14, boxShadow: '0 12px 30px rgba(0,0,0,.25)', animation: 'pop .3s cubic-bezier(.2,.8,.2,1) both' }}>
          ✓ {aviso}
        </div>
      )}
    </Contexto.Provider>
  )
}

/** Abre el diálogo de producto nuevo. Devuelve null si la pantalla está fuera del proveedor. */
export function useProductoRapido(): (o?: Opciones) => void {
  const c = useContext(Contexto)
  if (!c) throw new Error('useProductoRapido fuera de ProveedorProductoRapido')
  return c
}
