// Gráfica principal: barras que crecen en cascada con rebote, modos Barras / Línea / Área,
// comparación con el período anterior (barras punteadas) y globo con el valor al pasar el mouse.
import { useState } from 'react'
import type { Informe } from '@compartido/tipos'
import { desacelerar, rebote, useProgreso } from '@/estado/animacion'
import { valorTexto } from '@/utilidades'

type Modo = 'Barras' | 'Línea' | 'Área'

export default function GraficaPrincipal({ informe: inf, acento }: { informe: Informe; acento: string }): JSX.Element {
  const [modo, setModo] = useState<Modo>('Barras')
  const [comparar, setComparar] = useState(false)
  const [sobre, setSobre] = useState(-1)
  const t = useProgreso(`${inf.tipo}-${inf.periodo}-${modo}-${inf.total}`, 1300)
  const serie = inf.serie
  const n = Math.max(serie.length, 1)
  const cmp = comparar && inf.comparable
  const max = Math.max(1, ...serie.map((p) => Math.max(p.valor, cmp ? p.anterior ?? 0 : 0))) * 1.12
  const lim = (x: number): number => Math.max(0, Math.min(1, x))
  // Cada barra empieza un poco después de la anterior y termina con un rebote.
  const alturas = serie.map((p, i) => (p.valor / max) * 100 * rebote(lim((t - i * (0.35 / n)) / 0.65)))
  const facil = desacelerar(t)

  // La línea solo pasa por las columnas que ya ocurrieron.
  const pts = alturas.map((h, i): [number, number] => [((i + 0.5) / n) * 1000, 260 - (h / 100) * 260]).filter((_, i) => !serie[i].futuro)
  let linea = pts.length ? `M${pts[0][0]} ${pts[0][1]}` : ''
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2
    linea += ` C${p1[0] + (p2[0] - p0[0]) / 6} ${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6} ${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]} ${p2[1]}`
  }
  const area = pts.length ? `${linea} L${pts[pts.length - 1][0]} 260 L${pts[0][0]} 260 Z` : ''
  const verLinea = modo !== 'Barras'
  const tip = sobre >= 0 && sobre < serie.length && !serie[sobre].futuro ? serie[sobre] : null
  const diff = tip && tip.anterior ? Math.round((tip.valor / tip.anterior - 1) * 100) : null

  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
        <div role="group" aria-label="Tipo de gráfica" style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 999, background: 'rgba(var(--ov),.06)' }}>
          {(['Barras', 'Línea', 'Área'] as Modo[]).map((m) => (
            <button key={m} type="button" aria-pressed={m === modo} onClick={() => setModo(m)}
              style={{ height: 40, padding: '0 16px', borderRadius: 999, border: 0, fontWeight: 800, fontSize: 13, cursor: 'pointer', background: m === modo ? acento : 'transparent', color: m === modo ? '#14112B' : 'var(--text)', transition: 'all .25s' }}>
              {m}
            </button>
          ))}
        </div>
        {inf.comparable && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, fontWeight: 700, cursor: 'pointer', color: 'var(--muted)' }}>
            <input type="checkbox" checked={comparar} onChange={() => setComparar(!comparar)} style={{ width: 20, height: 20, accentColor: '#FFB627' }} />
            Comparar con el período anterior
          </label>
        )}
      </div>

      {serie.length === 0 ? (
        <div style={{ height: 260, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 18, border: '2px dashed rgba(var(--ov),.15)', color: 'var(--muted)', fontWeight: 600 }}>
          No hay datos para este informe en el período.
        </div>
      ) : (
        <>
          <div style={{ position: 'relative', height: 260, borderBottom: '1px solid rgba(var(--ov),.12)' }} onMouseLeave={() => setSobre(-1)}>
            <div aria-hidden="true" style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', pointerEvents: 'none' }}>
              <div style={{ borderTop: '1px dashed rgba(var(--ov),.08)' }} /><div style={{ borderTop: '1px dashed rgba(var(--ov),.08)' }} /><div style={{ borderTop: '1px dashed rgba(var(--ov),.08)' }} /><div />
            </div>
            <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'flex-end', gap: 10 }}>
              {serie.map((p, i) => {
                const on = i === sobre
                const ultimo = i === inf.destacado
                return (
                  <button key={`${p.etiqueta}-${i}`} type="button" onMouseEnter={() => setSobre(i)} onFocus={() => setSobre(i)} onBlur={() => setSobre(-1)}
                    aria-label={p.futuro ? `${p.etiqueta}: todavía no llega` : `${p.etiqueta}: ${valorTexto(p.valor, inf.unidad)}${cmp && p.anterior !== undefined ? `, período anterior ${valorTexto(p.anterior, inf.unidad)}` : ''}`}
                    style={{ flex: 1, height: '100%', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 3, border: 0, padding: 0, background: on ? 'rgba(var(--ov),.06)' : 'transparent', borderRadius: 10, cursor: 'pointer', transition: 'background .2s' }}>
                    {cmp && (
                      <span style={{ width: '30%', maxWidth: 16, height: `${((p.anterior ?? 0) / max) * 100 * facil}%`, borderRadius: '6px 6px 2px 2px', background: 'rgba(255,182,39,.35)', border: '1px dashed #FFB627' }} />
                    )}
                    {!p.futuro && <span style={{
                      width: '60%', maxWidth: 44, height: `${alturas[i]}%`, borderRadius: '10px 10px 4px 4px',
                      background: on ? 'var(--text)' : ultimo ? acento : 'rgba(var(--ov),.24)', boxShadow: `0 0 22px ${on || ultimo ? acento : 'transparent'}`,
                      opacity: verLinea ? 0.18 : 1, transform: `scaleX(${on ? 1.12 : 1})`, transition: 'opacity .3s, background .2s, transform .2s'
                    }} />}
                  </button>
                )
              })}
            </div>
            <svg aria-hidden="true" viewBox="0 0 1000 260" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', opacity: verLinea ? 1 : 0, transition: 'opacity .3s' }}>
              <path d={area} fill={acento} opacity={modo === 'Área' ? 0.35 : 0} />
              <path d={linea} fill="none" stroke={acento} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" pathLength={1000} strokeDasharray="1000" strokeDashoffset={(1 - facil) * 1000} />
            </svg>
            <div aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: verLinea ? 1 : 0 }}>
              {serie.map((p, i) => p.futuro ? null : (
                <span key={i} style={{ position: 'absolute', left: `${((i + 0.5) / n) * 100}%`, bottom: `${alturas[i]}%`, width: i === sobre ? 18 : 12, height: i === sobre ? 18 : 12, margin: i === sobre ? '0 0 -9px -9px' : '0 0 -6px -6px', borderRadius: '50%', background: '#FFFFFF', border: `3px solid ${acento}`, transition: 'width .2s, height .2s' }} />
              ))}
            </div>
            {tip && (
              <div role="status" style={{
                position: 'absolute', left: `${((sobre + 0.5) / n) * 100}%`, bottom: `${Math.min(alturas[sobre], 78)}%`, transform: 'translate(-50%,-14px)',
                background: 'var(--card2)', color: 'var(--text)', border: '1px solid rgba(var(--ov),.1)', borderRadius: 14, padding: '10px 14px',
                boxShadow: '0 14px 30px rgba(0,0,0,.4)', whiteSpace: 'nowrap', pointerEvents: 'none', animation: 'pop .18s both', zIndex: 2
              }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>{tip.etiqueta} · {inf.titulo}</div>
                <div className="grotesca numeros" style={{ fontSize: 22 }}>{valorTexto(tip.valor, inf.unidad)}</div>
                {diff !== null && <div style={{ fontSize: 12, fontWeight: 800, color: diff >= 0 ? 'var(--okt)' : 'var(--badt)' }}>{diff >= 0 ? '+' : '−'}{Math.abs(diff)} % vs. anterior</div>}
              </div>
            )}
          </div>
          <div aria-hidden="true" style={{ display: 'flex', gap: 10, fontSize: 12, color: 'var(--muted)', marginTop: -6 }}>
            {serie.map((p, i) => (
              <div key={i} style={{ flex: 1, minWidth: 0, textAlign: 'center', fontWeight: i === sobre ? 800 : 500, color: i === sobre ? 'var(--text)' : 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={p.etiqueta}>
                {p.etiqueta}
              </div>
            ))}
          </div>
        </>
      )}
    </>
  )
}
