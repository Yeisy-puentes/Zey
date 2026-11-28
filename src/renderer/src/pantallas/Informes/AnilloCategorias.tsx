// Ventas por categoría: anillo que se dibuja al entrar; el segmento elegido se agranda y muestra su porcentaje.
import { useEffect, useState } from 'react'
import type { Informe } from '@compartido/tipos'
import { formatoPesos } from '@compartido/reglas/dinero'
import { desacelerar, useProgreso } from '@/estado/animacion'

export default function AnilloCategorias({ informe: inf }: { informe: Informe }): JSX.Element {
  const [sel, setSel] = useState(0)
  const re = desacelerar(useProgreso(`${inf.periodo}-${inf.categorias.length}`, 1300))
  useEffect(() => setSel(0), [inf.periodo])
  const cats = inf.categorias
  const circ = 2 * Math.PI * 44
  let acumulado = 0
  const elegida = cats[Math.min(sel, cats.length - 1)]

  return (
    <section className="panel-lateral" style={{ padding: 20, gap: 12, borderRadius: 24, boxShadow: 'none' }}>
      <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>Ventas por categoría</h2>
      {cats.length === 0 ? (
        <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14 }}>Sin ventas en este período.</p>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', width: 170, height: 170, flex: 'none' }}>
            <svg role="img" aria-label={`Anillo de ventas por categoría. ${cats.map((c) => `${c.nombre} ${c.porcentaje} %`).join(', ')}`} viewBox="0 0 120 120" style={{ width: 170, height: 170, transform: 'rotate(-90deg)' }}>
              <circle cx="60" cy="60" r="44" fill="none" stroke="rgba(var(--ov),.07)" strokeWidth="18" />
              {cats.map((c, i) => {
                const largo = (circ * c.porcentaje / 100) * re
                const on = i === sel
                const seg = (
                  <circle key={c.nombre} cx="60" cy="60" r="44" fill="none" stroke={c.color} strokeWidth={on ? 24 : 16}
                    strokeDasharray={`${Math.max(largo - 1.2, 0)} ${circ}`} strokeDashoffset={-acumulado} opacity={on ? 1 : 0.45}
                    onMouseEnter={() => setSel(i)} style={{ cursor: 'pointer', transition: 'stroke-width .25s, opacity .25s' }} />
                )
                acumulado += largo
                return seg
              })}
            </svg>
            {elegida && (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', pointerEvents: 'none' }}>
                <div className="grotesca" style={{ fontSize: 30, color: elegida.color }}>{Math.round(elegida.porcentaje * re)}%</div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', maxWidth: 90 }}>{elegida.nombre}</div>
              </div>
            )}
          </div>
          <div role="group" aria-label="Categorías" style={{ flex: 1, minWidth: 150, display: 'flex', flexDirection: 'column', gap: 4 }}>
            {cats.map((c, i) => (
              <button key={c.nombre} type="button" aria-pressed={i === sel} onClick={() => setSel(i)} onMouseEnter={() => setSel(i)} onFocus={() => setSel(i)}
                title={formatoPesos(c.valor)}
                style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 30, padding: '4px 8px', borderRadius: 10, border: 0, background: i === sel ? 'rgba(var(--ov),.1)' : 'transparent', fontSize: 13, color: 'var(--text)', cursor: 'pointer', textAlign: 'left', transition: 'background .2s' }}>
                <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: c.color, flex: 'none' }} />
                <span style={{ flex: 1 }}>{c.nombre}</span>
                <strong className="numeros">{c.porcentaje}%</strong>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
