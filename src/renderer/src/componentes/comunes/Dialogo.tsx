// Diálogo modal accesible con <dialog> nativo: atrapa el foco, cierra con Escape y bloquea el fondo.
import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'

interface Props {
  abierto: boolean
  titulo: string
  onCerrar: () => void
  children: ReactNode
  /** Fondo detrás del panel (el prototipo usa rgba(0,0,0,.55) o rgba(20,17,43,.7)). */
  velo?: string
  estiloPanel?: CSSProperties
  /** Contenido detrás del panel, por ejemplo el confeti. */
  detras?: ReactNode
}

export default function Dialogo({ abierto, titulo, onCerrar, children, velo = 'rgba(0,0,0,.55)', estiloPanel, detras }: Props): JSX.Element | null {
  const ref = useRef<HTMLDialogElement>(null)

  useLayoutEffect(() => {
    const d = ref.current
    if (!d) return
    if (abierto && !d.open) d.showModal()
    if (!abierto && d.open) d.close()
  }, [abierto])

  if (!abierto) return null
  return (
    <dialog
      ref={ref}
      aria-label={titulo}
      onCancel={(e) => { e.preventDefault(); onCerrar() }}
      style={{
        position: 'fixed', inset: 0, width: '100vw', height: '100vh', maxWidth: 'none', maxHeight: 'none', margin: 0,
        padding: 16, border: 0, background: velo, display: 'flex', alignItems: 'center', justifyContent: 'center',
        overflow: 'hidden', color: 'var(--text)'
      }}
    >
      {detras}
      <div
        style={{
          position: 'relative', width: '100%', background: 'var(--card2)', color: 'var(--text)',
          border: '1px solid rgba(var(--ov),.12)', borderRadius: 26, padding: 24,
          animation: 'pop .3s cubic-bezier(.2,.8,.2,1) both', maxHeight: 'calc(100vh - 32px)', overflowY: 'auto', ...estiloPanel
        }}
      >
        {children}
      </div>
    </dialog>
  )
}
