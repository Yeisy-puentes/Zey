// Tabla de precios editable (filas = tamaños, columnas = porcentajes) y alta de porcentajes y tamaños con precio sugerido.
import { useEffect, useState } from 'react'
import type { ConfiguracionFragancias } from '@compartido/tipos'
import { formatoMiles, leerEntero } from '@compartido/reglas/dinero'
import { sugerirPrecioPorcentaje, sugerirPrecioTamano } from '@compartido/reglas/fragancias'
import { mensajeDe, pedir, zey } from '@/api'

const COLORES_PCT = ['#4CC9F0', '#9B5DE5', '#F15BB5', '#FFB627', '#2EE6A8', '#FF6B6B']
const ENTRADA_PEQ = { width: 70, height: 40, borderRadius: 10, border: '1px solid rgba(var(--ov),.16)', background: 'var(--card2)', color: 'var(--text)', padding: '0 10px', fontSize: 15, fontWeight: 800 }

export default function TablaPrecios({ config, onCambio }: { config: ConfiguracionFragancias; onCambio: () => Promise<unknown> }): JSX.Element {
  const { porcentajes, tamanos, precios } = config
  const [borrador, setBorrador] = useState<Record<string, string>>({})
  const [nuevoPct, setNuevoPct] = useState('')
  const [nuevoTam, setNuevoTam] = useState('')
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null)

  useEffect(() => {
    const b: Record<string, string> = {}
    for (const [k, v] of Object.entries(precios)) b[k] = formatoMiles(v)
    setBorrador(b)
  }, [precios])

  const guardarCelda = async (tamanoId: number, porcentajeId: number): Promise<void> => {
    const k = `${tamanoId}-${porcentajeId}`
    const valor = leerEntero(borrador[k] ?? '')
    if (valor === precios[k]) return
    try {
      await pedir(zey.fragancias.guardarPrecio(tamanoId, porcentajeId, valor))
      setMensaje({ ok: true, texto: 'Precio guardado.' })
      await onCambio()
    } catch (e) {
      setMensaje({ ok: false, texto: mensajeDe(e) })
    }
  }

  const agregarPorcentaje = async (): Promise<void> => {
    const v = Math.min(100, leerEntero(nuevoPct))
    if (!v) { setMensaje({ ok: false, texto: 'Escribe un porcentaje, por ejemplo 80.' }); return }
    const ultimo = porcentajes[porcentajes.length - 1]
    const sugeridos = tamanos.map((t) => ({
      tamanoId: t.id,
      precio: ultimo ? sugerirPrecioPorcentaje(precios[`${t.id}-${ultimo.id}`] ?? 0, v, ultimo.valor) : 1000
    }))
    try {
      await pedir(zey.fragancias.agregarPorcentaje(v, v >= 60 ? 'Extracto puro' : 'Personalizado', sugeridos))
      setNuevoPct('')
      setMensaje({ ok: true, texto: `Se agregó el ${v} % con precios sugeridos. Ajústalos si quieres.` })
      await onCambio()
    } catch (e) {
      setMensaje({ ok: false, texto: mensajeDe(e) })
    }
  }

  const agregarTamano = async (): Promise<void> => {
    const ml = leerEntero(nuevoTam)
    if (!ml) { setMensaje({ ok: false, texto: 'Escribe un tamaño en ml, por ejemplo 15.' }); return }
    // Referencia: 100 ml si existe; si no, el tamaño más grande.
    const ref = tamanos.find((t) => t.ml === 100) ?? tamanos[tamanos.length - 1]
    const sugeridos = porcentajes.map((p) => ({
      porcentajeId: p.id,
      precio: ref ? sugerirPrecioTamano(precios[`${ref.id}-${p.id}`] ?? 0, ml, ref.ml) : 1000
    }))
    try {
      await pedir(zey.fragancias.agregarTamano(ml, sugeridos))
      setNuevoTam('')
      setMensaje({ ok: true, texto: `Se agregó el tamaño de ${ml} ml con precios sugeridos.` })
      await onCambio()
    } catch (e) {
      setMensaje({ ok: false, texto: mensajeDe(e) })
    }
  }

  return (
    <section className="tarjeta">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <h2 className="titulo-seccion">2 y 3. Porcentajes, tamaños y precios</h2>
        <span style={{ fontSize: 13, color: 'var(--muted)' }}>Precio con frasco clásico. Escribe para cambiarlo.</span>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 8, minWidth: 560 }}>
          <thead>
            <tr>
              <th scope="col" style={{ textAlign: 'left', fontSize: 13, color: 'var(--muted)', fontWeight: 700 }}>Tamaño</th>
              {porcentajes.map((p, i) => (
                <th key={p.id} scope="col" style={{ textAlign: 'left' }}>
                  <span style={{ display: 'inline-flex', flexDirection: 'column', padding: '8px 12px', borderRadius: 14, background: COLORES_PCT[i % COLORES_PCT.length], color: '#14112B', animation: 'pop .3s both' }}>
                    <strong style={{ fontSize: 18 }}>{p.valor}%</strong>
                    <span style={{ fontSize: 11, fontWeight: 700 }}>{p.nombre}</span>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tamanos.map((t) => (
              <tr key={t.id} style={{ animation: 'rise .35s both' }}>
                <th scope="row" className="grotesca" style={{ textAlign: 'left', fontSize: 20, whiteSpace: 'nowrap' }}>{t.ml} ml</th>
                {porcentajes.map((p) => {
                  const k = `${t.id}-${p.id}`
                  return (
                    <td key={k}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 4, height: 50, padding: '0 12px', borderRadius: 14, background: 'var(--card2)', border: '1px solid rgba(var(--ov),.14)' }}>
                        <span className="solo-lector">Precio {t.ml} ml al {p.valor}%</span>
                        <span aria-hidden="true" style={{ color: 'var(--muted)', fontWeight: 700 }}>$</span>
                        <input inputMode="numeric" value={borrador[k] ?? ''}
                          onChange={(e) => { const d = e.target.value.replace(/\D/g, ''); setBorrador((b) => ({ ...b, [k]: d ? formatoMiles(parseInt(d, 10)) : '' })) }}
                          onBlur={() => guardarCelda(t.id, p.id)}
                          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
                          className="numeros"
                          style={{ width: '100%', border: 0, outline: 'none', background: 'transparent', color: 'var(--text)', fontSize: 16, fontWeight: 800 }} />
                      </label>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <form onSubmit={(e) => { e.preventDefault(); agregarPorcentaje() }} style={{ display: 'flex', gap: 6, alignItems: 'center', padding: 6, borderRadius: 16, background: 'rgba(var(--ov),.05)' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: 'var(--muted)' }}>Nuevo porcentaje
            <input inputMode="numeric" value={nuevoPct} onChange={(e) => setNuevoPct(e.target.value)} placeholder="80" style={ENTRADA_PEQ} />
          </label>
          <span style={{ fontWeight: 800 }}>%</span>
          <button type="submit" style={{ height: 40, padding: '0 14px', borderRadius: 10, border: 0, background: 'var(--accent)', color: '#FFFFFF', fontWeight: 800, fontSize: 13, cursor: 'pointer' }}>Agregar</button>
        </form>
        <form onSubmit={(e) => { e.preventDefault(); agregarTamano() }} style={{ display: 'flex', gap: 6, alignItems: 'center', padding: 6, borderRadius: 16, background: 'rgba(var(--ov),.05)' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: 'var(--muted)' }}>Nuevo tamaño
            <input inputMode="numeric" value={nuevoTam} onChange={(e) => setNuevoTam(e.target.value)} placeholder="15" style={ENTRADA_PEQ} />
          </label>
          <span style={{ fontWeight: 800 }}>ml</span>
          <button type="submit" style={{ height: 40, padding: '0 14px', borderRadius: 10, border: 0, background: '#FFB627', color: '#14112B', fontWeight: 800, fontSize: 13, cursor: 'pointer' }}>Agregar</button>
        </form>
      </div>
      <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>Al agregar uno nuevo se sugiere un precio proporcional; luego lo ajustas en la tabla.</p>
      {mensaje && <div role={mensaje.ok ? 'status' : 'alert'} style={{ fontSize: 13, fontWeight: 800, color: mensaje.ok ? 'var(--okt)' : 'var(--badt)' }}>{mensaje.texto}</div>}
    </section>
  )
}
