// Ajustes · Empresa: logo, nombre (con vista previa del recibo), NIT, dirección, teléfono, mensaje e impresora.
import { useEffect, useState, type FormEvent } from 'react'
import type { DatosEmpresa, EmpresaInicio } from '@compartido/tipos'
import { mensajeDe, pedir, zey } from '@/api'
import { useSesion } from '@/estado/sesion'
import { useNavigate } from 'react-router-dom'
import DialogoNuevaEmpresa from './DialogoNuevaEmpresa'
import Lista from '@/componentes/comunes/Lista'

const CAMPO = { height: 48, borderRadius: 14, border: '1px solid rgba(var(--ov),.16)', background: 'var(--card2)', padding: '0 12px', fontSize: 15, color: 'var(--text)', width: '100%' }
const COLORES = ['#FFB627', '#4CC9F0', '#F15BB5', '#2EE6A8']

export default function Empresa(): JSX.Element {
  const { inicio, sesion, refrescar, cambiarEmpresa } = useSesion()
  const navegar = useNavigate()
  const [nueva, setNueva] = useState(false)
  const [d, setD] = useState<DatosEmpresa | null>(null)
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null)
  const [guardando, setGuardando] = useState(false)

  useEffect(() => { pedir(zey.empresa.datos()).then(setD).catch((e) => setAviso({ ok: false, texto: mensajeDe(e) })) }, [])

  if (!d) return <section className="tarjeta">{aviso ? <div role="alert" className="aviso-error">{aviso.texto}</div> : 'Cargando…'}</section>

  const poner = (k: keyof DatosEmpresa) => (e: { target: { value: string } }) => { setD({ ...d, [k]: e.target.value }); setAviso(null) }

  const subirLogo = async (): Promise<void> => {
    try {
      const l = await pedir(zey.empresa.elegirLogo())
      if (l) { setD({ ...d, logo: l }); setAviso({ ok: true, texto: 'Logo actualizado.' }) }
    } catch (e) { setAviso({ ok: false, texto: mensajeDe(e) }) }
  }

  const guardar = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    setGuardando(true)
    try {
      const { id: _id, logo: _logo, ...datos } = d
      await pedir(zey.empresa.guardar(datos))
      await refrescar()
      setAviso({ ok: true, texto: 'Datos de la empresa guardados.' })
    } catch (err) {
      setAviso({ ok: false, texto: mensajeDe(err) })
    } finally {
      setGuardando(false)
    }
  }

  // Solo las empresas a las que esta persona tiene acceso (con su tipo, que viene del inicio).
  const otras: EmpresaInicio[] = (sesion?.empresas ?? []).filter((x) => x.id !== d.id)
    .map((x) => ({ ...x, tipo: inicio?.empresas.find((y) => y.id === x.id)?.tipo ?? '', logo: null }))
  const abrir = async (id: number): Promise<void> => {
    try { await cambiarEmpresa(id); navegar('/') } catch (e) { setAviso({ ok: false, texto: mensajeDe(e) }) }
  }
  const inicial = (d.nombre.trim()[0] ?? 'Z').toUpperCase()

  return (
    <>
    <form onSubmit={guardar} className="tarjeta aparece" style={{ padding: 22, display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 14 }}>
      <div style={{ gridColumn: '1/-1', display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', padding: 14, borderRadius: 18, background: 'rgba(var(--ov),.05)' }}>
        <div style={{ width: 84, height: 84, borderRadius: 22, border: '2px dashed rgba(var(--ov),.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', background: d.logo ? '#FFFFFF' : 'var(--card2)' }}>
          {d.logo ? <img src={d.logo} alt="Logo de la empresa" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
            : <span className="grotesca" style={{ fontSize: 34 }}>{inicial}</span>}
        </div>
        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ fontWeight: 800, fontSize: 16 }}>Logo de la empresa</div>
          <div style={{ fontSize: 13, color: 'var(--muted)' }}>PNG o JPG de hasta 2 MB. Sale en recibos e informes.</div>
        </div>
        <button type="button" onClick={subirLogo} style={{ height: 46, padding: '0 18px', borderRadius: 14, border: 0, background: 'var(--accent)', color: '#FFFFFF', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>
          {d.logo ? 'Cambiar logo' : 'Subir logo'}
        </button>
      </div>
      <label className="etiqueta-campo">Nombre de la empresa<input value={d.nombre} onChange={poner('nombre')} style={CAMPO} required /></label>
      <label className="etiqueta-campo">Tipo de negocio<input value={d.tipo} onChange={poner('tipo')} placeholder="Perfumería" style={CAMPO} /></label>
      <label className="etiqueta-campo">NIT<input value={d.nit} onChange={poner('nit')} placeholder="900.123.456-7" style={CAMPO} /></label>
      <label className="etiqueta-campo">Dirección<input value={d.direccion} onChange={poner('direccion')} placeholder="Calle 10 # 5-20" style={CAMPO} /></label>
      <label className="etiqueta-campo">Teléfono / WhatsApp<input value={d.telefono} onChange={poner('telefono')} inputMode="tel" placeholder="300 123 4567" style={CAMPO} /></label>
      <label className="etiqueta-campo">Mensaje al pie del recibo<input value={d.mensajeRecibo} onChange={poner('mensajeRecibo')} placeholder="¡Gracias por tu compra!" style={CAMPO} /></label>
      <label className="etiqueta-campo">Impresora de recibos
        <Lista value={d.impresora} onChange={poner('impresora')} style={CAMPO}>
          <option>Térmica 80 mm</option><option>Térmica 58 mm</option><option>Carta</option>
        </Lista>
      </label>

      <div style={{ gridColumn: '1/-1', padding: 16, borderRadius: 18, border: '1px solid rgba(var(--ov),.12)', display: 'flex', alignItems: 'center', gap: 14 }}>
        {d.logo && <img src={d.logo} alt="" style={{ width: 54, height: 54, borderRadius: 12, objectFit: 'contain', background: '#FFFFFF' }} />}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>Así se verá en el recibo</span>
          <strong className="grotesca" style={{ fontSize: 24 }}>{d.nombre || 'Tu empresa'}</strong>
          <span style={{ fontSize: 13, color: 'var(--muted)' }}>{[d.nit && `NIT ${d.nit}`, d.direccion, d.telefono].filter(Boolean).join(' · ') || 'Agrega NIT, dirección y teléfono'}</span>
          {d.mensajeRecibo && <span style={{ fontSize: 13 }}>{d.mensajeRecibo}</span>}
        </div>
      </div>

      {aviso && <div role={aviso.ok ? 'status' : 'alert'} style={{ gridColumn: '1/-1', fontSize: 14, fontWeight: 800, color: aviso.ok ? 'var(--okt)' : 'var(--badt)' }}>{aviso.texto}</div>}
      <div style={{ gridColumn: '1/-1' }}>
        <button type="submit" disabled={guardando} className="boton boton-menta" style={{ height: 50, borderRadius: 14 }}>{guardando ? 'Guardando…' : 'Guardar datos'}</button>
      </div>

      <div style={{ gridColumn: '1/-1', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h3 style={{ margin: '8px 0 0', fontSize: 16, fontWeight: 800 }}>Otras empresas en esta app</h3>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>Cada empresa tiene sus propios productos, ventas, usuarios y tema. Cambias de una a otra en el encabezado.</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          {otras.length === 0 && <span style={{ fontSize: 14, color: 'var(--muted)' }}>Por ahora solo estás en esta empresa.</span>}
          {otras.map((e, i) => (
            <button key={e.id} type="button" onClick={() => abrir(e.id)} title={`Abrir ${e.nombre}`}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8, height: 44, padding: '0 14px', borderRadius: 14, border: 0, background: COLORES[i % COLORES.length], color: '#14112B', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>
              {e.nombre}{e.tipo ? ` · ${e.tipo}` : ''} <span aria-hidden="true">→</span>
            </button>
          ))}
          <button type="button" onClick={() => setNueva(true)}
            style={{ height: 44, padding: '0 16px', borderRadius: 14, border: '2px dashed rgba(var(--ov),.3)', background: 'transparent', color: 'var(--text)', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>
            + Agregar empresa
          </button>
        </div>
      </div>
    </form>
    {/* Fuera del formulario de la empresa: un formulario no puede ir dentro de otro */}
    <DialogoNuevaEmpresa abierto={nueva} actual={d.nombre} onCerrar={() => setNueva(false)}
      onCreada={async (nombre) => { setNueva(false); await refrescar(); setAviso({ ok: true, texto: `${nombre} quedó creada. Ábrela en el encabezado o en la lista.` }) }} />
    </>
  )
}
