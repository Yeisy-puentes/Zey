// Inicio de sesión: 1. Elige la empresa, 2. Usuario y contraseña.
import { useEffect, useState, type FormEvent } from 'react'
import { mensajeDe, pedir, zey } from '@/api'
import Dialogo from '@/componentes/comunes/Dialogo'
import { MostrarCodigo } from '@/componentes/comunes/CodigoRecuperacion'
import { useSesion } from '@/estado/sesion'
import LayoutInicio from './LayoutInicio'

const COLORES = ['#F15BB5', '#FFB627', '#4CC9F0', '#9B5DE5', '#2EE6A8']
const CAMPO = { height: 50, borderRadius: 14, border: '1px solid rgba(var(--ov),.16)', background: 'rgba(var(--ov),.07)', padding: '0 14px', fontSize: 15, color: 'var(--text)' }

export default function InicioSesion(): JSX.Element {
  const { inicio, entrar } = useSesion()
  const empresas = inicio?.empresas ?? []
  const [empresaId, setEmpresaId] = useState(empresas[0]?.id ?? 1)
  const [usuario, setUsuario] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState('')
  const [ayuda, setAyuda] = useState(false)
  const [recuperar, setRecuperar] = useState(false)
  const [entrando, setEntrando] = useState(false)
  const elegida = empresas.find((e) => e.id === empresaId)

  const enviar = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!usuario.trim() || !clave) { setError('Escribe tu usuario y tu contraseña.'); return }
    setEntrando(true)
    setError('')
    try {
      await entrar(empresaId, usuario, clave)
    } catch (err) {
      setError(mensajeDe(err))
      setClave('')
    } finally {
      setEntrando(false)
    }
  }

  return (
    <LayoutInicio etiqueta="Iniciar sesión">
      <form onSubmit={enviar} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <h2 className="grotesca" style={{ margin: 0, fontSize: 30 }}>Entrar</h2>
        <div role="group" aria-labelledby="paso-empresa" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div id="paso-empresa" style={{ fontSize: 13, fontWeight: 800, color: 'var(--muted)' }}>1. Elige la empresa</div>
          {empresas.map((e, i) => {
            const on = e.id === empresaId
            return (
              <button key={e.id} type="button" aria-pressed={on} onClick={() => setEmpresaId(e.id)}
                style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', borderRadius: 16, border: `2px solid ${on ? '#2EE6A8' : 'rgba(var(--ov),.16)'}`, background: on ? 'rgba(46,230,168,.12)' : 'transparent', color: 'var(--text)', cursor: 'pointer', textAlign: 'left', transition: 'all .25s' }}>
                {e.logo
                  ? <img src={e.logo} alt="" style={{ width: 40, height: 40, borderRadius: 12, objectFit: 'cover', background: '#FFFFFF' }} />
                  : <span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: 12, background: COLORES[i % COLORES.length], color: '#14112B', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>{(e.tipo || e.nombre)[0]?.toUpperCase()}</span>}
                <span style={{ flex: 1 }}>
                  <span style={{ display: 'block', fontWeight: 800 }}>{e.nombre}</span>
                  <span style={{ display: 'block', fontSize: 12, color: 'var(--muted)' }}>{e.tipo}</span>
                </span>
                {on && (
                  <span aria-hidden="true" style={{ width: 26, height: 26, borderRadius: '50%', background: '#2EE6A8', display: 'flex', alignItems: 'center', justifyContent: 'center', animation: 'pop .25s both' }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#14112B" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                  </span>
                )}
              </button>
            )
          })}
        </div>
        <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--muted)' }}>2. Tus datos</div>
        <label className="etiqueta-campo">Usuario
          <input autoComplete="username" autoFocus placeholder="tu.usuario" value={usuario} onChange={(e) => setUsuario(e.target.value)} style={CAMPO} aria-invalid={!!error} />
        </label>
        <label className="etiqueta-campo">Contraseña
          <input type="password" autoComplete="current-password" placeholder="••••••••" value={clave} onChange={(e) => setClave(e.target.value)} style={CAMPO} aria-invalid={!!error} />
        </label>
        {error && <div role="alert" className="aviso-error">{error}</div>}
        <button type="submit" disabled={entrando}
          style={{ height: 58, borderRadius: 18, border: 0, background: 'var(--accent)', color: '#FFFFFF', fontWeight: 800, fontSize: 17, cursor: 'pointer', boxShadow: '0 14px 30px rgba(155,93,229,.45)' }}>
          {entrando ? 'Entrando…' : `Entrar a ${elegida?.nombre ?? 'Zey'}`}
        </button>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', fontSize: 13 }}>
          <button type="button" onClick={() => setAyuda((a) => !a)} aria-expanded={ayuda}
            style={{ border: 0, background: 'none', padding: 0, color: 'var(--link)', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline', fontSize: 13 }}>
            Olvidé mi contraseña
          </button>
          <span style={{ color: 'var(--muted)' }}>Funciona sin internet</span>
        </div>
        {ayuda && (
          <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, color: 'var(--muted)' }}>
            <p style={{ margin: 0 }}>Pide a quien administra Zey que te asigne una contraseña nueva en Ajustes · Roles y usuarios.</p>
            <p style={{ margin: 0 }}>
              ¿Eres quien administra?{' '}
              <button type="button" onClick={() => setRecuperar(true)}
                style={{ border: 0, background: 'none', padding: 0, color: 'var(--link)', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline', fontSize: 13 }}>
                Usar mi código de recuperación
              </button>
            </p>
          </div>
        )}
      </form>
      <DialogoRecuperar abierto={recuperar} usuarioInicial={usuario}
        onCerrar={() => setRecuperar(false)}
        onListo={(u) => { setRecuperar(false); setAyuda(false); setUsuario(u); setClave(''); setError('') }} />
    </LayoutInicio>
  )
}

/** Quien administra se pone una contraseña nueva con su código de recuperación. */
function DialogoRecuperar({ abierto, usuarioInicial, onCerrar, onListo }: {
  abierto: boolean
  usuarioInicial: string
  onCerrar: () => void
  onListo: (usuario: string) => void
}): JSX.Element | null {
  const [usuario, setUsuario] = useState('')
  const [codigo, setCodigo] = useState('')
  const [clave, setClave] = useState('')
  const [repetir, setRepetir] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [nuevo, setNuevo] = useState<string | null>(null)
  const [guardado, setGuardado] = useState(false)

  useEffect(() => {
    if (!abierto) return
    setUsuario(usuarioInicial); setCodigo(''); setClave(''); setRepetir(''); setError(''); setNuevo(null); setGuardado(false)
  }, [abierto, usuarioInicial])

  const enviar = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!usuario.trim() || !codigo.trim()) { setError('Escribe tu usuario y el código de recuperación.'); return }
    if (clave.length < 6) { setError('La contraseña nueva debe tener al menos 6 caracteres.'); return }
    if (clave !== repetir) { setError('Las dos contraseñas no son iguales.'); return }
    setEnviando(true)
    try {
      setNuevo(await pedir(zey.recuperacion.usar(codigo, usuario, clave)))
      setError('')
    } catch (err) { setError(mensajeDe(err)) } finally { setEnviando(false) }
  }

  const boton = { height: 50, borderRadius: 14, border: 0, fontWeight: 800, fontSize: 15, cursor: 'pointer' }
  return (
    <Dialogo abierto={abierto} titulo="Recuperar el acceso" onCerrar={() => { if (!nuevo || guardado) onCerrar() }}
      estiloPanel={{ maxWidth: 480, display: 'flex', flexDirection: 'column', gap: 14 }}>
      {nuevo ? (
        <>
          <h2 className="grotesca" style={{ margin: 0, fontSize: 26 }}>Listo, ya tienes contraseña nueva</h2>
          <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14 }}>El código que usaste ya no sirve. Este es tu código nuevo:</p>
          <MostrarCodigo codigo={nuevo} guardado={guardado} onGuardado={setGuardado} />
          <button type="button" disabled={!guardado} onClick={() => onListo(usuario.trim())}
            style={{ ...boton, background: 'var(--accent)', color: '#FFFFFF', opacity: guardado ? 1 : 0.5, cursor: guardado ? 'pointer' : 'not-allowed' }}>
            Ir a entrar
          </button>
        </>
      ) : (
        <form onSubmit={enviar} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 className="grotesca" style={{ margin: 0, fontSize: 26 }}>Recuperar el acceso</h2>
          <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14 }}>
            Escribe tu usuario, el código de recuperación que guardaste (ZEY-…) y tu contraseña nueva.
          </p>
          <label className="etiqueta-campo">Usuario
            <input autoComplete="username" value={usuario} onChange={(e) => setUsuario(e.target.value)} style={CAMPO} autoFocus={!usuarioInicial} />
          </label>
          <label className="etiqueta-campo">Código de recuperación
            <input autoComplete="off" spellCheck={false} placeholder="ZEY-XXXX-XXXX-XXXX-XXXX" value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())}
              style={{ ...CAMPO, letterSpacing: '.05em' }} autoFocus={!!usuarioInicial} />
          </label>
          <label className="etiqueta-campo">Contraseña nueva
            <input type="password" autoComplete="new-password" value={clave} onChange={(e) => setClave(e.target.value)} style={CAMPO} />
          </label>
          <label className="etiqueta-campo">Repite la contraseña nueva
            <input type="password" autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} style={CAMPO} />
          </label>
          {error && <div role="alert" className="aviso-error">{error}</div>}
          <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>¿No tienes el código? Pide ayuda a quien te instaló Zey.</p>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" onClick={onCerrar} style={{ ...boton, flex: 1, background: 'transparent', color: 'var(--text)', border: '1px solid rgba(var(--ov),.2)' }}>Cancelar</button>
            <button type="submit" disabled={enviando} style={{ ...boton, flex: 1, background: 'var(--accent)', color: '#FFFFFF' }}>{enviando ? 'Revisando…' : 'Cambiar contraseña'}</button>
          </div>
        </form>
      )}
    </Dialogo>
  )
}
