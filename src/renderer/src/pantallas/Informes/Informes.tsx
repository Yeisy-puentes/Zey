// Informes (Informes.dc.html): 10 tipos por período, gráfica principal animada, anillo por categoría,
// más vendidos, frases de análisis y exportación a PDF y Excel.
import { useCallback, useEffect, useState } from 'react'
import type { Informe, PeriodoInforme, TipoInforme } from '@compartido/tipos'
import { INFORMES, PERIODOS, colorInforme } from '@compartido/informes'
import { mensajeDe, pedir, zey } from '@/api'
import { desacelerar, useProgreso } from '@/estado/animacion'
import { cascada, valorTexto } from '@/utilidades'
import { useSesion } from '@/estado/sesion'
import { useDrive } from '@/estado/drive'
import GraficaPrincipal from './GraficaPrincipal'
import AnilloCategorias from './AnilloCategorias'
import TablaDetalle from './TablaDetalle'

export default function Informes(): JSX.Element {
  const [periodo, setPeriodo] = useState<PeriodoInforme>('mes')
  const [tipo, setTipo] = useState<TipoInforme>('ventas')
  const [inf, setInf] = useState<Informe | null>(null)
  const [error, setError] = useState('')
  const [exportando, setExportando] = useState<'' | 'pdf' | 'excel' | 'drive' | 'mes'>('')
  const { puede } = useSesion()
  const drive = useDrive()
  const driveListo = !!drive.estado?.configurado && !!drive.estado.correo
  const [guardado, setGuardado] = useState<{ ok: boolean; texto: string; ruta?: string } | null>(null)

  const cargar = useCallback(async () => {
    try {
      setInf(await pedir(zey.informes.calcular(tipo, periodo)))
      setError('')
    } catch (e) { setError(mensajeDe(e)) }
  }, [tipo, periodo])

  useEffect(() => { cargar(); setGuardado(null) }, [cargar])

  // El número grande y el ranking cuentan al entrar o al cambiar de informe.
  const t = desacelerar(useProgreso(`${tipo}-${periodo}-${inf?.total}`, 1300))
  const acento = colorInforme(tipo)

  const exportar = async (formato: 'pdf' | 'excel'): Promise<void> => {
    setExportando(formato)
    setGuardado(null)
    try {
      const ruta = await pedir(formato === 'pdf' ? zey.informes.pdf(tipo, periodo) : zey.informes.excel(tipo, periodo))
      if (ruta) setGuardado({ ok: true, texto: `Guardado: ${ruta.split(/[\\/]/).pop()}`, ruta })
    } catch (e) {
      setGuardado({ ok: false, texto: mensajeDe(e) })
    } finally {
      setExportando('')
    }
  }

  // Excel del mes en curso: Ventas, Compras, Inventario y Utilidad en un solo archivo (Zey_AAAA-MM.xlsx).
  const excelDelMes = async (): Promise<void> => {
    setExportando('mes')
    setGuardado(null)
    try {
      const hoy = new Date()
      const ruta = await pedir(zey.informes.excelMes(hoy.getFullYear(), hoy.getMonth() + 1))
      if (ruta) setGuardado({ ok: true, texto: `Guardado: ${ruta.split(/[\\/]/).pop()}`, ruta })
    } catch (e) {
      setGuardado({ ok: false, texto: mensajeDe(e) })
    } finally {
      setExportando('')
    }
  }

  const subirADrive = async (): Promise<void> => {
    setExportando('drive')
    setGuardado(null)
    try {
      await pedir(zey.drive.subirInforme(tipo, periodo))
      setGuardado({ ok: true, texto: 'En Drive' })
    } catch (e) {
      setGuardado({ ok: false, texto: mensajeDe(e) })
    } finally {
      setExportando('')
    }
  }

  const maxVendido = Math.max(1, ...(inf?.masVendidos.map((m) => m.cantidad) ?? [1]))

  return (
    <main style={{ flex: 1, width: '100%', maxWidth: 1400, margin: '0 auto', padding: '24px 32px 32px', display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="entra" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 14 }}>
        <div>
          <h1 className="titulo-pagina">Informes</h1>
          <p className="subtitulo-pagina">Elige qué quieres saber y para qué período.</p>
        </div>
        <div role="group" aria-label="Período" style={{ display: 'flex', gap: 4, padding: 5, borderRadius: 999, background: 'rgba(var(--ov),.07)' }}>
          {PERIODOS.map((p) => {
            const on = p.periodo === periodo
            return (
              <button key={p.periodo} type="button" aria-pressed={on} onClick={() => setPeriodo(p.periodo)}
                style={{ height: 42, padding: '0 18px', borderRadius: 999, border: 0, fontWeight: 800, fontSize: 14, cursor: 'pointer', background: on ? '#FFB627' : 'transparent', color: on ? '#14112B' : 'var(--text)', transition: 'all .25s' }}>
                {p.nombre}
              </button>
            )
          })}
        </div>
      </div>

      <section aria-label="Tipos de informe" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(150px,1fr))', gap: 12 }}>
        {INFORMES.map((x, i) => {
          const on = x.tipo === tipo
          return (
            <button key={x.tipo} type="button" className="lift" aria-pressed={on} onClick={() => setTipo(x.tipo)}
              style={{ textAlign: 'left', cursor: 'pointer', borderRadius: 18, padding: 14, border: `2px solid ${on ? x.color : 'rgba(var(--ov),.08)'}`, background: on ? x.color : 'var(--card)', color: on ? '#14112B' : 'var(--text)', display: 'flex', flexDirection: 'column', gap: 6, transition: 'background .3s,color .3s', animation: 'rise .5s both', animationDelay: cascada(i, 50) }}>
              <span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: 4, background: on ? '#14112B' : x.color }} />
              <span style={{ fontWeight: 800, fontSize: 15 }}>{x.titulo}</span>
              <span style={{ fontSize: 12, opacity: 0.85 }}>{x.descripcion}</span>
            </button>
          )
        })}
      </section>

      {error && <div role="alert" className="aviso-error">{error}</div>}

      {inf && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'stretch' }}>
          <section className="tarjeta" style={{ flex: '999 1 560px', minWidth: 0, padding: 22, gap: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <h2 className="grotesca" style={{ margin: 0, fontSize: 26 }}>{inf.titulo}</h2>
                <div style={{ fontSize: 14, color: 'var(--muted)', marginTop: 4 }}>{inf.rango}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="grotesca numeros" style={{ fontSize: 40 }}>{valorTexto(inf.total * t, inf.unidad)}</div>
                {inf.variacion && <div style={{ fontSize: 14, fontWeight: 800, color: inf.variacionPositiva ? 'var(--okt)' : 'var(--badt)' }}>{inf.variacion}</div>}
                {inf.tipo === 'vencimientos' && <div style={{ fontSize: 13, color: 'var(--muted)' }}>unidades que vencen en 3 meses</div>}
                {inf.tipo === 'sinMovimiento' && <div style={{ fontSize: 13, color: 'var(--muted)' }}>quieto en bodega (al costo)</div>}
                {inf.tipo === 'bajoMinimo' && <div style={{ fontSize: 13, color: 'var(--muted)' }}>cuesta reponer hasta el mínimo</div>}
                {inf.tipo === 'iva' && <div style={{ fontSize: 13, color: 'var(--muted)' }}>IVA en ventas menos IVA descontable</div>}
              </div>
            </div>

            <GraficaPrincipal informe={inf} acento={acento} />

            <ul aria-label="Análisis" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {inf.frases.map((f, i) => (
                // Se resaltan una por una al entrar (una sola vez).
                <li key={`${tipo}-${periodo}-${i}`} style={{ padding: 12, borderRadius: 16, background: 'rgba(var(--ov),.04)', display: 'flex', gap: 10, alignItems: 'flex-start', animation: `resaltar 1.4s ${0.5 + i * 0.9}s ease-in-out both` }}>
                  <span aria-hidden="true" style={{ flex: 'none', width: 28, height: 28, borderRadius: 9, background: f.color, color: '#14112B', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{f.marca}</span>
                  <span style={{ fontSize: 13, lineHeight: 1.4 }}>{f.texto}</span>
                </li>
              ))}
            </ul>
          </section>

          <aside style={{ flex: '1 1 320px', maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <AnilloCategorias informe={inf} />

            <section className="tarjeta" style={{ padding: 20, gap: 10 }}>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>Más vendidos del período</h2>
              {inf.masVendidos.length === 0 && <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14 }}>Sin ventas en este período.</p>}
              <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
                {inf.masVendidos.map((m, i) => {
                  const c = ['#F15BB5', '#4CC9F0', '#9B5DE5', '#FFB627', '#FF6B6B'][i % 5]
                  return (
                    <li key={m.nombre} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, gap: 8 }}>
                        <span style={{ fontWeight: 600 }}><strong style={{ color: c }}>{i + 1}.</strong> {m.nombre}</span>
                        <strong className="numeros">{Math.round(m.cantidad * t)} und</strong>
                      </div>
                      <div aria-hidden="true" style={{ height: 10, borderRadius: 999, background: 'rgba(var(--ov),.08)', overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${(m.cantidad / maxVendido) * 100 * t}%`, background: c, boxShadow: `0 0 12px ${c}`, borderRadius: 999 }} />
                      </div>
                    </li>
                  )
                })}
              </ol>
            </section>

            <section style={{ background: '#FFB627', color: '#14112B', borderRadius: 24, padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>Exportar este informe</h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 8 }}>
                <button type="button" onClick={() => exportar('pdf')} disabled={!!exportando}
                  style={{ height: 48, borderRadius: 14, border: 0, background: '#14112B', color: '#FFFFFF', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>{exportando === 'pdf' ? '…' : 'PDF'}</button>
                <button type="button" onClick={() => exportar('excel')} disabled={!!exportando}
                  style={{ height: 48, borderRadius: 14, border: 0, background: '#14112B', color: '#FFFFFF', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>{exportando === 'excel' ? '…' : 'Excel'}</button>
                <button type="button" onClick={subirADrive} disabled={!driveListo || !!exportando}
                  title={driveListo ? 'Subir este informe a la carpeta de la empresa en Drive' : 'Conecta Google Drive en Ajustes · Copias en Drive'}
                  style={{ height: 48, borderRadius: 14, border: 0, background: 'var(--card2)', color: 'var(--text)', fontWeight: 800, fontSize: 14, cursor: 'pointer', opacity: driveListo ? 1 : 0.55 }}>
                  {exportando === 'drive' ? 'Subiendo…' : guardado?.texto === 'En Drive' ? 'En Drive' : 'Drive'}
                </button>
              </div>
              <button type="button" onClick={excelDelMes} disabled={!!exportando}
                title="Un solo archivo con las hojas Ventas, Compras, Inventario y Utilidad del mes en curso"
                style={{ height: 44, borderRadius: 14, border: '2px solid #14112B', background: 'transparent', color: '#14112B', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>
                {exportando === 'mes' ? 'Armando el Excel…' : 'Excel completo del mes'}
              </button>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, fontWeight: 700, opacity: driveListo && puede('ajustes') ? 1 : 0.6, cursor: 'pointer' }}>
                <input type="checkbox" checked={!!drive.estado?.informeLunes} disabled={!driveListo || !puede('ajustes')}
                  onChange={async () => { await pedir(zey.drive.opcion('informe_lunes', drive.estado?.informeLunes ? '0' : '1')); await drive.recargar() }}
                  style={{ width: 20, height: 20, accentColor: '#14112B' }} />
                Enviar a Drive automáticamente cada lunes
              </label>
              {guardado && (
                <div role={guardado.ok ? 'status' : 'alert'} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 13, fontWeight: 800 }}>
                  <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{guardado.texto}</span>
                  {guardado.ruta && (
                    <button type="button" onClick={() => zey.archivos.mostrarEnCarpeta(guardado.ruta!)}
                      style={{ flex: 'none', height: 32, padding: '0 12px', borderRadius: 999, border: 0, background: 'rgba(20,17,43,.15)', color: '#14112B', fontWeight: 800, fontSize: 12, cursor: 'pointer' }}>Mostrar</button>
                  )}
                </div>
              )}
            </section>
          </aside>
        </div>
      )}

      {inf && inf.tablas.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {inf.tablas.map((tb) => <TablaDetalle key={`${tipo}-${periodo}-${tb.titulo}`} tabla={tb} acento={acento} />)}
        </div>
      )}
    </main>
  )
}
