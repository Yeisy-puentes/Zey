// Ajustes · Roles y usuarios: roles con 9 permisos y usuarios con su rol.
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { Rol, Usuario, UsuarioDisponible } from '@compartido/tipos'
import { NOMBRE_PERMISO, PERMISOS } from '@compartido/permisos'
import { mensajeDe, pedir, zey } from '@/api'
import { useSesion } from '@/estado/sesion'
import Dialogo from '@/componentes/comunes/Dialogo'
import { DialogoCodigoNuevo } from '@/componentes/comunes/CodigoRecuperacion'
import Lista from '@/componentes/comunes/Lista'

const RC = ['#2EE6A8', '#4CC9F0', '#FFB627', '#F15BB5', '#9B5DE5', '#FF6B6B']
const CAMPO = { height: 46, borderRadius: 12, border: '1px solid rgba(var(--ov),.16)', background: 'var(--card)', color: 'var(--text)', padding: '0 12px', fontSize: 15, width: '100%' }

export default function RolesUsuarios(): JSX.Element {
  const { sesion, refrescar } = useSesion()
  const [roles, setRoles] = useState<Rol[]>([])
  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [rolSel, setRolSel] = useState(0)
  const [nuevoRol, setNuevoRol] = useState('')
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null)
  const [dialogo, setDialogo] = useState<{ tipo: 'nuevo' } | { tipo: 'clave'; usuario: Usuario } | null>(null)

  const cargar = useCallback(async () => {
    const [r, u] = await Promise.all([pedir(zey.roles.listar()), pedir(zey.usuarios.listar())])
    setRoles(r)
    setUsuarios(u)
  }, [])

  useEffect(() => { cargar().catch((e) => setAviso({ ok: false, texto: mensajeDe(e) })) }, [cargar])

  const accion = async (f: () => Promise<unknown>, ok?: string): Promise<void> => {
    try {
      await f()
      await cargar()
      await refrescar()
      setAviso(ok ? { ok: true, texto: ok } : null)
    } catch (e) {
      setAviso({ ok: false, texto: mensajeDe(e) })
      await cargar()
    }
  }

  const rol = roles[Math.min(rolSel, roles.length - 1)]

  const crearRol = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    await accion(async () => {
      await pedir(zey.roles.crear(nuevoRol))
      setNuevoRol('')
      setRolSel(roles.length)
    }, 'Rol creado. Marca lo que puede hacer.')
  }

  return (
    <div className="aparece" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <section className="tarjeta" style={{ padding: 22 }}>
        <div>
          <h2 className="grotesca" style={{ margin: 0, fontSize: 24 }}>Roles y permisos</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 14 }}>Elige un rol y marca lo que puede hacer. El menú de cada persona solo muestra lo que su rol permite.</p>
        </div>
        <div role="group" aria-label="Roles" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          {roles.map((r, i) => {
            const on = r.id === rol?.id
            const c = RC[i % RC.length]
            return (
              <button key={r.id} type="button" aria-pressed={on} onClick={() => setRolSel(i)}
                style={{ height: 44, padding: '0 16px', borderRadius: 999, border: `2px solid ${c}`, background: on ? c : 'transparent', color: on ? '#14112B' : 'var(--text)', fontWeight: 800, fontSize: 14, cursor: 'pointer', transition: 'all .25s' }}>
                {r.nombre}
              </button>
            )
          })}
          <form onSubmit={crearRol} style={{ display: 'flex', gap: 6 }}>
            <label><span className="solo-lector">Nombre del nuevo rol</span>
              <input value={nuevoRol} onChange={(e) => setNuevoRol(e.target.value)} placeholder="Nuevo rol"
                style={{ width: 150, height: 44, borderRadius: 999, border: '1px dashed rgba(var(--ov),.3)', background: 'transparent', color: 'var(--text)', padding: '0 14px', fontSize: 14 }} />
            </label>
            <button type="submit" style={{ height: 44, padding: '0 16px', borderRadius: 999, border: 0, background: '#2EE6A8', color: '#14112B', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>Crear</button>
          </form>
        </div>
        {rol && (
          <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
            <legend className="solo-lector">Permisos del rol {rol.nombre}</legend>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(220px,1fr))', gap: 8 }}>
              {PERMISOS.map((p) => {
                const on = rol.permisos.includes(p)
                return (
                  <label key={p} style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 52, padding: '0 14px', borderRadius: 14, background: on ? 'rgba(46,230,168,.14)' : 'rgba(var(--ov),.05)', cursor: 'pointer', fontSize: 14, fontWeight: 700, transition: 'background .25s' }}>
                    <input type="checkbox" checked={on} onChange={() => accion(() => pedir(zey.roles.cambiarPermiso(rol.id, p, !on)))} style={{ width: 20, height: 20, accentColor: '#2EE6A8' }} />
                    {NOMBRE_PERMISO[p]}
                  </label>
                )
              })}
            </div>
          </fieldset>
        )}
      </section>

      <section className="tarjeta" style={{ padding: 22, gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h2 className="grotesca" style={{ margin: 0, fontSize: 22 }}>Usuarios</h2>
          <button type="button" onClick={() => setDialogo({ tipo: 'nuevo' })} style={{ height: 44, padding: '0 18px', borderRadius: 999, border: 0, background: 'var(--accent)', color: '#FFFFFF', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>+ Invitar usuario</button>
        </div>
        {usuarios.map((u, i) => {
          const yo = u.id === sesion?.usuario.id
          return (
            <div key={u.id} style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', padding: 12, borderRadius: 16, background: 'rgba(var(--ov),.05)', opacity: u.activo ? 1 : 0.6 }}>
              <span aria-hidden="true" style={{ width: 42, height: 42, borderRadius: '50%', background: RC[i % RC.length], color: '#14112B', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{u.nombre.trim()[0]?.toUpperCase()}</span>
              <div style={{ flex: 1, minWidth: 140 }}>
                <div style={{ fontWeight: 800 }}>{u.nombre}{yo && <span style={{ fontWeight: 600, color: 'var(--muted)' }}> (tú)</span>}</div>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>{u.usuario}{u.activo ? '' : ' · desactivado'}</div>
              </div>
              <label><span className="solo-lector">Rol de {u.nombre}</span>
                <Lista value={u.rolId} onChange={(e) => accion(() => pedir(zey.usuarios.cambiarRol(u.id, Number(e.target.value))), `${u.nombre} ahora tiene otro rol.`)}
                  style={{ height: 42, borderRadius: 12, border: '1px solid rgba(var(--ov),.16)', background: 'var(--card2)', color: 'var(--text)', padding: '0 10px', fontSize: 14 }}>
                  {roles.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
                </Lista>
              </label>
              <button type="button" onClick={() => setDialogo({ tipo: 'clave', usuario: u })} className="boton boton-borde" style={{ height: 42, fontSize: 13 }}>Contraseña</button>
              {!yo && (
                <button type="button" onClick={() => accion(() => pedir(zey.usuarios.cambiarActivo(u.id, !u.activo)), u.activo ? `${u.nombre} ya no podrá entrar a esta empresa.` : `${u.nombre} puede volver a entrar a esta empresa.`)}
                  className="boton boton-borde" style={{ height: 42, fontSize: 13 }}>
                  {u.activo ? 'Desactivar' : 'Activar'}
                </button>
              )}
            </div>
          )
        })}
      </section>

      {aviso && <div role={aviso.ok ? 'status' : 'alert'} style={{ fontSize: 14, fontWeight: 800, color: aviso.ok ? 'var(--okt)' : 'var(--badt)' }}>{aviso.texto}</div>}

      <SeccionRecuperacion />

      <DialogoUsuario
        estado={dialogo}
        roles={roles}
        onCerrar={() => setDialogo(null)}
        onListo={async (texto) => { setDialogo(null); await cargar(); setAviso({ ok: true, texto }) }}
      />
    </div>
  )
}

function DialogoUsuario({ estado, roles, onCerrar, onListo }: {
  estado: { tipo: 'nuevo' } | { tipo: 'clave'; usuario: Usuario } | null
  roles: Rol[]
  onCerrar: () => void
  onListo: (texto: string) => void
}): JSX.Element | null {
  const [nombre, setNombre] = useState('')
  const [usuario, setUsuario] = useState('')
  const [clave, setClave] = useState('')
  const [rolId, setRolId] = useState('')
  const [error, setError] = useState('')
  // Personas que ya usan Zey en otra empresa que tú administras (se les da acceso con su misma contraseña)
  const [disponibles, setDisponibles] = useState<UsuarioDisponible[]>([])
  const [existente, setExistente] = useState(false)
  const [personaId, setPersonaId] = useState('')

  useEffect(() => {
    if (!estado) return
    setNombre(''); setUsuario(''); setClave(''); setError(''); setExistente(false)
    setRolId(String(roles.find((r) => r.nombre === 'Vendedor')?.id ?? roles[0]?.id ?? ''))
    if (estado.tipo === 'nuevo') {
      pedir(zey.usuarios.disponibles()).then((d) => { setDisponibles(d); setPersonaId(String(d[0]?.id ?? '')) }).catch(() => setDisponibles([]))
    }
  }, [estado, roles])

  const enviar = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (estado?.tipo === 'nuevo' && existente) {
      try {
        const u = await pedir(zey.usuarios.darAcceso(Number(personaId), Number(rolId)))
        onListo(`${u.nombre} ya puede entrar a esta empresa con su misma contraseña.`)
      } catch (err) { setError(mensajeDe(err)) }
      return
    }
    if (clave.length < 6) { setError('La contraseña debe tener al menos 6 caracteres.'); return }
    try {
      if (estado?.tipo === 'clave') {
        await pedir(zey.usuarios.cambiarClave(estado.usuario.id, clave))
        onListo(`Contraseña de ${estado.usuario.nombre} cambiada.`)
      } else {
        const u = await pedir(zey.usuarios.crear({ nombre, usuario, clave, rolId: Number(rolId) }))
        onListo(`${u.nombre} ya puede entrar con el usuario "${u.usuario}".`)
      }
    } catch (err) { setError(mensajeDe(err)) }
  }

  const titulo = estado?.tipo === 'clave' ? `Nueva contraseña para ${estado.usuario.nombre}` : 'Invitar usuario'
  return (
    <Dialogo abierto={!!estado} titulo={titulo} onCerrar={onCerrar} estiloPanel={{ maxWidth: 480 }}>
      <form onSubmit={enviar} style={{ display: 'flex', flexDirection: 'column', gap: 12 }} noValidate>
        <h2 className="grotesca" style={{ margin: 0, fontSize: 24 }}>{titulo}</h2>
        {estado?.tipo === 'nuevo' && disponibles.length > 0 && (
          <div role="group" aria-label="Quién es" style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 999, background: 'rgba(var(--ov),.06)' }}>
            {[['Persona nueva', false], ['Ya usa Zey en otra empresa', true]].map(([t, v]) => (
              <button key={String(t)} type="button" aria-pressed={existente === v} onClick={() => { setExistente(v as boolean); setError('') }}
                style={{ flex: 1, height: 38, borderRadius: 999, border: 0, fontWeight: 800, fontSize: 13, cursor: 'pointer', background: existente === v ? '#FFB627' : 'transparent', color: existente === v ? '#14112B' : 'var(--text)' }}>
                {t as string}
              </button>
            ))}
          </div>
        )}
        {estado?.tipo === 'nuevo' && existente && (
          <>
            <label className="etiqueta-campo">Persona
              <Lista value={personaId} onChange={(e) => setPersonaId(e.target.value)} style={CAMPO}>
                {disponibles.map((u) => <option key={u.id} value={u.id}>{u.nombre} ({u.usuario}) · {u.empresas}</option>)}
              </Lista>
            </label>
            <label className="etiqueta-campo">Rol en esta empresa
              <Lista value={rolId} onChange={(e) => setRolId(e.target.value)} style={CAMPO}>
                {roles.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
              </Lista>
            </label>
          </>
        )}
        {estado?.tipo === 'nuevo' && !existente && (
          <>
            <label className="etiqueta-campo">Nombre<input value={nombre} onChange={(e) => setNombre(e.target.value)} style={CAMPO} autoFocus /></label>
            <label className="etiqueta-campo">Usuario<input value={usuario} onChange={(e) => setUsuario(e.target.value)} placeholder="nombre.apellido" autoComplete="off" style={CAMPO} /></label>
            <label className="etiqueta-campo">Rol
              <Lista value={rolId} onChange={(e) => setRolId(e.target.value)} style={CAMPO}>
                {roles.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
              </Lista>
            </label>
          </>
        )}
        {!existente && (
          <label className="etiqueta-campo">Contraseña (mínimo 6 caracteres)
            <input type="password" value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="new-password" style={CAMPO} autoFocus={estado?.tipo === 'clave'} />
          </label>
        )}
        {error && <div role="alert" className="aviso-error">{error}</div>}
        <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
          <button type="button" onClick={onCerrar} style={{ flex: 1, height: 48, borderRadius: 14, border: '1px solid rgba(var(--ov),.2)', background: 'transparent', color: 'var(--text)', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>Cancelar</button>
          <button type="submit" style={{ flex: 1, height: 48, borderRadius: 14, border: 0, background: '#2EE6A8', color: '#14112B', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>
            {estado?.tipo === 'clave' ? 'Cambiar contraseña' : existente ? 'Dar acceso' : 'Crear usuario'}
          </button>
        </div>
      </form>
    </Dialogo>
  )
}

/** Código de recuperación de quien administra todas las empresas: ver si existe y generar uno nuevo. */
function SeccionRecuperacion(): JSX.Element | null {
  const [estado, setEstado] = useState<{ administrable: boolean; tieneCodigo: boolean } | null>(null)
  const [confirmar, setConfirmar] = useState(false)
  const [codigo, setCodigo] = useState<string | null>(null)
  const [error, setError] = useState('')
  const cargar = (): void => { pedir(zey.recuperacion.estado()).then(setEstado).catch(() => setEstado(null)) }
  useEffect(cargar, [])
  if (!estado?.administrable) return null

  const generar = async (): Promise<void> => {
    try {
      setCodigo(await pedir(zey.recuperacion.generar()))
      setConfirmar(false)
      setError('')
    } catch (e) { setError(mensajeDe(e)) }
  }

  return (
    <section className="tarjeta" style={{ padding: 22 }}>
      <div>
        <h2 className="grotesca" style={{ margin: 0, fontSize: 24 }}>Código de recuperación</h2>
        <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 14 }}>
          Si quien administra olvida su contraseña, con este código se pone una nueva desde “Olvidé mi contraseña”.
          {estado.tieneCodigo ? ' Ya hay un código guardado.' : ' Todavía no hay código: créalo ahora.'}
        </p>
      </div>
      {error && <div role="alert" className="aviso-error">{error}</div>}
      {confirmar ? (
        <div role="alert" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 14, fontWeight: 700 }}>
          El código anterior dejará de servir. ¿Generar uno nuevo?
          <button type="button" onClick={generar} className="boton" style={{ height: 40, background: 'var(--accent)', color: '#FFFFFF', border: 0 }}>Sí, generar</button>
          <button type="button" onClick={() => setConfirmar(false)} className="boton boton-borde" style={{ height: 40 }}>No</button>
        </div>
      ) : (
        <button type="button" onClick={() => (estado.tieneCodigo ? setConfirmar(true) : generar())} className="boton boton-borde" style={{ height: 44, alignSelf: 'flex-start' }}>
          {estado.tieneCodigo ? 'Generar un código nuevo' : 'Crear código de recuperación'}
        </button>
      )}
      <DialogoCodigoNuevo codigo={codigo} titulo="Tu nuevo código de recuperación" onCerrar={() => { setCodigo(null); cargar() }} />
    </section>
  )
}
