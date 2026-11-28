// Barra de stock con brillo del color de su estado.
export default function BarraStock({ ancho, color, alto = 8 }: { ancho: number; color: string; alto?: number }): JSX.Element {
  return (
    <span aria-hidden="true" className="barra" style={{ height: alto, display: 'block' }}>
      <span style={{ width: `${ancho}%`, background: color, boxShadow: `0 0 10px ${color}` }} />
    </span>
  )
}
