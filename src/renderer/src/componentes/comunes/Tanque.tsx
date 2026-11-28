// Tanque de líquido con dos olas giratorias superpuestas y burbujas (Main/Productos .dc.html).
import type { ReactNode } from 'react'

interface Props {
  /** Color del líquido (el de la categoría). */
  color: string
  /** Nivel de 0 a 100. */
  nivel: number
  alto?: number
  radio?: number
  /** Tamaño de las olas (el prototipo usa 420 en estantes y 520 en el detalle). */
  ola?: number
  fondoOla?: string
  burbujas?: boolean
  children?: ReactNode
}

export default function Tanque({ color, nivel, alto = 190, radio = 20, ola = 520, fondoOla = 'var(--card2)', burbujas = true, children }: Props): JSX.Element {
  const n = Math.max(4, Math.min(100, nivel))
  return (
    <div style={{ position: 'relative', height: alto, borderRadius: radio, overflow: 'hidden', background: color }}>
      {/* La key reinicia la animación de llenado cuando cambia el nivel */}
      <div key={Math.round(nivel)} style={{ position: 'absolute', inset: 0, animation: 'fill 1.4s cubic-bezier(.2,.8,.2,1) both' }}>
        <div style={{ position: 'absolute', width: ola, height: ola, left: '50%', marginLeft: -ola / 2, bottom: `${n}%`, borderRadius: '42%', background: fondoOla, opacity: 0.55, animation: 'spin 9s linear infinite' }} />
        <div style={{ position: 'absolute', width: ola, height: ola, left: '50%', marginLeft: -ola / 2, bottom: `${Math.max(n - 5, 0)}%`, borderRadius: '40%', background: fondoOla, animation: 'spin 6s linear infinite' }} />
      </div>
      {burbujas && (
        <>
          <span aria-hidden="true" style={{ position: 'absolute', bottom: 8, left: '22%', width: 8, height: 8, borderRadius: '50%', background: 'rgba(var(--ov),.7)', animation: 'bubble 3s ease-in infinite' }} />
          <span aria-hidden="true" style={{ position: 'absolute', bottom: 4, left: '62%', width: 6, height: 6, borderRadius: '50%', background: 'rgba(var(--ov),.7)', animation: 'bubble 3.8s ease-in 1.2s infinite' }} />
        </>
      )}
      {children}
    </div>
  )
}
