// Confeti al cobrar: 60 piezas, igual que Venta.dc.html.
const COLORES = ['#F15BB5', '#4CC9F0', '#FF6B6B', '#FFB627', '#9B5DE5', '#2EE6A8']

const PIEZAS = Array.from({ length: 60 }, (_, i) => ({
  x: `${(i * 37) % 100}%`,
  ancho: 6 + (i % 4) * 3,
  color: COLORES[i % COLORES.length],
  duracion: `${2.2 + (i % 5) * 0.4}s`,
  retraso: `${(i % 12) * 0.08}s`
}))

export default function Confeti(): JSX.Element {
  return (
    <>
      {PIEZAS.map((p, i) => (
        <span
          key={i}
          aria-hidden="true"
          style={{
            position: 'absolute', top: 0, left: p.x, width: p.ancho, height: 14, borderRadius: 3, background: p.color,
            animation: `fall ${p.duracion} cubic-bezier(.3,.6,.5,1) both`, animationDelay: p.retraso, pointerEvents: 'none'
          }}
        />
      ))}
    </>
  )
}
