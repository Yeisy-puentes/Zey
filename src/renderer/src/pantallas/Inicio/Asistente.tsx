// Asistente de primer uso: empresa y logo, categorías, primer administrador y tema.
import { useEffect, useState, type FormEvent } from 'react'
import type { NombreTema } from '@compartido/tipos'
import { mensajeDe, pedir, zey } from '@/api'
import { useSesion } from '@/estado/sesion'
import { TEMAS, useTema } from '@/estado/tema'
import LayoutInicio from './LayoutInicio'
import Lista from '@/componentes/comunes/Lista'

const PASOS = ['Tu empresa', 'Categorías', 'Tu usuario', 'Tema']
const COLORES = ['#F15BB5', '#FF6B6B', '#FFB627', '#9B5DE5', '#4CC9F0', '#2EE6A8']
const TIPOS = ['Perfumería', 'Ferretería', 'Tienda', 'Droguería', 'Otra']
const CAMPO = { height: 48, borderRadius: 14, border: '1px solid rgba(var(--ov),.16)', background: 'rgba(var(--ov),.07)', padding: '0 14px', fontSize: 15, color: 'var(--text)', width: '100%' }

type Cat = { id?: number; nombre: string; color: string }

export default function Asistente(): JSX.Element {
  const { completarAsistente } = useSesion()
  const { tema, probarTema } = useTema()
  const [paso, setPaso] = useState(0)
  const [empresa, setEmpresa] = useState('')
  const [tipo, setTipo] = useState('Perfumería')
  const [logo, setLogo] = useState<string | null>(null)
  // Una empresa real empieza vacía; los datos de ejemplo sirven para conocer Zey.
  const [ejemplo, setEjemplo] = useState(false)
  const [categorias, setCategorias] = useState<Cat[]>([])
  const [nuevaCat, setNuevaCat] = useState('')
  const [nombre, setNombre] = useState('')
  const [usuario, setUsuario] = useState('')
  const [clave, setClave] = useState('')
  const [clave2, setClave2] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    pedir(zey.asistente.datos()).then((d) => {
      setEmpresa(d.empresa.nombre === 'Perfumería de ejemplo' ? '' : d.empresa.nombre)
      setTipo(d.empresa.tipo || 'Perfumería')
      setLogo(d.empresa.logo)
      setCategorias(d.categorias)
    }).catch((e) => setError(mensajeDe(e)))
  }, [])

  const elegirLogo = async (): Promise<void> => {
    try {
      const l = await pedir(zey.empresa.elegirLogo())
      if (l) setLogo(l)
    } catch (e) { setError(mensajeDe(e)) }
  }

  const agregarCategoria = (): void => {
    const n = nuevaCat.trim()
    if (!n) return
    if (categorias.some((c) => c.nombre.toLowerCase() === n.toLowerCase())) { setError('Esa categoría ya está.'); return }
    setCategorias((c) => [...c, { nombre: n, color: COLORES[c.length % COLORES.length] }])
    setNuevaCat('')
    setError('')
  }

  /** Revisa el paso actual antes de avanzar. */
  const validar = (): string => {
    if (paso === 0 && !empresa.trim()) return 'Escribe el nombre de tu empresa.'
    if (paso === 1 && categorias.length === 0) return 'Agrega al menos una categoría.'
    if (paso === 2) {
      if (!nombre.trim()) return 'Escribe tu nombre.'
      if (!/^[a-zA-Z0-9._-]{3,30}$/.test(usuario.trim())) return 'El usuario debe tener de 3 a 30 letras o números, sin espacios.'
      if (clave.length < 6) return 'La contraseña debe tener al menos 6 caracteres.'
      if (clave !== clave2) return 'Las contraseñas no coinciden.'
    }
    return ''
  }

  const siguiente = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    const v = validar()
    if (v) { setError(v); return }
    setError('')
    if (paso < PASOS.length - 1) { setPaso(paso + 1); return }
    setGuardando(true)
    try {
      await completarAsistente({ empresa, tipo, categorias, nombre, usuario, clave, tema, ejemplo })
    } catch (err) {
      setError(mensajeDe(err))
      setGuardando(false)
    }
  }

  return (
    <LayoutInicio etiqueta="Configurar Zey por primera vez">
      <form onSubmit={siguiente} style={{ display: 'flex', flexDirection: 'column', gap: 16 }} noValidate>
        <div>
          <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--muted)' }}>Bienvenida · paso {paso + 1} de {PASOS.length}</div>
          <h2 className="grotesca" style={{ margin: '4px 0 0', fontSize: 30 }}>{PASOS[paso]}</h2>
        </div>
        <div aria-hidden="true" style={{ display: 'flex', gap: 6 }}>
          {PASOS.map((p, i) => (
            <span key={p} style={{ flex: 1, height: 6, borderRadius: 999, background: i <= paso ? '#2EE6A8' : 'rgba(var(--ov),.12)', transition: 'background .3s' }} />
          ))}
        </div>

        {paso === 0 && (
          <div key="p0" className="aparece" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label className="etiqueta-campo">Nombre de la empresa
              <input value={empresa} onChange={(e) => setEmpresa(e.target.value)} placeholder="Ej. Perfumería Aroma" style={CAMPO} autoFocus />
            </label>
            <label className="etiqueta-campo">Tipo de negocio
              <Lista value={tipo} onChange={(e) => setTipo(e.target.value)} style={CAMPO}>
                {TIPOS.map((t) => <option key={t}>{t}</option>)}
              </Lista>
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 12, borderRadius: 18, background: 'rgba(var(--ov),.05)' }}>
              <div style={{ width: 64, height: 64, borderRadius: 18, border: '2px dashed rgba(var(--ov),.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', background: logo ? '#FFFFFF' : 'var(--card)', flex: 'none' }}>
                {logo ? <img src={logo} alt="Logo elegido" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                  : <span className="grotesca" style={{ fontSize: 26 }}>{(empresa.trim()[0] ?? 'Z').toUpperCase()}</span>}
              </div>
              <div style={{ flex: 1, fontSize: 13, color: 'var(--muted)' }}>Logo (opcional). PNG o JPG; sale en recibos e informes.</div>
              <button type="button" onClick={elegirLogo} className="boton boton-borde" style={{ height: 42, fontSize: 13 }}>{logo ? 'Cambiar' : 'Subir logo'}</button>
            </div>
            <div role="group" aria-labelledby="como-empiezas" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span id="como-empiezas" style={{ fontSize: 13, fontWeight: 700, color: 'var(--muted)' }}>¿Cómo quieres empezar?</span>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 8 }}>
                {([[false, 'Desde cero', 'Sin productos: cargas los tuyos.'], [true, 'Con datos de ejemplo', 'Productos y fragancias de una perfumería, para conocer Zey.']] as const).map(([v, t, d]) => (
                  <button key={t} type="button" aria-pressed={ejemplo === v} onClick={() => setEjemplo(v)}
                    style={{ textAlign: 'left', padding: '10px 12px', borderRadius: 14, border: `2px solid ${ejemplo === v ? '#2EE6A8' : 'rgba(var(--ov),.16)'}`, background: ejemplo === v ? 'rgba(46,230,168,.12)' : 'transparent', color: 'var(--text)', cursor: 'pointer' }}>
                    <strong style={{ display: 'block', fontSize: 14 }}>{t}</strong>
                    <span style={{ display: 'block', fontSize: 12, color: 'var(--muted)' }}>{d}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {paso === 1 && (
          <div key="p1" className="aparece" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--muted)' }}>Con estas se arman los filtros de Vender e Informes. Puedes cambiarlas después en Ajustes.</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {categorias.map((c, i) => (
                <span key={`${c.id ?? 'n'}-${c.nombre}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, height: 40, padding: '0 6px 0 14px', borderRadius: 999, background: c.color, color: '#14112B', fontWeight: 800, fontSize: 14, animation: 'pop .25s both' }}>
                  {c.nombre}
                  <button type="button" aria-label={`Quitar categoría ${c.nombre}`} onClick={() => setCategorias((x) => x.filter((_, k) => k !== i))}
                    style={{ width: 30, height: 30, borderRadius: '50%', border: 0, background: 'rgba(20,17,43,.15)', color: '#14112B', fontWeight: 800, cursor: 'pointer' }}>×</button>
                </span>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <label style={{ flex: 1 }}>
                <span className="solo-lector">Nueva categoría</span>
                <input value={nuevaCat} onChange={(e) => setNuevaCat(e.target.value)} placeholder="Ej. Lámparas, Aceites aromáticos" style={CAMPO}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); agregarCategoria() } }} />
              </label>
              <button type="button" onClick={agregarCategoria} className="boton boton-menta" style={{ height: 48, borderRadius: 14, boxShadow: 'none' }}>Agregar</button>
            </div>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>Si quitas una categoría que ya tiene productos de ejemplo, se conserva para no dejarlos sin categoría.</p>
          </div>
        )}

        {paso === 2 && (
          <div key="p2" className="aparece" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--muted)' }}>Serás quien administra Zey: puedes crear más usuarios y roles en Ajustes.</p>
            <label className="etiqueta-campo">Tu nombre<input value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="name" style={CAMPO} autoFocus /></label>
            <label className="etiqueta-campo">Usuario<input value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="username" placeholder="tu.usuario" style={CAMPO} /></label>
            <label className="etiqueta-campo">Contraseña (mínimo 6 caracteres)<input type="password" value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="new-password" style={CAMPO} /></label>
            <label className="etiqueta-campo">Repite la contraseña<input type="password" value={clave2} onChange={(e) => setClave2(e.target.value)} autoComplete="new-password" style={CAMPO} /></label>
          </div>
        )}

        {paso === 3 && (
          <div key="p3" role="group" aria-label="Temas" className="aparece" style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 10 }}>
            {TEMAS.map((t) => {
              const sel = t.id === tema
              return (
                <button key={t.id} type="button" aria-pressed={sel} onClick={() => probarTema(t.id as NombreTema)}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 10, borderRadius: 16, border: `3px solid ${sel ? '#2EE6A8' : 'transparent'}`, background: 'var(--card)', color: 'var(--text)', cursor: 'pointer', textAlign: 'left' }}>
                  <span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: 12, background: t.muestra.bg, border: '1px solid rgba(var(--ov),.15)', display: 'flex', alignItems: 'flex-end', gap: 3, padding: 5, flex: 'none' }}>
                    <span style={{ flex: 1, height: '50%', borderRadius: 2, background: '#2EE6A8' }} />
                    <span style={{ flex: 1, height: '80%', borderRadius: 2, background: t.muestra.acc }} />
                    <span style={{ flex: 1, height: '65%', borderRadius: 2, background: '#FFB627' }} />
                  </span>
                  <strong style={{ fontSize: 14 }}>{t.nombre}</strong>
                </button>
              )
            })}
          </div>
        )}

        {error && <div role="alert" className="aviso-error">{error}</div>}

        <div style={{ display: 'flex', gap: 10 }}>
          {paso > 0 && (
            <button type="button" onClick={() => { setPaso(paso - 1); setError('') }}
              style={{ flex: 1, height: 56, borderRadius: 18, border: '2px solid rgba(var(--ov),.2)', background: 'transparent', color: 'var(--text)', fontWeight: 800, fontSize: 15, cursor: 'pointer' }}>
              Atrás
            </button>
          )}
          <button type="submit" disabled={guardando}
            style={{ flex: 2, height: 56, borderRadius: 18, border: 0, background: paso === PASOS.length - 1 ? '#2EE6A8' : 'var(--accent)', color: paso === PASOS.length - 1 ? '#14112B' : '#FFFFFF', fontWeight: 800, fontSize: 16, cursor: 'pointer' }}>
            {paso === PASOS.length - 1 ? (guardando ? 'Preparando…' : 'Empezar a usar Zey') : 'Siguiente'}
          </button>
        </div>
      </form>
    </LayoutInicio>
  )
}
