// Tabla de detalle de un informe (compras por proveedor, utilidad por producto o combo, bajo el mínimo, IVA…).
import { useState } from 'react'
import type { FormatoColumna, TablaInforme } from '@compartido/tipos'
import { formatoPesos } from '@compartido/reglas/dinero'

const FILAS_INICIALES = 12

export function celdaTexto(v: string | number | null | undefined, formato: FormatoColumna): string {
  if (v === null || v === undefined || v === '') return ''
  if (typeof v === 'string') return v
  if (formato === 'pesos') return formatoPesos(v)
  if (formato === 'porcentaje') return `${v.toLocaleString('es-CO', { maximumFractionDigits: 1 })} %`
  if (formato === 'numero') return v.toLocaleString('es-CO')
  return String(v)
}

export default function TablaDetalle({ tabla, acento }: { tabla: TablaInforme; acento: string }): JSX.Element {
  const [todas, setTodas] = useState(false)
  const filas = todas ? tabla.filas : tabla.filas.slice(0, FILAS_INICIALES)
  const derecha = (f: FormatoColumna): boolean => f !== 'texto'
  const celda = { padding: '9px 10px', borderTop: '1px solid rgba(var(--ov),.08)', fontSize: 14 }

  return (
    <section className="tarjeta" style={{ padding: 20, gap: 12, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}>
          <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: acento }} />{tabla.titulo}
        </h2>
        <span style={{ fontSize: 13, color: 'var(--muted)' }}>{tabla.filas.length} {tabla.filas.length === 1 ? 'fila' : 'filas'}</span>
      </div>
      {tabla.filas.length === 0 ? (
        <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14 }}>No hay datos en este período.</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ color: 'var(--muted)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '.04em' }}>
                {tabla.columnas.map((c) => <th key={c.nombre} scope="col" style={{ padding: '6px 10px', textAlign: derecha(c.formato) ? 'right' : 'left', whiteSpace: 'nowrap' }}>{c.nombre}</th>)}
              </tr>
            </thead>
            <tbody>
              {filas.map((f, i) => (
                <tr key={i} style={{ animation: 'rise .35s both', animationDelay: `${Math.min(i, 12) * 25}ms` }}>
                  {tabla.columnas.map((c, j) => {
                    const v = f[j]
                    const negativo = typeof v === 'number' && v < 0 && c.formato !== 'texto'
                    return (
                      <td key={j} className={derecha(c.formato) ? 'numeros' : undefined}
                        style={{ ...celda, textAlign: derecha(c.formato) ? 'right' : 'left', whiteSpace: j === 0 ? 'normal' : 'nowrap', fontWeight: j === 0 ? 700 : 500, color: negativo ? 'var(--badt)' : undefined }}>
                        {celdaTexto(v, c.formato)}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
            {tabla.total && (
              <tfoot>
                <tr>
                  {tabla.columnas.map((c, j) => (
                    <td key={j} className={derecha(c.formato) ? 'numeros' : undefined}
                      style={{ ...celda, borderTop: '2px solid rgba(var(--ov),.25)', fontWeight: 800, textAlign: derecha(c.formato) ? 'right' : 'left', whiteSpace: j === 0 ? 'normal' : 'nowrap' }}>
                      {celdaTexto(tabla.total?.[j], c.formato)}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
      {tabla.filas.length > FILAS_INICIALES && (
        <button type="button" className="boton boton-borde" style={{ alignSelf: 'flex-start', height: 40 }} onClick={() => setTodas((t) => !t)}>
          {todas ? 'Ver menos' : `Ver las ${tabla.filas.length} filas`}
        </button>
      )}
      {tabla.nota && <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>{tabla.nota}</p>}
    </section>
  )
}
