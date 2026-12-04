// Nómina (Nomina.dc.html): períodos, resumen con anillo de pagados, tarjeta por empleado con registro de pago,
// historial, exportar a Excel y valores configurables del año. Es control interno; la nómina electrónica va con un proveedor DIAN.
import { useCallback, useEffect, useState } from 'react'
import type { FilaNomina, Nomina as DatosNomina, PagoNomina } from '@compartido/tipos'
import { PERIODOS_NOMINA, periodoCorto, type PeriodoNomina } from '@compartido/reglas/nomina'
import { formatoPesos } from '@compartido/reglas/dinero'
import { mensajeDe, pedir, zey } from '@/api'
import { cascada, formatoFecha } from '@/utilidades'
import DialogoEmpleado from './DialogoEmpleado'
import ValoresAno from './ValoresAno'
import Lista from '@/componentes/comunes/Lista'

const COLORES = ['#2EE6A8', '#4CC9F0', '#F15BB5', '#FFB627', '#9B5DE5', '#FF6B6B']
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
const MEDIOS = ['Transferencia', 'Efectivo', 'Nequi']

export default function Nomina(): JSX.Element {
  const hoy = new Date()
  const [ano, setAno] = useState(hoy.getFullYear())
  const [mes, setMes] = useState(hoy.getMonth() + 1)
  const [periodo, setPeriodo] = useState<PeriodoNomina>(hoy.getDate() <= 15 ? 'q1' : 'q2')
  const [datos, setDatos] = useState<DatosNomina | null>(null)
  const [historial, setHistorial] = useState<PagoNomina[]>([])
  const [medios, setMedios] = useState<Record<number, string>>({})
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null)
  const [recien, setRecien] = useState<number | null>(null)
  const [dialogo, setDialogo] = useState<{ abierto: boolean; fila: FilaNomina | null }>({ abierto: false, fila: null })

  const cargar = useCallback(async () => {
    try {
      const [n, h] = await Promise.all([pedir(zey.nomina.calcular(ano, mes, periodo)), pedir(zey.nomina.historial())])
      setDatos(n)
      setHistorial(h)
    } catch (e) { setAviso({ ok: false, texto: mensajeDe(e) }) }
  }, [ano, mes, periodo])

  useEffect(() => { cargar(); setRecien(null) }, [cargar])

  const moverMes = (d: number): void => {
    const f = new Date(ano, mes - 1 + d, 1)
    setAno(f.getFullYear())
    setMes(f.getMonth() + 1)
  }
  const esFuturo = new Date(ano, mes - 1, 1) > new Date(hoy.getFullYear(), hoy.getMonth(), 1)

  const pagar = async (f: FilaNomina): Promise<void> => {
    try {
      setDatos(await pedir(zey.nomina.pagar(f.empleado.id, ano, mes, periodo, medios[f.empleado.id] ?? 'Transferencia')))
      setHistorial(await pedir(zey.nomina.historial()))
      setRecien(f.empleado.id)
      setAviso({ ok: true, texto: `Pago de ${f.empleado.nombre} registrado: ${formatoPesos(f.neto)}.` })
    } catch (e) { setAviso({ ok: false, texto: mensajeDe(e) }) }
  }

  const exportar = async (): Promise<void> => {
    try {
      const ruta = await pedir(zey.nomina.excel(ano, mes, periodo))
      if (ruta) setAviso({ ok: true, texto: `Guardado: ${ruta.split(/[\\/]/).pop()}` })
    } catch (e) { setAviso({ ok: false, texto: mensajeDe(e) }) }
  }

  const filas = datos?.filas ?? []
  const total = filas.reduce((a, f) => a + f.neto, 0)
  const comisiones = filas.reduce((a, f) => a + f.comision, 0)
  const ventas = filas.reduce((a, f) => a + f.ventas, 0)
  const pagados = filas.filter((f) => f.pago).length
  const circ = 2 * Math.PI * 40
  const parametros = datos?.parametros

  return (
    <main style={{ flex: 1, width: '100%', maxWidth: 1400, margin: '0 auto', padding: '24px 32px 32px', display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="entra" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 14 }}>
        <div>
          <h1 className="titulo-pagina">Nómina</h1>
          <p className="subtitulo-pagina">Salarios, comisiones por ventas y pagos de tu equipo.</p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <div role="group" aria-label="Mes" style={{ display: 'flex', alignItems: 'center', gap: 2, padding: 5, borderRadius: 999, background: 'rgba(var(--ov),.07)' }}>
            <button type="button" onClick={() => moverMes(-1)} aria-label="Mes anterior" style={{ width: 36, height: 36, borderRadius: '50%', border: 0, background: 'transparent', color: 'var(--text)', fontSize: 18, fontWeight: 800, cursor: 'pointer' }}>‹</button>
            <span aria-live="polite" style={{ minWidth: 130, textAlign: 'center', fontWeight: 800, fontSize: 14 }}>{MESES[mes - 1]} {ano}</span>
            <button type="button" onClick={() => moverMes(1)} aria-label="Mes siguiente" disabled={esFuturo} style={{ width: 36, height: 36, borderRadius: '50%', border: 0, background: 'transparent', color: 'var(--text)', fontSize: 18, fontWeight: 800, cursor: 'pointer', opacity: esFuturo ? 0.4 : 1 }}>›</button>
          </div>
          <div role="group" aria-label="Período" style={{ display: 'flex', gap: 4, padding: 5, borderRadius: 999, background: 'rgba(var(--ov),.07)' }}>
            {PERIODOS_NOMINA.map((p) => {
              const on = p.periodo === periodo
              return (
                <button key={p.periodo} type="button" aria-pressed={on} onClick={() => setPeriodo(p.periodo)}
                  style={{ height: 42, padding: '0 16px', borderRadius: 999, border: 0, fontWeight: 800, fontSize: 14, cursor: 'pointer', background: on ? '#FFB627' : 'transparent', color: on ? '#14112B' : 'var(--text)', transition: 'all .25s' }}>
                  {p.nombre}
                </button>
              )
            })}
          </div>
          <button type="button" className="boton boton-menta" onClick={() => setDialogo({ abierto: true, fila: null })}>+ Nuevo empleado</button>
        </div>
      </div>

      <section aria-label="Resumen" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 14 }}>
        <div style={{ background: '#FFB627', color: '#14112B', borderRadius: 22, padding: 20, display: 'flex', flexDirection: 'column', gap: 6, animation: 'rise .6s both' }}>
          <span style={{ fontSize: 14, fontWeight: 700 }}>Total del período</span>
          <span className="grotesca numeros" style={{ fontSize: 36 }}>{formatoPesos(total)}</span>
          <span style={{ fontSize: 13, fontWeight: 700 }}>Neto a pagar · {datos?.nombre ?? ''}</span>
        </div>
        <div className="tarjeta" style={{ borderRadius: 22, gap: 6, animation: 'rise .6s .08s both' }}>
          <span style={{ fontSize: 14, color: 'var(--muted)', fontWeight: 700 }}>Comisiones por ventas</span>
          <span className="grotesca numeros" style={{ fontSize: 32 }}>{formatoPesos(comisiones)}</span>
          <span style={{ fontSize: 13, color: 'var(--muted)' }}>sobre {formatoPesos(ventas)} vendidos por el equipo</span>
        </div>
        <div className="tarjeta" style={{ borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 16, animation: 'rise .6s .16s both' }}>
          <svg role="img" aria-label={`${pagados} de ${filas.length} empleados pagados`} viewBox="0 0 100 100" style={{ width: 86, height: 86, flex: 'none', transform: 'rotate(-90deg)' }}>
            <circle cx="50" cy="50" r="40" fill="none" stroke="rgba(var(--ov),.1)" strokeWidth="12" />
            <circle cx="50" cy="50" r="40" fill="none" stroke="#2EE6A8" strokeWidth="12" strokeLinecap="round" opacity={pagados ? 1 : 0}
              strokeDasharray={`${filas.length ? (circ * pagados) / filas.length : 0} ${circ}`} style={{ transition: 'stroke-dasharray .8s cubic-bezier(.2,.8,.2,1)' }} />
          </svg>
          <div><div className="grotesca" style={{ fontSize: 30 }}>{pagados} de {filas.length}</div><div style={{ fontSize: 14, color: 'var(--muted)', fontWeight: 700 }}>empleados pagados</div></div>
        </div>
      </section>

      {aviso && <div role={aviso.ok ? 'status' : 'alert'} style={{ fontSize: 14, fontWeight: 800, color: aviso.ok ? 'var(--okt)' : 'var(--badt)' }}>{aviso.texto}</div>}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'flex-start' }}>
        <section aria-label="Empleados" style={{ flex: '999 1 600px', minWidth: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(290px,1fr))', gap: 14 }}>
          {datos && filas.length === 0 && (
            <div className="tarjeta" style={{ gridColumn: '1/-1', color: 'var(--muted)' }}>Todavía no hay empleados. Crea el primero con “+ Nuevo empleado”.</div>
          )}
          {filas.map((f, k) => {
            const e = f.empleado
            const pagado = !!f.pago
            const c = COLORES[(e.id - 1) % COLORES.length]
            const mx = Math.max(f.salario + f.auxilio + f.comision, 1)
            return (
              <article key={e.id} className="lift" style={{ background: 'var(--card)', border: `2px solid ${pagado ? 'rgba(46,230,168,.6)' : 'transparent'}`, borderRadius: 22, padding: 18, display: 'flex', flexDirection: 'column', gap: 12, transition: 'border-color .4s', animation: 'rise .5s both', animationDelay: cascada(k, 80) }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span aria-hidden="true" className="grotesca" style={{ width: 48, height: 48, borderRadius: 16, background: c, color: '#14112B', fontSize: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>{e.nombre.trim()[0]?.toUpperCase()}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: 16 }}>{e.nombre}</div>
                    <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                      {e.cargo || 'Empleado'} · <button type="button" onClick={() => setDialogo({ abierto: true, fila: f })} style={{ border: 0, background: 'none', padding: 0, color: 'var(--link)', fontWeight: 700, fontSize: 13, cursor: 'pointer', textDecoration: 'underline' }}>Editar</button>
                    </div>
                  </div>
                  <span style={{ padding: '5px 12px', borderRadius: 999, fontSize: 12, fontWeight: 800, background: pagado ? 'rgba(46,230,168,.18)' : 'rgba(255,182,39,.18)', color: pagado ? 'var(--okt)' : 'var(--warnt)', transition: 'all .4s' }}>
                    {pagado ? 'Pagado' : 'Pendiente'}
                  </span>
                </div>
                <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14 }}>
                  <li style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--muted)' }}>Salario del período</span><strong className="numeros">{formatoPesos(f.salario)}</strong></li>
                  {f.auxilio > 0 && <li style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--muted)' }}>Auxilio de transporte</span><strong className="numeros">{formatoPesos(f.auxilio)}</strong></li>}
                  <li style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ color: 'var(--muted)' }}>{e.comisionPct ? `Comisión ${e.comisionPct.toLocaleString('es-CO')} % de ${formatoPesos(f.ventas)}` : 'Sin comisión'}</span>
                    <strong className="numeros" style={{ color: 'var(--okt)' }}>{formatoPesos(f.comision)}</strong>
                  </li>
                  <li style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--muted)' }}>Salud y pensión ({((parametros?.saludPct ?? 4) + (parametros?.pensionPct ?? 4)).toLocaleString('es-CO')} %)</span>
                    <strong className="numeros" style={{ color: 'var(--badt)' }}>− {formatoPesos(f.deducciones)}</strong>
                  </li>
                </ul>
                {e.comisionPct > 0 && !e.usuarioId && (
                  <p style={{ margin: 0, fontSize: 12, color: 'var(--warnt)' }}>Enlaza su usuario de Zey (Editar) para contar sus ventas.</p>
                )}
                <div aria-hidden="true" style={{ height: 8, borderRadius: 999, background: 'rgba(var(--ov),.08)', overflow: 'hidden', display: 'flex' }}>
                  <span style={{ width: `${((f.salario + f.auxilio) / mx) * 100}%`, background: '#4CC9F0' }} />
                  <span style={{ width: `${(f.comision / mx) * 100}%`, background: '#2EE6A8' }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: 8, borderTop: '1px solid rgba(var(--ov),.1)' }}>
                  <span style={{ fontWeight: 700 }}>Neto</span>
                  <span className="grotesca numeros" style={{ fontSize: 28 }}>{formatoPesos(f.neto)}</span>
                </div>
                {!pagado ? (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <label style={{ flex: 1 }}>
                      <span className="solo-lector">Medio de pago para {e.nombre}</span>
                      <Lista value={medios[e.id] ?? 'Transferencia'} onChange={(ev) => setMedios({ ...medios, [e.id]: ev.target.value })}
                        style={{ width: '100%', height: 46, borderRadius: 12, border: '1px solid rgba(var(--ov),.16)', background: 'var(--card2)', color: 'var(--text)', padding: '0 10px', fontSize: 14 }}>
                        {MEDIOS.map((m) => <option key={m}>{m}</option>)}
                      </Lista>
                    </label>
                    <button type="button" onClick={() => pagar(f)} disabled={esFuturo}
                      style={{ flex: 1, height: 46, borderRadius: 12, border: 0, background: 'var(--accent)', color: '#FFFFFF', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>Registrar pago</button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 700, color: 'var(--okt)' }}>
                    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#2EE6A8" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      {/* El chulo se dibuja solo cuando el pago se acaba de registrar */}
                      <path d="M5 12.5l4.5 4.5L19 7.5" style={recien === e.id ? { strokeDasharray: 40, animation: 'ok .6s ease-out both' } : undefined} />
                    </svg>
                    Pagado por {f.pago!.medio.toLowerCase()} · {formatoFecha(f.pago!.fecha)}
                  </div>
                )}
              </article>
            )
          })}
        </section>

        <aside style={{ flex: '1 1 300px', maxWidth: 400, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <section className="tarjeta" style={{ borderRadius: 22, gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>Historial de pagos</h2>
            {historial.length === 0 && <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14 }}>Todavía no hay pagos registrados.</p>}
            <ul aria-live="polite" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {historial.map((h, i) => (
                <li key={h.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 14, background: 'rgba(var(--ov),.05)', animation: 'pop .35s both', animationDelay: cascada(i, 50) }}>
                  <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: '50%', background: COLORES[i % COLORES.length], flex: 'none' }} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', fontWeight: 700, fontSize: 14 }}>{h.empleado}</span>
                    <span style={{ display: 'block', fontSize: 12, color: 'var(--muted)' }}>{periodoCorto(h.periodo)} · {h.medio.toLowerCase()}</span>
                  </span>
                  <strong className="numeros" style={{ fontSize: 14 }}>{formatoPesos(h.neto)}</strong>
                </li>
              ))}
            </ul>
            <button type="button" onClick={exportar} style={{ height: 44, borderRadius: 12, border: '1px solid rgba(var(--ov),.2)', background: 'transparent', color: 'var(--text)', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>Exportar nómina a Excel</button>
          </section>
          {parametros && <ValoresAno valores={parametros} onGuardado={cargar} />}
          <section style={{ borderRadius: 22, padding: 18, border: '1px dashed rgba(var(--ov),.25)', display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, lineHeight: 1.45 }}>
            <strong style={{ fontSize: 14 }}>Para tener en cuenta</strong>
            <span style={{ color: 'var(--muted)' }}>Este módulo lleva el control interno de pagos. La nómina electrónica ante la DIAN se hace con un proveedor autorizado; Zey puede exportarle los datos.</span>
          </section>
        </aside>
      </div>

      <DialogoEmpleado
        abierto={dialogo.abierto}
        empleado={dialogo.fila?.empleado ?? null}
        onCerrar={() => setDialogo({ abierto: false, fila: null })}
        onGuardado={async (texto) => { setDialogo({ abierto: false, fila: null }); await cargar(); setAviso({ ok: true, texto }) }}
      />
    </main>
  )
}
