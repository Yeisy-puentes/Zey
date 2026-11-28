// Dibujos de frascos: ícono de producto, miniatura por forma y vista previa grande con líquido.
import type { FormaFrasco } from '@compartido/tipos'
import { FORMAS_FRASCO } from '@compartido/formasFrasco'

/** Ícono de frasco de perfume (filas de Productos y fichas de Vender). */
export function IconoFrasco({ ancho = 20, alto = 28, grosor = 4, linea = false }: { ancho?: number; alto?: number; grosor?: number; linea?: boolean }): JSX.Element {
  return (
    <svg aria-hidden="true" width={ancho} height={alto} viewBox="0 0 46 62" fill="none" stroke="#14112B" strokeWidth={grosor} strokeLinejoin="round">
      <rect x="17" y="3" width="12" height="9" rx="2" />
      <path d="M14 12h18v6l6 6v30a5 5 0 0 1-5 5H13a5 5 0 0 1-5-5V24l6-6z" />
      {linea && <path d="M8 36h30" />}
    </svg>
  )
}

/** Miniatura de un frasco según su forma (listas de frascos). */
export function FrascoMini({ forma, ancho = 26, alto = 40, base = 16, tapa = 10 }: { forma: FormaFrasco; ancho?: number; alto?: number; base?: number; tapa?: number }): JSX.Element {
  const f = FORMAS_FRASCO[forma]
  return (
    <span aria-hidden="true" style={{ flex: 'none', width: ancho, height: alto, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <span style={{ width: tapa, height: Math.round(tapa * 0.75), borderRadius: 2, background: f.tapa }} />
      <span style={{ width: Math.round(base * f.escala), flex: 1, background: 'rgba(var(--ov),.25)', border: '2px solid rgba(var(--ov),.6)', borderRadius: f.radio, clipPath: f.recorte }} />
    </span>
  )
}

interface VistaProps {
  forma: FormaFrasco
  ancho: number
  alto: number
  anchoTapa: number
  altoTapa?: number
  /** Color de la esencia; si no hay, el frasco se ve vacío. */
  color?: string
  /** Opacidad del líquido (intensidad según el porcentaje). */
  intensidad?: number
  /** Fondo detrás del frasco (para que la ola "corte" el líquido). */
  fondo: string
  ola?: number
}

/** Frasco grande con líquido y ola: cambia de forma, alto y color con transición. */
export function VistaFrasco({ forma, ancho, alto, anchoTapa, altoTapa = 22, color, intensidad = 1, fondo, ola = 260 }: VistaProps): JSX.Element {
  const f = FORMAS_FRASCO[forma]
  return (
    <div aria-hidden="true" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', filter: color ? `drop-shadow(0 0 22px ${color}66)` : undefined }}>
      <div style={{ width: anchoTapa, height: altoTapa, borderRadius: '7px 7px 3px 3px', background: f.tapa, transition: 'all .4s' }} />
      <div style={{ width: 18, height: 8, background: 'rgba(var(--ov),.35)' }} />
      <div
        style={{
          position: 'relative', width: ancho, height: alto, borderRadius: f.radio, clipPath: f.recorte,
          background: 'rgba(var(--ov),.14)', border: '2px solid rgba(var(--ov),.5)', overflow: 'hidden',
          transition: 'width .45s cubic-bezier(.2,.8,.2,1), height .45s cubic-bezier(.2,.8,.2,1), border-radius .35s'
        }}
      >
        {color && (
          <>
            <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '88%', background: color, opacity: intensidad, transition: 'background .4s, opacity .4s' }} />
            <div style={{ position: 'absolute', width: ola, height: ola, left: '50%', marginLeft: -ola / 2, bottom: '88%', borderRadius: '40%', background: fondo, animation: 'spin 6s linear infinite' }} />
          </>
        )}
      </div>
    </div>
  )
}
